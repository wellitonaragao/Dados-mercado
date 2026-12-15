"""Sonda temporária da etapa 08: testa as fontes antes de integrar. Removida antes do PR."""
import io, json, re, sys, time, zipfile, traceback
from pathlib import Path
import pandas as pd
import requests

OUT = Path("testes/sondas/saida08"); OUT.mkdir(parents=True, exist_ok=True)
REL = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s); REL.append(s)

def get(url, cab=None, **kw):
    try:
        r = requests.get(url, headers=cab if cab is not None else {"User-Agent": "Mozilla/5.0 (coleta de dados publicos)"}, timeout=90, **kw)
        return r
    except Exception as e:
        log("  EXC", url[:100], str(e)[:150]); return None

def bloco(nome, f):
    log(f"\n=== {nome}")
    try: f()
    except Exception as e: log("  ERRO", repr(e)[:300]); log(traceback.format_exc()[-600:])

def fred():
    for c in ["RRPONTSYD", "WRESBAL", "ECBASSETSW", "JPNASSETS", "M2SL", "WSHOTSL", "WSHOMCB", "STLFSI4", "DCOILWTICO", "DHHNGSP",
              "PMAIZMTUSDM", "PWHEAMTUSDM", "PCOFFOTMUSDM", "PNGASUSUSDM", "PGOLDUSDM", "DEXUSEU", "DEXJPUS", "DEXCHUS",
              "MYAGM2CNM189N", "MABMM301CNM189S", "WLRRAL", "TOTRESNS", "MYAGM2EZM196N", "MABMM301JPM189S"]:
        r = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={c}&cosd=1990-01-01", cab={})
        if r is None or r.status_code != 200: log(" ", c, "HTTP", None if r is None else r.status_code); continue
        df = pd.read_csv(io.StringIO(r.text)); df.columns = ["data", "v"]; df["v"] = pd.to_numeric(df.v, errors="coerce"); df = df.dropna()
        log(" ", c, len(df), df.data.min() if len(df) else "-", df.data.max() if len(df) else "-", df.v.iloc[-1] if len(df) else "-")
        df.to_csv(OUT / f"fred_{c}.csv", index=False)

def bis_cbta():
    for url in ["https://stats.bis.org/api/v1/data/WS_CBTA/all/all?format=csv",
                "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBTA/1.0/*?format=csv"]:
        r = get(url)
        log(" ", url[:80], None if r is None else (r.status_code, len(r.content)))
        if r is not None and r.status_code == 200 and len(r.content) > 1000:
            df = pd.read_csv(io.StringIO(r.text), low_memory=False); log("  colunas", list(df.columns)[:30])
            (OUT / "bis_cbta_head.txt").write_text(df.head(40).to_string())
            keep = [c for c in df.columns if c in ("FREQ", "REF_AREA", "UNIT_MEASURE", "TIME_PERIOD", "OBS_VALUE", "KEY", "Reference area", "Unit of measure")]
            df[keep].to_csv(OUT / "bis_cbta.csv", index=False)
            for c in ("REF_AREA", "UNIT_MEASURE", "FREQ"):
                if c in df: log("  ", c, sorted(df[c].dropna().unique())[:80])
            if "REF_AREA" in df and "TIME_PERIOD" in df:
                log("  ultimos", df.groupby("REF_AREA").TIME_PERIOD.max().to_dict())
            break

def ofr():
    r = get("https://www.financialresearch.gov/financial-stress-index/data/fsi.csv")
    log("  OFR", None if r is None else (r.status_code, len(r.content), r.text[:300].replace("\n", " | ")))
    if r is not None and r.status_code == 200: (OUT / "ofr_fsi.csv").write_bytes(r.content)

def cftc():
    for ds, nome in [("72hh-3qpy", "desagregado"), ("gpe5-46if", "TFF"), ("6dca-aqww", "legado")]:
        r = get(f"https://publicreporting.cftc.gov/resource/{ds}.json?$limit=2&$order=report_date_as_yyyy_mm_dd DESC")
        log(" ", nome, None if r is None else r.status_code)
        if r is not None and r.status_code == 200:
            js = r.json(); log("   campos", sorted(js[0].keys())[:120] if js else "vazio")
            (OUT / f"cftc_{nome}_amostra.json").write_text(json.dumps(js, indent=1)[:20000])
    codigos = {"067651": "WTI", "06765T": "Brent last day", "088691": "Ouro", "085692": "Cobre", "005602": "Soja", "002602": "Milho",
               "001602": "Trigo SRW", "083731": "Café", "023651": "Gás natural", "102741": "Real brasileiro", "13874A": "E-mini S&P",
               "043602": "T-note 10a", "098662": "Índice do dólar", "020601": "T-bond", "133741": "Bitcoin"}
    for ds in ["72hh-3qpy", "gpe5-46if"]:
        for cod, nome in codigos.items():
            r = get(f"https://publicreporting.cftc.gov/resource/{ds}.json?cftc_contract_market_code={cod}&$limit=3&$order=report_date_as_yyyy_mm_dd DESC")
            if r is None or r.status_code != 200: continue
            js = r.json()
            if js: log("  ", ds, cod, nome, "->", js[0].get("market_and_exchange_names"), js[0].get("report_date_as_yyyy_mm_dd"), "OI", js[0].get("open_interest_all"))
    # histórico completo de um contrato para medir tamanho
    r = get("https://publicreporting.cftc.gov/resource/72hh-3qpy.json?cftc_contract_market_code=067651&$limit=50000&$select=report_date_as_yyyy_mm_dd,open_interest_all,m_money_positions_long_all,m_money_positions_short_all")
    if r is not None and r.status_code == 200: log("  WTI hist", len(r.json()), r.json()[-1] if r.json() else "")

def eia():
    for nome, url in [("petroleo", "https://www.eia.gov/dnav/pet/hist_xls/WCESTUS1w.xls"),
                      ("gas", "https://www.eia.gov/dnav/ng/hist_xls/NW2_EPG0_SWO_R48_BCFw.xls")]:
        r = get(url); log(" ", nome, None if r is None else (r.status_code, len(r.content), r.headers.get("Content-Type")))
        if r is not None and r.status_code == 200:
            try:
                x = pd.ExcelFile(io.BytesIO(r.content)); log("   abas", x.sheet_names)
                df = pd.read_excel(x, x.sheet_names[1], skiprows=2); log("   ", df.columns.tolist(), len(df)); log("   ", df.tail(2).to_string())
                df.to_csv(OUT / f"eia_{nome}.csv", index=False)
            except Exception as e: log("   leitura", e)

def wb():
    r = get("https://www.worldbank.org/en/research/commodity-markets")
    log("  pagina", None if r is None else (r.status_code, len(r.content)))
    if r is None: return
    links = sorted(set(re.findall(r'https?://[^"\']+CMO-Historical-Data-Monthly\.xlsx', r.text)))
    log("  links", links)
    if links:
        x = get(links[0]); log("  xlsx", x.status_code, len(x.content))
        xl = pd.ExcelFile(io.BytesIO(x.content)); log("  abas", xl.sheet_names)
        df = pd.read_excel(xl, "Monthly Prices", header=None, nrows=8); log(df.iloc[:8, :12].to_string())
        (OUT / "wb_cmo.xlsx").write_bytes(x.content)

def usda():
    for nome in ["psd_grains_pulses_csv.zip", "psd_oilseeds_csv.zip", "psd_coffee_csv.zip"]:
        r = get(f"https://apps.fas.usda.gov/psdonline/downloads/{nome}")
        log(" ", nome, None if r is None else (r.status_code, len(r.content), r.headers.get("Content-Type")))
        if r is not None and r.status_code == 200 and r.content[:2] == b"PK":
            z = zipfile.ZipFile(io.BytesIO(r.content)); n = z.namelist(); log("   ", n)
            df = pd.read_csv(z.open(n[0]), low_memory=False); log("   ", df.columns.tolist(), len(df))
            log("   commodities", sorted(df.Commodity_Description.unique())[:40])
            log("   atributos", sorted(df.Attribute_Description.unique())[:40])
            w = df[(df.Country_Name.str.contains("World", na=False))] if "Country_Name" in df else df.head(0)
            log("   mundo linhas", len(w), sorted(df.Country_Name.unique())[:5] if "Country_Name" in df else "")
            sub = df[df.Commodity_Description.isin(["Corn", "Wheat", "Oilseed, Soybean", "Coffee, Green"]) & (df.Market_Year >= 2015)]
            sub.to_csv(OUT / f"usda_{nome[:-8]}.csv", index=False)

def bcb():
    for q in ["investimento direto no país", "investimentos em carteira", "investimento estrangeiro em carteira", "ingressos de investimento"]:
        r = get("https://dadosabertos.bcb.gov.br/api/3/action/package_search", params={"q": q, "rows": 25})
        if r is None or r.status_code != 200: log("  ckan", q, None if r is None else r.status_code); continue
        for p in r.json()["result"]["results"]:
            cod = [x.get("url") for x in p.get("resources", []) if "bcdata.sgs" in (x.get("url") or "")]
            log("  ", q, "|", p.get("title")[:110], "|", (re.findall(r"sgs\.(\d+)", cod[0]) if cod else ""))
    for c in [22885, 22886, 22887, 22888, 22889, 22890, 22891, 22906, 22914, 22915, 22916, 22917, 22918, 22919, 22920, 23646, 23647]:
        r = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{c}/dados/ultimos/2?formato=json")
        log("  sgs", c, None if r is None else (r.status_code, r.text[:120]))

for n, f in [("FRED", fred), ("BIS CBTA", bis_cbta), ("OFR", ofr), ("CFTC", cftc), ("EIA", eia), ("Banco Mundial", wb), ("USDA", usda), ("BCB", bcb)]:
    bloco(n, f)
(OUT / "relatorio.txt").write_text("\n".join(REL))
