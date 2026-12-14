"""Sonda temporária da etapa 05 (4ª rodada): baixa as planilhas para estudo do formato (removida antes do merge)."""
import re, pathlib, requests
H = {"User-Agent": "Mozilla/5.0 (dados-mercado; GitHub Actions)"}
OUT = pathlib.Path("testes/sondas/arquivos"); OUT.mkdir(parents=True, exist_ok=True)
def get(u):
    try:
        return requests.get(u, headers=H, timeout=180)
    except Exception as e:
        print("ERRO", u, e); return None
def salvar(nome, u):
    r = get(u); print(nome, u, r.status_code if r is not None else None, len(r.content) if r is not None else 0)
    if r is not None and r.ok: (OUT / nome).write_bytes(r.content)
CK = "https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id="
for nome, p in [("emissoes.xlsx", "emissoes-e-resgates-divida-publica-federal"), ("fatores.xlsx", "fatores-de-variacao-da-divida-publica-federal")]:
    u = [x["url"] for x in get(CK + p).json()["result"]["resources"] if x["format"].upper() == "XLSX"][0]
    salvar(nome, u)
salvar("rmd_anexo.zip", "https://thot-arquivos.tesouro.gov.br/publicacao-anexo/29772")
salvar("ifi_projecoes.xlsx", "https://www12.senado.leg.br/ifi/dados/arquivos/projecoes-ifi")
R = "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/relatorios/renuncia/"
salvar("dgt_ploa2026.xlsx", R + "gastos-tributarios-ploa/dgt-previsao-ploa-2026-quadros.xlsx/@@download/file")
salvar("dgt_efetivas2023.xlsx", R + "gastos-tributarios-bases-efetivas/dgt-bases-efetivas-2023-serie-2021-a-2026-quadros.xlsx/@@download/file")
P = "https://www.gov.br/fazenda/pt-br/central-de-conteudo/publicacoes/relatorios-do-prisma-fiscal/"
for sub in ["estatisticas-das-previsoes-consolidadas-e-serie-historica", "relatorio-mensal"]:
    r = get(P + sub); print("---", sub, r.status_code if r is not None else None)
    if r is not None and r.ok:
        ls = sorted(set(re.findall(r'href="([^"]+)"', r.text)))
        for l in ls:
            if re.search(r"prisma", l, re.I) and not l.endswith(("RSS", "rss.xml", "atom.xml")): print("  ", l)
        xl = [l for l in ls if re.search(r"\.(xlsx|xls|csv)", l, re.I)]
        for i, l in enumerate(xl[:2]):
            u = l if l.endswith("@@download/file") else re.sub(r"/view$", "", l) + "/@@download/file"
            salvar(f"prisma_{sub[:8]}_{i}.xlsx", u)
