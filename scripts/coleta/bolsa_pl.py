"""P/L, lucro/preço, dividend yield e prêmio de risco do Ibovespa, calculados pela carteira teórica da B3 e pelos balanços da CVM.

Conta (agregada, ponderada pela carteira, como a B3 pondera o índice):
    valor da carteira   = Ibovespa (último fechamento) × redutor da carteira do dia   (= Σ quantidade teórica × preço)
    lucro da carteira   = Σ quantidade teórica_i × lucro por ação_i
    lucro por ação      = lucro líquido de 12 meses atribuído aos controladores ÷ ações em circulação (total − tesouraria),
                          em ordinárias equivalentes; unit = ordinárias equivalentes por unit × lucro por ação
    P/L                 = valor ÷ lucro (empresas com prejuízo entram com lucro negativo, como no índice)
    dividend yield      = Σ quantidade_i × proventos em dinheiro por papel com data-com nos últimos 12 meses ÷ valor
    prêmio de risco     = lucro ÷ preço − juro real da NTN-B de 10 anos (ETTJ da ANBIMA, vértice de 2.520 dias úteis)

Lucro de 12 meses: último ITR do ano (acumulado no ano) + DFP do ano anterior − mesmo acumulado do ano anterior;
se o último documento é a DFP, o lucro do ano. Demonstração consolidada; sem consolidada, a individual.
Ordinárias equivalentes: razão entre o provento do papel e o da ação ordinária na mesma data-com. Unit = razão arredondada
(BPAC11 3, KLBN11 5, SANB11 2...); preferencial = 1, salvo quando a razão passa de 1,5 (direito econômico múltiplo,
como a PN da Iguatemi, que vale 3 ON; aí a unit IGTI11 vale 7 ON).

Fontes: B3 (carteira do dia, cadastro das empresas e proventos) e CVM (dados abertos de DFP e ITR).

Arquivos em dados/b3/:
    ibov_carteira.csv   carteira teórica de cada dia (data, cod, nome, tipo, part, qtd, redutor)
    ibov_empresas.csv   cadastro por papel (cod, raiz, codigo_cvm, cnpj, nome, setor, isin, acoes_por_papel)
    proventos.csv       proventos em dinheiro por ISIN, acumulados a cada coleta (a B3 mostra só ~12 meses)
    eventos_acoes.csv   desdobramentos, grupamentos e bonificações por ISIN (para pôr os proventos antigos na base atual)
    lucros_cvm.csv      lucro de 12 meses e ações em circulação por empresa (refeito quando a CVM atualiza os arquivos)
    pl_ibovespa.csv     série diária dos indicadores, só acrescentando datas novas
    pl_empresas.csv     detalhe por papel na data mais recente (para a tabela da página)
    pl_proventos_mes.csv  dividend yield da data mais recente aberto pelo mês da data-com
"""
from __future__ import annotations

import base64
import io
import json
import re
import sys
import time
import zipfile
from datetime import date, datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import requests

# ---------------------------------------------------------------- CONFIG
RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "b3"
ARQ_CARTEIRA = PASTA / "ibov_carteira.csv"
ARQ_EMPRESAS = PASTA / "ibov_empresas.csv"
ARQ_PROVENTOS = PASTA / "proventos.csv"
ARQ_EVENTOS = PASTA / "eventos_acoes.csv"
ARQ_LUCROS = PASTA / "lucros_cvm.csv"
ARQ_VERSOES = PASTA / "cvm_versoes.json"
ARQ_PL = PASTA / "pl_ibovespa.csv"
ARQ_DETALHE = PASTA / "pl_empresas.csv"
ARQ_DY_MES = PASTA / "pl_proventos_mes.csv"
ARQ_IBOV = RAIZ / "dados" / "macro" / "mercados_globais.csv"
ARQ_ETTJ = RAIZ / "dados" / "anbima" / "ettj.csv"

B3 = "https://sistemaswebb3-listados.b3.com.br"
URL_CARTEIRA = B3 + "/indexProxy/indexCall/GetPortfolioDay/{}"
URL_EMPRESA = B3 + "/listedCompaniesProxy/CompanyCall/GetListedSupplementCompany/{}"
URL_DETALHE = B3 + "/listedCompaniesProxy/CompanyCall/GetDetail/{}"
URL_CVM = "https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/{doc}/DADOS/{doc_m}_cia_aberta_{ano}.zip"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}

VERTICE_10A = 2520          # dias úteis do vértice de 10 anos na ETTJ
DIAS_CADASTRO = 7           # refaz o cadastro das empresas (setor, ISIN, units) a cada N dias
PROVENTOS_TIPOS = ("DIVIDENDO", "JRS CAP PROPRIO", "RENDIMENTO")  # em dinheiro, valor bruto por papel
# "sem commodities": tira produtores de petróleo, mineração, siderurgia e celulose (classificação setorial da B3)
SEGMENTOS_COMMODITIES = ("Exploração. Refino e Distribuição", "Minerais Metálicos", "Siderurgia", "Papel e Celulose")
PAPEIS_FORA_COMMODITIES = ("VBBR3", "UGPA3", "CSAN3")  # distribuidoras e holding: margem de revenda, não preço de commodity
PL_TETO = 50               # "sem extremos": tira papéis com prejuízo ou P/L acima deste teto (efeitos não recorrentes)
PAUSA = 0.3                 # segundos entre chamadas à B3
TIMEOUT_B3 = 30             # segundos por chamada à B3 (respostas pequenas em JSON; os zips da CVM usam 120)
ORCAMENTO_B3_MIN = 8        # tempo máximo para passar pelas empresas na B3; o que faltar fica para a próxima rodada
# B3 sem a carteira do dia: a última guardada vale por até este número de pregões depois da data dela, na mesma vigência.
# atalho: o redutor muda com os proventos de cada dia (até 0,32% num dia em dez/2026) e a conta não repete esse ajuste;
# melhorar se a B3 ficar fora por mais tempo, refazendo o redutor pelos proventos guardados.
MAX_DIAS_CARTEIRA = 3
# com a carteira de outro dia, a participação de cada papel é a de preços antigos: o que depende dela fica ausente
DEPENDEM_DO_PESO = ("pl_sem_commodities", "pl_commodities", "pl_mediana", "pl_sem_extremos", "peso_extremos",
                    "peso_com_balanco", "peso_prejuizo", "peso_commodities")


def _b64(o: dict) -> str:
    return base64.b64encode(json.dumps(o, separators=(",", ":")).encode()).decode()


def _get(url: str, tentativas: int = 3, timeout: int = 120, **kw):
    """Baixa uma URL com 3 tentativas. None se não existir (404) ou não responder."""
    for i in range(tentativas):
        try:
            r = requests.get(url, headers=CAB, timeout=timeout, **kw)
            if r.status_code == 200:
                return r
            if r.status_code == 404:
                return None
        except requests.RequestException:
            pass
        time.sleep(3 * (i + 1))
    return None


def _num(s) -> float:
    if s is None or s == "":
        return np.nan
    return float(str(s).replace(".", "").replace(",", "."))


def _data_br(s) -> str | None:
    try:
        return datetime.strptime(s.strip(), "%d/%m/%Y").date().isoformat()
    except (ValueError, AttributeError):
        return None


# ---------------------------------------------------------------- carteira teórica
def carteira() -> pd.DataFrame:
    """Carteira teórica do Ibovespa na B3: quantidade, participação (%) e redutor do dia. Erro se a B3 não devolver a carteira."""
    url = URL_CARTEIRA.format(_b64({"language": "pt-br", "pageNumber": 1, "pageSize": 200, "index": "IBOV", "segment": "1"}))
    for i in range(3):
        r = _get(url)
        if r is None:
            raise RuntimeError("carteira do Ibovespa não lida na B3")
        try:
            j = r.json()
            break
        except ValueError:  # a B3 às vezes responde 200 com uma página vazia ou de manutenção
            time.sleep(20 * (i + 1))
    else:
        raise RuntimeError("a B3 devolveu uma página no lugar da carteira do Ibovespa, em 3 tentativas")
    d = datetime.strptime(j["header"]["date"], "%d/%m/%y").date().isoformat()
    red = _num(j["header"]["reductor"])
    c = pd.DataFrame([{"data": d, "cod": x["cod"].strip(), "nome": x["asset"].strip(), "tipo": re.sub(r"\s+", " ", x["type"]).strip(),
                       "part": _num(x["part"]), "qtd": _num(x["theoricalQty"]), "redutor": red} for x in j["results"]])
    if abs(c.part.sum() - 100) > 0.05 or c.qtd.isna().any():
        raise RuntimeError(f"carteira da B3 com formato inesperado (soma das participações {c.part.sum():.3f})")
    antigo = pd.read_csv(ARQ_CARTEIRA, dtype={"data": str}) if ARQ_CARTEIRA.exists() else pd.DataFrame(columns=c.columns)
    pd.concat([antigo[antigo.data != d], c]).sort_values(["data", "cod"]).to_csv(ARQ_CARTEIRA, index=False)
    return c


def inicio_vigencia(d: date) -> date:
    """Início da carteira quadrimestral do Ibovespa que vale em d: primeira segunda-feira de janeiro, maio e setembro até 2026;
    segunda segunda-feira a partir de 2027 (aviso da B3 sobre o calendário de vigência; em jan/2027, 11/01)."""
    def inicio(ano: int, mes: int) -> date:
        seg = date(ano, mes, 1) + timedelta(days=(7 - date(ano, mes, 1).weekday()) % 7)
        return seg + timedelta(days=7) if ano >= 2027 else seg
    return max(i for i in (inicio(a, m) for a in (d.year - 1, d.year) for m in (1, 5, 9)) if i <= d)


def carteira_guardada(fechamento: str) -> tuple[pd.DataFrame, bool]:
    """Última carteira guardada, para quando a B3 não devolve a do dia. Devolve (carteira, exata).
    exata: é a do pregão seguinte ao fechamento, a mesma da conta de sempre. Senão, é de um pregão até o fechamento, na mesma vigência e com
    até MAX_DIAS_CARTEIRA pregões de atraso: as quantidades e o redutor seguem valendo (salvo evento da empresa e o ajuste de proventos).
    Erro quando nem isso vale: melhor um dia sem P/L do que um P/L errado."""
    c = pd.read_csv(ARQ_CARTEIRA, dtype={"data": str})
    d = c.data.max()
    cart = c[c.data == d].reset_index(drop=True)
    if d > fechamento:
        return cart, True
    dc, df = date.fromisoformat(d), date.fromisoformat(fechamento)
    atraso = int(np.busday_count(dc + timedelta(days=1), df + timedelta(days=1)))  # pregões depois da carteira (feriado conta)
    if inicio_vigencia(dc) != inicio_vigencia(df):
        raise RuntimeError(f"carteira do Ibovespa não lida na B3, e a guardada ({d}) é de antes da troca de {inicio_vigencia(df)}")
    if atraso > MAX_DIAS_CARTEIRA:
        raise RuntimeError(f"carteira do Ibovespa não lida na B3, e a guardada ({d}) tem {atraso} pregões de atraso (máximo {MAX_DIAS_CARTEIRA})")
    return cart, False


# ---------------------------------------------------------------- cadastro e proventos (B3)
def _emissor(raiz: str) -> dict | None:
    r = _get(URL_EMPRESA.format(_b64({"issuingCompany": raiz, "language": "pt-br"})), tentativas=2, timeout=TIMEOUT_B3)
    time.sleep(PAUSA)
    if r is None:
        return None
    j = r.json()
    return j[0] if isinstance(j, list) and j else None


def _detalhe(codigo_cvm: str) -> dict | None:
    r = _get(URL_DETALHE.format(_b64({"codeCVM": codigo_cvm, "language": "pt-br"})), tentativas=2, timeout=TIMEOUT_B3)
    time.sleep(PAUSA)
    return r.json() if r is not None else None


def _razao(prov: list[dict], isin_a: str | None, isin_b: str | None) -> float | None:
    """Mediana da razão entre o provento por papel de dois ISINs na mesma data-com, tipo e pagamento."""
    if not isin_a or not isin_b:
        return None
    a = {(p["lastDatePrior"], p["label"], p["paymentDate"]): _num(p["rate"]) for p in prov if p["isinCode"] == isin_a}
    b = {(p["lastDatePrior"], p["label"], p["paymentDate"]): _num(p["rate"]) for p in prov if p["isinCode"] == isin_b}
    r = [a[k] / b[k] for k in a if k in b and b[k] > 0]
    return float(np.median(r)) if r else None


def juntar_proventos(antigo: pd.DataFrame | None, novo: pd.DataFrame) -> pd.DataFrame:
    """Dentro da janela que a B3 devolve para cada papel, vale só a resposta de hoje: quando ela remarca o pagamento ou
    arredonda o valor, a versão velha contaria o mesmo provento duas vezes. O que é anterior à janela continua guardado."""
    novo = novo.dropna(subset=["isin", "data_com"])
    if antigo is not None:
        inicio = antigo["isin"].map(novo.groupby("isin").data_com.min())
        novo = pd.concat([antigo[inicio.isna() | (antigo.data_com < inicio)], novo])
    return novo.dropna(subset=["isin", "data_com"]).drop_duplicates(["isin", "data_com", "pagamento", "tipo", "valor"])


def _anterior(antigo: pd.DataFrame, chave: str, valor: str, campo: str) -> float | None:
    """Valor já guardado no cadastro, para quando a resposta de hoje não permite refazer a conta."""
    if antigo.empty:
        return None
    v = pd.to_numeric(antigo.loc[antigo[chave] == valor, campo], errors="coerce").dropna()
    return float(v.iloc[0]) if len(v) else None


def cadastro_e_proventos(cart: pd.DataFrame, hoje: date, orcamento_min: float = ORCAMENTO_B3_MIN) -> pd.DataFrame:
    """Cadastro das empresas do índice (código CVM, ações por papel) e proventos da B3, refeito a cada DIAS_CADASTRO dias. O que a B3 não
    responder a tempo fica com o valor já guardado."""
    antigo = pd.read_csv(ARQ_EMPRESAS, dtype=str) if ARQ_EMPRESAS.exists() else pd.DataFrame()
    refazer = antigo.empty or not set(cart.cod) <= set(antigo.cod) or (
        hoje - date.fromisoformat(antigo.atualizado.max()) > timedelta(days=DIAS_CADASTRO))
    linhas, provs, evs, falhas, adiadas = [], [], [], [], []
    inicio = time.monotonic()
    for raiz in sorted(set(cart.cod.str[:4])):
        # B3 lenta: para de consultar e deixa o resto para a próxima rodada, sem segurar a coleta macro inteira
        if orcamento_min > 0 and (time.monotonic() - inicio) / 60 > orcamento_min:
            adiadas.append(raiz)
            e = None
        else:
            e = _emissor(raiz)
        if not e:
            if raiz not in adiadas:
                falhas.append(raiz)
            if refazer and not antigo.empty:
                linhas += antigo[antigo.raiz == raiz].to_dict("records")  # sem resposta: mantém o cadastro anterior
            continue
        prov = e.get("cashDividends") or []
        provs += [{"isin": p["isinCode"], "data_com": _data_br(p["lastDatePrior"]), "pagamento": _data_br(p["paymentDate"]),
                   "tipo": p["label"].strip(), "valor": _num(p["rate"]), "referente": (p.get("relatedTo") or "").strip(),
                   "aprovado": _data_br(p["approvedOn"])} for p in prov]
        evs += [{"isin": v["isinCode"], "data_com": _data_br(v["lastDatePrior"]), "tipo": v["label"].strip(), "fator": _num(v["factor"])}
                for v in e.get("stockDividends") or [] if v["label"].strip() in ("DESDOBRAMENTO", "GRUPAMENTO", "BONIFICACAO")]
        if not refazer:
            continue
        det = _detalhe(e["codeCVM"]) or {}
        if not det.get("otherCodes") and not antigo.empty and set(cart.cod[cart.cod.str[:4] == raiz]) <= set(antigo.cod):
            linhas += antigo[antigo.raiz == raiz].to_dict("records")  # B3 sem resposta: mantém o cadastro anterior
            continue
        isins = {o["code"]: o["isin"] for o in det.get("otherCodes") or []}
        on = isins.get(raiz + "3")
        pn = next((isins[raiz + n] for n in "456" if raiz + n in isins), None)
        # direito econômico da preferencial em ações ordinárias: só conta quando é múltiplo (ex.: Iguatemi, PN = 3 ON);
        # o prêmio de 10% no dividendo da PN não muda a divisão do lucro
        r_pn = _razao(prov, pn, on)
        peso_pn = (round(r_pn, 2) if r_pn >= 1.5 else 1.0) if r_pn else _anterior(antigo, "raiz", raiz, "peso_pn") or 1.0
        for cod in cart.cod[cart.cod.str[:4] == raiz]:
            isin = isins.get(cod)
            if cod.endswith("11"):
                r = _razao(prov, isin, on)
                # ações ordinárias equivalentes por unit; sem provento em comum na resposta de hoje, vale a composição já guardada
                k = round(r) if r else _anterior(antigo, "cod", cod, "acoes_por_papel")
                if k is None:
                    print(f"  aviso: composição da unit {cod} não encontrada; o papel fica fora do P/L")
            elif cod[4:] in ("4", "5", "6"):
                k = peso_pn
            else:
                k = 1.0
            linhas.append({"cod": cod, "raiz": raiz, "codigo_cvm": str(int(e["codeCVM"])), "cnpj": det.get("cnpj"),
                           "nome": (det.get("tradingName") or e.get("tradingName") or "").strip(), "setor": det.get("industryClassification"),
                           "isin": isin, "acoes_por_papel": k, "peso_pn": peso_pn, "acoes_on_b3": _num(e.get("numberCommonShares")),
                           "acoes_pn_b3": _num(e.get("numberPreferredShares")), "atualizado": hoje.isoformat()})
    if falhas:
        print(f"  aviso: B3 sem cadastro para {', '.join(falhas)}")
    if adiadas:
        print(f"  aviso: B3 lenta; {len(adiadas)} empresas ficam para a próxima rodada ({', '.join(adiadas)})")
    emp = pd.DataFrame(linhas) if refazer else antigo
    if refazer:
        emp.to_csv(ARQ_EMPRESAS, index=False)
    novo = pd.DataFrame(provs, columns=["isin", "data_com", "pagamento", "tipo", "valor", "referente", "aprovado"])
    novo = juntar_proventos(pd.read_csv(ARQ_PROVENTOS, dtype={"valor": float}) if ARQ_PROVENTOS.exists() else None, novo)
    novo.sort_values(["isin", "data_com", "pagamento"]).to_csv(ARQ_PROVENTOS, index=False)
    ev = pd.DataFrame(evs, columns=["isin", "data_com", "tipo", "fator"])
    if ARQ_EVENTOS.exists():
        ev = pd.concat([pd.read_csv(ARQ_EVENTOS, dtype={"fator": float}), ev])
    ev.dropna(subset=["isin", "data_com"]).drop_duplicates(["isin", "data_com", "tipo", "fator"]).sort_values(["isin", "data_com"]).to_csv(ARQ_EVENTOS, index=False)
    return pd.read_csv(ARQ_EMPRESAS, dtype={"codigo_cvm": str, "acoes_por_papel": float})


# ---------------------------------------------------------------- lucros (CVM)
def _arquivos_cvm(hoje: date) -> list[tuple[str, int]]:
    y = hoje.year
    return [("ITR", y), ("DFP", y - 1)] + ([("ITR", y - 1), ("DFP", y - 2)] if hoje.month < 6 else [])


def _versoes_cvm(hoje: date) -> dict:
    v = {}
    for doc, ano in _arquivos_cvm(hoje):
        try:
            r = requests.head(URL_CVM.format(doc=doc, doc_m=doc.lower(), ano=ano), headers=CAB, timeout=60)
            v[f"{doc}{ano}"] = r.headers.get("Last-Modified") if r.status_code == 200 else None
        except requests.RequestException:
            v[f"{doc}{ano}"] = None
    return v


def _ler_zip(doc: str, ano: int) -> dict[str, pd.DataFrame]:
    r = _get(URL_CVM.format(doc=doc, doc_m=doc.lower(), ano=ano))
    if r is None:
        return {}
    z = zipfile.ZipFile(io.BytesIO(r.content))
    out = {}
    for parte in ("DRE_con", "DRE_ind", "composicao_capital"):
        nome = f"{doc.lower()}_cia_aberta_{parte}_{ano}.csv"
        if nome in z.namelist():
            out[parte] = pd.read_csv(z.open(nome), sep=";", encoding="latin1", dtype=str)
    return out


_ATRIB = re.compile(r"Atribu[íi]do\s+a(?:os)?\s+S[óo]cios\s+da\s+Empresa\s+Controladora", re.I)
_NAO_CONTR = re.compile(r"Atribu[íi]do\s+a(?:os)?\s+S[óo]cios\s+N[ãa]o\s+Controladores", re.I)
_LUCRO = re.compile(r"Lucro\s*(?:/|ou)?\s*Preju[íi]zo\s+(?:L[íi]quido\s+)?(?:Consolidado\s+)?do\s+Per[íi]odo", re.I)


def _lucro_doc(dre: pd.DataFrame, consolidado: bool) -> pd.DataFrame:
    """Lucro atribuído aos controladores (R$) por empresa, data de referência, exercício e início do período."""
    d = dre.copy()
    d["VL"] = pd.to_numeric(d.VL_CONTA, errors="coerce") * np.where(d.ESCALA_MOEDA.str.upper() == "MIL", 1000, 1)
    d["VERSAO"] = d.VERSAO.astype(int)
    d = d[d.VERSAO == d.groupby(["CD_CVM", "DT_REFER"]).VERSAO.transform("max")]
    nivel = d.CD_CONTA.str.count(r"\.")
    chave = ["CD_CVM", "CNPJ_CIA", "DT_REFER", "ORDEM_EXERC", "DT_INI_EXERC", "DT_FIM_EXERC"]
    total = d[d.DS_CONTA.str.contains(_LUCRO, na=False) & (nivel == 1)].drop_duplicates(chave)
    tot = total.set_index(chave).VL
    if not consolidado:
        return tot.rename("lucro").reset_index()
    # só as linhas dentro da conta do lucro do período: a mesma divisão também existe nas operações continuadas (3.09.01),
    # que o Banco do Brasil preenche com zero
    filhas = d[nivel == 2].merge(total[chave + ["CD_CONTA"]].rename(columns={"CD_CONTA": "conta_total"}), on=chave, how="left")
    filhas = filhas[filhas.conta_total.isna() | (filhas.CD_CONTA.str.rpartition(".")[0] == filhas.conta_total)]
    atr = filhas[filhas.DS_CONTA.str.contains(_ATRIB, na=False)].groupby(chave).VL.first()
    nc = filhas[filhas.DS_CONTA.str.contains(_NAO_CONTR, na=False)].groupby(chave).VL.first()
    t = pd.concat({"atr": atr, "nc": nc, "tot": tot}, axis=1)
    # algumas empresas preenchem o atribuído com zero e só o total; aí usa total − minoritários
    v = t.atr.where(t.atr.notna() & ((t.atr != 0) | (t.tot.fillna(0) == 0)), t.tot - t.nc.fillna(0))
    return v.rename("lucro").reset_index()


def lucros_cvm(hoje: date, forcar: bool = False) -> pd.DataFrame:
    """Lucro de 12 meses e número de ações de cada companhia (ITR e DFP da CVM). Só refaz quando a CVM publica versão nova."""
    vers = _versoes_cvm(hoje)
    if ARQ_LUCROS.exists() and ARQ_VERSOES.exists() and not forcar:
        antes = json.loads(ARQ_VERSOES.read_text())
        if all(vers.get(k) is None or vers.get(k) == antes.get(k) for k in vers):
            return pd.read_csv(ARQ_LUCROS, dtype={"codigo_cvm": str})
    lucro, cap = [], []
    for doc, ano in _arquivos_cvm(hoje):
        z = _ler_zip(doc, ano)
        if not z:
            continue
        for parte, cons in (("DRE_con", True), ("DRE_ind", False)):
            if parte in z:
                lucro.append(_lucro_doc(z[parte], cons).assign(doc=doc, base="consolidada" if cons else "individual"))
        if "composicao_capital" in z:
            cap.append(z["composicao_capital"].assign(doc=doc))
        print(f"  CVM {doc} {ano}: lido")
    if not lucro:
        raise RuntimeError("arquivos da CVM não lidos")
    L = pd.concat(lucro)
    L["CD_CVM"] = L.CD_CVM.astype(int).astype(str)
    # consolidada tem prioridade sobre a individual na mesma data
    L["pri"] = (L.base == "individual").astype(int)
    L = L.sort_values("pri").drop_duplicates(["CD_CVM", "DT_REFER", "doc", "ORDEM_EXERC", "DT_INI_EXERC", "DT_FIM_EXERC"])
    C = pd.concat(cap) if cap else pd.DataFrame()
    linhas = []
    for cvm, g in L.groupby("CD_CVM"):
        base_pref = "consolidada" if (g.base == "consolidada").any() else "individual"
        g = g[g.base == base_pref]
        ref = g.DT_REFER.max()
        ult = g[g.DT_REFER == ref]
        doc = ult.doc.iloc[0]
        ano_ref = int(ref[:4])
        ini_ano = f"{ano_ref}-01-01"

        def val(df, ordem, ini, fim):
            x = df[(df.ORDEM_EXERC == ordem) & (df.DT_INI_EXERC == ini) & (df.DT_FIM_EXERC == fim)].lucro
            return float(x.iloc[0]) if len(x) else np.nan

        if doc == "DFP":
            l12 = val(ult, "ÚLTIMO", ini_ano, ref)
            ytd = fy = ytd_ant = np.nan
        else:
            ytd = val(ult, "ÚLTIMO", ini_ano, ref)
            fim_ant = f"{ano_ref - 1}{ref[4:]}"
            ytd_ant = val(ult, "PENÚLTIMO", f"{ano_ref - 1}-01-01", fim_ant)
            dfp = g[(g.doc == "DFP") & (g.DT_REFER == f"{ano_ref - 1}-12-31")]
            fy = val(dfp, "ÚLTIMO", f"{ano_ref - 1}-01-01", f"{ano_ref - 1}-12-31")
            l12 = ytd + fy - ytd_ant
        acoes_on = acoes_pn = acoes_total = np.nan
        if not C.empty:
            # composição do capital não traz o código CVM; casa pelo CNPJ da DRE
            cc = C[(C.CNPJ_CIA == ult.CNPJ_CIA.iloc[0]) & (C.DT_REFER == ref) & (C.doc == doc)]
            if len(cc):
                cc = cc[cc.VERSAO.astype(int) == cc.VERSAO.astype(int).max()].iloc[0]
                q = lambda c: float(cc[c]) if pd.notna(cc[c]) and cc[c] != "" else 0.0
                acoes_on = q("QT_ACAO_ORDIN_CAP_INTEGR") - q("QT_ACAO_ORDIN_TESOURO")
                acoes_pn = q("QT_ACAO_PREF_CAP_INTEGR") - q("QT_ACAO_PREF_TESOURO")
                acoes_total = q("QT_ACAO_TOTAL_CAP_INTEGR")
        linhas.append({"codigo_cvm": cvm, "cnpj": ult.CNPJ_CIA.iloc[0], "dt_refer": ref, "doc": doc, "base": base_pref, "lucro_12m": l12, "lucro_ano": ytd,
                       "lucro_ano_ant": ytd_ant, "lucro_exercicio_ant": fy,
                       "acoes_on": acoes_on, "acoes_pn": acoes_pn, "acoes_total_cvm": acoes_total})
    out = pd.DataFrame(linhas)
    out.to_csv(ARQ_LUCROS, index=False)
    ARQ_VERSOES.write_text(json.dumps(vers, ensure_ascii=False, indent=1))
    return pd.read_csv(ARQ_LUCROS, dtype={"codigo_cvm": str})


# ---------------------------------------------------------------- indicadores
def _ibov_fechamento(ate: str | None = None) -> tuple[str, float]:
    m = pd.read_csv(ARQ_IBOV, index_col="data")["^BVSP"].dropna()
    if ate:
        m = m[m.index <= ate]
    return m.index[-1], float(m.iloc[-1])


def _juro_real_10a(ate: str) -> tuple[str | None, float]:
    if not ARQ_ETTJ.exists():
        return None, np.nan
    e = pd.read_csv(ARQ_ETTJ, dtype={"data": str})
    e = e[(e.data <= ate) & e.real.notna()]
    if e.empty:
        return None, np.nan
    ult = e[e.data == e.data.max()].sort_values("dias_uteis")
    return ult.data.iloc[0], float(np.interp(VERTICE_10A, ult.dias_uteis, ult.real))


def _commodity(setor: str, cod: str) -> bool:
    return cod not in PAPEIS_FORA_COMMODITIES and any(s in (setor or "") for s in SEGMENTOS_COMMODITIES)


def calcular(cart: pd.DataFrame, emp: pd.DataFrame, luc: pd.DataFrame, data_ibov: str | None = None) -> tuple[dict, pd.DataFrame]:
    """P/L, prêmio de risco e dividend yield do Ibovespa num fechamento. Devolve (linha do dia, detalhe por papel). Fórmulas em METODOLOGIA.md,
    "P/L, dividend yield e prêmio de risco"."""
    d_ib, ib = _ibov_fechamento(data_ibov)
    red = float(cart.redutor.iloc[0])
    valor_total = ib * red
    prov = pd.read_csv(ARQ_PROVENTOS, dtype={"valor": float})
    prov = prov[prov.tipo.isin(PROVENTOS_TIPOS)]
    ini12 = (date.fromisoformat(d_ib) - timedelta(days=365)).isoformat()
    p12 = prov[(prov.data_com > ini12) & (prov.data_com <= d_ib)].copy()
    # provento com data-com até a de um desdobramento/bonificação foi pago por ação antiga: divide pelo número de ações novas
    ev = pd.read_csv(ARQ_EVENTOS, dtype={"fator": float}) if ARQ_EVENTOS.exists() else pd.DataFrame(columns=["isin", "data_com", "tipo", "fator"])
    ev = ev[ev.data_com <= d_ib].assign(mult=lambda e: np.where(e.tipo == "GRUPAMENTO", e.fator, 1 + e.fator / 100))
    p12["ajuste"] = [float(np.prod(ev.mult[(ev["isin"] == i) & (ev.data_com >= dc)])) for i, dc in zip(p12["isin"], p12.data_com)]
    p12["valor_aj"] = p12.valor / p12.ajuste
    prov_mes = p12.copy()
    p12 = p12.valor_aj.groupby(p12["isin"]).sum()
    x = cart.merge(emp[["cod", "codigo_cvm", "nome", "setor", "isin", "acoes_por_papel", "peso_pn", "acoes_on_b3", "acoes_pn_b3"]], on="cod", how="left", suffixes=("_b3", ""))
    x = x.merge(luc, on="codigo_cvm", how="left")
    x["valor"] = x.part / 100 * valor_total                      # Σ = Ibovespa × redutor
    x["preco"] = x.valor / x.qtd
    # parte dos formulários da CVM informa as ações em milhares: confere com o total da B3 e corrige a escala
    tot_b3 = x.acoes_on_b3 + x.acoes_pn_b3.fillna(0)
    esc = np.where((tot_b3 / x.acoes_total_cvm).between(500, 2000), 1000.0, 1.0)
    x["acoes_equiv"] = (x.acoes_on + x.peso_pn * x.acoes_pn.fillna(0)) * esc   # em circulação, em ordinárias equivalentes
    x["lpa"] = x.lucro_12m / x.acoes_equiv * x.acoes_por_papel
    x["lucro"] = x.qtd * x.lpa
    x["dps"] = x["isin"].map(p12).fillna(0.0)
    x["proventos"] = x.qtd * x.dps
    x["pl"] = np.where(x.lucro > 0, x.valor / x.lucro, np.nan)
    x["dy"] = x.proventos / x.valor * 100
    x["commodity"] = [_commodity(s, c) for s, c in zip(x.setor, x.cod)]
    ok = x.lucro.notna()
    d_j, jr = _juro_real_10a(d_ib)

    def agrega(m):
        v, l = x.loc[m & ok, "valor"].sum(), x.loc[m & ok, "lucro"].sum()
        return v / l if l > 0 else np.nan

    pl = agrega(pd.Series(True, index=x.index))
    ey = 100 / pl
    res = {"data": d_ib, "data_carteira": cart.data.iloc[0], "ibov": round(ib, 0), "pl": round(pl, 2),
           "pl_sem_commodities": round(agrega(~x.commodity), 2), "pl_commodities": round(agrega(x.commodity), 2),
           "pl_mediana": round(float(np.nanmedian(x.pl)), 2),
           "pl_sem_extremos": round(agrega(x.pl.between(0, PL_TETO)), 2),
           "peso_extremos": round(x.loc[~x.pl.between(0, PL_TETO), "part"].sum(), 2),
           "lucro_preco": round(ey, 3), "dy": round(x.proventos.sum() / valor_total * 100, 3),
           "juro_real_10a": round(jr, 3) if np.isfinite(jr) else None, "data_juro": d_j,
           "premio": round(ey - jr, 3) if np.isfinite(jr) else None,
           "papeis": int(len(x)), "peso_com_balanco": round(x.loc[ok, "part"].sum(), 2),
           "peso_prejuizo": round(x.loc[x.lucro < 0, "part"].sum(), 2), "papeis_prejuizo": int((x.lucro < 0).sum()),
           "peso_commodities": round(x.loc[x.commodity, "part"].sum(), 2)}
    qtd_isin = x.groupby("isin").qtd.sum()
    dy_mes = (prov_mes.valor_aj * prov_mes["isin"].map(qtd_isin).fillna(0)).groupby(prov_mes.data_com.str[:7]).sum() / valor_total * 100
    res["_dy_mes"] = dy_mes.round(3)
    det = x[["cod", "nome", "setor", "isin", "part", "preco", "lpa", "pl", "dy", "lucro_12m", "acoes_equiv", "acoes_por_papel",
             "dt_refer", "doc", "base", "commodity", "codigo_cvm"]].assign(data=d_ib)
    return res, det


def atualizar(hoje: date | None = None, forcar_cvm: bool = False) -> int:
    """Rotina do P/L do Ibovespa: carteira, cadastro, lucros e cálculo do dia; grava pl_ibovespa.csv, pl_empresas.csv e pl_proventos_mes.csv."""
    hoje = hoje or date.today()
    PASTA.mkdir(parents=True, exist_ok=True)
    try:
        cart, exata = carteira(), True
        emp = cadastro_e_proventos(cart, hoje)
    except RuntimeError as e:  # B3 fora ou recusando (403 desde 31/12/2026): sem insistir no cadastro, que é do mesmo endereço
        cart, exata = carteira_guardada(_ibov_fechamento()[0])
        print(f"  aviso: {e}; uso a carteira guardada de {cart.data.iloc[0]} e o cadastro guardado")
        emp = pd.read_csv(ARQ_EMPRESAS, dtype={"codigo_cvm": str, "acoes_por_papel": float})
    luc = lucros_cvm(hoje, forcar_cvm)
    # a participação de cada papel na carteira de um dia usa os preços do fechamento anterior: o Ibovespa tem de ser o desse fechamento;
    # com a carteira de um pregão já passado, vale o último fechamento
    res, det = calcular(cart, emp, luc, (date.fromisoformat(cart.data.iloc[0]) - timedelta(days=1)).isoformat() if exata else None)
    if not exata:  # data_carteira <= data marca a linha para a página
        res.update(dict.fromkeys(DEPENDEM_DO_PESO))
        print(f"  aviso: P/L de {res['data']} com a carteira de {res['data_carteira']}; divisões por peso ficam ausentes")
    sem = det[det.lpa.isna()].cod.tolist()
    if sem:
        print(f"  aviso: sem lucro da CVM para {', '.join(sem)} (ficam fora do P/L)")
    dy_mes = res.pop("_dy_mes")
    dy_mes.rename_axis("mes").rename("dy").reset_index().assign(data=res["data"]).to_csv(ARQ_DY_MES, index=False)
    novo = pd.DataFrame([res])
    if ARQ_PL.exists():
        antigo = pd.read_csv(ARQ_PL, dtype={"data": str})
        novo = pd.concat([antigo[antigo.data != res["data"]], novo])
    novo.sort_values("data").to_csv(ARQ_PL, index=False)
    if exata:  # o detalhe por papel depende dos preços de cada um: fica o da última carteira lida
        det.round({"preco": 2, "lpa": 4, "pl": 2, "dy": 2}).to_csv(ARQ_DETALHE, index=False)
    print(f"  P/L do Ibovespa em {res['data']}: {res['pl']:.1f}x (sem commodities {res['pl_sem_commodities']}), "
          f"DY {res['dy']:.1f}%, prêmio {res['premio']} p.p.")
    return 0


if __name__ == "__main__":
    sys.exit(atualizar(forcar_cvm="cvm" in sys.argv[1:]))
