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
    # o mesmo caminho do coletor do repositório (cabeçalhos e endereço)
    sys.path.insert(0, "scripts")
    import time, macro
    for c in (13621, 29722, 29723, 29724):
        for ini, fim in (("01/01/2026", "22/12/2026"), ("01/01/2017", "31/12/2025")):
            time.sleep(5)
            u = f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{c}/dados?formato=json&dataInicial={ini}&dataFinal={fim}"
            try:
                d = macro._get(u).json()
                print("  ", c, ini, len(d), d[:2], d[-2:])
            except Exception as e:
                print("  ", c, ini, "ERRO", str(e)[:150])


def gpr():
    r = get("https://www.matteoiacoviello.com/gpr.htm")
    texto = re.sub(r"(?s)<(script|style)[^>]*>.*?</\1>|<[^>]+>", " ", r.text)
    for m in re.finditer(r"(Creative Commons|CC[ -]BY|terms of use)", texto, re.I):
        print("  licença:", " ".join(texto[max(0, m.start() - 200):m.end() + 250].split()))


for nome, f in [("Swap", swap)]:
    bloco(nome, f)
