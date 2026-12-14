"""Sonda temporária da etapa 07: testa de verdade os endpoints candidatos (removida antes do PR)."""
import io, json, time, traceback
from pathlib import Path
import pandas as pd, requests

OUT = Path(__file__).parent / "saida07"; OUT.mkdir(exist_ok=True)
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
rel = []

def get(url, cab=CAB, t=90):
    r = requests.get(url, headers=cab, timeout=t)
    return r

def teste(nome, url, cab=CAB, amostra=True):
    try:
        r = get(url, cab)
        txt = r.text
        rel.append(f"## {nome}\nURL {url}\nHTTP {r.status_code} tam {len(txt)} tipo {r.headers.get('content-type')}\n{txt[:900]}\n")
        if amostra and r.status_code == 200:
            (OUT / (nome.replace('/', '_').replace(' ', '_')[:60] + ".txt")).write_text(txt[:200000])
    except Exception as e:
        rel.append(f"## {nome}\nURL {url}\nERRO {type(e).__name__}: {e}\n")

# FRED: códigos candidatos (só confirma existência e últimas datas)
FRED = ["DFII5", "DFII30", "T5YIE", "JTSJOL", "JTSQUR", "JTSHIL", "UNEMPLOY", "CES0500000003", "PCEC96", "PCE", "INDPRO", "TCU",
        "BUSLOANS", "TOTALSL", "GDP", "FDHBFIN", "GFDEBTN", "FYFSD", "MTSDS133FMS", "A091RC1Q027SBEA", "FYOINT", "FYGFDPUN",
        "DEXJPUS", "DEXUSEU", "DEXCHUS", "DEXUSUK", "DEXBZUS", "DEXMXUS", "DEXINUS", "THREEFYTP10", "RRPONTSYD", "WTREGEN",
        "ECBASSETSW", "JPNASSETS", "SOFR", "CPIAUCSL", "STLFSI4", "BAMLH0A0HYM2", "DGS30", "DFII10", "PAYEMS",
        "LRHUTTTTEZM156S", "LRHUTTTTJPM156S", "LRHUTTTTGBM156S"]
for c in FRED:
    try:
        r = requests.get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={c}&cosd=2024-01-01", timeout=60)
        linhas = r.text.strip().splitlines()
        rel.append(f"FRED {c}: HTTP {r.status_code} {len(linhas)} linhas; primeira {linhas[1] if len(linhas)>1 else ''}; última {linhas[-1] if linhas else ''}")
    except Exception as e:
        rel.append(f"FRED {c}: ERRO {e}")
    time.sleep(0.5)

# Tesouro americano: Fiscal Data API
FD = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service"
for nome, ep in [("debt_to_penny", "/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=3"),
                 ("mts_table_1", "/v1/accounting/mts/mts_table_1?sort=-record_date&page[size]=40"),
                 ("interest_expense", "/v2/accounting/od/interest_expense?sort=-record_date&page[size]=10"),
                 ("auctions_query", "/v1/accounting/od/auctions_query?sort=-auction_date&page[size]=5"),
                 ("upcoming_auctions", "/v1/accounting/od/upcoming_auctions?sort=-record_date&page[size]=20"),
                 ("dts_operating_cash", "/v1/accounting/dts/operating_cash_balance?sort=-record_date&page[size]=8"),
                 ("avg_interest_rates", "/v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=20"),
                 ("mts_table_1_antigo", "/v1/accounting/mts/mts_table_1?sort=record_date&page[size]=3"),
                 ("debt_to_penny_antigo", "/v2/accounting/od/debt_to_penny?sort=record_date&page[size]=2"),
                 ("auctions_antigo", "/v1/accounting/od/auctions_query?sort=auction_date&page[size]=2"),
                 ("dts_antigo", "/v1/accounting/dts/operating_cash_balance?sort=record_date&page[size]=4"),
                 ("interest_expense_antigo", "/v2/accounting/od/interest_expense?sort=record_date&page[size]=2")]:
    teste("fiscaldata_" + nome, FD + ep)

# TIC (participação estrangeira): tabela de principais detentores
teste("tic_mfh", "https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt")
teste("tic_mfh2", "https://home.treasury.gov/data/treasury-international-capital-tic-system-home-page/tic-forms-instructions/securities-b-portfolio-holdings-of-us-and-foreign-securities")

# OCDE
O = "https://sdmx.oecd.org/public/rest/data/"
for nome, q in [("oecd_desemprego", "OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,1.0/all?startPeriod=2025-06&format=csv"),
                ("oecd_precos", "OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/all?startPeriod=2025-08&format=csv"),
                ("oecd_pib", "OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD,1.1/all?startPeriod=2025-Q1&format=csv"),
                ("oecd_producao", "OECD.SDD.STES,DSD_STES@DF_INDSERV,4.0/all?startPeriod=2025-06&format=csv"),
                ("oecd_juros", "OECD.SDD.STES,DSD_STES@DF_FINMARK,4.0/all?startPeriod=2025-08&format=csv")]:
    teste(nome, O + q); time.sleep(4)

# BIS
B = "https://stats.bis.org/api/v2/data/dataflow/BIS/"
for nome, q in [("bis_credito", "WS_TC/2.0/Q.US+XM+CN+JP+GB+BR+MX+CL+CO+IN.P.A.M.770.A?startPeriod=2023-Q1&format=csv"),
                ("bis_credito_v1", "WS_TC/1.0/Q.US+XM+CN+JP+GB+BR.P.A.M.770.A?startPeriod=2023-Q1&format=csv"),
                ("bis_cambio", "WS_XRU/1.0/M.US+XM+CN+JP+GB+BR+MX+CL+CO+IN..?startPeriod=2025-06&format=csv"),
                ("bis_reer", "WS_EER/1.0/M.R.B.US+XM+CN+JP+GB+BR+MX+CL+CO+IN?startPeriod=2025-06&format=csv"),
                ("bis_dsr", "WS_DSR/1.0/Q.US+XM+CN+JP+GB+BR.P?startPeriod=2024-Q1&format=csv"),
                ("bis_cpi", "WS_LONG_CPI/1.0/M.US.771?startPeriod=2025-06&format=csv")]:
    teste(nome, B + q); time.sleep(2)

# FMI DataMapper
for ind in ["BCA_NGDPD", "GGXWDG_NGDP", "GGXCNL_NGDP", "LUR", "NGDP_RPCH", "PCPIPCH", "GGXONLB_NGDP", "PCPIEPCH"]:
    try:
        js = get(f"https://www.imf.org/external/datamapper/api/v1/{ind}").json()
        v = js.get("values", {}).get(ind, {})
        rel.append(f"FMI {ind}: países {len(v)}; EURO {'EURO' in v}; USA 2025 {v.get('USA', {}).get('2025')}; CHN {v.get('CHN', {}).get('2025')}; BRA {v.get('BRA', {}).get('2025')}")
    except Exception as e:
        rel.append(f"FMI {ind}: ERRO {e}")

# Banco Mundial: reservas
teste("wb_reservas", "https://api.worldbank.org/v2/country/USA;CHN;JPN;GBR;BRA;EMU;MEX;CHL;COL;IND/indicator/FI.RES.TOTL.CD?format=json&per_page=200&date=2020:2025")

# BCE: núcleo HICP e agregados
teste("bce_balanco", "https://data-api.ecb.europa.eu/service/data/ILM/W.U2.C.T000000.Z5.Z01?format=csvdata&lastNObservations=3")
# Banco do Japão e Banco da Inglaterra
teste("boe_iadb", "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&SeriesCodes=IUDBEDR&Datefrom=01/Jan/2025&Dateto=now&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N")
teste("boj_api", "https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=FM01&code=STRDCLUCON")
# China, NBS
teste("nbs", "https://data.stats.gov.cn/english/easyquery.htm?m=QueryData&dbcode=hgyd&rowcode=zb&colcode=sj&wds=%5B%5D&dfwds=%5B%7B%22wdcode%22%3A%22zb%22%2C%22valuecode%22%3A%22A01010101%22%7D%5D")
# BLS v1 (sem chave)
try:
    r = requests.post("https://api.bls.gov/publicAPI/v1/timeseries/data/", json={"seriesid": ["JTS000000000000000JOL", "CES0500000003"], "startyear": "2024", "endyear": "2026"}, timeout=60, headers=CAB)
    rel.append(f"BLS v1: HTTP {r.status_code} {r.text[:600]}")
except Exception as e:
    rel.append(f"BLS v1: ERRO {e}")

(OUT / "relatorio.txt").write_text("\n".join(rel))
print("\n".join(rel)[:3000])
