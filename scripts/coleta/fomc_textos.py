"""Comunicados e atas do FOMC (Federal Reserve), texto integral, para o monitor de bancos centrais (etapa 12).

Fonte oficial e gratuita: federalreserve.gov (domínio público do governo americano). Endereços usados, todos públicos:
  - comunicado de cada decisão: /newsevents/pressreleases/monetaryAAAAMMDDa.htm (data = 2º dia da reunião)
  - ata de cada reunião:        /monetarypolicy/fomcminutesAAAAMMDD.htm         (mesma data; sai cerca de 3 semanas depois)
As datas vêm de config/fomc.json (decisões) e dos links que o próprio Fed publica no calendário
(/monetarypolicy/fomccalendars.htm) e no feed de política monetária já lido por scripts/coleta/leituras.py.

Regras: só acrescenta (nunca apaga um texto já guardado); um texto só é gravado se a página tiver o corpo esperado
(tamanho mínimo), para não guardar páginas de erro; a falha de um documento não derruba os outros nem a coleta.
Saída: dados/macro/fomc_textos.json  {"comunicados": {data: {...}}, "atas": {data: {...}}, "fonte": ..., "atualizado": ...}
"""
from __future__ import annotations

import html
import json
import re
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
ARQ = RAIZ / "dados" / "macro" / "fomc_textos.json"
CONF = RAIZ / "config" / "fomc.json"
LEITURAS = RAIZ / "dados" / "cenario" / "leituras.csv"
BASE = "https://www.federalreserve.gov"
URL_COM = BASE + "/newsevents/pressreleases/monetary{d}a.htm"
URL_ATA = BASE + "/monetarypolicy/fomcminutes{d}.htm"
URL_CAL = BASE + "/monetarypolicy/fomccalendars.htm"
FONTE = "Federal Reserve (federalreserve.gov): comunicados de política monetária e atas do FOMC, texto integral"
MIN_COM, MIN_ATA = 600, 5000          # caracteres mínimos para aceitar a página como documento
ATA_DEFASAGEM_DIAS = 20               # a ata sai três semanas depois da reunião
DESDE = "2019-01-01"                  # primeiro documento procurado (o calendário do Fed cobre os últimos 5 anos)
FIM_COM = ("For media inquiries", "Implementation Note issued", "Related Information")
FIM_ATA = ("Notation Vote", "_______________", "Return to top")
UA = {"User-Agent": "Mozilla/5.0 (dados-de-mercado; coleta diaria de dados publicos)"}


# ------------------------------------------------------------------ texto (testado em testes/test_research.py)
# UTF-8 lido como Latin-1 (o Fed não manda o charset no cabeçalho e o requests assumia ISO-8859-1): "â\x80\x93" no lugar de "–"
_MOJIBAKE = re.compile(r"[\xc2-\xf4][\x80-\xbf]+")
# restos da página que não fazem parte do documento: data de divulgação, botão "Share" e fim de comentários HTML
_RESTOS = re.compile(r"For (?:immediate )?release at \d{1,2}:\d{2} [ap]\.m\. E[DS]T(?:\s+Share\b)?|\s*-->|<!--")


def reparar(t: str) -> str:
    """Desfaz a troca de codificação (UTF-8 lido como Latin-1), tira os restos de HTML do topo do comunicado e troca os
    espaços especiais por espaço comum. Serve para os textos novos e para os já guardados (aplicado na leitura)."""
    def _um(m):
        try:
            return m.group(0).encode("latin-1").decode("utf-8")
        except UnicodeError:
            return m.group(0)
    t = _MOJIBAKE.sub(_um, t or "")
    t = t.replace("\xa0", " ").replace("\u202f", " ").replace("\u2009", " ")
    linhas = [re.sub(r"[ \t]+", " ", _RESTOS.sub(" ", x)).strip() for x in t.split("\n")]
    return "\n".join(x for x in linhas if x)


def _limpar(t: str) -> str:
    t = re.sub(r"<!--.*?-->", " ", t, flags=re.S)
    t = re.sub(r"<br\s*/?>", " ", t, flags=re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    t = html.unescape(t).replace("\xa0", " ")
    return reparar(re.sub(r"\s+", " ", t).strip())


def extrair(pagina: str, tipo: str) -> dict:
    """Título e parágrafos do corpo do documento. Procura o bloco id="article" (layout do Fed); sem ele, usa a página toda.
    Para no rodapé de imprensa (comunicado) ou nas votações por notação e no traço de assinatura (ata)."""
    m = re.search(r'<div[^>]*id="article"[^>]*>(.*)', pagina, flags=re.S | re.I)
    corpo = m.group(1) if m else pagina
    corpo = re.sub(r"<(script|style)[^>]*>.*?</\1>|<!--.*?-->", " ", corpo, flags=re.S | re.I)
    tit = re.search(r"<h3[^>]*class=\"title\"[^>]*>(.*?)</h3>", pagina, flags=re.S | re.I) or re.search(r"<title>(.*?)</title>", pagina, flags=re.S | re.I)
    titulo = _limpar(tit.group(1)) if tit else ""
    fim = FIM_COM if tipo == "comunicado" else FIM_ATA
    pars = []
    for p in re.findall(r"<p[^>]*>(.*?)</p>", corpo, flags=re.S | re.I):
        t = _limpar(p)
        if not t:
            continue
        if any(t.startswith(f) for f in fim):
            break
        pars.append(t)
    return {"titulo": titulo, "texto": "\n".join(pars)}


def datas_links(pagina: str) -> dict:
    """Datas (AAAAMMDD) dos comunicados e das atas citados numa página do Fed (calendário ou feed)."""
    return {"comunicados": sorted(set(re.findall(r"monetary(\d{8})a\.htm", pagina))),
            "atas": sorted(set(re.findall(r"fomcminutes(\d{8})\.htm", pagina)))}


def datas_leituras() -> dict:
    """Datas de comunicados e atas a partir das manchetes do feed oficial do Fed já guardadas por leituras.py."""
    out = {"comunicados": set(), "atas": set()}
    if not LEITURAS.exists():
        return out
    import csv
    with LEITURAS.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if "federalreserve.gov" not in (r.get("link") or ""):
                continue
            tit = r.get("titulo") or ""
            m = re.search(r"monetary(\d{8})a\.htm", r["link"])
            if m and "FOMC statement" in tit:
                out["comunicados"].add(m.group(1))
            m2 = re.search(r"Minutes of the Federal Open Market Committee, (\w+) \d+\s*[-–]\s*(?:(\w+) )?(\d+), (\d{4})", tit)
            if m2:
                mes = m2.group(2) or m2.group(1)
                try:
                    d = datetime.strptime(f"{mes} {m2.group(3)} {m2.group(4)}", "%B %d %Y").strftime("%Y%m%d")
                    out["atas"].add(d)
                except ValueError:
                    pass
    return out


def candidatos(hoje: date, extras: dict | None = None) -> dict:
    conf = json.loads(CONF.read_text(encoding="utf-8")) if CONF.exists() else {}
    dec = {d.replace("-", "") for d in conf.get("decisoes", []) if d <= hoje.isoformat()}
    com, atas = set(dec), {d for d in dec if (hoje - datetime.strptime(d, "%Y%m%d").date()).days >= ATA_DEFASAGEM_DIAS}
    for fonte in (extras or {}, datas_leituras()):
        com |= set(fonte.get("comunicados", []))
        atas |= set(fonte.get("atas", []))
    lim = DESDE.replace("-", "")
    hj = hoje.strftime("%Y%m%d")
    return {"comunicados": sorted(d for d in com if lim <= d <= hj), "atas": sorted(d for d in atas if lim <= d <= hj)}


def ler() -> dict:
    if ARQ.exists():
        return json.loads(ARQ.read_text(encoding="utf-8"))
    return {"comunicados": {}, "atas": {}}


def gravar(d: dict) -> None:
    ARQ.parent.mkdir(parents=True, exist_ok=True)
    ARQ.write_text(json.dumps(d, ensure_ascii=False, indent=1, sort_keys=True), encoding="utf-8")


# ------------------------------------------------------------------ coleta
def coletar(hoje: date | None = None, get=None, pausa: float = 0.5, limite: int = 40) -> dict:
    """Baixa o que falta. `get(url) -> str | None` pode ser trocado nos testes. Devolve um resumo da execução."""
    import requests
    hoje = hoje or date.today()
    if get is None:
        sess = requests.Session()

        def get(url):  # noqa: E306
            """Texto da página do Fed com 3 tentativas; None se não existir (404)."""
            for k in range(3):
                try:
                    r = sess.get(url, headers=UA, timeout=40)
                    if r.status_code == 404:
                        return None
                    r.raise_for_status()
                    return r.content.decode("utf-8", errors="replace")  # o Fed publica em UTF-8 sem declarar no cabeçalho
                except Exception:  # noqa: BLE001
                    if k == 2:
                        raise
                    time.sleep(3 * (k + 1))
    d = ler()
    d.setdefault("comunicados", {})
    d.setdefault("atas", {})
    extras = {}
    try:
        cal = get(URL_CAL)
        if cal:
            extras = datas_links(cal)
    except Exception as e:  # noqa: BLE001
        print(f"FOMC: calendário não lido ({e}); sigo com as datas de config/fomc.json e do feed")
    alvo = candidatos(hoje, extras)
    novos, falhas, baixados = [], [], 0
    for tipo, chave, url_t, minimo in (("comunicado", "comunicados", URL_COM, MIN_COM), ("ata", "atas", URL_ATA, MIN_ATA)):
        for dd in reversed(alvo[chave]):            # do mais recente para o mais antigo
            iso = f"{dd[:4]}-{dd[4:6]}-{dd[6:]}"
            if iso in d[chave] or baixados >= limite:
                continue
            url = url_t.format(d=dd)
            try:
                pag = get(url)
                baixados += 1
            except Exception as e:  # noqa: BLE001
                falhas.append(f"{tipo} {iso}: {e}")
                continue
            if not pag:
                continue                            # sem documento nessa data (ex.: reunião sem decisão)
            x = extrair(pag, tipo)
            if len(x["texto"]) < minimo:
                falhas.append(f"{tipo} {iso}: página sem o corpo esperado ({len(x['texto'])} caracteres)")
                continue
            d[chave][iso] = {"data": iso, "titulo": x["titulo"], "url": url, "texto": x["texto"],
                             "coletado_em": hoje.isoformat()}
            novos.append(f"{tipo} {iso}")
            time.sleep(pausa)
    d["fonte"] = FONTE
    d["atualizado"] = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    if novos or not ARQ.exists():
        gravar(d)
    return {"novos": novos, "falhas": falhas, "comunicados": len(d["comunicados"]), "atas": len(d["atas"])}


def main() -> int:
    r = coletar()
    print(f"FOMC: {len(r['novos'])} documentos novos; {r['comunicados']} comunicados e {r['atas']} atas guardados")
    for f in r["falhas"]:
        print("  falha:", f)
    return 0


if __name__ == "__main__":
    sys.exit(main())
