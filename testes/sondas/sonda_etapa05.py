"""Sonda temporária da etapa 05: testa as fontes fiscais antes de usá-las (removida antes do merge)."""
import json, re, requests
H = {"User-Agent": "Mozilla/5.0 (dados-mercado; GitHub Actions)"}
def get(u, **kw):
    try:
        return requests.get(u, headers=H, timeout=90, **kw)
    except Exception as e:
        print("ERRO", u, e); return None
def links(u, padrao=r"\.(xlsx|xls|csv|zip)"):
    r = get(u); print("---", u, r.status_code if r is not None else None)
    if r is not None and r.ok:
        ls = sorted(set(re.findall(r'href="([^"]+)"', r.text)))
        for l in [x for x in ls if re.search(padrao, x, re.I)][:60]:
            print("   ", l)

CK = "https://www.tesourotransparente.gov.br/ckan/api/3/action/"
print("=== CKAN busca")
for q in ["detentores", "custo medio divida", "emissoes resgates", "vencimentos divida", "prazo medio", "reserva de liquidez",
          "relatorio mensal divida", "divida publica federal", "resultado estrutural", "renuncia", "passivos contingentes"]:
    r = get(CK + "package_search", params={"q": q, "rows": 8})
    if r is None or not r.ok:
        print(q, "->", r.status_code if r is not None else None); continue
    for p in r.json()["result"]["results"]:
        print(f"[{q}] {p['name']} | {p['title']} | recursos: " + "; ".join(f"{x.get('format')}:{x.get('name')}" for x in p["resources"][:6]))

print("=== CKAN pacotes candidatos")
for p in ["estoque-da-divida-publica-federal", "detentores-da-divida-publica-mobiliaria-federal-interna",
          "custo-medio-da-divida-publica-federal", "emissoes-e-resgates-da-divida-publica-federal", "relatorio-mensal-da-divida"]:
    r = get(CK + "package_show", params={"id": p}); ok = r is not None and r.ok
    print(p, r.status_code if r is not None else None)
    if ok:
        for x in r.json()["result"]["resources"][:10]:
            print("   ", x.get("format"), x.get("name"), x.get("url"))

print("=== SICONFI")
r = get("https://apidatalake.tesouro.gov.br/ords/siconfi/tt/entes"); print(r.status_code if r is not None else None, r.text[:300] if r is not None else "")

print("=== BCB estatísticas fiscais")
links("https://www.bcb.gov.br/estatisticas/estatisticasfiscais")
for c in [13762, 13761, 4513, 4505, 4536, 5793, 5727, 4649, 4640, 13521, 2053, 4478]:
    r = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{c}/dados/ultimos/2?formato=json")
    print("SGS", c, r.status_code if r is not None else None, r.text[:160] if r is not None else "")

print("=== Prisma Fiscal")
for u in ["https://www.gov.br/fazenda/pt-br/assuntos/politica-fiscal/atuacao-spe/prisma-fiscal",
          "https://www.gov.br/fazenda/pt-br/assuntos/politica-fiscal/prisma-fiscal",
          "https://www.gov.br/fazenda/pt-br/central-de-conteudo/publicacoes/prisma-fiscal"]:
    links(u, r"prisma|\.xlsx|\.xls")

print("=== IFI")
for u in ["https://www12.senado.leg.br/ifi/dados/dados", "https://www12.senado.leg.br/ifi/dados", "https://www12.senado.leg.br/ifi/publicacoes"]:
    links(u, r"\.(xlsx|xls|csv)|projec")

print("=== Receita: gastos tributários")
for u in ["https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/relatorios/renuncia",
          "https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/dados-abertos/receitadata/renuncia-fiscal",
          "https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/dados-abertos/receitadata/renuncia-fiscal/demonstrativos-dos-gastos-tributarios"]:
    links(u, r"\.(xlsx|xls|csv|zip)|gastos|dgt")

print("=== Tesouro: RMD e PAF")
for u in ["https://www.tesourotransparente.gov.br/publicacoes/relatorio-mensal-da-divida-rmd",
          "https://www.gov.br/tesouronacional/pt-br/divida-publica-federal/estatisticas-e-relatorios-da-divida-publica-federal"]:
    links(u, r"\.(xlsx|xls|csv|zip)|anexo|rmd")
