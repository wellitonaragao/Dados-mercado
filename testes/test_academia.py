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


def test_grafico_da_aula_nao_usa_serie_de_categoria():
    """Regime e fase da Selic são texto: num gráfico de linha saem vazios, com NaN no rótulo."""
    texto = {s["id"] for s in quantlab.lista_series(None) if s["natureza"] == "categoria"}
    assert texto
    assert [a["id"] for a in AC["aulas"] if texto & set((a.get("grafico") or {}).get("series") or [])] == []


def test_modulos_cobrem_a_trilha():
    """Pedido de 24/12/2026: as trilhas viram cursos em módulos. Módulo com aula repetida ou faltando é erro."""
    assert {t["id"] for t in AC["trilhas"] if t.get("modulos")} >= {"macro", "econometria"}
    ac = json.loads(json.dumps(AC))
    t = next(t for t in ac["trilhas"] if t["id"] == "macro")
    t["modulos"][0]["aulas"] = t["modulos"][0]["aulas"][1:]
    assert any("módulos e aulas" in e for e in academia.validar(ac, SERIES, VISOES))


def test_tamanho_minimo_do_pedido():
    assert len(AC["trilhas"]) >= 19
    assert {"credito", "derivativos", "valuation", "contabilidade", "micro", "macro", "estatistica", "econometria", "soberana", "financas", "carteiras", "acoes"} <= {t["id"] for t in AC["trilhas"]}
    assert len(AC["laboratorios"]) >= 20
    assert len(AC["casos"]) >= 4
    assert {"2008", "2014-2016", "2020", "2021-2023"} <= {c["id"] for c in AC["casos"]}
    assert {"americanas", "banco-master", "cruzeiro-do-sul", "enron", "svb"} <= {c["id"] for c in AC["casos"]}
    assert all(c.get("tema") for c in AC["casos"])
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
def test_aula_tem_exercicios_e_links(aula):
    assert len(aula["exercicios"]) >= 2
    assert "numero" in {e["tipo"] for e in aula["exercicios"]}
    assert aula["links"]


@pytest.mark.parametrize("aula", AC["aulas"], ids=lambda a: a["id"])
def test_termos_estao_no_glossario(aula):
    faltam = [t for t in aula.get("termos", []) if t not in GLOSSARIO]
    assert not faltam, faltam


def _N(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


CONTAS = {  # respostas numéricas conferidas de forma independente
    ("inv-risco-retorno", 0): (14 - 10) / 16,
    ("inv-diversificacao", 0): math.sqrt(0.25 * 400 + 0.25 * 100),
    ("inv-fronteira", 0): 100 * 100 / (225 + 100),
    ("inv-fatores", 0): 11 + 0.8 * 4,
    ("inv-macroalocacao", 0): 0.3 * 14 + 0.5 * 11 + 0.2 * 9,
    ("inv-gestao-riscos", 0): 2.326 * 0.012 * 50,
    ("q-estatistica", 0): math.sqrt(sum((x - 4) ** 2 for x in (1, 3, 5, 7)) / 3),
    ("q-correlacao-regressao", 0): 0.7 ** 2,
    ("q-series", 0): math.log(0.5) / math.log(0.9),
    ("q-econometria", 0): 0.30 / 0.12,
    ("q-backtest", 0): 100 * (1 - 0.95 ** 10),
    ("q-monte-carlo", 0): 10 / math.sqrt(40000),
    ("cr-mercado", 0): (1.13 * 1.015 - 1) * 100,
    ("cr-mercado", 1): 6 / 0.85,
    ("cr-analise-emissor", 0): (10000 - 2000) / 2500,
    ("cr-spread-perda", 0): 0.02 * 0.6 * 100,
    ("cr-spread-perda", 1): 3 / 0.6,
    ("cr-debentures-garantias", 0): (1 - (3000 / 3.5) / 1000) * 100,
    ("cr-fidc", 0): (25 - 20) / 10 * 100,
    ("cr-como-analisar", 0): (6000 + 4000 - 1000) / 2000,
    ("der-futuros", 0): 100000 / 1.12,
    ("der-futuros", 1): 5 * 1.12 / 1.04,
    ("der-opcoes", 0): 12 - 100 + 100 / 1.1,
    ("der-opcoes", 1): ((1.05 - 0.8) / 0.4) * 20 / 1.05,
    ("der-black-scholes", 0): 100 * _N(0.6) - 100 * math.exp(-0.1) * _N(0.4),
    ("der-credito", 0): 0.02 * 0.6 * 10000,
    ("val-fundamentos", 0): 5 / (0.12 - 0.04),
    ("val-custo-capital", 1): 0.6 * 15 + 0.4 * 10 * (1 - 0.34),
    ("val-perpetuidade", 0): 100 * 1.04 / (0.11 - 0.04),
    ("val-multiplos", 0): 0.5 * 1.05 / (0.12 - 0.05),
    ("cont-demonstracoes", 0): (1000 - 600 - 200 - 50) * (1 - 0.34),
    ("cont-indicadores", 0): 10 * 1.5 * 2,
    ("mic-firma-mercados", 0): (100 - 20) / 2,
    ("mic-jogos-oligopolio", 0): (100 - 10) / 3,
    ("mac-is-lm", 1): 1 / (1 - 0.8 * 0.75 + 0.2),
    ("mac-politica-expectativas", 0): 5 + 5 + 0.5 * 2 + 0.5 * -1,
    ("est-probabilidade", 0): 0.8 * 0.05 / (0.8 * 0.05 + 0.1 * 0.95) * 100,
    ("est-armadilhas", 0): (1 - 0.95 ** 20) * 100,
    ("eco-problemas", 0): 2 + 3 * 0.5,
    ("eco-series", 1): math.log(0.5) / math.log(0.8),
    ("sob-tesouro", 0): 1000 / 1.12 ** 2,
    ("sob-ettj", 0): (1.13 ** 2 / 1.12 - 1) * 100,
    ("sob-como-analisar", 1): (1.135 / 1.07 - 1) * 100,
    ("fc-orcamento", 0): 600 / 1.1 + 600 / 1.21 - 1000,
    ("fc-orcamento", 1): 13.0662,
    ("fc-estrutura", 0): 1000 + 0.34 * 300,
    ("fc-opcoes-reais", 0): 0.5 * 200 / 1.1,
    ("gc-desempenho", 0): (12 - 10) / 8,
    ("gc-risco", 0): 1.645 * 0.01 * 10000,
    ("gc-fatores", 0): (0.6 - 0.5) * (15 - 10),
    ("gc-selecao-gestores", 0): (15 - 2) - 0.2 * ((15 - 2) - 10),
    ("aa-lucro-residual", 0): 100 + (15 - 12) / 0.12,
    ("aa-como-analisar", 1): (0.5 * 28 + 0.3 * 22 + 0.2 * 16 - 20) / 20 * 100,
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


def test_aulas_novas_tem_roteiro_de_analise():
    novas = [a for a in AC["aulas"] if a["trilha"] in {"credito", "derivativos", "valuation", "contabilidade", "micro", "macro", "estatistica", "econometria", "soberana", "financas", "carteiras", "acoes"}]
    assert len(novas) >= 66
    for a in novas:
        an = a.get("analise") or {}
        assert an.get("checklist") and an.get("alertas"), a["id"]


def test_tir_do_exemplo():
    from scipy.optimize import brentq
    tir = brentq(lambda r: 600 / (1 + r) + 600 / (1 + r) ** 2 - 1000, 0, 1) * 100
    assert abs(tir - 13.0662) < 0.001


def test_toda_aula_tem_conteudo_completo():
    """Pedido de 18/12/2026: cada aula tem resumo à vista e um conteúdo completo para quem quer se aprofundar."""
    for a in AC["aulas"]:
        comp = a.get("completo") or []
        assert len(comp) >= 5, a["id"]
        assert academia.palavras_completo(a) >= 900, a["id"]
        texto = json.dumps(comp, ensure_ascii=False)
        for proibido in ("entidade", "Claude", "inteligência artificial"):
            assert proibido.lower() not in texto.lower(), (a["id"], proibido)


def test_conteudo_completo_fica_fora_da_pagina():
    site = academia.para_site(AC)
    assert all("completo" not in a for a in site["aulas"])
    assert all(a.get("completo_min", 0) >= 4 for a in site["aulas"])
    assert set(academia.completo_site(AC)) == {a["id"] for a in AC["aulas"]}
