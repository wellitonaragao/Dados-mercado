"""Leituras para o resumo de cenário: lista o que fontes confiáveis publicaram.

Guarda título, link, data, fonte e um trecho em dados/cenario/leituras.csv (só acrescenta).
O resumo em si (config/cenario.json) é escrito por uma tarefa agendada que lê os textos novos.

Fontes:
- Blog do IBRE (FGV): categorias de cenário, macro, fiscal, política monetária, inflação,
  economia global e internacional, setor externo e mercados.
- Banco Central do Brasil: atas e comunicados do Copom.
- Federal Reserve: decisões de política monetária e discursos.
- Fed de Nova York: Liberty Street Economics.
- BCE: comunicados, discursos e entrevistas.
- BIS: discursos de dirigentes de bancos centrais.
- Ipea: Carta de Conjuntura.
- Jornais (só manchetes de macro): Valor Econômico, Folha, Estadão, InfoMoney e g1.
"""
from __future__ import annotations

import html
import re
import time
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "cenario"
BR = ZoneInfo("America/Sao_Paulo")
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
COLUNAS = ["data", "fonte", "foco", "titulo", "link", "trecho", "coletado_em"]

BLOG_IBRE = "https://blogdoibre.fgv.br"
CATEGORIAS_IBRE = ["cenarios", "macroeconomia", "fiscal", "politica-monetaria", "inflacao", "economia-global",
                   "economia-internacional", "setor-externo", "mercados", "setor-publico"]
FEEDS = {
    "BCB – Copom": ("https://www.bcb.gov.br/api/feed/sitebcb/sitefeeds/atascopom", "Brasil"),
    "Fed – política monetária": ("https://www.federalreserve.gov/feeds/press_monetary.xml", "EUA"),
    "Fed – discursos": ("https://www.federalreserve.gov/feeds/speeches.xml", "EUA"),
    "Fed NY – Liberty Street": ("https://libertystreeteconomics.newyorkfed.org/feed/", "EUA"),
    "BCE": ("https://www.ecb.europa.eu/rss/press.html", "Resto do mundo"),
    "BIS – discursos": ("https://www.bis.org/doclist/cbspeeches.rss", None),
    "Ipea – Carta de Conjuntura": ("https://www.ipea.gov.br/cartadeconjuntura/index.php/feed/", "Brasil"),
    "Valor Econômico": ("https://valor.globo.com/rss/valor", ""),
    "Folha – Mercado": ("https://feeds.folha.uol.com.br/mercado/rss091.xml", ""),
    "Estadão – Economia": ("https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/economia/", ""),
    "InfoMoney": ("https://www.infomoney.com.br/feed/", ""),
    "g1 – Economia": ("https://g1.globo.com/rss/g1/economia/", ""),
}
# Jornais: só notícias de macro (juros, inflação, fiscal, câmbio, atividade, bancos centrais, geopolítica)
JORNAIS = {"Valor Econômico", "Folha – Mercado", "Estadão – Economia", "InfoMoney", "g1 – Economia"}
RE_MACRO_PT = (r"selic|copom|juro|infla|ipca|igp|fiscal|arcabou|dívida|divida|déficit|deficit|superávit|superavit|"
               r"dólar|dolar|câmbio|cambio|tesouro|banco central|\bbc\b|galípolo|haddad|\bpib\b|recessão|desemprego|caged|"
               r"\bfed\b|powell|\bbce\b|lagarde|china|petróleo|petroleo|opep|tarifa|orçamento|orcamento|\bldo\b|ploa|"
               r"oriente médio|irã|israel|ucrânia|rússia|focus|ntn|títulos públicos|curva de juros|risco fiscal")
RE_MACRO = (r"monetary|inflation|interest rate|economic|economy|outlook|growth|price|financial stabil|bond|yield|debt|fiscal|"
            r"exchange rate|currenc|labou?r|wage|energy|oil|tariff|trade|recession|policy rate")
MESES = {m: i + 1 for i, m in enumerate(["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
                                          "agosto", "setembro", "outubro", "novembro", "dezembro"])}
FOCO_PALAVRAS = [
    ("China", r"\bchin|pboc|people's bank|yuan|renminbi|beijing|pequim"),
    ("EUA", r"\beua\b|estados unidos|\bfed\b|federal reserve|fomc|treasur|united states|u\.s\.|american|trump|powell|wall street"),
    ("Resto do mundo", r"\bbce\b|europa|zona do euro|lagarde|alemanha|japão|reino unido|oriente médio|irã|israel|ucrânia|rússia|opep|nova zelândia|canadá|méxico|argentina|\bbc (inglês|japonês|europeu)"),
    ("Brasil", r"brasil|brazil|copom|selic|ipca|tesouro nacional|arcabou|real brasileiro|banco central do brasil"),
]


def _get(url: str) -> requests.Response:
    for i in range(3):
        try:
            r = requests.get(url, headers=CAB, timeout=60)
            r.raise_for_status()
            return r
        except requests.RequestException:
            if i == 2:
                raise
            time.sleep(10 * (i + 1))


def _limpa(t: str, n: int = 400) -> str:
    t = re.sub(r"<[^>]+>", " ", html.unescape(t or ""))
    return re.sub(r"\s+", " ", t).strip()[:n]


def _foco(texto: str, padrao: str | None) -> str:
    t = texto.lower()
    for nome, rx in FOCO_PALAVRAS:
        if re.search(rx, t):
            return nome
    return padrao or "Resto do mundo"


def blog_ibre() -> list[dict]:
    """Textos recentes do Blog do IBRE por categoria (o blog não tem feed): título, link e dia."""
    itens = {}
    for cat in CATEGORIAS_IBRE:
        try:
            t = _get(f"{BLOG_IBRE}/categorias/{cat}").text
        except Exception as e:
            print(f"  Blog do IBRE ({cat}): {e}")
            continue
        for bloco in re.split(r'<h3 class="post-title-teaser', t)[1:]:
            m = re.search(r'href="(/posts/[^"]+)"[^>]*>([^<]+)</a>', bloco)
            d = re.search(r'data-post">\s*(\d{1,2}) de (\w+) de (\d{4})', bloco)
            if not m or not d:
                continue
            mes = MESES.get(d.group(2).lower())
            if not mes:
                continue
            corpo = re.search(r'post-teaser-body.*?</a>(.*?)</div>\s*</div>', bloco, re.S)
            tit = _limpa(m.group(2), 300)
            itens[m.group(1)] = {"data": f"{d.group(3)}-{mes:02d}-{int(d.group(1)):02d}", "fonte": "FGV IBRE – Blog",
                                 "titulo": tit, "link": BLOG_IBRE + m.group(1),
                                 "trecho": _limpa(corpo.group(1) if corpo else ""),
                                 "foco": _foco(tit, "Brasil")}
    return list(itens.values())


def feeds() -> list[dict]:
    """Publicações recentes dos feeds de bancos centrais, organismos e jornais, filtradas para economia e mercado."""
    linhas = []
    for fonte, (url, foco) in FEEDS.items():
        try:
            raiz = ET.fromstring(_get(url).content)
        except Exception as e:
            print(f"  {fonte}: {e}")
            continue
        for it in raiz.iter():
            tag = it.tag.split("}")[-1]
            if tag not in ("item", "entry"):
                continue
            filhos = {c.tag.split("}")[-1]: c for c in it}
            tit = _limpa((filhos.get("title").text if "title" in filhos else "") or "", 300)
            lk = filhos.get("link")
            link = ((lk.text or lk.get("href") or "") if lk is not None else it.get(
                "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}about", "")).strip()
            desc = next((filhos[k].text for k in ("description", "summary", "content") if k in filhos), "") or ""
            bruto = next((filhos[k].text for k in ("pubDate", "updated", "date", "published") if k in filhos), None)
            try:
                dt = parsedate_to_datetime(bruto) if bruto and "," in bruto else datetime.fromisoformat(bruto[:19])
            except (TypeError, ValueError):  # sem data não dá para saber se é recente
                print(f"  {fonte}: item sem data legível, fora da lista: {tit[:80]}")
                continue
            if not tit or not link:
                continue
            if fonte.startswith("BIS") and not re.search(RE_MACRO, (tit + " " + desc[:300]).lower()):
                continue  # discursos do BIS: só os de economia, juros, inflação e mercados
            if fonte in JORNAIS and not re.search(RE_MACRO_PT, tit.lower()):
                continue
            linhas.append({"data": dt.strftime("%Y-%m-%d"), "fonte": fonte, "titulo": tit, "link": link,
                           "trecho": _limpa(desc), "foco": foco or _foco(tit + " " + (desc[:300] if foco is None else ""), "Brasil" if foco == "" else None)})
    return linhas


def atualizar() -> None:
    PASTA.mkdir(parents=True, exist_ok=True)
    novos = pd.DataFrame(blog_ibre() + feeds(), columns=COLUNAS)
    if novos.empty:
        raise RuntimeError("nenhuma fonte de leituras respondeu")
    novos["coletado_em"] = datetime.now(BR).strftime("%Y-%m-%d")
    arq = PASTA / "leituras.csv"
    tudo = pd.concat([pd.read_csv(arq, dtype=str), novos]) if arq.exists() else novos
    tudo = tudo.drop_duplicates("link", keep="first").sort_values(["data", "fonte"], ascending=[False, True])
    tudo.to_csv(arq, index=False)
    print(f"  Leituras: {len(novos)} itens nas fontes, {len(tudo)} guardados")


if __name__ == "__main__":
    atualizar()
