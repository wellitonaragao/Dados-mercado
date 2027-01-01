"""Coletas de 22/12/2026 (scripts/coleta/coleta_extra.py): filtro do Focus, versões do SEP e índice de risco geopolítico."""
import json

import pandas as pd
import pytest


import coleta_extra  # noqa: E402
import extra_painel  # noqa: E402


def test_focus_balanca_so_o_saldo():
    d = coleta_extra.FOCUS_INICIO
    assert "IndicadorDetalhe eq 'Saldo'" in coleta_extra.filtro_focus("Balança comercial", d)
    assert "IndicadorDetalhe" not in coleta_extra.filtro_focus("Conta corrente", d)


def test_sep_guarda_as_versoes_e_descarta_ausente():
    obs = [{"date": "2027-01-01", "value": "3.1", "realtime_start": "2026-09-16", "realtime_end": "2026-12-08"},
           {"date": "2027-01-01", "value": "4.6", "realtime_start": "2026-12-09", "realtime_end": "9999-12-31"},
           {"date": "2028-01-01", "value": ".", "realtime_start": "2026-12-09", "realtime_end": "9999-12-31"}]
    d = coleta_extra.sep_linhas("FEDTARMD", json.dumps({"observations": obs}))
    assert d.valor.tolist() == [3.1, 4.6] and d.data.tolist() == ["2026-09-16", "2026-12-09"]
    assert d.ref.tolist() == ["2027-01-01"] * 2  # o ano projetado não é a data do dado


def test_sep_usa_o_ultimo_dia_com_o_contrato_do_ano_seguinte(tmp_path):
    (tmp_path / "macro").mkdir()
    pd.DataFrame({"codigo": ["FEDTARMD", "FEDTARMDLR"], "ref": ["2027-01-01", "2026-12-09"], "valor": [4.6, 3.4],
                  "data": ["2026-12-09"] * 2, "ate": ["9999-12-31"] * 2}).to_csv(tmp_path / "macro" / "fed_sep.csv", index=False)
    pd.DataFrame({"data": ["2026-12-22", "2026-12-22", "2026-12-23"], "mes": ["2026-12", "2027-12", "2026-12"],
                  "preco": [95.93, 95.31, 95.93]}).to_csv(tmp_path / "macro" / "fed_funds_futuros.csv", index=False)
    s = extra_painel.fed_sep(tmp_path)
    assert s["futuros_data"] == "2026-12-22" and s["mercado"][:2] == [4.07, 4.69]

def test_gpr_colunas_e_ausentes():
    d = pd.DataFrame({"date": pd.to_datetime(["2026-12-20", "2026-12-21"]), "GPRD": [None, 214.869],
                      "GPRD_ACT": [1.0, 285.6], "GPRD_THREAT": [2.0, 208.4]})
    assert coleta_extra.gpr_diario(d).to_dict("records") == [{"data": "2026-12-21", "gpr": 214.87, "atos": 285.6, "ameacas": 208.4}]
    m = pd.DataFrame({"month": pd.to_datetime(["2026-11-01"]), "GPR": [119.0358], "GPRC_BRA": [0.05]})
    assert list(coleta_extra.gpr_mensal(m).columns) == ["mes", "gpr", "brasil"]


def test_gpr_arquivo_cortado_nao_apaga(tmp_path, monkeypatch):
    (tmp_path / "global").mkdir()
    pd.DataFrame({"data": ["x"] * 100, "gpr": [1] * 100}).to_csv(tmp_path / "global" / "gpr_diario.csv", index=False)
    monkeypatch.setattr(coleta_extra, "DADOS", tmp_path)
    monkeypatch.setattr(coleta_extra.macro, "_get", lambda *a, **k: type("R", (), {"content": b""})())
    monkeypatch.setattr(coleta_extra.pd, "read_stata", lambda *_: pd.DataFrame(
        {"date": pd.to_datetime(["2026-12-21"]), "GPRD": [1.0], "GPRD_ACT": [1.0], "GPRD_THREAT": [1.0]}))
    with pytest.raises(RuntimeError, match="menos que"):
        coleta_extra.gpr()
    assert len(pd.read_csv(tmp_path / "global" / "gpr_diario.csv")) == 100


def test_swap_pede_so_o_que_falta():
    import macro
    from datetime import date
    cheio = [f"2016-{m:02d}-{d:02d}" for m in range(1, 13) for d in range(1, 29)][:300] + ["2016-12-30"]
    janelas = macro.anos_a_pedir(2016, date(2018, 3, 1), cheio + ["2017-05-02"])
    assert janelas == [(date(2017, 1, 1), date(2017, 12, 31)), (date(2018, 1, 1), date(2018, 3, 1))]


def test_swap_nao_liga_anos_faltantes():
    import extra_painel
    s = pd.Series([1.0, 2.0, 3.0, 4.0], index=["2017-12-28", "2017-12-29", "2026-01-02", "2026-01-05"])
    assert extra_painel.sem_buraco(s).dropna().tolist() == [3.0, 4.0]


def test_mediana_do_cpi_nao_preenche_mes_ausente():
    import extra_painel
    meses = pd.date_range("2024-01-01", periods=25, freq="MS").strftime("%Y-%m-%d")
    s = pd.Series(12.682503013196977, index=meses).drop("2025-03-01")  # 1% ao mês em taxa anualizada
    r = extra_painel.doze_de_anualizada(s)
    assert r.loc["2024-12-01"] == pytest.approx(12.682503, abs=1e-6)
    assert pd.Timestamp("2025-03-01") not in r.index and pd.Timestamp("2026-01-01") not in r.index


def test_swap_no_ano_novo_sem_dado_pede_desde_o_ano_anterior():
    """01/01/2027: a janela 01/01 a 01/01 voltou erro do BCB (intervalo vazio) e o SGS acusou falha."""
    import macro
    from datetime import date
    cheio = [f"2026-{m:02d}-{d:02d}" for m in range(1, 13) for d in range(1, 29)][:300] + ["2026-12-31"]
    assert macro.anos_a_pedir(2026, date(2027, 1, 1), cheio) == [(date(2026, 1, 1), date(2027, 1, 1))]
    assert macro.anos_a_pedir(2026, date(2027, 1, 6), cheio + ["2027-01-04"]) == [(date(2027, 1, 1), date(2027, 1, 6))]
