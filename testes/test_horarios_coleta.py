"""Cada horário da coleta diária cai numa rodada conhecida, e as rodadas curtas só pedem bases que existem."""
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import rotina  # noqa: E402

WF = (RAIZ / ".github" / "workflows" / "coleta-diaria.yml").read_text(encoding="utf-8")


def _crons():
    return re.findall(r'-\s*cron:\s*"([^"]+)"', WF)


def _casos():
    bloco = WF.split('case "${{ inputs.modo || github.event.schedule }}" in', 1)[1].split("esac", 1)[0]
    casos = {}
    for padroes, modo, bases in re.findall(r'^\s*([^)\n]+)\)\s*modo=(\S+);\s*bases="([^"]*)"', bloco, re.M):
        for p in re.findall(r'"([^"]+)"|(\*)', padroes):
            casos[p[0] or "*"] = (modo, bases.split())
    return casos


def test_todo_horario_tem_rodada():
    casos = _casos()
    assert "*" in casos and casos["*"] == ("completa", [])
    curtas = [c for c in casos if c != "*"]
    assert set(curtas) <= set(_crons())          # nenhum caso esquecido depois de mudar um horário
    assert len(_crons()) - len(curtas) == 2      # só as duas rodadas completas caem no caso geral


def test_rodadas_curtas_pedem_bases_validas():
    for modo, bases in _casos().values():
        assert set(bases) <= set(rotina.BASES), (modo, bases)


def test_fechamento_tem_ntnb_e_b3():
    fech = {b for m, bs in _casos().values() if m == "fechamento" for b in bs}
    assert {"titulos_publicos", "di1", "dap", "ajustes_b3"} <= fech
