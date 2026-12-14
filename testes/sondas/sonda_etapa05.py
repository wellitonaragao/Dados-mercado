"""Sonda temporária da etapa 05 (2ª rodada): lê as planilhas fiscais antes de usá-las (removida antes do merge)."""
import io, re, requests, pandas as pd
H = {"User-Agent": "Mozilla/5.0 (dados-mercado; GitHub Actions)"}
def get(u, **kw):
    try:
        return requests.get(u, headers=H, timeout=120, **kw)
    except Exception as e:
        print("ERRO", u, e); return None
def hrefs(u):
    r = get(u); print("---", u, r.status_code if r is not None else None)
    return sorted(set(re.findall(r'href="([^"]+)"', r.text))) if r is not None and r.ok else []
def planilha(u, linhas=12, max_abas=60):
    r = get(u); print("=== PLANILHA", u, r.status_code if r is not None else None, r.headers.get("content-type") if r is not None else "", len(r.content) if r is not None else 0)
    if r is None or not r.ok: return
    try:
        x = pd.ExcelFile(io.BytesIO(r.content))
    except Exception as e:
        print("não abre:", e, r.content[:200]); return
    print("abas:", x.sheet_names[:max_abas])
    for a in x.sheet_names[:max_abas]:
        df = x.parse(a, header=None, nrows=linhas)
        print(f"##### aba {a} {df.shape}")
        print(df.iloc[:linhas, :9].to_string(max_colwidth=38))

CK = "https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id="
for p in ["emissoes-e-resgates-divida-publica-federal", "fatores-de-variacao-da-divida-publica-federal"]:
    r = get(CK + p)
    for x in r.json()["result"]["resources"]:
        if x["format"].upper() == "XLSX":
            planilha(x["url"], 8)

print("=== RMD")
ls = hrefs("https://www.tesourotransparente.gov.br/publicacoes/relatorio-mensal-da-divida-rmd/2026/10")
for l in [x for x in ls if "thot" in x or "anexo" in x.lower() or x.endswith(("xlsx", "xls", "zip", "pdf"))]:
    print("  ", l)
for l in [x for x in ls if "thot-arquivos" in x]:
    r = get(l); print("anexo", l, r.status_code if r is not None else None, r.headers.get("content-type") if r is not None else "", r.headers.get("content-disposition") if r is not None else "")
    if r is not None and r.ok and ("sheet" in (r.headers.get("content-type") or "") or "excel" in (r.headers.get("content-type") or "") or r.content[:2] == b"PK"):
        planilha(l, 10)

print("=== IFI projeções")
planilha("https://www12.senado.leg.br/ifi/dados/arquivos/projecoes-ifi", 14)

print("=== Receita DGT")
for u in ["https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/relatorios/renuncia/gastos-tributarios-bases-efetivas",
          "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/relatorios/renuncia/gastos-tributarios-ploa"]:
    for l in hrefs(u):
        if re.search(r"\.(xlsx|xls|csv|zip)|bases-efetivas/|ploa/", l, re.I): print("  ", l)

print("=== Prisma Fiscal")
for u in ["https://www.gov.br/fazenda/pt-br/assuntos/prisma-fiscal", "https://www.gov.br/fazenda/pt-br/assuntos/politica-fiscal/atuacao-spe/prisma-fiscal",
          "https://www.gov.br/fazenda/pt-br/@@search?SearchableText=prisma%20fiscal"]:
    for l in hrefs(u):
        if "prisma" in l.lower(): print("  ", l)
