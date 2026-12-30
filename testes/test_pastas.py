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


def test_nenhuma_funcao_longa_demais():
    """Função que não cabe na cabeça não se audita: até 120 linhas em Python e 400 na tela. As exceções têm motivo."""
    import ast
    motivo = {"linhas": "o desenho de todo gráfico de linha", "visaoGraficos": "tela de um gráfico só, já dividida em funções internas",
              "visaoAnalise": "uma função interna por aba"}
    longas = [f"{p.name}: {n.name}" for p in SCRIPTS.rglob("*.py") for n in ast.walk(ast.parse(p.read_text(encoding="utf-8")))
              if isinstance(n, ast.FunctionDef) and n.end_lineno - n.lineno + 1 > 120]
    for p in (SCRIPTS / "tela" / "codigo").glob("*.js"):
        for m in re.finditer(r"^(?:async )?function (\w+)\(.*?^\}", p.read_text(encoding="utf-8"), re.MULTILINE | re.DOTALL):
            if m[0].count("\n") >= 400 and m[1] not in motivo:
                longas.append(f"{p.name}: {m[1]}")
    assert not longas
