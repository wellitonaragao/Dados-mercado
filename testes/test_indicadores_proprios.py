"""Etapa 10: indicadores próprios. Os métodos (padronização, composição, sensibilidade, PCA, validação fora da amostra,
regimes e registro das versões) são testados com dados sintéticos; a configuração é conferida contra o código."""
import json
import sys

import numpy as np
import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import indicadores_proprios as ip  # noqa: E402

CFG = json.loads((RAIZ / "config" / "indicadores_proprios.json").read_text(encoding="utf-8"))
IDX = pd.period_range("2000-01", periods=240, freq="M")


def _ruido(n=240, semente=1):
    return pd.Series(np.random.default_rng(semente).normal(size=n).cumsum(), index=IDX[:n])


# --------------------------------------------------------------------- padronização sem olhar o futuro
def test_z_expandido_nao_usa_o_futuro():
    x = _ruido()
    z_curto = ip.z_expandido(x.iloc[:150], 36)
    z_longo = ip.z_expandido(x, 36)
    pd.testing.assert_series_equal(z_curto, z_longo.iloc[:150])
    assert z_longo.iloc[:35].isna().all() and z_longo.iloc[35:].notna().all()


def test_z_expandido_serie_constante_fica_vazia():
    z = ip.z_expandido(pd.Series(5.0, index=IDX[:60]), 36)
    assert z.isna().all()


# --------------------------------------------------------------------- composição
def test_composto_renormaliza_e_respeita_minimo():
    Z = pd.DataFrame({"a": [1.0, 1.0, np.nan], "b": [3.0, np.nan, np.nan], "c": [np.nan, np.nan, 2.0]}, index=IDX[:3])
    idx, n = ip.composto(Z, {"a": 1, "b": 1, "c": 2}, minimo=1)
    assert idx.iloc[0] == pytest.approx(2.0)      # (1 + 3) / 2
    assert idx.iloc[1] == pytest.approx(1.0)      # só "a"
    assert idx.iloc[2] == pytest.approx(2.0)      # só "c"
    idx2, _ = ip.composto(Z, {"a": 1, "b": 1, "c": 1}, minimo=2)
    assert idx2.isna().tolist() == [False, True, True]  # falta de dado vira vazio, nunca zero
    assert n.tolist() == [2, 1, 1]


def test_contribuicoes_somam_o_indice():
    rng = np.random.default_rng(3)
    Z = pd.DataFrame(rng.normal(size=(50, 4)), columns=list("abcd"), index=IDX[:50])
    Z.iloc[5, 2] = np.nan
    pesos = {"a": 1, "b": 2, "c": 1, "d": 0.5}
    idx, _ = ip.composto(Z, pesos, minimo=1)
    soma = ip.contribuicoes(Z, pesos).sum(axis=1, min_count=1)
    np.testing.assert_allclose(soma.to_numpy(), idx.to_numpy(), atol=1e-12)


def test_sensibilidade_faixa_contem_o_indice_de_pesos_iguais_quando_componentes_concordam():
    base = np.linspace(-2, 2, 60)
    rng = np.random.default_rng(4)
    Z = pd.DataFrame({c: base + rng.normal(scale=0.1, size=60) for c in "abcd"}, index=IDX[:60])
    s = ip.sensibilidade(Z, minimo=3, n=500)
    igual, _ = ip.composto(Z, dict.fromkeys("abcd", 1), 3)
    assert (s["p10"] <= igual.to_numpy() + 1e-9).all() and (s["p90"] >= igual.to_numpy() - 1e-9).all()
    assert s["mesmo_sinal_pct"] == pytest.approx(100.0)


# --------------------------------------------------------------------- PCA
def test_pca_alinha_sinal_e_soma_cargas():
    rng = np.random.default_rng(5)
    f = rng.normal(size=120)
    Z = pd.DataFrame({c: f + rng.normal(scale=0.3, size=120) for c in "abc"}, index=IDX[:120])
    serie, hist, resumo = ip.pca_expandido(Z, minimo=60)
    assert serie.iloc[:59].isna().all() and serie.iloc[59:].notna().all()
    cargas = list(resumo["cargas"].values())
    assert sum(cargas) == pytest.approx(1.0, abs=1e-2) and min(cargas) > 0
    assert np.corrcoef(serie.dropna(), Z.mean(axis=1).iloc[59:])[0, 1] > 0.95
    assert hist and resumo["explicada"] > 80


# --------------------------------------------------------------------- validação fora da amostra
def test_oos_preditor_informativo_reduz_erro():
    rng = np.random.default_rng(6)
    x = pd.Series(rng.normal(size=240), index=IDX)
    y = (0.8 * x.shift(6) + rng.normal(scale=0.3, size=240)).astype(float)
    base = pd.DataFrame({"y_def": y.shift(2)})
    r = ip.oos(y, base, x, h=6, minimo=60)
    assert r["n"] > 100 and r["razao"] < 0.8 and r["clark_west_t"] > 2


def test_oos_preditor_ruido_nao_melhora():
    rng = np.random.default_rng(7)
    y = pd.Series(rng.normal(size=240), index=IDX)
    ruido = pd.Series(rng.normal(size=240), index=IDX)
    r = ip.oos(y, pd.DataFrame({"y_def": y.shift(2)}), ruido, h=6, minimo=60)
    assert r["razao"] >= 0.98


def test_oos_amostra_curta_devolve_vazio():
    y = _ruido(70)
    assert ip.oos(y, pd.DataFrame({"y_def": y.shift(2)}), y, h=6, minimo=60) == {}


def test_oos_so_usa_alvos_ja_conhecidos():
    """Mudar o alvo depois de t não pode mudar a primeira previsão feita em t."""
    rng = np.random.default_rng(8)
    x = pd.Series(rng.normal(size=240), index=IDX)
    y = pd.Series(rng.normal(size=240), index=IDX)
    base = pd.DataFrame({"c": pd.Series(0.0, index=IDX)})
    r1 = ip.oos(y, base, x, h=6, minimo=60)
    y2 = y.copy()
    y2.iloc[66 + 6 + 1:] += 100  # alvos que só seriam conhecidos depois da primeira previsão
    r2 = ip.oos(y2, base, x, h=6, minimo=60)
    assert r1["desde"] == r2["desde"]


# --------------------------------------------------------------------- regimes
def test_regime_quadrantes_e_persistencia():
    n = 40
    idx = IDX[:n]
    cli = pd.Series(np.r_[np.linspace(100, 110, 20), np.linspace(110, 100, 20)], index=idx)
    inf = pd.Series(np.r_[np.linspace(5, 3, 20), np.linspace(3, 6, 20)], index=idx)
    d = ip._regime_pais(cli, inf, 0.1, 0.1, persistencia=2)
    assert set(d.bruto) <= set(ip.NOMES_REG.values())
    assert d.regime.iloc[5] == "Recuperação" and d.regime.iloc[-1] == "Estagflação"
    primeira = d.index[d.bruto == "Estagflação"][0]
    assert d.regime.loc[primeira] == "Recuperação"  # um mês só não troca o regime


def test_regime_pico_isolado_nao_troca():
    idx = IDX[:30]
    cli = pd.Series(np.linspace(100, 115, 30), index=idx)
    inf_v = np.linspace(6, 3, 30)
    inf_v[20] = 9  # choque de um mês
    d = ip._regime_pais(cli, pd.Series(inf_v, index=idx), 0.1, 0.1, persistencia=6)
    assert (d.bruto != "Recuperação").any()  # o choque mexe na classificação bruta por alguns meses...
    assert (d.regime == "Recuperação").all()  # ...mas não dura o bastante para trocar o regime


# --------------------------------------------------------------------- registro das versões publicadas
def _res(v):
    s = {"d": ["2026-09-01", "2026-10-01", "2026-11-01"], "v": v}
    return {"icf": {"versao": "1.0", "indice": s}, "fiscal": {"versao": "1.0", "indice": s},
            "surpresas": {"versao": "1.0", "categorias": {"inflacao": {"indice": s}}}}


def test_registrar_so_acrescenta_mudancas(tmp_path):
    arq = tmp_path / "publicados.csv"
    assert ip.registrar(_res([0.1, 0.2, 0.3]), arq, hoje="2026-12-01") == 9
    assert ip.registrar(_res([0.1, 0.2, 0.3]), arq, hoje="2026-12-02") == 0
    assert ip.registrar(_res([0.1, 0.2, 0.35]), arq, hoje="2026-12-03") == 3
    d = pd.read_csv(arq, dtype=str)
    assert len(d) == 12 and set(d.data_calculo) == {"2026-12-01", "2026-12-03"}
    h = ip.historico_publicado(arq)
    assert h["linhas"] == 12 and h["revisoes"] == 3


# --------------------------------------------------------------------- configuração
@pytest.mark.parametrize("chave", ["icf", "fiscal", "surpresas", "regimes", "aversao", "pressao"])
def test_config_de_cada_indicador(chave):
    c = CFG["indicadores"][chave]
    for campo in ("nome", "versao", "leitura"):
        assert c.get(campo), f"{chave}: falta {campo}"
    for comp in c.get("componentes", []):
        assert {"chave", "nome", "fonte", "unidade", "peso"} <= set(comp), comp
        assert comp["peso"] >= 0
    e = CFG["entenda"][chave]
    for campo in ("problema", "variaveis", "transformacoes", "pesos", "interpretacao", "quando_falha", "aplicacao"):
        assert isinstance(e.get(campo), str) and len(e[campo]) > 30, f"{chave}: entenda.{campo}"


def test_componentes_da_config_batem_com_o_codigo():
    assert {c["chave"] for c in CFG["indicadores"]["icf"]["componentes"]} == set(ip.componentes_icf().columns)
    assert {c["chave"] for c in CFG["indicadores"]["fiscal"]["componentes"]} == set(ip.componentes_fiscal().columns)
    assert {c["chave"] for c in CFG["indicadores"]["pressao"]["componentes"]} == set(ip.componentes_pressao().columns)


def test_config_referencias_conceitos_e_nao_implementados():
    assert isinstance(CFG["referencias"], list) and len(CFG["referencias"]) >= 8
    conceitos = {c["id"]: c for c in CFG["conceitos"]}
    for conceito in ("zscore", "percentil", "normalizacao", "correlacao", "pca", "foradaamostra"):
        assert len(conceitos[conceito]["texto"]) > 40 and conceitos[conceito]["titulo"]
    for n in CFG["nao_implementados"]:
        assert n.get("nome") and len(n.get("motivo", "")) > 30
    assert CFG["historico_versoes"] and CFG["historico_versoes"][0]["versao"]


# --------------------------------------------------------------------- montagem com os dados do repositório
@pytest.fixture(scope="module")
def montado():
    return ip.montar()


def test_montar_tem_todos_os_blocos(montado):
    for k in ("icf", "fiscal", "surpresas", "regimes", "aversao", "pressao", "publicados", "cfg", "gerado_com", "falhas"):
        assert k in montado
    assert not montado["falhas"], montado["falhas"]


def test_indices_sem_zeros_inventados(montado):
    for k in ("icf", "fiscal", "pressao", "aversao"):
        v = [x for x in montado[k]["indice"]["v"] if x is not None]
        assert len(v) > 100
        assert sum(1 for x in v if x == 0) / len(v) < 0.01, k
        assert all(abs(x) < 15 for x in v), k


def test_validacao_registrada(montado):
    for k in ("icf", "fiscal", "pressao"):
        o = montado[k]["validacao"]["pesos_iguais"]
        assert o["n"] >= 24 and o["rmse_referencia"] > 0 and o["razao"] > 0, k


def test_variacao_em_3_meses_usa_os_mesmos_componentes():
    """O componente c subiria o índice de 3 meses antes e ainda não saiu no último mês: só a e b entram na comparação."""
    m = pd.period_range("2026-09", periods=4, freq="M")
    Z = pd.DataFrame({"a": [1.0, 1, 1, 0.8], "b": [0.0, 0, 0, 0.0], "c": [-3.0, -3, -3, np.nan]}, index=m)
    pesos = {"a": 1, "b": 1, "c": 1}
    assert ip.variacao_comparavel(Z, pesos, 2) == pytest.approx(0.4 - 0.5)       # caiu; a conta simples dava 0,4 − (−0,67) = +1,07
    assert ip.variacao_comparavel(Z, pesos, 3) is None                           # sem o mínimo de componentes em comum não há variação
    assert ip.variacao_comparavel(Z.iloc[:3], pesos, 2) is None                  # sem o mês de 3 meses antes também não


def test_aversao_nao_tem_data_no_futuro():
    """29/12/2026: a semana em curso saía com a data da sexta seguinte (01/01/2027), antes de o dia existir."""
    fred = pd.read_csv(ip.DADOS / "externo_fred.csv" if (ip.DADOS / "externo_fred.csv").exists() else ip.DADOS / "macro" / "externo_fred.csv", usecols=["data"], dtype=str)
    ibov = ip.ibov_diario().index.max().strftime("%Y-%m-%d")
    ptax = ip.sgs(1).index.max().strftime("%Y-%m-%d")
    r = ip.aversao_risco()
    assert r["ultimo"]["data"] <= max(fred.data.max(), ibov, ptax)
