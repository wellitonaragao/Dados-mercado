"""Calendário econômico: a Nasdaq devolve em `date=D` o que sai em D−1, inclusive aos sábados (a sexta-feira do payroll)."""
import sys
from datetime import date
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import calendario  # noqa: E402
import calendario_painel  # noqa: E402

helpers = pytest.importorskip("openbb_nasdaq.utils.helpers")


def linha(evento, gmt, pais="United States"):
    return {"gmt": gmt, "country": pais, "eventName": evento, "actual": "227K", "previous": "&nbsp;", "consensus": "200K", "description": ""}


def test_semana_grava_o_dia_em_que_o_dado_sai(monkeypatch):
    pedidos = []

    async def falso(caminho, **kw):
        pedidos.append(caminho[-10:])
        return {"rows": {"2026-12-04": [linha("Initial Jobless Claims", "08:30")],
                         "2026-12-05": [linha("Nonfarm Payrolls", "08:30"), linha("Feriado", "All Day"), linha("Outro", "08:30", "Peru")]}.get(caminho[-10:])}

    monkeypatch.setattr(helpers, "get_nasdaq_data", falso)
    s = calendario._semana(date(2026, 12, 3), date(2026, 12, 6))
    assert sorted(pedidos) == ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"]  # sábado e domingo também
    d = dict(zip(s.evento, s.data_hora))
    assert d == {"Initial Jobless Claims": "2026-12-03 10:30", "Nonfarm Payrolls": "2026-12-04 10:30", "Feriado": "2026-12-04 02:00"}
    assert s.anterior.isna().all() and set(s.resultado) == {"227K"} and set(s.pais) == {"EUA"}


def test_hora_nao_muda_no_verao_dos_eua(monkeypatch):
    async def falso(caminho, **kw):
        return {"rows": [linha("CPI", "07:00", "Brazil")]} if caminho.endswith(("2026-07-11", "2026-12-12")) else {"rows": []}

    monkeypatch.setattr(helpers, "get_nasdaq_data", falso)
    for d in (date(2026, 7, 10), date(2026, 12, 11)):  # o IPCA sai às 9h o ano inteiro
        assert calendario._semana(d, d).data_hora.tolist() == [f"{d} 09:00"]


def test_semana_com_um_dia_falho_guarda_o_resto(monkeypatch):
    async def falso(caminho, **kw):
        if caminho.endswith("2026-12-04"):
            raise RuntimeError("sem resposta")
        return {"rows": [linha("Nonfarm Payrolls", "08:30")]}

    monkeypatch.setattr(helpers, "get_nasdaq_data", falso)
    assert calendario._semana(date(2026, 12, 3), date(2026, 12, 4)).data_hora.tolist() == ["2026-12-04 10:30"]

    async def nada(caminho, **kw):
        raise RuntimeError("sem resposta")

    monkeypatch.setattr(helpers, "get_nasdaq_data", nada)
    monkeypatch.setattr(calendario.time, "sleep", lambda s: None)
    with pytest.raises(RuntimeError):
        calendario._semana(date(2026, 12, 3), date(2026, 12, 4))


def test_dia_util_vazio_e_pedido_de_novo_e_depois_conta_como_falha(monkeypatch, capsys):
    vazias = {"2026-12-04": 1, "2026-12-05": 9}  # a Nasdaq responde vazio quando recebe muitos pedidos seguidos

    async def falso(caminho, **kw):
        vazias[caminho[-10:]] = vazias.get(caminho[-10:], 0) - 1
        return None if vazias[caminho[-10:]] >= 0 else {"rows": [linha("CPI", "07:00", "Brazil")]}

    monkeypatch.setattr(helpers, "get_nasdaq_data", falso)
    monkeypatch.setattr(calendario, "PAUSA", 0)
    assert calendario._semana(date(2026, 12, 3), date(2026, 12, 4)).data_hora.tolist() == ["2026-12-03 09:00"]
    assert "1 dia(s) sem resposta" in capsys.readouterr().out


def test_calendario_guardado_esta_no_dia_certo():
    d = pd.read_csv(calendario.ARQ_CAL, dtype=str)
    dias = pd.to_datetime(d[d.evento.str.startswith("Initial Jobless Claims") & d.pais.eq("EUA")].data_hora).dt.dayofweek
    assert (dias == 3).mean() > 0.9  # sai na quinta; fora disso, só em semana de feriado
    assert d[d.evento.eq("Nonfarm Payrolls") & d.pais.eq("EUA")].data_hora.str[:4].value_counts().get("2026", 0) >= 9  # o payroll sai às sextas


def test_indice_de_surpresas_para_quando_faltam_divulgacoes():
    dias = list(pd.date_range("2026-01-05", periods=30)) + list(pd.date_range("2026-04-06", periods=30))
    d = pd.DataFrame({"dt": dias, "pais": "EUA", "tipo": "atividade", "surpresa": 1.0, "sinal": 1})
    d = pd.concat([d, d.iloc[:8].assign(pais="Brasil")])  # 8 em 85 dias: não costuma ter o mínimo
    x = calendario_painel.indices(d)
    assert set(x) == {"EUA"}
    v = dict(zip(x["EUA"]["atividade"]["d"], x["EUA"]["atividade"]["v"]))
    assert v["2026-02-03"] == 100 and v["2026-03-16"] is None and v["2026-05-05"] == 100  # o buraco fica vazio, não vira linha reta


def test_ocde_com_resposta_parcial_nao_apaga_o_guardado(monkeypatch, tmp_path):
    f = tmp_path / "cli.csv"
    pd.DataFrame({"mes": ["2014-11-01", "2014-12-01"], "pais": "EUA", "cli": [99.0, 99.1]}).to_csv(f, index=False)
    monkeypatch.setattr(calendario, "ARQ_CLI", f)
    monkeypatch.setattr(calendario, "CLI_PAISES", {"united_states": "EUA"})
    parte = pd.DataFrame({"date": ["1961-01-01", "2014-12-01", "2015-01-01"], "value": [98.0, 99.2, 99.3]}).set_index("date")

    class Falso:  # obb.economy.composite_leading_indicator(...).to_df()
        economy = property(lambda s: s)
        composite_leading_indicator = lambda s, **kw: s  # noqa: E731
        to_df = lambda s: parte  # noqa: E731

    monkeypatch.setattr(calendario, "_obb", Falso)
    calendario.cli()
    d = pd.read_csv(f)
    assert d.mes.tolist() == ["1961-01-01", "2014-11-01", "2014-12-01", "2015-01-01"] and d.cli.tolist() == [98.0, 99.0, 99.2, 99.3]
