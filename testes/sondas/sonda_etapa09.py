"""Sonda temporária da etapa 09, rodada 3: roda o coletor de crédito privado e as séries novas do FRED. Removida no PR."""
import sys
from datetime import date, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts"))
OUT = Path(__file__).parent / "saida09" / "r3"; OUT.mkdir(parents=True, exist_ok=True)

import credito_privado, macro  # noqa: E402

log = []
try:
    macro.externo(date.today() - timedelta(days=10)); log.append("FRED ok")
except Exception as e:
    log.append(f"FRED erro {e}")
log.append(f"credito_privado erros: {credito_privado.atualizar()}")
(OUT / "log.txt").write_text("\n".join(log))
print("\n".join(log))
