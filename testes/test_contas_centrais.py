"""Contas centrais com o resultado calculado à mão. Em 22/12/2026, quebrar cada uma delas de propósito passava nos testes."""
import io
import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import analises_macro  # noqa: E402
import b3_futuros  # noqa: E402
import comum  # noqa: E402
import indice_8020  # noqa: E402
import macro  # noqa: E402
import macro_painel  # noqa: E402
import politica_monetaria  # noqa: E402
import retorno_esperado  # noqa: E402


def test_variacao_em_12_meses_e_composta():
    meses = pd.date_range("2025-11-01", periods=13, freq="MS").strftime("%Y-%m-%d")
    s = pd.Series(100 * 1.01 ** np.arange(13), index=meses)
    v = politica_monetaria.var12(s)
    assert list(v.index) == ["2026-11-01"]
    assert v.iloc[0] == pytest.approx(12.6825, abs=1e-4)  # 1,01^12 − 1; a soma simples daria 12
    ipca = pd.Series(1.0, index=meses)  # 1% ao mês
    assert macro_painel.acum12(ipca).iloc[-1] == pytest.approx(12.6825, abs=1e-4)


def test_payroll_e_a_variacao_do_emprego_no_mes():
    x = pd.read_csv(comum.DADOS / "macro" / "externo_fred.csv", dtype={"data": str}).query("codigo == 'PAYEMS'").sort_values("data")
    s = pd.read_csv(comum.DADOS / "macro" / "bcb_sgs.csv", dtype={"data": str})
    assert macro_painel.extras(s)["us_payroll"]["v"][-1] == pytest.approx(x.valor.iloc[-1] - x.valor.iloc[-2])


def test_juro_real_desconta_a_inflacao(tmp_path):
    (tmp_path / "macro").mkdir()
    pd.DataFrame({"codigo": 432, "serie": "Selic", "data": ["2026-12-18"], "valor": [13.75]}).to_csv(tmp_path / "macro" / "bcb_sgs.csv", index=False)
    pd.DataFrame({"data": ["2026-12-18"], "indicador": "IPCA", "mediana": 5.0}).to_csv(tmp_path / "macro" / "focus_inflacao_12m.csv", index=False)
    pd.DataFrame({"data": "2026-12-18", "indicador": ["Selic", "IPCA"], "ano": 2029, "mediana": [10.0, 4.0]}).to_csv(tmp_path / "macro" / "focus_anuais.csv", index=False)
    j = politica_monetaria.juro_real(tmp_path)
    assert j["ultimo_exante"] == pytest.approx(8.333, abs=1e-3)          # 1,1375 ÷ 1,05 − 1
    assert j["ultimo_neutro_focus"] == pytest.approx(5.769, abs=1e-3)    # 1,10 ÷ 1,04 − 1


def test_retorno_total_soma_o_dividendo():
    f = pd.Series([100.0, 102.0, 101.0], index=["2026-12-16", "2026-12-17", "2026-12-18"])
    r = indice_8020.retorno_total(f, pd.Series({"2026-12-18": 2.0}))
    assert r.tolist() == pytest.approx([1.0, 1.02, 1.03])  # 1,02 × (101 + 2) ÷ 102


def test_media_geometrica():
    assert retorno_esperado._media_geo([10.0, 21.0, None]) == pytest.approx(15.3690, abs=1e-4)  # raiz de 1,10 × 1,21
    assert retorno_esperado._media_geo([None]) is None


def test_filtro_hp():
    reta = np.arange(24.0)
    assert macro_painel.filtro_hp(reta) == pytest.approx(reta, abs=1e-6)
    # três pontos: y = (0, 1, 0) e lambda 1; (I + d'd)t = y com d = (1, −2, 1) dá t = (2/7, 3/7, 2/7)
    assert macro_painel.filtro_hp(np.array([0.0, 1.0, 0.0]), 1.0) == pytest.approx([2 / 7, 3 / 7, 2 / 7])


def test_hp_do_hiato():
    reta = np.arange(12.0)
    assert analises_macro.hp(reta, 1600) == pytest.approx(reta, abs=1e-6)
    y, lam = np.array([0.0, 3.0, 1.0, 4.0, 1.0, 5.0]), 10.0
    custo = lambda t: ((y - t) ** 2).sum() + lam * (np.diff(t, 2) ** 2).sum()  # noqa: E731 - a definição do filtro
    t = analises_macro.hp(y, lam)
    assert custo(t) < custo(y) and all(custo(t) < custo(t + p) for e in np.eye(6) for p in (e * 0.01, -e * 0.01))


def test_juro_real_da_pagina_macro(monkeypatch):
    focus = pd.DataFrame({"data": ["2026-12-18"], "indicador": ["IPCA"], "mediana": [4.0]})
    monkeypatch.setattr(macro_painel, "ler", lambda nome: focus)
    sgs = pd.DataFrame({"codigo": [432], "serie": ["Selic"], "data": ["2026-12-17"], "valor": [13.75]})
    assert macro_painel.juro_real(sgs)["linhas"][0][-1] == pytest.approx(9.375, abs=0.01)  # 1,1375 ÷ 1,04 − 1


def test_fator_de_juros_em_252_dias_uteis():
    assert macro_painel._fator(13.0, 252) == pytest.approx(1.13)
    assert macro_painel._fator(13.0, 126) == pytest.approx(1.063015, abs=1e-6)


def test_leilao_grava_a_taxa_em_porcento(monkeypatch, tmp_path):
    linha = [None, "2026-12-17", "LTN", "Venda", "1ª volta", "2026-12-18", "2028-01-01", 1000, 0.136179, 0.13619, 900, 800.0, 0, 0]
    arq = io.BytesIO()
    pd.DataFrame([linha]).to_excel(arq, header=False, index=False)
    monkeypatch.setattr(macro, "PASTA", tmp_path)
    monkeypatch.setattr(macro.requests.Session, "get", lambda *a, **k: type("R", (), {"status_code": 200, "content": arq.getvalue()})())
    macro.leiloes()
    x = pd.read_csv(tmp_path / "leiloes_tesouro.csv").iloc[0]
    assert (x.taxa_media, x.taxa_corte, x.oferta) == (13.6179, 13.619, 1000)


def test_negocio_cancelado_na_b3_nao_conta():
    cols = ["CodigoInstrumento", "AcaoAtualizacao", "PrecoNegocio", "QuantidadeNegociada", "HoraFechamento", "CodigoIdentificadorNegocio"]
    df = pd.DataFrame([["DI1F28", "0", "13,600", "1.000", "90000000", "10"], ["DI1F28", "0", "15,000", "500", "90100000", "20"],
                       ["DI1F28", "2", "15,000", "500", "90200000", "20"], ["DI1F31", "0", "13,800", "5", "90300000", "20"]], columns=cols)
    x = b3_futuros.limpar(df, date(2026, 12, 21))
    assert x[["contrato", "taxa", "qtd"]].values.tolist() == [["DI1F28", 13.6, 1000], ["DI1F31", 13.8, 5]]


def test_gravar_csv_troca_so_as_linhas_da_chave(tmp_path):
    arq = tmp_path / "x.csv"
    comum.gravar_csv(arq, pd.DataFrame({"data": ["2026-12-17", "2026-12-18"], "v": [1.0, 2.0]}), ["data"], ["data"])
    comum.gravar_csv(arq, pd.DataFrame({"data": ["2026-12-18", "2026-12-21"], "v": [2.5, 3.0]}), ["data"], ["data"])
    assert pd.read_csv(arq).values.tolist() == [["2026-12-17", 1.0], ["2026-12-18", 2.5], ["2026-12-21", 3.0]]


def test_ancoragem_ignora_a_troca_do_ano_quando_a_sexta_e_feriado(monkeypatch):
    """01/01/2021 caiu na sexta: a semana leva o rótulo de 2021 com a pesquisa de 31/12/2020. A troca do ano corrente (4,4% → 3,3%)
    não pode entrar como mudança de expectativa: com d3 = 0,2 × d0 em todas as semanas, o beta é 0,2 em todas as datas."""
    rng = np.random.default_rng(1)
    dias = [d for d in pd.bdate_range("2017-01-02", "2022-06-30") if (d.month, d.day) != (1, 1)]
    linhas, e0, e3 = [], 4.0, 3.0
    for i, d in enumerate(dias):
        if i and d.year != dias[i - 1].year:
            e0 -= 2.0
        x = rng.normal(0, 0.05)
        e0, e3 = e0 + x, e3 + 0.2 * x
        for k, v in ((0, e0), (1, 3.5), (2, 3.2), (3, e3)):
            linhas.append(("IPCA", d.strftime("%Y-%m-%d"), d.year + k, v))
    focus = pd.DataFrame(linhas, columns=["indicador", "data", "ano", "mediana"])
    monkeypatch.setattr(analises_macro, "ler", lambda nome, *a, **kw: focus.copy() if nome == "focus_anuais.csv" else pd.DataFrame())
    assert analises_macro.ancoragem()["beta"]["v"] == pytest.approx([0.2] * len(analises_macro.ancoragem()["beta"]["v"]), abs=1e-3)
