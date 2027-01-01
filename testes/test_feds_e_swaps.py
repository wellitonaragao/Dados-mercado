"""Coleta e contas dos Feds regionais e dos swaps em reais (sem internet: amostras montadas à mão)."""
import pandas as pd
import pytest

import feds_painel
import openbb_eua


def test_swaps_viram_uma_linha_por_prazo():
    t = pd.DataFrame({"as_of_date": ["2026-12-30"], "tenor": ["2Y"], "tenor_days": [730], "rate": [13.1628], "min_rate": [13.1205], "max_rate": [13.5],
                      "num_trades": [16], "total_notional": [2.151e9]})
    assert openbb_eua.ler_swaps(t).iloc[0].tolist() == ["2026-12-30", "2Y", 730, 13.1628, 13.1205, 13.5, 16, 2.151e9]


def test_dia_sem_negocio_nao_derruba_e_nenhum_dia_falha(monkeypatch):
    class Sem:
        class cftc:
            @staticmethod
            def ois_curve(**_):
                raise ValueError("vazio")
    monkeypatch.setattr(openbb_eua, "_obb", lambda: Sem)
    with pytest.raises(RuntimeError, match="nenhum dia respondeu"):
        openbb_eua.swaps()


def test_soma_dos_dealers_sem_parcela_fica_ausente():
    cols = {c for cs in openbb_eua.DEALERS.values() for c in cs}
    t = pd.DataFrame({c: [1.0, 1.0] for c in cols}).assign(data=["2021-12-29", "2022-01-05"])
    t.loc[0, "coupons_gt_21_years"] = None
    r = pd.concat(openbb_eua.ler_dealers(t))
    assert r[r.codigo == "DEALERS_ACIMA_11"][["data", "valor"]].values.tolist() == [["2022-01-05", 2.0]]


def test_pesquisa_usa_so_o_painel_conjunto_e_vira_percentual():
    linhas = [("Combined", a, v) for a, v in (("pctl25", .0413), ("pctl50", .0438), ("pctl75", .0463))] + [("Dealer", "pctl50", .09)]
    t = pd.DataFrame([{"date": "2026-11-24", "panel_type": p, "question_tag": "fftr_pathofmodes", "aggregation": a, "aggregation_value": v,
                       "horizon_date": "2027-12-31"} for p, a, v in linhas])
    assert openbb_eua.ler_pesquisa(t).values.tolist() == [["2026-11-24", "juro", "2027-12-31", 4.13, 4.38, 4.63]]


def test_swap_contra_di_no_mesmo_prazo():
    """Curva de DI toda a 13%: qualquer prazo dá 13%, e o swap a 12,90% fica 10 bps abaixo."""
    aj = pd.DataFrame({"data": "2026-12-30", "contrato": ["DI1F28", "DI1F29", "DI1F30", "DI1F32"],
                       "vencimento": ["2028-01-01", "2029-01-01", "2030-01-01", "2032-01-01"], "taxa_ajuste": 13.0})
    sw = pd.DataFrame({"data": ["2026-12-30"] * 2, "prazo": ["2Y", "8Y"], "dias": [730, 2922], "taxa": [12.9, 13.0], "negocios": 1, "volume": 1.0})
    t = feds_painel.comparar_swaps(sw, aj)
    assert t.prazo.tolist() == ["2Y"]  # 8 anos passa do último vencimento: fica sem comparação
    assert t.dif.iloc[0] == pytest.approx(-10, abs=1e-6)


def test_dados_guardados_geram_as_secoes():
    f, s = feds_painel.montar_feds(), feds_painel.swaps()
    assert len(f["inflacao"]["quadro"]) == 8 and f["pesquisa"]["juro"] and f["dealers"]["total"]["d"][0] >= "2022-01-01"
    assert s["curva"] and all(abs(r[4]) <= 50 for r in s["curva"])


def test_dealers_acha_o_comando_nas_duas_areas_do_openbb():
    from types import SimpleNamespace as N
    com_economia = N(economy=N(primary_dealer_positioning=lambda provider: provider), federal_reserve=N(ny=N()))
    sem_economia = N(federal_reserve=N(ny=N(primary_dealer_positioning=lambda: "ny")))
    assert (openbb_eua._posicao_dos_dealers(com_economia), openbb_eua._posicao_dos_dealers(sem_economia)) == ("federal_reserve", "ny")
