"""Resumo automático da política: notícias, votações e pauta dos últimos dias, e os projetos que andaram depois do texto."""
from __future__ import annotations

import re

import pandas as pd

from comum import bloco


RE_PROJETO = re.compile(r"\b(PEC|PLP|PLN|PL|MPV?|PDL|PRS) ([\d.]+)/(\d{4})")


def andou_depois(pol: dict, ap: dict) -> list:
    """Projetos acompanhados no texto que foram a voto, sancionados ou vetados no dia do texto ou depois dele: [item, casa, data, situação].
    O texto da página é escrito uma vez por dia; em 21/12/2026 ele dizia "pode votar hoje" de um projeto já aprovado.
    Câmara e Senado dão ids diferentes ao mesmo projeto, e um cartão pode juntar dois: vale o id ou o número citado no cartão.
    atalho: voto do mesmo dia que o texto já conta também aparece; some quando o texto guardar a hora."""
    chave = lambda m: (m[1].replace("MPV", "MP"), m[2].replace(".", ""), m[3])  # noqa: E731
    projetos = (ap or {}).get("projetos", [])
    texto, ids = (ap or {}).get("atualizado_em") or "9999", {str(p["id"]): p.get("item") for p in projetos if p.get("id")}
    citados = {chave(m): m[0] for p in projetos for m in RE_PROJETO.finditer(p.get("item") or "")}
    out = []
    for x in pol.get("propostas") or []:
        datas = [e["data"] for e in x.get("eventos") or []]
        datas += [p["data"] for p in x.get("passos") or [] if re.search(r"sancionad|promulgad|vetad", p.get("passo") or "", re.I)]
        m = RE_PROJETO.search(x.get("item") or "")
        nome = citados.get(chave(m)) if m else None  # como está no cartão, para a página achar o cartão
        if (nome or str(x.get("id")) in ids) and datas and max(datas) >= texto:
            s = (x.get("situacao") or "").strip()
            out.append([nome or ids[str(x["id"])] or x["item"], x["casa"], max(datas), s.capitalize() if s.isupper() else s])
    return out


@bloco("resumo da política")
def politica_recente(pol: dict, ap: dict) -> dict:
    """Resumo automático da política para o Resumo e para a aba Em evidência: notícias com tema econômico dos últimos 3 dias,
    votações dos últimos 7 dias e a pauta dos próximos dias (tudo da coleta diária), mais a manchete e a síntese escritas."""
    def curto(t: str, n: int = 150) -> str:
        t = " ".join(str(t or "").split())
        return t if len(t) <= n else t[:n].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    nots = [n for n in pol.get("noticias", []) if len(n) > 5 and n[5]]
    if not nots:
        return {}
    ult = max(n[0] for n in pol.get("noticias", []))
    lim3 = (pd.Timestamp(ult) - pd.Timedelta(days=3)).strftime("%Y-%m-%d")
    lim7 = (pd.Timestamp(ult) - pd.Timedelta(days=7)).strftime("%Y-%m-%d")
    vistos, noticias = set(), []
    for n in sorted(nots, key=lambda x: (x[0], x[1]), reverse=True):
        if n[0] < lim3 or n[3] in vistos:
            continue
        vistos.add(n[3]); noticias.append(n[:6])
    vot, vv = [], set()
    for v in pol.get("votacoes", []):
        if v[1] >= lim7 and ("provad" in v[3] or "ejeitad" in v[3]) and (v[0], v[2]) not in vv:
            vv.add((v[0], v[2])); vot.append([v[0], v[1], v[2], v[3], curto(v[4], 180), v[-1] if str(v[-1]).startswith("http") else ""])
    acomp = {str(x.get("id")) for x in (ap or {}).get("projetos", []) if x.get("id")}
    itens_ap = " | ".join(str(x.get("item", "")) for x in (ap or {}).get("projetos", []))
    peso = lambda i: (0 if str(i.get("id")) in acomp or (i.get("item") and i["item"] in itens_ap) else 1 if str(i.get("item", "")).split(" ")[0] in ("PEC", "PLN", "PLP", "MPV") else 2)  # noqa: E731
    pauta, pv = [], set()
    cand = [i for i in (pol.get("pauta") or {}).get("itens", []) if i.get("data", "") >= ult and i.get("tema") and i.get("situacao") not in ("Cancelada", "Suspensa")]
    for i in sorted(cand, key=lambda x: (peso(x), x.get("data", ""), x.get("hora") or "")):
        if i.get("item") not in pv:
            pv.add(i.get("item")); pauta.append([i["data"], i["casa"], i["item"], i.get("apelido") or curto(i.get("ementa")), i.get("tema"), i.get("link") or ""])
    sint = (ap or {}).get("sintese") or ""
    return {"atualizado": pol.get("atualizado"), "texto_em": (ap or {}).get("atualizado_em"), "manchete": (ap or {}).get("manchete"),
            "sintese": sint, "resumo_mercado": (ap or {}).get("resumo_mercado") or [], "agenda": (ap or {}).get("agenda") or [],
            "noticias": noticias[:8], "votacoes": vot[:6], "pauta": pauta[:8], "depois": andou_depois(pol, ap)}
