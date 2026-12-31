"""Aba Gráficos (bolsa.html#graficos, pedido de 21/12/2026): bolsas, moedas, commodities e renda fixa global.

Para cada ativo grava docs/mercados/<id>.json com o fechamento de todos os dias (moeda original, US$ e R$), que a página busca só
quando a pessoa abre o gráfico. Na página vai apenas a tabela de desempenho, calculada aqui com as mesmas funções do monitor.

Fontes: índices brasileiros em dados/b3/indices.csv (B3, retorno total); dólar PTAX (BCB) e VIX (Cboe, via FRED); o resto em
dados/macro/mercados_globais.csv (Yahoo Finance). Nos ETFs o dividendo é reinvestido e a série termina na cotação de hoje.
Ativo sem dado na coleta fica fora da lista.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

import global_dados as gd
import visao_geral as vg

REAL = "1994-07-01"  # antes disso a PTAX não é em reais
MINIMO = 30  # pontos para o ativo entrar
FONTES = {"b3": "B3", "sgs": "Banco Central (PTAX)", "VIXCLS": "Cboe, via FRED", "DTWEXBGS": "Fed, via FRED"}  # o resto é Yahoo

# id: (nome, moeda, origem, código, o que é). Moeda None = nível ou cotação que não se converte. Origem "etf" = Yahoo com dividendos.
GRUPOS = {
    "Brasil": {
        "ibovespa": ("Ibovespa", "BRL", "b3", "IBOV", "ações mais negociadas da B3, com dividendos reinvestidos"),
        "ibrx100": ("IBrX 100", "BRL", "b3", "IBXX", "100 ações mais negociadas da B3, com dividendos reinvestidos"),
        "smallcaps": ("Small Caps (SMLL)", "BRL", "b3", "SMLL", "empresas de menor valor de mercado da B3, com dividendos reinvestidos"),
        "midlarge": ("MidLarge Cap (MLCX)", "BRL", "b3", "MLCX", "empresas de maior valor de mercado da B3, com dividendos reinvestidos"),
        "dividendos": ("Dividendos (IDIV)", "BRL", "b3", "IDIV", "ações da B3 que mais pagam dividendos, com dividendos reinvestidos"),
        "ise": ("Sustentabilidade (ISE)", "BRL", "b3", "ISEE", "empresas da B3 selecionadas por sustentabilidade, com dividendos reinvestidos"),
        "bdrx": ("BDRs (BDRX)", "BRL", "b3", "BDRX", "recibos de ações estrangeiras negociados na B3, em reais"),
        "ivvb11": ("S&P 500 na B3 (IVVB11)", "BRL", "yahoo", "IVVB11.SA", "ETF da B3 que segue o S&P 500 em reais, sem proteção cambial"),
        "ifix": ("Fundos imobiliários (IFIX)", "BRL", "b3", "IFIX", "fundos imobiliários da B3, com rendimentos reinvestidos"),
    },
    "Setores da B3": {
        "financeiro": ("Financeiro (IFNC)", "BRL", "b3", "IFNC", "bancos, seguradoras e serviços financeiros"),
        "materiais": ("Materiais básicos (IMAT)", "BRL", "b3", "IMAT", "mineração, siderurgia, papel e celulose e química"),
        "energia": ("Energia elétrica (IEE)", "BRL", "b3", "IEEX", "empresas de energia elétrica"),
        "utilidade": ("Utilidade pública (UTIL)", "BRL", "b3", "UTIL", "energia elétrica, água, saneamento e gás"),
        "consumo": ("Consumo (ICON)", "BRL", "b3", "ICON", "consumo e saúde"),
        "industrial": ("Industrial (INDX)", "BRL", "b3", "INDX", "empresas da indústria"),
        "imobiliario": ("Imobiliário (IMOB)", "BRL", "b3", "IMOB", "construtoras, shoppings e exploração de imóveis"),
        "agro": ("Agronegócio (IAGRO)", "BRL", "b3", "AGFS", "empresas ligadas ao agronegócio"),
    },
    "EUA, Canadá e México": {
        "sp500": ("S&P 500", "USD", "yahoo", "^GSPC", "500 grandes empresas dos EUA, sem dividendos"),
        "nasdaq100": ("Nasdaq 100", "USD", "yahoo", "^NDX", "100 maiores empresas não financeiras da Nasdaq, sem dividendos"),
        "nasdaq": ("Nasdaq Composite", "USD", "yahoo", "^IXIC", "todas as ações listadas na Nasdaq, sem dividendos"),
        "dowjones": ("Dow Jones", "USD", "yahoo", "^DJI", "30 grandes empresas dos EUA, ponderadas pelo preço da ação, sem dividendos"),
        "russell2000": ("Russell 2000", "USD", "yahoo", "^RUT", "cerca de 2.000 empresas menores dos EUA, sem dividendos"),
        "semicondutores": ("Chips (SOX)", "USD", "yahoo", "^SOX", "30 empresas de semicondutores listadas nos EUA, sem dividendos"),
        "tsx": ("S&P/TSX (Canadá)", "CAD", "yahoo", "^GSPTSE", "maiores empresas da bolsa de Toronto, sem dividendos"),
        "mexico": ("IPC (México)", "MXN", "yahoo", "^MXX", "maiores empresas da bolsa mexicana, sem dividendos"),
        "vix": ("VIX", None, "fred", "VIXCLS", "volatilidade que as opções do S&P 500 embutem para os próximos 30 dias, em % ao ano"),
    },
    "Europa": {
        "stoxx600": ("Stoxx Europe 600", "EUR", "yahoo", "^STOXX", "600 empresas de 17 países da Europa, sem dividendos"),
        "eurostoxx50": ("Euro Stoxx 50", "EUR", "yahoo", "^STOXX50E", "50 grandes empresas da Zona do Euro, sem dividendos"),
        "dax": ("DAX (Alemanha)", "EUR", "yahoo", "^GDAXI", "40 maiores empresas da bolsa alemã, com dividendos reinvestidos"),
        "cac40": ("CAC 40 (França)", "EUR", "yahoo", "^FCHI", "40 grandes empresas da bolsa de Paris, sem dividendos"),
        "ftsemib": ("FTSE MIB (Itália)", "EUR", "yahoo", "FTSEMIB.MI", "40 grandes empresas da bolsa de Milão, sem dividendos"),
        "ibex35": ("IBEX 35 (Espanha)", "EUR", "yahoo", "^IBEX", "35 empresas mais negociadas da Espanha, sem dividendos"),
        "ftse100": ("FTSE 100 (Reino Unido)", "GBP", "yahoo", "^FTSE", "100 maiores empresas da bolsa de Londres, sem dividendos"),
        "smi": ("SMI (Suíça)", "CHF", "yahoo", "^SSMI", "20 maiores empresas da bolsa suíça, sem dividendos"),
    },
    "Ásia e Oceania": {
        "nikkei": ("Nikkei 225 (Japão)", "JPY", "yahoo", "^N225", "225 empresas da bolsa de Tóquio, ponderadas pelo preço, sem dividendos"),
        "hangseng": ("Hang Seng (Hong Kong)", "HKD", "yahoo", "^HSI", "maiores empresas da bolsa de Hong Kong, sem dividendos"),
        "xangai": ("Xangai Composto (China)", "CNY", "yahoo", "000001.SS", "todas as ações da bolsa de Xangai, sem dividendos"),
        "kospi": ("Kospi (Coreia do Sul)", "KRW", "yahoo", "^KS11", "ações da bolsa da Coreia do Sul, sem dividendos"),
        "taiwan": ("TAIEX (Taiwan)", "TWD", "yahoo", "^TWII", "ações da bolsa de Taiwan, sem dividendos"),
        "nifty50": ("Nifty 50 (Índia)", "INR", "yahoo", "^NSEI", "50 grandes empresas da Índia, sem dividendos"),
        "asx200": ("ASX 200 (Austrália)", "AUD", "yahoo", "^AXJO", "200 maiores empresas da Austrália, sem dividendos"),
    },
    "Mundo": {
        "acwi": ("MSCI ACWI (mundo)", "USD", "etf", "ACWI", "ETF que segue ações de países desenvolvidos e emergentes, com dividendos reinvestidos"),
        "world": ("MSCI World (desenvolvidos)", "USD", "etf", "URTH", "ETF que segue ações de países desenvolvidos, com dividendos reinvestidos"),
        "emergentes": ("MSCI Emergentes", "USD", "etf", "EEM", "ETF que segue ações de países emergentes, com dividendos reinvestidos"),
        "ftseaw": ("FTSE All-World (mundo)", "USD", "etf", "VWRA.L", "ETF que segue ações grandes e médias de países desenvolvidos e emergentes, com dividendos reinvestidos"),
        "allcap": ("FTSE Global All Cap (VT)", "USD", "etf", "VT", "ETF que segue ações de todos os tamanhos de países desenvolvidos e emergentes, com dividendos reinvestidos"),
        "brasilusd": ("MSCI Brasil (EWZ)", "USD", "etf", "EWZ", "ETF de ações brasileiras negociado em Nova York, com dividendos reinvestidos"),
    },
    "Renda fixa global": {
        "rfglobalhedge": ("Renda fixa global com hedge (BNDW)", "USD", "etf", "BNDW", "títulos do mundo todo com proteção cambial para o dólar, com juros reinvestidos"),
        "rfglobal": ("Renda fixa global sem hedge (AGGG)", "USD", "etf", "AGGG.L", "títulos do mundo todo sem proteção cambial, com juros reinvestidos"),
        "rfexeua": ("Renda fixa fora dos EUA com hedge (BNDX)", "USD", "etf", "BNDX", "títulos de fora dos EUA com proteção cambial para o dólar, com juros reinvestidos"),
        "rfeua": ("Renda fixa dos EUA (AGG)", "USD", "etf", "AGG", "títulos públicos, hipotecários e de empresas dos EUA, com juros reinvestidos"),
        "treasury20": ("Treasuries acima de 20 anos (TLT)", "USD", "etf", "TLT", "títulos longos do Tesouro americano, com juros reinvestidos"),
        "tips": ("Treasuries indexados à inflação (TIP)", "USD", "etf", "TIP", "títulos do Tesouro americano corrigidos pela inflação, com juros reinvestidos"),
        "dividaem": ("Dívida emergente em US$ (EMB)", "USD", "etf", "EMB", "títulos de governos emergentes em dólar, com juros reinvestidos"),
        "highyield": ("High yield dos EUA (HYG)", "USD", "etf", "HYG", "títulos de empresas dos EUA com nota de crédito baixa, com juros reinvestidos"),
    },
    "Moedas": {
        "dolar": ("Dólar (R$)", None, "sgs", "1", "reais por dólar, PTAX venda"),
        "euro": ("Euro", "USD", "yahoo", "EURUSD=X", "dólares por euro; em R$, reais por euro"),
        "libra": ("Libra esterlina", "USD", "yahoo", "GBPUSD=X", "dólares por libra; em R$, reais por libra"),
        "iene": ("Iene por dólar", None, "yahoo", "JPY=X", "ienes por dólar; subindo, o iene perde valor"),
        "yuan": ("Yuan por dólar", None, "yahoo", "CNY=X", "yuans por dólar; subindo, o yuan perde valor"),
        "franco": ("Franco suíço por dólar", None, "yahoo", "CHF=X", "francos por dólar; subindo, o franco perde valor"),
        "pesomx": ("Peso mexicano por dólar", None, "yahoo", "MXN=X", "pesos por dólar; subindo, o peso perde valor"),
        "dolarfed": ("Dólar contra 26 moedas (Fed)", None, "fred", "DTWEXBGS", "índice amplo do Fed, ponderado pelo comércio dos EUA; subindo, o dólar ganha valor"),
        "dxy": ("Dólar contra 6 moedas (DXY)", None, "yahoo", "DX-Y.NYB", "dólar contra euro, iene, libra, dólar canadense, coroa sueca e franco suíço"),
    },
    "Commodities": {
        "brent": ("Petróleo Brent", "USD", "yahoo", "BZ=F", "US$ por barril, futuro mais próximo"),
        "wti": ("Petróleo WTI", "USD", "yahoo", "CL=F", "US$ por barril, futuro mais próximo"),
        "ouro": ("Ouro", "USD", "yahoo", "GC=F", "US$ por onça, futuro mais próximo"),
        "prata": ("Prata", "USD", "yahoo", "SI=F", "US$ por onça, futuro mais próximo"),
        "cobre": ("Cobre", "USD", "yahoo", "HG=F", "US$ por libra-peso, futuro mais próximo"),
        "soja": ("Soja", "USD", "yahoo", "ZS=F", "US$ por bushel em Chicago, futuro mais próximo"),
        "milho": ("Milho", "USD", "yahoo", "ZC=F", "US$ por bushel em Chicago, futuro mais próximo"),
    },
}
# o que vem junto do número: "pontos" nos índices, "US$" nos preços, nada nas outras moedas
UNIDADES = {"Mundo": "US$", "Renda fixa global": "US$", "Commodities": "US$", "Moedas": "", "dolar": "R$", "euro": "US$", "libra": "US$", "ivvb11": "R$"}
# com quem cada ativo é comparado em "Quem andou junto": um representante de cada tipo de investimento
REFS = ["ibovespa", "sp500", "stoxx600", "xangai", "emergentes", "treasury20", "highyield", "dolar", "ouro", "brent"]
CENTAVOS = {"ZS=F", "ZC=F"}  # Chicago cota em centavos de dólar


def sem_ponto_solto(c: pd.Series, limite: float = 0.05) -> pd.Series:
    """O Yahoo às vezes grava uma cotação de câmbio errada num dia só (dólar de Taiwan a 1,80 em 25/10/2011, entre 29 e 30). Sai o
    ponto que foge mais de 5% dos dois vizinhos para o mesmo lado. Só para câmbio: em bolsa, cair 10% e subir 9% no dia seguinte existe."""
    a, d = c / c.shift(1) - 1, c / c.shift(-1) - 1
    return c[~((a.abs() > limite) & (d.abs() > limite) & (a * d > 0))]


def _serie(fontes: vg.Fontes, origem: str, cod: str) -> pd.Series:
    """Série limpa de um ativo (B3, SGS, FRED ou Yahoo): sem ponto solto no câmbio e sem preço negativo."""
    if origem == "b3":
        t = fontes._csv("b3/indices.csv", dtype={"data": str})
        return vg._serie(t.data, t[cod]) if cod in t else pd.Series(dtype=float)
    if origem in ("sgs", "fred"):
        s = fontes.serie({origem: int(cod) if origem == "sgs" else cod})[0]
        return s[s.index >= REAL] if origem == "sgs" else s
    s = fontes.serie({"global": cod})[0]
    if cod in {t for t, _ in gd.CAMBIO.values()}:
        s = sem_ponto_solto(s)
    s = s[s > 0]  # o WTI ficou negativo em 20/04/2020: sem variação percentual possível, o dia fica ausente
    if origem == "etf" and len(s):
        d = fontes._csv("macro/mercados_globais_dividendos.csv", dtype={"data": str})
        d = d[d.ticker == cod] if len(d) else pd.DataFrame(columns=["data", "dividendo"])
        s = gd._ret_total(s, pd.Series(d.dividendo.values, index=pd.to_datetime(d.data.values), dtype=float))
        s = s * float(fontes.serie({"global": cod})[0].iloc[-1]) / float(s.iloc[-1])
    return s / 100 if cod in CENTAVOS else s


def converter(s: pd.Series, moeda: str | None, fontes: vg.Fontes) -> dict[str, pd.Series]:
    """{"v": moeda original, "usd": ..., "brl": ...}, só com as que diferem da original. Usa o câmbio do dia ou o último de até dez
    pregões antes; depois disso, o dia fica sem valor convertido."""
    if moeda is None:
        return {"v": s}
    no_dia = lambda c: c.reindex(c.index.union(s.index)).ffill(limit=10).reindex(s.index)  # noqa: E731
    ptax = no_dia(fontes.serie({"sgs": 1})[0])
    if moeda == "BRL":
        return {"v": s, "usd": s / ptax}
    if moeda == "USD":
        return {"v": s, "brl": s * ptax}
    ticker, direto = gd.CAMBIO[moeda]
    c = _serie(fontes, "yahoo", ticker)
    if c.empty:
        return {"v": s}
    c = no_dia(c)
    usd = s * c if direto else s / c
    return {"v": s, "usd": usd, "brl": usd * ptax}


def desempenho(s: pd.Series, recorde: bool = True) -> dict:
    """Último valor e variações em %: dia, semana, mês e ano como no monitor; 12 meses e 5 anos acumulados; distância do recorde
    da série (fechamentos), máxima e mínima de 52 semanas e volatilidade anualizada de 252 pregões."""
    s = s.dropna()
    t, v = s.index[-1], float(s.iloc[-1])
    out = {"v": v, **vg.variacoes(s, "preco", "diária")}
    for k, anos in (("a1", 1), ("a5", 5)):
        r = vg.ref_ate(s, t - pd.DateOffset(years=anos), folga_dias=10)
        out[k] = vg.variacao(v, r[1] if r else None, "preco")
    ano = s[s.index > t - pd.DateOffset(years=1)]
    out["rec"] = (v / float(s.max()) - 1) * 100 if recorde else None  # em câmbio e VIX, recorde não é referência de queda
    out["max"], out["min"] = float(ano.max()), float(ano.min())
    r = np.log(s).diff().dropna().tail(252)
    out["vol"] = float(r.std() * np.sqrt(252) * 100) if len(r) == 252 else None
    return out


def semanal(s: pd.Series, ultima: pd.Timestamp) -> pd.Series:
    """Variação de sexta a sexta, só com semanas completas: na semana, as bolsas que fecham em horas diferentes ficam comparáveis."""
    r = s.resample("W-FRI").last().pct_change(fill_method=None)
    return r[r.index <= ultima]


def correlacoes(series: dict[str, dict[str, pd.Series]], semanas: int = 52, minimo: int = 40) -> dict[str, dict[str, list]]:
    """{id: {moeda: [correlação com cada um de REFS]}} das variações semanais de 12 meses, os dois ativos na mesma moeda (ou na
    original de cada um, quando não se converte). None no próprio ativo e quando há menos de `minimo` semanas em comum."""
    ultima = max((f["v"].index[-1] for f in series.values()), default=None)
    out: dict = {i: {} for i in series}
    for m in ("v", "brl", "usd"):
        t = pd.DataFrame({i: semanal(f.get(m, f["v"]), ultima).tail(semanas) for i, f in series.items()})
        c = t.corr(min_periods=minimo)
        for i, f in series.items():
            if m in f:
                out[i][m] = [None if r == i or r not in c or pd.isna(c.at[i, r]) else round(float(c.at[i, r]), 2) for r in REFS]
    return out


def _n(x, algarismos=6):
    return None if x is None or not np.isfinite(x) else float(f"{x:.{algarismos}g}")


def montar(saida: Path | None = None, pasta: Path = vg.DADOS) -> dict:
    """Devolve o que vai na página (grupos e tabela) e, com `saida`, grava um arquivo por ativo nessa pasta."""
    fontes, grupos, ativos, series = vg.Fontes(pasta=pasta), [], {}, {}
    if saida:
        saida.mkdir(parents=True, exist_ok=True)
    for grupo, itens in GRUPOS.items():
        ids = []
        for i, (nome, moeda, origem, cod, desc) in itens.items():
            s = _serie(fontes, origem, cod)
            if len(s) < MINIMO:
                print(f"  aba Gráficos: {nome} sem dados na coleta")
                continue
            formas = {k: f for k, f in converter(s, moeda, fontes).items() if f.notna().any()}
            ids.append(i)
            series[i] = formas
            ativos[i] = {"n": nome, "moeda": moeda, "fonte": FONTES.get(origem) or FONTES.get(cod, "Yahoo Finance (não oficial)"), "desc": desc, "un": UNIDADES.get(i, UNIDADES.get(grupo, "pontos")),
                         "data": s.index[-1].strftime("%Y-%m-%d"), "ini": s.index[0].strftime("%Y-%m-%d"),
                         **{k: {c: _n(x) for c, x in desempenho(f, moeda is not None and grupo != "Moedas").items()} for k, f in formas.items()}}
            if saida:
                dias = np.diff(s.index.values).astype("timedelta64[D]").astype(int).tolist()
                arq = {"t0": ativos[i]["ini"], "dd": dias, **{k: [_n(x) for x in f] for k, f in formas.items()}}
                (saida / f"{i}.json").write_text(json.dumps(arq, separators=(",", ":")), encoding="utf-8")
        if ids:
            grupos.append([grupo, ids])
    for i, c in correlacoes(series).items():
        for m, v in c.items():
            ativos[i][m]["co"] = v
    return {"grupos": grupos, "ativos": ativos, "refs": REFS}
