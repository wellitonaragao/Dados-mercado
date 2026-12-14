"""Sonda temporária da etapa 06 (2ª rodada): formatos das respostas e códigos SGS pelos recursos do portal do BCB."""
import io
import json
from pathlib import Path

import pandas as pd
import requests

OUT = Path(__file__).parent / "arquivos"
OUT.mkdir(exist_ok=True)
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
res = {}


def get(url, **kw):
    try:
        return requests.get(url, headers=CAB, timeout=120, **kw)
    except Exception as e:  # noqa: BLE001
        return e


def ok(r):
    return isinstance(r, requests.Response) and r.ok


# 1. códigos SGS a partir dos recursos dos conjuntos do portal de dados abertos do BCB
for termo in ["Índice de Confiança do Consumidor", "Concessões de crédito sazonalmente ajustadas - Total",
              "Exportação de bens - Balanço de Pagamentos - mensal", "Importação de bens - Balanço de Pagamentos - mensal",
              "Índice de Atividade Econômica do Banco Central", "Consumo de energia elétrica", "Índice Geral de Preços",
              "Utilização da capacidade instalada", "Produção de veículos", "IPCA serviços", "Caged"]:
    r = get("https://dadosabertos.bcb.gov.br/api/3/action/package_search", params={"q": termo, "rows": 12})
    if ok(r):
        res[f"bcb:{termo}"] = [(p["title"], sorted({x.get("url", "") for x in p.get("resources", []) if "sgs" in x.get("url", "")})[:2])
                               for p in r.json()["result"]["results"]]

# 2. SIDRA: todas as categorias do PIB (5932) e amostras de dados
m = get("https://servicodados.ibge.gov.br/api/v3/agregados/5932/metadados")
if ok(m):
    res["sidra5932_categorias"] = [(k["id"], k["nome"]) for c in m.json()["classificacoes"] for k in c["categorias"]]
for nome, url in {
    "pib_qq": "https://apisidra.ibge.gov.br/values/t/5932/n1/all/v/6564/p/last%204/c11255/90707,93404,93405,93406,93407,93408",
    "ipca_grupos": "https://apisidra.ibge.gov.br/values/t/7060/n1/all/v/63,66/p/last%201/c315/7169,7170,7445,7486,7558,7625,7660,7712,7766,7786",
    "subutil": "https://apisidra.ibge.gov.br/values/t/6438/n1/all/v/1641/p/last%201/c604/40287,40286,31750",
    "ipp": "https://apisidra.ibge.gov.br/values/t/6904/n1/all/v/1396,1394/p/last%202/c543/33586",
    "pmc_ampliado": "https://apisidra.ibge.gov.br/values/t/8881/n1/all/v/7170/p/last%202/c11046/56736",
    "informal": "https://apisidra.ibge.gov.br/values/t/8529/n1/all/v/12466/p/last%202",
    "particip": "https://apisidra.ibge.gov.br/values/t/6461/n1/all/v/4096/p/last%202",
}.items():
    r = get(url)
    res[f"sidra:{nome}"] = r.json()[:12] if ok(r) else str(getattr(r, "status_code", r))

# 3. ONS: cabeçalho e linhas do CSV de 2026
r = get("https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/carga_energia_di/CARGA_ENERGIA_2026.csv")
if ok(r):
    df = pd.read_csv(io.StringIO(r.content.decode("utf-8", "replace")), sep=";")
    res["ons_csv"] = {"colunas": list(df.columns), "linhas": df.tail(6).astype(str).values.tolist(), "n": len(df)}
r = get("https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/carga_energia_di/DicionarioDados_Carga_Energia_Diaria.json")
res["ons_dic"] = r.text[:1500] if ok(r) else str(getattr(r, "status_code", r))
r = get("https://dados.ons.org.br/api/3/action/package_show", params={"id": "carga-energia"})
if ok(r):
    res["ons_recursos"] = [x["url"] for x in r.json()["result"]["resources"] if x["url"].endswith(".csv")]

# 4. Comex Stat: exportações e importações mensais (FOB)
for fluxo in ("export", "import"):
    try:
        r = requests.post("https://api-comexstat.mdic.gov.br/general", headers={**CAB, "Content-Type": "application/json"}, timeout=120,
                          json={"flow": fluxo, "monthDetail": True, "period": {"from": "2026-01", "to": "2026-11"}, "metrics": ["metricFOB"]})
        res[f"comex:{fluxo}"] = r.text[:1500]
    except Exception as e:  # noqa: BLE001
        res[f"comex:{fluxo}"] = str(e)

# 5. Ipeadata (formato OData correto)
r = get("http://www.ipeadata.gov.br/api/odata4/Metadados")
if ok(r):
    v = r.json().get("value", [])
    res["ipea_conf"] = [(x["SERCODIGO"], x["SERNOME"], x.get("FNTSIGLA"), x.get("SERSTATUS")) for x in v
                        if "onfian" in (x.get("SERNOME") or "") and x.get("SERSTATUS") == "A"][:30]
else:
    res["ipea_conf"] = str(getattr(r, "status_code", r))

(OUT / "sonda06b.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
print({k: (len(v) if isinstance(v, (list, dict)) else str(v)[:80]) for k, v in res.items()})
