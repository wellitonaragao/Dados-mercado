"""Dados da aba Crédito privado (página Juros, etapa 09).

Lê o que scripts/coleta/credito_privado.py, scripts/coleta/indices_anbima.py, scripts/coleta/anbima.py e scripts/coleta/macro.py gravam e
monta um dicionário pronto para o painel. Nada é inventado: dado ausente fica de fora e cada bloco diz de onde
veio e desde quando existe. Os spreads das debêntures são calculados aqui com a mesma convenção da ANBIMA para
papéis em IPCA (taxa indicativa da debênture menos a taxa indicativa da NTN-B de referência que a própria ANBIMA
informa no arquivo); nos papéis DI+ o spread é a própria taxa indicativa (sobretaxa ao DI).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import re
import unicodedata

import numpy as np
import pandas as pd

from comum import avisar, hoje_brasilia

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "dados"
CRED = DADOS / "credito"
CFG = RAIZ / "config" / "credito_privado.json"

FAIXAS = [(0, 2, "até 2 anos"), (2, 4, "2 a 4 anos"), (4, 6, "4 a 6 anos"), (6, 8, "6 a 8 anos"), (8, 99, "acima de 8 anos")]
LIMITE_PU_PAR = 90.0  # % do PU par abaixo do qual o papel entra no monitor de desconto
TIPOS = ["Debêntures", "CRI", "CRA", "Notas comerciais e promissórias"]

FRED_EXT = {
    "BAMLC0A0CM": "Grau de investimento EUA (ICE BofA, OAS)",
    "BAMLH0A0HYM2": "High yield EUA (ICE BofA, OAS)",
    "BAMLEMCBPIOAS": "Corporativo emergentes (ICE BofA, OAS)",
    "BAMLEMRLCRPILAOAS": "Corporativo América Latina (ICE BofA, OAS)",
    "BAMLC0A1CAAA": "EUA AAA (ICE BofA, OAS)", "BAMLC0A2CAA": "EUA AA (ICE BofA, OAS)",
    "BAMLC0A3CA": "EUA A (ICE BofA, OAS)", "BAMLC0A4CBBB": "EUA BBB (ICE BofA, OAS)",
    "BAMLH0A1HYBB": "EUA BB (ICE BofA, OAS)", "BAMLH0A2HYB": "EUA B (ICE BofA, OAS)",
    "BAMLH0A3HYC": "EUA CCC e abaixo (ICE BofA, OAS)",
}
FRED_PRAZO = {"BAMLC1A0C13Y": (2, "1 a 3 anos"), "BAMLC2A0C35Y": (4, "3 a 5 anos"), "BAMLC3A0C57Y": (6, "5 a 7 anos"),
              "BAMLC4A0C710Y": (8.5, "7 a 10 anos"), "BAMLC7A0C1015Y": (12.5, "10 a 15 anos"), "BAMLC8A0C15PY": (20, "acima de 15 anos")}
FRED_SLOOS = {"DRTSCILM": "Bancos que apertaram o crédito a empresas grandes e médias (% líquido)",
              "DRTSCIS": "Bancos que apertaram o crédito a empresas pequenas (% líquido)"}


# ---------------------------------------------------------------- auxiliares
def _r(v, n=2):
    return None if v is None or (isinstance(v, float) and not np.isfinite(v)) or pd.isna(v) else round(float(v), n) + 0.0  # + 0.0 tira o sinal de -0.0


def _norm(nome: str) -> str:
    s = unicodedata.normalize("NFKD", str(nome)).encode("ascii", "ignore").decode().upper()
    s = re.sub(r"[^A-Z0-9 ]", " ", s)
    s = re.sub(r"\b(S A|SA|S/A|LTDA|CIA|COMPANHIA|EM RECUPERACAO JUDICIAL)\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def percentil(serie, valor) -> float | None:
    """Percentil do valor dentro da série (0 a 100), contando empates pela metade; pede ao menos 20 observações."""
    s = pd.Series(serie, dtype=float).dropna()
    if len(s) < 20 or valor is None or pd.isna(valor):
        return None
    return round(((s < valor).sum() + 0.5 * (s == valor).sum()) / len(s) * 100)


def faixa(dur_anos: float) -> str | None:
    if dur_anos is None or pd.isna(dur_anos):
        return None
    for a, b, nome in FAIXAS:
        if a <= dur_anos < b:
            return nome
    return None


def _snapshots(pasta: Path) -> list[Path]:
    return sorted(pasta.glob("*/*.csv.gz"))


def ntnb_por_data() -> pd.DataFrame:
    t = pd.read_csv(DADOS / "anbima" / "titulos_publicos.csv", usecols=["data", "titulo", "vencimento", "tx_indicativa"])
    t = t[t.titulo == "NTN-B"].dropna(subset=["tx_indicativa"])
    return t[["data", "vencimento", "tx_indicativa"]].rename(columns={"vencimento": "ref_ntnb", "tx_indicativa": "taxa_ntnb"})


def com_ntnb(an: pd.DataFrame, ntnb: pd.DataFrame) -> pd.DataFrame:
    """Tira os dias em que as debêntures já saíram e as NTN-B ainda não: sem a referência não há spread em IPCA."""
    return an if an.empty or ntnb.empty else an[an.data <= ntnb.data.max()]


def spreads(df: pd.DataFrame, ntnb: pd.DataFrame) -> pd.DataFrame:
    """Acrescenta duration em anos e o spread de cada papel (bps sobre a NTN-B nos IPCA; p.p. sobre o DI nos DI+)."""
    df = df.copy()
    df["dur_anos"] = df.duration_du / 252
    m = df.merge(ntnb, on=["data", "ref_ntnb"], how="left")
    m["spread"] = np.where(m.indexador == "IPCA", (m.taxa_indicativa - m.taxa_ntnb) * 100,
                           np.where(m.indexador == "DI+", m.taxa_indicativa, np.nan))
    m["faixa"] = m.dur_anos.map(faixa)
    return m


def _quantis(s: pd.Series) -> dict:
    s = s.dropna()
    if not len(s):
        return {"n": 0}
    return {"n": int(len(s)), "p25": _r(s.quantile(.25)), "mediana": _r(s.median()), "p75": _r(s.quantile(.75)),
            "media": _r(s.mean())}


# ---------------------------------------------------------------- mercado secundário (ANBIMA)
def ler_anbima() -> pd.DataFrame:
    arqs = _snapshots(CRED / "debentures_anbima")
    if not arqs:
        return pd.DataFrame()
    return pd.concat([pd.read_csv(a, dtype={"ref_ntnb": str, "codigo": str}) for a in arqs], ignore_index=True)


def ler_ida() -> pd.DataFrame:
    """Carteira diária do IDA-GERAL. Nos DI, taxas acima de 50 são papéis em % do DI e ficam fora dos spreads."""
    arqs = _snapshots(DADOS / "anbima" / "ida_carteira")
    if not arqs:
        return pd.DataFrame()
    x = pd.concat([pd.read_csv(a, dtype={"codigo": str}) for a in arqs], ignore_index=True)
    # papel que a ANBIMA deixou de precificar aparece na carteira com taxa e duration zero: é ausência, não zero
    x.loc[x.duration_du == 0, ["taxa_indicativa", "duration_du"]] = np.nan
    x["indexador"] = np.where(x.indexador == "DI", np.where(x.taxa_indicativa > 50, "% do DI", "DI+"),
                              np.where(x.indexador == "PREFIXADO", "Prefixado", x.indexador))
    return x


def secundario(an: pd.DataFrame, ntnb: pd.DataFrame) -> dict:
    """Debêntures no último dia da ANBIMA: spread de cada papel (bps ou % a.a.), medianas por prazo e papéis estressados (cerca de Tukey)."""
    if an.empty:
        return {}
    ult = an.data.max()
    d = spreads(an[an.data == ult], ntnb)
    out = {"data": ult, "n_total": int(len(d)), "por_indexador": d.indexador.value_counts().to_dict(),
           "sem_taxa": int(d.taxa_indicativa.isna().sum())}
    out["ipca_sem_ref"] = int(((d.indexador == "IPCA") & d.taxa_ntnb.isna()).sum())
    # papéis estressados (pedido de 18/12/2026): spread acima da cerca superior de Tukey do próprio indexador
    # (3º quartil + 1,5 × distância entre quartis). Critério estatístico, sem limite escolhido à mão.
    d["estressado"] = False
    corte = {}
    for ix in ("IPCA", "DI+"):
        sp = d.loc[d.indexador == ix, "spread"].dropna()
        if len(sp) >= 8:
            q1, q3 = sp.quantile(.25), sp.quantile(.75)
            lim = q3 + 1.5 * (q3 - q1)
            d.loc[(d.indexador == ix) & (d.spread > lim), "estressado"] = True
            corte[ix] = {"limite": _r(lim, 2), "n": int(((d.indexador == ix) & (d.spread > lim)).sum())}
    out["estresse"] = corte

    def tabela(x: pd.DataFrame) -> list:
        tab = []
        for ix, unid in (("IPCA", "bps sobre a NTN-B"), ("DI+", "p.p. sobre o DI")):
            q = _quantis(x[x.indexador == ix].spread)
            tab.append({"grupo": f"{ix}: todas", "unidade": unid, **q})
            for _, _, nome in FAIXAS:
                q = _quantis(x[(x.indexador == ix) & (x.faixa == nome)].spread)
                if q["n"]:
                    tab.append({"grupo": f"{ix}: {nome}", "unidade": unid, **q})
        return tab

    def mediana_faixa(x: pd.DataFrame) -> dict:
        # curva mediana por faixa de duration (para a linha sobre a dispersão)
        return {ix: [[(a + min(b, 12)) / 2, _r(x[(x.indexador == ix) & (x.faixa == n)].spread.median())]
                     for a, b, n in FAIXAS if x[(x.indexador == ix) & (x.faixa == n)].spread.notna().any()]
                for ix in ("IPCA", "DI+")}

    sem = d[~d.estressado]
    out["tabela"], out["tabela_sem_estresse"] = tabela(d), tabela(sem)
    pts = {}
    for ix in ("IPCA", "DI+"):
        z = d[(d.indexador == ix) & d.spread.notna() & d.dur_anos.notna()]
        pts[ix] = [[_r(a, 2), _r(b, 2 if ix == "DI+" else 0), c, e, int(f)] for a, b, c, e, f in zip(z.dur_anos, z.spread, z.codigo, z.emissor, z.estressado)]
    out["pontos"] = pts
    out["mediana_faixa"], out["mediana_faixa_sem_estresse"] = mediana_faixa(d), mediana_faixa(sem)
    desc = d[d.pct_pu_par < LIMITE_PU_PAR].sort_values("pct_pu_par")
    out["desconto"] = {"limite": LIMITE_PU_PAR, "n": int(len(desc)), "n_emissores": int(desc.emissor.nunique()),
                       "linhas": [[r.codigo, r.emissor, r.indexador, r.remuneracao, _r(r.taxa_indicativa, 2), _r(r.spread, 2),
                                   _r(r.pct_pu_par, 1), _r(r.dur_anos, 1), r.vencimento] for r in desc.head(25).itertuples()]}
    return out


def historico_spreads(an: pd.DataFrame, ida: pd.DataFrame, ntnb: pd.DataFrame) -> dict:
    """Mediana diária dos spreads em dois universos: todas as debêntures do arquivo ANBIMA e a carteira do IDA.
    A carteira do IDA não traz a NTN-B de referência; ela é tomada do arquivo ANBIMA pelo código do papel."""
    linhas = []
    if not an.empty:
        s = spreads(an, ntnb)
        for dt, g in s.groupby("data"):
            linhas.append({"data": dt, "universo": "ANBIMA (todas)",
                           "ipca": _r(g[g.indexador == "IPCA"].spread.median(), 1), "di": _r(g[g.indexador == "DI+"].spread.median(), 3),
                           "n_ipca": int(g[g.indexador == "IPCA"].spread.notna().sum()), "n_di": int(g[g.indexador == "DI+"].spread.notna().sum())})
    if not ida.empty:
        ref = an.dropna(subset=["ref_ntnb"]).drop_duplicates("codigo", keep="last").set_index("codigo").ref_ntnb if not an.empty else pd.Series(dtype=str)
        i = ida.copy()
        i["ref_ntnb"] = i.codigo.map(ref)
        s = spreads(i, ntnb)
        for dt, g in s.groupby("data"):
            linhas.append({"data": dt, "universo": "Carteira do IDA",
                           "ipca": _r(g[g.indexador == "IPCA"].spread.median(), 1), "di": _r(g[g.indexador == "DI+"].spread.median(), 3),
                           "n_ipca": int(g[g.indexador == "IPCA"].spread.notna().sum()), "n_di": int(g[g.indexador == "DI+"].spread.notna().sum())})
    if not linhas:
        return {}
    df = pd.DataFrame(linhas).sort_values(["universo", "data"])
    return {"colunas": list(df.columns), "linhas": df.values.tolist(), "desde": df.data.min()}


def excesso_ida_ipca() -> dict:
    """IDA-IPCA menos IMA-B em 12 meses (p.p.): o prêmio realizado das debêntures em IPCA contra os títulos públicos
    equivalentes. Complementa o IDA-DI menos CDI que já existe na aba Curvas de crédito."""
    x = pd.read_csv(DADOS / "anbima" / "ida_resumo.csv", usecols=["data", "indice", "numero_indice"])
    ida = x[x.indice == "IDA - IPCA"].set_index("data").numero_indice.astype(float).sort_index()
    m = pd.read_csv(DADOS / "anbima" / "ima_resumo.csv", usecols=["data", "indice", "numero_indice"])
    imab = m[m.indice == "IMA-B"].set_index("data").numero_indice.astype(float).sort_index()
    df = pd.DataFrame({"ida": ida, "imab": imab}).dropna()
    if len(df) < 300:
        return {}
    df.index = pd.to_datetime(df.index)

    def doze_meses(t):  # último dia de cada mês contra a mesma data de um ano antes (o mês em curso também fica com 12 meses cheios)
        ult = t.groupby(t.index.to_period("M")).tail(1)
        ant = t.reindex(ult.index - pd.DateOffset(years=1), method="ffill").set_axis(ult.index)
        return ((ult.ida / ant.ida) - (ult.imab / ant.imab)).dropna() * 100

    ex = doze_meses(df)
    infra = x[x.indice == "IDA - IPCA Infraestrutura"].set_index("data").numero_indice.astype(float).sort_index()
    dfi = pd.DataFrame({"ida": infra, "imab": imab}).dropna()
    dfi.index = pd.to_datetime(dfi.index)
    exi = doze_meses(dfi).reindex(ex.index)
    return {"colunas": ["data", "excesso_12m", "excesso_infra_12m"],
            "linhas": [[d.strftime("%Y-%m-%d"), _r(v, 2), _r(i, 2)] for d, v, i in zip(ex.index, ex.values, exi.values)],
            "percentil": percentil(ex.values, ex.iloc[-1]), "media": _r(ex.mean()), "minimo": [ex.idxmin().strftime("%Y-%m"), _r(ex.min())]}


# ---------------------------------------------------------------- emissões primárias (CVM)
def ofertas() -> dict:
    """Emissões de debêntures, CRI, CRA e notas comerciais registradas na CVM: por mês, em 12 meses, por emissor e as mais recentes (R$ bilhões)."""
    p = CRED / "ofertas_cvm.csv"
    if not p.exists():
        return {}
    o = pd.read_csv(p, dtype=str)
    o["valor"] = pd.to_numeric(o.valor, errors="coerce")
    o = o.dropna(subset=["valor"])
    o = o[o.valor > 0]
    o["mes"] = o.data.str[:7]
    o = o[o.mes >= "2005-01"]
    mens = o.pivot_table(index="mes", columns="tipo", values="valor", aggfunc="sum").reindex(columns=TIPOS).fillna(0) / 1e9
    # meses sem oferta registrada contam zero na soma: a base é a lista completa de ofertas da CVM
    idx = pd.period_range(mens.index.min(), pd.Timestamp.today().strftime("%Y-%m"), freq="M").astype(str)
    mens = mens.reindex(idx).fillna(0)
    m12 = mens.rolling(12).sum().dropna()
    ult12 = o[o.data > (pd.Timestamp.today() - pd.DateOffset(years=1)).strftime("%Y-%m-%d")]
    ant12 = o[(o.data > (pd.Timestamp.today() - pd.DateOffset(years=2)).strftime("%Y-%m-%d")) &
              (o.data <= (pd.Timestamp.today() - pd.DateOffset(years=1)).strftime("%Y-%m-%d"))]
    res = []
    for t in TIPOS:
        a, b = ult12[ult12.tipo == t], ant12[ant12.tipo == t]
        res.append({"tipo": t, "valor_12m": _r(a.valor.sum() / 1e9, 1), "n_12m": int(len(a)),
                    "valor_12m_ant": _r(b.valor.sum() / 1e9, 1), "var": _r((a.valor.sum() / b.valor.sum() - 1) * 100, 1) if b.valor.sum() else None})
    r160 = ult12[ult12.base == "RCVM 160"]
    # a CVM deixou de preencher "título incentivado" em mar/2026, e vazio não é "não": usa os 12 meses até o último mês com
    # o campo preenchido em pelo menos 90% do valor
    deb = o[(o.base == "RCVM 160") & (o.tipo == "Debêntures")]
    cheio = deb.valor.where(deb.incentivado.isin(["S", "N"]), 0).groupby(deb.mes).sum() / deb.valor.groupby(deb.mes).sum()
    fim = cheio[cheio >= 0.9].index.max() if (cheio >= 0.9).any() else None
    jan = deb[(deb.mes <= fim) & (deb.mes > str(pd.Period(fim, "M") - 12)) & deb.incentivado.isin(["S", "N"])] if fim else deb.iloc[0:0]
    perfil = {
        "incentivadas_pct": _r((jan[jan.incentivado == "S"].valor.sum() / jan.valor.sum()) * 100, 1) if jan.valor.sum() else None,
        "incentivadas_ate": fim, "incentivadas_em_dia": bool(fim and fim >= cheio.index.max()),
        "sustentaveis_pct": _r((r160[r160.sustentavel == "S"].valor.sum() / r160.valor.sum()) * 100, 1) if r160.valor.sum() else None,
        "publico": {k: _r(v / 1e9, 1) for k, v in r160.groupby("publico").valor.sum().sort_values(ascending=False).items() if k},
    }
    # agrupa por CNPJ, com o nome mais recente: a empresa que mudou de nome aparece uma vez só
    ult12 = ult12.sort_values("data").assign(chave=lambda x: x.cnpj.fillna("").where(x.cnpj.fillna("").str.len() > 0, x.emissor))
    top = ult12.groupby("chave").agg(emissor=("emissor", "last"), valor=("valor", "sum")).set_index("emissor").valor.sort_values(ascending=False).head(15)
    total12 = ult12.valor.sum()
    recentes = o.sort_values("data").tail(30).iloc[::-1]
    return {
        "mensal": {"colunas": ["mes"] + TIPOS, "linhas": [[i] + [_r(v, 3) for v in r] for i, r in mens.iterrows()]},
        "soma_12m": {"colunas": ["mes"] + TIPOS, "linhas": [[i] + [_r(v, 2) for v in r] for i, r in m12.iterrows()]},
        "resumo": res, "perfil": perfil, "total_12m": _r(total12 / 1e9, 1),
        "top_emissores": [[e, _r(v / 1e9, 2), _r(v / total12 * 100, 1)] for e, v in top.items()] if total12 else [],
        "recentes": [[r.data, r.tipo, r.emissor, _r(r.valor / 1e6, 1), r.base, r.publico or ""] for r in recentes.itertuples()],
        "ultima_data": o.data.max(), "desde": o.data.min(), "quebra_base": "2023-01",
    }


# ---------------------------------------------------------------- estoque, concentração e vencimentos (IDA)
def _cadastro(c: pd.DataFrame) -> pd.DataFrame:
    """CNPJ e setor de cada emissor do IDA: pela tabela de apelidos (config) ou, sem ela, pelo nome no cadastro da CVM."""
    p = CRED / "setores_cvm.csv"
    if not p.exists():
        return c.assign(cnpj=None, setor=None)
    s = pd.read_csv(p, dtype=str)
    apelidos = json.loads(CFG.read_text(encoding="utf-8")).get("apelidos_emissores", {})
    cnpj = c.emissor.map(apelidos).fillna(c.emissor.map(_norm).map(s.drop_duplicates("nome_normalizado").set_index("nome_normalizado").cnpj))
    return c.assign(cnpj=cnpj, setor=cnpj.map(s.drop_duplicates("cnpj").set_index("cnpj").setor))


def estoque(ida: pd.DataFrame, an: pd.DataFrame, ntnb: pd.DataFrame) -> dict:
    """Carteira do IDA-GERAL no último dia: por indexador, emissor, setor e ano de vencimento; concentração (HHI) e papéis com desconto."""
    if ida.empty:
        return {}
    ult = ida.data.max()
    c = ida[ida.data == ult].copy()
    tot = c.valor_mercado_mi.sum()
    c["ano"] = c.vencimento.str[:4]
    muro = c.pivot_table(index="ano", columns="indexador", values="valor_mercado_mi", aggfunc="sum").fillna(0) / 1e3
    em = c.groupby("emissor").valor_mercado_mi.sum().sort_values(ascending=False)
    hhi = float(((em / tot * 100) ** 2).sum())
    c = _cadastro(c)
    c["setor"] = c.setor.fillna("Sem correspondência no cadastro da CVM")
    st = c.groupby("setor").valor_mercado_mi.sum().sort_values(ascending=False)
    # monitor de refinanciamento: o que vence em até 24 meses, com o sinal de preço do mercado secundário
    hoje = pd.Timestamp(ult)
    venc = c[(pd.to_datetime(c.vencimento) > hoje) & (pd.to_datetime(c.vencimento) <= hoje + pd.DateOffset(months=24))].copy()
    if not an.empty:
        u = spreads(an[an.data == an.data.max()], ntnb)[["codigo", "pct_pu_par", "spread"]]
        venc = venc.merge(u, on="codigo", how="left")
    else:
        venc["pct_pu_par"], venc["spread"] = np.nan, np.nan
    venc["semestre"] = pd.to_datetime(venc.vencimento).dt.year.astype(str) + np.where(pd.to_datetime(venc.vencimento).dt.month <= 6, "-S1", "-S2")
    por_em = venc.groupby("emissor").agg(valor=("valor_mercado_mi", "sum"), n=("codigo", "count"), primeiro=("vencimento", "min"),
                                         pu_min=("pct_pu_par", "min")).sort_values("valor", ascending=False)
    return {
        "data": ult, "valor_total_bi": _r(tot / 1e3, 1), "n_papeis": int(len(c)), "n_emissores": int(em.size),
        "por_indexador": {k: _r(v / 1e3, 1) for k, v in c.groupby("indexador").valor_mercado_mi.sum().items()},
        "duration_media_anos": _r((c.duration_du * c.valor_mercado_mi).sum() / c.loc[c.duration_du.notna(), "valor_mercado_mi"].sum() / 252, 2) if c.duration_du.notna().any() else None,
        "muro": {"colunas": ["ano"] + list(muro.columns), "linhas": [[i] + [_r(v, 2) for v in r] for i, r in muro.iterrows()]},
        "top_emissores": [[e, _r(v / 1e3, 2), _r(v / tot * 100, 2)] for e, v in em.head(15).items()],
        "top10_pct": _r(em.head(10).sum() / tot * 100, 1), "hhi": _r(hhi, 0),
        "setores": [[s, _r(v / 1e3, 2), _r(v / tot * 100, 1)] for s, v in st.items()],
        "pct_sem_setor": _r(st.get("Sem correspondência no cadastro da CVM", 0) / tot * 100, 1),
        "refin": {"total_bi": _r(venc.valor_mercado_mi.sum() / 1e3, 1), "n": int(len(venc)),
                  "por_semestre": [[k, _r(v / 1e3, 2)] for k, v in venc.groupby("semestre").valor_mercado_mi.sum().items()],
                  "emissores": [[e, _r(r.valor / 1e3, 2), int(r.n), r.primeiro, _r(r.pu_min, 1)] for e, r in por_em.head(20).iterrows()]},
    }


# ---------------------------------------------------------------- indicadores dos emissores (DFP da CVM)
def emissores(ida: pd.DataFrame) -> dict:
    """Dívida líquida (sobre patrimônio e sobre EBIT) e cobertura de juros dos emissores do IDA achados na CVM, pela última DFP."""
    p = CRED / "emissores_cvm.csv"
    if ida.empty or not p.exists():
        return {}
    e = pd.read_csv(p, dtype={"cnpj": str})
    c = _cadastro(ida[ida.data == ida.data.max()].copy()).drop(columns="setor")
    v = c.groupby(["cnpj", "emissor"], dropna=False).valor_mercado_mi.sum().reset_index().sort_values("valor_mercado_mi", ascending=False)
    m = v.dropna(subset=["cnpj"]).merge(e.sort_values("ano", kind="stable").drop_duplicates("cnpj", keep="last"), on="cnpj", how="inner")
    if m.empty:
        return {}
    num = lambda k: m[k] if k in m else pd.Series(np.nan, index=m.index)
    m["divida_bruta"] = num("emprestimos_cp").fillna(0) + num("emprestimos_lp").fillna(0)
    m.loc[num("emprestimos_cp").isna() & num("emprestimos_lp").isna(), "divida_bruta"] = np.nan
    m["divida_liquida"] = m.divida_bruta - num("caixa").fillna(0) - num("aplicacoes").fillna(0)
    m.loc[num("caixa").isna() & num("aplicacoes").isna(), "divida_liquida"] = np.nan  # sem caixa informado, não há dívida líquida
    pl, ebit, dfin = num("patrimonio_liquido"), num("ebit"), num("despesas_financeiras").abs()
    m["dl_pl"] = np.where(pl > 0, m.divida_liquida / pl, np.nan)
    m["dl_ebit"] = np.where(ebit > 0, m.divida_liquida / ebit, np.nan)
    m["cobertura"] = np.where(dfin > 0, ebit / dfin, np.nan)
    linhas = [[r.emissor, r.setor if isinstance(r.setor, str) else "", int(r.ano), _r(r.valor_mercado_mi / 1e3, 2),
               _r(r.divida_liquida / 1e9, 2), _r(r.dl_pl, 2), _r(r.dl_ebit, 1), _r(r.cobertura, 1)] for r in m.head(40).itertuples()]
    return {"colunas": ["emissor", "setor", "ano", "debentures_ida_bi", "divida_liquida_bi", "dl_pl", "dl_ebit", "cobertura"],
            "linhas": linhas, "n_casados": int(len(m)), "n_emissores_ida": int(v.emissor.nunique()),
            "pct_valor_casado": _r(m.valor_mercado_mi.sum() / v.valor_mercado_mi.sum() * 100, 1),
            "mediana_dl_ebit": _r(pd.Series(m.dl_ebit).median(), 1), "mediana_cobertura": _r(pd.Series(m.cobertura).median(), 1)}


# ---------------------------------------------------------------- exterior (FRED)
def _semanal(s: pd.DataFrame) -> list:
    """Último valor de cada semana (sexta), para o gráfico ficar leve; percentis e último valor usam a série diária."""
    x = s.set_index(pd.to_datetime(s.data)).valor.resample("W-FRI").last().dropna()
    if len(s) and x.index[-1].strftime("%Y-%m-%d") != s.data.iloc[-1]:
        x.index = x.index[:-1].append(pd.DatetimeIndex([pd.Timestamp(s.data.iloc[-1])]))
    return [[d.strftime("%Y-%m-%d"), _r(v)] for d, v in x.items()]


def exterior() -> dict:
    """Spreads corporativos dos EUA e de emergentes (ICE BofA), Moody's e pesquisa do Fed com bancos (SLOOS), via FRED, com percentil."""
    f = pd.read_csv(DADOS / "macro" / "externo_fred.csv", usecols=["codigo", "data", "valor"])
    out = {"oas": {}, "moodys": {}, "sloos": {}}
    for cod, nome in FRED_EXT.items():
        s = f[f.codigo == cod].sort_values("data")
        if len(s) < 50:
            continue
        out["oas"][cod] = {"nome": nome, "desde": s.data.iloc[0], "data": s.data.iloc[-1], "valor": _r(s.valor.iloc[-1]),
                           "percentil": percentil(s.valor, s.valor.iloc[-1]),
                           "serie": _semanal(s)}
    cur = []
    for cod, (meio, nome) in FRED_PRAZO.items():
        z = f[f.codigo == cod].sort_values("data")
        if len(z):
            um = z[z.data <= (pd.Timestamp(z.data.iloc[-1]) - pd.DateOffset(years=1)).strftime("%Y-%m-%d")]
            cur.append([meio, nome, _r(z.valor.iloc[-1]), _r(um.valor.iloc[-1]) if len(um) else None, z.data.iloc[-1]])
    out["curva_prazo"] = cur
    a = f[f.codigo == "DAAA"].set_index("data").valor
    b = f[f.codigo == "DBAA"].set_index("data").valor
    t = f[f.codigo == "DGS10"].set_index("data").valor
    if len(a) > 100 and len(b) > 100:
        df = pd.DataFrame({"aaa": a, "baa": b, "t10": t}).dropna(subset=["aaa", "baa"]).sort_index()
        df.index = pd.to_datetime(df.index)
        me = df.resample("ME").mean().dropna(subset=["aaa", "baa"])
        me["baa_aaa"] = me.baa - me.aaa
        me["baa_t10"] = me.baa - me.t10
        out["moodys"] = {"colunas": ["data", "baa_aaa", "baa_t10"],
                         "linhas": [[d.strftime("%Y-%m-%d"), _r(r.baa_aaa), _r(r.baa_t10)] for d, r in me.iterrows()],
                         "percentil": percentil(me.baa_aaa, me.baa_aaa.iloc[-1]), "ultimo": _r(me.baa_aaa.iloc[-1]),
                         "desde": me.index[0].strftime("%Y-%m")}
    for cod, nome in FRED_SLOOS.items():
        s = f[f.codigo == cod].sort_values("data")
        if len(s) > 10:
            out["sloos"][cod] = {"nome": nome, "serie": [[d, _r(v, 1)] for d, v in zip(s.data, s.valor)], "ultimo": _r(s.valor.iloc[-1], 1),
                                 "data": s.data.iloc[-1]}
    return out


# ---------------------------------------------------------------- ciclo de crédito no Brasil
def ciclo() -> dict:
    """Inadimplência das empresas, Selic, IBC-Br e prêmio do IDA-DI por mês, com as correlações entre eles."""
    s = pd.read_csv(DADOS / "macro" / "bcb_sgs.csv", usecols=["codigo", "data", "valor"])
    pega = lambda c: s[s.codigo == c].set_index("data").valor.sort_index()
    inad, selic, ibc = pega(21083), pega(432), pega(24364)
    if inad.empty:
        return {}
    selic.index = pd.to_datetime(selic.index)
    selic_m = selic.resample("MS").last()
    ibc.index = pd.to_datetime(ibc.index)
    ibc12 = (ibc / ibc.shift(12) - 1) * 100
    inad.index = pd.to_datetime(inad.index)
    df = pd.DataFrame({"inad_pj": inad, "selic": selic_m, "ibc_12m": ibc12}).dropna(subset=["inad_pj"])
    df = df[df.index >= "2011-03-01"]
    # prêmio realizado do IDA-DI (fim de mês) para as correlações
    try:
        x = pd.read_csv(DADOS / "anbima" / "ida_resumo.csv", usecols=["data", "indice", "numero_indice"])
        ida = x[x.indice == "IDA - DI"].set_index("data").numero_indice.astype(float).sort_index()
        c = pd.read_csv(RAIZ / "data" / "cdi_diario.csv", dtype={"data": str}).set_index("data").valor.astype(float).sort_index()
        fator = (1 + c / 100).cumprod().shift(1).reindex(ida.index.union(c.index)).ffill().reindex(ida.index)
        z = pd.DataFrame({"ida": ida, "cdi": fator}).dropna()
        z.index = pd.to_datetime(z.index)
        zm = z.resample("ME").last()
        prem = ((zm.ida / zm.ida.shift(12)) - (zm.cdi / zm.cdi.shift(12))) * 100
        prem.index = prem.index.to_period("M").to_timestamp()
        df["premio_ida_di"] = prem
    except Exception as e:  # noqa: BLE001
        avisar("prêmio do crédito (IDA-DI menos CDI) no ciclo de crédito", e)
        df["premio_ida_di"] = np.nan
    df["d_inad_12m"] = df.inad_pj - df.inad_pj.shift(12)
    df["d_selic_12m"] = df.selic - df.selic.shift(12)
    corr = []
    pares = [("premio_ida_di", "d_inad_12m", "Prêmio do IDA-DI em 12 meses × variação da inadimplência PJ em 12 meses"),
             ("premio_ida_di", "d_selic_12m", "Prêmio do IDA-DI em 12 meses × variação da Selic em 12 meses"),
             ("premio_ida_di", "ibc_12m", "Prêmio do IDA-DI em 12 meses × IBC-Br em 12 meses"),
             ("inad_pj", "selic", "Inadimplência PJ × Selic (níveis)"),
             ("d_inad_12m", "ibc_12m", "Variação da inadimplência PJ × IBC-Br em 12 meses")]
    for a, b, nome in pares:
        z = df[[a, b]].dropna()
        if len(z) >= 36:
            corr.append({"par": nome, "corr": _r(z[a].corr(z[b])), "n": int(len(z)), "desde": z.index[0].strftime("%Y-%m")})
    return {"colunas": ["data", "inad_pj", "selic", "ibc_12m", "premio_ida_di"],
            "linhas": [[d.strftime("%Y-%m-%d")] + [_r(r[k]) for k in ("inad_pj", "selic", "ibc_12m", "premio_ida_di")] for d, r in df.iterrows()],
            "correlacoes": corr, "ultimo": {"data": df.index[-1].strftime("%Y-%m"), "inad_pj": _r(df.inad_pj.iloc[-1]),
                                            "percentil": percentil(df.inad_pj, df.inad_pj.iloc[-1])}}


# ---------------------------------------------------------------- índice de spread do site, índices IDA e carteira dos fundos
APARO = 0.025  # fração de papéis cortada em cada ponta antes da média


def media_aparada(g: pd.DataFrame) -> float:
    """Média dos spreads ponderada pelo valor de mercado, sem os papéis abaixo do percentil 2,5 e acima do 97,5."""
    g = g.dropna(subset=["spread", "valor_mercado_mi"])
    g = g[g.spread.between(g.spread.quantile(APARO), g.spread.quantile(1 - APARO))]
    return float(np.average(g.spread, weights=g.valor_mercado_mi)) if len(g) >= 20 and g.valor_mercado_mi.sum() > 0 else np.nan


def indice_spread(ida: pd.DataFrame, an: pd.DataFrame, ntnb: pd.DataFrame) -> dict:
    """Spread médio das debêntures da carteira do IDA: DI+ (p.p. sobre o DI) e IPCA (bps sobre a NTN-B), e a diferença
    entre os dois em p.p. As debêntures em IPCA do IDA são quase todas incentivadas (ver `part_infra`)."""
    if ida.empty or an.empty:
        return {}
    ref = an.dropna(subset=["ref_ntnb"]).drop_duplicates("codigo", keep="last").set_index("codigo").ref_ntnb
    s = spreads(ida.assign(ref_ntnb=ida.codigo.map(ref)), ntnb)
    linhas = []
    for dt, g in s.groupby("data"):
        di, ip = media_aparada(g[g.indexador == "DI+"]), media_aparada(g[g.indexador == "IPCA"])
        if pd.isna(di) and pd.isna(ip):
            continue
        linhas.append({"data": dt, "di": di, "ipca": ip, "dif": di - ip / 100,
                       "n_di": int(g[g.indexador == "DI+"].spread.notna().sum()), "n_ipca": int(g[g.indexador == "IPCA"].spread.notna().sum())})
    if not linhas:
        return {}
    d = pd.DataFrame(linhas).sort_values("data").reset_index(drop=True)
    fim = d.groupby(d.data.str[:7]).tail(1)
    delta = lambda k, m: [_r(v, 0) for v in fim[k].diff() * m]
    mensal = [[r.data[:7], r.data, _r(r.di), a, _r(r.ipca, 0), b, _r(r.dif), c]
              for r, a, b, c in zip(fim.itertuples(), delta("di", 100), delta("ipca", 1), delta("dif", 100))]
    ult = d.iloc[-1]
    return {"colunas": ["data", "di", "ipca", "ipca_pp", "dif"],
            "linhas": [[r.data, _r(r.di), _r(r.ipca, 0), _r(r.ipca / 100), _r(r.dif)] for r in d.itertuples()],
            "mensal": mensal, "desde": d.data.iloc[0], "n_dias": int(len(d)),
            "ultimo": {"data": ult.data, "di": _r(ult.di), "ipca": _r(ult.ipca, 0), "dif": _r(ult.dif),
                       "n_di": int(ult.n_di), "n_ipca": int(ult.n_ipca)},
            "part_infra": parte_infra()}


INDICES_IDA = ["IDA - GERAL", "IDA - DI", "IDA - IPCA", "IDA - IPCA Infraestrutura", "IDA - IPCA ex-Infraestrutura"]


def parte_infra() -> float | None:
    """Quanto do valor do IDA-IPCA é IDA-IPCA Infraestrutura (debêntures da Lei 12.431), no último dia, em %."""
    x = pd.read_csv(DADOS / "anbima" / "ida_resumo.csv", usecols=["data", "indice", "valor_mercado_mi"])
    v = x[x.indice.isin(["IDA - IPCA", "IDA - IPCA Infraestrutura"])].dropna().pivot_table(index="data", columns="indice", values="valor_mercado_mi")
    v = v.dropna()
    return _r(v["IDA - IPCA Infraestrutura"].iloc[-1] / v["IDA - IPCA"].iloc[-1] * 100, 1) if len(v) else None


def indices_ida() -> dict:
    x = pd.read_csv(DADOS / "anbima" / "ida_resumo.csv")
    x = x[x.indice.isin(INDICES_IDA)]
    ult = x.data.max()
    u = x[x.data == ult].set_index("indice")
    return {"data": ult, "linhas": [[i, _r(u.var_mes[i]), _r(u.var_ano[i]), _r(u.var_12m[i]),
                                     _r(u.duration_du[i] / 252, 1), _r(u.valor_mercado_mi[i] / 1e3, 1)] for i in INDICES_IDA if i in u.index]}


def classe_ativo(tp_aplic: str, tp_ativo: str) -> str | None:
    """Crédito corporativo, crédito bancário ou ações, a partir dos textos do CDA da CVM; None = resto."""
    a, t = (_norm(x) for x in (tp_aplic, tp_ativo))
    if re.search(r"OBRIGAC|A PAGAR|VENDID|LANCAD", a):  # passivos e posições vendidas não entram
        return None
    if re.search(r"DEBENTURE|NOTAS? PROMISS|NOTAS? COMERC", a + " " + t):
        return "corporativo"
    if re.search(r"^ACAO|^ACOES|UNITS|DEPOSITO DE ACOES", t) or re.search(r"^ACOES( E OUTROS TVM CEDIDOS.*)?$|^CERTIFICADO OU RECIBO DE DEPOSITO", a):
        return "acoes"
    if re.search(r"IMOBILI|AGRONEG", t):
        return None
    if re.search(r"\b(CDB|RDB|DPGE)\b|LETRA FINANCEIRA|DEPOSITO BANCARIO|DEPOSITO A PRAZO", t) or a.startswith("DEPOSITOS A PRAZO"):
        return "bancario"
    return None


def carteira_fundos(arquivo: Path | None = None) -> dict:
    """Participação de crédito corporativo, crédito bancário e ações no PL dos fundos (CVM, CDA). O PL é o somado de todos
    os fundos menos as cotas de outros fundos, para não contar duas vezes o dinheiro que passa por fundo de fundos."""
    p = arquivo or CRED / "fundos_carteira_cvm.csv"
    if not p.exists():
        return {}
    f = pd.read_csv(p, dtype={"mes": str, "tp_aplic": str, "tp_ativo": str}, keep_default_na=False)
    if f.empty:
        return {}
    # cotas de FIDC, FIP e FII não saem do patrimônio: esses fundos não estão no PL somado do CDA, então não há dupla contagem
    cota = lambda a, t: _norm(a).startswith("COTAS DE FUNDO") and not re.search(r"FIDC|PARTICIPAC|IMOBILI", _norm(t))
    f["classe"] = [("pl" if a == "_PL" else "cotas" if cota(a, t) else classe_ativo(a, t) or "resto")
                   for a, t in zip(f.tp_aplic, f.tp_ativo)]
    v = f.pivot_table(index="mes", columns="classe", values="valor", aggfunc="sum").reindex(columns=["pl", "cotas", "corporativo", "bancario", "acoes"])
    v["base"] = v.pl - v.cotas.fillna(0)
    v = v[(v.base > 0) & v[["corporativo", "bancario", "acoes"]].notna().all(axis=1)]
    if v.empty:
        return {}
    ks = ["corporativo", "bancario", "acoes"]
    return {"colunas": ["mes"] + [k + "_pct" for k in ks] + [k + "_bi" for k in ks] + ["base_bi"],
            "linhas": [[m] + [_r(r[k] / r.base * 100, 2) for k in ks] + [_r(r[k] / 1e9, 1) for k in ks] + [_r(r.base / 1e9, 0)]
                       for m, r in v.sort_index().iterrows()]}


def fidcs(arquivo: Path | None = None) -> dict:
    """FIDC (CVM, informe mensal): patrimônio, direitos creditórios, parcela vencida e não paga e setor do lastro."""
    p = arquivo or CRED / "fidc_cvm.csv"
    if not p.exists():
        return {}
    f = pd.read_csv(p, dtype={"mes": str}).sort_values("mes")
    # mês com entregas faltando (menos de 90% dos fundos do anterior) fica de fora até completar
    while len(f) > 1 and f.n_fundos.iloc[-1] < 0.9 * f.n_fundos.iloc[-2]:
        f = f.iloc[:-1]
    if f.empty:
        return {}
    pct = f.atrasados / f.direitos.where(f.direitos > 0) * 100
    u = f.iloc[-1]
    seg = {k[4:]: u[k] for k in f.columns if k.startswith("seg_") and pd.notna(u[k]) and u[k] > 0}
    total = sum(seg.values())
    return {"colunas": ["mes", "pl_bi", "direitos_bi", "atraso_pct", "n_fundos"],
            "linhas": [[r.mes, _r(r.pl / 1e9, 1), _r(r.direitos / 1e9, 1), _r(a), int(r.n_fundos)] for r, a in zip(f.itertuples(), pct)],
            "sem_dado": [str(m) for m in pd.period_range(f.mes.iloc[0], u.mes, freq="M") if str(m) not in set(f.mes)],
            "setores_mes": u.mes,
            "setores": [[k, _r(v / 1e9, 1), _r(v / total * 100, 1)] for k, v in sorted(seg.items(), key=lambda x: -x[1])]}


def fluxo_credito(arquivo: Path | None = None) -> dict:
    """Captação líquida mensal e patrimônio dos fundos de crédito privado e de infraestrutura (CVM, informe diário)."""
    p = arquivo or CRED / "fluxo_fundos_credito_cvm.csv"
    if not p.exists():
        return {}
    f = pd.read_csv(p, dtype={"mes": str, "ultimo_dia": str})
    if f.empty:
        return {}
    liq = f.pivot_table(index="mes", columns="grupo", values="liquida", aggfunc="sum") / 1e3
    pl = f.pivot_table(index="mes", columns="grupo", values="pl", aggfunc="sum") / 1e3
    grupos = list(liq.columns)
    ult = f.ultimo_dia.max()
    u = f[f.mes == ult[:7]]
    return {"grupos": grupos, "ultimo_dia": ult,
            "liquida": {"colunas": ["mes"] + grupos, "linhas": [[m] + [_r(r[g]) for g in grupos] for m, r in liq.iterrows()]},
            "resumo": [[g, _r(pl[g].iloc[-1], 1), _r(liq[g].iloc[-1]), _r(liq[g].tail(12).sum()), int(min(len(liq[g].dropna()), 12)),
                        int(u[u.grupo == g].fundos.sum())] for g in grupos]}


# ---------------------------------------------------------------- tudo
def montar() -> dict:
    """Monta a página Crédito privado bloco a bloco; o bloco que falhar sai da página com aviso."""
    ntnb = ntnb_por_data()
    an = com_ntnb(ler_anbima(), ntnb)
    ida = ler_ida()
    out = {"gerado_com": hoje_brasilia().isoformat()}
    for nome, f in [("secundario", lambda: secundario(an, ntnb)), ("historico", lambda: historico_spreads(an, ida, ntnb)),
                    ("excesso_ipca", excesso_ida_ipca), ("ofertas", ofertas), ("estoque", lambda: estoque(ida, an, ntnb)), ("emissores", lambda: emissores(ida)),
                    ("exterior", exterior), ("ciclo", ciclo),
                    ("indice_spread", lambda: indice_spread(ida, an, ntnb)), ("indices_ida", indices_ida), ("fundos", carteira_fundos),
                    ("fidc", fidcs), ("fluxo", fluxo_credito)]:
        try:
            out[nome] = f()
        except Exception as e:  # noqa: BLE001  um bloco com problema não derruba a aba
            avisar(f"crédito privado, bloco {nome}", e)
            out[nome] = {}
    out["cfg"] = json.loads(CFG.read_text(encoding="utf-8")) if CFG.exists() else {}
    return out


if __name__ == "__main__":
    d = montar()
    print({k: (len(json.dumps(v)) if v else 0) for k, v in d.items()})
