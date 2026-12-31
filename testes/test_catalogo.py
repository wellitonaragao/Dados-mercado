"""Catálogo educacional (config/catalogo/): toda ficha responde ao padrão educacional do projeto (AGENTS.md)."""
import json
import re

import pytest

from conftest import RAIZ

import modelo_tela  # noqa: E402
import catalogo  # noqa: E402

PASTA = RAIZ / "config" / "catalogo"
FICHAS = json.loads((PASTA / "indicadores.json").read_text(encoding="utf-8"))["fichas"]
GLOSSARIO = json.loads((PASTA / "glossario.json").read_text(encoding="utf-8"))
MODELO = modelo_tela.montar()
TITULOS = [*catalogo.titulos_secoes(MODELO)]
# as análises ficam em arquivos próprios, que a página carrega à parte
TITULOS_DAS_ANALISES = re.findall(r'^\s+"([^"]+)",$', "".join(f.read_text(encoding="utf-8") for f in sorted((RAIZ / "scripts" / "tela" / "analises").glob("*.js"))), re.MULTILINE)

# As 18 perguntas do padrão educacional, divididas pelos três níveis.
NIVEIS = {
    "essencial": ["o_que_e", "o_que_mede", "por_que_importa", "alta", "queda"],
    "analista": ["como_calculado", "por_que_acompanham", "historico", "influencias", "analisar_junto",
                 "impactos_economia", "impactos_mercados", "aplicacoes"],
    "avancado": ["formula", "limitacoes", "erros_comuns", "referencias"],
}
METADADOS = ["id", "nome", "visoes", "secoes", "fonte", "unidade", "frequencia", "data_base", "licenca", "revisao"]
VISOES = {"cenario", "posicionamento", "politica", "indicesglobais", "di1", "ntnb", "ettj", "curva", "credito", "indices", "monetaria", "divida", "economia", "global", "liquidez", "creditoprivado", "indicadores",
          "brasil", "atividade", "fiscal", "exterior", "bolsa", "quantlab", "dados",
          "academia", "laboratorios", "casos", "progresso", "conceitos", "bancoscentrais", "assistente"}  # Sobre, Research e Institucional saíram em 15/12/2026


def test_ids_unicos():
    ids = [f["id"] for f in FICHAS]
    assert len(ids) == len(set(ids))


@pytest.mark.parametrize("ficha", FICHAS, ids=lambda f: f["id"])
def test_ficha_completa(ficha):
    for campo in METADADOS:
        assert ficha.get(campo), f"{ficha['id']}: falta {campo}"
    for nivel, campos in NIVEIS.items():
        for c in campos:
            v = ficha.get(nivel, {}).get(c)
            assert v and (not isinstance(v, str) or len(v.strip()) > 20), f"{ficha['id']}: {nivel}.{c} vazio ou curto"
    assert isinstance(ficha["avancado"]["referencias"], list) and ficha["avancado"]["referencias"]
    assert set(ficha["visoes"]) <= VISOES, f"{ficha['id']}: visão desconhecida"


@pytest.mark.parametrize("ficha", FICHAS, ids=lambda f: f["id"])
def test_relacionados_existem(ficha):
    ids = {f["id"] for f in FICHAS}
    for r in ficha.get("relacionados", []):
        assert r in ids and r != ficha["id"], f"{ficha['id']}: relacionado {r} não existe"


@pytest.mark.parametrize("ficha", FICHAS, ids=lambda f: f["id"])
def test_ficha_aparece_em_alguma_secao(ficha):
    assert any(t == p or t.startswith(p) for p in ficha["secoes"] for t in [*TITULOS, *TITULOS_DAS_ANALISES]), f"{ficha['id']}: nenhum título de seção bate"


def test_glossario():
    assert len(GLOSSARIO) >= 30
    for termo, texto in GLOSSARIO.items():
        assert termo.strip() and isinstance(texto, str) and len(texto.strip()) > 15, termo


def test_cobertura():
    cat = catalogo.carregar(MODELO)
    cob = cat["cobertura"]
    assert cob["total"] == len(TITULOS) > 50
    assert 0 < cob["com_ficha"] <= cob["total"]
    assert len(cob["sem_ficha"]) == cob["total"] - cob["com_ficha"]
