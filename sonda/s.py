import requests,io,time,zipfile
from concurrent.futures import ThreadPoolExecutor
import pandas as pd
H={"User-Agent":"Mozilla/5.0 (dados-mercado)"};out=[]
def p(*a):
    t=" ".join(map(str,a));print(t,flush=True);out.append(t)
P2="US+XM+DE+FR+IT+ES+GB+JP+CA+AU+CH+KR+CN+IN+ID+BR+MX+CL+CO+PE+ZA+TR".split("+")
def bis(ds):
    try:
        r=requests.get(f"https://data.bis.org/static/bulk/{ds}_csv_col.zip",headers=H,timeout=120);L=[f"## {ds} {r.status_code} {len(r.content)} {r.headers.get('last-modified')}"]
        if r.status_code!=200:return L
        z=zipfile.ZipFile(io.BytesIO(r.content));d=pd.read_csv(z.open(z.namelist()[0]),dtype=str)
        tc=[c for c in d if c[:4].isdigit()];L+=[str(z.namelist()),str([c for c in d if c not in tc]),str(tc[-3:])]
        a=next(c for c in("REF_AREA","BORROWERS_CTY") if c in d)
        x=d[d[a].isin(P2)];
        if ds=="WS_LONG_CPI":x=x[(x.FREQ=="M")&(x.UNIT_MEASURE=="771")]
        if ds=="WS_CBPOL":x=x[x.FREQ=="M"]
        if len(x)<400:
            for _,q in x.iterrows():
                s=q[tc].dropna().tail(3);L.append(" ".join(str(q[c]) for c in d if c not in tc and len(str(q[c]))<12)+" "+str(dict(s)))
        else:L+=[str(len(x)),x.iloc[0].to_string()[:900]]
        return L
    except Exception as e:return [ds+" ERRO "+repr(e)[:200]]
with ThreadPoolExecutor(4) as ex:
    for L in ex.map(bis,["WS_LONG_CPI","WS_CBPOL","WS_TC","WS_XRU","WS_EER","WS_CBTA","WS_CREDIT_GAP"]):
        for l in L[:70]:p(l[:700])
def oc(u,t,n=3,extra=()):
    try:
        r=requests.get("https://sdmx.oecd.org/public/rest/data/"+u,headers=H,timeout=120)
        if r.status_code!=200:p("##",t,r.status_code,r.text[:200]);return
        d=pd.read_csv(io.StringIO(r.text),dtype=str);g=[c for c in d.columns if c not in("TIME_PERIOD","OBS_VALUE","DATAFLOW","REF_AREA","OBS_STATUS") and d[c].nunique()>1 and d[c].nunique()<12]
        p("##",t,len(d),g)
        for k,x in d.dropna(subset=["OBS_VALUE"]).sort_values("TIME_PERIOD").groupby(["REF_AREA"]+g):p(k,list(zip(x.TIME_PERIOD.tail(n),x.OBS_VALUE.tail(n))))
    except Exception as e:p(t,"ERRO",repr(e)[:200])
    time.sleep(4)
A="FRA+ITA+ESP+JPN+CHE+MEX+CHL+TUR+ZAF+PER+EA20+USA+IND+KOR"
oc(f"OECD.SDD.TPS,DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL,1.0/{A}.M.N+HICP.CPI.PA._T.N.GY?startPeriod=2026-07&format=csv","C2018")
oc("OECD.SDD.STES,DSD_KEI@DF_KEI,4.0/CHL+BRA+MEX+CHN+GBR+IND.M.PRVM+UNEMP+IR3TIB.....?startPeriod=2025-10&format=csv","KEI",2)
open("saida.txt","w").write("\n".join(out))
