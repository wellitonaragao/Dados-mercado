import requests,io,time,json
import pandas as pd
P="USA+EA20+DEU+FRA+ITA+ESP+GBR+JPN+CAN+AUS+CHE+KOR+CHN+IND+IDN+BRA+MEX+CHL+COL+PER+ZAF+TUR+G20"
U={"padrao":{"User-Agent":"Mozilla/5.0 (dados-mercado)"},"navegador":{"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36","Accept":"*/*"},"csv":{"Accept":"application/vnd.sdmx.data+csv;version=1.0.0"}}
bis=["https://stats.bis.org/api/v2/data/dataflow/BIS/WS_LONG_CPI/1.0/M.US+BR.771?startPeriod=2026-06&format=csv","https://stats.bis.org/api/v1/data/WS_LONG_CPI/M.US+BR.771?startPeriod=2026-06&format=csv","https://data.bis.org/static/bulk/WS_LONG_CPI_csv_col.zip","https://data.bis.org/static/bulk/WS_CBPOL_csv_col.zip","https://data.bis.org/static/bulk/WS_LONG_CPI_csv_flat.zip","https://data.bis.org/","https://www.bis.org/"]
out=[]
def p(*a):
    t=" ".join(map(str,a));print(t,flush=True);out.append(t)
for u in bis:
    for n,h in U.items():
        try:
            r=requests.get(u,headers=h,timeout=60);p(r.status_code,n,len(r.content),u[:110],r.headers.get("retry-after"),r.headers.get("server"),r.headers.get("last-modified"),repr(r.text[:150]) if r.status_code!=200 else "")
        except Exception as e:p("ERRO",n,u[:90],repr(e)[:120])
        time.sleep(2)
def oc(u,t):
    try:
        r=requests.get(u,headers=U["padrao"],timeout=120)
        if r.status_code!=200:p(t,r.status_code,r.text[:200]);return
        d=pd.read_csv(io.StringIO(r.text));g=[c for c in d.columns if c not in("TIME_PERIOD","OBS_VALUE","DATAFLOW","REF_AREA") and d[c].nunique()>1 and d[c].nunique()<8]
        x=d.dropna(subset=["OBS_VALUE"]).sort_values("TIME_PERIOD").groupby(["REF_AREA"]+g).tail(3);p(t,len(d),g);p(x[["REF_AREA"]+g+["TIME_PERIOD","OBS_VALUE"]].to_csv(index=False))
    except Exception as e:p(t,"ERRO",repr(e)[:200])
    time.sleep(5)
oc(f"https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/{P}.M.N+HICP.CPI.PA._T.N.GY?startPeriod=2026-07&format=csv","OCDE CPI")
oc(f"https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_CLI,4.1/{P}.M.BCICP...AA...H?startPeriod=2026-03&format=csv","OCDE confianca")
oc(f"https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_CLI,4.1/{P}.M.LI...AA...H?startPeriod=2026-08&format=csv","OCDE cli")
for u in("https://api.db.nomics.world/v22/series/BIS/WS_LONG_CPI/M.US.771?observations=1","https://api.db.nomics.world/v22/series/BIS/WS_CBPOL/M.US?observations=1"):
    try:
        r=requests.get(u,timeout=60);d=r.json()["series"]["docs"][0];p(u,d["period"][-3:],d["value"][-3:],d.get("indexed_at"))
    except Exception as e:p(u,repr(e)[:150])
open("saida.txt","w").write("\n".join(out))
