"""Importa a série histórica do IDA e do IDA LIQ a partir de retornos diários exportados (planilha importada).

O site público da ANBIMA só mantém ~5 dias do IDA. A planilha traz o retorno diário de cada índice desde o início.
O número-índice é reconstruído de trás para frente a partir do primeiro número-índice publicado pela ANBIMA
que já está na base:  índice(dia anterior) = índice(dia) / (1 + retorno(dia)).
Com o número-índice, recalcula as variações no mês, no ano, em 12 e em 24 meses.

Uso:  python scripts/uma_vez/importar_ida_historico.py caminho/da/planilha.xlsx
Saídas:
    dados/anbima/importados/ida_retornos_historico_importado.csv   retornos como vieram na planilha
    dados/anbima/ida_resumo.csv                             ganha as datas anteriores às da ANBIMA (fonte = histórico importado)
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)


import pandas as pd

from comum import DADOS

PASTA = DADOS / "anbima"
NOMES = {  # nome na planilha -> nome na ANBIMA
    "IDA-DI": "IDA - DI", "IDA-GERAL": "IDA - GERAL", "IDA-IPCA": "IDA - IPCA",
    "IDA-IPCA Infraestrutura": "IDA - IPCA Infraestrutura", "IDA-IPCA ex-Infraestrutura": "IDA - IPCA ex-Infraestrutura",
    "IDA LIQ-DI": "IDA LIQ - DI", "IDA LIQ-GERAL": "IDA LIQ - GERAL", "IDA LIQ-IPCA": "IDA LIQ - IPCA",
    "IDA LIQ-IPCA Infraestrutura": "IDA LIQ - IPCA Infraestrutura",
}


def variacao_desde(serie: pd.Series, chave) -> pd.Series:
    """Variação (%) do índice sobre o último valor do período anterior definido por `chave`."""
    fim_periodo = serie.groupby(chave).last()
    anterior = fim_periodo.shift()
    return (serie / chave.map(anterior).values - 1) * 100


def main(arquivo: str) -> None:
    """Importa uma vez a planilha de retornos diários do IDA e reconstrói o número-índice para trás a partir do oficial. Não mexe nas linhas da
    ANBIMA."""
    bruto = pd.read_excel(arquivo, header=0)
    bruto = bruto[pd.to_datetime(bruto["Data"], errors="coerce").notna()].copy()
    bruto["data"] = pd.to_datetime(bruto["Data"]).dt.strftime("%Y-%m-%d")
    bruto["retorno"] = pd.to_numeric(bruto["Retorno"], errors="coerce")
    bruto["indice"] = bruto["Nome do Ativo"].map(NOMES)
    if bruto.indice.isna().any():
        raise SystemExit(f"Índices desconhecidos na planilha: {sorted(bruto.loc[bruto.indice.isna(), 'Nome do Ativo'].unique())}")
    (PASTA / "importados").mkdir(parents=True, exist_ok=True)
    bruto[["indice", "data", "retorno"]].sort_values(["indice", "data"]).to_csv(
        PASTA / "importados" / "ida_retornos_historico_importado.csv", index=False)

    anbima = pd.read_csv(PASTA / "ida_resumo.csv", dtype={"data": str})
    if "fonte" not in anbima:
        anbima["fonte"] = "ANBIMA"
    anbima["fonte"] = anbima.fonte.fillna("ANBIMA")
    oficiais = anbima[anbima.fonte == "ANBIMA"]

    novos = []
    for indice, g in bruto.groupby("indice"):
        g = g.sort_values("data").reset_index(drop=True)
        of = oficiais[oficiais.indice == indice].sort_values("data")
        if of.empty:
            print(f"  {indice}: sem número-índice da ANBIMA para ancorar; ignorado")
            continue
        ancora = of.iloc[0]
        pos = g.index[g.data == ancora.data]
        if not len(pos):
            print(f"  {indice}: a planilha não tem a data {ancora.data}; ignorado")
            continue
        k = pos[0]
        # índice nos dias da planilha até a âncora, e um dia-base antes do primeiro retorno
        idx = [None] * (k + 1)
        idx[k] = ancora.numero_indice
        for i in range(k, 0, -1):
            idx[i - 1] = idx[i] / (1 + g.retorno[i])
        base = idx[0] / (1 + g.retorno[0])
        s = pd.Series([base] + idx, index=["base"] + list(g.data[: k + 1]))
        datas = pd.to_datetime(pd.Series(s.index[1:], index=s.index[1:]))
        serie = s.iloc[1:]
        df = pd.DataFrame({"indice": indice, "data": serie.index, "numero_indice": serie.values,
                           "var_dia": (g.retorno[: k + 1] * 100).values})
        df["var_mes"] = variacao_desde(serie, datas.dt.to_period("M")).values
        df["var_ano"] = variacao_desde(serie, datas.dt.year).values
        dt = datas.reset_index(drop=True)
        for meses, col in ((12, "var_12m"), (24, "var_24m")):
            alvo = dt - pd.DateOffset(months=meses)
            pos_ref = dt.searchsorted(alvo, side="right") - 1
            ref = [serie.iloc[p] if p >= 0 and dt.iloc[0] <= alvo.iloc[i] else None for i, p in enumerate(pos_ref)]
            df[col] = [(v / r - 1) * 100 if r else None for v, r in zip(serie.values, ref)]
        df = df[df.data < ancora.data]  # a ANBIMA continua valendo a partir da âncora
        df["familia"] = "IDA LIQ" if indice.startswith("IDA LIQ") else "IDA"
        df["fonte"] = "Histórico importado (retorno diário)"
        novos.append(df)
        print(f"  {indice}: {len(df)} datas importadas, de {df.data.min()} a {df.data.max()}")

    tudo = pd.concat([anbima[anbima.fonte == "ANBIMA"], *novos], ignore_index=True)
    colunas = ["data", "familia", "indice", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m",
               "duration_du", "peso", "valor_mercado_mi", "fonte"]
    tudo = tudo.reindex(columns=colunas).sort_values(["data", "familia", "indice"])
    for c in ["numero_indice"]:
        tudo[c] = tudo[c].round(6)
    for c in ["var_dia", "var_mes", "var_ano", "var_12m", "var_24m"]:
        tudo[c] = tudo[c].round(4)
    tudo.to_csv(PASTA / "ida_resumo.csv", index=False)
    print(f"ida_resumo.csv: {len(tudo)} linhas, de {tudo.data.min()} a {tudo.data.max()}")


if __name__ == "__main__":
    main(sys.argv[1])
