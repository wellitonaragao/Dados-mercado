"""Sonda temporária da etapa 05 (3ª rodada): estrutura das planilhas (removida antes do merge)."""
import io, re, zipfile, requests, pandas as pd
H = {"User-Agent": "Mozilla/5.0 (dados-mercado; GitHub Actions)"}
def get(u, **kw):
    try:
        return requests.get(u, headers=H, timeout=180, **kw)
    except Exception as e:
        print("ERRO", u, e); return None
def rotulos(df, col=0, n=80):
    v = [str(x) for x in df.iloc[:, col].dropna().tolist()]
    print("   rótulos:", v[:n])

CK = "https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id="
for p in ["emissoes-e-resgates-divida-publica-federal", "fatores-de-variacao-da-divida-publica-federal"]:
    r = get(CK + p)
    u = [x["url"] for x in r.json()["result"]["resources"] if x["format"].upper() == "XLSX"][0]
    df = pd.read_excel(io.BytesIO(get(u).content), header=None)
    print("===", p, df.shape, "última coluna:", df.iloc[4:8, -3:].values.tolist())
    rotulos(df)

print("=== RMD anexo")
z = zipfile.ZipFile(io.BytesIO(get("https://thot-arquivos.tesouro.gov.br/publicacao-anexo/29772").content))
print(z.namelist())
x = pd.ExcelFile(io.BytesIO(z.read([n for n in z.namelist() if n.lower().endswith("xlsx")][0])))
print("abas:", x.sheet_names)
for a in x.sheet_names:
    df = x.parse(a, header=None)
    tit = " | ".join(str(v) for v in df.iloc[:6, 0:3].values.ravel() if str(v) != "nan")[:200]
    print(f"## {a} {df.shape} :: {tit}")
for a in x.sheet_names:
    if re.match(r"^(1\.[1-9]|2\.[1-9]|3\.[1-9]|4\.[1-9]|5\.[1-9])", a):
        pass
alvo = [a for a in x.sheet_names if any(k in a for k in ["2.1", "2.4", "2.5", "2.6", "2.7", "2.8", "3.1", "3.2", "3.3", "4.1", "4.2", "4.3", "5.1", "5.2"])]
for a in alvo[:16]:
    df = x.parse(a, header=None)
    print(f"##### {a}")
    print(df.iloc[:40, :6].to_string(max_colwidth=45))
    print("   colunas finais:", df.iloc[3:9, -3:].values.tolist())

print("=== Prisma")
r = get("https://www.gov.br/fazenda/pt-br/assuntos/prisma-fiscal/prisma-fiscal")
if r is not None and r.ok:
    for l in sorted(set(re.findall(r'href="([^"]+)"', r.text))):
        if re.search(r"prisma|\.xls|\.pdf|\.csv", l, re.I): print("  ", l)

print("=== DGT PLOA 2026 quadros")
for u in ["https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/relatorios/renuncia/gastos-tributarios-ploa/dgt-previsao-ploa-2026-quadros.xlsx/@@download/file",
          "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/relatorios/renuncia/gastos-tributarios-bases-efetivas/dgt-bases-efetivas-2023-serie-2021-a-2026-quadros.xlsx/@@download/file"]:
    r = get(u); print(u, r.status_code if r is not None else None, r.headers.get("content-type") if r is not None else "")
    if r is not None and r.ok and r.content[:2] == b"PK":
        x = pd.ExcelFile(io.BytesIO(r.content)); print("abas:", x.sheet_names[:30])
        for a in x.sheet_names[:3]:
            df = x.parse(a, header=None); print(f"## {a} {df.shape}"); print(df.iloc[:14, :6].to_string(max_colwidth=40))
