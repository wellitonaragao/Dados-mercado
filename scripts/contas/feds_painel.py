"""Seções com dados dos Feds regionais (Global Macro) e swaps em reais contra o DI (Juros). Coleta: scripts/coleta/openbb_eua.py.

Só organiza, soma e compara o que foi coletado; o método está em METODOLOGIA.md ("Feds regionais e swaps em reais")."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import pandas as pd  # noqa: E402

from comum import DADOS  # noqa: E402

MEDIDAS = {"CPI": "CPI", "NUCLEO_CPI": "Núcleo do CPI", "PCE": "PCE", "NUCLEO_PCE": "Núcleo do PCE"}
FAMILIAS = ["FAMILIAS_1A", "FAMILIAS_3A", "FAMILIAS_5A"]
DEALERS = ["DEALERS_BILLS", "DEALERS_ATE_3", "DEALERS_3_7", "DEALERS_7_11", "DEALERS_ACIMA_11", "DEALERS_TIPS_FRN"]
SEMANAS_NOTICIAS = 4   # média móvel do tom do noticiário
FORA_DO_MERCADO = 0.5  # p.p.: swap mais longe do DI que isso é negócio fora de preço (taxa redonda, cancelamento) e sai da comparação
PRAZOS_NO_TEMPO = ["2Y", "3Y", "4Y", "5Y", "6Y", "8Y"]
DIAS_CURVA = 10        # dias corridos: o último negócio de cada prazo vale para a tabela até aqui


def _sd(s: pd.Series, n: int = 2) -> dict:
    s = s.dropna()
    return {"d": [str(i)[:10] for i in s.index], "v": [round(float(v), n) for v in s]}


def _series(pasta: Path) -> dict[str, pd.Series]:
    t = pd.read_csv(pasta / "macro" / "eua_feds.csv", dtype={"data": str})
    return {c: g.sort_values("data").set_index("data").valor for c, g in t.groupby("codigo")}


def inflacao_do_mes(s: dict[str, pd.Series], meses: int = 2) -> dict:
    """Estimativa e número divulgado, em 12 meses, e quadro dos últimos meses com a variação do mês."""
    linhas = []
    for mes in sorted(s["NOWCAST_CPI_MES"].index)[-meses:]:
        for cod, nome in MEDIDAS.items():
            v = [s[f"{p}_{cod}_{h}"].get(mes) for h in ("MES", "12M") for p in ("NOWCAST", "SAIU")]
            linhas.append([mes, nome, *[None if x is None else round(float(x), 2) for x in v]])
    erro = {cod: round(float((s[f"NOWCAST_{cod}_12M"] - s[f"SAIU_{cod}_12M"]).dropna().abs().tail(24).mean()), 2) for cod in MEDIDAS}
    return {"series": {cod: {"est": _sd(s[f"NOWCAST_{cod}_12M"]), "saiu": _sd(s[f"SAIU_{cod}_12M"])} for cod in MEDIDAS}, "quadro": linhas, "erro_24m": erro}


def dealers(s: dict[str, pd.Series]) -> dict:
    """Posição líquida em US$ bilhões por faixa de prazo e a soma; a soma só existe onde há todas as faixas (desde 2022)."""
    t = pd.DataFrame({c: s[c] for c in DEALERS}) / 1000
    return {"faixas": {c: _sd(t[c], 1) for c in DEALERS}, "total": _sd(t.sum(axis=1, skipna=False), 1)}


def noticias(s: pd.Series) -> dict:
    """Média de quatro semanas do índice diário, com um ponto por semana."""
    s = pd.Series(s.values, index=pd.to_datetime(s.index))
    m = s.rolling(f"{7 * SEMANAS_NOTICIAS}D").mean()
    m = m[m.index >= s.index[0] + pd.Timedelta(weeks=SEMANAS_NOTICIAS)].iloc[::-1].iloc[::7].iloc[::-1]
    return _sd(m, 3)


def pesquisa(pasta: Path = DADOS) -> dict:
    """Pesquisa do Fed de Nova York: caminho do juro na última e na anterior, juro de 10 anos, e as medidas que se acompanham no tempo."""
    t = pd.read_csv(pasta / "macro" / "pesquisa_mercado_fed.csv", dtype={"data": str, "horizonte": str})
    datas = sorted(t.data.unique())

    def caminho(medida: str, d: str) -> list:
        g = t[(t.medida == medida) & (t.data == d) & (t.horizonte != "longo prazo")].sort_values("horizonte")
        return [[r.horizonte, r.p25, r.mediana, r.p75] for r in g.itertuples()]
    tempo = {m: _sd(t[t.medida == m].set_index("data").mediana) for m in ("juro_longo", "recessao_6m", "cpi_5a", "cpi_5a5a")}
    d10 = t[t.medida == "treasury10"].data.max()
    return {"data": datas[-1], "anterior": datas[-2], "juro": caminho("juro", datas[-1]), "juro_ant": caminho("juro", datas[-2]),
            "treasury10": caminho("treasury10", d10), "treasury10_data": d10, "tempo": tempo}


def montar_feds(pasta: Path = DADOS) -> dict:
    s = _series(pasta)
    return {"inflacao": inflacao_do_mes(s), "familias": {c: _sd(s[c]) for c in FAMILIAS}, "proxy": _sd(s["PROXY_FUNDS"]),
            "wei": _sd(s["WEI"]), "noticias": noticias(s["NOTICIAS"]), "dealers": dealers(s), "pesquisa": pesquisa(pasta)}


# ------------------------------------------------------------------ swaps em reais contra o DI
def comparar_swaps(sw: pd.DataFrame, aj: pd.DataFrame) -> pd.DataFrame:
    """Junta a cada swap o DI do mesmo dia no mesmo prazo (curva de ajustes da B3, interpolada em dias úteis). `dif` em bps, swap − DI.
    `aj` precisa vir só com DI1: o arquivo de ajustes guarda também o cupom de IPCA (DAP)."""
    import renda_fixa as rf
    partes = []
    for d, g in sw.groupby("data"):
        c = rf.curva_dia(aj, d)
        if len(c) < 4:
            continue
        fim = pd.to_datetime(d) + pd.to_timedelta(g.dias, unit="D")
        partes.append(g.assign(di=rf.spot_em(c, rf.du(d, fim.dt.strftime("%Y-%m-%d").values))))
    t = pd.concat(partes).dropna(subset=["di"]) if partes else sw.assign(di=float("nan")).iloc[:0]
    return t.assign(dif=(t.taxa - t.di) * 100)


def swaps(pasta: Path = DADOS) -> dict:
    """Último negócio de cada prazo contra o DI, diferença no tempo (bps) e mediana de cada prazo, sem os negócios fora de preço."""
    sw = pd.read_csv(pasta / "macro" / "swaps_brl.csv", dtype={"data": str})
    aj = pd.read_csv(pasta / "b3" / "ajustes.csv", usecols=["data", "contrato", "vencimento", "taxa_ajuste"], dtype={"data": str})
    aj = aj[aj.contrato.str.startswith("DI1") & (aj.data >= sw.data.min())].dropna(subset=["taxa_ajuste"])
    t = comparar_swaps(sw, aj)
    bons = t[t.dif.abs() <= FORA_DO_MERCADO * 100].sort_values(["dias", "data"])
    fim = bons.data.max()
    ini = str((pd.Timestamp(fim) - pd.Timedelta(days=DIAS_CURVA)).date())
    atual = bons[bons.data >= ini].groupby("dias").tail(1)
    return {"data": fim, "fora": int(len(t) - len(bons)), "limite": FORA_DO_MERCADO, "desde": bons.data.min(),
            "curva": [[r.prazo, r.data, round(r.taxa, 2), round(r.di, 2), round(r.dif), int(r.negocios), round(r.volume / 1e6)] for r in atual.itertuples()],
            "dif": {p: _sd(bons[bons.prazo == p].set_index("data").dif, 1) for p in PRAZOS_NO_TEMPO},
            "mediana": {p: round(float(bons[bons.prazo == p].dif.median()), 0) for p in PRAZOS_NO_TEMPO if (bons.prazo == p).any()}}
