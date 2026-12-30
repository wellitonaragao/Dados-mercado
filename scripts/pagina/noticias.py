"""Notícias da página principal e o filtro de assuntos que não entram no site."""
from __future__ import annotations

import json
import os

import pandas as pd

from comum import DADOS, bloco


def fora_do_tema(textos) -> "pd.Series":
    """Verdadeiro nas linhas sobre fundo de pensão, plano de benefício ou entidade, que não entram no site (pedido de 24/12/2026)."""
    from ultimas_noticias import BLOQUEIO
    return textos.fillna("").map(lambda t: bool(BLOQUEIO.search(str(t))))


@bloco("últimas notícias", so_avisa=True)
def noticias() -> dict:
    """Últimas notícias do carrossel do Resumo. A página lê o arquivo do ramo "noticias" (atualizado de hora em hora por
    .github/workflows/noticias.yml); esta cópia entra na página para o caso de o arquivo não abrir. Ordem: arquivo local,
    arquivo do ramo no GitHub e, se nenhum existir, as manchetes já coletadas (política e leituras), sem foto."""
    loc = DADOS / "noticias" / "ultimas.json"
    if loc.exists():
        return {**json.loads(loc.read_text(encoding="utf-8")), "origem": "arquivo"}
    repo = os.environ.get("GITHUB_REPOSITORY") or "wellitonaragao/Dados-mercado"
    try:
        import requests
        r = requests.get(f"https://raw.githubusercontent.com/{repo}/noticias/ultimas.json", timeout=15)
        if r.ok:
            return {**r.json(), "origem": "ramo"}
    except Exception as e:  # noqa: BLE001
        print(f"  aviso: últimas notícias do ramo não lidas ({e})")
    itens = []
    lim = (pd.Timestamp.today() - pd.Timedelta(days=3)).strftime("%Y-%m-%d")
    pol = DADOS / "politica" / "noticias.csv"
    if pol.exists():
        x = pd.read_csv(pol, dtype=str).fillna("")
        x = x[(x.data >= lim) & x.fonte.isin(["g1", "Valor"]) & (x.tema != "") & ~fora_do_tema(x.titulo)]
        itens += [{"titulo": r.titulo, "link": r.link, "fonte": r.fonte, "tema": "politica", "quando": f"{r.data}T{r.hora or '12:00'}-03:00", "imagem": None}
                  for r in x.itertuples()]
    lei = DADOS / "cenario" / "leituras.csv"
    if lei.exists():
        x = pd.read_csv(lei, dtype=str).fillna("")
        x = x[(x.data >= lim) & x.fonte.isin(["Valor Econômico", "g1 – Economia", "FGV IBRE – Blog"]) & ~fora_do_tema(x.titulo)]
        nome = {"Valor Econômico": "Valor", "g1 – Economia": "g1", "FGV IBRE – Blog": "FGV IBRE"}
        itens += [{"titulo": r.titulo, "link": r.link, "fonte": nome[r.fonte], "tema": "mercado", "quando": f"{r.data}T12:00-03:00", "imagem": None, "so_dia": True}
                  for r in x.itertuples()]
    itens = sorted({i["link"]: i for i in itens if str(i["link"]).startswith("http")}.values(), key=lambda i: i["quando"], reverse=True)[:18]
    return {"atualizado": None, "itens": itens, "origem": "coleta diária"} if itens else {}
