"""Parte Índices globais da aba Gráficos (bolsa.html#indicesglobais, pedido de 23/12/2026): o que vai melhor e pior entre os índices globais, em US$ e R$.

Cada índice é acompanhado por um ETF que o segue (os índices são licenciados). As séries, com dividendos e juros reinvestidos, são as
mesmas da aba Gráficos (scripts/contas/graficos_mercado.py, dados/macro/mercados_globais.csv). Aqui só se calcula a tabela por prazo e por
ano. A proteção para o real é uma estimativa, em duas contas lado a lado: a do índice 80/20 (+ CDI - juro dos EUA) e a com o custo de
mercado da B3 (+ DI x pré - cupom cambial de 30 dias), que costuma render menos. Nenhuma inclui corretagem nem impostos.
ETF sem dado na coleta fica fora da lista.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

import graficos_mercado as gm
import visao_geral as vg

# id (o mesmo da aba Gráficos): (nome do índice, classe)
INDICES = {
    "acwi": ("MSCI ACWI", "Ações"),
    "world": ("MSCI World", "Ações"),
    "ftseaw": ("FTSE All-World", "Ações"),
    "allcap": ("FTSE Global All Cap", "Ações"),
    "emergentes": ("MSCI Emergentes", "Ações"),
    "rfeua": ("US Aggregate (EUA)", "Renda fixa"),
    "rfglobalhedge": ("Global Aggregate com hedge em US$", "Renda fixa"),
    "rfglobal": ("Global Aggregate sem hedge", "Renda fixa"),
    "rfexeua": ("Global Aggregate fora dos EUA, com hedge em US$", "Renda fixa"),
    "treasury20": ("Treasuries acima de 20 anos", "Renda fixa"),
    "tips": ("Treasuries indexados à inflação", "Renda fixa"),
    "dividaem": ("Dívida emergente em US$", "Renda fixa"),
    "highyield": ("High yield dos EUA", "Renda fixa"),
}
PRAZOS = {"a1": 1, "a3": 3, "a5": 5, "a10": 10}  # chave: anos (variação acumulada)
ANOS = 10  # anos fechados na tabela ano a ano, fora o corrente
# só estes ganham as linhas com proteção para o real: são os que já têm hedge para o dólar (ou são só em dólar)
COM_HEDGE_BRL = ("rfeua", "rfglobalhedge")
# (sufixo do id, conta do indice_8020.hedge_brl, como aparece no nome)
CONTAS = (("_h", "sofr", "CDI − juro dos EUA"), ("_hb3", "misto", "custo da B3"))


def _definicoes() -> dict:
    return {i: v for itens in gm.GRUPOS.values() for i, v in itens.items()}


def anuais(s: pd.Series) -> dict[str, float]:
    """Variação de cada ano (fechamento do ano anterior ao último do ano; o corrente vai até o último dado)."""
    fim = s.index[-1].year
    out = {}
    for ano in range(fim - ANOS, fim + 1):
        base = vg.ref_ate(s, pd.Timestamp(ano - 1, 12, 31), folga_dias=10)
        ult = vg.ref_ate(s, pd.Timestamp(ano, 12, 31), folga_dias=None if ano == fim else 10)
        if base and ult and ult[0] > base[0]:
            out[str(ano)] = round(vg.variacao(ult[1], base[1], "preco"), 2)
    return out


def retornos(s: pd.Series) -> dict:
    """1 mês e no ano como no monitor; 1, 3, 5 e 10 anos acumulados. Prazo que a série não alcança fica ausente."""
    s = s.dropna()
    t, v = s.index[-1], float(s.iloc[-1])
    var = vg.variacoes(s, "preco", "diária")
    out = {"m": var["m"], "a": var["a"]}
    for k, anos in PRAZOS.items():
        r = vg.ref_ate(s, t - pd.DateOffset(years=anos), folga_dias=10)
        out[k] = vg.variacao(v, r[1] if r else None, "preco")
    out = {k: None if x is None or not np.isfinite(x) else round(float(x), 2) for k, x in out.items()}
    out["anos"] = anuais(s)
    return out


def hedge_real(usd: pd.Series, conta: str = "sofr") -> pd.Series:
    import indice_8020 as ix
    s = usd.dropna()
    h = ix.hedge_brl(pd.Series(s.values, index=s.index.strftime("%Y-%m-%d")), hedge=conta).dropna()
    if conta == "misto":  # hedge_brl repete a última curva da B3; aqui a série para onde a curva para (usa a de t-1)
        lim = min(ix.serie("pre_30d").index[-1], ix.serie("cupom_limpo_30d").index[-1])
        h = h[np.r_[True, h.index[:-1] <= lim]]
    return pd.Series(h.values, index=pd.to_datetime(h.index))


def montar(saida: Path | None = None, pasta: Path = vg.DADOS, com_hedge=COM_HEDGE_BRL) -> dict:
    """Linhas da página. Com `saida`, grava o histórico das linhas com proteção para o real (as outras usam o da aba Gráficos)."""
    fontes, defs, linhas = vg.Fontes(pasta=pasta), _definicoes(), []
    series = {i: gm._serie(fontes, defs[i][2], defs[i][3]) for i in INDICES}
    fim = max((s.index[-1] for s in series.values() if len(s)), default=None)
    for i, (indice, classe) in INDICES.items():
        _, moeda, origem, cod, desc = defs[i]
        s, ultima = series[i], None
        if len(s):  # ETF com um dia a menos: repete o último preço até a data dos outros, para todos os prazos começarem no mesmo dia
            ultima = s.index[-1]
            if s.index[-1] < fim <= s.index[-1] + pd.Timedelta(days=5):
                s = pd.concat([s, pd.Series([s.iloc[-1]], index=[fim])])
        if len(s) < gm.MINIMO:
            print(f"  página Índices globais: {indice} sem dados na coleta")
            continue
        formas = gm.converter(s, moeda, fontes)
        brl = formas["brl"].dropna()
        linha = {"id": i, "n": indice, "etf": cod.removesuffix(".L"), "classe": classe, "desc": desc,
                 "data": ultima.strftime("%Y-%m-%d"), "ini": s.index[0].strftime("%Y-%m-%d"), "usd": retornos(formas["v"]),
                 "brl": retornos(brl) if len(brl) else None}
        linhas.append(linha)
        for sufixo, conta, rotulo in CONTAS if i in com_hedge else ():
            try:
                h = hedge_real(formas["v"], conta)
            except Exception as e:  # noqa: BLE001
                print(f"  página Índices globais: proteção para o real ({rotulo}) de {indice} não calculada: {e}")
                continue
            if len(h) < gm.MINIMO:
                continue
            nome = indice.replace(" com hedge em US$", "").replace(" (EUA)", "")
            linhas.append({**linha, "id": i + sufixo, "n": f"{nome}, protegido em R$: {rotulo}", "prot": conta,
                           "data": h.index[-1].strftime("%Y-%m-%d"), "ini": h.index[0].strftime("%Y-%m-%d"), "usd": None, "brl": retornos(h)})
            if saida:
                saida.mkdir(parents=True, exist_ok=True)
                dias = np.diff(h.index.values).astype("timedelta64[D]").astype(int).tolist()
                arq = {"t0": h.index[0].strftime("%Y-%m-%d"), "dd": dias, "brl": [gm._n(x) for x in h]}
                (saida / f"{i}{sufixo}.json").write_text(json.dumps(arq, separators=(",", ":")), encoding="utf-8")
    return {"linhas": linhas}
