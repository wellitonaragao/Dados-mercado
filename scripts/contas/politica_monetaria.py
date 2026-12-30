"""Política monetária brasileira (etapa 04): cálculos da aba "Política monetária" da página Brasil.

Lê só arquivos já coletados (bcb_sgs.csv, monetario_sgs.csv, Focus, copom.csv, copom_textos.json, ajustes da B3)
e devolve um dicionário pronto para o navegador desenhar. Regras e textos em config/politica_monetaria.json.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import difflib
import json
import re

import numpy as np
import pandas as pd

from comum import avisar, var_meses  # noqa: E402
import renda_fixa as rf  # noqa: E402
from macro_painel import META_INFLACAO  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "dados"
CONF = RAIZ / "config" / "politica_monetaria.json"
r6 = rf.r6


# ------------------------------------------------------------------ leitura
def serie(pasta: Path, cod: int) -> pd.Series:
    for nome in ("bcb_sgs.csv", "monetario_sgs.csv"):
        arq = pasta / "macro" / nome
        if arq.exists():
            d = pd.read_csv(arq, dtype={"data": str}, usecols=["codigo", "data", "valor"])
            x = d[d.codigo == cod].dropna(subset=["valor"]).sort_values("data")
            if len(x):
                return pd.Series(x.valor.values.astype(float), index=x.data.values)
    return pd.Series(dtype=float)


def semanal(s: pd.Series, desde="2000-01-01") -> list[list]:
    """Último valor de cada semana (sexta) para gráficos longos de séries diárias."""
    s = s[s.index >= desde]
    if s.empty:
        return []
    idx = pd.to_datetime(s.index)
    g = s.groupby(idx.to_period("W-FRI")).last()
    datas = s.groupby(idx.to_period("W-FRI")).apply(lambda x: x.index[-1])
    return [[d, r6(v, 4)] for d, v in zip(datas.values, g.values)]


def mensal(s: pd.Series, desde="2000-01-01", n=4) -> list[list]:
    s = s[s.index >= desde]
    return [[d, r6(v, n)] for d, v in s.items()]


def var12(s: pd.Series) -> pd.Series:
    """Variação em 12 meses (%) de uma série mensal; mês sem o ano anterior fica de fora (nunca zero)."""
    v = var_meses(s)
    v.index = pd.to_datetime(v.index).strftime("%Y-%m-%d")
    return v


def meta_ano(ano: int):
    m = META_INFLACAO.get(int(ano))
    return (m[0], m[1]) if m else (None, None)


# ------------------------------------------------------------------ indicadores
def indicadores(pasta: Path) -> dict:
    """Selic meta, efetiva e CDI, a diferença entre efetiva e meta (bps) e os últimos valores de liquidez e crédito."""
    meta_, efet, cdi = serie(pasta, 432), serie(pasta, 1178), serie(pasta, 4389)
    out = {"selic_meta": semanal(meta_), "selic_efetiva": semanal(efet), "cdi": semanal(cdi)}
    if len(efet) and len(meta_):
        m = meta_.reindex(efet.index).ffill()
        dif = (efet - m) * 100
        out["efetiva_menos_meta"] = semanal(dif.dropna(), "2010-01-01")
    ult = {}
    for nome, s in [("selic_meta", meta_), ("selic_efetiva", efet), ("cdi", cdi)]:
        if len(s):
            ult[nome] = {"data": s.index[-1], "valor": r6(s.iloc[-1], 3)}
    out["ultimos"] = ult
    # liquidez: base monetária, compulsórios e compromissadas (R$ mil -> R$ bilhões)
    liq = {}
    for cod, nome in [(1788, "base"), (17633, "compulsorios"), (1839, "compromissadas")]:
        s = serie(pasta, cod)
        if len(s):
            liq[nome] = {"nivel": mensal(s / 1e6, "2005-01-01", 2), "var12": mensal(var12(s), "2006-01-01", 2)}
    out["liquidez"] = liq
    # crédito
    cred = {}
    est = serie(pasta, 20539)
    if len(est):
        cred["estoque"] = mensal(est / 1e3, "2005-01-01", 1)   # R$ milhões -> R$ bilhões
        cred["estoque_var12"] = mensal(var12(est), "2006-01-01", 2)
    con = serie(pasta, 20631)
    if len(con):
        c12 = con.rolling(12).sum().dropna()
        cred["concessoes_12m"] = mensal(c12 / 1e3, "2012-01-01", 1)
        cred["concessoes_var12"] = mensal(var12(con.rolling(12).sum().dropna()), "2013-01-01", 2)
    for cod, nome in [(20714, "taxa"), (20783, "spread"), (21082, "inadimplencia"), (21083, "inadimplencia_pj"), (21084, "inadimplencia_pf")]:
        s = serie(pasta, cod)
        if len(s):
            cred[nome] = mensal(s, "2011-01-01", 2)
    if len(meta_):
        mm = meta_.copy()
        mm.index = pd.to_datetime(mm.index)
        sm = mm.resample("MS").mean()
        cred["selic_media_mes"] = [[d.strftime("%Y-%m-%d"), r6(v, 3)] for d, v in sm[sm.index >= "2011-01-01"].items()]
    out["credito"] = cred
    return out


# ------------------------------------------------------------------ juro real e neutro
def juro_real(pasta: Path) -> dict:
    """Juro real ex-ante ((1 + Selic) / (1 + Focus 12 meses) − 1) contra o neutro que o Focus espera no longo prazo."""
    meta_ = serie(pasta, 432)
    f12 = pd.read_csv(pasta / "macro" / "focus_inflacao_12m.csv", dtype={"data": str}) if (pasta / "macro" / "focus_inflacao_12m.csv").exists() else pd.DataFrame()
    if f12.empty or meta_.empty:
        return {}
    f = f12[f12.indicador == "IPCA"].drop_duplicates("data", keep="last").sort_values("data")
    fs = pd.Series(f.mediana.values.astype(float), index=f.data.values)
    m = meta_.reindex(sorted(set(meta_.index) | set(fs.index))).ffill().reindex(fs.index)
    exante = (((1 + m / 100) / (1 + fs / 100)) - 1) * 100
    # medida de mercado do neutro: Selic real esperada pelo Focus no último ano projetado
    fe = pd.read_csv(pasta / "macro" / "focus_anuais.csv", dtype={"data": str, "ano": str})
    fe = fe[fe.indicador.isin(["Selic", "IPCA"])]
    fe["ano"] = fe.ano.astype(int)
    fe["h"] = fe.ano - fe.data.str[:4].astype(int)
    longo = fe[fe.h == 3].pivot_table(index="data", columns="indicador", values="mediana", aggfunc="last").dropna()
    neutro_focus = (((1 + longo.Selic / 100) / (1 + longo.IPCA / 100)) - 1) * 100
    refs = []
    jn = RAIZ / "config" / "juro_neutro.json"
    if jn.exists():
        refs = json.loads(jn.read_text(encoding="utf-8")).get("referencias", [])
    return {"exante": semanal(exante.dropna(), "2002-01-01"), "neutro_focus": semanal(neutro_focus, "2015-01-01"),
            "referencias": refs, "ultimo_exante": r6(exante.dropna().iloc[-1], 3) if len(exante.dropna()) else None,
            "ultimo_neutro_focus": r6(neutro_focus.iloc[-1], 3) if len(neutro_focus) else None,
            "data": exante.dropna().index[-1] if len(exante.dropna()) else None}


# ------------------------------------------------------------------ monitor de expectativas
def expectativas(pasta: Path, conf: dict, rfdados: dict | None = None) -> dict:
    """Monitor do Focus: estatísticas por ano, revisão em 1, 4 e 13 semanas, dispersão, distância da meta e Selic por reunião contra a curva."""
    arq = pasta / "macro" / "focus_estatisticas.csv"
    if not arq.exists():
        return {}
    f = pd.read_csv(arq, dtype={"data": str, "ano": str})
    f["ano"] = f.ano.astype(int)
    d = f.data.max()
    a0 = int(d[:4])
    anos = [a0 + k for k in range(conf["regras"]["anos_focus"])]
    datas = sorted(f.data.unique())
    def data_ha(semanas):
        alvo = (pd.Timestamp(d) - pd.DateOffset(weeks=semanas)).strftime("%Y-%m-%d")
        x = [z for z in datas if z <= alvo]
        return x[-1] if x else None
    refs = {w: data_ha(w) for w in conf["regras"]["revisoes_semanas"]}
    tabela = []
    hist = {}
    for ind in ["IPCA", "Selic", "PIB Total", "Câmbio"]:
        fi = f[f.indicador == ind]
        for ano in anos:
            x = fi[fi.ano == ano].sort_values("data")
            if x.empty:
                continue
            u = x.iloc[-1]
            if u.data != d:
                continue
            lin = {"indicador": ind, "ano": ano, "data": u.data, "mediana": r6(u.mediana, 4), "media": r6(u.media, 4),
                   "desvio": r6(u.desvio, 4), "minimo": r6(u.minimo, 4), "maximo": r6(u.maximo, 4),
                   "respondentes": None if pd.isna(u.respondentes) else int(u.respondentes)}
            for w, dr in refs.items():
                y = x[x.data <= dr] if dr else x.iloc[0:0]
                lin[f"rev_{w}s"] = r6(u.mediana - y.mediana.iloc[-1], 4) if len(y) else None
            if ind == "IPCA":
                m, tol = meta_ano(ano)
                lin["meta"], lin["tolerancia"] = m, tol
                lin["desvio_meta"] = r6(u.mediana - m, 3) if m is not None else None
            tabela.append(lin)
            # histórico semanal da mediana, mínimo e máximo, para o ano
            xs = x.copy()
            xs["sem"] = pd.to_datetime(xs.data).dt.to_period("W-FRI")
            xs = xs.groupby("sem").last()
            hist[f"{ind}|{ano}"] = [[r.data, r6(r.mediana, 4), r6(r.media, 4), r6(r.minimo, 4), r6(r.maximo, 4), r6(r.desvio, 4),
                                     None if pd.isna(r.respondentes) else int(r.respondentes)] for r in xs.itertuples()]
    # desancoragem: IPCA esperado para o ano seguinte e dois anos à frente, contra a meta de cada ano, ao longo do tempo
    ip = f[f.indicador == "IPCA"].copy()
    ip["h"] = ip.ano - ip.data.str[:4].astype(int)
    desanc = {}
    for h in (1, 2):
        x = ip[ip.h == h].sort_values("data").copy()
        x["sem"] = pd.to_datetime(x.data).dt.to_period("W-FRI")
        x = x.groupby("sem").last()
        desanc[str(h)] = [[r.data, int(r.ano), r6(r.mediana, 3), meta_ano(r.ano)[0], r6(r.mediana - meta_ano(r.ano)[0], 3) if meta_ano(r.ano)[0] is not None else None]
                          for r in x.itertuples()]
    # horizonte móvel: IPCA 12 meses à frente (série própria do Focus)
    f12 = pd.read_csv(pasta / "macro" / "focus_inflacao_12m.csv", dtype={"data": str})
    f12 = f12[f12.indicador == "IPCA"].drop_duplicates("data", keep="last").sort_values("data")
    movel = semanal(pd.Series(f12.mediana.values.astype(float), index=f12.data.values), "2015-01-01")
    # Focus por reunião do Copom, com estatísticas
    reun = []
    fsel = pasta / "macro" / "focus_selic_estatisticas.csv"
    if fsel.exists():
        s = pd.read_csv(fsel, dtype={"data": str})
        s = s[s.data == s.data.max()]
        implic = {x["reuniao"]: x for x in (rfdados or {}).get("selic", {}).get("reunioes", [])}
        for r in s.itertuples():
            imp = implic.get(r.reuniao, {})
            reun.append({"reuniao": r.reuniao, "mediana": r6(r.mediana, 3), "media": r6(r.media, 3), "desvio": r6(r.desvio, 3),
                         "minimo": r6(r.minimo, 3), "maximo": r6(r.maximo, 3),
                         "respondentes": None if pd.isna(r.respondentes) else int(r.respondentes), "implicita": imp.get("selic"), "data_reuniao": imp.get("data")})
        def chave(x):
            m = re.match(r"R(\d)/(\d{4})", x["reuniao"])
            return (int(m.group(2)), int(m.group(1))) if m else (9999, 9)
        reun.sort(key=chave)
    # comparação com o mercado: inflação implícita (curva real) contra o Focus no mesmo prazo
    mercado = []
    for v in (rfdados or {}).get("real", {}).get("vertices", []):
        mercado.append({k: v.get(k) for k in ("anos", "implicita", "focus", "diferenca")})
    return {"data": d, "anos": anos, "tabela": tabela, "historico": hist, "revisoes_ref": refs,
            "desancoragem": desanc, "limiar_desancoragem": conf["regras"]["desancoragem_pp"], "movel_ipca12m": movel,
            "reunioes": reun, "reunioes_data": pd.read_csv(fsel, dtype={"data": str}).data.max() if fsel.exists() else None,
            "mercado_inflacao": mercado, "mercado_data": (rfdados or {}).get("real", {}).get("data"), "implicita_data": (rfdados or {}).get("selic", {}).get("data")}


# ------------------------------------------------------------------ Copom
def decisoes(pasta: Path) -> pd.DataFrame:
    """Decisões do Copom. Reuniões antigas sem a taxa no copom.csv recebem a meta da Selic em vigor logo depois
    da reunião (SGS 432, série oficial do BCB); a coluna origem diz de onde veio cada taxa."""
    c = pd.read_csv(pasta / "macro" / "copom.csv", dtype={"data": str}).sort_values("data").reset_index(drop=True)
    c["origem"] = np.where(c.selic.notna(), "copom", None)
    s = serie(pasta, 432)
    if len(s):
        idx = list(s.index)
        import bisect
        for i in c.index[c.selic.isna()]:
            d = c.at[i, "data"]
            k = bisect.bisect_right(idx, d)
            if k < len(idx) and (pd.Timestamp(idx[k]) - pd.Timestamp(d)).days <= 10:
                c.at[i, "selic"] = float(s.iloc[k])
                c.at[i, "origem"] = "sgs432"
    c = c.dropna(subset=["selic"]).reset_index(drop=True)
    c["var_bps"] = (c.selic.diff() * 100).round(0)
    return c


def ciclos(c: pd.DataFrame) -> list[dict]:
    """Ciclo = sequência de decisões na mesma direção; manutenções no meio não encerram o ciclo,
    só uma decisão na direção oposta. Começa na primeira mudança e termina na última da mesma direção."""
    out, atual = [], None
    for r in c.itertuples():
        v = r.var_bps
        if pd.isna(v) or v == 0:
            continue
        dirc = "alta" if v > 0 else "corte"
        if atual and atual["direcao"] == dirc:
            atual.update(fim=r.data, fim_reuniao=int(r.reuniao), selic_fim=float(r.selic), total_bps=atual["total_bps"] + v, decisoes=atual["decisoes"] + 1)
        else:
            if atual:
                out.append(atual)
            ant = c.selic.iloc[r.Index - 1] if r.Index > 0 else None
            atual = {"direcao": dirc, "inicio": r.data, "inicio_reuniao": int(r.reuniao), "fim": r.data, "fim_reuniao": int(r.reuniao),
                     "selic_inicio": float(ant) if ant is not None else None, "selic_fim": float(r.selic), "total_bps": float(v), "decisoes": 1}
    if atual:
        out.append(atual)
    for x in out:
        x["meses"] = round((pd.Timestamp(x["fim"]) - pd.Timestamp(x["inicio"])).days / 30.44, 1)
        x["reunioes"] = x["fim_reuniao"] - x["inicio_reuniao"] + 1
    return out


def tom(texto: str, lex: dict) -> dict:
    """Tom de um texto por contagem de palavras: (aperto − afrouxamento) ÷ (aperto + afrouxamento), de −1 a +1; None sem palavras da lista."""
    t = texto.lower()
    def conta(lista):
        achados = {}
        for p in lista:
            n = len(re.findall(r"(?<!\w)" + re.escape(p.lower()) + r"(?!\w)", t))
            if n:
                achados[p] = n
        return achados
    a, f = conta(lex["aperto"]), conta(lex["afrouxamento"])
    na, nf = sum(a.values()), sum(f.values())
    return {"aperto": a, "afrouxamento": f, "n_aperto": na, "n_afrouxamento": nf,
            "pontuacao": r6((na - nf) / (na + nf), 3) if na + nf else None}


def frases(texto: str) -> list[str]:
    partes = re.split(r"(?<=[.;:])(?<!\b[A-Z]\.)\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9])|\n", texto)
    return [p.strip() for p in partes if len(p.strip()) > 2]


def comparar(ant: str, novo: str) -> dict:
    """Comparação por frase entre dois documentos: frases novas, removidas e alteradas (com as palavras trocadas)."""
    a, b = frases(ant), frases(novo)
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    blocos = []
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            blocos.append({"tipo": "igual", "n": i2 - i1})
        elif op == "replace" and (i2 - i1) == (j2 - j1):
            for x, y in zip(a[i1:i2], b[j1:j2]):
                wa, wb = x.split(), y.split()
                ws = difflib.SequenceMatcher(a=wa, b=wb, autojunk=False)
                pal = []
                for o, p1, p2, q1, q2 in ws.get_opcodes():
                    if o == "equal":
                        pal.append(["=", " ".join(wa[p1:p2])])
                    else:
                        if p2 > p1:
                            pal.append(["-", " ".join(wa[p1:p2])])
                        if q2 > q1:
                            pal.append(["+", " ".join(wb[q1:q2])])
                blocos.append({"tipo": "alterada", "palavras": pal})
        else:
            for x in a[i1:i2]:
                blocos.append({"tipo": "removida", "texto": x})
            for y in b[j1:j2]:
                blocos.append({"tipo": "nova", "texto": y})
    return {"semelhanca": r6(sm.ratio(), 3), "blocos": blocos}


def reacao(pasta: Path, c: pd.DataFrame, conf: dict) -> list[dict]:
    """Para cada decisão desde 2015: mudança precificada na curva de DI no próprio dia da reunião (o ajuste sai antes
    do anúncio, à noite), surpresa e variação dos vértices do DI do dia da decisão ao dia útil seguinte."""
    try:
        a = rf.ler_ajustes(pasta)
    except Exception as e:  # noqa: BLE001
        avisar("reação dos juros ao Copom", e)
        return []
    if a.empty:
        return []
    V = rf.vertices_historicos(a[a.data >= "2015-01-01"])
    reun = rf.reunioes_copom(pasta)
    cdi_s, sel_s = serie(pasta, 4389), serie(pasta, 432)
    datas = sorted(a.data.unique())
    pos = {d: i for i, d in enumerate(datas)}
    out = []
    for r in c[c.data >= "2015-01-01"].itertuples():
        d = r.data
        if d not in pos:
            continue
        i = pos[d]
        prox = datas[i + 1] if i + 1 < len(datas) else None
        lin = {"reuniao": int(r.reuniao), "data": d, "decisao_bps": None if pd.isna(r.var_bps) else float(r.var_bps), "selic": float(r.selic)}
        cdi, sel = rf.asof(cdi_s, d), rf.asof(sel_s, (pd.Timestamp(d) - pd.Timedelta(days=1)).strftime("%Y-%m-%d"), 40)
        if cdi is not None and sel is not None:
            g = rf.curva_dia(a, d)
            p = rf.selic_implicita_dia(g, d, reun, cdi, sel - cdi, 0.0)
            if p and p["reunioes"] and p["reunioes"][0]["data"] == d:
                lin["precificado_bps"] = p["reunioes"][0]["var_bps"]
                if lin["decisao_bps"] is not None:
                    lin["surpresa_bps"] = r6(lin["decisao_bps"] - lin["precificado_bps"], 1)
        if prox and d in V.index and prox in V.index:
            for duv in conf["regras"]["reacao_vertices_du"]:
                x0, x1 = V.loc[d, duv], V.loc[prox, duv]
                lin[f"reacao_{duv}"] = r6((x1 - x0) * 100, 1) if np.isfinite(x0) and np.isfinite(x1) else None
            lin["dia_seguinte"] = prox
        out.append(lin)
    return out


def copom(pasta: Path, conf: dict) -> dict:
    """Tudo do Copom na página: decisões, próximas reuniões, ciclos, tom e comparação de comunicados e atas, e reação do mercado."""
    c = decisoes(pasta)
    cal = json.loads(rf.CONF_COPOM.read_text(encoding="utf-8")) if rf.CONF_COPOM.exists() else {}
    hoje = c.data.max()
    futuras = [x for x in cal.get("reunioes", []) if x > hoje]
    txt = json.loads((pasta / "macro" / "copom_textos.json").read_text(encoding="utf-8")) if (pasta / "macro" / "copom_textos.json").exists() else {}
    com = txt.get("comunicados", {})
    atas = txt.get("atas", {})
    lex = conf["tom"]
    serie_tom = []
    for n in sorted(com, key=int):
        x = com[n]
        if len(x.get("texto", "")) < 200:   # notas curtas antigas não têm texto suficiente para contar palavras
            continue
        t = tom(x["texto"], lex)
        serie_tom.append({"reuniao": int(n), "data": x["data"], "pontuacao": t["pontuacao"], "n_aperto": t["n_aperto"], "n_afrouxamento": t["n_afrouxamento"]})
    ult_com = [n for n in sorted(com, key=int) if len(com[n].get("texto", "")) >= 200][-8:]
    comunicados = []
    for k, n in enumerate(ult_com):
        x = com[n]
        item = {"reuniao": int(n), "data": x["data"], "titulo": x["titulo"], "texto": x["texto"], "tom": tom(x["texto"], lex)}
        ant = str(int(n) - 1)
        if ant in com and len(com[ant].get("texto", "")) >= 200:
            item["comparacao"] = comparar(com[ant]["texto"], x["texto"])
            item["anterior"] = int(ant)
        comunicados.append(item)
    atas_out = []
    na = sorted(atas, key=int)
    for n in na[-4:]:
        x = atas[n]
        item = {"reuniao": int(n), "data": x["data"], "publicada": x.get("publicada"), "titulo": x["titulo"], "url_pdf": x.get("url_pdf"),
                "tom": tom(x["texto"], lex), "paragrafos": len(x["texto"].split("\n"))}
        ant = str(int(n) - 1)
        if ant in atas:
            cmp = comparar(atas[ant]["texto"], x["texto"])
            cmp["blocos"] = [b for b in cmp["blocos"] if b["tipo"] != "igual"][:60]   # só o que mudou, limitado
            item["comparacao"] = cmp
            item["anterior"] = int(ant)
        atas_out.append(item)
    hist = [{"reuniao": int(r.reuniao), "data": r.data, "decisao": r.decisao if isinstance(r.decisao, str) else None, "selic": r6(r.selic, 2), "origem": r.origem,
             "var_bps": None if pd.isna(r.var_bps) else int(r.var_bps)} for r in c.itertuples()]
    return {"historico": hist, "futuras": futuras, "calendario_fonte": cal.get("fonte"), "ciclos": ciclos(c),
            "tom": serie_tom, "comunicados": comunicados, "atas": atas_out, "lexico": lex,
            "reacao": reacao(pasta, c, conf), "textos_fonte": txt.get("fonte")}


# ------------------------------------------------------------------ ciclos e transmissão (descritivo)
def estudo_ciclos(pasta: Path, ciclos_: list[dict], conf: dict) -> dict:
    """Comportamento médio de variáveis em torno do início dos ciclos (mês 0 = mês da primeira decisão).
    Descritivo: mostra o que aconteceu, não isola o efeito dos juros."""
    meses = conf["regras"]["anos_estudo_ciclos"]
    series = {
        "taxa_credito": (serie(pasta, 20714), "nivel"), "spread": (serie(pasta, 20783), "nivel"),
        "concessoes": (serie(pasta, 20631).rolling(12).sum().dropna(), "var12"), "ibc": (serie(pasta, 24364), "var12"),
        "ipca12m": (serie(pasta, 13522), "nivel"), "inadimplencia": (serie(pasta, 21082), "nivel"),
    }
    ptax = serie(pasta, 1)
    if len(ptax):
        p = ptax.copy()
        p.index = pd.to_datetime(p.index)
        pm = p.resample("MS").mean()
        pm.index = pm.index.strftime("%Y-%m-%d")
        series["ptax"] = (pm, "var12")
    mens = {}
    for k, (s, tipo) in series.items():
        if s.empty:
            continue
        x = var12(s) if tipo == "var12" else s
        x.index = pd.to_datetime(x.index).to_period("M")
        mens[k] = x
    out = {"variaveis": list(mens), "ciclos": []}
    for cc in ciclos_:
        if cc["inicio"] < "2003-01-01" or cc["decisoes"] < 3:
            continue
        m0 = pd.Period(cc["inicio"][:7], "M")
        trilhas = {}
        for k, x in mens.items():
            base = x.get(m0 - 1)
            pts = []
            for h in range(-6, meses + 1):
                v = x.get(m0 + h)
                pts.append(r6(v - base, 3) if v is not None and base is not None and np.isfinite(v) and np.isfinite(base) else None)
            trilhas[k] = pts
        out["ciclos"].append({"direcao": cc["direcao"], "inicio": cc["inicio"], "total_bps": cc["total_bps"], "trilhas": trilhas})
    out["horizonte"] = list(range(-6, meses + 1))
    medias = {}
    for dirc in ("alta", "corte"):
        cs = [c for c in out["ciclos"] if c["direcao"] == dirc]
        medias[dirc] = {}
        for k in mens:
            arr = np.array([[np.nan if v is None else v for v in c["trilhas"][k]] for c in cs], dtype=float) if cs else np.empty((0, 0))
            if arr.size:
                n = np.sum(np.isfinite(arr), axis=0)
                med = np.where(n >= 2, np.nanmean(np.where(np.isfinite(arr), arr, np.nan), axis=0), np.nan)
                medias[dirc][k] = [r6(v, 3) if np.isfinite(v) else None for v in med]
                medias[dirc][k + "_n"] = n.tolist()
    out["medias"] = medias
    return out


def montar(pasta: Path = DADOS, rfdados: dict | None = None) -> dict:
    """Monta a página Política monetária."""
    import extra_painel
    conf = json.loads(CONF.read_text(encoding="utf-8"))
    ind = indicadores(pasta)
    cp = copom(pasta, conf)
    out = {
        "gerado_com": pd.read_csv(pasta / "macro" / "copom.csv", dtype={"data": str}).data.max(),
        "indicadores": ind, "juro_real": juro_real(pasta), "expectativas": expectativas(pasta, conf, rfdados),
        "copom": cp, "estudo_ciclos": estudo_ciclos(pasta, cp["ciclos"], conf),
        "transmissao": conf["transmissao"], "impactos": conf["impactos"], "entenda": conf["entenda"], "referencias": conf["referencias"],
        "metas": {str(a): list(v) for a, v in META_INFLACAO.items() if 2000 <= a <= int(pd.Timestamp.today().year) + 4},
        "extra": extra_painel.brasil(pasta),
    }
    return out


if __name__ == "__main__":
    import time
    t = time.time()
    r = montar()
    print(f"{time.time() - t:.1f} s; {len(json.dumps(r, default=str)) / 1e3:.0f} KB")
    for k, v in r.items():
        print(k, (list(v)[:8] if isinstance(v, dict) else type(v).__name__))
