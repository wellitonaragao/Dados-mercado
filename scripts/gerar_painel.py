"""Gera docs/index.html, uma página autocontida com os dados embutidos.

Lê dados/resumo_diario.csv (todo o histórico) e as barras de 1 minuto dos últimos
N pregões, que são reduzidas a uma grade de 5 minutos para os gráficos intradiários.

Uso:  python scripts/gerar_painel.py [N_PREGOES_INTRADIA]   (padrão: 60)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados" / "di1"
MODELO = RAIZ / "scripts" / "painel_modelo.html"
SAIDA = RAIZ / "docs" / "index.html"


def grade_5min(arquivo: Path) -> dict:
    b = pd.read_csv(arquivo)
    b["t"] = pd.to_datetime(b.hora, format="%H:%M")
    b["bloco"] = (b.t.dt.floor("5min") + pd.Timedelta(minutes=5)).dt.strftime("%H:%M")
    ult = b.sort_values("t").groupby(["contrato", "bloco"]).fechamento.last().unstack(0).sort_index()
    ult = ult.ffill()  # repete o último negócio; antes do 1º negócio fica vazio
    return {
        "t": list(ult.index),
        "c": {c: [None if pd.isna(v) else round(float(v), 3) for v in ult[c]] for c in ult.columns},
    }


def main(n: int) -> None:
    r = pd.read_csv(DADOS / "resumo_diario.csv", dtype={"data": str})
    datas = sorted(r.data.unique())
    resumo = [
        [x.data, x.contrato, x.vencimento, x.abertura, x.minima, x.maxima, x.ultimo, x.var_bps, x.vwap,
         int(x.negocios), int(x.contratos)]
        for x in r.itertuples(index=False)
    ]
    grade = {}
    for d in datas[-n:]:
        arq = DADOS / "barras_1min" / d[:4] / f"{d}.csv.gz"
        if arq.exists():
            grade[d] = grade_5min(arq)
    dados = {
        "datas": datas,
        "colunas": ["data", "contrato", "vencimento", "abertura", "minima", "maxima", "ultimo", "var_bps",
                    "vwap", "negocios", "contratos"],
        "resumo": resumo,
        "grade": grade,
    }
    html = MODELO.read_text(encoding="utf-8").replace(
        "/*__DADOS__*/null", json.dumps(dados, separators=(",", ":"), ensure_ascii=False))
    SAIDA.parent.mkdir(exist_ok=True)
    SAIDA.write_text(html, encoding="utf-8")
    print(f"Painel gerado: {SAIDA.relative_to(RAIZ)} ({len(datas)} pregões, {len(grade)} com intradiário, "
          f"{SAIDA.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 60)
