"""Índices ANBIMA: família IMA e família IDA (IDA e IDA LIQ).

IMA: o quadro resumo diário tem série histórica pública desde 2001 (consulta "série histórica").
     A composição das carteiras só fica disponível nos últimos ~5 dias úteis.
IDA: o site público só mantém os últimos ~5 dias úteis; o histórico anterior é do ANBIMA Feed/ANBIMA Data.

Saídas:
    dados/anbima/ima_resumo.csv                       quadro resumo diário de todos os IMAs
    dados/anbima/ima_carteira/AAAA/AAAA-MM-DD.csv.gz  composição de cada IMA (título a título)
    dados/anbima/ida_resumo.csv                       quadro resumo diário do IDA e do IDA LIQ
    dados/anbima/ida_rating.csv                       composição de cada IDA por rating
    dados/anbima/ida_carteira/AAAA/AAAA-MM-DD.csv.gz  carteira diária do IDA-GERAL (debênture a debênture)
"""
from __future__ import annotations

import io
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pandas as pd

from anbima import PASTA, _blocos, _num, _pedir
from comum import gravar_csv

URL_IMA_SH = "https://www.anbima.com.br/informacoes/ima/ima-sh-down.asp"
URL_IMA_CART = "https://www.anbima.com.br/informacoes/ima/ima-carteira-down.asp"
URL_IDA = "https://www.anbima.com.br/informacoes/ida/IDA_down.asp"
URL_IDA_LIQ = "https://www.anbima.com.br/informacoes/ida-liquidez/IDA_LIQ_down.asp"
IMAS = ["irf-m", "irf-m 1", "irf-m 1+", "ima-b", "ima-b 5", "ima-b 5+", "ima-c", "ima-s", "ima-geral", "ima-geral ex-c"]

COL_IMA = ["indice", "data", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m", "peso",
           "duration_du", "carteira_mercado_mil", "num_operacoes", "qtd_negociada_mil", "valor_negociado_mil",
           "pmr", "convexidade", "yield", "redemption_yield"]
COL_IMA_CART = ["data", "titulo", "vencimento", "codigo_selic", "isin", "taxa_indicativa", "pu", "pu_juros",
                "quantidade_mil", "quantidade_teorica", "carteira_mercado_mil", "peso", "prazo_du", "duration_du",
                "num_operacoes", "qtd_negociada_mil", "valor_negociado_mil", "pmr", "convexidade"]
COL_IDA = ["indice", "data", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m",
           "duration_du", "peso", "valor_mercado_mi"]
COL_IDA_CART = ["data", "codigo", "emissor", "isin", "vencimento", "indexador", "taxa_indicativa", "pu",
                "pu_evento", "tipo_evento", "peso", "quantidade_teorica", "valor_mercado_mi", "duration_du"]


def _data_iso(s: pd.Series) -> pd.Series:
    return pd.to_datetime(s.str.strip(), format="%d/%m/%Y", errors="coerce").dt.strftime("%Y-%m-%d")


def _tabela(linhas: list[str], colunas: list[str], texto_cols=()) -> pd.DataFrame:
    """Linhas separadas por ponto e vírgula em tabela, com datas em AAAA-MM-DD e números no padrão brasileiro convertidos."""
    linhas = [x for x in linhas if x.strip() and ";" in x]
    if not linhas:
        return pd.DataFrame(columns=colunas)
    df = pd.read_csv(io.StringIO("\n".join(linhas)), sep=";", dtype=str, header=None)
    df = df.iloc[:, : len(colunas)]
    df.columns = colunas[: df.shape[1]]
    for c in df.columns:
        if c in texto_cols:
            df[c] = df[c].str.strip()
        elif c in ("data", "vencimento"):
            df[c] = _data_iso(df[c])
        else:
            df[c] = _num(df[c].str.replace("%", "", regex=False).str.replace("--", "", regex=False))
    return df


# ---------------------------------------------------------------- IMA
def _ima_resumo_dia(d: date) -> pd.DataFrame | None:
    texto = _pedir("POST", URL_IMA_SH, data={"Pai": "ima", "escolha": "2", "Idioma": "PT", "saida": "csv",
                                             "Dt_Ref": d.strftime("%d/%m/%Y")}).content.decode("latin-1")
    for b in _blocos(texto):
        if any(x.startswith("Índice;") or x.startswith("Indice;") for x in b[:3]):
            i = next(k for k, x in enumerate(b) if x.lower().startswith(("índice;", "indice;")))
            df = _tabela(b[i + 1:], COL_IMA, texto_cols=("indice",))
            df = df[df.data == d.isoformat()]
            return df if len(df) else None
    return None


def ima_resumo(d: date) -> bool:
    df = _ima_resumo_dia(d)
    if df is None:
        return False
    gravar_csv(PASTA / "ima_resumo.csv", df[COL_IMA], chaves=["data"], ordem=["data", "indice"])
    print(f"  IMA resumo {d}: {len(df)} índices")
    return True


def ima_resumo_lote(datas: list[date], trabalhadores: int = 6) -> int:
    """Recupera muitas datas em paralelo (série histórica) e grava uma vez só."""
    with ThreadPoolExecutor(max_workers=trabalhadores) as ex:
        partes = [p for p in ex.map(_ima_resumo_dia, datas) if p is not None]
    if partes:
        gravar_csv(PASTA / "ima_resumo.csv", pd.concat(partes, ignore_index=True)[COL_IMA],
                   chaves=["data"], ordem=["data", "indice"])
    print(f"  IMA resumo: {len(partes)} datas gravadas de {len(datas)} pedidas")
    return len(partes)


def ima_carteira(d: date) -> bool:
    """Carteira teórica de cada IMA no dia, título a título, em ima_carteira/AAAA. False se o dia não saiu."""
    partes = []
    for ind in IMAS:
        texto = _pedir("POST", URL_IMA_CART, data={"Pai": "ima", "escolha": "2", "Idioma": "PT", "saida": "csv",
                                                   "consulta": "Carteira", "indice": ind,
                                                   "Dt_Ref": d.strftime("%d/%m/%Y")}).content.decode("latin-1")
        for b in _blocos(texto):
            cab = next((k for k, x in enumerate(b) if x.lower().startswith("data de")), None)
            if cab is None:
                continue
            df = _tabela(b[cab + 1:], COL_IMA_CART, texto_cols=("titulo", "codigo_selic", "isin"))
            df = df[df.data == d.isoformat()]
            if len(df):
                df.insert(1, "indice", ind.upper())
                partes.append(df)
    if not partes:
        return False
    df = pd.concat(partes, ignore_index=True)
    destino = PASTA / "ima_carteira" / str(d.year) / f"{d.isoformat()}.csv.gz"
    destino.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(destino, index=False, compression={"method": "gzip", "mtime": 0})
    print(f"  IMA carteiras {d}: {df.indice.nunique()} índices, {len(df)} linhas")
    return True


# ---------------------------------------------------------------- IDA
def _ida_form(url: str, tipo: str, d: date) -> str:
    return _pedir("POST", url, data={"tipo": tipo, "indice": "GERAL", "escolha": "2", "Idioma": "PT", "saida": "csv",
                                     "DataIniD": d.strftime("%d/%m/%Y"),
                                     "DataIniM": d.strftime("%m/%Y")}).content.decode("latin-1")


def ida_resumo(d: date) -> bool:
    """Quadro resumo do IDA e do IDA LIQ no dia (número-índice, retornos, duration e carteira). False se o dia não saiu."""
    partes = []
    for familia, url in (("IDA", URL_IDA), ("IDA LIQ", URL_IDA_LIQ)):
        linhas = [x.strip() for x in _ida_form(url, "qr", d).splitlines() if x.strip().startswith("IDA")]
        if not linhas:
            continue
        df = _tabela(linhas, COL_IDA, texto_cols=("indice",))
        df = df[df.data == d.isoformat()]
        df.insert(0, "familia", familia)
        partes.append(df)
    if not partes:
        return False
    df = pd.concat(partes, ignore_index=True)
    df["fonte"] = "ANBIMA"
    gravar_csv(PASTA / "ida_resumo.csv", df, chaves=["data"], ordem=["data", "familia", "indice"])
    print(f"  IDA resumo {d}: {len(df)} índices")
    return True


def ida_rating(d: date) -> bool:
    """Participação e valor de cada rating em cada IDA no dia. False se o dia não saiu."""
    texto = _ida_form(URL_IDA, "er", d)
    if d.strftime("%d/%m/%Y") not in texto:
        return False
    linhas, indice = [], None
    for x in texto.splitlines():
        x = x.strip()
        if x.startswith("Composição do"):
            indice = x.replace("Composição do", "").replace("por Rating", "").strip()
            indice = indice if indice.startswith("IDA") else "IDA-" + indice
        elif indice and x and x[0].isalpha() and ";" in x and not x.lower().startswith("rating"):
            linhas.append(f"{indice};{x}")
    if not linhas:
        return False
    df = _tabela(linhas, ["indice", "rating", "participacao", "valor_mercado_mi", "num_ativos"], texto_cols=("indice", "rating"))
    df.insert(0, "data", d.isoformat())
    gravar_csv(PASTA / "ida_rating.csv", df, chaves=["data"], ordem=["data", "indice", "rating"])
    print(f"  IDA rating {d}: {df.indice.nunique()} índices")
    return True


def ida_carteira(d: date) -> bool:
    """Carteira do IDA-GERAL no dia, debênture a debênture, em ida_carteira/AAAA. False se o dia não saiu."""
    texto = _ida_form(URL_IDA, "cd", d)
    for b in _blocos(texto):
        cab = next((k for k, x in enumerate(b) if x.lower().startswith("data;código") or x.lower().startswith("data;codigo")), None)
        if cab is None:
            continue
        df = _tabela([x.rstrip(";") for x in b[cab + 1:]], COL_IDA_CART,
                     texto_cols=("codigo", "emissor", "isin", "indexador", "tipo_evento"))
        df = df[df.data == d.isoformat()]
        if df.empty:
            return False
        destino = PASTA / "ida_carteira" / str(d.year) / f"{d.isoformat()}.csv.gz"
        destino.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(destino, index=False, compression={"method": "gzip", "mtime": 0})
        print(f"  IDA carteira {d}: {len(df)} debêntures")
        return True
    return False


COLETORES = {
    "ima_resumo": ima_resumo,
    "ima_carteira": ima_carteira,
    "ida_resumo": ida_resumo,
    "ida_rating": ida_rating,
    "ida_carteira": ida_carteira,
}
ARQUIVOS_DIA = {"ima_carteira": "ima_carteira", "ida_carteira": "ida_carteira"}  # um arquivo por dia
