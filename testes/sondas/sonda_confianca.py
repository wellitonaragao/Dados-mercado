"""Sonda temporária: índices de confiança (FGV, CNI, CNC) e vendas de combustíveis da ANP (removida antes do PR)."""
import json, re, time
from pathlib import Path
import requests
OUT = Path(__file__).parent / "saida_conf"; OUT.mkdir(exist_ok=True)
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
rel = []
def g(url, **kw):
    try:
        r = requests.get(url, headers=CAB, timeout=120, **kw); return r
    except Exception as e:
        rel.append(f"ERRO {url}: {e}"); return None
# Ipeadata: metadados por palavra
for termo in ["Confiança", "confiança", "ICEI", "ICF", "ICEC", "Intenção de Consumo"]:
    r = g("http://www.ipeadata.gov.br/api/odata4/Metadados", params={"$filter": f"contains(SERNOME,'{termo}')", "$select": "SERCODIGO,SERNOME,FNTSIGLA,PERNOME,SERMINDATA,SERMAXDATA,SERATUALIZACAO,SERSTATUS"})
    if r is not None:
        rel.append(f"## Ipeadata '{termo}' HTTP {r.status_code}")
        try:
            for m in r.json().get("value", []): rel.append(json.dumps(m, ensure_ascii=False))
        except Exception: rel.append(r.text[:500])
# SGS: confiança FGV/CNI que existam no SGS (consulta de último valor)
for c in [4393, 4394, 4395, 7341, 7342, 7343, 7344, 7345, 1344, 25411]:
    r = g(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{c}/dados/ultimos/2?formato=json")
    rel.append(f"SGS {c}: {r.status_code if r is not None else ''} {r.text[:150] if r is not None else ''}")
# ANP: página de dados abertos de vendas
for u in ["https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/vendas-de-derivados-de-petroleo-e-biocombustiveis",
          "https://dados.gov.br/api/publico/conjuntos-dados/vendas-de-derivados-de-petroleo-e-biocombustiveis"]:
    r = g(u)
    if r is not None:
        links = sorted(set(re.findall(r'https?://[^"\'\s<>]+\.(?:csv|zip|xlsx?)', r.text)))
        rel.append(f"## ANP {u} HTTP {r.status_code} links {len(links)}"); rel += links[:80]
        (OUT / ("anp_" + str(len(rel)) + ".html")).write_text(r.text[:300000])
# CNI e CNC: páginas públicas
for u in ["https://www.portaldaindustria.com.br/estatisticas/icei-indice-de-confianca-do-empresario-industrial/",
          "https://www.portaldocomercio.org.br/publicacoes/intencao-de-consumo-das-familias-icf",
          "https://portaldocomercio.org.br/indicadores/"]:
    r = g(u)
    if r is not None:
        links = sorted(set(re.findall(r'https?://[^"\'\s<>]+\.(?:csv|zip|xlsx?)', r.text)))
        rel.append(f"## {u} HTTP {r.status_code} links {len(links)}"); rel += links[:40]
(OUT / "relatorio.txt").write_text("\n".join(rel))
