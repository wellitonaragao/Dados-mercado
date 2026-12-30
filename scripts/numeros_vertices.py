"""Setas dos Números do dia: os outros vencimentos ou prazos de cada número, cada um com valor, variações e histórico próprios.

Sai em docs/numeros_vertices.json, que a página busca só quando a pessoa abre o painel (pedido de 23/12/2026):
- di: contratos de DI1 de janeiro (jan/28 é o "dezembro de 2027"), com a taxa de ajuste do próprio contrato;
- dap: um vencimento de DAP por ano, o de mais contratos em aberto entre os que têm ao menos DAP_NEGOCIOS por pregão;
- ntnb: juro real em prazo constante (interpolação linear entre as NTN-B, a mesma conta do número de 10 anos) e cada título;
- dolar: cada contrato de dólar futuro, com os negócios do último pregão;
- ust: Treasuries dos EUA por prazo (FRED).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

import visao_geral as vg
from comum import DADOS
from macro_painel import du

MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
DAP_NEGOCIOS, DAP_PREGOES = 10, 20  # média mínima de negócios por pregão, nos últimos 20: corta os vencimentos quase sem negócio
PRAZOS_REAIS = [2, 3, 5, 7, 10, 15, 20, 30]
PRAZOS_EUA = [("DGS3MO", "3 meses"), ("DGS1", "1 ano"), ("DGS2", "2 anos"), ("DGS5", "5 anos"), ("DGS7", "7 anos"),
              ("DGS10", "10 anos"), ("DGS20", "20 anos"), ("DGS30", "30 anos")]


def mes_ano(data: str) -> str:
    return f"{MES[int(data[5:7]) - 1]}/{data[2:4]}"


def item(ident: str, rot: str, s: pd.Series, tipo: str, unidade: str, casas: int, percentil: bool = False, **extra) -> dict | None:
    """Um vértice no formato do painel; None se a série não tiver dado."""
    if s.empty:
        return None
    v = float(s.iloc[-1])
    var = vg.variacoes(s, tipo, "diária")
    txt = f"{v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    out = {"id": ident, "rot": rot, "txt": f"R$ {txt}" if unidade == "R$" else f"{txt}%", "u": unidade,
           "data": s.index[-1].strftime("%Y-%m-%d"), "var": {k: vg.fmt_var(x, tipo) for k, x in var.items()},
           "h": vg.historico_amostrado(s, "diária"), **extra}
    if percentil:
        p, anos = vg.percentil(s, 10)
        if p is not None and anos >= 5:
            out.update(pct=round(p, 1), anos=anos)
    return out


def _ler(caminho: Path, **kw) -> pd.DataFrame:
    return pd.read_csv(caminho, dtype={"data": str, "vencimento": str}, **kw) if caminho.exists() else pd.DataFrame()


def _int(v):
    return None if pd.isna(v) else int(v)


def contratos(a: pd.DataFrame, escolher, col: str, rotulo: str, tipo: str, unidade: str, casas: int, divisor: float = 1) -> list[dict]:
    """Os contratos do último pregão que `escolher` devolve, cada um com a série do próprio contrato."""
    if a.empty:
        return []
    a = a.dropna(subset=[col])
    ult = a.data.max()
    vivos = a[(a.data == ult) & (a.vencimento > ult)].sort_values("vencimento")
    series = {k: g for k, g in a[a.contrato.isin(vivos.contrato)].groupby("contrato")}
    out = []
    for r in escolher(a, vivos).itertuples():
        g = series[r.contrato]
        s = vg._serie(g.data, g[col] / divisor)
        out.append(item(r.contrato, f"{rotulo} {mes_ano(r.vencimento)}", s, tipo, unidade, casas,
                        neg=_int(r.negocios), abertos=_int(r.contratos_abertos)))
    return [x for x in out if x]


def di_janeiro(a: pd.DataFrame, vivos: pd.DataFrame) -> pd.DataFrame:
    return vivos[vivos.contrato.str[3] == "F"]


def dap_por_ano(a: pd.DataFrame, vivos: pd.DataFrame) -> pd.DataFrame:
    dias = sorted(a.data.unique())[-DAP_PREGOES:]
    media = a[a.data.isin(dias)].groupby("contrato").negocios.sum() / len(dias)
    liq = vivos[vivos.contrato.map(media).fillna(0) >= DAP_NEGOCIOS]
    maiores = liq.sort_values("contratos_abertos").groupby(liq.vencimento.str[:4]).tail(1)
    return maiores.sort_values("vencimento")


def ntnb(t: pd.DataFrame) -> list[dict]:
    """Taxas de NTN-B para o quadro de vértices: prazos constantes (interpolados) desde 2015 e cada vencimento vivo."""
    if t.empty:
        return []
    t = t[t.titulo == "NTN-B"].dropna(subset=["tx_indicativa"])
    ult = t.data.max()
    out = []
    # prazo constante desde 2015, como o número "NTN-B 10 anos" (ver macro_painel.implicita_ntnb_di)
    linhas = {}
    for d, x in t[t.data >= "2015-01-01"].groupby("data"):
        x = x.assign(du=du(d, x.vencimento.values)).query("du >= 126").sort_values("du")
        for anos in PRAZOS_REAIS:
            if len(x) and x.du.iloc[0] <= anos * 252 <= x.du.iloc[-1]:
                linhas.setdefault(anos, {})[d] = float(np.interp(anos * 252, x.du.values, x.tx_indicativa.values))
    for anos in PRAZOS_REAIS:
        pontos = linhas.get(anos, {})
        if ult in pontos:
            out.append(item(f"prazo{anos}", f"{anos} anos", vg._serie(pontos.keys(), pontos.values()), "taxa", "% a.a.", 2,
                            percentil=True, grupo="Prazo constante"))
    for venc in sorted(t[(t.data == ult) & (t.vencimento > ult)].vencimento):
        g = t[t.vencimento == venc]
        out.append(item(venc, f"NTN-B {mes_ano(venc)}", vg._serie(g.data, g.tx_indicativa), "taxa", "% a.a.", 2, grupo="Por vencimento"))
    return [x for x in out if x]


def treasuries(e: pd.DataFrame) -> list[dict]:
    if e.empty:
        return []
    out = []
    for cod, rot in PRAZOS_EUA:
        g = e[e.codigo == cod]
        out.append(item(cod, f"Treasury {rot}", vg._serie(g.data, g.valor), "taxa", "% a.a.", 2, percentil=True))
    return [x for x in out if x]


def montar(pasta: Path = DADOS) -> dict:
    ajustes = _ler(pasta / "b3" / "ajustes.csv", usecols=["data", "contrato", "vencimento", "taxa_ajuste", "negocios", "contratos_abertos"])
    di = ajustes[ajustes.contrato.str.startswith("DI1")] if len(ajustes) else ajustes
    dap = ajustes[ajustes.contrato.str.startswith("DAP")] if len(ajustes) else ajustes
    return {
        "di": contratos(di, di_janeiro, "taxa_ajuste", "DI", "taxa", "% a.a.", 3),
        "dap": contratos(dap, dap_por_ano, "taxa_ajuste", "DAP", "taxa", "% a.a.", 2),
        "ntnb": ntnb(_ler(pasta / "anbima" / "titulos_publicos.csv", usecols=["data", "titulo", "vencimento", "tx_indicativa"])),
        "dolar": contratos(_ler(pasta / "b3" / "ajustes_dol.csv"), lambda a, vivos: vivos, "ajuste", "Dólar", "preco", "R$", 3, divisor=1000),
        "ust": treasuries(_ler(pasta / "macro" / "externo_fred.csv")),
    }
