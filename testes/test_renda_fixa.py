"""Curva e ferramentas de renda fixa (scripts/renda_fixa.py, etapa 03).

Os testes conferem os cálculos com contas feitas à mão ou com dados sintéticos de resposta conhecida,
sem depender do próprio código que está sendo testado para gerar a resposta esperada."""
import json
import math
import sys

import numpy as np
import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import macro_painel  # noqa: E402
import renda_fixa as rf  # noqa: E402

D = "2026-12-11"


# ------------------------------------------------------------------ matemática financeira básica
def test_pu_di1_conta_a_mao():
    assert rf.pu_di1(14.0, 504) == pytest.approx(100000 / 1.14 ** 2, rel=1e-12)
    assert rf.pu_di1(10.0, 252) == pytest.approx(90909.0909, abs=1e-3)


def test_termo_conta_a_mao():
    # 1 ano a 13,70% e 2 anos a 13,74%: termo = 1,1374² / 1,1370 − 1
    assert float(rf.termo(13.70, 252, 13.74, 504)) == pytest.approx((1.1374 ** 2 / 1.1370 - 1) * 100, abs=1e-9)
    # curva plana: termo igual ao spot
    assert float(rf.termo(12.0, 300, 12.0, 900)) == pytest.approx(12.0, abs=1e-9)


def test_desconto_e_fator_inversos():
    assert float(rf.desconto(13.0, 756) * rf.fator(13.0, 756)) == pytest.approx(1.0)


def test_dv01_bate_com_diferenca_finita():
    for taxa, du_ in [(13.0, 252), (14.2, 1260), (14.5, 2520)]:
        numerico = rf.pu_di1(taxa, du_) - rf.pu_di1(taxa + 0.01, du_)
        assert float(rf.dv01_zero(taxa, du_)) == pytest.approx(float(numerico), rel=0.01)


# ------------------------------------------------------------------ Nelson-Siegel e Svensson
def test_ns_recupera_parametros_conhecidos():
    t = np.array([0.1, 0.25, 0.5, 1, 2, 3, 5, 7, 10])
    y = rf.ns(t, 14.0, -1.0, 1.5, 1.0)   # tau = 1,0 está na grade
    p = rf.ajustar_ns(t, y)
    assert p["tau"] == pytest.approx(1.0, abs=1e-4)
    for k, v in {"b0": 14.0, "b1": -1.0, "b2": 1.5}.items():
        assert p[k] == pytest.approx(v, abs=1e-6)
    assert p["rmse_bps"] < 1e-6


def test_nss_ajusta_curva_svensson_sem_erro():
    t = np.array([0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 7, 10])
    tau1, tau2 = float(rf.GRADE_TAU[3]), float(rf.GRADE_TAU[10])
    y = rf.nss(t, 13.0, 0.8, -1.2, 2.5, tau1, tau2)
    p = rf.ajustar_nss(t, y)
    assert p["rmse_bps"] < 0.01
    assert np.allclose(rf.avaliar_nss(p, t), y, atol=1e-4)


def test_nss_poucos_pontos_nao_ajusta():
    assert rf.ajustar_nss(np.array([1, 2, 3]), np.array([10, 11, 12])) is None
    assert rf.ajustar_ns(np.array([1, 2, 3]), np.array([10, 11, 12])) is None


# ------------------------------------------------------------------ interpolação flat-forward
def test_spot_flat_forward_entre_dois_contratos():
    g = pd.DataFrame({"du": [252, 504], "taxa_ajuste": [12.0, 13.0]})
    # no meio, o log do fator é a média dos logs: lf(378) = [ln(1,12) + 2·ln(1,13)]/2
    lf = (math.log(1.12) + 2 * math.log(1.13)) / 2
    esperado = (math.exp(lf * 252 / 378) - 1) * 100
    assert float(rf.spot_em(g, [378])[0]) == pytest.approx(esperado, abs=1e-6)
    # nos próprios vencimentos, devolve a taxa observada; além do último, sem extrapolar
    assert np.allclose(rf.spot_em(g, [252, 504]), [12.0, 13.0], atol=1e-9)
    assert math.isnan(rf.spot_em(g, [600])[0])


# ------------------------------------------------------------------ movimentos
@pytest.mark.parametrize("curto,longo,regime", [
    (-30, -5, "bull steepening"), (5, 30, "bear steepening"), (-5, -30, "bull flattening"), (30, 5, "bear flattening"),
    (-36, 12, "torção: inclinou"), (30, -10, "torção: achatou"), (-20, -18, "queda paralela"), (12, 14, "alta paralela"), (1, -2, "estável")])
def test_classificar_regimes(curto, longo, regime):
    assert rf.classificar(curto, longo, 5)[0] == regime


def test_classificar_sem_dados():
    assert rf.classificar(None, 3, 5)[0] == "sem dados"
    assert rf.classificar(float("nan"), 3, 5)[0] == "sem dados"


def test_percentil_e_zscore():
    idx = pd.date_range("2020-01-01", periods=100, freq="W").strftime("%Y-%m-%d")
    s = pd.Series(np.arange(100, dtype=float), index=idx)
    assert rf.percentil(s, 50.0) == pytest.approx(50.0, abs=1)
    assert rf.zscore(s, float(s.mean())) == pytest.approx(0.0, abs=1e-9)


# ------------------------------------------------------------------ Selic implícita
def _curva_sintetica(path_cdi, reunioes, d):
    """Contratos mensais cujas taxas vêm de um CDI constante entre vigências (resposta conhecida)."""
    vig = [rf.proximo_du(r) for r in reunioes]
    bordas = [d, *vig]
    vencs = [str(macro_painel.primeiro_du(a, m)) for a in (2027, 2028) for m in range(1, 13)]
    limite = (pd.Timestamp(reunioes[-1]) + pd.DateOffset(days=62)).strftime("%Y-%m-%d")
    vencs = [v for v in vencs if v <= limite]
    linhas = []
    for v in vencs:
        lf = 0.0
        for j, ini in enumerate(bordas):
            fim = min(bordas[j + 1] if j + 1 < len(bordas) else v, v)
            if fim > ini:
                lf += int(macro_painel.du(ini, fim)) * math.log(1 + path_cdi[j] / 100) / 252
        n = int(macro_painel.du(d, v))
        linhas.append({"contrato": f"DI1{v}", "vencimento": v, "du": n, "taxa_ajuste": (math.exp(lf * 252 / n) - 1) * 100, "contratos_abertos": 1e6})
    return pd.DataFrame(linhas)


def test_selic_implicita_recupera_trajetoria_conhecida():
    cal = json.loads((RAIZ / "config" / "copom_calendario.json").read_text(encoding="utf-8"))
    reunioes = sorted(cal["reunioes"] if "reunioes" in cal else [r["data"] if isinstance(r, dict) else r for r in cal.get("datas", [])])
    reunioes = [r for r in reunioes if r > D][:8]
    assert len(reunioes) == 8
    cdi0 = 13.65
    caminho = [cdi0, 13.40, 13.15, 12.90, 12.65, 12.40, 12.40, 12.15, 12.15]  # hoje + 8 reuniões
    g = _curva_sintetica(caminho, reunioes, D)
    r = rf.selic_implicita_dia(g, D, reunioes, cdi0, 0.10, suav=0.0)
    assert r["erro_max_bps"] < 0.5
    for linha, esperado in zip(r["reunioes"], caminho[1:]):
        assert linha["cdi"] == pytest.approx(esperado, abs=0.02), linha["reuniao"]
        assert linha["selic"] == pytest.approx(esperado + 0.10, abs=0.02)
    assert r["reunioes"][0]["var_bps"] == pytest.approx(-25, abs=2)


def test_selic_implicita_suavizada_fica_perto_e_menos_ruidosa():
    cal = json.loads((RAIZ / "config" / "copom_calendario.json").read_text(encoding="utf-8"))
    reunioes = [r for r in sorted(cal["reunioes"] if "reunioes" in cal else []) if r > D][:8]
    caminho = [13.65] + [13.65] * 8
    g = _curva_sintetica(caminho, reunioes, D)
    rng = np.random.default_rng(3)
    g["taxa_ajuste"] += rng.normal(0, 0.03, len(g))   # ruído de 3 bps
    bruta = rf.selic_implicita_dia(g, D, reunioes, 13.65, 0.10, suav=0.0)
    suave = rf.selic_implicita_dia(g, D, reunioes, 13.65, 0.10, suav=10.0)
    salto = lambda r: np.abs([x["var_bps"] for x in r["reunioes"]]).sum()  # noqa: E731
    assert salto(suave) < salto(bruta)
    assert suave["erro_max_bps"] < 10


def test_calendario_copom_2027_tem_oito_reunioes_em_dia_util():
    cal = json.loads((RAIZ / "config" / "copom_calendario.json").read_text(encoding="utf-8"))
    datas = [r for r in (cal["reunioes"] if "reunioes" in cal else []) if r.startswith("2027")]
    assert len(datas) == 8
    for r in datas:
        assert int(macro_painel.du(r, rf.proximo_du(r))) == 1   # vigência no dia útil seguinte
    assert cal.get("fonte") and cal.get("conferido_em")


# ------------------------------------------------------------------ NTN-B e curva real
def test_duration_igual_a_do_modulo_macro():
    t, cf = rf.fluxos_ntnb(D, "2035-05-15")
    mac, dmod, conv = rf.duration_mod(7.5, t, cf)
    assert mac == pytest.approx(macro_painel.duration_ntnb(D, "2035-05-15", 7.5), abs=1e-9)
    assert dmod == pytest.approx(mac / 1.075, abs=1e-12)
    assert conv > mac ** 2 / 2


def test_tir_inverte_cotacao():
    t, cf = rf.fluxos_ntnb(D, "2045-05-15")
    p = rf.cotacao(7.2465, t, cf)
    assert rf.tir(p, t, cf) == pytest.approx(7.2465, abs=1e-8)


def test_fluxos_ntnb_cupom_semestral():
    t, cf = rf.fluxos_ntnb(D, "2028-08-15")
    assert len(t) == 4 and cf[0] == pytest.approx(1.06 ** 0.5 - 1) and cf[-1] == pytest.approx(1.06 ** 0.5)
    assert np.all(np.diff(t) > 0)


def test_curva_real_recupera_zero_cupom_sintetica():
    verdade = dict(b0=7.0, b1=-1.5, b2=1.0, b3=-0.8, tau1=1.2, tau2=6.0)
    bonds = []
    for v in ["2027-05-15", "2028-08-15", "2029-05-15", "2030-08-15", "2032-08-15", "2035-05-15", "2040-08-15", "2045-05-15", "2050-08-15", "2055-05-15"]:
        t, cf = rf.fluxos_ntnb(D, v)
        z = rf.nss(t / 252, **verdade)
        preco = float((cf / (1 + z / 100) ** (t / 252)).sum())
        taxa = rf.tir(preco, t, cf)
        mac, dmod, conv = rf.duration_mod(taxa, t, cf)
        bonds.append({"vencimento": v, "taxa": taxa, "t": t, "cf": cf, "preco": preco, "du": int(t[-1]), "mac": mac, "dmod": dmod, "conv": conv})
    p = rf.ajustar_real(bonds)
    assert p["rmse_bps"] < 0.5
    for anos in (2, 5, 10, 20):
        assert float(rf.nss(anos, p["b0"], p["b1"], p["b2"], p["b3"], p["tau1"], p["tau2"])) == pytest.approx(float(rf.nss(anos, **verdade)), abs=0.03)


# ------------------------------------------------------------------ Focus no mesmo prazo
def test_inflacao_focus_pro_rata(tmp_path):
    (tmp_path / "macro").mkdir()
    pd.DataFrame({"data": ["2026-12-04"], "indicador": ["IPCA"], "suavizada": ["S"], "mediana": [5.0]}).to_csv(tmp_path / "macro" / "focus_inflacao_12m.csv", index=False)
    pd.DataFrame({"data": ["2026-12-04"] * 3, "indicador": ["IPCA"] * 3, "ano": ["2027", "2028", "2029"], "mediana": [4.5, 4.0, 3.5]}).to_csv(tmp_path / "macro" / "focus_anuais.csv", index=False)
    f = rf.inflacao_focus(tmp_path, "2026-12-31", anos_horiz=(1, 2, 5))
    assert f["por_ano"][1] == pytest.approx(5.0, abs=1e-3)
    # 2 anos: 12 meses a 5% e depois o ano de 2028 inteiro a 4% (começa em 31/12/2027: um dia de 2027 a 4,5%, 365 dias do ano bissexto de 2028 a 4%)
    esperado2 = (math.sqrt(1.05 * (1.045 ** (1 / 365)) * (1.04 ** (365 / 366))) - 1) * 100
    assert f["por_ano"][2] == pytest.approx(esperado2, abs=0.01)
    # depois do último ano do Focus, repete a mediana do último ano
    assert f["ultimo_ano"] == 2029 and f["por_ano"][5] < f["por_ano"][2]


# ------------------------------------------------------------------ dados reais (integração, rápida)
@pytest.fixture(scope="module")
def ajustes():
    if not (RAIZ / "dados" / "b3" / "ajustes.csv").exists():
        pytest.skip("sem dados/b3/ajustes.csv")
    return rf.ler_ajustes()


def test_curva_nominal_real(ajustes):
    conf = json.loads(rf.CONF.read_text(encoding="utf-8"))
    V = rf.vertices_historicos(ajustes[ajustes.data >= "2025-01-01"])
    c = rf.curva_nominal(ajustes, V, conf)
    assert len(c["contratos"]) >= 20
    assert c["nss"]["rmse_bps"] < 15
    assert all(c2["baixa_liquidez"] in (True, False) for c2 in c["contratos"])
    sp = [v["spot"] for v in c["vertices"]]
    assert all(5 < x < 30 for x in sp)
    for v in c["vertices"]:
        assert v["desconto"] == pytest.approx(1 / (1 + v["spot"] / 100) ** (v["du"] / 252), rel=1e-4)


def test_selic_implicita_real_sem_buracos(ajustes):
    conf = json.loads(rf.CONF.read_text(encoding="utf-8"))
    s = rf.selic_implicita(ajustes, conf=conf)
    assert s["reunioes"] and s["erro_max_bps"] < 5
    assert all(x["selic"] is not None and 5 < x["selic"] < 30 for x in s["reunioes"])
    assert s["suavizacao"] == conf["regras"]["suavizacao_selic"]


def test_curva_real_recente(ajustes):
    r = rf.curva_real(ajustes, desde="2026-11-01")
    if not r:
        pytest.skip("sem NTN-B recentes")
    assert r["parametros"]["rmse_bps"] < 20
    for v in r["vertices"]:
        if v.get("implicita") is not None:
            assert v["implicita"] == pytest.approx(((1 + v["nominal"] / 100) / (1 + v["real"] / 100) - 1) * 100, abs=0.01)


def test_curvas_guardadas_dao_o_mesmo_resultado_e_se_refazem_quando_a_taxa_muda(ajustes, tmp_path):
    t = pd.read_csv(rf.DADOS / "anbima" / "titulos_publicos.csv", dtype={"data": str})
    t = t[t.data >= sorted(t.data.unique())[-8]]
    (tmp_path / "anbima").mkdir()
    (tmp_path / "b3").symlink_to(rf.DADOS / "b3")
    arq = tmp_path / "anbima" / "titulos_publicos.csv"
    t.to_csv(arq, index=False)
    antes = rf.curva_real(ajustes, tmp_path)
    n = rf.guardar_curvas(tmp_path)
    assert n > 0 and rf.guardar_curvas(tmp_path) == 0
    assert json.loads(json.dumps([rf.curva_real(ajustes, tmp_path)], default=float)) == json.loads(json.dumps([antes], default=float))
    dia = max(rf.curvas_guardadas(tmp_path))
    t.loc[(t.data == dia) & (t.titulo == "NTN-B"), "tx_indicativa"] += 0.05
    t.to_csv(arq, index=False)
    assert rf.guardar_curvas(tmp_path) >= 1


def test_config_entenda_tem_dez_temas():
    conf = json.loads(rf.CONF.read_text(encoding="utf-8"))
    assert len(conf["entenda"]) == 10
    for t in conf["entenda"]:
        assert t["titulo"] and len(t["texto"]) > 80 and t.get("exemplo")
