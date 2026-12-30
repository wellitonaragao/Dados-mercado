"""Quadros das seções acrescentadas em 22/12/2026: crédito e renda das famílias, Focus de preços, emprego e contas externas,
swap cambial (aba Política monetária da página Brasil); projeções do Fed, inflação subjacente dos EUA e risco geopolítico
(aba Global Macro da página Exterior). Só lê arquivos coletados; o que não existe fica fora da página.
"""
from __future__ import annotations

from pathlib import Path

import pandas as pd

from comum import DADOS, avisar, var_meses
from economia_painel import _r

FOCUS_UNIDADE = {"IPCA Serviços": "%", "IPCA Livres": "%", "IPCA Administrados": "%", "IPCA Alimentação no domicílio": "%",
                 "Taxa de desocupação": "%", "Conta corrente": "US$ bi", "Balança comercial": "US$ bi",
                 "Investimento direto no país": "US$ bi"}


def _csv(caminho: Path, **kw) -> pd.DataFrame:
    return pd.read_csv(caminho, **kw) if caminho.exists() else pd.DataFrame()


def _codigos(arquivo: Path, mapa: dict) -> pd.DataFrame:
    """Colunas por nome a partir de um arquivo com codigo, data e valor."""
    d = _csv(arquivo, dtype={"data": str})
    if d.empty:
        return d
    d = d[d.codigo.isin(mapa)]
    d = d.drop_duplicates(["codigo", "data"], keep="last").pivot(index="data", columns="codigo", values="valor").rename(columns=mapa)
    return d[[c for c in mapa.values() if c in d.columns]].sort_index()


def _quadro(df: pd.DataFrame, n: int = 2) -> dict:
    df = df.dropna(how="all")
    return {"colunas": ["data", *df.columns], "linhas": [[str(i)[:10], *[_r(v, n) for v in r]] for i, r in zip(df.index, df.values)]}


# ---------------------------------------------------------------- Brasil
def familias(pasta: Path = DADOS) -> dict:
    d = _codigos(pasta / "macro" / "bcb_sgs.csv", {29034: "comprometimento", 29037: "endividamento", 29038: "sem_imobiliario",
                                                   20740: "juros_pf", 20718: "juros_pj"})
    return _quadro(d) if len(d.columns) else {}


def sem_buraco(s: pd.Series, dias: int = 40) -> pd.Series:
    """Só o trecho contínuo mais recente: um ano ainda não coletado viraria uma reta inventada no gráfico."""
    x = s.dropna()
    saltos = pd.to_datetime(x.index).to_series().diff().dt.days.to_numpy()
    cortes = [i for i, d in enumerate(saltos) if d > dias]
    return s.where(s.index >= x.index[cortes[-1]]) if cortes else s


def swap(pasta: Path = DADOS) -> dict:
    d = _codigos(pasta / "macro" / "bcb_sgs.csv", {29723: "swap", 29722: "linhas"})
    return _quadro(d.apply(sem_buraco) / 1e3, 1) if len(d.columns) else {}


def focus(pasta: Path = DADOS) -> dict:
    """Tabela com o ano corrente e o seguinte (hoje e 4 semanas antes) e a mediana semanal para o ano seguinte."""
    d = _csv(pasta / "macro" / "focus_extra.csv", dtype={"data": str})
    if d.empty:
        return {}
    ult = d.data.max()
    ano = int(ult[:4])
    antes = (pd.Timestamp(ult) - pd.Timedelta(days=28)).strftime("%Y-%m-%d")
    tabela, series = [], {}
    for ind, unidade in FOCUS_UNIDADE.items():
        x = d[d.indicador == ind]
        for a in (ano, ano + 1):
            s = x[x.ano == a].sort_values("data")
            if s.empty or s.data.iloc[-1] != ult:
                continue
            p = s[s.data <= antes]
            tabela.append({"indicador": ind, "unidade": unidade, "ano": a, "mediana": _r(s.mediana.iloc[-1], 2),
                           "antes": _r(p.mediana.iloc[-1], 2) if len(p) else None, "respondentes": _r(s.respondentes.iloc[-1], 0)})
        s = x[x.ano == ano + 1].sort_values("data")
        if len(s):
            s = s.groupby(pd.to_datetime(s.data).dt.to_period("W")).tail(1)
            series[ind] = [[dt, _r(v, 2)] for dt, v in zip(s.data, s.mediana)]
    return {"data": ult, "antes": antes, "ano_serie": ano + 1, "tabela": tabela, "series": series, "unidades": FOCUS_UNIDADE}


# ---------------------------------------------------------------- EUA
def doze_de_anualizada(s: pd.Series) -> pd.Series:
    """Acumulado em 12 meses a partir da variação de cada mês em taxa anualizada. Janela com mês ausente fica ausente."""
    m = (1 + s.dropna() / 100) ** (1 / 12)
    m.index = pd.to_datetime(m.index)
    m = m.reindex(pd.date_range(m.index.min(), m.index.max(), freq="MS")) if len(m) else m
    return ((m.rolling(12).apply(lambda x: x.prod(), raw=True) - 1) * 100).dropna()


def nucleos(pasta: Path = DADOS) -> dict:
    """Medidas de inflação subjacente dos EUA (núcleos, mediana, preços rígidos, média aparada) e salários, em 12 meses (%)."""
    d = _codigos(pasta / "macro" / "externo_fred.csv",
                 {"CPILFESL": "cpi_nucleo", "PCEPILFE": "pce_nucleo", "MEDCPIM158SFRBCLE": "mediana",
                  "CORESTICKM159SFRBATL": "rigidos", "PCETRIM12M159SFRBDAL": "aparada", "ECIWAG": "salarios"})
    if not {"mediana", "rigidos", "aparada", "salarios"} & set(d.columns):
        return {}
    d.index = pd.to_datetime(d.index)
    col = {}
    for c in d.columns:
        s = d[c].dropna()
        col[c] = var_meses(s) if c in ("cpi_nucleo", "pce_nucleo", "salarios") else doze_de_anualizada(s) if c == "mediana" else s
    q = pd.DataFrame(col).loc["2000-01-01":]
    return _quadro(q)


def fed_sep(pasta: Path = DADOS) -> dict:
    """Projeções (mediana) por versão publicada e o que os futuros de Fed funds indicam para dezembro de cada ano."""
    d = _csv(pasta / "macro" / "fed_sep.csv", dtype={"ref": str, "data": str, "ate": str})
    if d.empty:
        return {}
    datas = sorted(d[d.codigo == "FEDTARMDLR"].ref.unique()) or sorted(d.data.unique())
    atual = d.sort_values("data").groupby(["codigo", "ref"]).tail(1)
    ultima = datas[-1]
    anos = list(range(int(ultima[:4]), int(ultima[:4]) + 4))
    nomes = {"FEDTARMD": "Fed funds no fim do ano (%)", "GDPC1MD": "PIB real, 4º tri contra 4º tri (%)",
             "UNRATEMD": "Desemprego no 4º tri (%)", "PCECTPIMD": "Inflação PCE (%)", "JCXFEMD": "Núcleo do PCE (%)"}
    tabela = []
    for cod, nome in nomes.items():
        x = atual[atual.codigo == cod].set_index(atual[atual.codigo == cod].ref.str[:4])
        if len(x):
            tabela.append([nome, *[_r(x.valor.get(str(a)), 2) for a in anos]])
    lr = atual[atual.codigo == "FEDTARMDLR"].sort_values("ref")
    fut = _csv(pasta / "macro" / "fed_funds_futuros.csv", dtype={"data": str, "mes": str})
    mercado, futuros_data = [], None
    alvo = anos[1]  # o ano seguinte: como o Fed mudou de ideia sobre ele, e o que o mercado dizia
    if len(fut):
        com_alvo = fut[fut.mes == f"{alvo}-12"].data  # a coleta do dia pode ainda não ter os contratos longos
        futuros_data = com_alvo.max() if len(com_alvo) else fut.data.max()
        u = fut[fut.data == futuros_data].set_index("mes").preco
        mercado = [_r(100 - u[f"{a}-12"], 2) if f"{a}-12" in u.index else None for a in anos]
    x = d[(d.codigo == "FEDTARMD") & (d.ref.str[:4] == str(alvo))]
    fed = []
    for r in datas:
        v = x[(x.data <= r) & (x.ate >= r)]
        if len(v):
            fed.append([r, _r(v.valor.iloc[-1], 2)])
    hist = fut[fut.mes == f"{alvo}-12"].sort_values("data") if len(fut) else fut
    return {"ultima": ultima, "anos": anos, "tabela": tabela, "longo_prazo": _r(lr.valor.iloc[-1], 2) if len(lr) else None,
            "mercado": mercado, "futuros_data": futuros_data, "alvo": alvo, "fed_alvo": fed,
            "mercado_alvo": [[dt, _r(100 - p, 2)] for dt, p in zip(hist.data, hist.preco)] if len(hist) else []}


def gpr(pasta: Path = DADOS) -> dict:
    """Índice de risco geopolítico (Caldara e Iacoviello): média de 30 dias, último valor e série mensal do Brasil."""
    out: dict = {}
    d = _csv(pasta / "global" / "gpr_diario.csv", dtype={"data": str})
    if len(d):
        s = d.set_index(pd.to_datetime(d.data))[["gpr", "atos", "ameacas"]].sort_index()
        m = s.rolling("30D").mean().loc["2015-01-01":]
        out["diario"] = _quadro(m.set_index(m.index.strftime("%Y-%m-%d")), 1)
        out["ultimo"] = [s.index[-1].strftime("%Y-%m-%d"), _r(s.gpr.iloc[-1], 1), _r(m.gpr.iloc[-1], 1), _r(s.gpr.mean(), 1)]
    m = _csv(pasta / "global" / "gpr_mensal.csv", dtype={"mes": str})
    if len(m):
        out["mensal"] = _quadro(m.set_index("mes"), 3)
    return out


def brasil(pasta: Path = DADOS) -> dict:
    return {k: v for k, v in (("familias", _tentar(familias, pasta)), ("focus", _tentar(focus, pasta)), ("swap", _tentar(swap, pasta))) if v}


def eua(pasta: Path = DADOS) -> dict:
    return {k: v for k, v in (("sep", _tentar(fed_sep, pasta)), ("nucleos", _tentar(nucleos, pasta)), ("gpr", _tentar(gpr, pasta))) if v}


def _tentar(f, pasta: Path):
    try:
        return f(pasta)
    except Exception as e:  # noqa: BLE001 — um arquivo com problema não derruba a aba
        avisar(f"extra_painel.{f.__name__}", e)
        return {}
