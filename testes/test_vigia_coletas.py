"""O relógio das coletas dispara só o que faltou, uma vez, e tenta de novo a rodada que falhou."""
import re
import sys
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import vigia_coletas as v  # noqa: E402

WF = RAIZ / ".github" / "workflows"


def _t(hhmm, dia=21):  # 21/12/2026 é segunda-feira
    h, m = map(int, hhmm.split(":"))
    return datetime(2026, 12, dia, h, m, tzinfo=v.BRT)


def _r(hhmm, modo="", estado="ok", dia=21):
    return {"criada": _t(hhmm, dia), "modo": modo, "estado": estado}


NOITE = {"coleta-diaria.yml": [{"criada": datetime(2026, 12, 18, 21, 35, tzinfo=v.BRT), "modo": "completa", "estado": "ok"}]}  # sexta


def _dia(**diaria):
    base = {"noticias.yml": [_r("08:30"), _r("09:10"), _r("13:10"), _r("20:10")], "leituras-textos.yml": [_r("05:30")],
            "coleta-exterior.yml": [_r("11:31")], **diaria}
    return {**base, "coleta-diaria.yml": NOITE["coleta-diaria.yml"] + base.get("coleta-diaria.yml", [])}


def test_dispara_a_rodada_que_faltou():
    assert v.decidir(_t("08:50"), _dia()) == [("coleta-diaria.yml", "manha")]
    assert v.decidir(_t("08:20"), {**_dia(), "noticias.yml": [_r("08:08")]}) == []  # ainda não é hora


def test_duas_em_atraso_viram_uma_completa():
    assert v.decidir(_t("13:20"), _dia()) == [("coleta-diaria.yml", "completa")]


def test_rodada_feita_ou_em_andamento_nao_repete():
    for estado in ("ok", "andando"):
        assert v.decidir(_t("08:50"), _dia(**{"coleta-diaria.yml": [_r("08:31", "manha", estado)]})) == []
    # a completa vale por qualquer rodada, mas só a que começou depois do horário
    assert v.decidir(_t("13:20"), _dia(**{"coleta-diaria.yml": [_r("12:45", "completa")]})) == []
    assert v.decidir(_t("20:15"), _dia(**{"coleta-diaria.yml": [_r("12:45", "completa"), _r("19:15", "fechamento")]})) \
        == [("coleta-diaria.yml", "completa")]


def test_falha_tenta_mais_uma_vez_e_cancelada_nao_conta():
    um = _dia(**{"coleta-diaria.yml": [_r("08:31", "manha", "falhou")]})
    dois = _dia(**{"coleta-diaria.yml": [_r("08:31", "manha", "falhou"), _r("08:40", "manha", "falhou")]})
    assert v.decidir(_t("08:50"), um) == [("coleta-diaria.yml", "manha")]
    assert v.decidir(_t("08:50"), dois) == []
    canc = _dia(**{"coleta-diaria.yml": [_r("08:31", "manha", "cancelada")] * 3})
    assert v.decidir(_t("08:50"), canc) == [("coleta-diaria.yml", "manha")]


def test_fim_de_semana_so_noticias():
    assert v.decidir(_t("15:00", 19), NOITE) == [("noticias.yml", "")]


def test_noite_que_falhou_e_refeita_no_dia_seguinte():
    canc = {"noticias.yml": [_r("00:10", dia=19)], "coleta-diaria.yml": [{**NOITE["coleta-diaria.yml"][0], "estado": "cancelada"}]}
    assert v.decidir(_t("00:20", 19), canc) == [("coleta-diaria.yml", "completa")]  # sábado: não espera a segunda
    canc["coleta-diaria.yml"].append(_r("00:21", "completa", dia=19))
    assert v.decidir(_t("00:40", 19), canc) == []


def test_agenda_bate_com_os_workflows():
    diaria = (WF / "coleta-diaria.yml").read_text(encoding="utf-8")
    opcoes = set(re.search(r"options: \[([^\]]+)\]", diaria).group(1).split(", "))
    assert {m for wf, m, _ in v.AGENDA if wf == v.DIARIA} <= opcoes
    nomes = set()
    for wf in {v.NOTICIAS, *(a[0] for a in v.AGENDA)}:
        txt = (WF / wf).read_text(encoding="utf-8")
        assert "workflow_dispatch:" in txt, wf
        nomes.add(re.search(r"^name: (.+)$", txt, re.M).group(1))
    relogio = (WF / v.RELOGIO).read_text(encoding="utf-8")
    assert set(re.findall(r'^      - "([^"]+)"$', relogio, re.M)) == nomes  # os nomes de workflow_run são os atuais
