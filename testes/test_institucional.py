"""Institucional (etapa 13): benchmarks, NTN-B contra a meta atuarial, taxa parâmetro da Previc, cenários, normas e
segurança dos dados públicos. As contas são conferidas com casos feitos à mão; nada aqui acessa a internet."""
import json
import math
import re
import sys
from pathlib import Path

import pandas as pd
import pytest

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import institucional as I  # noqa: E402

REG = I.regulatorio()
CONF = I.cfg()
VISOES_INS = ("institucional", "metaatuarial", "cenariosins", "regulatorio", "fundamentos")


# ------------------------------------------------------------------ séries mensais
def test_fim_de_mes_tira_mes_incompleto():
    s = pd.Series([1.0, 2.0, 3.0, 4.0], index=["2026-01-10", "2026-01-30", "2026-02-27", "2026-03-12"])
    m = I.fim_de_mes(s)
    assert list(m.index) == ["2026-01", "2026-02"] and list(m) == [2.0, 3.0]
    assert list(I.fim_de_mes(s, completo=False).index) == ["2026-01", "2026-02", "2026-03"]
    s2 = pd.Series([1.0, 5.0], index=["2026-01-30", "2026-02-26"])
    assert list(I.fim_de_mes(s2).index) == ["2026-01", "2026-02"]


def test_indice_de_taxa_diaria():
    r = pd.Series([1.0, 1.0], index=["2026-01-02", "2026-01-05"])
    assert I.indice_de_taxa_diaria(r).iloc[-1] == pytest.approx(100 * 1.01 ** 2)
    r2 = pd.Series([10.0] * 252, index=[f"d{i:03d}" for i in range(252)])
    assert I.indice_de_taxa_diaria(r2, base=252).iloc[-1] == pytest.approx(110.0)


def test_retorno_total_reinveste_dividendo():
    p = pd.Series([10.0, 10.0, 11.0], index=["2026-01-02", "2026-01-03", "2026-01-04"])
    d = pd.Series([0.5], index=["2026-01-03"])
    t = I.retorno_total(p, d)
    assert t.iloc[1] == pytest.approx(105.0)
    assert t.iloc[2] == pytest.approx(105.0 * 1.1)


# ------------------------------------------------------------------ métricas
def test_metricas_contra_conta_a_mao():
    pts = [["m0", 100.0], ["m1", 110.0], ["m2", 99.0], ["m3", 121.0]]
    cdi = [["m0", 100.0], ["m1", 101.0], ["m2", 102.01], ["m3", 103.0301]]
    ipca = [["m0", 100.0], ["m1", 100.5], ["m2", 101.0025], ["m3", 101.5075125]]
    x = I.metricas(pts, cdi, ipca)
    r = [0.1, -0.1, 121 / 99 - 1]
    media = sum(r) / 3
    dp = math.sqrt(sum((a - media) ** 2 for a in r) / 2)
    assert x["total"] == pytest.approx(0.21)
    assert x["anual"] == pytest.approx(1.21 ** 4 - 1)
    assert x["vol"] == pytest.approx(dp * math.sqrt(12))
    assert x["drawdown"] == pytest.approx(99 / 110 - 1)
    assert x["cdi_anual"] == pytest.approx(1.01 ** 12 - 1)
    assert x["sharpe"] == pytest.approx((x["anual"] - x["cdi_anual"]) / x["vol"])
    assert x["real_anual"] == pytest.approx((1 + x["anual"]) / 1.005 ** 12 - 1)
    assert I.metricas([["a", 1.0], ["b", 2.0]]) == {}


def _bench_sintetico():
    meses = [str(p) for p in pd.period_range("2008-01", "2026-11", freq="M")]
    longa = [[m, 100 * 1.01 ** i] for i, m in enumerate(meses)]
    curta = [[m, 100 * 1.005 ** i] for i, m in enumerate(meses[-30:])]
    usd = [[m, 100 * (1.02 if i % 2 else 0.99) ** i] for i, m in enumerate(meses)]
    s = [{"id": "cdi", "moeda": "R$", "fim": meses[-1], "pts": longa},
         {"id": "curta", "moeda": "R$", "fim": meses[-1], "pts": curta},
         {"id": "usd", "moeda": "US$", "fim": meses[-1], "pts": usd},
         {"id": "vazia", "moeda": "R$", "fim": None, "pts": []}]
    ipca = [[m, 100 * 1.004 ** i] for i, m in enumerate(meses)]
    return {"series": s, "ipca": ipca}


def test_janelas_nao_completa_serie_curta():
    j = I.janelas(_bench_sintetico())
    assert j["fim"] == "2026-11"
    por = {x["id"]: x for x in j["lista"]}
    assert por["12"]["metricas"]["curta"] is not None
    assert por["36"]["metricas"]["curta"] is None and por["60"]["metricas"]["curta"] is None
    assert por["2009"]["inicio"] == "2009-01"
    assert por["12"]["metricas"]["cdi"]["total"] == pytest.approx((1.01 ** 12 - 1) * 100, abs=1e-3)
    assert "vazia" not in por["12"]["metricas"]
    # série em dólar não é comparada com CDI nem IPCA em reais
    u = por["60"]["metricas"]["usd"]
    assert u is not None and "sharpe" not in u and "real_anual" not in u
    assert por["60"]["corr"]["ids"] == ["cdi", "usd"]


def test_janelas_e_risco_com_dados_reais():
    b = I.benchmarks()
    j = I.janelas(b)
    assert len(j["lista"]) == len(I.JANELAS)
    for jan in j["lista"]:
        for sid, m in jan["metricas"].items():
            if m:
                assert all(v is None or math.isfinite(v) for v in m.values()), (jan["id"], sid)
    rk = I.risco_classes(b, 60)
    assert set(rk["vol"]) == set(I.RISCO_CLASSE)
    assert all(v is None or 0 < v < 80 for v in rk["vol"].values())
    m = rk["corr"]["m"]
    assert all(abs(m[i][i] - 1) < 1e-6 for i in range(len(m)))
    assert any(s.get("oficial") is False for s in b["series"]), "Yahoo deve ficar marcado como fonte não oficial"


# ------------------------------------------------------------------ NTN-B
def test_ntnb_fluxos_e_retorno():
    fl = I.fluxos_ntnb("2026-12-15", "2035-05-15")
    assert fl[-1][0] == "2035-05-15" and fl[0][0] == "2027-05-15"
    c = 1.06 ** 0.5 - 1
    assert fl[0][2] == pytest.approx(c) and fl[-1][2] == pytest.approx(1 + c)
    assert all(fl[i][0] < fl[i + 1][0] for i in range(len(fl) - 1))
    assert I.retorno_ate_vencimento(fl, 7.5, 7.5) == pytest.approx(7.5, abs=1e-9)
    assert I.retorno_ate_vencimento(fl, 7.5, 5.0) < 7.5 < I.retorno_ate_vencimento(fl, 7.5, 9.0)
    mac, mod = I.duration_ntnb(fl, 7.5)
    assert mod == pytest.approx(mac / 1.075) and 0 < mac < fl[-1][1]
    p0, p1 = I.preco_ntnb(fl, 7.5), I.preco_ntnb(fl, 7.51)
    assert (p1 - p0) / p0 == pytest.approx(-mod * 0.0001, rel=0.01)


def test_duration_perto_da_anbima():
    h = I.ntnb_hoje()
    assert h["titulos"]
    for t in h["titulos"]:
        if t["duration_anbima"]:
            assert abs(t["duration"] - t["duration_anbima"]) < 0.1, t["vencimento"]


def test_percentil():
    h = [["a", 1.0], ["b", 2.0], ["c", 3.0], ["d", None]]
    assert I.percentil(h, 2.0) == pytest.approx(200 / 3)
    assert I.percentil([], 1.0) is None


# ------------------------------------------------------------------ taxa parâmetro e normas
def test_taxa_parametro():
    pts = REG["ettj"]["pontos"]
    assert I.taxa_parametro(0.3, pts)["ponto"] == pts[0][0]
    assert I.taxa_parametro(50, pts)["ponto"] == pts[-1][0]
    x = I.taxa_parametro(10.04, pts)
    assert x["duracao"] == 10.0 and x["ponto"] == 10.0


def test_ettj_segue_a_regra_da_cnpc_30():
    # a portaria publica os números com duas casas, calculados sobre o parâmetro antes do arredondamento: folga de 0,01
    for anos, par, inf, sup in REG["ettj"]["pontos"]:
        assert inf == pytest.approx(0.7 * par, abs=0.0101), anos
        assert sup == pytest.approx(par + 0.4, abs=0.0101), anos


def test_regulatorio_valido_e_limites_da_4994():
    assert I.validar_regulatorio(REG) == []
    seg = {s["segmento"]: s["limite"] for s in REG["limites"]["segmentos"]}
    assert seg == {"Renda fixa": 100, "Renda variável": 70, "Estruturado": 20, "Imobiliário": 20,
                   "Operações com participantes": 15, "Exterior": 10}
    assert [e["limite"] for e in REG["limites"]["emissor"]] == [100, 20, 10]
    ruim = json.loads(json.dumps(REG))
    ruim["ettj"]["pontos"][0][2] = 99
    assert I.validar_regulatorio(ruim)


# ------------------------------------------------------------------ cenários
BASE = {"classes": [{"curto": c, "retorno": r} for c, r in [("CDI", 13.0), ("Prefixados", 14.0), ("IMA-B 5", 12.0),
                     ("IMA-B 5+", 13.0), ("Crédito AAA", 14.0), ("Ações Brasil", 16.0), ("Treasury c/ hedge", 13.5),
                     ("Treasury s/ hedge", 3.0)]],
        "durations": {"IRF-M": 2.0, "IMA-B 5": 2.0, "IMA-B 5+": 9.0}, "datas": {"prazo_credito": 2.5}}


def test_cenario_sem_choque_igual_base():
    x = I.retornos_cenario(BASE, {})
    assert x == {c["curto"]: c["retorno"] for c in BASE["classes"]}


def test_regras_dos_cenarios():
    x = I.retornos_cenario(BASE, {"selic": 2, "ipca": 1, "nominal": 1, "real": 1, "spread": 0.5, "bolsa": -20, "cambio": 10})
    assert x["CDI"] == 14.0 and x["Treasury c/ hedge"] == 14.5
    assert x["Prefixados"] == pytest.approx(14 - 2 / 1.14, abs=0.01)
    assert x["IMA-B 5+"] == pytest.approx(13 + 1 - 9 / 1.13, abs=0.01)
    assert x["Crédito AAA"] == pytest.approx(14 + 1 - 2.5 * 0.5, abs=0.01)
    assert x["Ações Brasil"] == -4.0
    assert x["Treasury s/ hedge"] == pytest.approx((1.03 * 1.10 - 1) * 100, abs=0.01)


def test_cenarios_da_config():
    ids = {c["id"] for c in CONF["cenarios"]["choques"]}
    assert [c["id"] for c in CONF["cenarios"]["lista"]] == ["otimista", "pessimista", "estresse"]
    for c in CONF["cenarios"]["lista"]:
        assert set(c["v"]) <= ids, c["id"]
    assert len(CONF["educacao"]) == 11


# ------------------------------------------------------------------ segurança e site
def test_sem_dados_reais_de_plano_nem_segredos():
    for arq in ("config/institucional.json", "config/regulatorio.json", "scripts/institucional.py"):
        t = (RAIZ / arq).read_text(encoding="utf-8")
        assert not re.search(r"(api[_-]?key|secret|token|senha|password|sk-[A-Za-z0-9]{10,})", t, flags=re.I), arq
        assert "metas_atuariais" not in t, arq
    c = (RAIZ / "config/institucional.json").read_text(encoding="utf-8").lower()
    assert "hipotétic" in c


def test_visoes_no_site():
    m = (RAIZ / "scripts" / "painel_modelo.html").read_text(encoding="utf-8")
    for v in VISOES_INS:
        assert re.search(rf"\b{v}: \{{titulo:", m), v
        assert f'{v}: "institucional.html"' in m, v
        assert f'<option value="{v}">' in m, v
