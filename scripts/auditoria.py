"""Auditoria das séries: confere os dados guardados no repositório contra as fontes originais.

Não grava nada em dados/ nem em data/. Para cada série, baixa a fonte de novo e compara:
- valores nas datas em comum (recentes e históricas);
- se a fonte já tem dado mais novo que o guardado (série atrasada);
- datas que a fonte tem e o arquivo não (buracos recentes).
Também cruza fontes independentes quando existe uma (ex.: S&P 500 do Yahoo x S&P 500 do FRED,
Treasuries do FRED x Tesouro americano, PTAX do SGS x serviço PTAX do BCB, DI1 da B3 x ETTJ da ANBIMA).

Uso:
    python scripts/auditoria.py                 # tudo; relatório em auditoria/relatorio.md e auditoria/resultado.csv
    (no GitHub: Actions > Auditoria das séries > Run workflow)
    python scripts/auditoria.py sgs fred        # só alguns grupos

Status:
    ok          valores batem com a fonte
    atrasado    a fonte já tem dado mais novo que o guardado
    diferente   há valores que não batem (ver "detalhe")
    revisado    a fonte revisou valores antigos (normal em PIB, emprego, inflação); o guardado é o da época
    aviso       algo a olhar, sem erro de valor
    erro_fonte  não foi possível ler a fonte agora
"""
from __future__ import annotations

import caminhos  # noqa: F401  (acha os programas das outras pastas)

import io
import random
import sys
import time
import traceback
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import requests

from comum import fred_serie
RAIZ = Path(__file__).resolve().parents[1]
DADOS = RAIZ / "dados"
DATA = RAIZ / "data"
SAIDA = RAIZ / "auditoria"
HOJE = datetime.now(timezone(timedelta(hours=-3))).date()
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; auditoria)"}
random.seed(f"{HOJE:%Y%m}")  # os anos antigos sorteados mudam a cada mês

RES: list[dict] = []


def reg(grupo, serie, arquivo, status, detalhe="", salvo_data="", salvo_valor=None, fonte_data="", fonte_valor=None, comparados=0):
    RES.append({"grupo": grupo, "serie": str(serie), "arquivo": arquivo, "status": status, "comparados": comparados,
                "salvo_data": str(salvo_data)[:10], "salvo_valor": salvo_valor, "fonte_data": str(fonte_data)[:10],
                "fonte_valor": fonte_valor, "detalhe": detalhe})
    print(f"  [{status}] {grupo} | {serie} | {detalhe}")


def get(url, tent=6, cab=None, json_ok=False, **kw):
    """Baixa uma URL com até 6 tentativas; com json_ok, tenta de novo se a resposta 200 não for JSON. Levanta erro se nenhuma der certo."""
    ult = None
    for i in range(tent):
        try:
            r = requests.get(url, headers=CAB if cab is None else cab, timeout=120, **kw)
            if r.status_code == 200:
                if json_ok:
                    try:
                        r.json()
                    except ValueError:
                        ult = "resposta não é JSON"
                        time.sleep(5 * (i + 1))
                        continue
                return r
            ult = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            ult = str(e)[:120]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f"{url[:90]}: {ult}")


def fmt(v):
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return None
    return float(f"{float(v):.6g}")


def comparar(grupo, serie, arquivo, salvo: pd.Series, fonte: pd.Series, tol_abs=1e-6, tol_rel=1e-6,
             revisavel=False, janela_buracos=30, nota=""):
    """salvo e fonte: Series com índice de datas 'AAAA-MM-DD' (str) e valores numéricos."""
    salvo = pd.to_numeric(salvo, errors="coerce").dropna()
    fonte = pd.to_numeric(fonte, errors="coerce").dropna()
    salvo = salvo[~salvo.index.duplicated(keep="last")].sort_index()
    fonte = fonte[~fonte.index.duplicated(keep="last")].sort_index()
    if fonte.empty:
        reg(grupo, serie, arquivo, "erro_fonte", "fonte devolveu série vazia", salvo.index.max() if len(salvo) else "",
            fmt(salvo.iloc[-1]) if len(salvo) else None)
        return
    if salvo.empty:
        reg(grupo, serie, arquivo, "diferente", "nada guardado, mas a fonte tem dados", "", None, fonte.index[-1], fmt(fonte.iloc[-1]))
        return
    comum = salvo.index.intersection(fonte.index)
    a, b = salvo.loc[comum], fonte.loc[comum]
    dif = (a - b).abs()
    lim = np.maximum(tol_abs, tol_rel * b.abs())
    ruins = dif[dif > lim]
    # buracos: datas recentes que a fonte tem e o arquivo não (dentro do período já coberto)
    if janela_buracos:
        ini_b = (pd.Timestamp(salvo.index.max()) - pd.Timedelta(days=janela_buracos)).strftime("%Y-%m-%d")
        buracos = [d for d in fonte.index if ini_b <= d <= salvo.index.max() and d not in salvo.index]
    else:
        buracos = []
    novos = fonte[fonte.index > salvo.index.max()] if janela_buracos else fonte.iloc[:0]
    partes = []
    status = "ok"
    if len(ruins):
        ex = ", ".join(f"{d}: salvo {fmt(a[d])} x fonte {fmt(b[d])}" for d in list(ruins.index[-3:]))
        try:
            recentes = ruins[ruins.index >= (pd.Timestamp(salvo.index.max()) - pd.Timedelta(days=60)).strftime("%Y-%m-%d")]
        except (ValueError, TypeError):
            recentes = ruins
        if revisavel and len(recentes) < len(ruins):
            status = "revisado"
            partes.append(f"{len(ruins)} de {len(comum)} valores diferem (revisões da fonte; {len(recentes)} nos últimos 60 dias). Ex.: {ex}")
        else:
            status = "diferente"
            partes.append(f"{len(ruins)} de {len(comum)} valores diferem. Ex.: {ex}")
    if buracos:
        partes.append(f"faltam {len(buracos)} data(s) que a fonte tem: {', '.join(buracos[-5:])}")
        if status == "ok":
            status = "diferente"
    if len(novos):
        partes.append(f"a fonte já tem {len(novos)} dado(s) mais novo(s), até {novos.index[-1]} ({fmt(novos.iloc[-1])})")
        if status in ("ok", "revisado"):
            status = "atrasado"
    if nota:
        partes.append(nota)
    reg(grupo, serie, arquivo, status, "; ".join(partes) or f"{len(comum)} valores conferidos", salvo.index[-1], fmt(salvo.iloc[-1]),
        fonte.index[-1], fmt(fonte.iloc[-1]), len(comum))


def ler(caminho, **kw):
    return pd.read_csv(caminho, low_memory=False, **kw)


# ======================================================================= BCB SGS
def g_sgs():
    """Confere bcb_sgs.csv com o Banco Central: mensais por inteiro; diárias, os últimos 3 anos e 3 anos antigos sorteados."""
    import macro
    s = ler(DADOS / "macro" / "bcb_sgs.csv", dtype={"data": str})
    for cod, (nome, per) in macro.SGS.items():
        x = s[s.codigo == cod].set_index("data").valor
        try:
            if per == "M":
                js = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json", json_ok=True).json()
            else:  # diária: últimos ~3 anos inteiros + 3 janelas antigas sorteadas
                js = []
                janelas = [(HOJE - timedelta(days=1100), HOJE)]
                for ano in random.sample(range(2001, HOJE.year - 3), 3):
                    janelas.append((date(ano, 1, 1), date(ano, 12, 31)))
                for ini, fim in janelas:
                    try:
                        js += get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json"
                                  f"&dataInicial={ini:%d/%m/%Y}&dataFinal={fim:%d/%m/%Y}", json_ok=True).json()
                    except RuntimeError:
                        pass
            f = pd.DataFrame(js)
            f.index = pd.to_datetime(f.data, format="%d/%m/%Y").dt.strftime("%Y-%m-%d")
            f = pd.to_numeric(f.valor, errors="coerce")
            if per == "D":
                x = x[x.index >= min(f.index)]
                xa = x[(x.index < (HOJE - timedelta(days=1100)).isoformat())]
                x = pd.concat([xa[xa.index.isin(f.index)], x[x.index >= (HOJE - timedelta(days=1100)).isoformat()]])
            if per == "M":  # o mês em curso ainda é parcial: muda todo dia na fonte
                mes = f"{HOJE:%Y-%m}"
                x, f = x[x.index < mes], f[f.index < mes]
            comparar("BCB (SGS)", f"{cod} {nome}", "dados/macro/bcb_sgs.csv", x, f, tol_abs=1e-6, tol_rel=1e-9,
                     revisavel=per == "M")
        except Exception as e:  # noqa: BLE001
            reg("BCB (SGS)", f"{cod} {nome}", "dados/macro/bcb_sgs.csv", "erro_fonte", str(e)[:160])
    # cópias em data/ (índice 80/20)
    for arq, cod in (("ptax_venda", 1), ("cdi_diario", 12)):
        try:
            js = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json"
                     f"&dataInicial={HOJE - timedelta(days=3000):%d/%m/%Y}&dataFinal={HOJE:%d/%m/%Y}", json_ok=True).json()
            f = pd.DataFrame(js)
            f.index = pd.to_datetime(f.data, format="%d/%m/%Y").dt.strftime("%Y-%m-%d")
            x = ler(DATA / f"{arq}.csv", dtype={"data": str}).set_index("data").valor
            comparar("BCB (SGS)", f"{arq} (SGS {cod})", f"data/{arq}.csv", x[x.index >= f.index.min()], pd.to_numeric(f.valor), 1e-9, 1e-9)
        except Exception as e:  # noqa: BLE001
            reg("BCB (SGS)", arq, f"data/{arq}.csv", "erro_fonte", str(e)[:160])
    # PTAX por um serviço independente do SGS (Olinda, PTAX)
    try:
        ini, fim = HOJE - timedelta(days=90), HOJE
        u = ("https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)"
             f"?@dataInicial='{ini:%m-%d-%Y}'&@dataFinalCotacao='{fim:%m-%d-%Y}'&$format=json&$select=cotacaoVenda,dataHoraCotacao")
        v = pd.DataFrame(get(u).json()["value"])
        f = pd.Series(v.cotacaoVenda.values, index=v.dataHoraCotacao.str[:10])
        x = s[s.codigo == 1].set_index("data").valor
        comparar("BCB (SGS)", "PTAX venda: SGS guardado x serviço PTAX do BCB (independente)", "dados/macro/bcb_sgs.csv",
                 x[x.index >= f.index.min()], f, 1e-4, 0)
    except Exception as e:  # noqa: BLE001
        reg("BCB (SGS)", "PTAX (serviço PTAX)", "dados/macro/bcb_sgs.csv", "erro_fonte", str(e)[:160])


# ======================================================================= Focus
def _olinda(recurso, filtro, campos):
    """Consulta a API Olinda (Focus) por páginas de 10 mil linhas até acabar."""
    from urllib.parse import quote
    base = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/"
    linhas, pular = [], 0
    while True:
        params = {"$filter": filtro, "$select": campos, "$format": "json", "$top": "10000", "$skip": str(pular)}
        q = "&".join(k + "=" + quote(v, safe="',") for k, v in params.items())
        lote = get(base + recurso + "?" + q).json().get("value", [])
        linhas += lote
        if len(lote) < 10000:
            break
        pular += 10000
    return pd.DataFrame(linhas)


def g_focus():
    """Confere cada arquivo do Focus com a API do Banco Central, valor a valor nas mesmas datas."""
    M = DADOS / "macro"
    casos = [
        ("focus_anuais.csv", "ExpectativasMercadoAnuais", "baseCalculo eq 0", "Indicador,Data,DataReferencia,Mediana,Media,numeroRespondentes",
         {"Indicador": "indicador", "Data": "data", "DataReferencia": "ano", "Mediana": "mediana"}, ["indicador", "ano"]),
        ("focus_top5.csv", "ExpectativasMercadoTop5Anuais", "tipoCalculo eq 'M'", "Indicador,Data,DataReferencia,Mediana",
         {"Indicador": "indicador", "Data": "data", "DataReferencia": "ano", "Mediana": "mediana"}, ["indicador", "ano"]),
        ("focus_inflacao_12m.csv", "ExpectativasMercadoInflacao12Meses", "Suavizada eq 'S' and baseCalculo eq 0", "Indicador,Data,Mediana",
         {"Indicador": "indicador", "Data": "data", "Mediana": "mediana"}, ["indicador"]),
        ("focus_selic_reunioes.csv", "ExpectativasMercadoSelic", "baseCalculo eq 0", "Data,Reuniao,Mediana",
         {"Data": "data", "Reuniao": "reuniao", "Mediana": "mediana"}, ["reuniao"]),
        ("focus_top5_selic_reunioes.csv", "ExpectativasMercadoTop5Selic", "tipoCalculo ne ''", "Data,reuniao,tipoCalculo,mediana",
         {"Data": "data", "tipoCalculo": "tipo"}, ["reuniao", "tipo"]),
        ("focus_mensais.csv", "ExpectativaMercadoMensais", "baseCalculo eq 0", "Indicador,Data,DataReferencia,Mediana",
         {"Indicador": "indicador", "Data": "data", "Mediana": "mediana"}, ["indicador", "mes"]),
    ]
    for arq, rec, filtro, campos, ren, chaves in casos:
        try:
            x = ler(M / arq, dtype={"data": str, "ano": str})
            datas = sorted(x.data.unique())
            ultima = datas[-1]
            # a fonte tem boletim mais novo?
            novo = _olinda(rec, f"Data gt '{ultima}' and {filtro}", campos)
            amostra = [ultima] + random.sample(datas[:-1], min(3, len(datas) - 1))
            partes = []
            for d in amostra:
                f = _olinda(rec, f"Data eq '{d}' and {filtro}", campos).rename(columns=ren)
                if arq == "focus_mensais.csv" and len(f):
                    f["mes"] = f.DataReferencia.str[3:] + "-" + f.DataReferencia.str[:2] + "-01"
                if "ano" in f:
                    f["ano"] = f.ano.astype(str)
                partes.append(f)
            f = pd.concat(partes)
            if "indicador" in f and "indicador" in x:
                f = f[f.indicador.isin(set(x.indicador))]
                # cada indicador é coletado desde uma data (ex.: IPCA e Selic desde 2015): boletim mais antigo
                # que o início guardado daquele indicador não é linha faltando
                inicio = x.groupby("indicador").data.min()
                f = f[f.data.astype(str) >= f.indicador.map(inicio).astype(str)]
            xs = x[x.data.isin(amostra)]
            m = xs.merge(f, on=["data"] + chaves, how="outer", suffixes=("_s", "_f"), indicator=True)
            so_fonte = m[m._merge == "right_only"]
            so_salvo = m[m._merge == "left_only"]
            amb = m[m._merge == "both"]
            dif = amb[(amb.mediana_s - amb.mediana_f).abs() > 1e-6]
            partes_txt = [f"{len(amb)} valores conferidos em {len(amostra)} boletins ({', '.join(sorted(amostra))})"]
            status = "ok"
            if len(dif):
                status = "diferente"
                partes_txt.append(f"{len(dif)} medianas diferem, ex.: " + "; ".join(
                    f"{r.data} {' '.join(str(r[c]) for c in chaves)}: {r.mediana_s} x {r.mediana_f}" for r in dif.head(3).itertuples()))
            if len(so_fonte):
                status = "diferente"
                partes_txt.append(f"{len(so_fonte)} linhas da fonte faltam no arquivo")
            if len(so_salvo):
                partes_txt.append(f"{len(so_salvo)} linhas guardadas não existem mais na fonte")
            if len(novo):
                status = "atrasado" if status == "ok" else status
                partes_txt.append(f"a fonte já tem boletim de {novo.Data.max()}")
            reg("Focus (BCB)", arq.replace(".csv", ""), f"dados/macro/{arq}", status, "; ".join(partes_txt), ultima, None,
                novo.Data.max() if len(novo) else ultima, None, len(amb))
        except Exception as e:  # noqa: BLE001
            reg("Focus (BCB)", arq, f"dados/macro/{arq}", "erro_fonte", str(e)[:160])


# ======================================================================= FRED
def fred_csv(cod):
    df = fred_serie(cod, lambda u: get(u, cab={}).text)
    return pd.Series(df.valor.values, index=df.data.astype(str))


MENSAIS_REVISAVEIS = ("CPI", "PCE", "PAYEMS", "UNRATE", "SBEA", "RECPRO", "SAHM", "ICSA", "IRLTLT", "PIORE", "PCOPP", "PSOYB", "NFCI", "WALCL", "STLFSI", "ECBASSETS")


def g_fred():
    """Confere as séries do FRED (externo_fred.csv, Fed Funds e SOFR) com a fonte; as mensais podem ter sido revisadas."""
    import macro
    f = ler(DADOS / "macro" / "externo_fred.csv", dtype={"data": str})
    cache = {}
    for cod, nome in macro.FRED.items():
        x = f[f.codigo == cod].set_index("data").valor
        try:
            cache[cod] = fonte = fred_csv(cod)
            comparar("FRED", f"{cod} {nome}", "dados/macro/externo_fred.csv", x, fonte, 1e-6, 1e-6,
                     revisavel=any(k in cod for k in MENSAIS_REVISAVEIS))
        except Exception as e:  # noqa: BLE001
            reg("FRED", f"{cod} {nome}", "dados/macro/externo_fred.csv", "erro_fonte", str(e)[:160])
    for arq, cod in (("fed_funds", "DFF"), ("sofr", "SOFR")):
        try:
            fonte = cache.get(cod) if cod in cache else fred_csv(cod)
            x = ler(DATA / f"{arq}.csv", dtype={"data": str}).set_index("data").valor
            comparar("FRED", f"{arq} ({cod})", f"data/{arq}.csv", x, fonte, 1e-9, 1e-9)
        except Exception as e:  # noqa: BLE001
            reg("FRED", arq, f"data/{arq}.csv", "erro_fonte", str(e)[:160])
    # Treasuries: FRED guardado x Tesouro americano (fonte primária)
    try:
        partes = []
        for ano in (HOJE.year - 1, HOJE.year):
            u = (f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{ano}/all"
                 f"?type=daily_treasury_yield_curve&field_tdr_date_value={ano}&page&_format=csv")
            partes.append(pd.read_csv(io.StringIO(get(u).text)))
        t = pd.concat(partes)
        t.index = pd.to_datetime(t.Date, format="%m/%d/%Y").dt.strftime("%Y-%m-%d")
        for cod, col in (("DGS3MO", "3 Mo"), ("DGS2", "2 Yr"), ("DGS5", "5 Yr"), ("DGS10", "10 Yr"), ("DGS30", "30 Yr")):
            x = f[f.codigo == cod].set_index("data").valor
            comparar("FRED x Tesouro dos EUA", f"{cod} x Treasury {col}", "dados/macro/externo_fred.csv",
                     x[x.index >= t.index.min()], t[col], 0.0101, 0)
    except Exception as e:  # noqa: BLE001
        reg("FRED x Tesouro dos EUA", "Treasuries", "dados/macro/externo_fred.csv", "erro_fonte", str(e)[:160])


# ======================================================================= Yahoo
def g_yahoo():
    """Confere preços e dividendos do Yahoo (mercados_globais, dividendos e os ETFs do índice 80/20) baixando cada ativo de novo."""
    import yfinance as yf
    import global_dados as gd
    m = ler(DADOS / "macro" / "mercados_globais.csv", dtype={"data": str}).set_index("data")
    tick = list(gd.ATIVOS) + [t for t, _ in gd.CAMBIO.values()]
    hist = {}
    for t in tick:
        try:
            h = None
            for _ in range(3):
                h = yf.Ticker(t).history(start="2000-01-01", auto_adjust=False, actions=True)
                if len(h):
                    break
                time.sleep(5)
            h.index = h.index.tz_localize(None).strftime("%Y-%m-%d")
            hist[t] = h
            x = m[t] if t in m else pd.Series(dtype=float)
            # o arquivo guarda 6 algarismos significativos
            comparar("Yahoo Finance", f"{t} {gd.ATIVOS.get(t, ('câmbio',))[0]}", "dados/macro/mercados_globais.csv",
                     x, h["Close"], 1e-9, 2e-5, revisavel=False)
        except Exception as e:  # noqa: BLE001
            reg("Yahoo Finance", t, "dados/macro/mercados_globais.csv", "erro_fonte", str(e)[:160])
    fds = [d for d in m.index if pd.Timestamp(d).dayofweek >= 5]
    if fds:
        reg("Yahoo Finance", "linhas em sábado/domingo", "dados/macro/mercados_globais.csv", "aviso",
            f"{len(fds)} linha(s) em fim de semana: {', '.join(fds[-5:])}")
    # dividendos
    dv = ler(DADOS / "macro" / "mercados_globais_dividendos.csv", dtype={"data": str})
    for t, h in hist.items():
        if gd.ATIVOS.get(t, ("", "", "", ""))[3] != "total" or t.startswith("^"):
            continue
        f = h["Dividends"][h["Dividends"] > 0]
        x = dv[dv.ticker == t].set_index("data").dividendo
        if len(f) or len(x):
            comparar("Yahoo Finance", f"dividendos {t}", "dados/macro/mercados_globais_dividendos.csv", x, f, 1e-6, 1e-4, janela_buracos=400)
    # data/ (índice 80/20)
    for t in ("ACWI", "AGG"):
        h = hist.get(t)
        if h is None:
            continue
        k = t.lower()
        x = ler(DATA / f"etf_{k}_fechamento.csv", dtype={"data": str}).set_index("data").valor
        comparar("Yahoo Finance", f"{t} fechamento (índice 80/20)", f"data/etf_{k}_fechamento.csv", x, h["Close"].round(4), 1e-4, 0)
        d = ler(DATA / f"etf_{k}_dividendos.csv", dtype={"data": str}).set_index("data").valor
        comparar("Yahoo Finance", f"{t} dividendos (índice 80/20)", f"data/etf_{k}_dividendos.csv", d,
                 h["Dividends"][h["Dividends"] > 0].round(6), 1e-6, 0, janela_buracos=400)
        a = ler(DATA / f"etf_{k}_ajustado.csv", dtype={"data": str}).set_index("data").valor
        comum = a.index.intersection(h.index)
        rel = (a.loc[comum] / h["Adj Close"].loc[comum] - 1).abs()
        reg("Yahoo Finance", f"{t} fechamento ajustado (índice 80/20)", f"data/etf_{k}_ajustado.csv",
            "aviso" if (rel > 1e-3).any() else "ok",
            f"{int((rel > 1e-3).sum())} de {len(comum)} datas com ajuste diferente do atual do Yahoo (o arquivo guarda o ajuste do dia da coleta; "
            "o índice 80/20 não usa este arquivo)", a.index.max(), fmt(a.iloc[-1]), h.index[-1], fmt(h["Adj Close"].iloc[-1]), len(comum))
    # cruzamentos com fonte independente (FRED)
    cruz = [("^GSPC", "SP500", 1, 0.002), ("^N225", "NIKKEI225", 1, 0.002), ("^NDX", "NASDAQ100", 1, 0.002),
            ("EURUSD=X", "DEXUSEU", 1, 0.01), ("GBPUSD=X", "DEXUSUK", 1, 0.01), ("JPY=X", "DEXJPUS", 1, 0.01),
            ("CNY=X", "DEXCHUS", 1, 0.01), ("HKD=X", "DEXHKUS", 1, 0.01), ("BZ=F", "DCOILBRENTEU", 1, 0.05)]
    for t, cod, _, tol in cruz:
        try:
            if t not in m:
                reg("Yahoo x FRED (independente)", f"{t} x {cod}", "dados/macro/mercados_globais.csv", "aviso",
                    f"{t} ainda não está no arquivo (entra na próxima coleta)")
                continue
            fr = fred_csv(cod)
            x = m[t].dropna()
            ini = (HOJE - timedelta(days=365)).isoformat()
            x, fr2 = x[x.index >= ini], fr[fr.index >= ini]
            comum = x.index.intersection(fr2.index)
            rel = (x.loc[comum] / fr2.loc[comum] - 1).abs()
            st = "ok" if rel.median() < tol else "diferente"
            reg("Yahoo x FRED (independente)", f"{t} x {cod}", "dados/macro/mercados_globais.csv", st,
                f"diferença mediana {rel.median() * 100:.2f}%, máxima {rel.max() * 100:.2f}% em {len(comum)} dias do último ano; "
                f"último Yahoo {x.index.max()} {fmt(x.iloc[-1])}, último FRED {fr.index.max()} {fmt(fr.iloc[-1])}",
                x.index.max(), fmt(x.iloc[-1]), fr.index.max(), fmt(fr.iloc[-1]), len(comum))
        except Exception as e:  # noqa: BLE001
            reg("Yahoo x FRED (independente)", f"{t} x {cod}", "dados/macro/mercados_globais.csv", "erro_fonte", str(e)[:160])
    # Ibovespa: Yahoo x B3 (arquivo do P/L lê a B3)
    try:
        p = ler(DADOS / "b3" / "pl_ibovespa.csv", dtype={"data": str}).set_index("data").ibov
        comparar("Yahoo x B3 (independente)", "^BVSP x Ibovespa da B3", "dados/macro/mercados_globais.csv", m["^BVSP"], p, 1.01, 0, janela_buracos=0)
    except Exception as e:  # noqa: BLE001
        reg("Yahoo x B3 (independente)", "Ibovespa", "", "erro_fonte", str(e)[:160])


# ======================================================================= ANBIMA
def _ultimos_du(n):
    out, d = [], HOJE
    while len(out) < n:
        d -= timedelta(days=1)
        if d.weekday() < 5:
            out.append(d)
    return out


def g_anbima():
    """Roda os coletores da ANBIMA sem gravar (a gravação é trocada por uma captura) e compara com o que está nos arquivos."""
    import anbima
    import indices_anbima as ia
    capt: dict = {}

    def captura(caminho, novo, chaves, ordem):
        capt.setdefault(Path(caminho).name, []).append(novo.copy())

    anbima.gravar_csv = captura
    ia.gravar_csv = captura
    datas = _ultimos_du(6)
    for d in datas:
        for nome, f in list(anbima.COLETORES.items()) + [("ima_resumo", ia.ima_resumo), ("ida_resumo", ia.ida_resumo), ("ida_rating", ia.ida_rating)]:
            try:
                f(d)
            except Exception as e:  # noqa: BLE001
                print(f"  ANBIMA {nome} {d}: {e}")
    A = DADOS / "anbima"
    chaves = {"titulos_publicos.csv": (["data", "titulo", "vencimento"], ["tx_indicativa", "pu"]),
              "ettj.csv": (["data", "dias_uteis"], ["real", "nominal", "implicita"]),
              "ettj_parametros.csv": (["data", "curva"], ["beta1", "beta2", "beta3", "beta4"]),
              "ettj_12h.csv": (["data", "curva", "dias_uteis"], ["taxa_12h"]),
              "curvas_credito.csv": (["data", "prazo_anos"], ["aaa", "aa", "a"]),
              "ima_resumo.csv": (["data", "indice"], ["numero_indice", "duration_du"]),
              "ida_resumo.csv": (["data", "indice"], ["numero_indice"]),
              "ida_rating.csv": (["data", "indice", "rating"], ["participacao"])}
    for arq, (ch, cols) in chaves.items():
        try:
            if arq not in capt:
                reg("ANBIMA", arq.replace(".csv", ""), f"dados/anbima/{arq}", "erro_fonte", "a ANBIMA não devolveu os últimos 6 dias úteis")
                continue
            f = pd.concat(capt[arq])
            f["data"] = f.data.astype(str)
            x = ler(A / arq, dtype={"data": str})
            x = x[x.data >= f.data.min()]
            mm = x.merge(f, on=ch, how="outer", suffixes=("_s", "_f"), indicator=True)
            amb = mm[mm._merge == "both"]
            ruins = pd.Series(False, index=amb.index)
            for c in cols:
                if f"{c}_s" in amb:
                    ruins |= (amb[f"{c}_s"] - amb[f"{c}_f"]).abs() > 1e-6 * np.maximum(1, amb[f"{c}_f"].abs())
            so_f = mm[mm._merge == "right_only"]
            status = "ok"
            txt = [f"{len(amb)} linhas conferidas em {f.data.nunique()} datas ({f.data.min()} a {f.data.max()})"]
            if ruins.any():
                status = "diferente"
                r = amb[ruins].iloc[0]
                txt.append(f"{int(ruins.sum())} linhas diferem, ex.: {r[ch].to_dict()} {cols[0]}: {r[cols[0] + '_s']} x {r[cols[0] + '_f']}")
            if len(so_f):
                novas = sorted(set(so_f.data) - set(x.data))
                if novas:
                    status = "atrasado" if status == "ok" else status
                    txt.append(f"a fonte tem data(s) que faltam: {', '.join(novas)}")
                else:
                    status = "diferente"
                    txt.append(f"{len(so_f)} linhas da fonte faltam no arquivo")
            reg("ANBIMA", arq.replace(".csv", ""), f"dados/anbima/{arq}", status, "; ".join(txt), x.data.max(), None, f.data.max(), None, len(amb))
        except Exception as e:  # noqa: BLE001
            reg("ANBIMA", arq, f"dados/anbima/{arq}", "erro_fonte", str(e)[:160])


# ======================================================================= B3
def g_b3():
    """Confere os ajustes de DI1 e DAP dos últimos pregões com a B3, se falta algum pregão nos resumos e se o último negócio bate com o ajuste
    do dia."""
    import b3_ajustes
    import b3_futuros
    x = ler(DADOS / "b3" / "ajustes.csv", dtype={"data": str})
    for d in _ultimos_du(3):
        try:
            f = b3_ajustes.ler(d)
            if f.empty:
                reg("B3", f"ajustes DI1/DAP {d}", "dados/b3/ajustes.csv", "aviso", "a B3 não tem arquivo para a data (feriado?)")
                continue
            xs = x[x.data == d.isoformat()].set_index("contrato")
            fs = f.set_index("contrato")
            if xs.empty:
                reg("B3", f"ajustes DI1/DAP {d}", "dados/b3/ajustes.csv", "atrasado", f"a B3 tem {len(fs)} contratos e o arquivo nenhum", "", None, d, None)
                continue
            falta = sorted(set(fs.index) - set(xs.index))
            comparar("B3", f"ajustes DI1/DAP {d} (taxa de ajuste por contrato)", "dados/b3/ajustes.csv",
                     xs.taxa_ajuste, fs.taxa_ajuste, 1e-6, 0, janela_buracos=0,
                     nota=f"{len(falta)} contratos da B3 faltam no arquivo: {falta[:5]}" if falta else "")
        except Exception as e:  # noqa: BLE001
            reg("B3", f"ajustes {d}", "dados/b3/ajustes.csv", "erro_fonte", str(e)[:160])
    # DI1/DAP negócios: a B3 tem o último pregão que falta?
    for prod in ("DI1", "DAP"):
        r = ler(DADOS / prod.lower() / "resumo_diario.csv", dtype={"data": str})
        ult = r.data.max()
        faltam = []
        for d in _ultimos_du(6):
            if d.isoformat() > ult:
                tk = "DI1F28" if prod == "DI1" else "DAPK35"
                try:
                    with requests.Session() as s:
                        _, c = b3_futuros.baixar(s, tk, d)
                    n = len(b3_futuros.ler_zip(c)) if c else 0
                    print(f"  B3 {prod} {tk} {d}: arquivo {'vazio' if not c else f'com {len(c)} bytes'}, {n} linhas")
                    if n:
                        faltam.append(d.isoformat())
                except Exception as e:  # noqa: BLE001
                    print(f"  B3 {prod} {d}: {e}")
        reg("B3", f"{prod} negócios (resumo diário)", f"dados/{prod.lower()}/resumo_diario.csv", "atrasado" if faltam else "ok",
            f"a B3 tem negócios de {', '.join(faltam)} e o arquivo para em {ult}" if faltam else f"último pregão guardado {ult}", ult, None,
            max(faltam) if faltam else ult, None)
    # coerência: último negócio do DI1 x taxa de ajuste do mesmo dia (contratos com 1000+ negócios)
    try:
        r = ler(DADOS / "di1" / "resumo_diario.csv", dtype={"data": str})
        j = r.merge(x[["data", "contrato", "taxa_ajuste"]], on=["data", "contrato"])
        j = j[j.negocios >= 1000]
        dif = (j.ultimo - j.taxa_ajuste).abs()
        reg("B3 (coerência)", "DI1: último negócio x ajuste do dia", "dados/di1/resumo_diario.csv", "ok" if dif.quantile(0.95) < 0.1 else "aviso",
            f"{len(j)} pares; diferença mediana {dif.median():.3f} p.p., p95 {dif.quantile(0.95):.3f}, máx {dif.max():.3f}", comparados=len(j))
    except Exception as e:  # noqa: BLE001
        reg("B3 (coerência)", "DI1 x ajuste", "", "erro_fonte", str(e)[:160])
    # DI1 (B3) x ETTJ pré (ANBIMA): mesma curva por fontes independentes
    try:
        e = ler(DADOS / "anbima" / "ettj.csv", dtype={"data": str})
        d0 = sorted(set(e.data) & set(x.data))[-1]
        ee = e[e.data == d0].sort_values("dias_uteis")
        xs = x[(x.data == d0) & x.contrato.str.startswith("DI1")].copy()
        bd = np.busday_count(np.datetime64(d0), np.array(xs.vencimento.tolist(), dtype="datetime64[D]"))
        xs["du"] = bd
        xs = xs[(xs.du > 120) & (xs.du < 2500) & (xs.contratos_abertos > 50000)]
        xs["ettj"] = np.interp(xs.du, ee.dias_uteis, ee.nominal)
        dif = (xs.taxa_ajuste - xs.ettj).abs()
        reg("B3 x ANBIMA (independente)", f"DI1 ajuste x ETTJ pré em {d0}", "dados/b3/ajustes.csv", "ok" if dif.max() < 0.25 else "aviso",
            f"{len(xs)} vencimentos; diferença média {dif.mean():.3f} p.p., máx {dif.max():.3f} (feriados contam como dia útil nesta conta)",
            comparados=len(xs))
    except Exception as e:  # noqa: BLE001
        reg("B3 x ANBIMA (independente)", "DI1 x ETTJ", "", "erro_fonte", str(e)[:160])


# ======================================================================= arquivos inteiros refeitos pelo próprio coletor (pasta temporária)
def _refazer(modulo, funcoes, arquivos, grupo):
    """Roda funções de um coletor numa pasta temporária e compara os arquivos refeitos com os guardados. arquivos: (nome, chaves, coluna de
    valor, se a fonte revisa)."""
    import importlib
    import tempfile
    mod = importlib.import_module(modulo)
    tmp = Path(tempfile.mkdtemp())
    pasta_orig = mod.PASTA
    mod.PASTA = tmp
    try:
        for fn in funcoes:
            try:
                getattr(mod, fn)()
            except Exception as e:  # noqa: BLE001
                reg(grupo, fn, "", "erro_fonte", str(e)[:160])
    finally:
        mod.PASTA = pasta_orig
    for arq, chaves, valor, revisavel in arquivos:
        novo = tmp / arq
        velho = pasta_orig / arq
        if not novo.exists():
            continue
        try:
            a = ler(velho, dtype=str)
            b = ler(novo, dtype=str)
            ka = a[chaves].agg("|".join, axis=1)
            kb = b[chaves].agg("|".join, axis=1)
            if valor is None:  # só confere se as linhas são as mesmas
                sa, sb = pd.Series(1.0, index=ka.values), pd.Series(1.0, index=kb.values)
            else:
                sa = pd.Series(pd.to_numeric(a[valor], errors="coerce").values, index=ka.values)
                sb = pd.Series(pd.to_numeric(b[valor], errors="coerce").values, index=kb.values)
            data_col = [c for c in chaves if c in ("data", "mes", "trimestre")]
            ult_a = a[data_col[0]].max() if data_col else ""
            ult_b = b[data_col[0]].max() if data_col else ""
            sa = sa[~sa.index.duplicated()].dropna()
            sb = sb[~sb.index.duplicated()].dropna()
            comum = sa.index.intersection(sb.index)
            dif = (sa.loc[comum] - sb.loc[comum]).abs() > 1e-6 * np.maximum(1, sb.loc[comum].abs())
            so_b = sb.index.difference(sa.index)
            so_a = sa.index.difference(sb.index)
            st, txt = "ok", [f"{len(comum)} valores conferidos"]
            if dif.any():
                st = "revisado" if revisavel else "diferente"
                ex = list(comum[dif.values][-3:])
                txt.append(f"{int(dif.sum())} diferem, ex.: " + "; ".join(f"{k}: {sa[k]} x {sb[k]}" for k in ex))
            if len(so_b):
                st = "atrasado" if ult_b > ult_a else ("diferente" if st == "ok" else st)
                txt.append(f"{len(so_b)} valores na fonte que faltam no arquivo (fonte até {ult_b}), ex.: {', '.join(list(so_b[-3:]))}")
            if valor is None and len(so_a):
                txt.append(f"{len(so_a)} linhas do arquivo não estão mais na fonte, ex.: {', '.join(list(so_a[:3]))}")
            reg(grupo, arq.replace(".csv", ""), str(velho.relative_to(RAIZ)), st, "; ".join(txt), ult_a, None, ult_b, None, len(comum))
        except Exception as e:  # noqa: BLE001
            reg(grupo, arq, "", "erro_fonte", str(e)[:160])


def g_macro_outros():
    """Refaz e compara os arquivos de Copom, IBGE, Fed de NY, Tesouro, BIS, BCE, Eurostat, OCDE e FMI."""
    _refazer("macro", ["copom", "pib", "atividade_ibge", "premio_prazo", "leiloes", "calendario"], [
        ("copom.csv", ["reuniao"], "selic", False),
        ("pib_ibge.csv", ["data"], "pib_4tri", True),
        ("atividade_ibge.csv", ["pesquisa", "data"], "indice_sa", True),
        ("premio_prazo_acm.csv", ["data"], "premio_10a", True),
        ("leiloes_tesouro.csv", ["data", "titulo", "tipo", "volta", "vencimento"], "taxa_media", False),
        ("calendario.csv", ["data", "evento", "pais"], None, False),
    ], "IBGE, Fed NY e Tesouro")
    _refazer("global_dados", ["juros_bc", "zona_euro"], [
        ("juros_bancos_centrais.csv", ["pais", "mes"], "taxa", False),
        ("zona_euro_bce.csv", ["serie", "data"], "valor", True),
    ], "BIS, BCE e Eurostat")
    _refazer("mundo", ["inflacao", "atividade", "pib_componentes", "reservas"], [
        ("inflacao_paises.csv", ["pais", "mes"], "inflacao", True),
        ("oecd_atividade.csv", ["indicador", "pais", "mes"], "valor", True),
        ("pib_componentes_br.csv", ["trimestre", "componente"], "valor", True),
        ("reservas_fmi.csv", ["mes", "item"], "valor", True),
    ], "BIS, OCDE, IBGE e FMI")
    _refazer("fiscal", ["rtn", "dpf"], [
        ("rtn.csv", ["mes", "item", "tipo"], "valor", True),
        ("dpf.csv", ["mes"], "total_bi", True),
    ], "Tesouro Nacional")


def g_cruzados():
    """Mesma informação em duas fontes já coletadas: se uma quebrar, a outra acusa. Não vai à internet."""
    fr = ler(DADOS / "macro" / "externo_fred.csv", dtype={"data": str})
    bm = ler(DADOS / "liquidez" / "commodities_bm.csv", dtype={"data": str})
    for cod, nome in (("PCOPPUSDM", "Cobre"), ("PSOYBUSDM", "Soja"), ("PIORECRUSDM", "Minério de ferro")):
        a = fr[fr.codigo == cod].set_index("data").valor
        b = bm[bm.commodity == nome].set_index("data").preco
        v = pd.concat([a, b], axis=1).dropna().iloc[-60:].pct_change().dropna()
        c = v.iloc[:, 0].corr(v.iloc[:, 1])
        reg("FMI x Banco Mundial (independente)", nome, "dados/liquidez/commodities_bm.csv", "ok" if c > 0.5 else "diferente",
            f"correlação de {c:.2f} entre as variações mensais dos últimos 5 anos (os dois medem cotações parecidas, não iguais)", comparados=len(v))
    a = fr[fr.codigo == "GFDEBTN"].set_index("data").valor / 1000  # US$ bilhões; o FRED data o trimestre pelo primeiro dia
    t = ler(DADOS / "global" / "tesouro_divida.csv", dtype={"data": str}).set_index("data").divida_total
    dif = [abs(v / t[t.index <= f"{pd.Period(d, 'Q').end_time:%Y-%m-%d}"].iloc[-1] - 1) for d, v in a.iloc[-20:].items()]
    reg("FRED x Tesouro dos EUA", "dívida federal no fim do trimestre", "dados/global/tesouro_divida.csv", "ok" if max(dif) < 0.005 else "diferente",
        f"diferença máxima de {max(dif) * 100:.2f}% nos últimos {len(dif)} trimestres", comparados=len(dif))
    g = ler(DADOS / "global" / "fmi_global.csv")
    w = ler(DADOS / "macro" / "fmi_weo.csv")
    a = g[(g.pais == "EA20") & (g.indicador == "pib_real") & (g.versao == g.versao.max())].set_index("ano").valor
    b = w[(w.pais == "EURO") & (w.indicador == "NGDP_RPCH") & (w.versao == w.versao.max())].set_index("ano").valor
    d = (a - b).dropna().abs()
    reg("FMI: duas coletas", "PIB da Zona do Euro", "dados/global/fmi_global.csv", "ok" if len(d) and d.max() < 0.11 else "diferente",
        f"diferença máxima de {d.max():.2f} p.p. em {len(d)} anos", comparados=len(d))


GRUPOS = {"sgs": g_sgs, "focus": g_focus, "fred": g_fred, "yahoo": g_yahoo,
          "anbima": g_anbima, "b3": g_b3, "outros": g_macro_outros, "cruzados": g_cruzados}


def alertas(res: list[dict]) -> list[str]:
    """O que merece aviso: valor diferente da fonte ou um grupo inteiro sem conferir. Atraso, revisão da fonte e falha de uma série só ficam no
    relatório: a página Dados e a coleta já cuidam disso."""
    return [f"- {r['grupo']}, {r['serie']}: {r['detalhe']}" for r in res if r["status"] == "diferente" or r["serie"] == "(grupo inteiro)"]


def relatorio():
    """Grava auditoria/resultado.csv e auditoria/relatorio.md, com os problemas primeiro."""
    SAIDA.mkdir(exist_ok=True)
    df = pd.DataFrame(RES)
    df.to_csv(SAIDA / "resultado.csv", index=False)
    ordem = {"diferente": 0, "atrasado": 1, "erro_fonte": 2, "aviso": 3, "revisado": 4, "ok": 5}
    df["o"] = df.status.map(ordem)
    linhas = [f"# Auditoria das séries – {HOJE:%d/%m/%Y}", "",
              "Contagem por status: " + ", ".join(f"{k}: {v}" for k, v in df.status.value_counts().items()), ""]
    for st in sorted(df.status.unique(), key=lambda s: ordem.get(s, 9)):
        linhas += [f"## {st}", "", "| grupo | série | último guardado | último na fonte | detalhe |", "|---|---|---|---|---|"]
        for r in df[df.status == st].itertuples():
            linhas.append(f"| {r.grupo} | {r.serie} | {r.salvo_data} {'' if pd.isna(r.salvo_valor) else r.salvo_valor} | "
                          f"{r.fonte_data} {'' if pd.isna(r.fonte_valor) else r.fonte_valor} | {str(r.detalhe).replace('|', '/')} |")
        linhas.append("")
    (SAIDA / "relatorio.md").write_text("\n".join(linhas), encoding="utf-8")
    if avisos := alertas(RES):  # o workflow abre uma issue com este arquivo
        (SAIDA / "alerta.md").write_text("\n".join([f"{len(avisos)} item(ns) para olhar na auditoria de {HOJE:%d/%m/%Y}:", "", *avisos]), encoding="utf-8")
    print("\n".join(linhas))
    print("===CSV===")
    print(df.drop(columns="o").to_json(orient="records", force_ascii=False))
    print("===FIM===")


def main(args):
    grupos = [a for a in args if a in GRUPOS] or list(GRUPOS)
    for g in grupos:
        print(f"\n[{g}]")
        try:
            GRUPOS[g]()
        except Exception:  # noqa: BLE001
            traceback.print_exc()
            reg(g, "(grupo inteiro)", "", "erro_fonte", traceback.format_exc(limit=1)[-200:])
    relatorio()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
