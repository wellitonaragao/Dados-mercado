"""Índice 80/20 (scripts/indice_8020.py): contas à mão num caso pequeno, sem ler os arquivos de dados."""
import sys

import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import indice_8020 as ix  # noqa: E402

DIAS = ["2026-01-28", "2026-01-29", "2026-01-30", "2026-02-02", "2026-02-03"]  # 30/01 é o último dia útil de janeiro


def _series(acwi, agg=(100,) * 5, cdi=0.0, sofr=0.0):
    s = lambda v: pd.Series(list(v), index=DIAS, dtype=float)  # noqa: E731
    vazia = pd.Series(dtype=float, index=pd.Index([], dtype=object))
    return {"etf_acwi_fechamento": s(acwi), "etf_acwi_dividendos": vazia, "etf_agg_fechamento": s(agg),
            "etf_agg_dividendos": vazia, "ptax_venda": s([5.0] * 5), "cdi_diario": s([cdi] * 5),
            "sofr": s([sofr] * 5), "fed_funds": vazia}


def _indice(monkeypatch, **kw):
    dados = _series(**kw)
    monkeypatch.setattr(ix, "serie", lambda nome: dados[nome])
    return ix.calcular().indice.round(6)


def test_tudo_parado_indice_fica_em_100(monkeypatch):
    assert (_indice(monkeypatch, acwi=[100] * 5) == 100).all()


def test_rebalanceamento_no_fim_do_mes(monkeypatch):
    # ACWI +10% em 29/01 e em 02/02; AGG parado; CDI e SOFR zero.
    # 29/01: 80 × 1,1 + 20 = 108. Fim de janeiro: volta a 80/20 (86,4 + 21,6).
    # 02/02: 86,4 × 1,1 + 21,6 = 116,64 (sem rebalancear seria 88 × 1,1 + 20 = 116,8).
    i = _indice(monkeypatch, acwi=[100, 110, 110, 121, 121])
    assert list(i) == pytest.approx([100, 108, 108, 116.64, 116.64], abs=1e-6)


def test_hedge_rende_cdi_menos_sofr(monkeypatch):
    # AGG parado, CDI 0,05% ao dia, SOFR zero: a parte de renda fixa rende o CDI do dia anterior.
    # 29/01: 80 + 20 × 1,0005 = 100,01.
    i = _indice(monkeypatch, acwi=[100] * 5, cdi=0.05)
    assert i.iloc[1] == pytest.approx(100.01, abs=1e-6)
    # Com SOFR de 360% a.a. e 1 dia corrido, o custo do hedge (1 + 3,6 × 1/360 = 1,01) anula 1% do CDI.
    i = _indice(monkeypatch, acwi=[100] * 5, cdi=1.0, sofr=360.0)
    assert i.iloc[1] == pytest.approx(100.0, abs=1e-6)
