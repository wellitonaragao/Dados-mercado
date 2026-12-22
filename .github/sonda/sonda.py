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
    # parâmetros documentados no PDF de metadados do próprio BC
    base = "https://www4.bcb.gov.br/pom/demab/cronogramacambiais/vencdata.asp"
    for data, ab in [("18%2F12%2F2026", "A"), ("18%2F12%2F2026", "M"), ("02%2F01%2F2015", "A"), ("21%2F12%2F2026", "A")]:
        r = get(f"{base}?data={data}&abertura={ab}&indice=S&formato=A")
        r.encoding = r.apparent_encoding
        print(r.text[:1500])


def gpr():
    r = get("https://www.matteoiacoviello.com/gpr.htm")
    texto = re.sub(r"(?s)<(script|style)[^>]*>.*?</\1>|<[^>]+>", " ", r.text)
    for m in re.finditer(r"(Creative Commons|CC[ -]BY|terms of use)", texto, re.I):
        print("  licença:", " ".join(texto[max(0, m.start() - 200):m.end() + 250].split()))


for nome, f in [("Swap", swap), ("GPR", gpr)]:
    bloco(nome, f)
