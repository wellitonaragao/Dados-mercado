"""Erros achados na revisão da página em 24/12/2026: cada um vira teste para não voltar."""
from __future__ import annotations

import sys
from pathlib import Path
from types import SimpleNamespace

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import calendario_painel as cp  # noqa: E402
import gerar_painel as gp  # noqa: E402


def _ev(evento, ant, cons, res):
    return SimpleNamespace(evento=evento, anterior=ant, consenso=cons, resultado=res)


def test_nucleo_do_pce_mensal_anual_e_trimestral_tem_nomes_diferentes():
    nomes = {cp.rotulo(_ev("Core PCE Price Index", "0.2%", "0.2%", "0.1%")), cp.rotulo(_ev("Core PCE Price Index", "2.9%", "2.8%", "2.8%")),
             cp.rotulo(_ev("Core PCE Prices", "2.60%", "2.90%", "2.90%"))}
    assert len(nomes) == 3 and all(n.startswith("Núcleo do PCE") for n in nomes)


def test_yield_do_irfm_some_so_no_primeiro_dia_util_do_trimestre():
    datas = ["2026-03-30", "2026-03-31", "2026-04-01", "2026-04-02", "2026-04-06"]
    df = pd.DataFrame([(d, i, y) for i, ys in {"IRF-M": [13.9, 13.95, 12.89, 13.97, 13.0], "IMA-B": [7.5, 7.5, 6.5, 7.5, 7.5]}.items()
                       for d, y in zip(datas, ys)], columns=["data", "indice", "yield"])
    m = gp._yield_de_vencimento(df)
    assert df[m].values.tolist() == [["2026-04-01", "IRF-M", 12.89]]  # a queda de 06/04 é de mercado e o IMA-B fica como está


def test_nucleos_sao_os_mesmos_sete_nas_duas_paginas():
    import economia_painel as ep
    import macro_painel as mp
    assert set(mp.NUCLEOS) == set(ep.NUCLEOS)
