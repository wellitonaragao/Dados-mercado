"""Funções e caminhos usados por todos os coletores."""
from __future__ import annotations

import io
import json
import os
import re
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
BRUTOS = RAIZ / "brutos"


def fred_serie(cod: str, baixar, desde: str | None = None) -> pd.DataFrame:
    """Série do FRED com as colunas data e valor, sem os dias sem cotação. `baixar(url)` devolve o texto da resposta.
    Com a chave gratuita em FRED_API_KEY (segredo do GitHub) usa a API oficial; sem ela, o CSV do gráfico, que o FRED
    recusa aos servidores do GitHub desde a noite de 18/12/2026 (HTTP 403). A chave nunca aparece nas mensagens."""
    chave = os.environ.get("FRED_API_KEY", "").strip()
    if chave:
        url = f"https://api.stlouisfed.org/fred/series/observations?series_id={cod}&file_type=json&api_key={chave}"
        url += f"&observation_start={desde}" if desde else ""
    else:
        url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={cod}" + (f"&cosd={desde}" if desde else "")
    try:
        txt = baixar(url)
    except Exception as e:  # noqa: BLE001
        msg = str(e).replace(chave, "***") if chave else str(e)
        raise RuntimeError(f"FRED {cod}: {msg}") from None
    if chave:
        obs = json.loads(txt)["observations"]
        df = pd.DataFrame({"data": [o["date"] for o in obs], "valor": [o["value"] for o in obs]})
    else:
        df = pd.read_csv(io.StringIO(txt))
        df.columns = ["data", "valor"]
    df["valor"] = pd.to_numeric(df.valor, errors="coerce")  # "." = sem cotação no dia
    return df.dropna().reset_index(drop=True)


def hoje_brasilia() -> date:
    return datetime.now(timezone(timedelta(hours=-3))).date()


SITUACOES = {"alerta": ("error", "ALERTA: o dado não chegou"), "pendente": ("warning", "Sem alerta: a próxima rodada tenta de novo"),
             "aviso": ("warning", "Só aviso: alerta se falhar de novo em outro dia")}


def relatar(falhas: list[tuple[str, str, str]]) -> None:
    """Diz o que falhou e por quê no alto da página da rodada (anotações e resumo do GitHub Actions), sem precisar
    abrir o log. falhas: (situação, item, motivo); a situação é uma chave de SITUACOES."""
    falhas = sorted(falhas, key=lambda f: list(SITUACOES).index(f[0]))
    linhas = ["| Situação | O que falhou | Motivo |", "|---|---|---|"]
    for situacao, item, motivo in falhas:
        nivel, texto = SITUACOES[situacao]
        motivo = re.sub(r"(api_?key=)[^&\s]+", r"\1***", " ".join(str(motivo).split()), flags=re.I)[:600]  # o repositório é público
        print(f"::{nivel} title={texto.split(':')[0]}::{item} – {motivo}".replace("%", "%25"))
        linha_motivo = motivo.replace("|", "/")
        linhas.append(f"| {texto} | {item} | {linha_motivo} |")
    arq = os.environ.get("GITHUB_STEP_SUMMARY")
    if arq and falhas:
        with open(arq, "a", encoding="utf-8") as f:
            f.write("\n".join(["### Falhas da coleta", "", *linhas, ""]) + "\n")


def var_meses(s: pd.Series, n: int = 12) -> pd.Series:
    """Variação (%) sobre n meses antes, pelo calendário, de uma série mensal datada no dia 1º. Contar linhas erraria
    quando falta um mês (o CPI dos EUA de out/2025 nunca saiu): mês sem a base de comparação fica de fora."""
    x = pd.Series(s.values, index=pd.to_datetime(s.index))
    v = (x / x.shift(n, freq="MS").reindex(x.index) - 1) * 100
    v.index = s.index
    return v.dropna()


def inflacao_paises(pasta: Path | None = None) -> pd.DataFrame:
    """Inflação em 12 meses por país (BIS). Nos EUA, os meses que o BIS ainda não traz saem do CPI sem ajuste sazonal
    (BLS, pelo FRED CPIAUCNS): o índice de out/2025 nunca foi divulgado, então out/2026 não tem conta de 12 meses, mas os
    meses seguintes têm. O CSV do BIS não muda; a junção é só na leitura."""
    pasta = pasta or DADOS / "macro"
    bis, fred = pasta / "inflacao_paises.csv", pasta / "externo_fred.csv"
    if not bis.exists():
        return pd.DataFrame(columns=["pais", "mes", "inflacao"])
    b = pd.read_csv(bis)
    if not fred.exists() or "US" not in set(b.pais):
        return b
    e = pd.read_csv(fred, dtype={"data": str})
    e = e[e.codigo == "CPIAUCNS"].dropna(subset=["valor"])
    v = var_meses(pd.Series(e.valor.values, index=e.data))
    v = v[v.index > b[b.pais == "US"].mes.max()].round(3)
    return pd.concat([b, pd.DataFrame({"pais": "US", "mes": v.index, "inflacao": v.values})], ignore_index=True) if len(v) else b


@lru_cache(maxsize=None)
def juro_neutro_bc(data: str) -> float:
    """Juro real neutro (% a.a.) que o Banco Central usava nos modelos em `data` (config/referencias.json)."""
    ref = json.loads((RAIZ / "config" / "referencias.json").read_text(encoding="utf-8"))
    return float([v for d, v, _ in ref["juro_neutro_historico"] if d <= data][-1])


def oferta_uma_vez(l: pd.DataFrame) -> pd.DataFrame:
    """Até meados de 2023 o Tesouro oferecia um volume único de LFT ou NTN-B para vários vencimentos, e a planilha dos leilões
    repete esse volume em cada linha. Quando os vencimentos do mesmo leilão têm todos a mesma oferta e, somados, não venderam
    mais que uma, a oferta fica só na primeira linha (zero nas outras), para a colocação não sair pela metade.
    LTN e NTN-F ficam de fora: tinham ofertas iguais, mas separadas (em 28/04/2022 a 2ª volta da NTN-F 2033 foi 25% dos 150 mil dela)."""
    k = ["data", "titulo", "tipo", "volta"]
    g = l.groupby(k, dropna=False)
    conjunta = l.titulo.isin(["LFT", "NTN-B"]) & (l.data < "2023-07-01") & (g.oferta.transform("nunique") == 1) & (g.quantidade_aceita.transform("sum") <= l.oferta * 1.0001)
    return l.assign(oferta=l.oferta.mask(conjunta & l.duplicated(k), 0))


def dias_uteis(ini: date, fim: date) -> list[date]:
    """Dias de segunda a sexta (feriados são detectados pela ausência de dados)."""
    out, d = [], ini
    while d <= fim:
        if d.weekday() < 5:
            out.append(d)
        d += timedelta(days=1)
    return out


def gravar_csv(caminho: Path, novo: pd.DataFrame, chaves: list[str], ordem: list[str]) -> None:
    """Acrescenta `novo` ao CSV, trocando as linhas que tenham os mesmos valores em `chaves`."""
    caminho.parent.mkdir(parents=True, exist_ok=True)
    if caminho.exists():
        antigo = pd.read_csv(caminho, dtype={"data": str})
        valores = set(map(tuple, novo[chaves].astype(str).values))
        manter = [tuple(x) not in valores for x in antigo[chaves].astype(str).values]
        novo = pd.concat([antigo[manter], novo], ignore_index=True)
    novo.sort_values(ordem).to_csv(caminho, index=False)


def datas_no_csv(caminho: Path) -> set[str]:
    if not caminho.exists():
        return set()
    return set(pd.read_csv(caminho, usecols=["data"], dtype={"data": str}).data)
