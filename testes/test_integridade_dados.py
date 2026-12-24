"""Testes de integridade dos dados versionados.

Não alteram nenhum arquivo. Falham quando a base tem duplicidade, datas impossíveis
ou arquivos que não abrem, para que o problema apareça antes de chegar ao site.
"""
import datetime as dt
import json
import sys

import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
from catalogo_series import _data as _data_catalogo  # noqa: E402

CSVS = sorted(
    p for pasta in ("dados", "data") for p in (RAIZ / pasta).rglob("*.csv")
)
JSONS = sorted((RAIZ / "config").rglob("*.json")) + sorted((RAIZ / "dados").glob("*.json"))
# Arquivos em que datas futuras são esperadas (agenda de divulgações).
COM_DATAS_FUTURAS = {"dados/macro/calendario.csv"}

# Taxas do BCE são datadas pelo dia em que passam a valer, até uma semana depois da
# reunião (ex.: decisão de 17/12/2026, vigência em 23/12/2026). Folga de 10 dias só aqui.
# A carteira do Ibovespa é datada pelo próximo pregão; com feriado e fim de semana, fica até 5 dias à frente.
FOLGA_DIAS = {"dados/macro/zona_euro_bce.csv": 10, "dados/b3/ibov_carteira.csv": 7}

# Repetições conhecidas, registradas no diagnóstico (etapa 00) para tratamento na
# etapa 15. Não se apaga dado histórico sem conferir na fonte. O teste falha se
# aparecer repetição nova ou se o número conhecido crescer.
REPETICOES_CONHECIDAS = {
    "dados/macro/focus_inflacao_12m.csv": 2,  # 2014-06-17 e 2014-08-08, IPCA
    "dados/macro/leiloes_tesouro.csv": 2,  # 2009-05-12, NTN-B, 1.ª volta
}


def _rel(p):
    return str(p.relative_to(RAIZ))


def test_ha_dados():
    assert len(CSVS) > 50, "a base de dados parece vazia"


@pytest.mark.parametrize("caminho", CSVS, ids=_rel)
def test_csv_abre_e_tem_linhas(caminho):
    df = pd.read_csv(caminho, low_memory=False)
    assert len(df.columns) >= 2


@pytest.mark.parametrize("caminho", CSVS, ids=_rel)
def test_datas_validas_e_sem_futuro(caminho):
    df = pd.read_csv(caminho, low_memory=False)
    col = next((c for c in ("data", "mes", "trimestre") if c in df.columns), None)  # mês e trimestre desde 19/12/2026
    if col is None or df.empty:
        pytest.skip("sem coluna data, mes ou trimestre")
    if _rel(caminho) in COM_DATAS_FUTURAS:
        pytest.skip("agenda: datas futuras são esperadas")
    if col == "data":
        datas = pd.to_datetime(df[col], errors="coerce", format="mixed")
    else:
        datas = _data_catalogo(df[col], col)  # AAAA-MM ou AAAATT (IBGE), como no catálogo
    invalidas = datas.isna() & df[col].notna()
    assert not invalidas.any(), f"datas inválidas: {df.loc[invalidas, col].head().tolist()}"
    limite = pd.Timestamp(dt.date.today() + dt.timedelta(days=FOLGA_DIAS.get(_rel(caminho), 3)))
    futuras = datas > limite
    assert not futuras.any(), f"datas no futuro na coluna {col}: {df.loc[futuras, col].head().tolist()}"


@pytest.mark.parametrize("caminho", CSVS, ids=_rel)
def test_sem_linhas_duplicadas(caminho):
    df = pd.read_csv(caminho, low_memory=False)
    n = int(df.duplicated().sum())
    assert n <= REPETICOES_CONHECIDAS.get(_rel(caminho), 0), f"{n} linhas repetidas"


@pytest.mark.parametrize("caminho", JSONS, ids=_rel)
def test_json_abre(caminho):
    with open(caminho, encoding="utf-8") as f:
        json.load(f)
