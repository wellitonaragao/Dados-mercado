"""Sonda temporária da etapa 04: testa de verdade as fontes do BCB antes de usá-las (removida antes do merge)."""
import json, requests
H = {"User-Agent": "Mozilla/5.0 (dados-mercado; GitHub Actions)"}
def get(u, **kw):
    try:
        r = requests.get(u, headers=H, timeout=60, **kw); return r
    except Exception as e:
        print("ERRO", u, e); return None

print("=== SGS")
for c in [11, 1178, 1788, 17633, 1839, 20631, 20714, 20783, 20786, 25351, 4390]:
    r = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{c}/dados/ultimos/3?formato=json")
    r0 = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{c}/dados?formato=json&dataInicial=01/01/2000&dataFinal=31/03/2000")
    print(c, r.status_code if r else None, (r.text[:200] if r else ""), "| 2000:", (r0.text[:120] if r0 else ""))

print("=== Olinda anuais com estatísticas")
u = ("https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais"
     "?$top=3&$filter=Indicador%20eq%20'Selic'&$orderby=Data%20desc&$format=json")
r = get(u); print(r.status_code if r else None, r.text[:900] if r else "")
u = ("https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoSelic"
     "?$top=2&$orderby=Data%20desc&$format=json")
r = get(u); print("Selic reuniões:", r.status_code if r else None, r.text[:700] if r else "")

print("=== Copom")
base = "https://www.bcb.gov.br/api/servico/sitebcb/copom/"
for p in ["comunicados?quantidade=2", "comunicados_detalhes?nro_reuniao=283", "atas?quantidade=2",
          "atas_detalhes?nro_reuniao=282", "comunicados/283", "atas/282"]:
    r = get(base + p)
    print("---", p, r.status_code if r else None, (r.headers.get("content-type") if r else ""))
    if r is not None and r.ok:
        try:
            js = r.json(); print(json.dumps(js, ensure_ascii=False)[:1500])
        except Exception:
            print(r.text[:400])
r = get("https://www.bcb.gov.br/api/feed/sitebcb/sitefeeds/atascopom"); print("feed atas", r.status_code if r else None, r.text[:600] if r else "")
