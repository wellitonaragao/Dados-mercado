"""Importa a série histórica de PU, taxa indicativa e duration das NTN-B (planilha importada).

A planilha tem uma coluna de data e, para cada título, três colunas: PU Indicativo, Taxa Indicativa (decimal)
e Duration (anos). A ANBIMA só mantém ~5 dias no site, então o histórico anterior vem desta planilha.

Uso:  python scripts/uma_vez/importar_ntnb_historico.py caminho/da/planilha.xlsx
Saídas:
    dados/anbima/importados/ntnb_historico_importado.csv   série como veio da planilha (taxa em % a.a.)
    dados/anbima/titulos_publicos.csv               ganha as NTN-B das datas anteriores à coleta da ANBIMA
                                                    (fonte = histórico importado) e a duration das NTN-B já coletadas
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)


import pandas as pd

from comum import DADOS

PASTA = DADOS / "anbima"
CAMPOS = {"PU Indicativo": "pu", "Taxa Indicativa": "tx_indicativa", "Duration": "duration_anos"}


def ler_planilha(arquivo: str) -> pd.DataFrame:
    """Lê a planilha de NTN-B (um bloco de colunas por título) e devolve uma linha por data e vencimento: PU, taxa e duration."""
    bruto = pd.read_excel(arquivo, header=None)
    titulos = bruto.iloc[0].ffill()
    campos = bruto.iloc[1]
    corpo = bruto.iloc[2:].copy()
    corpo[0] = pd.to_datetime(corpo[0], errors="coerce")
    corpo = corpo[corpo[0].notna()]
    partes = []
    for j in range(1, bruto.shape[1]):
        campo = CAMPOS.get(str(campos[j]).strip())
        if not campo:
            continue
        venc = pd.to_datetime(str(titulos[j]).split()[-1], format="%Y%m%d").strftime("%Y-%m-%d")
        partes.append(pd.DataFrame({"data": corpo[0].dt.strftime("%Y-%m-%d").values, "vencimento": venc, "campo": campo,
                                    "valor": pd.to_numeric(corpo[j], errors="coerce").values}))
    longo = pd.concat(partes).dropna(subset=["valor"])
    largo = longo.pivot_table(index=["data", "vencimento"], columns="campo", values="valor").reset_index()
    largo = largo.dropna(subset=["tx_indicativa", "pu"])  # linhas só com duration não são preço
    largo["tx_indicativa"] = (largo.tx_indicativa * 100).round(4)
    largo["pu"] = largo.pu.round(6)
    largo["duration_anos"] = largo.duration_anos.round(6)
    return largo[["data", "vencimento", "pu", "tx_indicativa", "duration_anos"]].sort_values(["vencimento", "data"])


def main(arquivo: str) -> None:
    """Importa uma vez o histórico de NTN-B anterior à coleta, marcado na coluna fonte. As linhas da ANBIMA ficam como estão."""
    hist = ler_planilha(arquivo)
    (PASTA / "importados").mkdir(parents=True, exist_ok=True)
    hist.to_csv(PASTA / "importados" / "ntnb_historico_importado.csv", index=False)

    tit = pd.read_csv(PASTA / "titulos_publicos.csv", dtype={"data": str, "codigo_selic": str})
    if "fonte" not in tit:
        tit["fonte"] = "ANBIMA"
    tit["fonte"] = tit.fonte.fillna("ANBIMA")
    oficial = tit[tit.fonte == "ANBIMA"].drop(columns=["duration_anos"], errors="ignore")
    inicio_anbima = oficial.data.min()

    # duration da planilha também para as NTN-B já coletadas da ANBIMA
    oficial = oficial.merge(hist[["data", "vencimento", "duration_anos"]], on=["data", "vencimento"], how="left")
    oficial.loc[oficial.titulo != "NTN-B", "duration_anos"] = None

    antigos = hist[hist.data < inicio_anbima].copy()
    antigos.insert(1, "titulo", "NTN-B")
    antigos["codigo_selic"] = "760199"
    antigos["criterio"] = None
    antigos["fonte"] = "Histórico importado"
    tudo = pd.concat([oficial, antigos], ignore_index=True)
    colunas = list(dict.fromkeys(list(oficial.columns) + ["duration_anos", "fonte"]))
    tudo = tudo.reindex(columns=colunas).sort_values(["data", "titulo", "vencimento"])
    tudo.to_csv(PASTA / "titulos_publicos.csv", index=False)
    print(f"NTN-B importadas: {len(antigos)} linhas de {antigos.vencimento.nunique()} títulos, "
          f"de {antigos.data.min()} a {antigos.data.max()}; titulos_publicos.csv com {len(tudo)} linhas")


if __name__ == "__main__":
    main(sys.argv[1])
