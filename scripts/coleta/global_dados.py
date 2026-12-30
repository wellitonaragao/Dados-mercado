"""Cenário global: bolsas e benchmarks do exterior (em moeda local, US$ e R$), juros básicos dos
bancos centrais (BIS), Zona do Euro (BCE) e projeções do FMI (WEO).

Fontes:
- Yahoo Finance via yfinance (fonte não oficial): índices de ações e ETFs que replicam MSCI e
  Bloomberg Global Aggregate. Guarda o fechamento sem ajuste de dividendos e os dividendos à
  parte; o retorno total (dividendo reinvestido) é calculado no painel.
- BIS (WS_CBPOL): juros básicos mensais por banco central.
- BCE (Data Portal): taxa de depósito e juros de 2 e 10 anos da curva AAA.
- Eurostat: inflação HICP cheia e núcleo (prc_hicp_minr, classificação ECOICOP 2 desde 2026).
- FMI DataMapper: projeções do World Economic Outlook (última edição publicada). Cada vez que os
  números mudam, a nova edição é guardada com a data em que foi vista (histórico de revisões).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import time
from datetime import date, datetime, timedelta, timezone

import numpy as np
import pandas as pd
import requests

from comum import bis

RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "macro"

# ticker: (nome, grupo, moeda, tipo) — tipo "preco" = índice sem dividendos; "total" = ETF com dividendos reinvestidos
ATIVOS = {
    "^GSPC": ("S&P 500", "Bolsas", "USD", "preco"),
    "^NDX": ("Nasdaq 100", "Bolsas", "USD", "preco"),
    "^STOXX50E": ("Euro Stoxx 50", "Bolsas", "EUR", "preco"),
    "^GDAXI": ("DAX (Alemanha)", "Bolsas", "EUR", "total"),  # o DAX já é índice de retorno total
    "^FTSE": ("FTSE 100 (Reino Unido)", "Bolsas", "GBP", "preco"),
    "^N225": ("Nikkei 225 (Japão)", "Bolsas", "JPY", "preco"),
    "^HSI": ("Hang Seng (Hong Kong)", "Bolsas", "HKD", "preco"),
    "000001.SS": ("Xangai (China)", "Bolsas", "CNY", "preco"),
    "^BVSP": ("Ibovespa", "Bolsas", "BRL", "total"),  # o Ibovespa já é índice de retorno total
    "ACWI": ("MSCI ACWI – ETF ACWI", "MSCI", "USD", "total"),
    "URTH": ("MSCI World – ETF URTH", "MSCI", "USD", "total"),
    "EEM": ("MSCI Emergentes – ETF EEM", "MSCI", "USD", "total"),
    "BNDW": ("Global Aggregate com hedge – ETF BNDW", "Renda fixa", "USD", "total"),
    "AGGG.L": ("Global Aggregate sem hedge – ETF AGGG", "Renda fixa", "USD", "total"),
    "AGG": ("US Aggregate – ETF AGG", "Renda fixa", "USD", "total"),
    "TLT": ("Treasuries 20+ anos – ETF TLT", "Renda fixa", "USD", "total"),
    "TIP": ("TIPS (Treasury indexado) – ETF TIP", "Renda fixa", "USD", "total"),
    "EMB": ("Dívida emergente em US$ – ETF EMB", "Renda fixa", "USD", "total"),
    "HYG": ("High yield EUA – ETF HYG", "Renda fixa", "USD", "total"),
    "GC=F": ("Ouro (US$/onça)", "Outros", "USD", "preco"),
    "BZ=F": ("Petróleo Brent – futuro mais próximo (US$/barril)", "Outros", "USD", "preco"),  # ICE; troca de vencimento todo mês
    "IVVB11.SA": ("IVVB11 – S&P 500 em reais na B3", "Outros", "BRL", "preco"),
}
# só para a aba Gráficos (scripts/contas/graficos_mercado.py, pedido de 21/12/2026) e a página Índices globais; os nomes e grupos ficam lá
GRAFICOS = ["^DJI", "^IXIC", "^RUT", "^SOX", "^STOXX", "^FCHI", "^IBEX", "FTSEMIB.MI", "^SSMI", "^KS11", "^TWII",
            "^NSEI", "^AXJO", "^GSPTSE", "^MXX", "EWZ", "DX-Y.NYB", "CL=F", "SI=F", "HG=F", "ZS=F", "ZC=F",
            # página Índices globais (scripts/contas/indices_globais.py, pedido de 23/12/2026)
            "VT", "VWRA.L", "BNDX"]
# câmbio para levar tudo a US$: (ticker, True se o ticker é "US$ por 1 unidade da moeda")
CAMBIO = {"EUR": ("EURUSD=X", True), "GBP": ("GBPUSD=X", True), "JPY": ("JPY=X", False),
          "HKD": ("HKD=X", False), "CNY": ("CNY=X", False), "CHF": ("CHF=X", False), "KRW": ("KRW=X", False), "TWD": ("TWD=X", False),
          "INR": ("INR=X", False), "AUD": ("AUDUSD=X", True), "CAD": ("CAD=X", False), "MXN": ("MXN=X", False)}

BIS_PAISES = {"US": "EUA", "XM": "Zona do Euro", "GB": "Reino Unido", "JP": "Japão", "CA": "Canadá", "CH": "Suíça",
              "AU": "Austrália", "BR": "Brasil", "MX": "México", "CL": "Chile", "CO": "Colômbia", "PE": "Peru",
              "ZA": "África do Sul", "CN": "China", "IN": "Índia", "KR": "Coreia do Sul", "TR": "Turquia"}

BCE = {  # chave: (série no portal do BCE, nome)
    "dfr": ("FM/B.U2.EUR.4F.KR.DFR.LEV", "BCE – taxa de depósito (% a.a.)"),
    "aaa_10a": ("YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y", "Juro de 10 anos da Zona do Euro – curva AAA (% a.a.)"),
    "aaa_2a": ("YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_2Y", "Juro de 2 anos da Zona do Euro – curva AAA (% a.a.)"),
}

FMI_PAISES = {"WEOWORLD": "Mundo", "ADVEC": "Economias avançadas", "OEMDC": "Emergentes e em desenvolvimento",
              "USA": "EUA", "EURO": "Zona do Euro", "CHN": "China", "JPN": "Japão", "BRA": "Brasil",
              "MEX": "México", "IND": "Índia"}
FMI_IND = {"NGDP_RPCH": "PIB real (%)", "PCPIEPCH": "Inflação no fim do ano (%)"}  # fim do ano = comparável ao IPCA dez/dez do Focus

CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}


def _get(url: str, **kw) -> requests.Response:
    import time
    for i in range(5):
        try:
            r = requests.get(url, headers=CAB, timeout=120, **kw)
            if r.status_code == 200:
                return r
        except requests.RequestException:
            pass
        time.sleep(10 * (i + 1))  # instabilidade passageira (BCE, BIS, FMI): espera crescente
    raise RuntimeError(f"falha ao acessar {url}")


# ---------------------------------------------------------------- mercados (Yahoo)
def sem_pregao_aberto(fecha: pd.DataFrame, agora: datetime) -> pd.DataFrame:
    """Tira o dia de hoje quando a coleta roda antes do fechamento de São Paulo e Nova York (18h em Brasília): o Yahoo
    devolve o preço do momento, e o arquivo é de fechamentos. O dia entra na rodada da noite. À noite, tira o dia seguinte, que o
    Yahoo já abre para o câmbio."""
    hoje = agora.strftime("%Y-%m-%d")
    return fecha[fecha.index < hoje] if agora.strftime("%H:%M") < "18:15" else fecha[fecha.index <= hoje]


def mercados() -> None:
    """Fechamentos e dividendos de índices, ETFs, câmbio e commodities do Yahoo, desde 2000. Ativo que falhar mantém o histórico guardado."""
    import yfinance as yf
    tick = list(ATIVOS) + GRAFICOS + [t for t, _ in CAMBIO.values()]
    x = yf.download(tick, start="2000-01-01", progress=False, auto_adjust=False, actions=True, threads=True)
    fecha = x["Close"].copy()
    fecha.index = fecha.index.strftime("%Y-%m-%d")
    dv = x["Dividends"].copy()
    dv.index = dv.index.strftime("%Y-%m-%d")
    # O download em paralelo às vezes falha num ticker ("database is locked" no cache do yfinance); tenta esses de novo, um a um.
    for t in [t for t in tick if t not in fecha or fecha[t].notna().sum() == 0]:
        for tentativa in range(2):
            try:
                h = yf.Ticker(t).history(start="2000-01-01", auto_adjust=False, actions=True)
            except Exception as e:  # noqa: BLE001
                print(f"  Yahoo {t}: {e}")
                h = None
            if h is not None and len(h):
                h.index = h.index.tz_localize(None).strftime("%Y-%m-%d")
                h = h[~h.index.duplicated(keep="last")]
                fecha = fecha.reindex(fecha.index.union(h.index))
                fecha[t] = h["Close"]
                dv = dv.reindex(dv.index.union(h.index))
                dv[t] = h["Dividends"] if "Dividends" in h else 0.0
                break
            time.sleep(5)
    fecha = fecha[~fecha.index.duplicated(keep="last")]
    # O Yahoo às vezes devolve uma cotação de câmbio no sábado ou no domingo; o painel trabalha só com dias de semana.
    fecha = fecha[pd.to_datetime(fecha.index).dayofweek < 5]
    caminho = PASTA / "mercados_globais.csv"
    if caminho.exists():  # se o Yahoo falhar em um ticker hoje, mantém o histórico guardado
        antigo = pd.read_csv(caminho, index_col="data")
        antigo = antigo[pd.to_datetime(antigo.index).dayofweek < 5]
        fecha = fecha.combine_first(antigo)
    fecha = sem_pregao_aberto(fecha, datetime.now(timezone(timedelta(hours=-3))))
    fecha = fecha.sort_index().dropna(how="all")
    vazios = [t for t in tick if t not in fecha or fecha[t].notna().sum() == 0]
    fecha = fecha.apply(lambda s: s.map(lambda v: float(f"{v:.6g}") if pd.notna(v) else v))
    fecha.index.name = "data"
    PASTA.mkdir(parents=True, exist_ok=True)
    fecha.to_csv(caminho)
    dv = dv.stack().rename("dividendo").reset_index()
    dv.columns = ["data", "ticker", "dividendo"]
    dv = dv[dv.dividendo > 0]
    cd = PASTA / "mercados_globais_dividendos.csv"
    if cd.exists():
        ant = pd.read_csv(cd)
        ant = ant[~ant.ticker.isin(dv.ticker.unique())]  # o Yahoo devolve todos os dividendos do ticker
        dv = pd.concat([ant, dv])
    dv.sort_values(["ticker", "data"]).to_csv(cd, index=False)
    print(f"  Mercados globais (Yahoo): {fecha.shape[1]} tickers até {fecha.index.max()}" + (f"; sem dados: {vazios}" if vazios else ""))
    if len(vazios) > 3:
        raise RuntimeError(f"Yahoo não devolveu {len(vazios)} tickers: {vazios}")


# ---------------------------------------------------------------- juros básicos (BIS)
def juros_bc() -> None:
    df = bis("WS_CBPOL", "2000-01", FREQ="M", REF_AREA="+".join(BIS_PAISES))
    df = df[["REF_AREA", "TIME_PERIOD", "OBS_VALUE"]].dropna()
    df.columns = ["pais", "mes", "taxa"]
    df["mes"] = df.mes + "-01"
    df.sort_values(["pais", "mes"]).to_csv(PASTA / "juros_bancos_centrais.csv", index=False)
    print(f"  Juros de bancos centrais (BIS): {df.pais.nunique()} países, até {df.mes.max()[:7]}")


# ---------------------------------------------------------------- Zona do Euro (BCE)
# Inflação HICP: o Eurostat passou à classificação ECOICOP 2 em 2026 (dataset prc_hicp_minr);
# as séries antigas do BCE (ICP) pararam em 12/2025.
HICP = {"hicp": ("TOTAL", "Inflação Zona do Euro (HICP) – 12 meses (%)"),
        "hicp_nucleo": ("TOT_X_NRG_FOOD", "Núcleo HICP (sem energia, alimentos, álcool e fumo) – 12 meses (%)")}
NOMES_EURO = {**{k: v[1] for k, v in BCE.items()}, **{k: v[1] for k, v in HICP.items()}}


def zona_euro() -> None:
    """Inflação da Zona do Euro (Eurostat) e juros do BCE (depósito e curva AAA de 2 e 10 anos) em zona_euro_bce.csv."""
    partes = []
    for k, (cod, nome) in HICP.items():
        j = _get("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr"
                 f"?geo=EA&unit=RCH_A&coicop18={cod}").json()
        inv = {v: t for t, v in j["dimension"]["time"]["category"]["index"].items()}
        x = pd.DataFrame([(inv[int(i)] + "-01", v) for i, v in j["value"].items()], columns=["data", "valor"])
        x.insert(0, "serie", k)
        partes.append(x)
    for k, (chave, nome) in BCE.items():
        ini = "&startPeriod=2004-09-01" if chave.startswith("YC/") else ""
        x = pd.read_csv(io.StringIO(_get(f"https://data-api.ecb.europa.eu/service/data/{chave}?format=csvdata{ini}").text))
        x = x[["TIME_PERIOD", "OBS_VALUE"]].dropna()
        x.columns = ["data", "valor"]
        x["data"] = x.data.where(x.data.str.len() > 7, x.data + "-01")
        x.insert(0, "serie", k)
        partes.append(x)
    df = pd.concat(partes)
    df["valor"] = df.valor.round(4)
    df.to_csv(PASTA / "zona_euro_bce.csv", index=False)
    print(f"  Zona do Euro (BCE e Eurostat): {df.serie.nunique()} séries; HICP até {df[df.serie == 'hicp'].data.max()[:7]}")


# ---------------------------------------------------------------- projeções do FMI (WEO)
def fmi() -> None:
    """Projeções do WEO por país e ano. Cada edição nova é acrescentada com a data em que foi vista, sem apagar as anteriores."""
    hoje = date.today().isoformat()
    linhas = []
    for ind in FMI_IND:
        js = _get(f"https://www.imf.org/external/datamapper/api/v1/{ind}").json()["values"][ind]
        for p in FMI_PAISES:
            for ano, v in (js.get(p) or {}).items():
                if int(ano) >= 2015 and v is not None:
                    linhas.append((ind, p, int(ano), float(v)))
    novo = pd.DataFrame(linhas, columns=["indicador", "pais", "ano", "valor"])
    caminho = PASTA / "fmi_weo.csv"
    if caminho.exists():
        ant = pd.read_csv(caminho)
        ult = ant[ant.versao == ant.versao.max()].drop(columns="versao")
        m = novo.merge(ult, on=["indicador", "pais", "ano"], how="outer", suffixes=("", "_a"))
        if not ((m.valor - m.valor_a).abs() > 1e-9).any() and m.valor.notna().all() and m.valor_a.notna().all():
            print(f"  FMI WEO: sem nova edição (última vista em {ant.versao.max()})")
            return
        novo = pd.concat([ant, novo.assign(versao=hoje)])
    else:
        novo = novo.assign(versao=hoje)
    novo.sort_values(["versao", "indicador", "pais", "ano"]).to_csv(caminho, index=False)
    print(f"  FMI WEO: edição registrada em {hoje}")


def atualizar() -> int:
    erros = 0
    for nome, f in [("Mercados globais", mercados), ("Juros de bancos centrais", juros_bc),
                    ("Zona do Euro", zona_euro), ("FMI WEO", fmi)]:
        try:
            f()
        except Exception as e:
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


# ================================================================ para o painel
def _ret_total(p: pd.Series, dv: pd.Series) -> pd.Series:
    """Índice de retorno total: dividendo reinvestido na data ex."""
    p = p.dropna()
    d = dv.reindex(p.index).fillna(0.0)
    r = (p + d) / p.shift(1)
    r.iloc[0] = 1.0
    return r.cumprod() * p.iloc[0]


def painel(ptax: pd.Series, cdi_aa: pd.Series | None = None) -> dict:
    """ptax: PTAX venda (R$/US$) por data 'AAAA-MM-DD'; cdi_aa: CDI anualizado (% a.a., SGS 4389) para o índice do CDI."""
    caminho = PASTA / "mercados_globais.csv"
    out = {"ativos": {}, "juros_bc": {}, "euro": {}, "fmi": {}, "cdi": {}}
    if cdi_aa is not None and len(cdi_aa):
        c = cdi_aa.sort_index()
        c = c[c.index >= "2004-12-31"]
        ind = ((1 + c / 100) ** (1 / 252)).shift(1).fillna(1).cumprod()
        dt = pd.to_datetime(pd.Series(ind.index))
        manter = ((dt >= dt.max() - pd.DateOffset(years=3)) | (pd.Series(ind.index) == pd.Series(ind.index).groupby(dt.dt.to_period("W")).transform("max"))).values
        ind = ind[manter]
        out["cdi"] = {"d": list(ind.index), "v": [round(float(v), 8) for v in ind.values]}
    if caminho.exists():
        f = pd.read_csv(caminho, index_col="data")
        dvs = pd.read_csv(PASTA / "mercados_globais_dividendos.csv") if (PASTA / "mercados_globais_dividendos.csv").exists() else pd.DataFrame(columns=["data", "ticker", "dividendo"])
        ptax = ptax.sort_index()
        idx_all = f.index.union(ptax.index)
        px = ptax.reindex(idx_all).ffill()
        fx = {m: f[t].reindex(idx_all).ffill() if t in f else None for m, (t, _) in CAMBIO.items()}
        for t, (nome, grupo, moeda, tipo) in ATIVOS.items():
            if t not in f or f[t].notna().sum() < 30:
                continue
            p = f[t].dropna()
            p = p[p > 0]
            if tipo == "total" and grupo != "Bolsas":
                g = dvs[dvs.ticker == t]
                loc = _ret_total(p, pd.Series(g.dividendo.values, index=g.data.values))
            else:
                loc = p
            if moeda == "USD":
                usd = loc
            elif moeda == "BRL":
                usd = loc / px.reindex(loc.index)
            else:
                _, direto = CAMBIO[moeda]
                c = fx[moeda].reindex(loc.index)
                usd = loc * c if direto else loc / c
            brl = usd * px.reindex(usd.index)
            df = pd.DataFrame({"data": loc.index, "loc": loc.values, "usd": usd.values, "brl": brl.values})
            if t in ("BNDW", "AGG"):  # renda fixa com hedge para reais (mesma conta do 80/20: + CDI − SOFR)
                try:
                    import indice_8020 as ix
                    h = ix.hedge_brl(usd)
                    df["brlh"] = h.reindex(df.data.values).values
                except Exception as e:  # noqa: BLE001
                    print(f"hedge em reais de {t}: {e}")
            df = df[df.data >= "2005-01-01"]
            dt = pd.to_datetime(df.data)
            corte = dt.max() - pd.DateOffset(years=3)
            sem = dt.dt.to_period("W")
            df = df[(dt >= corte) | (df.data == df.groupby(sem).data.transform("max"))]
            r = lambda a: [None if not np.isfinite(v) else float(f"{v:.6g}") for v in a]
            out["ativos"][t] = {"n": nome, "g": grupo, "m": moeda, "tipo": tipo, "d": df.data.tolist(),
                                "loc": r(df["loc"].values), "usd": r(df.usd.values), "brl": r(df.brl.values)}
            if "brlh" in df:
                out["ativos"][t]["brlh"] = r(df.brlh.values)
    c = PASTA / "juros_bancos_centrais.csv"
    if c.exists():
        j = pd.read_csv(c)
        for p, g in j.groupby("pais"):
            out["juros_bc"][p] = {"n": BIS_PAISES.get(p, p), "d": g.mes.tolist(), "v": g.taxa.round(3).tolist()}
    c = PASTA / "zona_euro_bce.csv"
    if c.exists():
        e = pd.read_csv(c)
        for k, g in e.groupby("serie"):
            g = g.sort_values("data")
            if k.startswith("aaa"):
                dt = pd.to_datetime(g.data)
                g = g[(dt >= dt.max() - pd.DateOffset(years=3)) | (g.data == g.groupby(dt.dt.to_period("W")).data.transform("max"))]
            out["euro"][k] = {"n": NOMES_EURO.get(k, k), "d": g.data.tolist(), "v": g.valor.round(4).tolist()}
    c = PASTA / "fmi_weo.csv"
    if c.exists():
        w = pd.read_csv(c)
        vs = sorted(w.versao.unique())
        ult = w[w.versao == vs[-1]]
        ant = w[w.versao == vs[-2]] if len(vs) > 1 else None
        out["fmi"] = {"versao": vs[-1], "versao_anterior": vs[-2] if len(vs) > 1 else None,
                      "paises": FMI_PAISES, "indicadores": FMI_IND,
                      "linhas": [[r.indicador, r.pais, int(r.ano), r.valor,
                                  (lambda a: None if a is None or a.empty else float(a.iloc[0]))(
                                      None if ant is None else ant[(ant.indicador == r.indicador) & (ant.pais == r.pais) & (ant.ano == r.ano)].valor)]
                                 for r in ult.itertuples()]}
    return out


if __name__ == "__main__":
    import sys
    sys.exit(1 if atualizar() else 0)
