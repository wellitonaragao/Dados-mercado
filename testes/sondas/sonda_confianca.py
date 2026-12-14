"""Sonda temporária, rodada 3: valores das séries de confiança no Ipeadata e totais nacionais da ANP."""
import io
from pathlib import Path
import requests
import pandas as pd
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
OUT = Path("testes/sondas/saida_conf"); OUT.mkdir(parents=True, exist_ok=True)
L = []
def p(*a): L.append(" ".join(str(x) for x in a))
for cod in ["CNI12_ICEIGER12", "CNI12_ICEICA12", "CNI12_ICEIEXP12", "CNC12_ICEC12", "CNC12_ICECAJ12", "CNC12_ICF12", "CNC12_ICFAJ12",
            "FGV12_ICSTCA12", "FCESP12_IIC12"]:
    try:
        r = requests.get(f"http://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='{cod}')", headers=CAB, timeout=180)
        v = r.json().get("value", [])
        p(cod, r.status_code, len(v), v[:1], v[-3:])
    except Exception as e:
        p(cod, "ERRO", e)
for cod in ["CNI12_ICEIGER12", "CNC12_ICF12", "CNC12_ICEC12"]:
    try:
        r = requests.get(f"http://www.ipeadata.gov.br/api/odata4/Metadados('{cod}')", headers=CAB, timeout=120)
        p("META", cod, r.text[:1500])
    except Exception as e:
        p("META", cod, e)
try:
    r = requests.get("http://www.ipeadata.gov.br/api/odata4/Fontes", headers=CAB, timeout=120)
    for f in r.json().get("value", []):
        if f.get("FNTSIGLA") in ("CNI", "CNC", "FGV", "Fecomercio SP"):
            p("FONTE", f)
except Exception as e:
    p("FONTES", e)
MES = {m: i for i, m in enumerate(["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"], 1)}
u = "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/vdpb/vendas-derivados-petroleo-e-etanol/vendas-combustiveis-m3-1990-2025.csv"
try:
    r = requests.get(u, headers=CAB, timeout=300)
    p("ANP headers", dict(r.headers))
    d = pd.read_csv(io.StringIO(r.content.decode("utf-8-sig")), sep=";", dtype=str)
    d["VENDAS"] = pd.to_numeric(d.VENDAS.str.replace(".", "", regex=False).str.replace(",", ".", regex=False), errors="coerce")
    d["m"] = d["MÊS"].map(MES)
    d["data"] = pd.to_datetime(dict(year=d.ANO.astype(int), month=d.m, day=1))
    p("produtos", sorted(d.PRODUTO.unique()))
    t = d.pivot_table(index="data", columns="PRODUTO", values="VENDAS", aggfunc="sum")
    p("ultimo mes", t.index.max(), "contagem UF no ultimo mes", d[d.data == t.index.max()].groupby("PRODUTO")["UNIDADE DA FEDERAÇÃO"].nunique().to_dict())
    p(t.tail(14).round(0).to_string())
    p(t.loc["2019-01-01":"2019-12-01"].sum().round(0).to_string())
except Exception as e:
    p("ANP erro", e)
(OUT / "relatorio.txt").write_text("\n".join(L))
