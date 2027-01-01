"""Análises macroeconômicas que dão contexto aos dados do site (só numpy e pandas).

Cada função devolve um dicionário pronto para a página; se uma falhar, as outras seguem
e a página sai sem aquela seção. Métodos e referências estão em METODOLOGIA.md
("Análises macro"). Rodar sozinho imprime um resumo: python scripts/contas/analises_macro.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import math
import traceback

import numpy as np
import pandas as pd

import feds_painel  # noqa: E402
from comum import DADOS, RAIZ, juro_neutro_bc  # noqa: E402
from macro_painel import META_INFLACAO, NUCLEOS, acum12, du  # noqa: E402

M = DADOS / "macro"
FALHAS: list[str] = []


# ------------------------------------------------------------------ utilidades
def _r(v, n: int = 3):
    if v is None:
        return None
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return round(v, n) if math.isfinite(v) else None


def sd(s: pd.Series, n: int = 3) -> dict:
    """Série → {d: [datas], v: [valores]} sem os vazios."""
    s = s.dropna()
    return {"d": [str(i)[:10] for i in s.index], "v": [_r(v, n) for v in s.values]}


def ler(nome: str, pasta: Path = M, **kw) -> pd.DataFrame:
    p = pasta / nome
    return pd.read_csv(p, dtype={"data": str}, **kw) if p.exists() else pd.DataFrame()


_SGS: pd.DataFrame | None = None


def sgs(cod: int) -> pd.Series:
    global _SGS
    if _SGS is None:
        _SGS = ler("bcb_sgs.csv")
    g = _SGS[_SGS.codigo == cod].dropna(subset=["valor"]).sort_values("data")
    return pd.Series(g.valor.astype(float).values, index=pd.to_datetime(g.data.values))


def mensal_fim(s: pd.Series) -> pd.Series:
    """Último valor de cada mês, indexado no primeiro dia do mês."""
    s = s.dropna().sort_index()
    return s.groupby(s.index.to_period("M")).last().pipe(lambda x: x.set_axis(x.index.to_timestamp()))


def ols(y: np.ndarray, X: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, float]:
    """Mínimos quadrados: coeficientes, erros-padrão (Newey-West, 4 defasagens), resíduos e R²."""
    b, *_ = np.linalg.lstsq(X, y, rcond=None)
    e = y - X @ b
    n, k = X.shape
    XtXi = np.linalg.pinv(X.T @ X)
    S = (X * e[:, None]).T @ (X * e[:, None])
    for lag in range(1, 5):
        w = 1 - lag / 5
        G = (X[lag:] * e[lag:, None]).T @ (X[:-lag] * e[:-lag, None])
        S += w * (G + G.T)
    V = XtXi @ S @ XtXi * n / max(n - k, 1)
    r2 = 1 - (e @ e) / (((y - y.mean()) ** 2).sum() or 1)
    return b, np.sqrt(np.clip(np.diag(V), 0, None)), e, float(r2)


def hp(y: np.ndarray, lam: float) -> np.ndarray:
    """Filtro Hodrick-Prescott (bilateral) por sistema linear denso."""
    n = len(y)
    if n < 5:
        return y.copy()
    D = np.zeros((n - 2, n))
    for i in range(n - 2):
        D[i, i:i + 3] = [1, -2, 1]
    return np.linalg.solve(np.eye(n) + lam * D.T @ D, y)


def hp_unilateral(y: np.ndarray, lam: float, minimo: int = 12) -> np.ndarray:
    """HP só com o passado (como o BIS no hiato de crédito): a tendência de t usa dados até t."""
    out = np.full(len(y), np.nan)
    for t in range(minimo - 1, len(y)):
        out[t] = hp(y[:t + 1], lam)[-1]
    return out


def meta_ano(a: int) -> float | None:
    m = META_INFLACAO.get(int(a))
    return m[0] if m else None


def seguro(nome: str, f, *a, **kw):
    try:
        return f(*a, **kw)
    except Exception as e:  # noqa: BLE001
        traceback.print_exc()
        FALHAS.append(f"{nome}: {e}")
        return {}


# ================================================================== BRASIL
def juro_neutro() -> dict:
    """Juro real neutro em faixa: medidas de mercado (Focus de longo prazo e NTN-B a termo 5 anos daqui a 5)
    e referências publicadas (IFI, parâmetro do site)."""
    cfg = json.loads((RAIZ / "config" / "referencias.json").read_text(encoding="utf-8"))
    ref_site = float(cfg.get("juro_neutro_real", 5.0))
    refs = json.loads((RAIZ / "config" / "juro_neutro.json").read_text(encoding="utf-8"))

    # 1) Focus: Selic e IPCA esperados para daqui a 4 anos (o horizonte mais longo comum às duas perguntas)
    f = ler("focus_anuais.csv")
    f = f[f.indicador.isin(["Selic", "IPCA"])].copy()
    f["dt"] = pd.to_datetime(f.data)
    f["k"] = f.ano.astype(int) - f.dt.dt.year
    f = f[f.k == 4]
    p = f.pivot_table(index="dt", columns="indicador", values="mediana", aggfunc="last").dropna()
    focus_lp = ((1 + p["Selic"] / 100) / (1 + p["IPCA"] / 100) - 1) * 100
    data_focus = str(focus_lp.index.max())[:10]
    focus_lp = mensal_fim(focus_lp)

    # 2) NTN-B: juro real a termo de 5 anos começando daqui a 5 (taxa por duration, interpolação linear)
    t = ler("titulos_publicos.csv", DADOS / "anbima", usecols=["data", "titulo", "vencimento", "tx_indicativa", "duration_anos"])
    t = t[(t.titulo == "NTN-B")].dropna(subset=["tx_indicativa"])
    t["dt"] = pd.to_datetime(t.data)
    t = t[t.dt.isin(t.groupby(t.dt.dt.to_period("M")).dt.transform("max"))].copy()   # último dia de cada mês
    # A ANBIMA não publica a duration na coleta diária (só o histórico importado a tem). Nas datas sem ela,
    # calcula-se a duration de Macaulay pela taxa indicativa (mesma conta da página Juros, que bate com a da
    # ANBIMA até a 4.ª casa). Sem isso o juro a termo parava na última data com duration gravada.
    falta = t.duration_anos.isna()
    if falta.any():
        import macro_painel as mp
        t.loc[falta, "duration_anos"] = [mp.duration_ntnb(d, v, x) for d, v, x in
                                         zip(t.data[falta].astype(str), t.vencimento[falta].astype(str), t.tx_indicativa[falta])]
    fwd = {}
    for dt, g in t.groupby("dt"):
        g = g.sort_values("duration_anos")
        if g.duration_anos.min() > 5 or g.duration_anos.max() < 9:
            continue
        x, y = g.duration_anos.values, g.tx_indicativa.values / 100
        y5, y10 = np.interp(5, x, y), np.interp(10, x, y)
        fwd[dt] = (((1 + y10) ** 10 / (1 + y5) ** 5) ** (1 / 5) - 1) * 100
    ntnb = mensal_fim(pd.Series(fwd))

    # 3) juro real ex-ante: Selic meta / Focus IPCA 12 meses
    sel = mensal_fim(sgs(432))
    f12 = ler("focus_inflacao_12m.csv")
    f12 = f12[f12.indicador == "IPCA"]
    e12 = mensal_fim(pd.Series(f12.mediana.astype(float).values, index=pd.to_datetime(f12.data)))
    exante = (((1 + sel / 100) / (1 + e12 / 100) - 1) * 100).dropna()

    idx = focus_lp.index.union(ntnb.index)
    df = pd.DataFrame({"focus": focus_lp.reindex(idx), "ntnb": ntnb.reindex(idx)})
    df["site"] = [juro_neutro_bc(str(i + pd.offsets.MonthEnd(0))[:10]) for i in df.index]
    df["lo"] = df[["focus", "ntnb", "site"]].min(axis=1)
    df["hi"] = df[["focus", "ntnb", "site"]].max(axis=1)
    ult = df.dropna(subset=["focus"]).iloc[-1]
    atuais = [("Focus: Selic menos IPCA daqui a 4 anos", _r(ult.focus, 2), data_focus, "BCB, Focus"),
              ("NTN-B: juro real a termo 5 anos daqui a 5", _r(df.ntnb.dropna().iloc[-1], 2), str(max(fwd))[:10], "ANBIMA (inclui prêmio de prazo)"),
              ("Banco Central: hipótese dos modelos do Copom", ref_site, cfg.get("juro_neutro_data"), cfg.get("juro_neutro_fonte"))]
    atuais += [(r["nome"], r["valor"], r.get("data"), r.get("fonte")) for r in refs.get("referencias", [])]
    vals = [a[1] for a in atuais if a[1] is not None]
    return {
        "focus": sd(df.focus), "ntnb": sd(df.ntnb), "exante": sd(exante[exante.index >= "2004-01-01"]),
        "banda": {"d": [str(i)[:10] for i in df.index], "lo": [_r(v) for v in df.lo], "hi": [_r(v) for v in df.hi]},
        "referencias": [{"nome": a[0], "v": a[1], "data": a[2], "fonte": a[3]} for a in atuais],
        "faixa": {"lo": _r(min(vals), 2), "hi": _r(max(vals), 2), "mediana": _r(float(np.median(vals)), 2)},
        "site": ref_site, "exante_ult": _r(exante.iloc[-1], 2), "exante_data": str(exante.index[-1])[:10],
    }


def ancoragem() -> dict:
    """Ancoragem das expectativas (Gürkaynak, Levin e Swanson, 2010; BCB): quanto a expectativa para daqui a
    3 anos reage quando a do ano corrente muda, e a distância das expectativas até a meta."""
    f = ler("focus_anuais.csv")
    f = f[f.indicador == "IPCA"].copy()
    f["dt"] = pd.to_datetime(f.data)
    f["k"] = f.ano.astype(int) - f.dt.dt.year
    p = f[f.k.between(0, 3)].pivot_table(index="dt", columns="k", values="mediana", aggfunc="last")
    sem = p.assign(ano=p.index.year).resample("W-FRI").last().dropna(subset=[0, 3])
    # semana em que muda o ano: o "ano corrente" troca; a variação daquela semana não é comparável. Vale o ano da pesquisa,
    # não o da sexta: em 01/01/2021 (feriado) a semana ainda trazia a pesquisa de 31/12/2020
    mesmo_ano = (sem.ano == sem.ano.shift(1)).values
    d0, d3 = sem[0].diff(), sem[3].diff()
    d0[~mesmo_ano], d3[~mesmo_ano] = np.nan, np.nan
    beta = {}
    datas = sem.index
    for i in range(104, len(datas)):
        jan = slice(datas[i - 104], datas[i])
        x, y = d0[jan].values, d3[jan].values
        ok = np.isfinite(x) & np.isfinite(y)
        if ok.sum() < 60 or np.var(x[ok]) == 0:
            continue
        xc = x[ok] - x[ok].mean()
        beta[datas[i]] = float(xc @ (y[ok] - y[ok].mean()) / (xc @ xc))
    beta = mensal_fim(pd.Series(beta))
    # distância até a meta, mês a mês (média das medianas do mês)
    mm = p.groupby(p.index.to_period("M")).mean()
    mm.index = mm.index.to_timestamp()
    dist = {}
    for k in (1, 2, 3):
        metas = np.array([meta_ano(d.year + k) or np.nan for d in mm.index])
        dist[k] = pd.Series(mm[k].values - metas, index=mm.index)
    out = {"beta": sd(beta), "e1": sd(mm[1]), "e2": sd(mm[2]), "e3": sd(mm[3]),
           "dist1": sd(dist[1]), "dist2": sd(dist[2]), "dist3": sd(dist[3]),
           "meta": [{"ano": a, "v": v[0]} for a, v in sorted(META_INFLACAO.items()) if a >= 2002]}
    # dispersão das projeções (desvio-padrão entre as instituições), quando a coleta já trouxe
    dp = ler("focus_dispersao.csv")
    if len(dp):
        dp["dt"] = pd.to_datetime(dp.data)
        dp["k"] = dp.ano.astype(int) - dp.dt.dt.year
        for k in (1, 3):
            x = dp[dp.k == k].set_index("dt").desvio.astype(float).sort_index()
            out[f"desvio{k}"] = sd(mensal_fim(x))
    # resumo da última data
    b = beta.dropna()
    out["ult"] = {"data": str(p.index[-1])[:10], "beta": _r(b.iloc[-1], 2) if len(b) else None,
                  "beta_media": _r(b[b.index >= "2017-01-01"].mean(), 2) if len(b) else None,
                  "e3": _r(p[3].dropna().iloc[-1], 2), "meta3": meta_ano(p.index[-1].year + 3),
                  "e1": _r(p[1].dropna().iloc[-1], 2), "meta1": meta_ano(p.index[-1].year + 1)}
    return out


def _trimestral_ipca(cod: int) -> pd.Series:
    m = sgs(cod)
    q = (1 + m / 100).groupby(m.index.to_period("Q")).agg(["prod", "count"])
    q = q[q["count"] == 3]["prod"]
    return (q - 1) * 100


def phillips() -> dict:
    """Curva de Phillips para os preços livres, no formato do Relatório de Política Monetária do BCB:
    inflação do trimestre = inércia + expectativas + hiato + commodities em reais + sazonalidade.
    Restrição: inércia + expectativas = 1 (homogeneidade dinâmica). Estimado por mínimos quadrados."""
    pi = _trimestral_ipca(11428)                                   # IPCA livres, % no trimestre
    f12 = ler("focus_inflacao_12m.csv")
    f12 = f12[f12.indicador == "IPCA"]
    e = pd.Series(f12.mediana.astype(float).values, index=pd.to_datetime(f12.data))
    eq = e.groupby(e.index.to_period("Q")).mean()
    eq = ((1 + eq / 100) ** 0.25 - 1) * 100                         # expectativa de 12 meses levada ao trimestre
    ib = sgs(24364)
    ibq = np.log(ib.groupby(ib.index.to_period("Q")).mean())
    ibq = ibq[ib.groupby(ib.index.to_period("Q")).count() == 3]
    hiato = pd.Series((ibq.values - hp(ibq.values, 1600)) * 100, index=ibq.index)
    ic = sgs(27574)
    icq = np.log(ic.groupby(ic.index.to_period("Q")).mean())
    dic = icq.diff() * 100                                         # variação do IC-Br (commodities em reais)
    df = pd.DataFrame({"pi": pi, "pi1": pi.shift(1), "e": eq, "h1": hiato.shift(1), "c0": dic, "c1": dic.shift(1)}).dropna()
    df = df[df.index >= pd.Period("2004Q1")]
    q = df.index.quarter
    S = np.column_stack([(q == k).astype(float) - 0.25 for k in (1, 2, 3)])   # sazonais centradas (somam zero no ano)
    y = (df.pi - df.e).values
    X = np.column_stack([df.pi1 - df.e, df.h1, df.c0 + df.c1, S, np.ones(len(df))])
    b, se, res, r2 = ols(y, X)
    a1, bh, bc = b[0], b[1], b[2]
    a2 = 1 - a1
    cont = pd.DataFrame({
        "inercia": a1 * df.pi1, "expectativas": a2 * df.e, "hiato": bh * df.h1, "commodities": bc * (df.c0 + df.c1),
        "sazonal": S @ b[3:6] + b[6], "residuo": res}, index=df.index)
    a4 = cont.rolling(4).sum().dropna()
    tot = df.pi.rolling(4).sum().reindex(a4.index)
    linhas = [{"tri": f"{p.year}T{p.quarter}", "total": _r(tot[p], 2), **{k: _r(a4.loc[p, k], 2) for k in a4.columns}} for p in a4.index]
    nomes = ["Inércia (inflação do trimestre anterior)", "Hiato do produto (trimestre anterior)", "Commodities em reais (IC-Br)"]
    coef = [{"nome": nomes[0], "b": _r(a1, 3), "t": _r(a1 / se[0], 1)},
            {"nome": "Expectativas (Focus 12 meses) = 1 − inércia", "b": _r(a2, 3), "t": None},
            {"nome": nomes[1], "b": _r(bh, 3), "t": _r(bh / se[1], 1)},
            {"nome": nomes[2], "b": _r(bc, 3), "t": _r(bc / se[2], 1)}]
    return {"linhas": linhas, "coef": coef, "r2": _r(r2, 2), "n": len(df),
            "inicio": f"{df.index[0].year}T{df.index[0].quarter}", "fim": f"{df.index[-1].year}T{df.index[-1].quarter}"}


# ================================================================== JUROS: prêmio de prazo do DI (ACM) e fatores
def curva_di_mensal() -> pd.DataFrame:
    """Curva zero do DI1 (taxas de ajuste da B3) no último pregão de cada mês, em prazos de 1 a 120 meses (% a.a., base 252)."""
    a = ler("ajustes.csv", DADOS / "b3", usecols=["data", "contrato", "vencimento", "taxa_ajuste"])
    a = a[a.contrato.str.startswith("DI1")].dropna(subset=["taxa_ajuste"])
    a["dt"] = pd.to_datetime(a.data)
    a = a[a.dt.isin(a.groupby(a.dt.dt.to_period("M")).dt.transform("max"))]
    prazos = np.arange(1, 121)
    linhas = {}
    for dt, g in a.groupby("dt"):
        venc = pd.to_datetime(g.vencimento).values.astype("datetime64[D]")
        n = du(np.repeat(np.datetime64(dt.date()), len(venc)), venc)
        ok = n > 0
        if ok.sum() < 8:
            continue
        n, tx = n[ok], g.taxa_ajuste.values[ok] / 100
        ordem = np.argsort(n)
        n, tx = n[ordem], tx[ordem]
        if n.max() < 21 * 100:   # precisa de vértices até ~8 anos
            continue
        # interpolação flat-forward: log do fator acumulado linear nos dias úteis
        lf = np.log1p(tx) * n / 252
        alvo = prazos * 21.0
        lf_alvo = np.interp(alvo, np.r_[0, n], np.r_[0, lf])
        fora = alvo > n.max()   # além do último vértice: mantém a última taxa a termo
        if fora.any():
            fw = (lf[-1] - lf[-2]) / (n[-1] - n[-2])
            lf_alvo[fora] = lf[-1] + fw * (alvo[fora] - n[-1])
        linhas[dt] = np.expm1(lf_alvo * 252 / alvo) * 100
    return pd.DataFrame(linhas, index=prazos).T.sort_index()


def acm(Y: np.ndarray, K: int = 3, mats: np.ndarray | None = None) -> dict:
    """Adrian, Crump e Moench (2013). Y: rendimentos contínuos em decimal por mês (T x 120), coluna j = prazo j+1 meses."""
    T, N = Y.shape
    mats = mats if mats is not None else np.arange(6, 121, 6)
    Yc = Y - Y.mean(0)
    _, _, Vt = np.linalg.svd(Yc[:, mats - 1], full_matrices=False)
    W = Vt[:K]
    X = Yc[:, mats - 1] @ W.T                                        # fatores (T x K)
    X = X / X.std(0)
    # VAR(1)
    Z = np.column_stack([np.ones(T - 1), X[:-1]])
    coef, *_ = np.linalg.lstsq(Z, X[1:], rcond=None)
    mu, Phi = coef[0], coef[1:].T
    V = X[1:] - Z @ coef
    Sig = V.T @ V / (T - 1)
    # excessos de retorno de 1 mês: rx(n-1)_{t+1} = n y_t(n) - (n-1) y_{t+1}(n-1) - y_t(1)
    rxm = mats[mats > 1]
    rx = np.column_stack([n * Y[:-1, n - 1] - (n - 1) * Y[1:, n - 2] - Y[:-1, 0] for n in rxm])
    R = np.column_stack([np.ones(T - 1), V, X[:-1]])
    b, *_ = np.linalg.lstsq(R, rx, rcond=None)
    a, B, C = b[0], b[1:K + 1].T, b[K + 1:].T                         # (N), (N x K), (N x K)
    E = rx - R @ b
    s2 = float((E ** 2).sum() / E.size)
    Bstar = np.array([np.outer(B[i], B[i]).ravel() for i in range(len(rxm))])
    BtBi = np.linalg.pinv(B.T @ B)
    lam0 = BtBi @ B.T @ (a + 0.5 * (Bstar @ Sig.ravel() + s2))
    lam1 = BtBi @ B.T @ C
    # taxa curta = d0 + d1'X
    dd, *_ = np.linalg.lstsq(np.column_stack([np.ones(T), X]), Y[:, 0], rcond=None)
    d0, d1 = dd[0], dd[1:]

    def precos(l0, l1):
        An, Bn = np.zeros(N + 1), np.zeros((N + 1, K))
        for n in range(1, N + 1):
            Bn[n] = Bn[n - 1] @ (Phi - l1) - d1
            An[n] = An[n - 1] + Bn[n - 1] @ (mu - l0) + 0.5 * (Bn[n - 1] @ Sig @ Bn[n - 1] + s2) - d0
        return An, Bn
    A1, B1 = precos(lam0, lam1)
    A0, B0 = precos(np.zeros(K), np.zeros((K, K)))
    n = np.arange(1, N + 1)
    yfit = -(A1[1:][None, :] + X @ B1[1:].T) / n
    yrn = -(A0[1:][None, :] + X @ B0[1:].T) / n
    return {"fit": yfit, "rn": yrn, "erro_bps": float(np.sqrt(((yfit - Y) ** 2).mean()) * 1e4 * 12)}


def premio_di() -> dict:
    """Prêmio de prazo do DI de 2, 5 e 10 anos (modelo ACM, 3 fatores, dados mensais desde 2015) e nível, inclinação e curvatura de Nelson-
    Siegel. Taxas em % a.a."""
    c = curva_di_mensal()
    c = c[c.index >= "2015-01-01"]
    Y = np.log1p(c.values / 100) / 12                                 # contínuo, por mês
    r = acm(Y, K=3)
    anual = lambda y: (np.expm1(y * 12)) * 100  # noqa: E731
    out = {"d": [str(i)[:10] for i in c.index], "erro_bps": _r(r["erro_bps"], 1)}
    for anos in (2, 5, 10):
        j = anos * 12 - 1
        out[f"y{anos}"] = [_r(v, 3) for v in c.values[:, j]]
        out[f"rn{anos}"] = [_r(v, 3) for v in anual(r["rn"][:, j])]
        out[f"tp{anos}"] = [_r(v, 3) for v in anual(r["fit"][:, j]) - anual(r["rn"][:, j])]
    # Nelson-Siegel com lambda fixo (Diebold e Li, 2006): nível, inclinação e curvatura
    lam = 0.0609
    tau = np.arange(1, 121)
    L2 = (1 - np.exp(-lam * tau)) / (lam * tau)
    L3 = L2 - np.exp(-lam * tau)
    Xns = np.column_stack([np.ones(120), L2, L3])
    f, *_ = np.linalg.lstsq(Xns, c.values.T, rcond=None)
    out["nivel"] = [_r(v, 3) for v in f[0]]
    out["inclinacao"] = [_r(v, 3) for v in -f[1]]      # longo menos curto: positivo = curva positivamente inclinada
    out["curvatura"] = [_r(v, 3) for v in f[2]]
    return out


# ================================================================== ATIVIDADE
def _mensal_yoy(s: pd.Series) -> pd.Series:
    s = s.dropna().sort_index()
    s.index = s.index.to_period("M")
    s = s[~s.index.duplicated(keep="last")]
    return (s / s.shift(12) - 1) * 100


def nowcast_pib() -> dict:
    """Nowcast do PIB do trimestre (Giannone, Reichlin e Small, 2008, versão em dois passos): fator comum de
    indicadores mensais (componentes principais + filtro de Kalman para os meses ainda sem dado) e ponte
    do fator trimestral para o crescimento do PIB sobre o mesmo trimestre do ano anterior."""
    ai = ler("atividade_ibge.csv")
    ai["dt"] = pd.to_datetime(ai.data)
    ser = {"IBC-Br": sgs(24364)}
    for chave, nome in (("PIM", "Produção industrial"), ("PMC", "Varejo"), ("PMS", "Serviços")):
        g = ai[ai.pesquisa.str.contains(chave)]
        ser[nome] = pd.Series(g.indice_sa.astype(float).values, index=g.dt.values)
    ser["Emprego formal (Caged)"] = sgs(28763)
    cr = sgs(20539)
    ipca = sgs(433)
    deflator = (1 + ipca / 100).cumprod()
    ser["Crédito real"] = (cr / deflator.reindex(cr.index)).dropna()
    painel = pd.DataFrame({k: _mensal_yoy(v) for k, v in ser.items()})
    painel = painel[painel.index >= pd.Period("2012-01", "M")]
    # trimestre corrente: completa até o fim do trimestre do último dado de qualquer série
    fim = painel.dropna(how="all").index.max()
    fim_tri = (fim.asfreq("Q")).asfreq("M", "end")
    painel = painel.reindex(pd.period_range(painel.index.min(), fim_tri, freq="M"))
    mu, sg = painel.mean(), painel.std()
    Z = (painel - mu) / sg
    bal = Z.dropna()
    # passo 1: fator por componentes principais no painel balanceado
    _, _, Vt = np.linalg.svd(bal.values, full_matrices=False)
    lam = Vt[0] * np.sqrt(len(Vt[0]))
    if lam[0] < 0:
        lam = -lam
    F = bal.values @ lam / (lam @ lam)
    a, *_ = np.linalg.lstsq(np.column_stack([F[:-1]]), F[1:], rcond=None)
    phi = float(a[0])
    q = float(np.var(F[1:] - phi * F[:-1]))
    R = np.var(bal.values - np.outer(F, lam), axis=0)
    # passo 2: filtro de Kalman com os meses que faltam (linhas sem dado entram só com as séries publicadas)
    f, P = 0.0, q / max(1 - phi ** 2, 1e-3)
    fs = []
    for t in range(len(Z)):
        f, P = phi * f, phi ** 2 * P + q
        z = Z.values[t]
        ok = np.isfinite(z)
        if ok.any():
            L = lam[ok]
            S = P * np.outer(L, L) + np.diag(R[ok])
            Kg = P * L @ np.linalg.inv(S)
            f = f + Kg @ (z[ok] - L * f)
            P = P - Kg @ L * P
        fs.append(f)
    fator = pd.Series(fs, index=Z.index)
    # ponte: PIB (variação sobre o mesmo trimestre do ano anterior, IBGE 6612) contra a média trimestral do fator
    pc = pd.read_csv(M / "pib_componentes_br.csv", dtype={"trimestre": str})
    g = pc[pc.componente == "pib"]
    pib = pd.Series(g.valor.astype(float).values, index=pd.PeriodIndex([f"{t[:4]}Q{int(t[4:])}" for t in g.trimestre], freq="Q"))
    pib = pib[~pib.index.duplicated(keep="last")].sort_index()
    pib_yoy = (pib / pib.shift(4) - 1) * 100
    fq = fator.groupby(fator.index.asfreq("Q")).mean()
    nmes = Z.notna().any(axis=1).groupby(Z.index.asfreq("Q")).sum()
    df = pd.DataFrame({"pib": pib_yoy, "f": fq}).dropna(subset=["f"])
    est = df.dropna()
    est = est[est.index >= pd.Period("2013Q1")]
    covid = (est.index >= pd.Period("2020Q2")) & (est.index <= pd.Period("2021Q2"))
    Xb = np.column_stack([np.ones(len(est)), est.f])
    bb, se, res, r2 = ols(est.pib.values[~covid], Xb[~covid])
    rmse = float(np.sqrt(np.mean(res ** 2)))
    df["prev"] = bb[0] + bb[1] * df.f
    atual = df.index.max()
    # contribuição de cada indicador ao fator no último mês com dado (peso × valor padronizado)
    ult = Z.dropna(how="all").iloc[-1]
    contrib = []
    for k, v in ult.items():
        ultimo_mes = Z[k].dropna().index.max()
        contrib.append({"nome": k, "z": _r(Z[k].dropna().iloc[-1], 2), "peso": _r(lam[list(Z.columns).index(k)], 2),
                        "yoy": _r(painel[k].dropna().iloc[-1], 1), "mes": str(ultimo_mes)})
    return {"tri": [f"{p.year}T{p.quarter}" for p in df.index], "pib": [_r(v, 2) for v in df.pib], "prev": [_r(v, 2) for v in df.prev],
            "atual": {"tri": f"{atual.year}T{atual.quarter}", "prev": _r(df.prev.iloc[-1], 2), "erro": _r(1.64 * rmse, 2),
                      "meses": int(nmes.get(atual, 0)), "pib_ant": _r(df.pib.dropna().iloc[-1], 2),
                      "tri_ant": f"{df.pib.dropna().index[-1].year}T{df.pib.dropna().index[-1].quarter}"},
            "fator": sd(pd.Series(fator.values, index=fator.index.to_timestamp()), 2), "r2": _r(r2, 2), "rmse": _r(rmse, 2),
            "indicadores": contrib, "inicio": f"{est.index[0].year}T{est.index[0].quarter}"}


def hiato_credito() -> dict:
    """Hiato de crédito à moda do BIS/Basileia III: crédito/PIB menos sua tendência por HP unilateral (lambda 400 mil,
    trimestral). Mais o impulso de crédito: variação, em 12 meses, do crédito novo em 12 meses (% do PIB)."""
    cr, pib = sgs(20539), sgs(4382)
    df = pd.DataFrame({"cr": cr, "pib": pib}).dropna()
    df = df[df.index.month.isin([3, 6, 9, 12])]
    razao = df.cr / df.pib * 100
    tend = hp_unilateral(razao.values, 400_000, minimo=20)
    out = {"razao": sd(razao, 2), "tendencia": sd(pd.Series(tend, index=razao.index), 2),
           "hiato": sd(pd.Series(razao.values - tend, index=razao.index), 2)}
    m = pd.DataFrame({"cr": cr, "pib": pib}).dropna()
    fluxo = m.cr - m.cr.shift(12)
    imp = (fluxo - fluxo.shift(12)) / m.pib * 100
    out["impulso"] = sd(imp, 2)
    b = ler("bis_hiato_credito.csv")
    if len(b):
        out["bis"] = sd(pd.Series(b.hiato.astype(float).values, index=pd.to_datetime(b.data)), 2)
    h = pd.Series(razao.values - tend, index=razao.index).dropna()
    out["ult"] = {"data": str(h.index[-1])[:10], "hiato": _r(h.iloc[-1], 1), "razao": _r(razao.iloc[-1], 1),
                  "impulso": _r(imp.dropna().iloc[-1], 2), "data_imp": str(imp.dropna().index[-1])[:10]}
    return out


# ================================================================== FISCAL: leque da dívida
def leque_divida(n_sim: int = 5000, semente: int = 7) -> dict:
    """Análise estocástica da dívida bruta (FMI, Sovereign Risk and Debt Sustainability Framework, 2021/22).
    Cenário central = Focus (dívida bruta, primário, PIB e IPCA); os juros implícitos do cenário central saem da
    própria trajetória do Focus. Choques: resíduos conjuntos de um AR(1) anual dos juros implícitos, do crescimento
    nominal e do primário (12 meses), sorteados com reposição desde 2010."""
    import fiscal_painel
    f = fiscal_painel.fundamentos()
    if "mes" in f.columns:
        f = f.set_index("mes")
    f.index = pd.to_datetime(f.index)
    h = f[["dbgg", "prim12", "i_impl_bruta", "g_nom"]].dropna()
    h = h[h.index >= "2008-01-01"]
    # choques: x_t = c + rho x_{t-12} + e_t, para cada variável; e_t do mesmo mês juntos (preserva a correlação)
    res, rho = {}, {}
    for k in ("i_impl_bruta", "g_nom", "prim12"):
        x = h[k]
        d = pd.DataFrame({"y": x, "x": x.shift(12)}).dropna()
        b, *_ = np.linalg.lstsq(np.column_stack([np.ones(len(d)), d.x]), d.y, rcond=None)
        rho[k] = float(np.clip(b[1], 0, 0.95))
        res[k] = d.y - (b[0] + b[1] * d.x)
    E = pd.DataFrame(res).dropna()
    E = E[E.index >= "2010-01-01"].values
    E = E - E.mean(0)
    # cenário central pelo Focus (medianas mais recentes)
    fa = ler("focus_anuais.csv")
    ult = fa.data.max()
    fa = fa[fa.data == ult]
    def foc(ind):  # noqa: E301
        g = fa[fa.indicador == ind]
        return {int(a): float(v) for a, v in zip(g.ano, g.mediana)}
    d_f, p_f, pib_f, ipca_f = foc("Dívida bruta do governo geral"), foc("Resultado primário"), foc("PIB Total"), foc("IPCA")
    # ponto de partida: do segundo semestre em diante, o ano do último dado do BCB (a dívida de dezembro pelo Focus); no
    # primeiro semestre, o ano anterior, já fechado. Assim a virada do ano não troca a partida por uma projeção.
    dbgg, um = f.dbgg.dropna(), f.dbgg.dropna().index[-1]
    ano0 = um.year if um.month >= 7 else um.year - 1
    fechado = dbgg.get(pd.Timestamp(ano0, 12, 1))
    if fechado is not None:
        d_f[ano0] = float(fechado)
    d_f.setdefault(ano0, float(dbgg.iloc[-1]))
    anos = [ano0, *[a for a in range(ano0 + 1, ano0 + 6) if a in d_f and a in p_f and a in pib_f and a in ipca_f]]
    if len(anos) < 4:
        raise ValueError("Focus sem horizonte suficiente para o leque")
    d0 = float(h.dbgg.iloc[-1])
    mes0 = str(h.index[-1])[:7]
    g_b = {a: ((1 + pib_f[a] / 100) * (1 + ipca_f[a] / 100) - 1) * 100 for a in anos[1:]}   # deflator ~ IPCA
    p_b = {a: p_f[a] for a in anos[1:]}
    # juros implícitos que reproduzem a trajetória do Focus: d_t = d_{t-1}(1+i)/(1+g) - p
    i_b, ant = {}, None
    for a in anos:
        if ant is None:
            ant = d_f[a]
            continue
        i_b[a] = ((d_f[a] + p_b[a]) * (1 + g_b[a] / 100) / ant - 1) * 100
        ant = d_f[a]
    sim_anos = anos[1:]
    rng = np.random.default_rng(semente)
    D = np.zeros((n_sim, len(sim_anos) + 1))
    D[:, 0] = d_f[anos[0]]
    desv = np.zeros((n_sim, 3))
    rh = np.array([rho["i_impl_bruta"], rho["g_nom"], rho["prim12"]])
    for j, a in enumerate(sim_anos):
        e = E[rng.integers(0, len(E), n_sim)]
        desv = desv * rh + e
        i = (i_b[a] + desv[:, 0]) / 100
        g = (g_b[a] + desv[:, 1]) / 100
        p = p_b[a] + desv[:, 2]
        D[:, j + 1] = D[:, j] * (1 + i) / (1 + g) - p
    pct = {q: [_r(v, 1) for v in np.percentile(D, q, axis=0)] for q in (5, 10, 25, 50, 75, 90, 95)}
    base = [d_f[a] for a in anos]
    hist = f.dbgg.dropna()
    hist = hist[hist.index.month == 12]
    prob_cai = float((D[:, -1] < D[:, 0]).mean())
    return {"anos": anos, "base": base, "p": pct, "prob_cai": _r(prob_cai, 3), "prob_cai_ref": f"{anos[0]}–{anos[-1]}",
            "prob_acima": {lim: _r((D[:, -1] > lim).mean(), 3) for lim in (90, 100)},
            "historico": {"anos": [i.year for i in hist.index], "v": [_r(v, 1) for v in hist.values]},
            "ultimo": {"mes": mes0, "dbgg": _r(d0, 1)}, "focus_data": ult, "n": n_sim,
            "rho": {k: _r(v, 2) for k, v in rho.items()}, "choques_desde": "2010"}


# ================================================================== EXTERIOR: painel dos EUA
def painel_eua() -> dict:
    """r* (Holston-Laubach-Williams, NY Fed) contra o juro real do Fed, GDPNow (Fed de Atlanta), inflação por
    oferta e por demanda (Shapiro, Fed de São Francisco), pressão nas cadeias de suprimento (GSCPI, NY Fed)
    e prêmio de risco dos títulos corporativos (excess bond premium, Gilchrist e Zakrajšek, Fed)."""
    out = {}
    fr = ler("externo_fred.csv")
    fr["dt"] = pd.to_datetime(fr.data)
    fred = lambda c: pd.Series(fr[fr.codigo == c].valor.astype(float).values, index=fr[fr.codigo == c].dt.values).sort_index()  # noqa: E731
    core = fred("PCEPILFE")
    core_yoy = (core / core.shift(12) - 1) * 100
    ff = mensal_fim(fred("DFF"))
    real_ff = (ff - core_yoy.reindex(ff.index)).dropna()
    out["juro_real_fed"] = sd(real_ff[real_ff.index >= "1990-01-01"], 2)
    r = ler("rstar_hlw.csv")
    if len(r):
        r = r[r.pais == "EUA"]
        out["rstar"] = sd(pd.Series(r.rstar.astype(float).values, index=pd.to_datetime(r.data)), 2)
        if "hiato" in r and r.hiato.notna().any():
            out["hiato_hlw"] = sd(pd.Series(r.hiato.astype(float).values, index=pd.to_datetime(r.data)), 2)
    x = ler("eua_indicadores.csv")
    if len(x):
        for cod, g in x.groupby("codigo"):
            out[cod.lower()] = sd(pd.Series(g.valor.astype(float).values, index=pd.to_datetime(g.data)).sort_index(), 3)
    # regra de Taylor do Fed com o r* do HLW (núcleo do PCE; hiato: Okun sobre o desemprego, NAIRU 4,2%)
    if "rstar" in out:
        rs = pd.Series(out["rstar"]["v"], index=pd.to_datetime(out["rstar"]["d"]))
        u = mensal_fim(fred("UNRATE"))
        rsm = rs.reindex(u.index.union(rs.index)).ffill().reindex(u.index)
        tay = (rsm + core_yoy.reindex(u.index) + 0.5 * (core_yoy.reindex(u.index) - 2) + 0.5 * (-2 * (u - 4.2))).dropna()
        out["taylor_hlw"] = sd(tay[tay.index >= "2000-01-01"], 2)
        out["fed_funds"] = sd(ff[ff.index >= "2000-01-01"], 2)
    return out


# ================================================================== POSICIONAMENTO: regimes
REGIMES = {(1, -1): "Recuperação", (1, 1): "Aquecimento", (-1, 1): "Estagflação", (-1, -1): "Desaceleração"}


def retornos_mensais() -> pd.DataFrame:
    """Retornos mensais (%) das classes de ativos usadas nas tabelas por regime (CDI, IMA-B, IRF-M, IMA-B 5, IDA-DI,
    IDA-IPCA, Ibovespa, dólar e índice 80/20), indexados por mês (Period). Usado também em scripts/contas/indicadores_proprios.py."""
    ativos = {}
    cdi = sgs(4391)
    cdi.index = cdi.index.to_period("M")
    ativos["CDI"] = cdi
    ima = ler("ima_resumo.csv", DADOS / "anbima", usecols=["indice", "data", "numero_indice"])
    ida = ler("ida_resumo.csv", DADOS / "anbima", usecols=["indice", "data", "numero_indice"])

    def ret_m(s):
        s = s.dropna().sort_index()
        s = s.groupby(s.index.to_period("M")).last()
        return (s / s.shift(1) - 1) * 100
    for nome, df, ind in (("IMA-B", ima, "IMA-B"), ("IRF-M", ima, "IRF-M"), ("IMA-B 5", ima, "IMA-B 5"), ("IDA-DI", ida, "IDA - DI"), ("IDA-IPCA", ida, "IDA - IPCA")):
        g = df[df.indice == ind]
        ativos[nome] = ret_m(pd.Series(g.numero_indice.astype(float).values, index=pd.to_datetime(g.data)))
    mg = ler("mercados_globais.csv", usecols=["data", "^BVSP"])
    ativos["Ibovespa"] = ret_m(pd.Series(mg["^BVSP"].astype(float).values, index=pd.to_datetime(mg.data)))
    ptax = sgs(1)
    ativos["Dólar"] = ret_m(ptax)
    i8 = ler("indice_8020_a.csv", RAIZ / "data")
    if len(i8):
        ativos["Índice 80/20"] = ret_m(pd.Series(i8.valor.astype(float).values, index=pd.to_datetime(i8.data)))
    return pd.DataFrame(ativos)


def regimes() -> dict:
    """Relógio de investimento (Merrill Lynch, 2004; Kritzman, Page e Turkington, 2012): o regime do mês sai da
    direção do crescimento (IBC-Br, média de 3 meses sobre 1 ano antes, contra 3 meses atrás) e da inflação
    (média dos núcleos do IPCA em 12 meses, contra 3 meses atrás). Retornos por regime com o sinal que se
    conhecia na época (o IBC-Br do mês m sai em meados de m+2, então o primeiro mês inteiro com ele é m+3)."""
    ib = sgs(24364)
    ib.index = ib.index.to_period("M")
    m3 = ib.rolling(3).mean()
    cres = (m3 / m3.shift(12) - 1) * 100
    nuc = pd.DataFrame({c: acum12(sgs(c).set_axis(sgs(c).index.to_period("M"))) for c in NUCLEOS}).mean(axis=1)
    sinal = pd.DataFrame({"cres": cres, "infl": nuc}).dropna()
    sinal["dc"], sinal["di"] = sinal.cres.diff(3), sinal.infl.diff(3)
    sinal = sinal.dropna()
    sinal["reg"] = [REGIMES[(1 if a >= 0 else -1, 1 if b >= 0 else -1)] for a, b in zip(sinal.dc, sinal.di)]
    R = retornos_mensais()
    reg_conhecido = sinal.reg.shift(3)
    tab = []
    for reg in REGIMES.values():
        meses = reg_conhecido[reg_conhecido == reg].index
        comum = R.reindex(meses).dropna()  # meses em que todas as classes têm dado: só neles dá para dizer qual foi a melhor
        linha = {"regime": reg, "meses": int(len(meses)), "ativos": {}, "comum": {"meses": int(len(comum)), "inicio": str(comum.index[0]) if len(comum) else None,
                 "sobre_cdi": {a: _r((np.prod(1 + comum[a] / 100) / np.prod(1 + comum["CDI"] / 100)) ** (12 / len(comum)) * 100 - 100, 1)
                               for a in R.columns if a != "CDI"} if len(comum) >= 12 else {}}}
        for a in R.columns:
            r = R[a].reindex(meses).dropna()
            c = R["CDI"].reindex(r.index)
            if len(r) < 12:
                linha["ativos"][a] = None
                continue
            anual = (np.prod(1 + r / 100) ** (12 / len(r)) - 1) * 100
            exc = (np.prod(1 + r / 100) / np.prod(1 + c / 100)) ** (12 / len(r)) * 100 - 100
            linha["ativos"][a] = {"anual": _r(anual, 1), "sobre_cdi": _r(exc, 1), "n": int(len(r)),
                                  "acerto": _r((r > c).mean() * 100, 0)}
        tab.append(linha)
    trilha = sinal.iloc[-13:]
    atual = sinal.iloc[-1]
    return {"tabela": tab, "ativos": list(R.columns),
            "pontos": [{"mes": str(i), "dc": _r(r.dc, 2), "di": _r(r.di, 2), "reg": r.reg} for i, r in trilha.iterrows()],
            "historico": {"d": [str(i) for i in sinal.index], "reg": list(sinal.reg)},
            "atual": {"mes": str(sinal.index[-1]), "reg": atual.reg, "dc": _r(atual.dc, 2), "di": _r(atual.di, 2),
                      "cres": _r(atual.cres, 2), "infl": _r(atual.infl, 2)},
            "inicio": str(sinal.index[0]), "contagem": sinal.reg.value_counts().to_dict()}


# ================================================================== montagem por página
def montar() -> dict:
    FALHAS.clear()
    return {
        "brasil": {"neutro": seguro("juro neutro", juro_neutro), "ancoragem": seguro("ancoragem", ancoragem),
                   "phillips": seguro("curva de Phillips", phillips)},
        "juros": {"premio_di": seguro("prêmio de prazo do DI", premio_di), "swaps": seguro("swaps em reais", feds_painel.swaps)},
        "atividade": {"nowcast": seguro("nowcast do PIB", nowcast_pib), "credito": seguro("hiato de crédito", hiato_credito)},
        "fiscal": {"leque": seguro("leque da dívida", leque_divida)},
        "exterior": {"eua": seguro("painel dos EUA", painel_eua), "feds": seguro("Feds regionais", feds_painel.montar_feds)},
        "posicionamento": {"regimes": seguro("regimes macro", regimes)},
    }


if __name__ == "__main__":
    import time
    t0 = time.time()
    r = montar()
    for pag, d in r.items():
        for k, v in d.items():
            print(pag, k, "ok" if v else "FALHOU", len(json.dumps(v)) // 1000, "kB")
    print("falhas:", FALHAS, f"{time.time() - t0:.1f}s")
