import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
import caminhos  # noqa: E402,F401  (põe as pastas de scripts/ no caminho dos testes)
