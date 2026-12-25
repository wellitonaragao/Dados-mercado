import sys,time,io,requests
import pandas as pd
qual=sys.argv[1];f=open(f"saida_{qual}.txt","w")
def p(*a):print(*a,flush=True);print(*a,file=f,flush=True)
if qual=="bis":
    from comum import bis
    P="US+XM+DE+FR+IT+ES+GB+JP+CA+AU+CH+KR+CN+IN+ID+BR+MX+CL+CO+PE+ZA+TR"
    for b,d,k in(("WS_LONG_CPI","2026-08",dict(FREQ="M",REF_AREA=P,UNIT_MEASURE="771")),("WS_CBPOL","2026-08",dict(FREQ="M",REF_AREA=P)),("WS_TC","2025-Q3",dict(FREQ="Q",BORROWERS_CTY="US+BR+XM",TC_BORROWERS="P",TC_LENDERS="A",VALUATION="M",UNIT_TYPE="770",TC_ADJUST="A")),
      ("WS_CREDIT_GAP","2025-Q3",dict(FREQ="Q",BORROWERS_CTY="BR")),("WS_XRU","2026-08",dict(FREQ="M",REF_AREA="BR+XM+US")),("WS_EER","2026-08",dict(FREQ="M",REF_AREA="BR+US")),("WS_CBTA","2026-08",dict(FREQ="M",REF_AREA="US+XM+JP+CN+GB+CH+BR"))):
        t=time.time()
        try:
            x=bis(b,d,**k);c=[q for q in x if q not in("TIME_PERIOD","OBS_VALUE")];p("##",b,len(x),c,round(time.time()-t))
            for g,y in x.groupby([q for q in c if len(str(x[q].iloc[0]))<14 and q not in("SERIES","FREQ")],dropna=False):p(g,list(zip(y.TIME_PERIOD.tail(4),y.OBS_VALUE.tail(4))))
        except Exception as e:p("##",b,"ERRO",repr(e)[:400])
else:
    A="FRA+ITA+ESP+JPN+CHE+MEX+CHL+TUR+ZAF+PER+EA20+USA+IND+KOR"
    for n,u in(("C2018",f"OECD.SDD.TPS,DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL,1.0/{A}.M.N+HICP.CPI.PA._T.N.GY?startPeriod=2026-08"),("KEI","OECD.SDD.STES,DSD_KEI@DF_KEI,4.0/CHL+BRA+MEX+CHN+GBR+IND.M.PRVM+UNEMP+IR3TIB.....?startPeriod=2026-01")):
        r=requests.get("https://sdmx.oecd.org/public/rest/data/"+u+"&format=csv",headers={"User-Agent":"Mozilla/5.0"},timeout=90)
        if r.status_code!=200:p("##",n,r.status_code,r.text[:200]);continue
        d=pd.read_csv(io.StringIO(r.text),dtype=str);g=[c for c in d if c not in("TIME_PERIOD","OBS_VALUE","DATAFLOW","REF_AREA","OBS_STATUS") and 1<d[c].nunique()<12];p("##",n,len(d),g)
        for k,x in d.dropna(subset=["OBS_VALUE"]).sort_values("TIME_PERIOD").groupby(["REF_AREA"]+g):p(k,list(zip(x.TIME_PERIOD.tail(3),x.OBS_VALUE.tail(3))))
        time.sleep(4)
