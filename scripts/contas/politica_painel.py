"""Monta os dados da página Política a partir de dados/politica (gerados por politica.py)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
from datetime import date, timedelta

import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
P = RAIZ / "dados" / "politica"
DIAS_VOTACOES = 45
DIAS_NOTICIAS = 21


def _ler_json(nome, padrao):
    c = P / nome
    return json.loads(c.read_text(encoding="utf-8")) if c.exists() else padrao


def _csv(nome) -> pd.DataFrame:
    c = P / nome
    return pd.read_csv(c, dtype=str).fillna("") if c.exists() else pd.DataFrame()


def _num(v):
    try:
        f = float(v)
        return int(f) if f.is_integer() else round(f, 1)
    except (TypeError, ValueError):
        return None


def montar() -> dict:
    """Dados da página Política: pauta, propostas, votações, atuação e notícias, lidos do que a coleta guardou."""
    if not P.exists():
        return {}
    resumo = _ler_json("resumo.json", {})
    pauta = _ler_json("pauta.json", {"itens": []})
    propostas = _ler_json("propostas.json", [])
    vot = _csv("votacoes.csv")
    hoje = date.today()
    out: dict = {"atualizado": resumo.get("atualizado", ""), "ano": resumo.get("ano"), "pauta": pauta, "propostas": propostas}
    if len(vot):
        vot = vot.sort_values(["data", "casa"])
        out["votacoes_ano"] = {c: int((vot.casa == c).sum()) for c in ("Câmara", "Senado")}
        # [mês, Câmara, Senado, com tema de mercado, Câmara com tema, Senado com tema]
        out["votacoes_mes"] = [[m, int((g.casa == "Câmara").sum()), int((g.casa == "Senado").sum()), int((g.tema != "").sum()),
                                int(((g.casa == "Câmara") & (g.tema != "")).sum()), int(((g.casa == "Senado") & (g.tema != "")).sum())]
                               for m, g in vot.groupby(vot.data.str[:7])]
        rec = vot[vot.data >= (hoje - timedelta(days=DIAS_VOTACOES)).isoformat()]
        out["votacoes"] = [[r.casa, r.data, r["item"], r.descricao[:260], r.ementa[:260], r.aprovada, _num(r.sim), _num(r.nao), r.tema, r.link]
                           for _, r in rec.iloc[::-1].iterrows()]
    for casa, arq in (("camara", "atuacao_camara.csv"), ("senado", "atuacao_senado.csv")):
        a = _csv(arq)
        if len(a):
            cols = ["nome", "partido", "uf", "votacoes", "votou", "presenca", "propostas", "relatorias", "discursos"] + (["justificadas"] if "justificadas" in a else [])
            out[casa] = {"cols": cols, "linhas": [[r[c] if c in ("nome", "partido", "uf") else _num(r[c]) for c in cols] for _, r in a.iterrows()]}
    n = _csv("noticias.csv")
    if len(n):
        from politica import tema_noticia
        from ultimas_noticias import BLOQUEIO
        n = n[~n.titulo.fillna("").map(lambda t: bool(BLOQUEIO.search(t)))]  # fundo de pensão fica fora do site
        n = n[n.data >= (hoje - timedelta(days=DIAS_NOTICIAS)).isoformat()].sort_values(["data", "hora"], ascending=False)
        n["tema"] = n.titulo.map(tema_noticia)  # refeito aqui: as guardadas até 24/12/2026 tinham o tema tirado também do resumo do feed
        n = pd.concat([n.head(400), n[400:][n.tema[400:] != ""]])  # as com tema entram todas, para o filtro cobrir as três semanas
        out["noticias"] = [[r.data, r.hora, r.fonte, r.titulo, r.link, r.tema] for _, r in n.iterrows()]
    return out


if __name__ == "__main__":
    d = montar()
    print({k: (len(v) if hasattr(v, "__len__") else v) for k, v in d.items()})
