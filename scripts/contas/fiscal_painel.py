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

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json

import numpy as np
import pandas as pd

from comum import juro_neutro_bc, oferta_uma_vez

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "dados"
CFG = json.loads((RAIZ / "config" / "fiscal.json").read_text(encoding="utf-8"))
REF = json.loads((RAIZ / "config" / "referencias.json").read_text(encoding="utf-8"))



def prazo_vencimentos_rmd(rmd: pd.DataFrame) -> pd.DataFrame:
    """Prazo médio da DPF (anos, anexo 3.7 do RMD) e parcela do estoque que vence em 12 meses (%):
    soma do anexo 3.3 (a vencer em 12 meses, R$ bi) dividida pela soma do anexo 2.4 (estoque, R$ bi).
    Mês em que falta alguma parte fica vazio."""
    tab = rmd.tabela.astype(str)

    def soma(t: str) -> pd.Series:
        x = rmd[(tab == t) & ~rmd.serie.str.endswith("(%)")]
        w = x.pivot_table(index="data", columns="serie", values="valor", aggfunc="last")
        return w.sum(axis=1, min_count=w.shape[1]) if w.shape[1] else pd.Series(dtype=float)

    prazo = rmd[(tab == "3.7") & (rmd.serie == "DPF")].groupby("data").valor.last()
    vence = soma("3.3") / soma("2.4") * 100
    return pd.DataFrame({"prazo_medio_anos": prazo, "vence_12m_pct": vence}).sort_index()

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
    """Fundamentos fiscais por mês, em % do PIB (superávit positivo): dívida, primário, juros, primário que estabiliza a dívida e despesa real
    em 12 meses."""
    s = sgs([13762, 13761, 4513, 5793, 5783, 5727, 4382, 4478, 13522])
    m = s[s.index >= "2002-01-01"].copy()
    f = pd.DataFrame(index=m.index)
    f["dbgg"] = m[13762]
    f["dlsp"] = m[4513]
    f["prim12"] = -m[5793]                 # setor público consolidado, superávit positivo
    f["prim_gc12"] = -m[5783]              # governo federal (central), superávit positivo
    f["nominal12"] = -m[5727]
    f["juros12"] = m[5727] - m[5793]       # juros nominais em 12 meses, % PIB
    pib12 = m[4382].copy()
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
    for k in ("despesa_total", "receita_total", "transferencias", "receita_liquida", "beneficios_previdencia", "pessoal", "discricionarias", "outras_obrigatorias"):
        if k in cres:
            f[f"real12_{k}"] = cres[k].reindex(f.index)
    f["despesa12_bi"] = (s12["despesa_total"] / 1000).reindex(f.index)
    f["receita12_bi"] = (s12["receita_liquida"] / 1000).reindex(f.index)
    for c in ["total_bi", "prazo_medio_anos", "vence_12m_pct", *ren.values()]:
        if c in d:
            f[c] = d[c].reindex(f.index)
    # prazo médio e parcela que vence em 12 meses: números oficiais do Tesouro (RMD), com a mesma conta desde 2005
    rmd_arq = DADOS / "fiscal" / "rmd_divida.csv"
    if rmd_arq.exists():
        of = prazo_vencimentos_rmd(pd.read_csv(rmd_arq, dtype={"tabela": str, "data": str}))
        for c in of:
            f[c] = of[c].reindex(f.index)
    f["lft_var12"] = f.pct_lft - f.pct_lft.shift(12)
    # decomposição da variação da dívida bruta em 12 meses (p.p. do PIB): juros + crescimento + primário + resto
    f["dec_juros"] = f.juros12
    f["dec_crescimento"] = -(f.g_nom / 100) / (1 + f.g_nom / 100) * f.dbgg.shift(12)
    f["dec_primario"] = -f.prim12
    f["dec_resto"] = f.dbgg_var12 - f.dec_juros - f.dec_crescimento - f.dec_primario
    # qualidade do primário do governo central (valores correntes, 12 meses, % do PIB)
    rc = pd.read_csv(DADOS / "fiscal" / "rtn.csv")
    rc = rc[rc.tipo == "corrente"].pivot_table(index="mes", columns="item", values="valor").sort_index().rolling(12).sum()
    pibm = pib12.reindex(f.index).ffill(limit=2)
    extra = sum(rc[k] for k in ("concessoes", "dividendos", "recursos_naturais") if k in rc)
    f["extra_pib"] = (extra.reindex(f.index) / pibm * 100) if not isinstance(extra, int) else np.nan
    f["prim_rtn_pib"] = rc["primario"].reindex(f.index) / pibm * 100
    f["prim_sem_extra"] = f.prim_rtn_pib - f.extra_pib
    if "discricionarias" in s12:
        f["discr_pct"] = (s12["discricionarias"] / s12["despesa_total"] * 100).reindex(f.index)
    for k, c in (("beneficios_previdencia", "prev_pct"), ("pessoal", "pessoal_pct")):
        if k in s12:
            f[c] = (s12[k] / s12["despesa_total"] * 100).reindex(f.index)
    # custo de 1 p.p. de Selic sobre a dívida em LFT, em % do PIB por ano
    f["custo_selic_lft"] = f.pct_lft / 100 * f.total_bi * 1000 / pibm
    f["custo_selic_lft_bi"] = f.pct_lft / 100 * f.total_bi * 0.01
    f["vence_var12"] = f.vence_12m_pct - f.vence_12m_pct.shift(12)
    f.index.name = "mes"
    return f.reset_index()


# ------------------------------------------------------------------ 2. mercado (diário)
def mercado(macro: dict) -> pd.DataFrame:
    """Preços ligados ao risco fiscal, por dia: juro real, implícita, prêmio contra os EUA, correlação DI × dólar em 3 meses e resíduo do câmbio."""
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
    x["real10_neutro"] = x.real10 - np.array([juro_neutro_bc(str(d)[:10]) for d in x.index])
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


# ------------------------------------------------------------------ prêmio fiscal dentro da NTN-B de 10 anos
def premio_ntnb(mk: pd.DataFrame, fo: pd.DataFrame) -> pd.DataFrame:
    """Juro real esperado para os próximos 10 anos = média da Selic real projetada pelo Focus nos 4 anos seguintes
    ((1 + Selic) ÷ (1 + IPCA) − 1 de cada ano), repetindo o último ano até completar 10. Prêmio = NTN-B 10 anos − esse valor."""
    sel = fo[fo.indicador == "Selic"].pivot_table(index="data", columns="ano", values="mediana")
    ipc = fo[fo.indicador == "IPCA"].pivot_table(index="data", columns="ano", values="mediana")
    r10 = mk.set_index("data").real10.dropna()
    linhas = []
    for d in sel.index.intersection(ipc.index):
        a = int(d[:4])
        reais = []
        for y in range(a + 1, a + 5):
            if y in sel.columns and y in ipc.columns and pd.notna(sel.at[d, y]) and pd.notna(ipc.at[d, y]):
                reais.append(((1 + sel.at[d, y] / 100) / (1 + ipc.at[d, y] / 100) - 1) * 100)
        if len(reais) < 3:
            continue
        esp = (sum(reais) + reais[-1] * (10 - len(reais))) / 10
        rr = r10[r10.index <= d]
        if not len(rr) or (pd.Timestamp(d) - pd.Timestamp(rr.index[-1])).days > 7:
            continue
        linhas.append({"data": d, "real10": rr.iloc[-1], "real_esperado": esp, "premio_ntnb": rr.iloc[-1] - esp})
    return pd.DataFrame(linhas)


# ------------------------------------------------------------------ reação do mercado a eventos fiscais
def eventos(mk: pd.DataFrame) -> list:
    """Variação do DI de 10 anos, da NTN-B e do dólar em torno de cada evento fiscal (datas legais e as de config), com média por tipo."""
    m = mk.set_index("data")[["di10", "real10", "ptax"]].dropna(how="all")
    dias = m.index
    ev = []
    for a in range(2016, int(dias[-1][:4]) + 1):
        for mes in (3, 5, 7, 9, 11):
            ev.append((f"{a}-{mes:02d}-22", "Relatório bimestral de receitas e despesas"))
        ev.append((f"{a}-04-15", "Projeto de LDO (metas fiscais)"))
        ev.append((f"{a}-08-31", "Projeto de Orçamento (PLOA)"))
    for e in CFG.get("eventos_fiscais", []):
        ev.append((e["data"], e["nome"]))
    out = []
    for d, nome in sorted(ev):
        antes = dias[dias < d]
        depois = dias[dias >= d]
        if not len(antes) or len(depois) < 5:
            continue
        b, f5 = antes[-1], depois[4]
        x0, x1 = m.loc[b], m.loc[f5]
        out.append({"data": d, "evento": nome, "de": b, "ate": f5,
                    "ddi10": _r((x1.di10 - x0.di10) * 100, 1), "dreal10": _r((x1.real10 - x0.real10) * 100, 1),
                    "dptax": _r((x1.ptax / x0.ptax - 1) * 100, 2)})
    return out


def lft() -> pd.DataFrame:
    """Taxa de venda (recompra pelo Tesouro) da LFT mais longa e média das LFT no Tesouro Direto; positiva = deságio."""
    c = DADOS / "fiscal" / "lft_tesouro_direto.csv"
    if not c.exists():
        return pd.DataFrame()
    t = pd.read_csv(c)
    g = t.sort_values("vencimento").groupby("data")
    out = pd.DataFrame({"lft_longa": g.taxa_venda.last(), "lft_media": g.taxa_venda.mean()})
    out.index.name = "data"
    return out.reset_index()


def pares() -> list:
    c = DADOS / "fiscal" / "fmi_pares.csv"
    if not c.exists():
        return []
    import fiscal as _f
    t = pd.read_csv(c)
    return [[_f.PARES.get(r.pais, r.pais), r.pais, r.indicador, int(r.ano), r.valor] for r in t.itertuples()]


def ifi_ref() -> dict:
    """Último número publicado pela IFI (lido dos relatórios em PDF); se não houver, o do config/fiscal.json."""
    ref = dict(CFG.get("referencia_ifi", {}))
    c = DADOS / "fiscal" / "ifi.csv"
    if c.exists():
        t = pd.read_csv(c)
        u = t.dropna(subset=["primario_estabiliza"]).tail(1)
        if len(u):
            r = u.iloc[0]
            alto = r.juros_altos  # só o do mesmo relatório: o de um anterior partia de outro cenário base
            mes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][int(r.mes[5:7]) - 1]
            ref.update({"primario_estabiliza": float(r.primario_estabiliza), "desde": r.mes,
                        "primario_estabiliza_juros_altos": float(alto) if pd.notna(alto) else None,
                        "fonte": f"IFI (Senado), Relatório de Acompanhamento Fiscal nº {int(r.raf)} ({mes}/{r.mes[:4]}), cenário base",
                        "url": r.url, "automatico": True, "ultimo_raf": int(t.raf.max())})
    return ref


# ------------------------------------------------------------------ índices 0–100: fundamentos e mercado
def indices(fm: pd.DataFrame, mk: pd.DataFrame) -> pd.DataFrame:
    """Notas de 0 a 100 de fundamentos e de mercado: média dos percentis de cada componente na série inteira (100 = melhor do histórico). Mostradas desde 2010."""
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
    longo = f.indicador.isin(["Dívida bruta do governo geral", "Resultado primário"])  # o simulador usa os dois até o último ano do Focus
    f = f[(f.ano >= 2018) & (f.ano <= hoje + np.where(longo, 9, 4))]
    return f[["data", "indicador", "ano", "mediana"]]


# ------------------------------------------------------------------ leilões do Tesouro
def leiloes() -> pd.DataFrame:
    """Leilões do Tesouro por mês: financeiro por tipo de título (R$ bilhões), quanto da oferta foi aceito e prazo."""
    l = pd.read_csv(DADOS / "macro" / "leiloes_tesouro.csv")
    l = oferta_uma_vez(l[l.tipo.str.contains("Venda") & (l.data >= "2010-01-01")])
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
    """Notícias fiscais dos últimos 90 dias com a variação do DI, da NTN-B e do dólar no pregão; depois das 17h, vale o pregão seguinte."""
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


def fgv_series() -> dict:
    """Séries anuais da FGV IBRE (carga tributária, investimento público, despesa primária federal), em % do PIB."""
    c = DADOS / "fiscal" / "fgv_series.csv"
    if not c.exists():
        return {}
    d = pd.read_csv(c)
    return {k: {"anos": g.ano.astype(int).tolist(), "v": [round(float(x), 3) for x in g.valor]} for k, g in d.groupby("serie")}


def montar(macro: dict) -> dict:
    """Monta a página Fiscal: fundamentos, mercado, notas, termômetro, leilões, eventos, notícias e o ponto de partida do simulador."""
    fm = fundamentos()
    mk = mercado(macro)
    ix = indices(fm, mk) if len(mk) else pd.DataFrame(columns=["mes", "fundamentos", "mercado"])
    colsf = [c for c in fm.columns if c != "mes"]
    colsm = ["real10", "be10", "di1", "di2", "di10", "tips10", "premio_real", "premio_real_med5a", "be10_med5a", "real10_neutro",
             "inclinacao", "ptax", "spread_latam", "corr_di1_dolar", "corr_di10_dolar", "cambio_residuo"]
    mk_c = semanal_antes(mk[["data", *colsm]]) if len(mk) else mk
    pr = premio_ntnb(mk, focus()) if len(mk) else pd.DataFrame()
    lf = lft()
    return {
        "mensal": tab(fm, ["mes", *colsf]),
        "diario": tab(mk_c, ["data", *colsm]) if len(mk) else {"colunas": [], "linhas": []},
        "indices": tab(ix, ["mes", "fundamentos", "mercado"], 1),
        "focus": tab(focus(), ["data", "indicador", "ano", "mediana"], 4),  # 4 casas, como o Focus publica: com 3, 1,6949 virava 1,70
        "leiloes": tab(leiloes(), ["mes", "lft", "pre", "ntnb", "pct_lft_12m", "aceite_pct"], 2),
        "noticias": noticias(mk) if len(mk) else [],
        "premio_ntnb": tab(pr, ["data", "real10", "real_esperado", "premio_ntnb"]) if len(pr) else {"colunas": [], "linhas": []},
        "eventos": eventos(mk) if len(mk) else [],
        "lft": tab(semanal_antes(lf), ["data", "lft_longa", "lft_media"]) if len(lf) else {"colunas": [], "linhas": []},
        "pares": pares(),
        "fgv": fgv_series(),
        "cfg": {**CFG, "juro_neutro_real": REF.get("juro_neutro_real", 5.0), "referencia_ifi": ifi_ref()},
    }


if __name__ == "__main__":
    import macro_painel
    m = macro_painel.montar()
    out = montar(m)
    print({k: (len(v["linhas"]) if isinstance(v, dict) and "linhas" in v else len(v)) for k, v in out.items()})
