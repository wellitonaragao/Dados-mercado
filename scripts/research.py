"""Research (etapa 12): briefing macro diário por regras, monitor de comunicação dos bancos centrais e assistente de
pesquisa com consultas prontas.

Princípios (ver documentacao/IA_RESEARCH.md e METODOLOGIA.md, seção "Research"):
  - os fatos vêm só das séries já coletadas pelo site, com fonte e data; nada é inventado nem preenchido;
  - os textos explicativos são fixos e revisáveis em config/research.json; hipóteses e manchetes de terceiros vêm marcadas;
  - nenhum modelo de IA escreve o conteúdo; tudo é determinístico e roda de graça no GitHub Actions;
  - cada briefing diário é guardado em dados/research/briefings/AAAA-MM-DD.json, só acrescentando versões;
  - revisão humana: config/research_revisao.json (notas do editor e itens ocultados por data).
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import sys
import unicodedata
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import visao_geral as vg  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
DADOS = RAIZ / "dados"
CONF = RAIZ / "config" / "research.json"
REVISAO = RAIZ / "config" / "research_revisao.json"
ARQ_BRIEF = DADOS / "research" / "briefings"
BRT = timezone(timedelta(hours=-3))


def cfg() -> dict:
    return json.loads(CONF.read_text(encoding="utf-8"))


def revisao() -> dict:
    if REVISAO.exists():
        return json.loads(REVISAO.read_text(encoding="utf-8"))
    return {"notas": {}, "ocultar": {}}


def _r(x, n=2):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), n)


def _br(x: float, casas: int = 2) -> str:
    return vg._br(x, casas)


def _fd(d) -> str:
    return pd.Timestamp(d).strftime("%d/%m/%Y")


def sem_acento(t: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c) != "Mn")


# ------------------------------------------------------------------ leitura das séries
class Series:
    """Lê cada série uma vez. Origens: {"ql": id} (catálogo do Quant Lab), {"vg": origem} (leitores da Visão geral)
    ou {"csv": arquivo, "filtro": [coluna, valor], "data": col, "valor": col}."""

    def __init__(self, pasta: Path = DADOS):
        self.pasta = pasta
        self.fontes = vg.Fontes(None, pasta)
        self._ql = None
        self._cache: dict = {}

    def ql(self) -> dict:
        if self._ql is None:
            import quantlab
            self._ql = {x["id"]: x for x in quantlab.lista_series(None)}
        return self._ql

    def ler(self, ind: dict) -> tuple[pd.Series, dict]:
        """Série e metadados de um indicador, vindos do Quant Lab, da visão geral ou de um CSV. Guarda em memória para não ler duas vezes."""
        chave = json.dumps({k: ind.get(k) for k in ("ql", "vg", "csv", "filtro", "valor")}, sort_keys=True)
        if chave in self._cache:
            return self._cache[chave]
        meta = {k: ind.get(k) for k in ("nome", "freq", "mostrar", "unidade", "fonte")}
        s = pd.Series(dtype=float)
        try:
            if "ql" in ind:
                q = self.ql()[ind["ql"]]
                s = q["f"]()
                s = pd.Series(pd.to_numeric(s.values, errors="coerce"), index=pd.to_datetime(pd.Index(s.index).astype(str)))
                nat, freq = q["natureza"], q["freq"]
                padrao = ("bps" if q["unidade"] != "pontos-base" else "pb") if (nat == "taxa" and freq == "D") else \
                    "pp" if nat == "taxa" else "pct" if nat in ("preco", "indice") else "abs"
                meta = {"nome": ind.get("nome") or q["nome"], "freq": ind.get("freq") or freq, "mostrar": ind.get("mostrar") or padrao,
                        "unidade": ind.get("unidade") or q["unidade"], "fonte": ind.get("fonte") or q["fonte"]}
            elif "vg" in ind:
                s, _ = self.fontes.serie(ind["vg"])
            elif "csv" in ind:
                p = self.pasta / ind["csv"]
                d = pd.read_csv(p, dtype=str) if p.exists() else pd.DataFrame()
                if len(d):
                    col, val = ind["filtro"]
                    d = d[d[col] == val]
                    s = vg._serie(d[ind["data"]], d[ind["valor"]])
        except Exception as e:  # noqa: BLE001
            print(f"research: série {ind.get('id') or ind.get('ql')} não lida ({e})")
            s = pd.Series(dtype=float)
        s = s.dropna()
        s = s[~s.index.duplicated(keep="last")].sort_index() if len(s) else s
        self._cache[chave] = (s, meta)
        return s, meta


# ------------------------------------------------------------------ fatos (testados em testes/test_research.py)
def variacao(x0, x1, mostrar: str):
    if x0 is None or x1 is None:
        return None
    if mostrar == "bps":
        return (x1 - x0) * 100
    if mostrar == "pct":
        return None if x0 == 0 else (x1 / x0 - 1) * 100
    return x1 - x0


def fmt_var(x, mostrar: str) -> str:
    """Variação em texto, com sinal e na unidade do indicador; travessão se não houver."""
    if x is None:
        return "–"
    casas = {"bps": 0, "pb": 0, "pct": 1}.get(mostrar, 2)
    x = round(x, casas)
    s = "+" if x > 0 else "−" if x < 0 else ""
    a = abs(x)
    if mostrar == "bps":
        return f"{s}{_br(a, 0)} bps"
    if mostrar == "pb":
        return f"{s}{_br(a, 0)} pontos-base"
    if mostrar == "pct":
        return f"{s}{_br(a, 1)}%"
    if mostrar == "pp":
        return f"{s}{_br(a, 2)} p.p."
    return f"{s}{_br(a, 2)}"


def fmt_val(v: float, unidade: str) -> str:
    """Valor em texto na unidade do indicador (%, p.p., R$, US$...)."""
    u = unidade or ""
    if u.startswith("%") or u == "% do PIB":
        return _br(v, 2) + ("% do PIB" if "PIB" in u else "%")
    if u == "p.p.":
        return _br(v, 2) + " p.p."
    if u.startswith("R$"):
        return "R$ " + _br(v, 4 if abs(v) < 10 else 2)
    if u.startswith("US$"):
        casas = 4 if abs(v) < 10 else 2 if abs(v) < 1000 else 0
        return "US$ " + _br(v, casas) + (u[3:] if u != "US$" else "")
    if u == "pontos-base":
        return _br(v, 0) + " pontos-base"
    if abs(v) >= 1000:
        return _br(v, 0)
    return _br(v, 2 if abs(v) < 100 else 1)


def fato(s: pd.Series, meta: dict, hoje: pd.Timestamp, conf: dict) -> dict | None:
    """Último valor até `hoje`, variações, percentil de 10 anos e z do dia (séries diárias)."""
    s = s[s.index <= hoje]
    if s.empty:
        return None
    t, v = s.index[-1], float(s.iloc[-1])
    freq, most = meta.get("freq") or "D", meta.get("mostrar") or "abs"
    out = {"nome": meta["nome"], "valor": _r(v, 4), "valor_txt": fmt_val(v, meta.get("unidade") or ""), "data": t.strftime("%Y-%m-%d"),
           "fonte": meta.get("fonte") or "", "freq": freq, "mostrar": most, "tipo": "fato"}
    tol = conf["tolerancia_dias"].get(freq, 75)
    out["atrasado"] = (hoje - t).days > tol
    var = {}
    if freq == "D":
        if len(s) >= 2 and (t - s.index[-2]).days <= 7:
            var["dia"] = variacao(float(s.iloc[-2]), v, most)
        r = vg.ref_ate(s, t - pd.DateOffset(months=1), folga_dias=10)
        var["1m"] = variacao(r[1] if r else None, v, most)
        tipo_z = "taxa" if most == "bps" else "preco" if most == "pct" else "nivel"
        z = vg.z_dia(s, tipo_z)
        out["z_dia"] = _r(z, 2)
    elif freq == "M":
        if len(s) >= 2:
            var["1m"] = variacao(float(s.iloc[-2]), v, most)
            out["data_anterior"] = s.index[-2].strftime("%Y-%m-%d")
        r = vg.ref_ate(s, t - pd.DateOffset(months=12), folga_dias=40)
        var["12m"] = variacao(r[1] if r else None, v, most)
    else:  # evento: taxa que só muda em datas de decisão
        mud = s[s.diff().fillna(0) != 0]
        if len(mud):
            out["desde"] = mud.index[-1].strftime("%Y-%m-%d")
            i = s.index.get_loc(mud.index[-1])
            var["ultima_mudanca"] = variacao(float(s.iloc[i - 1]), float(s.iloc[i]), most) if i > 0 else None
    out["var"] = {k: _r(x, 2) for k, x in var.items()}
    out["var_txt"] = {k: fmt_var(x, most) for k, x in var.items()}
    if freq != "evento":
        p, anos = vg.percentil(s, conf["janela_percentil_anos"])
        out["percentil"], out["anos_hist"] = _r(p, 0), anos
    return out


def frase(f: dict) -> str:
    """Frase de fato: valor, data, variações e posição no histórico, sem adjetivos."""
    quando = pd.Timestamp(f["data"]).strftime("%m/%Y") if f["freq"] == "M" else _fd(f["data"])
    partes = [f"{f['nome']}: {f['valor_txt']}" + ("" if f["freq"] == "evento" else f" em {quando}")]
    v = f.get("var_txt", {})
    det = []
    if "dia" in v and v["dia"] != "–":
        det.append(f"{v['dia']} no dia")
    if "1m" in v and v["1m"] != "–":
        det.append(f"{v['1m']} em 1 mês" if f["freq"] != "M" else f"{v['1m']} sobre o mês anterior")
    if "12m" in v and v["12m"] != "–":
        det.append(f"{v['12m']} em 12 meses")
    if "ultima_mudanca" in v and f.get("desde"):
        det.append(f"em vigor desde {_fd(f['desde'])}" + (f", mudança de {v['ultima_mudanca']}" if v["ultima_mudanca"] != "–" else ""))
    txt = partes[0] + (f" ({'; '.join(det)})" if det else "")
    if f.get("percentil") is not None and f.get("anos_hist", 0) >= 5:
        txt += f". Percentil {int(f['percentil'])} dos últimos {_br(min(f['anos_hist'], 10), 0)} anos"
    return txt + "."


def destaque(f: dict, rg: dict) -> str | None:
    """Motivo para o fato aparecer como 'o que mudou' (regra fixa) ou None."""
    if f.get("atrasado"):
        return None
    z = f.get("z_dia")
    if z is not None and abs(z) >= rg["z_destaque"]:
        return f"movimento do dia {_br(abs(z), 1)} vezes maior que a oscilação diária típica do último ano"
    p = f.get("percentil")
    if p is not None and f.get("anos_hist", 0) >= 5 and (p >= rg["percentil_alto"] or p <= rg["percentil_baixo"]):
        return "perto da máxima dos últimos anos" if p >= rg["percentil_alto"] else "perto da mínima dos últimos anos"
    return None


# ------------------------------------------------------------------ agenda e manchetes
def agenda(cal: pd.DataFrame, regra: dict, hoje: pd.Timestamp, dias: int, maximo: int) -> list:
    """Próximas divulgações da área, pelas palavras e países da regra, sem repetição."""
    if cal is None or cal.empty:
        return []
    fim = hoje + pd.Timedelta(days=dias + 1)
    x = cal[(cal._t >= hoje) & (cal._t < fim) & cal.pais.isin(regra["paises"])]
    pal = [p.lower() for p in regra["palavras"]]
    out, vistos = [], set()
    for r in x.itertuples():
        ev = str(r.evento)
        if not any(p in ev.lower() for p in pal):
            continue
        k = (r.pais, ev)
        if k in vistos:
            continue
        vistos.add(k)
        out.append({"data_hora": r.data_hora, "pais": r.pais, "evento": ev, "anterior": None if pd.isna(r.anterior) else str(r.anterior),
                    "consenso": None if pd.isna(r.consenso) else str(r.consenso), "tipo": "evento"})
        if len(out) >= maximo:
            break
    return out


def manchetes(lei: pd.DataFrame, regra: dict, hoje: pd.Timestamp, dias: int, maximo: int) -> list:
    """Publicações recentes da área, pelas palavras e fontes da regra, da mais nova para a mais antiga."""
    if lei is None or lei.empty:
        return []
    ini = (hoje - pd.Timedelta(days=dias)).strftime("%Y-%m-%d")
    x = lei[(lei.data >= ini) & (lei.data <= hoje.strftime("%Y-%m-%d")) & lei.foco.isin(regra["focos"])]
    pal = [sem_acento(p) for p in regra["palavras"]]
    out, vistos = [], set()
    for r in x.sort_values("data", ascending=False).itertuples():
        t = sem_acento(str(r.titulo))
        if not any(re.search(r"(?<![a-z0-9])" + re.escape(p), t) for p in pal) or t in vistos:
            continue
        vistos.add(t)
        out.append({"data": r.data, "fonte": r.fonte, "titulo": r.titulo, "link": r.link if isinstance(r.link, str) and r.link.startswith("https://") else None,
                    "tipo": "manchete"})
        if len(out) >= maximo:
            break
    return out


def _calendario(pasta: Path) -> pd.DataFrame:
    p = pasta / "cenario" / "calendario_economico.csv"
    if not p.exists():
        return pd.DataFrame()
    c = pd.read_csv(p, dtype=str)
    c["_t"] = pd.to_datetime(c.data_hora, errors="coerce")
    return c.dropna(subset=["_t"]).sort_values("_t")


def _leituras(pasta: Path) -> pd.DataFrame:
    p = pasta / "cenario" / "leituras.csv"
    if not p.exists():
        return pd.DataFrame()
    from ultimas_noticias import BLOQUEIO
    d = pd.read_csv(p, dtype=str)
    return d[~d.titulo.fillna("").map(lambda t: bool(BLOQUEIO.search(t)))]  # fundo de pensão fica fora do site


# ------------------------------------------------------------------ "Entenda o impacto"
def _medida(f: dict | None, medida: str):
    """Número do fato que o gatilho observa: nível, variação de 1 mês (com ou sinal) ou z-score."""
    if not f:
        return None
    if medida == "nivel":
        return f["valor"]
    if medida == "var_1m":
        return (f.get("var") or {}).get("1m")
    if medida == "var_1m_abs":
        x = (f.get("var") or {}).get("1m")
        return None if x is None else abs(x)
    if medida == "z":
        return f.get("z_dia")
    if medida == "percentil":
        return f.get("percentil")
    raise ValueError(medida)


def disparou(g: dict, fatos: dict) -> tuple[bool, float | None]:
    f = fatos.get(g["serie"])
    if f and f.get("atrasado"):
        return False, None
    x = _medida(f, g["medida"])
    if x is None:
        return False, None
    ok = x >= g["valor"] if g["op"] == ">=" else x <= g["valor"]
    return ok, x


def entenda(conf: dict, fatos: dict, hoje: pd.Timestamp, ocultar: list) -> list:
    """Explicações cujo gatilho disparou hoje, com as evidências e hipóteses de cada uma (config/research.json)."""
    out = []
    for e in conf["entenda"]:
        if e["id"] in ocultar:
            continue
        ok, x = disparou(e["gatilho"], fatos)
        if not ok:
            continue
        f = fatos[e["gatilho"]["serie"]]
        ev = []
        for k in e.get("evidencias", []):
            g = fatos.get(k)
            if g:
                ev.append({"serie": k, "texto": frase(g), "var_1m": (g.get("var") or {}).get("1m"), "var_txt": (g.get("var_txt") or {}).get("1m"), "fonte": g["fonte"], "data": g["data"]})
        out.append({"id": e["id"], "titulo": e["titulo"], "gatilho": frase(f), "gatilho_regra": e["gatilho"], "mecanismo": e["mecanismo"],
                    "cadeia": e["cadeia"], "interpretacoes": [{**i, "tipo": "hipotese"} for i in e["interpretacoes"]], "evidencias": ev,
                    "links": e.get("links", []), "aulas": e.get("aulas", []), "caso": e.get("caso"), "valor_gatilho": _r(x, 2), "disparado": True})
    out.sort(key=lambda e: -abs(e["valor_gatilho"] or 0) / max(1e-9, abs(next(c["gatilho"]["valor"] for c in conf["entenda"] if c["id"] == e["id"]))))
    n = conf["regras"]["entenda_max"]
    if out:
        return out[:n]
    # nenhum gatilho hoje: um tema de estudo em rodízio semanal, marcado como tal
    disp = [e for e in conf["entenda"] if e["id"] not in ocultar]
    if not disp:
        return []
    a, s, _ = hoje.isocalendar()
    e = disp[(a * 53 + s) % len(disp)]
    ev = [{"serie": k, "texto": frase(fatos[k]), "var_1m": (fatos[k].get("var") or {}).get("1m"), "var_txt": (fatos[k].get("var_txt") or {}).get("1m"),
           "fonte": fatos[k]["fonte"], "data": fatos[k]["data"]} for k in e.get("evidencias", []) if fatos.get(k)]
    return [{"id": e["id"], "titulo": e["titulo"], "gatilho": None, "gatilho_regra": e["gatilho"], "mecanismo": e["mecanismo"], "cadeia": e["cadeia"],
             "interpretacoes": [{**i, "tipo": "hipotese"} for i in e["interpretacoes"]], "evidencias": ev, "links": e.get("links", []),
             "aulas": e.get("aulas", []), "caso": e.get("caso"), "disparado": False}]


# ------------------------------------------------------------------ conteúdo educativo
def conceito_semana(hoje: pd.Timestamp) -> dict | None:
    """Termo do glossário que tem aula na Macro Academy, em rodízio pela semana ISO (determinístico)."""
    try:
        import academia
        g = json.loads((RAIZ / "config" / "catalogo" / "glossario.json").read_text(encoding="utf-8"))
        mapa = academia.aulas_por_termo(academia.carregar(), g)
    except Exception as e:  # noqa: BLE001
        print(f"research: conceito da semana indisponível ({e})")
        return None
    termos = sorted(mapa, key=sem_acento)
    if not termos:
        return None
    a, s, _ = hoje.isocalendar()
    t = termos[(a * 53 + s) % len(termos)]
    return {"termo": t, "definicao": g[t], "aulas": mapa[t][:3], "semana": f"{a}-S{s:02d}"}


def indicador_destaque(areas: list) -> dict | None:
    """Fato mais distante do meio do próprio histórico (percentil), entre séries com pelo menos 5 anos e em dia."""
    melhor = None
    for a in areas:
        for f in a["fatos"]:
            p = f.get("percentil")
            if p is None or f.get("atrasado") or f.get("anos_hist", 0) < 5:
                continue
            sc = abs(p - 50) + 0.01 * abs(f.get("z_dia") or 0)
            if melhor is None or sc > melhor[0]:
                melhor = (sc, a, f)
    if not melhor:
        return None
    _, a, f = melhor
    lado = "alto" if f["percentil"] >= 50 else "baixo"
    return {"area": a["id"], "area_nome": a["nome"], "link": a["link"], "fato": f, "texto": frase(f),
            "leitura": (f"O valor atual está mais {lado} que em {int(f['percentil'] if lado == 'alto' else 100 - f['percentil'])}% dos registros "
                        f"dos últimos {_br(min(f['anos_hist'], 10), 0)} anos. Percentil mostra posição no histórico, não diz se o nível é bom ou ruim nem se vai mudar.")}


def eventos_explicados(conf: dict, cal: pd.DataFrame, hoje: pd.Timestamp, S: Series) -> list:
    """Próximas decisões do Copom e do Fed e divulgações importantes, com o que observar em cada uma."""
    out = []
    try:
        cc = json.loads((RAIZ / "config" / "copom_calendario.json").read_text(encoding="utf-8"))
        prox = [d for d in cc.get("reunioes", []) if d >= hoje.strftime("%Y-%m-%d")]
        if prox:
            d = prox[0]
            item = {"tipo": "copom", "data": d, "titulo": f"Próxima reunião do Copom: {_fd(d)}", "texto": conf["eventos"]["copom"],
                    "fonte": cc.get("fonte"), "link": "brasil.html#monetaria"}
            sel, _ = S.ler({"ql": "selic"})
            if len(sel):
                item["atual"] = f"Selic atual: {_br(float(sel.iloc[-1]), 2)}% (Banco Central, {_fd(sel.index[-1])})."
            ano = [x for x in cc["reunioes"] if x[:4] == d[:4]]
            rotulo = f"R{ano.index(d) + 1}/{d[:4]}"
            p = DADOS / "macro" / "focus_selic_reunioes.csv"
            if p.exists():
                f = pd.read_csv(p, dtype={"data": str})
                f = f[f.reuniao == rotulo]
                if len(f):
                    u = f.iloc[-1]
                    item["expectativa"] = f"Focus: mediana de {_br(float(u.mediana), 2)}% para essa reunião ({rotulo}), boletim de {_fd(u.data)}. Expectativa do mercado, não decisão."
            out.append(item)
    except Exception as e:  # noqa: BLE001
        print(f"research: evento Copom indisponível ({e})")
    try:
        fc = json.loads((RAIZ / "config" / "fomc.json").read_text(encoding="utf-8"))
        prox = [d for d in fc.get("decisoes", []) if d >= hoje.strftime("%Y-%m-%d")]
        if prox:
            item = {"tipo": "fomc", "data": prox[0], "titulo": f"Próxima decisão do FOMC (Fed): {_fd(prox[0])}", "texto": conf["eventos"]["fomc"],
                    "fonte": "Federal Reserve (calendário do FOMC, config/fomc.json)", "link": "exterior.html"}
            ff, _ = S.ler({"vg": {"fred": "DFEDTARU"}, "nome": "Fed Funds"})
            if len(ff):
                item["atual"] = f"Teto da faixa dos Fed Funds: {_br(float(ff.iloc[-1]), 2)}% (FRED, {_fd(ff.index[-1])})."
            out.append(item)
    except Exception as e:  # noqa: BLE001
        print(f"research: evento FOMC indisponível ({e})")
    fis = agenda(cal, {"paises": ["Brasil"], "palavras": conf["fiscal_palavras"]}, hoje, 14, 3)
    for ev in fis:
        out.append({"tipo": "fiscal", "data": ev["data_hora"][:10], "titulo": f"{ev['evento']} ({_fd(ev['data_hora'][:10])})", "texto": conf["eventos"]["fiscal"],
                    "fonte": "Calendário econômico coletado pelo site (horário de Brasília)", "link": "fiscal.html"})
    return sorted(out, key=lambda x: x["data"])


# ------------------------------------------------------------------ briefing
def briefing(hoje: date | None = None, pasta: Path = DADOS, conf: dict | None = None, visao: dict | None = None) -> dict:
    """Briefing do dia por regras fixas: fatos por área, destaques, agenda e explicações. Sem texto livre nem previsão."""
    c = conf or cfg()
    rg = c["regras"]
    hj = pd.Timestamp(hoje or datetime.now(BRT).date())
    S = Series(pasta)
    cal, lei = _calendario(pasta), _leituras(pasta)
    fatos: dict = {}
    areas = []
    for a in c["areas"]:
        fs, dest = [], []
        for ind in a["indicadores"]:
            k = ind.get("id") or ind.get("ql")
            s, meta = S.ler(ind)
            if s.empty:
                fs.append({"id": k, "nome": ind.get("nome") or k, "sem_dados": True})
                continue
            f = fato(s, meta, hj, c)
            if not f:
                fs.append({"id": k, "nome": meta["nome"], "sem_dados": True})
                continue
            f["id"] = k
            f["texto"] = frase(f)
            m = destaque(f, rg)
            if m:
                f["destaque"] = m
                dest.append(f"{f['nome']}: {m}.")
            fatos[f"{a['id']}.{k}"] = f
            fs.append(f)
        areas.append({"id": a["id"], "nome": a["nome"], "link": a["link"], "fatos": fs, "mudou": dest,
                      "importa": a["importa"], "mercados": a["mercados"],
                      "agenda": agenda(cal, a["agenda"], hj, rg["agenda_dias"], rg["agenda_max"]),
                      "manchetes": manchetes(lei, a["manchetes"], hj, rg["manchetes_dias"], rg["manchetes_max"])})
    for x in c.get("series_extra", []):
        s, meta = S.ler(x)
        if len(s):
            f = fato(s, meta, hj, c)
            if f:
                f["id"] = x["ql"]
                f["texto"] = frase(f)
                fatos[f"{x['area']}.{x['ql']}"] = f
    dia = hj.strftime("%Y-%m-%d")
    rev = revisao()
    mudou_site = []
    try:
        v = visao if visao is not None else vg.montar(hoje=hj.date(), pasta=pasta)
        m = v.get("mudou", {}) or {}
        mudou_site = [x["texto"] for x in (m.get("expectativas") or [])] + [x["texto"] for x in (m.get("cenario") or [])] + \
                     [x["texto"] for x in (m.get("inclinacao") or []) if x.get("relevante")]
    except Exception as e:  # noqa: BLE001
        print(f"research: 'O que mudou?' da Visão geral indisponível ({e})")
    atrasadas = [f"{f['nome']} (último dado de {_fd(f['data'])})" for a in areas for f in a["fatos"] if f.get("atrasado")]
    return {"data": dia, "gerado": datetime.now(BRT).strftime("%Y-%m-%d %H:%M"), "fuso": "horário de Brasília", "versao_regras": c["versao"],
            "automatico": True, "aviso": c["aviso"], "rotulos": c["rotulos"],
            "destaques": [d for a in areas for d in a["mudou"]], "mudou_site": mudou_site, "atrasadas": atrasadas,
            "areas": areas, "entenda": entenda(c, fatos, hj, rev.get("ocultar", {}).get(dia, [])),
            "conceito": conceito_semana(hj), "destaque_indicador": indicador_destaque(areas),
            "eventos": eventos_explicados(c, cal, hj, S)}


def _assinatura(b: dict) -> str:
    x = {k: v for k, v in b.items() if k not in ("gerado",)}
    return hashlib.sha256(json.dumps(x, sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()[:16]


def salvar(hoje: date | None = None, pasta: Path = DADOS, destino: Path | None = None) -> dict:
    """Guarda o briefing do dia. Nunca apaga: se o conteúdo mudou desde a última versão do mesmo dia, acrescenta uma versão."""
    b = briefing(hoje, pasta)
    dest = destino or ARQ_BRIEF
    dest.mkdir(parents=True, exist_ok=True)
    arq = dest / f"{b['data']}.json"
    d = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {"data": b["data"], "versoes": []}
    ass = _assinatura(b)
    if d["versoes"] and d["versoes"][-1].get("assinatura") == ass:
        return {"arquivo": str(arq), "nova_versao": False, "versoes": len(d["versoes"])}
    d["versoes"].append({"gerado": b["gerado"], "assinatura": ass, "versao_regras": b["versao_regras"], "briefing": b})
    arq.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return {"arquivo": str(arq), "nova_versao": True, "versoes": len(d["versoes"])}


def _com_revisao(dd: str, d: dict, rev: dict) -> dict:
    """Última versão do briefing de um dia, com os itens ocultados e as notas do editor daquela data."""
    b = d["versoes"][-1]["briefing"]
    oc = rev.get("ocultar", {}).get(dd, [])
    if oc:
        b = {**b, "entenda": [e for e in b.get("entenda", []) if e["id"] not in oc]}
    return {**b, "n_versoes": len(d["versoes"]), "notas_editor": rev.get("notas", {}).get(dd, [])}


def arquivo(pasta: Path | None = None) -> dict:
    """Datas de todos os briefings guardados (o navegador baixa cada um sob demanda de docs/research/)."""
    p = pasta or ARQ_BRIEF
    datas = sorted((x.stem for x in p.glob("????-??-??.json")), reverse=True) if p.exists() else []
    return {"datas": datas, "pasta": "research/"}


def publicar(destino: Path, pasta: Path | None = None) -> int:
    """Grava em `destino` (docs/research) um JSON por dia com a última versão de cada briefing guardado, já com a revisão
    humana aplicada. O histórico completo, com todas as versões, continua em dados/research/briefings."""
    p = pasta or ARQ_BRIEF
    destino.mkdir(parents=True, exist_ok=True)
    rev = revisao()
    n = 0
    for arq in sorted(p.glob("????-??-??.json")) if p.exists() else []:
        try:
            d = json.loads(arq.read_text(encoding="utf-8"))
            (destino / arq.name).write_text(json.dumps(_com_revisao(arq.stem, d, rev), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            n += 1
        except Exception as e:  # noqa: BLE001
            print(f"research: briefing {arq.name} ilegível ({e})")
    return n


# ------------------------------------------------------------------ bancos centrais
def categorias(frase_: str, cats: dict) -> list:
    t = frase_.lower()
    out = [c for c, pal in cats.items() if any(p in t for p in pal)]
    return out or ["outros"]


def resumo_comparacao(cmp: dict, cats: dict, maximo: int = 14) -> dict:
    """Conta frases novas, removidas e alteradas por categoria e lista as primeiras mudanças com a categoria de cada uma."""
    cont: dict = {}
    itens = []
    for b in cmp.get("blocos", []):
        if b["tipo"] == "igual":
            continue
        txt = b.get("texto") or " ".join(p[1] for p in b.get("palavras", []) if p[0] in ("=", "+"))
        cs = categorias(txt, cats)
        for c in cs:
            cont.setdefault(c, {"nova": 0, "removida": 0, "alterada": 0})[b["tipo"]] += 1
        if len(itens) < maximo:
            itens.append({**b, "categorias": cs})
    return {"semelhanca": cmp.get("semelhanca"), "por_categoria": cont, "mudancas": itens,
            "n_mudancas": sum(1 for b in cmp.get("blocos", []) if b["tipo"] != "igual")}


def _media_movel(serie: list, n: int) -> list:
    v = [x["pontuacao"] for x in serie]
    out = []
    for i in range(len(v)):
        w = [x for x in v[max(0, i - n + 1):i + 1] if x is not None]
        out.append(_r(sum(w) / len(w), 3) if len(w) == min(n, i + 1) and w else None)
    return out


def bancos_centrais(pm: dict | None = None, pasta: Path = DADOS, conf: dict | None = None) -> dict:
    """Monitor dos textos do Copom e do Fed: tom, média móvel e o que mudou por tema em cada documento."""
    import politica_monetaria as pmod
    c = conf or cfg()
    bc = c["bancos_centrais"]
    cats, n_mm = bc["categorias"], bc["media_movel_docs"]
    out = {"sobre": bc["_sobre"], "categorias": list(cats), "categorias_palavras": cats, "lexico_fed": bc["lexico_fed"]}
    cop = (pm or {}).get("copom") if pm else None
    if cop is None:
        try:
            cop = pmod.copom(pasta, json.loads(pmod.CONF.read_text(encoding="utf-8")))
        except Exception as e:  # noqa: BLE001
            print(f"research: monitor do Copom indisponível ({e})")
            cop = {}
    com = cop.get("comunicados") or []
    serie = cop.get("tom") or []
    co = {"tom": serie, "media_movel": _media_movel(serie, n_mm), "fonte": cop.get("textos_fonte"), "link": "brasil.html#monetaria"}
    if com:
        u = com[-1]
        co["ultimo"] = {"reuniao": u["reuniao"], "data": u["data"], "titulo": u["titulo"], "tom": u["tom"], "anterior": u.get("anterior")}
        if u.get("comparacao"):
            co["ultimo"]["resumo"] = resumo_comparacao(u["comparacao"], cats)
    atas = cop.get("atas") or []
    if atas:
        a = atas[-1]
        co["ata"] = {"reuniao": a["reuniao"], "data": a.get("publicada") or a["data"], "titulo": a["titulo"], "tom": a["tom"], "url": a.get("url_pdf")}
        if a.get("comparacao"):
            co["ata"]["resumo"] = resumo_comparacao(a["comparacao"], cats)
    out["copom"] = co
    fed = {"fonte": None, "comunicados": [], "atas": []}
    if (pasta / "macro" / "fomc_textos.json").exists():
        d = json.loads((pasta / "macro" / "fomc_textos.json").read_text(encoding="utf-8"))
        # textos guardados antes de 18/12/2026 vieram com a codificação trocada e restos de HTML: limpa na leitura, sem mexer no arquivo
        from fomc_textos import reparar
        for chave in ("comunicados", "atas"):
            for x in (d.get(chave) or {}).values():
                x["texto"], x["titulo"] = reparar(x.get("texto", "")), reparar(x.get("titulo") or "")
        lex = bc["lexico_fed"]
        fed["fonte"], fed["atualizado"] = d.get("fonte"), d.get("atualizado")
        cs = sorted(d.get("comunicados", {}).items())
        serie_f = []
        for k, x in cs:
            t = pmod.tom(x["texto"], lex)
            serie_f.append({"data": k, "pontuacao": t["pontuacao"], "n_aperto": t["n_aperto"], "n_afrouxamento": t["n_afrouxamento"]})
        fed["tom"], fed["media_movel"] = serie_f, _media_movel(serie_f, n_mm)
        for i, (k, x) in enumerate(cs[-6:]):
            j = len(cs) - min(6, len(cs)) + i
            item = {"data": k, "titulo": x.get("titulo"), "url": x.get("url"), "texto": x["texto"], "tom": pmod.tom(x["texto"], lex)}
            if j > 0:
                ant = cs[j - 1]
                cmp = pmod.comparar(ant[1]["texto"], x["texto"])
                item["anterior"] = ant[0]
                item["comparacao"] = cmp
                item["resumo"] = resumo_comparacao(cmp, cats)
            fed["comunicados"].append(item)
        at = sorted(d.get("atas", {}).items())
        for i, (k, x) in enumerate(at[-4:]):
            j = len(at) - min(4, len(at)) + i
            item = {"data": k, "titulo": x.get("titulo"), "url": x.get("url"), "tom": pmod.tom(x["texto"], lex), "paragrafos": len(x["texto"].split("\n"))}
            if j > 0:
                cmp = pmod.comparar(at[j - 1][1]["texto"], x["texto"])
                item["anterior"] = at[j - 1][0]
                item["resumo"] = resumo_comparacao(cmp, cats, maximo=20)
            fed["atas"].append(item)
    out["fed"] = fed
    return out


# ------------------------------------------------------------------ assistente: consultas prontas
def _nivel(s: pd.Series, d) -> float | None:
    r = vg.ref_ate(s, pd.Timestamp(d), folga_dias=10)
    return r[1] if r else None


def _hac_beta(y: np.ndarray, x: np.ndarray, lags: int = 3) -> tuple[float, float, float]:
    """Inclinação de MQO com erro-padrão de Newey-West (núcleo de Bartlett). Devolve (beta, erro-padrão, t)."""
    X = np.column_stack([np.ones_like(x), x])
    XtX_inv = np.linalg.inv(X.T @ X)
    b = XtX_inv @ X.T @ y
    e = y - X @ b
    S = (X * e[:, None]).T @ (X * e[:, None])
    for L in range(1, lags + 1):
        w = 1 - L / (lags + 1)
        G = (X[L:] * e[L:, None]).T @ (X[:-L] * e[:-L, None])
        S += w * (G + G.T)
    V = XtX_inv @ S @ XtX_inv
    se = float(math.sqrt(V[1, 1]))
    return float(b[1]), se, float(b[1] / se) if se else float("nan")


def consulta_ntnb_cortes(S: Series, pasta: Path = DADOS) -> dict:
    """Consulta pronta: retorno das NTN-Bs contra o CDI em cada ciclo de corte da Selic."""
    import politica_monetaria as pmod
    c = pmod.decisoes(pasta)
    cic = [x for x in pmod.ciclos(c) if x["direcao"] == "corte"]
    ser = {k: S.ler({"ql": k})[0] for k in ("imab", "imab5mais", "irfm", "cdi")}
    ini_dados = max(s.index[0] for s in ser.values())
    ult = min(s.index[-1] for s in ser.values())
    linhas, exc = [], []
    for x in cic:
        a, b = pd.Timestamp(x["inicio"]), pd.Timestamp(x["fim"])
        if a < ini_dados:
            continue
        em_curso = x is cic[-1] and c.var_bps.iloc[-1] <= 0 and (ult - b).days < 120 and c.var_bps[c.var_bps != 0].iloc[-1] < 0
        if em_curso:
            b = ult
        r = {}
        for k, s in ser.items():
            v0, v1 = _nivel(s, a), _nivel(s, b)
            r[k] = None if v0 is None or v1 is None else (v1 / v0 - 1) * 100
        if r["cdi"] is None or r["imab"] is None:
            continue
        e = ((1 + r["imab"] / 100) / (1 + r["cdi"] / 100) - 1) * 100
        exc.append(e)
        linhas.append([f"{_fd(a)} a {_fd(b)}" + (" (em curso)" if em_curso else ""), f"{_br(x['selic_inicio'] or 0, 2)}% → {_br(x['selic_fim'], 2)}%",
                       x["decisoes"], _r(r["imab"], 1), _r(r["imab5mais"], 1), _r(r["irfm"], 1), _r(r["cdi"], 1), _r(e, 1)])
    ganhou = sum(1 for e in exc if e > 0)
    resp = (f"Em {len(exc)} ciclos de corte da Selic com dados dos quatro índices (desde {_fd(ini_dados)}), o IMA-B rendeu mais que o CDI em {ganhou}. "
            f"O excesso sobre o CDI, do primeiro ao último corte, teve mediana de {_br(float(np.median(exc)), 1)} p.p." if exc else "Não há ciclos de corte com dados suficientes.")
    return {"id": "ntnb_cortes", "pergunta": "O que aconteceu com as NTN-Bs durante os últimos ciclos de redução da Selic?",
            "palavras": ["ntn-b", "ntnb", "ima-b", "imab", "corte", "cortes", "reducao", "ciclo", "afrouxamento", "selic"],
            "resposta": resp, "tipo_resposta": "fato calculado",
            "tabela": {"colunas": ["Ciclo (1º ao último corte)", "Selic", "Cortes", "IMA-B (%)", "IMA-B 5+ (%)", "IRF-M (%)", "CDI (%)", "IMA-B menos CDI (p.p.)"], "linhas": linhas},
            "fontes": ["Banco Central: decisões do Copom (copom.csv) e meta da Selic (SGS 432)", "ANBIMA: índices IMA-B, IMA-B 5+ e IRF-M", "Banco Central: CDI (SGS 12)"],
            "metodologia": "Ciclo de corte = sequência de reduções da Selic; manutenções no meio não encerram o ciclo, só uma alta (mesma regra do monitor do Copom). Retorno de cada índice = variação do número-índice entre o dia do primeiro e o do último corte. Excesso = (1 + retorno do IMA-B) ÷ (1 + retorno do CDI) − 1.",
            "periodo": f"{_fd(ini_dados)} a {_fd(ult)}",
            "limitacoes": ["Poucos ciclos: o resultado descreve o passado e não permite generalizar.", "O começo do ciclo é a data da decisão; os juros futuros costumam antecipar os cortes, então parte do ganho pode ter vindo antes.",
                           "Retornos brutos, sem custos nem impostos.", "Ciclos de duração muito diferente; compare também o número de cortes."],
            "links": [["Estudo completo no Quant Lab (ativos em ciclos monetários)", "academia.html?ql=ciclos_monetarios#quantlab"], ["Monitor do Copom", "brasil.html#monetaria"]],
            "aulas": ["rf-duration", "m-transmissao"]}


def consulta_fiscal_di(S: Series) -> dict:
    """Consulta pronta: relação entre as revisões do primário no Focus e o DI de 10 anos (regressão mensal, erro de Newey-West)."""
    di, _ = S.ler({"ql": "di10a"})
    fp, _ = S.ler({"ql": "focus_primario"})
    m_di = di.resample("ME").last()
    m_fp = fp.resample("ME").last()
    d = pd.concat([m_di.diff() * 100, m_fp.diff()], axis=1, keys=["ddi", "dfp"], sort=True).dropna()
    # em janeiro o "ano seguinte" do Focus muda de ano: a variação mistura dois horizontes e fica de fora
    d = d[d.index.month != 1]
    linhas = []
    if len(d) < 24:
        return {"id": "fiscal_di", "pergunta": "Como as revisões fiscais se relacionam com o DI longo?", "resposta": "Dados insuficientes.", "palavras": ["fiscal"],
                "tabela": {"colunas": [], "linhas": []}, "fontes": [], "metodologia": "", "periodo": "", "limitacoes": [], "links": [], "aulas": []}
    def bloco(x, nome):
        b, se, t = _hac_beta(x.ddi.values, x.dfp.values)
        return [nome, len(x), _r(float(np.corrcoef(x.ddi, x.dfp)[0, 1]), 2), _r(b, 0), _r(t, 1)]
    linhas.append(bloco(d, f"Tudo ({d.index[0]:%m/%Y} a {d.index[-1]:%m/%Y})"))
    for ini, fim, nome in (("2015-01", "2019-12", "2015 a 2019"), ("2020-01", "2022-12", "2020 a 2022"), ("2023-01", "2100-01", "2023 em diante")):
        x = d[(d.index >= ini) & (d.index <= pd.Timestamp(fim) + pd.offsets.MonthEnd(0))]
        if len(x) >= 18:
            linhas.append(bloco(x, nome))
    b, se, t = _hac_beta(d.ddi.values, d.dfp.values)
    piores = d.sort_values("dfp").head(5)
    corr = float(np.corrcoef(d.ddi, d.dfp)[0, 1])
    if abs(t) >= 2 and b < 0:
        resp = (f"Nos meses em que a mediana do Focus para o primário do ano seguinte piorou 1 p.p. do PIB, o DI de 10 anos subiu em média {_br(-b, 0)} bps no mesmo mês "
                f"(estatística t de {_br(t, 1)} com erro-padrão robusto). Correlação das variações mensais: {_br(corr, 2)}.")
    else:
        resp = (f"No período todo, a relação mês a mês entre revisões do primário esperado e o DI de 10 anos não é estatisticamente clara: inclinação de {_br(b, 0)} bps por p.p. do PIB, "
                f"estatística t de {_br(t, 1)} (abaixo de 2 em módulo) e correlação de {_br(corr, 2)}. Os subperíodos e os meses de maior piora estão na tabela; "
                "o estudo do Quant Lab testa a relação com controles e defasagens.")
    return {"id": "fiscal_di", "pergunta": "Como as revisões fiscais se relacionam com o DI longo?",
            "palavras": ["fiscal", "primario", "revisao", "revisoes", "divida", "di longo", "di10", "juros longos", "arcabouco"],
            "resposta": resp, "tipo_resposta": "estatística descritiva (associação, não causalidade)",
            "tabela": {"colunas": ["Período", "Meses", "Correlação", "Inclinação (bps por p.p.)", "Estatística t (Newey-West, 3 defasagens)"], "linhas": linhas},
            "tabela2": {"titulo": "Os 5 meses de maior piora do primário esperado", "colunas": ["Mês", "Revisão do primário (p.p. do PIB)", "Variação do DI 10 anos (bps)"],
                        "linhas": [[f"{i:%m/%Y}", _r(r.dfp, 2), _r(r.ddi, 0)] for i, r in piores.iterrows()]},
            "fontes": ["Banco Central: Focus, mediana do resultado primário para o ano seguinte", "B3: ajustes do DI1, prazo constante de 10 anos interpolado pelo site"],
            "metodologia": "Variação mensal (último dado de cada mês) da mediana do Focus para o primário do ano seguinte, em p.p. do PIB (positivo = melhora), contra a variação mensal do DI de 10 anos em bps. Janeiros ficam de fora, porque o horizonte do Focus muda de ano. Regressão por mínimos quadrados com erro-padrão de Newey-West (3 defasagens).",
            "periodo": f"{d.index[0]:%m/%Y} a {d.index[-1]:%m/%Y}",
            "limitacoes": ["Associação no mesmo mês, não prova de causa: outros choques mexem nos dois ao mesmo tempo.", "O DI de 10 anos só existe na base desde 2015.",
                           "A expectativa do primário muda de horizonte na virada do ano; por isso janeiro foi excluído, o que tira 1 mês de cada ano da amostra.", "Amostra pequena para os subperíodos."],
            "links": [["Estudo no Quant Lab (revisões fiscais × juros longos, com controles)", "academia.html?ql=fiscal_juros#quantlab"], ["Página Fiscal", "fiscal.html"]],
            "aulas": ["fi-sustentabilidade", "q-correlacao-regressao"]}


def consulta_divergencia(S: Series, lim_di: float = 50, lim_us: float = 25) -> dict:
    """Consulta pronta: períodos em que o DI e o Treasury de 10 anos andaram em sentidos opostos em 3 meses, acima dos limites em bps."""
    di, _ = S.ler({"ql": "di10a"})
    us, _ = S.ler({"ql": "ust10"})
    m = pd.concat([di.resample("ME").last(), us.resample("ME").last()], axis=1, keys=["di", "us"], sort=True).dropna()
    d3 = (m.diff(3) * 100).dropna()
    div = d3[(np.sign(d3.di) != np.sign(d3.us)) & (d3.di.abs() >= lim_di) & (d3.us.abs() >= lim_us)]
    periodos, atual = [], None
    for t, r in div.iterrows():
        if atual and (t.to_period("M") - atual["fim"].to_period("M")).n <= 1:
            atual["fim"], atual["meses"] = t, atual["meses"] + [r]
        else:
            if atual:
                periodos.append(atual)
            atual = {"ini": t, "fim": t, "meses": [r]}
    if atual:
        periodos.append(atual)
    linhas = []
    for p in periodos:
        a = p["ini"] - pd.offsets.MonthEnd(3)
        ddi = (m.di.loc[p["fim"]] - m.di.loc[a]) * 100 if a in m.index else None
        dus = (m.us.loc[p["fim"]] - m.us.loc[a]) * 100 if a in m.index else None
        linhas.append([f"{a:%m/%Y} a {p['fim']:%m/%Y}", _r(ddi, 0), _r(dus, 0), "DI subiu e Treasury caiu" if (ddi or 0) > 0 else "DI caiu e Treasury subiu"])
    dm = (m.diff() * 100).dropna()
    corr12 = dm.di.rolling(12).corr(dm.us).dropna()
    resp = (f"Com a regra usada (variações de 3 meses em sentidos opostos, de pelo menos {int(lim_di)} bps no DI de 10 anos e {int(lim_us)} bps no Treasury de 10 anos), "
            f"houve {len(periodos)} períodos de divergência entre {m.index[0]:%m/%Y} e {m.index[-1]:%m/%Y}. "
            + (f"A correlação das variações mensais nos últimos 12 meses está em {_br(float(corr12.iloc[-1]), 2)} (de −1 a +1)." if len(corr12) else ""))
    return {"id": "divergencia_juros", "pergunta": "Quais períodos apresentaram divergência entre juros brasileiros e americanos?",
            "palavras": ["divergencia", "treasury", "treasuries", "americanos", "eua", "juros brasileiros", "juros americanos", "descolamento", "descolou", "di10"],
            "resposta": resp, "tipo_resposta": "fato calculado com regra fixa",
            "tabela": {"colunas": ["Período (3 meses antes ao fim)", "DI 10 anos (bps)", "Treasury 10 anos (bps)", "Sentido"], "linhas": linhas},
            "serie_corr": [[t.strftime("%Y-%m"), _r(v, 2)] for t, v in corr12.items()],
            "fontes": ["B3: ajustes do DI1, prazo constante de 10 anos interpolado pelo site", "FRED (Fed de St. Louis): Treasury de 10 anos (DGS10)"],
            "metodologia": f"Último dado de cada mês. Divergência = variação de 3 meses com sinais opostos e tamanho mínimo de {int(lim_di)} bps no DI e {int(lim_us)} bps no Treasury; meses seguidos formam um período. Correlação móvel de 12 meses das variações mensais.",
            "periodo": f"{m.index[0]:%m/%Y} a {m.index[-1]:%m/%Y}",
            "limitacoes": ["Os limites de 50 e 25 bps são escolhas do site; outros limites mudam a lista.", "O DI de 10 anos só existe na base desde 2015.",
                           "Divergência não explica a causa; veja as manchetes e os comunicados de cada época."],
            "links": [["Estudo no Quant Lab (Treasuries × juros brasileiros)", "academia.html?ql=treasuries_juros#quantlab"], ["Curva de juros", "juros.html"]],
            "aulas": ["in-liquidez", "rf-curva"]}


def consulta_regimes(ip: dict | None) -> dict:
    """Consulta pronta: retorno das classes de ativo em cada regime macro do Brasil."""
    reg = (ip or {}).get("regimes")
    if not reg:
        try:
            import indicadores_proprios as ipm
            reg = ipm.regimes()
        except Exception as e:  # noqa: BLE001
            print(f"research: regimes indisponíveis ({e})")
            reg = {}
    ret = reg.get("retornos") or {}
    ativos = ret.get("ativos", [])
    linhas = []
    for l in ret.get("tabela", []):
        lin = [l["regime"], l["meses"]]
        for a in ativos:
            x = l["ativos"].get(a)
            lin.append(None if not x else x["anual"] if a == "CDI" else x["sobre_cdi"])
        linhas.append(lin)
    melhor = []
    for l in ret.get("tabela", []):
        # cada classe tem um início (IDA em 2009, 80/20 em 2008): só o retorno contra o CDI dos mesmos meses é comparável entre elas
        xs = [(a, l["ativos"][a]["sobre_cdi"]) for a in ativos if l["ativos"].get(a) and a != "CDI" and l["ativos"][a]["sobre_cdi"] is not None]
        if xs:
            a, v = max(xs, key=lambda z: z[1])
            melhor.append(f"{l['regime']}: {a} ({'+' if v > 0 else ''}{_br(v, 1)}% ao ano além do CDI, em {l['ativos'][a]['n']} meses)")
    p = reg.get("parametros", {})
    return {"id": "regimes", "pergunta": "Como os ativos se comportaram durante diferentes regimes macroeconômicos?",
            "palavras": ["regime", "regimes", "estagflacao", "reflacao", "goldilocks", "recessao", "ciclo economico", "ativos", "comportaram"],
            "resposta": ("Melhor classe em cada regime do Brasil, em retorno anualizado contra o CDI dos mesmos meses: " + "; ".join(melhor) + ".") if melhor else "Tabela de regimes indisponível.",
            "tipo_resposta": "fato calculado (regimes classificados pelo site)",
            "tabela": {"colunas": ["Regime", "Meses"] + [f"{a} (% ao ano)" if a == "CDI" else f"{a} − CDI" for a in ativos], "linhas": linhas},
            "fontes": ["OCDE: indicador antecedente do Brasil", "BIS: inflação ao consumidor", "ANBIMA, B3 e Yahoo Finance (fonte não oficial) para os retornos"],
            "metodologia": (f"Regime do mês pela direção do indicador antecedente da OCDE (atividade) e da inflação em 12 meses, com limiares de {str(p.get('limiar_atividade')).replace('.', ',')} e {str(p.get('limiar_inflacao')).replace('.', ',')} "
                            f"e persistência de {p.get('persistencia_meses')} meses; o retorno usa o regime conhecido {p.get('defasagem_publicacao_meses')} meses antes (defasagem de publicação). Desde {p.get('desde')}."),
            "periodo": f"desde {p.get('desde')}" if p.get("desde") else "",
            "limitacoes": ["Alguns regimes têm poucos meses; nesses casos a média é instável.",
                           "As classes começam em datas diferentes (IDA em 2009, Índice 80/20 em 2008): a coluna Meses conta o regime inteiro, e cada classe é comparada com o CDI só nos meses em que existe.", "Classificação feita depois dos fatos, com dados revisados.",
                           "Colunas \"− CDI\": retorno da classe menos o do CDI nos mesmos meses, em pontos percentuais ao ano.", "Retornos brutos, sem custos nem impostos.", "O passado não garante o comportamento futuro."],
            "links": [["Indicadores do site (regimes)", "brasil.html#indicadores"], ["NTN-Bs em regimes no Quant Lab", "academia.html?ql=ntnb_regimes#quantlab"]],
            "aulas": ["f-ciclos", "inv-macroalocacao"]}


def assistente(ip: dict | None = None, pasta: Path = DADOS) -> dict:
    """Roda as consultas prontas e junta os estudos do Quant Lab; a consulta que falhar fica fora, com o erro no log."""
    S = Series(pasta)
    cons = []
    for f in (lambda: consulta_ntnb_cortes(S, pasta), lambda: consulta_fiscal_di(S), lambda: consulta_divergencia(S), lambda: consulta_regimes(ip)):
        try:
            cons.append(f())
        except Exception as e:  # noqa: BLE001
            import traceback
            traceback.print_exc()
            print(f"research: consulta não calculada ({e})")
    estudos = []
    try:
        q = json.loads((RAIZ / "config" / "quantlab.json").read_text(encoding="utf-8"))
        for e in q.get("estudos", []):
            estudos.append({"id": e["id"], "nome": e["nome"], "pergunta": e["pergunta"], "link": f"academia.html?ql={e['id']}#quantlab"})
    except Exception as e:  # noqa: BLE001
        print(f"research: estudos do Quant Lab indisponíveis ({e})")
    return {"consultas": cons, "estudos": estudos, "gerado": datetime.now(BRT).strftime("%Y-%m-%d %H:%M"),
            "aviso": "As respostas são consultas prontas, calculadas por regras fixas sobre os dados do site. A busca só escolhe a consulta mais parecida com a pergunta; não há IA interpretando o texto. Perguntas sem consulta pronta levam aos estudos do Quant Lab."}


# ------------------------------------------------------------------ página
def montar(ip: dict | None = None, pm: dict | None = None, visao: dict | None = None, hoje: date | None = None) -> dict:
    """Monta o bloco Research: briefing, bancos centrais, assistente e arquivo de edições."""
    c = cfg()
    b = briefing(hoje, visao=visao)
    rev = revisao()
    b["notas_editor"] = rev.get("notas", {}).get(b["data"], [])
    out = {"versao": c["versao"], "briefing": b, "arquivo": arquivo()}
    try:
        out["bc"] = bancos_centrais(pm)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        out["bc"] = {"erro": str(e)}
    out["assistente"] = assistente(ip)
    return out


def main() -> int:
    r = salvar()
    print(f"Research: briefing salvo em {r['arquivo']} ({'nova versão' if r['nova_versao'] else 'sem mudança'}; {r['versoes']} versões)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
