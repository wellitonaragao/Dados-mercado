"""Sonda temporária, rodada 4: roda os coletores novos (confiança e ANP) e guarda os CSVs."""
import shutil, sys
from pathlib import Path
sys.path.insert(0, "scripts")
import economia_real as er
OUT = Path("testes/sondas/saida_conf"); OUT.mkdir(parents=True, exist_ok=True)
log = []
for nome, f in (("confianca", er.confianca), ("anp", er.anp)):
    try:
        f(); log.append(f"{nome}: ok")
    except Exception as e:
        log.append(f"{nome}: ERRO {e}")
for a in ("confianca.csv", "anp_vendas.csv"):
    if (er.PASTA / a).exists():
        shutil.copy(er.PASTA / a, OUT / a)
(OUT / "relatorio.txt").write_text("\n".join(log))
