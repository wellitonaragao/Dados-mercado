"""Coleta da etapa 07 (Global Macro): EUA detalhado, fiscal americano e comparações entre economias.

Fontes, todas públicas e gratuitas, testadas de fato por sondas no GitHub Actions em 14/12/2026:
- Tesouro americano, Fiscal Data API (domínio público, sem chave): dívida diária (Debt to the Penny), receitas,
  despesas e déficit mensais (Monthly Treasury Statement, tabela 1), despesa com juros, taxa média da dívida,
  resultados de leilões e leilões anunciados.
- Tesouro americano, TIC: principais detentores estrangeiros de Treasuries (tabela 5, 13 meses; acumulada aqui).
- OCDE (Main Economic Indicators, DF_KEI; Contas Nacionais Trimestrais, DF_QNA_EXPENDITURE_GROWTH_OECD): desemprego,
  produção industrial, juros de 3 meses e de 10 anos, PIB trimestral. Eurostat: desemprego e PIB da Zona do Euro.
- BIS: crédito ao setor privado não financeiro (% do PIB, WS_TC), câmbio contra o dólar (WS_XRU) e câmbio real
  efetivo (WS_EER).
- FMI, DataMapper (World Economic Outlook): conta corrente e desemprego anuais e, só para a Zona do Euro, dívida,
  resultado nominal, PIB e inflação (os demais países já estão em dados/fiscal/fmi_pares.csv); cada edição nova
  fica guardada com a data em que foi vista.
- Banco Mundial (WDI, CC BY 4.0): reservas internacionais totais, anuais.

As séries do FRED da etapa (JOLTS, salários, consumo real, produção industrial, crédito, PIB nominal, detentores
estrangeiros, conta do Tesouro no Fed, TIPS de 5 e 30 anos e inflação implícita de 5 anos) entram no dicionário
macro.FRED e vão para dados/macro/externo_fred.csv com as demais.

Saídas em dados/global/. Uma fonte com problema não apaga o arquivo antigo nem derruba as outras. Nenhum dado
ausente vira zero: o período fica fora do arquivo.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import time
from datetime import date

import pandas as pd
import requests

from comum import bis, hoje_brasilia, var_meses  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "global"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
FD = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service"
OCDE = "https://sdmx.oecd.org/public/rest/data/"

# economias do módulo: código ISO-3 (OCDE, FMI, Banco Mundial) e ISO-2 (BIS)
PAISES = {"USA": ("US", "EUA"), "EA20": ("XM", "Zona do Euro"), "CHN": ("CN", "China"), "JPN": ("JP", "Japão"),
          "GBR": ("GB", "Reino Unido"), "BRA": ("BR", "Brasil"), "MEX": ("MX", "México"), "CHL": ("CL", "Chile"),
          "COL": ("CO", "Colômbia"), "IND": ("IN", "Índia")}
FMI_COD = {"EA20": "EURO"}  # o FMI chama a Zona do Euro de EURO
BM_COD = {"EA20": "EMU"}    # o Banco Mundial, de EMU
# Dívida, resultado nominal, PIB e inflação média do FMI já vêm em dados/fiscal/fmi_pares.csv (scripts/coleta/fiscal.py) para os
# países; aqui só entra o que falta: conta corrente e desemprego de todos e os quatro indicadores da Zona do Euro.
FMI_IND = {"BCA_NGDPD": "conta_corrente", "LUR": "desemprego"}
FMI_SO_EURO = {"GGXWDG_NGDP": "divida_bruta", "GGXCNL_NGDP": "resultado_nominal", "NGDP_RPCH": "pib_real", "PCPIPCH": "inflacao_media"}

MESES = {m: i for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August",
                                    "September", "October", "November", "December"], 1)}


def _get(url: str, tentativas: int = 4, **kw) -> requests.Response:
    """Baixa uma URL com 4 tentativas; erro com o motivo se não vier."""
    motivo = "sem resposta"
    for i in range(tentativas):
        try:
            r = requests.get(url, headers=CAB, timeout=(20, 180), **kw)
            if r.status_code == 200:
                return r
            motivo = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            motivo = type(e).__name__
        time.sleep(5 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url[:120]} ({motivo})")


def _gravar(nome: str, df: pd.DataFrame, ordem: list[str]) -> None:
    """Grava só se vier algo; um arquivo antigo nunca é trocado por um vazio."""
    if df.empty:
        raise RuntimeError(f"{nome}: a fonte respondeu sem linhas; arquivo antigo mantido")
    PASTA.mkdir(parents=True, exist_ok=True)
    df.sort_values(ordem).to_csv(PASTA / nome, index=False)


def _fd(endpoint: str, params: dict) -> list[dict]:
    """Fiscal Data: junta todas as páginas."""
    linhas, pag = [], 1
    while True:
        p = {**params, "page[size]": 10000, "page[number]": pag}
        j = _get(FD + endpoint, params=p).json()
        linhas += j.get("data", [])
        if pag >= (j.get("meta", {}).get("total-pages") or 1):
            return linhas
        pag += 1


def _num(x) -> float | None:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v


# ---------------------------------------------------------------- Tesouro americano
def divida_eua() -> None:
    d = pd.DataFrame(_fd("/v2/accounting/od/debt_to_penny", {"fields": "record_date,tot_pub_debt_out_amt,debt_held_public_amt"}))
    out = pd.DataFrame({"data": d.record_date, "divida_total": d.tot_pub_debt_out_amt.map(_num) / 1e9,
                        "divida_publico": d.debt_held_public_amt.map(_num) / 1e9}).dropna(subset=["divida_total"])
    _gravar("tesouro_divida.csv", out.round(3), ["data"])
    print(f"  Tesouro EUA, dívida: até {out.data.max()}")


def mts_mensal(linhas: list[dict]) -> pd.DataFrame:
    """Do Monthly Treasury Statement (tabela 1, linhas MTH), o mês de referência de cada publicação.

    Cada publicação (record_date = último dia do mês) repete os meses do ano fiscal anterior e do corrente; o mês da
    publicação aparece duas vezes quando o ano fiscal virou (ex.: novembro do ano fiscal anterior e o atual). O do ano
    corrente é o de maior src_line_nbr. Receita, despesa e déficit em US$ bilhões; déficit positivo = gasto maior que receita.
    """
    d = pd.DataFrame(linhas)
    if d.empty:
        return pd.DataFrame(columns=["mes", "receitas", "despesas", "deficit"])
    d["rd"] = pd.to_datetime(d.record_date)
    d["m"] = d.classification_desc.map(MESES)
    d["src"] = pd.to_numeric(d.src_line_nbr, errors="coerce")
    d = d[d.m == d.rd.dt.month].sort_values(["rd", "src"]).groupby("rd").tail(1)
    out = pd.DataFrame({"mes": d.rd.dt.strftime("%Y-%m-01"), "receitas": d.current_month_gross_rcpt_amt.map(_num) / 1e9,
                        "despesas": d.current_month_gross_outly_amt.map(_num) / 1e9, "deficit": d.current_month_dfct_sur_amt.map(_num) / 1e9})
    return out.dropna().round(3).reset_index(drop=True)


def mts() -> None:
    out = mts_mensal(_fd("/v1/accounting/mts/mts_table_1", {"filter": "record_type_cd:eq:MTH",
                         "fields": "record_date,classification_desc,current_month_gross_rcpt_amt,current_month_gross_outly_amt,current_month_dfct_sur_amt,src_line_nbr"}))
    _gravar("tesouro_mts.csv", out, ["mes"])
    print(f"  Tesouro EUA, receitas e despesas: {len(out)} meses, até {out.mes.max()[:7]}")


def juros_eua() -> None:
    """Juros pagos pelo Tesouro dos EUA por categoria e taxa média da dívida por tipo de título, por mês."""
    d = pd.DataFrame(_fd("/v2/accounting/od/interest_expense", {"fields": "record_date,expense_catg_desc,month_expense_amt"}))
    d["valor"] = d.month_expense_amt.map(_num)
    g = d.dropna(subset=["valor"]).groupby(["record_date", "expense_catg_desc"]).valor.sum().reset_index()
    out = pd.DataFrame({"mes": g.record_date.str[:7] + "-01", "categoria": g.expense_catg_desc, "valor": (g.valor / 1e9).round(3)})
    _gravar("tesouro_juros.csv", out, ["mes", "categoria"])
    d = pd.DataFrame(_fd("/v2/accounting/od/avg_interest_rates", {"filter": "security_type_desc:eq:Marketable",
                         "fields": "record_date,security_desc,avg_interest_rate_amt"}))
    tx = pd.DataFrame({"mes": d.record_date.str[:7] + "-01", "titulo": d.security_desc.str.replace("TotalMarketable", "Total Marketable"),
                       "taxa": d.avg_interest_rate_amt.map(_num)}).dropna().drop_duplicates(["mes", "titulo"], keep="last")
    _gravar("tesouro_taxa_media.csv", tx, ["mes", "titulo"])
    print(f"  Tesouro EUA, juros da dívida: até {out.mes.max()[:7]}")


# coluna do nosso arquivo -> campo da base "Treasury Securities Auctions Data (Updated)", que substituiu a auctions_query (parada em
# 10/2026). Conferido em 22/12/2026: nos 7.898 leilões que estão nas duas bases, todos os campos são iguais.
LEILOES = "/v1/accounting/od/treasury_securities_auctions_v2"
CAMPOS_LEILAO = {"auction_date": "comp_auction_close_date", "issue_date": "issue_date", "security_type": "security_type",
                 "security_term": "security_term", "inflation_index_security": "inflation_protected", "floating_rate": "floating_rate",
                 "cash_management_bill_cmb": "cash_management_bill", "reopening": "reopening", "high_yield": "high_yield",
                 "high_investment_rate": "investment_rate", "high_discnt_rate": "high_rate", "bid_to_cover_ratio": "bid_to_cover_ratio",
                 "offering_amt": "offering_amt", "total_accepted": "grand_total_par_awarded", "comp_accepted": "subtot_comp_inside_awrd",
                 "indirect_bidder_accepted": "indir_bid_comp_par_awarded", "direct_bidder_accepted": "dir_bid_comp_par_awarded",
                 "primary_dealer_accepted": "prim_deal_comp_par_awarded"}
BILHOES = ["offering_amt", "total_accepted", "comp_accepted", "indirect_bidder_accepted", "direct_bidder_accepted", "primary_dealer_accepted"]


def leiloes_eua() -> None:
    """Leilões do Tesouro dos EUA já realizados desde 2000: taxa, bid-to-cover e quem comprou. Também guarda os já anunciados."""
    t = pd.DataFrame(_fd(LEILOES, {"filter": "comp_auction_close_date:gte:2000-01-01",
                                   "fields": ",".join([*CAMPOS_LEILAO.values(), "announcemt_date"])}))
    t = t.rename(columns={v: k for k, v in CAMPOS_LEILAO.items()}).replace("null", pd.NA)
    sim_nao = ["inflation_index_security", "floating_rate", "cash_management_bill_cmb"]
    t[sim_nao] = t[sim_nao].fillna("No")  # a base nova deixa em branco onde a pergunta não se aplica
    # no dia, a Bill vem em dias ("364-Day"; "90-Day" em semana de feriado) e depois passa a semanas ("52-Week", "13-Week"):
    # vai logo em semanas, para o mesmo leilão não entrar duas vezes. A CMB fica em dias, como na base.
    bill = (t.security_type == "Bill") & (t.cash_management_bill_cmb != "Yes") & t.security_term.str.fullmatch(r"\d+-Day")
    t.loc[bill, "security_term"] = [f"{round(int(x.split('-')[0]) / 7)}-Week" for x in t.security_term[bill]]
    d = t[t.bid_to_cover_ratio.notna()].copy()  # só leilões já realizados
    for c in list(CAMPOS_LEILAO)[8:]:
        d[c] = pd.to_numeric(d[c], errors="coerce")
    d[BILHOES] = (d[BILHOES] / 1e9).round(4)
    _gravar("tesouro_leiloes.csv", d[list(CAMPOS_LEILAO)], ["auction_date", "security_type", "security_term"])
    # Anunciados e ainda sem resultado: a base traz as duas coisas. Data passada sem resultado (o leilão cancelado de 11/09/2001) não é agenda.
    p = t[t.bid_to_cover_ratio.isna() & (t.auction_date >= hoje_brasilia().isoformat())].copy()
    p["offering_amt"] = (pd.to_numeric(p.offering_amt, errors="coerce") / 1e9).round(3)
    cols = ["security_type", "security_term", "inflation_index_security", "floating_rate", "reopening", "offering_amt", "announcemt_date",
            "auction_date", "issue_date"]
    # sem nada anunciado, grava só o cabeçalho: não fica lista velha na tela
    p.sort_values(["auction_date", "security_type", "security_term"])[cols].to_csv(PASTA / "tesouro_leiloes_anunciados.csv", index=False)
    print(f"  Tesouro EUA, leilões: {len(d)} realizados desde 2000, {len(p)} anunciados sem resultado")


def tic_tabela(txt: str) -> pd.DataFrame:
    """Tabela 5 do TIC (texto separado por tabulação): país × mês, US$ bilhões."""
    linhas = [l.split("\t") for l in txt.splitlines()]
    cab = next((l for l in linhas if l and l[0].strip() == "Country"), None)
    if not cab:
        return pd.DataFrame(columns=["mes", "pais", "valor"])
    meses = [c.strip() for c in cab[1:] if c.strip()]
    out = []
    for l in linhas[linhas.index(cab) + 1:]:
        if not l or not l[0].strip() or len(l) < 2:
            continue
        nome = l[0].strip()
        for m, v in zip(meses, l[1:]):
            x = _num(v.strip().replace(",", ""))
            if x is not None:
                out.append((m + "-01", nome, x))
    return pd.DataFrame(out, columns=["mes", "pais", "valor"])


def tic() -> None:
    novo = tic_tabela(_get("https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt").text)
    c = PASTA / "tic_detentores.csv"
    if c.exists():  # acumula: a tabela só traz 13 meses; o valor novo de um mês revisado substitui o antigo
        ant = pd.read_csv(c)
        novo = pd.concat([ant, novo]).drop_duplicates(["mes", "pais"], keep="last")
    _gravar("tic_detentores.csv", novo, ["mes", "pais"])
    print(f"  TIC: {novo.pais.nunique()} linhas por país, até {novo.mes.max()[:7]}")


# ---------------------------------------------------------------- OCDE e Eurostat
# Inflação cheia (BIS, dados/macro/inflacao_paises.csv) e juro básico (BIS, juros_bancos_centrais.csv) já são coletados
# por scripts/coleta/mundo.py e scripts/coleta/global_dados.py; aqui entram desemprego, produção industrial, juros de mercado e PIB.
KEI = {("UNEMP", "PT_LF", "_T", "Y", "_Z"): "desemprego", ("PRVM", "GR", "BTE", "Y", "GY"): "producao_industrial",
       ("IRLT", "PA", "_Z", "_Z", "_Z"): "juro_10a", ("IR3TIB", "PA", "_Z", "_Z", "_Z"): "juro_3m"}
EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"


def _eurostat(tabela: str, filtro: str, indicador: str) -> pd.DataFrame:
    j = _get(f"{EUROSTAT}{tabela}?{filtro}").json()
    inv = {v: t for t, v in j["dimension"]["time"]["category"]["index"].items()}
    linhas = []
    for i, v in j.get("value", {}).items():
        t = inv[int(i)]
        if "-Q" in t:
            t = t[:4] + "-" + {"1": "01", "2": "04", "3": "07", "4": "10"}[t[-1]]
        linhas.append(("EA20", t[:7] + "-01", indicador, v, "Eurostat"))
    return pd.DataFrame(linhas, columns=["pais", "periodo", "indicador", "valor", "fonte"])


def ocde() -> None:
    """Desemprego, preços, produção e juros por país (OCDE). Onde falta a variação em 12 meses, ela é calculada pelo índice."""
    areas = "+".join(PAISES)
    partes = []
    txt = _get(f"{OCDE}OECD.SDD.STES,DSD_KEI@DF_KEI,4.0/{areas}.M.UNEMP+PRVM+IRLT+IR3TIB.....?startPeriod=2000-01&format=csv").text
    k = pd.read_csv(io.StringIO(txt), dtype=str)
    k["ind"] = [KEI.get(t) for t in zip(k.MEASURE, k.UNIT_MEASURE, k.ACTIVITY, k.ADJUSTMENT, k.TRANSFORMATION)]
    # onde a OCDE parou de publicar a variação de 12 meses (Chile, desde 2023) ou nunca publicou (México), ela sai do índice
    ix = k[(k.MEASURE == "PRVM") & (k.UNIT_MEASURE == "IX") & (k.ACTIVITY == "BTE") & (k.ADJUSTMENT == "Y")]
    prod = [pd.DataFrame({"pais": p, "periodo": v.index, "indicador": "producao_industrial", "valor": v.values, "fonte": "OCDE"})
            for p, g in ix.groupby("REF_AREA") for v in [var_meses(pd.to_numeric(g.set_index(g.TIME_PERIOD + "-01").OBS_VALUE, errors="coerce").sort_index())]]
    k = k[k.ind.notna()]
    partes.append(pd.DataFrame({"pais": k.REF_AREA, "periodo": k.TIME_PERIOD + "-01", "indicador": k.ind,
                                "valor": pd.to_numeric(k.OBS_VALUE, errors="coerce"), "fonte": "OCDE"}))
    partes += prod  # depois da variação publicada, que prevalece no drop_duplicates abaixo
    time.sleep(5)  # a OCDE limita pedidos seguidos
    txt = _get(f"{OCDE}OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD,1.1/Q.Y.{areas}.S1.S1.B1GQ._Z._Z._Z.PC.L.G1+GY.?startPeriod=2000-Q1&format=csv").text
    q = pd.read_csv(io.StringIO(txt), dtype=str)
    tri = q.TIME_PERIOD.str[:4] + "-" + q.TIME_PERIOD.str[-1].map({"1": "01", "2": "04", "3": "07", "4": "10"}) + "-01"
    partes.append(pd.DataFrame({"pais": q.REF_AREA, "periodo": tri, "indicador": q.TRANSFORMATION.map({"G1": "pib_tt", "GY": "pib_aa"}),
                                "valor": pd.to_numeric(q.OBS_VALUE, errors="coerce"), "fonte": "OCDE"}))
    # Zona do Euro: a OCDE não traz desemprego nem PIB trimestral da área; vêm do Eurostat
    for tab_, filtro, ind in [("une_rt_m", "geo=EA21&s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT&sinceTimePeriod=2000-01", "desemprego"),
                              ("namq_10_gdp", "geo=EA20&s_adj=SCA&na_item=B1GQ&unit=CLV_PCH_PRE&sinceTimePeriod=2000-Q1", "pib_tt"),
                              ("namq_10_gdp", "geo=EA20&s_adj=SCA&na_item=B1GQ&unit=CLV_PCH_SM&sinceTimePeriod=2000-Q1", "pib_aa")]:
        try:
            partes.append(_eurostat(tab_, filtro, ind))
        except Exception as e:  # a parte da OCDE continua valendo
            print(f"  aviso: Eurostat {tab_} ({ind}) falhou: {e}")
    out = pd.concat(partes).dropna().drop_duplicates(["indicador", "pais", "periodo"])
    out["valor"] = out.valor.astype(float).round(4)
    if (PASTA / "paises_indicadores.csv").exists():  # a OCDE às vezes devolve um país sem o último mês: o que já estava guardado fica
        out = pd.concat([out, pd.read_csv(PASTA / "paises_indicadores.csv")]).drop_duplicates(["indicador", "pais", "periodo"])
    _gravar("paises_indicadores.csv", out[["pais", "periodo", "indicador", "valor", "fonte"]], ["indicador", "pais", "periodo"])
    print(f"  OCDE e Eurostat: {out.indicador.nunique()} indicadores, {out.pais.nunique()} economias")


# ---------------------------------------------------------------- BIS
def bis_paises() -> None:
    """Crédito ao setor privado, câmbio contra o dólar e câmbio real efetivo por país (BIS)."""
    iso2 = "+".join(v[0] for v in PAISES.values())
    volta = {v[0]: k for k, v in PAISES.items()}
    c = bis("WS_TC", "2000-Q1", FREQ="Q", BORROWERS_CTY=iso2, TC_BORROWERS="P", TC_LENDERS="A", VALUATION="M", UNIT_TYPE="770", TC_ADJUST="A")
    tri = c.TIME_PERIOD.str[:4] + "-" + c.TIME_PERIOD.str[-1].map({"1": "03", "2": "06", "3": "09", "4": "12"}) + "-01"
    cr = pd.DataFrame({"pais": c.BORROWERS_CTY.map(volta), "trimestre": tri, "valor": c.OBS_VALUE}).dropna()
    _gravar("bis_credito_privado.csv", cr, ["pais", "trimestre"])
    x = bis("WS_XRU", "2000-01", FREQ="M", REF_AREA=iso2, COLLECTION="A")
    cb = pd.DataFrame({"pais": x.REF_AREA.map(volta), "moeda": x.CURRENCY, "mes": x.TIME_PERIOD + "-01", "por_dolar": x.OBS_VALUE}).dropna()
    _gravar("bis_cambio.csv", cb, ["pais", "mes"])
    e = bis("WS_EER", "2000-01", FREQ="M", EER_TYPE="R", EER_BASKET="B", REF_AREA=iso2)
    er = pd.DataFrame({"pais": e.REF_AREA.map(volta), "mes": e.TIME_PERIOD + "-01", "indice": e.OBS_VALUE}).dropna()
    _gravar("bis_cambio_real.csv", er, ["pais", "mes"])
    print(f"  BIS: crédito até {cr.trimestre.max()[:7]}, câmbio até {cb.mes.max()[:7]}")


# ---------------------------------------------------------------- FMI (WEO) e Banco Mundial
def fmi() -> None:
    """PIB, contas externas e dívida por país (WEO do FMI) em fmi_global.csv, com a data de cada edição."""
    hoje = hoje_brasilia().isoformat()
    linhas = []
    for cod, nome in {**FMI_IND, **FMI_SO_EURO}.items():
        js = _get(f"https://www.imf.org/external/datamapper/api/v1/{cod}").json().get("values", {}).get(cod) or {}
        for p in (PAISES if cod in FMI_IND else ["EA20"]):
            for ano, v in (js.get(FMI_COD.get(p, p)) or {}).items():
                if int(ano) >= 2000 and v is not None:
                    linhas.append((nome, p, int(ano), round(float(v), 3)))
        time.sleep(1)
    novo = pd.DataFrame(linhas, columns=["indicador", "pais", "ano", "valor"])
    if novo.empty:
        raise RuntimeError("FMI sem dados")
    c = PASTA / "fmi_global.csv"
    if c.exists():  # guarda cada edição: só acrescenta quando algum número mudou
        ant = pd.read_csv(c)
        ult = ant[ant.versao == ant.versao.max()].drop(columns="versao")
        m = novo.merge(ult, on=["indicador", "pais", "ano"], how="outer", suffixes=("", "_a"))
        if not ((m.valor - m.valor_a).abs() > 1e-9).any() and m.valor.notna().all() and m.valor_a.notna().all():
            print(f"  FMI (WEO): sem nova edição (última vista em {ant.versao.max()})")
            return
        novo = pd.concat([ant, novo.assign(versao=hoje)])
    else:
        novo = novo.assign(versao=hoje)
    _gravar("fmi_global.csv", novo, ["versao", "indicador", "pais", "ano"])
    print(f"  FMI (WEO): edição registrada em {hoje}")


def banco_mundial() -> None:
    cods = ";".join(BM_COD.get(p, p) for p in PAISES)
    volta = {BM_COD.get(p, p): p for p in PAISES}
    j = _get(f"https://api.worldbank.org/v2/country/{cods}/indicator/FI.RES.TOTL.CD?format=json&per_page=1000&date=2000:{date.today().year}").json()
    linhas = [(volta.get(r["countryiso3code"]), int(r["date"]), round(r["value"] / 1e9, 3)) for r in (j[1] if len(j) > 1 else []) if r.get("value") is not None]
    out = pd.DataFrame(linhas, columns=["pais", "ano", "reservas"]).dropna()
    _gravar("bm_reservas.csv", out, ["pais", "ano"])
    print(f"  Banco Mundial, reservas: até {out.ano.max()}")


def atualizar() -> int:
    erros = 0
    for nome, f in [("Tesouro EUA – dívida", divida_eua), ("Tesouro EUA – receitas e despesas", mts), ("Tesouro EUA – juros", juros_eua),
                    ("Tesouro EUA – leilões", leiloes_eua), ("TIC – detentores estrangeiros", tic), ("OCDE e Eurostat", ocde), ("BIS", bis_paises),
                    ("FMI WEO", fmi), ("Banco Mundial", banco_mundial)]:
        try:
            f()
        except Exception as e:  # uma fonte com problema não derruba as outras
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
