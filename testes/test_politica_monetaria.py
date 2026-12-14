"""Política monetária (etapa 04): ciclos, tom, comparação de textos, revisões, desancoragem e surpresas.

Os testes de unidade usam dados montados à mão; os de integração rodam sobre os arquivos coletados quando existem.
"""
import json
import sys

import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import monetario  # noqa: E402
import politica_monetaria as pm  # noqa: E402
from macro_painel import META_INFLACAO  # noqa: E402

CONF = json.loads((RAIZ / "config" / "politica_monetaria.json").read_text(encoding="utf-8"))


def _decisoes(taxas, inicio="2020-01-01"):
    datas = pd.date_range(inicio, periods=len(taxas), freq="45D").strftime("%Y-%m-%d")
    c = pd.DataFrame({"reuniao": range(1, len(taxas) + 1), "data": datas, "selic": taxas})
    c["var_bps"] = (c.selic.diff() * 100).round(0)
    return c


def test_ciclos_manutencao_nao_encerra():
    c = _decisoes([10, 10.5, 11, 11, 11, 11.5, 11.5, 11, 10.5, 10.5, 10])
    cs = pm.ciclos(c)
    assert [x["direcao"] for x in cs] == ["alta", "corte"]
    alta, corte = cs
    assert alta["total_bps"] == 150 and alta["decisoes"] == 3 and alta["selic_inicio"] == 10 and alta["selic_fim"] == 11.5
    assert alta["inicio_reuniao"] == 2 and alta["fim_reuniao"] == 6 and alta["reunioes"] == 5
    assert corte["total_bps"] == -150 and corte["decisoes"] == 3 and corte["selic_fim"] == 10


def test_ciclos_sem_mudanca():
    assert pm.ciclos(_decisoes([10, 10, 10])) == []


def test_tom_contagem_e_indice():
    lex = {"aperto": ["elevação", "riscos de alta"], "afrouxamento": ["redução"]}
    t = pm.tom("Elevação da taxa. Os riscos de alta seguem; nova elevação possível. Redução adiada.", lex)
    assert t["aperto"] == {"elevação": 2, "riscos de alta": 1} and t["n_afrouxamento"] == 1
    assert t["pontuacao"] == pytest.approx((3 - 1) / 4)


def test_tom_palavra_inteira_e_vazio():
    lex = {"aperto": ["alta"], "afrouxamento": ["queda"]}
    assert pm.tom("altamente", lex)["n_aperto"] == 0          # não conta pedaço de palavra
    assert pm.tom("nada a ver", lex)["pontuacao"] is None      # sem termos: índice indefinido, nunca zero


def test_comparar_detecta_nova_removida_e_alterada():
    a = "O Copom manteve a taxa em 10%. A inflação segue alta. O comitê seguirá vigilante."
    b = "O Copom manteve a taxa em 10%. A inflação segue elevada. O cenário externo melhorou."
    r = pm.comparar(a, b)
    tipos = [x["tipo"] for x in r["blocos"]]
    assert tipos[0] == "igual" and r["blocos"][0]["n"] == 1
    alt = [x for x in r["blocos"] if x["tipo"] == "alterada"]
    assert alt and ["-", "alta."] in alt[0]["palavras"] and ["+", "elevada."] in alt[0]["palavras"]
    assert any(x["tipo"] == "nova" and "externo" in x["texto"] for x in r["blocos"]) or any(x["tipo"] == "alterada" for x in r["blocos"][2:])
    assert 0 < r["semelhanca"] < 1
    assert pm.comparar(a, a)["semelhanca"] == 1


def test_texto_limpo_tira_html():
    assert monetario.texto_limpo("<p>Selic&nbsp;em <b>10%</b></p><p>Fim</p>").split() == ["Selic", "em", "10%", "Fim"]


def test_var12_nao_inventa_mes():
    s = pd.Series([100.0] * 12 + [110.0], index=pd.date_range("2020-01-01", periods=13, freq="MS").strftime("%Y-%m-%d"))
    v = pm.var12(s)
    assert list(v.index) == ["2021-01-01"] and v.iloc[0] == pytest.approx(10.0)
    # buraco no ano anterior: o mês fica de fora, não vira zero
    s2 = s.drop("2020-01-01")
    assert pm.var12(s2).empty


def test_meta_ano_usa_fonte_unica():
    assert pm.meta_ano(2026) == META_INFLACAO[2026]
    assert pm.meta_ano(1990) == (None, None)


def test_config_transmissao_consistente():
    ids = {n["id"] for n in CONF["transmissao"]["nos"]}
    for l in CONF["transmissao"]["ligacoes"]:
        assert l["de"] in ids and l["para"] in ids and l["sinal"] in ("+", "−") and l["condicao"]
    assert len(CONF["entenda"]) == 10 and all(len(t["texto"]) > 80 for t in CONF["entenda"])
    assert "metas_inflacao" not in CONF   # metas vêm só de macro_painel.META_INFLACAO


def test_expectativas_revisoes_e_desancoragem(tmp_path):
    (tmp_path / "macro").mkdir()
    linhas = []
    for k, dd in enumerate(pd.date_range("2026-01-02", "2026-12-11", freq="W-FRI").strftime("%Y-%m-%d")):
        for ano, base in ((2026, 4.0), (2027, 3.5), (2028, 3.2), (2029, 3.0)):
            linhas.append({"data": dd, "indicador": "IPCA", "ano": ano, "mediana": base + 0.01 * k, "media": base, "desvio": 0.2,
                           "minimo": base - 1, "maximo": base + 1, "respondentes": 100})
    pd.DataFrame(linhas).to_csv(tmp_path / "macro" / "focus_estatisticas.csv", index=False)
    pd.DataFrame({"data": ["2026-12-11"], "indicador": ["IPCA"], "mediana": [4.2]}).to_csv(tmp_path / "macro" / "focus_inflacao_12m.csv", index=False)
    e = pm.expectativas(tmp_path, CONF)
    lin = {(r["indicador"], r["ano"]): r for r in e["tabela"]}
    r = lin[("IPCA", 2027)]
    assert r["rev_1s"] == pytest.approx(0.01) and r["rev_4s"] == pytest.approx(0.04) and r["rev_13s"] == pytest.approx(0.13)
    assert r["meta"] == META_INFLACAO[2027][0] and r["desvio_meta"] == pytest.approx(r["mediana"] - META_INFLACAO[2027][0], abs=1e-3)
    ult = e["desancoragem"]["1"][-1]
    assert ult[1] == 2027 and ult[4] == pytest.approx(ult[2] - ult[3], abs=1e-3)


# ---------------------------------------------------------------- integração com os dados coletados
DADOS = RAIZ / "dados"
TEM = (DADOS / "macro" / "focus_estatisticas.csv").exists() and (DADOS / "macro" / "copom_textos.json").exists()


@pytest.fixture(scope="module")
def saida():
    if not TEM:
        pytest.skip("dados da política monetária ainda não coletados")
    return pm.montar()


def test_integracao_selic_efetiva_perto_da_meta(saida):
    u = saida["indicadores"]["ultimos"]
    assert abs(u["selic_efetiva"]["valor"] - u["selic_meta"]["valor"]) < 0.5
    assert abs(u["cdi"]["valor"] - u["selic_efetiva"]["valor"]) < 0.2


def test_integracao_decisoes_e_ciclos(saida):
    h = saida["copom"]["historico"]
    assert h[0]["data"] < "2001-01-01" and len(h) > 200
    datas = [x["data"] for x in h]
    assert datas == sorted(datas)
    for c in saida["copom"]["ciclos"]:
        assert (c["total_bps"] > 0) == (c["direcao"] == "alta")


def test_integracao_surpresa_fechada(saida):
    rc = [r for r in saida["copom"]["reacao"] if r.get("surpresa_bps") is not None]
    assert len(rc) > 40
    for r in rc:
        assert r["surpresa_bps"] == pytest.approx(r["decisao_bps"] - r["precificado_bps"], abs=0.11)
    # a curva acerta a maioria das decisões com folga de 15 bps
    assert sum(abs(r["surpresa_bps"]) < 15 for r in rc) / len(rc) > 0.7


def test_integracao_expectativas(saida):
    e = saida["expectativas"]
    assert {r["indicador"] for r in e["tabela"]} >= {"IPCA", "Selic", "PIB Total", "Câmbio"}
    for r in e["tabela"]:
        assert r["minimo"] <= r["mediana"] <= r["maximo"] and r["respondentes"] > 0


def test_integracao_comunicados_comparados(saida):
    cm = saida["copom"]["comunicados"]
    assert cm and all(c["comparacao"]["blocos"] for c in cm if "comparacao" in c)
