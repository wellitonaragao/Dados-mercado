"""Sonda temporária da etapa 06: confere fontes de inflação, atividade e trabalho antes de usá-las."""
import json
import re
from pathlib import Path

import requests

OUT = Path(__file__).parent / "arquivos"
OUT.mkdir(exist_ok=True)
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
res = {}


def get(url, **kw):
    try:
        r = requests.get(url, headers=CAB, timeout=90, **kw)
        return r
    except Exception as e:  # noqa: BLE001
        return e


# 1. BCB dados abertos: procurar códigos SGS por nome
for termo in ["serviços subjacentes", "IPA", "IGP-DI", "Novo Caged", "confiança", "exportações", "importações",
              "bens industriais", "núcleo", "IPCA serviços", "produção industrial", "consumo de energia", "massa salarial",
              "PNAD", "IPCA alimentação", "INCC", "concessões"]:
    r = get("https://dadosabertos.bcb.gov.br/api/3/action/package_search", params={"q": termo, "rows": 40})
    if isinstance(r, requests.Response) and r.ok:
        res[f"bcb:{termo}"] = [(p["title"], (p.get("notes") or "")[:160]) for p in r.json()["result"]["results"]]
    else:
        res[f"bcb:{termo}"] = str(getattr(r, "status_code", r))

# 2. SGS: últimos valores de códigos candidatos (só para conferir existência e data)
for c in [225, 7450, 4393, 4394, 4395, 7341, 1453, 1454, 1455, 22708, 22709, 1402, 1403, 1404, 1405, 1406, 28561, 28562, 28763,
          10764, 10777, 4380, 4385, 7832, 7341, 24363, 21859, 21862, 21863, 21864, 21865, 21866, 21867, 22099, 22100]:
    r = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{c}/dados/ultimos/2?formato=json")
    res[f"sgs:{c}"] = r.json() if isinstance(r, requests.Response) and r.ok else str(getattr(r, "status_code", r))
    m = get(f"https://dadosabertos.bcb.gov.br/api/3/action/package_search", params={"q": f"title:{c}", "rows": 3})
    if isinstance(m, requests.Response) and m.ok:
        res[f"sgs_nome:{c}"] = [p["title"] for p in m.json()["result"]["results"]]

# 3. IBGE: lista de agregados (tabelas SIDRA) com palavras-chave
r = get("https://servicodados.ibge.gov.br/api/v3/agregados")
if isinstance(r, requests.Response) and r.ok:
    chaves = re.compile(r"IPCA|INPC|IPCA-15|desocupa|força de trabalho|subutiliza|informal|rendimento|massa|Contas Nacionais Trimestrais|"
                        r"Produção Física|Comércio|Serviços|IPP|Preços ao Produtor|ocupad|participação", re.I)
    sel = []
    for p in r.json():
        for a in p["agregados"]:
            if chaves.search(a["nome"]) or chaves.search(p["nome"]):
                sel.append((p["id"], p["nome"], a["id"], a["nome"]))
    res["ibge_agregados"] = sel
else:
    res["ibge_agregados"] = str(getattr(r, "status_code", r))
for t in [7060, 7062, 7063, 6381, 6461, 6438, 6439, 8529, 6390, 6392, 6385, 4099, 5932, 6612, 6613, 1846, 6903, 8888, 8881, 8693, 6904, 6918]:
    m = get(f"https://servicodados.ibge.gov.br/api/v3/agregados/{t}/metadados")
    if isinstance(m, requests.Response) and m.ok:
        j = m.json()
        res[f"sidra:{t}"] = {"nome": j.get("nome"), "periodicidade": j.get("periodicidade"),
                             "variaveis": [(v["id"], v["nome"], v.get("unidade")) for v in j.get("variaveis", [])][:40],
                             "classificacoes": [(c["id"], c["nome"], [(k["id"], k["nome"]) for k in c["categorias"]][:40]) for c in j.get("classificacoes", [])]}
    else:
        res[f"sidra:{t}"] = str(getattr(m, "status_code", m))

# 4. ONS (carga de energia), ANP, Comex Stat, Ipeadata
r = get("https://dados.ons.org.br/api/3/action/package_show", params={"id": "carga-energia"})
res["ons"] = ([(x["name"], x["url"]) for x in r.json()["result"]["resources"]][-8:] if isinstance(r, requests.Response) and r.ok
              else str(getattr(r, "status_code", r)))
r = get("https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/vendas-de-derivados-de-petroleo-e-biocombustiveis")
res["anp"] = (sorted(set(re.findall(r'href="([^"]+\.(?:csv|zip|xlsx))"', r.text)))[:20] if isinstance(r, requests.Response) and r.ok
              else str(getattr(r, "status_code", r)))
r = get("https://api-comexstat.mdic.gov.br/general/dates/updated")
res["comex"] = r.text[:300] if isinstance(r, requests.Response) else str(r)
r = get("http://www.ipeadata.gov.br/api/odata4/Metadados", params={"$filter": "contains(SERNOME,'onfian')", "$select": "SERCODIGO,SERNOME,FNTSIGLA,SERATUALIZACAO,SERSTATUS"})
res["ipea_confianca"] = r.json().get("value", [])[:40] if isinstance(r, requests.Response) and r.ok else str(getattr(r, "status_code", r))
r = get("http://www.ipeadata.gov.br/api/odata4/Metadados", params={"$filter": "contains(SERNOME,'nergia')", "$select": "SERCODIGO,SERNOME,FNTSIGLA,SERATUALIZACAO,SERSTATUS"})
res["ipea_energia"] = r.json().get("value", [])[:40] if isinstance(r, requests.Response) and r.ok else str(getattr(r, "status_code", r))

(OUT / "sonda06.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
print({k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in res.items()})
