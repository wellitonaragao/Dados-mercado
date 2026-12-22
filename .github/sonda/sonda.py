"""Sonda temporária (sai antes do PR): confere as fontes novas de verdade. Só lê dados públicos; não grava nada."""
import io, re, sys
from urllib.parse import quote, urljoin
import pandas as pd, requests

H = {"User-Agent": "dados-mercado/1.0"}


def get(u):
    r = requests.get(u, headers=H, timeout=90)
    print(f"  HTTP {r.status_code} {len(r.content)} bytes {r.headers.get('content-type')} {u[:200]}")
    return r


def bloco(nome, f):
    print(f"\n===== {nome}")
    try:
        f()
    except Exception as e:
        print("  ERRO", type(e).__name__, str(e)[:400])


def sgs():
    for c in (29034, 29037, 29038, 20740, 20718):
        r = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{c}/dados/ultimos/3?formato=json")
        print("  ", r.text[:300])


def focus():
    base = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais"
    for ind in ["IPCA Serviços", "IPCA Livres", "IPCA Administrados", "IPCA Alimentação no domicílio", "Taxa de desocupação",
                "Conta corrente", "Balança comercial", "Investimento direto no país"]:
        p = {"$filter": f"Indicador eq '{ind}' and Data ge '2026-12-01' and baseCalculo eq 0", "$format": "json", "$top": "4000",
             "$orderby": "Data desc"}
        r = get(base + "?" + "&".join(k + "=" + quote(v, safe="',") for k, v in p.items()))
        d = pd.DataFrame(r.json().get("value", []))
        print("  ", ind, len(d), list(d.columns))
        if len(d):
            print("   detalhes:", sorted(d.IndicadorDetalhe.dropna().unique().tolist()) if "IndicadorDetalhe" in d else "-")
            print(d[d.Data == d.Data.max()].head(6).to_string(index=False))


def swap():
    for u in ["https://www4.bcb.gov.br/pom/demab/cronogramacambiais/vencdata_form.asp",
              "https://www4.bcb.gov.br/pom/demab/cronogramacambiais/vencdata.asp"]:
        r = get(u)
        r.encoding = r.apparent_encoding
        print(r.text[:6000])


def gpr():
    pag = "https://www.matteoiacoviello.com/gpr.htm"
    r = get(pag)
    links = sorted({urljoin(pag, l) for l in re.findall(r'href="([^"]+\.(?:dta|xls|xlsx|csv))"', r.text, re.I)})
    print("  links:", links)
    texto = re.sub(r"<[^>]+>", " ", r.text)
    for m in re.finditer(r"(Creative Commons|CC BY|license|cite)", texto, re.I):
        print("  licença:", " ".join(texto[max(0, m.start() - 150):m.end() + 200].split()))
        break
    for l in links:
        if l.lower().endswith(".dta") and ("daily" in l.lower() or "export" in l.lower()):
            x = pd.read_stata(io.BytesIO(get(l).content))
            print("  ", l, x.shape, list(x.columns)[:40])
            print(x.tail(3).iloc[:, :14].to_string(index=False))


for nome, f in [("SGS", sgs), ("Focus", focus), ("Swap", swap), ("GPR", gpr)]:
    bloco(nome, f)
