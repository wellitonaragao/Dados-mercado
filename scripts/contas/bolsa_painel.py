"""Dados da página Bolsa (prévia) e dos agregados monetários.

Fluxo por tipo de investidor na B3 (R$ milhões, saldo comprador − vendedor no mercado à vista):
    dados/b3/participacao_investidores.csv  (data, estrangeiro, institucional, pessoa_fisica, inst_financeira, outros)
    Fonte primária: B3, Boletim Diário do Mercado (participação dos investidores, D-2). Na prévia, o histórico
    de 12 meses veio da página pública de fluxo do site Dados de Mercado, que republica a B3.
Ibovespa, MSCI Emergentes (EEM) e MSCI ACWI (ACWI): dados/macro/mercados_globais.csv (Yahoo Finance).
Fundos de ações: dados/macro/cvm_fluxo_fundos.csv (CVM, informe diário), somado por mês.
P/L, dividend yield e prêmio de risco do Ibovespa: dados/b3/pl_ibovespa.csv (série), pl_empresas.csv (por papel) e
    pl_proventos_mes.csv (DY pelo mês da data-com), gerados por scripts/coleta/bolsa_pl.py (B3 e CVM).
Agregados monetários: dados/macro/agregados_monetarios.csv (BCB SGS 27791 M1, 27810 M2, 27815 M4; R$ bilhões, fim de mês).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json

import numpy as np
import pandas as pd

import global_dados as gd

RAIZ = Path(__file__).resolve().parents[2]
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
    """Ibovespa em pontos e em US$ (PTAX), EEM e ACWI em US$ com dividendos reinvestidos (o Ibovespa já é de retorno total), diário desde 2016."""
    m = pd.read_csv(RAIZ / "dados" / "macro" / "mercados_globais.csv", index_col="data")
    pt = pd.read_csv(RAIZ / "data" / "ptax_venda.csv", dtype={"data": str}).set_index("data").valor.astype(float)
    ib = m["^BVSP"].dropna()
    ib = ib[ib.index >= "2016-01-01"]
    idx = ib.index
    px = pt.reindex(pt.index.union(idx)).ffill().reindex(idx)
    dv = pd.read_csv(RAIZ / "dados" / "macro" / "mercados_globais_dividendos.csv", dtype={"data": str})
    eem, acwi = (gd._ret_total(m[t], dv[dv.ticker == t].set_index("data").dividendo).reindex(m.index).ffill().reindex(idx) for t in ("EEM", "ACWI"))
    return {"d": list(idx), "ibov": _r(ib.values, 0), "ibov_usd": _r((ib / px).values, 2), "eem": _r(eem.values, 2), "acwi": _r(acwi.values, 2)}


def fundos_acoes() -> dict:
    c = RAIZ / "dados" / "macro" / "cvm_fluxo_fundos.csv"
    if not c.exists():
        return {}
    f = pd.read_csv(c, dtype={"data": str})
    f = f[(f.grupo == "Ações") & (f.fundos >= 500)]  # dias com informe incompleto ficam de fora
    f["mes"] = f.data.str[:7]
    g = f.groupby("mes").agg(liquida=("liquida", "sum"), dias=("data", "count"), pl=("pl", lambda x: x.tail(5).median()), ult=("data", "last"))
    fechado = np.array([np.busday_count(u, f"{pd.Period(m) + 1}-01") <= 2 for m, u in g.ult.items()], dtype=bool)  # o mês em andamento não soma como mês cheio
    g = g[(g.dias >= 10) & fechado]
    return {"m": [m + "-01" for m in g.index], "liquida": _r(g.liquida.values / 1000, 2), "pl": _r(g.pl.values / 1000, 1)}


def agregados() -> dict:
    """Usa as séries do SGS na coleta diária (27791, 27810, 27815; R$ mil) e, enquanto não houver, o arquivo da prévia (R$ bi)."""
    sgs = pd.read_csv(RAIZ / "dados" / "macro" / "bcb_sgs.csv", dtype={"data": str})
    cods = {27791: "m1", 27810: "m2", 27815: "m4"}
    x = sgs[sgs.codigo.isin(cods)]
    a = x.assign(k=x.codigo.map(cods)).pivot_table(index="data", columns="k", values="valor") / 1e6 if x.codigo.nunique() == 3 else None
    c = RAIZ / "dados" / "macro" / "agregados_monetarios.csv"
    if c.exists():  # arquivo da prévia (R$ bi, desde 2017): completa os meses que o SGS ainda não tem na coleta
        p = pd.read_csv(c, dtype={"data": str}).sort_values("data").set_index("data")
        a = p if a is None else a.combine_first(p)
    if a is None or a.empty:
        return {}
    a = a.sort_index()
    yoy = (a / a.shift(12) - 1) * 100
    return {"d": list(a.index), **{k: _r(a[k].values, 1) for k in a}, **{k + "_12m": _r(yoy[k].values, 2) for k in a}}


SETOR_CURTO = {"Petróleo, Gás e Biocombustíveis": "Petróleo e gás", "Tecnologia da Informação": "Tecnologia", "Utilidade Pública": "Utilidade pública",
               "Materiais Básicos": "Materiais básicos", "Bens Industriais": "Bens industriais", "Consumo Cíclico": "Consumo cíclico",
               "Consumo não Cíclico": "Consumo não cíclico"}


def _setor(s: str) -> str:
    """Setor econômico da B3 (primeiro nível), com nome curto para caber nos gráficos."""
    n = (s or "Sem classificação").split(" / ")[0].replace(". ", ", ")
    return SETOR_CURTO.get(n, n)


def preco_lucro() -> dict:
    """P/L, prêmio e dividend yield do Ibovespa para a página: série diária, quadro por setor, por papel e proventos por mês."""
    a = RAIZ / "dados" / "b3" / "pl_ibovespa.csv"
    e = RAIZ / "dados" / "b3" / "pl_empresas.csv"
    if not a.exists() or not e.exists():
        return {}
    s = pd.read_csv(a, dtype={"data": str}).sort_values("data")
    x = pd.read_csv(e, dtype={"data": str})
    x["setor1"] = x.setor.map(_setor)
    x["valor"] = x.part  # proporcional ao valor na carteira (participação na B3)
    x["lucro"] = np.where(x.preco > 0, x.part / x.preco * x.lpa, np.nan)
    tot_l = x.lucro.sum()
    g = x.groupby("setor1").agg(peso=("part", "sum"), lucro=("lucro", "sum"))
    g["peso_lucro"] = g.lucro / tot_l * 100
    g["pl"] = np.where(g.lucro > 0, g.peso / g.lucro, np.nan)
    g = g.sort_values("peso", ascending=False)
    m = RAIZ / "dados" / "b3" / "pl_proventos_mes.csv"
    dm = pd.read_csv(m) if m.exists() else pd.DataFrame(columns=["mes", "dy"])
    tri = lambda d: f"{(int(d[5:7]) + 2) // 3}T{d[2:4]}" if isinstance(d, str) else None
    x = x.sort_values("part", ascending=False)
    ult = {k: (None if pd.isna(v) else (v.item() if hasattr(v, "item") else v)) for k, v in s.iloc[-1].items()}
    # P/L sem Vale e Petrobras: as duas maiores empresas do índice, cujo lucro de 12 meses oscila com minério e petróleo
    vp = x.cod.str[:4].isin(["VALE", "PETR"])
    l_vp = x.loc[~vp, "lucro"].sum()
    if l_vp > 0 and str(x.data.iloc[0]) == str(ult.get("data")):
        ult["pl_sem_vale_petro"] = round(float(x.loc[~vp, "valor"].sum() / l_vp), 2)
        ult["peso_vale_petro"] = round(float(x.loc[vp, "part"].sum()), 2)
    return {
        "serie": {"d": s.data.tolist(), **{k: _r(s[k].values, 3) for k in ("pl", "pl_sem_extremos", "pl_sem_commodities", "pl_commodities", "lucro_preco", "dy", "juro_real_10a", "premio", "ibov")}},
        "ultimo": ult,
        "setores": {"nome": list(g.index), "peso": _r(g.peso.values, 2), "peso_lucro": _r(g.peso_lucro.values, 2), "pl": _r(g.pl.values, 2)},
        "dy_mes": {"m": [f"{v}-01" for v in dm.mes], "dy": _r(dm.dy.values, 3)},
        "empresas": {"cod": x.cod.tolist(), "nome": x.nome.str.strip().tolist(), "setor": x.setor1.tolist(), "peso": _r(x.part.values, 3),
                     "pl": _r(x.pl.values, 2), "lucro_bi": _r(x.lucro_12m.values / 1e9, 2), "dy": _r(x.dy.values, 2),
                     "balanco": [tri(d) for d in x.dt_refer], "commodity": x.commodity.astype(bool).tolist()},
    }


def carteira_viva() -> list[list]:
    """Ações da carteira mais recente do Ibovespa: [código, nome, setor, peso em %], do maior peso para o menor."""
    c = pd.read_csv(RAIZ / "dados" / "b3" / "ibov_carteira.csv")
    c = c[c.data == c.data.max()].sort_values("part", ascending=False)
    e = pd.read_csv(RAIZ / "dados" / "b3" / "ibov_empresas.csv").drop_duplicates("cod", keep="last").set_index("cod")
    setor = lambda cod: str(e.setor.fillna("").get(cod, "")).split(" / ")[0].replace(". ", ", ")  # noqa: E731
    return [[r.cod, str(r.nome).strip(), setor(r.cod), round(float(r.part), 3)] for r in c.itertuples()]


def historico_futuros(saida: Path, pasta: Path = RAIZ / "dados" / "b3", anos: int = 5) -> list[str]:
    """Grava saida/<contrato>.json com o ajuste de cada pregão dos contratos de DI, DAP (taxa, % a.a.) e dólar futuro (R$ por US$ 1)
    que ainda não venceram, no formato de docs/mercados/. Pregão sem ajuste fica de fora. Devolve os contratos gravados."""
    saida.mkdir(parents=True, exist_ok=True)
    feitos = []
    for arq, col, divisor in (("ajustes.csv", "taxa_ajuste", 1), ("ajustes_dol.csv", "ajuste", 1000)):
        a = pd.read_csv(pasta / arq, usecols=["data", "contrato", "vencimento", col], dtype={"data": str, "vencimento": str})
        ultimo = a.data.max()
        inicio = str((pd.Timestamp(ultimo) - pd.DateOffset(years=anos, days=15)).date())  # folga para o prazo de 5 anos ter ponto de partida
        a = a[(a.vencimento > ultimo) & (a.data >= inicio)].dropna(subset=[col]).sort_values("data")
        for cod, g in a.groupby("contrato"):
            dias = pd.to_datetime(g.data).diff().dt.days.iloc[1:].astype(int).tolist()
            (saida / f"{cod}.json").write_text(json.dumps({"t0": g.data.iloc[0], "dd": dias, "v": [round(float(v) / divisor, 5) for v in g[col]]}, separators=(",", ":")), encoding="utf-8")
            feitos.append(cod)
    return feitos


def montar() -> dict:
    return {"fluxo": fluxo(), "mercado": mercado(), "fundos": fundos_acoes(), "pl": preco_lucro()}


if __name__ == "__main__":
    b = montar()
    print(len(b["fluxo"]["d"]), len(b["mercado"]["d"]), b["fundos"]["m"][-3:], b["fundos"]["liquida"][-3:])
    print(agregados()["m1_12m"][-3:])
