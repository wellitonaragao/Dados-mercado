"""Dados públicos da ANBIMA: títulos públicos, ETTJ (fechamento e 12h) e curvas de crédito.

A ANBIMA mantém só os últimos ~5 pregões nessas consultas, por isso a coleta é diária.

Saídas (acumuladas, uma linha por data e item):
    dados/anbima/titulos_publicos.csv   taxas indicativas, PU e intervalos de todos os títulos públicos
    dados/anbima/ettj.csv               ETTJ de fechamento: real (IPCA), nominal (pré) e inflação implícita
    dados/anbima/ettj_parametros.csv    parâmetros de Svensson da ETTJ (betas e lambdas)
    dados/anbima/ettj_12h.csv           ETTJ intradiária das 12h (pré e IPCA) e o fechamento do dia anterior
    dados/anbima/curvas_credito.csv     spread de crédito (% a.a.) por prazo e rating: AAA, AA e A
"""
from __future__ import annotations

import io
import time
from datetime import date

import pandas as pd
import requests

from comum import DADOS, gravar_csv

PASTA = DADOS / "anbima"
CABECALHO = {"User-Agent": "Mozilla/5.0 (coleta diaria de dados publicos)"}
URL_TITULOS = "https://www.anbima.com.br/informacoes/merc-sec/arqs/ms{yymmdd}.txt"
URL_ETTJ = "https://www.anbima.com.br/informacoes/est-termo/CZ-down.asp"
URL_ETTJ_12H = "https://www.anbima.com.br/informacoes/curvas-intradiarias/cIntra-down.asp"
URL_CREDITO = "https://www.anbima.com.br/informacoes/curvas-debentures/CD-down.asp"


def _pedir(metodo: str, url: str, **kw) -> requests.Response:
    for tentativa in range(4):
        try:
            r = requests.request(metodo, url, headers=CABECALHO, timeout=60, **kw)
            if r.status_code in (200, 404):
                return r
        except requests.RequestException:
            pass
        time.sleep(3 * (tentativa + 1))
    raise RuntimeError(f"falha ao acessar {url}")


def _form(url: str, d: date, idioma: bool = True) -> str:
    dados = {"escolha": "2", "saida": "csv", "Dt_Ref": d.strftime("%d/%m/%Y")}
    if idioma:
        dados["Idioma"] = "PT"
    return _pedir("POST", url, data=dados).content.decode("latin-1")


def _num(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s.astype(str).str.strip().str.replace(".", "", regex=False).str.replace(",", ".", regex=False),
                         errors="coerce")


def _blocos(texto: str) -> list[list[str]]:
    blocos, atual = [], []
    for linha in texto.replace("\r", "").split("\n"):
        if linha.strip():
            atual.append(linha.strip())
        elif atual:
            blocos.append(atual)
            atual = []
    if atual:
        blocos.append(atual)
    return blocos


# ---------------------------------------------------------------- títulos públicos
def titulos(d: date) -> bool:
    """Grava as taxas indicativas, PU e intervalos dos títulos públicos do dia d em titulos_publicos.csv. False se a ANBIMA ainda não publicou
    o dia."""
    r = _pedir("GET", URL_TITULOS.format(yymmdd=d.strftime("%y%m%d")))
    if r.status_code != 200:
        return False
    linhas = [x for x in r.content.decode("latin-1").splitlines() if "@" in x]
    if len(linhas) < 2:
        return False
    df = pd.read_csv(io.StringIO("\n".join(linhas)), sep="@", dtype=str)
    df.columns = ["titulo", "data", "codigo_selic", "data_base", "vencimento", "tx_compra", "tx_venda",
                  "tx_indicativa", "pu", "desvio_padrao", "int_inf_d0", "int_sup_d0", "int_inf_d1",
                  "int_sup_d1", "criterio"][: len(df.columns)]
    if (df.data != d.strftime("%Y%m%d")).any():
        return False
    for c in ["data", "data_base", "vencimento"]:
        df[c] = pd.to_datetime(df[c], format="%Y%m%d").dt.strftime("%Y-%m-%d")
    for c in ["tx_compra", "tx_venda", "tx_indicativa", "pu", "int_inf_d0", "int_sup_d0", "int_inf_d1", "int_sup_d1"]:
        if c in df:
            df[c] = pd.to_numeric(df[c].str.replace(",", ".", regex=False), errors="coerce")
    if "desvio_padrao" in df:
        df["desvio_padrao"] = pd.to_numeric(df.desvio_padrao.str.replace(",", ".", regex=False), errors="coerce")
    df = df[["data"] + [c for c in df.columns if c != "data"]]
    df["fonte"] = "ANBIMA"
    gravar_csv(PASTA / "titulos_publicos.csv", df, chaves=["data"], ordem=["data", "titulo", "vencimento"])
    print(f"  ANBIMA títulos {d}: {len(df)} títulos ({(df.titulo == 'NTN-B').sum()} NTN-B)")
    return True


# ---------------------------------------------------------------- ETTJ de fechamento
def ettj(d: date) -> bool:
    """Grava a ETTJ de fechamento do dia d: vértices (ettj.csv, % a.a. base 252) e parâmetros de Svensson (ettj_parametros.csv). False se o dia
    não saiu."""
    blocos = _blocos(_form(URL_ETTJ, d))
    if not blocos or not blocos[0][0].startswith(d.strftime("%d/%m/%Y")):
        return False
    # parâmetros
    p = pd.read_csv(io.StringIO("\n".join(blocos[0])), sep=";", dtype=str)
    p.columns = ["curva", "beta1", "beta2", "beta3", "beta4", "lambda1", "lambda2"]
    for c in p.columns[1:]:
        p[c] = pd.to_numeric(p[c].str.replace(",", ".", regex=False), errors="coerce")
    p["curva"] = p.curva.str.strip().map({"PREFIXADOS": "pre", "IPCA": "ipca"}).fillna(p.curva)
    p.insert(0, "data", d.isoformat())
    # vértices
    bloco = next(b for b in blocos if b[0].lower().startswith("ettj infla"))
    v = pd.read_csv(io.StringIO("\n".join(bloco[1:])), sep=";", dtype=str)
    v.columns = ["dias_uteis", "real", "nominal", "implicita"]
    v = v.apply(_num)
    v["dias_uteis"] = v.dias_uteis.astype(int)
    v.insert(0, "data", d.isoformat())
    gravar_csv(PASTA / "ettj.csv", v, chaves=["data"], ordem=["data", "dias_uteis"])
    gravar_csv(PASTA / "ettj_parametros.csv", p, chaves=["data"], ordem=["data", "curva"])
    print(f"  ANBIMA ETTJ {d}: {len(v)} vértices")
    return True


# ---------------------------------------------------------------- ETTJ das 12h
def ettj_12h(d: date) -> bool:
    """Grava a ETTJ das 12h do dia d (pré e IPCA) com o fechamento anterior ao lado, em ettj_12h.csv. False se o dia não saiu."""
    texto = _form(URL_ETTJ_12H, d, idioma=False)
    partes = []
    for b in _blocos(texto):
        if not b[0].upper().startswith("ETTJ") or len(b) < 4:
            continue
        if b[1] != d.strftime("%d/%m/%Y"):
            return False
        curva = "ipca" if "IPCA" in b[0].upper() else "pre"
        t = pd.read_csv(io.StringIO("\n".join(b[2:])), sep=";", dtype=str)
        t.columns = ["dias_uteis", "fechamento_anterior", "taxa_12h"]
        t = t.apply(_num)
        t["dias_uteis"] = t.dias_uteis.astype(int)
        t.insert(0, "curva", curva)
        partes.append(t)
    if not partes:
        return False
    df = pd.concat(partes, ignore_index=True)
    df.insert(0, "data", d.isoformat())
    gravar_csv(PASTA / "ettj_12h.csv", df, chaves=["data"], ordem=["data", "curva", "dias_uteis"])
    print(f"  ANBIMA ETTJ 12h {d}: {len(df)} vértices")
    return True


# ---------------------------------------------------------------- curvas de crédito
def credito(d: date) -> bool:
    """Grava as curvas de crédito do dia d (spread em % a.a. por prazo, ratings AAA, AA e A) em curvas_credito.csv. False se o dia não saiu."""
    blocos = _blocos(_form(URL_CREDITO, d))
    bloco = next((b for b in blocos if any(x.lower().startswith("vertices") for x in b)), None)
    if not bloco:
        return False
    i = next(k for k, x in enumerate(bloco) if x.lower().startswith("vertices"))
    df = pd.read_csv(io.StringIO("\n".join(bloco[i:])), sep=";", dtype=str)
    df.columns = ["prazo_anos", "aaa", "aa", "a"]
    df = df.apply(lambda s: pd.to_numeric(s.str.replace(",", ".", regex=False), errors="coerce")).dropna(how="all")
    if df.empty:
        return False
    df.insert(0, "data", d.isoformat())
    gravar_csv(PASTA / "curvas_credito.csv", df, chaves=["data"], ordem=["data", "prazo_anos"])
    print(f"  ANBIMA crédito {d}: {len(df)} prazos")
    return True


COLETORES = {
    "titulos_publicos": titulos,
    "ettj": ettj,
    "ettj_12h": ettj_12h,
    "curvas_credito": credito,
}
