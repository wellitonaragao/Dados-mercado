"""Tabelas da página Juros: DI1 e DAP (B3), NTN-B, ETTJ, IMA e IDA (ANBIMA), do jeito que o navegador lê ({colunas, linhas})."""
from __future__ import annotations

import math
from pathlib import Path

import pandas as pd

import macro_painel
from comum import DADOS, RAIZ, bloco


def limpo(v):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    if isinstance(v, float):
        return round(v, 6)
    if hasattr(v, "item"):
        return limpo(v.item())
    return v


def tabela(caminho: Path, colunas: list[str], filtro=None) -> dict:
    if not caminho.exists():
        return {"colunas": colunas, "linhas": []}
    df = pd.read_csv(caminho, dtype={"data": str})
    if filtro is not None:
        df = filtro(df)
    return {"colunas": colunas, "linhas": [[limpo(v) for v in r] for r in df[colunas].itertuples(index=False)]}


def grade_5min(arquivo: Path) -> dict:
    b = pd.read_csv(arquivo)
    b["t"] = pd.to_datetime(b.hora, format="%H:%M")
    b["bloco"] = (b.t.dt.floor("5min") + pd.Timedelta(minutes=5)).dt.strftime("%H:%M")
    ult = b.sort_values("t").groupby(["contrato", "bloco"]).fechamento.last().unstack(0).sort_index().ffill()
    return {"t": list(ult.index),
            "c": {c: [None if pd.isna(v) else round(float(v), 3) for v in ult[c]] for c in ult.columns}}


def futuro(prod: str, n: int) -> dict:
    """DI1 ou DAP para a página: resumo de todos os pregões e a grade de 5 em 5 minutos dos últimos n."""
    pasta = DADOS / prod
    cols = ["data", "contrato", "vencimento", "abertura", "minima", "maxima", "ultimo", "var_bps", "vwap",
            "negocios", "contratos"]
    t = tabela(pasta / "resumo_diario.csv", cols)
    datas = sorted({r[0] for r in t["linhas"]})
    grade = {}
    for d in datas[-n:]:
        arq = pasta / "barras_1min" / d[:4] / f"{d}.csv.gz"
        if arq.exists():
            grade[d] = grade_5min(arq)
    return {**t, "grade": grade}


COLS_IMA = ["data", "indice", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m", "duration_du",
            "yield", "carteira_mercado_mil", "pmr", "convexidade"]
COLS_IDA = ["data", "familia", "indice", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m",
            "duration_du", "peso", "valor_mercado_mi", "fonte"]


def _yield_de_vencimento(df: pd.DataFrame) -> pd.Series:
    """No 1º dia útil de cada trimestre vence uma LTN, e a ANBIMA ainda a conta no yield do IRF-M e do IRF-M 1, que cai de 1 a 5
    pontos por um dia só, sem o mercado ter mudado. Verdadeiro nesses dias: o yield fica vazio no gráfico (o arquivo não muda)."""
    dt = pd.to_datetime(df.data)
    pre = df.indice.isin(["IRF-M", "IRF-M 1"]) & df["yield"].notna()
    tri = dt.dt.to_period("Q")
    primeiro = pre & (df.data == df[pre].groupby(tri[pre]).data.min().reindex(tri).values)
    ant = df[pre].sort_values("data").groupby("indice")["yield"].shift().reindex(df.index)
    return primeiro & ((ant - df["yield"]) > 0.35)


def ima_compacto(caminho: Path, cols: list[str] = COLS_IMA) -> dict:
    """Séries de índices: diário nos últimos 3 anos e semanal (último dia da semana) antes disso."""
    if not caminho.exists():
        return {"colunas": cols, "linhas": []}
    df = pd.read_csv(caminho, dtype={"data": str})
    if "yield" in df:
        df["yield"] = df["yield"].mask(_yield_de_vencimento(df))
    dt = pd.to_datetime(df.data)
    corte = dt.max() - pd.DateOffset(years=3)
    antigo = df[dt < corte].copy()
    semana = pd.to_datetime(antigo.data).dt.to_period("W")
    ultimo_da_semana = antigo.groupby(semana).data.transform("max")
    df = pd.concat([antigo[antigo.data == ultimo_da_semana], df[dt >= corte]]).sort_values(["data", "indice"])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


def ntnb(A: Path) -> dict:
    """NTN-B: taxas ANBIMA (e histórico importado), com duration; diário nos últimos 3 anos e semanal antes."""
    cols = ["data", "vencimento", "tx_compra", "tx_venda", "tx_indicativa", "pu", "int_inf_d0", "int_sup_d0", "duration_anos"]
    df = pd.read_csv(A / "titulos_publicos.csv", dtype={"data": str})
    df = df[df.titulo == "NTN-B"].copy()
    if "duration_anos" not in df:
        df["duration_anos"] = None
    # duration das datas sem ela: a da carteira do IMA-B (dias úteis / 252)
    arqs = sorted((A / "ima_carteira").glob("*/*.csv.gz"))
    if arqs:
        c = pd.concat([pd.read_csv(a, dtype={"data": str}) for a in arqs])
        c = c[(c.indice == "IMA-B") & (c.titulo == "NTN-B")][["data", "vencimento", "duration_du"]]
        df = df.merge(c, on=["data", "vencimento"], how="left")
        df["duration_anos"] = df.duration_anos.fillna(df.duration_du / 252)
    # a carteira do IMA-B sai depois das taxas: até lá, a duration é calculada com a taxa do dia
    falta = df.duration_anos.isna() & df.tx_indicativa.notna() & (df.data > df[df.duration_anos.notna()].data.max())
    df.loc[falta, "duration_anos"] = [macro_painel.duration_ntnb(d, v, x) for d, v, x in df.loc[falta, ["data", "vencimento", "tx_indicativa"]].itertuples(index=False)]
    dt = pd.to_datetime(df.data)
    corte = dt.max() - pd.DateOffset(years=3)
    antigo = df[dt < corte]
    ultimo = antigo.groupby(pd.to_datetime(antigo.data).dt.to_period("W")).data.transform("max")
    df = pd.concat([antigo[antigo.data == ultimo], df[dt >= corte]]).sort_values(["data", "vencimento"])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


def carteiras_ima(pasta: Path, n: int = 5) -> dict:
    cols = ["data", "indice", "titulo", "vencimento", "taxa_indicativa", "pu", "quantidade_mil", "carteira_mercado_mil",
            "peso", "prazo_du", "duration_du"]
    arqs = sorted(pasta.glob("*/*.csv.gz"))[-n:]
    if not arqs:
        return {"colunas": cols, "linhas": []}
    df = pd.concat([pd.read_csv(a, dtype={"data": str}) for a in arqs])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


@bloco("IDA-DI menos CDI")
def ida_menos_cdi() -> dict:
    """IDA-DI menos CDI em 12 meses (p.p.), dia a dia: o prêmio do crédito privado que de fato se realizou."""
    x = pd.read_csv(DADOS / "anbima" / "ida_resumo.csv", dtype={"data": str})
    ida = x[x.indice == "IDA - DI"].set_index("data").numero_indice.astype(float).sort_index()
    c = pd.read_csv(RAIZ / "data" / "cdi_diario.csv", dtype={"data": str}).set_index("data").valor.astype(float).sort_index()
    # CDI de t-1 rende de t-1 a t; acumulado no calendário do IDA
    fator = (1 + c / 100).cumprod().shift(1).reindex(ida.index.union(c.index)).ffill().reindex(ida.index)
    df = pd.DataFrame({"ida": ida, "cdi": fator}).dropna()
    dt = pd.to_datetime(df.index)
    out = []
    for i in range(len(df)):
        j = dt.searchsorted(dt[i] - pd.DateOffset(years=1), side="right") - 1
        if j < 0:
            continue
        out.append((df.index[i], ((df.ida.iloc[i] / df.ida.iloc[j]) - (df.cdi.iloc[i] / df.cdi.iloc[j])) * 100))
    r = pd.Series(dict(out))
    d = pd.to_datetime(pd.Series(r.index))
    manter = ((d >= d.max() - pd.DateOffset(years=3)) | (pd.Series(r.index) == pd.Series(r.index).groupby(d.dt.to_period("W")).transform("max"))).values
    r = r[manter]
    return {"d": list(r.index), "v": [round(float(v), 3) for v in r.values]}
