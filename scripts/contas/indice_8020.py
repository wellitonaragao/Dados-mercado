"""Índice 80/20 (exterior) – versão A.

80% MSCI ACWI via ETF ACWI, em US$, sem conversão nem hedge (retorno total: dividendos reinvestidos).
20% Bloomberg US Aggregate via ETF AGG, com hedge para R$:
    r_hedge(t) = (1 + r_AGG(t)) × (1 + CDI(t-1)) / (1 + (SOFR(t-1) + custo_hedge_aa) × dc / 360) − 1
    dc = dias corridos entre t-1 e t; antes de 03/04/2018 o SOFR é trocado pelo Fed Funds efetivo.
Rebalanceamento para 80/20 no fechamento do último dia útil de cada mês; entre essas datas os pesos
andam com o mercado. Calendário: dias úteis brasileiros (datas da PTAX); preços dos EUA repetem o
último fechamento nos feriados de lá. Base 100 em 04/01/2010 (DATA_BASE); o histórico começa antes, em
03/2008 (início do ETF ACWI), e nessa data-base a carteira também volta a 80/20, para que tudo de 2010 em
diante seja exatamente a série publicada desde o começo.

Acrescenta as datas novas em data/indice_8020_a.csv e corrige as dos últimos DIAS_REVISAO dias quando a fonte manda um dado
atrasado (o Yahoo às vezes publica o dividendo mensal do AGG dias depois da data ex). O valor antigo fica registrado em
data/revisoes.csv. Diferença em data mais velha só é registrada, sem mudar a série.

Uso:
  python scripts/contas/indice_8020.py                    # calcula e grava as datas novas
  python scripts/contas/indice_8020.py --estatisticas     # também mostra retorno, volatilidade e drawdown
  python scripts/contas/indice_8020.py --custo 0.5 --so-calcular   # sensibilidade: custo de hedge de 0,5% a.a., sem gravar
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import argparse

import numpy as np
import pandas as pd
from pandas.tseries.holiday import USFederalHolidayCalendar

from coletar import COLETA, DADOS, ler  # noqa: E402

PESO_ACOES, PESO_RF = 0.80, 0.20
INICIO_SOFR = "2018-04-03"
DATA_BASE = "2010-01-04"  # índice = 100 e carteira em 80/20 no fechamento deste dia
ARQ = "indice_8020_a"
DIAS_REVISAO = 30  # cobre um dividendo mensal que chegue atrasado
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

    hedge="b3": variante com o custo de mercado do hedge (desde 2008), usando as curvas da B3 de 30 dias:
        r_hedge(t) = (1 + r_AGG(t)) × (1 + pré(t-1))^(1/252) / (1 + cupom_limpo(t-1) × dc / 360) − 1
    hedge="misto": a conta da B3 quando as curvas existem (desde 2008) e o carrego teórico CDI − SOFR antes.
    """
    acwi = retorno_total(serie("etf_acwi_fechamento"), serie("etf_acwi_dividendos"))
    agg = retorno_total(serie("etf_agg_fechamento"), serie("etf_agg_dividendos"))
    ptax, cdi = serie("ptax_venda"), serie("cdi_diario")
    sofr, dff = serie("sofr"), serie("fed_funds")
    juro_eua = pd.concat([dff[dff.index < INICIO_SOFR], sofr[sofr.index >= INICIO_SOFR]])

    inicio = max(acwi.index[0], agg.index[0], cdi.index[0], juro_eua.index[0])
    if hedge in ("b3", "misto"):
        pre, cupom = serie("pre_30d"), serie("cupom_limpo_30d")
        ini_b3 = max(pre.index[0], cupom.index[0])
        if hedge == "b3":
            inicio = max(inicio, ini_b3)
    datas = ptax.index[ptax.index >= inicio]

    # até onde todos os dados existem (para não "congelar" um preço que ainda vai sair)
    fim = min(acwi.index[-1], agg.index[-1])
    datas = datas[datas <= fim]
    feriados = USFederalHolidayCalendar().holidays("2007-01-01", "2035-12-31")
    du_eua = pd.bdate_range("2007-01-01", "2035-12-31", freq="C", holidays=feriados).strftime("%Y-%m-%d")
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
    if hedge in ("b3", "misto"):
        pre_b = pre.reindex(todas.union(pre.index)).ffill()
        cup_b = cupom.reindex(todas.union(cupom.index)).ffill()

    dt = pd.to_datetime(datas)
    mes = dt.to_period("M")
    fim_mes = np.r_[mes[1:] != mes[:-1], False]  # o último dia salvo só é fim de mês quando o mês seguinte começa

    va, vb = 100 * PESO_ACOES, 100 * PESO_RF
    linhas = [(datas[0], va + vb, va / (va + vb), np.nan, np.nan)]
    escala = None  # fator que leva a parte anterior à data-base ao mesmo nível (índice = 100 na data-base)
    if datas[0] == DATA_BASE:
        escala = 1.0
    for i in range(1, len(datas)):
        t, tp = datas[i], datas[i - 1]
        ra = acwi_b[t] / acwi_b[tp] - 1
        rg = agg_b[t] / agg_b[tp] - 1
        dc = (dt[i] - dt[i - 1]).days
        j = juro_b[:tp].iloc[-1]
        if hedge == "b3" or (hedge == "misto" and tp >= ini_b3):
            rb = (1 + rg) * (1 + pre_b[:tp].iloc[-1] / 100) ** (1 / 252) / (1 + (cup_b[:tp].iloc[-1] + custo_hedge_aa) / 100 * dc / 360) - 1
        else:
            rb = (1 + rg) * (1 + cdi[tp] / 100) / (1 + (j + custo_hedge_aa) / 100 * dc / 360) - 1
        va *= 1 + ra
        vb *= 1 + rb
        if t == DATA_BASE:
            # data-base: índice = 100 e carteira de volta a 80/20, como no primeiro dia da série publicada
            escala = 100.0 / (va + vb)
            linhas.append((t, 100.0, va / (va + vb), ra, rb))
            va, vb = 100 * PESO_ACOES, 100 * PESO_RF
            continue
        linhas.append((t, va + vb, va / (va + vb), ra, rb))
        if fim_mes[i]:
            tot = va + vb
            va, vb = tot * PESO_ACOES, tot * PESO_RF
    df = pd.DataFrame(linhas, columns=["data", "indice", "peso_acoes_antes_rebal", "r_acwi_usd", "r_agg_hedge"]).set_index("data")
    if escala is not None and escala != 1.0:
        antes = df.index < DATA_BASE
        df.loc[antes, "indice"] = df.loc[antes, "indice"] * escala
    return df


def estatisticas(ind: pd.Series) -> None:
    """Mostra no terminal retorno e volatilidade ao ano, maior queda e retorno por ano do índice."""
    r = ind.pct_change().dropna()
    anos = (pd.Timestamp(ind.index[-1]) - pd.Timestamp(ind.index[0])).days / 365.25
    cagr = (ind.iloc[-1] / ind.iloc[0]) ** (1 / anos) - 1
    vol = r.std() * np.sqrt(252)
    dd = ind / ind.cummax() - 1
    fim_dd = dd.idxmin()
    ini_dd = ind[:fim_dd].idxmax()
    print(f"\nÍndice 80/20 – versão A ({ind.index[0]} a {ind.index[-1]})")
    print(f"  Retorno ao ano: {cagr:.2%}   Volatilidade ao ano: {vol:.2%}   Maior queda: {dd.min():.2%} ({ini_dd} a {fim_dd})")
    a = ind.groupby(pd.to_datetime(ind.index).year).last()
    base = pd.concat([pd.Series([ind.iloc[0]], index=[a.index[0] - 1]), a])
    print("  Retorno por ano:", "  ".join(f"{y}: {v:+.2%}" + (" (parcial)" if y == a.index[-1] else "") for y, v in (base.pct_change().dropna()).items()))


def gravar(df: pd.DataFrame) -> int:
    """Acrescenta os dias novos do índice; só corrige valores dos últimos DIAS_REVISAO dias e registra toda diferença em data/revisoes.csv."""
    s = df.indice.round(6)
    antigo = ler(ARQ)
    salvo = antigo.set_index("data").valor.astype(float) if len(antigo) else pd.Series(dtype=float)
    rev = [{"serie": ARQ, "data": d, "valor_salvo": float(salvo[d]), "valor_fonte": float(s[d]), "data_coleta": COLETA}
           for d in s.index.intersection(salvo.index) if abs(float(salvo[d]) - float(s[d])) > 1e-6 * float(salvo[d])]
    corte = (pd.Timestamp(s.index[-1]) - pd.Timedelta(days=DIAS_REVISAO)).strftime("%Y-%m-%d")
    corrigir = [r["data"] for r in rev if r["data"] >= corte]
    novo = s[~s.index.isin(salvo.index) | s.index.isin(corrigir)]
    if len(novo):
        out = pd.concat([antigo[~antigo.data.isin(corrigir)], pd.DataFrame({"data": novo.index, "valor": novo.values, "fonte": FONTE, "data_coleta": COLETA})])
        out.sort_values("data").to_csv(DADOS / f"{ARQ}.csv", index=False)
    if rev:
        c = DADOS / "revisoes.csv"
        r = pd.DataFrame(rev)
        if c.exists():
            r = pd.concat([pd.read_csv(c, dtype={"data": str}), r]).drop_duplicates(["serie", "data", "valor_fonte"], keep="first")
        r.to_csv(c, index=False)
        print(f"  índice: {len(rev)} datas já salvas diferem do recálculo, {len(corrigir)} corrigidas (ver data/revisoes.csv)")
    print(f"  {ARQ}: {len(novo)} linhas novas ou corrigidas (até {s.index[-1]})")
    return len(novo)


def main() -> int:
    """Calcula e grava o índice 80/20 (custo de hedge zero). Outro custo só com --so-calcular, sem gravar."""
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


# ---------------------------------------------------------------- prévia: hedge para R$ de qualquer série em US$ e variantes do 80/20
def hedge_brl(idx_usd: pd.Series, hedge: str = "sofr") -> pd.Series:
    """Número-índice em US$ (retorno total) convertido em retorno com hedge para reais, dia a dia:
        r_hedge(t) = (1 + r_US$(t)) × (1 + CDI(t-1)) / (1 + juro_EUA(t-1) × dc / 360) − 1
    Mesma conta da parte de renda fixa do índice 80/20 (juro dos EUA = SOFR; Fed Funds antes de 03/04/2018).
    hedge="misto": desde 2008 usa o custo de mercado da B3 (curvas de 30 dias),
        (1 + pré(t-1))^(1/252) / (1 + cupom_limpo(t-1) × dc / 360) no lugar do carrego CDI − SOFR.
    Calendário: dias da PTAX; o preço americano repete o último fechamento nos feriados de lá.
    A data t entra quando o CDI e o juro dos EUA de t-1 já saíram (mesma regra do índice A)."""
    ptax, cdi = serie("ptax_venda"), serie("cdi_diario")
    sofr, dff = serie("sofr"), serie("fed_funds")
    juro = pd.concat([dff[dff.index < INICIO_SOFR], sofr[sofr.index >= INICIO_SOFR]])
    idx_usd = idx_usd.dropna().sort_index()
    ini = max(idx_usd.index[0], cdi.index[0], juro.index[0])
    datas = ptax.index[(ptax.index >= ini) & (ptax.index <= idx_usd.index[-1])]
    feriados = USFederalHolidayCalendar().holidays("2007-01-01", "2035-12-31")
    du_eua = pd.bdate_range("2007-01-01", "2035-12-31", freq="C", holidays=feriados).strftime("%Y-%m-%d")
    ok = lambda tp: tp <= cdi.index[-1] and du_eua[du_eua <= tp][-1] <= juro.index[-1]  # noqa: E731
    n = len(datas)
    while n > 1 and not ok(datas[n - 2]):
        n -= 1
    datas = datas[:n]
    todas = datas.union(idx_usd.index).union(juro.index)
    p = idx_usd.reindex(todas).ffill().reindex(datas)
    j = juro.reindex(todas).ffill().reindex(datas)
    c = cdi.reindex(datas.union(cdi.index)).ffill().reindex(datas)
    dt = pd.to_datetime(datas)
    dc = pd.Series(dt).diff().dt.days.values
    carrego = (1 + c.values[:-1] / 100) / (1 + j.values[:-1] / 100 * dc[1:] / 360)
    if hedge == "misto":
        pre, cupom = serie("pre_30d"), serie("cupom_limpo_30d")
        ini_b3 = max(pre.index[0], cupom.index[0])
        pr = pre.reindex(datas.union(pre.index)).ffill().reindex(datas).values[:-1]
        cu = cupom.reindex(datas.union(cupom.index)).ffill().reindex(datas).values[:-1]
        b3 = (1 + pr / 100) ** (1 / 252) / (1 + cu / 100 * dc[1:] / 360)
        usa = np.asarray(datas[:-1] >= ini_b3) & ~np.isnan(b3)
        carrego = np.where(usa, b3, carrego)
    r = p.values[1:] / p.values[:-1] * carrego
    v = np.r_[1.0, np.cumprod(r)]
    return pd.Series(v * float(idx_usd.reindex(datas).ffill().iloc[0]), index=datas)


def _carteira(a: pd.Series, b: pd.Series, pa: float = PESO_ACOES) -> pd.Series:
    """Duas séries de nível no mesmo calendário, rebalanceadas para pa / (1 − pa) no fim de cada mês. Base 100."""
    df = pd.concat([a, b], axis=1, keys=["a", "b"]).sort_index().ffill().dropna()  # séries com inícios diferentes: ordena antes de preencher
    dt = pd.to_datetime(df.index)
    mes = dt.to_period("M")
    fim_mes = np.r_[mes[1:] != mes[:-1], False]
    va, vb, out = 100 * pa, 100 * (1 - pa), [100.0]
    ra, rb = (df.a / df.a.shift(1) - 1).values, (df.b / df.b.shift(1) - 1).values
    for i in range(1, len(df)):
        va *= 1 + ra[i]; vb *= 1 + rb[i]
        out.append(va + vb)
        if fim_mes[i]:
            va, vb = (va + vb) * pa, (va + vb) * (1 - pa)
    return pd.Series(out, index=df.index)


def variantes() -> dict[str, pd.Series]:
    """Versões do 80/20 para comparar a questão do hedge (nada é gravado). Hedge a preço de mercado da B3
    (pré − cupom cambial de 30 dias) desde 2008 e carrego teórico CDI − SOFR antes, em todas as versões:
      A  – atual: 80% ACWI em US$ sem conversão + 20% US Aggregate (AGG) com hedge para R$
      B  – 80% ACWI convertido em R$ (sem hedge) + 20% Global Aggregate (BNDW) com hedge para R$
      C  – 80% ACWI com hedge para R$ + 20% Global Aggregate (BNDW) com hedge para R$
      A60, B60, C60 – os mesmos desenhos com 60% em ações e 40% em renda fixa
      A40, B40, C40 – os mesmos desenhos com 40% em ações e 60% em renda fixa
    BNDW só existe desde 09/2018; antes disso B e C usam o AGG (US Aggregate) com hedge."""
    acwi = retorno_total(serie("etf_acwi_fechamento"), serie("etf_acwi_dividendos"))
    agg = retorno_total(serie("etf_agg_fechamento"), serie("etf_agg_dividendos"))
    ptax = serie("ptax_venda")
    raiz = Path(__file__).resolve().parents[2] / "dados" / "macro"
    f = pd.read_csv(raiz / "mercados_globais.csv", index_col="data")
    dv = pd.read_csv(raiz / "mercados_globais_dividendos.csv")
    g = dv[dv.ticker == "BNDW"]
    bndw = retorno_total(f["BNDW"].dropna(), pd.Series(g.dividendo.values, index=g.data.values))
    agg_h, bndw_h, acwi_h = hedge_brl(agg, "misto"), hedge_brl(bndw, "misto"), hedge_brl(acwi, "misto")
    # renda fixa global com hedge: AGG com hedge até o início do BNDW, depois BNDW com hedge (encadeado)
    i0 = bndw_h.index[0]
    rf_h = pd.concat([agg_h[agg_h.index < i0], bndw_h * float(agg_h[:i0].iloc[-1]) / float(bndw_h.iloc[0])])
    acwi_r = (acwi.reindex(ptax.index.union(acwi.index)).ffill() * ptax.reindex(ptax.index.union(acwi.index)).ffill()).reindex(ptax.index).dropna()
    acwi_u = acwi.reindex(ptax.index.union(acwi.index)).ffill().reindex(ptax.index).dropna()
    out = {"A": calcular(hedge="misto").indice, "B": _carteira(acwi_r, rf_h), "C": _carteira(acwi_h, rf_h),
           # 60/40, a carteira tradicional: mesmos três desenhos com 60% em ações e 40% em renda fixa
           "A60": _carteira(acwi_u, agg_h, 0.60), "B60": _carteira(acwi_r, rf_h, 0.60), "C60": _carteira(acwi_h, rf_h, 0.60),
           # 40/60, mais renda fixa
           "A40": _carteira(acwi_u, agg_h, 0.40), "B40": _carteira(acwi_r, rf_h, 0.40), "C40": _carteira(acwi_h, rf_h, 0.40)}
    ini = max(s.index[0] for s in out.values())
    fim = min(s.index[-1] for s in out.values())
    norm = lambda s: (s[(s.index >= ini) & (s.index <= fim)] / float(s[s.index >= ini].iloc[0]) * 100)  # noqa: E731
    return {**{k: norm(v) for k, v in out.items()}, "rf_global_hedge": norm(rf_h), "agg_hedge": norm(agg_h)}
