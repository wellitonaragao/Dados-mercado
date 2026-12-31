"""O menu do topo leva a todas as visões do site, sem link para página que não existe."""
import re
from pathlib import Path

import modelo_tela

MODELO = modelo_tela.montar()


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


def _partes():
    """{página: [(nome da parte, visão que desenha, [começo dos títulos])]} de 405_partes_das_paginas.js."""
    bloco = MODELO[MODELO.index("const PARTES = {"):]
    bloco = bloco[:bloco.index("\n};")]
    fora = {}
    for pagina, corpo in re.findall(r"^  (\w+): \[\n(.*?)^  \],", bloco, re.MULTILINE | re.DOTALL):
        fora[pagina] = [(n, v, re.findall(r'"([^"]+)"', t or "")) for n, v, t in re.findall(r'\[\s*"([^"]+)",\s*"(\w+)"(?:,\s*\[(.*?)\])?,?\s*\]', corpo, re.DOTALL)]
    return fora


def test_toda_visao_esta_no_menu_ou_e_parte_de_uma_pagina_do_menu():
    menu, visoes = _menu(), _visoes_do_seletor()
    recebidas = [v for pagina, ps in _partes().items() for _, v, _ in ps if v != pagina]
    assert len(menu) == len(set(menu)), "visão repetida no menu"
    assert not set(menu) & set(recebidas), "visão no menu e também como parte"
    assert sorted([*menu, *recebidas]) == sorted(visoes)
    assert set(_partes()) <= set(menu)


def test_partes_tem_titulos_que_existem_no_codigo():
    """Se um título de seção mudar, a lista de partes tem de mudar junto."""
    codigo = MODELO.replace(MODELO[MODELO.index("const PARTES = {"):MODELO.index("const EPT = ")], "")
    codigo += "".join(f.read_text(encoding="utf-8") for f in (Path(__file__).parents[1] / "scripts" / "tela" / "analises").glob("*.js"))
    for pagina, ps in _partes().items():
        for _, _, titulos in ps:
            for t in titulos:
                assert re.search(r"[\"'`]" + re.escape(t), codigo), f"{pagina}: nenhum título começa com {t}"


def test_menu_so_aponta_para_paginas_que_existem():
    arq = _arquivos()
    for v in _menu():
        assert v in arq, v


def test_menu_tem_seis_categorias():
    bloco = MODELO[MODELO.index("const MENU_TOPO = ["):]
    bloco = bloco[:bloco.index("\n];")]
    assert re.findall(r'^  \{\s*id: "(\w+)",\s*t: "([^"]+)"', bloco, re.MULTILINE) == [
        ("visao", "Visão geral"), ("estrategia", "Estratégia"), ("mercados", "Mercados"),
        ("macro", "Macroeconomia"), ("research", "Research"), ("dados", "Dados")]  # Estratégia em 2º desde 18/12/2026
