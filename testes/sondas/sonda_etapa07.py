"""Sonda temporária, rodada 7: códigos de área do desemprego mensal do Eurostat e desemprego da Zona do Euro no FMI e na OCDE."""
import json, sys
from pathlib import Path
RAIZ = Path(__file__).resolve().parents[2]
SAIDA = RAIZ / "testes" / "sondas" / "saida07"
SAIDA.mkdir(parents=True, exist_ok=True)
rel = []
import requests
B = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m"
for q in ["?s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT&lastTimePeriod=1",
          "?geo=EA21&s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT&lastTimePeriod=3",
          "?geo=EA&s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT&lastTimePeriod=3",
          "?geo=EA20&s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT&sinceTimePeriod=2024-01"]:
    try:
        j = requests.get(B + q, timeout=90).json()
        geo = list(j.get("dimension", {}).get("geo", {}).get("category", {}).get("index", {}))
        tempo = list(j.get("dimension", {}).get("time", {}).get("category", {}).get("index", {}))
        rel.append(f"{q}\n  geo={geo[:60]}\n  tempo={tempo[-3:]} n={len(j.get('value', {}))} amostra={list(j.get('value', {}).items())[:5]} erro={j.get('error')}")
    except Exception as e:
        rel.append(f"{q}: {e!r}")
for u in ["https://www.imf.org/external/datamapper/api/v1/LUR/EURO", "https://www.imf.org/external/datamapper/api/v1/LUR/EUQ"]:
    try:
        j = requests.get(u, timeout=60).json()
        rel.append(u + " -> " + json.dumps(j)[:400])
    except Exception as e:
        rel.append(u + f": {e!r}")
(SAIDA / "relatorio7.txt").write_text("\n".join(rel))
