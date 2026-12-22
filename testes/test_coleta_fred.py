"""Coleta do FRED: API oficial com chave, CSV do gráfico sem chave, série com falha não trava as outras. Sem internet."""
import sys
from datetime import date
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import comum  # noqa: E402
import macro  # noqa: E402


def test_sem_chave_le_o_csv_do_grafico(monkeypatch):
    monkeypatch.delenv("FRED_API_KEY", raising=False)
    urls = []

    def baixar(u):
        urls.append(u)
        return "observation_date,DGS10\n2026-12-16,4.10\n2026-12-17,.\n2026-12-18,4.15\n"

    df = comum.fred_serie("DGS10", baixar, "2026-12-01")
    assert urls == ["https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=2026-12-01"]
    assert df.data.tolist() == ["2026-12-16", "2026-12-18"]  # dia sem cotação fica ausente
    assert df.valor.tolist() == [4.10, 4.15]


def test_com_chave_usa_a_api_oficial(monkeypatch):
    monkeypatch.setenv("FRED_API_KEY", "abc123")
    urls = []

    def baixar(u):
        urls.append(u)
        return '{"observations": [{"date": "2026-12-17", "value": "."}, {"date": "2026-12-18", "value": "121.5"}]}'

    df = comum.fred_serie("DTWEXBGS", baixar, "2026-12-01")
    assert urls[0].startswith("https://api.stlouisfed.org/fred/series/observations?series_id=DTWEXBGS")
    assert "observation_start=2026-12-01" in urls[0]
    assert df.data.tolist() == ["2026-12-18"]
    assert df.valor.tolist() == [121.5]


def test_chave_nunca_aparece_no_erro(monkeypatch):
    monkeypatch.setenv("FRED_API_KEY", "abc123")

    def baixar(u):
        raise RuntimeError(f"falha ao acessar {u}")

    with pytest.raises(RuntimeError) as e:
        comum.fred_serie("DGS10", baixar)
    assert "abc123" not in str(e.value)
    assert "FRED DGS10" in str(e.value)


def _rodar_externo(monkeypatch, tmp_path, falha):
    monkeypatch.setattr(macro, "PASTA", tmp_path)
    monkeypatch.setattr(macro, "FRED", {"A": "a", "B": "b", "C": "c", "D": "d", "E": "e", "F": "f"})
    chamadas = []

    def fred_serie(cod, baixar, desde):
        chamadas.append(cod)
        if falha(cod):
            raise RuntimeError(f"FRED {cod}: HTTP 403")
        return pd.DataFrame({"data": ["2026-12-18"], "valor": [1.0]})

    monkeypatch.setattr(macro, "fred_serie", fred_serie)
    return chamadas


def test_serie_com_falha_nao_trava_as_outras(monkeypatch, tmp_path):
    chamadas = _rodar_externo(monkeypatch, tmp_path, lambda c: c == "B")
    with pytest.raises(RuntimeError, match="1 de 6 séries"):
        macro.externo(date(2026, 12, 1))
    assert chamadas == ["A", "B", "C", "D", "E", "F"]
    assert sorted(pd.read_csv(tmp_path / "externo_fred.csv").codigo) == ["A", "C", "D", "E", "F"]


def test_tres_falhas_seguidas_param_a_coleta(monkeypatch, tmp_path):
    chamadas = _rodar_externo(monkeypatch, tmp_path, lambda c: c != "A")
    with pytest.raises(RuntimeError, match="parou após 3 falhas seguidas"):
        macro.externo(date(2026, 12, 1))
    assert chamadas == ["A", "B", "C", "D"]  # E e F nem são tentadas
    assert pd.read_csv(tmp_path / "externo_fred.csv").codigo.tolist() == ["A"]


def test_mensais_vem_inteiras_e_diarias_so_o_fim(monkeypatch, tmp_path):
    """O payroll de meses passados é revisado: baixar só o fim misturaria a versão nova com a antiga na variação do mês."""
    monkeypatch.setattr(macro, "PASTA", tmp_path)
    monkeypatch.setattr(macro, "FRED", {"DGS10": "diária", "PAYEMS": "mensal", "NOVA": "ainda sem histórico"})
    pd.DataFrame({"codigo": ["DGS10"] * 3 + ["PAYEMS"] * 3, "serie": "x", "valor": 1.0,
                  "data": ["2026-12-16", "2026-12-17", "2026-12-18", "2026-09-01", "2026-10-01", "2026-11-01"]}).to_csv(tmp_path / "externo_fred.csv", index=False)
    desde = {}

    def fred_serie(cod, baixar, ini):
        desde[cod] = ini
        return pd.DataFrame({"data": ["2026-12-18"], "valor": [1.0]})

    monkeypatch.setattr(macro, "fred_serie", fred_serie)
    macro.externo(date(2026, 10, 20))
    assert desde == {"DGS10": "2026-10-20", "PAYEMS": "1900-01-01", "NOVA": "1900-01-01"}
