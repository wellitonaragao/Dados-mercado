"""Sonda temporária, rodada 2: nomes das séries de confiança (Ipeadata) e formato do arquivo da ANP."""
import io, json, re
from pathlib import Path
import requests
import pandas as pd
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
OUT = Path("testes/sondas/saida_conf"); OUT.mkdir(parents=True, exist_ok=True)
L = []
def p(*a): L.append(" ".join(str(x) for x in a))
try:
    r = requests.get("http://www.ipeadata.gov.br/api/odata4/Metadados", headers=CAB, timeout=300)
    p("## Ipeadata Metadados", r.status_code, len(r.content))
    vals = r.json()["value"]
    pad = re.compile(r"confian|ICEI|inten[cç][aã]o de consumo|ICEC|ICF\b|sondagem|expectativa", re.I)
    for v in vals:
        nome = v.get("SERNOME") or ""
        if pad.search(nome) or pad.search(v.get("SERCODIGO") or ""):
            p(v.get("SERCODIGO"), "|", nome, "|", v.get("FNTSIGLA"), "|", v.get("PERNOME"), "|", v.get("SERMINDATA"), "->", v.get("SERMAXDATA"), "|", v.get("SERSTATUS"))
except Exception as e:
    p("ERRO ipea", e)
for cod in ["4393", "4394", "4395", "7341", "7342", "7343", "1344", "25411"]:
    try:
        r = requests.get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json&dataInicial=01/01/2000&dataFinal=31/12/2003", headers=CAB, timeout=60)
        p("SGS", cod, "inicio", r.status_code, r.text[:120])
    except Exception as e:
        p("SGS", cod, e)
for u in ["https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/vdpb/vendas-derivados-petroleo-e-etanol/vendas-combustiveis-m3-1990-2025.csv",
          "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/vdpb/vcs/vendas-combustiveis-segmento-m3.csv"]:
    try:
        r = requests.get(u, headers=CAB, timeout=300)
        p("## ANP", u.rsplit("/", 1)[1], r.status_code, len(r.content), r.headers.get("last-modified"))
        txt = r.content.decode("utf-8-sig", errors="replace")
        linhas = txt.splitlines()
        p("\n".join(linhas[:4])); p("..."); p("\n".join(linhas[-4:]))
        df = pd.read_csv(io.StringIO(txt), sep=";", dtype=str)
        p("colunas", list(df.columns))
        for c in df.columns[:4]:
            p(c, sorted(df[c].dropna().unique())[-15:])
    except Exception as e:
        p("ERRO ANP", u, e)
(OUT / "relatorio.txt").write_text("\n".join(L))
