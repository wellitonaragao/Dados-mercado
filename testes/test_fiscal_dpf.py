"""Leitura do estoque da DPF: CSV antigo do Tesouro e XLSX atual (desde 2026), com colunas achadas pelo nome."""
import io
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import fiscal  # noqa: E402

LINHAS = [["LFT", "01/03/2029", 1000.5, 10, "10/2026", "Mercado", "DPMFi"],
          ["NTN-B", "15/05/2035", 2000.0, 20, "10/2026", "Banco Central", "DPMFi"]]


def test_csv_antigo_mantem_a_ordem_das_colunas():
    txt = "Titulo;Vencimento;Valor;Quantidade;Mes do Estoque;Carteira;Tipo de Divida\n"
    txt += "LFT;01/03/2029;1000,5;10;10/2026;Mercado;DPMFi\n"
    e = fiscal.ler_estoque_dpf(txt.encode(), "CSV")
    assert list(e.columns) == fiscal.ORDEM_CSV_DPF
    assert e.valor.iloc[0] == pytest.approx(1000.5)


def test_xlsx_com_colunas_em_outra_ordem_e_datas_reais():
    df = pd.DataFrame({"Mês do Estoque": pd.to_datetime(["2026-10-01", "2026-10-01"]), "Tipo Dívida": ["DPMFi", "DPMFi"],
                       "Título": ["LFT", "NTN-B"], "Data Vencimento": pd.to_datetime(["2029-03-01", "2035-05-15"]),
                       "Carteira": ["Mercado", "Banco Central"], "Quantidade": [10, 20], "Valor do Estoque": [1000.5, 2000.0]})
    buf = io.BytesIO()
    df.to_excel(buf, index=False)
    e = fiscal.ler_estoque_dpf(buf.getvalue(), "XLSX")
    assert e.mes.tolist() == ["10/2026", "10/2026"]
    assert e.vencimento.tolist() == ["01/03/2029", "15/05/2035"]
    assert e.titulo.tolist() == ["LFT", "NTN-B"]
    assert e.tipo.tolist() == ["DPMFi", "DPMFi"]
    assert e.valor.tolist() == [1000.5, 2000.0]  # valor numérico não é reinterpretado


def test_xlsx_com_titulo_acima_do_cabecalho():
    corpo = [["Estoque da DPF", None, None, None, None, None, None], [None] * 7,
             ["Titulo", "Vencimento", "Valor", "Quantidade", "Mes", "Carteira", "Tipo Divida"], *LINHAS]
    buf = io.BytesIO()
    pd.DataFrame(corpo).to_excel(buf, index=False, header=False)
    e = fiscal.ler_estoque_dpf(buf.getvalue(), "XLSX")
    assert len(e) == 2 and e.carteira.tolist() == ["Mercado", "Banco Central"]


def test_coluna_que_falta_e_avisada_com_o_cabecalho():
    with pytest.raises(RuntimeError, match="colunas não reconhecidas"):
        fiscal.colunas_dpf(["Titulo", "Valor"])
