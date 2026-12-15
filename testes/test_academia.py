"""Testes da Macro Academy (etapa 14): estrutura das aulas, ligações com o site e conferência dos exercícios."""
from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import academia  # noqa: E402
import quantlab  # noqa: E402

MODELO = (RAIZ / "scripts" / "painel_modelo.html").read_text(encoding="utf-8")
AC = academia.carregar()
SERIES = {s["id"] for s in quantlab.lista_series(None)}
VISOES = set(re.findall(r"(\w+): \"[\w]+\.html\"", MODELO[MODELO.index("const ARQUIVO = {"):MODELO.index("};", MODELO.index("const ARQUIVO = {"))]))
LABS_JS = set(re.findall(r"^  (\w+)\(", MODELO[MODELO.index("const AC_LABS = {"):MODELO.index("\n};", MODELO.index("const AC_LABS = {"))], re.M))
GLOSSARIO = json.loads((RAIZ / "config" / "catalogo" / "glossario.json").read_text(encoding="utf-8"))


def test_validador_sem_problemas():
    assert academia.validar(AC, SERIES, VISOES) == []


def test_tamanho_minimo_do_pedido():
    assert len(AC["trilhas"]) == 7
    assert len(AC["laboratorios"]) >= 11
    assert len(AC["casos"]) >= 4
    assert {"2008", "2014-2016", "2020", "2021-2023"} <= {c["id"] for c in AC["casos"]}
    for t in AC["trilhas"]:
        aulas = [a for a in AC["aulas"] if a["trilha"] == t["id"]]
        assert len(aulas) >= 4, t["id"]
        assert {"essencial", "analista"} <= {a["nivel"] for a in aulas}, t["id"]
    assert {a["nivel"] for a in AC["aulas"]} == set(academia.NIVEIS)


def test_laboratorios_existem_no_site():
    ids = {lab["id"] for lab in AC["laboratorios"]}
    assert ids <= LABS_JS, ids - LABS_JS


def test_visoes_da_academia_no_site():
    assert {"academia", "laboratorios", "casos", "progresso"} <= VISOES


@pytest.mark.parametrize("aula", AC["aulas"], ids=lambda a: a["id"])
def test_aula_tem_exercicios_e_referencias(aula):
    assert len(aula["exercicios"]) >= 2
    assert "numero" in {e["tipo"] for e in aula["exercicios"]}
    assert aula["referencias"] and all(len(r) > 15 for r in aula["referencias"])
    assert aula["links"]


@pytest.mark.parametrize("aula", AC["aulas"], ids=lambda a: a["id"])
def test_termos_estao_no_glossario(aula):
    faltam = [t for t in aula.get("termos", []) if t not in GLOSSARIO]
    assert not faltam, faltam


CONTAS = {  # respostas numéricas conferidas de forma independente
    ("inv-risco-retorno", 0): (14 - 10) / 16,
    ("inv-diversificacao", 0): math.sqrt(0.25 * 400 + 0.25 * 100),
    ("inv-fronteira", 0): 100 * 100 / (225 + 100),
    ("inv-fatores", 0): 11 + 0.8 * 4,
    ("inv-macroalocacao", 0): 0.3 * 14 + 0.5 * 11 + 0.2 * 9,
    ("inv-alm-riscos", 0): 2.326 * 0.012 * 50,
    ("q-estatistica", 0): math.sqrt(sum((x - 4) ** 2 for x in (1, 3, 5, 7)) / 3),
    ("q-correlacao-regressao", 0): 0.7 ** 2,
    ("q-series", 0): math.log(0.5) / math.log(0.9),
    ("q-econometria", 0): 0.30 / 0.12,
    ("q-backtest", 0): 100 * (1 - 0.95 ** 10),
    ("q-monte-carlo", 0): 10 / math.sqrt(40000),
}


@pytest.mark.parametrize("chave", list(CONTAS), ids=lambda k: k[0])
def test_resposta_numerica_confere(chave):
    aula = next(a for a in AC["aulas"] if a["id"] == chave[0])
    ex = aula["exercicios"][chave[1]]
    assert ex["tipo"] == "numero"
    assert abs(ex["resposta"] - CONTAS[chave]) <= ex["tolerancia"], (ex["resposta"], CONTAS[chave])


def test_para_site_sem_dados_privados():
    site = json.dumps(academia.para_site(AC), ensure_ascii=False)
    assert "localStorage" not in site
    assert not re.search(r"(api[_-]?key|token|senha)\s*[:=]", site, re.I)
