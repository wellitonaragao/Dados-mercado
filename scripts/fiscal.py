"""Coleta para a página Fiscal.

- Tesouro Transparente (CKAN): Resultado do Tesouro Nacional (série histórica mensal, valores constantes pelo IPCA)
  e estoque da Dívida Pública Federal por título e vencimento (composição, prazo e vencimentos em 12 meses).
- Notícias: feeds RSS públicos da Agência Brasil (Economia, licença Creative Commons), Agência Senado e Agência
  Câmara (Economia), filtrados por palavras-chave fiscais (FORTES e FRACAS abaixo). Guarda só título, fonte, data e link.
As séries do Banco Central (dívida, primário, juros, PIB) e o Focus fiscal são coletados em macro.py.
"""
from __future__ import annotations

import io
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path

import numpy as np
import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parents[1]
PASTA = RAIZ / "dados" / "fiscal"
CKAN = "https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id="
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
BR = timezone(timedelta(hours=-3))

FEEDS = {
    "Agência Brasil": "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml",
    "Agência Senado": "https://www12.senado.leg.br/noticias/feed/todasnoticias/RSS",
    "Agência Câmara": "https://www.camara.leg.br/noticias/rss/dinamico/ECONOMIA",
}
# Uma notícia entra se tiver ao menos uma palavra forte, ou duas fracas. O tema vem das palavras encontradas.
FORTES = {
    "Meta e arcabouço": ["arcabouço", "meta fiscal", "metas fiscais", "meta de resultado", "resultado primário", "superávit primário",
                         "déficit primário", "regra fiscal", "ajuste fiscal", "diretrizes orçamentárias", "ldo"],
    "Despesa": ["contingenciamento", "corte de gastos", "gastos públicos", "despesas obrigatórias", "precatório", "teto de gastos"],
    "Receita": ["arrecadação", "receita federal", "desoneração", "imposto de renda", "reforma tributária", "aumento de imposto"],
    "Dívida": ["dívida pública", "dívida bruta", "tesouro nacional", "títulos públicos", "grau de investimento", "agência de risco", "rating"],
    "Orçamento": ["orçamento", "ploa", "relatório bimestral", "crédito extraordinário", "lei orçamentária"],
}
FRACAS = ["gasto", "despesa", "emenda", "benefício", "bloqueio", "tribut", "imposto", "salário mínimo", "previdência", "bpc",
          "fiscal", "déficit", "superávit", "receita", "subsídio", "isenção"]


def _get(url: str) -> requests.Response:
    import time
    for i in range(4):
        try:
            r = requests.get(url, headers=CAB, timeout=120)
            if r.status_code == 200:
                return r
        except requests.RequestException:
            pass
        time.sleep(10 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url}")


def _recurso(pacote: str, filtro) -> str:
    rs = _get(CKAN + pacote).json()["result"]["resources"]
    for r in rs:
        if filtro(r):
            return r["url"]
    raise RuntimeError(f"recurso não encontrado em {pacote}")


# ---------------------------------------------------------------- Resultado do Tesouro Nacional
LINHAS_RTN = {"receita_total": "1. RECEITA TOTAL", "transferencias": "2. TRANSF", "receita_liquida": "3. RECEITA LÍQUIDA",
              "despesa_total": "4. DESPESA TOTAL", "beneficios_previdencia": "4.1  Benefícios Previdenciários",
              "pessoal": "4.2  Pessoal e Encargos", "outras_obrigatorias": "4.3  Outras Despesas Obrigatórias",
              "discricionarias": "4.4.2 Despesas Discricionárias", "primario": "5. RESULTADO PRIMÁRIO GOVERNO CENTRAL"}


def rtn() -> None:
    url = _recurso("resultado-do-tesouro-nacional", lambda r: r["format"].upper() == "XLSX" and "serie" in r["url"].lower())
    x = pd.ExcelFile(io.BytesIO(_get(url).content))
    partes = []
    for aba, tipo in (("1.1-A", "real"), ("1.1", "corrente")):
        df = pd.read_excel(x, aba, header=None)
        cab = df.iloc[4, 1:]
        rot = df[0].astype(str)
        for k, prefixo in LINHAS_RTN.items():
            i = rot[rot.str.strip().str.startswith(prefixo)].index
            if not len(i):
                continue
            v = pd.to_numeric(df.iloc[i[0], 1:], errors="coerce")
            partes.append(pd.DataFrame({"mes": pd.to_datetime(cab.values).strftime("%Y-%m-01"), "item": k, "tipo": tipo, "valor": v.values}))
        if tipo == "real":
            base = str(df.iloc[2, 0])
    out = pd.concat(partes).dropna()
    out["valor"] = out.valor.round(2)
    out.to_csv(PASTA / "rtn.csv", index=False)
    print(f"  RTN (Tesouro): {out.mes.min()[:7]} a {out.mes.max()[:7]}; valores reais em {base.split('-')[1].strip() if '-' in base else base}")


# ---------------------------------------------------------------- estoque da DPF
def _grupo(titulo: str, tipo: str) -> str:
    if "Extern" in tipo:
        return "Câmbio (dívida externa)"
    t = titulo.upper()
    if t.startswith("LFT"):
        return "Selic (LFT)"
    if t.startswith(("LTN", "NTN-F")):
        return "Prefixado (LTN e NTN-F)"
    if t.startswith(("NTN-B", "NTN-C")):
        return "Inflação (NTN-B)"
    return "Outros"


def dpf() -> None:
    url = _recurso("estoque-da-divida-publica-federal", lambda r: r["format"].upper() == "CSV")
    e = pd.read_csv(io.BytesIO(_get(url).content), sep=";", decimal=",", encoding="utf-8")
    e.columns = ["titulo", "vencimento", "valor", "quantidade", "mes", "carteira", "tipo"]
    e = e[e.carteira.str.strip() == "Mercado"].copy()  # DPF em poder do mercado (sem a carteira do Banco Central)
    e["mes"] = pd.to_datetime(e.mes, format="%m/%Y")
    e["venc"] = pd.to_datetime(e.vencimento, format="%d/%m/%Y", errors="coerce")
    e["grupo"] = [_grupo(t, p) for t, p in zip(e.titulo.astype(str), e.tipo.astype(str))]
    fim_mes = e.mes + pd.offsets.MonthEnd(0)
    e["anos"] = ((e.venc - fim_mes).dt.days / 365.25).clip(lower=0)
    comp = e.groupby(["mes", "grupo"]).valor.sum().unstack(fill_value=0)
    tot = comp.sum(axis=1)
    ind = pd.DataFrame({
        "total_bi": tot / 1e9,
        "prazo_medio_anos": e.groupby("mes").apply(lambda g: np.average(g.anos.fillna(0), weights=g.valor), include_groups=False),
        "vence_12m_pct": e[e.anos <= 1].groupby("mes").valor.sum().reindex(tot.index, fill_value=0) / tot * 100,
    })
    for g in comp.columns:
        ind[f"pct_{g}"] = comp[g] / tot * 100
    ind.index = ind.index.strftime("%Y-%m-01")
    ind.index.name = "mes"
    ind.round(4).to_csv(PASTA / "dpf.csv")
    print(f"  DPF (Tesouro): {ind.index.min()[:7]} a {ind.index.max()[:7]}, {len(ind)} meses")


# ---------------------------------------------------------------- notícias
def _temas(texto: str) -> list[str]:
    t = texto.lower()
    temas = [k for k, ps in FORTES.items() if any(p in t for p in ps)]
    if temas:
        return temas
    return ["Outros fiscais"] if sum(p in t for p in FRACAS) >= 2 else []


def noticias() -> None:
    linhas, erros = [], []
    for fonte, url in FEEDS.items():
        try:
            raiz = ET.fromstring(_get(url).content)
        except Exception as e:
            erros.append(f"{fonte}: {e}")
            continue
        for it in raiz.iter("item"):
            tit = (it.findtext("title") or "").strip()
            desc = re.sub(r"<[^>]+>", " ", it.findtext("description") or "")
            link = (it.findtext("link") or "").strip()
            try:
                dt = parsedate_to_datetime(it.findtext("pubDate")).astimezone(BR)
            except Exception:
                dt = datetime.now(BR)
            temas = _temas(tit + " " + desc[:400])
            if not temas or not tit:
                continue
            linhas.append({"data": dt.strftime("%Y-%m-%d"), "hora": dt.strftime("%H:%M"), "fonte": fonte, "titulo": tit,
                           "link": link, "temas": "; ".join(temas)})
    c = PASTA / "noticias.csv"
    novo = pd.DataFrame(linhas, columns=["data", "hora", "fonte", "titulo", "link", "temas"])
    if c.exists():
        novo = pd.concat([pd.read_csv(c, dtype=str), novo])
    novo = novo.drop_duplicates("link", keep="first").sort_values(["data", "hora"])
    novo.to_csv(c, index=False)
    print(f"  Notícias fiscais: {len(linhas)} no dia, {len(novo)} guardadas" + (f"; falhas: {erros}" if erros else ""))
    if len(erros) == len(FEEDS):
        raise RuntimeError("nenhum feed de notícias respondeu")


def atualizar() -> int:
    PASTA.mkdir(parents=True, exist_ok=True)
    erros = 0
    for nome, f in (("RTN", rtn), ("DPF", dpf), ("Notícias", noticias)):
        try:
            f()
        except Exception as e:
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
