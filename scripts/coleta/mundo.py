"""Comparação entre países: inflação, atividade (OCDE) e PIB do Brasil por componente.

Uso:
    python scripts/coleta/mundo.py        atualiza tudo (rotina diária; baixa o histórico inteiro, são arquivos pequenos)

Fontes (todas gratuitas e oficiais):
- BIS (WS_LONG_CPI): inflação ao consumidor em 12 meses, mensal, por país.
- OCDE (DF_CLI): indicador antecedente composto (CLI) e confiança empresarial, ambos ajustados em
  amplitude (100 = tendência de longo prazo / média histórica).
- IBGE (SIDRA 6612): PIB trimestral e componentes da demanda a preços de 1995 (valores encadeados),
  para calcular a contribuição de cada componente para o crescimento em 4 trimestres.

Saídas em dados/macro/:
    inflacao_paises.csv     pais, mes, inflacao (% em 12 meses)
    oecd_atividade.csv      pais, mes, indicador (cli | confianca), valor
    pib_componentes_br.csv  trimestre, componente, valor (R$ milhões de 1995)
    reservas_fmi.csv        mes, item, valor (reservas do Brasil por moeda e ouro; US$ ou onças)

- FMI (IRFCL, formulário de reservas que o Banco Central envia todo mês): total das reservas, ouro (em US$
  e em onças-troy) e composição por moeda (dólar, euro, yuan, libra, iene e moedas fora da cesta do DES).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import time

import pandas as pd
import requests

from comum import DADOS, bis

PASTA = DADOS / "macro"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}

# código BIS (ISO-2; XM = Zona do Euro): código OCDE (ISO-3; EA20 = Zona do Euro)
PAISES = {"US": "USA", "XM": "EA20", "DE": "DEU", "FR": "FRA", "IT": "ITA", "ES": "ESP", "GB": "GBR", "JP": "JPN",
          "CA": "CAN", "AU": "AUS", "CH": "CHE", "KR": "KOR", "CN": "CHN", "IN": "IND", "ID": "IDN", "BR": "BRA",
          "MX": "MEX", "CL": "CHL", "CO": "COL", "PE": "PER", "ZA": "ZAF", "TR": "TUR"}
OCDE_EXTRA = {"G20": "G20"}  # agregado só da OCDE

SIDRA_COMP = {"90707": "pib", "93404": "familias", "93405": "governo", "93406": "fbcf",
              "93407": "exportacoes", "93408": "importacoes"}


def _get(url: str) -> requests.Response:
    for i in range(5):
        try:
            r = requests.get(url, headers=CAB, timeout=120)
            if r.status_code == 200:
                return r
        except requests.RequestException:
            pass
        time.sleep(10 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url}")


def inflacao() -> None:
    df = bis("WS_LONG_CPI", "2000-01", FREQ="M", REF_AREA="+".join(PAISES), UNIT_MEASURE="771")
    df = df[["REF_AREA", "TIME_PERIOD", "OBS_VALUE"]].dropna()
    df.columns = ["pais", "mes", "inflacao"]
    df["mes"] = df.mes + "-01"
    df["inflacao"] = df.inflacao.round(3)
    df.sort_values(["pais", "mes"]).to_csv(PASTA / "inflacao_paises.csv", index=False)
    print(f"  Inflação por país (BIS): {df.pais.nunique()} países, até {df.mes.max()[:7]}")


def inflacao_ocde() -> None:
    """Inflação em 12 meses da OCDE, que chega antes do BIS (este sai uma vez por mês, perto do dia 22); a junção é em
    comum.inflacao_paises. Ficam fora a África do Sul (a OCDE usa outra base e diverge 0,2 p.p.) e quem tem fonte direta mais rápida."""
    volta = {v: k for k, v in PAISES.items() if k not in ("US", "BR", "XM", "ZA")}
    partes = []
    for base in ("DSD_PRICES@DF_PRICES_ALL", "DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL"):  # cada país está em uma das duas classificações
        url = f"https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,{base},1.0/{'+'.join(volta)}.M.N+HICP.CPI.PA._T.N.GY?startPeriod=2025-01&format=csv"
        x = pd.read_csv(io.StringIO(_get(url).text))
        x = x[x.METHODOLOGY == x.REF_AREA.map({"GBR": "HICP"}).fillna("N")]  # o índice nacional do Reino Unido na OCDE é o CPIH; a meta usa o CPI
        partes.append(x[["REF_AREA", "TIME_PERIOD", "OBS_VALUE"]].dropna())
        time.sleep(3)  # a OCDE limita pedidos seguidos
    df = pd.concat(partes)
    df = pd.DataFrame({"pais": df.REF_AREA.map(volta), "mes": df.TIME_PERIOD + "-01", "inflacao": df.OBS_VALUE.round(3)})
    df = df.drop_duplicates(["pais", "mes"], keep="last").sort_values(["pais", "mes"])
    df.to_csv(PASTA / "inflacao_ocde.csv", index=False)
    print(f"  Inflação por país (OCDE): {df.pais.nunique()} países, até {df.mes.max()[:7]}")


def atividade() -> None:
    """Indicador antecedente e confiança empresarial por país (OCDE) em oecd_atividade.csv."""
    iso3 = list(PAISES.values()) + list(OCDE_EXTRA.values())
    volta = {v: k for k, v in {**PAISES, **OCDE_EXTRA}.items()}
    partes = []
    for medida, nome in (("LI", "cli"), ("BCICP", "confianca")):
        url = (f"https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_CLI,4.1/{'+'.join(iso3)}.M.{medida}...AA...H"
               "?startPeriod=2000-01&format=csv")
        df = pd.read_csv(io.StringIO(_get(url).text))
        df = df[df.TRANSFORMATION == "IX"][["REF_AREA", "TIME_PERIOD", "OBS_VALUE"]].dropna()
        df.columns = ["pais", "mes", "valor"]
        df["pais"] = df.pais.map(volta)
        df["mes"] = df.mes + "-01"
        df["indicador"] = nome
        partes.append(df)
        time.sleep(3)  # a OCDE limita pedidos seguidos
    out = pd.concat(partes)[["pais", "mes", "indicador", "valor"]]
    out["valor"] = out.valor.round(3)
    if (PASTA / "oecd_atividade.csv").exists():  # a OCDE às vezes devolve um país sem o último mês: o que já estava guardado fica
        out = pd.concat([out, pd.read_csv(PASTA / "oecd_atividade.csv")]).drop_duplicates(["pais", "mes", "indicador"])
    out.sort_values(["indicador", "pais", "mes"]).to_csv(PASTA / "oecd_atividade.csv", index=False)
    print(f"  OCDE (CLI e confiança): {out.pais.nunique()} países, até {out.mes.max()[:7]}")


def pib_componentes() -> None:
    url = ("https://apisidra.ibge.gov.br/values/t/6612/n1/all/v/9318/p/all/c11255/" + ",".join(SIDRA_COMP))
    js = _get(url).json()[1:]
    df = pd.DataFrame([(r["D3C"], SIDRA_COMP[r["D4C"]], r["V"]) for r in js], columns=["trimestre", "componente", "valor"])
    df["valor"] = pd.to_numeric(df.valor, errors="coerce")
    df = df.dropna().sort_values(["componente", "trimestre"])
    df.to_csv(PASTA / "pib_componentes_br.csv", index=False)
    print(f"  PIB por componente (IBGE): {df.trimestre.min()} a {df.trimestre.max()}")


RES_ITENS = {"IRFCLDT1_IRFCL65_USD": "total", "IRFCLDT1_IRFCL56_USD": "ouro", "IRFCLDT1_IRFCL56V_FTO": "ouro_oncas",
             "IRFCLDT4_IRFCL11_DIC_USD_USD": "dolar", "IRFCLDT4_IRFCL11_DIC_EUR_USD": "euro", "IRFCLDT4_IRFCL11_DIC_CNY_USD": "yuan",
             "IRFCLDT4_IRFCL11_DIC_GBP_USD": "libra", "IRFCLDT4_IRFCL11_DIC_JPY_USD": "iene", "IRFCLDT4_IRFCL11_DIC_XXDR_USD": "outras_moedas"}


def reservas() -> None:
    """Composição das reservas do Brasil (FMI, IRFCL), por mês, em reservas_fmi.csv."""
    url = ("https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IRFCL/+/BRA." + "+".join(RES_ITENS)
           + ".S1XS1311.M?c%5BTIME_PERIOD%5D=ge:2012-01")
    r = None
    for i in range(4):
        try:
            r = requests.get(url, headers={**CAB, "Accept": "application/vnd.sdmx.data+csv;version=2.0.0"}, timeout=180)
            if r.status_code == 200 and len(r.text) > 200:
                break
        except requests.RequestException:
            pass
        time.sleep(15 * (i + 1))
    if r is None or r.status_code != 200:
        raise RuntimeError("FMI (IRFCL) não respondeu")
    df = pd.read_csv(io.StringIO(r.text))
    df = df[df.INDICATOR.isin(RES_ITENS)][["TIME_PERIOD", "INDICATOR", "OBS_VALUE"]].dropna()
    df["mes"] = df.TIME_PERIOD.str.replace("-M", "-") + "-01"
    df["item"] = df.INDICATOR.map(RES_ITENS)
    df["valor"] = df.OBS_VALUE.round(0)
    df = df[["mes", "item", "valor"]].sort_values(["item", "mes"])
    df.to_csv(PASTA / "reservas_fmi.csv", index=False)
    print(f"  Reservas por moeda e ouro (FMI/IRFCL): {df.mes.min()[:7]} a {df.mes.max()[:7]}")


def atualizar() -> None:
    erros = []
    for nome, f in (("inflação BIS", inflacao), ("inflação OCDE", inflacao_ocde), ("OCDE", atividade), ("PIB componentes", pib_componentes), ("reservas FMI", reservas)):
        try:
            f()
        except Exception as e:  # noqa: BLE001
            erros.append(f"{nome}: {e}")
            print(f"  {nome}: {e}")
    if erros:
        raise RuntimeError("; ".join(erros))


if __name__ == "__main__":
    atualizar()
