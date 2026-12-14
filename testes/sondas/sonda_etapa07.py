"""Sonda temporária da etapa 07, rodada 2: chaves exatas da OCDE e paginação do Tesouro (removida antes do PR)."""
import io, json, time
from pathlib import Path
import pandas as pd, requests

OUT = Path(__file__).parent / "saida07"; OUT.mkdir(exist_ok=True)
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
rel = []
A = "USA+EA20+CHN+JPN+GBR+BRA+MEX+CHL+COL+IND"
O = "https://sdmx.oecd.org/public/rest/data/"
def oecd(nome, q):
    try:
        r = requests.get(O + q, headers=CAB, timeout=180)
        rel.append(f"## {nome}\n{q}\nHTTP {r.status_code} {len(r.text)}")
        if r.status_code == 200:
            df = pd.read_csv(io.StringIO(r.text))
            cols = [c for c in df.columns if c not in ("DATAFLOW", "TIME_PERIOD", "OBS_VALUE", "OBS_STATUS", "UNIT_MULT", "DECIMALS", "BASE_PER", "REF_YEAR_PRICE", "CONF_STATUS", "CURRENCY")]
            g = df.groupby(cols).agg(ini=("TIME_PERIOD", "min"), fim=("TIME_PERIOD", "max"), n=("OBS_VALUE", "size"), ult=("OBS_VALUE", "last")).reset_index()
            rel.append(g.to_string(max_rows=200))
        else:
            rel.append(r.text[:300])
    except Exception as e:
        rel.append(f"## {nome} ERRO {e}")
    time.sleep(5)

oecd("desemprego", f"OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,1.0/{A}+EA20+EU27_2020.UNE_LF_M.PT_LF_SUB._Z.Y._T.Y_GE15._Z.M?startPeriod=2024-01&format=csv")
oecd("precos", f"OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/{A}+EA20.M.N.CPI.._T+_TXCP01_NRG.N.GY?startPeriod=2025-06&format=csv")
oecd("precos_hicp", f"OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/EA20.M.HICP.CPI.._T+_TXCP01_NRG.N.GY?startPeriod=2025-06&format=csv")
oecd("pib", f"OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD,1.1/Q.Y.{A}+EA20.S1.S1.B1GQ._Z._Z._Z.PC.L..?startPeriod=2024-Q1&format=csv")
oecd("juros", f"OECD.SDD.STES,DSD_STES@DF_FINMARK,4.0/{A}+EA20.M.IRLT+IR3TIB.PA.....?startPeriod=2025-06&format=csv")
oecd("kei", f"OECD.SDD.STES,DSD_KEI@DF_KEI,4.0/{A}+EA20.M......?startPeriod=2026-01&format=csv")
oecd("indserv41", f"OECD.SDD.STES,DSD_STES@DF_INDSERV,4.1/{A}+EA20.M.......?startPeriod=2026-01&format=csv")

FD = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service"
for nome, ep in [("mts_mth", "/v1/accounting/mts/mts_table_1?filter=record_type_cd:eq:MTH&page[size]=10000&fields=record_date,classification_desc,current_month_gross_rcpt_amt,current_month_gross_outly_amt,current_month_dfct_sur_amt,src_line_nbr"),
                 ("tgm_dts_close", "/v1/accounting/dts/operating_cash_balance?filter=account_type:eq:Treasury General Account (TGA) Closing Balance&page[size]=10000&fields=record_date,open_today_bal"),
                 ("dts_tipos", "/v1/accounting/dts/operating_cash_balance?filter=record_date:eq:2021-12-01&page[size]=50&fields=record_date,account_type,open_today_bal,close_today_bal"),
                 ("debt_penny_all", "/v2/accounting/od/debt_to_penny?page[size]=10000&fields=record_date,tot_pub_debt_out_amt,debt_held_public_amt"),
                 ("leiloes_recentes", "/v1/accounting/od/auctions_query?filter=auction_date:gte:2026-09-01&page[size]=500&fields=auction_date,security_type,security_term,high_yield,high_investment_rate,high_discnt_rate,bid_to_cover_ratio,offering_amt,total_accepted,indirect_bidder_accepted,direct_bidder_accepted,primary_dealer_accepted,comp_accepted,inflation_index_security,floating_rate,cash_management_bill_cmb,reopening")]:
    try:
        r = requests.get(FD + ep, headers=CAB, timeout=180); j = r.json()
        rel.append(f"## {nome} HTTP {r.status_code} n {len(j.get('data', []))} meta {j.get('meta', {}).get('total-count')} pages {j.get('meta', {}).get('total-pages')}")
        d = j.get("data", [])
        rel.append(json.dumps(d[:3], ensure_ascii=False)); rel.append(json.dumps(d[-3:], ensure_ascii=False))
        if nome == "dts_tipos": rel.append(json.dumps(d, ensure_ascii=False))
    except Exception as e:
        rel.append(f"## {nome} ERRO {e}")

try:
    r = requests.get("https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/mfhhis01.txt", headers=CAB, timeout=60)
    rel.append(f"## tic historico HTTP {r.status_code} {len(r.text)}\n{r.text[:1500]}")
except Exception as e:
    rel.append(f"tic hist ERRO {e}")
for c in ["MTSR133FMS", "MTSO133FMS"]:
    r = requests.get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={c}&cosd=2026-01-01", timeout=60)
    rel.append(f"FRED {c}: {r.status_code} {r.text[-80:]}")
(OUT / "relatorio.txt").write_text("\n".join(rel))
