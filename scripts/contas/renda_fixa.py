"""Renda fixa: estrutura a termo, movimentos da curva, Selic implícita por reunião do Copom, curva real e
inflação implícita (etapa 03).

Tudo é calculado na geração do site a partir de arquivos já coletados; nada aqui grava ou altera dados.

- Curva nominal: taxas de ajuste do DI1 (B3, `dados/b3/ajustes.csv`, desde 2015). Interpolação flat-forward
  em dias úteis (base 252): o log do fator acumulado é linear entre vencimentos, o que equivale a supor CDI
  constante entre dois vencimentos. É a convenção do mercado brasileiro e da B3.
- Nelson-Siegel (1987) e Svensson (1994): ajustados às taxas de ajuste por mínimos quadrados, com os
  parâmetros de decaimento escolhidos numa grade e os betas por regressão linear.
- Selic implícita: CDI constante entre reuniões do Copom (degraus nas datas em que a nova taxa passa a valer),
  estimado por mínimos quadrados para reproduzir as taxas de ajuste; Selic = CDI + diferença Selic − CDI observada.
- Curva real: zero-cupom de Svensson ajustada aos preços (cotação em % do VNA) das NTN-B da ANBIMA, com os fluxos
  de cupom de 6% a.a. Inflação implícita = (1 + nominal zero) / (1 + real zero) − 1 no mesmo prazo.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import hashlib
import json
import math

import numpy as np
import pandas as pd
from scipy.optimize import least_squares

RAIZ = Path(__file__).resolve().parents[2]
from macro_painel import FERIADOS, _curva_acum, completar_ettj, du  # noqa: E402

DADOS = RAIZ / "dados"
CONF_COPOM = RAIZ / "config" / "copom_calendario.json"
CONF = RAIZ / "config" / "renda_fixa.json"

CUPOM_NTNB = 1.06 ** 0.5 - 1          # 6% a.a. pagos em dois cupons semestrais (Tesouro Nacional)
VERTICES = [63, 126, 252, 504, 756, 1260, 1764, 2520]   # 3m, 6m, 1, 2, 3, 5, 7 e 10 anos em dias úteis
ROT_VERT = ["3 meses", "6 meses", "1 ano", "2 anos", "3 anos", "5 anos", "7 anos", "10 anos"]


def r6(x, n=6):
    if x is None:
        return None
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, n) if math.isfinite(x) else None


# ------------------------------------------------------------------ juros compostos (base 252)
def fator(taxa_pct, du_):
    """Fator de capitalização (1 + taxa)^(du/252)."""
    return (1 + np.asarray(taxa_pct, float) / 100) ** (np.asarray(du_, float) / 252)


def taxa_de_lf(lf, du_):
    """Taxa % a.a. (base 252) a partir do log do fator acumulado em `du_` dias úteis."""
    du_ = np.asarray(du_, float)
    return (np.exp(np.asarray(lf, float) * 252 / du_) - 1) * 100


def termo(taxa1, du1, taxa2, du2):
    """Taxa a termo (% a.a.) entre du1 e du2, dadas as taxas spot dos dois prazos."""
    return ((fator(taxa2, du2) / fator(taxa1, du1)) ** (252 / (np.asarray(du2, float) - np.asarray(du1, float))) - 1) * 100


def desconto(taxa_pct, du_):
    return 1 / fator(taxa_pct, du_)


def pu_di1(taxa_pct, du_):
    """PU do DI1: 100.000 descontados pela taxa até o vencimento."""
    return 100000 / fator(taxa_pct, du_)


def dv01_zero(taxa_pct, du_, nominal=100000.0):
    """Variação do preço de um zero-cupom para +1 bp (aproximação pela duration modificada)."""
    t = np.asarray(du_, float) / 252
    p = nominal / fator(taxa_pct, du_)
    return p * t / (1 + np.asarray(taxa_pct, float) / 100) * 0.0001


# ------------------------------------------------------------------ Nelson-Siegel e Svensson
def _cargas(t, tau):
    t = np.maximum(np.asarray(t, float), 1e-6)
    x = t / tau
    f1 = (1 - np.exp(-x)) / x
    return f1, f1 - np.exp(-x)


def ns(t, b0, b1, b2, tau):
    f1, f2 = _cargas(t, tau)
    return b0 + b1 * f1 + b2 * f2


def nss(t, b0, b1, b2, b3, tau1, tau2):
    f1, f2 = _cargas(t, tau1)
    _, g2 = _cargas(t, tau2)
    return b0 + b1 * f1 + b2 * f2 + b3 * g2


GRADE_TAU = np.round(np.geomspace(0.25, 8, 16), 4)


def ajustar_ns(t, y) -> dict | None:
    """Nelson-Siegel: tau na grade, betas por mínimos quadrados lineares. t em anos, y em % a.a."""
    t, y = np.asarray(t, float), np.asarray(y, float)
    if len(t) < 4:
        return None
    melhor = None
    for tau in GRADE_TAU:
        f1, f2 = _cargas(t, tau)
        X = np.column_stack([np.ones_like(t), f1, f2])
        b, *_ = np.linalg.lstsq(X, y, rcond=None)
        sse = float(((X @ b - y) ** 2).sum())
        if melhor is None or sse < melhor["sse"]:
            melhor = {"b0": b[0], "b1": b[1], "b2": b[2], "tau": float(tau), "sse": sse}
    melhor["rmse_bps"] = math.sqrt(melhor["sse"] / len(t)) * 100
    return melhor


def ajustar_nss(t, y) -> dict | None:
    """Svensson: (tau1 < tau2) na grade, betas por mínimos quadrados lineares."""
    t, y = np.asarray(t, float), np.asarray(y, float)
    if len(t) < 6:
        return None
    melhor = None
    for i, tau1 in enumerate(GRADE_TAU):
        f1, f2 = _cargas(t, tau1)
        for tau2 in GRADE_TAU[i + 2:]:
            _, g2 = _cargas(t, tau2)
            X = np.column_stack([np.ones_like(t), f1, f2, g2])
            b, *_ = np.linalg.lstsq(X, y, rcond=None)
            if abs(b).max() > 200:   # combinações quase colineares: descarta
                continue
            sse = float(((X @ b - y) ** 2).sum())
            if melhor is None or sse < melhor["sse"]:
                melhor = {"b0": b[0], "b1": b[1], "b2": b[2], "b3": b[3], "tau1": float(tau1), "tau2": float(tau2), "sse": sse}
    if melhor:
        melhor["rmse_bps"] = math.sqrt(melhor["sse"] / len(t)) * 100
    return melhor


def avaliar_ns(p, t):
    return ns(t, p["b0"], p["b1"], p["b2"], p["tau"])


def avaliar_nss(p, t):
    return nss(t, p["b0"], p["b1"], p["b2"], p["b3"], p["tau1"], p["tau2"])


# ------------------------------------------------------------------ dados
def ler_ajustes(pasta: Path = DADOS) -> pd.DataFrame:
    a = pd.read_csv(pasta / "b3" / "ajustes.csv", dtype={"data": str, "vencimento": str})
    a = a[a.contrato.str.startswith("DI1")].dropna(subset=["taxa_ajuste"])
    return a.sort_values(["data", "vencimento"]).reset_index(drop=True)


def curva_dia(a: pd.DataFrame, d: str) -> pd.DataFrame:
    g = a[a.data == d].copy()
    g["du"] = du(d, g.vencimento.values)
    return g[g.du > 0].sort_values("du").reset_index(drop=True)


def spot_em(g: pd.DataFrame, alvo, extrapola=False) -> np.ndarray:
    alvo = np.asarray(alvo, float)
    dus, tx = g.du.values.astype(float), g.taxa_ajuste.values.astype(float)
    out = taxa_de_lf(_curva_acum(dus, tx, alvo.copy()), alvo)
    if not extrapola:
        out = np.where(alvo > dus[-1], np.nan, out)
    return out


_VERTICES: dict = {}  # (data, taxas do dia) -> taxas nos vértices: três painéis pedem a mesma conta na mesma geração


def vertices_historicos(a: pd.DataFrame) -> pd.DataFrame:
    """Taxa em prazos constantes (dias úteis de VERTICES) em todas as datas, sem extrapolar o último vencimento."""
    linhas = []
    alvo = np.array(VERTICES, float)
    for d, g in a.groupby("data", sort=True):
        k = (d, len(g), g.taxa_ajuste.values.tobytes())
        if k not in _VERTICES:
            g = g.assign(du=du(d, g.vencimento.values)).query("du > 0").sort_values("du")
            _VERTICES[k] = [d, *spot_em(g, alvo)] if len(g) >= 4 else None
        if _VERTICES[k]:
            linhas.append(_VERTICES[k])
    df = pd.DataFrame(linhas, columns=["data", *VERTICES]).set_index("data")
    return df


# ------------------------------------------------------------------ movimentos da curva
JANELAS = [("1 dia", None), ("1 semana", 7), ("1 mês", 30), ("3 meses", 91), ("6 meses", 182), ("12 meses", 365), ("No ano", "ano")]


def referencia(idx: pd.Index, d: str, janela) -> str | None:
    """Data de comparação: pregão anterior, ou o último pregão até d − janela (com folga de 7 dias)."""
    datas = list(idx)
    i = datas.index(d)
    if janela is None:
        return datas[i - 1] if i > 0 else None
    alvo = (pd.Timestamp(d).replace(month=1, day=1) - pd.Timedelta(days=1)) if janela == "ano" else pd.Timestamp(d) - pd.Timedelta(days=janela)
    ant = [x for x in datas[:i] if pd.Timestamp(x) <= alvo]
    if not ant or (alvo - pd.Timestamp(ant[-1])).days > 7:
        return None
    return ant[-1]


def classificar(d_curto: float, d_longo: float, limiar: float) -> tuple[str, str]:
    """Bull/bear steepening/flattening pelo vértice dominante. Variações em bps."""
    if d_curto is None or d_longo is None or not (math.isfinite(d_curto) and math.isfinite(d_longo)):
        return "sem dados", ""
    incl = d_longo - d_curto
    if abs(incl) < limiar:
        if max(abs(d_curto), abs(d_longo)) < limiar:
            return "estável", "a curva quase não mudou"
        return ("alta paralela", "curtos e longos subiram juntos") if (d_curto + d_longo) > 0 else ("queda paralela", "curtos e longos caíram juntos")
    if d_curto < 0 < d_longo:
        return "torção: inclinou", "curtos caíram e longos subiram"
    if d_longo < 0 < d_curto:
        return "torção: achatou", "curtos subiram e longos caíram"
    dominante = d_curto if abs(d_curto) >= abs(d_longo) else d_longo
    lado = "bull" if dominante < 0 else "bear"
    forma = "steepening" if incl > 0 else "flattening"
    expl = {("bull", "steepening"): "inclinou com queda puxada pelos prazos curtos",
            ("bear", "steepening"): "inclinou com alta puxada pelos prazos longos",
            ("bull", "flattening"): "achatou com queda puxada pelos prazos longos",
            ("bear", "flattening"): "achatou com alta puxada pelos prazos curtos"}[(lado, forma)]
    return f"{lado} {forma}", expl


def uma_por_semana(serie: pd.Series) -> pd.Series:
    """Última observação de cada semana: onde a série é semanal no passado e diária no último ano, o percentil ficaria torto."""
    s = serie.dropna()
    return s[~pd.to_datetime(s.index).to_period("W-FRI").duplicated(keep="last")]


def percentil(serie: pd.Series, valor: float, anos=10) -> float | None:
    s = serie.dropna()
    if not len(s) or valor is None or not math.isfinite(valor):
        return None
    ini = (pd.Timestamp(s.index[-1]) - pd.DateOffset(years=anos)).strftime("%Y-%m-%d")
    s = s[s.index >= ini]
    if len(s) < 60:
        return None
    return float(((s < valor).sum() + 0.5 * (s == valor).sum()) / len(s) * 100)


def zscore(serie: pd.Series, valor: float, anos=10) -> float | None:
    s = serie.dropna()
    ini = (pd.Timestamp(s.index[-1]) - pd.DateOffset(years=anos)).strftime("%Y-%m-%d")
    s = s[s.index >= ini]
    if len(s) < 60 or not s.std():
        return None
    return float((valor - s.mean()) / s.std())


def movimentos(V: pd.DataFrame, conf: dict) -> dict:
    """Variação da curva de DI por janela e vértice (bps) e o regime de cada uma: alta ou queda paralela, inclinação ou achatamento."""
    d = V.index[-1]
    lim = conf["regras"]["limiar_regime_bps"]
    calor = []
    for nome, jan in JANELAS:
        ref = referencia(V.index, d, jan)
        linha = {"janela": nome, "ref": ref}
        linha["bps"] = [r6((V.loc[d, v] - V.loc[ref, v]) * 100, 1) if ref else None for v in VERTICES]
        c, l = (linha["bps"][2], linha["bps"][7]) if ref else (None, None)
        if ref and l is None:  # sem 10 anos naquela data: usa 5 anos
            l = linha["bps"][5]
        linha["regime"], linha["regime_txt"] = classificar(c, l, lim)
        calor.append(linha)
    # inclinações e borboleta (bps)
    par = {1: 252, 2: 504, 3: 756, 5: 1260, 10: 2520}
    defs = [("1 ano – 2 anos", [(2, 1), (1, -1)]), ("2 – 5 anos", [(5, 1), (2, -1)]), ("5 – 10 anos", [(10, 1), (5, -1)]),
            ("1 – 10 anos", [(10, 1), (1, -1)]), ("Borboleta 2-5-10", [(5, 2), (2, -1), (10, -1)])]
    ref_m = referencia(V.index, d, 30)
    incl = []
    for nome, pesos in defs:
        s = sum(V[par[a]] * p for a, p in pesos) * 100
        hoje = float(s.loc[d]) if math.isfinite(s.loc[d]) else None
        if hoje is None:
            continue
        incl.append({"nome": nome, "bps": r6(hoje, 1), "var_mes": r6(hoje - s.loc[ref_m], 1) if ref_m and math.isfinite(s.loc[ref_m]) else None,
                     "percentil": r6(percentil(s, hoje), 1), "z": r6(zscore(s, hoje), 2),
                     "serie": [[x, r6(v, 1)] for x, v in s.dropna().iloc[::-5][::-1].items()]})
    return {"data": d, "vertices": ROT_VERT, "calor": calor, "inclinacoes": incl}


def niveis(V: pd.DataFrame) -> list[dict]:
    d = V.index[-1]
    out = []
    for v, rot in zip(VERTICES, ROT_VERT):
        x = V.loc[d, v]
        if not math.isfinite(x):
            continue
        out.append({"vertice": rot, "taxa": r6(x, 3), "percentil": r6(percentil(V[v], x), 1), "z": r6(zscore(V[v], x), 2),
                    "min10": r6(V[v].iloc[-2520:].min(), 2), "max10": r6(V[v].iloc[-2520:].max(), 2)})
    return out


def volatilidade(V: pd.DataFrame) -> list[dict]:
    """Desvio-padrão anualizado das variações diárias (bps), em 3 e 12 meses, e o percentil da de 3 meses."""
    dv = V.diff() * 100
    out = []
    for v, rot in zip(VERTICES, ROT_VERT):
        x = dv[v].dropna()
        if len(x) < 300:
            continue
        r63 = x.rolling(63).std() * math.sqrt(252)
        atual = float(r63.iloc[-1])
        out.append({"vertice": rot, "vol_3m": r6(atual, 1), "vol_12m": r6(x.iloc[-252:].std() * math.sqrt(252), 1),
                    "percentil_3m": r6(percentil(r63, atual), 1)})
    return out


def pca(V: pd.DataFrame, obs=756) -> dict:
    """Componentes principais das variações diárias (bps) dos vértices de 6 meses a 10 anos, últimos ~3 anos."""
    cols = [126, 252, 504, 756, 1260, 2520]
    X = (V[cols].diff() * 100).dropna().iloc[-obs:]
    if len(X) < 250:
        return {}
    C = np.cov(X.values, rowvar=False)
    val, vec = np.linalg.eigh(C)
    ordem = np.argsort(val)[::-1]
    val, vec = val[ordem], vec[:, ordem]
    # sinais: nível com cargas positivas; inclinação sobe no longo; curvatura positiva no meio
    if vec[:, 0].sum() < 0:
        vec[:, 0] *= -1
    if vec[-1, 1] - vec[0, 1] < 0:
        vec[:, 1] *= -1
    if vec[2:4, 2].mean() < 0:
        vec[:, 2] *= -1
    nomes = ["Nível", "Inclinação", "Curvatura"]
    d = V.index[-1]
    ref = referencia(V.index, d, 30)
    mov = (V.loc[d, cols] - V.loc[ref, cols]).values * 100 if ref else None
    comps = []
    for k in range(3):
        c = {"nome": nomes[k], "variancia_pct": r6(val[k] / val.sum() * 100, 1), "cargas": [r6(x, 4) for x in vec[:, k]]}
        if mov is not None and np.isfinite(mov).all():
            c["mes_bps"] = r6(float(mov @ vec[:, k]), 1)   # projeção do movimento do mês no componente
        comps.append(c)
    explicado = None
    if mov is not None and np.isfinite(mov).all():
        recon = sum(float(mov @ vec[:, k]) * vec[:, k] for k in range(3))
        explicado = r6(1 - ((mov - recon) ** 2).sum() / max((mov ** 2).sum(), 1e-9), 3) * 100
    return {"vertices": ["6 meses", "1 ano", "2 anos", "3 anos", "5 anos", "10 anos"], "obs": len(X), "inicio": X.index[0], "fim": X.index[-1],
            "componentes": comps, "mes_ref": ref, "mes_explicado_pct": r6(explicado, 1)}


# ------------------------------------------------------------------ curva do dia: ajuste, último negócio, liquidez, NS/NSS
def curva_nominal(a: pd.DataFrame, V: pd.DataFrame, conf: dict, pasta: Path = DADOS) -> dict:
    """Curva de DI do dia: ajuste, último negócio, liquidez, PU, DV01 e o ajuste de Nelson-Siegel e Svensson, com o erro em bps."""
    d = a.data.max()
    g = curva_dia(a, d)
    rg = conf["regras"]
    rd, vol_data = pd.DataFrame(), None
    arq = pasta / "di1" / "resumo_diario.csv"
    if arq.exists():
        rd = pd.read_csv(arq, dtype={"data": str})
        rd = rd[rd.data <= d]
        vol_data = rd.data.max() if len(rd) else None  # o resumo do pregão pode chegar um dia depois do ajuste: usa o mais recente e informa a data
        rd = rd[rd.data == vol_data][["contrato", "contratos", "vwap"]] if vol_data else pd.DataFrame()
    g = g.merge(rd, on="contrato", how="left") if len(rd) else g.assign(contratos=np.nan, vwap=np.nan)
    linhas = []
    for r in g.itertuples():
        baixa = (pd.notna(r.contratos_abertos) and r.contratos_abertos < rg["liquidez_oi_min"]) or (pd.notna(r.negocios) and r.negocios < rg["liquidez_negocios_min"]) or pd.isna(r.negocios)
        linhas.append({"contrato": r.contrato, "vencimento": r.vencimento, "du": int(r.du), "ajuste": r6(r.taxa_ajuste, 3), "ultimo": r6(r.ultimo, 3),
                       "dif_bps": r6((r.ultimo - r.taxa_ajuste) * 100, 1) if pd.notna(r.ultimo) else None,
                       "negocios": int(r.negocios) if pd.notna(r.negocios) else None, "contratos": int(r.contratos) if pd.notna(r.contratos) else None,
                       "abertos": int(r.contratos_abertos) if pd.notna(r.contratos_abertos) else None,
                       "pu": r6(r.pu_ajuste, 2), "dv01": r6(dv01_zero(r.taxa_ajuste, r.du), 2), "baixa_liquidez": bool(baixa)})
    t = g.du.values / 252
    y = g.taxa_ajuste.values.astype(float)
    pns, pnss = ajustar_ns(t, y), ajustar_nss(t, y)
    for l, tt in zip(linhas, t):
        if pnss:
            l["nss"] = r6(avaliar_nss(pnss, tt), 3)
            l["resid_bps"] = r6((l["ajuste"] - l["nss"]) * 100, 1)
    # grade para gráficos e ferramentas (spot flat-forward a cada 21 du)
    grade = np.arange(21, int(g.du.max()) + 1, 21)
    sp = spot_em(g, grade)
    gr = {"du": grade.tolist(), "spot": [r6(x, 4) for x in sp],
          "ns": [r6(avaliar_ns(pns, x / 252), 4) for x in grade] if pns else [], "nss": [r6(avaliar_nss(pnss, x / 252), 4) for x in grade] if pnss else []}
    # vértices constantes: spot, termo até o vértice seguinte, fator de desconto, NS e NSS
    vert = []
    vals = spot_em(g, np.array(VERTICES, float))
    for i, (v, rot) in enumerate(zip(VERTICES, ROT_VERT)):
        if not math.isfinite(vals[i]):
            continue
        fw = termo(vals[i], v, vals[i + 1], VERTICES[i + 1]) if i + 1 < len(VERTICES) and math.isfinite(vals[i + 1]) else None
        vert.append({"vertice": rot, "du": v, "spot": r6(vals[i], 3), "termo_ate_prox": r6(fw, 3), "prox": ROT_VERT[i + 1] if fw is not None else None,
                     "desconto": r6(desconto(vals[i], v), 6), "ns": r6(avaliar_ns(pns, v / 252), 3) if pns else None,
                     "nss": r6(avaliar_nss(pnss, v / 252), 3) if pnss else None})
    # comparação entre pregões (curvas de datas anteriores)
    comp = []
    for nome, jan in [("Pregão anterior", None), ("1 semana", 7), ("1 mês", 30), ("3 meses", 91), ("12 meses", 365)]:
        ref = referencia(V.index, d, jan)
        if not ref:
            continue
        h = curva_dia(a, ref)
        comp.append({"nome": nome, "data": ref, "du": h.du.astype(int).tolist(), "taxa": [r6(x, 3) for x in h.taxa_ajuste]})
    limpa = lambda p: {k: r6(v, 6) for k, v in p.items() if k != "sse"} if p else None  # noqa: E731
    return {"data": d, "contratos": linhas, "grade": gr, "vertices": vert, "ns": limpa(pns), "nss": limpa(pnss), "comparacao": comp,
            "volume_data": vol_data, "regras": {"oi_min": rg["liquidez_oi_min"], "negocios_min": rg["liquidez_negocios_min"]}}


# ------------------------------------------------------------------ Selic implícita por reunião do Copom
def reunioes_copom(pasta: Path = DADOS) -> list[str]:
    passadas = []
    arq = pasta / "macro" / "copom.csv"
    if arq.exists():
        c = pd.read_csv(arq, dtype={"data": str})
        passadas = c.data.dropna().tolist()
    futuras = json.loads(CONF_COPOM.read_text(encoding="utf-8"))["reunioes"] if CONF_COPOM.exists() else []
    return sorted(set(passadas) | set(futuras))


def proximo_du(d: str) -> str:
    return str(np.busday_offset(np.datetime64(d), 1, roll="forward", holidays=FERIADOS))


def rotulos_reunioes(reunioes: list[str]) -> dict[str, str]:
    """R1/2027 ... R8/2027: ordem da reunião no ano, como no Focus."""
    out, cont = {}, {}
    for r in sorted(reunioes):
        a = r[:4]
        cont[a] = cont.get(a, 0) + 1
        out[r] = f"R{cont[a]}/{a}"
    return out


def selic_implicita_dia(g: pd.DataFrame, d: str, reunioes: list[str], cdi: float, spread: float, suav: float = 0.0) -> dict | None:
    """CDI constante entre reuniões, ajustado às taxas de ajuste do DI1 com vencimento até o fim do último
    período coberto pelo calendário conhecido. cdi e spread em % a.a.; spread = Selic meta − CDI."""
    futuras = [r for r in reunioes if r >= d]
    if not futuras or cdi is None:
        return None
    vigencias = [proximo_du(r) for r in futuras]
    limite = (pd.Timestamp(futuras[-1]) + pd.DateOffset(days=62)).strftime("%Y-%m-%d")
    h = g[(g.vencimento <= limite)].copy()
    if len(h) < 3:
        return None
    # dias úteis de cada contrato dentro de cada período [início_j, início_{j+1})
    bordas = [d, *vigencias]
    n = np.zeros((len(h), len(bordas)))
    for i, venc in enumerate(h.vencimento.values):
        for j, ini in enumerate(bordas):
            fim = bordas[j + 1] if j + 1 < len(bordas) else venc
            fim = min(fim, venc)
            if fim > ini:
                n[i, j] = du(ini, fim)
    alvo = h.du.values * np.log(1 + h.taxa_ajuste.values / 100) / 252
    x0 = math.log(1 + cdi / 100) / 252
    b = alvo - n[:, 0] * x0
    A = n[:, 1:]
    usa = A.sum(axis=0) > 0
    if not usa.any():
        return None
    # peso pela liquidez: raiz dos contratos em aberto (entre 0,3 e 3); sem essa informação, peso 1
    oi = h.contratos_abertos.values.astype(float) if "contratos_abertos" in h else np.full(len(h), np.nan)
    w = np.where(np.isfinite(oi), np.clip(np.sqrt(np.maximum(oi, 1) / 1e6), 0.3, 3), 1.0)
    sol = np.full(A.shape[1], np.nan)
    Aw, bw = A[:, usa] * w[:, None], b * w
    k = int(usa.sum())
    if suav > 0 and k > 1:  # suavização leve: penaliza a diferença entre períodos vizinhos (a 1ª contra o CDI de hoje)
        P = np.zeros((k, k))
        P[0, 0] = suav
        for j in range(1, k):
            P[j, j], P[j, j - 1] = suav, -suav
        Aw = np.vstack([Aw, P])
        bw = np.concatenate([bw, [suav * x0] + [0.0] * (k - 1)])
    sol[usa], *_ = np.linalg.lstsq(Aw, bw, rcond=None)
    resid = (A[:, usa] @ sol[usa] - b) / h.du.values * 252 * 100 * 100
    cdi_j = (np.exp(sol * 252) - 1) * 100
    rot = rotulos_reunioes(reunioes)
    linhas, ant = [], cdi + spread
    for r, v, c in zip(futuras, vigencias, cdi_j):
        if not math.isfinite(c):
            break
        sel = c + spread
        linhas.append({"reuniao": rot[r], "data": r, "vigencia": v, "anos": r6(du(d, v) / 252, 3), "cdi": r6(c, 3), "selic": r6(sel, 3),
                       "var_bps": r6((sel - ant) * 100, 1)})
        ant = sel
    return {"data": d, "cdi": r6(cdi, 3), "selic": r6(cdi + spread, 3), "spread": r6(spread, 3), "reunioes": linhas,
            "contratos": h.contrato.tolist(), "erro_max_bps": r6(float(np.abs(resid).max()), 2)}


def fim_de_ano(g: pd.DataFrame, d: str, anos: list[int], spread: float) -> list[dict]:
    """Taxa a termo de dezembro (entre os vencimentos que cercam 1º de dezembro e 1º de janeiro) + spread."""
    out = []
    for ano in anos:
        a1, a2 = f"{ano}-12-01", f"{ano + 1}-01-01"
        ini = g[g.vencimento <= a1]
        fim = g[g.vencimento >= a2]
        if ini.empty or fim.empty:
            continue
        r1, r2 = ini.iloc[-1], fim.iloc[0]
        if r2.du - r1.du > 70:
            continue
        fw = float(termo(r1.taxa_ajuste, r1.du, r2.taxa_ajuste, r2.du))
        out.append({"ano": ano, "de": r1.contrato, "ate": r2.contrato, "cdi": r6(fw, 3), "selic": r6(fw + spread, 3)})
    return out


def serie_sgs(pasta: Path, cod: int) -> pd.Series:
    s = pd.read_csv(pasta / "macro" / "bcb_sgs.csv", dtype={"data": str})
    s = s[s.codigo == cod].sort_values("data")
    return pd.Series(s.valor.values.astype(float), index=s.data.values)


def asof(s: pd.Series, d: str, max_dias=10):
    x = s[s.index <= d]
    if x.empty or (pd.Timestamp(d) - pd.Timestamp(x.index[-1])).days > max_dias:
        return None
    return float(x.iloc[-1])


def selic_implicita(a: pd.DataFrame, pasta: Path = DADOS, conf: dict | None = None) -> dict:
    """Selic que a curva de DI embute em cada reunião do Copom (mínimos quadrados, com e sem suavização), contra o Focus, e as revisões por semana."""
    reun = reunioes_copom(pasta)
    cdi_s, selic_s = serie_sgs(pasta, 4389), serie_sgs(pasta, 432)
    focus = pd.read_csv(pasta / "macro" / "focus_selic_reunioes.csv", dtype={"data": str}) if (pasta / "macro" / "focus_selic_reunioes.csv").exists() else pd.DataFrame()
    fa = pd.read_csv(pasta / "macro" / "focus_anuais.csv", dtype={"data": str, "ano": str}) if (pasta / "macro" / "focus_anuais.csv").exists() else pd.DataFrame()

    suav = conf["regras"].get("suavizacao_selic", 0) if conf else 0

    def no_dia(d, bruta=False):
        """Selic implícita na curva de um dia; com bruta, traz também a conta sem suavização."""
        cdi, sel = asof(cdi_s, d), asof(selic_s, d, 40)
        if cdi is None or sel is None:
            return None
        # o CDI chega um dia depois: a diferença usa a meta do dia dele, e o CDI de hoje sai da meta de hoje
        dif = asof(selic_s, cdi_s[cdi_s.index <= d].index[-1], 40) - cdi
        cdi = sel - dif
        g = curva_dia(a, d)
        r = selic_implicita_dia(g, d, reun, cdi, dif, suav)
        if r and bruta:  # mesma conta sem a suavização, para comparação
            b = selic_implicita_dia(g, d, reun, cdi, dif, 0.0)
            por = {x["reuniao"]: x for x in (b or {}).get("reunioes", [])}
            for x in r["reunioes"]:
                x["selic_sem_suav"] = por.get(x["reuniao"], {}).get("selic")
            r["erro_max_bps_sem_suav"] = (b or {}).get("erro_max_bps")
        return r

    d = a.data.max()
    hoje = no_dia(d, bruta=True)
    if not hoje:
        return {}
    # Focus por reunião (última pesquisa até a data)
    if len(focus):
        f = focus[focus.data <= d]
        f = f[f.data == f.data.max()]
        fm = dict(zip(f.reuniao, f.mediana))
        for r in hoje["reunioes"]:
            r["focus"] = r6(fm.get(r["reuniao"]), 3)
        hoje["focus_data"] = f.data.max() if len(f) else None
    anos = [int(d[:4]) + k for k in range(1, 4)]
    fa_ = fa[(fa.indicador == "Selic") & (fa.data <= d)] if len(fa) else fa
    fa_ = fa_[fa_.data == fa_.data.max()] if len(fa_) else fa_
    fmed = {int(x): v for x, v in zip(fa_.ano, fa_.mediana)} if len(fa_) else {}
    hoje["fim_de_ano"] = [{**x, "focus": r6(fmed.get(x["ano"]), 3)} for x in fim_de_ano(curva_dia(a, d), d, anos, hoje["spread"])]
    # revisões: uma data por semana nas últimas 52 semanas
    datas = pd.Series(sorted(a.data.unique()))
    datas = datas[datas >= (pd.Timestamp(d) - pd.DateOffset(weeks=52)).strftime("%Y-%m-%d")]
    semanais = datas.groupby(pd.to_datetime(datas).dt.to_period("W-FRI")).max().tolist()
    alvo = hoje["reunioes"][-1]["reuniao"] if hoje["reunioes"] else None
    alvo_data = hoje["reunioes"][-1]["data"] if hoje["reunioes"] else None
    rev = []
    for x in semanais:
        r = no_dia(x)
        if not r or not r["reunioes"]:
            continue
        por = {y["reuniao"]: y for y in r["reunioes"]}
        prox = r["reunioes"][0]
        fx = None
        if len(focus) and alvo:
            ff = focus[(focus.data <= x) & (focus.reuniao == alvo)]
            fx = ff.mediana.iloc[-1] if len(ff) else None
        rev.append({"data": x, "alvo": r6(por[alvo]["selic"], 3) if alvo in por else None, "focus_alvo": r6(fx, 3),
                    "prox_reuniao": prox["reuniao"], "prox_var_bps": prox["var_bps"]})
    hoje["revisoes"] = {"alvo": alvo, "alvo_data": alvo_data, "linhas": rev}
    hoje["suavizacao"] = suav
    hoje["calendario_fonte"] = json.loads(CONF_COPOM.read_text(encoding="utf-8")).get("fonte") if CONF_COPOM.exists() else None
    return hoje


# ------------------------------------------------------------------ curva real (NTN-B) e inflação implícita
def fluxos_ntnb(d: str, venc: str) -> tuple[np.ndarray, np.ndarray]:
    """Dias úteis até cada pagamento (cupons semestrais no dia 15 e principal) e o fluxo em % do VNA."""
    v = pd.Timestamp(venc)
    datas = [v]
    while True:
        p = datas[-1] - pd.DateOffset(months=6)
        if p.strftime("%Y-%m-%d") <= d:
            break
        datas.append(p)
    datas = sorted(datas)
    t = du(d, [x.strftime("%Y-%m-%d") for x in datas]).astype(float)
    cf = np.full(len(datas), CUPOM_NTNB)
    cf[-1] += 1
    return t, cf


def cotacao(taxa_pct, t_du, cf):
    """Preço em % do VNA descontado a uma única taxa (taxa interna)."""
    return float((cf / (1 + taxa_pct / 100) ** (t_du / 252)).sum())


def tir(preco, t_du, cf, chute=6.0):
    """Taxa interna de retorno (% a.a., base 252) que leva os fluxos ao preço, pelo método de Newton."""
    x = chute
    for _ in range(50):
        f = cotacao(x, t_du, cf) - preco
        h = 1e-4
        dfdx = (cotacao(x + h, t_du, cf) - cotacao(x - h, t_du, cf)) / (2 * h)
        if dfdx == 0:
            break
        x -= f / dfdx
        if abs(f) < 1e-12:
            break
    return x


def duration_mod(taxa_pct, t_du, cf):
    t = t_du / 252
    pv = cf / (1 + taxa_pct / 100) ** t
    mac = float((t * pv).sum() / pv.sum())
    conv = float((t * (t + 1) * pv).sum() / pv.sum() / (1 + taxa_pct / 100) ** 2)
    return mac, mac / (1 + taxa_pct / 100), conv


def ajustar_real(bonds: list[dict], inicio=None) -> dict | None:
    """Svensson zero-cupom real ajustado aos preços das NTN-B (erros ponderados pela duration, ~ erro de taxa)."""
    if len(bonds) < 6:
        return None
    ys = np.array([b["taxa"] for b in bonds])
    T = np.concatenate([b["t"] for b in bonds]) / 252
    CF = np.concatenate([b["cf"] for b in bonds])
    idx = np.concatenate([np.full(len(b["t"]), i) for i, b in enumerate(bonds)])
    preco = np.array([b["preco"] for b in bonds])
    peso = 100 / preco / np.maximum([b["dmod"] for b in bonds], 0.25)
    x0 = inicio if inicio is not None else np.array([ys[-1], ys[0] - ys[-1], 0.0, 0.0, 1.5, 8.0])

    def res(p):
        z = nss(T, *p)
        pm = np.bincount(idx, CF / (1 + z / 100) ** T, minlength=len(bonds))
        return (pm - preco) * peso   # ≈ erro em % a.a.

    lo = [-10, -30, -60, -60, 0.1, 0.5]
    hi = [30, 30, 60, 60, 10, 30]
    x0 = np.clip(x0, np.array(lo) + 1e-6, np.array(hi) - 1e-6)
    r = least_squares(res, x0, bounds=(lo, hi), x_scale=[1, 1, 1, 1, 1, 3], max_nfev=400)
    p = dict(zip(["b0", "b1", "b2", "b3", "tau1", "tau2"], r.x))
    p["rmse_bps"] = float(np.sqrt((r.fun ** 2).mean()) * 100)
    p["_x"] = r.x
    return p


def ntnb_dia(t: pd.DataFrame, d: str) -> list[dict]:
    """NTN-Bs do dia com fluxos, cotação, duration e convexidade; as que vencem em menos de 3 meses ficam fora."""
    x = t[t.data == d]
    out = []
    for r in x.itertuples():
        tt, cf = fluxos_ntnb(d, r.vencimento)
        if tt[-1] < 63:   # menos de 3 meses: preço domina a inflação do mês, fica fora
            continue
        preco = cotacao(r.tx_indicativa, tt, cf)
        mac, dmod, conv = duration_mod(r.tx_indicativa, tt, cf)
        out.append({"vencimento": r.vencimento, "taxa": float(r.tx_indicativa), "t": tt, "cf": cf, "preco": preco, "du": int(tt[-1]),
                    "mac": mac, "dmod": dmod, "conv": conv, "pu": r.pu})
    return sorted(out, key=lambda b: b["du"])


def taxa_modelo(b, p) -> float:
    z = nss(b["t"] / 252, p["b0"], p["b1"], p["b2"], p["b3"], p["tau1"], p["tau2"])
    pm = float((b["cf"] / (1 + z / 100) ** (b["t"] / 252)).sum())
    return tir(pm, b["t"], b["cf"], b["taxa"])


ANOS_REAL = [1, 2, 3, 5, 10, 20]


PARAM_NSS = ["b0", "b1", "b2", "b3", "tau1", "tau2"]


def _chave_dia(g: pd.DataFrame) -> str:
    """Muda se a ANBIMA corrigir uma taxa ou incluir um título daquele dia: aí a curva é ajustada de novo."""
    return hashlib.sha256(repr(sorted(zip(g.vencimento, g.tx_indicativa))).encode()).hexdigest()[:12]


def curvas_guardadas(pasta: Path = DADOS) -> dict:
    """Curvas de NTN-B já ajustadas (dados/anbima/curva_real_ajustes.csv), por data. Gravadas na coleta (rotina.py)."""
    arq = pasta / "anbima" / "curva_real_ajustes.csv"
    if not arq.exists():
        return {}
    return {r["data"]: r for r in pd.read_csv(arq, dtype={"data": str, "chave": str}, float_precision="round_trip").to_dict("records")}


def guardar_curvas(pasta: Path = DADOS) -> int:
    """Ajusta as datas que faltam e grava; a geração da página só lê. Devolve quantas curvas novas entraram."""
    novas: list[dict] = []
    curva_real(ler_ajustes(pasta), pasta, novas=novas)
    if novas:
        tudo = {**curvas_guardadas(pasta), **{r["data"]: r for r in novas}}
        pd.DataFrame([tudo[d] for d in sorted(tudo)])[["data", "chave", "rmse_bps", *PARAM_NSS]].to_csv(
            pasta / "anbima" / "curva_real_ajustes.csv", index=False)
    return len(novas)


def curva_real(a: pd.DataFrame, pasta: Path = DADOS, desde="2015-01-01", novas: list | None = None) -> dict:
    """Curva real zero-cupom (Svensson) ajustada aos preços das NTN-Bs: histórico semanal, diário no último ano, resíduo de cada título e
    termos. Usa as curvas guardadas; as que ajustar entram em novas."""
    tp = pasta / "anbima" / "titulos_publicos.csv"
    if not tp.exists():
        return {}
    t = pd.read_csv(tp, dtype={"data": str, "vencimento": str}, usecols=["data", "titulo", "vencimento", "tx_indicativa", "pu"])
    t = t[(t.titulo == "NTN-B") & (t.data >= desde)].dropna(subset=["tx_indicativa"])
    datas = sorted(set(t.data) & set(a.data))
    if not datas:
        return {}
    d = datas[-1]
    um_ano = (pd.Timestamp(d) - pd.DateOffset(years=1)).strftime("%Y-%m-%d")
    # histórico: diário no último ano, uma data por semana antes
    s = pd.Series(datas)
    antigas = s[s < um_ano]
    semanais = antigas.groupby(pd.to_datetime(antigas).dt.to_period("W-FRI")).max().tolist()
    escolhidas = semanais + [x for x in datas if x >= um_ano]
    hist, resid = [], {}
    inicio, ult = None, None
    por_data_a = {k: v for k, v in a[a.data.isin(escolhidas)].groupby("data")}
    por_data_t = {k: v for k, v in t[t.data.isin(escolhidas)].groupby("data")}
    guardadas = curvas_guardadas(pasta)
    for x in escolhidas:
        k, g = _chave_dia(por_data_t[x]), guardadas.get(x)
        bonds = ntnb_dia(por_data_t[x], x) if x >= um_ano or not g or g["chave"] != k else None
        if g and g["chave"] == k:
            p = {c: g[c] for c in ("rmse_bps", *PARAM_NSS)}
            p["_x"] = np.array([g[c] for c in PARAM_NSS])
        else:
            p = ajustar_real(bonds, inicio)
            if inicio is not None and (x == d or x[8:] <= "07"):  # recomeça do zero na 1ª semana do mês e na última data
                p2 = ajustar_real(bonds, None)
                if p2 and (not p or p2["rmse_bps"] < p["rmse_bps"]):
                    p = p2
            if p and novas is not None:
                novas.append({"data": x, "chave": k, "rmse_bps": p["rmse_bps"], **dict(zip(PARAM_NSS, p["_x"]))})
        if not p or p["rmse_bps"] > 60:
            inicio = None
            continue
        inicio = p["_x"]
        g = curva_dia(por_data_a[x], x)
        lin = {"data": x, "rmse_bps": r6(p["rmse_bps"], 1)}
        prazos = du(x, por_data_t[x].vencimento.values)
        prazos = prazos[prazos >= 63]  # o mesmo corte de ntnb_dia
        tmin, tmax = prazos.min(), prazos.max()
        for ano in ANOS_REAL:
            alvo = ano * 252
            if not (tmin * 0.8 <= alvo <= tmax):
                continue
            rz = float(nss(ano, p["b0"], p["b1"], p["b2"], p["b3"], p["tau1"], p["tau2"]))
            lin[f"real{ano}"] = r6(rz, 4)
            if len(g) >= 4 and alvo <= g.du.max():
                nz = float(spot_em(g, [alvo])[0])
                lin[f"nom{ano}"] = r6(nz, 4)
                lin[f"be{ano}"] = r6(((1 + nz / 100) / (1 + rz / 100) - 1) * 100, 4)
        hist.append(lin)
        if x >= um_ano:
            for b in bonds:
                resid.setdefault(b["vencimento"], []).append((b["taxa"] - taxa_modelo(b, p)) * 100)
        if x == d:
            ult = (bonds, p, g)
    if not ult:
        return {}
    bonds, p, g = ult
    H = pd.DataFrame(hist).set_index("data")
    titulos = []
    for b in bonds:
        tm = taxa_modelo(b, p)
        rs = resid.get(b["vencimento"], [])
        atual = (b["taxa"] - tm) * 100
        pc = float((np.array(rs) < atual).mean() * 100) if len(rs) >= 60 else None
        titulos.append({"vencimento": b["vencimento"], "du": b["du"], "taxa": r6(b["taxa"], 4), "modelo": r6(tm, 4), "resid_bps": r6(atual, 1),
                        "resid_media_bps": r6(np.mean(rs), 1) if rs else None, "resid_percentil": r6(pc, 1),
                        "duration": r6(b["mac"], 3), "duration_mod": r6(b["dmod"], 3), "convexidade": r6(b["conv"], 2),
                        "pu": r6(b["pu"], 2), "cotacao": r6(b["preco"] * 100, 4)})
    grade = np.arange(max(63, bonds[0]["du"]), bonds[-1]["du"] + 1, 21)
    zr = nss(grade / 252, p["b0"], p["b1"], p["b2"], p["b3"], p["tau1"], p["tau2"])
    nz = spot_em(g, grade)
    vert = []
    for ano in ANOS_REAL:
        k = f"real{ano}"
        if k not in H.columns or not math.isfinite(H[k].iloc[-1] if pd.notna(H[k].iloc[-1]) else float("nan")):
            continue
        v = float(H[k].iloc[-1])
        linha = {"anos": ano, "real": r6(v, 3), "inicio": H[k].first_valid_index(), "percentil": r6(percentil(uma_por_semana(H[k]), v), 1)}
        if f"be{ano}" in H.columns and pd.notna(H[f"be{ano}"].iloc[-1]):
            b = float(H[f"be{ano}"].iloc[-1])
            linha.update({"nominal": r6(H[f"nom{ano}"].iloc[-1], 3), "implicita": r6(b, 3), "percentil_impl": r6(percentil(uma_por_semana(H[f"be{ano}"]), b), 1)})
        vert.append(linha)
    # termos reais
    termos = []
    for a1, a2 in [(2, 5), (5, 10), (10, 20)]:
        if f"real{a1}" in H.columns and f"real{a2}" in H.columns and pd.notna(H[f"real{a1}"].iloc[-1]) and pd.notna(H[f"real{a2}"].iloc[-1]):
            termos.append({"de": a1, "ate": a2, "taxa": r6(termo(H[f"real{a1}"].iloc[-1], a1 * 252, H[f"real{a2}"].iloc[-1], a2 * 252), 3)})
    serie = lambda k: [[i, r6(v, 3)] for i, v in H[k].dropna().items()] if k in H.columns else []  # noqa: E731
    return {"data": d, "titulos": titulos, "parametros": {k: r6(v, 6) for k, v in p.items() if k != "_x"}, "vertices": vert, "termos": termos,
            "grade": {"du": grade.tolist(), "real": [r6(x, 4) for x in zr], "nominal": [r6(x, 4) for x in nz]},
            "historico": {k: serie(k) for k in ("real2", "real5", "real10", "be2", "be5", "be10")}}


def inflacao_focus(pasta: Path, d: str, anos_horiz=(1, 2, 3, 5, 10)) -> dict:
    """IPCA esperado pelo Focus no mesmo prazo: 12 meses à frente para o 1º ano e medianas anuais depois,
    proporcionais aos dias de cada ano. Depois do último ano do Focus, repete a mediana do último ano."""
    f12 = pd.read_csv(pasta / "macro" / "focus_inflacao_12m.csv", dtype={"data": str}) if (pasta / "macro" / "focus_inflacao_12m.csv").exists() else pd.DataFrame()
    fa = pd.read_csv(pasta / "macro" / "focus_anuais.csv", dtype={"data": str, "ano": str})
    fa = fa[(fa.indicador == "IPCA") & (fa.data <= d)]
    fa = fa[fa.data == fa.data.max()]
    anual = {int(a): float(m) for a, m in zip(fa.ano, fa.mediana)}
    if not anual:
        return {}
    p12 = None
    if len(f12):
        c = f12[f12.data <= d]
        col = "indicador" if "indicador" in c.columns else None
        if col:
            c = c[c[col] == "IPCA"]  # o arquivo também traz administrados, livres, serviços etc.
        if "suavizada" in c.columns:
            c = c[c.suavizada.astype(str).str.upper().isin(["S", "SIM", "TRUE"])] if c.suavizada.astype(str).str.upper().isin(["S", "SIM", "TRUE"]).any() else c
        if len(c):
            p12 = float(c.sort_values("data").mediana.iloc[-1])
    ult_ano = max(anual)
    t0 = pd.Timestamp(d)
    out = {}
    for h in anos_horiz:
        fim = t0 + pd.DateOffset(years=h)
        logf, ini = 0.0, t0
        if p12 is not None:
            logf += math.log(1 + p12 / 100)
            ini = t0 + pd.DateOffset(years=1)
        while ini < fim:
            prox = min(pd.Timestamp(year=ini.year + 1, month=1, day=1), fim)
            frac = (prox - ini).days / (366 if ini.is_leap_year else 365)
            pi = anual.get(ini.year, anual[ult_ano])
            logf += frac * math.log(1 + pi / 100)
            ini = prox
        out[h] = r6((math.exp(logf / h) - 1) * 100, 3)
    return {"por_ano": out, "anual": anual, "doze_meses": r6(p12, 3), "ultimo_ano": ult_ano}


def comparacao_internacional(real: dict, pasta: Path) -> dict:
    """Juro real de 10 anos do Brasil (NTN-B) contra o dos EUA (TIPS), nas mesmas datas."""
    arq = pasta / "macro" / "externo_fred.csv"
    if not arq.exists() or not real.get("historico", {}).get("real10"):
        return {}
    e = pd.read_csv(arq, dtype={"data": str})
    e = e[e.codigo == "DFII10"].sort_values("data")
    us = pd.Series(e.valor.values.astype(float), index=e.data.values)
    br = pd.Series({d: v for d, v in real["historico"]["real10"]})
    linhas = []
    for d, v in br.items():
        u = asof(us, d, 7)
        if u is not None and v is not None:
            linhas.append([d, r6(v, 3), r6(u, 3), r6((v - u) * 100, 0)])
    return {"linhas": linhas, "fonte": "TIPS de 10 anos: Tesouro dos EUA via FRED (DFII10)"}


# ------------------------------------------------------------------ montagem
def montar(pasta: Path = DADOS, conf: dict | None = None) -> dict:
    """Monta a página Curva e ferramentas de renda fixa."""
    conf = conf or json.loads(CONF.read_text(encoding="utf-8"))
    a = ler_ajustes(pasta)
    if a.empty:
        return {}
    V = vertices_historicos(a)
    out = {"gerado_com": a.data.max(), "curva": curva_nominal(a, V, conf, pasta), "movimentos": movimentos(V, conf),
           "niveis": niveis(V), "volatilidade": volatilidade(V), "pca": pca(V),
           "selic": selic_implicita(a, pasta, conf)}
    real = curva_real(a, pasta)
    if real:
        foc = inflacao_focus(pasta, real["data"])
        for v in real["vertices"]:
            if "implicita" in v and foc.get("por_ano", {}).get(v["anos"]) is not None:
                v["focus"] = foc["por_ano"][v["anos"]]
                v["diferenca"] = r6(v["implicita"] - v["focus"], 3)
        real["focus"] = foc
        real["internacional"] = comparacao_internacional(real, pasta)
        anb = pasta / "anbima" / "ettj.csv"
        if anb.exists():  # conferência com a ETTJ da ANBIMA na mesma data
            e = completar_ettj(pd.read_csv(anb, dtype={"data": str}))
            e = e[e.data == real["data"]]
            if len(e):
                conf_l = []
                for ano in (2, 5, 10):
                    alvo = ano * 252
                    k = (e.dias_uteis - alvo).abs().idxmin()
                    if abs(e.loc[k, "dias_uteis"] - alvo) <= 21:
                        conf_l.append({"anos": ano, "real": r6(e.loc[k, "real"], 3), "nominal": r6(e.loc[k, "nominal"], 3), "implicita": r6(e.loc[k, "implicita"], 3)})
                real["anbima"] = conf_l
    out["real"] = real
    out["entenda"] = conf.get("entenda", [])
    out["ferramentas"] = conf.get("ferramentas", {})
    return out


if __name__ == "__main__":
    import time
    t0 = time.time()
    r = montar()
    print(f"{time.time() - t0:.1f}s")
    print("curva", r["curva"]["data"], len(r["curva"]["contratos"]), "NS rmse", r["curva"]["ns"]["rmse_bps"], "NSS rmse", r["curva"]["nss"]["rmse_bps"])
    for x in r["curva"]["vertices"]:
        print(" ", x)
    for x in r["movimentos"]["calor"]:
        print(" ", x["janela"], x["ref"], x["bps"], x["regime"])
    for x in r["movimentos"]["inclinacoes"]:
        print(" ", {k: v for k, v in x.items() if k != "serie"})
    print("niveis", r["niveis"][:3])
    print("vol", r["volatilidade"][:3])
    print("pca", {k: v for k, v in r["pca"].items()})
    s = r["selic"]
    print("selic", s["data"], s["cdi"], s["selic"], s["spread"], "erro", s["erro_max_bps"])
    for x in s["reunioes"]:
        print(" ", x)
    print(" fim de ano", s["fim_de_ano"])
    print(" revisoes", s["revisoes"]["alvo"], s["revisoes"]["linhas"][:3], s["revisoes"]["linhas"][-2:])
    rl = r["real"]
    print("real", rl["data"], rl["parametros"])
    for x in rl["titulos"]:
        print(" ", x)
    print(" vert", rl["vertices"])
    print(" termos", rl["termos"], "anbima", rl.get("anbima"))
    print(" focus", rl["focus"])
    print(" intl", rl["internacional"]["linhas"][-2:])
