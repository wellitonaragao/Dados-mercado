"""Dados que faltavam no site (22/12/2026): EUA depois do BIS e nome único das séries do FRED."""
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import comum  # noqa: E402
import global_painel as gp  # noqa: E402
import macro  # noqa: E402


def test_eua_depois_do_bis_vem_do_cpi_sem_ajuste(tmp_path):
    pd.DataFrame({"pais": ["US", "BR"], "mes": ["2026-09-01", "2026-10-01"], "inflacao": [3.7, 4.6]}).to_csv(tmp_path / "inflacao_paises.csv", index=False)
    meses = ["2025-09-01", "2025-11-01", "2026-09-01", "2026-10-01", "2026-11-01"]  # out/2025 não existe
    pd.DataFrame({"codigo": "CPIAUCNS", "serie": "x", "data": meses, "valor": [300.0, 300.0, 311.0, 312.0, 309.0]}).to_csv(tmp_path / "externo_fred.csv", index=False)
    d = comum.inflacao_paises(tmp_path)
    us = d[d.pais == "US"]
    assert us.mes.tolist() == ["2026-09-01", "2026-11-01"]  # o BIS manda em set/26; out/26 não tem base de comparação
    assert us.inflacao.tolist() == [3.7, 3.0]


def test_serie_do_fred_tem_um_nome_so(tmp_path):
    f = tmp_path / "externo_fred.csv"
    pd.DataFrame({"codigo": ["WTREGEN", "WTREGEN"], "serie": ["nome antigo", macro.FRED["WTREGEN"]], "data": ["2026-10-21", "2026-10-28"], "valor": [1, 2]}).to_csv(f, index=False)
    macro._nomes_atuais(f)
    assert set(pd.read_csv(f).serie) == {macro.FRED["WTREGEN"]}


def test_mes_com_buraco_nao_entra_no_total():
    datas = pd.Series(["2026-09-29", "2026-10-06", "2026-10-13", "2026-11-30", "2026-12-07", "2026-12-14"])
    assert gp.meses_incompletos(datas) == {pd.Timestamp("2026-10-01"), pd.Timestamp("2026-11-01")}


def test_mes_que_o_bis_nao_tem_vem_da_fonte_mais_rapida(tmp_path):
    pd.DataFrame({"pais": ["DE", "BR", "AU", "AU"], "mes": ["2026-10-01", "2026-10-01", "2024-12-01", "2026-09-01"],
                  "inflacao": [2.8, 4.6, 2.4, 3.9]}).to_csv(tmp_path / "inflacao_paises.csv", index=False)
    pd.DataFrame({"pais": ["DE", "DE", "AU", "AU"], "mes": ["2026-10-01", "2026-11-01", "2026-09-01", "2026-10-01"],
                  "inflacao": [9.9, 2.6, 4.3, 4.9]}).to_csv(tmp_path / "inflacao_ocde.csv", index=False)
    pd.DataFrame({"codigo": 13522, "serie": "IPCA", "data": ["2026-11-01"], "valor": [4.82]}).to_csv(tmp_path / "bcb_sgs.csv", index=False)
    d = comum.inflacao_paises(tmp_path)
    s = {p: dict(zip(g.mes, g.inflacao)) for p, g in d.groupby("pais")}
    assert s["DE"] == {"2026-10-01": 2.8, "2026-11-01": 2.6}  # onde há BIS, vale o BIS
    assert s["BR"]["2026-11-01"] == 4.82
    assert s["AU"] == {"2024-12-01": 2.4, "2026-09-01": 4.3, "2026-10-01": 4.9}  # o BIS repete o trimestre: vale a OCDE


def test_ler_bis_filtra_dimensoes_e_periodos():
    import io
    import zipfile
    txt = "FREQ,Frequency,REF_AREA,2026-09,2026-10,2026-10-15\nM,Monthly,BR,1.5,NaN,\nM,Monthly,US,2,3,\nD,Daily,BR,9,9,9\n"
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("x.csv", txt)
    d = comum.ler_bis(b.getvalue(), "2026-09", FREQ="M", REF_AREA="BR+US")
    assert d.values.tolist() == [["M", "BR", "2026-09", 1.5], ["M", "US", "2026-09", 2.0], ["M", "US", "2026-10", 3.0]]
    import pytest
    with pytest.raises(RuntimeError):
        comum.ler_bis(b.getvalue(), "2026-09", PAIS="BR")
