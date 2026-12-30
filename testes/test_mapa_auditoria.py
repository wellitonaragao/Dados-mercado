"""O mapa de auditoria (documentacao/MAPA.md) acompanha o código e não aponta para nada que não exista."""
import ast
import importlib
import json
import re
import sys
from pathlib import Path

import pandas as pd
import pytest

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
    assert {v for v, *_ in vs} == set(re.findall(r"^  (\w+): \{\s*titulo:", fs["VISOES"], re.M))
    assert not [v for v, _, _, f in vs if f not in fs]


@pytest.mark.parametrize("bloco, script", [("er", "economia_painel"), ("lq", "liquidez_painel"), ("pf", "politica_fiscal"), ("bolsa", "bolsa_painel")])
def test_mapa_nao_esconde_arquivo_que_o_programa_le(bloco, script, monkeypatch):
    """Roda a conta de verdade e anota cada CSV aberto: todos precisam estar no mapa."""
    c = mapa.Codigo(mapa._series())
    no_mapa = {a for (b, _), (nos, m) in mapa.blocos(c).items() if b == bloco for a in c.arquivos(m, nos)}
    do_catalogo, lidos, original = {s["arquivo"] for s in mapa._series()}, set(), pd.read_csv

    def anotando(arq, *a, **k):
        if isinstance(arq, (str, Path)) and Path(arq).resolve().is_relative_to(RAIZ):
            lidos.add(Path(arq).resolve().relative_to(RAIZ).as_posix())
        return original(arq, *a, **k)

    monkeypatch.setattr(pd, "read_csv", anotando)
    importlib.import_module(script).montar()
    assert lidos, "nenhum arquivo lido"
    assert not (lidos & do_catalogo) - no_mapa


def test_secoes_tem_origem():
    """Seção sem conta nem arquivo só se for texto, Academia ou cotação buscada pelo navegador."""
    soltas = [s["secao"] for s in mapa.secoes() if not s["contas"] and not s["arquivos"] and s["blocos"]
              and not {b.split(".")[-1] for b in s["blocos"]} <= mapa.TEXTOS]
    assert not soltas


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
