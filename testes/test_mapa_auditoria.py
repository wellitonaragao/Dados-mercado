"""O mapa de auditoria (documentacao/MAPA.md) acompanha o código e não aponta para nada que não exista."""
import ast
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))

import mapa_auditoria as mapa  # noqa: E402
import modelo_tela  # noqa: E402

MODELO = modelo_tela.montar()


def test_mapa_em_dia():
    assert mapa.SAIDA.read_text(encoding="utf-8") == mapa.montar(), "rode: python scripts/mapa_auditoria.py"


def test_toda_visao_do_menu_entra_no_mapa():
    fs = mapa.funcoes_js(MODELO)
    vs = mapa.visoes(MODELO)
    assert {v for v, *_ in vs} == set(re.findall(r"^  (\w+): \{titulo:", fs["VISOES"], re.M))
    assert not [v for v, _, _, f in vs if f not in fs]


def test_blocos_das_secoes_existem():
    """Todo bloco citado numa seção é gravado em alguma página (o catálogo vai num arquivo à parte)."""
    gravados = {b for _, b, _, _ in mapa.blocos()} | {"catalogo", "ticker", "pregao"}
    assert not {b for _, _, bs in mapa.secoes(MODELO) for b in bs} - gravados


def test_links_e_nomes_do_guia_existem():
    guia = (RAIZ / "documentacao" / "COMO_AUDITAR.md").read_text(encoding="utf-8")
    assert not [a for a in re.findall(r"\]\(([^)#]+)\)", guia) if not (RAIZ / "documentacao" / a).resolve().exists()]
    assert not [a for a in re.findall(r"`(\w+\.py)`", guia) if not (RAIZ / "scripts" / a).exists()]
    series = {Path(s["arquivo"]).name for s in json.loads(mapa.SERIES.read_text(encoding="utf-8"))["series"]}
    assert {"bcb_sgs.csv", "focus_inflacao_12m.csv"} <= series and "def juro_real" in (RAIZ / "scripts" / "politica_monetaria.py").read_text(encoding="utf-8")


def test_funcoes_grandes_tem_explicacao():
    """Função de 12 linhas ou mais diz, na primeira linha, o que faz."""
    sem = []
    for p in sorted(mapa.SCRIPTS.glob("*.py")):
        for n in ast.walk(ast.parse(p.read_text(encoding="utf-8"))):
            if isinstance(n, ast.FunctionDef) and n.end_lineno - n.lineno + 1 >= 12 and not ast.get_docstring(n):
                sem.append(f"{p.name}: {n.name}")
    assert not sem
