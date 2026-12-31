"""Liquidez global (etapa 08): cálculos da aba "Liquidez global, fluxos e commodities" da página Exterior.

Lê só arquivos já coletados:
- dados/macro/externo_fred.csv (FRED; scripts/coleta/macro.py): balanço do Fed e seus componentes, TGA, reverse repo,
  reservas, BCE, Banco do Japão, M2, juros reais, dólar amplo, VIX, spreads, NFCI, índice de St. Louis, WTI, Brent
  e gás natural diários;
- dados/macro/premio_prazo_acm.csv, eua_indicadores.csv (GSCPI) e bcb_sgs.csv (fluxo cambial, reservas, PTAX,
  IPCA alimentação no domicílio);
- dados/b3/participacao_investidores.csv (fluxo estrangeiro na B3);
- dados/liquidez/*.csv (scripts/coleta/liquidez.py): BIS, OFR, CFTC, EIA, USDA, Banco Mundial e balanço de pagamentos.

Indicadores próprios (fórmulas em METODOLOGIA.md):
- liquidez líquida do Fed = ativos totais − conta do Tesouro (TGA) − reverse repo overnight, às quartas-feiras;
- liquidez internacional = soma dos ativos dos bancos centrais em dólar (conversão do BIS) e a mesma soma a câmbio
  fixo de uma data-base, para separar o efeito do dólar do efeito dos balanços;
- percentis históricos de posicionamento (COT), de condições financeiras e de preços.
Nada é estimado no lugar de um dado ausente.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json

import numpy as np
import pandas as pd

from comum import hoje_brasilia, var_meses  # noqa: E402
from economia_painel import _r  # noqa: E402
from global_painel import _csv, fred, mensal, quadro  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
MACRO = RAIZ / "dados" / "macro"
LIQ = RAIZ / "dados" / "liquidez"
CONF = RAIZ / "config" / "liquidez.json"

AREAS = {"US": "Fed (EUA)", "XM": "BCE", "JP": "Banco do Japão", "CN": "Banco do Povo da China",
         "GB": "Banco da Inglaterra", "CH": "Banco Nacional Suíço"}
AGREGADO = ["US", "XM", "JP", "CN", "GB", "CH"]  # o Brasil fica fora da soma e aparece à parte
BASE_CAMBIO = "2019-12-01"  # câmbio fixo do agregado: dezembro de 2019, antes da pandemia
COT_NOMES = {"gestores": "Gestores de recursos", "produtores": "Produtores e comerciantes", "swap": "Bancos de swap",
             "alavancados": "Fundos alavancados", "gestores_ativos": "Gestores de ativos", "dealers": "Bancos intermediários",
             "outros": "Outros grandes", "nao_reportaveis": "Investidores pequenos"}
# categoria do COT usada como "especulativa" em cada relatório, e o nome na página
COT_ESPEC = {"desagregado": ("gestores", "Gestores de recursos (managed money)"),
             "tff": ("alavancados", "Fundos alavancados (leveraged funds)")}
SEMANAS_3A = 156


def percentil(s: pd.Series, anos: int = 10) -> float | None:
    """Posição do último valor entre os valores da janela (0 = menor, 100 = maior)."""
    s = s.dropna()
    if len(s) < 20:
        return None
    jan = s[s.index >= s.index[-1] - pd.DateOffset(years=anos)]
    return _r((jan <= jan.iloc[-1]).mean() * 100, 0)


def _var(s: pd.Series, dias: int) -> float | None:
    s = s.dropna()
    if len(s) < 2:
        return None
    ant = s[s.index <= s.index[-1] - pd.Timedelta(days=dias)]
    return _r(s.iloc[-1] - ant.iloc[-1], 3) if len(ant) else None


def _pct(s: pd.Series, dias: int) -> float | None:
    s = s.dropna()
    ant = s[s.index <= s.index[-1] - pd.Timedelta(days=dias)] if len(s) else s
    return _r((s.iloc[-1] / ant.iloc[-1] - 1) * 100, 2) if len(ant) and ant.iloc[-1] else None


def _mes(s: pd.Series, n: int) -> float | None:
    """Variação (%) sobre n meses antes, pelo calendário, de uma média mensal (contar dias trocaria o mês da base)."""
    v = var_meses(s.dropna(), n)
    return _r(v.iloc[-1], 2) if len(v) and v.index[-1] == s.dropna().index[-1] else None


def _serie(df: pd.DataFrame, col: str, data: str = "data") -> pd.Series:
    if df.empty or col not in df:
        return pd.Series(dtype=float)
    s = pd.Series(pd.to_numeric(df[col], errors="coerce").values, index=pd.to_datetime(df[data])).sort_index()
    return s[~s.index.duplicated(keep="last")].dropna()


# ---------------------------------------------------------------- bancos centrais
def liquidez_fed() -> pd.DataFrame:
    """Quartas-feiras: ativos, TGA, reverse repo, reservas, Treasuries e MBS, em US$ bilhões.

    Liquidez líquida = ativos − TGA − reverse repo overnight. O reverse repo é diário; vale o da própria quarta ou,
    em feriado, o último dia útil antes dela (nunca um dia posterior)."""
    ativos, tga = fred("WALCL") / 1000, fred("WTREGEN") / 1000
    if ativos.empty or tga.empty:
        return pd.DataFrame()
    df = pd.DataFrame({"ativos": ativos, "tga": tga})
    rrp = fred("RRPONTSYD")
    df["rrp"] = rrp.reindex(df.index, method="ffill", limit=4) if len(rrp) else np.nan
    for cod, nome in (("WRESBAL", "reservas"), ("WSHOTSL", "treasuries"), ("WSHOMCB", "mbs")):
        x = fred(cod) / 1000
        df[nome] = x.reindex(df.index) if len(x) else np.nan
    df["liquida"] = df.ativos - df.tga - df.rrp
    return df.dropna(subset=["ativos", "tga"])


def bancos_centrais() -> dict:
    """Balanço somado dos bancos centrais em dólar e a câmbio fixo, por país e em % do PIB. Só soma meses em que todos publicaram."""
    bc = _csv(LIQ / "bancos_centrais.csv")
    out: dict = {"areas": {a: AREAS[a] for a in AGREGADO}, "base_cambio": BASE_CAMBIO}
    if bc.empty:
        return out
    m = bc[bc.freq == "M"].copy()
    m["data"] = pd.to_datetime(m.data)
    usd = m.pivot_table(index="data", columns="area", values="usd_bi")
    loc = m.pivot_table(index="data", columns="area", values="moeda_local_bi")
    # o agregado só soma meses em que todos os bancos centrais publicaram
    comp = usd.reindex(columns=AGREGADO).dropna()
    fx = (loc / usd).reindex(columns=AGREGADO)  # moeda local por dólar implícita na conversão do BIS
    base = pd.Timestamp(BASE_CAMBIO)
    if base in fx.index and len(comp):
        constante = (loc.reindex(columns=AGREGADO).loc[comp.index] / fx.loc[base]).sum(axis=1)
    else:
        constante = pd.Series(dtype=float)
    total = comp.sum(axis=1)
    linhas = pd.DataFrame({**{a: comp[a] for a in AGREGADO}, "total": total, "total_cambio_fixo": constante})
    out["mensal"] = quadro({c: linhas[c] / 1000 for c in linhas}, "2007-01-01", 3)  # US$ trilhões
    out["ultimo_mes"] = comp.index[-1].strftime("%Y-%m-%d") if len(comp) else None
    # tabela: último valor de cada banco central, variação em 12 meses em dólar e em moeda local
    tab = []
    for a, nome in {**AREAS, "BR": "Banco Central do Brasil"}.items():
        su, sl = usd.get(a, pd.Series(dtype=float)).dropna(), loc.get(a, pd.Series(dtype=float)).dropna()
        if su.empty:
            continue
        a12 = su[su.index <= su.index[-1] - pd.DateOffset(months=12)]
        l12 = sl[sl.index <= sl.index[-1] - pd.DateOffset(months=12)] if len(sl) else sl
        tab.append({"area": a, "nome": nome, "data": su.index[-1].strftime("%Y-%m-%d"), "usd_bi": _r(su.iloc[-1], 1),
                    "var12_usd": _r((su.iloc[-1] / a12.iloc[-1] - 1) * 100, 1) if len(a12) else None,
                    "var12_local": _r((sl.iloc[-1] / l12.iloc[-1] - 1) * 100, 1) if len(l12) else None})
    q = bc[(bc.freq == "Q") & bc.pct_pib.notna()].copy() if "pct_pib" in bc else pd.DataFrame()
    for linha in tab:
        x = q[q.area == linha["area"]].sort_values("data") if len(q) else q
        if len(x):
            linha["pct_pib"], linha["pct_pib_data"] = _r(x.pct_pib.iloc[-1], 1), x.data.iloc[-1]
            pico = x.loc[x.pct_pib.idxmax()]
            linha["pct_pib_pico"], linha["pct_pib_pico_data"] = _r(pico.pct_pib, 1), pico.data
    out["tabela"] = tab
    return out


def bloco_bancos_centrais() -> dict:
    """Liquidez líquida do Fed (ativos − caixa do Tesouro − reverse repo), ritmo do balanço e balanços pelo mundo."""
    out: dict = {}
    f = liquidez_fed()
    if len(f):
        out["fed"] = quadro({c: f[c] for c in ("ativos", "tga", "rrp", "reservas", "treasuries", "mbs", "liquida")}, "2008-01-01", 1)
        # ritmo do balanço: variação de 4 semanas de Treasuries + MBS (QE positivo, QT negativo)
        tit = (f.treasuries + f.mbs).dropna()
        out["ritmo"] = quadro({"titulos_4s": tit.diff(4)}, "2008-01-01", 1)
        u = f.dropna(subset=["liquida"]).iloc[-1]
        out["fed_ultimo"] = {"data": f.dropna(subset=["liquida"]).index[-1].strftime("%Y-%m-%d"),
                             **{c: _r(u[c], 1) for c in ("ativos", "tga", "rrp", "reservas", "liquida")},
                             "var_liquida_4s": _var(f.liquida, 28), "var_liquida_52s": _var(f.liquida, 364),
                             "pico_ativos": _r(f.ativos.max(), 1), "pico_ativos_data": f.ativos.idxmax().strftime("%Y-%m-%d")}
    bce, boj = fred("ECBASSETSW") / 1000, fred("JPNASSETS") / 10000  # € bilhões; ¥ trilhões
    out["bce_boj"] = {"bce": quadro({"bce": bce}, "2007-01-01", 1), "boj": quadro({"boj": boj}, "2007-01-01", 1)}
    m2 = fred("M2SL")
    out["m2"] = quadro({"m2_12m": (m2 / m2.shift(12) - 1) * 100}, "2000-01-01", 2) if len(m2) else {}
    out["internacional"] = bancos_centrais()
    return out


# ---------------------------------------------------------------- condições financeiras globais
COND = [  # chave, nome, unidade, de onde vem, sentido (1 = valor maior é condição mais apertada)
    ("dolar", "Dólar amplo (índice do Fed)", "índice", "Fed, via FRED", 1),
    ("vix", "VIX", "pontos", "Cboe, via FRED", 1),
    ("hy", "Spread high yield EUA", "p.p.", "ICE BofA, via FRED", 1),
    ("ig", "Spread grau de investimento EUA", "p.p.", "ICE BofA, via FRED", 1),
    ("juro_real", "Juro real de 10 anos (TIPS)", "% a.a.", "Fed, via FRED", 1),
    ("nfci", "NFCI (Fed de Chicago)", "índice", "Fed de Chicago, via FRED", 1),
    ("premio", "Prêmio de prazo 10 anos (ACM)", "p.p.", "Fed de Nova York", 1),
    ("stlfsi", "Estresse financeiro (Fed de St. Louis)", "índice", "Fed de St. Louis, via FRED", 1),
    ("ofr", "Estresse financeiro (OFR)", "índice", "OFR, Tesouro americano", 1),
    ("gscpi", "Pressão nas cadeias globais (GSCPI)", "desvios-padrão", "Fed de Nova York", 1),
]


def _series_condicoes() -> dict[str, pd.Series]:
    acm = _csv(MACRO / "premio_prazo_acm.csv")
    ofr = _csv(LIQ / "ofr_estresse.csv")
    eua = _csv(MACRO / "eua_indicadores.csv")
    return {"dolar": fred("DTWEXBGS"), "vix": fred("VIXCLS"), "hy": fred("BAMLH0A0HYM2"), "ig": fred("BAMLC0A0CM"),
            "juro_real": fred("DFII10"), "nfci": fred("NFCI"), "premio": _serie(acm, "premio_10a"),
            "stlfsi": fred("STLFSI4"), "ofr": _serie(ofr, "fsi"),
            "gscpi": _serie(eua[eua.codigo == "GSCPI"], "valor") if len(eua) else pd.Series(dtype=float)}


def bloco_condicoes() -> dict:
    """Condições financeiras globais: último valor, variação em 1 e 12 meses e percentil em até 10 anos de cada indicador."""
    ss = _series_condicoes()
    tabela = []
    for k, nome, un, fonte, _ in COND:
        s = ss[k].dropna()
        if s.empty:
            continue
        anos = (s.index[-1] - s.index[0]).days / 365.25
        tabela.append({"id": k, "nome": nome, "unidade": un, "fonte": fonte, "data": s.index[-1].strftime("%Y-%m-%d"),
                       "valor": _r(s.iloc[-1], 2), "var_1m": _var(s, 30), "var_12m": _var(s, 365),
                       "percentil": percentil(s, 10), "anos_percentil": _r(min(anos, 10), 1)})
    ofr = _csv(LIQ / "ofr_estresse.csv")
    comp = {c: _serie(ofr, c) for c in ("credito", "valuation_acoes", "ativos_seguros", "financiamento", "volatilidade")}
    reg = {c: _serie(ofr, c) for c in ("eua", "outras_avancadas", "emergentes")}
    return {"tabela": tabela,
            "estresse": quadro({"ofr": ss["ofr"].resample("W-FRI").last(), "stlfsi": ss["stlfsi"].resample("W-FRI").last()}, "2000-01-01", 2),
            "ofr_componentes": quadro({k: mensal(v) for k, v in comp.items()}, "2000-01-01", 2),
            "ofr_regioes": quadro({k: mensal(v) for k, v in reg.items()}, "2000-01-01", 2)}


# ---------------------------------------------------------------- fluxos para o Brasil
def _sgs(cod: int) -> pd.Series:
    s = _csv(MACRO / "bcb_sgs.csv")
    return _serie(s[s.codigo == cod], "valor") if len(s) else pd.Series(dtype=float)


def bloco_fluxos() -> dict:
    """Fluxos de capital para o Brasil somados em 12 meses (US$ bilhões), reservas e saldo do estrangeiro na B3 (R$ bilhões)."""
    bp = _csv(LIQ / "bp_brasil.csv")
    idp = _serie(bp[bp.codigo == 22885], "valor") / 1000 if len(bp) else pd.Series(dtype=float)
    cart = _serie(bp[bp.codigo == 22924], "valor") / 1000 if len(bp) else pd.Series(dtype=float)
    acoes = _serie(bp[bp.codigo == 22927], "valor") / 1000 if len(bp) else pd.Series(dtype=float)
    fin = mensal(_sgs(13970), "sum") / 1000
    b3 = _csv(RAIZ / "dados" / "b3" / "participacao_investidores.csv")
    est = _serie(b3, "estrangeiro") / 1000 if len(b3) else pd.Series(dtype=float)  # R$ bilhões
    res = _sgs(13621) / 1000

    def soma12(s):
        return s.rolling(12).sum().dropna() if len(s) >= 12 else pd.Series(dtype=float)

    tabela = []
    for nome, s, un, fonte, freq in [
        ("Investimento direto no país (12 meses)", soma12(idp), "US$ bi", "Banco Central, balanço de pagamentos", "mensal"),
        ("Investimento estrangeiro em carteira (12 meses)", soma12(cart), "US$ bi", "Banco Central, balanço de pagamentos", "mensal"),
        ("  dos quais em ações (12 meses)", soma12(acoes), "US$ bi", "Banco Central, balanço de pagamentos", "mensal"),
        ("Fluxo cambial financeiro (12 meses)", soma12(fin.iloc[:-1] if len(fin) else fin), "US$ bi", "Banco Central, câmbio contratado", "mensal"),
        ("Reservas internacionais", res, "US$ bi", "Banco Central", "diária")]:
        if len(s):
            tabela.append({"nome": nome, "data": s.index[-1].strftime("%Y-%m-%d"), "valor": _r(s.iloc[-1], 1), "unidade": un,
                           "var_12m": _var(s, 365), "fonte": fonte, "freq": freq})
    if len(est):
        u = est.index[-1]
        for dias, rot in ((30, "30 dias"), (91, "3 meses"), (365, "12 meses")):
            if (u - est.index[0]).days >= dias - 5:
                tabela.append({"nome": f"Saldo estrangeiro na B3 ({rot})", "data": u.strftime("%Y-%m-%d"),
                               "valor": _r(est[est.index > u - pd.Timedelta(days=dias)].sum(), 1), "unidade": "R$ bi",
                               "fonte": "B3, mercado à vista", "freq": "diária"})
    serie = quadro({"idp": soma12(idp), "carteira": soma12(cart), "acoes": soma12(acoes)}, "2000-01-01", 1)
    return {"tabela": tabela, "serie_12m": serie}


# ---------------------------------------------------------------- posicionamento (CFTC)
def bloco_cot() -> dict:
    """Posição líquida (comprado − vendido) da categoria mais especulativa em cada contrato, em % da posição em aberto e com percentil."""
    cot = _csv(LIQ / "cot.csv", dtype={"codigo": str})
    if cot.empty:
        return {}
    cot["data"] = pd.to_datetime(cot.data)
    cot["liquido"] = cot.comprado - cot.vendido
    tabela, series = [], {}
    for (cod, nome, rel), g in cot.groupby(["codigo", "contrato", "relatorio"], sort=False):
        cat, nome_cat = COT_ESPEC[rel]
        e = g[g.categoria == cat].set_index("data").sort_index()
        if len(e) < 10:
            continue
        liq, oi = e.liquido.astype(float), e.contratos_em_aberto.astype(float)
        pct_oi = liq / oi * 100
        # desde 16/12/2026 a CFTC publica duas vezes por semana: a variação usa a posição de cerca de 7 dias antes, e os
        # percentis usam uma data por semana, para as semanas novas não pesarem em dobro
        antes = liq[liq.index <= liq.index[-1] - pd.Timedelta(days=6)].iloc[-1]
        liq_s = liq.groupby(liq.index.to_period("W")).tail(1)
        j3 = liq[liq.index >= liq.index[-1] - pd.Timedelta(weeks=SEMANAS_3A)]
        indice = (liq.iloc[-1] - j3.min()) / (j3.max() - j3.min()) * 100 if j3.max() > j3.min() else None
        linha = {"codigo": cod, "contrato": nome, "relatorio": rel, "categoria": nome_cat,
                 "data": liq.index[-1].strftime("%Y-%m-%d"), "liquido": int(liq.iloc[-1]),
                 "var_semana": int(liq.iloc[-1] - antes), "pct_oi": _r(pct_oi.iloc[-1], 1),
                 "contratos_em_aberto": int(oi.iloc[-1]), "var_oi_52s": _pct(oi, 364),
                 "percentil_3a": percentil(liq_s, 3), "percentil_10a": percentil(liq_s, 10), "indice_cot_3a": _r(indice, 0)}
        if rel == "tff":
            ga = g[g.categoria == "gestores_ativos"].set_index("data").sort_index()
            if len(ga):
                linha["gestores_ativos"] = int((ga.comprado - ga.vendido).iloc[-1])
        tabela.append(linha)
        # quem está do outro lado: a posição líquida de cada categoria, em % da posição em aberto (a soma de todas é zero)
        todos = {c: x.set_index("data").sort_index() for c, x in g.groupby("categoria")}
        partes = {c: (x.comprado - x.vendido).astype(float) / x.contratos_em_aberto.astype(float) * 100 for c, x in todos.items()}
        series[cod] = quadro({"liquido": liq, **partes}, "2010-01-01", 1)
    return {"tabela": tabela, "series": series, "nomes": COT_NOMES}


# ---------------------------------------------------------------- commodities
def bloco_commodities() -> dict:
    """Preço, variações e percentil de cada commodity, estoques contra a faixa de 5 anos e curva futura."""
    bm = _csv(LIQ / "commodities_bm.csv")
    out: dict = {}
    if len(bm):
        tabela, series = [], {}
        diarios = {"Petróleo Brent": fred("DCOILBRENTEU"), "Petróleo WTI": fred("DCOILWTICO"), "Gás natural EUA": fred("DHHNGSP")}
        for nome, g in bm.groupby("commodity", sort=False):
            s = _serie(g, "preco")
            d = diarios.get(nome, pd.Series(dtype=float))
            linha = {"nome": nome, "unidade": g.unidade.iloc[0], "data": s.index[-1].strftime("%Y-%m-%d"), "preco": _r(s.iloc[-1], 2),
                     "var_1m": _mes(s, 1), "var_12m": _mes(s, 12), "percentil_10a": percentil(s, 10), "fonte": "Banco Mundial (média do mês)"}
            if len(d):
                linha.update({"diario": _r(d.iloc[-1], 2), "diario_data": d.index[-1].strftime("%Y-%m-%d")})
            tabela.append(linha)
            series[nome] = quadro({"preco": s}, "1990-01-01", 2)
        out["tabela"], out["series"] = tabela, series
        out["unidades"] = dict(zip(bm.commodity, bm.unidade))
    out["estoques"] = estoques_eia()
    out["curvas"] = curvas_eia()
    out["usda"] = bloco_usda()
    out["relacoes"] = relacoes(bm)
    return out


def estoques_eia() -> dict:
    """Estoque da última semana contra a faixa dos 5 anos anteriores na mesma semana do ano."""
    e = _csv(LIQ / "eia_estoques.csv")
    out = {}
    for serie in ("petroleo", "gas"):
        s = _serie(e[e.serie == serie], "valor") if len(e) else pd.Series(dtype=float)
        if s.empty:
            continue
        iso = s.index.isocalendar()  # ano e semana ISO: 01/01/2027 é da última semana de 2026
        df = pd.DataFrame({"v": s.values, "ano": iso.year.values.astype(int), "semana": iso.week.clip(upper=52).values.astype(int)}, index=s.index)
        ult_ano = df.ano.iloc[-1]
        hist = df[(df.ano >= ult_ano - 5) & (df.ano < ult_ano)]
        faixa = hist.groupby("semana").v.agg(["min", "max", "mean"])
        atual = df[df.ano == ult_ano]
        anterior = df[df.ano == ult_ano - 1]
        linhas = []
        for w in range(1, 53):
            a = atual[atual.semana == w].v
            p = anterior[anterior.semana == w].v
            f = faixa.loc[w] if w in faixa.index else None
            linhas.append([w, _r(a.iloc[-1], 0) if len(a) else None, _r(p.iloc[-1], 0) if len(p) else None,
                           *([_r(f["min"], 0), _r(f["max"], 0), _r(f["mean"], 0)] if f is not None else [None, None, None])])
        u = df.iloc[-1]
        media = faixa.loc[u.semana, "mean"] if u.semana in faixa.index else None
        out[serie] = {"colunas": ["semana", "atual", "ano_anterior", "min_5a", "max_5a", "media_5a"], "linhas": linhas,
                      "ano": int(ult_ano), "data": s.index[-1].strftime("%Y-%m-%d"), "valor": _r(u.v, 0),
                      "vs_media_5a": _r((u.v / media - 1) * 100, 1) if media else None,
                      "var_semana": _r(u.v - df.v.iloc[-2], 0) if len(df) > 1 else None,
                      "unidade": e[e.serie == serie].unidade.iloc[0]}
    return out


def _incl12(ult: pd.DataFrame) -> float | None:
    """Contrato do mesmo mês do ano seguinte ÷ primeiro contrato − 1, em %."""
    if ult.empty or ult.preco.iloc[0] <= 0:
        return None
    a, m = ult.vencimento.iloc[0].split("-")
    alvo = ult[ult.vencimento == f"{int(a) + 1}-{m}"]
    return _r((alvo.preco.iloc[0] / ult.preco.iloc[0] - 1) * 100, 2) if len(alvo) else None


def curvas_eia() -> dict:
    """Estrutura a termo: (4º contrato ÷ 1º contrato − 1) × 100. Positivo = contango; negativo = backwardation.

    Histórico de 2005 a abril de 2024: contratos de 1 a 4 meses publicados pela EIA (a EIA parou de publicá-los).
    Curva atual: contratos mensais no Yahoo (fonte não oficial), uma foto por dia de coleta a partir de dez/2026.
    As duas fontes não são somadas: a série da EIA termina onde termina, e a do Yahoo começa onde começa."""
    out: dict = {}
    f = _csv(LIQ / "eia_futuros.csv")
    for prod, g in (f.groupby("produto") if len(f) else []):
        p = g.pivot_table(index="data", columns="contrato", values="preco")
        p.index = pd.to_datetime(p.index)
        if not {1, 4} <= set(p.columns):
            continue
        p = p.dropna(subset=[1, 4])
        p = p[p[1] > 0]  # o WTI teve preço negativo em 20/04/2020; a razão não tem sentido aí
        incl = (p[4] / p[1] - 1) * 100
        out.setdefault(prod, {})["eia"] = {"serie": quadro({"inclinacao": incl.resample("W-FRI").last()}, "2005-01-01", 2),
                                          "fim": p.index[-1].strftime("%Y-%m-%d")}
    y = _csv(LIQ / "curvas_futuros.csv")
    for prod, g in (y.groupby("produto") if len(y) else []):
        g = g.sort_values(["data", "vencimento"])
        # Curva do dia: a data mais recente com pelo menos 4 vencimentos. Numa coleta de madrugada o Yahoo pode trazer
        # o preço novo de só alguns contratos; a página mostra então a última curva completa, com a data dela.
        cont = g.groupby("data").size()
        d_atual = cont[cont >= 4].index.max() if (cont >= 4).any() else g.data.max()
        ult = g[g.data == d_atual].sort_values("vencimento")
        hist = []
        for d, gd in g.groupby("data"):
            gd = gd.sort_values("vencimento")
            if len(gd) >= 4 and gd.preco.iloc[0] > 0:
                hist.append([d, _r((gd.preco.iloc[3] / gd.preco.iloc[0] - 1) * 100, 2)])
        out.setdefault(prod, {})["atual"] = {
            "data": ult.data.iloc[0], "vencimentos": ult.vencimento.tolist(), "precos": [_r(v, 2) for v in ult.preco],
            "inclinacao": _r((ult.preco.iloc[3] / ult.preco.iloc[0] - 1) * 100, 2) if len(ult) >= 4 and ult.preco.iloc[0] > 0 else None,
            "inclinacao_12m": _incl12(ult),
            "historico": hist}
    return out


def bloco_usda() -> dict:
    """Estoque final sobre consumo por safra e fatia do Brasil na produção e na exportação, em %."""
    u = _csv(LIQ / "usda_oferta_demanda.csv")
    if u.empty:
        return {}
    out = {}
    for prod, g in u.groupby("produto"):
        p = g.pivot_table(index="safra", columns="atributo", values="mundo")
        br = g.pivot_table(index="safra", columns="atributo", values="brasil")
        if not {"estoque_final", "consumo", "producao"} <= set(p.columns):
            continue
        eu = (p.estoque_final / p.consumo * 100)
        linhas = [[int(s), _r(p.producao.get(s), 0), _r(p.consumo.get(s), 0), _r(p.estoque_final.get(s), 0), _r(eu.get(s), 1),
                   _r(br.producao.get(s) / p.producao.get(s) * 100, 1) if "producao" in br and p.producao.get(s) else None,
                   _r(br.exportacao.get(s) / p.exportacao.get(s) * 100, 1) if "exportacao" in br and "exportacao" in p and p.exportacao.get(s) else None]
                  for s in p.index]
        out[prod] = {"colunas": ["safra", "producao", "consumo", "estoque_final", "estoque_uso", "brasil_producao", "brasil_exportacao"],
                     "linhas": linhas, "unidade": g.unidade.iloc[0]}
    return out


def relacoes(bm: pd.DataFrame) -> dict:
    """Correlação entre a variação em 12 meses de commodities em reais e a do IPCA de alimentação no domicílio e a da
    PTAX, com o IPCA defasado de 0, 3 e 6 meses. Descritiva: não mede causa."""
    if bm.empty:
        return {}
    ptax = mensal(_sgs(1))
    alim = _sgs(27864)
    if ptax.empty or alim.empty:
        return {}
    alim12 = ((1 + alim / 100).rolling(12).apply(np.prod, raw=True) - 1) * 100
    linhas = []
    for nome in ("Soja", "Milho", "Trigo", "Café arábica", "Petróleo Brent", "Minério de ferro"):
        s = _serie(bm[bm.commodity == nome], "preco")
        if s.empty:
            continue
        brl = (s * ptax.reindex(s.index)).dropna()
        v12 = (brl / brl.shift(12) - 1) * 100
        v12u = (s / s.shift(12) - 1) * 100
        df = pd.DataFrame({"brl": v12, "usd": v12u, "ptax": (ptax / ptax.shift(12) - 1) * 100}).loc["2007-01-01":]
        corr = {f"ipca_lag{k}": _r(df.brl.corr(alim12.shift(-k).reindex(df.index)), 2) for k in (0, 3, 6)}
        linhas.append({"nome": nome, "ptax": _r(df.usd.corr(df.ptax), 2), **corr,
                       "n": int(df.brl.notna().sum()), "desde": df.dropna().index[0].strftime("%Y-%m") if len(df.dropna()) else None})
    return {"linhas": linhas}


def montar() -> dict:
    cfg = json.loads(CONF.read_text(encoding="utf-8")) if CONF.exists() else {}
    return {"gerado_com": hoje_brasilia().isoformat(), "bancos_centrais": bloco_bancos_centrais(),
            "condicoes": bloco_condicoes(), "fluxos": bloco_fluxos(), "cot": bloco_cot(),
            "commodities": bloco_commodities(), "cfg": cfg}


if __name__ == "__main__":
    d = montar()
    print(json.dumps({k: (list(v) if isinstance(v, dict) else v) for k, v in d.items() if k != "cfg"}, ensure_ascii=False)[:3000])
