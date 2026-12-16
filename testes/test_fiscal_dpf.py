"""Estoque da DPF: meses novos vêm do anexo 2.4 do RMD e o histórico guardado não muda."""
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import fiscal  # noqa: E402

SERIES = {"Câmbio": 30.0, "Índice Preços": 230.0, "Prefixado": 210.0, "Taxa Flutuante": 520.0, "Demais": 10.0}


def _rmd(meses):
    linhas = []
    for m in meses:
        for s, v in SERIES.items():
            linhas.append(("2.4", m, s, v, "R$ bilhões"))
            linhas.append(("2.4", m, f"{s} (%)", v / 10, "%"))
        linhas.append(("3.7", m, "DPF", 4.1, "anos"))  # outra tabela, ignorada
    return pd.DataFrame(linhas, columns=["tabela", "data", "serie", "valor", "unidade"])


def test_total_e_composicao_do_rmd():
    d = fiscal.dpf_do_rmd(_rmd(["2026-10-01"]))
    r = d.loc["2026-10-01"]
    assert r.total_bi == pytest.approx(1000.0)            # 30 + 230 + 210 + 520 + 10
    assert r["pct_Selic (LFT)"] == pytest.approx(52.0)    # 520 / 1000
    assert r["pct_Inflação (NTN-B)"] == pytest.approx(23.0)
    assert r["pct_Outros"] == pytest.approx(1.0)
    soma = sum(r[c] for c in fiscal.RMD_DPF.values())
    assert soma == pytest.approx(100.0)


def test_mes_com_serie_faltando_nao_vira_zero():
    x = _rmd(["2026-09-01", "2026-10-01"])
    x = x[~((x.data == "2026-10-01") & (x.serie == "Demais"))]
    assert list(fiscal.dpf_do_rmd(x).index) == ["2026-09-01"]


def test_serie_renomeada_avisa():
    x = _rmd(["2026-10-01"]).replace({"serie": {"Taxa Flutuante": "Selic"}})
    with pytest.raises(ValueError, match="Taxa Flutuante"):
        fiscal.dpf_do_rmd(x)


def test_juntar_so_acrescenta_meses_novos():
    antigo = pd.DataFrame({"total_bi": [900.0], "prazo_medio_anos": [5.8], "vence_12m_pct": [17.0],
                           "pct_Selic (LFT)": [50.0]}, index=pd.Index(["2026-09-01"], name="mes"))
    novo = fiscal.dpf_do_rmd(_rmd(["2026-09-01", "2026-10-01"]))
    j = fiscal.juntar_dpf(antigo, novo)
    assert list(j.index) == ["2026-09-01", "2026-10-01"]
    assert j.loc["2026-09-01", "total_bi"] == 900.0          # mês guardado não é trocado
    assert j.loc["2026-09-01", "prazo_medio_anos"] == 5.8
    assert pd.isna(j.loc["2026-10-01", "prazo_medio_anos"])   # sem prazo no RMD 2.4: fica vazio
    assert j.loc["2026-10-01", "total_bi"] == pytest.approx(1000.0)
    assert list(j.columns)[:4] == list(antigo.columns)


def test_prazo_e_vencimentos_oficiais_do_rmd():
    import fiscal_painel
    linhas = [("2.4", "2026-09-01", "Prefixado", 300.0), ("2.4", "2026-09-01", "Prefixado (%)", 30.0),
              ("2.4", "2026-09-01", "Câmbio", 700.0),
              ("3.3", "2026-09-01", "Prefixado", 150.0), ("3.3", "2026-09-01", "Câmbio", 50.0),
              ("3.3", "2026-09-01", "Câmbio (%)", 25.0),
              ("3.7", "2026-09-01", "DPF", 4.1), ("3.7", "2026-09-01", "LFT", 2.0),
              # outubro sem o anexo 3.3 completo: a parcela fica vazia, o prazo continua
              ("2.4", "2026-10-01", "Prefixado", 310.0), ("2.4", "2026-10-01", "Câmbio", 700.0),
              ("3.3", "2026-10-01", "Prefixado", 160.0), ("3.7", "2026-10-01", "DPF", 4.0)]
    rmd = pd.DataFrame(linhas, columns=["tabela", "data", "serie", "valor"])
    of = fiscal_painel.prazo_vencimentos_rmd(rmd)
    assert of.loc["2026-09-01", "prazo_medio_anos"] == 4.1
    assert of.loc["2026-09-01", "vence_12m_pct"] == pytest.approx(200 / 1000 * 100)   # (150 + 50) / (300 + 700)
    assert of.loc["2026-10-01", "prazo_medio_anos"] == 4.0
    assert pd.isna(of.loc["2026-10-01", "vence_12m_pct"])
