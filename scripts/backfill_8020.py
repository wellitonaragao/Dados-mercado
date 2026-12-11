"""Histórico do índice 80/20 antes de 2010 (rodar uma vez).

A coleta diária (scripts/coletar.py) começou em 2010. Este script baixa, das mesmas fontes, o período de
março de 2008 (início do ETF ACWI) até 31/12/2009 e ACRESCENTA essas datas em data/: ETFs ACWI e AGG
(fechamento bruto, ajustado e dividendos; Yahoo Finance, fonte não oficial), PTAX venda e CDI (BCB SGS 1 e 12)
e Fed Funds efetivo (FRED DFF). Nada já salvo é alterado: só entram datas anteriores a 2010-01-01.
O índice é recalculado depois por scripts/indice_8020.py, que mantém a base 100 em 04/01/2010.

Checagens (se falhar, nada é salvo e o script sai com código 2):
- data repetida;
- buraco de mais de 7 dias úteis em série diária;
- nos primeiros dias de 2010, os fechamentos baixados agora têm de bater com os já salvos (mesma fonte e formato).
Saltos diários grandes (out/2008) são listados para conferência, sem bloquear.

Uso:
  python scripts/backfill_8020.py            # baixa e grava
  python scripts/backfill_8020.py --testar   # só baixa e confere, sem gravar
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coletar as c  # noqa: E402

DESDE = "2008-01-01"     # o ETF ACWI começou a negociar no fim de março de 2008
ATE = c.INICIO           # "2010-01-01": a partir daqui a série já existe
CONFERIR_ATE = "2010-02-01"
DIARIAS = ["etf_acwi_fechamento", "etf_agg_fechamento", "ptax_venda", "cdi_diario"]


def baixar() -> dict[str, pd.Series]:
    d = c.yahoo(DESDE)
    d["ptax_venda"] = c.sgs(1, DESDE)
    d["cdi_diario"] = c.sgs(12, DESDE)
    d["fed_funds"] = c.fred("DFF", DESDE)
    return d


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--testar", action="store_true", help="só baixa e confere, sem gravar")
    a = ap.parse_args()
    dados = baixar()

    erros, avisos, gravar = [], [], {}
    for nome, s in dados.items():
        fonte = c.SERIES[nome][0]
        antigo = c.ler(nome)
        salvo = antigo.set_index("data").valor.astype(float) if len(antigo) else pd.Series(dtype=float)
        s = s.dropna().sort_index()
        if s.index.duplicated().any():
            erros.append(f"{nome}: data repetida no download")
        # conferência com o que já está salvo, no começo de 2010
        if nome in ("etf_acwi_fechamento", "etf_agg_fechamento", "ptax_venda", "cdi_diario"):
            comum = s.index.intersection(salvo.index)
            comum = comum[comum < CONFERIR_ATE]
            if len(comum) == 0:
                erros.append(f"{nome}: sem datas em comum com o arquivo salvo para conferir")
            dif = [(d, float(salvo[d]), float(s[d])) for d in comum
                   if abs(float(salvo[d]) - float(s[d])) > 1e-4 * max(1.0, abs(float(salvo[d])))]
            if dif:
                erros.append(f"{nome}: {len(dif)} datas de jan/2010 não batem com o salvo, ex.: {dif[:3]}")
        novo = s[(s.index < ATE) & ~s.index.isin(salvo.index)]
        if nome in DIARIAS and len(novo) > 1:
            d = pd.to_datetime(novo.index)
            buraco = np.busday_count(d[:-1].values.astype("datetime64[D]"), d[1:].values.astype("datetime64[D]"))
            if buraco.max() > 7:
                i = int(buraco.argmax())
                erros.append(f"{nome}: buraco de {buraco.max()} dias úteis entre {novo.index[i]} e {novo.index[i + 1]}")
        if nome in c.SALTO_MAX and len(novo) > 1:
            r = novo.pct_change().dropna()
            for dt, v in r[r.abs() > c.SALTO_MAX[nome]].items():
                avisos.append(f"{nome}: variação de {v:+.2%} em {dt} (conferir)")
        gravar[nome] = (antigo, pd.DataFrame({"data": novo.index, "valor": novo.values, "fonte": fonte, "data_coleta": c.COLETA}))
        if len(novo):
            print(f"  {nome}: {len(novo)} datas de {novo.index[0]} a {novo.index[-1]}")
        else:
            print(f"  {nome}: nada novo antes de {ATE}")

    for x in avisos:
        print("  aviso:", x)
    if erros:
        msg = "Backfill não gravado.\n\n" + "\n".join(f"- {e}" for e in erros)
        print(msg)
        (c.RAIZ / "erro_coleta.txt").write_text(msg + "\n", encoding="utf-8")
        return 2
    if a.testar:
        print("Teste: nada gravado.")
        return 0
    for nome, (antigo, novo) in gravar.items():
        if len(novo):
            pd.concat([novo, antigo]).sort_values("data").to_csv(c.DADOS / f"{nome}.csv", index=False)
    print("Backfill gravado.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
