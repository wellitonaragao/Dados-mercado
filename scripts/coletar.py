"""Histórico próprio para o índice entidade 80/20 (exterior).

Coleta, valida e ACRESCENTA dados em data/ (um CSV por série: data, valor, fonte, data_coleta).
Nunca reescreve o passado: se uma fonte mudar um valor já salvo, a divergência vai para
data/revisoes.csv e o valor salvo fica como estava. Rodar duas vezes no mesmo dia não duplica linhas.

Séries:
- ETFs ACWI e AGG (Yahoo Finance, fonte não oficial): fechamento bruto, fechamento ajustado
  (retorno total, como coletado no dia) e dividendos na data ex.
- PTAX venda (BCB SGS 1) e CDI diário (BCB SGS 12, % ao dia).
- SOFR e Fed Funds efetivo (FRED, fredgraph.csv, sem chave).

Validações das linhas novas (se falhar, nada é salvo e o script sai com código 2):
- data repetida;
- salto diário acima de 8% no ACWI ou 3% no AGG (fechamento ajustado);
- série parada há mais de 5 dias úteis.
Use --aceitar-saltos para gravar um salto verdadeiro (ex.: crise) depois de conferir.

Uso:
  python scripts/coletar.py                # atualização diária
  python scripts/coletar.py --aceitar-saltos
"""
from __future__ import annotations

import argparse
import io
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parents[1]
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
    "fed_funds": ("FRED DFF", 1e-9),
}
SALTO_MAX = {"etf_acwi_ajustado": 0.08, "etf_agg_ajustado": 0.03}
PARADA_MAX_DU = 5


class ErroValidacao(Exception):
    pass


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


def fred(codigo: str, desde: str) -> pd.Series:
    def baixar():
        r = requests.get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={codigo}&cosd={desde}", timeout=60)
        r.raise_for_status()
        return r.text
    df = pd.read_csv(io.StringIO(tentar(baixar)))
    df.columns = ["data", "valor"]
    df["valor"] = pd.to_numeric(df.valor, errors="coerce")
    return df.dropna().set_index("data").valor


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
    ap = argparse.ArgumentParser()
    ap.add_argument("--aceitar-saltos", action="store_true")
    a = ap.parse_args()
    DADOS.mkdir(exist_ok=True)

    def desde(nome, folga=20):
        df = ler(nome)
        return INICIO if df.empty else (pd.Timestamp(df.data.max()) - pd.Timedelta(days=folga)).strftime("%Y-%m-%d")

    print(f"Coleta {COLETA}")
    dados = {}
    try:
        ini_y = min(desde("etf_acwi_fechamento"), desde("etf_agg_fechamento"))
        dados.update(yahoo(ini_y))
        dados["ptax_venda"] = sgs(1, desde("ptax_venda"))
        dados["cdi_diario"] = sgs(12, desde("cdi_diario"))
        dados["sofr"] = fred("SOFR", desde("sofr"))
        dados["fed_funds"] = fred("DFF", desde("fed_funds"))
    except Exception as e:
        print(f"ERRO na coleta: {e}")
        Path(RAIZ / "erro_coleta.txt").write_text(f"Falha ao baixar dados em {COLETA}: {e}\n", encoding="utf-8")
        return 2

    revisoes, erros, gravar = [], [], {}
    for nome, (fonte, tol) in SERIES.items():
        antigo = ler(nome)
        novo = novas_linhas(nome, dados[nome], fonte, tol, revisoes)
        erros += validar(nome, novo, antigo, a.aceitar_saltos)
        gravar[nome] = (antigo, novo)

    if erros:
        msg = "Validação falhou; nada foi salvo.\n\n" + "\n".join(f"- {e}" for e in erros)
        print(msg)
        Path(RAIZ / "erro_coleta.txt").write_text(msg + "\n", encoding="utf-8")
        return 2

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
