"""Sonda temporária, rodada 6: coletor completo do Global Macro e dimensões do desemprego do Eurostat."""
import json, shutil, sys, traceback
from pathlib import Path
RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts"))
SAIDA = RAIZ / "testes" / "sondas" / "saida07"
SAIDA.mkdir(parents=True, exist_ok=True)
rel = []
import requests
try:
    u = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m?geo=EA20&lastTimePeriod=2"
    j = requests.get(u, timeout=60).json()
    rel.append("une_rt_m dims: " + json.dumps({k: list(v["category"]["index"]) for k, v in j.get("dimension", {}).items()}))
    rel.append("une_rt_m n valores: " + str(len(j.get("value", {}))) + " erro: " + str(j.get("error")))
except Exception as e:
    rel.append("une_rt_m: " + repr(e))
try:
    import global_macro as gm
    erros = gm.atualizar()
    rel.append(f"atualizar: {erros} erros")
except Exception:
    rel.append(traceback.format_exc())
(SAIDA / "relatorio6.txt").write_text("\n".join(rel))
dst = SAIDA / "global6"
dst.mkdir(exist_ok=True)
for f in (RAIZ / "dados" / "global").glob("*.csv"):
    shutil.copy(f, dst / f.name)
