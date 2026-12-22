"""Monta o bloco "macro" da página: séries do BCB, Focus, Copom, PIB, leilões de NTN-B e os cruzamentos
com o mercado (Selic implícita na curva DI, inflação implícita na ETTJ, juro real ex-ante e meta atuarial)."""
from __future__ import annotations

import json
import math
from datetime import date, timedelta

import numpy as np
import pandas as pd

from comum import DADOS, RAIZ, juro_neutro_bc, var_meses

M = DADOS / "macro"
CONFIG = RAIZ / "config" / "metas_atuariais.json"
REFERENCIAS = RAIZ / "config" / "referencias.json"

# Meta de inflação (centro e intervalo de tolerância, em p.p.) definida pelo CMN para cada ano.
META_INFLACAO = {2000: (6.0, 2.0), 2001: (4.0, 2.0), 2002: (3.5, 2.0), 2003: (4.0, 2.5), 2004: (5.5, 2.5), 2005: (4.5, 2.5),
                 **{a: (4.5, 2.0) for a in range(2006, 2017)}, 2017: (4.5, 1.5), 2018: (4.5, 1.5), 2019: (4.25, 1.5),
                 2020: (4.0, 1.5), 2021: (3.75, 1.5), 2022: (3.5, 1.5), 2023: (3.25, 1.5),
                 **{a: (3.0, 1.5) for a in range(2024, 2036)}}
NUCLEOS = [11427, 27839, 4466, 16122, 16121, 27838, 11426]  # EX0, EX3, MS, DP, EX1, EX2, MA
INDICES_META = ["IMA-B", "IMA-B 5", "IMA-B 5+", "IMA-S", "IRF-M", "IMA-GERAL"]


def limpo(v):
    if v is None:
        return None
    if isinstance(v, (np.floating, float)):
        return None if not math.isfinite(float(v)) else round(float(v), 6)
    if isinstance(v, np.integer):
        return int(v)
    return v


def tab(df: pd.DataFrame, cols: list[str]) -> dict:
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


def ler(nome: str, **kw) -> pd.DataFrame:
    caminho = M / nome
    return pd.read_csv(caminho, dtype={"data": str, "ano": str}, **kw) if caminho.exists() else pd.DataFrame()


# ------------------------------------------------------------------ calendário ANBIMA (feriados nacionais)
def pascoa(a: int) -> date:
    b, c = divmod(a, 100)
    d, e = divmod(b, 4)
    g = (8 * b + 13) // 25
    h = (19 * (a % 19) + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a % 19 + 11 * h + 22 * l) // 451
    mes, dia = divmod(h + l - 7 * m + 114, 31)
    return date(a, mes, dia + 1)


def _feriados(a0: int = 1999, a1: int = 2080) -> np.ndarray:
    dias = []
    for a in range(a0, a1 + 1):
        p = pascoa(a)
        dias += [date(a, 1, 1), date(a, 4, 21), date(a, 5, 1), date(a, 9, 7), date(a, 10, 12), date(a, 11, 2), date(a, 11, 15),
                 date(a, 12, 25), p - timedelta(days=48), p - timedelta(days=47), p - timedelta(days=2), p + timedelta(days=60)]
        if a >= 2024:
            dias.append(date(a, 11, 20))  # Consciência Negra, feriado nacional desde 2024
    return np.array(sorted(set(dias)), dtype="datetime64[D]")


FERIADOS = _feriados()


def du(a, b) -> np.ndarray:
    """Dias úteis entre a (inclusive) e b (exclusive)."""
    return np.busday_count(np.asarray(a, dtype="datetime64[D]"), np.asarray(b, dtype="datetime64[D]"), holidays=FERIADOS)


def primeiro_du(ano: int, mes: int = 1) -> np.datetime64:
    return np.busday_offset(np.datetime64(f"{ano}-{mes:02d}-01"), 0, roll="forward", holidays=FERIADOS)


def asof(serie: pd.Series, datas, max_dias: int | None = None) -> np.ndarray:
    """Último valor da série (índice = data ISO ordenada) em cada data pedida; NaN se mais velho que max_dias."""
    if serie.empty:
        return np.full(len(datas), np.nan)
    datas = np.asarray(datas)
    pos = np.searchsorted(serie.index.values, datas, side="right") - 1
    v = serie.values.astype(float)
    out = np.where(pos >= 0, v[np.clip(pos, 0, None)], np.nan)
    if max_dias is not None:
        ref = pd.to_datetime(serie.index.values[np.clip(pos, 0, None)])
        velho = (pd.to_datetime(datas) - ref).days > max_dias
        out = np.where(velho, np.nan, out)
    return out


def semanal_antes(df: pd.DataFrame, anos: int = 3, chave: list[str] | None = None) -> pd.DataFrame:
    """Diário nos últimos `anos` anos; antes disso, só a última data de cada semana."""
    if df.empty:
        return df
    dt = pd.to_datetime(df.data)
    corte = dt.max() - pd.DateOffset(years=anos)
    antigo = df[dt < corte].copy()
    sem = pd.to_datetime(antigo.data).dt.to_period("W")
    grupos = [sem] + [antigo[c] for c in (chave or [])]
    antigo = antigo[antigo.data == antigo.groupby(grupos).data.transform("max")]
    return pd.concat([antigo, df[dt >= corte]])


# ------------------------------------------------------------------ séries
def series_sgs(s: pd.DataFrame) -> dict:
    out = {}
    for cod, g in s.dropna(subset=["valor"]).groupby("codigo"):
        g = g.sort_values("data")
        if cod == 4389:
            continue
        if cod == 432:  # Selic meta: só as datas de mudança (e a última)
            g = g[(g.valor != g.valor.shift()) | (g.data == g.data.max())]
        elif cod in (1, 13621):
            if cod == 13621:  # erro de um dia na fonte (ex.: 26/05/2025, +8% e volta no dia seguinte): sai do gráfico
                a, b, c = g.valor.shift(1), g.valor, g.valor.shift(-1)
                g = g[~(((b / a - 1).abs() > 0.05) & ((c / a - 1).abs() < 0.01))]
            g = semanal_antes(g)
        out[str(cod)] = {"n": g.serie.iloc[0], "d": g.data.tolist(), "v": [limpo(v) for v in g.valor]}
    return out


def acum12(mensal: pd.Series) -> pd.Series:
    return ((1 + mensal / 100).rolling(12).apply(np.prod, raw=True) - 1) * 100


def serie(s: pd.DataFrame, cod: int) -> pd.Series:
    g = s[s.codigo == cod].dropna(subset=["valor"]).sort_values("data")
    return pd.Series(g.valor.values, index=g.data.values)


def focus_tabelas(hoje: str) -> dict:
    a, t = ler("focus_anuais.csv"), ler("focus_top5.csv")
    out = {}
    if len(a):
        a = a.drop_duplicates(["data", "indicador", "ano"], keep="last")
        a = a[(a.ano.astype(int) >= a.data.str[:4].astype(int)) & (a.ano.astype(int) <= a.data.str[:4].astype(int) + 4)].copy()
        a["sem"] = pd.to_datetime(a.data).dt.to_period("W-FRI")
        a = a[a.data == a.groupby(["indicador", "ano", "sem"]).data.transform("max")]
        corte = (pd.to_datetime(a.data.max()) - pd.DateOffset(years=3)).strftime("%Y-%m-%d")
        velho = a.data < corte  # antes dos últimos 3 anos, só a última pesquisa de cada mês
        mes = a.data.str[:7]
        a = a[~velho | (a.data == a.groupby(["indicador", "ano", mes]).data.transform("max"))]
        if len(t):
            t = t.drop_duplicates(["data", "indicador", "ano"], keep="last").copy()
            t["sem"] = pd.to_datetime(t.data).dt.to_period("W-FRI")
            t = t.sort_values("data").groupby(["indicador", "ano", "sem"], as_index=False).mediana.last().rename(columns={"mediana": "top5"})
            a = a.merge(t, on=["indicador", "ano", "sem"], how="left")
        else:
            a["top5"] = np.nan
        a["ano"] = a.ano.astype(int)
        out["anuais"] = tab(a.sort_values(["indicador", "ano", "data"]), ["data", "indicador", "ano", "mediana", "top5"])
    i = ler("focus_inflacao_12m.csv")
    if len(i):
        i = i[i.indicador == "IPCA"].drop_duplicates("data", keep="last").sort_values("data")
        i["sem"] = pd.to_datetime(i.data).dt.to_period("W-FRI")
        i = i[i.data == i.groupby("sem").data.transform("max")]
        out["ipca12"] = tab(i, ["data", "mediana"])
    return out


def reunioes(copom: pd.DataFrame) -> dict[tuple[int, int], str]:
    """(ano, k) -> data da k-ésima reunião do ano: as realizadas e as do calendário oficial (config/copom_calendario.json).
    Ano ainda sem calendário: data_reuniao estima pela reunião do ano anterior + 52 semanas."""
    oficiais = json.loads((RAIZ / "config" / "copom_calendario.json").read_text(encoding="utf-8"))["reunioes"]
    c = pd.DataFrame({"data": sorted({*copom.data, *oficiais})})
    c["ano"] = c.data.str[:4].astype(int)
    c["k"] = c.groupby("ano").cumcount() + 1
    return {(r.ano, r.k): r.data for r in c.itertuples()}


def data_reuniao(conhecidas: dict, k: int, ano: int) -> tuple[str | None, bool]:
    if (ano, k) in conhecidas:
        return conhecidas[(ano, k)], False
    if ano < 2007:
        return None, True
    ant, _ = data_reuniao(conhecidas, k, ano - 1)
    if ant is None:
        return None, True
    return (date.fromisoformat(ant) + timedelta(weeks=52)).isoformat(), True


def copom_tabelas(s: pd.DataFrame) -> tuple[dict, dict]:
    c = ler("copom.csv")
    if c.empty:
        return {"colunas": [], "linhas": []}, {}
    c = c.sort_values("data").reset_index(drop=True)
    selic = serie(s, 432)
    # quando o título não traz a taxa: Selic meta em vigor no dia seguinte à reunião
    dia_seg = (pd.to_datetime(c.data) + pd.Timedelta(days=1)).dt.strftime("%Y-%m-%d")
    c["selic"] = c.selic.fillna(pd.Series(asof(selic, dia_seg)))
    c["var_bps"] = (c.selic - c.selic.shift()) * 100
    c["decisao"] = c.decisao.fillna("")
    c.loc[c.decisao.eq("") & c.var_bps.gt(0), "decisao"] = "eleva"
    c.loc[c.decisao.eq("") & c.var_bps.lt(0), "decisao"] = "reduz"
    c.loc[c.decisao.eq("") & c.var_bps.eq(0), "decisao"] = "mantém"
    conhecidas = reunioes(c)
    # Focus por reunião: última pesquisa e a de 4 semanas antes
    f = ler("focus_selic_reunioes.csv")
    fr = {"colunas": [], "linhas": []}
    if len(f):
        datas = sorted(f.data.unique())
        ult = datas[-1]
        alvo = (date.fromisoformat(ult) - timedelta(days=28)).isoformat()
        ant = max([d for d in datas if d <= alvo], default=None)
        linhas = []
        for d in [x for x in (ant, ult) if x]:
            for r in f[f.data == d].itertuples():
                k, ano = r.reuniao[1:].split("/")
                dr, est = data_reuniao(conhecidas, int(k), int(ano))
                if dr:
                    linhas.append({"data": d, "reuniao": r.reuniao, "data_reuniao": dr, "estimada": est, "mediana": r.mediana})
        fr = tab(pd.DataFrame(linhas).sort_values(["data", "data_reuniao"]), ["data", "reuniao", "data_reuniao", "estimada", "mediana"])
    return tab(c, ["reuniao", "data", "decisao", "selic", "var_bps"]), fr


def leiloes_ntnb() -> dict:
    l = ler("leiloes_tesouro.csv")
    cols = ["data", "vencimento", "oferta", "vendido", "pct1", "pct2", "taxa_media", "taxa_corte", "financeiro", "voltas", "anbima", "dif_bps"]
    if l.empty:
        return {"colunas": cols, "linhas": []}
    l = l[(l.titulo == "NTN-B") & (l.tipo == "Venda") & (l.data >= "2012-01-01")].copy()
    l["primeira"] = l.volta.str.startswith("1")
    g = l.groupby(["data", "vencimento"])
    r = pd.DataFrame({
        "oferta": g.apply(lambda x: x.loc[x.primeira, "oferta"].sum(), include_groups=False),
        "vendido": g.quantidade_aceita.sum(),
        "taxa_media": g.apply(lambda x: x.loc[x.primeira, "taxa_media"].max(), include_groups=False),
        "taxa_corte": g.apply(lambda x: x.loc[x.primeira, "taxa_corte"].max(), include_groups=False),
        "financeiro": g.financeiro.sum(),
        "voltas": g.size(),
    }).reset_index()
    for c in ("taxa_media", "taxa_corte"):  # sem venda, o Tesouro publica taxa zero
        r.loc[(r[c] <= 0) | (r.vendido <= 0), c] = np.nan
    t = pd.read_csv(DADOS / "anbima" / "titulos_publicos.csv", dtype={"data": str}, usecols=["data", "titulo", "vencimento", "tx_indicativa"])
    t = t[t.titulo == "NTN-B"].drop(columns="titulo").rename(columns={"tx_indicativa": "anbima"})
    r = r.merge(t, on=["data", "vencimento"], how="left")
    r["dif_bps"] = (r.taxa_corte - r.anbima) * 100
    for c, volta in (("pct1", l.primeira), ("pct2", ~l.primeira)):  # vendido ÷ ofertado em cada volta
        v = l[volta].groupby(["data", "vencimento"])[["quantidade_aceita", "oferta"]].sum()
        r = r.merge((v.quantidade_aceita / v.oferta.where(v.oferta > 0) * 100).rename(c).reset_index(), on=["data", "vencimento"], how="left")
    return tab(r.sort_values(["data", "vencimento"]), cols)


# ------------------------------------------------------------------ cruzamentos
def _fator(r, dias):
    return (1 + np.asarray(r, float) / 100) ** (np.asarray(dias, float) / 252)


def selic_implicita(focus_a: pd.DataFrame) -> tuple[dict, dict]:
    """Forwards entre vencimentos consecutivos do DI1 (+0,10 p.p. = Selic) e Selic implícita no fim de cada ano."""
    # taxas de ajuste da B3 (desde 16/11/2021); a taxa de ajuste é a referência oficial de fechamento
    di = pd.read_csv(DADOS / "b3" / "ajustes.csv", dtype={"data": str})
    di = di[di.contrato.str.startswith("DI1")].dropna(subset=["taxa_ajuste"]).drop(columns="ultimo").rename(columns={"taxa_ajuste": "ultimo"})
    di = di.sort_values(["data", "vencimento"])
    fs = {}
    if len(focus_a):
        sel = focus_a[focus_a.indicador == "Selic"].drop_duplicates(["data", "ano"], keep="last")
        for ano, g in sel.groupby(sel.ano.astype(int)):
            g = g.sort_values("data")
            fs[ano] = pd.Series(g.mediana.values, index=g.data.values)
    t5 = ler("focus_top5_selic_reunioes.csv")  # Top 5 da Selic: por reunião desde 2022 (R8 = fim do ano)
    ft = {"C": {}, "L": {}}
    if len(t5):
        t5 = t5[t5.reuniao.str.startswith("R8/") & t5.tipo.isin(["C", "L"])]
        for (reun, tipo), g in t5.groupby(["reuniao", "tipo"]):
            g = g.sort_values("data")
            ft[tipo][int(reun[3:])] = pd.Series(g.mediana.values, index=g.data.values)
    caminho, anos = [], []
    datas = sorted(di.data.unique())
    for d in datas:
        x = di[di.data == d].copy()
        x["du"] = du(d, x.vencimento.values)
        x = x[x.du > 0].sort_values("du").reset_index(drop=True)
        # vencimentos líquidos: o primeiro, os de jan/abr/jul/out e o de fevereiro seguinte a um janeiro, se negociado
        mes = x.vencimento.str[5:7]
        oi = x.contratos_abertos  # sem contratos em aberto (histórico antes de 11/2021): aceita jan/abr/jul/out
        liquido = (x.index == 0) | (mes.isin(["01", "04", "07", "10"]) & (oi.isna() | (oi >= 20000))) | ((mes == "02") & (oi >= 5000))
        x = x[liquido].reset_index(drop=True)
        if len(x) < 2:
            continue
        fat = _fator(x.ultimo.values, x.du.values)
        dus, vencs = x.du.values, x.vencimento.values
        fwd = (fat[1:] / fat[:-1]) ** (252 / (dus[1:] - dus[:-1])) - 1
        for i in range(len(x)):
            ini = d if i == 0 else vencs[i - 1]
            taxa = x.ultimo.values[0] if i == 0 else fwd[i - 1] * 100
            caminho.append({"data": d, "de": ini, "ate": vencs[i], "cdi": taxa, "selic": taxa + 0.10})
        a0 = int(d[:4])
        for ano in range(a0, a0 + 3):
            if (date(ano, 12, 31) - date.fromisoformat(d)).days > 760:  # só até ~2 anos à frente: depois disso o prêmio de prazo domina
                continue
            idx = np.where(vencs == f"{ano + 1}-01-01")[0]
            if not len(idx) or idx[0] + 1 >= len(vencs):
                continue
            j = idx[0]
            if vencs[j + 1][5:7] != "02" and j == 0:
                continue
            if vencs[j + 1][5:7] == "02":  # jan -> fev: taxa do mês seguinte à última reunião do ano
                impl, metodo = fwd[j] * 100, "jan-fev"
            else:  # média das taxas a termo antes e depois de janeiro
                impl, metodo = (fwd[j - 1] + fwd[j]) * 50, "out-jan-abr"
            fo = asof(fs[ano], [d], 30)[0] if ano in fs else np.nan
            t5c = asof(ft["C"][ano], [d], 30)[0] if ano in ft["C"] else np.nan
            t5l = asof(ft["L"][ano], [d], 30)[0] if ano in ft["L"] else np.nan
            anos.append({"data": d, "ano": ano, "di": impl + 0.10, "focus": fo, "top5_curto": t5c, "top5_longo": t5l, "metodo": metodo})
    cam = pd.DataFrame(caminho)
    if len(cam):  # 3 anos de cada curva, só nas últimas 260 datas (as que a página deixa escolher)
        cam = cam[cam.ate <= (pd.to_datetime(cam.data) + pd.DateOffset(years=3)).dt.strftime("%Y-%m-%d")]
        cam = cam[cam.data.isin(sorted(cam.data.unique())[-260:])]
    return (tab(cam, ["data", "de", "ate", "cdi", "selic"]) if len(cam) else {"colunas": [], "linhas": []},
            tab(pd.DataFrame(anos), ["data", "ano", "di", "focus", "top5_curto", "top5_longo", "metodo"]) if anos else {"colunas": [], "linhas": []})


def _curva_acum(dus: np.ndarray, taxas: np.ndarray, alvo: np.ndarray) -> np.ndarray:
    """Log do fator acumulado em `alvo` dias úteis (interpolação flat-forward; antes do 1º vértice, taxa do 1º vértice)."""
    lf = np.log(1 + taxas / 100) * dus / 252
    out = np.interp(alvo, dus, lf)
    curto = alvo < dus[0]
    out[curto] = np.log(1 + taxas[0] / 100) * alvo[curto] / 252
    longo = alvo > dus[-1]
    out[longo] = lf[-1] + (lf[-1] - lf[-2]) / (dus[-1] - dus[-2]) * (alvo[longo] - dus[-1])
    return out


def svensson(r, du_: np.ndarray) -> np.ndarray:
    """Taxa (% a.a., base 252) da curva de Svensson da ANBIMA; lambdas multiplicam o prazo em anos."""
    t = np.maximum(np.asarray(du_, float), 1) / 252
    a, b = t * r.lambda1, t * r.lambda2
    f1 = (1 - np.exp(-a)) / a
    return (r.beta1 + r.beta2 * f1 + r.beta3 * (f1 - np.exp(-a)) + r.beta4 * ((1 - np.exp(-b)) / b - np.exp(-b))) * 100


def completar_ettj(e: pd.DataFrame) -> pd.DataFrame:
    """Vértice prefixado de 10 anos da ETTJ. Sem título prefixado desse prazo no mercado, a ANBIMA para a curva nominal antes
    (desde 11/12/2026 ela vai até 9,5 anos). O ponto sai dos parâmetros de Svensson que ela publica no mesmo dia, os mesmos que
    reproduzem os vértices publicados até a 4ª casa; a implícita usa o juro real do mesmo dia. Sem parâmetros, fica ausente."""
    c = DADOS / "anbima" / "ettj_parametros.csv"
    falta = e[(e.dias_uteis == 2520) & e.nominal.isna() & e.real.notna()]
    if falta.empty or not c.exists():
        return e
    p = pd.read_csv(c, dtype={"data": str})
    p = p[p.curva == "pre"].drop_duplicates("data", keep="last").set_index("data")
    e = e.copy()
    for i, r in falta[falta.data.astype(str).isin(p.index)].iterrows():
        n = float(svensson(p.loc[str(r.data)], 2520))
        e.loc[i, ["nominal", "implicita"]] = [round(n, 4), round(((1 + n / 100) / (1 + r.real / 100) - 1) * 100, 4)]
    return e


def inflacao_implicita(s: pd.DataFrame, focus_a: pd.DataFrame) -> tuple[dict, dict]:
    e = completar_ettj(pd.read_csv(DADOS / "anbima" / "ettj.csv", dtype={"data": str})).dropna(subset=["real", "nominal"])
    i12 = ler("focus_inflacao_12m.csv")
    f12 = pd.Series(dtype=float)
    if len(i12):
        i12 = i12[i12.indicador == "IPCA"].drop_duplicates("data", keep="last").sort_values("data")
        f12 = pd.Series(i12.mediana.values, index=i12.data.values)
    fi = {}
    if len(focus_a):
        ip = focus_a[focus_a.indicador == "IPCA"].drop_duplicates(["data", "ano"], keep="last")
        for ano, g in ip.groupby(ip.ano.astype(int)):
            g = g.sort_values("data")
            fi[ano] = pd.Series(g.mediana.values, index=g.data.values)
    par = pd.read_csv(DADOS / "anbima" / "ettj_parametros.csv", dtype={"data": str}) if (DADOS / "anbima" / "ettj_parametros.csv").exists() else pd.DataFrame()
    l12, lanos = [], []
    for d, g in e.groupby("data"):
        g = g.sort_values("dias_uteis")
        v = g[g.dias_uteis == 252]
        if len(v):
            v = v.iloc[0]
            l12.append({"data": d, "implicita": v.implicita, "focus": asof(f12, [d], 30)[0], "real": v.real, "nominal": v.nominal})
        dus = g.dias_uteis.values.astype(float)
        a0 = int(d[:4])
        for ano in range(a0 + 1, a0 + 6):
            a, b = du(d, primeiro_du(ano)), du(d, primeiro_du(ano + 1))
            alvo = np.array([a, b], float)
            pp = par[par.data == d] if len(par) else par
            if len(pp) == 2:  # curva de Svensson da própria ANBIMA: taxas a termo suaves e iguais às do modelo oficial
                rp, ri = pp[pp.curva == "pre"].iloc[0], pp[pp.curva == "ipca"].iloc[0]
                ln = np.log(1 + svensson(rp, alvo) / 100) * alvo / 252
                lr = np.log(1 + svensson(ri, alvo) / 100) * alvo / 252
            else:
                ln = _curva_acum(dus, g.nominal.values, alvo)
                lr = _curva_acum(dus, g.real.values, alvo)
            n = math.exp((ln[1] - ln[0]) * 252 / (b - a)) - 1
            r = math.exp((lr[1] - lr[0]) * 252 / (b - a)) - 1
            lanos.append({"data": d, "ano": ano, "implicita": ((1 + n) / (1 + r) - 1) * 100, "nominal": n * 100, "real": r * 100,
                          "focus": asof(fi[ano], [d], 30)[0] if ano in fi else np.nan})
    return (tab(pd.DataFrame(l12), ["data", "implicita", "focus", "real", "nominal"]) if l12 else {"colunas": [], "linhas": []},
            tab(pd.DataFrame(lanos), ["data", "ano", "implicita", "focus", "nominal", "real"]) if lanos else {"colunas": [], "linhas": []})


def juro_real(s: pd.DataFrame) -> dict:
    i12 = ler("focus_inflacao_12m.csv")
    if i12.empty:
        return {"colunas": [], "linhas": []}
    i12 = i12[i12.indicador == "IPCA"].drop_duplicates("data", keep="last").sort_values("data")
    i12["sem"] = pd.to_datetime(i12.data).dt.to_period("W-FRI")
    i12 = i12[i12.data == i12.groupby("sem").data.transform("max")].copy()
    i12["selic"] = asof(serie(s, 432), i12.data.values)
    i12["real"] = ((1 + i12.selic / 100) / (1 + i12.mediana / 100) - 1) * 100
    return tab(i12.rename(columns={"mediana": "focus"}), ["data", "selic", "focus", "real"])


def meta_atuarial(s: pd.DataFrame) -> dict:
    cfg = json.loads(CONFIG.read_text(encoding="utf-8")) if CONFIG.exists() else {"planos": [], "defasagem_ipca_meses": 0}
    lag = int(cfg.get("defasagem_ipca_meses", 0))
    ipca = serie(s, 433)
    ipca.index = pd.PeriodIndex(pd.to_datetime(ipca.index), freq="M")
    cdi = serie(s, 4391)
    cdi.index = pd.PeriodIndex(pd.to_datetime(cdi.index), freq="M")
    ima = pd.read_csv(DADOS / "anbima" / "ima_resumo.csv", usecols=["data", "indice", "numero_indice"], dtype={"data": str})
    ima = ima[ima.indice.isin(INDICES_META)].dropna()
    ima["mes"] = pd.PeriodIndex(pd.to_datetime(ima.data), freq="M")
    fim = ima.sort_values("data").groupby(["indice", "mes"]).numero_indice.last().unstack(0)
    ret = (fim / fim.shift() - 1) * 100
    mes_atual = pd.Period(ima.data.max(), freq="M")
    ret = ret[ret.index < mes_atual]  # só meses completos
    meses = ret.index[ret.index >= pd.Period("2002-01", freq="M")]
    df = pd.DataFrame(index=meses)
    df["ipca"] = [ipca.get(m - lag, np.nan) for m in meses]
    igpm = serie(s, 189)
    igpm.index = pd.PeriodIndex(pd.to_datetime(igpm.index), freq="M")
    indices = {"IPCA": ipca, "IGP-M": igpm}
    series_meta, evolucao = [], {}
    for p in cfg.get("planos", []):
        def regra(m, p=p):
            """(índice, taxa) do ano: 'por_ano' aceita número (só a taxa) ou {"indice": ..., "taxa": ...}."""
            x = p.get("por_ano", {}).get(str(m.year))
            if isinstance(x, dict):
                return x.get("indice", cfg.get("indexador", "IPCA")), float(x["taxa"])
            return cfg.get("indexador", "IPCA"), float(x if x is not None else p["taxa"])
        col = f"meta_{p['id']}"
        vals = []
        for m in meses:
            ind, tx = regra(m)
            i = indices[ind].get(m - lag, np.nan)
            vals.append(((1 + i / 100) * (1 + tx / 100) ** (1 / 12) - 1) * 100)
        df[col] = vals
        tem_hist = bool(p.get("por_ano"))
        nome = f"Meta {p['id']}"
        series_meta.append({"id": col, "nome": (nome if tem_hist else f"{nome} (IPCA + {p['taxa']:.2f}%)").replace(".", ","),
                            "taxa": p["taxa"], "plano": p["id"]})
        for a, x in sorted(p.get("por_ano", {}).items()):
            if isinstance(x, dict):
                evolucao.setdefault(a, {})[p["id"]] = [x.get("indice", "IPCA"), float(x["taxa"])]
        if tem_hist:
            evolucao.setdefault(str(date.today().year), {})[p["id"]] = [cfg.get("indexador", "IPCA"), float(p["taxa"])]
        if p.get("proposta") is not None and abs(float(p["proposta"]) - float(p["taxa"])) > 1e-9:
            colp = f"meta_{p['id']}_proposta"
            df[colp] = [((1 + i / 100) * (1 + float(p["proposta"]) / 100) ** (1 / 12) - 1) * 100 for i in df.ipca]
            series_meta.append({"id": colp, "nome": f"{nome} proposta (IPCA + {p['proposta']:.2f}%)".replace(".", ","),
                                "taxa": p["proposta"], "plano": p["id"], "proposta": True})
    df["CDI"] = [cdi.get(m, np.nan) for m in meses]
    for idx in INDICES_META:
        if idx in ret:
            df[idx] = ret[idx].reindex(meses).values
    df = df[df.ipca.notna()]
    df.insert(0, "mes", [f"{m}-01" for m in df.index])
    cols = list(df.columns)
    return {**tab(df, cols), "series_meta": series_meta, "defasagem": lag, "planos": cfg.get("planos", []),
            "evolucao": [[a, evolucao[a]] for a in sorted(evolucao)]}


def externo_series() -> dict:
    e = ler("externo_fred.csv")
    out = {}
    if e.empty:
        return out
    for cod, g in e.dropna(subset=["valor"]).groupby("codigo"):
        g = g.sort_values("data")
        if cod in ("DFEDTARU", "DFEDTARL", "DFEDTAR"):  # meta do Fed: só as mudanças
            g = g[(g.valor != g.valor.shift()) | (g.data == g.data.max())]
        else:
            g = semanal_antes(g)
        out[cod] = {"n": g.serie.iloc[0], "d": g.data.tolist(), "v": [limpo(v) for v in g.valor]}
    return out


def focus_mensal_tab() -> dict:
    """Projeções mensais do Focus (última pesquisa de cada semana desde 2024, próximos 8 meses)."""
    m = ler("focus_mensais.csv")
    if m.empty:
        return {"colunas": [], "linhas": []}
    m = m[m.data >= "2024-01-01"].copy()
    m["sem"] = pd.to_datetime(m.data).dt.to_period("W-FRI")
    m = m[m.data == m.groupby(["indicador", "sem"]).data.transform("max")]
    ini = (pd.to_datetime(m.data) - pd.DateOffset(months=2)).dt.strftime("%Y-%m-01")
    fim = (pd.to_datetime(m.data) + pd.DateOffset(months=8)).dt.strftime("%Y-%m-01")
    m = m[(m.mes >= ini) & (m.mes <= fim)]
    return tab(m.sort_values(["data", "indicador", "mes"]), ["data", "indicador", "mes", "mediana"])


def filtro_hp(y: np.ndarray, lam: float = 129600.0) -> np.ndarray:
    """Tendência pelo filtro Hodrick-Prescott (lambda mensal padrão)."""
    from scipy import sparse
    from scipy.sparse.linalg import spsolve
    n = len(y)
    d = sparse.diags([np.ones(n - 2), -2 * np.ones(n - 2), np.ones(n - 2)], [0, 1, 2], shape=(n - 2, n))
    return spsolve((sparse.eye(n) + lam * d.T @ d).tocsc(), y)


def regra_taylor(s: pd.DataFrame) -> dict:
    """Selic pela regra de Taylor: (1 + juro neutro real) x (1 + inflação esperada) - 1 + 0,5 x (inflação esperada - meta)
    + 0,5 x hiato. Juro neutro = o que o Banco Central usava em cada mês (config/referencias.json). Inflação esperada = Focus IPCA 12 meses à frente; meta = centro do ano; hiato = desvio do IBC-Br da tendência (filtro HP)."""
    ref = json.loads(REFERENCIAS.read_text(encoding="utf-8")) if REFERENCIAS.exists() else {}
    rn = float(ref.get("juro_neutro_real", 5.0))
    a_inf, a_hiato = float(ref.get("taylor_peso_inflacao", 0.5)), float(ref.get("taylor_peso_hiato", 0.5))
    ibc = serie(s, 24364)
    if ibc.empty:
        return {"colunas": [], "linhas": []}
    lg = np.log(ibc.values.astype(float))
    hiato = pd.Series((lg - filtro_hp(lg)) * 100, index=ibc.index)
    i12 = ler("focus_inflacao_12m.csv")
    i12 = i12[i12.indicador == "IPCA"].drop_duplicates("data", keep="last").sort_values("data")
    i12["mes"] = i12.data.str[:7] + "-01"
    fm = i12.groupby("mes").mediana.last()
    selic = serie(s, 432)
    # hiato do Banco Central (RPM), como adicional: vale o do último relatório publicado até o fim do mês
    fb = REFERENCIAS.parent / "hiato_bcb.json"
    rpm = sorted(json.loads(fb.read_text(encoding="utf-8")).get("relatorios", []), key=lambda r: r["publicado"]) if fb.exists() else []
    def hiato_bc(fim_mes):
        x = [r for r in rpm if r["publicado"] <= fim_mes]
        return float(x[-1]["hiato"]) if x else np.nan
    meses = [m for m in fm.index if m >= "2004-01-01"]
    linhas = []
    for m in meses:
        pe = fm[m]
        meta = META_INFLACAO.get(int(m[:4]), (np.nan, 0))[0]
        h = hiato.get(m, np.nan)
        if np.isnan(h):  # IBC-Br sai com 2 meses de atraso: usa o último hiato conhecido
            h = asof(hiato, [m], 100)[0]
        fim_mes = (pd.Timestamp(m) + pd.offsets.MonthEnd(0)).strftime("%Y-%m-%d")
        neutro = juro_neutro_bc(fim_mes)
        base = ((1 + neutro / 100) * (1 + pe / 100) - 1) * 100 + a_inf * (pe - meta)
        hb = hiato_bc(fim_mes)
        linhas.append({"data": m, "selic": asof(selic, [fim_mes])[0], "taylor": base + a_hiato * h if not np.isnan(h) else np.nan,
                       "taylor_sem_hiato": base, "hiato": h, "focus12": pe, "meta": meta, "neutro": neutro,
                       "hiato_bc": hb, "taylor_bc": base + a_hiato * hb if not np.isnan(hb) else np.nan})
    df = pd.DataFrame(linhas)
    out = tab(df, ["data", "selic", "taylor", "taylor_sem_hiato", "hiato", "focus12", "meta", "hiato_bc", "taylor_bc", "neutro"])
    out["rpm"] = [[r["publicado"], r["trimestre"], r["hiato"]] for r in rpm]
    out["parametros"] = {"juro_neutro_real": rn, "peso_inflacao": a_inf, "peso_hiato": a_hiato}
    return out


def diferencial_real() -> dict:
    """NTN-B de prazo mais próximo de 10 anos (taxa indicativa) menos o TIPS de 10 anos (FRED)."""
    t = pd.read_csv(DADOS / "anbima" / "titulos_publicos.csv", usecols=["data", "titulo", "vencimento", "tx_indicativa"], dtype={"data": str})
    t = t[(t.titulo == "NTN-B")].dropna(subset=["tx_indicativa"]).copy()
    t["anos"] = (pd.to_datetime(t.vencimento) - pd.to_datetime(t.data)).dt.days / 365.25
    t["dist"] = (t.anos - 10).abs()
    t = t.sort_values(["data", "dist"]).drop_duplicates("data")
    e = ler("externo_fred.csv")
    tips = e[e.codigo == "DFII10"].sort_values("data") if len(e) else pd.DataFrame()
    if tips.empty:
        return {"colunas": [], "linhas": []}
    ts = pd.Series(tips.valor.values, index=tips.data.values)
    t["tips"] = asof(ts, t.data.values, 7)
    t["dif"] = t.tx_indicativa - t.tips
    t = semanal_antes(t.dropna(subset=["dif"]))
    return tab(t.sort_values("data"), ["data", "vencimento", "tx_indicativa", "tips", "dif"])


# ------------------------------------------------------------------ condições financeiras do Brasil (doméstico × externo)
CF_COMPONENTES = [  # (chave, nome, grupo): cada um vira desvio-padrão em relação à média da amostra; positivo = mais apertado
    ("di1", "Juro de 1 ano (DI)", "Doméstico"),
    ("real10", "Juro real de 10 anos (NTN-B)", "Doméstico"),
    ("dolar", "Dólar – variação em 12 meses", "Doméstico"),
    ("bolsa", "Ibovespa – queda em 12 meses", "Doméstico"),
    ("ust10", "Treasury de 10 anos", "Externo"),
    ("brent", "Petróleo Brent – variação em 12 meses", "Externo"),
]


def condicoes_financeiras(s: pd.DataFrame, curva_di: dict, implicita: dict) -> dict:
    """Índice semanal de condições financeiras do Brasil, média simples de 6 componentes padronizados (desvio em relação
    à média da amostra ÷ desvio-padrão), com sinal tal que positivo = condições mais apertadas que a média.
    Juros entram em nível; dólar, Ibovespa e petróleo entram pela variação em 12 meses (dólar subindo, bolsa caindo
    e petróleo subindo apertam). Contribuição de cada componente = valor padronizado ÷ 6, de modo que doméstico + externo = índice."""
    def tabela(t):
        return pd.DataFrame(t.get("linhas", []), columns=t.get("colunas", [])) if t and t.get("colunas") else pd.DataFrame()
    di, be = tabela(curva_di), tabela(implicita)
    e = ler("externo_fred.csv")
    mg = ler("mercados_globais.csv", usecols=["data", "^BVSP"]) if (M / "mercados_globais.csv").exists() else pd.DataFrame()
    if di.empty or be.empty or e.empty or mg.empty:
        return {"colunas": [], "linhas": []}
    def diaria(idx, val):
        x = pd.Series(np.asarray(pd.to_numeric(pd.Series(val), errors="coerce"), float), index=pd.to_datetime(idx)).dropna().sort_index()
        return x[~x.index.duplicated(keep="last")]
    fr = lambda c: diaria(e[e.codigo == c].data, e[e.codigo == c].valor)  # noqa: E731
    ptax = serie(s, 1)
    x = pd.DataFrame({"di1": diaria(di.data, di.di1), "real10": diaria(be.data, be.real10), "ptax": diaria(ptax.index, ptax.values),
                      "ibov": diaria(mg.data, mg["^BVSP"]), "ust10": fr("DGS10"), "brent_n": fr("DCOILBRENTEU")})
    w = x.resample("W-FRI").last().ffill(limit=2)
    w["dolar"] = (w.ptax / w.ptax.shift(52) - 1) * 100
    w["bolsa"] = -(w.ibov / w.ibov.shift(52) - 1) * 100
    w["brent"] = (w.brent_n / w.brent_n.shift(52) - 1) * 100
    chaves = [c for c, _, _ in CF_COMPONENTES]
    w = w[chaves].dropna()
    if len(w) < 104:
        return {"colunas": [], "linhas": []}
    z = (w - w.mean()) / w.std()
    out = pd.DataFrame(index=w.index)
    for c, _, _ in CF_COMPONENTES:
        out[c] = z[c] / len(chaves)
    out["domestico"] = out[[c for c, _, g in CF_COMPONENTES if g == "Doméstico"]].sum(axis=1)
    out["externo"] = out[[c for c, _, g in CF_COMPONENTES if g == "Externo"]].sum(axis=1)
    out["indice"] = out.domestico + out.externo
    fim = x.dropna(how="all").index.max()
    out.index = [min(d, fim) for d in out.index]  # a última semana leva a data do último dado, não a sexta-feira futura
    out.index = pd.DatetimeIndex(out.index).strftime("%Y-%m-%d")
    out = out.reset_index().rename(columns={"index": "data"})
    cols = ["data", "indice", "domestico", "externo", *chaves]
    r = tab(out, cols)
    r["componentes"] = [[c, n, g] for c, n, g in CF_COMPONENTES]
    r["amostra"] = [w.index[0].strftime("%Y-%m-%d"), w.index[-1].strftime("%Y-%m-%d")]
    return r


def curva_di_constante() -> dict:
    """Taxa do DI1 em prazos fixos (1, 2, 3, 5 e 10 anos), pelas taxas de ajuste, e a taxa a termo de 2 para 5 anos."""
    a = pd.read_csv(DADOS / "b3" / "ajustes.csv", usecols=["data", "contrato", "vencimento", "taxa_ajuste"], dtype={"data": str})
    a = a[a.contrato.str.startswith("DI1")].dropna(subset=["taxa_ajuste"])
    alvos = np.array([252, 504, 756, 1260, 2520], float)
    linhas = []
    for d, g in a.groupby("data"):
        g = g.assign(du=du(d, g.vencimento.values)).query("du > 0").sort_values("du")
        if len(g) < 4:
            continue
        dus, tx = g.du.values.astype(float), g.taxa_ajuste.values.astype(float)
        lf = _curva_acum(dus, tx, alvos.copy())
        taxas = (np.exp(lf * 252 / alvos) - 1) * 100
        taxas[alvos > dus[-1]] = np.nan  # sem extrapolar além do último vencimento
        f25 = (math.exp((lf[3] - lf[1]) * 252 / (alvos[3] - alvos[1])) - 1) * 100 if dus[-1] >= 1260 else np.nan
        linhas.append({"data": d, "di1": taxas[0], "di2": taxas[1], "di3": taxas[2], "di5": taxas[3], "di10": taxas[4], "fwd2x5": f25})
    df = pd.DataFrame(linhas)
    return tab(df, ["data", "di1", "di2", "di3", "di5", "di10", "fwd2x5"]) if len(df) else {"colunas": [], "linhas": []}


def surpresas(s: pd.DataFrame) -> dict:
    """Surpresa = índice divulgado − mediana do Focus mensal da última pesquisa antes da divulgação. O Banco Central para
    de publicar a expectativa de um mês na véspera de o índice sair, então a última pesquisa do mês já é a da véspera."""
    m = ler("focus_mensais.csv")
    if m.empty:
        return {"colunas": [], "linhas": []}
    linhas = []
    for ind, cod in [("IPCA", 433), ("IGP-M", 189)]:
        real = serie(s, cod)
        f = m[m.indicador == ind].sort_values("data")
        for mes, v in real.items():
            if mes < "2020-02-01":
                continue
            fm = f[f.mes == mes]
            if fm.empty:
                continue
            u = fm.iloc[-1]
            linhas.append({"mes": mes, "indicador": ind, "realizado": v, "esperado": u.mediana, "surpresa": v - u.mediana, "pesquisa": u.data})
    df = pd.DataFrame(linhas)
    return tab(df.sort_values(["indicador", "mes"]), ["mes", "indicador", "realizado", "esperado", "surpresa", "pesquisa"]) if len(df) else {"colunas": [], "linhas": []}


SOMA_MIN_COPOM = 90  # soma mínima dos preços (0 a 100) para tratar o quadro de uma reunião como completo


def copom_probabilidades() -> dict:
    """Probabilidade de cada decisão nas opções digitais de Copom da B3: último preço negociado de cada opção nos últimos
    10 pregões. Quando os preços somam pelo menos SOMA_MIN_COPOM, a reunião é ajustada para 100%. Abaixo disso falta preço
    de alguma decisão: ajustar inventaria chance (uma opção só, a 69, viraria 100%), então vale o preço como está."""
    c = ler_b3("opcoes_copom.csv")
    if c.empty:
        return {"colunas": [], "linhas": []}
    c["preco"] = c.media.fillna(c.ultimo)
    datas = sorted(c.data.unique())
    pos = {d: i for i, d in enumerate(datas)}
    c["i"] = c.data.map(pos)
    neg = c.dropna(subset=["preco"])
    # reuniões já decididas saem do quadro a partir do dia seguinte à decisão (as opções do mês ainda aparecem
    # na janela de 10 pregões depois do vencimento)
    dec = ler("copom.csv")
    decididas = sorted(dec.data.dropna().astype(str)) if not dec.empty and "data" in dec else []
    linhas = []
    for d in datas[-260:]:
        i = pos[d]
        passadas = {x[:7] for x in decididas if x < d}
        janela = neg[(neg.i <= i) & (neg.i > i - 10) & (neg.reuniao_mes >= d[:7]) & ~neg.reuniao_mes.isin(passadas)]
        if janela.empty:
            continue
        ult = janela.sort_values("i").groupby(["reuniao_mes", "variacao_bps"]).tail(1)
        for reun, g in ult.groupby("reuniao_mes"):
            tot = g.preco.sum()
            if tot <= 0:
                continue
            tot = tot if tot >= SOMA_MIN_COPOM else 100
            for r in g.itertuples():
                linhas.append({"data": d, "reuniao_mes": reun, "variacao_bps": r.variacao_bps, "prob": r.preco / tot * 100,
                               "preco": r.preco, "data_preco": datas[r.i]})
    df = pd.DataFrame(linhas)
    return tab(df, ["data", "reuniao_mes", "variacao_bps", "prob", "preco", "data_preco"]) if len(df) else {"colunas": [], "linhas": []}


def ler_b3(nome: str) -> pd.DataFrame:
    caminho = DADOS / "b3" / nome
    return pd.read_csv(caminho, dtype={"data": str}) if caminho.exists() else pd.DataFrame()


def extras(s: pd.DataFrame) -> dict:
    """Séries derivadas para os blocos de risco, atividade, setor externo e EUA."""
    out = {}
    def put(k, nome, ser):
        ser = ser.dropna()
        out[k] = {"n": nome, "d": list(ser.index), "v": [limpo(v) for v in ser.values]}
    # fluxo cambial: soma mensal e em 12 meses (US$ bilhões)
    for cod, nome in [(13961, "Fluxo cambial total"), (13967, "Fluxo cambial comercial"), (13970, "Fluxo cambial financeiro")]:
        x = serie(s, cod)
        if x.empty:
            continue
        x.index = pd.to_datetime(x.index)
        mens = x.resample("MS").sum() / 1000
        aberto = np.busday_count(x.index[-1].date(), (x.index[-1] + pd.offsets.MonthBegin()).date()) > 2  # mês em andamento
        mens.index = mens.index.strftime("%Y-%m-%d")
        put(f"fluxo_{cod}_mes", f"{nome} – no mês (US$ bi)", mens)
        put(f"fluxo_{cod}_12m", f"{nome} – 12 meses (US$ bi)", (mens.iloc[:-1] if aberto else mens).rolling(12).sum())
    for cod, nome in [(22701, "Transações correntes"), (22707, "Balança comercial")]:
        x = serie(s, cod)
        if len(x):
            put(f"bp_{cod}_12m", f"{nome} – 12 meses (US$ bi)", x.rolling(12).sum() / 1000)
    cg = serie(s, 28763)
    if len(cg):
        saldo = cg.diff() / 1000
        put("caged_mes", "Emprego formal – saldo no mês (mil vagas)", saldo)
        put("caged_12m", "Emprego formal – saldo em 12 meses (mil vagas)", saldo.rolling(12).sum())
    rr = serie(s, 24382)
    if len(rr):
        put("renda_real_12m", "Rendimento médio real – variação em 12 meses (%)", (rr / rr.shift(12) - 1) * 100)
    # atividade IBGE
    at = ler("atividade_ibge.csv")
    for nome, g in at.groupby("pesquisa") if len(at) else []:
        x = pd.Series(g.indice_sa.values, index=g.data.values).sort_index()
        put(f"ibge_{nome[-4:-1]}_12m", f"{nome} – média de 12 meses sobre 12 meses anteriores (%)", (x.rolling(12).sum() / x.shift(12).rolling(12).sum() - 1) * 100)
        put(f"ibge_{nome[-4:-1]}_mm", f"{nome} – variação no mês, com ajuste (%)", (x / x.shift(1) - 1) * 100)
    # EUA
    e = ler("externo_fred.csv")
    def fred(c):
        g = e[e.codigo == c].sort_values("data") if len(e) else pd.DataFrame()
        return pd.Series(g.valor.values, index=g.data.values) if len(g) else pd.Series(dtype=float)
    for c, nome in [("CPIAUCSL", "CPI EUA – 12 meses (%)"), ("CPILFESL", "Núcleo do CPI EUA – 12 meses (%)"),
                    ("PCEPI", "PCE EUA – 12 meses (%)"), ("PCEPILFE", "Núcleo do PCE EUA – 12 meses (%)")]:
        x = fred(c)
        if len(x):
            put(f"us_{c}_12m", nome, var_meses(x))
    pe = fred("PAYEMS")
    if len(pe):
        put("us_payroll", "Payroll – vagas criadas no mês (mil)", pe.diff())
    cl = fred("ICSA")
    if len(cl):
        put("us_claims_4s", "Pedidos de seguro-desemprego – média de 4 semanas (mil)", cl.rolling(4).mean() / 1000)
    wa = fred("WALCL")
    if len(wa):
        put("us_balanco_fed", "Balanço do Fed (US$ trilhões)", wa / 1e6)
    acm = ler("premio_prazo_acm.csv")
    if len(acm):
        acm = semanal_antes(acm.sort_values("data"))
        put("acm_premio", "Prêmio de prazo do Treasury 10 anos – ACM (p.p.)", pd.Series(acm.premio_10a.values, index=acm.data.values))
        put("acm_esperado", "Juro médio esperado em 10 anos – ACM (%)", pd.Series(acm.juro_esperado_10a.values, index=acm.data.values))
    return out


def termometros(s: pd.DataFrame, curva: dict) -> dict:
    """Termômetros de recessão (EUA e Brasil): sinais de alerta mês a mês e quantos estão acesos.

    Cada sinal é avaliado no fim de cada mês com o dado disponível até ali (sem revisão retroativa do critério).
    """
    e = ler("externo_fred.csv")

    def fred(c):
        g = e[e.codigo == c].sort_values("data") if len(e) else pd.DataFrame()
        x = pd.Series(g.valor.values.astype(float), index=pd.to_datetime(g.data.values)) if len(g) else pd.Series(dtype=float)
        return x[~x.index.duplicated(keep="last")]

    def mensal(x, como="mean"):
        if x.empty:
            return x
        x = x.copy()
        x.index = pd.to_datetime(x.index)
        return getattr(x.resample("MS"), como)()

    def sgs_m(cod):
        return mensal(serie(s, cod).astype(float), "last")

    def bloco(sinais):
        itens, df = [], {}
        for chave, nome, ser, teste, limite, fmt, explic in sinais:
            ser = ser.dropna()
            if ser.empty:
                continue
            alerta = teste(ser)
            df[chave] = alerta.astype(float).where(ser.notna())
            itens.append({"id": chave, "nome": nome, "limite": limite, "explica": explic,
                          "data": ser.index[-1].strftime("%Y-%m-%d"), "valor": limpo(ser.iloc[-1]), "fmt": fmt,
                          "alerta": bool(alerta.iloc[-1]),
                          "hist": {"d": [x.strftime("%Y-%m-%d") for x in ser.index[-120:]], "v": [limpo(v) for v in ser.values[-120:]]}})
        if not df:
            return {}
        m = pd.DataFrame(df).sort_index().ffill(limit=3)
        m = m[m.index >= "2000-01-01"]
        tot = m.sum(axis=1, min_count=1)
        return {"itens": itens, "n_sinais": len(itens),
                "hist": {"d": [x.strftime("%Y-%m-%d") for x in m.index], "v": [limpo(v) for v in tot.values]}}

    def cli_oecd(pais):
        c = DADOS / "macro" / "oecd_cli.csv"
        if not c.exists():
            return pd.Series(dtype=float)
        x = pd.read_csv(c)
        x = x[x.pais == pais]
        return pd.Series(x.cli.values.astype(float), index=pd.to_datetime(x.mes.values))

    def teste_cli(x):
        return (x < 100) & (x < x.shift(3))

    claims = mensal(fred("ICSA").rolling(4).mean())
    payroll = mensal(fred("PAYEMS"), "last").diff().rolling(3).mean()
    eua = bloco([
        ("curva", "Curva de juros invertida (Treasury 10 anos − 2 anos)", mensal(fred("T10Y2Y")), lambda x: x < 0,
         "alerta abaixo de 0", "pp", "Juro de 10 anos abaixo do de 2 anos: o mercado espera cortes de juros à frente. Antecedeu as últimas recessões, com defasagem de 6 a 24 meses."),
        ("sahm", "Regra de Sahm (desemprego)", mensal(fred("SAHMREALTIME"), "last"), lambda x: x >= 0.5,
         "alerta a partir de 0,5 p.p.", "pp", "Média de 3 meses do desemprego 0,5 p.p. acima do menor nível dos 12 meses anteriores. Historicamente, quando acende, a recessão já começou."),
        ("claims", "Pedidos de seguro-desemprego", (claims / claims.shift(12) - 1) * 100, lambda x: x > 15,
         "alerta acima de +15% em 12 meses", "pct", "Média de 4 semanas contra um ano antes. Sobe rápido quando as empresas começam a demitir."),
        ("payroll", "Criação de vagas (payroll)", payroll, lambda x: x < 50,
         "alerta abaixo de 50 mil por mês", "mil", "Média de 3 meses das vagas criadas. Abaixo de 50 mil o emprego deixa de acompanhar a população."),
        ("hy", "Spread de crédito high yield", mensal(fred("BAMLH0A0HYM2")), lambda x: x > 6,
         "alerta acima de 6 p.p.", "pp", "Prêmio pago por empresas de pior crédito. Abre quando o mercado teme calotes."),
        ("vix", "VIX (medo na bolsa)", mensal(fred("VIXCLS")), lambda x: x > 30,
         "alerta acima de 30", "num", "Volatilidade esperada do S&P 500. Acima de 30 indica estresse."),
        ("prob", "Probabilidade de recessão (modelo do Fed de St. Louis)", mensal(fred("RECPROUSM156N"), "last"), lambda x: x > 30,
         "alerta acima de 30%", "pct", "Modelo de Chauvet e Piger com emprego, renda, produção e vendas. Sai com cerca de 2 meses de atraso."),
        ("cli", "Indicador antecedente da OCDE", cli_oecd("EUA"), teste_cli,
         "alerta abaixo de 100 e caindo em 3 meses", "num", "Indicador composto que a OCDE monta para antecipar viradas da atividade em 6 a 9 meses. 100 = tendência de longo prazo."),
    ])
    # Brasil
    ibc = sgs_m(24364)
    des = sgs_m(24369)
    cg = sgs_m(28763).diff()
    cg12 = cg.rolling(12).sum() / 1000
    inad = sgs_m(21082)
    cr = sgs_m(20539)
    ipca12 = sgs_m(13522)
    cred_real = ((1 + (cr / cr.shift(12) - 1)) / (1 + ipca12 / 100) - 1) * 100
    cdi12 = sgs_m(4391).rolling(12).apply(lambda v: (np.prod(1 + v / 100) - 1) * 100, raw=True)
    jr = ((1 + cdi12 / 100) / (1 + ipca12 / 100) - 1) * 100
    inclin = pd.Series(dtype=float)
    if curva.get("linhas"):
        c = pd.DataFrame(curva["linhas"], columns=curva["colunas"]).dropna(subset=["di1", "di5"])
        inclin = mensal(pd.Series((c.di5 - c.di1).values * 1.0, index=c.data.values))
    brasil = bloco([
        ("curva", "Curva DI invertida (5 anos − 1 ano)", inclin, lambda x: x < 0,
         "alerta abaixo de 0", "pp", "Juro de 1 ano acima do de 5 anos: Selic apertada que o mercado espera cortar. Costuma vir antes de desaceleração."),
        ("ibc", "IBC-Br em queda", (ibc.rolling(3).mean() / ibc.shift(3).rolling(3).mean() - 1) * 100, lambda x: x < 0,
         "alerta abaixo de 0%", "pct", "Média de 3 meses do IBC-Br (prévia do PIB do BC, com ajuste sazonal) contra os 3 meses anteriores."),
        ("desemprego", "Desemprego subindo", des - des.shift(12), lambda x: x >= 0.5,
         "alerta a partir de +0,5 p.p. em 12 meses", "pp", "Desocupação da PNAD contra o mesmo trimestre do ano anterior. A série sobe todo começo de ano, e comparar com o mesmo trimestre evita confundir essa alta normal com piora do emprego."),
        ("caged", "Emprego formal perdendo força (Caged)", cg12, lambda x: x < 0.5 * x.shift(12),
         "alerta se o saldo de 12 meses cair à metade do de um ano antes", "mil", "Saldo de vagas formais em 12 meses, em milhares."),
        ("inad", "Inadimplência subindo", inad - inad.shift(12), lambda x: x >= 0.5,
         "alerta a partir de +0,5 p.p. em 12 meses", "pp", "Variação em 12 meses da inadimplência do crédito total."),
        ("credito", "Crédito encolhendo em termos reais", cred_real, lambda x: x < 0,
         "alerta abaixo de 0%", "pct", "Saldo de crédito em 12 meses descontado o IPCA."),
        ("juro", "Juro real muito alto", jr, lambda x: x > 7,
         "alerta acima de 7%", "pct", "CDI de 12 meses descontado o IPCA de 12 meses. Juro real alto por muito tempo esfria crédito e investimento."),
        ("cli", "Indicador antecedente da OCDE", cli_oecd("Brasil"), teste_cli,
         "alerta abaixo de 100 e caindo em 3 meses", "num", "Indicador composto que a OCDE monta para antecipar viradas da atividade em 6 a 9 meses. 100 = tendência de longo prazo."),
    ])
    return {"eua": eua, "brasil": brasil}


def calendario_tab(copom: pd.DataFrame) -> dict:
    cal = ler("calendario.csv")
    linhas = cal.to_dict("records") if len(cal) else []
    hoje = date.today().isoformat()
    conhecidas = reunioes(copom) if len(copom) else {}
    ano = date.today().year
    for a in (ano, ano + 1):
        for k in range(1, 9):
            d, est = data_reuniao(conhecidas, k, a)
            if d and d >= hoje and not (len(copom) and d in set(copom.data)):  # as já realizadas entram pelo copom.csv no calendário da semana
                linhas.append({"data": d, "evento": f"Decisão do Copom ({k}ª reunião de {a}){' – data estimada' if est else ''}", "pais": "Brasil", "fonte": "Banco Central"})
    df = pd.DataFrame(linhas)
    if df.empty:
        return {"colunas": [], "linhas": []}
    df = df.sort_values("data").drop_duplicates(["data", "evento"])
    return tab(df[df.data <= (date.today() + timedelta(days=150)).isoformat()], ["data", "evento", "pais", "fonte"])


def duration_ntnb(d: str, venc: str, taxa: float) -> float:
    """Duration de Macaulay (anos, base 252) de uma NTN-B: cupom de 6% a.a. pago a cada 6 meses e principal no vencimento."""
    v = pd.Timestamp(venc)
    datas = [v]
    while True:
        prox = datas[-1] - pd.DateOffset(months=6)
        if prox.strftime("%Y-%m-%d") <= d:
            break
        datas.append(prox)
    datas = sorted(datas)
    t = du(d, [x.strftime("%Y-%m-%d") for x in datas]) / 252
    cf = np.full(len(datas), 1.06 ** 0.5 - 1)
    cf[-1] += 1
    pv = cf / (1 + taxa / 100) ** t
    return float((t * pv).sum() / pv.sum())


def implicita_ntnb_di() -> tuple[dict, dict]:
    """Inflação implícita por vencimento: DI1 do mesmo prazo (taxas de ajuste da B3, flat-forward) contra a taxa
    indicativa da NTN-B (ANBIMA). Série em prazos fixos de 2, 5 e 10 anos desde 2015 e quadro por vencimento."""
    t = pd.read_csv(DADOS / "anbima" / "titulos_publicos.csv", dtype={"data": str},
                    usecols=["data", "titulo", "vencimento", "tx_indicativa", "pu", "duration_anos"])
    t = t[(t.titulo == "NTN-B") & (t.data >= "2015-01-01")].dropna(subset=["tx_indicativa"])
    a = pd.read_csv(DADOS / "b3" / "ajustes.csv", usecols=["data", "contrato", "vencimento", "taxa_ajuste"], dtype={"data": str})
    a = a[a.contrato.str.startswith("DI1")].dropna(subset=["taxa_ajuste"])
    di = {d: g for d, g in a.groupby("data")}
    serie_l, quadro = [], []
    datas = sorted(set(t.data) & set(di))
    ult = datas[-1] if datas else None
    for d in datas:
        g = di[d].assign(du=lambda x: du(d, x.vencimento.values)).query("du > 0").sort_values("du")
        if len(g) < 4:
            continue
        x = t[t.data == d].copy()
        x["du"] = du(d, x.vencimento.values)
        todos = x[x.du >= 126].copy()
        x = todos[todos.du <= g.du.max()].copy()
        if x.empty:
            continue
        lf = _curva_acum(g.du.values.astype(float), g.taxa_ajuste.values.astype(float), x.du.values.astype(float))
        x["di"] = (np.exp(lf * 252 / x.du.values) - 1) * 100
        x["implicita"] = ((1 + x.di / 100) / (1 + x.tx_indicativa / 100) - 1) * 100
        o = {"data": d}
        tt = todos.sort_values("du")
        for anos in (2, 5, 10):
            alvo = anos * 252
            # juro real: todas as NTN-B (não só as que vencem dentro da curva DI); implícita: DI no mesmo prazo
            if tt.du.min() <= alvo <= tt.du.max():
                real = float(np.interp(alvo, tt.du.values, tt.tx_indicativa.values))
                o[f"real{anos}"] = real
                if alvo <= g.du.max():
                    lfa = _curva_acum(g.du.values.astype(float), g.taxa_ajuste.values.astype(float), np.array([float(alvo)]))
                    di_a = (math.exp(lfa[0] * 252 / alvo) - 1) * 100
                    o[f"be{anos}"] = ((1 + di_a / 100) / (1 + real / 100) - 1) * 100
        serie_l.append(o)
        if d == ult:
            todos = todos.merge(x[["vencimento", "di", "implicita"]], on="vencimento", how="left")
            for r in todos.itertuples():
                dur = duration_ntnb(d, r.vencimento, r.tx_indicativa)
                dv01 = r.pu * dur / (1 + r.tx_indicativa / 100) * 0.0001 if pd.notna(dur) else np.nan
                quadro.append({"data": d, "vencimento": r.vencimento, "taxa_ntnb": r.tx_indicativa, "di": r.di, "implicita": r.implicita,
                               "pu": r.pu, "duration": dur, "dv01": dv01})
    sl = pd.DataFrame(serie_l)
    cols = ["data", "be2", "be5", "be10", "real2", "real5", "real10"]
    for c in cols:
        if c not in sl:
            sl[c] = np.nan
    return (tab(sl, cols) if len(sl) else {"colunas": [], "linhas": []},
            tab(pd.DataFrame(quadro), ["data", "vencimento", "taxa_ntnb", "di", "implicita", "pu", "duration", "dv01"]) if quadro else {"colunas": [], "linhas": []})


def fluxo_fundos() -> dict:
    f = ler("cvm_fluxo_fundos.csv")
    if f.empty:
        return {"colunas": [], "linhas": []}
    f["mes"] = f.data.str[:7] + "-01"
    m = f.groupby(["mes", "grupo"]).agg(liquida=("liquida", "sum"), dias=("data", "nunique")).reset_index()
    # patrimônio só de dia completo: nos mais recentes faltam fundos grandes, e a soma caía 5% em dois dias (18/12/2026)
    n = f.groupby("data").fundos.sum()
    cheios = n.index[n >= 0.985 * n.rolling(30, min_periods=1).median()]
    pl = f[f.data.isin(cheios)].sort_values("data").groupby(["mes", "grupo"]).pl.last().reset_index()
    m = m.merge(pl, on=["mes", "grupo"], how="left")
    m["liquida"] = (m.liquida / 1000).round(2)  # R$ bilhões
    m["pl"] = (m.pl / 1e6).round(3)  # R$ trilhões
    return tab(m.sort_values(["grupo", "mes"]), ["mes", "grupo", "liquida", "pl", "dias"])


def global_painel(s: pd.DataFrame) -> dict:
    import global_dados
    try:
        return global_dados.painel(serie(s, 1), serie(s, 4389))
    except Exception as e:  # o cenário global não derruba o resto da aba
        print(f"  ERRO painel global: {e}")
        return {}


def montar() -> dict:
    s = ler("bcb_sgs.csv")
    if s.empty:
        return {}
    s = s.astype({"codigo": int})
    focus_a = ler("focus_anuais.csv")
    hoje = s.data.max()
    # séries mensais derivadas (acumulado em 12 meses)
    derivadas = {}
    for cod, nome in [(7478, "IPCA-15 12 meses (%)"), (188, "INPC 12 meses (%)"), (189, "IGP-M 12 meses (%)"),
                      (10844, "IPCA serviços 12 meses (%)"), (11428, "IPCA livres 12 meses (%)"), (4449, "IPCA monitorados 12 meses (%)"),
                      (4447, "IPCA comercializáveis 12 meses (%)"), (4448, "IPCA não comercializáveis 12 meses (%)"),
                      (27863, "IPCA industriais 12 meses (%)"), (27864, "IPCA alimentação no domicílio 12 meses (%)"),
                      (10841, "IPCA bens não duráveis 12 meses (%)"), (10842, "IPCA bens semiduráveis 12 meses (%)"), (10843, "IPCA bens duráveis 12 meses (%)"),
                      *[(n, None) for n in NUCLEOS], (24364, "IBC-Br var. 12 meses (%)")]:
        x = serie(s, cod)
        if x.empty:
            continue
        a = acum12(x) if cod != 24364 else (x.rolling(12).sum() / x.shift(12).rolling(12).sum() - 1) * 100
        a = a.dropna()
        derivadas[f"{cod}_12m"] = {"n": nome or (s[s.codigo == cod].serie.iloc[0] + " – 12 meses"), "d": list(a.index), "v": [limpo(v) for v in a.values]}
    nuc = pd.concat([serie(s, n).pipe(acum12) for n in [11427, 27839, 4466, 16122]], axis=1).dropna().mean(axis=1)
    derivadas["nucleos_media_12m"] = {"n": "Média dos núcleos EX0, EX3, MS e DP – 12 meses", "d": list(nuc.index), "v": [limpo(v) for v in nuc.values]}
    # juro real ex-post: CDI acumulado em 12 meses deflacionado pelo IPCA realizado em 12 meses
    cdi12 = acum12(serie(s, 4391)).dropna()
    ipc12 = serie(s, 13522)
    jx = ((1 + cdi12 / 100) / (1 + ipc12.reindex(cdi12.index) / 100) - 1) * 100
    jx = jx.dropna()
    derivadas["juro_real_expost"] = {"n": "Juro real ex-post (CDI 12 meses ÷ IPCA 12 meses)", "d": list(jx.index), "v": [limpo(v) for v in jx.values]}
    # crédito: variação do saldo em 12 meses
    cr = serie(s, 20539)
    if len(cr):
        v = ((cr / cr.shift(12) - 1) * 100).dropna()
        derivadas["credito_12m"] = {"n": "Saldo de crédito – variação em 12 meses (%)", "d": list(v.index), "v": [limpo(x) for x in v.values]}
    # credibilidade: Focus IPCA para o ano seguinte e para 2 anos à frente, semana a semana
    if len(focus_a):
        ip = focus_a[focus_a.indicador == "IPCA"].drop_duplicates(["data", "ano"], keep="last").copy()
        ip["k"] = ip.ano.astype(int) - ip.data.str[:4].astype(int)
        ip["sem"] = pd.to_datetime(ip.data).dt.to_period("W-FRI")
        for k, nome in [(1, "Focus IPCA – ano seguinte"), (2, "Focus IPCA – 2 anos à frente")]:
            g = ip[ip.k == k].sort_values("data")
            g = g[g.data == g.groupby("sem").data.transform("max")]
            derivadas[f"focus_ipca_a{k}"] = {"n": nome, "d": g.data.tolist(), "v": [limpo(x) for x in g.mediana]}
    pib = ler("pib_ibge.csv")
    copom, focus_reun = copom_tabelas(s)
    cam, sel_anos = selic_implicita(focus_a)
    i12, ianos = inflacao_implicita(s, focus_a)
    be_serie, be_quadro = implicita_ntnb_di()
    return {
        "sgs": {**series_sgs(s), **derivadas},
        "externo": externo_series(),
        "global": global_painel(s),
        "focus_mensal": focus_mensal_tab(),
        "meta_inflacao": [[a, c, b] for a, (c, b) in META_INFLACAO.items()],
        "focus": focus_tabelas(hoje),
        "focus_reunioes": focus_reun,
        "copom": copom,
        "pib": tab(pib, ["data", "rotulo", "pib_4tri"]) if len(pib) else {"colunas": [], "linhas": []},
        "leiloes_ntnb": leiloes_ntnb(),
        "selic_caminho": cam,
        "selic_anos": sel_anos,
        "infl_12m": i12,
        "infl_anos": ianos,
        "implicita_di": be_serie,
        "implicita_quadro": be_quadro,
        "juro_real": juro_real(s),
        "meta_atuarial": meta_atuarial(s),
        "diferencial_real": diferencial_real(),
        "taylor": regra_taylor(s),
        "curva_di": (cdi_c := curva_di_constante()),
        "termometros": termometros(s, cdi_c),
        "condicoes_br": condicoes_financeiras(s, cdi_c, be_serie),
        "fluxo_fundos": fluxo_fundos(),
        "surpresas": surpresas(s),
        "projecoes_anbima": (tab(ler("projecoes_anbima.csv"), ["indicador", "mes", "projecao", "data_coleta_anbima", "data_validade"])
                             if (PASTA_M := DADOS / "macro" / "projecoes_anbima.csv").exists() else {"colunas": [], "linhas": []}),
        "copom_prob": copom_probabilidades(),
        "extras": extras(s),
        "calendario": calendario_tab(ler("copom.csv")),
        "referencias": json.loads(REFERENCIAS.read_text(encoding="utf-8")) if REFERENCIAS.exists() else {},
    }


if __name__ == "__main__":
    m = montar()
    txt = json.dumps(m, ensure_ascii=False, separators=(",", ":"))
    print(f"bloco macro: {len(txt) / 1e6:.2f} MB")
    for k, v in m.items():
        print(f"  {k}: {len(json.dumps(v, ensure_ascii=False)) / 1e3:.0f} KB")
