"""Últimas notícias para o carrossel do Resumo (pedido de 15/12/2026).

Lê os feeds RSS públicos de g1 (economia, política e mundo), Valor (geral e política), Revista Investidor
Institucional e o Blog do IBRE (FGV), fica com as notícias das últimas 48 horas sobre mercado, política e
geopolítica e grava um JSON pequeno com título, fonte, hora, link e foto de capa.

Roda de hora em hora no GitHub Actions (.github/workflows/noticias.yml), que guarda o arquivo no ramo
`noticias` do repositório; a página lê esse arquivo direto do GitHub, sem precisar gerar o site de novo.
Só guarda o título, o link e o endereço da foto publicados pelo próprio veículo: o texto das notícias não é
copiado. Notícias sem foto no feed recebem a imagem de capa da página (og:image), quando existe.

Uso: python scripts/coleta/ultimas_noticias.py [--saida caminho.json]
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import argparse
import html
import json
import re
import time
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from zoneinfo import ZoneInfo

import requests

RAIZ = Path(__file__).resolve().parents[2]
SAIDA = RAIZ / "dados" / "noticias" / "ultimas.json"
BR = ZoneInfo("America/Sao_Paulo")
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)",
       "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, text/html;q=0.8, */*;q=0.5"}
MEDIA = "{http://search.yahoo.com/mrss/}"

# (fonte, tema, url). Tema: mercado, politica ou geopolitica.
FEEDS = [
    ("g1", "mercado", "https://g1.globo.com/rss/g1/economia/"),
    ("g1", "politica", "https://g1.globo.com/rss/g1/politica/"),
    ("g1", "geopolitica", "https://g1.globo.com/rss/g1/mundo/"),
    ("Valor", "mercado", "https://valor.globo.com/rss/valor"),
    ("Valor", "politica", "https://valor.globo.com/rss/valor/politica/"),
    ("Investidor Institucional", "mercado", "https://investidorinstitucional.com.br/feed/"),
]
TEMAS = {"mercado": "Mercado", "politica": "Política", "geopolitica": "Geopolítica"}
JANELA_H = 48          # só notícias das últimas 48 horas
POR_TEMA = 7           # no máximo 7 por tema
POR_FONTE_TEMA = 4     # e no máximo 4 de uma mesma fonte em cada tema
MAX_OG = 14            # páginas abertas para buscar a foto de capa, por rodada

RE_MERCADO = (r"selic|copom|juro|infla|ipca|igp|fiscal|arcabou|d[íi]vida|d[ée]ficit|super[áa]vit|d[óo]lar|c[âa]mbio|"
              r"tesouro|banco central|\bbc\b|galípolo|haddad|\bpib\b|recess|desemprego|caged|\bfed\b|powell|\bbce\b|"
              r"china|petr[óo]leo|opep|tarifa|or[çc]amento|\bldo\b|bolsa|ibovespa|a[çc][õo]es|b3\b|mercado|investid|"
              r"cr[ée]dito|banco|imposto|tribut|receita|gasto|economia|bilh|lucro|ind[úu]stria|varejo|com[ée]rcio|petrol|export|import|safra|infla")
RE_POLITICA = (r"congresso|c[âa]mara|senado|stf|supremo|governo|planalto|minist|\bpec\b|projeto|vota|elei[çc]|"
               r"partido|deputad|senador|or[çc]amento|\bldo\b|emenda|veto|haddad|reforma|imposto|fiscal|tcu|pgr")
RE_GEO = (r"guerra|\bir[ãa]\b|israel|gaza|r[úu]ssia|ucr[âa]nia|china|taiwan|eua|estados unidos|trump|tarifa|otan|"
          r"san[çc][õo]es|petr[óo]leo|opep|venezuela|argentina|uni[ãa]o europeia|\bonu\b|cessar-fogo|ataque|"
          r"diplom|g7|g20|brics|coreia|jap[ãa]o|europa|alemanha|fran[çc]a|reino unido|oriente m[ée]dio|m[ée]xico")
FILTRO = {("g1", "mercado"): RE_MERCADO, ("Valor", "mercado"): RE_MERCADO, ("g1", "politica"): RE_POLITICA, ("Valor", "politica"): RE_POLITICA,
          ("g1", "geopolitica"): RE_GEO}
# o site é só de análise econômica: não cita a entidade (11/12/2026) nem fundo de pensão ou plano de benefício (24/12/2026)
# (o nome dela vai em dois pedaços para não aparecer neste repositório público)
BLOQUEIO = re.compile(r"fac" r"hesf|fundos? de pens[ãa]o|previd[êe]ncia (?:complementar|fechada)|\bEFPCs?\b|\bPrevic\b|metas? atuaria(?:l|is)|"
                      r"planos? de (?:benef[ií]cio|previd[êe]ncia)|benef[ií]cio definido|contribui[çc][ãa]o definida", re.I)
# fora: checagem de boato, curiosidades, retrospectivas e coberturas ao vivo
RUIDO = re.compile(r"#?\bfake\b|[ée] falso|[óo]culos|figurinha|relembre|\btrends?\b|\bbbb\b|novela|hor[óo]scopo|\bquiz\b|veja fotos|"
                   r"v[íi]deo mostra|acompanhe|ao vivo|minuto a minuto", re.I)


def _get(url: str, timeout: int = 30) -> requests.Response:
    for i in range(2):
        try:
            r = requests.get(url, headers=CAB, timeout=timeout)
            r.raise_for_status()
            return r
        except requests.RequestException:
            if i == 1:
                raise
            time.sleep(5)


def _limpa(t: str) -> str:
    t = re.sub(r"<[^>]+>", " ", html.unescape(t or ""))
    return re.sub(r"\s+", " ", t).strip()


def _https(u: str | None) -> str | None:
    if not u:
        return None
    u = html.unescape(u.strip())
    if u.startswith("//"):
        u = "https:" + u
    if u.startswith("http://"):
        u = "https://" + u[7:]
    return u if u.startswith("https://") else None


def _chave(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower())
    return re.sub(r"[^a-z0-9 ]", "", "".join(c for c in t if unicodedata.category(c) != "Mn"))[:90]


def imagem_do_item(it: ET.Element) -> str | None:
    """Foto de capa publicada no próprio feed: media:content, media:thumbnail, enclosure ou a primeira <img> do texto."""
    for tag in (MEDIA + "content", MEDIA + "thumbnail"):
        for m in it.iter(tag):
            u = m.get("url")
            if u and (m.get("medium") in (None, "image") or re.search(r"\.(jpe?g|png|webp)", u, re.I)):
                return _https(u)
    for e in it.iter("enclosure"):
        if (e.get("type") or "").startswith("image") and e.get("url"):
            return _https(e.get("url"))
    for c in it:
        if c.tag.split("}")[-1] in ("description", "encoded", "content") and c.text:
            m = re.search(r"<img[^>]+src=[\"']([^\"']+)[\"']", c.text)
            if m and not re.search(r"pixel|tracker|gravatar|emoji|1x1", m.group(1), re.I):
                return _https(m.group(1))
    return None


def ler_feed(fonte: str, tema: str, url: str, desde: datetime) -> list[dict]:
    """Notícias de um feed desde a hora pedida: título, link, hora e foto, só do tema e sem os assuntos bloqueados."""
    raiz = ET.fromstring(_get(url).content)
    rx = FILTRO.get((fonte, tema))
    out = []
    for it in raiz.iter():
        if it.tag.split("}")[-1] not in ("item", "entry"):
            continue
        f = {c.tag.split("}")[-1]: c for c in it}
        tit = _limpa(f["title"].text if "title" in f and f["title"].text else "")
        lk = f.get("link")
        link = ((lk.text or lk.get("href") or "") if lk is not None else "").strip()
        bruto = next((f[k].text for k in ("pubDate", "published", "updated", "date") if k in f and f[k].text), None)
        if not tit or not link.startswith("http") or not bruto:
            continue
        try:
            dt = parsedate_to_datetime(bruto) if "," in bruto else datetime.fromisoformat(bruto.strip().replace("Z", "+00:00"))
        except (TypeError, ValueError):
            continue
        if dt.tzinfo is None:
            # RSS com "-0000" ou "GMT" vira data sem fuso no Python: é UTC. Data ISO sem fuso: horário de Brasília.
            dt = dt.replace(tzinfo=timezone.utc if "," in bruto else BR)
        if dt < desde or BLOQUEIO.search(tit) or RUIDO.search(tit) or (rx and not re.search(rx, tit.lower())):
            continue
        out.append({"titulo": tit, "link": link, "fonte": fonte, "tema": tema,
                    "quando": dt.astimezone(BR).isoformat(timespec="minutes"), "imagem": imagem_do_item(it)})
    return out


def blog_ibre(desde: datetime) -> list[dict]:
    """Blog do IBRE (FGV): a página não tem feed; a mesma leitura das categorias usada em scripts/coleta/leituras.py."""
    import leituras
    out = []
    for x in leituras.blog_ibre():
        dt = datetime.fromisoformat(x["data"]).replace(hour=12, tzinfo=BR)  # o blog só informa o dia
        if dt.date() >= desde.astimezone(BR).date() and not BLOQUEIO.search(x["titulo"]):
            out.append({"titulo": x["titulo"], "link": x["link"], "fonte": "FGV IBRE", "tema": "mercado",
                        "quando": dt.isoformat(timespec="minutes"), "imagem": None, "so_dia": True})
    return out


def og_image(url: str) -> str | None:
    try:
        t = _get(url, timeout=15).text[:200_000]
    except Exception as e:  # noqa: BLE001 - a notícia entra sem foto
        print(f"  sem foto ({type(e).__name__}): {url[:100]}")
        return None
    m = (re.search(r"<meta[^>]+property=[\"']og:image(?::secure_url)?[\"'][^>]+content=[\"']([^\"']+)", t, re.I)
         or re.search(r"<meta[^>]+content=[\"']([^\"']+)[\"'][^>]+property=[\"']og:image", t, re.I))
    return _https(m.group(1)) if m else None


def escolher(itens: list[dict]) -> list[dict]:
    """Sem repetidas; as mais novas de cada tema, com limite por fonte; depois tudo em ordem de hora."""
    vistos, unicos = set(), []
    for x in sorted(itens, key=lambda i: i["quando"], reverse=True):
        k = _chave(x["titulo"])
        if k in vistos:
            continue
        vistos.add(k)
        unicos.append(x)
    final = []
    for tema in TEMAS:
        cont = {}
        for x in (i for i in unicos if i["tema"] == tema):
            if sum(1 for y in final if y["tema"] == tema) >= POR_TEMA:
                break
            if cont.get(x["fonte"], 0) >= POR_FONTE_TEMA:
                continue
            cont[x["fonte"]] = cont.get(x["fonte"], 0) + 1
            final.append(x)
    return sorted(final, key=lambda i: i["quando"], reverse=True)


def montar(agora: datetime | None = None) -> dict:
    """Junta os feeds das últimas JANELA_H horas, tira repetidas e equilibra os temas. Diz quais feeds funcionaram e quais falharam."""
    agora = agora or datetime.now(BR)
    desde = agora - timedelta(hours=JANELA_H)
    itens, ok, falhas = [], [], []
    for fonte, tema, url in FEEDS:
        try:
            lidos = ler_feed(fonte, tema, url, desde)
            itens += lidos
            ok.append(f"{fonte} ({TEMAS[tema].lower()})")
        except Exception as e:  # noqa: BLE001
            falhas.append(f"{fonte} ({TEMAS[tema].lower()}): {str(e)[:120]}")
    try:
        itens += blog_ibre(desde)
        ok.append("FGV IBRE (blog)")
    except Exception as e:  # noqa: BLE001
        falhas.append(f"FGV IBRE: {str(e)[:120]}")
    sel = escolher(itens)
    for x in [i for i in sel if not i.get("imagem")][:MAX_OG]:
        x["imagem"] = og_image(x["link"])
    return {"atualizado": agora.isoformat(timespec="minutes"), "janela_horas": JANELA_H, "itens": sel,
            "fontes_ok": ok, "falhas": falhas}


def main() -> int:
    """Grava o arquivo de notícias; se nenhum feed responder, mantém o anterior."""
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--saida", type=Path, default=SAIDA)
    a = ap.parse_args()
    r = montar()
    for f in r["falhas"]:
        print("  aviso:", f)
    if not r["itens"]:
        print("Nenhuma notícia lida: arquivo anterior mantido.")
        return 1
    a.saida.parent.mkdir(parents=True, exist_ok=True)
    a.saida.write_text(json.dumps(r, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    com_foto = sum(1 for i in r["itens"] if i.get("imagem"))
    print(f"{len(r['itens'])} notícias ({com_foto} com foto) gravadas em {a.saida}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
