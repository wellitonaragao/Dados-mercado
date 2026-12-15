"""Sonda temporária, rodada 8: coletor completo do Global Macro com o desemprego da Zona do Euro (EA21)."""
import shutil, sys, traceback
from pathlib import Path
RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts"))
SAIDA = RAIZ / "testes" / "sondas" / "saida07"
SAIDA.mkdir(parents=True, exist_ok=True)
rel = []
try:
    import global_macro as gm
    rel.append(f"atualizar: {gm.atualizar()} erros")
except Exception:
    rel.append(traceback.format_exc())
(SAIDA / "relatorio8.txt").write_text("\n".join(rel))
dst = SAIDA / "global8"
dst.mkdir(exist_ok=True)
for f in (RAIZ / "dados" / "global").glob("*.csv"):
    shutil.copy(f, dst / f.name)
