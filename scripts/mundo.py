"""Comparação entre países: inflação, atividade (OCDE) e PIB do Brasil por componente.

Uso:
    python scripts/mundo.py        atualiza tudo (rotina diária; baixa o histórico inteiro, são arquivos pequenos)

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
"""
from __future__ import annotations

import io
import time

import pandas as pd
import requests

from comum import DADOS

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
    url = ("https://stats.bis.org/api/v2/data/dataflow/BIS/WS_LONG_CPI/1.0/M." + "+".join(PAISES)
           + ".771?startPeriod=2000-01&format=csv")
    df = pd.read_csv(io.StringIO(_get(url).text))
    df = df[["REF_AREA", "TIME_PERIOD", "OBS_VALUE"]].dropna()
    df.columns = ["pais", "mes", "inflacao"]
    df["mes"] = df.mes + "-01"
    df["inflacao"] = df.inflacao.round(3)
    df.sort_values(["pais", "mes"]).to_csv(PASTA / "inflacao_paises.csv", index=False)
    print(f"  Inflação por país (BIS): {df.pais.nunique()} países, até {df.mes.max()[:7]}")


def atividade() -> None:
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


def atualizar() -> None:
    erros = []
    for nome, f in (("inflação BIS", inflacao), ("OCDE", atividade), ("PIB componentes", pib_componentes)):
        try:
            f()
        except Exception as e:  # noqa: BLE001
            erros.append(f"{nome}: {e}")
            print(f"  {nome}: {e}")
    if erros:
        raise RuntimeError("; ".join(erros))


if __name__ == "__main__":
    atualizar()
