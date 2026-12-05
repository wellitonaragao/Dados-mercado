"""Dados macroeconômicos públicos: BCB (SGS e Focus), Copom, IBGE (PIB) e leilões do Tesouro.

Uso:
    python scripts/macro.py            atualiza os últimos dias/meses (rotina diária)
    python scripts/macro.py historico  baixa as séries completas (uma vez)

Saídas em dados/macro/:
    bcb_sgs.csv               séries do SGS (código, nome, data, valor)
    focus_anuais.csv          Focus: mediana, média e respondentes por indicador e ano de referência
    focus_top5.csv            Focus Top 5 (médio prazo) por indicador e ano
    focus_inflacao_12m.csv    Focus: inflação esperada para os próximos 12 meses (suavizada)
    focus_selic_reunioes.csv  Focus: Selic esperada em cada reunião do Copom
    focus_top5_selic_reunioes.csv  Focus Top 5 (médio prazo): Selic esperada em cada reunião
    copom.csv                 decisões do Copom (reunião, data, título, Selic)
    pib_ibge.csv              PIB: taxa acumulada em 4 trimestres (IBGE, SIDRA 5932)
    leiloes_tesouro.csv       resultado de todos os leilões de títulos públicos (Tesouro Nacional)
    focus_mensais.csv         Focus: projeções mensais de IPCA e IGP-M (mediana)
    externo_fred.csv          cenário externo pelo FRED (Fed de St. Louis): Treasuries, Fed Funds, dólar global, VIX e Brent
"""
from __future__ import annotations

import io
import re
import sys
import time
from datetime import date, timedelta
from urllib.parse import quote

import pandas as pd
import requests

from comum import DADOS, gravar_csv, hoje_brasilia

PASTA = DADOS / "macro"
CAB = {"User-Agent": "Mozilla/5.0 (coleta diaria de dados publicos)"}

SGS = {  # código: (nome, periodicidade)
    432: ("Selic meta (% a.a.)", "D"),
    4389: ("CDI anualizado (% a.a.)", "D"),
    4391: ("CDI no mês (%)", "M"),
    433: ("IPCA (% no mês)", "M"),
    13522: ("IPCA 12 meses (%)", "M"),
    188: ("INPC (% no mês)", "M"),
    189: ("IGP-M (% no mês)", "M"),
    7478: ("IPCA-15 (% no mês)", "M"),
    4466: ("Núcleo IPCA – médias aparadas com suavização (MS)", "M"),
    11426: ("Núcleo IPCA – médias aparadas sem suavização (MA)", "M"),
    11427: ("Núcleo IPCA – exclusão EX0", "M"),
    16121: ("Núcleo IPCA – exclusão EX1", "M"),
    16122: ("Núcleo IPCA – dupla ponderação (DP)", "M"),
    27838: ("Núcleo IPCA – exclusão EX2", "M"),
    27839: ("Núcleo IPCA – exclusão EX3", "M"),
    24364: ("IBC-Br dessazonalizado (índice)", "M"),
    13762: ("Dívida bruta do governo geral (% PIB)", "M"),
    4513: ("Dívida líquida do setor público (% PIB)", "M"),
    5793: ("NFSP primário 12 meses (% PIB; positivo = déficit)", "M"),
    10844: ("IPCA serviços (% no mês)", "M"),
    11428: ("IPCA preços livres (% no mês)", "M"),
    4449: ("IPCA preços monitorados (% no mês)", "M"),
    4447: ("IPCA comercializáveis (% no mês)", "M"),
    4448: ("IPCA não comercializáveis (% no mês)", "M"),
    24369: ("Taxa de desocupação – PNAD Contínua (%)", "M"),
    20539: ("Saldo de crédito total (R$ milhões)", "M"),
    21082: ("Inadimplência do crédito total (%)", "M"),
    1: ("Dólar PTAX venda (R$)", "D"),
    13621: ("Reservas internacionais (US$ milhões)", "D"),
}
OLINDA = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/"
INDICADORES_FOCUS = ["IPCA", "Selic", "Câmbio", "PIB Total", "IGP-M"]
FRED = {
    "DGS10": "Treasury 10 anos (% a.a.)",
    "DGS2": "Treasury 2 anos (% a.a.)",
    "DFII10": "Treasury 10 anos real – TIPS (% a.a.)",
    "DFF": "Fed Funds efetiva (% a.a.)",
    "DFEDTARU": "Fed Funds – limite superior da meta (% a.a.)",
    "DFEDTARL": "Fed Funds – limite inferior da meta (% a.a.)",
    "DFEDTAR": "Fed Funds – meta única, até 12/2008 (% a.a.)",
    "DTWEXBGS": "Dólar global – índice amplo do Fed (jan/2006 = 100)",
    "VIXCLS": "VIX (volatilidade implícita do S&P 500)",
    "DCOILBRENTEU": "Petróleo Brent (US$/barril)",
}


def _get(url: str, cab: dict | None = None, **kw) -> requests.Response:
    for tentativa in range(5):
        try:
            r = requests.get(url, headers=CAB if cab is None else cab, timeout=120, **kw)
            if r.status_code == 200:
                return r
        except requests.RequestException:
            pass
        time.sleep(4 * (tentativa + 1))
    raise RuntimeError(f"falha ao acessar {url}")


# ---------------------------------------------------------------- SGS
def sgs(desde: date) -> None:
    hoje = hoje_brasilia()
    partes = []
    for cod, (nome, per) in SGS.items():
        ini = desde
        while ini <= hoje:
            fim = min(hoje, date(ini.year + 9, 12, 31)) if per == "D" else hoje
            url = (f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json"
                   f"&dataInicial={ini:%d/%m/%Y}&dataFinal={fim:%d/%m/%Y}")
            try:
                dados = _get(url).json()
            except Exception as e:  # série sem dados no intervalo responde com erro
                print(f"  SGS {cod}: {e}")
                dados = []
            if dados:
                df = pd.DataFrame(dados)
                df["data"] = pd.to_datetime(df.data, format="%d/%m/%Y").dt.strftime("%Y-%m-%d")
                df["valor"] = pd.to_numeric(df.valor, errors="coerce")
                df.insert(0, "codigo", cod)
                df.insert(1, "serie", nome)
                partes.append(df)
            ini = fim + timedelta(days=1)
    if not partes:
        return
    novo = pd.concat(partes, ignore_index=True).drop_duplicates(["codigo", "data"], keep="last")
    caminho = PASTA / "bcb_sgs.csv"
    if caminho.exists():
        antigo = pd.read_csv(caminho, dtype={"data": str})
        chave = set(zip(novo.codigo, novo.data))
        antigo = antigo[[k not in chave for k in zip(antigo.codigo, antigo.data)]]
        novo = pd.concat([antigo, novo], ignore_index=True)
    PASTA.mkdir(parents=True, exist_ok=True)
    novo.sort_values(["codigo", "data"]).to_csv(caminho, index=False)
    print(f"  SGS: {len(SGS)} séries, {len(novo)} linhas")


# ---------------------------------------------------------------- Focus
def _olinda(recurso: str, filtro: str, campos: str) -> pd.DataFrame:
    linhas, pular = [], 0
    while True:
        # o Olinda não aceita "+" no lugar de espaço: a URL é montada com %20
        params = {"$filter": filtro, "$select": campos, "$format": "json", "$top": "10000", "$skip": str(pular), "$orderby": "Data"}
        q = "&".join(k + "=" + quote(v, safe="',") for k, v in params.items())
        lote = _get(OLINDA + recurso + "?" + q).json().get("value", [])
        linhas += lote
        if len(lote) < 10000:
            break
        pular += 10000
    return pd.DataFrame(linhas)


def _upsert(nome: str, df: pd.DataFrame, chaves: list[str], ordem: list[str]) -> None:
    caminho = PASTA / nome
    PASTA.mkdir(parents=True, exist_ok=True)
    if caminho.exists() and len(df):
        antigo = pd.read_csv(caminho, dtype={"data": str, "ano": str})
        k_novo = set(map(tuple, df[chaves].astype(str).values))
        antigo = antigo[[tuple(x) not in k_novo for x in antigo[chaves].astype(str).values]]
        df = pd.concat([antigo, df], ignore_index=True)
    if len(df):
        df.sort_values(ordem).to_csv(caminho, index=False)


def focus(desde: date) -> None:
    d0 = desde.isoformat()
    for ind in INDICADORES_FOCUS:
        a = _olinda("ExpectativasMercadoAnuais",
                    f"Indicador eq '{ind}' and Data ge '{d0}' and baseCalculo eq 0",
                    "Indicador,Data,DataReferencia,Media,Mediana,numeroRespondentes")
        if len(a):
            a = a.rename(columns={"Indicador": "indicador", "Data": "data", "DataReferencia": "ano", "Media": "media",
                                  "Mediana": "mediana", "numeroRespondentes": "respondentes"})
            _upsert("focus_anuais.csv", a[["data", "indicador", "ano", "mediana", "media", "respondentes"]],
                    ["data", "indicador", "ano"], ["indicador", "ano", "data"])
        t = _olinda("ExpectativasMercadoTop5Anuais", f"Indicador eq '{ind}' and Data ge '{d0}' and tipoCalculo eq 'M'",
                    "Indicador,Data,DataReferencia,Media,Mediana")
        if len(t):
            t = t.rename(columns={"Indicador": "indicador", "Data": "data", "DataReferencia": "ano", "Media": "media",
                                  "Mediana": "mediana"})
            _upsert("focus_top5.csv", t[["data", "indicador", "ano", "mediana", "media"]],
                    ["data", "indicador", "ano"], ["indicador", "ano", "data"])
    i = _olinda("ExpectativasMercadoInflacao12Meses", f"Data ge '{d0}' and Suavizada eq 'S' and baseCalculo eq 0",
                "Indicador,Data,Media,Mediana")
    if len(i):
        i = i.rename(columns={"Indicador": "indicador", "Data": "data", "Media": "media", "Mediana": "mediana"})
        _upsert("focus_inflacao_12m.csv", i[["data", "indicador", "mediana", "media"]], ["data", "indicador"], ["indicador", "data"])
    s = _olinda("ExpectativasMercadoSelic", f"Data ge '{max(d0, '2020-01-01')}' and baseCalculo eq 0", "Data,Reuniao,Media,Mediana")
    if len(s):
        s = s.rename(columns={"Data": "data", "Reuniao": "reuniao", "Media": "media", "Mediana": "mediana"})
        _upsert("focus_selic_reunioes.csv", s[["data", "reuniao", "mediana", "media"]], ["data", "reuniao"], ["data", "reuniao"])
    t5 = _olinda("ExpectativasMercadoTop5Selic", f"Data ge '{max(d0, '2022-01-01')}'", "Data,reuniao,tipoCalculo,media,mediana")
    if len(t5):  # tipo: C = curto, M = médio e L = longo prazo (ranking do Top 5)
        t5 = t5.rename(columns={"Data": "data", "tipoCalculo": "tipo"})
        _upsert("focus_top5_selic_reunioes.csv", t5[["data", "reuniao", "tipo", "mediana", "media"]], ["data", "reuniao", "tipo"], ["data", "reuniao", "tipo"])
    print("  Focus: atualizado")


# ---------------------------------------------------------------- Copom
def copom() -> None:
    js = _get("https://www.bcb.gov.br/api/servico/sitebcb/copom/comunicados?quantidade=400").json().get("conteudo", [])
    linhas = []
    for c in js:
        tit = c.get("titulo", "")
        m = re.search(r"(\d+,\d+)\s*%", tit)
        dec = "mantém" if "mant" in tit.lower() else "reduz" if "reduz" in tit.lower() else "eleva" if "elev" in tit.lower() else ""
        linhas.append({"reuniao": c.get("nro_reuniao"), "data": c.get("dataReferencia", "")[:10], "decisao": dec,
                       "selic": float(m.group(1).replace(",", ".")) if m else None, "titulo": tit})
    if linhas:
        PASTA.mkdir(parents=True, exist_ok=True)
        pd.DataFrame(linhas).sort_values("data").to_csv(PASTA / "copom.csv", index=False)
        print(f"  Copom: {len(linhas)} reuniões")


# ---------------------------------------------------------------- PIB (IBGE)
def pib() -> None:
    js = _get("https://apisidra.ibge.gov.br/values/t/5932/n1/all/v/6564/p/all/c11255/90707").json()
    df = pd.DataFrame(js[1:])
    df = pd.DataFrame({"trimestre": df.D3C, "rotulo": df.D3N, "pib_4tri": pd.to_numeric(df.V, errors="coerce")}).dropna()
    df["data"] = pd.to_datetime(df.trimestre.str[:4] + "-" + (df.trimestre.str[4:].astype(int) * 3).astype(str) + "-01").dt.strftime("%Y-%m-%d")
    PASTA.mkdir(parents=True, exist_ok=True)
    df[["data", "trimestre", "rotulo", "pib_4tri"]].to_csv(PASTA / "pib_ibge.csv", index=False)
    print(f"  PIB: {len(df)} trimestres")


# ---------------------------------------------------------------- leilões do Tesouro
def leiloes() -> None:
    conteudo = _get("https://sisweb.tesouro.gov.br/apex/cosis/rleiloes/arquivos/todos/desc/historico-leiloes-todos.xls").content
    x = pd.ExcelFile(io.BytesIO(conteudo))
    cols = ["data", "titulo", "tipo", "volta", "liquidacao", "vencimento", "oferta", "taxa_media", "taxa_corte",
            "quantidade_aceita", "financeiro", "quantidade_bacen", "financeiro_bacen"]
    partes = []
    for aba in x.sheet_names:
        df = pd.read_excel(x, aba, header=None)
        df = df.iloc[:, 1:14]
        df.columns = cols
        df = df[pd.to_datetime(df.data, errors="coerce", format="mixed").notna()].copy()
        partes.append(df)
    df = pd.concat(partes, ignore_index=True)
    for c in ["data", "liquidacao", "vencimento"]:
        df[c] = pd.to_datetime(df[c], errors="coerce").dt.strftime("%Y-%m-%d")
    for c in cols[6:]:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    df["taxa_media"] = (df.taxa_media * 100).round(4)
    df["taxa_corte"] = (df.taxa_corte * 100).round(4)
    PASTA.mkdir(parents=True, exist_ok=True)
    df.sort_values(["data", "titulo", "vencimento"]).to_csv(PASTA / "leiloes_tesouro.csv", index=False)
    print(f"  Leilões: {len(df)} linhas, de {df.data.min()} a {df.data.max()}")


# ---------------------------------------------------------------- Focus mensal
def focus_mensal(desde: date) -> None:
    linhas = []
    for ind in ["IPCA", "IGP-M"]:
        m = _olinda("ExpectativaMercadoMensais", f"Indicador eq '{ind}' and Data ge '{desde.isoformat()}' and baseCalculo eq 0",
                    "Indicador,Data,DataReferencia,Mediana,Media")
        if len(m):
            m["mes"] = m.DataReferencia.str[3:] + "-" + m.DataReferencia.str[:2] + "-01"
            linhas.append(m.rename(columns={"Indicador": "indicador", "Data": "data", "Mediana": "mediana", "Media": "media"}))
    if linhas:
        df = pd.concat(linhas)
        _upsert("focus_mensais.csv", df[["data", "indicador", "mes", "mediana", "media"]], ["data", "indicador", "mes"], ["indicador", "data", "mes"])
        print("  Focus mensal: atualizado")


# ---------------------------------------------------------------- cenário externo (FRED)
def externo(desde: date) -> None:
    partes = []
    for cod, nome in FRED.items():
        # o FRED recusa User-Agent de navegador vindo de servidores; vai com o padrão do requests
        txt = _get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={cod}&cosd={desde.isoformat()}", cab={}).text
        df = pd.read_csv(io.StringIO(txt))
        df.columns = ["data", "valor"]
        df["valor"] = pd.to_numeric(df.valor, errors="coerce")  # "." = sem cotação no dia
        df = df.dropna()
        df.insert(0, "codigo", cod)
        df.insert(1, "serie", nome)
        partes.append(df)
    novo = pd.concat(partes, ignore_index=True)
    _upsert("externo_fred.csv", novo, ["codigo", "data"], ["codigo", "data"])
    print(f"  Externo (FRED): {len(FRED)} séries, {len(novo)} linhas novas ou revistas")


def atualizar(historico: bool = False) -> int:
    hoje = hoje_brasilia()
    erros = 0
    tarefas = [
        ("SGS", lambda: sgs(date(2000, 1, 1) if historico else hoje - timedelta(days=120))),
        ("Focus", lambda: focus(date(2015, 1, 1) if historico else hoje - timedelta(days=21))),
        ("Focus mensal", lambda: focus_mensal(date(2020, 1, 1) if historico else hoje - timedelta(days=21))),
        ("Externo", lambda: externo(date(1990, 1, 1) if historico else hoje - timedelta(days=60))),
        ("Copom", copom), ("PIB", pib), ("Leilões", leiloes),
    ]
    for nome, f in tarefas:
        try:
            f()
        except Exception as e:  # uma fonte com problema não derruba as outras
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar(historico=len(sys.argv) > 1 and sys.argv[1] == "historico") else 0)
