"""Investimentos institucionais (etapa 13): benchmarks, juro real contra a meta atuarial, cenários e normas.

Nada é coletado aqui: tudo sai de arquivos que o site já guarda em dados/ e data/, mais dois arquivos de configuração
escritos à mão e revisados:
    config/institucional.json   cenários hipotéticos (choques sobre o cenário base), textos educativos e avisos
    config/regulatorio.json     normas do CMN, da PREVIC e do CNPC lidas na Coletânea oficial (MPS/SRPC, edição 2026)

Regras deste módulo:
    - só dados públicos e exemplos hipotéticos; nenhuma carteira, passivo ou participante real;
    - o cenário base é o mercado e o Focus de hoje; otimista, pessimista e estresse são choques hipotéticos sobre ele;
    - dado ausente fica ausente (None): nada é preenchido com zero, com o valor anterior ou com estimativa;
    - fonte não oficial (Yahoo) vai marcada como tal;
    - as contas de cada período (retorno, volatilidade, drawdown, Sharpe, correlação) rodam no navegador sobre as séries
      mensais montadas aqui; as mesmas fórmulas estão em métricas() para os testes conferirem.
"""
from __future__ import annotations

import json
import math
import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
DATA = RAIZ / "data"
CONFIG = RAIZ / "config" / "institucional.json"
REGULATORIO = RAIZ / "config" / "regulatorio.json"
sys.path.insert(0, str(RAIZ / "scripts"))

CUPOM_NTNB = 6.0          # % a.a. sobre o valor nominal atualizado, pago em duas parcelas (Tesouro Nacional)
PRAZOS_HIST = [2, 5, 10, 20]  # anos: juro real da NTN-B em prazo constante para os percentis históricos
INICIO = "2000-01"


def _r(x, n=4):
    if x is None:
        return None
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, n) if math.isfinite(x) else None


def cfg() -> dict:
    return json.loads(CONFIG.read_text(encoding="utf-8"))


def regulatorio() -> dict:
    return json.loads(REGULATORIO.read_text(encoding="utf-8"))


# ------------------------------------------------------------------ séries mensais (fim de mês)
def fim_de_mes(s: pd.Series, completo: bool = True) -> pd.Series:
    """Último valor de cada mês. Com completo=True, o mês da última data só entra se a série tiver dado a partir do dia 25
    (mês em curso fica de fora, para não comparar meio mês com meses inteiros)."""
    s = s.dropna().sort_index()
    if s.empty:
        return s
    m = s.groupby(s.index.str[:7]).last()
    if completo and int(s.index[-1][8:10]) < 25:
        m = m.iloc[:-1]
    return m


def indice_de_taxa_diaria(r: pd.Series, base: int | None = None) -> pd.Series:
    """Taxa diária -> índice acumulado. base=None: r já é a taxa do dia em %; base=252: r é % a.a. na base 252."""
    r = r.dropna().sort_index()
    f = (1 + r / 100) ** (1 / base) if base else (1 + r / 100)
    return f.cumprod() * 100


def retorno_total(preco: pd.Series, dividendos: pd.Series) -> pd.Series:
    """Índice de retorno total: dividendo reinvestido no fechamento do dia em que a ação/ETF fica 'ex'.
    r_t = (P_t + D_t) / P_{t-1} − 1."""
    p = preco.dropna().sort_index()
    d = dividendos.groupby(level=0).sum().reindex(p.index).fillna(0.0)  # dia sem dividendo = dividendo zero (não é dado ausente)
    r = (p + d) / p.shift(1) - 1
    return (1 + r.fillna(0)).cumprod() * 100


def _sgs(arq: str, cod: int) -> pd.Series:
    f = pd.read_csv(DADOS / "macro" / arq)
    s = f[f.codigo == cod].set_index("data")["valor"].astype(float)
    return s[~s.index.duplicated(keep="last")].sort_index()


def _anbima(arq: str, nome: str) -> pd.Series:
    f = pd.read_csv(DADOS / "anbima" / arq, usecols=["indice", "data", "numero_indice"])
    s = f[f.indice == nome].set_index("data")["numero_indice"].astype(float)
    return s[~s.index.duplicated(keep="last")].sort_index().dropna()


def _yahoo() -> tuple[pd.DataFrame, pd.DataFrame]:
    p = pd.read_csv(DADOS / "macro" / "mercados_globais.csv").set_index("data").sort_index()
    d = pd.read_csv(DADOS / "macro" / "mercados_globais_dividendos.csv")
    return p, d


def ipca_indice() -> pd.Series:
    """Número-índice do IPCA a partir da variação mensal (SGS 433), mês 'AAAA-MM'."""
    v = _sgs("bcb_sgs.csv", 433)
    v.index = v.index.str[:7]
    v = v[v.index >= "1995-01"]
    return (1 + v / 100).cumprod() * 100


def benchmarks() -> dict:
    """Séries mensais (fim de mês) dos benchmarks, com metadados. Ausências ficam como None."""
    p, d = _yahoo()
    ptax = _sgs("bcb_sgs.csv", 1)
    lst = []

    def add(i, nome, grupo, f, fonte, oficial=True, moeda="R$", nota=""):
        try:
            s = fim_de_mes(f())
            s = s[s.index >= INICIO]
            if s.empty:
                raise ValueError("série vazia")
            lst.append({"id": i, "nome": nome, "grupo": grupo, "fonte": fonte, "oficial": oficial, "moeda": moeda, "nota": nota,
                        "inicio": s.index[0], "fim": s.index[-1], "pts": [[k, _r(v, 6)] for k, v in s.items()]})
        except Exception as e:  # noqa: BLE001 — um benchmark com problema não derruba os outros
            lst.append({"id": i, "nome": nome, "grupo": grupo, "fonte": fonte, "oficial": oficial, "moeda": moeda,
                        "erro": f"{type(e).__name__}: {e}", "pts": []})

    def div(tk):
        x = d[d.ticker == tk].set_index("data")["dividendo"].astype(float)
        return x

    def em_reais(s):
        x = pd.concat([s, ptax], axis=1, join="inner", sort=True).dropna()
        return x.iloc[:, 0] * x.iloc[:, 1]

    YH = "Yahoo Finance (fonte não oficial)"
    add("cdi", "CDI", "Referência", lambda: indice_de_taxa_diaria(pd.read_csv(DATA / "cdi_diario.csv").set_index("data")["valor"].astype(float)),
        "Banco Central (SGS 12)")
    add("selic", "Selic (taxa efetiva)", "Referência", lambda: indice_de_taxa_diaria(_sgs("monetario_sgs.csv", 1178), base=252),
        "Banco Central (SGS 1178)", nota="Índice acumulado pelo site a partir da Selic efetiva diária, na base de 252 dias úteis.")
    add("imab", "IMA-B", "Renda fixa", lambda: _anbima("ima_resumo.csv", "IMA-B"), "ANBIMA")
    add("imab5", "IMA-B 5", "Renda fixa", lambda: _anbima("ima_resumo.csv", "IMA-B 5"), "ANBIMA")
    add("imab5mais", "IMA-B 5+", "Renda fixa", lambda: _anbima("ima_resumo.csv", "IMA-B 5+"), "ANBIMA")
    add("irfm", "IRF-M", "Renda fixa", lambda: _anbima("ima_resumo.csv", "IRF-M"), "ANBIMA")
    add("ida_ipca", "IDA-IPCA", "Crédito", lambda: _anbima("ida_resumo.csv", "IDA - IPCA"), "ANBIMA")
    add("ida_di", "IDA-DI", "Crédito", lambda: _anbima("ida_resumo.csv", "IDA - DI"), "ANBIMA")
    add("ibov", "Ibovespa", "Renda variável", lambda: p["^BVSP"], YH, False,
        nota="Pontos do índice; o Ibovespa já reinveste os proventos das ações.")
    add("acwi_brl", "Ações globais (ETF ACWI, em R$)", "Exterior", lambda: em_reais(retorno_total(p["ACWI"], div("ACWI"))), YH, False,
        nota="Retorno total (dividendos reinvestidos) convertido para reais pela PTAX do dia, sem hedge.")
    add("agg_brl", "Renda fixa EUA (ETF AGG, em R$)", "Exterior", lambda: em_reais(retorno_total(p["AGG"], div("AGG"))), YH, False,
        nota="Retorno total (cupons reinvestidos) convertido para reais pela PTAX do dia, sem hedge.")
    add("acwi_usd", "Ações globais (ETF ACWI, em US$)", "Exterior", lambda: retorno_total(p["ACWI"], div("ACWI")), YH, False, "US$",
        "Retorno total em dólares (dividendos reinvestidos).")
    add("agg_usd", "Renda fixa EUA (ETF AGG, em US$)", "Exterior", lambda: retorno_total(p["AGG"], div("AGG")), YH, False, "US$",
        "Retorno total em dólares (cupons reinvestidos).")
    add("i8020", "Índice exterior 80/20 (R$, com hedge)", "Exterior",
        lambda: pd.read_csv(DATA / "indice_8020_a.csv").set_index("data")["valor"].astype(float),
        "Calculado pelo site (ETFs ACWI e AGG, Yahoo)", False, nota="80% ACWI e 20% AGG, com hedge cambial, rebalanceado todo mês.")
    ip = ipca_indice()
    return {
        "series": lst,
        "ipca": [[k, _r(v, 6)] for k, v in ip[ip.index >= INICIO].items()],
        "pendentes": [
            {"nome": "IHFA (ANBIMA)", "motivo": "O site ainda não coleta este índice. A ANBIMA o publica, mas a fonte não foi testada aqui; fica para uma próxima etapa."},
            {"nome": "IFMM (BTG Pactual)", "motivo": "Índice de um banco privado, sem fonte pública e gratuita testada. Não foi incluído."},
        ],
    }


def metricas(pts: list, cdi: list | None = None, ipca: list | None = None) -> dict:
    """As mesmas contas do navegador, para os testes: pts e cdi são [[mês, índice], ...] no mesmo período."""
    v = np.array([x[1] for x in pts], dtype=float)
    n = len(v) - 1
    if n < 2:
        return {}
    r = v[1:] / v[:-1] - 1
    tot = v[-1] / v[0] - 1
    anual = (1 + tot) ** (12 / n) - 1
    vol = float(np.std(r, ddof=1) * math.sqrt(12))
    pico = np.maximum.accumulate(v)
    dd = float((v / pico - 1).min())
    out = {"total": tot, "anual": anual, "vol": vol, "drawdown": dd}
    if cdi:
        c = np.array([x[1] for x in cdi], dtype=float)
        ca = (c[-1] / c[0]) ** (12 / n) - 1
        out["cdi_anual"] = ca
        out["sharpe"] = (anual - ca) / vol if vol > 0 else None
        out["excesso_cdi"] = (1 + anual) / (1 + ca) - 1
    if ipca:
        i = np.array([x[1] for x in ipca], dtype=float)
        out["real_anual"] = (1 + anual) / ((i[-1] / i[0]) ** (12 / n)) - 1
    return out


# ------------------------------------------------------------------ NTN-B: fluxos, duration e retorno até o vencimento
def fluxos_ntnb(data_base: str, vencimento: str) -> list[tuple[str, float, float]]:
    """Fluxos de uma NTN-B por 1 de valor nominal atualizado (VNA): cupons semestrais de (1,06)^0,5 − 1 nos meses do
    vencimento e seis meses antes, e o principal no vencimento. Devolve (data, prazo em anos corridos, valor)."""
    db, dv = pd.Timestamp(data_base), pd.Timestamp(vencimento)
    c = (1 + CUPOM_NTNB / 100) ** 0.5 - 1
    datas = []
    t = dv
    while t > db:
        datas.append(t)
        t = t - pd.DateOffset(months=6)
    datas.sort()
    out = []
    for t in datas:
        v = c + (1.0 if t == dv else 0.0)
        out.append((t.strftime("%Y-%m-%d"), (t - db).days / 365.25, v))
    return out


def preco_ntnb(fluxos, taxa: float) -> float:
    """Cotação (fração do VNA) pela taxa real anual, com prazos em anos corridos (aproximação da base 252 da ANBIMA)."""
    y = taxa / 100
    return sum(v / (1 + y) ** t for _, t, v in fluxos)


def duration_ntnb(fluxos, taxa: float) -> tuple[float, float]:
    """(duration de Macaulay em anos, duration modificada)."""
    y = taxa / 100
    p = preco_ntnb(fluxos, taxa)
    mac = sum(t * v / (1 + y) ** t for _, t, v in fluxos) / p
    return mac, mac / (1 + y)


def retorno_ate_vencimento(fluxos, taxa: float, reinveste: float) -> float:
    """Retorno real anual de quem compra hoje à taxa dada e leva até o vencimento, reinvestindo cada cupom à taxa
    'reinveste' (% a.a. real) até o vencimento. Se reinveste == taxa, o resultado é a própria taxa."""
    p = preco_ntnb(fluxos, taxa)
    T = fluxos[-1][1]
    fv = sum(v * (1 + reinveste / 100) ** (T - t) for _, t, v in fluxos)
    return ((fv / p) ** (1 / T) - 1) * 100


def ntnb_hoje() -> dict:
    t = pd.read_csv(DADOS / "anbima" / "titulos_publicos.csv", usecols=["data", "titulo", "vencimento", "tx_indicativa", "duration_anos"])
    t = t[(t.titulo == "NTN-B") & t.tx_indicativa.notna()]
    d = t.data.max()
    hoje = t[t.data == d].sort_values("vencimento")
    linhas = []
    for _, x in hoje.iterrows():
        fl = fluxos_ntnb(d, x.vencimento)
        if not fl:
            continue
        tx = float(x.tx_indicativa)
        mac, mod = duration_ntnb(fl, tx)
        linhas.append({"vencimento": x.vencimento, "taxa": _r(tx), "prazo": _r(fl[-1][1], 2), "duration": _r(mac, 2), "dmod": _r(mod, 2),
                       "duration_anbima": _r(x.duration_anos, 2), "fluxos": [[a, _r(b, 4), _r(c, 6)] for a, b, c in fl]})
    return {"data": d, "titulos": linhas}


def ntnb_historico() -> dict:
    """Juro real da NTN-B em prazo constante (2, 5, 10 e 20 anos), média de cada mês, para os percentis históricos."""
    import quantlab
    out = {}
    for a in PRAZOS_HIST:
        s = quantlab.ntnb_constante(a)
        m = s.groupby(s.index.str[:7]).mean()
        out[str(a)] = [[k, _r(v, 3)] for k, v in m.items()]
    return out


def percentil(hist: list, valor: float) -> float | None:
    """Percentual de meses do histórico com taxa menor ou igual ao valor de hoje."""
    v = [x[1] for x in hist if x[1] is not None]
    return None if not v else 100 * sum(1 for x in v if x <= valor) / len(v)


# ------------------------------------------------------------------ ETTJ média da PREVIC (taxa de juros parâmetro)
def taxa_parametro(duracao: float, pontos: list) -> dict:
    """Res. PREVIC 23/2023, arts. 50 e 51: ponto da ETTJ mais próximo da duração do passivo (uma casa decimal).
    pontos = [[anos, parâmetro, inferior, superior], ...] em ordem; o último vale para 'ou mais'.
    Empate (duração exatamente entre dois pontos, ex.: 10,25 — impossível com uma casa) não ocorre com uma casa decimal."""
    d = round(float(duracao), 1)
    melhor = min(pontos, key=lambda p: (abs(p[0] - d), p[0]))
    if d >= pontos[-1][0]:
        melhor = pontos[-1]
    if d <= pontos[0][0]:
        melhor = pontos[0]
    return {"duracao": d, "ponto": melhor[0], "parametro": melhor[1], "inferior": melhor[2], "superior": melhor[3]}


# ------------------------------------------------------------------ cenário base
def _focus_hoje() -> tuple[str, dict]:
    f = pd.read_csv(DADOS / "macro" / "focus_anuais.csv", usecols=["data", "indicador", "ano", "mediana"])
    d = f.data.max()
    x = f[f.data == d]
    return d, {(r.indicador, int(r.ano)): float(r.mediana) for r in x.itertuples()}


def _curvas_hoje() -> dict:
    import quantlab
    out = {"data_di": None, "data_ntnb": None, "nominal": {}, "real": {}}
    for a, du in [(1, 252), (2, 504), (5, 1260), (10, 2520)]:
        try:
            s = quantlab.di(du)
            out["nominal"][str(a)] = _r(s.iloc[-1], 3)
            out["data_di"] = s.index[-1]
        except Exception:  # noqa: BLE001
            out["nominal"][str(a)] = None
    for a in [2, 5, 10]:
        try:
            s = quantlab.ntnb_constante(a)
            out["real"][str(a)] = _r(s.iloc[-1], 3)
            out["data_ntnb"] = s.index[-1]
        except Exception:  # noqa: BLE001
            out["real"][str(a)] = None
    out["implicita"] = {k: _r(((1 + out["nominal"][k] / 100) / (1 + out["real"][k] / 100) - 1) * 100, 3)
                        if out["nominal"].get(k) is not None and out["real"].get(k) is not None else None for k in ["2", "5", "10"]}
    return out


def _durations_ima() -> dict:
    f = pd.read_csv(DADOS / "anbima" / "ima_resumo.csv", usecols=["indice", "data", "duration_du"])
    out = {}
    for k in ["IRF-M", "IMA-B 5", "IMA-B 5+", "IMA-B"]:
        g = f[(f.indice == k) & f.duration_du.notna()]
        if len(g):
            out[k] = _r(float(g.sort_values("data").duration_du.iloc[-1]) / 252, 2)
    return out


def cenario_base() -> dict:
    """Premissas do cenário base: Focus (expectativas), curvas de hoje (mercado) e retorno esperado por classe da página
    Posicionamento (scripts/retorno_esperado.py). Volatilidades e correlações saem do histórico, no navegador."""
    d, F = _focus_hoje()
    a0 = int(d[:4])
    anos = [a0, a0 + 1, a0 + 2]
    selic_meta = _sgs("bcb_sgs.csv", 432)
    macro = []
    for ind, nome, un in [("Selic", "Selic no fim do ano", "% a.a."), ("IPCA", "IPCA no ano", "%"), ("PIB Total", "PIB no ano", "%"),
                          ("Câmbio", "Dólar no fim do ano", "R$")]:
        v = [F.get((ind, a)) for a in anos]
        nota = None
        if ind == "Selic" and v[0] is None:  # depois do último Copom do ano o Focus deixa de publicar a Selic do ano
            v[0] = float(selic_meta.iloc[-1])
            nota = f"{a0}: meta em vigor (o Focus não publica a Selic do ano depois do último Copom)."
        macro.append({"id": ind, "nome": nome, "unidade": un, "v": [_r(x, 3) for x in v], "fonte": "Focus (Banco Central)", "nota": nota})
    try:
        import retorno_esperado
        re = retorno_esperado.montar()
        classes = [{"classe": c["classe"], "curto": c["curto"], "grupo": c["grupo"], "retorno": c["carrego"][0], "media5": c["media_carrego"], "metodo": c["metodo"]}
                   for c in re["classes"]]
        spreads, datas_re = re.get("spreads"), {**(re.get("datas") or {}), "ano_retorno": re["anos"][0], "prazo_credito": re.get("prazo_credito")}
    except Exception as e:  # noqa: BLE001
        classes, spreads, datas_re = [], None, {"erro": str(e)}
    return {"data_focus": d, "anos": anos, "macro": macro, "curvas": _curvas_hoje(), "spreads": spreads, "classes": classes,
            "durations": _durations_ima(), "datas": datas_re}


def piores_12m() -> list[dict]:
    """Piores movimentos em 12 meses do histórico (fim de mês), para comparar com o cenário de estresse."""
    import quantlab
    out = []

    def mov(nome, s, tipo, sentido, unidade, desde):
        try:
            m = fim_de_mes(s, completo=False)
            m = m[m.index >= desde]
            idx = pd.PeriodIndex(m.index, freq="M")
            m.index = idx
            m = m.reindex(pd.period_range(idx.min(), idx.max(), freq="M"))
            d = (m / m.shift(12) - 1) * 100 if tipo == "pct" else m - m.shift(12)
            d = d.dropna()
            k = d.idxmax() if sentido == "alta" else d.idxmin()
            out.append({"nome": nome, "valor": _r(d[k], 2), "unidade": unidade, "fim": str(k), "inicio": str(k - 12), "desde": desde})
        except Exception as e:  # noqa: BLE001
            out.append({"nome": nome, "valor": None, "erro": str(e)})

    mov("Selic meta", _sgs("bcb_sgs.csv", 432), "pp", "alta", "p.p.", "2000-01")
    mov("IPCA em 12 meses", _sgs("bcb_sgs.csv", 13522), "pp", "alta", "p.p.", "2000-01")
    mov("Dólar (PTAX)", _sgs("bcb_sgs.csv", 1), "pct", "alta", "%", "2000-01")
    mov("DI futuro 1 ano", quantlab.di(252), "pp", "alta", "p.p.", "2015-01")
    mov("NTN-B 5 anos (juro real)", quantlab.ntnb_constante(5), "pp", "alta", "p.p.", "2009-01")
    mov("Ibovespa", _yahoo()[0]["^BVSP"], "pct", "queda", "%", "2000-01")
    return out


# ------------------------------------------------------------------ janelas de comparação dos benchmarks
JANELAS = [("12", "12 meses", 12), ("36", "3 anos", 36), ("60", "5 anos", 60), ("120", "10 anos", 120), ("2009", "Desde jan/2009", None)]


def _mes_menos(m: str, n: int) -> str:
    p = pd.Period(m, freq="M") - n
    return str(p)


def janelas(bench: dict) -> dict:
    """Métricas e correlações de cada benchmark nas janelas fixas, todas terminando no mesmo mês (o último mês completo
    comum às séries). Uma série que não cobre a janela inteira fica sem métrica nessa janela (nunca é completada)."""
    ok = [s for s in bench["series"] if s.get("pts")]
    fim = min(s["fim"] for s in ok)
    mapa = {s["id"]: dict(s["pts"]) for s in ok}
    cdi, ipca = mapa.get("cdi", {}), dict(bench["ipca"])
    out = {"fim": fim, "lista": []}
    for jid, nome, n in JANELAS:
        ini = _mes_menos(fim, n) if n else "2009-01"
        meses = [str(p) for p in pd.period_range(ini, fim, freq="M")]
        met, rets = {}, {}
        for s in ok:
            v = mapa[s["id"]]
            if any(m not in v or v[m] is None for m in meses):
                met[s["id"]] = None
                continue
            pts = [[m, v[m]] for m in meses]
            usd = s.get("moeda") != "R$"
            c = [[m, cdi[m]] for m in meses] if not usd and all(m in cdi for m in meses) else None
            i = [[m, ipca[m]] for m in meses] if not usd and all(m in ipca for m in meses) else None
            x = metricas(pts, c, i)
            met[s["id"]] = {k: (_r(val * 100, 3) if isinstance(val, float) and k != "sharpe" else _r(val, 3) if val is not None else None)
                            for k, val in x.items()}
            a = np.array([q[1] for q in pts], dtype=float)
            rets[s["id"]] = a[1:] / a[:-1] - 1
        ids = list(rets)
        corr = None
        if len(ids) >= 2 and len(meses) > 12:
            m = np.corrcoef(np.vstack([rets[i] for i in ids]))
            corr = {"ids": ids, "m": [[_r(float(m[a][b]), 3) for b in range(len(ids))] for a in range(len(ids))]}
        out["lista"].append({"id": jid, "nome": nome, "inicio": ini, "fim": fim, "meses": len(meses) - 1, "metricas": met, "corr": corr})
    return out


# ------------------------------------------------------------------ cenários: retorno de cada classe em 12 meses
RISCO_CLASSE = {"CDI": "cdi", "Prefixados": "irfm", "IMA-B 5": "imab5", "IMA-B 5+": "imab5mais", "Crédito AAA": "ida_di",
                "Crédito AA": "ida_di", "Ações Brasil": "ibov", "Treasury c/ hedge": "agg_usd", "Treasury s/ hedge": "agg_brl"}
DURATION_CLASSE = {"Prefixados": "IRF-M", "IMA-B 5": "IMA-B 5", "IMA-B 5+": "IMA-B 5+"}


def risco_classes(bench: dict, meses: int = 60) -> dict:
    """Volatilidade anualizada e correlações dos retornos mensais dos últimos `meses` meses, pela série que representa
    cada classe (RISCO_CLASSE). Classe cuja série não cobre a janela fica sem número."""
    ok = {s["id"]: dict(s["pts"]) for s in bench["series"] if s.get("pts")}
    fim = min(s["fim"] for s in bench["series"] if s.get("pts"))
    mes = [str(p) for p in pd.period_range(_mes_menos(fim, meses), fim, freq="M")]
    rets, vol = {}, {}
    for cl, sid in RISCO_CLASSE.items():
        v = ok.get(sid, {})
        if all(m in v for m in mes):
            a = np.array([v[m] for m in mes], dtype=float)
            r = a[1:] / a[:-1] - 1
            rets[cl] = r
            vol[cl] = _r(float(np.std(r, ddof=1) * math.sqrt(12) * 100), 2)
        else:
            vol[cl] = None
    ids = list(rets)
    m = np.corrcoef(np.vstack([rets[i] for i in ids])) if len(ids) >= 2 else None
    return {"inicio": mes[0], "fim": fim, "meses": meses, "serie": RISCO_CLASSE, "vol": vol,
            "corr": {"ids": ids, "m": [[_r(float(m[a][b]), 3) for b in range(len(ids))] for a in range(len(ids))]} if m is not None else None}


def retornos_cenario(base: dict, choque: dict) -> dict:
    """Retorno esperado em 12 meses de cada classe num cenário = retorno do cenário base mais o efeito dos choques
    (regras em config/institucional.json, cenarios.regras). Mesmas contas do navegador."""
    g = lambda k: float(choque.get(k) or 0)  # noqa: E731
    dur = base.get("durations") or {}
    prazo = float((base.get("datas") or {}).get("prazo_credito") or 0)
    out = {}
    for c in base.get("classes", []):
        r, cu = c["retorno"], c["curto"]
        if r is None:
            out[cu] = None
            continue
        dmod = (dur.get(DURATION_CLASSE.get(cu)) or 0) / (1 + r / 100)
        if cu == "CDI" or cu == "Treasury c/ hedge":
            x = r + g("selic") / 2
        elif cu == "Prefixados":
            x = r - dmod * g("nominal")
        elif cu in ("IMA-B 5", "IMA-B 5+"):
            x = r + g("ipca") - dmod * g("real")
        elif cu.startswith("Crédito"):
            x = r + g("selic") / 2 - prazo * g("spread")
        elif cu == "Ações Brasil":
            x = r + g("bolsa")
        elif cu == "Treasury s/ hedge":
            x = ((1 + r / 100) * (1 + g("cambio") / 100) - 1) * 100
        else:
            x = None
        out[cu] = _r(x, 2) if x is not None else None
    return out


# ------------------------------------------------------------------ montagem
def validar_regulatorio(r: dict) -> list[str]:
    pr = []
    for k in ["fonte", "revisado_em", "normas", "limites", "ettj"]:
        if k not in r:
            pr.append(f"falta '{k}'")
    for n in r.get("normas", []):
        for k in ["id", "nome", "orgao", "ementa", "situacao", "vigencia"]:
            if not n.get(k):
                pr.append(f"norma {n.get('id')}: falta '{k}'")
    ids = {n["id"] for n in r.get("normas", [])}
    for s in r.get("limites", {}).get("segmentos", []):
        if s.get("norma") not in ids:
            pr.append(f"limite {s.get('segmento')}: norma desconhecida")
        if not (0 < float(s.get("limite", 0)) <= 100):
            pr.append(f"limite {s.get('segmento')}: valor fora de 0–100")
    pts = r.get("ettj", {}).get("pontos", [])
    if len(pts) < 10 or any(pts[i][0] >= pts[i + 1][0] for i in range(len(pts) - 1)):
        pr.append("ettj: pontos ausentes ou fora de ordem")
    for p in pts:
        if not (p[2] < p[1] < p[3]):
            pr.append(f"ettj {p[0]}: limites não cercam o parâmetro")
    return pr


def montar() -> dict:
    c = cfg()
    reg = regulatorio()
    pr = validar_regulatorio(reg)
    hoje = date.today().isoformat()
    try:
        dias = (date.fromisoformat(hoje) - date.fromisoformat(reg["revisado_em"])).days
    except Exception:  # noqa: BLE001
        dias = None
    nt = ntnb_hoje()
    hist = ntnb_historico()
    bench = benchmarks()
    base = cenario_base()
    hip = {**c["cenarios"], "calculados": {x["id"]: retornos_cenario(base, x["v"]) for x in c["cenarios"]["lista"]}}
    return {
        "aviso": c["aviso"],
        "bench": {**bench, "janelas": janelas(bench)},
        "meta": {**nt, "hist": hist, "meta_exemplo": c["meta_exemplo"], "ettj": reg["ettj"]},
        "cen": {"base": base, "hipoteticos": hip, "historico": piores_12m(), "risco": risco_classes(bench, c.get("janela_risco_meses", 60))},
        "reg": {**reg, "problemas": pr, "dias_desde_revisao": dias},
        "edu": {"temas": c["educacao"], "exemplo": c["exemplo_imunizacao"]},
    }


if __name__ == "__main__":
    r = montar()
    b = r["bench"]
    for s in b["series"]:
        print(f"{s['id']:<10} {s.get('inicio')} a {s.get('fim')} {len(s['pts'])} meses {s.get('erro', '')}")
    print("NTN-B", r["meta"]["data"], [(x["vencimento"], x["taxa"], x["duration"], x["duration_anbima"]) for x in r["meta"]["titulos"]])
    print("cenário base", json.dumps(r["cen"]["base"]["macro"], ensure_ascii=False))
    print("curvas", r["cen"]["base"]["curvas"])
    print("problemas regulatório", r["reg"]["problemas"])
