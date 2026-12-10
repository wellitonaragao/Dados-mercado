import requests, xml.etree.ElementTree as ET
H = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)", "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8"}
C = ["https://www.infomoney.com.br/politica/feed/", "https://www.infomoney.com.br/feed/", "https://www.cnnbrasil.com.br/feed/", "https://www.cnnbrasil.com.br/politica/rss/",
     "https://www.jota.info/feed", "https://www.congressoemfoco.com.br/feed", "https://valor.globo.com/rss/valor/politica/", "https://portal.stf.jus.br/rss/noticias.asp",
     "https://www.poder360.com.br/poder-congresso/feed/", "https://www.correiobraziliense.com.br/politica/rss.xml", "https://www.metropoles.com/brasil/politica-brasil/feed", "https://www.bbc.com/portuguese/index.xml"]
for u in C:
    try:
        r = requests.get(u, headers=H, timeout=30); n = "-"
        try:
            x = ET.fromstring(r.content); n = len(list(x.iter("item"))) or len(list(x.iter("{http://www.w3.org/2005/Atom}entry")))
            t = (next(iter(x.iter("item")), None) or next(iter(x.iter("{http://www.w3.org/2005/Atom}entry")), None))
            t = t.findtext("title") or t.findtext("{http://www.w3.org/2005/Atom}title") if t is not None else ""
        except Exception as e:
            t = "XML: " + str(e)[:60]
        print(r.status_code, n, u, "|", (t or "")[:70], "|", r.headers.get("content-type"))
    except Exception as e:
        print("ERR", u, str(e)[:80])
