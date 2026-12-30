"""Histórico próprio para o índice 80/20 (exterior).

Coleta, valida e ACRESCENTA dados em data/ (um CSV por série: data, valor, fonte, data_coleta).
Nunca reescreve o passado: se uma fonte mudar um valor já salvo, a divergência vai para
data/revisoes.csv e o valor salvo fica como estava. Rodar duas vezes no mesmo dia não duplica linhas.

Séries:
- ETFs ACWI e AGG (Yahoo Finance, fonte não oficial): fechamento bruto, fechamento ajustado
  (retorno total, como coletado no dia) e dividendos na data ex.
- PTAX venda (BCB SGS 1) e CDI diário (BCB SGS 12, % ao dia).
- SOFR e Fed Funds efetivo (FRED, fredgraph.csv, sem chave).
- Cupom cambial limpo e taxa pré de 30 dias (B3, arquivo TaxaSwap; coleta diária desde 2015, 2008–2014 por backfill_8020.py --b3): custo real do hedge cambial.

Validações das linhas novas (se falhar, nada é salvo e o script sai com código 2):
- data repetida;
- salto diário acima de 8% no ACWI ou 3% no AGG (fechamento ajustado);
- série parada há mais de 5 dias úteis.
Use --aceitar-saltos para gravar um salto verdadeiro (ex.: crise) depois de conferir.

Uso:
  python scripts/coleta/coletar.py                # atualização diária
  python scripts/coleta/coletar.py --aceitar-saltos
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import argparse
import io
import json
import os
import time
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import requests

from comum import fred_serie, relatar

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "data"
INICIO = "2010-01-01"
HOJE = datetime.now(ZoneInfo("America/Sao_Paulo")).date()
COLETA = HOJE.isoformat()

# arquivo: (fonte, tolerância relativa para considerar revisão)
SERIES = {
    "etf_acwi_fechamento": ("Yahoo Finance (ACWI, fechamento bruto)", 1e-6),
    "etf_acwi_ajustado": ("Yahoo Finance (ACWI, fechamento ajustado)", None),  # muda a cada dividendo: não é revisão
    "etf_acwi_dividendos": ("Yahoo Finance (ACWI, dividendo na data ex)", 1e-6),
    "etf_agg_fechamento": ("Yahoo Finance (AGG, fechamento bruto)", 1e-6),
    "etf_agg_ajustado": ("Yahoo Finance (AGG, fechamento ajustado)", None),
    "etf_agg_dividendos": ("Yahoo Finance (AGG, dividendo na data ex)", 1e-6),
    "ptax_venda": ("BCB SGS 1", 1e-9),
    "cdi_diario": ("BCB SGS 12", 1e-9),
    "sofr": ("FRED SOFR", 1e-9),
    "cupom_limpo_30d": ("B3 TaxaSwap, curva DCP (cupom cambial limpo), 30 dias corridos, % a.a. linear 360", 1e-9),
    "pre_30d": ("B3 TaxaSwap, curva PRE (DI × pré), 30 dias corridos, % a.a. base 252", 1e-9),
    "fed_funds": ("FRED DFF", 1e-9),
}
SALTO_MAX = {"etf_acwi_ajustado": 0.08, "etf_agg_ajustado": 0.03}
PARADA_MAX_DU = 5


def tentar(f, *a, n=3, espera=20, **k):
    for i in range(n):
        try:
            return f(*a, **k)
        except Exception as e:
            if i == n - 1:
                raise
            print(f"  tentativa {i + 1} falhou ({e}); nova tentativa em {espera * (i + 1)} s")
            time.sleep(espera * (i + 1))


# ------------------------------------------------------------------ fontes
def yahoo(desde: str) -> dict[str, pd.Series]:
    """Fechamento, série ajustada e dividendos dos ETFs ACWI e AGG desde a data pedida."""
    import yfinance as yf
    out = {}
    for t in ("ACWI", "AGG"):
        def baixar():
            h = yf.Ticker(t).history(start=desde, auto_adjust=False, actions=True)
            if h.empty:
                raise RuntimeError(f"Yahoo não devolveu {t}")
            return h
        h = tentar(baixar)
        h.index = h.index.tz_localize(None).strftime("%Y-%m-%d")
        h = h[h.index < COLETA]  # o dia de hoje ainda não fechou
        k = t.lower()
        out[f"etf_{k}_fechamento"] = h["Close"].round(4)
        out[f"etf_{k}_ajustado"] = h["Adj Close"].round(4)
        dv = h["Dividends"]
        out[f"etf_{k}_dividendos"] = dv[dv > 0].round(6)
    return out


def sgs(codigo: int, desde: str) -> pd.Series:
    """Série diária do SGS do Banco Central desde a data pedida, em janelas de 5 anos (o SGS limita a consulta a 10)."""
    from bcb import sgs as bcb_sgs
    ini = pd.Timestamp(desde)
    partes = []
    while ini.date() <= HOJE:  # janelas de 5 anos: o SGS limita séries diárias a 10 anos por consulta
        fim = min(ini + pd.DateOffset(years=5) - pd.Timedelta(days=1), pd.Timestamp(HOJE))
        x = tentar(bcb_sgs.get, {"v": codigo}, start=ini.strftime("%Y-%m-%d"), end=fim.strftime("%Y-%m-%d"))
        partes.append(x["v"])
        ini = fim + pd.Timedelta(days=1)
    s = pd.concat(partes)
    s.index = pd.to_datetime(s.index).strftime("%Y-%m-%d")
    return s[~s.index.duplicated(keep="last")].dropna()


def _taxaswap(d: date):
    """Curvas DCP (cupom cambial limpo) e PRE do arquivo TaxaSwap da B3 do dia d, interpoladas em 30 dias corridos."""
    import zipfile
    url = f"https://www.b3.com.br/pesquisapregao/download?filelist=TS{d:%y%m%d}.ex_"
    r = requests.get(url, timeout=60)
    if r.status_code != 200 or len(r.content) < 1000:
        return None
    try:
        z1 = zipfile.ZipFile(io.BytesIO(r.content))
        z2 = zipfile.ZipFile(io.BytesIO(z1.read(z1.namelist()[0])))
        txt = z2.read(z2.namelist()[0]).decode("latin1")
    except (zipfile.BadZipFile, IndexError) as e:  # página de erro no lugar do arquivo: conta como dia sem dado, e o log diz qual
        print(f"  TaxaSwap {d}: arquivo ilegível ({type(e).__name__}: {e})")
        return None
    curvas = {"DCP": [], "DOC": [], "PRE": []}  # DCP só existe desde 04/2022; antes, DOC (DI × dólar, cupom limpo), igual no prazo de 30 dias
    for x in txt.splitlines():
        k = x[21:26].strip()
        if k in curvas and len(x) >= 66:
            dc = int(x[41:46])
            tx = int(x[52:66]) / 1e7 * (-1 if x[51] == "-" else 1)
            curvas[k].append((dc, tx))
    out = {}
    for k, v in curvas.items():
        v = sorted(t for t in v if t[0] >= 7)
        if len(v) >= 3:
            out[k] = float(np.interp(30, [a for a, _ in v], [b for _, b in v]))
    cupom = out.get("DCP", out.get("DOC"))
    if cupom is None or "PRE" not in out:
        return None
    return d.isoformat(), cupom, out["PRE"]


def b3_hedge(desde: str) -> tuple[pd.Series, pd.Series]:
    from concurrent.futures import ThreadPoolExecutor
    dias = [x.date() for x in pd.bdate_range(desde, HOJE - timedelta(days=1))]
    with ThreadPoolExecutor(8) as ex:
        res = [r for r in ex.map(lambda d: tentar(_taxaswap, d, n=4, espera=15), dias) if r]  # a B3 às vezes passa de 60 s
    if not res:
        raise RuntimeError("B3 não devolveu nenhum arquivo TaxaSwap")
    idx = [a for a, _, _ in res]
    return pd.Series([b for _, b, _ in res], index=idx).round(4), pd.Series([c for _, _, c in res], index=idx).round(4)


def fred(codigo: str, desde: str) -> pd.Series:
    def baixar(url):
        r = requests.get(url, timeout=60)
        r.raise_for_status()
        return r.text
    return tentar(fred_serie, codigo, baixar, desde).set_index("data").valor


def sofr_nyfed(desde: str) -> pd.Series:
    """SOFR direto de quem o publica (Fed de Nova York; API aberta, sem chave), em % a.a. É o mesmo número do FRED,
    que só republica: usado quando o FRED recusa a coleta (403 desde 18/12/2026)."""
    def baixar():
        r = requests.get("https://markets.newyorkfed.org/api/rates/secured/sofr/search.json",
                         params={"startDate": desde, "endDate": HOJE.isoformat()}, timeout=60)
        r.raise_for_status()
        return r.json()["refRates"]
    linhas = [(x["effectiveDate"], float(x["percentRate"])) for x in tentar(baixar) if x.get("type", "SOFR") == "SOFR"]
    if not linhas:
        raise RuntimeError("Fed de Nova York não devolveu o SOFR")
    return pd.Series(dict(linhas)).sort_index()


def falha_de_download(e: Exception) -> int:
    """A primeira falha só deixa a marca em data/ (o vigia_coletas.py dispara mais uma tentativa). Se a marca já existe,
    o dado não chegou também na última tentativa: vermelho."""
    marca, motivo = DADOS / "pendencia_coleta.json", f"Falha ao baixar dados em {COLETA}: {e}"
    if os.environ.get("GITHUB_ACTIONS") and not marca.exists():
        marca.write_text(json.dumps({"": COLETA}) + "\n", encoding="utf-8")
        relatar([("pendente", "índice 80/20 (exterior)", motivo)])
        return 0
    relatar([("alerta", "índice 80/20 (exterior)", motivo)])
    Path(RAIZ / "erro_coleta.txt").write_text(motivo + "\n", encoding="utf-8")
    return 2


# ------------------------------------------------------------------ armazenamento (só acréscimo)
def ler(nome: str) -> pd.DataFrame:
    c = DADOS / f"{nome}.csv"
    if c.exists():
        return pd.read_csv(c, dtype={"data": str})
    return pd.DataFrame(columns=["data", "valor", "fonte", "data_coleta"])


def novas_linhas(nome: str, s: pd.Series, fonte: str, tol: float | None, revisoes: list) -> pd.DataFrame:
    """Devolve só as datas que ainda não estão salvas; registra divergências nas datas já salvas."""
    antigo = ler(nome)
    salvo = antigo.set_index("data").valor.astype(float) if len(antigo) else pd.Series(dtype=float)
    s = s.dropna()
    if tol is not None and len(salvo):
        comum = s.index.intersection(salvo.index)
        for d in comum:
            a, b = float(salvo[d]), float(s[d])
            if abs(a - b) > tol * max(1.0, abs(a)):
                revisoes.append({"serie": nome, "data": d, "valor_salvo": a, "valor_fonte": b, "data_coleta": COLETA})
    novo = s[~s.index.isin(salvo.index)]
    return pd.DataFrame({"data": novo.index, "valor": novo.values, "fonte": fonte, "data_coleta": COLETA})


def dias_uteis(de: str, ate: date) -> int:
    return int(np.busday_count(pd.Timestamp(de).date(), ate))


def validar(nome: str, novo: pd.DataFrame, antigo: pd.DataFrame, aceitar_saltos: bool) -> list[str]:
    """Confere as linhas novas antes de gravar: data repetida, salto acima do limite e série parada. Devolve a lista de erros (vazia = pode
    gravar)."""
    erros = []
    if novo.data.duplicated().any():
        erros.append(f"{nome}: data repetida nas linhas novas ({novo.data[novo.data.duplicated()].tolist()})")
    if nome in SALTO_MAX and len(novo) and len(antigo) and not aceitar_saltos:
        s = pd.concat([antigo.set_index("data").valor.astype(float).tail(1), novo.set_index("data").valor.astype(float)])
        r = s.pct_change().iloc[1:]
        grandes = r[r.abs() > SALTO_MAX[nome]]
        for d, v in grandes.items():
            erros.append(f"{nome}: variação de {v:+.2%} em {d} (limite {SALTO_MAX[nome]:.0%})")
    if not nome.endswith("_dividendos"):
        ult = max(list(antigo.data) + list(novo.data)) if len(antigo) or len(novo) else None
        if ult is None:
            erros.append(f"{nome}: série vazia")
        else:
            # SOFR e Fed Funds saem de manhã nos EUA; às 7h de Brasília o dado de ontem ainda pode faltar
            if dias_uteis(ult, HOJE) > PARADA_MAX_DU:
                erros.append(f"{nome}: último dado em {ult}, parada há {dias_uteis(ult, HOJE)} dias úteis")
    return erros


def main() -> int:
    """Coleta os insumos do índice 80/20, valida e só acrescenta linhas; valor antigo que mudou na fonte vai para data/revisoes.csv."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--aceitar-saltos", action="store_true")
    a = ap.parse_args()
    DADOS.mkdir(exist_ok=True)

    def desde(nome, folga=20):
        df = ler(nome)
        return INICIO if df.empty else (pd.Timestamp(df.data.max()) - pd.Timedelta(days=folga)).strftime("%Y-%m-%d")

    print(f"Coleta {COLETA}")
    dados, fonte_usada = {}, {}
    try:
        ini_y = min(desde("etf_acwi_fechamento"), desde("etf_agg_fechamento"))
        dados.update(yahoo(ini_y))
        dados["ptax_venda"] = sgs(1, desde("ptax_venda"))
        dados["cdi_diario"] = sgs(12, desde("cdi_diario"))
        try:
            dados["sofr"] = fred("SOFR", desde("sofr"))
        except Exception as e:  # noqa: BLE001 – FRED fora: o SOFR vem da fonte original, com a fonte gravada na linha
            print(f"  aviso: FRED sem o SOFR ({e}); usando o Fed de Nova York")
            dados["sofr"], fonte_usada["sofr"] = sofr_nyfed(desde("sofr")), "NY Fed SOFR (API de taxas de referência)"
        try:
            dados["fed_funds"] = fred("DFF", desde("fed_funds"))
        except Exception as e:  # noqa: BLE001 – o índice só usa o Fed Funds antes de 03/04/2018 (já gravado)
            print(f"  aviso: FRED sem o Fed Funds ({e}); série fica como está até o FRED voltar")
        ini_b3 = min(desde("cupom_limpo_30d", folga=7), desde("pre_30d", folga=7))
        dados["cupom_limpo_30d"], dados["pre_30d"] = b3_hedge(max(ini_b3, "2015-01-02"))
    except Exception as e:
        print(f"ERRO na coleta: {e}")
        return falha_de_download(e)

    revisoes, erros, gravar = [], [], {}
    for nome, (fonte, tol) in SERIES.items():
        if nome not in dados:  # fonte fora hoje e série que o índice não usa mais (Fed Funds): fica como está
            continue
        antigo = ler(nome)
        novo = novas_linhas(nome, dados[nome], fonte_usada.get(nome, fonte), tol, revisoes)
        erros += validar(nome, novo, antigo, a.aceitar_saltos)
        gravar[nome] = (antigo, novo)

    if erros:
        msg = "Validação falhou; nada foi salvo.\n\n" + "\n".join(f"- {e}" for e in erros)
        print(msg)
        Path(RAIZ / "erro_coleta.txt").write_text(msg + "\n", encoding="utf-8")
        relatar([("alerta", "índice 80/20 (validação)", "; ".join(erros))])
        return 2

    (DADOS / "pendencia_coleta.json").unlink(missing_ok=True)
    for nome, (antigo, novo) in gravar.items():
        if len(novo):
            pd.concat([antigo, novo]).sort_values("data").to_csv(DADOS / f"{nome}.csv", index=False)
        print(f"  {nome}: +{len(novo)} linhas (total {len(antigo) + len(novo)}, até {max(list(antigo.data) + list(novo.data))})")
    if revisoes:
        r = pd.DataFrame(revisoes)
        c = DADOS / "revisoes.csv"
        if c.exists():
            ant = pd.read_csv(c, dtype={"data": str})
            r = pd.concat([ant, r]).drop_duplicates(["serie", "data", "valor_fonte"], keep="first")
        r.to_csv(c, index=False)
        print(f"  revisões registradas: {len(revisoes)} (ver data/revisoes.csv)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
