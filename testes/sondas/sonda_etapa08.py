"""Sonda temporária da etapa 08, rodada 2: roda o coletor de verdade. Removida antes do PR."""
import io, shutil, sys, traceback
from pathlib import Path
import pandas as pd
sys.path.insert(0, "scripts")
import liquidez, macro

OUT = Path("testes/sondas/saida08/r2"); OUT.mkdir(parents=True, exist_ok=True)
log = []
import contextlib
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    try:
        n = liquidez.atualizar(); print("liquidez erros:", n)
    except Exception:
        print(traceback.format_exc())
    novos = ["RRPONTSYD", "WRESBAL", "WSHOTSL", "WSHOMCB", "ECBASSETSW", "JPNASSETS", "M2SL", "STLFSI4", "DCOILWTICO", "DHHNGSP"]
    partes = []
    for c in novos:
        try:
            txt = macro._get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={c}&cosd=1971-01-01", cab={}).text
            df = pd.read_csv(io.StringIO(txt)); df.columns = ["data", "valor"]; df["valor"] = pd.to_numeric(df.valor, errors="coerce")
            df = df.dropna(); df.insert(0, "codigo", c); df.insert(1, "serie", macro.FRED[c]); partes.append(df)
        except Exception as e:
            print("FRED", c, e)
    pd.concat(partes).to_csv(OUT / "fred_novos.csv", index=False)
(OUT / "log.txt").write_text(buf.getvalue())
print(buf.getvalue())
if Path("dados/liquidez").exists():
    shutil.copytree("dados/liquidez", OUT / "liquidez", dirs_exist_ok=True)
