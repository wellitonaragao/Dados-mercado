"""Coleta para a página Fiscal.

- Tesouro Transparente (CKAN): Resultado do Tesouro Nacional (série histórica mensal, valores constantes pelo IPCA)
  e estoque da Dívida Pública Federal por título e vencimento (composição, prazo e vencimentos em 12 meses).
- Tesouro Direto: taxa da LFT (Tesouro Selic) desde 2004, para o ágio/deságio.
- FMI (DataMapper): dívida bruta, primário e nominal do Brasil e de outros emergentes.
- IFI (Senado): Relatórios de Acompanhamento Fiscal em PDF; lê o primário necessário para estabilizar a dívida.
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
            r = requests.get(url, headers=CAB, timeout=(20, 120))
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
              "discricionarias": "4.4.2 Despesas Discricionárias", "primario": "5. RESULTADO PRIMÁRIO GOVERNO CENTRAL",
              # receitas que não se repetem todo ano (qualidade do primário)
              "concessoes": "1.4.1  Concessões", "dividendos": "1.4.2  Dividendos", "recursos_naturais": "1.4.4  Receitas de Exploração"}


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


# Colunas do estoque da DPF, achadas pelo começo do nome (sem acento e em minúsculas). O Tesouro publicava
# um CSV com 7 colunas nesta ordem; em 2026 passou a publicar só XLSX.
COLUNAS_DPF = {"titulo": ("titulo", "tipo titulo", "nome titulo"), "vencimento": ("vencimento", "data vencimento", "data de vencimento"),
               "valor": ("valor",), "quantidade": ("quantidade",), "mes": ("mes", "mes do estoque", "mes estoque", "data"),
               "carteira": ("carteira", "detentor"), "tipo": ("tipo divida", "tipo da divida", "tipo de divida", "tipo")}
ORDEM_CSV_DPF = ["titulo", "vencimento", "valor", "quantidade", "mes", "carteira", "tipo"]


def _sem_acento(t: str) -> str:
    import unicodedata
    return " ".join(unicodedata.normalize("NFKD", str(t)).encode("ascii", "ignore").decode().lower().replace("_", " ").split())


def colunas_dpf(cols: list[str]) -> dict[str, str]:
    """Liga cada coluna da planilha ao nome interno (titulo, vencimento, valor, quantidade, mes, carteira, tipo).
    Casa primeiro o nome exato, depois o começo do nome; cada coluna é usada uma vez."""
    norm = {c: _sem_acento(c) for c in cols}
    achadas: dict[str, str] = {}
    for exato in (True, False):
        for nome, apelidos in COLUNAS_DPF.items():
            if nome in achadas.values():
                continue
            for c, n in norm.items():
                if c in achadas:
                    continue
                if any(n == a if exato else n.startswith(a) for a in apelidos):
                    achadas[c] = nome
                    break
    faltam = [n for n in ("titulo", "vencimento", "valor", "mes", "carteira", "tipo") if n not in achadas.values()]
    if faltam:
        raise RuntimeError(f"DPF: colunas não reconhecidas ({', '.join(faltam)}); a planilha tem {list(cols)}")
    return achadas


def ler_estoque_dpf(conteudo: bytes, formato: str) -> pd.DataFrame:
    """Lê o estoque da DPF (CSV antigo ou XLSX atual) com as colunas internas e o mês como texto MM/AAAA."""
    if formato == "CSV":
        e = pd.read_csv(io.BytesIO(conteudo), sep=";", decimal=",", encoding="utf-8")
        if len(e.columns) == len(ORDEM_CSV_DPF):
            e.columns = ORDEM_CSV_DPF
            return e
    else:
        e = pd.read_excel(io.BytesIO(conteudo))
        # cabeçalho fora da primeira linha: procura a linha que tem "valor" e "vencimento"
        if not any(_sem_acento(c).startswith("valor") for c in e.columns):
            for i in range(min(20, len(e))):
                linha = [_sem_acento(x) for x in e.iloc[i].tolist()]
                if any(x.startswith("valor") for x in linha) and any("vencimento" in x for x in linha):
                    e.columns = e.iloc[i].astype(str).tolist()
                    e = e.iloc[i + 1:].reset_index(drop=True)
                    break
    try:
        mapa = colunas_dpf(list(e.columns))
    except RuntimeError:
        if formato != "CSV":  # mostra o começo de cada aba no log, para ajustar a leitura
            for aba, t in pd.read_excel(io.BytesIO(conteudo), sheet_name=None, header=None, nrows=12).items():
                print(f"  DPF aba {aba!r} ({t.shape[1]} colunas):")
                for _, linha in t.iterrows():
                    print("    " + " | ".join("" if pd.isna(x) else str(x)[:25] for x in linha.tolist()[:14]))
        raise
    e = e.rename(columns=mapa)
    v = e.valor
    if not pd.api.types.is_numeric_dtype(v) and v.astype(str).str.contains(",", regex=False).any():  # 1.234,56
        v = v.astype(str).str.replace(".", "", regex=False).str.replace(",", ".", regex=False)
    e["valor"] = pd.to_numeric(v, errors="coerce")
    mes = e.mes
    if not pd.api.types.is_datetime64_any_dtype(mes):
        texto = mes.astype(str).str.strip()
        mes = pd.to_datetime(texto, format="%m/%Y", errors="coerce").fillna(pd.to_datetime(texto, dayfirst=True, errors="coerce"))
    e["mes"] = mes.dt.strftime("%m/%Y")
    venc = e.vencimento
    if not pd.api.types.is_datetime64_any_dtype(venc):
        venc = pd.to_datetime(venc.astype(str).str.strip(), dayfirst=True, errors="coerce")
    e["vencimento"] = venc.dt.strftime("%d/%m/%Y")
    return e


def dpf() -> None:
    rs = _get(CKAN + "estoque-da-divida-publica-federal").json()["result"]["resources"]
    r = next((r for r in rs if r["format"].upper() in ("XLSX", "XLS", "CSV")), None)
    if r is None:
        raise RuntimeError("recurso não encontrado em estoque-da-divida-publica-federal")
    e = ler_estoque_dpf(_get(r["url"]).content, r["format"].upper())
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
            if not re.match(r"https?://", link):  # só links web (nada de javascript: ou data: vindo do feed)
                continue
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


# ---------------------------------------------------------------- IFI: primário que estabiliza a dívida
MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
RE_IFI = [r"super[aá]vit prim[aá]rio de (\d+,\d+) ?% do PIB[^.]{0,150}?estabiliz",
          r"necess[aá]ri[ao] (?:a gera[cç][aã]o de )?um super[aá]vit prim[aá]rio de (\d+,\d+) ?%[^.]{0,120}?estabiliz"]
RE_IFI_ALTO = [r"necess[aá]rio para estabilizar[^.]{0,80}?sobe de \d+,\d+ ?% para (\d+,\d+) ?% do PIB",
               r"aumenta para (\d+,\d+) ?% do PIB o resultado prim[aá]rio necess[aá]rio"]


def _ifi_ler(n: int, mes: int, ano: int):
    url = f"https://www12.senado.leg.br/ifi/pdf/raf{n}_{MESES[mes - 1]}{ano}.pdf"
    try:
        r = requests.get(url, headers=CAB, timeout=120)
    except requests.RequestException:
        return None
    if r.status_code != 200 or not r.content.startswith(b"%PDF"):
        return None
    import pypdf
    t = " ".join((p.extract_text() or "") for p in pypdf.PdfReader(io.BytesIO(r.content)).pages)
    t = re.sub(r"\s+", " ", t)
    achar = lambda pads: next((m for p in pads for m in [re.search(p, t)] if m), None)
    m1, m2 = achar(RE_IFI), achar(RE_IFI_ALTO)
    v = lambda m: float(m.group(1).replace(",", ".")) if m else None
    trecho = t[max(0, m1.start() - 60):m1.end() + 40] if m1 else ""
    return {"raf": n, "mes": f"{ano}-{mes:02d}-01", "url": url, "primario_estabiliza": v(m1), "juros_altos": v(m2), "trecho": trecho,
            "coletado": datetime.now(BR).strftime("%Y-%m-%d")}


def ifi() -> None:
    """Procura os Relatórios de Acompanhamento Fiscal (RAF) novos da IFI e lê o primário que estabiliza a dívida.
    Relatório sem o número fica registrado sem valor; a página usa o último número publicado."""
    c = PASTA / "ifi.csv"
    ant = pd.read_csv(c) if c.exists() else pd.DataFrame(columns=["raf", "mes", "url", "primario_estabiliza", "juros_altos", "trecho", "coletado"])
    ult = int(ant.raf.max()) if len(ant) else 112
    hoje = datetime.now(BR)
    novos = []
    n = ult + 1
    falhas = 0
    while falhas < 2 and n < ult + 15:
        achou = None
        for k in range(0, 14 if not len(ant) else 4):  # mês provável: os mais recentes primeiro
            mm = (hoje.month - 1 - k) % 12 + 1
            aa = hoje.year - ((k - hoje.month + 1) > 0) - max(0, (k - hoje.month) // 12)
            achou = _ifi_ler(n, mm, aa)
            if achou:
                break
        if achou:
            novos.append(achou)
            falhas = 0
        else:
            falhas += 1
        n += 1
    if novos:
        ant = pd.concat([ant, pd.DataFrame(novos)]).drop_duplicates("raf", keep="last").sort_values("raf")
        ant.to_csv(c, index=False)
    u = ant.dropna(subset=["primario_estabiliza"]).tail(1)
    print(f"  IFI: {len(novos)} relatório(s) novo(s)" + (f"; primário que estabiliza {u.primario_estabiliza.iloc[0]}% (RAF {int(u.raf.iloc[0])})" if len(u) else "; número ainda não encontrado"))


# ---------------------------------------------------------------- LFT no Tesouro Direto (ágio/deságio desde 2004)
def lft_td() -> None:
    url = _recurso("taxas-dos-titulos-ofertados-pelo-tesouro-direto", lambda r: r["format"].upper() == "CSV")
    t = pd.read_csv(io.BytesIO(_get(url).content), sep=";", decimal=",")
    t = t[t["Tipo Titulo"].str.strip() == "Tesouro Selic"]
    out = pd.DataFrame({"data": pd.to_datetime(t["Data Base"], dayfirst=True).dt.strftime("%Y-%m-%d"),
                        "vencimento": pd.to_datetime(t["Data Vencimento"], dayfirst=True).dt.strftime("%Y-%m-%d"),
                        "taxa_compra": t["Taxa Compra Manha"], "taxa_venda": t["Taxa Venda Manha"]}).sort_values(["data", "vencimento"])
    out.to_csv(PASTA / "lft_tesouro_direto.csv", index=False)
    print(f"  LFT no Tesouro Direto: {out.data.min()} a {out.data.max()}")


# ---------------------------------------------------------------- FMI: Brasil e outros emergentes (dívida, primário, nominal)
PARES = {"BRA": "Brasil", "MEX": "México", "COL": "Colômbia", "CHL": "Chile", "PER": "Peru", "ZAF": "África do Sul",
         "IND": "Índia", "IDN": "Indonésia", "TUR": "Turquia", "CHN": "China", "OEMDC": "Emergentes (média)", "ADVEC": "Avançados (média)", "USA": "EUA",
         "JPN": "Japão", "DEU": "Alemanha", "FRA": "França", "ITA": "Itália", "GBR": "Reino Unido", "CAN": "Canadá", "ESP": "Espanha",
         "AUS": "Austrália", "KOR": "Coreia do Sul"}
AVANCADOS = {"USA", "JPN", "DEU", "FRA", "ITA", "GBR", "CAN", "ESP", "AUS", "KOR", "ADVEC"}
IND_PARES = {"GGXWDG_NGDP": "divida_bruta", "GGXONLB_G01_GDP_PT": "primario", "GGXCNL_NGDP": "nominal",
             "NGDP_RPCH": "pib_real", "PCPIPCH": "inflacao"}  # PIB real e inflação média: crescimento nominal do primário que estabiliza


def fmi_pares() -> None:
    linhas = []
    for ind, nome in IND_PARES.items():
        js = _get(f"https://www.imf.org/external/datamapper/api/v1/{ind}").json().get("values", {}).get(ind)
        if not js:
            print(f"  FMI: indicador {ind} sem dados")
            continue
        for p in PARES:
            for ano, v in (js.get(p) or {}).items():
                if int(ano) >= 2010 and v is not None:
                    linhas.append((nome, p, int(ano), round(float(v), 3)))
    df = pd.DataFrame(linhas, columns=["indicador", "pais", "ano", "valor"])
    df.to_csv(PASTA / "fmi_pares.csv", index=False)
    print(f"  FMI (dívida de emergentes): {df.pais.nunique()} países, até {df.ano.max()}")


# ---------------------------------------------------------------- FGV IBRE: séries históricas anuais
FGV_OBS = "https://observatorio-politica-fiscal.ibre.fgv.br"


def _fgv_ultima_planilha(serie: str) -> str:
    """URL da planilha mais recente publicada na série do Observatório de Política Fiscal."""
    h = _get(f"{FGV_OBS}/series-historicas/{serie}").text
    achados = []
    for p in sorted(set(re.findall(rf'href="(/series-historicas/{serie}/[^"]+)"', h))):
        for x in re.findall(r'href="([^"]+\.xlsx?)"', _get(FGV_OBS + p).text):
            anos = [int(a) for a in re.findall(r"(19\d\d|20\d\d)", x)]
            achados.append((max(anos) if anos else 0, x))
    if not achados:
        raise RuntimeError(f"nenhuma planilha em {serie}")
    x = sorted(achados)[-1][1]
    return x if x.startswith("http") else FGV_OBS + x


def fgv() -> None:
    """Carga tributária, investimento público e despesa primária federal (% do PIB, anual) da FGV IBRE."""
    linhas = []
    # carga tributária bruta
    u = _fgv_ultima_planilha("carga-tributaria")
    d = pd.read_excel(io.BytesIO(_get(u).content), sheet_name="CTB (% do PIB)", header=None)
    anos = d.iloc[2, 1:].tolist()
    for rot, chave in (("Total da Receita Tributária", "carga_total"), ("Tributos do Governo Federal", "carga_federal"),
                       ("Tributos do Governo Estadual", "carga_estadual"), ("Tributos do Governo Municipal", "carga_municipal")):
        lin = d[d[0].astype(str).str.strip() == rot]
        if len(lin):
            linhas += [(int(a), chave, float(v) * 100, u) for a, v in zip(anos, lin.iloc[0, 1:]) if pd.notna(a) and isinstance(v, (int, float)) and pd.notna(v)]
    # investimento público
    u = _fgv_ultima_planilha("investimentos-publicos")
    d = pd.read_excel(io.BytesIO(_get(u).content), sheet_name="Em % do PIB", header=None)
    anos = d.iloc[0, 1:].tolist()
    for rot, chave in (("GC", "inv_federal"), ("GE", "inv_estados"), ("GM", "inv_municipios"), ("GG", "inv_governo_geral"),
                       ("EPU", "inv_estatais"), ("SP (GG+EPU)", "inv_setor_publico")):
        lin = d.iloc[:9][d.iloc[:9, 0].astype(str).str.strip() == rot]
        if len(lin):
            linhas += [(int(a), chave, float(v), u) for a, v in zip(anos, lin.iloc[0, 1:]) if pd.notna(a) and isinstance(v, (int, float)) and pd.notna(v)]
    # despesa primária do governo federal
    u = _fgv_ultima_planilha("despesas-primarias")
    d = pd.read_excel(io.BytesIO(_get(u).content), sheet_name="Despesa Primária % do PIB", header=None)
    cols = {1: "desp_pessoal", 2: "desp_previdencia", 3: "desp_loas", 5: "desp_custeio_invest", 6: "desp_investimento", 8: "desp_total"}
    for _, r in d.iloc[2:].iterrows():
        try:
            a = int(r[0])
        except (TypeError, ValueError):
            continue
        linhas += [(a, k, float(r[c]) * 100, u) for c, k in cols.items() if isinstance(r[c], (int, float)) and pd.notna(r[c])]
    out = pd.DataFrame(linhas, columns=["ano", "serie", "valor", "fonte"])
    out.sort_values(["serie", "ano"]).to_csv(PASTA / "fgv_series.csv", index=False)
    print(f"  FGV IBRE: {out.serie.nunique()} séries, até {out.groupby('serie').ano.max().to_dict()}")


def atualizar() -> int:
    PASTA.mkdir(parents=True, exist_ok=True)
    erros = 0
    for nome, f in (("RTN", rtn), ("DPF", dpf), ("Notícias", noticias), ("IFI", ifi), ("LFT Tesouro Direto", lft_td), ("FMI emergentes", fmi_pares), ("FGV IBRE", fgv)):
        try:
            f()
        except Exception as e:
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
