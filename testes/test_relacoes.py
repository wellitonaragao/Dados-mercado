"""Relações entre os dados (scripts/contas/relacoes.py): conferidas com séries inventadas, em que a resposta certa é conhecida."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import caminhos  # noqa: E402,F401
import relacoes as rl  # noqa: E402

SEMENTE = np.random.default_rng(7)


def _persistente(n, rho=0.9):
    e, x = SEMENTE.normal(size=n), np.zeros(n)
    for i in range(1, n):
        x[i] = rho * x[i - 1] + e[i]
    return x


def _mensal(v, ini="2003-01"):
    return pd.Series(v, index=pd.period_range(ini, periods=len(v), freq="M"))


def test_decompor_recupera_a_parte_de_fora():
    """y = 2·x + ruído pequeno: o resto é o ruído, e as partes somam o total."""
    dias = pd.date_range("2010-01-01", periods=400, freq="W-FRI")
    X = pd.DataFrame({"a": SEMENTE.normal(size=400), "b": SEMENTE.normal(size=400)}, index=dias)
    ruido = SEMENTE.normal(scale=0.1, size=400)
    p = rl.decompor(pd.Series(2 * X.a.values + ruido, index=dias), X)
    assert len(p) == 400 - rl.JANELA
    assert np.allclose(p.a + p.b + p.resto, p.y)
    assert p.resto.std() == pytest.approx(0.1, rel=0.15)


def test_decompor_nao_olha_o_futuro():
    """Mudar o fim da amostra não muda as semanas anteriores."""
    dias = pd.date_range("2010-01-01", periods=300, freq="W-FRI")
    X = pd.DataFrame({"a": SEMENTE.normal(size=300)}, index=dias)
    y = pd.Series(X.a.values + SEMENTE.normal(size=300), index=dias)
    antes = rl.decompor(y, X)
    y2 = y.copy()
    y2.iloc[-10:] += 50
    assert np.allclose(antes.a.iloc[:-9], rl.decompor(y2, X).a.iloc[:-9])


def test_testar_acha_a_defasagem():
    """y repete x com 8 meses de atraso: a defasagem achada é 8, a relação se mantém e ajuda a prever."""
    x = _persistente(300)
    y = _mensal(np.r_[np.zeros(8), x[:-8]] + SEMENTE.normal(scale=0.3, size=300))
    r = rl.testar(_mensal(x), y, 1)
    assert r["defasagem"] == 8 and r["veredito"] == "antecipa"
    assert r["r2"] > 0.8 and r["ganho"] > 20


def test_testar_reprova_o_que_so_valeu_na_primeira_metade():
    x = _persistente(300, 0.7)
    y = np.r_[x[:150], _persistente(150, 0.7)]
    assert rl.testar(_mensal(x), _mensal(y), 1)["veredito"] == "nao"


def test_testar_reprova_sinal_trocado():
    """A relação existe, mas no sentido contrário ao da teoria: não conta como confirmada."""
    x = _persistente(300)
    assert rl.testar(_mensal(x), _mensal(-x), 1)["veredito"] == "nao"


def test_amostra_curta_fica_de_fora():
    assert rl.testar(_mensal(_persistente(80)), _mensal(_persistente(80)), 1) is None


@pytest.fixture(scope="module")
def saida():
    r = rl.montar()
    assert not rl.FALHAS, rl.FALHAS
    return r


def test_partes_somam_o_total(saida):
    for a in saida["fora"]["ativos"].values():
        for j in a["janelas"]:
            assert j["fora"] + j["resto"] == pytest.approx(j["total"], abs=0.11)
            assert sum(j["partes"].values()) == pytest.approx(j["fora"], abs=0.21)


def test_todas_as_relacoes_aparecem(saida):
    """As que falharam também ficam na tabela: esconder seria escolher só o que deu certo."""
    assert len(saida["antes"]["linhas"]) == len(rl.relacoes_testadas())
    for q in saida["antes"]["linhas"]:
        assert q["veredito"] in ("antecipa", "juntas", "nao")
        if q["veredito"] != "nao":
            assert q["sinal"] * q["r2"] >= rl.CORR_MINIMA


def test_cada_relacao_aparece_em_uma_pagina_so(saida):
    p = rl.por_pagina(saida)
    nas_paginas = [(q["a"], q["b"]) for x in p.values() for q in x.get("antes", {}).get("linhas", [])]
    assert sorted(nas_paginas) == sorted((q["a"], q["b"]) for q in saida["antes"]["linhas"])
    assert list(p["atividade"]["fora"]["ativos"]) == ["dolar"] and list(p["bolsa"]["fora"]["ativos"]) == ["ibov"]
    assert p["posicionamento"]["protege"]["classes"] and p["bolsa"]["protege"]["br"]["v"]


def test_uma_conta_com_falha_nao_derruba_as_paginas():
    p = rl.por_pagina({"fora": {}, "antes": {}, "protege": {}})
    assert p["bolsa"] == {"fora": {}, "protege": {}}


def test_piores_meses(saida):
    p = saida["protege"]
    por = {c["nome"]: c for c in p["classes"]}
    assert por["Ibovespa"]["media"] == min(c["media"] for c in p["classes"])
    media = np.mean([m["Ibovespa"] for m in p["piores"]])
    assert media == pytest.approx(por["Ibovespa"]["media"], abs=0.06)
    assert len(p["piores"]) == p["n"]
