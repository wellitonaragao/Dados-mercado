"""Faz os programas acharem uns aos outros, em qualquer pasta de scripts/. Basta `import caminhos` antes dos outros imports."""
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
PASTAS = [SCRIPTS, *(SCRIPTS / p for p in ("coleta", "contas", "pagina", "uma_vez"))]
sys.path[:0] = [str(p) for p in PASTAS if str(p) not in sys.path]
