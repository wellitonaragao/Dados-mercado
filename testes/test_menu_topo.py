"""O menu do topo leva a todas as visões do site, sem link para página que não existe."""
import re
from pathlib import Path

MODELO = (Path(__file__).resolve().parents[1] / "scripts" / "painel_modelo.html").read_text(encoding="utf-8")


def _menu():
    bloco = MODELO[MODELO.index("const MENU_TOPO = ["):]
    bloco = bloco[:bloco.index("\n];")]
    return re.findall(r'\["(\w+)", "[^"]+"\]', bloco)


def _visoes_do_seletor():
    sel = MODELO[MODELO.index('<select id="sel-base">'):]
    sel = sel[:sel.index("</select>")]
    return re.findall(r'<option value="(\w+)"', sel)


def _arquivos():
    linha = MODELO[MODELO.index("const ARQUIVO = {"):]
    linha = linha[:linha.index("};")]
    return dict(re.findall(r'(\w+): "([\w.]+\.html)"', linha))


def test_menu_tem_todas_as_visoes_uma_vez():
    menu, visoes = _menu(), _visoes_do_seletor()
    assert len(menu) == len(set(menu)), "visão repetida no menu"
    assert set(menu) == set(visoes)


def test_menu_so_aponta_para_paginas_que_existem():
    arq = _arquivos()
    for v in _menu():
        assert v in arq, v


def test_menu_tem_seis_categorias():
    bloco = MODELO[MODELO.index("const MENU_TOPO = ["):]
    bloco = bloco[:bloco.index("\n];")]
    assert re.findall(r'\{id: "(\w+)", t: "([^"]+)"', bloco) == [
        ("visao", "Visão geral"), ("estrategia", "Estratégia"), ("mercados", "Mercados"),
        ("macro", "Macroeconomia"), ("research", "Research"), ("dados", "Dados")]  # Estratégia em 2º desde 18/12/2026
