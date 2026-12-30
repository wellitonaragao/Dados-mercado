"""Coleta da etapa 08: liquidez global, condições financeiras, fluxos, posicionamento e commodities.

Fontes, todas públicas, gratuitas e sem chave, testadas de fato por sondas no GitHub Actions em 15/12/2026:
- BIS, Central bank total assets (WS_CBTA): ativos totais dos bancos centrais, mensais, em moeda local e em dólar
  (conversão feita pelo próprio BIS), e trimestrais em % do PIB. Reutilização permitida com citação.
- OFR (Office of Financial Research, Tesouro americano), Financial Stress Index: índice diário e seus componentes.
  Dados do governo americano, de domínio público.
- CFTC, Commitments of Traders (API pública de relatórios): posições semanais por categoria de participante em
  futuros de commodities (relatório desagregado) e financeiros (Traders in Financial Futures). Domínio público.
- EIA (Departamento de Energia dos EUA): estoques semanais de petróleo bruto (sem a reserva estratégica) e de gás
  natural, e preços diários dos contratos futuros de 1 a 4 meses de WTI e gás natural (NYMEX). Domínio público.
- USDA, Production, Supply and Distribution (PSD): produção, consumo, exportação e estoques finais por safra de
  milho, trigo, soja e café. Domínio público.
- Banco Mundial, Commodity Price Data (Pink Sheet): preços mensais em dólar. Licença CC BY 4.0.
- Banco Central do Brasil, SGS: investimento direto no país e investimentos em carteira de não residentes (balanço
  de pagamentos, mensal).

As séries do FRED da etapa (reverse repo, reservas bancárias, títulos e MBS do Fed, balanços do BCE e do Banco do
Japão, M2 americano, índice de estresse do Fed de St. Louis, WTI e gás natural diários) entram em macro.FRED.

Saídas em dados/liquidez/. Uma fonte com problema mantém o arquivo anterior e não derruba as outras. Dado ausente
não vira zero: a linha simplesmente não existe.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import re
import time
import zipfile
from datetime import date

import pandas as pd
import requests

from comum import bis  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "liquidez"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}

# Bancos centrais do agregado internacional (código do BIS: nome)
AREAS = {"US": "Fed (EUA)", "XM": "BCE (Zona do Euro)", "JP": "Banco do Japão", "CN": "Banco do Povo da China",
         "GB": "Banco da Inglaterra", "CH": "Banco Nacional Suíço", "BR": "Banco Central do Brasil"}

# Contratos do COT: código da CFTC -> (nome, relatório). "desagregado" = commodities; "tff" = financeiros.
COT = {
    "067651": ("Petróleo WTI", "desagregado"), "06765T": ("Petróleo Brent", "desagregado"),
    "023651": ("Gás natural", "desagregado"), "088691": ("Ouro", "desagregado"), "085692": ("Cobre", "desagregado"),
    "005602": ("Soja", "desagregado"), "002602": ("Milho", "desagregado"), "001602": ("Trigo", "desagregado"),
    "083731": ("Café", "desagregado"),
    "102741": ("Real brasileiro", "tff"), "098662": ("Índice do dólar", "tff"), "13874A": ("S&P 500 (E-mini)", "tff"),
    "043602": ("Treasury 10 anos", "tff"), "020601": ("Treasury 30 anos", "tff"),
}
COT_DATASET = {"desagregado": "72hh-3qpy", "tff": "gpe5-46if"}
# categoria -> (campo comprado, campo vendido)
COT_CAT = {
    "desagregado": {"produtores": ("prod_merc_positions_long", "prod_merc_positions_short"),
                    "swap": ("swap_positions_long_all", "swap__positions_short_all"),
                    "gestores": ("m_money_positions_long_all", "m_money_positions_short_all"),
                    "outros": ("other_rept_positions_long", "other_rept_positions_short"),
                    "nao_reportaveis": ("nonrept_positions_long_all", "nonrept_positions_short_all")},
    "tff": {"dealers": ("dealer_positions_long_all", "dealer_positions_short_all"),
            "gestores_ativos": ("asset_mgr_positions_long", "asset_mgr_positions_short"),
            "alavancados": ("lev_money_positions_long", "lev_money_positions_short"),
            "outros": ("other_rept_positions_long", "other_rept_positions_short"),
            "nao_reportaveis": ("nonrept_positions_long_all", "nonrept_positions_short_all")},
}

# Banco Mundial (Pink Sheet): cabeçalho da planilha -> (nome, unidade)
BM = {"Crude oil, Brent": ("Petróleo Brent", "US$/barril"), "Crude oil, WTI": ("Petróleo WTI", "US$/barril"),
      "Natural gas, US": ("Gás natural EUA", "US$/MMBtu"), "Natural gas, Europe": ("Gás natural Europa", "US$/MMBtu"),
      "Iron ore, cfr spot": ("Minério de ferro", "US$/t seca"), "Copper": ("Cobre", "US$/t"),
      "Gold": ("Ouro", "US$/onça troy"), "Soybeans": ("Soja", "US$/t"), "Maize": ("Milho", "US$/t"),
      "Wheat, US HRW": ("Trigo", "US$/t"), "Coffee, Arabica": ("Café arábica", "US$/kg"),
      "Coffee, Robusta": ("Café robusta", "US$/kg"), "Sugar, world": ("Açúcar", "US$/kg")}

USDA = {"psd_grains_pulses_csv.zip": ["Corn", "Wheat"], "psd_oilseeds_csv.zip": ["Oilseed, Soybean"],
        "psd_coffee_csv.zip": ["Coffee, Green"]}
USDA_NOMES = {"Corn": "Milho", "Wheat": "Trigo", "Oilseed, Soybean": "Soja", "Coffee, Green": "Café"}
USDA_ATRIB = {"Production": "producao", "Domestic Consumption": "consumo", "Exports": "exportacao",
              "Ending Stocks": "estoque_final"}

# EIA: arquivo -> (série, unidade)
EIA_ESTOQUES = {"pet/hist_xls/WCESTUS1w.xls": ("petroleo", "mil barris"),
                "ng/hist_xls/NW2_EPG0_SWO_R48_BCFw.xls": ("gas", "bilhões de pés cúbicos")}
EIA_FUTUROS = {f"pet/hist_xls/RCLC{i}d.xls": ("WTI", i) for i in range(1, 5)}
EIA_FUTUROS.update({f"ng/hist_xls/RNGC{i}d.xls": ("Gás natural", i) for i in range(1, 5)})

# Balanço de pagamentos (SGS): código -> nome
SGS_BP = {22885: "Investimento direto no país – líquido", 22924: "Investimentos em carteira – passivos, líquido",
          22927: "Investimentos em carteira – ações, passivos, líquido"}


def _get(url: str, tentativas: int = 4, **kw) -> requests.Response:
    """Baixa uma URL com 4 tentativas; erro com o motivo se não vier."""
    motivo = "sem resposta"
    for i in range(tentativas):
        try:
            r = requests.get(url, headers=kw.pop("headers", CAB), timeout=(20, 180), **kw)
            if r.status_code == 200:
                return r
            motivo = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            motivo = type(e).__name__
        time.sleep(5 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url[:120]} ({motivo})")


def _grava(df: pd.DataFrame, nome: str, minimo: int) -> None:
    """Grava só se o resultado parecer completo; senão mantém o arquivo anterior."""
    if len(df) < minimo:
        raise RuntimeError(f"{nome}: só {len(df)} linhas (mínimo {minimo}); arquivo anterior mantido")
    PASTA.mkdir(parents=True, exist_ok=True)
    df.to_csv(PASTA / nome, index=False)
    print(f"  {nome}: {len(df)} linhas")


# ---------------------------------------------------------------- BIS: ativos dos bancos centrais
def _bis_periodo(p: str) -> str:
    if "-Q" in p:
        a, q = p.split("-Q")
        return f"{a}-{int(q) * 3:02d}-01"
    return p[:7] + "-01"


def bancos_centrais() -> None:
    """Ativos dos bancos centrais (BIS), em dólar e moeda local (bilhões) e em % do PIB, em bancos_centrais.csv."""
    areas = "+".join(AREAS)
    partes = []
    for unidade, freq in (("USD+XDC", "M"), ("XDF_R_B1GQ", "Q")):
        df = bis("WS_CBTA", "1999", FREQ=freq, REF_AREA=areas, UNIT_MEASURE=unidade)
        df = df[["REF_AREA", "COMP_METHOD", "UNIT_MEASURE", "UNIT_MULT", "TIME_PERIOD", "OBS_VALUE"]].dropna(subset=["OBS_VALUE"])
        df["OBS_VALUE"] = pd.to_numeric(df.OBS_VALUE, errors="coerce")
        df = df.dropna(subset=["OBS_VALUE"])
        # valores em bilhões (moeda local ou dólar); % do PIB fica como está
        mult = pd.to_numeric(df.UNIT_MULT, errors="coerce").fillna(0)
        df["valor"] = df.OBS_VALUE.where(df.UNIT_MEASURE == "XDF_R_B1GQ", df.OBS_VALUE * 10.0 ** (mult - 9))
        # mais de um método de compilação para a mesma série: fica o do BIS ("B"), senão o primeiro
        df["pri"] = (df.COMP_METHOD != "B").astype(int)
        df = df.sort_values("pri").drop_duplicates(["REF_AREA", "UNIT_MEASURE", "TIME_PERIOD"])
        df["data"] = df.TIME_PERIOD.map(_bis_periodo)
        df["freq"] = freq
        partes.append(df)
    df = pd.concat(partes)
    df["unidade"] = df.UNIT_MEASURE.map({"USD": "usd_bi", "XDC": "moeda_local_bi", "XDF_R_B1GQ": "pct_pib"})
    out = (df.pivot_table(index=["freq", "REF_AREA", "data"], columns="unidade", values="valor", aggfunc="first")
             .reset_index().rename(columns={"REF_AREA": "area"}))
    # o Fed só aparece em moeda local, que é o dólar
    if "usd_bi" in out:
        eua = (out.area == "US") & out.usd_bi.isna()
        out.loc[eua, "usd_bi"] = out.loc[eua, "moeda_local_bi"]
    cols = ["freq", "area", "data"] + [c for c in ("usd_bi", "moeda_local_bi", "pct_pib") if c in out]
    _grava(out[cols].sort_values(["freq", "area", "data"]).round(4), "bancos_centrais.csv", 2000)


# ---------------------------------------------------------------- OFR: índice de estresse financeiro
def ofr() -> None:
    df = pd.read_csv(io.StringIO(_get("https://www.financialresearch.gov/financial-stress-index/data/fsi.csv").text))
    nomes = {"Date": "data", "OFR FSI": "fsi", "Credit": "credito", "Equity valuation": "valuation_acoes",
             "Safe assets": "ativos_seguros", "Funding": "financiamento", "Volatility": "volatilidade",
             "United States": "eua", "Other advanced economies": "outras_avancadas", "Emerging markets": "emergentes"}
    falta = set(nomes) - set(df.columns)
    if falta:
        raise RuntimeError(f"OFR mudou o arquivo: faltam as colunas {sorted(falta)}")
    df = df[list(nomes)].rename(columns=nomes).dropna(subset=["fsi"])
    df["data"] = pd.to_datetime(df.data).dt.strftime("%Y-%m-%d")
    _grava(df, "ofr_estresse.csv", 5000)


# ---------------------------------------------------------------- CFTC: Commitments of Traders
def cot() -> None:
    """Posições em futuros nos EUA por categoria de investidor (CFTC, semanal, contratos) desde 2010, em cot.csv."""
    linhas = []
    for cod, (nome, rel) in COT.items():
        cats = COT_CAT[rel]
        campos = ["report_date_as_yyyy_mm_dd", "open_interest_all"] + [c for par in cats.values() for c in par]
        r = _get(f"https://publicreporting.cftc.gov/resource/{COT_DATASET[rel]}.json",
                 params={"cftc_contract_market_code": cod, "$select": ",".join(campos), "$limit": 50000,
                         "$where": "report_date_as_yyyy_mm_dd >= '2010-01-01T00:00:00'"})
        js = r.json()
        if not js:
            print(f"  COT {nome}: sem dados")
            continue
        df = pd.DataFrame(js)
        for c in campos[1:]:
            df[c] = pd.to_numeric(df.get(c), errors="coerce")
        df["data"] = df.report_date_as_yyyy_mm_dd.str[:10]
        for cat, (lo, sh) in cats.items():
            linhas.append(pd.DataFrame({"data": df.data, "codigo": cod, "contrato": nome, "relatorio": rel,
                                        "categoria": cat, "comprado": df[lo], "vendido": df[sh],
                                        "contratos_em_aberto": df.open_interest_all}))
    df = pd.concat(linhas).dropna(subset=["comprado", "vendido"])
    df = df.sort_values(["codigo", "categoria", "data"]).drop_duplicates(["codigo", "categoria", "data"], keep="last")
    for c in ("comprado", "vendido", "contratos_em_aberto"):
        df[c] = df[c].astype("Int64")
    _grava(df, "cot.csv", 20000)


# ---------------------------------------------------------------- EIA: estoques e curva de futuros
def _eia_xls(caminho: str) -> pd.DataFrame:
    x = pd.ExcelFile(io.BytesIO(_get(f"https://www.eia.gov/dnav/{caminho}").content))
    df = pd.read_excel(x, "Data 1", skiprows=2)
    df.columns = ["data", "valor"] + list(df.columns[2:])
    df = df[["data", "valor"]].dropna()
    df["data"] = pd.to_datetime(df.data).dt.strftime("%Y-%m-%d")
    df["valor"] = pd.to_numeric(df.valor, errors="coerce")
    return df.dropna()


def eia() -> None:
    """Estoques semanais de petróleo e gás e histórico de futuros da EIA (este encerrado pela fonte em 04/2024)."""
    est = []
    for caminho, (serie, unidade) in EIA_ESTOQUES.items():
        df = _eia_xls(caminho)
        df.insert(1, "serie", serie)
        df["unidade"] = unidade
        est.append(df[df.data >= "2005-01-01"])
    _grava(pd.concat(est), "eia_estoques.csv", 1000)
    fut = []
    for caminho, (produto, n) in EIA_FUTUROS.items():
        df = _eia_xls(caminho)
        df = df[df.data >= "2005-01-01"]
        df.insert(1, "produto", produto)
        df.insert(2, "contrato", n)
        fut.append(df.rename(columns={"valor": "preco"}))
    _grava(pd.concat(fut), "eia_futuros.csv", 10000)


# ---------------------------------------------------------------- USDA: oferta e demanda mundial
def usda() -> None:
    """Produção, consumo e estoque mundial de grãos e café por safra (USDA). O mundo é a soma dos países, como no relatório oficial."""
    partes = []
    for arq, prods in USDA.items():
        z = zipfile.ZipFile(io.BytesIO(_get(f"https://apps.fas.usda.gov/psdonline/downloads/{arq}").content))
        df = pd.read_csv(z.open(z.namelist()[0]), low_memory=False)
        df = df[df.Commodity_Description.isin(prods) & df.Attribute_Description.isin(USDA_ATRIB) & (df.Market_Year >= 2000)]
        partes.append(df)
    df = pd.concat(partes)
    df["Value"] = pd.to_numeric(df.Value, errors="coerce")
    base = ["Commodity_Description", "Market_Year", "Attribute_Description", "Unit_Description"]
    # o PSD não traz a linha "mundo": o total é a soma dos países, como no próprio relatório do USDA
    mundo = df.groupby(base, as_index=False).agg(mundo=("Value", "sum"), mes_estimativa=("Month", "max"))
    br = df[df.Country_Name == "Brazil"].groupby(base, as_index=False).Value.sum().rename(columns={"Value": "brasil"})
    us = df[df.Country_Name == "United States"].groupby(base, as_index=False).Value.sum().rename(columns={"Value": "eua"})
    out = mundo.merge(br, on=base, how="left").merge(us, on=base, how="left")
    out = out.rename(columns={"Commodity_Description": "produto", "Market_Year": "safra",
                              "Attribute_Description": "atributo", "Unit_Description": "unidade"})
    out["produto"] = out.produto.map(USDA_NOMES)
    out["atributo"] = out.atributo.map(USDA_ATRIB)
    _grava(out.sort_values(["produto", "atributo", "safra"]), "usda_oferta_demanda.csv", 200)


# ---------------------------------------------------------------- Banco Mundial: preços mensais
def banco_mundial() -> None:
    """Preços mensais de commodities do Banco Mundial (Pink Sheet) em commodities_bm.csv. Erro se uma coluna esperada sumir."""
    pag = _get("https://www.worldbank.org/en/research/commodity-markets").text
    links = sorted(set(re.findall(r'https?://[^"\']+CMO-Historical-Data-Monthly\.xlsx', pag)))
    if not links:
        raise RuntimeError("Banco Mundial: link da planilha mensal não encontrado na página")
    x = pd.ExcelFile(io.BytesIO(_get(links[0]).content))
    cab = pd.read_excel(x, "Monthly Prices", header=None, skiprows=4, nrows=1).iloc[0]
    df = pd.read_excel(x, "Monthly Prices", header=None, skiprows=6)
    colunas = {str(n).strip(): i for i, n in enumerate(cab) if isinstance(n, str)}
    falta = set(BM) - set(colunas)
    if falta:
        raise RuntimeError(f"Banco Mundial mudou a planilha: faltam {sorted(falta)}")
    datas = df.iloc[:, 0].astype(str)
    ok = datas.str.match(r"^\d{4}M\d{2}$")
    partes = []
    for orig, (nome, un) in BM.items():
        v = pd.to_numeric(df.loc[ok, colunas[orig]], errors="coerce")  # "…" = sem dado
        partes.append(pd.DataFrame({"data": datas[ok].str[:4] + "-" + datas[ok].str[5:] + "-01", "commodity": nome,
                                    "preco": v, "unidade": un}).dropna(subset=["preco"]))
    out = pd.concat(partes)
    _grava(out[out.data >= "1990-01-01"], "commodities_bm.csv", 3000)


# ---------------------------------------------------------------- BCB: balanço de pagamentos
def bp_brasil() -> None:
    partes = []
    for cod, nome in SGS_BP.items():
        js = _get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json&dataInicial=01/01/1995").json()
        df = pd.DataFrame(js)
        df["data"] = pd.to_datetime(df.data, format="%d/%m/%Y").dt.strftime("%Y-%m-%d")
        df["valor"] = pd.to_numeric(df.valor, errors="coerce")
        df.insert(0, "codigo", cod)
        df.insert(1, "serie", nome)
        partes.append(df.dropna())
    _grava(pd.concat(partes), "bp_brasil.csv", 300)


# ---------------------------------------------------------------- curvas futuras (Yahoo, fonte não oficial)
# A EIA parou de publicar os contratos futuros de 1 a 4 meses em abril de 2024 (o arquivo eia_futuros.csv guarda o
# histórico de 2005 até lá). A curva atual vem do Yahoo, contrato a contrato (ex.: CLF27.NYM = WTI de janeiro de 2027).
# Fonte não oficial, marcada como tal na página; o arquivo guarda uma foto por dia de coleta, para formar histórico.
CURVAS_YAHOO = {"WTI": ("CL", "NYM"), "Brent": ("BZ", "NYM"), "Gás natural": ("NG", "NYM")}
# Meses à frente do primeiro contrato ainda negociado: o Brent de um mês vence no último dia útil
# de dois meses antes (o de janeiro vence no fim de novembro); WTI e gás vencem no mês anterior.
INICIO_CURVA = {"Brent": 2}
MESES_FUT = "FGHJKMNQUVXZ"
N_VENCIMENTOS = 12


def _vencimentos(hoje: date, n: int = N_VENCIMENTOS + 2, inicio: int = 1) -> list[tuple[str, str]]:
    """Próximos meses de vencimento como (código do mês + ano com 2 dígitos, AAAA-MM). Começa `inicio` meses à frente
    (padrão: o mês seguinte, porque o contrato do mês corrente já venceu ou vence em poucos dias)."""
    out, a, m = [], hoje.year, hoje.month + inicio - 1
    if m > 12:
        a, m = a + 1, m - 12
    for _ in range(n):
        m += 1
        if m > 12:
            a, m = a + 1, 1
        out.append((f"{MESES_FUT[m - 1]}{a % 100:02d}", f"{a}-{m:02d}"))
    return out


def curvas_yahoo() -> None:
    """Foto do dia das curvas futuras de petróleo e gás: um preço por vencimento, acrescentado ao histórico."""
    import yfinance as yf
    hoje = date.today()
    linhas = []
    for prod, (raiz, bolsa) in CURVAS_YAHOO.items():
        for cod, venc in _vencimentos(hoje, inicio=INICIO_CURVA.get(prod, 1)):
            t = f"{raiz}{cod}.{bolsa}"
            try:
                h = yf.Ticker(t).history(period="10d", auto_adjust=False)
            except Exception as e:  # noqa: BLE001
                print(f"  Yahoo {t}: {e}")
                continue
            h = h.dropna(subset=["Close"]) if len(h) else h
            if len(h):
                linhas.append({"data": h.index[-1].tz_localize(None).strftime("%Y-%m-%d"), "produto": prod,
                               "vencimento": venc, "ticker": t, "preco": float(f"{h.Close.iloc[-1]:.6g}")})
    novo = pd.DataFrame(linhas)
    if novo.empty or novo.groupby("produto").size().min() < 4:
        raise RuntimeError(f"curvas Yahoo incompletas: {novo.groupby('produto').size().to_dict() if len(novo) else 0}")
    # descarta preços parados há mais de 7 dias (contrato sem negócio) para não misturar datas na mesma curva
    novo = novo[pd.to_datetime(novo.data) >= pd.to_datetime(novo.data).max() - pd.Timedelta(days=7)]
    cam = PASTA / "curvas_futuros.csv"
    if cam.exists():
        novo = pd.concat([pd.read_csv(cam), novo]).drop_duplicates(["data", "produto", "vencimento"], keep="last")
    _grava(novo.sort_values(["data", "produto", "vencimento"]), "curvas_futuros.csv", 8)


def atualizar() -> int:
    """Coleta todas as fontes da página Liquidez global. Uma com erro não derruba as outras; devolve o número de erros."""
    erros = 0
    for nome, f in [("BIS – balanços dos bancos centrais", bancos_centrais), ("OFR – estresse financeiro", ofr),
                    ("CFTC – Commitments of Traders", cot), ("EIA – estoques e futuros", eia),
                    ("Yahoo – curvas futuras de petróleo e gás", curvas_yahoo),
                    ("USDA – oferta e demanda", usda), ("Banco Mundial – commodities", banco_mundial),
                    ("BCB – balanço de pagamentos", bp_brasil)]:
        try:
            f()
        except Exception as e:  # uma fonte com problema não derruba as outras
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
