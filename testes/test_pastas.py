"""Cada parte do código no seu lugar: coleta busca, conta calcula, e os nomes não se repetem entre as pastas."""
import re

from conftest import RAIZ

SCRIPTS = RAIZ / "scripts"
COMANDOS = {"auditoria", "caminhos", "comum", "gerar_painel", "mapa_auditoria", "resumo_diario", "rotina"}


def test_na_raiz_so_os_comandos():
    assert {p.stem for p in SCRIPTS.glob("*.py")} == COMANDOS


def test_conta_nao_busca_dado_na_internet():
    rede = re.compile(r"^\s*(?:import|from) (?:requests|yfinance|openbb|urllib\.request)\b|requests\.(?:get|post|Session)", re.MULTILINE)
    assert not [p.name for p in (SCRIPTS / "contas").glob("*.py") if rede.search(p.read_text(encoding="utf-8"))]


def test_nome_de_programa_nao_se_repete():
    nomes = [p.stem for p in SCRIPTS.rglob("*.py")]
    assert len(nomes) == len(set(nomes))
