"""Global Macro (etapa 07): coletor (scripts/global_macro.py) e cálculos da aba (scripts/global_painel.py)."""
from __future__ import annotations

import json
import sys

import numpy as np
import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import global_macro as gm  # noqa: E402
import global_painel as gp  # noqa: E402


def test_tic_tabela_le_paises_e_meses():
    txt = "Table 5\nCountry\t2026-09\t2026-08\t\nJapan\t1,063.1\t1,070.0\nUnited Kingdom\t900.5\t\nGrand Total\t9241.2\t9200\n\nNotas\n"
    d = gm.tic_tabela(txt)
    assert set(d.pais) == {"Japan", "United Kingdom", "Grand Total", "Notas"} - {"Notas"}
    assert d[(d.pais == "Japan") & (d.mes == "2026-09-01")].valor.iloc[0] == pytest.approx(1063.1)
    assert len(d[d.pais == "United Kingdom"]) == 1  # célula vazia não vira zero


def test_tic_tabela_sem_cabecalho_devolve_vazio():
    assert gm.tic_tabela("nada aqui").empty


def test_mts_mensal_escolhe_o_mes_da_publicacao_do_ano_corrente():
    base = {"current_month_gross_rcpt_amt": "400000000000", "current_month_gross_outly_amt": "600000000000", "current_month_dfct_sur_amt": "200000000000"}
    linhas = [
        {**base, "record_date": "2026-10-31", "classification_desc": "October", "src_line_nbr": "5", "current_month_gross_rcpt_amt": "1"},  # ano fiscal anterior
        {**base, "record_date": "2026-10-31", "classification_desc": "October", "src_line_nbr": "18"},  # ano fiscal corrente
        {**base, "record_date": "2026-10-31", "classification_desc": "September", "src_line_nbr": "17"},
    ]
    d = gm.mts_mensal(linhas)
    assert list(d.mes) == ["2026-10-01"]
    assert d.receitas.iloc[0] == pytest.approx(400) and d.deficit.iloc[0] == pytest.approx(200)


def test_anualizada_3m():
    s = pd.Series([100.0, 100.5, 101.0, 101.5], index=pd.date_range("2026-01-01", periods=4, freq="MS"))
    a = gp.anualizada_3m(s)
    assert len(a) == 1 and a.iloc[0] == pytest.approx(((101.5 / 100) ** 4 - 1) * 100)


def test_titulo_leilao_agrupa_reaberturas_no_prazo_padrao():
    r = pd.Series({"security_type": "Note", "security_term": "9-Year 10-Month", "inflation_index_security": "No", "floating_rate": "No"})
    assert gp.titulo_leilao(r) == "Treasury 10 anos"
    t = pd.Series({"security_type": "Note", "security_term": "4-Year 10-Month", "inflation_index_security": "Yes", "floating_rate": "No"})
    assert gp.titulo_leilao(t) == "TIPS 5 anos"
    b = pd.Series({"security_type": "Bill", "security_term": "13-Week", "inflation_index_security": "No", "floating_rate": "No"})
    assert gp.titulo_leilao(b) == "Bill 13 semanas"
    assert gp.prazo_pt("19-Year 11-Month") == "19 anos e 11 meses" and gp.prazo_pt("1-Year 1-Month") == "1 ano e 1 mês"


def test_decisoes_fed_so_mudancas(monkeypatch):
    dias = pd.to_datetime(["2008-10-29", "2008-12-15", "2008-12-16", "2015-12-17", "2016-01-10"])
    dados = {"DFEDTAR": pd.Series([1.0, 1.0], index=dias[:2]),
             "DFEDTARL": pd.Series([0.0, 0.25, 0.25], index=dias[2:]), "DFEDTARU": pd.Series([0.25, 0.5, 0.5], index=dias[2:])}
    monkeypatch.setattr(gp, "fred", lambda c: dados.get(c, pd.Series(dtype=float)))
    d = gp.decisoes_fed()
    assert [x[0] for x in d] == ["2008-12-16", "2015-12-17"]
    assert d[0][3] == -88 and d[1][3] == 25  # de 1% para a banda 0–0,25 (meio 0,125); depois +25 bps


def test_pib_para_nao_olha_o_futuro(monkeypatch):
    gdp = pd.Series([100.0, 104.0, 108.0, 112.0, 200.0], index=pd.to_datetime(["2025-01-01", "2025-04-01", "2025-07-01", "2025-10-01", "2026-01-01"]))
    monkeypatch.setattr(gp, "fred", lambda c: gdp if c == "GDP" else pd.Series(dtype=float))
    p = gp._pib_para(pd.DatetimeIndex(["2025-12-31", "2026-02-15", "2026-03-31"]))
    assert p.iloc[0] == pytest.approx(106.0)       # média dos 4 trimestres de 2025
    assert p.iloc[1] == pytest.approx(106.0)       # o 1º trimestre de 2026 ainda não fechou
    assert p.iloc[2] == pytest.approx((104 + 108 + 112 + 200) / 4)


def test_quadro_sem_series_devolve_vazio():
    assert gp.quadro({"a": pd.Series(dtype=float)}, "2000-01-01") == {"colunas": ["data"], "linhas": []}


def test_comparacoes_celula_ausente_fica_vazia():
    c = gp.bloco_comparacoes()
    if not c.get("tabela"):
        pytest.skip("sem dados globais neste checkout")
    for linha in c["tabela"]:
        for cid, cel in linha["celulas"].items():
            assert cel is None or (isinstance(cel[0], str) and cel[1] is not None and np.isfinite(cel[1])), (linha["pais"], cid)
    ids = {x["id"] for x in c["colunas"]}
    assert {"juro_basico", "inflacao", "juro_real", "desemprego", "divida"} <= ids


def test_montar_tem_textos_e_fontes():
    m = gp.montar()
    cfg = m["cfg"]
    assert len(cfg["entenda"]) >= 10 and all(len(t["texto"]) > 80 for t in cfg["entenda"])
    assert {f["status"] for f in cfg["fontes"]} <= {"integrada", "pendente"}
    assert all(f.get("motivo") for f in cfg["fontes"] if f["status"] == "pendente")
    json.dumps(m)  # serializável para a página


def test_leiloes_da_base_nova(monkeypatch, tmp_path):
    vazio = {v: "null" for v in gm.CAMPOS_LEILAO.values()}
    linha = lambda dia, **k: vazio | {"comp_auction_close_date": dia, "issue_date": dia, "security_type": "Note", "announcemt_date": "2026-10-15"} | k
    base = [linha("2026-12-10", security_term="10-Year", bid_to_cover_ratio="2.5", offering_amt="39000000000", grand_total_par_awarded="40000000000"),
            linha("2026-12-22", security_type="Bill", security_term="364-Day", bid_to_cover_ratio="3.25"),  # no dia, em dias
            linha("2026-12-22", security_type="Bill", security_term="90-Day", bid_to_cover_ratio="2.8"),
            linha("2026-12-22", security_type="Bill", security_term="42-Day", cash_management_bill="Yes", bid_to_cover_ratio="2.7"),
            linha("2001-09-11", security_term="4-Week"),  # leilão cancelado: data passada, sem resultado
            linha("2099-01-10", security_term="4-Year 10-Month", inflation_protected="Yes", offering_amt="24000000000")]
    monkeypatch.setattr(gm, "_fd", lambda endpoint, params: base)
    monkeypatch.setattr(gm, "PASTA", tmp_path)
    gm.leiloes_eua()
    d = pd.read_csv(tmp_path / "tesouro_leiloes.csv")
    assert d.security_term.tolist() == ["10-Year", "13-Week", "42-Day", "52-Week"] and d.offering_amt[0] == 39 and d.total_accepted[0] == 40
    assert d.floating_rate[0] == "No"  # em branco na base nova = não se aplica
    a = pd.read_csv(tmp_path / "tesouro_leiloes_anunciados.csv")
    assert a.auction_date.tolist() == ["2099-01-10"] and gp.titulo_leilao(a.iloc[0]) == "TIPS 5 anos"
