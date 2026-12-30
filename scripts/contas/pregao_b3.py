"""Pregões da B3: o próximo dia de negociação e os ajustes dos dois últimos, para a página medir a variação ao vivo."""
from __future__ import annotations

import numpy as np
import pandas as pd

import macro_painel
from comum import DADOS, bloco


def proximo_pregao_b3(d: str) -> str:
    """Pregão seguinte ao dia d: pula fim de semana, feriados nacionais e os dias 24 e 31/12, em que a B3 não abre."""
    a = int(d[:4])
    vesperas = np.array([f"{x}-12-{y}" for x in (a, a + 1) for y in (24, 31)], dtype="datetime64[D]")
    return str(np.busday_offset(np.datetime64(d, "D") + np.timedelta64(1, "D"), 0, roll="forward", holidays=np.concatenate([macro_painel.FERIADOS, vesperas])))


@bloco("ajustes dos últimos pregões")
def ajustes_recentes() -> dict:
    """Ajustes dos dois últimos pregões de DI, DAP e dólar futuro. Com a bolsa fechada, a consulta ao vivo da B3 já traz o ajuste do
    próprio pregão no lugar do anterior; a página usa estes para medir a variação contra o pregão certo."""
    out, dias, antes = {}, set(), set()
    for arq, col in ((DADOS / "b3" / "ajustes.csv", "taxa_ajuste"), (DADOS / "b3" / "ajustes_dol.csv", "ajuste")):
        a = pd.read_csv(arq, usecols=["data", "contrato", col], dtype={"data": str}).dropna()
        d1, d0 = sorted(a.data.unique())[-2:][::-1]
        dias.add(d1)
        antes.add(d0)
        ant = a[a.data == d0].set_index("contrato")[col]
        for r in a[a.data == d1].itertuples(index=False):
            out[r.contrato] = [round(float(r[2]), 3), round(float(ant[r.contrato]), 3) if r.contrato in ant.index else None]
    if len(dias) != 1:
        return {}
    d = dias.pop()
    return {"d": d, "d0": antes.pop() if len(antes) == 1 else None, "prox": proximo_pregao_b3(d), "a": out}
