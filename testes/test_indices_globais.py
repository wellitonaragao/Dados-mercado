"""Página Índices globais: retornos por prazo e por ano (scripts/indices_globais.py). Dados hipotéticos."""
import sys

import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import indices_globais as ig  # noqa: E402


def _serie():
    d = pd.bdate_range("2022-01-03", "2026-12-22")
    return pd.Series([100.0 if x.year < 2025 else 110.0 if x.year == 2025 else 121.0 for x in d], index=d)


def test_retorno_por_prazo_e_prazo_sem_historico():
    r = ig.retornos(_serie())
    assert r["a"] == pytest.approx(10.0) and r["a1"] == pytest.approx(10.0) and r["a3"] == pytest.approx(21.0)
    assert r["a5"] is None and r["a10"] is None  # a série começa em 2022: prazo maior fica ausente


def test_retorno_de_cada_ano():
    assert ig.anuais(_serie()) == {"2023": 0.0, "2024": 0.0, "2025": 10.0, "2026": 10.0}  # 2022 não tem o fechamento de 2021


def test_indices_estao_na_aba_graficos_e_na_coleta():
    import global_dados as gd
    defs = ig._definicoes()
    coletados = set(gd.ATIVOS) | set(gd.GRAFICOS)
    for i in ig.INDICES:
        assert i in defs and defs[i][3] in coletados, i


def test_montar_deixa_fora_etf_sem_dado(tmp_path):
    (tmp_path / "macro").mkdir()
    d = pd.bdate_range("2025-01-01", "2026-12-22").strftime("%Y-%m-%d")
    pd.DataFrame({"data": d, "ACWI": 100.0}).to_csv(tmp_path / "macro/mercados_globais.csv", index=False)
    pd.DataFrame({"data": [], "ticker": [], "dividendo": []}).to_csv(tmp_path / "macro/mercados_globais_dividendos.csv", index=False)
    pd.DataFrame({"data": d, "codigo": 1, "valor": 5.0}).to_csv(tmp_path / "macro/bcb_sgs.csv", index=False)
    linhas = ig.montar(pasta=tmp_path, com_hedge=())["linhas"]
    assert [x["id"] for x in linhas] == ["acwi"]


def test_protecao_pelo_custo_da_b3_para_onde_a_curva_para(monkeypatch):
    import indice_8020 as ix
    d = pd.bdate_range("2026-01-05", periods=12).strftime("%Y-%m-%d")
    curvas = d[:8]  # a curva da B3 para quatro dias antes das outras séries
    series = {n: pd.Series(5.0, index=d) for n in ("ptax_venda", "cdi_diario", "sofr", "fed_funds")}
    series.update({n: pd.Series(5.0, index=curvas) for n in ("pre_30d", "cupom_limpo_30d")})
    monkeypatch.setattr(ix, "serie", series.__getitem__)
    usd = pd.Series(100.0, index=pd.to_datetime(d))
    assert ig.hedge_real(usd, "misto").index[-1] == pd.Timestamp(d[8])  # o dia seguinte usa a curva de t-1
    assert ig.hedge_real(usd, "sofr").index[-1] == pd.Timestamp(d[-1])
