"""Histórico das probabilidades dos cenários da aba Posicionamento (config/analise.json).

Grava uma linha por data de 'atualizado_em' em dados/cenario/probabilidades.csv (data, cenário, probabilidade e título).
Roda na coleta diária (macro.atualizar), que grava os dados no repositório; o gerador da página junta o arquivo
com o config do dia, para a página mostrar a análise mais recente mesmo antes da coleta seguinte.
"""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
ARQ = RAIZ / "dados" / "cenario" / "probabilidades.csv"
CFG = RAIZ / "config" / "analise.json"
COLS = ["data", "cenario", "prob", "titulo"]


def linhas_do_config(cfg: dict) -> pd.DataFrame:
    data = str(cfg.get("atualizado_em") or "")[:10]
    lin = [{"data": data, "cenario": c.get("nome"), "prob": float(c["prob"]), "titulo": c.get("titulo", "")}
           for c in cfg.get("cenarios", []) if c.get("prob") is not None]
    return pd.DataFrame(lin, columns=COLS) if data and lin else pd.DataFrame(columns=COLS)


def combinar(antigo: pd.DataFrame, novo: pd.DataFrame) -> pd.DataFrame:
    """O config do dia substitui as linhas da mesma data (a análise pode ser revista no mesmo dia)."""
    if novo.empty:
        return antigo
    base = antigo[~antigo.data.isin(novo.data.unique())] if len(antigo) else antigo
    return pd.concat([base, novo], ignore_index=True).sort_values(["data", "cenario"]).reset_index(drop=True)


def ler() -> pd.DataFrame:
    return pd.read_csv(ARQ, dtype={"data": str}) if ARQ.exists() else pd.DataFrame(columns=COLS)


def atualizar() -> pd.DataFrame:
    cfg = json.loads(CFG.read_text(encoding="utf-8")) if CFG.exists() else {}
    df = combinar(ler(), linhas_do_config(cfg))
    if len(df):
        ARQ.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(ARQ, index=False)
    return df


def para_pagina() -> dict:
    """Histórico (arquivo + config do dia) no formato da página: datas e uma lista de probabilidades por cenário."""
    cfg = json.loads(CFG.read_text(encoding="utf-8")) if CFG.exists() else {}
    df = combinar(ler(), linhas_do_config(cfg))
    if df.empty:
        return {}
    ordem = [c.get("nome") for c in cfg.get("cenarios", [])] or list(dict.fromkeys(df.cenario))
    tab = df.pivot_table(index="data", columns="cenario", values="prob", aggfunc="last").sort_index()
    return {"d": list(tab.index), "cenarios": [[c, [None if pd.isna(v) else float(v) for v in tab[c]]] for c in ordem if c in tab]}


if __name__ == "__main__":
    print(atualizar().tail(9).to_string())
