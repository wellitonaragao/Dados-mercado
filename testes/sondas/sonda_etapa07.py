"""Sonda temporária, rodada 3: roda o coletor global_macro e o FRED só com as séries novas."""
import shutil, subprocess, sys
from pathlib import Path
OUT = Path("testes/sondas/saida07"); OUT.mkdir(parents=True, exist_ok=True)
r = subprocess.run([sys.executable, "scripts/global_macro.py"], capture_output=True, text=True, timeout=1500)
log = r.stdout + "\n" + r.stderr[-4000:]
sys.path.insert(0, "scripts")
import macro, requests
novos = ["DFII5", "DFII30", "T5YIE", "JTSJOL", "JTSQUR", "JTSHIL", "UNEMPLOY", "CES0500000003", "PCEC96", "INDPRO", "TCU",
         "BUSLOANS", "TOTALSL", "GDP", "FDHBFIN", "GFDEBTN", "WTREGEN"]
for c in novos:
    log += f"\nFRED {c} no dicionário: {c in macro.FRED}"
fr = OUT / "fred"; fr.mkdir(exist_ok=True)
for c in novos:
    try:
        r2 = requests.get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={c}", timeout=120)
        (fr / f"{c}.csv").write_text(r2.text)
    except Exception as e:
        log += f"\nFRED {c} erro {e}"
(OUT / "log_global.txt").write_text(log)
dst = OUT / "global"; dst.mkdir(exist_ok=True)
for f in Path("dados/global").glob("*.csv"):
    shutil.copy(f, dst / f.name)
