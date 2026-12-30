"""Coletas acrescentadas em 22/12/2026: Focus de preços, emprego e contas externas, projeções do Fed (SEP) e risco geopolítico.

Saídas:
    dados/macro/focus_extra.csv     Focus anual: IPCA por grupo, desocupação e contas externas (mediana e respondentes)
    dados/macro/fed_sep.csv         medianas do Summary of Economic Projections do Fed, com cada versão publicada (FRED/ALFRED)
    dados/global/gpr_diario.csv     índice de risco geopolítico de Caldara e Iacoviello, diário
    dados/global/gpr_mensal.csv     o mesmo índice, mensal, do mundo e de alguns países
As séries de um código só (swap cambial, crédito das famílias, núcleos dos EUA) entram pelas listas SGS e FRED de macro.py.
"""
from __future__ import annotations

import io
import json
import os
from datetime import date

import pandas as pd

import macro
from comum import DADOS

# ---------------------------------------------------------------- Focus
FOCUS = ["IPCA Serviços", "IPCA Livres", "IPCA Administrados", "IPCA Alimentação no domicílio",
         "Taxa de desocupação", "Conta corrente", "Balança comercial", "Investimento direto no país"]
FOCUS_INICIO = date(2021, 1, 1)


def filtro_focus(indicador: str, desde: date) -> str:
    """A balança comercial vem em três linhas (exportações, importações e saldo); só o saldo entra."""
    f = f"Indicador eq '{indicador}' and Data ge '{desde.isoformat()}' and baseCalculo eq 0"
    return f + " and IndicadorDetalhe eq 'Saldo'" if indicador == "Balança comercial" else f


def focus(desde: date) -> None:
    """Focus anual dos indicadores extras (preços por grupo, desocupação, contas externas) em focus_extra.csv. Indicador novo entra com o
    histórico inteiro."""
    caminho = macro.PASTA / "focus_extra.csv"
    ja = set(pd.read_csv(caminho, usecols=["indicador"]).indicador) if caminho.exists() else set()
    for ind in FOCUS:
        a = macro._olinda("ExpectativasMercadoAnuais", filtro_focus(ind, desde if ind in ja else FOCUS_INICIO),
                          "Indicador,Data,DataReferencia,Mediana,numeroRespondentes")
        if len(a):
            a = a.rename(columns={"Indicador": "indicador", "Data": "data", "DataReferencia": "ano", "Mediana": "mediana",
                                  "numeroRespondentes": "respondentes"})
            macro._upsert("focus_extra.csv", a[["data", "indicador", "ano", "mediana", "respondentes"]],
                          ["data", "indicador", "ano"], ["indicador", "ano", "data"])
    print("  Focus de preços, emprego e contas externas: atualizado")


# ---------------------------------------------------------------- projeções do Fed
SEP = ["FEDTARMD", "FEDTARMDLR", "GDPC1MD", "UNRATEMD", "PCECTPIMD", "JCXFEMD"]


def sep_linhas(codigo: str, texto: str) -> pd.DataFrame:
    """Resposta da API do FRED com todas as versões: cada linha é um valor e o intervalo em que ele foi o publicado.

    ref é a observação (ano projetado, ou a reunião no longo prazo) e data é o dia da publicação.
    """
    obs = json.loads(texto)["observations"]
    d = pd.DataFrame({"codigo": codigo, "ref": [o["date"] for o in obs], "valor": [o["value"] for o in obs],
                      "data": [o["realtime_start"] for o in obs], "ate": [o["realtime_end"] for o in obs]})
    d["valor"] = pd.to_numeric(d.valor, errors="coerce")
    return d.dropna(subset=["valor"])


def fed_sep() -> None:
    """Projeções dos dirigentes do Fed (SEP), todas as edições, pela API do FRED. Sem a chave FRED_API_KEY, não faz nada."""
    chave = os.environ.get("FRED_API_KEY", "").strip()
    if not chave:  # só a API oficial entrega as versões anteriores
        print("  SEP: sem FRED_API_KEY, pulado")
        return
    partes, faltam = [], []
    for cod in SEP:
        url = ("https://api.stlouisfed.org/fred/series/observations?file_type=json&realtime_start=1776-07-04"
               f"&realtime_end=9999-12-31&series_id={cod}&api_key={chave}")
        try:
            partes.append(sep_linhas(cod, macro._get(url, cab={}).text))
        except Exception as e:  # noqa: BLE001
            print(f"  SEP {cod}: {str(e).replace(chave, '***')}")
            faltam.append(cod)
    if partes:
        macro._upsert("fed_sep.csv", pd.concat(partes, ignore_index=True), ["codigo", "ref", "data"], ["codigo", "ref", "data"])
        print(f"  SEP: {len(partes)} séries")
    if faltam:
        raise RuntimeError(f"SEP sem resposta: {', '.join(faltam)}")


# ---------------------------------------------------------------- risco geopolítico
GPR = "https://www.matteoiacoviello.com/gpr_files/"
GPR_PAISES = {"GPRC_BRA": "brasil", "GPRC_USA": "eua", "GPRC_CHN": "china", "GPRC_RUS": "russia", "GPRC_ISR": "israel",
              "GPRC_SAU": "arabia_saudita"}


def gpr_diario(d: pd.DataFrame) -> pd.DataFrame:
    s = pd.DataFrame({"data": pd.to_datetime(d["date"]).dt.strftime("%Y-%m-%d"), "gpr": d.GPRD, "atos": d.GPRD_ACT,
                      "ameacas": d.GPRD_THREAT})
    return s.dropna().round(2)


def gpr_mensal(d: pd.DataFrame) -> pd.DataFrame:
    s = pd.DataFrame({"mes": pd.to_datetime(d["month"]).dt.strftime("%Y-%m-%d"), "gpr": d.GPR,
                      **{nome: d[col] for col, nome in GPR_PAISES.items() if col in d}})
    return s.dropna(subset=["gpr"]).round(3)


def gpr() -> None:
    pasta = DADOS / "global"
    pasta.mkdir(parents=True, exist_ok=True)
    for arquivo, saida, montar in (("data_gpr_daily_recent.dta", "gpr_diario.csv", gpr_diario),
                                   ("data_gpr_export.dta", "gpr_mensal.csv", gpr_mensal)):
        df = montar(pd.read_stata(io.BytesIO(macro._get(GPR + arquivo).content)))
        antes = pd.read_csv(pasta / saida) if (pasta / saida).exists() else df
        if len(df) < 0.99 * len(antes):  # arquivo cortado na origem não apaga histórico
            raise RuntimeError(f"GPR: {arquivo} veio com {len(df)} linhas, menos que as {len(antes)} guardadas")
        df.to_csv(pasta / saida, index=False)
        print(f"  GPR: {saida}, {len(df)} linhas")
