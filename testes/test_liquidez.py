"""Liquidez global (etapa 08): coletor (scripts/liquidez.py) e cálculos da aba (scripts/liquidez_painel.py)."""
from __future__ import annotations

import json
import math
import sys
from datetime import date

import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import liquidez as lq  # noqa: E402
import liquidez_painel as lp  # noqa: E402

CFG = json.loads((RAIZ / "config" / "liquidez.json").read_text(encoding="utf-8"))


def _s(vals, inicio="2020-01-01", freq="D"):
    return pd.Series(vals, index=pd.date_range(inicio, periods=len(vals), freq=freq), dtype=float)


def test_percentil_usa_so_a_janela_e_pede_historico_minimo():
    s = _s(list(range(100)) + [50.0], freq="W")
    assert lp.percentil(s, 10) == pytest.approx(round((52 / 101) * 100))  # 0..50 e o próprio 50
    curta = _s([1.0, 2.0, 3.0])
    assert lp.percentil(curta) is None  # menos de 20 pontos: não calcula


def test_variacoes_absoluta_e_percentual():
    s = _s([100.0] * 40 + [110.0])
    assert lp._var(s, 30) == pytest.approx(10.0)
    assert lp._pct(s, 30) == pytest.approx(10.0)
    assert lp._var(_s([1.0]), 30) is None


def test_liquidez_fed_desconta_tga_e_reverse_repo_sem_olhar_o_futuro(monkeypatch):
    quartas = pd.date_range("2026-11-04", periods=3, freq="W-WED")
    dados = {"WALCL": pd.Series([7_000_000.0, 7_000_000.0, 6_900_000.0], index=quartas),
             "WTREGEN": pd.Series([800_000.0, 900_000.0, 850_000.0], index=quartas),
             # reverse repo diário: falta a última quarta (feriado); vale o dia útil anterior, nunca o seguinte
             "RRPONTSYD": pd.Series([100.0, 50.0, 40.0, 999.0], index=pd.to_datetime(["2026-11-04", "2026-11-11", "2026-11-17", "2026-11-19"]))}
    monkeypatch.setattr(lp, "fred", lambda c: dados.get(c, pd.Series(dtype=float)))
    df = lp.liquidez_fed()
    assert list(df.liquida.round(1)) == [6100.0, 6050.0, 6010.0]
    assert df.rrp.iloc[-1] == 40.0


def test_liquidez_fed_sem_dados_devolve_vazio(monkeypatch):
    monkeypatch.setattr(lp, "fred", lambda c: pd.Series(dtype=float))
    assert lp.liquidez_fed().empty


def test_cot_posicao_liquida_percentis_e_indice(tmp_path, monkeypatch):
    datas = pd.date_range("2023-01-03", periods=200, freq="W-TUE")
    linhas = []
    for i, d in enumerate(datas):
        linhas.append({"data": d.strftime("%Y-%m-%d"), "codigo": "088691", "contrato": "Ouro", "relatorio": "desagregado",
                       "categoria": "gestores", "comprado": 1000 + i, "vendido": 500, "contratos_em_aberto": 10000})
        linhas.append({"data": d.strftime("%Y-%m-%d"), "codigo": "088691", "contrato": "Ouro", "relatorio": "desagregado",
                       "categoria": "comerciais", "comprado": 1, "vendido": 9999, "contratos_em_aberto": 10000})
    pd.DataFrame(linhas).to_csv(tmp_path / "cot.csv", index=False)
    monkeypatch.setattr(lp, "LIQ", tmp_path)
    b = lp.bloco_cot()
    r = b["tabela"][0]
    assert r["liquido"] == 1000 + 199 - 500 and r["var_semana"] == 1
    assert r["pct_oi"] == pytest.approx(round(699 / 10000 * 100, 1))
    assert r["indice_cot_3a"] == 100 and r["percentil_3a"] == 100  # posição no máximo da janela
    assert "088691" in b["series"]


def test_inclinacao_de_12_meses_usa_o_mesmo_mes_do_ano_seguinte():
    ult = pd.DataFrame({"vencimento": ["2027-01", "2027-02", "2028-01"], "preco": [4.0, 3.5, 3.0]})
    assert lp._incl12(ult) == pytest.approx(-25.0)
    assert lp._incl12(ult.iloc[:2]) is None  # sem o contrato do ano seguinte: não estima


def test_vencimentos_comecam_no_mes_seguinte_e_viram_o_ano():
    v = lq._vencimentos(date(2026, 12, 14), 3)
    assert v == [("F27", "2027-01"), ("G27", "2027-02"), ("H27", "2027-03")]


def test_periodo_do_bis():
    assert lq._bis_periodo("2026-09") == "2026-09-01"
    assert lq._bis_periodo("2026-Q2") == "2026-06-01"


def test_grava_mantem_arquivo_anterior_quando_resultado_vem_curto(tmp_path, monkeypatch):
    monkeypatch.setattr(lq, "PASTA", tmp_path)
    (tmp_path / "x.csv").write_text("a\n1\n2\n3\n")
    with pytest.raises(RuntimeError):
        lq._grava(pd.DataFrame({"a": [9]}), "x.csv", 2)
    assert (tmp_path / "x.csv").read_text() == "a\n1\n2\n3\n"


def _sem_nan(o, onde="raiz"):
    if isinstance(o, float):
        assert math.isfinite(o), onde
    elif isinstance(o, dict):
        for k, v in o.items():
            _sem_nan(v, f"{onde}.{k}")
    elif isinstance(o, list):
        for i, v in enumerate(o[:5000]):
            _sem_nan(v, f"{onde}[{i}]")


@pytest.fixture(scope="module")
def montado():
    return lp.montar()


def test_montar_com_os_dados_do_repositorio(montado):
    d = montado
    for k in ("bancos_centrais", "condicoes", "fluxos", "cot", "commodities", "cfg"):
        assert d.get(k), k
    fu = d["bancos_centrais"]["fed_ultimo"]
    assert fu["liquida"] == pytest.approx(fu["ativos"] - fu["tga"] - fu["rrp"], abs=0.2)
    assert len(d["cot"]["tabela"]) >= 12
    assert {r["id"] for r in d["condicoes"]["tabela"]} >= {"dolar", "vix", "hy", "juro_real", "nfci", "ofr"}
    for r in d["condicoes"]["tabela"]:
        assert r["percentil"] is None or 0 <= r["percentil"] <= 100
    json.dumps(d, allow_nan=False)  # nada de NaN no JSON da página
    _sem_nan(d)


def test_soma_internacional_bate_com_as_partes(montado):
    m = montado["bancos_centrais"]["internacional"]["mensal"]
    c = m["colunas"]
    for r in m["linhas"][-24:]:
        partes = [r[c.index(a)] for a in lp.AGREGADO]
        if all(p is not None for p in partes):
            assert r[c.index("total")] == pytest.approx(sum(partes), abs=0.01)


def test_curvas_atuais_marcam_a_fonte_e_nao_emendam_eia(montado):
    cv = montado["commodities"]["curvas"]
    assert set(cv) >= {"WTI", "Brent"}
    for prod, c in cv.items():
        if "atual" in c:
            assert len(c["atual"]["precos"]) == len(c["atual"]["vencimentos"]) >= 4
            assert all(p > 0 for p in c["atual"]["precos"])
        if "eia" in c:
            assert c["eia"]["fim"] <= "2024-12-31"  # histórico da EIA fica separado


def test_config_transmissao_e_textos():
    tr = CFG["transmissao"]
    ids = {n["id"] for n in tr["nos"]}
    assert len(ids) == len(tr["nos"]) >= 10
    for l in tr["ligacoes"]:
        assert l["de"] in ids and l["para"] in ids and l["sinal"] in {"+", "−"} and len(l["texto"]) > 20
    temas = {t["id"] for t in CFG["entenda"]}
    assert temas >= {"o_que_e", "monetaria_mercado", "balanco_bc", "qe_qt", "tga_rrp", "dolar", "fluxos_posicionamento",
                     "fluxo_estoque_posicao", "contango_backwardation", "commodities_brasil", "correlacao"}
    assert len(CFG["limitacoes"]) >= 5 and len(CFG["referencias"]) >= 5
    assert any("causalidade" in t["titulo"] + t["texto"] for t in CFG["entenda"])


def test_yahoo_fica_marcado_como_nao_oficial():
    cat = json.loads((RAIZ / "config" / "catalogo" / "series.json").read_text(encoding="utf-8"))["series"]
    c = next(s for s in cat if s["arquivo"] == "dados/liquidez/curvas_futuros.csv")
    assert "não oficial" in c["fonte"] and not c["exportacao_liberada"]
    f = next(x for x in CFG["fontes"] if "Yahoo" in x["nome"])
    assert "não oficial" in (f["nome"] + f["conteudo"] + f["status"]).lower()


def test_coleta_diaria_inclui_a_liquidez():
    txt = (RAIZ / "scripts" / "macro.py").read_text(encoding="utf-8")
    assert "_liquidez" in txt and "RRPONTSYD" in txt and "WRESBAL" in txt


def test_brent_comeca_dois_meses_a_frente():
    # em dezembro o Brent de janeiro (BZF27) já venceu no fim de novembro
    assert lq._vencimentos(date(2026, 12, 16), 2, inicio=2) == [("G27", "2027-02"), ("H27", "2027-03")]
    assert lq._vencimentos(date(2026, 11, 5), 1, inicio=2) == [("F27", "2027-01")]
