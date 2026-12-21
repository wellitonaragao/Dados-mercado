"""Revisão de 21/12/2026: erros de cálculo achados na conferência do site, um teste para cada um."""
import re
import sys
from datetime import datetime

import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import bolsa_painel as bp  # noqa: E402
import calendario_painel as cp  # noqa: E402
import fiscal  # noqa: E402
import global_dados as gd  # noqa: E402
import global_painel as gp  # noqa: E402
import indicadores_proprios as ip  # noqa: E402
import indice_8020 as ix  # noqa: E402
import macro_painel as mp  # noqa: E402
import retorno_esperado as re_  # noqa: E402
from comum import var_meses  # noqa: E402


def _indice_mensal(falta=None):
    """Índice que sobe 1% ao mês; `falta` tira um mês, como o CPI dos EUA de out/2025."""
    d = pd.date_range("2024-01-01", "2026-11-01", freq="MS")
    s = pd.Series([100 * 1.01 ** i for i in range(len(d))], index=d)
    return s.drop(pd.Timestamp(falta)) if falta else s


def test_variacao_em_12_meses_segue_o_calendario_quando_falta_um_mes():
    certo = (1.01 ** 12 - 1) * 100
    v = var_meses(_indice_mensal("2025-10-01"))
    assert v[pd.Timestamp("2026-09-01")] == pytest.approx(certo)     # contando linhas daria 13 meses
    assert pd.Timestamp("2026-10-01") not in v.index                 # sem out/2025 não há comparação em 12 meses
    assert v.iloc[-1] == pytest.approx(certo)
    a = gp.anualizada_3m(_indice_mensal("2025-10-01"))
    assert a[pd.Timestamp("2025-12-01")] == pytest.approx(certo) and pd.Timestamp("2026-01-01") not in a.index


def test_regime_com_mes_sem_inflacao_compara_meses_certos():
    m = pd.period_range("2024-01", "2026-06", freq="M")
    inf = pd.Series([float(i) for i in range(len(m))], index=m)  # sobe 1 ponto por mês
    cli = pd.Series(100.0, index=m)
    d = ip._regime_pais(cli, inf.drop(pd.Period("2025-10", "M")), 0.1, 0.1, 2)
    assert pd.Period("2025-10", "M") not in d.index
    assert d.dinf[pd.Period("2026-06", "M")] == pytest.approx(3.0)


def _opcoes(monkeypatch, precos):
    c = pd.DataFrame([{"data": "2026-12-18", "reuniao_mes": r, "variacao_bps": b, "media": p, "ultimo": p} for r, b, p in precos])
    monkeypatch.setattr(mp, "ler_b3", lambda nome: c)
    monkeypatch.setattr(mp, "ler", lambda nome: pd.DataFrame())
    t = mp.copom_probabilidades()
    return pd.DataFrame(t["linhas"], columns=t["colunas"]).set_index(["reuniao_mes", "variacao_bps"]).prob


def test_opcoes_de_copom_so_somam_100_com_preco_de_quase_todas_as_decisoes(monkeypatch):
    p = _opcoes(monkeypatch, [("2027-01", 0, 92.0), ("2027-01", -25, 3.0), ("2027-03", 0, 69.0)])
    assert p[("2027-01", 0)] == pytest.approx(92 / 95 * 100)
    assert p[("2027-03", 0)] == pytest.approx(69.0)  # uma opção só: antes virava 100% de manutenção


def test_datas_do_copom_vem_do_calendario_oficial():
    r = mp.reunioes(pd.DataFrame({"data": ["2026-01-28", "2026-12-09"]}))
    assert r[(2027, 1)] == "2027-01-27" and r[(2027, 8)] == "2027-12-08"


def test_indice_8020_corrige_dividendo_atrasado_e_guarda_o_valor_antigo(monkeypatch, tmp_path):
    dias = ["2026-10-01", "2026-12-01", "2026-12-02"]
    pd.DataFrame({"data": dias[:2], "valor": [90.0, 100.0], "fonte": "x", "data_coleta": "2026-12-02"}).to_csv(tmp_path / f"{ix.ARQ}.csv", index=False)
    monkeypatch.setattr(ix, "DADOS", tmp_path)
    monkeypatch.setattr(ix, "ler", lambda nome: pd.read_csv(tmp_path / f"{nome}.csv", dtype={"data": str}))
    ix.gravar(pd.DataFrame({"indice": [91.0, 100.07, 101.0]}, index=dias))
    novo = pd.read_csv(tmp_path / f"{ix.ARQ}.csv").set_index("data").valor
    assert list(novo) == [90.0, 100.07, 101.0]  # out/2026 já saiu da janela: só registra
    rev = pd.read_csv(tmp_path / "revisoes.csv")
    assert list(rev.valor_salvo) == [90.0, 100.0]


def test_retorno_esperado_nao_pula_o_ano_na_virada(monkeypatch):
    F = {(i, a): v for i, v in (("Selic", 12.0), ("IPCA", 4.0), ("Câmbio", 5.5)) for a in range(2027, 2032)}
    monkeypatch.setattr(re_, "_focus", lambda: ("2027-01-08", F))
    monkeypatch.setattr(re_, "_fim_de_ano", lambda cod, ano: {432: 14.0, 1: 5.0}[cod])
    m = re_.montar()
    assert m["anos"][0] == 2027
    cdi = next(p["v"] for p in m["macro"] if p["nome"].startswith("CDI"))
    assert cdi[0] == pytest.approx((14.0 + 12.0) / 2 - re_.SPREAD_SELIC_CDI, abs=0.01)


def test_preco_do_meio_do_pregao_nao_vira_fechamento():
    f = pd.DataFrame({"^BVSP": [1.0, 2.0]}, index=["2026-12-18", "2026-12-21"])
    assert list(gd.sem_pregao_aberto(f, datetime(2026, 12, 21, 13, 42)).index) == ["2026-12-18"]
    assert list(gd.sem_pregao_aberto(f, datetime(2026, 12, 21, 19, 5)).index) == ["2026-12-18", "2026-12-21"]


@pytest.mark.parametrize("frase", [
    "estabilizar a dívida no nível de 2025 (78,2% do PIB) exigiria superávit primário do setor público de 2,7% do PIB ao ano",
    "O resultado primário necessário para estabilizar a dívida bruta, em proporção do PIB, passou de superávit de 2,1% do PIB, em junho, "
    "para superávit de 2,7% do PIB na revisão atual"])
def test_ifi_le_a_redacao_de_dezembro_de_2026(frase):
    m = next(m for p in fiscal.RE_IFI for m in [re.search(p, frase)] if m)
    assert m.group(1) == "2,7"


def test_calendario_esconde_consenso_em_outra_base_e_traduz(monkeypatch, tmp_path):
    arq = tmp_path / "cal.csv"
    pd.DataFrame({"data_hora": ["2026-12-17 04:00", "2026-12-17 05:30"], "pais": ["Reino Unido", "Alemanha"],
                  "evento": ["CPI", "HCOB Germany Manufacturing PMI"], "anterior": ["0.5%", "55.1"], "consenso": ["3.7%", "54.8"],
                  "resultado": ["-0.3%", "52.1"]}).to_csv(arq, index=False)
    monkeypatch.setattr(cp, "ARQ_CAL", arq)
    cpi, pmi = cp.semana(cp.ler(), pd.Timestamp("2026-12-18"))
    assert cpi[4] == "" and cpi[6] == ""  # 3,7% em 12 meses ao lado de −0,3% no mês não é consenso
    assert pmi[2] == "PMI da indústria" and pmi[6] == "-2,7"
    assert cp.fmt_surpresa(pd.Series({"surpresa": -0.03, "resultado": "104.12"})) == "0,0"


def test_fundos_de_acoes_deixam_de_fora_o_mes_em_andamento(monkeypatch, tmp_path):
    dias = list(pd.bdate_range("2026-11-03", "2026-12-17").strftime("%Y-%m-%d"))
    (tmp_path / "dados" / "macro").mkdir(parents=True)
    pd.DataFrame({"data": dias, "grupo": "Ações", "liquida": 100.0, "pl": 1000.0, "fundos": 2000}).to_csv(
        tmp_path / "dados" / "macro" / "cvm_fluxo_fundos.csv", index=False)
    monkeypatch.setattr(bp, "RAIZ", tmp_path)
    assert bp.fundos_acoes()["m"] == ["2026-11-01"]  # dezembro só tem dados até o dia 17


def test_prefixado_de_10_anos_sai_da_curva_do_dia_quando_a_anbima_nao_publica_o_vertice():
    e = pd.read_csv(RAIZ / "dados" / "anbima" / "ettj.csv", dtype={"data": str})
    v = e.dias_uteis == 2520
    pub = e[v & e.nominal.notna()]
    x = e.copy()
    x.loc[pub.index, ["nominal", "implicita"]] = float("nan")  # apaga o que a ANBIMA publicou e refaz
    c = mp.completar_ettj(x)
    assert (c.loc[pub.index, "nominal"] - pub.nominal).abs().max() < 0.0002
    assert (c.loc[pub.index, "implicita"] - pub.implicita).abs().max() < 0.0005
    assert c.loc[v, "nominal"].notna().all()
