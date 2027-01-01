"""Aba Gráficos (21/12/2026): índices da B3, conversão de moeda, desempenho por prazo e arquivos por ativo."""
import json
import re
import shutil
import subprocess
from datetime import date, datetime
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

RAIZ = Path(__file__).resolve().parents[1]
import modelo_tela  # noqa: E402
import global_dados as gd  # noqa: E402
import graficos_mercado as gm  # noqa: E402
import indices_b3 as b3  # noqa: E402
import visao_geral as vg  # noqa: E402


@pytest.fixture
def pasta(tmp_path):
    """Pasta de dados com 6 anos de dias úteis: S&P 500 e euro no Yahoo, TLT com dividendo, Ibovespa na B3 e PTAX."""
    (tmp_path / "macro").mkdir()
    (tmp_path / "b3").mkdir()
    d = pd.bdate_range("2020-12-21", "2026-12-21").strftime("%Y-%m-%d")
    n = len(d)
    pd.DataFrame({"data": d, "^GSPC": np.linspace(100, 200, n), "TLT": 100.0, "EURUSD=X": 1.10, "^STOXX50E": np.linspace(50, 60, n)}).to_csv(tmp_path / "macro/mercados_globais.csv", index=False)
    pd.DataFrame({"data": [d[-1]], "ticker": ["TLT"], "dividendo": [1.0]}).to_csv(tmp_path / "macro/mercados_globais_dividendos.csv", index=False)
    pd.DataFrame({"data": d, "codigo": 1, "valor": np.linspace(5, 6, n)}).to_csv(tmp_path / "macro/bcb_sgs.csv", index=False)
    pd.DataFrame({"data": d, "IBOV": np.linspace(100000, 150000, n)}).to_csv(tmp_path / "b3/indices.csv", index=False)
    return tmp_path


def test_le_o_formato_da_b3():
    r = {"results": [{"day": 2, "rateValue1": None, "rateValue2": "2.283,02", "rateValue12": "167.388,40"}, {"day": 3, "rateValue2": "995,10"}]}
    assert b3.ler_ano(r, 2026) == {"2026-02-02": 2283.02, "2026-12-02": 167388.40, "2026-02-03": 995.10}
    assert b3.ler_ano({"results": None}, 2026) == {}


def test_falha_da_b3_nao_apaga_o_que_estava_guardado(tmp_path, monkeypatch):
    monkeypatch.setattr(b3, "ARQ", tmp_path / "indices.csv")
    monkeypatch.setattr(b3, "CODIGOS", ["IBOV", "SMLL"])
    pd.DataFrame({"data": ["2025-12-30", "2026-12-18"], "IBOV": [1.0, 2.0], "SMLL": [10.0, 20.0]}).to_csv(b3.ARQ, index=False)

    def buscar(c, a):
        if c == "SMLL":
            raise RuntimeError("fora do ar")
        return {"2026-12-18": 2.5, "2026-12-21": 3.0}
    monkeypatch.setattr(b3, "buscar", buscar)
    monkeypatch.setattr(b3.b3_ajustes, "_xml", lambda d, url: (_ for _ in ()).throw(RuntimeError("fora do ar")))
    assert b3.atualizar(date(2026, 12, 21)) == 1
    x = pd.read_csv(b3.ARQ, index_col="data")
    assert x.IBOV.to_dict() == {"2025-12-30": 1.0, "2026-12-18": 2.5, "2026-12-21": 3.0}
    assert x.SMLL.dropna().to_dict() == {"2025-12-30": 10.0, "2026-12-18": 20.0}


def _boletim(**indices):
    return "<Document>" + "".join(f'<IndxInf><SctyInf><SctyId><TckrSymb>{c}</TckrSymb></SctyId><PrvsDayClsgPric Ccy="BRL">1.0</PrvsDayClsgPric>'
                                  f'<ClsgPric Ccy="BRL">{v}</ClsgPric></SctyInf></IndxInf>' for c, v in indices.items()) + "</Document>"


def test_acesso_recusado_usa_o_boletim_diario_sem_insistir(tmp_path, monkeypatch):
    monkeypatch.setattr(b3, "ARQ", tmp_path / "indices.csv")
    pd.DataFrame({"data": ["2026-12-30"], **{c: [10.0] for c in b3.CODIGOS}}).to_csv(b3.ARQ, index=False)
    pedidos = []

    def recusa(url, **k):
        pedidos.append(url)
        return type("R", (), {"status_code": 403})()
    monkeypatch.setattr(b3.requests, "get", recusa)
    dias = {"2027-01-04": _boletim(**{c: 11.5 for c in b3.CODIGOS}, OUTRO=9)}  # 31/12 e 01/01 não têm boletim
    monkeypatch.setattr(b3.b3_ajustes, "_xml", lambda d, url: dias.get(d.isoformat()))
    assert b3.atualizar(date(2027, 1, 4)) == 0
    x = pd.read_csv(b3.ARQ, index_col="data")
    assert list(x.index) == ["2026-12-30", "2027-01-04"] and (x.loc["2027-01-04"] == 11.5).all()
    assert len(pedidos) <= 4  # no máximo um por consulta simultânea
    dias["2027-01-05"] = _boletim(IBOV=12)  # índice que falta no boletim continua acusado
    assert b3.atualizar(date(2027, 1, 5)) == len(b3.CODIGOS) - 1


def test_ano_vazio_no_meio_da_serie_e_pedido_de_novo(tmp_path, monkeypatch):
    monkeypatch.setattr(b3, "ARQ", tmp_path / "indices.csv")
    monkeypatch.setattr(b3, "CODIGOS", ["SMLL"])
    monkeypatch.setattr(b3, "INICIO", 2023)
    pedidos = []

    def buscar(c, a):
        pedidos.append(a)
        return {} if a == 2024 and pedidos.count(2024) == 1 else {f"{a}-06-03": float(a)}
    monkeypatch.setattr(b3, "buscar", buscar)
    assert b3.atualizar(date(2026, 12, 21)) == 0
    assert list(pd.read_csv(b3.ARQ).data) == ["2023-06-03", "2024-06-03", "2025-06-03", "2026-06-03"]


def test_dia_seguinte_do_cambio_nao_entra_a_noite():
    f = pd.DataFrame({"EURUSD=X": [1.0, 2.0]}, index=["2026-12-21", "2026-12-22"])
    assert list(gd.sem_pregao_aberto(f, datetime(2026, 12, 21, 20, 21)).index) == ["2026-12-21"]


def test_cotacao_de_cambio_errada_sai_e_salto_de_verdade_fica():
    c = pd.Series([30.0, 29.3, 1.8, 30.1, 30.0], index=pd.bdate_range("2011-10-21", periods=5))
    assert 1.8 not in gm.sem_ponto_solto(c).values and len(gm.sem_ponto_solto(c)) == 4
    franco = pd.Series([1.02, 1.02, 0.86, 0.85], index=pd.bdate_range("2015-01-13", periods=4))  # fim do piso do franco suíço
    assert len(gm.sem_ponto_solto(franco)) == 4


def test_conversao_de_moeda(pasta):
    f = vg.Fontes(pasta=pasta)
    s = f.serie({"global": "^STOXX50E"})[0]
    x = gm.converter(s, "EUR", f)
    assert x["usd"].iloc[-1] == pytest.approx(60 * 1.10)
    assert x["brl"].iloc[-1] == pytest.approx(60 * 1.10 * 6)
    assert set(gm.converter(s, "USD", f)) == {"v", "brl"} and set(gm.converter(s, "BRL", f)) == {"v", "usd"} and set(gm.converter(s, None, f)) == {"v"}


def test_sem_cambio_recente_o_dia_fica_sem_valor(pasta):
    p = pasta / "macro/bcb_sgs.csv"
    x = pd.read_csv(p)
    x[(x.data < "2026-03-01") | (x.data > "2026-06-01")].to_csv(p, index=False)
    f = vg.Fontes(pasta=pasta)
    brl = gm.converter(f.serie({"global": "^GSPC"})[0], "USD", f)["brl"]
    assert np.isfinite(brl["2026-03-05"]) and np.isnan(brl["2026-05-04"]) and np.isfinite(brl["2026-06-03"])


def test_desempenho_por_prazo():
    s = pd.Series(100.0, index=pd.bdate_range("2021-01-04", "2026-12-21"))
    s["2025-12-31"], s["2026-12-14"], s["2026-12-18"], s["2026-12-21"] = 80.0, 96.0, 110.0, 120.0
    s["2026-06-01"] = 150.0
    x = gm.desempenho(s)
    assert x["d"] == pytest.approx((120 / 110 - 1) * 100) and x["s"] == pytest.approx(25) and x["m"] == pytest.approx(20)
    assert x["a"] == pytest.approx(50) and x["a1"] == pytest.approx(20) and x["a5"] == pytest.approx(20)
    assert x["rec"] == pytest.approx(-20) and x["max"] == 150 and x["min"] == 80
    assert gm.desempenho(s, recorde=False)["rec"] is None
    curto = gm.desempenho(s["2026-10-01":])
    assert curto["a1"] is None and curto["a5"] is None and curto["vol"] is None


def test_etf_reinveste_o_dividendo_e_termina_na_cotacao(pasta):
    s = gm._serie(vg.Fontes(pasta=pasta), "etf", "TLT")  # cota parada em 100 e R$ 1 de dividendo no último dia
    assert s.iloc[-1] == pytest.approx(100) and s.iloc[-2] == pytest.approx(100 / 1.01)


def test_monta_a_pagina_so_com_o_que_tem_dado(pasta, tmp_path):
    r = gm.montar(tmp_path / "mercados", pasta)
    assert [g for g, _ in r["grupos"]] == ["Brasil", "EUA, Canadá e México", "Europa", "Renda fixa global", "Moedas"]
    assert set(r["ativos"]) == {"ibovespa", "sp500", "eurostoxx50", "treasury20", "dolar", "euro"} == {p.stem for p in (tmp_path / "mercados").glob("*.json")}
    sp = json.loads((tmp_path / "mercados/sp500.json").read_text())
    assert len(sp["dd"]) == len(sp["v"]) - 1 and len(sp["brl"]) == len(sp["v"]) and "usd" not in sp
    fim = pd.Timestamp(sp["t0"]) + pd.Timedelta(days=sum(sp["dd"]))
    assert fim.strftime("%Y-%m-%d") == r["ativos"]["sp500"]["data"] == "2026-12-21"
    assert sp["v"][-1] == r["ativos"]["sp500"]["v"]["v"] == 200 and sp["brl"][-1] == r["ativos"]["sp500"]["brl"]["v"] == 1200


def test_correlacao_semanal():
    d = pd.bdate_range("2025-10-01", "2026-12-21")  # termina numa segunda: a semana aberta não conta
    x = pd.Series(100 * np.exp(np.cumsum(np.random.default_rng(1).normal(0, 0.01, len(d)))), index=d)
    y = 1 / x
    y.iloc[-1] = 999
    c = gm.correlacoes({"ibovespa": {"v": x, "usd": x / 5}, "sp500": {"v": y}, "ouro": {"v": x["2026-08-03":]}})
    assert c["ibovespa"]["v"][gm.REFS.index("sp500")] == pytest.approx(-1, abs=0.01) and c["ibovespa"]["v"][gm.REFS.index("ibovespa")] is None
    assert c["ibovespa"]["v"][gm.REFS.index("ouro")] is None  # menos de 40 semanas em comum
    assert set(c["ibovespa"]) == {"v", "usd"} and set(c["sp500"]) == {"v"}


@pytest.mark.skipif(shutil.which("node") is None, reason="Node não instalado")
def test_retorno_mes_a_mes(tmp_path):
    """grMeses, da página, contra a conta do pandas; mês sem dado deixa vazios ele e o seguinte."""
    d = pd.bdate_range("2024-11-12", "2026-12-21")
    s = pd.Series(np.linspace(100, 180, len(d)) + 5 * np.sin(np.arange(len(d))), index=d)
    s = s[~((s.index.year == 2025) & (s.index.month == 6))]
    f = re.search(r"^function grMeses\(sd\) \{.*?^\}", modelo_tela.montar(), re.S | re.M).group(0)
    (tmp_path / "t.js").write_text("const d3 = {range: (a, b, p = 1) => { if (b === undefined) { b = a; a = 0; } const r = []; for (let i = a; p > 0 ? i < b : i > b; i += p) r.push(i); return r; }};\n" + f
                                   + f"\nconsole.log(JSON.stringify(grMeses({json.dumps([[str(i.date()), v] for i, v in s.items()])}.map(([d, v]) => ({{d: new Date(d), v}})))));", encoding="utf-8")
    r = {x["ano"]: x for x in json.loads(subprocess.run(["node", str(tmp_path / "t.js")], capture_output=True, text=True, check=True).stdout)}
    m = s.resample("ME").last().pct_change(fill_method=None) * 100
    for t, v in m.items():
        assert r[t.year]["m"][t.month - 1] == (None if np.isnan(v) else pytest.approx(v)), t
    a = s.groupby(s.index.year).last().pct_change() * 100
    assert list(r) == [2026, 2025, 2024] and r[2024]["t"] is None and r[2024]["m"][10] is None and r[2025]["m"][5] is r[2025]["m"][6] is None
    assert r[2025]["t"] == pytest.approx(a[2025]) and r[2026]["t"] == pytest.approx(a[2026])


def test_cadastro_e_links():
    itens = {i: v for g in gm.GRUPOS.values() for i, v in g.items()}
    assert len(itens) == sum(len(g) for g in gm.GRUPOS.values())
    for i, (nome, moeda, origem, cod, desc) in itens.items():
        assert moeda in (None, "BRL", "USD") or moeda in gd.CAMBIO, i
        if origem == "b3":
            assert cod in b3.CODIGOS, i
        elif origem in ("yahoo", "etf"):
            assert cod in gd.ATIVOS or cod in gd.GRAFICOS or cod in {t for t, _ in gd.CAMBIO.values()}, i
    textos = [(RAIZ / "config" / "visao_geral.json").read_text(encoding="utf-8"), modelo_tela.montar()]
    assert set(gm.REFS) <= set(itens)
    alvos = {a for t in textos for a in re.findall(r"\?ativo=(\w+)#graficos", t)}
    assert {"sp500", "ibovespa"} <= alvos <= set(itens)
