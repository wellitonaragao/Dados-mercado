"""Política fiscal (etapa 05): cálculos da aba "Dívida, leilões e expectativas" da página Fiscal.

Lê só arquivos já coletados (dados/fiscal/*.csv de scripts/coleta/fiscal_divida.py e scripts/coleta/fiscal.py, bcb_sgs.csv,
focus_anuais.csv, leiloes_tesouro.csv e titulos_publicos.csv da ANBIMA) e devolve um dicionário pronto para o
navegador. Textos, conceitos, cenários hipotéticos e o catálogo de fontes ficam em config/politica_fiscal.json.

Também traz a dinâmica da dívida usada no simulador da página (a mesma fórmula do JavaScript), para os testes.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import math

import numpy as np
import pandas as pd

from comum import hoje_brasilia, oferta_uma_vez  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "dados"
FIS = DADOS / "fiscal"
CONF = RAIZ / "config" / "politica_fiscal.json"
CONF_FISCAL = RAIZ / "config" / "fiscal.json"


def _r(v, n=3):
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return v
    return None if math.isnan(f) or math.isinf(f) else round(f, n)


def tab(df: pd.DataFrame, cols: list[str], n=3) -> dict:
    if df is None or df.empty:
        return {"colunas": cols, "linhas": []}
    return {"colunas": cols, "linhas": [[x if isinstance(x, str) else _r(x, n) for x in r] for r in df[cols].itertuples(index=False)]}


def _csv(caminho: Path, **kw) -> pd.DataFrame:
    return pd.read_csv(caminho, **kw) if caminho.exists() else pd.DataFrame()


# ---------------------------------------------------------------- dinâmica da dívida (igual à do simulador)
def fator_crescimento(g: float, pi: float) -> float:
    """(1 + γ) = (1 + g)(1 + π), com g e π em % ao ano."""
    return (1 + g / 100) * (1 + pi / 100)


def proxima_divida(d: float, i: float, g: float, pi: float, p: float, sfa: float = 0.0) -> float:
    """d(t+1) = d(t) × (1 + i) ÷ [(1 + g)(1 + π)] − primário + ajuste estoque-fluxo. Tudo em % do PIB ou % ao ano."""
    return d * (1 + i / 100) / fator_crescimento(g, pi) - p + sfa


def primario_estabilizador(d: float, i: float, g: float, pi: float, sfa: float = 0.0) -> float:
    """Primário (% do PIB) que mantém a dívida constante: p* = d × (i − γ) ÷ (1 + γ) + ajuste estoque-fluxo."""
    G = fator_crescimento(g, pi)
    return d * ((1 + i / 100) - G) / G + sfa


def decompor(d: float, i: float, g: float, pi: float, p: float, sfa: float = 0.0) -> dict:
    """Variação da dívida em um ano, em p.p. do PIB, separada em juros, inflação, crescimento real, primário e ajuste.

    juros = d·i/(1+γ); inflação = −d·π(1+g)/(1+γ); crescimento = −d·g/(1+γ). A soma é exatamente d(t+1) − d(t).
    """
    G = fator_crescimento(g, pi)
    out = {"juros": d * (i / 100) / G, "inflacao": -d * (pi / 100) * (1 + g / 100) / G, "crescimento": -d * (g / 100) / G,
           "primario": -p, "ajuste": sfa}
    out["total"] = sum(out.values())
    return out


def trajetoria(d0: float, anos: int, i, g, pi, p, sfa=0.0) -> list[float]:
    """Caminho da dívida; i, g, π, p e sfa podem ser números ou listas por ano (a última posição se repete)."""
    pega = lambda x, k: (x[min(k, len(x) - 1)] if isinstance(x, (list, tuple)) else x)  # noqa: E731
    pts = [d0]
    for k in range(anos):
        pts.append(proxima_divida(pts[-1], pega(i, k), pega(g, k), pega(pi, k), pega(p, k), pega(sfa, k)))
    return pts


# ---------------------------------------------------------------- leitura de séries
def sgs(cod: int) -> pd.Series:
    d = _csv(DADOS / "macro" / "bcb_sgs.csv", dtype={"data": str}, usecols=["codigo", "data", "valor"])
    if d.empty:
        return pd.Series(dtype=float)
    x = d[d.codigo == cod].dropna(subset=["valor"]).sort_values("data")
    return pd.Series(x.valor.values.astype(float), index=x.data.values)


def rmd() -> pd.DataFrame:
    return _csv(FIS / "rmd_divida.csv", dtype={"data": str, "tabela": str})


def rmd_largo(r: pd.DataFrame, tabela: str, series: list[str] | None = None) -> pd.DataFrame:
    x = r[r.tabela == tabela]
    if series:
        x = x[x.serie.isin(series)]
    return x.pivot_table(index="data", columns="serie", values="valor", aggfunc="last").sort_index()


# ---------------------------------------------------------------- 1. três medidas da dívida
def medidas() -> pd.DataFrame:
    """DBGG e DLSP (% do PIB, BCB) e DPF ÷ PIB de 12 meses (cálculo do site com o estoque do Tesouro)."""
    db, dl, pib = sgs(13762), sgs(4513), sgs(4382)
    f = _csv(FIS / "fatores_variacao.csv", dtype={"data": str})
    out = pd.DataFrame({"dbgg": db, "dlsp": dl})
    if len(f) and len(pib):
        dpf = f.set_index("data").estoque  # R$ milhões, posição no fim do mês
        out["dpf"] = (dpf / pib.reindex(dpf.index)) * 100
    out = out[out.index >= "2006-12-01"].sort_index()
    out.index.name = "data"
    return out.reset_index()


# ---------------------------------------------------------------- 2. gestão da dívida (RMD, emissões e fatores)
def gestao(r: pd.DataFrame) -> dict:
    """Custo, prazo, composição, detentores, vencimentos e reserva de liquidez da dívida federal, do anexo do RMD."""
    out = {}
    if r.empty:
        return out
    selic = sgs(432)
    selic_m = selic.groupby(selic.index.str[:7]).last()
    custo = pd.DataFrame({
        "custo_dpf": rmd_largo(r, "4.2", ["DPF"]).get("DPF"),
        "custo_dpmfi": rmd_largo(r, "4.2", ["DPMFi"]).get("DPMFi"),
        "custo_emissao": rmd_largo(r, "4.3", ["DPMFi"]).get("DPMFi"),
    })
    custo["selic"] = [selic_m.get(d[:7]) for d in custo.index]
    custo.index.name = "data"
    out["custo"] = tab(custo.reset_index(), ["data", "custo_dpf", "custo_dpmfi", "custo_emissao", "selic"], 2)
    ult = lambda t: r[r.tabela == t].sort_values("data").groupby("serie").last()  # noqa: E731
    c42, c43, p37 = ult("4.2"), ult("4.3"), ult("3.7")
    titulos = ["DPF", "DPMFi", "LFT", "LTN", "NTN-B", "NTN-F", "DPFe"]
    out["por_titulo"] = [[t, _r(c42.valor.get(t), 2), _r(c43.valor.get(t), 2), _r(p37.valor.get(t), 2)] for t in titulos]
    out["por_titulo_data"] = {k: (v.data.max() if len(v) else None) for k, v in (("custo", c42), ("emissao", c43), ("prazo", p37))}
    pr = rmd_largo(r, "3.7", ["DPF", "DPMFi"]).rename(columns={"DPF": "prazo_dpf", "DPMFi": "prazo_dpmfi"})
    pr.index.name = "data"
    out["prazo"] = tab(pr.reset_index(), ["data", "prazo_dpf", "prazo_dpmfi"], 2)
    # parcela da DPF que vence em 12 meses = soma do anexo 3.3 ÷ soma do anexo 2.4 (cálculo do site)
    v12 = rmd_largo(r, "3.3")
    est = rmd_largo(r, "2.4")
    nums = lambda df: df[[c for c in df.columns if not c.endswith("(%)")]].sum(axis=1)  # noqa: E731
    if len(v12) and len(est):
        pct = (nums(v12) / nums(est).reindex(v12.index) * 100).dropna()
        out["vencer12"] = tab(pd.DataFrame({"data": pct.index, "pct12": pct.values}), ["data", "pct12"], 2)
    comp = est[[c for c in est.columns if c.endswith("(%)")]]
    comp.columns = [c[:-4] for c in comp.columns]
    out["composicao"] = {"series": list(comp.columns), **tab(comp.reset_index(), ["data", *comp.columns], 2)}
    det = rmd_largo(r, "2.7")
    det = det[[c for c in det.columns if c.endswith("(%)")]]
    det.columns = [c[:-4] for c in det.columns]
    out["detentores"] = {"series": list(det.columns), **tab(det.reset_index(), ["data", *det.columns], 2)}
    res = rmd_largo(r, "6.1")
    if len(res):
        res = res.rename(columns={"Reserva de liquidez": "reserva", "Valor prudencial (3 meses de vencimentos)": "prudencial", "Índice de liquidez": "indice"})
        out["reserva"] = tab(res.reset_index(), ["data", "reserva", "prudencial", "indice"], 2)
    cr = _csv(FIS / "rmd_cronograma.csv", dtype={"data_base": str, "vencimento": str})
    if len(cr):
        cr = cr[cr.data_base == cr.data_base.max()].sort_values("vencimento")
        for c in ("ltn_ntnf", "lft", "ntnb", "ntnc", "demais", "total"):
            cr[c] = cr[c] / 1000  # R$ bilhões
        out["cronograma"] = {"data_base": cr.data_base.iat[0], **tab(cr, ["vencimento", "ltn_ntnf", "lft", "ntnb", "ntnc", "demais", "total"], 2)}
    e = _csv(FIS / "emissoes_resgates.csv", dtype={"data": str})
    if len(e):
        e = e.sort_values("data").set_index("data")
        x = pd.DataFrame({k: e[k] / 1000 for k in ("emissoes_dpmfi", "resgates_dpmfi", "vencimentos", "compras", "emissao_liquida_dpmfi") if k in e})
        soma = lambda k: e[k].rolling(12).sum()  # noqa: E731
        x["rolagem_12m"] = soma("emissoes_dpmfi") / soma("resgates_dpmfi") * 100
        x.index.name = "data"
        out["emissoes"] = tab(x.reset_index(), ["data", *x.columns], 2)
    f = _csv(FIS / "fatores_variacao.csv", dtype={"data": str})
    if len(f):
        f = f.sort_values("data").set_index("data")
        y = pd.DataFrame({"emissao_liquida_12m": f.emissao_resgate_liquido.rolling(12).sum() / 1000,
                          "juros_12m": f.juros_apropriados.rolling(12).sum() / 1000,
                          "variacao_12m": f.variacao.rolling(12).sum() / 1000}).dropna()
        y.index.name = "data"
        out["fatores12"] = tab(y.reset_index(), ["data", "emissao_liquida_12m", "juros_12m", "variacao_12m"], 1)
    return out


# ---------------------------------------------------------------- 3. monitor de leilões
GRUPOS = ["LFT", "LTN", "NTN-F", "NTN-B"]


def leiloes(dias_recentes: int = 365) -> dict:
    """Leilões recentes por título (colocação, taxas e distância do secundário em bps) e médias mensais."""
    l = _csv(DADOS / "macro" / "leiloes_tesouro.csv", dtype={"data": str, "vencimento": str})
    if l.empty:
        return {}
    l = oferta_uma_vez(l[l.tipo.isin(["Venda", "Extra Venda"])])
    l["primeira"] = l.volta.astype(str).str.startswith("1")
    chave = [l.data, l.titulo, l.vencimento]
    volta1, volta2 = (lambda c: l[c].where(l.primeira).groupby(chave)), (lambda c: l[c].where(~l.primeira).groupby(chave))  # noqa: E731
    a = pd.DataFrame({
        "oferta": volta1("oferta").sum(), "aceita": volta1("quantidade_aceita").sum(),
        "oferta2": volta2("oferta").sum(), "aceita2": volta2("quantidade_aceita").sum(),
        "taxa_media": volta1("taxa_media").max(), "taxa_corte": volta1("taxa_corte").max(),
        "financeiro": l.financeiro.groupby(chave).sum() / 1e6,
    }).reset_index()
    a["colocacao"] = np.where(a.oferta > 0, a.aceita / a.oferta * 100, np.nan)
    a["colocacao2"] = np.where(a.oferta2 > 0, a.aceita2 / a.oferta2 * 100, np.nan)
    for c in ("taxa_media", "taxa_corte"):  # sem venda, o Tesouro publica taxa zero
        a.loc[(a[c] <= 0) | (a.aceita <= 0), c] = np.nan
    t = _csv(DADOS / "anbima" / "titulos_publicos.csv", dtype={"data": str, "vencimento": str}, usecols=["data", "titulo", "vencimento", "tx_indicativa"])
    if len(t):
        a = a.merge(t.rename(columns={"tx_indicativa": "secundario"}), on=["data", "titulo", "vencimento"], how="left")
    else:
        a["secundario"] = np.nan
    a["dif_bps"] = (a.taxa_corte - a.secundario) * 100
    a.loc[a.titulo == "LFT", "dif_bps"] = np.nan  # na LFT a taxa é ágio/deságio sobre a Selic; diferença em bps não é comparável
    lim = (pd.Timestamp(a.data.max()) - pd.Timedelta(days=dias_recentes)).strftime("%Y-%m-%d")
    rec = a[(a.data >= lim) & (a.titulo.isin(GRUPOS))].sort_values(["data", "titulo", "vencimento"], ascending=[False, True, True])
    a["mes"] = a.data.str[:7] + "-01"
    m = a[a.titulo.isin(GRUPOS)].groupby(["mes", "titulo"]).agg(fin=("financeiro", "sum"), aceita=("aceita", "sum"), oferta=("oferta", "sum"),
                                                                   dif=("dif_bps", "mean")).reset_index()
    m["col"] = np.where(m.oferta > 0, m.aceita / m.oferta * 100, np.nan)
    larg = {}
    for k, nome in (("fin", "financeiro"), ("col", "colocacao"), ("dif", "dif_bps")):
        p = m.pivot(index="mes", columns="titulo", values=k).reindex(columns=GRUPOS)
        p.columns = [f"{nome}_{c}" for c in p.columns]
        larg[k] = p
    mens = pd.concat(larg.values(), axis=1).sort_index()
    mens.index.name = "mes"
    cols = ["mes", *[f"financeiro_{c}" for c in GRUPOS], *[f"colocacao_{c}" for c in GRUPOS], *[f"dif_bps_{c}" for c in GRUPOS]]
    return {
        "recentes": tab(rec, ["data", "titulo", "vencimento", "oferta", "aceita", "colocacao", "colocacao2", "taxa_media", "taxa_corte", "secundario", "dif_bps", "financeiro"], 4),
        "mensal": tab(mens.reset_index(), cols, 2),
        "ultima_data": a.data.max(),
    }


# ---------------------------------------------------------------- 4. expectativas comparadas
FOCUS_NOMES = {"dbgg": "Dívida bruta do governo geral", "primario": "Resultado primário", "nominal": "Resultado nominal"}
IFI_NOMES = {"dbgg": "Dívida Bruta do Governo Geral (% do PIB)", "primario": "Resultado Primário do Setor Público Consolidado (% do PIB)",
             "primario_central": "dos quais Governo Central", "nominal": "Resultado Nominal (% do PIB)"}
FMI_NOMES = {"dbgg": "divida_bruta", "primario": "primario", "nominal": "nominal"}


def _prisma_pct(p: pd.DataFrame) -> pd.DataFrame:
    """Medianas do Prisma por mês de envio e ano: dívida bruta (% do PIB) e primário e nominal do governo central em % do PIB
    (valor em R$ ÷ PIB nominal, ambos medianas; aproximação do site)."""
    if p.empty:
        return pd.DataFrame()
    m = p[p.estatistica == "Mediana"].copy()
    m["chave"] = m.variavel.map(lambda v: "dbgg" if v.startswith("Dívida Bruta") else
                                "primario_central_rs" if v.startswith("Resultado Primário") else
                                "nominal_central_rs" if v.startswith("Resultado Nominal") else
                                "pib" if v.startswith("PIB Nominal") else None)
    w = m.dropna(subset=["chave"]).pivot_table(index=["envio", "ano"], columns="chave", values="valor", aggfunc="last")
    if "pib" in w:
        for k in ("primario_central", "nominal_central"):
            if f"{k}_rs" in w:
                w[k] = w[f"{k}_rs"] / w.pib * 100
    return w.reset_index()


def expectativas() -> dict:
    """Projeções de dívida e primário para 3 anos lado a lado: Focus, Prisma, IFI, FMI e meta do governo."""
    hoje = hoje_brasilia()
    ano = hoje.year
    anos = [ano, ano + 1, ano + 2]
    fo = _csv(DADOS / "macro" / "focus_anuais.csv", dtype={"data": str})
    fo_u = fo[fo.data == fo.data.max()] if len(fo) else fo
    ifi = _csv(FIS / "ifi_projecoes.csv", dtype={"atualizacao": str})
    ifi_u = ifi[ifi.atualizacao == ifi.atualizacao.max()] if len(ifi) else ifi
    fmi = _csv(FIS / "fmi_pares.csv")
    fmi = fmi[fmi.pais == "BRA"] if len(fmi) else fmi
    pr = _prisma_pct(_csv(FIS / "prisma_fiscal.csv", dtype={"envio": str}))
    pr_u = pr[pr.envio == pr.envio.max()] if len(pr) else pr
    metas = json.loads(CONF_FISCAL.read_text(encoding="utf-8")).get("metas_primario_governo_central", {}) if CONF_FISCAL.exists() else {}

    def focus(k, a):
        x = fo_u[(fo_u.indicador == FOCUS_NOMES[k]) & (fo_u.ano == a)] if len(fo_u) else fo_u
        return _r(x.mediana.iat[0], 2) if len(x) else None

    def ifi_v(k, a):
        x = ifi_u[(ifi_u.variavel == IFI_NOMES[k]) & (ifi_u.ano == a)] if len(ifi_u) else ifi_u
        return _r(x.valor.iat[0], 2) if len(x) else None

    def fmi_v(k, a):
        x = fmi[(fmi.indicador == FMI_NOMES[k]) & (fmi.ano == a)] if len(fmi) else fmi
        return _r(x.valor.iat[0], 2) if len(x) else None

    def pr_v(k, a):
        if pr_u.empty or k not in pr_u:
            return None
        x = pr_u[pr_u.ano == a][k]
        return _r(x.iat[0], 2) if len(x) and pd.notna(x.iat[0]) else None

    linhas = []
    for var, rot in (("dbgg", "Dívida bruta (% do PIB)"), ("primario", "Resultado primário (% do PIB)"), ("nominal", "Resultado nominal (% do PIB)")):
        fontes = [("Focus (BCB)", "setor público consolidado" if var != "dbgg" else "governo geral, conceito BCB", [focus(var, a) for a in anos]),
                  ("Prisma Fiscal (Fazenda)", "governo central (conversão para % do PIB pelo site)" if var != "dbgg" else "rótulo da fonte; ver nota",
                   [pr_v("dbgg" if var == "dbgg" else f"{var}_central", a) for a in anos]),
                  ("IFI (Senado)", "setor público consolidado" if var == "primario" else "governo geral, conceito BCB" if var == "dbgg" else "setor público consolidado",
                   [ifi_v(var, a) for a in anos]),
                  ("FMI (WEO)", "governo geral, metodologia do FMI", [fmi_v(var, a) for a in anos])]
        if var == "primario":
            fontes.insert(3, ("IFI (Senado)", "governo central", [ifi_v("primario_central", a) for a in anos]))
            fontes.append(("Meta do governo (LDO)", "governo central, centro da meta", [_r(metas.get(str(a)), 2) for a in anos]))
        for fonte, abr, vals in fontes:
            linhas.append([rot, fonte, abr, *vals])
    datas = {"focus": fo.data.max() if len(fo) else None, "prisma": pr.envio.max() if len(pr) else None,
             "ifi": ifi.atualizacao.max() if len(ifi) else None}

    # revisões: como a projeção para o ano corrente e o seguinte mudou ao longo do tempo
    rev = {}
    for a in (ano, ano + 1):
        s = {}
        if len(fo):
            for k in ("dbgg", "primario"):
                x = fo[(fo.indicador == FOCUS_NOMES[k]) & (fo.ano == a)].sort_values("data")
                x = x.groupby(x.data.str[:7]).last()
                s[f"focus_{k}"] = [[d + "-01", _r(v, 2)] for d, v in zip(x.index, x.mediana)]
        if len(pr):
            x = pr[pr.ano == a].sort_values("envio")
            for k, c in (("dbgg", "dbgg"), ("primario", "primario_central")):
                if c in x:
                    s[f"prisma_{k}"] = [[d, _r(v, 2)] for d, v in zip(x.envio, x[c]) if pd.notna(v)]
        rev[str(a)] = s
    return {"anos": anos, "colunas": ["Variável", "Fonte", "Abrangência", *[str(a) for a in anos]], "linhas": linhas, "datas": datas, "revisoes": rev}


# ---------------------------------------------------------------- 5. renúncias (gastos tributários)
def renuncias() -> dict:
    g = _csv(FIS / "gastos_tributarios.csv")
    if g.empty:
        return {}
    g = g.sort_values(["relatorio", "ano"])
    return tab(g, ["relatorio", "ano", "tipo", "gasto_rs_bi", "gt_pib_pct", "gt_arrecadacao_pct"], 2)


# ---------------------------------------------------------------- montagem
def montar() -> dict:
    """Monta a página Dívida, leilões e expectativas."""
    cfg = json.loads(CONF.read_text(encoding="utf-8"))
    r = rmd()
    md = medidas()
    ge = gestao(r)
    lft = None
    if "composicao" in ge and ge["composicao"]["linhas"]:
        cols = ge["composicao"]["colunas"]
        k = next((i for i, c in enumerate(cols) if c.lower().startswith("taxa flut")), None)
        lft = ge["composicao"]["linhas"][-1][k] if k is not None else None
    return {
        "gerado_com": hoje_brasilia().isoformat(),
        "medidas": tab(md, ["data", "dbgg", "dlsp", "dpf"], 2),
        "gestao": ge,
        "leiloes": leiloes(),
        "expectativas": expectativas(),
        "renuncias": renuncias(),
        "sim": {"pct_flutuante": lft, "custo_dpmfi": (ge.get("por_titulo") or [[None, None]])[1][1] if ge.get("por_titulo") else None},
        "cfg": {k: v for k, v in cfg.items() if not k.startswith("_")},
    }


if __name__ == "__main__":
    out = montar()
    print({k: (len(v.get("linhas", [])) if isinstance(v, dict) and "linhas" in v else (list(v) if isinstance(v, dict) else v)) for k, v in out.items() if k != "cfg"})
