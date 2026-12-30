"""Coleta da etapa 04 (política monetária). Todas as fontes são do Banco Central, abertas e sem chave.

  dados/macro/monetario_sgs.csv          séries do SGS que o módulo de política monetária usa e que ainda não
                                         estavam em bcb_sgs.csv (Selic efetiva, base monetária, compulsórios,
                                         compromissadas no M4, concessões, taxa média e spread do crédito)
  dados/macro/focus_estatisticas.csv     Focus anual (IPCA, Selic, PIB, câmbio) com média, mediana, desvio-padrão,
                                         mínimo, máximo e número de respondentes
  dados/macro/focus_selic_estatisticas.csv  Focus por reunião do Copom com as mesmas estatísticas
  dados/macro/copom_textos.json          texto dos comunicados e das atas do Copom (sem formatação HTML)

Endpoints testados de verdade em 14/12/2026 (GitHub Actions, sonda da etapa 04): todos responderam 200.
Uso: python scripts/coleta/monetario.py [historico]
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import html
import json
import re
import time
from datetime import date, timedelta
from urllib.parse import quote

import pandas as pd
import requests

from comum import DADOS, hoje_brasilia  # noqa: E402

PASTA = DADOS / "macro"
CAB = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
OLINDA = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/"
COPOM = "https://www.bcb.gov.br/api/servico/sitebcb/copom/"

# código: (nome, unidade, periodicidade). Nomes conforme o catálogo de dados abertos do BCB.
SGS = {
    1178: ("Selic efetiva (anualizada, base 252)", "% a.a.", "D"),
    1788: ("Base monetária restrita (saldo em final de período)", "R$ mil", "M"),
    17633: ("Recolhimentos obrigatórios de instituições financeiras (saldo total)", "R$ mil", "M"),
    1839: ("Operações compromissadas com títulos federais no M3/M4 (saldo em final de período)", "R$ mil", "M"),
    20631: ("Concessões de crédito – total", "R$ milhões", "M"),
    20714: ("Taxa média de juros das operações de crédito – total", "% a.a.", "M"),
    20783: ("Spread médio das operações de crédito – total", "p.p.", "M"),
}
FOCUS_ANUAIS = ["IPCA", "Selic", "PIB Total", "Câmbio"]
ATAS_GUARDADAS = 24   # atas são longas; guarda as últimas 24 (três anos), suficiente para comparar consecutivas


def _get(url: str) -> requests.Response:
    """Baixa uma URL com 5 tentativas; erro com o último motivo se não vier."""
    ult = None
    for t in range(5):
        try:
            r = requests.get(url, headers=CAB, timeout=120)
            if r.status_code == 200:
                return r
            ult = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            ult = str(e)
        time.sleep(4 * (t + 1))
    raise RuntimeError(f"falha ao acessar {url}: {ult}")


# ---------------------------------------------------------------- SGS
def sgs(historico: bool = False) -> None:
    """Mensais sempre inteiras (o BCB revisa o passado); a diária, só o fim."""
    caminho = PASTA / "monetario_sgs.csv"
    antigo = pd.read_csv(caminho, dtype={"data": str}) if caminho.exists() else pd.DataFrame()
    hoje = hoje_brasilia()
    partes = []
    for cod, (nome, unid, per) in SGS.items():
        tem = antigo[antigo.codigo == cod] if len(antigo) else antigo
        ini = date(2000, 1, 1) if historico or per == "M" or not len(tem) else pd.Timestamp(tem.data.max()).date() - timedelta(days=150)
        while ini <= hoje:
            fim = min(hoje, date(ini.year + 9, 12, 31)) if per == "D" else hoje
            url = (f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json"
                   f"&dataInicial={ini:%d/%m/%Y}&dataFinal={fim:%d/%m/%Y}")
            try:
                dados = _get(url).json()
            except Exception as e:
                print(f"  SGS {cod}: {e}")
                dados = []
            if dados:
                df = pd.DataFrame(dados)
                df["data"] = pd.to_datetime(df.data, format="%d/%m/%Y").dt.strftime("%Y-%m-%d")
                df["valor"] = pd.to_numeric(df.valor, errors="coerce")
                df = df.dropna(subset=["valor"])   # vazio fica fora; nunca vira zero
                df.insert(0, "codigo", cod)
                df.insert(1, "serie", nome)
                df["unidade"] = unid
                partes.append(df)
            ini = fim + timedelta(days=1)
    if not partes:
        raise RuntimeError("nenhuma série do SGS respondeu")
    novo = pd.concat(partes, ignore_index=True)
    if len(antigo):
        chave = set(zip(novo.codigo, novo.data))
        antigo = antigo[[k not in chave for k in zip(antigo.codigo, antigo.data)]]
        novo = pd.concat([antigo, novo], ignore_index=True)
    PASTA.mkdir(parents=True, exist_ok=True)
    novo = novo.drop_duplicates(["codigo", "data"], keep="last").sort_values(["codigo", "data"])
    novo[["codigo", "serie", "unidade", "data", "valor"]].to_csv(caminho, index=False)
    print(f"  SGS monetário: {novo.codigo.nunique()} séries, {len(novo)} linhas")


# ---------------------------------------------------------------- Focus com estatísticas
def _olinda(recurso: str, filtro: str) -> pd.DataFrame:
    linhas, pular = [], 0
    while True:
        params = {"$filter": filtro, "$format": "json", "$top": "10000", "$skip": str(pular), "$orderby": "Data"}
        q = "&".join(k + "=" + quote(v, safe="',") for k, v in params.items())
        lote = _get(OLINDA + recurso + "?" + q).json().get("value", [])
        linhas += lote
        if len(lote) < 10000:
            break
        pular += 10000
    return pd.DataFrame(linhas)


def _upsert(nome: str, df: pd.DataFrame, chaves: list[str]) -> None:
    caminho = PASTA / nome
    if caminho.exists():
        antigo = pd.read_csv(caminho, dtype={"data": str, "ano": str, "reuniao": str})
        k = set(map(tuple, df[chaves].astype(str).values))
        antigo = antigo[[tuple(x) not in k for x in antigo[chaves].astype(str).values]]
        df = pd.concat([antigo, df], ignore_index=True)
    df.sort_values(chaves).to_csv(caminho, index=False)


COLS = {"Data": "data", "Media": "media", "Mediana": "mediana", "DesvioPadrao": "desvio", "Minimo": "minimo",
        "Maximo": "maximo", "numeroRespondentes": "respondentes"}


def focus(historico: bool = False) -> None:
    """Estatísticas do Focus (média, desvio, mínimo, máximo e respondentes) por ano e por reunião do Copom."""
    caminho = PASTA / "focus_estatisticas.csv"
    d0 = "2015-01-01" if historico or not caminho.exists() else (hoje_brasilia() - timedelta(days=21)).isoformat()
    partes = []
    for ind in FOCUS_ANUAIS:
        a = _olinda("ExpectativasMercadoAnuais", f"Indicador eq '{ind}' and Data ge '{d0}' and baseCalculo eq 0")
        if len(a):
            a = a.rename(columns={**COLS, "Indicador": "indicador", "DataReferencia": "ano"})
            partes.append(a[["data", "indicador", "ano", "mediana", "media", "desvio", "minimo", "maximo", "respondentes"]])
    if partes:
        _upsert("focus_estatisticas.csv", pd.concat(partes, ignore_index=True), ["data", "indicador", "ano"])
    caminho = PASTA / "focus_selic_estatisticas.csv"
    d0 = "2020-01-01" if historico or not caminho.exists() else (hoje_brasilia() - timedelta(days=21)).isoformat()
    s = _olinda("ExpectativasMercadoSelic", f"Data ge '{d0}' and baseCalculo eq 0")
    if len(s):
        s = s.rename(columns={**COLS, "Reuniao": "reuniao"})
        _upsert("focus_selic_estatisticas.csv", s[["data", "reuniao", "mediana", "media", "desvio", "minimo", "maximo", "respondentes"]], ["data", "reuniao"])
    print("  Focus com estatísticas: atualizado")


# ---------------------------------------------------------------- textos do Copom
def texto_limpo(h: str) -> str:
    """HTML do site do BCB para texto: um parágrafo por linha, sem marcação."""
    h = re.sub(r"(?is)<sup>.*?</sup>", "", h or "")
    h = re.sub(r"(?i)</t[dh]>", "\x1f", h)                  # tabela: célula vira " | " e linha vira linha
    h = re.sub(r"(?i)</tr>", "\x1e", h)
    h = re.sub(r"(?i)</(p|h\d|li|div)>|<br\s*/?>", "\n", h)
    h = re.sub(r"<[^>]+>", "", h)
    h = html.unescape(h).replace("​", "").replace("\xa0", " ")
    h = re.sub(r"\s*\x1f?\s*\x1e", "\n", h)
    h = re.sub(r"\s*\x1f\s*", " | ", h)
    linhas = [re.sub(r"[ \t]+", " ", x).strip() for x in h.split("\n")]
    return "\n".join(x for x in linhas if x)


def textos_copom() -> None:
    """Texto dos comunicados e das atas do Copom em copom_textos.json; só baixa os que faltam."""
    caminho = PASTA / "copom_textos.json"
    atual = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else {"comunicados": {}, "atas": {}}
    # os textos gravados antes de 22/12/2026 tinham as tabelas coladas ("202620272º tri"): baixa de novo, uma vez, os que têm tabela
    colados = set() if atual.get("tabelas_separadas") else {n for n, c in atual["comunicados"].items() if "Índice de preços" in c["texto"]}
    atas_coladas = set() if atual.get("tabelas_separadas") else set(atual["atas"])
    lista = _get(COPOM + "comunicados?quantidade=400").json().get("conteudo", [])
    novos = 0
    for c in lista:
        n = str(c.get("nro_reuniao"))
        if n in atual["comunicados"] and n not in colados:
            continue
        det = _get(COPOM + f"comunicados_detalhes?nro_reuniao={n}").json().get("conteudo", [])
        if det:
            d = det[0]
            atual["comunicados"][n] = {"data": (d.get("dataReferencia") or "")[:10], "titulo": d.get("titulo", ""),
                                       "texto": texto_limpo(d.get("textoComunicado", ""))}
            novos += 1
    atas = _get(COPOM + f"atas?quantidade={ATAS_GUARDADAS}").json().get("conteudo", [])
    for a in atas:
        n = str(a.get("nroReuniao"))
        if n in atual["atas"] and n not in atas_coladas:
            continue
        det = _get(COPOM + f"atas_detalhes?nro_reuniao={n}").json().get("conteudo", [])
        if det:
            d = det[0]
            atual["atas"][n] = {"data": (d.get("dataReferencia") or "")[:10], "publicada": (d.get("dataPublicacao") or "")[:10],
                                "titulo": d.get("titulo", ""), "url_pdf": d.get("urlPdfAta", ""), "texto": texto_limpo(d.get("textoAta", ""))}
            novos += 1
    manter = sorted(atual["atas"], key=int)[-ATAS_GUARDADAS:]
    atual["atas"] = {k: atual["atas"][k] for k in manter}
    atual["tabelas_separadas"] = True
    atual["fonte"] = "Banco Central do Brasil, site do Copom (comunicados e atas)"
    caminho.write_text(json.dumps(atual, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")
    print(f"  Copom textos: {len(atual['comunicados'])} comunicados, {len(atual['atas'])} atas ({novos} novos)")


def atualizar(historico: bool = False) -> int:
    erros = 0
    for nome, f in [("SGS monetário", lambda: sgs(historico)), ("Focus com estatísticas", lambda: focus(historico)),
                    ("Textos do Copom", textos_copom)]:
        try:
            f()
        except Exception as e:   # uma fonte com problema não derruba as outras; o arquivo antigo continua
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar(historico=len(sys.argv) > 1 and sys.argv[1] == "historico") == 3 else 0)
