"""Prepara o calendário econômico e as surpresas para a página.

Surpresa = resultado − consenso. O sinal vira "bom" ou "ruim" conforme o tipo de indicador:
- inflação (CPI, PPI, PCE, preços, salários): acima do consenso = mais pressão de inflação (ruim);
- desemprego e pedidos de seguro-desemprego: acima do consenso = ruim;
- demais indicadores de atividade (PIB, produção, vendas, PMI, confiança, emprego): acima = bom.
Ficam de fora leilões, discursos, balanças, estoques e itens sem consenso.

Índice de surpresas por região e tipo: média móvel de 30 dias de +1 (acima do consenso) / −1 (abaixo),
em pontos de −100 a +100 (positivo = dados vindo acima do esperado).
"""
from __future__ import annotations

import re
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parents[1]
ARQ_CAL = RAIZ / "dados" / "cenario" / "calendario_economico.csv"
ARQ_CLI = RAIZ / "dados" / "macro" / "oecd_cli.csv"

RE_FORA = re.compile(r"auction|speaks|speech|testimony|minutes|balance|account|inventor|reserves|budget|redbook|"
                     r"bill|bond|note|treasury|holiday|statement|press conference|outlook report|meeting|"
                     r"net long|cftc|crude|gasoline|distillate|natural gas|rig count|loans|deposits|m2|m3|money supply", re.I)
RE_INFLACAO = re.compile(r"\bcpi\b|\brpi\b|ppi|pce|inflation|price|deflator|hicp|ipca|igp|earnings|wage|labor cost|labour cost", re.I)
RE_DESEMPREGO = re.compile(r"unemploy|jobless|claims|claimant", re.I)
RE_JUROS = re.compile(r"interest rate|rate decision|selic|deposit facility|refinancing rate|loan prime|prime rate", re.I)
# Divulgações que entram no calendário resumido da página
RE_IMPORTANTE = re.compile(r"\bcpi\b|core cpi|pce|\bgdp\b|nonfarm|non-farm|payroll|unemployment rate|retail sales|"
                           r"industrial production|ism |manufacturing pmi|services pmi|composite pmi|caixin|ifo|zew|"
                           r"consumer confidence|michigan|jobless claims|\bppi\b|interest rate|rate decision|selic|"
                           r"ipca|ibc-br|trade balance|exports|loan prime|hicp|inflation rate|jolts|durable goods|"
                           r"housing starts|tankan|economic activity", re.I)
# Brasil no calendário da semana (o feed da Nasdaq não dá consenso para a maioria; decisão do Copom vem do calendário oficial)
RE_BRASIL = re.compile(r"Focus Market Readout|Copom Meeting Minutes|Inflation Report|National Monetary Council|IGP-10|IGP-M|IGP-DI|IPC-Fipe|"
                       r"Service Sector|IBC-Br|CAGED|Industrial Production|Retail Sales|Trade Balance|Current Account|Budget Surplus|"
                       r"Gross Debt|Unemployment Rate|^CPI$|Mid-Month CPI|IPCA|^GDP|Consumer confidence|Federal Tax Revenue", re.I)
REGIOES = {"EUA": ["EUA"], "Zona do Euro": ["Zona do Euro", "Alemanha", "França", "Itália"], "China": ["China"], "Brasil": ["Brasil"]}
MULT = {"K": 1e3, "M": 1e6, "B": 1e9, "T": 1e12}


def numero(x) -> float | None:
    if x is None or (isinstance(x, float) and pd.isna(x)):
        return None
    t = str(x).strip().replace(",", "")
    m = re.fullmatch(r"([+-]?\d+(?:\.\d+)?)\s*([%KMBT]?)", t, re.I)
    if not m:
        return None
    v = float(m.group(1))
    return v * MULT.get(m.group(2).upper(), 1) if m.group(2) not in ("%", "") else v


def unidade(x) -> str | None:
    """Classe da unidade do número: "%" (percentual), "mag" (com K/M/B/T) ou "num" (número puro)."""
    if x is None or (isinstance(x, float) and pd.isna(x)):
        return None
    t = str(x).strip().upper()
    return "%" if t.endswith("%") else "mag" if t[-1:] in MULT else "num"


def tipo(evento: str) -> str | None:
    if RE_FORA.search(evento) or RE_JUROS.search(evento):
        return None
    if RE_INFLACAO.search(evento):
        return "inflacao"
    if RE_DESEMPREGO.search(evento):
        return "desemprego"
    return "atividade"


def bases_diferentes(d: pd.DataFrame) -> pd.Series:
    """Marca linhas em que o consenso parece estar em outra base que o resultado.

    O feed junta numa linha só a variação no mês e a em 12 meses: às vezes o consenso é de uma e o anterior e o
    resultado são da outra (ex.: inflação do Reino Unido, consenso 3,7% em 12 meses contra 0,5% e −0,3% no mês).
    Anterior e resultado vêm sempre da mesma base, então a linha é marcada quando, em percentual, o consenso fica
    longe dos dois (mais que o dobro da distância entre eles) e em outra escala (para inflação, um mais que 2,5 vezes o
    outro; para atividade, que oscila muito no mês, a diferença precisa ser bem maior).
    Nessas linhas a surpresa fica vazia em vez de virar um número sem sentido.
    """
    pct = d.consenso.map(unidade).eq("%") & d.resultado.map(unidade).eq("%") & d.anterior.map(unidade).eq("%")
    a, c, r = d.a, d.c, d.r
    passo = (r - a).abs().clip(lower=0.5)
    longe = ((c - a).abs() > 2 * passo) & ((c - r).abs() > 2 * passo)
    m_ar = pd.concat([a.abs(), r.abs()], axis=1).max(axis=1)
    # inflação: no mês costuma ficar perto de zero e em 12 meses em alguns pontos, então a troca é fácil de ver;
    # atividade oscila muito no mês de verdade, então ali só a diferença de escala bem grande conta
    infl = d.evento.map(lambda e: tipo(str(e)) == "inflacao")
    k, folga = infl.map({True: 2.5, False: 3.0}), infl.map({True: 0.3, False: 3.0})
    escala = (c.abs() > k * m_ar + folga) | (m_ar > k * c.abs() + folga)
    return (pct & longe & escala).fillna(False)


def ler() -> pd.DataFrame:
    if not ARQ_CAL.exists():
        return pd.DataFrame()
    d = pd.read_csv(ARQ_CAL, dtype=str)
    d["dt"] = pd.to_datetime(d.data_hora, errors="coerce")
    d["c"] = d.consenso.map(numero)
    d["r"] = d.resultado.map(numero)
    d["tipo"] = d.evento.map(lambda e: tipo(str(e)))
    # a fonte às vezes manda consenso e resultado em unidades diferentes (ex.: 3.65M contra −6,2%): sem surpresa nesses casos
    mesma = d.consenso.map(unidade) == d.resultado.map(unidade)
    d["a"] = d.anterior.map(numero)
    d["surpresa"] = (d.r - d.c).where(mesma & ~bases_diferentes(d))
    # leitura: inflação acima = ruim; desemprego acima = ruim; atividade acima = bom
    sinal = d.surpresa.apply(lambda v: 0 if pd.isna(v) or v == 0 else (1 if v > 0 else -1))
    d["avaliacao"] = [("bom" if s > 0 else "ruim") if t == "atividade" else ("ruim" if s > 0 else "bom") if t in ("inflacao", "desemprego") else ""
                      for s, t in zip(sinal, d.tipo)]
    d.loc[sinal == 0, "avaliacao"] = ""
    d["sinal"] = sinal
    return d


TRADUCAO = [
    # Brasil (antes das regras gerais, que trocariam parte do nome)
    (r"BCB Focus Market Readout", "Boletim Focus"), (r"BCB Copom Meeting Minutes", "Ata do Copom"),
    (r"BCB Inflation Report", "Relatório de Política Monetária"), (r"BCB National Monetary Council Meeting", "Reunião do CMN"),
    (r"^IGP-10 Inflation Index", "IGP-10"), (r"^IGP-M Inflation Index|^Brazilian IGP-M Inflation", "IGP-M"), (r"^IGP-DI Inflation Index", "IGP-DI"),
    (r"^IPC-Fipe Inflation Index", "IPC-Fipe"), (r"Brazilian Service Sector Growth", "Volume de serviços (PMS)"),
    (r"IBC-Br Economic Activity", "Atividade econômica (IBC-Br)"), (r"CAGED Net Payroll Jobs", "Empregos formais (Caged)"),
    (r"Current Account \(USD\)", "Conta corrente (US$)"), (r"Foreign direct investment \(USD\)", "Investimento direto no país (US$)"),
    (r"Budget Surplus", "Resultado primário"), (r"Budget Balance", "Resultado nominal"),
    (r"Gross Debt-to-GDP ratio", "Dívida bruta / PIB"), (r"Net Debt-to-GDP ratio", "Dívida líquida / PIB"),
    (r"^Mid-Month CPI", "IPCA-15"), (r"Brazilian IPCA Inflation Index SA", "IPCA com ajuste sazonal"), (r"Brazilian PPI", "Preços ao produtor (IPP)"),
    (r"FGV Consumer confidence", "Confiança do consumidor (FGV)"), (r"Federal Tax Revenue", "Arrecadação federal"),
    (r"ISM Non-Manufacturing PMI|ISM Services PMI|ISM Non-Manufacturing|ISM Services", "ISM de serviços"),
    (r"ISM Manufacturing PMI|ISM Manufacturing", "ISM da indústria"), (r"\bPrices\b", "– preços"),
    (r"^Core CPI", "Núcleo da inflação ao consumidor (CPI)"), (r"^CPI\b", "Inflação ao consumidor (CPI)"),
    (r"Core PCE.*", "Núcleo do PCE"), (r"^PCE.*", "Inflação PCE"), (r"Nonfarm Payrolls|Non-Farm Payrolls", "Criação de vagas (payroll)"),
    (r"Unemployment Rate", "Taxa de desemprego"), (r"Initial Jobless Claims", "Pedidos de seguro-desemprego"),
    (r"Continuing Jobless Claims", "Seguro-desemprego contínuo"), (r"Retail Sales", "Vendas no varejo"),
    (r"Industrial Production", "Produção industrial"), (r"Manufacturing PMI", "PMI da indústria"), (r"Services PMI", "PMI de serviços"),
    (r"Composite PMI", "PMI composto"),
    (r"\bGDP\b", "PIB"), (r"Interest Rate Decision", "Decisão de juros"), (r"Trade Balance", "Balança comercial"),
    (r"Consumer Confidence", "Confiança do consumidor"), (r"Michigan Consumer Sentiment", "Confiança do consumidor (Michigan)"),
    (r"^PPI\b", "Preços ao produtor (PPI)"), (r"Inflation Rate", "Inflação"), (r"Exports", "Exportações"), (r"Imports", "Importações"),
    (r"Durable Goods Orders", "Encomendas de bens duráveis"), (r"Housing Starts", "Construção de casas iniciadas"),
    (r"JOLTs Job Openings|JOLTS Job Openings", "Vagas abertas (JOLTS)"), (r"Loan Prime Rate", "Juro de referência (LPR)"),
    (r"Economic Activity", "Atividade econômica (IBC-Br)"), (r"ZEW Economic Sentiment", "Expectativas ZEW"), (r"Ifo Business Climate", "Clima de negócios Ifo"),
    (r"German ", ""), (r"French ", ""), (r"Italian ", ""), (r"Chinese ", ""), (r"\(MoM\)", "(no mês)"), (r"\(YoY\)", "(em 12 meses)"),
    (r"\(QoQ\)", "(no trimestre)"), (r"\bMoM\b", "no mês"), (r"\bYoY\b", "em 12 meses"), (r"\bQoQ\b", "no trimestre"),
]


def traduzir(ev: str) -> str:
    t = str(ev)
    for a, b in TRADUCAO:
        t = re.sub(a, b, t)
    return re.sub(r"\s+", " ", t).strip()


def fmt_surpresa(row) -> str:
    if pd.isna(row.surpresa):
        return ""
    pct = "%" in str(row.resultado)
    v = row.surpresa
    if pct:
        return f"{v:+.1f}".replace(".", ",") + " p.p."
    if abs(v) >= 1e9:
        return f"{v / 1e9:+.1f} bi".replace(".", ",")
    if abs(v) >= 1e6:
        return f"{v / 1e6:+.1f} mi".replace(".", ",")
    if abs(v) >= 1e3:
        return f"{v / 1e3:+.0f} mil".replace(".", ",")
    return f"{v:+.1f}".replace(".", ",")


def semana(d: pd.DataFrame, hoje: pd.Timestamp) -> list:
    """Divulgações importantes de 3 dias úteis para trás até 7 dias à frente."""
    if d.empty:
        return []
    ini = (hoje - pd.tseries.offsets.BDay(3)).normalize()
    fim = hoje.normalize() + pd.Timedelta(days=8)
    x = d[(d.dt >= ini) & (d.dt < fim) & d.evento.str.contains(RE_IMPORTANTE, na=False)
          & d.pais.isin(["EUA", "Zona do Euro", "Alemanha", "China", "Brasil", "Reino Unido", "Japão"])]
    # decisões de juros ficam com os calendários oficiais (Copom e Fed na Agenda): a Nasdaq às vezes erra o dia
    x = x[~x.evento.str.contains(RE_JUROS, na=False) & ~x.evento.str.contains(r"Rate Projection|Index, |n\.s\.a|YTD|Diffusion|CAPEX|4-Week|Annualized|Price Index|External Demand|Capital Expenditure|Private Consumption", case=False, na=False)]
    # Brasil: entram também as datas do Banco Central e da FGV e os dados de atividade, inflação, emprego e contas, mesmo sem consenso
    br = d[(d.dt >= ini) & (d.dt < fim) & (d.pais == "Brasil") & d.evento.str.contains(RE_BRASIL, na=False)]
    x = pd.concat([x, br[~br.index.isin(x.index)]])
    # sem consenso, só as divulgações centrais (inflação, emprego, PIB, varejo, produção) e as do Brasil acima
    central = (x.pais == "Brasil") | x.evento.str.contains(r"^(?:Core )?CPI$|^CPI \(|Nonfarm|Unemployment Rate|^GDP|Retail Sales$|Industrial Production$|HICP|IPCA|Inflation Rate", case=False, na=False)
    x = x[x.consenso.notna() | central]
    # a fonte às vezes troca os campos de uma linha (ex.: exportações da China com "28.70M | 30.5% | 23.40M");
    # com unidades misturadas entre anterior, consenso e resultado, a linha não é confiável e fica fora da tabela
    unid = x[["anterior", "consenso", "resultado"]].apply(lambda col: col.map(unidade))
    x = x[unid.apply(lambda r: r.dropna().nunique() <= 1, axis=1)]
    x = x.drop_duplicates(["data_hora", "pais", "evento"]).sort_values("dt")
    x = x.fillna("")
    return [[r.data_hora, r.pais, traduzir(r.evento), r.anterior, r.consenso, r.resultado, fmt_surpresa(r) if r.surpresa != "" else "", r.avaliacao]
            for r in x.itertuples()][:160]


def indices(d: pd.DataFrame) -> dict:
    """Índice de surpresas (−100 a +100), média de 30 dias, por região e tipo."""
    if d.empty:
        return {}
    x = d[d.tipo.notna() & d.surpresa.notna() & d.dt.notna()].copy()
    # mesma direção para os dois tipos: + = dado acima do esperado (atividade mais forte / inflação mais alta)
    x["s"] = x.sinal * x.tipo.map({"atividade": 1, "desemprego": -1, "inflacao": 1})
    x["grupo"] = x.tipo.map({"atividade": "atividade", "desemprego": "atividade", "inflacao": "inflacao"})
    out = {}
    dias = pd.date_range(x.dt.min().normalize(), x.dt.max().normalize(), freq="D")
    for reg, paises in REGIOES.items():
        for g in ("atividade", "inflacao"):
            y = x[x.pais.isin(paises) & (x.grupo == g)]
            if len(y) < 20:
                continue
            soma = y.groupby(y.dt.dt.normalize()).s.sum().reindex(dias, fill_value=0)
            cont = y.groupby(y.dt.dt.normalize()).s.count().reindex(dias, fill_value=0)
            idx = (soma.rolling(30, min_periods=1).sum() / cont.rolling(30, min_periods=1).sum().replace(0, pd.NA) * 100).dropna()
            idx = idx[idx.index.dayofweek < 5]
            out.setdefault(reg, {})[g] = {"d": [i.strftime("%Y-%m-%d") for i in idx.index], "v": [round(float(v), 1) for v in idx.values]}
    return out


def ultimas(d: pd.DataFrame, hoje: pd.Timestamp, n: int = 40) -> list:
    if d.empty:
        return []
    x = d[d.surpresa.notna() & d.tipo.notna() & (d.dt <= hoje) & (d.surpresa != 0)
          & d.pais.isin(["EUA", "Zona do Euro", "Alemanha", "França", "Itália", "China", "Brasil"])].sort_values("dt", ascending=False)
    return [[r.data_hora, r.pais, traduzir(r.evento), r.consenso if pd.notna(r.consenso) else "", r.resultado if pd.notna(r.resultado) else "", fmt_surpresa(r), r.avaliacao, r.tipo]
            for r in x.head(n).itertuples()]


def cli() -> dict:
    if not ARQ_CLI.exists():
        return {}
    c = pd.read_csv(ARQ_CLI)
    return {p: {"d": g.mes.tolist(), "v": [round(float(v), 2) for v in g.cli]} for p, g in c.groupby("pais")}


def montar() -> dict:
    d = ler()
    hoje = pd.Timestamp.now(tz="America/Sao_Paulo").tz_localize(None)
    return {"semana": semana(d, hoje), "indices": indices(d), "ultimas": ultimas(d, hoje), "cli": cli(),
            "fonte": "Nasdaq (calendário econômico) via OpenBB; OCDE via OpenBB"}


if __name__ == "__main__":
    import json
    m = montar()
    print(len(m["semana"]), {k: list(v) for k, v in m["indices"].items()}, len(m["ultimas"]), list(m["cli"]))
    print(json.dumps(m["semana"][:8], ensure_ascii=False, indent=0)[:1500])
