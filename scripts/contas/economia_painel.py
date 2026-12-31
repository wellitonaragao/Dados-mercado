"""Economia real (etapa 06): cálculos da aba "Inflação, atividade e trabalho" da página Atividade.

Lê só arquivos já coletados: dados/macro/bcb_sgs.csv, atividade_ibge.csv e focus_mensais.csv (coletores antigos) e
dados/economia/*.csv (scripts/coleta/economia_real.py). Devolve um dicionário pronto para o navegador.

Nowcasts (modelos simples e transparentes, todos estimados por mínimos quadrados com numpy):
- IPCA do mês ainda não divulgado: média sazonal ingênua, ponte com o IPCA-15 do mesmo mês e a mediana do Focus.
- PIB do trimestre ainda não divulgado (variação contra o trimestre anterior, com ajuste sazonal): AR(1), ponte com o
  IBC-Br, ponte com PIM, PMC e PMS, fator comum (primeiro componente principal) e U-MIDAS com os três meses do IBC-Br.
A validação fora da amostra usa janela crescente: cada previsão só usa observações anteriores ao período previsto
(e, dos indicadores mensais, só os meses do próprio período). Os dados são a versão mais recente de cada série
(pseudo-tempo real): revisões posteriores não são desfeitas, o que tende a favorecer os modelos no teste.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import math

import numpy as np
import pandas as pd

from comum import hoje_brasilia  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
MACRO = RAIZ / "dados" / "macro"
ECO = RAIZ / "dados" / "economia"
CONF = RAIZ / "config" / "economia_real.json"
NOWCASTS = ECO / "nowcasts.csv"

NUCLEOS = {4466: "MS", 11426: "MA", 11427: "EX0", 16121: "EX1", 16122: "DP", 27838: "EX2", 27839: "EX3"}
CATEGORIAS = {10844: "servicos", 27863: "industriais", 27864: "alimentacao_domicilio", 4449: "monitorados", 11428: "livres"}


# ---------------------------------------------------------------- utilidades
def _r(v, n=3):
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return v
    return None if math.isnan(f) or math.isinf(f) else round(f, n)


def tab(df: pd.DataFrame, cols: list[str], n=3) -> dict:
    if df is None or df.empty:
        return {"colunas": cols, "linhas": []}
    df = df.reindex(columns=cols)  # coluna sem fonte (arquivo ainda não coletado) vai vazia, nunca com zero
    return {"colunas": cols, "linhas": [[x if isinstance(x, str) else _r(x, n) for x in r] for r in df[cols].itertuples(index=False)]}


def _csv(caminho: Path, **kw) -> pd.DataFrame:
    return pd.read_csv(caminho, **kw) if caminho.exists() else pd.DataFrame()


_SGS: pd.DataFrame | None = None


def sgs(cod: int) -> pd.Series:
    """Série mensal do SGS (dados/macro/bcb_sgs.csv ou dados/economia/sgs_extra.csv), índice = primeiro dia do mês."""
    global _SGS
    if _SGS is None:
        _SGS = pd.concat([_csv(MACRO / "bcb_sgs.csv"), _csv(ECO / "sgs_extra.csv")], ignore_index=True)
    if _SGS.empty:
        return pd.Series(dtype=float)
    d = _SGS[_SGS.codigo == cod]
    s = pd.Series(d.valor.values, index=pd.to_datetime(d.data)).sort_index()
    return s[~s.index.duplicated(keep="last")].dropna()


def acumulado(s: pd.Series, n: int = 12) -> pd.Series:
    """Variação acumulada em n meses, a partir das variações mensais em %: [Π(1 + x/100) − 1] × 100."""
    return ((1 + s / 100).rolling(n).apply(np.prod, raw=True) - 1) * 100


def anualizada(s: pd.Series, n: int = 3) -> pd.Series:
    """Variação de n meses levada a 12 meses: [Π(1 + x/100)^(12/n) − 1] × 100."""
    return ((1 + s / 100).rolling(n).apply(np.prod, raw=True) ** (12 / n) - 1) * 100


def dessazonalizar(s: pd.Series, anos: int = 8) -> pd.Series:
    """Ajuste sazonal aditivo simples, só com passado: para cada mês t, o fator do mês do calendário é a média da série
    naquele mês nos `anos` anos anteriores a t menos a média das doze médias mensais da mesma janela (assim um ano
    incompleto na janela não distorce o nível). Sem dado suficiente
    (menos de 5 anos antes de t), o mês fica sem valor. Não é o X-13 do IBGE; serve para ler a inflação recente
    sem a sazonalidade e sem usar informação do futuro."""
    s = s.dropna()
    out = {}
    for t in s.index:
        jan = s[(s.index < t) & (s.index >= t - pd.DateOffset(years=anos))]
        mesmo = jan[jan.index.month == t.month]
        if len(mesmo) < 5:
            continue
        medias = jan.groupby(jan.index.month).mean()
        if len(medias) < 12:
            continue
        out[t] = s[t] - (mesmo.mean() - medias.mean())
    return pd.Series(out, dtype=float)


def fatores_sazonais(s: pd.Series, fim: pd.Timestamp, anos: int = 10) -> dict[int, float]:
    jan = s[(s.index <= fim) & (s.index > fim - pd.DateOffset(years=anos))]
    return {m: float(jan[jan.index.month == m].mean()) for m in range(1, 13)}


def percentil(s: pd.Series, v: float) -> float | None:
    s = s.dropna()
    if not len(s) or v is None:
        return None
    return round(100 * float((s <= v).mean()), 0)


def ols(X: np.ndarray, y: np.ndarray) -> np.ndarray:
    X1 = np.column_stack([np.ones(len(X)), X])
    return np.linalg.lstsq(X1, y, rcond=None)[0]


def prever(b: np.ndarray, x: np.ndarray) -> float:
    return float(b[0] + np.dot(b[1:], x))


def metricas(err: pd.Series) -> dict:
    e = err.dropna()
    if not len(e):
        return {"n": 0, "rmse": None, "mae": None, "vies": None}
    return {"n": int(len(e)), "rmse": _r(math.sqrt(float((e ** 2).mean())), 3), "mae": _r(float(e.abs().mean()), 3), "vies": _r(float(e.mean()), 3)}


# ---------------------------------------------------------------- inflação
def _focus_mes() -> pd.DataFrame:
    f = _csv(MACRO / "focus_mensais.csv")
    if f.empty:
        return f
    f = f[f.indicador == "IPCA"].copy()
    f["data"], f["mes"] = pd.to_datetime(f.data), pd.to_datetime(f.mes)
    return f


def focus_antes_da_divulgacao(f: pd.DataFrame, mes: pd.Timestamp) -> float | None:
    """Mediana do Focus para `mes` na última pesquisa até o dia 5 do mês seguinte (o IPCA sai por volta do dia 10)."""
    if f.empty:
        return None
    lim = mes + pd.DateOffset(months=1, days=4)
    d = f[(f.mes == mes) & (f.data <= lim)]
    return None if d.empty else float(d.sort_values("data").mediana.iloc[-1])


def nowcast_ipca(ipca: pd.Series, ipca15: pd.Series, focus: pd.DataFrame, alvo: pd.Timestamp) -> dict:
    """Previsões para o IPCA de `alvo` usando só o que existia antes da divulgação (IPCA até o mês anterior)."""
    hist = ipca[ipca.index < alvo]
    out = {}
    mesmos = hist[(hist.index.month == alvo.month) & (hist.index >= alvo - pd.DateOffset(years=5))]
    if len(mesmos) >= 3:
        out["sazonal"] = float(mesmos.mean())
    if alvo in ipca15.index:
        par = pd.concat([hist, ipca15], axis=1, join="inner").dropna()
        par = par[par.index >= "2001-01-01"]
        if len(par) >= 24:
            b = ols(par.iloc[:, 1].values.reshape(-1, 1), par.iloc[:, 0].values)
            out["ponte_ipca15"] = prever(b, np.array([ipca15[alvo]]))
    fo = focus_antes_da_divulgacao(focus, alvo)
    if fo is not None:
        out["focus"] = fo
    return out


def avaliar_ipca(ipca: pd.Series, ipca15: pd.Series, focus: pd.DataFrame, desde: str = "2012-01-01") -> pd.DataFrame:
    linhas = []
    for t in ipca.index[ipca.index >= desde]:
        p = nowcast_ipca(ipca, ipca15, focus, t)
        linhas.append({"data": t, "realizado": ipca[t], **p})
    return pd.DataFrame(linhas).set_index("data") if linhas else pd.DataFrame()


# ---------------------------------------------------------------- PIB
def _ind_mensais() -> pd.DataFrame:
    at = _csv(MACRO / "atividade_ibge.csv")
    cols = {"ibc": sgs(24364)}
    nomes = {"Produção industrial (PIM)": "pim", "Vendas no varejo (PMC)": "pmc", "Volume de serviços (PMS)": "pms"}
    for p, k in nomes.items():
        d = at[at.pesquisa == p] if not at.empty else at
        cols[k] = pd.Series(d.indice_sa.values, index=pd.to_datetime(d.data)) if len(d) else pd.Series(dtype=float)
    return pd.DataFrame(cols).sort_index()


def trimestre(ts: pd.Timestamp) -> pd.Timestamp:
    """Trimestre de um mês, representado pelo primeiro dia do último mês do trimestre (como em pib_trimestral.csv)."""
    return pd.Timestamp(ts.year, ((ts.month - 1) // 3) * 3 + 3, 1)


def indicadores_trimestrais(m: pd.DataFrame, alvo: pd.Timestamp | None = None) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    """Médias trimestrais dos índices dessazonalizados → variação % contra o trimestre anterior.

    No trimestre `alvo`, os meses que ainda não saíram são preenchidos com o último valor de cada índice (hipótese de
    estabilidade) e o número de meses observados é devolvido. Também devolve, para o U-MIDAS, as três variações
    mensais do IBC-Br dentro de cada trimestre.
    """
    m = m.copy()
    meses_obs = {}
    if alvo is not None:
        meses = [alvo - pd.DateOffset(months=k) for k in (2, 1, 0)]
        for c in m.columns:
            s = m[c].dropna()
            if s.empty:
                continue
            obs = [x for x in meses if x in s.index]
            meses_obs[c] = len(obs)
            ult = s[s.index <= alvo]
            if len(obs) and len(obs) < 3:
                for x in meses:
                    if x not in s.index and x > s.index.max():
                        m.loc[x, c] = ult.iloc[-1]
        m = m.sort_index()
    m["tri"] = [trimestre(t) for t in m.index]
    cont = m.groupby("tri").count()
    q = m.groupby("tri").mean(numeric_only=True)
    q = q.where(cont[q.columns] == 3)
    qq = (q / q.shift(1) - 1) * 100
    ibc = m["ibc"].dropna()
    mm = (np.log(ibc).diff() * 100).to_frame("g")
    mm["tri"] = [trimestre(t) for t in mm.index]
    mm["pos"] = [(t.month - 1) % 3 + 1 for t in mm.index]
    um = mm.pivot_table(index="tri", columns="pos", values="g")
    um.columns = [f"ibc_m{c}" for c in um.columns]
    return qq, um, meses_obs


MODELOS_PIB = {"ar1": "AR(1) do próprio PIB", "ponte_ibc": "Ponte com o IBC-Br", "ponte_setores": "Ponte com PIM, PMC e PMS",
               "fator": "Fator comum (componente principal)", "umidas": "U-MIDAS (três meses do IBC-Br)"}


def nowcast_pib(y: pd.Series, qq: pd.DataFrame, um: pd.DataFrame, alvo: pd.Timestamp, minimo: int = 16) -> dict:
    """Previsões da variação do PIB (t/t−1, com ajuste) no trimestre `alvo`, estimadas com trimestres anteriores."""
    out = {}
    hist = y[y.index < alvo].dropna().rename("_y")  # nome próprio, para não colidir com as colunas dos indicadores
    # AR(1)
    ar = pd.concat([hist, hist.shift(1)], axis=1).dropna()
    if len(ar) >= minimo and len(hist):
        b = ols(ar.iloc[:, 1].values.reshape(-1, 1), ar.iloc[:, 0].values)
        out["ar1"] = prever(b, np.array([hist.iloc[-1]]))
    if alvo not in qq.index:
        return out

    def ponte(cols, chave):
        df = pd.concat([hist, qq[cols]], axis=1, join="inner").dropna()
        x = qq.loc[alvo, cols]
        if len(df) >= minimo and not x.isna().any():
            b = ols(df[cols].values, df.iloc[:, 0].values)
            out[chave] = prever(b, x.values)

    ponte(["ibc"], "ponte_ibc")
    ponte(["pim", "pmc", "pms"], "ponte_setores")
    # fator: padroniza com média e desvio da janela até o alvo, primeiro componente principal
    cols = ["ibc", "pim", "pmc", "pms"]
    X = qq.loc[qq.index <= alvo, cols].dropna()
    if alvo in X.index and len(X) >= minimo + 1:
        Z = (X - X.mean()) / X.std(ddof=0)
        _, _, vt = np.linalg.svd(Z.values, full_matrices=False)
        w = vt[0] * np.sign(vt[0].sum() or 1)
        f = pd.Series(Z.values @ w, index=Z.index)
        df = pd.concat([hist, f], axis=1, join="inner").dropna()
        if len(df) >= minimo:
            b = ols(df.iloc[:, 1].values.reshape(-1, 1), df.iloc[:, 0].values)
            out["fator"] = prever(b, np.array([f[alvo]]))
    # U-MIDAS: uma variação mensal do IBC-Br por regressor (meses 1, 2 e 3 do trimestre), sem restrição de pesos
    uc = ["ibc_m1", "ibc_m2", "ibc_m3"]
    if alvo in um.index and all(c in um.columns for c in uc) and not um.loc[alvo, uc].isna().any():
        df = pd.concat([hist, um[uc]], axis=1, join="inner").dropna()
        if len(df) >= minimo:
            b = ols(df[uc].values, df.iloc[:, 0].values)
            out["umidas"] = prever(b, um.loc[alvo, uc].values)
    return out


def avaliar_pib(y: pd.Series, qq: pd.DataFrame, um: pd.DataFrame, desde: str = "2014-03-01") -> pd.DataFrame:
    linhas = []
    for t in y.index[y.index >= desde]:
        p = nowcast_pib(y, qq, um, t)
        linhas.append({"data": t, "realizado": y[t], **p})
    return pd.DataFrame(linhas).set_index("data") if linhas else pd.DataFrame()


def _pib_tri() -> pd.DataFrame:
    return _csv(ECO / "pib_trimestral.csv")


def pib_qq() -> pd.Series:
    p = _pib_tri()
    if p.empty:
        return pd.Series(dtype=float)
    d = p[p.componente == "PIB"]
    return pd.Series(d.var_tri_sa.values, index=pd.to_datetime(d.data)).sort_index().dropna()


def proximo_mes(s: pd.Series) -> pd.Timestamp:
    return s.index.max() + pd.DateOffset(months=1)


def nowcasts_correntes() -> dict:
    """Nowcasts do primeiro mês sem IPCA e do primeiro trimestre sem PIB."""
    res = {}
    ipca, ipca15, fo = sgs(433), sgs(7478), _focus_mes()
    if len(ipca):
        alvo = proximo_mes(ipca)
        res["ipca"] = {"periodo": alvo.strftime("%Y-%m-%d"), "previsoes": nowcast_ipca(ipca, ipca15, fo, alvo), "ipca15_disponivel": alvo in ipca15.index}
    y = pib_qq()
    m = _ind_mensais()
    if len(y) and not m.empty:
        alvo = y.index.max() + pd.DateOffset(months=3)
        qq, um, obs = indicadores_trimestrais(m, alvo)
        res["pib"] = {"periodo": alvo.strftime("%Y-%m-%d"), "previsoes": nowcast_pib(y, qq, um, alvo), "meses_observados": obs}
    return res


def guardar_nowcasts(hoje) -> None:
    """Acrescenta a dados/economia/nowcasts.csv as previsões de hoje que mudaram desde a última gravação (nada é apagado)."""
    nc = nowcasts_correntes()
    linhas = []
    for alvo, d in nc.items():
        for modelo, v in d["previsoes"].items():
            linhas.append({"data_calculo": str(hoje), "alvo": alvo, "periodo": d["periodo"], "modelo": modelo, "previsao": round(v, 3)})
    if not linhas:
        return
    novo = pd.DataFrame(linhas)
    if NOWCASTS.exists():
        antigo = pd.read_csv(NOWCASTS, dtype={"data_calculo": str, "periodo": str})
        ult = antigo.sort_values("data_calculo").groupby(["alvo", "periodo", "modelo"]).previsao.last()
        novo = novo[[not ((a, p, mo) in ult.index and abs(ult[(a, p, mo)] - v) < 1e-9) for a, p, mo, v in
                     zip(novo.alvo, novo.periodo, novo.modelo, novo.previsao)]]
        novo = pd.concat([antigo, novo], ignore_index=True)
    ECO.mkdir(parents=True, exist_ok=True)
    novo.sort_values(["alvo", "periodo", "modelo", "data_calculo"]).to_csv(NOWCASTS, index=False)
    print(f"  Nowcasts: {len(linhas)} previsões calculadas")


# ---------------------------------------------------------------- blocos da página
def _ds(s: pd.Series) -> list:
    return [[t.strftime("%Y-%m-%d"), _r(v, 3)] for t, v in s.dropna().items()]


def bloco_inflacao(meta: dict) -> dict:
    """IPCA, IPCA-15, INPC, IGP-M, IPP e núcleos em 12 meses, ritmo de 3 meses anualizado com ajuste sazonal e situação contra a meta."""
    ipca, ipca15, inpc, igpm = sgs(433), sgs(7478), sgs(188), sgs(189)
    if not len(ipca):
        return {}
    ipp = _csv(ECO / "ipp.csv")
    df = pd.DataFrame({"ipca": acumulado(ipca), "ipca15": acumulado(ipca15), "inpc": acumulado(inpc), "igpm": acumulado(igpm)})
    if not ipp.empty:
        df["ipp"] = pd.Series(ipp.variacao_12m.values, index=pd.to_datetime(ipp.data))
    nuc = pd.DataFrame({k: acumulado(sgs(c)) for c, k in NUCLEOS.items()})
    nuc["media"] = nuc.mean(axis=1, skipna=False)
    doze = df.join(nuc[["media"]].rename(columns={"media": "nucleos"})).loc["2004-01-01":].reset_index(names="data")
    doze["data"] = doze.data.dt.strftime("%Y-%m-%d")
    nuc12 = nuc.join(df[["ipca"]]).loc["2004-01-01":].reset_index(names="data")
    nuc12["data"] = nuc12.data.dt.strftime("%Y-%m-%d")
    cat = pd.DataFrame({k: acumulado(sgs(c)) for c, k in CATEGORIAS.items()}).loc["2004-01-01":].reset_index(names="data")
    cat["data"] = cat.data.dt.strftime("%Y-%m-%d")
    dif = sgs(21379)
    dif_t = pd.DataFrame({"difusao": dif, "difusao_mm3": dif.rolling(3).mean()}).loc["2004-01-01":].reset_index(names="data")
    dif_t["data"] = dif_t.data.dt.strftime("%Y-%m-%d")
    # ritmo recente: média de 3 meses dessazonalizada e anualizada
    nuc_m = pd.DataFrame({k: sgs(c) for c, k in NUCLEOS.items()}).mean(axis=1, skipna=False)
    saar = pd.DataFrame({"ipca": anualizada(dessazonalizar(ipca)), "nucleos": anualizada(dessazonalizar(nuc_m.dropna())),
                         "servicos": anualizada(dessazonalizar(sgs(10844)))}).loc["2010-01-01":].reset_index(names="data")
    saar["data"] = saar.data.dt.strftime("%Y-%m-%d")
    # grupos: contribuição = variação × peso ÷ 100 (p.p.)
    g = _csv(ECO / "ipca_grupos.csv")
    grupos, contrib = {}, {"colunas": [], "linhas": []}
    if not g.empty:
        g["contrib"] = g.variacao_mes * g.peso / 100
        sem_geral = g[g.grupo != "Índice geral"]
        larg = sem_geral.pivot_table(index="data", columns="grupo", values="contrib").sort_index().tail(13)
        nomes = [n for n in ["Alimentação e bebidas", "Habitação", "Artigos de residência", "Vestuário", "Transportes",
                             "Saúde e cuidados pessoais", "Despesas pessoais", "Educação", "Comunicação"] if n in larg.columns]
        contrib = {"colunas": ["data", *nomes], "linhas": [[d, *[_r(r[n], 3) for n in nomes]] for d, r in larg.iterrows()]}
        ult = g.data.max()
        u = g[g.data == ult].set_index("grupo")
        v12 = sem_geral.pivot_table(index="data", columns="grupo", values="variacao_mes").sort_index()
        v12 = ((1 + v12 / 100).rolling(12).apply(np.prod, raw=True) - 1) * 100
        grupos = {"data": ult, "linhas": [[n, _r(u.loc[n, "variacao_mes"], 2), _r(u.loc[n, "peso"], 2), _r(u.loc[n, "contrib"], 3),
                                          _r(v12[n].iloc[-1], 2) if n in v12.columns else None] for n in nomes if n in u.index]}
    # sazonalidade: média de cada mês nos 10 anos anteriores ao último dado, e o ano corrente
    fim = ipca.index.max()
    fat = fatores_sazonais(ipca, fim - pd.DateOffset(years=1) + pd.offsets.MonthEnd(0))
    ano = ipca[ipca.index.year == fim.year]
    ant = ipca[ipca.index.year == fim.year - 1]
    saz = [[m, _r(fat[m], 2), _r(ant[ant.index.month == m].iloc[0], 2) if (ant.index.month == m).any() else None,
            _r(ano[ano.index.month == m].iloc[0], 2) if (ano.index.month == m).any() else None] for m in range(1, 13)]
    return {"doze": tab(doze, ["data", "ipca", "ipca15", "inpc", "igpm", "ipp", "nucleos"], 2),
            "nucleos": tab(nuc12, ["data", "ipca", *NUCLEOS.values(), "media"], 2),
            "categorias": tab(cat, ["data", *CATEGORIAS.values()], 2), "difusao": tab(dif_t, ["data", "difusao", "difusao_mm3"], 1),
            "saar": tab(saar, ["data", "ipca", "nucleos", "servicos"], 2), "contribuicoes": contrib, "grupos": grupos,
            "sazonalidade": {"ano": int(fim.year), "linhas": saz}, "meta": meta}


def bloco_atividade() -> dict:
    """PIB por componente (trimestre e ano) e indicadores mensais: IBC-Br, indústria, varejo e serviços."""
    out = {}
    p = _pib_tri()
    if not p.empty:
        ult = sorted(p.data.unique())[-12:]
        d = p[p.data.isin(ult)]
        ordem = ["PIB", "Consumo das famílias", "Consumo do governo", "Investimento (FBCF)", "Exportações", "Importações", "Agropecuária", "Indústria", "Serviços"]
        out["pib"] = {"trimestres": ult, "componentes": [[c, [_r(d[(d.componente == c) & (d.data == t)].var_tri_sa.max(), 1) if len(d[(d.componente == c) & (d.data == t)]) else None for t in ult],
                                                          [_r(d[(d.componente == c) & (d.data == t)].var_interanual.max(), 1) if len(d[(d.componente == c) & (d.data == t)]) else None for t in ult]]
                                                         for c in ordem if c in set(d.componente)]}
        y = pib_qq()
        out["pib_serie"] = _ds(y.loc["2000-01-01":])
    m = _ind_mensais()
    va = _csv(ECO / "varejo_ampliado.csv")
    if not va.empty:
        m["pmc_ampliado"] = pd.Series(va.indice_sa.values, index=pd.to_datetime(va.data))
    if not m.empty:
        base = m.loc["2019-01-01":"2019-12-01"].mean()
        idx = (m / base * 100).loc["2014-01-01":].reset_index(names="data")
        idx["data"] = idx.data.dt.strftime("%Y-%m-%d")
        out["mensais"] = tab(idx, ["data", "ibc", "pim", "pmc", "pmc_ampliado", "pms"], 1)
        resumo = []
        for k, nome in (("ibc", "IBC-Br"), ("pim", "Produção industrial (PIM)"), ("pmc", "Varejo restrito (PMC)"),
                        ("pmc_ampliado", "Varejo ampliado (PMC)"), ("pms", "Serviços (PMS)")):
            s = m[k].dropna() if k in m else pd.Series(dtype=float)
            if len(s) < 16:
                continue
            resumo.append([nome, s.index.max().strftime("%Y-%m-%d"), _r((s.iloc[-1] / s.iloc[-2] - 1) * 100, 1),
                           _r((s.iloc[-3:].mean() / s.iloc[-6:-3].mean() - 1) * 100, 1), _r((s.iloc[-1] / s.iloc[-13] - 1) * 100, 1),
                           _r((s.iloc[-1] / s.max() - 1) * 100, 1)])
        out["resumo"] = {"colunas": ["Indicador", "Mês", "No mês (%)", "3 meses contra 3 anteriores (%)", "Contra um ano antes, com ajuste (%)", "Distância do recorde (%)"], "linhas": resumo}
    en = _csv(ECO / "energia_carga.csv")
    if not en.empty:
        en = en.sort_values("data")
        s = pd.Series(en.carga_mwmed.values, index=pd.to_datetime(en.data))
        dias = pd.Series(en.dias.values, index=s.index)
        completo = s[[d >= t.days_in_month for t, d in zip(s.index, dias)]]
        yoy = (completo / completo.shift(12, freq="MS") - 1) * 100  # pela data: mês incompleto fica fora, e contar 12 linhas trocaria o mês
        e = pd.DataFrame({"carga": s, "yoy": yoy.reindex(s.index)}).loc["2010-01-01":].reset_index(names="data")
        e["data"] = e.data.dt.strftime("%Y-%m-%d")
        out["energia"] = {**tab(e, ["data", "carga", "yoy"], 1), "parcial": [t.strftime("%Y-%m-%d") for t in s.index if t not in completo.index]}
    cx = _csv(ECO / "comex.csv")
    if not cx.empty:
        lg = cx.pivot_table(index="data", columns="fluxo", values="fob_usd").sort_index() / 1e9
        lg.index = pd.to_datetime(lg.index)
        c = pd.DataFrame({"exportacoes": lg.get("export"), "importacoes": lg.get("import")})
        c["saldo"] = c.exportacoes - c.importacoes
        c["saldo_12m"] = c.saldo.rolling(12).sum()
        c["exp_12m"] = c.exportacoes.rolling(12).sum()
        c["imp_12m"] = c.importacoes.rolling(12).sum()
        c = c.loc["2010-01-01":].reset_index(names="data")
        c["data"] = c.data.dt.strftime("%Y-%m-%d")
        out["comex"] = tab(c, ["data", "exportacoes", "importacoes", "saldo", "exp_12m", "imp_12m", "saldo_12m"], 2)
    icc = sgs(4393)
    con = pd.DataFrame({"total": sgs(24439), "pj": sgs(24440), "pf": sgs(24441)}) / 1000
    if len(icc):
        out["confianca"] = _ds(icc.loc["2010-01-01":])
    out.update(bloco_confianca(icc))
    out.update(bloco_combustiveis())
    if not con.dropna(how="all").empty:
        con = con.loc["2014-01-01":].reset_index(names="data")
        con["data"] = con.data.dt.strftime("%Y-%m-%d")
        out["concessoes"] = tab(con, ["data", "total", "pf", "pj"], 1)
    return out


CONF_NOMES = {"fecomercio": ("Consumidor – Fecomercio SP", "Fecomercio SP, via SGS 4393", None),
              "icf": ("Intenção de consumo das famílias (ICF)", "CNC, via Ipeadata", 100),
              "icei": ("Empresário industrial (ICEI)", "CNI, via Ipeadata", 50),
              "icec": ("Empresário do comércio (ICEC)", "CNC, via Ipeadata", 100),
              "icst": ("Construção", "FGV IBRE, via Ipeadata", None)}
CONF_DESDE = "2013-01-01"  # início comum: o ICF e o ICEC da CNC começam em jan/2013


def padronizar(s: pd.Series, desde: str = CONF_DESDE) -> pd.Series:
    """Distância da média em desvios-padrão, com média e desvio de todo o período desde `desde` (não é previsão)."""
    x = s.loc[desde:]
    return (x - x.mean()) / x.std() if len(x) > 12 and x.std() > 0 else pd.Series(dtype=float)


def bloco_confianca(icc: pd.Series) -> dict:
    """Índices de confiança com a distância da própria média desde 2013, em desvios-padrão. Só entram índices com histórico bastante."""
    c = _csv(ECO / "confianca.csv")
    ser = {"fecomercio": icc}
    if not c.empty:
        for k in ("icf", "icei", "icec", "icst"):
            d = c[c.indicador == k]
            if len(d):
                s = pd.Series(pd.to_numeric(d.valor).values, index=pd.to_datetime(d.data)).sort_index()
                ser[k] = s[~s.index.duplicated(keep="last")]
    ser = {k: v.dropna() for k, v in ser.items() if len(v.dropna())}
    if len(ser) < 2:
        return {}
    z = pd.DataFrame({k: padronizar(v) for k, v in ser.items()}).loc[CONF_DESDE:].reset_index(names="data")
    z["data"] = z.data.dt.strftime("%Y-%m-%d")
    linhas = []
    for k, s in ser.items():
        nome, fonte, neutro = CONF_NOMES[k]
        zz = padronizar(s)
        linhas.append([nome, fonte, s.index.max().strftime("%Y-%m-%d"), _r(s.iloc[-1], 1), _r(s.iloc[-1] - s.iloc[-2], 1) if len(s) > 1 else None,
                       neutro, _r(zz.iloc[-1], 2) if len(zz) else None])
    return {"confianca_z": tab(z, ["data", *ser.keys()], 2),
            "confianca_tabela": {"colunas": ["Índice", "Fonte", "Mês", "Valor", "Variação no mês (pontos)", "Linha neutra da fonte", "Desvios da média desde 2013"],
                                 "linhas": linhas}}


def bloco_combustiveis() -> dict:
    """Vendas de combustíveis da ANP: variação de 3 meses contra os mesmos meses do ano anterior, em %."""
    a = _csv(ECO / "anp_vendas.csv")
    if a.empty:
        return {}
    lg = a.pivot_table(index="data", columns="produto", values="valor").sort_index()
    lg.index = pd.to_datetime(lg.index)
    if {"gasolina_c", "etanol_hidratado"} <= set(lg.columns):
        lg["ciclo_otto"] = lg.gasolina_c + lg.etanol_hidratado  # soma simples de volumes (m³), sem equivalência energética
    tri = lg.rolling(3).sum()
    yoy = (tri / tri.shift(12) - 1) * 100  # 3 meses contra os mesmos 3 meses do ano anterior: tira a sazonalidade
    cols = [c for c in ["diesel", "ciclo_otto", "gasolina_c", "etanol_hidratado", "glp", "qav", "oleo_combustivel"] if c in lg.columns]
    y = yoy[cols].loc["2014-01-01":].reset_index(names="data")
    y["data"] = y.data.dt.strftime("%Y-%m-%d")
    m = (lg[cols] / 1e3).loc["2019-01-01":].reset_index(names="data")  # mil m³
    m["data"] = m.data.dt.strftime("%Y-%m-%d")
    return {"combustiveis_yoy": tab(y, ["data", *cols], 1), "combustiveis_mil_m3": tab(m, ["data", *cols], 1)}


def bloco_trabalho() -> dict:
    """Desocupação, subutilização, participação, informalidade, renda e saldo do Caged (mil vagas; o saldo é a variação do estoque)."""
    pn = _csv(ECO / "pnad.csv")
    ser = {"desocupacao": sgs(24369), "rendimento": sgs(24382)}
    for k in ("subutilizacao", "massa_real", "participacao", "informalidade"):
        d = pn[pn.indicador == k] if not pn.empty else pn
        ser[k] = pd.Series(d.valor.values, index=pd.to_datetime(d.data)).sort_index() if len(d) else pd.Series(dtype=float)
    est = sgs(28763)
    saldo = est.diff()
    out = {k: _ds(v.loc["2012-01-01":]) for k, v in ser.items()}
    out["caged_saldo"] = _ds(saldo.loc["2020-02-01":])
    out["caged_mm3"] = _ds(saldo.rolling(3).mean().loc["2020-04-01":])
    out["caged_estoque"] = _ds(est.loc["2020-01-01":])
    return out


# ---------------------------------------------------------------- divulgações
def _fmt(v, k=2):
    return "–" if v is None else f"{v:.{k}f}".replace(".", ",")


def divulgacoes(meta: dict) -> list[dict]:
    """Últimas divulgações com leitura automática por regras fixas (os textos fixos ficam em config/economia_real.json)."""
    out = []
    ipca = sgs(433)
    centro, teto = meta.get("centro", 3.0), meta.get("teto", 4.5)
    if len(ipca) > 24:
        a12 = acumulado(ipca).dropna()
        t, v, v12 = ipca.index[-1], ipca.iloc[-1], a12.iloc[-1]
        saz = fatores_sazonais(ipca, t - pd.DateOffset(months=1))[t.month]
        out.append({"id": "ipca", "nome": "IPCA", "ref": t.strftime("%Y-%m-%d"), "valor": _r(v, 2), "unidade": "% no mês", "doze": _r(v12, 2),
                    "percentil": percentil(a12.loc["2004-01-01":], v12),
                    "interpretacao": f"O IPCA {'subiu' if v >= 0 else 'caiu'} {_fmt(abs(v))}% no mês, {'acima' if v > saz + 0.05 else 'abaixo' if v < saz - 0.05 else 'perto'} da média de {_fmt(saz)}% para o mesmo mês nos últimos 10 anos. Em 12 meses, {_fmt(v12)}%.",
                    "implicacao": f"Em 12 meses, a inflação está {'acima do teto' if v12 > teto else 'acima do centro, dentro do intervalo' if v12 > centro else 'abaixo ou no centro'} da meta ({_fmt(centro, 1)}%, teto de {_fmt(teto, 1)}%). "
                                  f"{'Inflação acima do teto costuma manter o Copom cauteloso para cortar juros.' if v12 > teto else 'Inflação dentro do intervalo dá mais espaço ao Copom, que olha sobretudo as expectativas e os núcleos.'}"})
    nuc = pd.DataFrame({k: acumulado(sgs(c)) for c, k in NUCLEOS.items()}).mean(axis=1, skipna=False).dropna()
    if len(nuc):
        out.append({"id": "nucleos", "nome": "Média dos sete núcleos do IPCA", "ref": nuc.index[-1].strftime("%Y-%m-%d"), "valor": _r(nuc.iloc[-1], 2),
                    "unidade": "% em 12 meses", "doze": _r(nuc.iloc[-1], 2), "percentil": percentil(nuc.loc["2004-01-01":], nuc.iloc[-1]),
                    "interpretacao": f"A média dos núcleos acumula {_fmt(nuc.iloc[-1])}% em 12 meses, contra {_fmt(nuc.iloc[-4])}% três meses antes.",
                    "implicacao": "Núcleos subindo indicam inflação mais persistente, que pede juros altos por mais tempo; núcleos caindo abrem espaço para cortes." })
    for cod, nome, idn in ((7478, "IPCA-15", "ipca15"), (188, "INPC", "inpc"), (189, "IGP-M", "igpm")):
        s = sgs(cod)
        if len(s) > 24:
            a = acumulado(s).dropna()
            out.append({"id": idn, "nome": nome, "ref": s.index[-1].strftime("%Y-%m-%d"), "valor": _r(s.iloc[-1], 2), "unidade": "% no mês",
                        "doze": _r(a.iloc[-1], 2), "percentil": percentil(a.loc["2004-01-01":], a.iloc[-1]),
                        "interpretacao": f"{nome}: {_fmt(s.iloc[-1])}% no mês e {_fmt(a.iloc[-1])}% em 12 meses.", "implicacao": ""})
    y = pib_qq()
    if len(y) > 8:
        out.append({"id": "pib", "nome": "PIB (contra o trimestre anterior, com ajuste sazonal)", "ref": y.index[-1].strftime("%Y-%m-%d"), "valor": _r(y.iloc[-1], 1),
                    "unidade": "% no trimestre", "doze": None, "percentil": percentil(y.loc["2004-01-01":], y.iloc[-1]),
                    "interpretacao": f"O PIB variou {_fmt(y.iloc[-1], 1)}% no trimestre, depois de {_fmt(y.iloc[-2], 1)}% no anterior; a média desde 2004 é {_fmt(y.loc['2004-01-01':].mean(), 1)}%.",
                    "implicacao": "Crescimento acima do potencial por vários trimestres tende a fechar o hiato do produto e pressionar a inflação; abaixo do potencial, o contrário."})
    m = _ind_mensais()
    for k, nome in (("ibc", "IBC-Br"), ("pim", "Produção industrial (PIM)"), ("pmc", "Varejo restrito (PMC)"), ("pms", "Serviços (PMS)")):
        s = m[k].dropna() if k in m else pd.Series(dtype=float)
        if len(s) > 14:
            mm = (s.iloc[-1] / s.iloc[-2] - 1) * 100
            bruta = sgs(24363) if k == "ibc" else pd.Series(dtype=float)   # contra um ano antes, o usual é a série sem ajuste
            base, aviso = (bruta, "") if len(bruta) and bruta.index[-1] == s.index[-1] else (s, ", na série com ajuste sazonal")
            yy = (base / base.shift(12) - 1).dropna() * 100
            out.append({"id": k, "nome": nome, "ref": s.index[-1].strftime("%Y-%m-%d"), "valor": _r(mm, 1), "unidade": "% no mês, com ajuste",
                        "doze": None, "percentil": percentil(yy, yy.iloc[-1]) if len(yy) else None,
                        "interpretacao": f"{nome}: {_fmt(mm, 1)}% no mês e {_fmt(yy.iloc[-1], 1)}% contra o mesmo mês do ano anterior{aviso}.", "implicacao": ""})
    d = sgs(24369)
    if len(d) > 12:
        out.append({"id": "desocupacao", "nome": "Desocupação (PNAD Contínua)", "ref": d.index[-1].strftime("%Y-%m-%d"), "valor": _r(d.iloc[-1], 1),
                    "unidade": "% da força de trabalho", "doze": None, "percentil": percentil(d, d.iloc[-1]),
                    "interpretacao": f"Desocupação de {_fmt(d.iloc[-1], 1)}% no trimestre móvel, contra {_fmt(d.iloc[-13], 1)}% um ano antes (compare sempre com o mesmo trimestre: a série tem sazonalidade).",
                    "implicacao": "Mercado de trabalho apertado tende a pressionar salários e a inflação de serviços, mas a relação não é mecânica (veja o Entenda)."})
    est = sgs(28763)
    if len(est) > 13:
        sal = est.diff()
        out.append({"id": "caged", "nome": "Novo Caged (saldo de empregos formais)", "ref": est.index[-1].strftime("%Y-%m-%d"), "valor": _r(sal.iloc[-1] / 1000, 1),
                    "unidade": "mil vagas no mês", "doze": _r((est.iloc[-1] - est.iloc[-13]) / 1000, 0), "percentil": None,
                    "interpretacao": f"Saldo de {_fmt(sal.iloc[-1] / 1000, 1)} mil vagas no mês (diferença do estoque); {_fmt((est.iloc[-1] - est.iloc[-13]) / 1000, 0)} mil em 12 meses.",
                    "implicacao": ""})
    return out


# ---------------------------------------------------------------- nowcasts para a página
def bloco_nowcasts() -> dict:
    """Previsões do IPCA do mês e do PIB do trimestre, com o erro que cada modelo teria fora da amostra."""
    out = {"modelos_pib": MODELOS_PIB}
    ipca, ipca15, fo = sgs(433), sgs(7478), _focus_mes()
    if len(ipca) > 60:
        av = avaliar_ipca(ipca, ipca15, fo)
        mods = [c for c in ("sazonal", "ponte_ipca15", "focus") if c in av.columns]
        comum = av.dropna(subset=mods)
        out["ipca_avaliacao"] = {"todos": {mo: metricas(av[mo] - av.realizado) for mo in mods},
                                 "comum": {mo: metricas(comum[mo] - comum.realizado) for mo in mods},
                                 "comum_desde": comum.index.min().strftime("%Y-%m-%d") if len(comum) else None}
        h = av.loc["2020-01-01":].reset_index()
        h["data"] = h.data.dt.strftime("%Y-%m-%d")
        out["ipca_historico"] = tab(h, ["data", "realizado", *mods], 2)
    y = pib_qq()
    m = _ind_mensais()
    if len(y) > 40 and not m.empty:
        qq, um, _ = indicadores_trimestrais(m)
        av = avaliar_pib(y, qq, um)
        mods = [c for c in MODELOS_PIB if c in av.columns]
        sem = av[av.index.year != 2020]
        out["pib_avaliacao"] = {"todos": {mo: metricas(av[mo] - av.realizado) for mo in mods},
                                "sem_2020": {mo: metricas(sem[mo] - sem.realizado) for mo in mods},
                                "desde": av.index.min().strftime("%Y-%m-%d")}
        h = av.reset_index()
        h["data"] = h.data.dt.strftime("%Y-%m-%d")
        out["pib_historico"] = tab(h, ["data", "realizado", *mods], 2)
    out["correntes"] = nowcasts_correntes()
    for k in ("ipca", "pib"):
        if k in out["correntes"]:
            out["correntes"][k]["previsoes"] = {a: _r(b, 2) for a, b in out["correntes"][k]["previsoes"].items()}
    g = _csv(NOWCASTS)
    if not g.empty:
        out["guardados"] = tab(g.sort_values("data_calculo").tail(120), ["data_calculo", "alvo", "periodo", "modelo", "previsao"], 2)
    return out


def montar() -> dict:
    cfg = json.loads(CONF.read_text(encoding="utf-8")) if CONF.exists() else {}
    metas = json.loads((RAIZ / "config" / "metas_inflacao.json").read_text(encoding="utf-8"))
    meta = metas.get("paises", {}).get("BR", {"centro": 3.0, "piso": 1.5, "teto": 4.5})
    global _SGS
    _SGS = None
    return {"gerado_com": hoje_brasilia().isoformat(), "divulgacoes": divulgacoes(meta), "inflacao": bloco_inflacao(meta),
            "atividade": bloco_atividade(), "trabalho": bloco_trabalho(), "nowcasts": bloco_nowcasts(),
            "cfg": {k: v for k, v in cfg.items() if not k.startswith("_")}}


if __name__ == "__main__":
    import time as _t
    t0 = _t.time()
    o = montar()
    print(json.dumps({k: (list(v) if isinstance(v, dict) else len(v) if isinstance(v, list) else v) for k, v in o.items() if k != "cfg"}, ensure_ascii=False)[:1500])
    print(json.dumps(o["nowcasts"].get("ipca_avaliacao"), ensure_ascii=False))
    print(json.dumps(o["nowcasts"].get("pib_avaliacao"), ensure_ascii=False))
    print(json.dumps(o["nowcasts"].get("correntes"), ensure_ascii=False))
    print(f"{_t.time() - t0:.1f}s, {len(json.dumps(o)) / 1e3:.0f} kB")
