"""Índice 80/20 na página Exterior: série, estatísticas, retorno por ano, desenhos alternativos e custo do hedge."""
from __future__ import annotations

import numpy as np
import pandas as pd

from comum import RAIZ, bloco


@bloco("índice 80/20")
def indice8020(macro: dict) -> dict:
    """Índice 80/20 (data/indice_8020_a.csv) para a página Exterior: série, estatísticas e retorno por ano contra o CDI."""
    c = RAIZ / "data" / "indice_8020_a.csv"
    if not c.exists():
        return {}
    s = pd.read_csv(c, dtype={"data": str}).set_index("data").valor.astype(float).sort_index()
    cdi = (macro.get("global") or {}).get("cdi") or {}
    cd = pd.Series(cdi.get("v", []), index=cdi.get("d", []), dtype=float).sort_index()
    r = s.pct_change().dropna()
    anos = (pd.Timestamp(s.index[-1]) - pd.Timestamp(s.index[0])).days / 365.25
    cagr = (s.iloc[-1] / s.iloc[0]) ** (1 / anos) - 1
    dd = s / s.cummax() - 1
    st = {"retorno_aa": cagr * 100, "vol_aa": r.std() * np.sqrt(252) * 100, "max_dd": dd.min() * 100}
    fim_dd = dd.idxmin()
    fim = s.groupby(pd.to_datetime(s.index).year).last()
    cd = cd[cd.index <= s.index[-1]]  # CDI até a última data do índice
    fim_c = cd.groupby(pd.to_datetime(cd.index).year).last() if len(cd) else pd.Series(dtype=float)
    anos_l = []
    prev, prev_c = s.iloc[0], (cd[cd.index <= s.index[0]].iloc[-1] if len(cd[cd.index <= s.index[0]]) else None)
    for a, v in fim.items():
        vc = fim_c.get(a)
        anos_l.append([int(a), (v / prev - 1) * 100, (vc / prev_c - 1) * 100 if vc is not None and prev_c else None])
        prev, prev_c = v, vc
    dt = pd.to_datetime(pd.Series(s.index))
    manter = ((dt >= dt.max() - pd.DateOffset(years=3)) | (pd.Series(s.index) == pd.Series(s.index).groupby(dt.dt.to_period("W")).transform("max"))).values
    s2 = s[manter]
    st = {k: round(float(v), 4) for k, v in st.items()}
    st.update({"max_dd_de": s[:fim_dd].idxmax(), "max_dd_ate": fim_dd})
    out = {"d": list(s2.index), "v": [round(float(x), 4) for x in s2.values], "inicio": s.index[0], "stats": st,
           "anos": [[a, round(x, 4), (round(y, 4) if y is not None else None)] for a, x, y in anos_l]}
    out.update(hedge_b3(s, manter))
    out.update(variantes_8020(cd))
    return out


@bloco("variantes do 80/20")
def variantes_8020(cd) -> dict:
    """Prévia: três desenhos do 80/20 para discutir o hedge (A atual; B ações em R$ + RF global com hedge; C tudo com hedge)."""
    import indice_8020 as ix
    v = ix.variantes()
    K = ("A", "B", "C", "A60", "B60", "C60", "A40", "B40", "C40")
    df = pd.DataFrame({k: v[k] for k in K}).dropna()
    anos = []
    fim = df.groupby(pd.to_datetime(df.index).year).last()
    cd = cd[cd.index <= df.index[-1]]  # CDI até a mesma data das versões, para a linha do ano corrente bater
    fim_c = cd.groupby(pd.to_datetime(cd.index).year).last() if len(cd) else pd.Series(dtype=float)
    prev = df.iloc[0]
    prev_c = cd[cd.index <= df.index[0]].iloc[-1] if len(cd[cd.index <= df.index[0]]) else None
    for a, row in fim.iterrows():
        vc = fim_c.get(a)
        anos.append([int(a)] + [round((row[k] / prev[k] - 1) * 100, 3) for k in K] + [round((vc / prev_c - 1) * 100, 3) if vc is not None and prev_c else None])
        prev, prev_c = row, vc
    dt = pd.to_datetime(pd.Series(df.index))
    manter = ((dt >= dt.max() - pd.DateOffset(years=3)) | (pd.Series(df.index) == pd.Series(df.index).groupby(dt.dt.to_period("W")).transform("max"))).values
    d2 = df[manter]
    return {"variantes": {"d": list(d2.index), **{k: [round(float(x), 4) for x in d2[k]] for k in K}, "anos": anos, "chaves": list(K)}}


@bloco("índice 80/20 com hedge B3")
def hedge_b3(s, manter) -> dict:
    """Variante do 80/20 com o custo de mercado do hedge (cupom cambial e pré da B3, 30 dias) e o custo do hedge ao longo do tempo."""
    import indice_8020 as ix
    if not (RAIZ / "data" / "cupom_limpo_30d.csv").exists():
        return {}
    b = ix.calcular(hedge="b3").indice
    b = b * float(s[b.index[0]]) / float(b.iloc[0])  # começa no mesmo nível da versão A
    b = b[b.index.isin(s.index[manter])]
    cup, pre, sofr, cdi = (ix.serie(n) for n in ("cupom_limpo_30d", "pre_30d", "sofr", "cdi_diario"))
    df = pd.DataFrame({"cupom": cup, "pre": pre}).join(sofr.rename("sofr"), how="left").join(cdi.rename("cdi"), how="left").ffill().dropna()
    cdi_aa = ((1 + df.cdi / 100) ** 252 - 1) * 100
    df = df.assign(custo=df.cupom - df.sofr, carrego_b3=df.pre - df.cupom, carrego_livro=cdi_aa - df.sofr)
    dt = pd.to_datetime(pd.Series(df.index))
    m = ((dt >= dt.max() - pd.DateOffset(years=3)) | (pd.Series(df.index) == pd.Series(df.index).groupby(dt.dt.to_period("W")).transform("max"))).values
    df = df[m]
    r = lambda x: [round(float(v), 3) for v in x]  # noqa: E731
    return {"b3": {"d": list(b.index), "v": r(b.values)},
            "hedge": {"d": list(df.index), "cupom": r(df.cupom), "sofr": r(df.sofr), "custo": r(df.custo),
                      "carrego_b3": r(df.carrego_b3), "carrego_livro": r(df.carrego_livro)}}
