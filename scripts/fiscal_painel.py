"""Dados da página Fiscal: "o Brasil está no bom caminho?".

Três blocos:
1. Fundamentos (a conta fecha?): dívida, primário, primário que estabiliza a dívida, despesa real, qualidade da dívida.
2. Mercado (o mercado acredita?): prêmio de juro real Brasil − EUA, juro real longo, inflação implícita longa,
   inclinação, câmbio contra fundamentos e teste de dominância fiscal.
3. Eventos: notícias fiscais com a reação do mercado no dia e leilões do Tesouro.

Fórmula central (valores de 12 meses):
    primário que estabiliza = (i − g) / (1 + g) × dívida de 12 meses antes
    i = juros nominais pagos em 12 meses ÷ dívida de 12 meses antes; g = crescimento do PIB nominal em 12 meses.
Versão principal com a dívida bruta (convenção do mercado e da IFI); a da dívida líquida vai junto para comparação
(o juro implícito da líquida é maior, porque os ativos do governo, como as reservas, rendem menos que a dívida).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parents[1]
DADOS = RAIZ / "dados"
CFG = json.loads((RAIZ / "config" / "fiscal.json").read_text(encoding="utf-8"))
REF = json.loads((RAIZ / "config" / "referencias.json").read_text(encoding="utf-8"))


def _r(v, n=4):
    return None if v is None or (isinstance(v, float) and not np.isfinite(v)) or pd.isna(v) else round(float(v), n)


def tab(df: pd.DataFrame, cols: list[str], n=4) -> dict:
    return {"colunas": cols, "linhas": [[(x if c in ("data", "mes") or isinstance(x, str) else _r(x, n)) for c, x in zip(cols, r)]
                                         for r in df[cols].itertuples(index=False)]}


def de_tab(t: dict) -> pd.DataFrame:
    return pd.DataFrame(t.get("linhas", []), columns=t.get("colunas", [])) if t else pd.DataFrame()


def semanal_antes(df: pd.DataFrame, anos=3) -> pd.DataFrame:
    dt = pd.to_datetime(df.data)
    corte = dt.max() - pd.DateOffset(years=anos)
    return df[(dt >= corte) | (df.data == df.groupby(dt.dt.to_period("W")).data.transform("max"))]


def sgs(cods) -> pd.DataFrame:
    s = pd.read_csv(DADOS / "macro" / "bcb_sgs.csv", usecols=["codigo", "data", "valor"])
    s = s[s.codigo.isin(cods)].pivot_table(index="data", columns="codigo", values="valor")
    return s.sort_index()


def fred(cods) -> pd.DataFrame:
    e = pd.read_csv(DADOS / "macro" / "externo_fred.csv", usecols=["codigo", "data", "valor"])
    return e[e.codigo.isin(cods)].pivot_table(index="data", columns="codigo", values="valor").sort_index()


# ------------------------------------------------------------------ 1. fundamentos (mensal)
def fundamentos() -> pd.DataFrame:
    s = sgs([13762, 13761, 4513, 5793, 5783, 5727, 4382, 4478, 13522])
    m = s[s.index >= "2002-01-01"].copy()
    f = pd.DataFrame(index=m.index)
    f["dbgg"] = m[13762]
    f["dlsp"] = m[4513]
    f["prim12"] = -m[5793]                 # setor público consolidado, superávit positivo
    f["prim_gc12"] = -m[5783]              # governo federal (central), superávit positivo
    f["nominal12"] = -m[5727]
    f["juros12"] = m[5727] - m[5793]       # juros nominais em 12 meses, % PIB
    pib12 = m[4382]
    i = f.juros12 / 100 * pib12 / m[4478].shift(12)
    g = pib12 / pib12.shift(12) - 1
    f["i_impl"] = i * 100
    f["g_nom"] = g * 100
    f["i_real"] = ((1 + i) / (1 + m[13522] / 100) - 1) * 100
    f["p_estab_dlsp"] = (i - g) / (1 + g) * f.dlsp.shift(12)
    ib = f.juros12 / 100 * pib12 / m[13761].shift(12)
    f["i_impl_bruta"] = ib * 100
    f["i_real_bruta"] = ((1 + ib) / (1 + m[13522] / 100) - 1) * 100
    f["p_estab"] = (ib - g) / (1 + g) * f.dbgg.shift(12)
    f["gap_prim"] = f.prim12 - f.p_estab
    f["dbgg_var12"] = f.dbgg - f.dbgg.shift(12)
    f["dlsp_var12"] = f.dlsp - f.dlsp.shift(12)
    # metas do governo central (ano-calendário) e diferença para o piso da banda
    metas = {int(k): v for k, v in CFG["metas_primario_governo_central"].items()}
    ano = pd.Series(pd.to_datetime(f.index).year, index=f.index)
    f["meta_gc"] = ano.map(metas)
    f["gap_meta"] = f.prim_gc12 - (f.meta_gc - CFG["banda_meta"])
    # Resultado do Tesouro (governo central, valores constantes pelo IPCA): crescimento real em 12 meses
    r = pd.read_csv(DADOS / "fiscal" / "rtn.csv")
    r = r[r.tipo == "real"].pivot_table(index="mes", columns="item", values="valor").sort_index()
    s12 = r.rolling(12).sum()
    cres = (s12 / s12.shift(12) - 1) * 100
    # qualidade da dívida (Tesouro, DPF em mercado)
    d = pd.read_csv(DADOS / "fiscal" / "dpf.csv", index_col="mes")
    ren = {"pct_Selic (LFT)": "pct_lft", "pct_Prefixado (LTN e NTN-F)": "pct_pre", "pct_Inflação (NTN-B)": "pct_ntnb",
           "pct_Câmbio (dívida externa)": "pct_cambio", "pct_Outros": "pct_outros"}
    d = d.rename(columns=ren)
    # meses que só o Tesouro já publicou (mais recentes que o BCB) entram também
    f = f.reindex(sorted(set(f.index) | set(d.index) | set(r.index[r.index >= "2002-01-01"])))
    for k in ("despesa_total", "receita_liquida", "beneficios_previdencia", "pessoal", "discricionarias", "outras_obrigatorias"):
        if k in cres:
            f[f"real12_{k}"] = cres[k].reindex(f.index)
    f["despesa12_bi"] = (s12["despesa_total"] / 1000).reindex(f.index)
    f["receita12_bi"] = (s12["receita_liquida"] / 1000).reindex(f.index)
    for c in ["total_bi", "prazo_medio_anos", "vence_12m_pct", *ren.values()]:
        if c in d:
            f[c] = d[c].reindex(f.index)
    f["lft_var12"] = f.pct_lft - f.pct_lft.shift(12)
    f["vence_var12"] = f.vence_12m_pct - f.vence_12m_pct.shift(12)
    f.index.name = "mes"
    return f.reset_index()


# ------------------------------------------------------------------ 2. mercado (diário)
def mercado(macro: dict) -> pd.DataFrame:
    di = de_tab(macro.get("curva_di", {}))
    be = de_tab(macro.get("implicita_di", {}))
    if di.empty or be.empty:
        return pd.DataFrame()
    x = di.merge(be, on="data", how="outer").sort_values("data").set_index("data")
    fr = fred(["DFII10", "DGS10", "DTWEXBGS", "DCOILBRENTEU", "DFF", "BAMLEMRLCRPILAOAS"])
    s = sgs([1, 432])
    todas = sorted(set(x.index) | set(fr.index) | set(s.index))
    fr = fr.reindex(todas).ffill(limit=5)
    sd = s.reindex(todas).ffill(limit=5)
    x = x.reindex(todas)
    x["tips10"] = fr["DFII10"]
    x["premio_real"] = x.real10 - x.tips10
    x["real10_neutro"] = x.real10 - REF.get("juro_neutro_real", 5.0)
    x["inclinacao"] = x.di10 - x.di2
    x["ptax"] = sd[1]
    x["spread_latam"] = fr.get("BAMLEMRLCRPILAOAS")
    x = x[x.index >= "2015-01-01"]
    x = x[x.di1.notna() | x.real10.notna()]
    # dominância fiscal: correlação de 3 meses (63 pregões) entre a variação diária do DI de 1 ano (p.p.) e do dólar (%);
    # variações extremas (1% e 99% da amostra) são aparadas para um único dia não dominar a correlação
    dd = x[["di1", "di10", "ptax"]].dropna()
    apara = lambda v: v.clip(v.quantile(0.01), v.quantile(0.99))
    ddi1 = apara(dd.di1.diff())
    ddi10 = apara(dd.di10.diff())
    dpt = apara(np.log(dd.ptax).diff())
    x["corr_di1_dolar"] = ddi1.rolling(63, min_periods=50).corr(dpt).reindex(x.index)
    x["corr_di10_dolar"] = ddi10.rolling(63, min_periods=50).corr(dpt).reindex(x.index)
    # câmbio contra fundamentos: regressão semanal móvel (3 anos) do log do dólar contra dólar global, petróleo e diferencial de juros
    w = pd.DataFrame({"ptax": sd[1], "dxy": fr["DTWEXBGS"], "brent": fr["DCOILBRENTEU"], "dif": sd[432] - fr["DFF"]}).dropna()
    w.index = pd.to_datetime(w.index)
    w = w.resample("W-FRI").last().dropna()
    y = np.log(w.ptax.values)
    X = np.column_stack([np.ones(len(w)), np.log(w.dxy.values), np.log(w.brent.values), w.dif.values])
    res = np.full(len(w), np.nan)
    jan = 156
    for k in range(jan, len(w)):
        b, *_ = np.linalg.lstsq(X[k - jan:k + 1], y[k - jan:k + 1], rcond=None)
        res[k] = (y[k] - X[k] @ b) * 100
    rs = pd.Series(res, index=w.index.strftime("%Y-%m-%d"))
    x["cambio_residuo"] = rs.reindex(x.index).ffill(limit=6)
    # médias de 5 anos para comparar (prêmio e implícita)
    for c in ("premio_real", "be10"):
        v = x[c].copy()
        v.index = pd.to_datetime(v.index)
        x[f"{c}_med5a"] = v.rolling("1826D", min_periods=500).mean().values
    x.index.name = "data"
    return x.reset_index()


# ------------------------------------------------------------------ índices 0–100: fundamentos e mercado
def indices(fm: pd.DataFrame, mk: pd.DataFrame) -> pd.DataFrame:
    def pct(s, melhor_alto):
        r = s.rank(pct=True) * 100
        return r if melhor_alto else 100 - r
    f = fm.set_index("mes")
    pf = pd.concat([pct(f.gap_prim, True), pct(f.dbgg_var12, False), pct(f.real12_despesa_total, False), pct(f.lft_var12, False)], axis=1)
    m = mk.copy()
    m["mes"] = m.data.str[:7] + "-01"
    mm = m.groupby("mes")[["premio_real", "real10", "be10", "corr_di1_dolar", "cambio_residuo"]].last()
    pm = pd.concat([pct(mm[c], False) for c in mm.columns], axis=1)
    out = pd.DataFrame({"fundamentos": pf.mean(axis=1, skipna=True).where(pf.notna().sum(axis=1) >= 2),
                        "mercado": pm.mean(axis=1, skipna=True).where(pm.notna().sum(axis=1) >= 3)})
    out = out[out.index >= "2010-01-01"].dropna(how="all")
    out.index.name = "mes"
    return out.reset_index()


# ------------------------------------------------------------------ Focus fiscal
def focus() -> pd.DataFrame:
    f = pd.read_csv(DADOS / "macro" / "focus_anuais.csv", usecols=["data", "indicador", "ano", "mediana"])
    f = f[f.indicador.isin(["Resultado primário", "Resultado nominal", "Dívida bruta do governo geral",
                            "Dívida líquida do setor público", "PIB Total", "Selic", "IPCA"]) & (f.data >= "2018-01-01")]
    f["sem"] = pd.to_datetime(f.data).dt.to_period("W")
    f = f.sort_values("data").groupby(["indicador", "ano", "sem"]).tail(1)
    hoje = int(f.data.max()[:4])
    f = f[(f.ano >= 2018) & (f.ano <= hoje + 4)]
    return f[["data", "indicador", "ano", "mediana"]]


# ------------------------------------------------------------------ leilões do Tesouro
def leiloes() -> pd.DataFrame:
    l = pd.read_csv(DADOS / "macro" / "leiloes_tesouro.csv")
    l = l[l.tipo.str.contains("Venda") & (l.data >= "2010-01-01")].copy()
    l["mes"] = l.data.str[:7] + "-01"
    l["grupo"] = l.titulo.map({"LFT": "lft", "LTN": "pre", "NTN-F": "pre", "NTN-B": "ntnb"}).fillna("outros")
    fin = l.pivot_table(index="mes", columns="grupo", values="financeiro", aggfunc="sum").fillna(0) / 1e9
    p = l[l.volta.astype(str).str.startswith("1")]
    ac = p.groupby("mes").apply(lambda g: g.quantidade_aceita.sum() / g.oferta.sum() * 100 if g.oferta.sum() else np.nan, include_groups=False)
    out = pd.DataFrame(index=fin.index)
    for k in ("lft", "pre", "ntnb"):
        out[k] = fin.get(k, 0.0)
    tot12 = fin.sum(axis=1).rolling(12).sum()
    out["pct_lft_12m"] = fin.get("lft", 0).rolling(12).sum() / tot12 * 100
    out["aceite_pct"] = ac
    out.index.name = "mes"
    return out.reset_index()


# ------------------------------------------------------------------ notícias com reação do mercado
def noticias(mk: pd.DataFrame) -> list:
    c = DADOS / "fiscal" / "noticias.csv"
    if not c.exists():
        return []
    n = pd.read_csv(c, dtype=str).sort_values(["data", "hora"], ascending=False)
    n = n[n.data >= (pd.Timestamp(n.data.max()) - pd.Timedelta(days=90)).strftime("%Y-%m-%d")]
    m = mk.set_index("data")[["di10", "real10", "ptax"]].dropna(how="all")
    var = pd.DataFrame({"ddi10": m.di10.diff() * 100, "dreal10": m.real10.diff() * 100, "dptax": m.ptax.pct_change() * 100})
    out = []
    for r in n.itertuples():
        # notícia depois das 17h conta para o pregão seguinte
        alvo = r.data if (r.hora or "00:00") < "17:00" else (pd.Timestamp(r.data) + pd.Timedelta(days=1)).strftime("%Y-%m-%d")
        dias = var.index[var.index >= alvo]
        v = var.loc[dias[0]] if len(dias) else None
        out.append({"data": r.data, "hora": r.hora, "fonte": r.fonte, "titulo": r.titulo, "link": r.link, "temas": r.temas,
                    "pregao": dias[0] if len(dias) else None,
                    "ddi10": _r(v.ddi10, 1) if v is not None else None, "dreal10": _r(v.dreal10, 1) if v is not None else None,
                    "dptax": _r(v.dptax, 2) if v is not None else None})
    return out


def montar(macro: dict) -> dict:
    fm = fundamentos()
    mk = mercado(macro)
    ix = indices(fm, mk) if len(mk) else pd.DataFrame(columns=["mes", "fundamentos", "mercado"])
    colsf = [c for c in fm.columns if c != "mes"]
    colsm = ["real10", "be10", "di1", "di2", "di10", "tips10", "premio_real", "premio_real_med5a", "be10_med5a", "real10_neutro",
             "inclinacao", "ptax", "spread_latam", "corr_di1_dolar", "corr_di10_dolar", "cambio_residuo"]
    mk_c = semanal_antes(mk[["data", *colsm]]) if len(mk) else mk
    return {
        "mensal": tab(fm, ["mes", *colsf]),
        "diario": tab(mk_c, ["data", *colsm]) if len(mk) else {"colunas": [], "linhas": []},
        "indices": tab(ix, ["mes", "fundamentos", "mercado"], 1),
        "focus": tab(focus(), ["data", "indicador", "ano", "mediana"], 3),
        "leiloes": tab(leiloes(), ["mes", "lft", "pre", "ntnb", "pct_lft_12m", "aceite_pct"], 2),
        "noticias": noticias(mk) if len(mk) else [],
        "cfg": {**CFG, "juro_neutro_real": REF.get("juro_neutro_real", 5.0)},
    }


if __name__ == "__main__":
    import macro_painel
    m = macro_painel.montar()
    out = montar(m)
    print({k: (len(v["linhas"]) if isinstance(v, dict) and "linhas" in v else len(v)) for k, v in out.items()})
