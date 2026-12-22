"""Coletas de 22/12/2026 (scripts/coleta_extra.py): filtro do Focus, versões do SEP e índice de risco geopolítico."""
import json
import sys

import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import coleta_extra  # noqa: E402


def test_focus_balanca_so_o_saldo():
    d = coleta_extra.FOCUS_INICIO
    assert "IndicadorDetalhe eq 'Saldo'" in coleta_extra.filtro_focus("Balança comercial", d)
    assert "IndicadorDetalhe" not in coleta_extra.filtro_focus("Conta corrente", d)


def test_sep_guarda_as_versoes_e_descarta_ausente():
    obs = [{"date": "2027-01-01", "value": "3.1", "realtime_start": "2026-09-16", "realtime_end": "2026-12-08"},
           {"date": "2027-01-01", "value": "4.6", "realtime_start": "2026-12-09", "realtime_end": "9999-12-31"},
           {"date": "2028-01-01", "value": ".", "realtime_start": "2026-12-09", "realtime_end": "9999-12-31"}]
    d = coleta_extra.sep_linhas("FEDTARMD", json.dumps({"observations": obs}))
    assert d.valor.tolist() == [3.1, 4.6] and d.desde.tolist() == ["2026-09-16", "2026-12-09"]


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
