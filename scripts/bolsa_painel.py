"""Dados da página Bolsa (prévia) e dos agregados monetários.

Fluxo por tipo de investidor na B3 (R$ milhões, saldo comprador − vendedor no mercado à vista):
    dados/b3/participacao_investidores.csv  (data, estrangeiro, institucional, pessoa_fisica, inst_financeira, outros)
    Fonte primária: B3, Boletim Diário do Mercado (participação dos investidores, D-2). Na prévia, o histórico
    de 12 meses veio da página pública de fluxo do site Dados de Mercado, que republica a B3.
Ibovespa, MSCI Emergentes (EEM) e MSCI ACWI (ACWI): dados/macro/mercados_globais.csv (Yahoo Finance).
Fundos de ações: dados/macro/cvm_fluxo_fundos.csv (CVM, informe diário), somado por mês.
Agregados monetários: dados/macro/agregados_monetarios.csv (BCB SGS 27791 M1, 27810 M2, 27815 M4; R$ bilhões, fim de mês).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
TIPOS = [("estrangeiro", "Estrangeiro"), ("institucional", "Institucional"), ("pessoa_fisica", "Pessoa física"),
         ("inst_financeira", "Instituição financeira"), ("outros", "Outros")]


def _r(x, n=2):
    return [None if v is None or not np.isfinite(v) else round(float(v), n) for v in x]


def fluxo() -> dict:
    c = RAIZ / "dados" / "b3" / "participacao_investidores.csv"
    if not c.exists():
        return {}
    f = pd.read_csv(c, dtype={"data": str}).sort_values("data")
    return {"d": f.data.tolist(), "tipos": [[k, n] for k, n in TIPOS], **{k: _r(f[k]) for k, _ in TIPOS}}


def mercado() -> dict:
    """Ibovespa em pontos e em US$ (PTAX), EEM e ACWI em US$ (preço), diário desde 2016."""
    m = pd.read_csv(RAIZ / "dados" / "macro" / "mercados_globais.csv", index_col="data")
    pt = pd.read_csv(RAIZ / "data" / "ptax_venda.csv", dtype={"data": str}).set_index("data").valor.astype(float)
    ib = m["^BVSP"].dropna()
    ib = ib[ib.index >= "2016-01-01"]
    idx = ib.index
    px = pt.reindex(pt.index.union(idx)).ffill().reindex(idx)
    eem = m["EEM"].reindex(m.index).ffill().reindex(idx)
    acwi = m["ACWI"].reindex(m.index).ffill().reindex(idx)
    return {"d": list(idx), "ibov": _r(ib.values, 0), "ibov_usd": _r((ib / px).values, 2), "eem": _r(eem.values, 2), "acwi": _r(acwi.values, 2)}


def fundos_acoes() -> dict:
    c = RAIZ / "dados" / "macro" / "cvm_fluxo_fundos.csv"
    if not c.exists():
        return {}
    f = pd.read_csv(c, dtype={"data": str})
    f = f[(f.grupo == "Ações") & (f.fundos >= 500)]  # dias com informe incompleto ficam de fora
    f["mes"] = f.data.str[:7]
    g = f.groupby("mes").agg(liquida=("liquida", "sum"), dias=("data", "count"), pl=("pl", "last"))
    g = g[g.dias >= 10]
    return {"m": [m + "-01" for m in g.index], "liquida": _r(g.liquida.values / 1000, 2), "pl": _r(g.pl.values / 1000, 1)}


def agregados() -> dict:
    """Usa as séries do SGS na coleta diária (27791, 27810, 27815; R$ mil) e, enquanto não houver, o arquivo da prévia (R$ bi)."""
    sgs = pd.read_csv(RAIZ / "dados" / "macro" / "bcb_sgs.csv", dtype={"data": str})
    cods = {27791: "m1", 27810: "m2", 27815: "m4"}
    x = sgs[sgs.codigo.isin(cods)]
    if x.codigo.nunique() == 3:
        a = x.assign(k=x.codigo.map(cods)).pivot_table(index="data", columns="k", values="valor") / 1e6
    else:
        c = RAIZ / "dados" / "macro" / "agregados_monetarios.csv"
        if not c.exists():
            return {}
        a = pd.read_csv(c, dtype={"data": str}).sort_values("data").set_index("data")
    a = a.sort_index()
    yoy = (a / a.shift(12) - 1) * 100
    return {"d": list(a.index), **{k: _r(a[k].values, 1) for k in a}, **{k + "_12m": _r(yoy[k].values, 2) for k in a}}


def montar() -> dict:
    return {"fluxo": fluxo(), "mercado": mercado(), "fundos": fundos_acoes()}


if __name__ == "__main__":
    b = montar()
    print(len(b["fluxo"]["d"]), len(b["mercado"]["d"]), b["fundos"]["m"][-3:], b["fundos"]["liquida"][-3:])
    print(agregados()["m1_12m"][-3:])
