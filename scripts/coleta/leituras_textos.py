"""Textos das leituras do dia, baixados por script para a tarefa que escreve o resumo (pedido de 17/12/2026).

A tarefa agendada que escreve config/cenario.json (e as que revisam a Posicionamento e a Política) abria um a
um os links de dados/cenario/leituras.csv, e cada leitura pedia permissão. Este script faz parte dessa leitura
antes, no GitHub Actions (.github/workflows/leituras-textos.yml, 5h20 nos dias úteis): para as publicações das
fontes institucionais desde uma data, baixa a página e guarda o texto corrido (parágrafos), o título e a
descrição. Quem lê, escolhe e escreve o resumo continua sendo a tarefa.

Só fontes oficiais que permitem reprodução com citação entram com texto (Copom/BCB, Fed, BCE, BIS e Ipea).
Jornais, Blog do IBRE e Liberty Street ficam só com título, link e trecho, que já estão em leituras.csv: o
texto deles é dos veículos e o repositório é público. O arquivo vai para o ramo `leituras`, nunca para main.

Uso: python scripts/coleta/leituras_textos.py [--desde AAAA-MM-DD] [--max 60] [--saida caminho.json]
     Sem --desde, usa o atualizado_em de config/cenario.json (ou os últimos 3 dias).
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from html.parser import HTMLParser
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parents[2]
LEITURAS = RAIZ / "dados" / "cenario" / "leituras.csv"
CENARIO = RAIZ / "config" / "cenario.json"
SAIDA = Path("/tmp/leituras_textos.json")
BR = ZoneInfo("America/Sao_Paulo")
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)",
       "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
       "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8"}
MAX_CHARS = 8000      # texto por publicação; o suficiente para um resumo, sem trazer a página inteira
MIN_PARAG = 40        # parágrafos menores que isso costumam ser legenda, menu ou crédito
# Fontes de leituras.csv cujo texto pode ser guardado (órgãos oficiais que permitem reprodução citando a fonte)
FONTES_TEXTO = {"BCB – Copom", "Fed – política monetária", "Fed – discursos", "BCE", "BIS – discursos",
                "Ipea – Carta de Conjuntura"}
FEED_COPOM = "https://www.bcb.gov.br/api/feed/sitebcb/sitefeeds/atascopom"
IGNORAR = {"script", "style", "noscript", "nav", "footer", "aside", "form", "header", "figure", "svg", "button"}


class _Texto(HTMLParser):
    """Junta os parágrafos (<p>, <li> e títulos internos), preferindo os de dentro de <article> ou <main>."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.pilha_ign = 0
        self.dentro_artigo = 0
        self.atual: list[str] | None = None
        self.minimo = MIN_PARAG
        self.paragrafos: list[tuple[bool, str]] = []
        self.meta: dict[str, str] = {}
        self.titulo = ""
        self._no_title = False

    def handle_starttag(self, tag, attrs):
        """Marca onde começam o artigo, os parágrafos e os trechos a ignorar, e guarda os metadados da página."""
        a = dict(attrs)
        if tag == "meta":
            chave = (a.get("property") or a.get("name") or "").lower()
            if chave in {"og:title", "og:description", "description", "article:published_time"} and a.get("content"):
                self.meta.setdefault(chave, a["content"])
            return
        if tag == "title":
            self._no_title = True
        if tag in IGNORAR:
            self.pilha_ign += 1
        elif tag in {"article", "main"}:
            self.dentro_artigo += 1
        elif tag in {"p", "li", "h2", "h3", "blockquote"} and not self.pilha_ign:
            self.atual = []
            self.minimo = 15 if tag in {"h2", "h3"} else MIN_PARAG   # intertítulos são curtos

    def handle_endtag(self, tag):
        """Fecha artigo e trechos ignorados e guarda o parágrafo que terminou, se tiver o tamanho mínimo."""
        if tag == "title":
            self._no_title = False
        if tag in IGNORAR and self.pilha_ign:
            self.pilha_ign -= 1
        elif tag in {"article", "main"} and self.dentro_artigo:
            self.dentro_artigo -= 1
        elif tag in {"p", "li", "h2", "h3", "blockquote"} and self.atual is not None:
            t = re.sub(r"\s+", " ", "".join(self.atual)).strip()
            if len(t) >= self.minimo:
                self.paragrafos.append((self.dentro_artigo > 0, t))
            self.atual = None

    def handle_data(self, data):
        if self._no_title:
            self.titulo += data
        if self.atual is not None and not self.pilha_ign:
            self.atual.append(data)


def extrair(pagina: str) -> dict:
    """Título, resumo, data e texto corrido de uma página HTML. Prefere o que está dentro do artigo; corta em MAX_CHARS."""
    p = _Texto()
    try:
        p.feed(pagina)
    except Exception as e:  # noqa: BLE001 - HTML quebrado: fica com o que já foi lido
        print(f"  página com HTML quebrado, texto pode estar incompleto ({type(e).__name__}: {e})")
    no_artigo = [t for dentro, t in p.paragrafos if dentro]
    paragrafos = no_artigo if sum(map(len, no_artigo)) >= 400 else [t for _, t in p.paragrafos]
    vistos, unicos = set(), []
    for t in paragrafos:
        if t not in vistos:
            vistos.add(t)
            unicos.append(t)
    texto = "\n\n".join(unicos)
    return {"titulo_pagina": html.unescape(p.meta.get("og:title") or p.titulo).strip(),
            "descricao": html.unescape(p.meta.get("og:description") or p.meta.get("description") or "").strip(),
            "publicado_em": p.meta.get("article:published_time", ""),
            "texto": texto[:MAX_CHARS], "cortado": len(texto) > MAX_CHARS}


def _copom() -> dict[str, str]:
    """Texto das atas e comunicados do Copom: a página do BCB é montada em JavaScript, o feed traz o texto."""
    try:
        r = requests.get(FEED_COPOM, headers=CAB, timeout=25)
        r.raise_for_status()
        raiz = ET.fromstring(r.content)
    except (requests.RequestException, ET.ParseError) as e:
        print(f"  feed do Copom não lido ({type(e).__name__}: {e}); as atas ficam sem o texto")
        return {}
    textos = {}
    for it in raiz.iter():
        if it.tag.split("}")[-1] != "item":
            continue
        filhos = {c.tag.split("}")[-1]: (c.text or "") for c in it}
        corpo = filhos.get("encoded") or filhos.get("content") or filhos.get("description") or ""
        corpo = re.sub(r"</p>|<br\s*/?>", "\n\n", html.unescape(corpo))
        corpo = re.sub(r"[ \t]+", " ", re.sub(r"<[^>]+>", " ", corpo))
        corpo = re.sub(r"\n\s*\n+", "\n\n", corpo).strip()
        if filhos.get("link"):
            textos[filhos["link"].strip()] = corpo
    return textos


def baixar(item: dict, copom: dict[str, str] | None = None) -> dict:
    """Baixa o texto de uma publicação; atas e comunicados do Copom vêm do feed. O campo status diz se deu certo ou por que não."""
    out = dict(item)
    if copom and item["link"] in copom and len(copom[item["link"]]) >= 400:
        t = copom[item["link"]]
        out.update({"titulo_pagina": item["titulo"], "descricao": "", "publicado_em": "",
                    "texto": t[:MAX_CHARS], "cortado": len(t) > MAX_CHARS, "status": "ok"})
        return out
    try:
        r = requests.get(item["link"], headers=CAB, timeout=25)
        out["http"] = r.status_code
        if r.status_code >= 400:
            out["status"] = f"erro HTTP {r.status_code}"
            return out
        if "html" not in r.headers.get("Content-Type", "html"):
            out["status"] = "não é página HTML (provavelmente PDF): abrir o link se for importante"
            return out
        r.encoding = r.apparent_encoding if not r.encoding or r.encoding.lower() == "iso-8859-1" else r.encoding
        out.update(extrair(r.text))
        out["status"] = "ok" if len(out["texto"]) >= 400 else "pouco texto (paywall ou página feita em JavaScript)"
    except requests.RequestException as e:
        out["status"] = f"falhou: {type(e).__name__}"
    return out


def _desde_padrao() -> date:
    try:
        d = json.loads(CENARIO.read_text(encoding="utf-8")).get("atualizado_em", "")
        return datetime.strptime(d[:10], "%Y-%m-%d").date()
    except (OSError, ValueError, json.JSONDecodeError):
        return datetime.now(BR).date() - timedelta(days=3)


def selecionar(desde: date, maximo: int) -> list[dict]:
    df = pd.read_csv(LEITURAS, dtype=str).fillna("")
    df = df[df["data"] >= desde.isoformat()]
    df = df[df["link"].str.startswith("http") & df["fonte"].isin(FONTES_TEXTO)].drop_duplicates("link")
    df = df.sort_values("data", ascending=False)   # mais novas primeiro
    return df.head(maximo)[["data", "fonte", "foco", "titulo", "link", "trecho"]].to_dict("records")


def main(argv: list[str] | None = None) -> int:
    """Baixa os textos das publicações desde a última edição e grava fora do repositório, porque são dos veículos."""
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--desde", help="AAAA-MM-DD (padrão: atualizado_em de config/cenario.json)")
    ap.add_argument("--max", type=int, default=60)
    ap.add_argument("--saida", default=str(SAIDA))
    a = ap.parse_args(argv)
    desde = datetime.strptime(a.desde, "%Y-%m-%d").date() if a.desde else _desde_padrao()
    saida = Path(a.saida).resolve()
    if RAIZ in saida.parents:
        print("A saída precisa ficar fora do repositório (os textos são dos veículos).", file=sys.stderr)
        return 2
    itens = selecionar(desde, a.max)
    copom = _copom() if any(i["fonte"] == "BCB – Copom" for i in itens) else {}
    with ThreadPoolExecutor(max_workers=6) as ex:
        res = list(ex.map(lambda i: baixar(i, copom), itens))
    saida.write_text(json.dumps({"gerado_em": datetime.now(BR).isoformat(timespec="seconds"),
                                 "desde": desde.isoformat(),
                                 "fontes_com_texto": sorted(FONTES_TEXTO), "itens": res}, ensure_ascii=False, indent=1),
                     encoding="utf-8")
    ok = sum(r.get("status") == "ok" for r in res)
    print(f"{len(res)} publicações oficiais desde {desde:%d/%m/%Y}; {ok} com texto completo. Arquivo: {saida}")
    for r in res:
        if r.get("status") != "ok":
            print(f"  - {r['fonte']}: {r['titulo'][:70]} -> {r.get('status')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
