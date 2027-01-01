"""Dados macroeconômicos públicos: BCB (SGS e Focus), Copom, IBGE (PIB) e leilões do Tesouro.

Uso:
    python scripts/coleta/macro.py            atualiza os últimos dias/meses (rotina diária)
    python scripts/coleta/macro.py historico  baixa as séries completas (uma vez)

Saídas em dados/macro/:
    bcb_sgs.csv               séries do SGS (código, nome, data, valor)
    focus_anuais.csv          Focus: mediana, média e respondentes por indicador e ano de referência
    focus_top5.csv            Focus Top 5 (médio prazo) por indicador e ano
    focus_inflacao_12m.csv    Focus: inflação esperada para os próximos 12 meses (suavizada)
    focus_selic_reunioes.csv  Focus: Selic esperada em cada reunião do Copom
    focus_top5_selic_reunioes.csv  Focus Top 5 (médio prazo): Selic esperada em cada reunião
    copom.csv                 decisões do Copom (reunião, data, título, Selic)
    pib_ibge.csv              PIB: taxa acumulada em 4 trimestres (IBGE, SIDRA 5932)
    leiloes_tesouro.csv       resultado de todos os leilões de títulos públicos (Tesouro Nacional)
    focus_mensais.csv         Focus: projeções mensais de IPCA e IGP-M (mediana)
    externo_fred.csv          cenário externo pelo FRED (Fed de St. Louis): Treasuries, Fed Funds, dólar global, VIX e Brent
Focus por grupo do IPCA, projeções do Fed e risco geopolítico: ver coleta_extra.py.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import json
import os
import re
import time
from contextlib import contextmanager, redirect_stdout
from datetime import date, timedelta
from urllib.parse import quote

import pandas as pd
import requests

from comum import DADOS, fred_serie, hoje_brasilia

PASTA = DADOS / "macro"
CAB = {"User-Agent": "Mozilla/5.0 (coleta diaria de dados publicos)"}

SGS = {  # código: (nome, periodicidade)
    432: ("Selic meta (% a.a.)", "D"),
    4389: ("CDI anualizado (% a.a.)", "D"),
    4391: ("CDI no mês (%)", "M"),
    433: ("IPCA (% no mês)", "M"),
    13522: ("IPCA 12 meses (%)", "M"),
    188: ("INPC (% no mês)", "M"),
    189: ("IGP-M (% no mês)", "M"),
    27791: ("M1 – meios de pagamento restritos (R$ mil, fim de período)", "M"),
    27810: ("M2 – meios de pagamento (R$ mil, fim de período)", "M"),
    27815: ("M4 – meios de pagamento amplos (R$ mil, fim de período)", "M"),
    7478: ("IPCA-15 (% no mês)", "M"),
    4466: ("Núcleo IPCA – médias aparadas com suavização (MS)", "M"),
    11426: ("Núcleo IPCA – médias aparadas sem suavização (MA)", "M"),
    11427: ("Núcleo IPCA – exclusão EX0", "M"),
    16121: ("Núcleo IPCA – exclusão EX1", "M"),
    16122: ("Núcleo IPCA – dupla ponderação (DP)", "M"),
    27838: ("Núcleo IPCA – exclusão EX2", "M"),
    27839: ("Núcleo IPCA – exclusão EX3", "M"),
    24364: ("IBC-Br dessazonalizado (índice)", "M"),
    24363: ("IBC-Br sem ajuste sazonal (índice)", "M"),
    13762: ("Dívida bruta do governo geral (% PIB)", "M"),
    4513: ("Dívida líquida do setor público (% PIB)", "M"),
    5793: ("NFSP primário 12 meses (% PIB; positivo = déficit)", "M"),
    5727: ("NFSP nominal 12 meses (% PIB; positivo = déficit)", "M"),
    4382: ("PIB acumulado em 12 meses (R$ milhões correntes)", "M"),
    4478: ("Dívida líquida do setor público (R$ milhões)", "M"),
    13761: ("Dívida bruta do governo geral (R$ milhões)", "M"),
    10844: ("IPCA serviços (% no mês)", "M"),
    11428: ("IPCA preços livres (% no mês)", "M"),
    4449: ("IPCA preços monitorados (% no mês)", "M"),
    4447: ("IPCA comercializáveis (% no mês)", "M"),
    4448: ("IPCA não comercializáveis (% no mês)", "M"),
    10841: ("IPCA bens não duráveis (% no mês)", "M"),
    10842: ("IPCA bens semiduráveis (% no mês)", "M"),
    10843: ("IPCA bens duráveis (% no mês)", "M"),
    24369: ("Taxa de desocupação – PNAD Contínua (%)", "M"),
    20539: ("Saldo de crédito total (R$ milhões)", "M"),
    21082: ("Inadimplência do crédito total (%)", "M"),
    21083: ("Inadimplência do crédito – pessoas jurídicas (%)", "M"),
    21084: ("Inadimplência do crédito – pessoas físicas (%)", "M"),
    27863: ("IPCA bens industriais (% no mês)", "M"),
    27864: ("IPCA alimentação no domicílio (% no mês)", "M"),
    21379: ("IPCA índice de difusão (%)", "M"),
    27574: ("Índice de Commodities – Brasil (IC-Br)", "M"),
    13961: ("Fluxo cambial contratado – saldo total (US$ milhões)", "D"),
    13967: ("Fluxo cambial contratado – comercial, saldo (US$ milhões)", "D"),
    13970: ("Fluxo cambial contratado – financeiro, saldo (US$ milhões)", "D"),
    22701: ("Transações correntes – saldo mensal (US$ milhões)", "M"),
    22707: ("Balança comercial – saldo mensal (US$ milhões)", "M"),
    28763: ("Estoque de empregos formais – Novo Caged", "M"),
    24382: ("Rendimento médio real habitual – PNAD (R$)", "M"),
    5783: ("Resultado primário do governo federal 12 meses (% PIB; positivo = déficit)", "M"),
    1: ("Dólar PTAX venda (R$)", "D"),
    13621: ("Reservas internacionais (US$ milhões)", "D"),
    11752: ("Câmbio real efetivo – índice (jun/1994 = 100; alta = real mais fraco)", "M"),
    29034: ("Comprometimento de renda das famílias com dívidas (% da renda)", "M"),
    29037: ("Endividamento das famílias (% da renda de 12 meses)", "M"),
    29038: ("Endividamento das famílias sem crédito imobiliário (% da renda de 12 meses)", "M"),
    20740: ("Juros do crédito livre – pessoas físicas (% a.a.)", "M"),
    20718: ("Juros do crédito livre – pessoas jurídicas (% a.a.)", "M"),
    29723: ("Swap cambial – valor em aberto (US$ milhões)", "D"),
    29722: ("Linhas de dólar com recompra – saldo (US$ milhões)", "D"),
}
# diárias pedidas ano a ano desde o ano indicado: o BC recusou pedidos longos delas; ano que faltar é pedido de novo
SGS_ANO_A_ANO = {29722: 2016, 29723: 2016}
OLINDA = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/"
INDICADORES_FOCUS = ["IPCA", "Selic", "Câmbio", "PIB Total", "IGP-M",
                     "Resultado primário", "Resultado nominal", "Dívida bruta do governo geral", "Dívida líquida do setor público"]
FRED = {
    "DGS10": "Treasury 10 anos (% a.a.)",
    "DGS2": "Treasury 2 anos (% a.a.)",
    "DGS3MO": "Treasury 3 meses (% a.a.)",
    "DGS5": "Treasury 5 anos (% a.a.)",
    "DGS30": "Treasury 30 anos (% a.a.)",
    "DFII10": "Treasury 10 anos real – TIPS (% a.a.)",
    "DFF": "Fed Funds efetiva (% a.a.)",
    "DFEDTARU": "Fed Funds – limite superior da meta (% a.a.)",
    "DFEDTARL": "Fed Funds – limite inferior da meta (% a.a.)",
    "DFEDTAR": "Fed Funds – meta única, até 12/2008 (% a.a.)",
    "DTWEXBGS": "Dólar global – índice amplo do Fed (jan/2006 = 100)",
    "VIXCLS": "VIX (volatilidade implícita do S&P 500)",
    "VXVCLS": "VIX de três meses (volatilidade implícita do S&P 500)",
    "DCOILBRENTEU": "Petróleo Brent (US$/barril)",
    "T10Y2Y": "Treasury 10 anos − 2 anos (p.p.)",
    "T10YIE": "Inflação implícita EUA 10 anos (%)",
    "T5YIFR": "Inflação implícita EUA 5 anos daqui a 5 anos (%)",
    "BAMLH0A0HYM2": "Spread high yield EUA (p.p.)",
    "BAMLC0A0CM": "Spread grau de investimento EUA (p.p.)",
    "BAMLEMCBPIOAS": "Spread crédito corporativo emergentes (p.p.)",
    "BAMLEMRLCRPILAOAS": "Spread crédito corporativo América Latina (p.p.)",
    # etapa 09 (crédito privado): spreads por rating e por prazo (ICE BofA; o FRED só mostra os últimos 3 anos,
    # o histórico se acumula a partir da coleta), Moody's Aaa e Baa (desde 1983/1986) e a pesquisa SLOOS do Fed
    "BAMLC0A1CAAA": "Spread EUA AAA (ICE BofA, p.p.)",
    "BAMLC0A2CAA": "Spread EUA AA (ICE BofA, p.p.)",
    "BAMLC0A3CA": "Spread EUA A (ICE BofA, p.p.)",
    "BAMLC0A4CBBB": "Spread EUA BBB (ICE BofA, p.p.)",
    "BAMLH0A1HYBB": "Spread EUA BB (ICE BofA, p.p.)",
    "BAMLH0A2HYB": "Spread EUA B (ICE BofA, p.p.)",
    "BAMLH0A3HYC": "Spread EUA CCC e abaixo (ICE BofA, p.p.)",
    "BAMLC1A0C13Y": "Spread grau de investimento EUA 1 a 3 anos (ICE BofA, p.p.)",
    "BAMLC2A0C35Y": "Spread grau de investimento EUA 3 a 5 anos (ICE BofA, p.p.)",
    "BAMLC3A0C57Y": "Spread grau de investimento EUA 5 a 7 anos (ICE BofA, p.p.)",
    "BAMLC4A0C710Y": "Spread grau de investimento EUA 7 a 10 anos (ICE BofA, p.p.)",
    "BAMLC7A0C1015Y": "Spread grau de investimento EUA 10 a 15 anos (ICE BofA, p.p.)",
    "BAMLC8A0C15PY": "Spread grau de investimento EUA acima de 15 anos (ICE BofA, p.p.)",
    "DAAA": "Taxa dos títulos corporativos Moody's Aaa (% a.a.)",
    "DBAA": "Taxa dos títulos corporativos Moody's Baa (% a.a.)",
    "DRTSCILM": "SLOOS: bancos que apertaram o crédito a empresas grandes e médias (% líquido)",
    "DRTSCIS": "SLOOS: bancos que apertaram o crédito a empresas pequenas (% líquido)",
    "NFCI": "Condições financeiras – Fed de Chicago (NFCI)",
    "WALCL": "Balanço do Fed – ativos totais (US$ milhões)",
    "PIORECRUSDM": "Minério de ferro (US$/t)",
    "PCOPPUSDM": "Cobre (US$/t)",
    "PSOYBUSDM": "Soja (US$/t)",
    "CPIAUCSL": "CPI EUA (índice)",
    "CPILFESL": "Núcleo do CPI EUA (índice)",
    "PCEPI": "PCE EUA (índice)",
    "PCEPILFE": "Núcleo do PCE EUA (índice; medida de inflação do Fed)",
    "PAYEMS": "Emprego não agrícola EUA – payroll (mil)",
    "UNRATE": "Desemprego EUA (%)",
    "ICSA": "Pedidos de seguro-desemprego EUA (semanal)",
    "SAHMREALTIME": "Regra de Sahm EUA, tempo real (p.p.)",
    "RECPROUSM156N": "Probabilidade de recessão EUA, modelo de Chauvet e Piger (%)",
    "DGS1": "Treasury 1 ano (% a.a.)",
    "DGS7": "Treasury 7 anos (% a.a.)",
    "DGS20": "Treasury 20 anos (% a.a.)",
    # juros de 10 anos dos títulos públicos, média do mês (OCDE, via FRED): comparação entre países
    "IRLTLT01USM156N": "Juro de 10 anos – EUA (% a.a., média do mês, OCDE)",
    "IRLTLT01DEM156N": "Juro de 10 anos – Alemanha (% a.a., média do mês, OCDE)",
    "IRLTLT01FRM156N": "Juro de 10 anos – França (% a.a., média do mês, OCDE)",
    "IRLTLT01ITM156N": "Juro de 10 anos – Itália (% a.a., média do mês, OCDE)",
    "IRLTLT01ESM156N": "Juro de 10 anos – Espanha (% a.a., média do mês, OCDE)",
    "IRLTLT01GBM156N": "Juro de 10 anos – Reino Unido (% a.a., média do mês, OCDE)",
    "IRLTLT01JPM156N": "Juro de 10 anos – Japão (% a.a., média do mês, OCDE)",
    "A191RL1Q225SBEA": "PIB real EUA – variação trimestral anualizada (%)",
    "DPCERY2Q224SBEA": "PIB EUA – contribuição do consumo das famílias (p.p.)",
    "A006RY2Q224SBEA": "PIB EUA – contribuição do investimento privado (p.p.)",
    "A822RY2Q224SBEA": "PIB EUA – contribuição do governo (p.p.)",
    "A019RY2Q224SBEA": "PIB EUA – contribuição das exportações líquidas (p.p.)",
    # etapa 07 (Global Macro): EUA detalhado
    "DFII5": "Treasury 5 anos real – TIPS (% a.a.)",
    "DFII30": "Treasury 30 anos real – TIPS (% a.a.)",
    "T5YIE": "Inflação implícita EUA 5 anos (%)",
    "JTSJOL": "Vagas abertas EUA – JOLTS (mil)",
    "RRPONTSYD": "Reverse repo overnight do Fed (US$ bilhões)",
    "WRESBAL": "Reservas bancárias no Fed (US$ milhões, média semanal)",
    "WSHOTSL": "Fed – Treasuries na carteira (US$ milhões, quarta-feira)",
    "WSHOMCB": "Fed – MBS na carteira (US$ milhões, quarta-feira)",
    "ECBASSETSW": "Balanço do BCE – ativos totais (€ milhões, semanal)",
    "JPNASSETS": "Balanço do Banco do Japão – ativos totais (¥ 100 milhões)",
    "M2SL": "M2 EUA (US$ bilhões, com ajuste sazonal)",
    "STLFSI4": "Índice de estresse financeiro – Fed de St. Louis",
    "DCOILWTICO": "Petróleo WTI (US$/barril)",
    "DHHNGSP": "Gás natural Henry Hub (US$/MMBtu)",
    "JTSQUR": "Taxa de pedidos de demissão EUA – JOLTS (%)",
    "JTSHIL": "Contratações EUA – JOLTS (mil)",
    "UNEMPLOY": "Desempregados EUA (mil)",
    "CES0500000003": "Salário médio por hora EUA, setor privado (US$)",
    "PCEC96": "Consumo real das famílias EUA (US$ bilhões de 2017, anualizado)",
    "INDPRO": "Produção industrial EUA (índice 2017 = 100)",
    "TCU": "Utilização da capacidade instalada EUA (%)",
    "BUSLOANS": "Crédito comercial e industrial dos bancos EUA (US$ bilhões)",
    "TOTALSL": "Crédito ao consumidor EUA (US$ milhões)",
    "GDP": "PIB nominal EUA (US$ bilhões, anualizado)",
    "FDHBFIN": "Dívida federal EUA nas mãos de estrangeiros (US$ bilhões)",
    "GFDEBTN": "Dívida pública federal EUA (US$ milhões)",
    "WTREGEN": "Conta do Tesouro no Fed – TGA (US$ milhões, média da semana até quarta-feira)",
    "CPIAUCNS": "CPI EUA sem ajuste sazonal (índice)",
    # inflação subjacente e custo do emprego
    "MEDCPIM158SFRBCLE": "CPI mediano EUA (variação do mês anualizada, %; Fed de Cleveland)",
    "CORESTICKM159SFRBATL": "Núcleo do CPI de preços rígidos EUA (12 meses, %; Fed de Atlanta)",
    "PCETRIM12M159SFRBDAL": "PCE de média aparada EUA (12 meses, %; Fed de Dallas)",
    "ECIWAG": "Custo do emprego EUA: salários do setor privado (índice; BLS)",
}


def _get(url: str, cab: dict | None = None, js: bool = False, **kw) -> requests.Response:
    """Baixa uma URL com 5 tentativas; com js, tenta de novo se a resposta 200 não for JSON. Erro se não vier."""
    for tentativa in range(5):
        try:
            r = requests.get(url, headers=CAB if cab is None else cab, timeout=120, **kw)
            if r.status_code == 200:
                if js:
                    r.json()  # o BCB às vezes responde 200 com uma página de erro: cai no except e tenta de novo
                return r
        except requests.RequestException:
            pass
        time.sleep(4 * (tentativa + 1))
    raise RuntimeError(f"falha ao acessar {url}")


# ---------------------------------------------------------------- SGS
def anos_a_pedir(inicio: int, hoje: date, datas: list[str]) -> list[tuple[date, date]]:
    """Janelas de um ano: o ano corrente sempre; os anteriores só enquanto não estiverem guardados até o fim."""
    completos = {a for a in range(inicio, hoje.year)
                 if len(d := [x for x in datas if x.startswith(f"{a}-")]) >= 240 and max(d) >= f"{a}-12-28"}
    janelas = [(date(a, 1, 1), min(hoje, date(a, 12, 31))) for a in range(inicio, hoje.year + 1) if a not in completos]
    # ano novo ainda sem dado: o BCB responde erro a um intervalo vazio (01/01/2027); a janela começa no ano anterior até chegar o 1º dado
    if hoje.year - 1 in completos and not any(x.startswith(f"{hoje.year}-") for x in datas):
        janelas[-1] = (date(hoje.year - 1, 1, 1), hoje)
    return janelas


def sgs(desde: date) -> None:
    """As séries mensais vêm sempre inteiras: o BCB revisa o passado (ajuste sazonal, PIB, dívida), e baixar só os últimos meses
    misturaria a versão nova com a antiga nas contas de 12 meses. As diárias, que não são revisadas, vêm só do fim.
    Grava o que veio e, no fim, acusa as séries sem resposta. Três falhas seguidas indicam o BCB fora do ar: para ali."""
    hoje = hoje_brasilia()
    partes, faltam, seguidas = [], [], 0
    caminho = PASTA / "bcb_sgs.csv"
    antigo = pd.read_csv(caminho, dtype={"data": str}) if caminho.exists() else pd.DataFrame(columns=["codigo", "data"])
    try:
        for cod, (nome, per) in SGS.items():
            if seguidas >= 3:
                faltam.append(cod)
                continue
            if cod in SGS_ANO_A_ANO:
                janelas = anos_a_pedir(SGS_ANO_A_ANO[cod], hoje, antigo[antigo.codigo == cod].data.tolist())
            else:
                janelas, ini = [], date(2000, 1, 1) if per == "M" else desde
                while ini <= hoje:
                    fim = min(hoje, date(ini.year + 9, 12, 31)) if per == "D" else hoje
                    janelas.append((ini, fim))
                    ini = fim + timedelta(days=1)
            for ini, fim in janelas:
                url = (f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json"
                       f"&dataInicial={ini:%d/%m/%Y}&dataFinal={fim:%d/%m/%Y}")
                try:
                    dados = _get(url, js=True).json()
                    seguidas = 0
                except Exception as e:  # no meio do histórico, erro pode ser só um intervalo sem dados; no mais recente, é falha
                    print(f"  SGS {cod}: {e}")
                    dados = []
                    if fim == hoje:
                        faltam.append(cod)
                        seguidas += 1
                if dados:
                    df = pd.DataFrame(dados)
                    df["data"] = pd.to_datetime(df.data, format="%d/%m/%Y").dt.strftime("%Y-%m-%d")
                    df["valor"] = pd.to_numeric(df.valor, errors="coerce")
                    df.insert(0, "codigo", cod)
                    df.insert(1, "serie", nome)
                    partes.append(df)
    finally:  # também quando a tarefa passa do limite de tempo: o que já veio não se perde
        if partes:
            _upsert("bcb_sgs.csv", pd.concat(partes, ignore_index=True).drop_duplicates(["codigo", "data"], keep="last"),
                    ["codigo", "data"], ["codigo", "data"])
            print(f"  SGS: {len(SGS) - len(faltam)} séries")
    if faltam:
        raise RuntimeError(f"SGS sem resposta para {len(faltam)} de {len(SGS)} séries ({', '.join(map(str, faltam[:5]))}"
                           f"{'...' if len(faltam) > 5 else ''}); o arquivo mantém o dado anterior delas")


# ---------------------------------------------------------------- Focus
def _olinda(recurso: str, filtro: str, campos: str) -> pd.DataFrame:
    """Consulta a API Olinda do Banco Central por páginas de 10 mil linhas até acabar."""
    linhas, pular = [], 0
    while True:
        # o Olinda não aceita "+" no lugar de espaço: a URL é montada com %20
        params = {"$filter": filtro, "$select": campos, "$format": "json", "$top": "10000", "$skip": str(pular), "$orderby": "Data"}
        q = "&".join(k + "=" + quote(v, safe="',") for k, v in params.items())
        lote = _get(OLINDA + recurso + "?" + q).json().get("value", [])
        linhas += lote
        if len(lote) < 10000:
            break
        pular += 10000
    return pd.DataFrame(linhas)


def _upsert(nome: str, df: pd.DataFrame, chaves: list[str], ordem: list[str]) -> None:
    caminho = PASTA / nome
    PASTA.mkdir(parents=True, exist_ok=True)
    if caminho.exists() and len(df):
        antigo = pd.read_csv(caminho, dtype={"data": str, "ano": str})
        k_novo = set(map(tuple, df[chaves].astype(str).values))
        antigo = antigo[[tuple(x) not in k_novo for x in antigo[chaves].astype(str).values]]
        df = pd.concat([antigo, df], ignore_index=True)
    if len(df):
        df.sort_values(ordem).to_csv(caminho, index=False)


def focus(desde: date) -> None:
    """Focus desde a data: anual, Top 5, IPCA de 12 meses e Selic por reunião, cada um no seu focus_*.csv."""
    d0 = desde.isoformat()
    for ind in INDICADORES_FOCUS:
        a = _olinda("ExpectativasMercadoAnuais",
                    f"Indicador eq '{ind}' and Data ge '{d0}' and baseCalculo eq 0",
                    "Indicador,Data,DataReferencia,Media,Mediana,numeroRespondentes")
        if len(a):
            a = a.rename(columns={"Indicador": "indicador", "Data": "data", "DataReferencia": "ano", "Media": "media",
                                  "Mediana": "mediana", "numeroRespondentes": "respondentes"})
            _upsert("focus_anuais.csv", a[["data", "indicador", "ano", "mediana", "media", "respondentes"]],
                    ["data", "indicador", "ano"], ["indicador", "ano", "data"])
        t = _olinda("ExpectativasMercadoTop5Anuais", f"Indicador eq '{ind}' and Data ge '{d0}' and tipoCalculo eq 'M'",
                    "Indicador,Data,DataReferencia,Media,Mediana")
        if len(t):
            t = t.rename(columns={"Indicador": "indicador", "Data": "data", "DataReferencia": "ano", "Media": "media",
                                  "Mediana": "mediana"})
            _upsert("focus_top5.csv", t[["data", "indicador", "ano", "mediana", "media"]],
                    ["data", "indicador", "ano"], ["indicador", "ano", "data"])
    i = _olinda("ExpectativasMercadoInflacao12Meses", f"Data ge '{d0}' and Suavizada eq 'S' and baseCalculo eq 0",
                "Indicador,Data,Media,Mediana")
    if len(i):
        i = i.rename(columns={"Indicador": "indicador", "Data": "data", "Media": "media", "Mediana": "mediana"})
        _upsert("focus_inflacao_12m.csv", i[["data", "indicador", "mediana", "media"]], ["data", "indicador"], ["indicador", "data"])
    s = _olinda("ExpectativasMercadoSelic", f"Data ge '{max(d0, '2020-01-01')}' and baseCalculo eq 0", "Data,Reuniao,Media,Mediana")
    if len(s):
        s = s.rename(columns={"Data": "data", "Reuniao": "reuniao", "Media": "media", "Mediana": "mediana"})
        _upsert("focus_selic_reunioes.csv", s[["data", "reuniao", "mediana", "media"]], ["data", "reuniao"], ["data", "reuniao"])
    t5 = _olinda("ExpectativasMercadoTop5Selic", f"Data ge '{max(d0, '2022-01-01')}'", "Data,reuniao,tipoCalculo,media,mediana")
    if len(t5):  # tipo: C = curto, M = médio e L = longo prazo (ranking do Top 5)
        t5 = t5.rename(columns={"Data": "data", "tipoCalculo": "tipo"})
        _upsert("focus_top5_selic_reunioes.csv", t5[["data", "reuniao", "tipo", "mediana", "media"]], ["data", "reuniao", "tipo"], ["data", "reuniao", "tipo"])
    print("  Focus: atualizado")


# ---------------------------------------------------------------- Copom
def copom() -> None:
    """Decisões do Copom desde 2000 pelos títulos dos comunicados: reunião, data, decisão e Selic (% a.a.)."""
    js = _get("https://www.bcb.gov.br/api/servico/sitebcb/copom/comunicados?quantidade=400").json().get("conteudo", [])
    linhas = []
    for c in js:
        tit = c.get("titulo", "")
        m = re.search(r"(\d+,\d+)\s*%", tit)
        dec = "mantém" if "mant" in tit.lower() else "reduz" if "reduz" in tit.lower() else "eleva" if "elev" in tit.lower() else ""
        linhas.append({"reuniao": c.get("nro_reuniao"), "data": c.get("dataReferencia", "")[:10], "decisao": dec,
                       "selic": float(m.group(1).replace(",", ".")) if m else None, "titulo": tit})
    if linhas:
        PASTA.mkdir(parents=True, exist_ok=True)
        pd.DataFrame(linhas).sort_values("data").to_csv(PASTA / "copom.csv", index=False)
        print(f"  Copom: {len(linhas)} reuniões")


# ---------------------------------------------------------------- PIB (IBGE)
def pib() -> None:
    js = _get("https://apisidra.ibge.gov.br/values/t/5932/n1/all/v/6562/p/all/c11255/90707").json()
    df = pd.DataFrame(js[1:])
    df = pd.DataFrame({"trimestre": df.D3C, "rotulo": df.D3N, "pib_4tri": pd.to_numeric(df.V, errors="coerce")}).dropna()
    df["data"] = pd.to_datetime(df.trimestre.str[:4] + "-" + (df.trimestre.str[4:].astype(int) * 3).astype(str) + "-01").dt.strftime("%Y-%m-%d")
    PASTA.mkdir(parents=True, exist_ok=True)
    df[["data", "trimestre", "rotulo", "pib_4tri"]].to_csv(PASTA / "pib_ibge.csv", index=False)
    print(f"  PIB: {len(df)} trimestres")


# ---------------------------------------------------------------- leilões do Tesouro
def leiloes() -> None:
    """Baixa a planilha do Tesouro com todos os leilões desde 2000. Se vier uma página no lugar da planilha, tenta de novo e mostra o que veio."""
    url = "https://sisweb.tesouro.gov.br/apex/cosis/rleiloes/arquivos/todos/desc/historico-leiloes-todos.xls"
    # Às vezes o Tesouro devolve uma página HTML no lugar da planilha; tenta de novo e, se não vier, mostra no log o que veio.
    sessao = requests.Session()
    sessao.headers.update(CAB)
    resposta = None
    for tentativa in range(3):
        try:
            resposta = sessao.get(url, timeout=120)
            if resposta.status_code == 200 and resposta.content[:4] in (b"\xd0\xcf\x11\xe0", b"PK\x03\x04"):  # .xls e .xlsx
                conteudo = resposta.content
                break
        except requests.RequestException as e:
            print(f"  Leilões: tentativa {tentativa + 1}: {str(e)[:120]}")
        time.sleep(30 * (tentativa + 1))
    else:
        # Mostra no log o que voltou no lugar da planilha, para saber se é instabilidade, bloqueio ou endereço novo.
        if resposta is not None:
            titulo = re.search(rb"<title[^>]*>(.*?)</title>", resposta.content[:20000], re.I | re.S)
            print(f"  Leilões: HTTP {resposta.status_code}, {resposta.headers.get('Content-Type', '?')}, "
                  f"{len(resposta.content)} bytes, endereço final {resposta.url}, "
                  f"título {titulo.group(1).decode('utf-8', 'replace').strip()[:100] if titulo else '(sem título)'}")
        raise RuntimeError("o Tesouro devolveu uma página no lugar da planilha de leilões (site instável); o arquivo anterior foi mantido")
    x = pd.ExcelFile(io.BytesIO(conteudo))
    cols = ["data", "titulo", "tipo", "volta", "liquidacao", "vencimento", "oferta", "taxa_media", "taxa_corte",
            "quantidade_aceita", "financeiro", "quantidade_bacen", "financeiro_bacen"]
    partes = []
    for aba in x.sheet_names:
        df = pd.read_excel(x, aba, header=None)
        df = df.iloc[:, 1:14]
        df.columns = cols
        df = df[pd.to_datetime(df.data, errors="coerce", format="mixed").notna()].copy()
        partes.append(df)
    df = pd.concat(partes, ignore_index=True)
    for c in ["data", "liquidacao", "vencimento"]:
        df[c] = pd.to_datetime(df[c], errors="coerce").dt.strftime("%Y-%m-%d")
    for c in cols[6:]:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    df["taxa_media"] = (df.taxa_media * 100).round(4)
    df["taxa_corte"] = (df.taxa_corte * 100).round(4)
    PASTA.mkdir(parents=True, exist_ok=True)
    df.sort_values(["data", "titulo", "vencimento"]).to_csv(PASTA / "leiloes_tesouro.csv", index=False)
    print(f"  Leilões: {len(df)} linhas, de {df.data.min()} a {df.data.max()}")


# ---------------------------------------------------------------- Focus mensal
def focus_mensal(desde: date) -> None:
    """Projeções mensais de IPCA e IGP-M do Focus em focus_mensais.csv."""
    linhas = []
    for ind in ["IPCA", "IGP-M"]:
        m = _olinda("ExpectativaMercadoMensais", f"Indicador eq '{ind}' and Data ge '{desde.isoformat()}' and baseCalculo eq 0",
                    "Indicador,Data,DataReferencia,Mediana,Media")
        if len(m):
            m["mes"] = m.DataReferencia.str[3:] + "-" + m.DataReferencia.str[:2] + "-01"
            linhas.append(m.rename(columns={"Indicador": "indicador", "Data": "data", "Mediana": "mediana", "Media": "media"}))
    if linhas:
        df = pd.concat(linhas)
        _upsert("focus_mensais.csv", df[["data", "indicador", "mes", "mediana", "media"]], ["data", "indicador", "mes"], ["indicador", "data", "mes"])
        print("  Focus mensal: atualizado")


# ---------------------------------------------------------------- cenário externo (FRED)
FRED_REVISAO_TOTAL = {"NFCI", "STLFSI4"}


def externo(desde: date) -> None:
    """Baixa as séries do FRED uma a uma: uma série com falha fica de fora e as outras são gravadas.
    Três falhas seguidas indicam que o FRED está recusando a coleta: para ali, para não gastar a rodada em novas tentativas."""
    partes, faltam, seguidas = [], [], 0
    c = PASTA / "externo_fred.csv"
    # dias entre as observações guardadas: 1 na diária, 7 na semanal, 28 ou mais na mensal e na trimestral
    x = pd.read_csv(c, usecols=["codigo", "data"], parse_dates=["data"]) if c.exists() else pd.DataFrame({"codigo": [], "data": []})
    passo = {cod: g.diff().median().days for cod, g in x.groupby("codigo").data if len(g) > 1}
    try:
        for cod, nome in FRED.items():
            if seguidas >= 3:
                faltam.append(cod)
                continue
            # série nova vem inteira na primeira vez. As mensais e trimestrais (payroll, PCE, PIB) e os índices de condições financeiras vêm sempre inteiros:
            # são revisados, e só o fim novo misturaria duas versões na variação do mês
            ini = desde if passo.get(cod, 99) < 28 and cod not in FRED_REVISAO_TOTAL else date(1900, 1, 1)
            # o FRED recusa User-Agent de navegador vindo de servidores; vai com o padrão do requests
            try:
                df = fred_serie(cod, lambda u: _get(u, cab={}).text, ini.isoformat())
            except Exception as e:  # noqa: BLE001
                print(f"  {e}")
                faltam.append(cod)
                seguidas += 1
                continue
            seguidas = 0
            df.insert(0, "codigo", cod)
            df.insert(1, "serie", nome)
            partes.append(df)
    finally:  # também quando a tarefa passa do limite de tempo: o que já veio não se perde
        if partes:
            novo = pd.concat(partes, ignore_index=True)
            _upsert("externo_fred.csv", novo, ["codigo", "data"], ["codigo", "data"])
            _nomes_atuais(c)
            print(f"  Externo (FRED): {len(partes)} séries, {len(novo)} linhas novas ou revistas")
    if faltam:
        raise RuntimeError(f"FRED sem resposta para {len(faltam)} de {len(FRED)} séries ({', '.join(faltam[:5])}"
                           f"{'...' if len(faltam) > 5 else ''}){'; parou após 3 falhas seguidas' if seguidas >= 3 else ''}"
                           f"; {len(partes)} gravadas")


def _nomes_atuais(caminho: Path) -> None:
    """O nome de uma série pode ser corrigido no FRED acima; as linhas antigas passam a usar o mesmo nome (os valores não mudam),
    para a mesma série não aparecer como duas, uma delas parada."""
    d = pd.read_csv(caminho, dtype={"data": str})
    novo = d.codigo.map(FRED).fillna(d.serie)
    if (novo != d.serie).any():
        d.assign(serie=novo).to_csv(caminho, index=False)


# ---------------------------------------------------------------- risco-país, prêmio de prazo, atividade e calendário
def premio_prazo() -> None:
    """Prêmio de prazo do Treasury 10 anos (modelo ACM, Fed de Nova York)."""
    x = pd.read_excel(io.BytesIO(_get("https://www.newyorkfed.org/medialibrary/media/research/data_indicators/ACMTermPremium.xls").content),
                      sheet_name="ACM Daily")
    df = pd.DataFrame({"data": pd.to_datetime(x.DATE, format="%d-%b-%Y").dt.strftime("%Y-%m-%d"),
                       "premio_10a": x.ACMTP10, "juro_esperado_10a": x.ACMRNY10, "treasury_10a_ajustado": x.ACMY10})
    df.to_csv(PASTA / "premio_prazo_acm.csv", index=False)
    print(f"  ACM: até {df.data.max()}")


ATIVIDADE_IBGE = {  # pesquisa: (tabela, variável do índice com ajuste sazonal, classificação)
    "Produção industrial (PIM)": (8888, 12607, "c544/129314"),
    "Vendas no varejo (PMC)": (8880, 7170, "c11046/56734"),
    "Volume de serviços (PMS)": (5906, 7168, "c11046/56726"),
}


def atividade_ibge() -> None:
    partes = []
    for nome, (t, v, c) in ATIVIDADE_IBGE.items():
        js = _get(f"https://apisidra.ibge.gov.br/values/t/{t}/n1/all/v/{v}/p/all/{c}").json()
        df = pd.DataFrame(js[1:])
        partes.append(pd.DataFrame({"pesquisa": nome, "data": df.D3C.str[:4] + "-" + df.D3C.str[4:6] + "-01",
                                    "indice_sa": pd.to_numeric(df.V, errors="coerce")}))
    df = pd.concat(partes).dropna()
    df.to_csv(PASTA / "atividade_ibge.csv", index=False)
    print(f"  IBGE atividade: {len(df)} linhas")


def calendario() -> None:
    """Próximas divulgações: IBGE (API de calendário), reuniões do Fed (página do Fed). As do Copom saem do painel."""
    hoje = hoje_brasilia()
    fim = hoje + timedelta(days=150)
    ini = hoje - timedelta(days=10)  # guarda os últimos 10 dias: o calendário da semana mostra o que saiu nos últimos 3 dias úteis
    js = _get(f"https://servicodados.ibge.gov.br/api/v3/calendario/?qtd=500&de={ini:%m-%d-%Y}&ate={fim:%m-%d-%Y}").json()
    nomes = {"Índice Nacional de Preços ao Consumidor Amplo": "IPCA", "Índice Nacional de Preços ao Consumidor Amplo 15": "IPCA-15",
             "Índice Nacional de Preços ao Consumidor": "INPC", "Pesquisa Industrial Mensal: Produção Física - Brasil": "Produção industrial (PIM)",
             "Pesquisa Mensal de Comércio": "Varejo (PMC)", "Pesquisa Mensal de Serviços": "Serviços (PMS)",
             "Sistema de Contas Nacionais Trimestrais": "PIB trimestral",
             "Pesquisa Nacional por Amostra de Domicílios Contínua Mensal": "Desemprego (PNAD Contínua)"}
    linhas = []
    for it in js.get("items", []):
        t = it["titulo"].strip()
        if t in nomes:
            d = it["data_divulgacao"][:10]
            linhas.append({"data": f"{d[6:10]}-{d[3:5]}-{d[0:2]}", "evento": nomes[t], "pais": "Brasil", "fonte": "IBGE"})
    try:
        txt = _get("https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm").text
        meses = {m: i for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August", "September",
                                             "October", "November", "December"], 1)}
        # a página do Fed lista também reunião sem decisão de juros (26-27/10/2027); quais têm decisão está em config/fomc.json
        decisoes = json.loads((DADOS.parent / "config" / "fomc.json").read_text(encoding="utf-8"))["decisoes"]
        for ano in (hoje.year, hoje.year + 1):
            i = txt.find(f"{ano} FOMC Meetings")
            if i < 0:
                continue
            seg = txt[i:i + 8000]
            for mes, dias in re.findall(r"fomc-meeting__month[^>]*>\s*<strong>([^<]+)</strong>.*?fomc-meeting__date[^>]*>([^<]+)<", seg, re.S):
                m = meses.get(mes.split("/")[-1].strip())
                dia = re.findall(r"\d+", dias)
                data = f"{ano}-{m:02d}-{int(dia[-1]):02d}" if m and dia else ""
                if data and (data in decisoes or data > max(decisoes)):
                    linhas.append({"data": data, "evento": "Decisão do Fed (FOMC)", "pais": "EUA", "fonte": "Federal Reserve"})
    except Exception as e:
        print(f"  calendário do Fed: {e}")
    df = pd.DataFrame(linhas)
    df = df[(df.data >= ini.isoformat())].drop_duplicates().sort_values("data")
    df.to_csv(PASTA / "calendario.csv", index=False)
    print(f"  Calendário: {len(df)} eventos")


def _global() -> None:
    import global_dados
    if global_dados.atualizar():
        raise RuntimeError("uma ou mais fontes do cenário global falharam (ver acima)")


def _fiscal() -> None:
    import fiscal
    if fiscal.atualizar():
        raise RuntimeError("uma ou mais fontes fiscais falharam (ver acima)")


def _fiscal_divida() -> None:
    import fiscal_divida
    if fiscal_divida.atualizar():
        raise RuntimeError("uma ou mais fontes da dívida e das expectativas fiscais falharam (ver acima)")


def _economia_real() -> None:
    import economia_real
    if economia_real.atualizar():
        raise RuntimeError("uma ou mais fontes da economia real falharam (ver acima)")


def _global_macro() -> None:
    import global_macro
    if global_macro.atualizar():
        raise RuntimeError("uma ou mais fontes do Global Macro falharam (ver acima)")


def _focus_extra(desde: date) -> None:
    __import__("coleta_extra").focus(desde)


def _fed_sep() -> None:
    __import__("coleta_extra").fed_sep()


def _gpr() -> None:
    __import__("coleta_extra").gpr()


def _liquidez() -> None:
    import liquidez
    if liquidez.atualizar():
        raise RuntimeError("uma ou mais fontes de liquidez, posicionamento ou commodities falharam (ver acima)")


def _credito_privado() -> None:
    import credito_privado
    if credito_privado.atualizar():
        raise RuntimeError("uma ou mais fontes de crédito privado falharam (ver acima)")


def _b3_participacao() -> None:
    import b3_participacao
    if b3_participacao.atualizar():
        raise RuntimeError("Boletim Diário da B3 não lido")


def _bolsa_pl() -> None:
    import bolsa_pl
    bolsa_pl.atualizar(hoje_brasilia())


def _indices_b3() -> None:
    import indices_b3
    n = indices_b3.atualizar(hoje_brasilia())
    if n:
        raise RuntimeError(f"{n} índice(s) da B3 não atualizaram (ver acima)")


def _politica() -> None:
    import politica
    if politica.atualizar():
        raise RuntimeError("uma ou mais fontes da página Política falharam (ver acima)")


def _anbima_projecoes() -> None:
    """Projeções do IPCA e do IGP-M do mês pelo Comitê Macroeconômico da ANBIMA (acumula a cada coleta)."""
    from pyield.anbima import projecoes as pj
    linhas = []
    for ind, f in (("IPCA", pj.ipca_taxa_projetada), ("IGP-M", pj.igpm_taxa_projetada)):
        p = f()
        if p is None:
            continue
        linhas.append({"indicador": ind, "mes": p.competencia.isoformat(), "projecao": round(float(p.valor_projetado) * 100, 4),
                       "data_coleta_anbima": p.data_coleta.isoformat(), "data_validade": p.data_validade.isoformat()})
    c = PASTA / "projecoes_anbima.csv"
    novo = pd.DataFrame(linhas, columns=["indicador", "mes", "projecao", "data_coleta_anbima", "data_validade"])
    if c.exists():
        novo = pd.concat([pd.read_csv(c, dtype=str), novo.astype(str)])
    novo = novo.drop_duplicates(["indicador", "mes", "data_coleta_anbima"], keep="first").sort_values(["mes", "indicador", "data_coleta_anbima"])
    novo.to_csv(c, index=False)
    print(f"  Projeções ANBIMA: {len(linhas)} no dia, {len(novo)} guardadas")


def _calendario() -> None:
    import calendario
    calendario.atualizar()


def _feds_e_swaps() -> None:
    import openbb_eua
    openbb_eua.atualizar()


def _mundo() -> None:
    import mundo
    mundo.atualizar()


def _leituras() -> None:
    import leituras
    leituras.atualizar()


FALHAS: list[str] = []  # nomes das tarefas que falharam na última chamada de atualizar() (a rotina decide o que é grave)
MOTIVOS: dict[str, str] = {}  # por que cada uma falhou, para o relato da rodada


class _Copia:
    """Repassa a saída e guarda as linhas: os coletores com várias fontes só dizem qual falhou no texto impresso."""
    def __init__(self, saida):
        self.saida, self.texto = saida, []

    def write(self, s):
        self.texto.append(s)
        return self.saida.write(s)

    def __getattr__(self, nome):  # flush, isatty, encoding...: o que a saída original tem
        return getattr(self.saida, nome)


def _motivo(e: BaseException, texto: str) -> str:
    detalhe = [x.strip() for x in texto.splitlines() if re.search(r"erro|falh", x, re.I)]
    return f"{e}".replace("(ver acima)", "") + ("" if "(ver acima)" not in f"{e}" or not detalhe else ": " + " | ".join(detalhe[-3:]))
# Tempo máximo da coleta macro. Passado o limite, as tarefas que faltam ficam para a próxima rodada
# (contam como falha do dia), para a rodada do GitHub (limite de 75 min) ter tempo de gravar o que já coletou.
ORCAMENTO_MIN = float(os.environ.get("ORCAMENTO_MACRO_MIN", "45"))


def sem_tempo(inicio: float, agora: float, orcamento_min: float = ORCAMENTO_MIN) -> bool:
    """True quando a coleta macro já passou do orçamento (em minutos)."""
    return orcamento_min > 0 and (agora - inicio) / 60 > orcamento_min


# Tempo máximo de uma tarefa. A mais lenta (Política) leva de 2 a 8 min; em 22/12/2026 a rodada
# bateu nos 75 min com uma tarefa aberta, porque o orçamento acima só é conferido entre uma tarefa e outra.
LIMITE_TAREFA_MIN = 12


class TempoEsgotado(BaseException):
    """Não é Exception de propósito: os coletores tratam Exception item a item e gravariam o arquivo pela metade."""


@contextmanager
def limite_de_tempo(minutos: float):
    """Passado o limite, a próxima consulta à internet interrompe a tarefa. Nunca corta uma gravação de arquivo no meio."""
    fim, original = time.monotonic() + minutos * 60, requests.Session.request

    def request(self, *args, **kwargs):
        if time.monotonic() > fim:
            raise TempoEsgotado(f"passou de {minutos:.0f} min; fica para a próxima rodada")
        return original(self, *args, **kwargs)

    requests.Session.request = request
    try:
        yield
    finally:
        requests.Session.request = original


# Nova tentativa, no fim da coleta, só do que falhou (fonte fora por alguns segundos, tempo de conexão esgotado).
# Só começa com folga de tempo: uma tarefa leva no máximo LIMITE_TAREFA_MIN, e a rodada continua dentro do orçamento.
ESPERA_REPESCAGEM_S = 60
REPESCAGEM_ATE_MIN = ORCAMENTO_MIN - LIMITE_TAREFA_MIN


def _rodar(nome: str, f, limite_min: float) -> str | None:
    """Roda uma tarefa e devolve o motivo da falha, ou None. Uma fonte com problema não derruba as outras."""
    t0, copia, motivo = time.monotonic(), _Copia(sys.stdout), None
    try:
        with limite_de_tempo(limite_min), redirect_stdout(copia):
            f()
    except (Exception, TempoEsgotado) as e:
        motivo = _motivo(e, "".join(copia.texto))
        print(f"  ERRO {nome}: {e}")
    print(f"    ({nome}: {time.monotonic() - t0:.0f} s)", flush=True)
    return motivo


def atualizar(historico: bool = False) -> int:
    """Roda todas as coletas macro, uma por uma; quem falha entra em FALHAS e MOTIVOS e mantém o arquivo antigo. historico=True relê tudo."""
    hoje = hoje_brasilia()
    FALHAS.clear()
    MOTIVOS.clear()
    tarefas = [
        ("SGS", lambda: sgs(date(2000, 1, 1) if historico else hoje - timedelta(days=120))),
        ("Focus", lambda: focus(date(2015, 1, 1) if historico else hoje - timedelta(days=21))),
        ("Focus mensal", lambda: focus_mensal(date(2020, 1, 1) if historico else hoje - timedelta(days=21))),
        ("Externo", lambda: externo(date(1990, 1, 1) if historico else hoje - timedelta(days=60))),
        ("Focus de preços, emprego e contas externas", lambda: _focus_extra(date(2021, 1, 1) if historico else hoje - timedelta(days=21))),
        ("Projeções do Fed (SEP)", lambda: _fed_sep()),
        ("Risco geopolítico (GPR)", lambda: _gpr()),
        ("Copom", copom), ("PIB", pib), ("Leilões", leiloes),
        # EMBI+ fora da coleta: a série parou em 07/2024
        ("Prêmio de prazo ACM", premio_prazo), ("Atividade IBGE", atividade_ibge), ("Calendário", calendario),
        ("Fundos CVM", lambda: __import__("cvm_fluxos").atualizar()),
        ("Cenário global", _global),
        ("Comparação entre países (BIS, OCDE, IBGE)", _mundo),
        ("Fiscal", _fiscal),
        ("Política fiscal: dívida, emissões, IFI, Prisma e gastos tributários", _fiscal_divida),
        ("Economia real: inflação por grupo, PIB, PNAD, energia, comércio exterior e nowcasts", _economia_real),
        ("Global Macro: Tesouro americano, TIC, OCDE, BIS, FMI e Banco Mundial", _global_macro),
        ("Liquidez global: BIS, OFR, CFTC, EIA, USDA, Banco Mundial e balanço de pagamentos", _liquidez),
        ("Feds regionais e swaps em reais (OpenBB)", _feds_e_swaps),
        ("Crédito privado: debêntures ANBIMA, ofertas e setores da CVM", _credito_privado),
        ("Fluxo por investidor (B3)", _b3_participacao),
        ("P/L do Ibovespa (B3 e CVM)", _bolsa_pl),
        ("Índices de ações da B3", _indices_b3),
        ("Política (Câmara e Senado)", _politica),
        ("Projeções ANBIMA (IPCA e IGP-M)", _anbima_projecoes),
        ("Leituras do cenário", _leituras),
        ("Política monetária (SGS, Focus com estatísticas e textos do Copom)", lambda: __import__("monetario").atualizar(historico)),
        ("Probabilidades dos cenários (histórico)", lambda: __import__("cenario_prob").atualizar()),
        ("Edições do resumo do dia (histórico)", lambda: __import__("resumo_diario").atualizar()),
        ("Calendário econômico e CLI da OCDE (OpenBB)", _calendario),
    ]
    limite = float("inf") if historico else LIMITE_TAREFA_MIN  # a carga completa demora mesmo
    inicio, falhou = time.monotonic(), {}  # nome -> (tarefa, motivo)
    for nome, f in tarefas:
        if nome not in ("SGS", "Focus") and sem_tempo(inicio, time.monotonic()):
            falhou[nome] = (f, f"não houve tempo: a coleta macro passou de {ORCAMENTO_MIN:.0f} min")
            print(f"  PULADA {nome}: coleta macro passou de {ORCAMENTO_MIN:.0f} min; fica para a próxima rodada")
            continue
        motivo = _rodar(nome, f, limite)
        if motivo:
            falhou[nome] = (f, motivo)
    if falhou and (time.monotonic() - inicio) / 60 < REPESCAGEM_ATE_MIN:
        print(f"  Nova tentativa do que falhou: {', '.join(falhou)}", flush=True)
        time.sleep(ESPERA_REPESCAGEM_S)
        for nome, (f, _) in list(falhou.items()):
            if (time.monotonic() - inicio) / 60 >= REPESCAGEM_ATE_MIN:
                break
            motivo = _rodar(nome, f, limite)
            if motivo:
                falhou[nome] = (f, motivo)
            else:
                del falhou[nome]
    FALHAS.extend(falhou)
    MOTIVOS.update({nome: motivo for nome, (_, motivo) in falhou.items()})
    return len(falhou)


if __name__ == "__main__":
    sys.exit(1 if atualizar(historico=len(sys.argv) > 1 and sys.argv[1] == "historico") else 0)
