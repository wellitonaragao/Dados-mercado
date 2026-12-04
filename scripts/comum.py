"""Funções e caminhos usados por todos os coletores."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
BRUTOS = RAIZ / "brutos"


def hoje_brasilia() -> date:
    return datetime.now(timezone(timedelta(hours=-3))).date()


def dias_uteis(ini: date, fim: date) -> list[date]:
    """Dias de segunda a sexta (feriados são detectados pela ausência de dados)."""
    out, d = [], ini
    while d <= fim:
        if d.weekday() < 5:
            out.append(d)
        d += timedelta(days=1)
    return out


def gravar_csv(caminho: Path, novo: pd.DataFrame, chaves: list[str], ordem: list[str]) -> None:
    """Acrescenta `novo` ao CSV, trocando as linhas que tenham os mesmos valores em `chaves`."""
    caminho.parent.mkdir(parents=True, exist_ok=True)
    if caminho.exists():
        antigo = pd.read_csv(caminho, dtype={"data": str})
        valores = set(map(tuple, novo[chaves].astype(str).values))
        manter = [tuple(x) not in valores for x in antigo[chaves].astype(str).values]
        novo = pd.concat([antigo[manter], novo], ignore_index=True)
    novo.sort_values(ordem).to_csv(caminho, index=False)


def datas_no_csv(caminho: Path) -> set[str]:
    if not caminho.exists():
        return set()
    return set(pd.read_csv(caminho, usecols=["data"], dtype={"data": str}).data)
