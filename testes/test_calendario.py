"""Calendário econômico: a Nasdaq devolve em `date=D` o que sai em D−1, inclusive aos sábados (a sexta-feira do payroll)."""
import sys
from datetime import date
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import calendario  # noqa: E402

helpers = pytest.importorskip("openbb_nasdaq.utils.helpers")


def linha(evento, gmt, pais="United States"):
    return {"gmt": gmt, "country": pais, "eventName": evento, "actual": "227K", "previous": "&nbsp;", "consensus": "200K", "description": ""}


def test_semana_grava_o_dia_em_que_o_dado_sai(monkeypatch):
    pedidos = []

    async def falso(caminho):
        pedidos.append(caminho[-10:])
        return {"rows": {"2026-12-04": [linha("Initial Jobless Claims", "08:30")],
                         "2026-12-05": [linha("Nonfarm Payrolls", "08:30"), linha("Feriado", "All Day"), linha("Outro", "08:30", "Peru")]}.get(caminho[-10:])}

    monkeypatch.setattr(helpers, "get_nasdaq_data", falso)
    s = calendario._semana(date(2026, 12, 3), date(2026, 12, 6))
    assert sorted(pedidos) == ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"]  # sábado e domingo também
    d = dict(zip(s.evento, s.data_hora))
    assert d == {"Initial Jobless Claims": "2026-12-03 10:30", "Nonfarm Payrolls": "2026-12-04 10:30", "Feriado": "2026-12-04 02:00"}
    assert s.anterior.isna().all() and set(s.resultado) == {"227K"} and set(s.pais) == {"EUA"}


def test_semana_com_um_dia_falho_guarda_o_resto(monkeypatch):
    async def falso(caminho):
        if caminho.endswith("2026-12-04"):
            raise RuntimeError("sem resposta")
        return {"rows": [linha("Nonfarm Payrolls", "08:30")]}

    monkeypatch.setattr(helpers, "get_nasdaq_data", falso)
    assert calendario._semana(date(2026, 12, 3), date(2026, 12, 4)).data_hora.tolist() == ["2026-12-04 10:30"]

    async def nada(caminho):
        raise RuntimeError("sem resposta")

    monkeypatch.setattr(helpers, "get_nasdaq_data", nada)
    monkeypatch.setattr(calendario.time, "sleep", lambda s: None)
    with pytest.raises(RuntimeError):
        calendario._semana(date(2026, 12, 3), date(2026, 12, 4))


def test_calendario_guardado_esta_no_dia_certo():
    d = pd.read_csv(calendario.ARQ_CAL, dtype=str)
    dias = pd.to_datetime(d[d.evento.str.startswith("Initial Jobless Claims") & d.pais.eq("EUA")].data_hora).dt.dayofweek
    assert (dias == 3).mean() > 0.9  # sai na quinta; fora disso, só em semana de feriado
