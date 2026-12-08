"""Índice entidade 80/20 (exterior) – versão A.

80% MSCI ACWI via ETF ACWI, em US$, sem conversão nem hedge (retorno total: dividendos reinvestidos).
20% Bloomberg US Aggregate via ETF AGG, com hedge para R$:
    r_hedge(t) = (1 + r_AGG(t)) × (1 + CDI(t-1)) / (1 + (SOFR(t-1) + custo_hedge_aa) × dc / 360) − 1
    dc = dias corridos entre t-1 e t; antes de 03/04/2018 o SOFR é trocado pelo Fed Funds efetivo.
Rebalanceamento para 80/20 no fechamento do último dia útil de cada mês; entre essas datas os pesos
andam com o mercado. Calendário: dias úteis brasileiros (datas da PTAX); preços dos EUA repetem o
último fechamento nos feriados de lá. Base 100 na primeira data comum.

Só acrescenta datas novas em data/indice_8020_a.csv; diferença em data já salva vai para data/revisoes.csv.

Uso:
  python scripts/indice_8020.py                    # calcula e grava as datas novas
  python scripts/indice_8020.py --estatisticas     # também mostra retorno, volatilidade e drawdown
  python scripts/indice_8020.py --custo 0.5 --so-calcular   # sensibilidade: custo de hedge de 0,5% a.a., sem gravar
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from pandas.tseries.holiday import USFederalHolidayCalendar

sys.path.insert(0, str(Path(__file__).resolve().parent))
from coletar import COLETA, DADOS, ler  # noqa: E402

PESO_ACOES, PESO_RF = 0.80, 0.20
INICIO_SOFR = "2018-04-03"
ARQ = "indice_8020_a"
FONTE = "Calculado: 80% ETF ACWI (US$) + 20% ETF AGG com hedge para R$ (rebalanceamento mensal)"


def serie(nome: str) -> pd.Series:
    df = ler(nome)
    return pd.Series(df.valor.astype(float).values, index=df.data.values).sort_index()


def retorno_total(fecha: pd.Series, div: pd.Series) -> pd.Series:
    d = div.reindex(fecha.index).fillna(0.0)
    r = (fecha + d) / fecha.shift(1)
    r.iloc[0] = 1.0
    return r.cumprod()


def calcular(custo_hedge_aa: float = 0.0, hedge: str = "sofr") -> pd.DataFrame:
    """custo_hedge_aa em % ao ano, somado ao SOFR no denominador do hedge.

    hedge="b3": variante com o custo de mercado do hedge (desde 2015), usando as curvas da B3 de 30 dias:
        r_hedge(t) = (1 + r_AGG(t)) × (1 + pré(t-1))^(1/252) / (1 + cupom_limpo(t-1) × dc / 360) − 1
    """
    acwi = retorno_total(serie("etf_acwi_fechamento"), serie("etf_acwi_dividendos"))
    agg = retorno_total(serie("etf_agg_fechamento"), serie("etf_agg_dividendos"))
    ptax, cdi = serie("ptax_venda"), serie("cdi_diario")
    sofr, dff = serie("sofr"), serie("fed_funds")
    juro_eua = pd.concat([dff[dff.index < INICIO_SOFR], sofr[sofr.index >= INICIO_SOFR]])

    inicio = max(acwi.index[0], agg.index[0], cdi.index[0], juro_eua.index[0])
    if hedge == "b3":
        pre, cupom = serie("pre_30d"), serie("cupom_limpo_30d")
        inicio = max(inicio, pre.index[0], cupom.index[0])
    datas = ptax.index[ptax.index >= inicio]

    # até onde todos os dados existem (para não "congelar" um preço que ainda vai sair)
    fim = min(acwi.index[-1], agg.index[-1])
    datas = datas[datas <= fim]
    feriados = USFederalHolidayCalendar().holidays("2009-01-01", "2035-12-31")
    du_eua = pd.bdate_range("2009-01-01", "2035-12-31", freq="C", holidays=feriados).strftime("%Y-%m-%d")
    # o juro dos EUA de t-1 precisa estar publicado: último dia útil americano até t-1 tem de existir
    ult_juro = juro_eua.index[-1]
    validas = []
    for i, t in enumerate(datas):
        if i == 0:
            validas.append(t)
            continue
        tp = datas[i - 1]
        ult_du_eua = du_eua[du_eua <= tp][-1]
        if tp not in cdi.index or ult_du_eua > ult_juro:
            break
        validas.append(t)
    datas = pd.Index(validas)

    todas = datas.union(acwi.index).union(agg.index).union(juro_eua.index)
    acwi_b = acwi.reindex(todas).ffill().reindex(datas)
    agg_b = agg.reindex(todas).ffill().reindex(datas)
    juro_b = juro_eua.reindex(todas).ffill()
    if hedge == "b3":
        pre_b = pre.reindex(todas.union(pre.index)).ffill()
        cup_b = cupom.reindex(todas.union(cupom.index)).ffill()

    dt = pd.to_datetime(datas)
    mes = dt.to_period("M")
    fim_mes = np.r_[mes[1:] != mes[:-1], False]  # o último dia salvo só é fim de mês quando o mês seguinte começa

    va, vb = 100 * PESO_ACOES, 100 * PESO_RF
    linhas = [(datas[0], va + vb, va / (va + vb), np.nan, np.nan)]
    for i in range(1, len(datas)):
        t, tp = datas[i], datas[i - 1]
        ra = acwi_b[t] / acwi_b[tp] - 1
        rg = agg_b[t] / agg_b[tp] - 1
        dc = (dt[i] - dt[i - 1]).days
        j = juro_b[:tp].iloc[-1]
        if hedge == "b3":
            rb = (1 + rg) * (1 + pre_b[:tp].iloc[-1] / 100) ** (1 / 252) / (1 + (cup_b[:tp].iloc[-1] + custo_hedge_aa) / 100 * dc / 360) - 1
        else:
            rb = (1 + rg) * (1 + cdi[tp] / 100) / (1 + (j + custo_hedge_aa) / 100 * dc / 360) - 1
        va *= 1 + ra
        vb *= 1 + rb
        linhas.append((t, va + vb, va / (va + vb), ra, rb))
        if fim_mes[i]:
            tot = va + vb
            va, vb = tot * PESO_ACOES, tot * PESO_RF
    df = pd.DataFrame(linhas, columns=["data", "indice", "peso_acoes_antes_rebal", "r_acwi_usd", "r_agg_hedge"])
    return df.set_index("data")


def estatisticas(ind: pd.Series) -> None:
    r = ind.pct_change().dropna()
    anos = (pd.Timestamp(ind.index[-1]) - pd.Timestamp(ind.index[0])).days / 365.25
    cagr = (ind.iloc[-1] / ind.iloc[0]) ** (1 / anos) - 1
    vol = r.std() * np.sqrt(252)
    dd = ind / ind.cummax() - 1
    fim_dd = dd.idxmin()
    ini_dd = ind[:fim_dd].idxmax()
    print(f"\nÍndice entidade 80/20 – versão A ({ind.index[0]} a {ind.index[-1]})")
    print(f"  Retorno ao ano: {cagr:.2%}   Volatilidade ao ano: {vol:.2%}   Maior queda: {dd.min():.2%} ({ini_dd} a {fim_dd})")
    a = ind.groupby(pd.to_datetime(ind.index).year).last()
    base = pd.concat([pd.Series([ind.iloc[0]], index=[a.index[0] - 1]), a])
    print("  Retorno por ano:", "  ".join(f"{y}: {v:+.2%}" + (" (parcial)" if y == a.index[-1] else "") for y, v in (base.pct_change().dropna()).items()))


def gravar(df: pd.DataFrame) -> int:
    s = df.indice.round(6)
    antigo = ler(ARQ)
    salvo = antigo.set_index("data").valor.astype(float) if len(antigo) else pd.Series(dtype=float)
    rev = [{"serie": ARQ, "data": d, "valor_salvo": float(salvo[d]), "valor_fonte": float(s[d]), "data_coleta": COLETA}
           for d in s.index.intersection(salvo.index) if abs(float(salvo[d]) - float(s[d])) > 1e-6 * float(salvo[d])]
    novo = s[~s.index.isin(salvo.index)]
    if len(novo):
        out = pd.concat([antigo, pd.DataFrame({"data": novo.index, "valor": novo.values, "fonte": FONTE, "data_coleta": COLETA})])
        out.sort_values("data").to_csv(DADOS / f"{ARQ}.csv", index=False)
    if rev:
        c = DADOS / "revisoes.csv"
        r = pd.DataFrame(rev)
        if c.exists():
            r = pd.concat([pd.read_csv(c, dtype={"data": str}), r]).drop_duplicates(["serie", "data", "valor_fonte"], keep="first")
        r.to_csv(c, index=False)
        print(f"  índice: {len(rev)} datas já salvas diferem do recálculo (ver data/revisoes.csv)")
    print(f"  {ARQ}: +{len(novo)} linhas (até {s.index[-1]})")
    return len(novo)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--custo", type=float, default=0.0, help="custo do hedge em %% ao ano (padrão 0)")
    ap.add_argument("--estatisticas", action="store_true")
    ap.add_argument("--so-calcular", action="store_true", help="não grava (para testes de sensibilidade)")
    a = ap.parse_args()
    df = calcular(a.custo)
    if not a.so_calcular:
        if a.custo:
            print("Com custo de hedge diferente de zero use --so-calcular: o arquivo salvo é sempre o de custo zero.")
            return 1
        gravar(df)
    if a.estatisticas or a.so_calcular:
        estatisticas(df.indice)
    return 0


if __name__ == "__main__":
    sys.exit(main())
