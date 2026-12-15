"""Sonda temporária da etapa 08, rodada 4: curvas futuras no Yahoo. Removida antes do PR."""
import io, shutil, sys, traceback, contextlib
from pathlib import Path
sys.path.insert(0, "scripts")
import liquidez

OUT = Path("testes/sondas/saida08/r4"); OUT.mkdir(parents=True, exist_ok=True)
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    try:
        print("vencimentos", liquidez._vencimentos(liquidez.date.today())[:4])
        liquidez.curvas_yahoo()
    except Exception:
        print(traceback.format_exc())
(OUT / "log.txt").write_text(buf.getvalue())
print(buf.getvalue())
if Path("dados/liquidez/curvas_futuros.csv").exists():
    shutil.copy("dados/liquidez/curvas_futuros.csv", OUT / "curvas_futuros.csv")
