"""Global Macro (etapa 07): cálculos da aba "Global Macro – EUA, fiscal americano e comparações" da página Exterior.

Lê só arquivos já coletados:
- dados/macro/externo_fred.csv (FRED; scripts/coleta/macro.py), data/sofr.csv, dados/macro/inflacao_paises.csv e
  juros_bancos_centrais.csv (BIS), dados/fiscal/fmi_pares.csv (FMI) e dados/macro/bcb_sgs.csv (desemprego do Brasil);
- dados/global/*.csv (scripts/coleta/global_macro.py): Tesouro americano (Fiscal Data e TIC), OCDE/Eurostat, BIS, FMI e Banco Mundial.
Nada é estimado no lugar de um dado ausente: indicador sem fonte para um país fica vazio, com o motivo na página.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import re

import numpy as np
import pandas as pd

from comum import hoje_brasilia, inflacao_paises, var_meses  # noqa: E402
from economia_painel import _r, tab  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
MACRO = RAIZ / "dados" / "macro"
GLOBAL = RAIZ / "dados" / "global"
CONF = RAIZ / "config" / "global_macro.json"

# economia: (nome, ISO2 do BIS, código do FMI nos pares fiscais)
PAISES = {"USA": ("EUA", "US", "USA"), "EA20": ("Zona do Euro", "XM", None), "CHN": ("China", "CN", "CHN"), "JPN": ("Japão", "JP", "JPN"),
          "GBR": ("Reino Unido", "GB", "GBR"), "BRA": ("Brasil", "BR", "BRA"), "MEX": ("México", "MX", "MEX"), "CHL": ("Chile", "CL", "CHL"),
          "COL": ("Colômbia", "CO", "COL"), "IND": ("Índia", "IN", "IND")}
PRIORITARIOS = ["USA", "EA20", "CHN", "JPN", "GBR", "BRA"]


def _csv(caminho: Path, **kw) -> pd.DataFrame:
    return pd.read_csv(caminho, **kw) if caminho.exists() else pd.DataFrame()


_FRED: pd.DataFrame | None = None


def fred(cod: str) -> pd.Series:
    global _FRED
    if _FRED is None:
        _FRED = _csv(MACRO / "externo_fred.csv")
    if _FRED.empty:
        return pd.Series(dtype=float)
    d = _FRED[_FRED.codigo == cod]
    s = pd.Series(pd.to_numeric(d.valor, errors="coerce").values, index=pd.to_datetime(d.data)).sort_index()
    return s[~s.index.duplicated(keep="last")].dropna()


def mensal(s: pd.Series, como: str = "mean") -> pd.Series:
    return s.resample("MS").agg(como).dropna() if len(s) else s


def yoy(s: pd.Series) -> pd.Series:
    """Variação em 12 meses, em %."""
    return var_meses(s)


def anualizada_3m(s: pd.Series) -> pd.Series:
    """Variação de 3 meses levada a 12 meses: [(x_t / x_{t−3})^4 − 1] × 100. Os índices de preço já vêm com ajuste sazonal."""
    return ((1 + var_meses(s, 3) / 100) ** 4 - 1) * 100


def quadro(series: dict[str, pd.Series], desde: str, n: int = 2) -> dict:
    df = pd.DataFrame({k: v for k, v in series.items() if len(v)})
    if df.empty:
        return {"colunas": ["data"], "linhas": []}
    df = df.loc[desde:].dropna(how="all").reset_index(names="data")
    df["data"] = df.data.dt.strftime("%Y-%m-%d")
    return tab(df, ["data", *[c for c in series if c in df.columns]], n)


def _ult(s: pd.Series):
    s = s.dropna()
    return [s.index[-1].strftime("%Y-%m-%d"), _r(s.iloc[-1], 3)] if len(s) else None


# ---------------------------------------------------------------- EUA detalhado
def decisoes_fed() -> list[list]:
    """Mudanças da meta do Fed: alvo único (DFEDTAR) até 15/12/2008 e banda (DFEDTARL–DFEDTARU) depois.

    O FRED só registra os dias em que a meta mudou; reuniões sem mudança não aparecem."""
    alvo, lo, hi = fred("DFEDTAR"), fred("DFEDTARL"), fred("DFEDTARU")
    ant = pd.DataFrame({"lo": alvo, "hi": alvo}).loc[:"2008-12-15"]
    nov = pd.DataFrame({"lo": lo, "hi": hi}).dropna()
    d = pd.concat([ant, nov]).sort_index()
    d = d[~d.index.duplicated(keep="last")]
    if d.empty:
        return []
    meio = (d.lo + d.hi) / 2
    mud = meio.diff()
    out = []
    for dt in mud[mud.abs() > 1e-9].index:
        out.append([dt.strftime("%Y-%m-%d"), _r(d.lo[dt], 2), _r(d.hi[dt], 2), int(round(mud[dt] * 100))])
    return out


def bloco_eua() -> dict:
    """Fed, SOFR, curva de Treasuries, inflação, emprego e crédito dos EUA, com as contas de 12 meses e de 3 meses anualizados."""
    out: dict = {}
    dec = decisoes_fed()
    out["fed_decisoes"] = dec
    sofr = _csv(RAIZ / "data" / "sofr.csv")
    s_sofr = pd.Series(pd.to_numeric(sofr.valor, errors="coerce").values, index=pd.to_datetime(sofr.data)).sort_index().dropna() if not sofr.empty else pd.Series(dtype=float)
    s_sofr = s_sofr[~s_sofr.index.duplicated(keep="last")]
    dff, lo, hi = fred("DFF"), fred("DFEDTARL"), fred("DFEDTARU")
    out["curtos"] = quadro({"lo": lo, "hi": hi, "dff": dff, "sofr": s_sofr}, "2018-04-01", 2)
    dif = ((s_sofr - dff) * 100).dropna()
    out["sofr_menos_dff"] = quadro({"bps": dif}, "2018-04-01", 0)

    # curva nominal, real (TIPS) e inflação implícita; o breakeven de 30 anos é calculado (nominal − real), os outros vêm do FRED
    nom = {k: fred(c) for k, c in (("n2", "DGS2"), ("n5", "DGS5"), ("n10", "DGS10"), ("n30", "DGS30"))}
    real = {k: fred(c) for k, c in (("r5", "DFII5"), ("r10", "DFII10"), ("r30", "DFII30"))}
    bei = {"b5": fred("T5YIE"), "b10": fred("T10YIE"), "b30": (nom["n30"] - real["r30"]).dropna(), "f5y5y": fred("T5YIFR")}
    todas = {**nom, **real, **bei}
    out["curva_mensal"] = quadro({k: mensal(v) for k, v in todas.items()}, "2003-01-01", 2)
    ult = {}
    for k, v in todas.items():
        u = _ult(v)
        if u:
            ult[k] = u
    out["curva_ultimos"] = ult

    # inflação: CPI e PCE, cheio e núcleo, 12 meses e 3 meses anualizados
    idx = {"cpi": fred("CPIAUCSL"), "cpi_nucleo": fred("CPILFESL"), "pce": fred("PCEPI"), "pce_nucleo": fred("PCEPILFE")}
    out["inflacao_12m"] = quadro({k: yoy(v) for k, v in idx.items()}, "2000-01-01", 2)
    out["inflacao_3m"] = quadro({k: anualizada_3m(v) for k, v in idx.items()}, "2010-01-01", 2)

    # trabalho
    vagas, desemp, quits, contrat, sal = fred("JTSJOL"), fred("UNEMPLOY"), fred("JTSQUR"), fred("JTSHIL"), fred("CES0500000003")
    razao = (vagas / desemp.reindex(vagas.index)).dropna()
    out["trabalho"] = quadro({"vagas_por_desempregado": razao, "quits": quits, "salario_12m": yoy(sal)}, "2001-01-01", 2)
    out["jolts_nivel"] = quadro({"vagas": vagas / 1e3, "contratacoes": contrat / 1e3, "desempregados": desemp / 1e3}, "2001-01-01", 2)

    # atividade e crédito (12 meses), utilização da capacidade em nível
    out["atividade_12m"] = quadro({"consumo_real": yoy(fred("PCEC96")), "producao": yoy(fred("INDPRO")),
                                   "credito_empresas": yoy(fred("BUSLOANS")), "credito_consumidor": yoy(fred("TOTALSL"))}, "2008-01-01", 2)
    out["capacidade"] = quadro({"tcu": fred("TCU")}, "2000-01-01", 1)
    return out


# ---------------------------------------------------------------- fiscal americano
def _pib_anual() -> pd.Series:
    """PIB nominal dos últimos 4 trimestres (média do anualizado), por trimestre, US$ bilhões."""
    g = fred("GDP")
    return g.rolling(4).mean().dropna() if len(g) else g


def _pib_para(datas: pd.DatetimeIndex) -> pd.Series:
    """PIB anual (4 trimestres) conhecido em cada data: o do último trimestre já publicado até ali (sem olhar o futuro)."""
    p = _pib_anual()
    if not len(p):
        return pd.Series(np.nan, index=datas)
    # o trimestre de referência começa no primeiro dia; o dado vale a partir do fim do trimestre
    p.index = p.index + pd.offsets.QuarterEnd(0)
    return p.reindex(p.index.union(datas)).ffill().reindex(datas)


def bloco_fiscal() -> dict:
    """Dívida, déficit, juros e caixa do Tesouro dos EUA, em US$ trilhões e em % do PIB (média dos 4 últimos trimestres encerrados)."""
    out: dict = {}
    dv = _csv(GLOBAL / "tesouro_divida.csv")
    if not dv.empty:
        s = dv.assign(data=pd.to_datetime(dv.data)).set_index("data").sort_index()
        m = s.resample("ME").last().dropna(subset=["divida_total"])
        pib = _pib_para(m.index)
        q = m[m.index.month.isin([3, 6, 9, 12])]
        pq = pib.reindex(q.index)
        out["divida_tri"] = quadro({"total": m.divida_total / 1e3, "publico": m.divida_publico / 1e3}, "2000-01-01", 2)
        out["divida_pib"] = quadro({"total": q.divida_total / pq * 100, "publico": q.divida_publico / pq * 100}, "2000-01-01", 1)
        out["divida_ultima"] = {"data": s.index.max().strftime("%Y-%m-%d"), "total": _r(s.divida_total.dropna().iloc[-1] / 1e3, 3),
                                "publico": _r(s.divida_publico.dropna().iloc[-1] / 1e3, 3) if s.divida_publico.notna().any() else None,
                                "pib_ref": _r(pib.dropna().iloc[-1] / 1e3, 3) if pib.notna().any() else None}

    mts = _csv(GLOBAL / "tesouro_mts.csv")
    jr = _csv(GLOBAL / "tesouro_juros.csv")
    if not mts.empty:
        t = mts.assign(mes=pd.to_datetime(mts.mes)).set_index("mes").sort_index()
        doze = t[["receitas", "despesas", "deficit"]].rolling(12).sum().dropna()
        fim = doze.index + pd.offsets.MonthEnd(0)
        pib = pd.Series(_pib_para(pd.DatetimeIndex(fim)).values, index=doze.index)
        out["mts_12m"] = quadro({k: doze[k] for k in doze}, "2016-01-01", 1)
        out["mts_pib"] = quadro({k: doze[k] / pib * 100 for k in doze}, "2016-01-01", 2)
        if not jr.empty:
            j = jr[jr.categoria == "INTEREST EXPENSE ON PUBLIC ISSUES"]
            js = pd.Series(j.valor.values, index=pd.to_datetime(j.mes)).sort_index()
            js = js[~js.index.duplicated(keep="last")]
            j12 = js.rolling(12).sum().dropna()
            pibj = pd.Series(_pib_para(pd.DatetimeIndex(j12.index + pd.offsets.MonthEnd(0))).values, index=j12.index)
            out["juros_12m"] = quadro({"juros": j12, "pct_receitas": (j12 / doze.receitas.reindex(j12.index) * 100), "pct_pib": j12 / pibj * 100}, "2011-01-01", 2)
        out["mts_ultimo"] = t.index.max().strftime("%Y-%m-%d")

    tx = _csv(GLOBAL / "tesouro_taxa_media.csv")
    if not tx.empty:
        nomes = {"Total Marketable": "total", "Treasury Bills": "bills", "Treasury Notes": "notes", "Treasury Bonds": "bonds",
                 "Treasury Inflation-Protected Securities (TIPS)": "tips", "Treasury Floating Rate Notes (FRN)": "frn"}
        ser = {}
        for nome, k in nomes.items():
            d = tx[tx.titulo == nome]
            if len(d):
                s = pd.Series(d.taxa.values, index=pd.to_datetime(d.mes)).sort_index()
                ser[k] = s[~s.index.duplicated(keep="last")]
        out["taxa_media"] = quadro(ser, "2001-01-01", 3)

    out.update(bloco_leiloes())
    out.update(bloco_estrangeiros(dv))
    return out


PRAZOS_PADRAO = [2, 3, 5, 7, 10, 20, 30]


def _anos(term: str) -> float | None:
    a = re.search(r"(\d+)-Year", str(term))
    m = re.search(r"(\d+)-Month", str(term))
    if not a and not m:
        return None
    return (int(a.group(1)) if a else 0) + (int(m.group(1)) / 12 if m else 0)


def classe_leilao(r) -> str:
    if str(r.get("inflation_index_security")) == "Yes":
        return "TIPS"
    if str(r.get("floating_rate")) == "Yes":
        return "FRN"
    return {"Bill": "Bills", "CMB": "Bills", "Note": "Notes", "Bond": "Bonds"}.get(str(r.get("security_type")), "Outros")


def prazo_pt(t: str) -> str:
    """Prazo da base em português: "19-Year 11-Month" vira "19 anos e 11 meses"."""
    nomes = {"Year": ("ano", "anos"), "Month": ("mês", "meses"), "Week": ("semana", "semanas"), "Day": ("dia", "dias")}
    return " e ".join(f"{n} {nomes[u][n != '1']}" for n, u in re.findall(r"(\d+)-(Year|Month|Week|Day)", str(t))) or str(t)


def titulo_leilao(r) -> str:
    """Nome padronizado: reaberturas (ex.: 9 anos e 10 meses) vão para o prazo de emissão mais próximo (10 anos)."""
    c = classe_leilao(r)
    if c == "Bills":
        return f"Bill {prazo_pt(r.security_term)}"
    a = _anos(r.security_term)
    if a is None:
        return f"{c} {prazo_pt(r.security_term)}"
    p = min(PRAZOS_PADRAO, key=lambda x: abs(x - a))
    return f"{'TIPS' if c == 'TIPS' else 'FRN' if c == 'FRN' else 'Treasury'} {p} anos"


def meses_incompletos(datas: pd.Series) -> set:
    """Há leilão toda semana: mais de 7 dias sem nenhum é buraco na coleta, e o total dos meses tocados sairia menor do que foi."""
    d = sorted(pd.to_datetime(datas).unique())
    return {m for a, b in zip(d, d[1:]) if (b - a) > pd.Timedelta(days=7)
            for m in pd.period_range(pd.Timestamp(a), pd.Timestamp(b), freq="M").to_timestamp()}


def bloco_leiloes() -> dict:
    """Leilões de Treasuries: demanda contra a média dos 6 anteriores do mesmo título e emissão mensal por tipo."""
    d = _csv(GLOBAL / "tesouro_leiloes.csv")
    if d.empty:
        return {}
    d = d.copy()
    d["data"] = pd.to_datetime(d.auction_date)
    d["classe"] = d.apply(classe_leilao, axis=1)
    d["titulo"] = d.apply(titulo_leilao, axis=1)
    d["indiretos"] = d.indirect_bidder_accepted / d.comp_accepted * 100
    d["dealers"] = d.primary_dealer_accepted / d.comp_accepted * 100
    d = d.sort_values("data")
    # comparação com a média dos 6 leilões anteriores do mesmo título (só passado)
    for c in ("bid_to_cover_ratio", "indiretos"):
        d[c + "_med6"] = d.groupby("titulo")[c].transform(lambda x: x.shift(1).rolling(6, min_periods=3).mean())
    cupons = d[d.classe.isin(["Notes", "Bonds", "TIPS", "FRN"])].tail(20).iloc[::-1]
    linhas = [[r.data.strftime("%Y-%m-%d"), r.titulo, "sim" if r.reopening == "Yes" else "não", _r(r.offering_amt, 1),
               _r(r.high_yield if pd.notna(r.high_yield) else r.high_discnt_rate, 3), _r(r.bid_to_cover_ratio, 2), _r(r.bid_to_cover_ratio_med6, 2),
               _r(r.indiretos, 1), _r(r.indiretos_med6, 1), _r(r.dealers, 1)] for r in cupons.itertuples()]
    m = d[d.data >= "2015-01-01"].assign(mes=lambda x: x.data.dt.to_period("M").dt.to_timestamp())
    emis = m.pivot_table(index="mes", columns="classe", values="total_accepted", aggfunc="sum").fillna(0.0)
    emis = emis.reindex(columns=[c for c in ["Bills", "Notes", "Bonds", "TIPS", "FRN"] if c in emis.columns])
    emis = emis[~emis.index.isin(meses_incompletos(d[d.data >= "2015-01-01"].data))]
    em = emis.reset_index(names="data")
    em["data"] = em.data.dt.strftime("%Y-%m-%d")
    out = {"leiloes_cupom": {"colunas": ["Data", "Título", "Reabertura", "Ofertado (US$ bi)", "Taxa (%)", "Bid-to-cover", "Média dos 6 anteriores",
                                         "Indiretos (% do competitivo)", "Média dos 6 anteriores (indiretos)", "Primary dealers (%)"], "linhas": linhas},
           "emissoes_mes": tab(em, ["data", *emis.columns], 1), "leiloes_ultima_data": d.data.max().strftime("%Y-%m-%d")}
    a = _csv(GLOBAL / "tesouro_leiloes_anunciados.csv")
    if not a.empty:
        a = a.assign(titulo=a.apply(titulo_leilao, axis=1))
        out["leiloes_anunciados"] = [[r.auction_date, r.titulo, prazo_pt(r.security_term), "sim" if r.reopening == "Yes" else "não",
                                      _r(r.offering_amt, 1) if pd.notna(r.offering_amt) else None, r.announcemt_date if pd.notna(r.announcemt_date) else None]
                                     for r in a.itertuples()]
    return out


AGREGADOS_TIC = ("Grand Total", "All Other", "Of Which")
NOMES_TIC = {"Japan": "Japão", "United Kingdom": "Reino Unido", "China, Mainland": "China", "Belgium": "Bélgica", "Luxembourg": "Luxemburgo",
             "Cayman Islands": "Ilhas Cayman", "Canada": "Canadá", "France": "França", "Ireland": "Irlanda", "Taiwan": "Taiwan",
             "Switzerland": "Suíça", "India": "Índia", "Hong Kong": "Hong Kong", "Brazil": "Brasil", "Singapore": "Cingapura",
             "Norway": "Noruega", "Saudi Arabia": "Arábia Saudita", "Korea, South": "Coreia do Sul", "Bermuda": "Bermudas",
             "United Arab Emirates": "Emirados Árabes Unidos", "Germany": "Alemanha", "Israel": "Israel", "Thailand": "Tailândia",
             "Mexico": "México", "Philippines": "Filipinas", "Australia": "Austrália", "Netherlands": "Países Baixos"}


def bloco_estrangeiros(dv: pd.DataFrame) -> dict:
    """Quem tem Treasuries fora dos EUA (TIC, US$ bilhões), variação em 12 meses e fatia estrangeira da dívida."""
    out: dict = {}
    t = _csv(GLOBAL / "tic_detentores.csv")
    if not t.empty:
        ult = t.mes.max()
        ant = (pd.Timestamp(ult) - pd.DateOffset(years=1)).strftime("%Y-%m-%d")
        a = t[t.mes == ult].set_index("pais").valor
        b = t[t.mes == ant].set_index("pais").valor
        paises = a[[not p.startswith(AGREGADOS_TIC) for p in a.index]].sort_values(ascending=False).head(12)
        out["tic_paises"] = [[NOMES_TIC.get(p, p), _r(v, 1), _r(v - b[p], 1) if p in b.index else None] for p, v in paises.items()]
        out["tic_mes"] = ult
        tot = a.get("Grand Total")
        ofi = a.get("Of Which: Foreign Official")
        out["tic_total"] = {"total": _r(tot, 1), "oficial": _r(ofi, 1), "total_12m": _r(tot - b.get("Grand Total"), 1) if tot is not None and "Grand Total" in b.index else None}
    est = fred("FDHBFIN")
    if len(est) and not dv.empty:
        s = dv.assign(data=pd.to_datetime(dv.data)).set_index("data").sort_index().divida_publico.dropna()
        fim = est.index + pd.offsets.QuarterEnd(0)
        pub = s.reindex(s.index.union(fim)).ffill().reindex(fim)
        part = pd.Series((est.values / pub.values) * 100, index=est.index).dropna()
        out["estrangeiros_pct"] = quadro({"pct": part, "trilhoes": est / 1e3}, "2000-01-01", 2)
    return out


# ---------------------------------------------------------------- comparações
def _serie_bis(arq: str, col: str, iso2: str) -> pd.Series:
    d = inflacao_paises(MACRO) if arq == "inflacao_paises.csv" else _csv(MACRO / arq)
    if d.empty:
        return pd.Series(dtype=float)
    d = d[d.pais == iso2]
    s = pd.Series(d[col].values, index=pd.to_datetime(d.mes)).sort_index()
    return s[~s.index.duplicated(keep="last")].dropna()


def _indicador(df: pd.DataFrame, pais: str, ind: str) -> pd.Series:
    if df.empty:
        return pd.Series(dtype=float)
    d = df[(df.pais == pais) & (df.indicador == ind)]
    s = pd.Series(d.valor.values, index=pd.to_datetime(d.periodo)).sort_index()
    return s[~s.index.duplicated(keep="last")].dropna()


def _juro10_brasil() -> list | None:
    """Prefixada de 10 anos da ANBIMA. A série da OCDE para o Brasil é a TJLP (SGS 256), não um título de 10 anos."""
    from macro_painel import completar_ettj
    e = completar_ettj(pd.read_csv(RAIZ / "dados" / "anbima" / "ettj.csv", dtype={"data": str}))
    e = e[e.dias_uteis == 2520].dropna(subset=["nominal"]).sort_values("data")
    return [e.data.iloc[-1], _r(e.nominal.iloc[-1], 2)] if len(e) else None


def _juro_basico_recente() -> dict[str, list]:
    """Última decisão de EUA (meio da banda, como no BIS), Zona do Euro e Brasil. O BIS é mensal e só fecha o mês depois que ele acaba."""
    hoje, out = hoje_brasilia().isoformat(), {}
    if dec := decisoes_fed():
        out["USA"] = [dec[-1][0], _r((dec[-1][1] + dec[-1][2]) / 2, 3)]
    eu, sgs = _csv(MACRO / "zona_euro_bce.csv"), _csv(MACRO / "bcb_sgs.csv")
    for pais, d in (("EA20", eu[eu.serie == "dfr"] if len(eu) else eu), ("BRA", sgs[sgs.codigo == 432] if len(sgs) else sgs)):
        d = d[d.data.astype(str) <= hoje].sort_values("data") if len(d) else d
        if len(d):
            out[pais] = [str(d.data.iloc[-1]), _r(float(d.valor.iloc[-1]), 3)]
    return out


def _producao_brasil() -> pd.Series:
    """PIM do IBGE, com ajuste sazonal: a mesma conta da OCDE, que chega um mês depois."""
    d = _csv(MACRO / "atividade_ibge.csv")
    d = d[d.pesquisa == "Produção industrial (PIM)"] if len(d) else d
    s = var_meses(d.set_index("data").indice_sa) if len(d) else pd.Series(dtype=float)
    return pd.Series(s.values, index=pd.to_datetime(s.index))


def _desemprego_brasil() -> pd.Series:
    d = _csv(MACRO / "bcb_sgs.csv")
    if d.empty:
        return pd.Series(dtype=float)
    d = d[d.codigo == 24369]
    s = pd.Series(d.valor.values, index=pd.to_datetime(d.data)).sort_index()
    return s[~s.index.duplicated(keep="last")].dropna()


COLUNAS_COMP = [("juro_basico", "Juro básico", "% a.a.", "BIS"), ("inflacao", "Inflação 12 meses", "%", "BIS, completado por BLS, IBGE, Eurostat e OCDE"),
                ("juro_real", "Juro real ex-post", "% a.a.", "cálculo do site (BIS)"), ("juro_10a", "Juro de 10 anos", "% a.a.", "OCDE; Brasil: curva prefixada da ANBIMA"),
                ("pib", "PIB contra 1 ano antes", "%", "OCDE / Eurostat"), ("producao", "Produção industrial, 12 meses", "%", "OCDE; Brasil: IBGE"),
                ("desemprego", "Desemprego", "%", "OCDE / Eurostat / IBGE"), ("credito", "Crédito ao setor privado", "% do PIB", "BIS"),
                ("conta_corrente", "Conta corrente", "% do PIB", "FMI (estimativa do ano)"), ("divida", "Dívida bruta do governo", "% do PIB", "FMI (estimativa do ano)"),
                ("reservas", "Reservas internacionais", "US$ bi", "Banco Mundial"), ("moeda_12m", "Moeda contra o dólar, 12 meses", "%", "BIS"),
                ("cambio_real_12m", "Câmbio real efetivo, 12 meses", "%", "BIS")]


def bloco_comparacoes() -> dict:
    """Tabela e séries que comparam os países: juro, inflação, juro real, atividade, crédito, câmbio, reservas e dívida."""
    pi = _csv(GLOBAL / "paises_indicadores.csv")
    cred = _csv(GLOBAL / "bis_credito_privado.csv")
    fx = _csv(GLOBAL / "bis_cambio.csv")
    reer = _csv(GLOBAL / "bis_cambio_real.csv")
    fmi = _csv(GLOBAL / "fmi_global.csv")
    pares = _csv(RAIZ / "dados" / "fiscal" / "fmi_pares.csv")
    res = _csv(GLOBAL / "bm_reservas.csv")
    ano = hoje_brasilia().year
    recente = _juro_basico_recente()
    linhas, series_moeda, series_reer, series_cred, series_jreal = [], {}, {}, {}, {}
    for cod, (nome, iso2, cod_fmi) in PAISES.items():
        cel: dict[str, list | None] = {}
        jb, inf = _serie_bis("juros_bancos_centrais.csv", "taxa", iso2), _serie_bis("inflacao_paises.csv", "inflacao", iso2)
        cel["juro_basico"], cel["inflacao"] = _ult(jb), _ult(inf)
        jr = (((1 + jb / 100) / (1 + inf.reindex(jb.index) / 100) - 1) * 100).dropna()
        cel["juro_real"] = _ult(jr)
        if cod in recente and len(jb) and recente[cod][0] > jb.index[-1].strftime("%Y-%m-%d"):
            cel["juro_basico"] = recente[cod]
            if len(inf):
                cel["juro_real"] = [inf.index[-1].strftime("%Y-%m-%d"), _r(((1 + recente[cod][1] / 100) / (1 + inf.iloc[-1] / 100) - 1) * 100, 2)]
        if cod in PRIORITARIOS:
            series_jreal[cod] = jr
        cel["juro_10a"] = _juro10_brasil() if cod == "BRA" else _ult(_indicador(pi, cod, "juro_10a"))
        cel["pib"] = _ult(_indicador(pi, cod, "pib_aa"))
        cel["producao"] = _ult(_producao_brasil() if cod == "BRA" else _indicador(pi, cod, "producao_industrial"))
        de = _desemprego_brasil() if cod == "BRA" else _indicador(pi, cod, "desemprego")
        cel["desemprego"] = _ult(de)
        if not cred.empty:
            c = cred[cred.pais == cod]
            s = pd.Series(c.valor.values, index=pd.to_datetime(c.trimestre)).sort_index()
            cel["credito"] = _ult(s)
            series_cred[cod] = s
        if not fmi.empty:
            f = fmi[(fmi.pais == cod) & (fmi.indicador == "conta_corrente") & (fmi.ano == ano)]
            cel["conta_corrente"] = [f"{ano}-12-31", _r(f.valor.iloc[-1], 1)] if len(f) else None
        dvp = None
        if cod_fmi and not pares.empty:
            f = pares[(pares.pais == cod_fmi) & (pares.indicador == "divida_bruta") & (pares.ano == ano)]
            dvp = [f"{ano}-12-31", _r(f.valor.iloc[-1], 1)] if len(f) else None
        elif cod == "EA20" and not fmi.empty:
            f = fmi[(fmi.pais == "EA20") & (fmi.indicador == "divida_bruta") & (fmi.ano == ano)]
            dvp = [f"{ano}-12-31", _r(f.valor.iloc[-1], 1)] if len(f) else None
        cel["divida"] = dvp
        if not res.empty:
            r = res[res.pais == cod].dropna(subset=["reservas"]).sort_values("ano")
            cel["reservas"] = [f"{int(r.ano.iloc[-1])}-12-31", _r(r.reservas.iloc[-1], 1)] if len(r) else None
        if not fx.empty and cod != "USA":
            x = fx[fx.pais == cod]
            s = pd.Series(x.por_dolar.values, index=pd.to_datetime(x.mes)).sort_index()
            s = s[~s.index.duplicated(keep="last")].dropna()
            if len(s) > 12:
                cel["moeda_12m"] = [s.index[-1].strftime("%Y-%m-%d"), _r((s.iloc[-13] / s.iloc[-1] - 1) * 100, 1)]  # + = moeda local valorizou
                base = s.loc["2020-01-01":"2020-01-31"]
                if len(base):
                    series_moeda[cod] = (base.iloc[0] / s) * 100  # dólares por unidade da moeda local, jan/2020 = 100
        if not reer.empty:
            x = reer[reer.pais == cod]
            s = pd.Series(x.indice.values, index=pd.to_datetime(x.mes)).sort_index()
            s = s[~s.index.duplicated(keep="last")].dropna()
            if len(s) > 12:
                cel["cambio_real_12m"] = [s.index[-1].strftime("%Y-%m-%d"), _r((s.iloc[-1] / s.iloc[-13] - 1) * 100, 1)]
                series_reer[cod] = s
        linhas.append({"pais": cod, "nome": nome, "celulas": cel})
    # série por indicador e país (para o gráfico "compare um indicador")
    por_ind = {}
    for ind in ("desemprego", "pib_aa", "pib_tt", "producao_industrial", "juro_10a", "juro_3m"):
        ser = {}
        for cod in PAISES:
            s = {"desemprego": _desemprego_brasil, "producao_industrial": _producao_brasil}.get(ind if cod == "BRA" else "", lambda: _indicador(pi, cod, ind))()
            if len(s) and (cod, ind) != ("BRA", "juro_10a"):  # a série da OCDE para o Brasil é a TJLP
                ser[cod] = s
        por_ind[ind] = quadro(ser, "2005-01-01", 2)
    # números anuais do FMI, com as projeções; a Zona do Euro vem de outra coleta porque o arquivo dos pares só tem países
    for ind, no_par in (("inflacao_media", "inflacao"), ("resultado_nominal", "nominal")):
        ser = {}
        for cod, (_, _, cod_fmi) in PAISES.items():
            f = pares[(pares.pais == cod_fmi) & (pares.indicador == no_par)] if cod_fmi else fmi[(fmi.pais == cod) & (fmi.indicador == ind)]
            if len(f):
                f = f.drop_duplicates("ano", keep="last")
                ser[cod] = pd.Series(f.valor.astype(float).values, index=pd.to_datetime(f.ano.astype(int).astype(str) + "-12-31"))
        por_ind[ind] = quadro(ser, "2005-01-01", 1)
    return {"paises": {k: v[0] for k, v in PAISES.items()}, "colunas": [{"id": i, "nome": n, "unidade": u, "fonte": f} for i, n, u, f in COLUNAS_COMP],
            "tabela": linhas, "moedas": quadro(series_moeda, "2015-01-01", 1), "cambio_real": quadro(series_reer, "2010-01-01", 1),
            "credito": quadro(series_cred, "2000-01-01", 1), "juro_real": quadro(series_jreal, "2010-01-01", 2), "por_indicador": por_ind, "ano_fmi": ano}


def montar() -> dict:
    global _FRED
    _FRED = None
    cfg = json.loads(CONF.read_text(encoding="utf-8")) if CONF.exists() else {}
    import extra_painel
    return {"gerado_com": hoje_brasilia().isoformat(), "eua": bloco_eua(), "fiscal": bloco_fiscal(), "comparacoes": bloco_comparacoes(), "extra": extra_painel.eua(),
            "cfg": {k: v for k, v in cfg.items() if not k.startswith("_")}}


if __name__ == "__main__":
    import time as _t
    t0 = _t.time()
    o = montar()
    for k in ("eua", "fiscal"):
        print(k, {kk: (len(v["linhas"]) if isinstance(v, dict) and "linhas" in v else (len(v) if isinstance(v, list) else v)) for kk, v in o[k].items()})
    c = o["comparacoes"]
    for l in c["tabela"]:
        print(l["nome"], {k: (v[1] if v else None) for k, v in l["celulas"].items()})
    print(f"{_t.time() - t0:.1f}s, {len(json.dumps(o)) / 1e3:.0f} kB")
