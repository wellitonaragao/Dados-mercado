"""Quant Lab (etapa 11): monta a base de séries que o laboratório carrega sob demanda (docs/quantlab.json).

Nada é coletado aqui: todas as séries vêm de arquivos que o site já guarda em dados/ e data/. Cada série leva fonte,
arquivo de origem, unidade, natureza (preço, taxa, índice, variação ou categoria), frequência, se a fonte é oficial e se
a exportação dos dados brutos é permitida (o mesmo critério de config/catalogo/series.json).
Dados ausentes ficam ausentes (null): nada é preenchido com zero, com o valor anterior ou com estimativa.
As contas estatísticas rodam no navegador (scripts/tela/avulsos/quantlab_nucleo.js), sobre esta base.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import math
from datetime import date

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "dados"
DATA = RAIZ / "data"
CONFIG = RAIZ / "config" / "quantlab.json"
INICIO_D = "2000-01-01"
INICIO_M = "1995-01"
FALHAS: list[str] = []


def cfg() -> dict:
    return json.loads(CONFIG.read_text(encoding="utf-8"))


def exportacao_por_arquivo() -> dict:
    s = json.loads((RAIZ / "config" / "catalogo" / "series.json").read_text(encoding="utf-8"))["series"]
    return {x["arquivo"]: bool(x.get("exportacao_liberada")) for x in s}


def seguro(nome, f, *a, **kw):
    try:
        return f(*a, **kw)
    except Exception as e:  # noqa: BLE001 — uma série com problema não derruba as outras
        FALHAS.append(f"{nome}: {type(e).__name__}: {e}")
        return None


# ------------------------------------------------------------------ leitores (devolvem pd.Series indexada por data ISO)
_cache: dict = {}


def _csv(rel: str, **kw) -> pd.DataFrame:
    if rel not in _cache:
        _cache[rel] = pd.read_csv(RAIZ / rel, **kw)
    return _cache[rel]


def fred(cod: str) -> pd.Series:
    f = _csv("dados/macro/externo_fred.csv", dtype={"codigo": str})
    s = f[f.codigo == cod].set_index("data")["valor"].astype(float)
    return s[~s.index.duplicated(keep="last")].sort_index()


def sgs(cod: int) -> pd.Series:
    f = _csv("dados/macro/bcb_sgs.csv")
    s = f[f.codigo == cod].set_index("data")["valor"].astype(float)
    return s[~s.index.duplicated(keep="last")].sort_index()


def yahoo(tk: str) -> pd.Series:
    f = _csv("dados/macro/mercados_globais.csv")
    return f.set_index("data")[tk].astype(float).dropna().sort_index()


def anbima_indice(arq: str, nome: str) -> pd.Series:
    f = _csv(arq, usecols=["indice", "data", "numero_indice"])
    s = f[f.indice == nome].set_index("data")["numero_indice"].astype(float)
    return s[~s.index.duplicated(keep="last")].sort_index().dropna()


def data_csv(nome: str) -> pd.Series:
    f = _csv(f"data/{nome}")
    return f.set_index("data")["valor"].astype(float).sort_index()


def cdi_indice() -> pd.Series:
    r = data_csv("cdi_diario.csv")  # taxa do dia em %
    return (1 + r / 100).cumprod() * 100


_V = None


def vertices() -> pd.DataFrame:
    global _V
    if _V is None:
        import renda_fixa as rf
        _V = rf.vertices_historicos(rf.ler_ajustes())
    return _V


def di(du: int) -> pd.Series:
    return vertices()[du].dropna()


def ntnb_constante(anos: float) -> pd.Series:
    """Taxa indicativa da ANBIMA interpolada linearmente no prazo (anos corridos) entre as NTN-B vizinhas do dia."""
    t = _csv("dados/anbima/titulos_publicos.csv", usecols=["data", "titulo", "vencimento", "tx_indicativa"])
    t = t[(t.titulo == "NTN-B") & t.tx_indicativa.notna()].copy()
    t["prazo"] = (pd.to_datetime(t.vencimento) - pd.to_datetime(t.data)).dt.days / 365.25
    out = {}
    for d, g in t.groupby("data", sort=True):
        g = g.sort_values("prazo")
        x, y = g.prazo.values, g.tx_indicativa.values.astype(float)
        if len(x) < 3 or not (x[0] <= anos <= x[-1]):
            continue  # sem extrapolar
        out[d] = float(np.interp(anos, x, y))
    return pd.Series(out).sort_index()


def focus_ano(indicador: str, h: int) -> pd.Series:
    """Mediana do Focus para o ano corrente + h, no fim de cada mês (horizonte móvel)."""
    f = _csv("dados/macro/focus_anuais.csv", usecols=["data", "indicador", "ano", "mediana"])
    g = f[f.indicador == indicador].copy()
    g["m"] = g.data.str[:7]
    g = g[g.ano == g.data.str[:4].astype(int) + h]
    return g.sort_values("data").groupby("m").mediana.last().astype(float)


def cli(pais: str) -> pd.Series:
    f = _csv("dados/macro/oecd_cli.csv")
    return f[f.pais == pais].set_index("mes")["cli"].astype(float).sort_index()


def focus_ipca12() -> pd.Series:
    f = _csv("dados/macro/focus_inflacao_12m.csv")
    g = f[f.indicador == "IPCA"].copy()
    g["m"] = g.data.str[:7]
    return g.sort_values("data").groupby("m").mediana.last().astype(float)


# ------------------------------------------------------------------ transformações para frequência mensal
def mensal(s: pd.Series, como: str = "last") -> pd.Series:
    s = s.dropna()
    k = s.index.str[:7]
    g = s.groupby(k)
    return (g.last() if como == "last" else g.mean() if como == "mean" else g.sum()).sort_index()


def var12_indice(s: pd.Series) -> pd.Series:  # índice mensal -> variação em 12 meses (%)
    m = mensal(s)
    idx = pd.PeriodIndex(m.index, freq="M")
    m.index = idx
    m = m.reindex(pd.period_range(idx.min(), idx.max(), freq="M"))
    out = (m / m.shift(12) - 1) * 100
    out.index = out.index.astype(str)
    return out.dropna()


def liquidez_fed() -> pd.Series:  # ativos do Fed − conta do Tesouro − reverse repo, em US$ bilhões, fim do mês
    a, t, r = mensal(fred("WALCL")) / 1000, mensal(fred("WTREGEN")) / 1000, mensal(fred("RRPONTSYD"))
    r = r.reindex(a.index)
    r = r.where(r.notna() | (r.index > r.last_valid_index()), 0)  # mês sem operação reversa vale zero (2003 a 2013), não ausente
    return (a - t - r).dropna()


def ciclo_selic() -> pd.Series:
    """Fase do ciclo monetário em cada mês, pelo que o Copom decidiu nos 6 meses até ali (aperto, afrouxamento ou pausa)."""
    s = mensal(sgs(432))
    idx = pd.PeriodIndex(s.index, freq="M")
    s.index = idx
    d6 = s - s.shift(6)
    out = pd.Series(np.where(d6 > 0.24, "Aperto", np.where(d6 < -0.24, "Afrouxamento", "Pausa")), index=idx.astype(str))
    return out[d6.notna().values]


def acum12(s: pd.Series) -> pd.Series:  # variação mensal (%) -> acumulada em 12 meses (%), só com 12 meses completos
    m = mensal(s)
    idx = pd.PeriodIndex(m.index, freq="M")
    m.index = idx
    m = m.reindex(pd.period_range(idx.min(), idx.max(), freq="M"))
    out = ((1 + m / 100).rolling(12, min_periods=12).apply(np.prod, raw=True) - 1) * 100
    out.index = out.index.astype(str)
    return out.dropna()


def soma12(s: pd.Series, escala: float = 1.0) -> pd.Series:  # fluxo mensal -> soma de 12 meses, só com 12 meses completos
    m = mensal(s)
    idx = pd.PeriodIndex(m.index, freq="M")
    m.index = idx
    m = m.reindex(pd.period_range(idx.min(), idx.max(), freq="M"))
    out = m.rolling(12, min_periods=12).sum() * escala
    out.index = out.index.astype(str)
    return out.dropna()


def pib_4tri() -> pd.Series:  # IBGE: taxa acumulada em 4 trimestres, no mês de início de cada trimestre do arquivo
    f = _csv("dados/macro/pib_ibge.csv")
    return f.set_index("data")["pib_4tri"].astype(float).dropna().sort_index()


def acm(col: str) -> pd.Series:
    f = _csv("dados/macro/premio_prazo_acm.csv")
    return f.set_index("data")[col].astype(float).dropna().sort_index()


def hlw(col: str) -> pd.Series:
    f = _csv("dados/macro/rstar_hlw.csv")
    g = f[f.pais == "EUA"]
    return g.set_index("data")[col].astype(float).dropna().sort_index()


def _mens_ip(ip, chave, cat=None):
    s = indice_ip(ip, chave, cat)
    return None if s is None else mensal(s)


def regime_br(ip: dict | None) -> pd.Series | None:
    if not ip:
        return None
    h = ((ip.get("regimes") or {}).get("historico") or {}).get("Brasil")
    if not h:
        return None
    return pd.Series(h["reg"], index=[d[:7] for d in h["d"]]).dropna()


def indice_ip(ip: dict | None, chave: str, cat: str | None = None) -> pd.Series | None:
    if not ip or not ip.get(chave):
        return None
    b = ip[chave]["categorias"][cat] if cat else ip[chave]
    i = b["indice"]
    return pd.Series(i["v"], index=i["d"], dtype=float)


# ------------------------------------------------------------------ catálogo do laboratório
def lista_series(ip: dict | None) -> list[dict]:
    """(id, freq, função, metadados). natureza: preco | indice | taxa | nivel | var | categoria."""
    F, S, Y, A = "dados/macro/externo_fred.csv", "dados/macro/bcb_sgs.csv", "dados/macro/mercados_globais.csv", "dados/anbima/ima_resumo.csv"
    I, B3, TP = "dados/anbima/ida_resumo.csv", "dados/b3/ajustes.csv", "dados/anbima/titulos_publicos.csv"
    FRED, BCB, YH = "FRED (Fed de St. Louis)", "Banco Central (SGS)", "Yahoo Finance (fonte não oficial)"

    def m(i, grupo, nome, freq, f, arq, fonte, unid, nat, oficial=True, nota=""):
        return {"id": i, "grupo": grupo, "nome": nome, "freq": freq, "f": f, "arquivo": arq, "fonte": fonte, "unidade": unid,
                "natureza": nat, "oficial": oficial, "nota": nota}

    L = [
        # Bolsas e ativos globais (preços diários)
        m("ibov", "Bolsas e ativos", "Ibovespa", "D", lambda: yahoo("^BVSP"), Y, YH, "pontos", "preco", False),
        m("sp500", "Bolsas e ativos", "S&P 500", "D", lambda: yahoo("^GSPC"), Y, YH, "pontos", "preco", False),
        m("acwi", "Bolsas e ativos", "ETF ACWI (ações globais, US$)", "D", lambda: yahoo("ACWI"), Y, YH, "US$", "preco", False, "Preço de fechamento sem dividendos."),
        m("eem", "Bolsas e ativos", "ETF EEM (ações emergentes, US$)", "D", lambda: yahoo("EEM"), Y, YH, "US$", "preco", False, "Preço de fechamento sem dividendos."),
        m("tlt", "Bolsas e ativos", "ETF TLT (Treasuries longas, US$)", "D", lambda: yahoo("TLT"), Y, YH, "US$", "preco", False, "Preço de fechamento sem cupons."),
        m("ouro", "Bolsas e ativos", "Ouro, futuro (US$/onça)", "D", lambda: yahoo("GC=F"), Y, YH, "US$/onça", "preco", False),
        m("brent", "Bolsas e ativos", "Petróleo Brent (US$/barril)", "D", lambda: fred("DCOILBRENTEU"), F, FRED, "US$/barril", "preco"),
        m("indice8020", "Bolsas e ativos", "Índice exterior 80/20 (R$, com hedge)", "D", lambda: data_csv("indice_8020_a.csv"), "data/indice_8020_a.csv",
          "Calculado pelo site (ETFs ACWI e AGG, Yahoo)", "índice", "indice", False),
        # Renda fixa Brasil
        m("cdi", "Renda fixa Brasil", "CDI acumulado (índice)", "D", cdi_indice, "data/cdi_diario.csv", "Banco Central (SGS 12)", "índice", "indice"),
        m("imab", "Renda fixa Brasil", "IMA-B (NTN-B)", "D", lambda: anbima_indice(A, "IMA-B"), A, "ANBIMA", "índice", "indice"),
        m("imab5mais", "Renda fixa Brasil", "IMA-B 5+ (NTN-B longas)", "D", lambda: anbima_indice(A, "IMA-B 5+"), A, "ANBIMA", "índice", "indice"),
        m("irfm", "Renda fixa Brasil", "IRF-M (prefixados)", "D", lambda: anbima_indice(A, "IRF-M"), A, "ANBIMA", "índice", "indice"),
        m("imas", "Renda fixa Brasil", "IMA-S (LFT)", "D", lambda: anbima_indice(A, "IMA-S"), A, "ANBIMA", "índice", "indice"),
        m("ida_ipca", "Renda fixa Brasil", "IDA-IPCA (debêntures)", "D", lambda: anbima_indice(I, "IDA - IPCA"), I, "ANBIMA", "índice", "indice"),
        m("ida_di", "Renda fixa Brasil", "IDA-DI (debêntures)", "D", lambda: anbima_indice(I, "IDA - DI"), I, "ANBIMA", "índice", "indice"),
        # Juros Brasil
        m("selic", "Juros Brasil", "Selic meta", "D", lambda: sgs(432), S, BCB, "% a.a.", "taxa"),
        m("di1a", "Juros Brasil", "DI futuro, 1 ano (prazo constante)", "D", lambda: di(252), B3, "B3 (ajustes do DI1), interpolado pelo site", "% a.a.", "taxa",
          nota="Taxa no prazo constante de 252 dias úteis, interpolada entre os vencimentos do dia. Desde 2015."),
        m("di2a", "Juros Brasil", "DI futuro, 2 anos (prazo constante)", "D", lambda: di(504), B3, "B3 (ajustes do DI1), interpolado pelo site", "% a.a.", "taxa"),
        m("di5a", "Juros Brasil", "DI futuro, 5 anos (prazo constante)", "D", lambda: di(1260), B3, "B3 (ajustes do DI1), interpolado pelo site", "% a.a.", "taxa"),
        m("di10a", "Juros Brasil", "DI futuro, 10 anos (prazo constante)", "D", lambda: di(2520), B3, "B3 (ajustes do DI1), interpolado pelo site", "% a.a.", "taxa"),
        m("ntnb5", "Juros Brasil", "NTN-B, 5 anos (juro real)", "D", lambda: ntnb_constante(5), TP, "ANBIMA (taxa indicativa), interpolado pelo site", "% a.a.", "taxa",
          nota="Interpolação linear no prazo entre as NTN-B vizinhas do dia; sem extrapolar."),
        m("ntnb10", "Juros Brasil", "NTN-B, 10 anos (juro real)", "D", lambda: ntnb_constante(10), TP, "ANBIMA (taxa indicativa), interpolado pelo site", "% a.a.", "taxa"),
        # Câmbio
        m("ptax", "Câmbio", "Dólar PTAX (R$/US$)", "D", lambda: sgs(1), S, BCB, "R$/US$", "preco"),
        m("dolar_global", "Câmbio", "Dólar global, índice amplo do Fed", "D", lambda: fred("DTWEXBGS"), F, FRED, "índice", "preco"),
        # Juros e risco EUA
        m("fedfunds", "EUA", "Fed Funds efetiva", "D", lambda: fred("DFF"), F, FRED, "% a.a.", "taxa"),
        m("ust3m", "EUA", "Treasury 3 meses", "D", lambda: fred("DGS3MO"), F, FRED, "% a.a.", "taxa"),
        m("ust2", "EUA", "Treasury 2 anos", "D", lambda: fred("DGS2"), F, FRED, "% a.a.", "taxa"),
        m("ust10", "EUA", "Treasury 10 anos", "D", lambda: fred("DGS10"), F, FRED, "% a.a.", "taxa"),
        m("tips10", "EUA", "Treasury 10 anos real (TIPS)", "D", lambda: fred("DFII10"), F, FRED, "% a.a.", "taxa"),
        m("be10", "EUA", "Inflação implícita EUA 10 anos", "D", lambda: fred("T10YIE"), F, FRED, "%", "taxa"),
        m("baa_spread", "EUA", "Spread Moody's Baa sobre Treasury 10 anos", "D", lambda: (fred("DBAA") - fred("DGS10")).dropna(), F, "FRED (Moody's), calculado pelo site", "p.p.", "taxa"),
        m("vix", "EUA", "VIX", "D", lambda: fred("VIXCLS"), F, FRED, "pontos", "nivel"),
        # Mensais Brasil
        m("ipca_mes", "Brasil mensal", "IPCA no mês", "M", lambda: sgs(433), S, BCB, "% no mês", "var"),
        m("ipca12", "Brasil mensal", "IPCA em 12 meses", "M", lambda: mensal(sgs(13522)), S, BCB, "%", "taxa"),
        m("nucleo_ms", "Brasil mensal", "Núcleo do IPCA, médias aparadas (MS) no mês", "M", lambda: mensal(sgs(4466)), S, BCB, "% no mês", "var"),
        m("nucleo_ms12", "Brasil mensal", "Núcleo do IPCA, médias aparadas (MS) em 12 meses", "M", lambda: acum12(sgs(4466)), S, "Banco Central (SGS 4466), acumulado pelo site", "%", "taxa"),
        m("focus_ipca12", "Brasil mensal", "Focus: IPCA esperado para os próximos 12 meses", "M", focus_ipca12, "dados/macro/focus_inflacao_12m.csv",
          "Banco Central (Focus)", "%", "taxa", nota="Expectativa, não dado realizado. Mediana no último dia do mês."),
        m("focus_primario", "Brasil mensal", "Focus: resultado primário esperado para o ano seguinte", "M", lambda: focus_ano("Resultado primário", 1),
          "dados/macro/focus_anuais.csv", "Banco Central (Focus)", "% do PIB", "taxa", nota="Expectativa. Positivo = superávit. Horizonte móvel: sempre o ano seguinte."),
        m("focus_divida", "Brasil mensal", "Focus: dívida líquida esperada para o ano seguinte", "M", lambda: focus_ano("Dívida líquida do setor público", 1),
          "dados/macro/focus_anuais.csv", "Banco Central (Focus)", "% do PIB", "taxa", nota="Expectativa. Horizonte móvel: sempre o ano seguinte."),
        m("ibcbr", "Brasil mensal", "IBC-Br dessazonalizado", "M", lambda: mensal(sgs(24364)), S, BCB, "índice", "indice"),
        m("desemprego", "Brasil mensal", "Desemprego (PNAD Contínua)", "M", lambda: mensal(sgs(24369)), S, BCB, "%", "taxa"),
        m("dbgg", "Brasil mensal", "Dívida bruta do governo geral", "M", lambda: mensal(sgs(13762)), S, BCB, "% do PIB", "taxa"),
        m("icbr", "Brasil mensal", "Índice de Commodities Brasil (IC-Br)", "M", lambda: mensal(sgs(27574)), S, BCB, "índice", "indice"),
        m("cambio_real", "Brasil mensal", "Câmbio real efetivo (alta = real mais fraco)", "M", lambda: mensal(sgs(11752)), S, BCB, "índice", "indice"),
        m("ipca_servicos12", "Brasil mensal", "IPCA serviços em 12 meses", "M", lambda: acum12(sgs(10844)), S, "Banco Central (SGS 10844), acumulado pelo site", "%", "taxa"),
        m("ipca_monitorados12", "Brasil mensal", "IPCA preços monitorados em 12 meses", "M", lambda: acum12(sgs(4449)), S, "Banco Central (SGS 4449), acumulado pelo site", "%", "taxa"),
        m("igpm12", "Brasil mensal", "IGP-M em 12 meses", "M", lambda: acum12(sgs(189)), S, "Banco Central (SGS 189, FGV), acumulado pelo site", "%", "taxa"),
        m("pib_br", "Fiscal e setor externo", "PIB do Brasil, taxa acumulada em 4 trimestres (trimestral)", "M", pib_4tri, "dados/macro/pib_ibge.csv", "IBGE (SIDRA)", "%", "taxa",
          nota="Dado trimestral: um valor por trimestre, nos demais meses fica vazio. Revisado pelo IBGE a cada divulgação."),
        m("primario_br", "Fiscal e setor externo", "Resultado primário do setor público, 12 meses (positivo = superávit)", "M", lambda: -sgs(5793), S,
          "Banco Central (SGS 5793), sinal invertido pelo site", "% do PIB", "taxa", nota="O Banco Central publica as NFSP (positivo = déficit); aqui o sinal foi trocado para superávit positivo."),
        m("nominal_br", "Fiscal e setor externo", "Resultado nominal do setor público, 12 meses (positivo = superávit)", "M", lambda: -sgs(5727), S,
          "Banco Central (SGS 5727), sinal invertido pelo site", "% do PIB", "taxa", nota="Inclui os juros nominais da dívida. Sinal trocado para superávit positivo."),
        m("dlsp", "Fiscal e setor externo", "Dívida líquida do setor público", "M", lambda: mensal(sgs(4513)), S, BCB, "% do PIB", "taxa"),
        m("tc12", "Fiscal e setor externo", "Transações correntes, soma de 12 meses", "M", lambda: soma12(sgs(22701), 1e-3), S, "Banco Central (SGS 22701), somado pelo site", "US$ bilhões", "nivel"),
        m("balanca12", "Fiscal e setor externo", "Balança comercial, soma de 12 meses", "M", lambda: soma12(sgs(22707), 1e-3), S, "Banco Central (SGS 22707), somado pelo site", "US$ bilhões", "nivel"),
        m("reservas", "Fiscal e setor externo", "Reservas internacionais (fim do mês)", "M", lambda: mensal(sgs(13621)) / 1000, S, BCB, "US$ bilhões", "nivel"),
        m("premio_10a", "EUA", "Prêmio de prazo do Treasury 10 anos (modelo ACM)", "D", lambda: acm("premio_10a"), "dados/macro/premio_prazo_acm.csv", "Fed de Nova York (modelo ACM)", "% a.a.", "taxa",
          nota="Estimativa de modelo, não dado observado. Revisada quando o modelo é reestimado."),
        m("juro_esperado_10a", "EUA", "Juro curto médio esperado em 10 anos (modelo ACM)", "D", lambda: acm("juro_esperado_10a"), "dados/macro/premio_prazo_acm.csv",
          "Fed de Nova York (modelo ACM)", "% a.a.", "taxa", nota="Estimativa de modelo, não dado observado."),
        m("rstar_eua", "EUA", "Juro neutro real dos EUA (Holston-Laubach-Williams, trimestral)", "M", lambda: hlw("rstar"), "dados/macro/rstar_hlw.csv", "Fed de Nova York (modelo HLW)", "% a.a.", "taxa",
          nota="Estimativa de modelo, com incerteza grande e revisões. Dado trimestral."),
        m("cli_br", "Brasil mensal", "Indicador antecedente da OCDE, Brasil", "M", lambda: cli("Brasil"), "dados/macro/oecd_cli.csv", "OCDE", "índice (100 = tendência)", "nivel",
          nota="Estimativa da OCDE, revisada com frequência."),
        # Mensais EUA e mundo
        m("cpi_eua", "EUA mensal", "CPI EUA em 12 meses", "M", lambda: var12_indice(fred("CPIAUCSL")), F, "FRED (BLS), calculado pelo site", "%", "taxa"),
        m("pce_nucleo", "EUA mensal", "Núcleo do PCE EUA em 12 meses", "M", lambda: var12_indice(fred("PCEPILFE")), F, "FRED (BEA), calculado pelo site", "%", "taxa"),
        m("desemprego_eua", "EUA mensal", "Desemprego EUA", "M", lambda: mensal(fred("UNRATE")), F, FRED, "%", "taxa"),
        m("liquidez_fed", "EUA mensal", "Liquidez líquida do Fed (ativos − TGA − reverse repo)", "M", liquidez_fed, F, "FRED, calculado pelo site", "US$ bilhões", "nivel",
          nota="Medida usada por analistas de mercado, não é série oficial do Fed. Desde 2003."),
        m("stlfsi", "EUA mensal", "Estresse financeiro (Fed de St. Louis)", "M", lambda: mensal(fred("STLFSI4")), F, FRED, "índice (0 = normal)", "nivel"),
        m("nfci", "EUA mensal", "Condições financeiras (Fed de Chicago, NFCI)", "M", lambda: mensal(fred("NFCI")), F, FRED, "índice (0 = média)", "nivel"),
        m("cli_eua", "EUA mensal", "Indicador antecedente da OCDE, EUA", "M", lambda: cli("EUA"), "dados/macro/oecd_cli.csv", "OCDE", "índice (100 = tendência)", "nivel"),
        # Indicadores próprios (etapa 10) e regimes
        m("icf", "Indicadores do site", "Índice de condições financeiras (site)", "M", lambda: _mens_ip(ip, "icf"), "dados/indicadores/publicados.csv",
          "Calculado pelo site (etapa 10)", "desvios-padrão", "nivel", nota="Indicador próprio, não oficial. Positivo = condições mais apertadas."),
        m("estresse_fiscal", "Indicadores do site", "Estresse fiscal (site)", "M", lambda: _mens_ip(ip, "fiscal"), "dados/indicadores/publicados.csv",
          "Calculado pelo site (etapa 10)", "desvios-padrão", "nivel", nota="Indicador próprio, não oficial."),
        m("pressao_inflacao", "Indicadores do site", "Pressão inflacionária (site)", "M", lambda: _mens_ip(ip, "pressao"), "dados/indicadores/publicados.csv",
          "Calculado pelo site (etapa 10)", "desvios-padrão", "nivel", nota="Indicador próprio, não oficial."),
        m("aversao_risco", "Indicadores do site", "Aversão ao risco (site, semanal → fim do mês)", "M", lambda: _mens_ip(ip, "aversao"), "dados/indicadores/publicados.csv",
          "Calculado pelo site (etapa 10)", "desvios-padrão", "nivel", nota="Indicador próprio, não oficial."),
        m("surpresa_atividade", "Indicadores do site", "Surpresas de atividade (site)", "M", lambda: _mens_ip(ip, "surpresas", "atividade"), "dados/indicadores/publicados.csv",
          "Calculado pelo site (etapa 10)", "índice", "nivel", nota="Indicador próprio, aproximação; não oficial."),
        m("regime_br", "Regimes", "Regime macro do Brasil (site)", "M", lambda: regime_br(ip), "dados/indicadores/publicados.csv", "Calculado pelo site (etapa 10)", "categoria", "categoria",
          nota="Quadrantes de crescimento (indicador antecedente da OCDE) e inflação. Cada mês usa só os dados até ele, na versão atual das séries (não a da época), com persistência."),
        m("ciclo_selic", "Regimes", "Fase do ciclo da Selic", "M", ciclo_selic, S, "Banco Central (SGS 432), classificado pelo site", "categoria", "categoria",
          nota="Aperto se a Selic meta subiu 0,25 p.p. ou mais nos 6 meses até o fim do mês; afrouxamento se caiu 0,25 p.p. ou mais; pausa nos demais casos."),
    ]
    return L


def _arr(s: pd.Series, eixo: list[str], nat: str):
    """Série alinhada ao eixo de datas, com 6 algarismos significativos; falta vira None."""
    s = s[~s.index.duplicated(keep="last")]
    v = s.reindex(eixo)
    if nat == "categoria":
        return [None if (x is None or (isinstance(x, float) and math.isnan(x))) else str(x) for x in v.tolist()]
    out = []
    for x in v.tolist():
        if x is None or not np.isfinite(x):
            out.append(None)
        else:
            out.append(float(f"{x:.6g}"))
    return out


def eventos() -> dict:
    """Datas de decisões do Copom e do Fed (com a variação) para os estudos de evento do Quant Lab."""
    c = _csv("dados/macro/copom.csv")
    c = c.sort_values("data")
    cop = []
    for _, r in c.iterrows():
        if pd.isna(r.get("selic")):
            continue
        cop.append({"data": str(r["data"])[:10], "selic": float(r["selic"]), "decisao": str(r.get("decisao") or "")})
    for i in range(1, len(cop)):
        cop[i]["variacao"] = round(cop[i]["selic"] - cop[i - 1]["selic"], 2)
    cop = cop[1:]
    alvo = pd.concat([fred("DFEDTAR"), fred("DFEDTARU")]).sort_index()
    alvo = alvo[~alvo.index.duplicated(keep="last")]
    mud = alvo[alvo.diff().fillna(0).abs() > 1e-9]
    fed = [{"data": d, "alvo": float(v), "variacao": round(float(v - alvo.shift(1).loc[d]), 3)} for d, v in mud.items()]
    return {"copom": cop, "fed": fed}


def montar(ip: dict | None = None, destino: Path | None = None) -> dict:
    """Grava docs/quantlab.json com as séries do Quant Lab e devolve o catálogo delas. Série com menos de 24 pontos fica fora, com aviso."""
    FALHAS.clear()
    _cache.clear()
    exp = exportacao_por_arquivo()
    lista = lista_series(ip)
    brutas = {}
    for m in lista:
        s = seguro(m["nome"], m["f"])
        if s is None or len(s.dropna()) < 24:
            if s is not None:
                FALHAS.append(f"{m['nome']}: série curta demais ({len(s.dropna())} pontos)")
            continue
        s = s.dropna()
        s.index = s.index.astype(str).str[:10] if m["freq"] == "D" else s.index.astype(str).str[:7]
        s = s[s.index >= (INICIO_D if m["freq"] == "D" else INICIO_M)]
        brutas[m["id"]] = s
    # Selic meta e Fed Funds têm valor em todos os dias corridos; o eixo diário usa só os dias com negócios nas demais séries.
    corridos = {"selic", "fedfunds"}
    eixoD = sorted({d for k, s in brutas.items() if k not in corridos and next(x for x in lista if x["id"] == k)["freq"] == "D" for d in s.index})
    eixoM = sorted({d for k, s in brutas.items() if next(x for x in lista if x["id"] == k)["freq"] == "M" for d in s.index})
    series = {}
    for m in lista:
        if m["id"] not in brutas:
            continue
        s, eixo = brutas[m["id"]], (eixoD if m["freq"] == "D" else eixoM)
        meta = {k: m[k] for k in ("nome", "grupo", "freq", "arquivo", "fonte", "unidade", "natureza", "oficial", "nota")}
        meta["exportacao"] = bool(exp.get(m["arquivo"], False))
        s = s[s.index.isin(eixo)]
        meta["inicio"], meta["fim"], meta["n"] = s.index.min(), s.index.max(), int(len(s))
        meta["v"] = _arr(s, eixo, m["natureza"])
        series[m["id"]] = meta
    C = cfg()
    base = {"gerado": date.today().isoformat(), "eixos": {"D": eixoD, "M": eixoM}, "series": series, "eventos": seguro("eventos", eventos) or {},
            "falhas": list(FALHAS)}
    if destino:
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(json.dumps(base, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    resumo = {"n_series": len(series), "falhas": list(FALHAS), "gerado": base["gerado"], "versao": C.get("versao")}
    return {"base": base, "resumo": resumo}


if __name__ == "__main__":
    import time
    import sys
    t0 = time.time()
    r = montar(destino=RAIZ / "docs" / "quantlab.json")
    b = r["base"]
    print(len(b["series"]), "séries;", len(b["eixos"]["D"]), "dias;", len(b["eixos"]["M"]), "meses;",
          (RAIZ / "docs" / "quantlab.json").stat().st_size // 1000, "kB;", f"{time.time() - t0:.1f}s")
    for k, s in b["series"].items():
        print(f"  {k:18s} {s['freq']} {s['inicio']} → {s['fim']} n={s['n']} exp={s['exportacao']}")
    print("falhas:", b["falhas"])
