"""Dados da comparação entre países para as páginas Exterior e Atividade (ver scripts/coleta/mundo.py)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json

import pandas as pd

from comum import DADOS, inflacao_paises
from macro_painel import du

RAIZ = DADOS.parent
PASTA = DADOS / "macro"
VERTICES = [("DGS3MO", 0.25, "3m"), ("DGS1", 1, "1a"), ("DGS2", 2, "2a"), ("DGS5", 5, "5a"), ("DGS7", 7, "7a"),
            ("DGS10", 10, "10a"), ("DGS20", 20, "20a"), ("DGS30", 30, "30a")]
US_COMP = {"DPCERY2Q224SBEA": "familias", "A006RY2Q224SBEA": "investimento", "A822RY2Q224SBEA": "governo",
           "A019RY2Q224SBEA": "externo", "A191RL1Q225SBEA": "pib"}
AVANCADOS = ["USA", "JPN", "DEU", "FRA", "ITA", "GBR", "CAN", "ESP", "AUS", "KOR", "ADVEC"]


def _r(v, n=2):
    return None if pd.isna(v) else round(float(v), n)


def _series(df: pd.DataFrame, chave: str, col: str, desde: str) -> dict:
    # três casas: com duas, 3,651 virava 3,65 e a tela mostrava 3,6 no mapa e 3,7 na tabela
    df = df[df.mes >= desde]
    return {p: {"d": g.mes.tolist(), "v": [_r(v, 3) for v in g[col]]} for p, g in df.groupby(chave)}


def inflacao() -> dict:
    d = inflacao_paises(PASTA)
    return _series(d, "pais", "inflacao", "2000-01-01") if len(d) else {}


def atividade() -> dict:
    c = PASTA / "oecd_atividade.csv"
    if not c.exists():
        return {}
    a = pd.read_csv(c)
    return {ind: _series(g, "pais", "valor", "2005-01-01") for ind, g in a.groupby("indicador")}


def pib_brasil() -> list:
    """Contribuição de cada componente da demanda para o crescimento do PIB em relação ao mesmo trimestre do ano anterior (p.p.)."""
    c = PASTA / "pib_componentes_br.csv"
    if not c.exists():
        return []
    p = pd.read_csv(c, dtype={"trimestre": str}).pivot(index="trimestre", columns="componente", values="valor").sort_index()
    base = p.pib.shift(4)
    out = pd.DataFrame({k: (p[k] - p[k].shift(4)) / base * 100 for k in ("familias", "governo", "fbcf")})
    out["externo"] = ((p.exportacoes - p.exportacoes.shift(4)) - (p.importacoes - p.importacoes.shift(4))) / base * 100
    out["pib"] = (p.pib / base - 1) * 100
    out["estoques"] = out.pib - out[["familias", "governo", "fbcf", "externo"]].sum(axis=1)  # variação de estoques e discrepância do encadeamento
    out = out.dropna()
    return [[f"{t[:4]}-{int(t[4:]) * 3 - 2:02d}-01", *[_r(r[k]) for k in ("familias", "governo", "fbcf", "externo", "estoques", "pib")]]
            for t, r in out.iterrows()]


def _fred() -> pd.DataFrame:
    c = PASTA / "externo_fred.csv"
    return pd.read_csv(c, dtype={"data": str}) if c.exists() else pd.DataFrame(columns=["codigo", "data", "valor"])


def pib_eua(e: pd.DataFrame) -> list:
    x = e[e.codigo.isin(US_COMP)].pivot_table(index="data", columns="codigo", values="valor").rename(columns=US_COMP).dropna()
    return [[d, *[_r(r[k]) for k in ("familias", "investimento", "governo", "externo", "pib")]] for d, r in x.iterrows()]


def treasuries(e: pd.DataFrame) -> dict:
    x = e[e.codigo.isin([v[0] for v in VERTICES])].pivot_table(index="data", columns="codigo", values="valor").sort_index()
    x = x.dropna(subset=["DGS10"])
    if x.empty:
        return {}
    ult = x.index[-1]
    fim_ano = x.index[x.index < f"{ult[:4]}-01-01"]
    um_ano = x.index[x.index <= f"{int(ult[:4]) - 1}{ult[4:]}"]
    datas = [ult] + ([fim_ano[-1]] if len(fim_ano) else []) + ([um_ano[-1]] if len(um_ano) else [])
    return {"vertices": [[c, a, r] for c, a, r in VERTICES],
            "curvas": [{"data": d, "v": [_r(x.at[d, c]) if c in x else None for c, _, _ in VERTICES]} for d in dict.fromkeys(datas)]}


def divida() -> dict:
    c = DADOS / "fiscal" / "fmi_pares.csv"
    if not c.exists():
        return {}
    import fiscal
    t = pd.read_csv(c)
    t = t[t.indicador == "divida_bruta"]
    return {p: {"n": fiscal.PARES.get(p, p), "grupo": "avancado" if p in AVANCADOS else "emergente",
                "d": g.ano.tolist(), "v": [_r(v, 1) for v in g.valor]} for p, g in t.groupby("pais")}


def primario_estabiliza(ano0: int | None = None, horizonte: int = 5) -> dict:
    """Primário que estabiliza a dívida bruta (% do PIB), pelas projeções do FMI (WEO/Fiscal Monitor):
    p* = d × (r − g) ÷ (1 + g), com d = dívida bruta no ano-base, r = juro nominal implícito da dívida e
    g = crescimento nominal do PIB, ambos pela média dos próximos `horizonte` anos projetados.
    Juro implícito do ano t = (primário − nominal)_t ÷ dívida_(t−1) × (1 + g_t), isto é, juros pagos sobre o estoque
    do ano anterior. Crescimento nominal = (1 + PIB real) × (1 + inflação média ao consumidor) − 1 (o FMI não publica
    o deflator do PIB no DataMapper; a inflação ao consumidor faz o papel dele)."""
    c = DADOS / "fiscal" / "fmi_pares.csv"
    if not c.exists():
        return {}
    import fiscal
    from datetime import date
    t = pd.read_csv(c)
    if not {"pib_real", "inflacao"} <= set(t.indicador):
        return {}
    ano0 = ano0 or date.today().year
    w = t.pivot_table(index=["pais", "ano"], columns="indicador", values="valor")
    linhas = []
    # o WEO vai até 5 anos à frente: na virada do ano, até sair o de abril, a média usa um ano a menos
    horizonte = min(horizonte, int(t.ano.max()) - ano0)
    if horizonte < 3:
        return {}
    for p, g in w.groupby(level=0):
        g = g.droplevel(0).sort_index()
        if ano0 not in g.index or any(a not in g.index for a in range(ano0, ano0 + horizonte + 1)):
            continue
        gn = (1 + g.pib_real / 100) * (1 + g.inflacao / 100) - 1
        juros = (g.primario - g.nominal) / 100
        r = juros * (1 + gn) / (g.divida_bruta.shift(1) / 100)
        fut = list(range(ano0 + 1, ano0 + horizonte + 1))
        rm, gm = r.loc[fut].mean(), gn.loc[fut].mean()
        d0 = g.divida_bruta.loc[ano0]
        if any(pd.isna(x) for x in (rm, gm, d0)):
            continue
        pe = d0 * (rm - gm) / (1 + gm)
        pp = g.primario.loc[fut].mean()
        linhas.append([p, fiscal.PARES.get(p, p), "avancado" if p in AVANCADOS else "emergente", _r(d0, 1), _r(g.primario.loc[ano0], 2),
                       _r(pp, 2), _r(rm * 100, 2), _r(gm * 100, 2), _r(pe, 2), _r(pp - pe, 2), _r(g.divida_bruta.loc[ano0 + horizonte], 1)])
    return {"ano": ano0, "anos": [ano0 + 1, ano0 + horizonte],
            "colunas": ["pais", "nome", "grupo", "divida", "primario", "primario_proj", "juro_implicito", "crescimento_nominal",
                        "primario_estabiliza", "folga", "divida_fim"], "linhas": linhas}


def reservas() -> list:
    """Reservas do Brasil por moeda e ouro (FMI/IRFCL), em US$ bilhões; ouro também em toneladas."""
    c = PASTA / "reservas_fmi.csv"
    if not c.exists():
        return []
    p = pd.read_csv(c).pivot(index="mes", columns="item", values="valor").sort_index()
    cols = ["total", "dolar", "euro", "yuan", "libra", "iene", "outras_moedas", "ouro"]
    p = p.dropna(subset=["total"])
    out = []
    for m, r in p.iterrows():
        oz = r.get("ouro_oncas")
        if pd.notna(oz) and oz > 1e8:  # a partir de mar/2026 o FMI passou a publicar o volume 1.000 vezes maior; volta para onças-troy
            oz = oz / 1000
        t_ouro = oz / 32150.7466 if pd.notna(oz) else None
        out.append([m, *[_r(r.get(k) / 1e9 if pd.notna(r.get(k)) else None, 2) for k in cols], _r(t_ouro, 1)])
    return out


def selic_trajetoria() -> dict:
    """Selic mensal desde 2021, Selic do Focus no fim dos próximos quatro anos e o que a curva de DI1 da B3 embute para cada um:
    `di` é a taxa do contrato de janeiro seguinte (jan/28 para dez/27, a média de hoje até lá) e `mercado` é a taxa a termo do ano
    (a média só daquele ano, tirada de dois contratos seguidos)."""
    s = pd.read_csv(PASTA / "bcb_sgs.csv")
    x = s[(s.codigo == 432) & (s.data >= "2021-01-01")].dropna(subset=["valor"]).sort_values("data")
    if x.empty:
        return {}
    m = x.groupby(x.data.str[:7]).valor.last()
    hist = [[k + "-01", float(v)] for k, v in m.items()]
    hoje = hist[-1]
    out = {"hist": hist, "focus": [], "mercado": [], "di": []}
    # em dezembro, o fim do ano corrente já é o próprio mês: os quatro pontos começam no ano seguinte
    ano = int(hoje[0][:4]) + (hoje[0][5:7] == "12")
    f = pd.read_csv(PASTA / "focus_anuais.csv")
    fu = f[(f.data == f.data.max()) & (f.indicador == "Selic")].sort_values("ano")
    out["focus"] = [hoje] + [[f"{int(a)}-12-01", float(v)] for a, v in fu[["ano", "mediana"]].values if ano <= a < ano + 4]
    out["data_focus"] = f.data.max()
    a = pd.read_csv(DADOS / "b3" / "ajustes.csv", usecols=["data", "contrato", "vencimento", "taxa_ajuste"], dtype={"data": str})
    a = a[a.contrato.str.startswith("DI1")].dropna(subset=["taxa_ajuste"])
    d = a.data.max()
    g = a[(a.data == d) & (a.vencimento > d)]
    if g.empty:
        return out
    curva = {c: (float(t), float(n)) for c, t, n in zip(g.contrato, g.taxa_ajuste, du(d, g.vencimento.values))}
    for y in range(ano, ano + 4):
        fim = f"DI1F{(y + 1) % 100:02d}"
        if fim not in curva:
            continue
        t2, n2 = curva[fim]
        t1, n1 = curva.get(f"DI1F{y % 100:02d}", (0.0, 0.0))  # contrato anterior já vencido: o "ano" é o que resta dele
        termo = ((1 + t2 / 100) ** (n2 / 252) / (1 + t1 / 100) ** (n1 / 252)) ** (252 / (n2 - n1)) - 1
        out["di"].append([f"{y}-12-01", round(t2, 3), "F" + fim[-2:]])
        out["mercado"].append([f"{y}-12-01", round(termo * 100, 3)])
    out["mercado"] = [hoje] + out["mercado"]
    out["data_curva"] = d
    return out


def montar() -> dict:
    e = _fred()
    metas = json.loads((RAIZ / "config" / "metas_inflacao.json").read_text(encoding="utf-8"))
    return {"inflacao": inflacao(), "metas": metas["paises"], "metas_data": metas.get("atualizado_em"),
            "atividade": atividade(), "pib_br": pib_brasil(), "pib_us": pib_eua(e), "treasuries": treasuries(e), "divida": divida(), "estabiliza": primario_estabiliza(), "reservas": reservas()}


if __name__ == "__main__":
    m = montar()
    print({k: (len(v) if hasattr(v, "__len__") else v) for k, v in m.items()})
    print(m["pib_br"][-4:])
    print(m["pib_us"][-3:])
    print(m["treasuries"])
    print(len(json.dumps(m)) / 1e3, "kB")
