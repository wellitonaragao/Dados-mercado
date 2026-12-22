"""O dia ainda incompleto na CVM não pode entrar como captação zero."""
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from cvm_fluxos import sem_dias_parciais  # noqa: E402


def _dia(data, fundos):
    return {"data": data, "grupo": "Renda fixa", "captacao": 1.0, "resgate": 1.0, "liquida": 0.0, "pl": 1.0, "fundos": fundos}


def test_dia_parcial_no_fim_sai():
    df = pd.DataFrame([_dia("2026-12-08", 4000), _dia("2026-12-09", 3900), _dia("2026-12-10", 3950), _dia("2026-12-11", 26)])
    assert list(sem_dias_parciais(df).data) == ["2026-12-08", "2026-12-09", "2026-12-10"]


def test_primeiro_dia_do_mes_parcial_sai():
    dez = [_dia(f"2026-12-{d:02d}", 4000) for d in range(1, 31)]
    assert sem_dias_parciais(pd.DataFrame([*dez, _dia("2027-01-04", 120)])).data.max() == "2026-12-30"


def test_feriado_no_meio_fica():
    # feriados têm poucos fundos de verdade e não podem sumir da base
    df = pd.DataFrame([_dia("2026-12-08", 4000), _dia("2026-12-09", 30), _dia("2026-12-10", 3950)])
    assert len(sem_dias_parciais(df)) == 3

