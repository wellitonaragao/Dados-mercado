"""Coleta da etapa 07 (Global Macro): EUA detalhado, fiscal americano e comparações entre economias.

Fontes, todas públicas e gratuitas, testadas de fato por sondas no GitHub Actions em 14/12/2026:
- Tesouro americano, Fiscal Data API (domínio público, sem chave): dívida diária (Debt to the Penny), receitas,
  despesas e déficit mensais (Monthly Treasury Statement, tabela 1), despesa com juros, taxa média da dívida,
  resultados de leilões e leilões anunciados.
- Tesouro americano, TIC: principais detentores estrangeiros de Treasuries (tabela 5, 13 meses; acumulada aqui).
- OCDE (Main Economic Indicators, DF_KEI; Contas Nacionais Trimestrais, DF_QNA_EXPENDITURE_GROWTH_OECD): desemprego,
  produção industrial, juros de 3 meses e de 10 anos, PIB trimestral. Eurostat: desemprego e PIB da Zona do Euro.
- BIS: crédito ao setor privado não financeiro (% do PIB, WS_TC), câmbio contra o dólar (WS_XRU) e câmbio real
  efetivo (WS_EER).
- FMI, DataMapper (World Economic Outlook): conta corrente e desemprego anuais e, só para a Zona do Euro, dívida,
  resultado nominal, PIB e inflação (os demais países já estão em dados/fiscal/fmi_pares.csv); cada edição nova
  fica guardada com a data em que foi vista.
- Banco Mundial (WDI, CC BY 4.0): reservas internacionais totais, anuais.

As séries do FRED da etapa (JOLTS, salários, consumo real, produção industrial, crédito, PIB nominal, detentores
estrangeiros, conta do Tesouro no Fed, TIPS de 5 e 30 anos e inflação implícita de 5 anos) entram no dicionário
macro.FRED e vão para dados/macro/externo_fred.csv com as demais.

Saídas em dados/global/. Uma fonte com problema não apaga o arquivo antigo nem derruba as outras. Nenhum dado
ausente vira zero: o período fica fora do arquivo.
"""
from __future__ import annotations

import io
import json
import re
import sys
import time
from datetime import date, timedelta
from pathlib import Path

import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import hoje_brasilia  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
PASTA = RAIZ / "dados" / "global"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
FD = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service"
OCDE = "https://sdmx.oecd.org/public/rest/data/"
BIS = "https://stats.bis.org/api/v2/data/dataflow/BIS/"

# economias do módulo: código ISO-3 (OCDE, FMI, Banco Mundial) e ISO-2 (BIS)
PAISES = {"USA": ("US", "EUA"), "EA20": ("XM", "Zona do Euro"), "CHN": ("CN", "China"), "JPN": ("JP", "Japão"),
          "GBR": ("GB", "Reino Unido"), "BRA": ("BR", "Brasil"), "MEX": ("MX", "México"), "CHL": ("CL", "Chile"),
          "COL": ("CO", "Colômbia"), "IND": ("IN", "Índia")}
PRIORIDADE = ["USA", "EA20", "CHN", "JPN", "GBR", "BRA"]
FMI_COD = {"EA20": "EURO"}  # o FMI chama a Zona do Euro de EURO
BM_COD = {"EA20": "EMU"}    # o Banco Mundial, de EMU
# Dívida, resultado nominal, PIB e inflação média do FMI já vêm em dados/fiscal/fmi_pares.csv (scripts/fiscal.py) para os
# países; aqui só entra o que falta: conta corrente e desemprego de todos e os quatro indicadores da Zona do Euro.
FMI_IND = {"BCA_NGDPD": "conta_corrente", "LUR": "desemprego"}
FMI_SO_EURO = {"GGXWDG_NGDP": "divida_bruta", "GGXCNL_NGDP": "resultado_nominal", "NGDP_RPCH": "pib_real", "PCPIPCH": "inflacao_media"}

MESES = {m: i for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August",
                                    "September", "October", "November", "December"], 1)}


def _get(url: str, tentativas: int = 4, **kw) -> requests.Response:
    motivo = "sem resposta"
    for i in range(tentativas):
        try:
            r = requests.get(url, headers=CAB, timeout=(20, 180), **kw)
            if r.status_code == 200:
                return r
            motivo = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            motivo = type(e).__name__
        time.sleep(5 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url[:120]} ({motivo})")


def _gravar(nome: str, df: pd.DataFrame, ordem: list[str]) -> None:
    """Grava só se vier algo; um arquivo antigo nunca é trocado por um vazio."""
    if df.empty:
        raise RuntimeError(f"{nome}: a fonte respondeu sem linhas; arquivo antigo mantido")
    PASTA.mkdir(parents=True, exist_ok=True)
    df.sort_values(ordem).to_csv(PASTA / nome, index=False)


def _fd(endpoint: str, params: dict) -> list[dict]:
    """Fiscal Data: junta todas as páginas."""
    linhas, pag = [], 1
    while True:
        p = {**params, "page[size]": 10000, "page[number]": pag}
        j = _get(FD + endpoint, params=p).json()
        linhas += j.get("data", [])
        if pag >= (j.get("meta", {}).get("total-pages") or 1):
            return linhas
        pag += 1


def _num(x) -> float | None:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v


# ---------------------------------------------------------------- Tesouro americano
def divida_eua() -> None:
    d = pd.DataFrame(_fd("/v2/accounting/od/debt_to_penny", {"fields": "record_date,tot_pub_debt_out_amt,debt_held_public_amt"}))
    out = pd.DataFrame({"data": d.record_date, "divida_total": d.tot_pub_debt_out_amt.map(_num) / 1e9,
                        "divida_publico": d.debt_held_public_amt.map(_num) / 1e9}).dropna(subset=["divida_total"])
    _gravar("tesouro_divida.csv", out.round(3), ["data"])
    print(f"  Tesouro EUA, dívida: até {out.data.max()}")


def mts_mensal(linhas: list[dict]) -> pd.DataFrame:
    """Do Monthly Treasury Statement (tabela 1, linhas MTH), o mês de referência de cada publicação.

    Cada publicação (record_date = último dia do mês) repete os meses do ano fiscal anterior e do corrente; o mês da
    publicação aparece duas vezes quando o ano fiscal virou (ex.: novembro do ano fiscal anterior e o atual). O do ano
    corrente é o de maior src_line_nbr. Receita, despesa e déficit em US$ bilhões; déficit positivo = gasto maior que receita.
    """
    d = pd.DataFrame(linhas)
    if d.empty:
        return pd.DataFrame(columns=["mes", "receitas", "despesas", "deficit"])
    d["rd"] = pd.to_datetime(d.record_date)
    d["m"] = d.classification_desc.map(MESES)
    d["src"] = pd.to_numeric(d.src_line_nbr, errors="coerce")
    d = d[d.m == d.rd.dt.month].sort_values(["rd", "src"]).groupby("rd").tail(1)
    out = pd.DataFrame({"mes": d.rd.dt.strftime("%Y-%m-01"), "receitas": d.current_month_gross_rcpt_amt.map(_num) / 1e9,
                        "despesas": d.current_month_gross_outly_amt.map(_num) / 1e9, "deficit": d.current_month_dfct_sur_amt.map(_num) / 1e9})
    return out.dropna().round(3).reset_index(drop=True)


def mts() -> None:
    out = mts_mensal(_fd("/v1/accounting/mts/mts_table_1", {"filter": "record_type_cd:eq:MTH",
                         "fields": "record_date,classification_desc,current_month_gross_rcpt_amt,current_month_gross_outly_amt,current_month_dfct_sur_amt,src_line_nbr"}))
    _gravar("tesouro_mts.csv", out, ["mes"])
    print(f"  Tesouro EUA, receitas e despesas: {len(out)} meses, até {out.mes.max()[:7]}")


def juros_eua() -> None:
    d = pd.DataFrame(_fd("/v2/accounting/od/interest_expense", {"fields": "record_date,expense_catg_desc,month_expense_amt"}))
    d["valor"] = d.month_expense_amt.map(_num)
    g = d.dropna(subset=["valor"]).groupby(["record_date", "expense_catg_desc"]).valor.sum().reset_index()
    out = pd.DataFrame({"mes": g.record_date.str[:7] + "-01", "categoria": g.expense_catg_desc, "valor": (g.valor / 1e9).round(3)})
    _gravar("tesouro_juros.csv", out, ["mes", "categoria"])
    d = pd.DataFrame(_fd("/v2/accounting/od/avg_interest_rates", {"filter": "security_type_desc:eq:Marketable",
                         "fields": "record_date,security_desc,avg_interest_rate_amt"}))
    tx = pd.DataFrame({"mes": d.record_date.str[:7] + "-01", "titulo": d.security_desc.str.replace("TotalMarketable", "Total Marketable"),
                       "taxa": d.avg_interest_rate_amt.map(_num)}).dropna().drop_duplicates(["mes", "titulo"], keep="last")
    _gravar("tesouro_taxa_media.csv", tx, ["mes", "titulo"])
    print(f"  Tesouro EUA, juros da dívida: até {out.mes.max()[:7]}")


CAMPOS_LEILAO = ["auction_date", "issue_date", "security_type", "security_term", "inflation_index_security", "floating_rate",
                 "cash_management_bill_cmb", "reopening", "high_yield", "high_investment_rate", "high_discnt_rate", "bid_to_cover_ratio",
                 "offering_amt", "total_accepted", "comp_accepted", "indirect_bidder_accepted", "direct_bidder_accepted", "primary_dealer_accepted"]


URL_RESULTADO = "https://fiscaldata.treasury.gov/static-data/published-reports/auctions-query/results/R_{:%Y%m%d}_{}.pdf"
PARADA_DIAS = 7   # há leilão toda semana: mais que isso sem resultado na base é a base parada
N_POR_DIA = 7     # comunicados de um mesmo dia são numerados a partir de 1
MINUTOS_PDF = 6   # a tarefa inteira tem 12 min (macro.py); o que ficar para trás já está gravado de antes ou fica para a próxima
FALHAS_SEGUIDAS = 2  # número de comunicado que não existe demora a responder: dois seguidos encerram o dia
_COMPRADORES = {"primary_dealer_accepted": "Primary Dealers", "direct_bidder_accepted": "Direct Bidders",
                "indirect_bidder_accepted": "Indirect Bidders"}


def ler_resultado(txt: str) -> dict | None:
    """Uma linha no formato do auctions_query a partir do texto de um comunicado "Treasury Auction Results". Valores em US$ bilhões.
    Devolve None se faltar o essencial ou se o bid-to-cover não bater com a divisão que o próprio comunicado mostra."""
    def um(padrao):
        m = re.search(padrao, txt)
        return m.group(1).strip() if m else None

    def valor(x):
        return float(x.replace(",", ""))

    def data(padrao):
        x = um(padrao + r"\s*:?\s*(\d\d/\d\d/\d{4})")
        return f"{x[6:]}-{x[:2]}-{x[3:5]}" if x else None

    prazo = um(r"Security Term\D{0,3}?(\d+-(?:Year|Month|Week|Day)(?:\s+\d+-Month)?)")
    descricao = um(r"Security Description[ \t]*([^\n.]+)") or um(r"Term and Type of Security[ \t]*([^\n.]+)") or ""
    tipo = um(r"Security Type\s*(Bill|Note|Bond|CMB)") or next((t for t in ("Bill", "Note", "Bond") if t in descricao), None)
    oferta = um(r"Offering Amount\s*\(\$\)\D{0,3}?([\d,]{7,})")
    taxa = um(r"(?<!at )\bHigh\d?[ \t]*(-?\d+\.\d{3})")
    cobertura = re.search(r"Bid-to-Cover Ratio:\s*\$([\d,]+)\s*/\s*\$([\d,]+)\s*=\s*(\d+\.\d+)", txt)
    leilao, emissao = data("For Immediate Release"), data(r"(?<!Original )Issue Date")
    frn = "FRN" in descricao or "Floating" in descricao
    if not (prazo and tipo and oferta and cobertura and leilao and emissao and (taxa or frn)):
        return None
    pedidos, aceito, bc = valor(cobertura[1]), valor(cobertura[2]), float(cobertura[3])
    if not aceito or abs(pedidos / aceito - bc) > 0.01:
        return None
    if prazo.endswith("-Day") and int(prazo.split("-")[0]) % 7 == 0:  # a base usa semanas: "28-Day" é "4-Week"
        prazo = f"{int(prazo.split('-')[0]) // 7}-Week"
    original = data("Original Issue Date")
    # o total geral inclui o que o Fed (SOMA) rolou, como o total_accepted da base
    total = max([valor(x) for x in re.findall(r"Par Awarded\d?\s+([\d,]{7,})", txt)] + [aceito])
    taxa = None if frn else float(taxa)
    linha = {"auction_date": leilao, "issue_date": emissao, "security_type": tipo, "security_term": prazo,
             "inflation_index_security": "Yes" if "TIPS" in descricao or "Inflation" in descricao else "No",
             "floating_rate": "Yes" if frn else "No",
             "cash_management_bill_cmb": "Yes" if "CMB" in descricao or "Cash Management" in descricao else "No",
             "reopening": "Yes" if original and original != emissao else "No",
             "high_yield": None if tipo in ("Bill", "CMB") else taxa,
             "high_investment_rate": float(x) if (x := um(r"\bInvestment\s*(?:Rate)?\d?[ \t]*(\d+\.\d{3})")) else None,
             "high_discnt_rate": taxa if tipo in ("Bill", "CMB") else None,
             "bid_to_cover_ratio": bc, "offering_amt": round(valor(oferta) / 1e9, 4), "total_accepted": round(total / 1e9, 4)}
    # quadro de compradores: (não competitivo, competitivo) oferecido e aceito, numa linha só ou um quadro depois do outro
    aceitos = {}
    for col, nome in _COMPRADORES.items():
        # o texto do PDF vem com pontos de preenchimento e a nota de rodapé colada no nome ("Primary Dealers4 0 53,...")
        restos = re.findall(rf"{nome}\d?([^A-Za-z\n]*)", txt)
        linhas = [re.findall(r"\d{1,3}(?:,\d{3})+|(?<![\d,])0(?![\d,])", m.replace(".", " ")) for m in restos]
        linhas = [n for n in linhas if len(n) in (2, 4)]
        if linhas:
            aceitos[col] = valor(linhas[-1][-1])
    # só vale se os três fecharem com o total aceito; senão ficam vazios (não se estima)
    if len(aceitos) == 3 and 0.5 * aceito <= sum(aceitos.values()) <= aceito * 1.0001:
        linha |= {k: round(v / 1e9, 4) for k, v in aceitos.items()}
        linha["comp_accepted"] = round(sum(aceitos.values()) / 1e9, 4)
    return linha


def resultados_pdf(dias: list[date]) -> list[dict]:
    """Comunicados de resultado (PDF) publicados pelo Tesouro no Fiscal Data, para os dias que a base de consulta não traz."""
    from pypdf import PdfReader
    linhas, ilegiveis, fim = [], [], time.monotonic() + MINUTOS_PDF * 60
    for dia in dias:
        if time.monotonic() > fim:
            print(f"  aviso: comunicados de leilão: tempo esgotado antes de {dia}; o resto fica para a próxima rodada")
            break
        seguidas = 0
        for n in range(1, N_POR_DIA + 1):
            if seguidas >= FALHAS_SEGUIDAS:
                break
            url = URL_RESULTADO.format(dia, n)
            try:
                r = requests.get(url, headers=CAB, timeout=(5, 8))
                if r.status_code != 200 or not r.content.startswith(b"%PDF"):
                    seguidas += 1
                    continue
                seguidas = 0
                paginas = PdfReader(io.BytesIO(r.content)).pages
                linha = None
                for modo in ("plain", "layout"):  # o quadro de compradores às vezes só sai inteiro num dos dois
                    txt = "\n".join(p.extract_text(extraction_mode=modo) for p in paginas)
                    lida = ler_resultado(txt)
                    linha = lida if linha is None or (lida and "comp_accepted" in lida) else linha
                    if linha and "comp_accepted" in linha:
                        break
            except Exception as e:  # noqa: BLE001
                seguidas += 1
                if not isinstance(e, requests.RequestException):
                    print(f"  aviso: comunicado {url[-18:]}: {type(e).__name__}")
                continue
            if linha is None or linha["auction_date"] != dia.isoformat() or "comp_accepted" not in linha:
                if not ilegiveis:  # o quadro de compradores do primeiro que não saiu inteiro, para acertar a leitura
                    print(f"  aviso: comunicado {url[-18:]} lido em parte; trecho do texto:\n{txt[max(txt.find('RESULTS'), 0):][:3000]}")
                ilegiveis.append(url[-18:])
            if linha and linha["auction_date"] == dia.isoformat():
                linhas.append(linha)
    print(f"  Tesouro EUA, comunicados de leilão: {len(linhas)} lidos; {len(ilegiveis)} incompletos {ilegiveis[:8]}")
    return linhas


def dias_a_ler(extra: pd.DataFrame, ultimo: date, hoje: date) -> list[date]:
    """Dias úteis depois da base, do mais novo para o mais antigo: primeiro os recentes e os que não têm nada gravado,
    depois os que ficaram sem a fatia por comprador. Dia já completo não é lido de novo."""
    dias = [d.date() for d in pd.bdate_range(ultimo + timedelta(days=1), hoje)][::-1]
    gravados = {date.fromisoformat(k): g.comp_accepted.notna().all() for k, g in extra.groupby("auction_date")}
    novos = [d for d in dias if d not in gravados or d >= hoje - timedelta(days=4)]
    return novos + [d for d in dias if d not in novos and not gravados[d]]


def completar_leiloes(api: pd.DataFrame) -> pd.DataFrame:
    """Acrescenta à base o que veio depois do último resultado dela: o que já estava gravado e, com a base parada, os comunicados."""
    ultimo, hoje = date.fromisoformat(api.auction_date.max()), hoje_brasilia()
    f = PASTA / "tesouro_leiloes.csv"
    velho = pd.read_csv(f) if f.exists() else pd.DataFrame(columns=CAMPOS_LEILAO)
    extra = velho[velho.auction_date > ultimo.isoformat()]
    if (hoje - ultimo).days > PARADA_DIAS:
        novos = pd.DataFrame(resultados_pdf(dias_a_ler(extra, ultimo, hoje)), columns=CAMPOS_LEILAO)
        extra = pd.concat([x for x in (extra, novos) if len(x)] or [extra]).drop_duplicates(
            ["auction_date", "security_type", "security_term"], keep="last")
    return pd.concat([api[CAMPOS_LEILAO], extra[CAMPOS_LEILAO]], ignore_index=True) if len(extra) else api[CAMPOS_LEILAO]


def leiloes_eua() -> None:
    d = pd.DataFrame(_fd("/v1/accounting/od/auctions_query", {"filter": "auction_date:gte:2000-01-01", "fields": ",".join(CAMPOS_LEILAO)}))
    d = d.replace("null", pd.NA)
    d = d[d.bid_to_cover_ratio.notna()]  # só leilões já realizados
    for c in CAMPOS_LEILAO[8:]:
        d[c] = pd.to_numeric(d[c], errors="coerce")
    for c in ["offering_amt", "total_accepted", "comp_accepted", "indirect_bidder_accepted", "direct_bidder_accepted", "primary_dealer_accepted"]:
        d[c] = (d[c] / 1e9).round(4)
    d = completar_leiloes(d)
    _gravar("tesouro_leiloes.csv", d, ["auction_date", "security_type", "security_term"])
    # Anunciados e ainda sem resultado na fonte: linhas do auctions_query sem bid-to-cover mais o upcoming_auctions,
    # só com data de leilão depois do último resultado publicado (o upcoming_auctions também devolve anúncios antigos).
    ultimo = d.auction_date.max()
    a = pd.DataFrame(_fd("/v1/accounting/od/auctions_query", {"filter": f"auction_date:gt:{ultimo}"}))
    try:
        u = pd.DataFrame(_fd("/v1/accounting/od/upcoming_auctions", {}))
    except Exception as e:  # noqa: BLE001
        print(f"  aviso: upcoming_auctions: {e}")
        u = pd.DataFrame()
    cols = ["security_type", "security_term", "reopening", "offering_amt", "announcemt_date", "auction_date", "issue_date"]
    p = pd.concat([x.reindex(columns=cols) for x in (a, u) if not x.empty], ignore_index=True) if not (a.empty and u.empty) else pd.DataFrame(columns=cols)
    if not p.empty:
        p = p.replace("null", pd.NA)
        hoje = hoje_brasilia().isoformat()
        p = p[(p.auction_date > ultimo) & (p.auction_date >= hoje)]  # a base atrasa; anúncio com data passada não é agenda
        p["offering_amt"] = (pd.to_numeric(p.offering_amt, errors="coerce") / 1e9).round(3)
        p = p.sort_values("offering_amt", na_position="first").drop_duplicates(["auction_date", "security_type", "security_term"], keep="last")
        p = p.sort_values(["auction_date", "security_type", "security_term"])
    if not p.empty:
        p[cols].to_csv(PASTA / "tesouro_leiloes_anunciados.csv", index=False)
    elif (PASTA / "tesouro_leiloes_anunciados.csv").exists():
        (PASTA / "tesouro_leiloes_anunciados.csv").unlink()  # nada anunciado à frente: não deixar lista velha
    print(f"  Tesouro EUA, leilões: {len(d)} realizados desde 2000, {len(p)} anunciados sem resultado")


def tic_tabela(txt: str) -> pd.DataFrame:
    """Tabela 5 do TIC (texto separado por tabulação): país × mês, US$ bilhões."""
    linhas = [l.split("\t") for l in txt.splitlines()]
    cab = next((l for l in linhas if l and l[0].strip() == "Country"), None)
    if not cab:
        return pd.DataFrame(columns=["mes", "pais", "valor"])
    meses = [c.strip() for c in cab[1:] if c.strip()]
    out = []
    for l in linhas[linhas.index(cab) + 1:]:
        if not l or not l[0].strip() or len(l) < 2:
            continue
        nome = l[0].strip()
        for m, v in zip(meses, l[1:]):
            x = _num(v.strip().replace(",", ""))
            if x is not None:
                out.append((m + "-01", nome, x))
    return pd.DataFrame(out, columns=["mes", "pais", "valor"])


def tic() -> None:
    novo = tic_tabela(_get("https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt").text)
    c = PASTA / "tic_detentores.csv"
    if c.exists():  # acumula: a tabela só traz 13 meses; o valor novo de um mês revisado substitui o antigo
        ant = pd.read_csv(c)
        novo = pd.concat([ant, novo]).drop_duplicates(["mes", "pais"], keep="last")
    _gravar("tic_detentores.csv", novo, ["mes", "pais"])
    print(f"  TIC: {novo.pais.nunique()} linhas por país, até {novo.mes.max()[:7]}")


# ---------------------------------------------------------------- OCDE e Eurostat
# Inflação cheia (BIS, dados/macro/inflacao_paises.csv) e juro básico (BIS, juros_bancos_centrais.csv) já são coletados
# por scripts/mundo.py e scripts/global_dados.py; aqui entram desemprego, produção industrial, juros de mercado e PIB.
KEI = {("UNEMP", "PT_LF", "_T", "Y", "_Z"): "desemprego", ("PRVM", "GR", "BTE", "Y", "GY"): "producao_industrial",
       ("IRLT", "PA", "_Z", "_Z", "_Z"): "juro_10a", ("IR3TIB", "PA", "_Z", "_Z", "_Z"): "juro_3m"}
EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"


def _eurostat(tabela: str, filtro: str, indicador: str) -> pd.DataFrame:
    j = _get(f"{EUROSTAT}{tabela}?{filtro}").json()
    inv = {v: t for t, v in j["dimension"]["time"]["category"]["index"].items()}
    linhas = []
    for i, v in j.get("value", {}).items():
        t = inv[int(i)]
        if "-Q" in t:
            t = t[:4] + "-" + {"1": "01", "2": "04", "3": "07", "4": "10"}[t[-1]]
        linhas.append(("EA20", t[:7] + "-01", indicador, v, "Eurostat"))
    return pd.DataFrame(linhas, columns=["pais", "periodo", "indicador", "valor", "fonte"])


def ocde() -> None:
    areas = "+".join(PAISES)
    partes = []
    txt = _get(f"{OCDE}OECD.SDD.STES,DSD_KEI@DF_KEI,4.0/{areas}.M.UNEMP+PRVM+IRLT+IR3TIB.....?startPeriod=2000-01&format=csv").text
    k = pd.read_csv(io.StringIO(txt), dtype=str)
    k["ind"] = [KEI.get(t) for t in zip(k.MEASURE, k.UNIT_MEASURE, k.ACTIVITY, k.ADJUSTMENT, k.TRANSFORMATION)]
    k = k[k.ind.notna()]
    partes.append(pd.DataFrame({"pais": k.REF_AREA, "periodo": k.TIME_PERIOD + "-01", "indicador": k.ind,
                                "valor": pd.to_numeric(k.OBS_VALUE, errors="coerce"), "fonte": "OCDE"}))
    time.sleep(5)  # a OCDE limita pedidos seguidos
    txt = _get(f"{OCDE}OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD,1.1/Q.Y.{areas}.S1.S1.B1GQ._Z._Z._Z.PC.L.G1+GY.?startPeriod=2000-Q1&format=csv").text
    q = pd.read_csv(io.StringIO(txt), dtype=str)
    tri = q.TIME_PERIOD.str[:4] + "-" + q.TIME_PERIOD.str[-1].map({"1": "01", "2": "04", "3": "07", "4": "10"}) + "-01"
    partes.append(pd.DataFrame({"pais": q.REF_AREA, "periodo": tri, "indicador": q.TRANSFORMATION.map({"G1": "pib_tt", "GY": "pib_aa"}),
                                "valor": pd.to_numeric(q.OBS_VALUE, errors="coerce"), "fonte": "OCDE"}))
    # Zona do Euro: a OCDE não traz desemprego nem PIB trimestral da área; vêm do Eurostat
    for tab_, filtro, ind in [("une_rt_m", "geo=EA21&s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT&sinceTimePeriod=2000-01", "desemprego"),
                              ("namq_10_gdp", "geo=EA20&s_adj=SCA&na_item=B1GQ&unit=CLV_PCH_PRE&sinceTimePeriod=2000-Q1", "pib_tt"),
                              ("namq_10_gdp", "geo=EA20&s_adj=SCA&na_item=B1GQ&unit=CLV_PCH_SM&sinceTimePeriod=2000-Q1", "pib_aa")]:
        try:
            partes.append(_eurostat(tab_, filtro, ind))
        except Exception as e:  # a parte da OCDE continua valendo
            print(f"  aviso: Eurostat {tab_} ({ind}) falhou: {e}")
    out = pd.concat(partes).dropna()
    out["valor"] = out.valor.astype(float).round(4)
    _gravar("paises_indicadores.csv", out[["pais", "periodo", "indicador", "valor", "fonte"]], ["indicador", "pais", "periodo"])
    print(f"  OCDE e Eurostat: {out.indicador.nunique()} indicadores, {out.pais.nunique()} economias")


# ---------------------------------------------------------------- BIS
def _bis(q: str) -> pd.DataFrame:
    return pd.read_csv(io.StringIO(_get(BIS + q).text))


def bis() -> None:
    iso2 = "+".join(v[0] for v in PAISES.values())
    volta = {v[0]: k for k, v in PAISES.items()}
    c = _bis(f"WS_TC/2.0/Q.{iso2}.P.A.M.770.A?startPeriod=2000-Q1&format=csv")
    tri = c.TIME_PERIOD.str[:4] + "-" + c.TIME_PERIOD.str[-1].map({"1": "03", "2": "06", "3": "09", "4": "12"}) + "-01"
    cr = pd.DataFrame({"pais": c.BORROWERS_CTY.map(volta), "trimestre": tri, "valor": c.OBS_VALUE}).dropna()
    _gravar("bis_credito_privado.csv", cr, ["pais", "trimestre"])
    x = _bis(f"WS_XRU/1.0/M.{iso2}..A?startPeriod=2000-01&format=csv")
    cb = pd.DataFrame({"pais": x.REF_AREA.map(volta), "moeda": x.CURRENCY, "mes": x.TIME_PERIOD + "-01", "por_dolar": x.OBS_VALUE}).dropna()
    _gravar("bis_cambio.csv", cb, ["pais", "mes"])
    e = _bis(f"WS_EER/1.0/M.R.B.{iso2}?startPeriod=2000-01&format=csv")
    er = pd.DataFrame({"pais": e.REF_AREA.map(volta), "mes": e.TIME_PERIOD + "-01", "indice": e.OBS_VALUE}).dropna()
    _gravar("bis_cambio_real.csv", er, ["pais", "mes"])
    print(f"  BIS: crédito até {cr.trimestre.max()[:7]}, câmbio até {cb.mes.max()[:7]}")


# ---------------------------------------------------------------- FMI (WEO) e Banco Mundial
def fmi() -> None:
    hoje = hoje_brasilia().isoformat()
    linhas = []
    for cod, nome in {**FMI_IND, **FMI_SO_EURO}.items():
        js = _get(f"https://www.imf.org/external/datamapper/api/v1/{cod}").json().get("values", {}).get(cod) or {}
        for p in (PAISES if cod in FMI_IND else ["EA20"]):
            for ano, v in (js.get(FMI_COD.get(p, p)) or {}).items():
                if int(ano) >= 2000 and v is not None:
                    linhas.append((nome, p, int(ano), round(float(v), 3)))
        time.sleep(1)
    novo = pd.DataFrame(linhas, columns=["indicador", "pais", "ano", "valor"])
    if novo.empty:
        raise RuntimeError("FMI sem dados")
    c = PASTA / "fmi_global.csv"
    if c.exists():  # guarda cada edição: só acrescenta quando algum número mudou
        ant = pd.read_csv(c)
        ult = ant[ant.versao == ant.versao.max()].drop(columns="versao")
        m = novo.merge(ult, on=["indicador", "pais", "ano"], how="outer", suffixes=("", "_a"))
        if not ((m.valor - m.valor_a).abs() > 1e-9).any() and m.valor.notna().all() and m.valor_a.notna().all():
            print(f"  FMI (WEO): sem nova edição (última vista em {ant.versao.max()})")
            return
        novo = pd.concat([ant, novo.assign(versao=hoje)])
    else:
        novo = novo.assign(versao=hoje)
    _gravar("fmi_global.csv", novo, ["versao", "indicador", "pais", "ano"])
    print(f"  FMI (WEO): edição registrada em {hoje}")


def banco_mundial() -> None:
    cods = ";".join(BM_COD.get(p, p) for p in PAISES)
    volta = {BM_COD.get(p, p): p for p in PAISES}
    j = _get(f"https://api.worldbank.org/v2/country/{cods}/indicator/FI.RES.TOTL.CD?format=json&per_page=1000&date=2000:{date.today().year}").json()
    linhas = [(volta.get(r["countryiso3code"]), int(r["date"]), round(r["value"] / 1e9, 3)) for r in (j[1] if len(j) > 1 else []) if r.get("value") is not None]
    out = pd.DataFrame(linhas, columns=["pais", "ano", "reservas"]).dropna()
    _gravar("bm_reservas.csv", out, ["pais", "ano"])
    print(f"  Banco Mundial, reservas: até {out.ano.max()}")


def atualizar() -> int:
    erros = 0
    for nome, f in [("Tesouro EUA – dívida", divida_eua), ("Tesouro EUA – receitas e despesas", mts), ("Tesouro EUA – juros", juros_eua),
                    ("Tesouro EUA – leilões", leiloes_eua), ("TIC – detentores estrangeiros", tic), ("OCDE e Eurostat", ocde), ("BIS", bis),
                    ("FMI WEO", fmi), ("Banco Mundial", banco_mundial)]:
        try:
            f()
        except Exception as e:  # uma fonte com problema não derruba as outras
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
