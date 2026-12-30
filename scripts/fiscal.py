"""Coleta para a página Fiscal.

- Tesouro Transparente (CKAN): Resultado do Tesouro Nacional (série histórica mensal, valores constantes pelo IPCA)
  e estoque da Dívida Pública Federal (até set/2026 por título e vencimento; meses novos do anexo 2.4 do RMD).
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
                         "déficit primário", "regra fiscal", "ajuste fiscal", "diretrizes orçamentárias", " ldo"],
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
    """Resultado do Tesouro Nacional: receitas, despesas e primário por mês, em valores correntes e reais, da planilha oficial."""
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
# Até nov/2026 o Tesouro publicava no CKAN o estoque da DPF título a título, e daí saíam total, composição,
# prazo médio e parcela que vence em 12 meses (cálculo do site). Em dez/2026 o pacote passou a trazer só a
# tabela agregada do anexo 2.1, sem vencimentos. Os meses novos passam a vir do anexo 2.4 do Relatório Mensal
# da Dívida (já coletado em fiscal_divida.py): mesmo estoque (DPF em poder do público) e a composição por
# indexador. Prazo médio e vencimentos em 12 meses ficam vazios nesses meses, porque o cálculo antigo não pode
# ser refeito e os números oficiais do RMD usam outro método (estão na página Política, com essa fonte).
RMD_DPF = {"Câmbio": "pct_Câmbio (dívida externa)", "Índice": "pct_Inflação (NTN-B)", "Prefixado": "pct_Prefixado (LTN e NTN-F)",
           "Taxa Flutuante": "pct_Selic (LFT)", "Demais": "pct_Outros"}


def dpf_do_rmd(rmd: pd.DataFrame) -> pd.DataFrame:
    """Estoque (R$ bilhões) e composição por indexador (%) da DPF, um mês por linha, do anexo 2.4 do RMD."""
    x = rmd[rmd.tabela.astype(str) == "2.4"]
    w = x.pivot_table(index="data", columns="serie", values="valor", aggfunc="last").sort_index()
    valores = [c for c in w.columns if not c.endswith("(%)")]
    out = pd.DataFrame({"total_bi": w[valores].sum(axis=1, min_count=len(valores))}, index=w.index)
    for comeco, col in RMD_DPF.items():
        achou = [c for c in valores if c.startswith(comeco)]
        if len(achou) != 1:
            raise ValueError(f"DPF: série '{comeco}' não encontrada no anexo 2.4 do RMD ({valores})")
        out[col] = w[achou[0]] / out.total_bi * 100
    out.index.name = "mes"
    return out.dropna(subset=["total_bi"])


def juntar_dpf(antigo: pd.DataFrame, novo: pd.DataFrame) -> pd.DataFrame:
    """Acrescenta ao arquivo só os meses posteriores ao último guardado; o histórico fica como está."""
    ult = antigo.index.max() if len(antigo) else ""
    junto = pd.concat([antigo, novo[novo.index > ult]])
    return junto[antigo.columns.union(novo.columns, sort=False)] if len(antigo) else junto


# o RMD é lido sempre da pasta do repositório (também quando a auditoria troca PASTA por uma pasta temporária)
RMD_ARQ = Path(__file__).resolve().parents[1] / "dados" / "fiscal" / "rmd_divida.csv"


def dpf() -> None:
    arq, rmd_arq = PASTA / "dpf.csv", RMD_ARQ
    if not rmd_arq.exists():
        raise RuntimeError("DPF: falta dados/fiscal/rmd_divida.csv (anexo do RMD)")
    antigo = pd.read_csv(arq, index_col="mes") if arq.exists() else pd.DataFrame()
    novo = dpf_do_rmd(pd.read_csv(rmd_arq, dtype={"tabela": str}))
    ind = juntar_dpf(antigo, novo)
    ind.round(4).to_csv(arq)
    print(f"  DPF (Tesouro): {ind.index.min()[:7]} a {ind.index.max()[:7]}, {len(ind)} meses; "
          f"{len(ind) - len(antigo)} novo(s) do anexo 2.4 do RMD")


def _temas(texto: str) -> list[str]:
    t = texto.lower()
    temas = [k for k, ps in FORTES.items() if any(p in t for p in ps)]
    if temas:
        return temas
    return ["Outros fiscais"] if sum(p in t for p in FRACAS) >= 2 else []


def noticias() -> None:
    """Manchetes fiscais das agências públicas, filtradas por palavra-chave, em fiscal/noticias.csv."""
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
            except (TypeError, ValueError):  # notícia sem data legível: entra com a hora da leitura
                print(f"  {fonte}: notícia sem data legível, fica com a hora da leitura: {tit[:80]}")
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
          r"necess[aá]ri[ao] (?:a gera[cç][aã]o de )?um super[aá]vit prim[aá]rio de (\d+,\d+) ?%[^.]{0,120}?estabiliz",
          # redação da revisão de dez/2026 (RAF 119)
          r"estabilizar a d[ií]vida[^.]{0,80}?exigiria (?:um )?super[aá]vit prim[aá]rio[^.%]{0,60}?de (\d+,\d+) ?% do PIB",
          r"necess[aá]rio para estabilizar a d[ií]vida[^.]{0,200}?para (?:um )?super[aá]vit de (\d+,\d+) ?% do PIB"]
RE_IFI_ALTO = [r"necess[aá]rio para estabilizar[^.]{0,80}?sobe de \d+,\d+ ?% para (\d+,\d+) ?% do PIB",
               r"aumenta para (\d+,\d+) ?% do PIB o resultado prim[aá]rio necess[aá]rio"]


def _ifi_ler(n: int, mes: int, ano: int):
    """Baixa o relatório nº n da IFI e tira do texto o primário que estabiliza a dívida. None se o PDF não existir ou a frase não for achada."""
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
    """Dívida, resultado, PIB e inflação do FMI para o Brasil e os países de comparação, desde 2010, em fmi_pares.csv."""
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
