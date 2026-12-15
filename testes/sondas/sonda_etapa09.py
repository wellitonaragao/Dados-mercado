"""Sonda temporária da etapa 09 (crédito privado): testa fontes antes de qualquer uso. Removida no PR."""
import io, json, zipfile, traceback
from pathlib import Path
import pandas as pd, requests

OUT = Path(__file__).parent / "saida09" / "r2"; OUT.mkdir(parents=True, exist_ok=True)
H = {"User-Agent": "Mozilla/5.0 (coleta de dados publicos)"}
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s); LOG.append(s)

def get(u, **kw):
    r = requests.get(u, headers=H, timeout=(15, 60), **kw); log("GET", u[:140], r.status_code, len(r.content)); return r

def bloco(nome):
    def deco(f):
        def w():
            log(f"\n===== {nome}")
            try: f()
            except Exception: log(traceback.format_exc()[-1500:])
            (OUT / "log.txt").write_text("\n".join(LOG))
        return w
    return deco

@bloco("CVM listagem ofertas")
def cvm_lista():
    for u in ["https://dados.cvm.gov.br/dados/OFERTA/DISTRIB/DADOS/", "https://dados.cvm.gov.br/dataset/oferta-distrib"]:
        r = get(u); (OUT / ("lista_" + u.rstrip("/").split("/")[-1] + ".html")).write_text(r.text[:200000])

@bloco("CVM ofertas zip")
def cvm_ofertas():
    r = get("https://dados.cvm.gov.br/dados/OFERTA/DISTRIB/DADOS/oferta_distribuicao.zip")
    z = zipfile.ZipFile(io.BytesIO(r.content))
    for n in z.namelist():
        b = z.read(n); log(" arquivo", n, len(b))
        try:
            df = pd.read_csv(io.BytesIO(b), sep=";", encoding="latin-1", low_memory=False)
        except Exception as e:
            log("  erro", e); continue
        log("  linhas", len(df), "colunas", list(df.columns))
        df.head(30).to_csv(OUT / f"cvm_{Path(n).stem}_head.csv", index=False)
        for c in df.columns:
            if any(k in c.lower() for k in ("tipo", "rito", "valor_mobil", "especie", "setor", "atividade", "indexador", "situacao", "status")):
                vc = df[c].value_counts().head(40)
                log(f"  value_counts {c}:", json.dumps(vc.to_dict(), ensure_ascii=False, default=str)[:3000])
            if "data" in c.lower():
                s = pd.to_datetime(df[c], errors="coerce"); log(f"  {c}: {s.min()} a {s.max()} nulos {s.isna().sum()}")

@bloco("CVM cadastro companhias")
def cvm_cad():
    r = get("https://dados.cvm.gov.br/dados/CIA_ABERTA/CAD/DADOS/cad_cia_aberta.csv")
    df = pd.read_csv(io.BytesIO(r.content), sep=";", encoding="latin-1", low_memory=False)
    log(" linhas", len(df), list(df.columns))
    log(" setores", json.dumps(df.SETOR_ATIV.value_counts().head(60).to_dict(), ensure_ascii=False)[:3000])
    log(" categorias", df.CATEG_REG.value_counts().to_dict() if "CATEG_REG" in df else "")
    df.head(20).to_csv(OUT / "cvm_cad_head.csv", index=False)

@bloco("FRED crédito")
def fred():
    cods = ["BAMLC0A1CAAA", "BAMLC0A2CAA", "BAMLC0A3CA", "BAMLC0A4CBBB", "BAMLH0A1HYBB", "BAMLH0A2HYB", "BAMLH0A3HYC",
            "BAMLC1A0C13Y", "BAMLC2A0C35Y", "BAMLC3A0C57Y", "BAMLC4A0C710Y", "BAMLC7A0C1015Y", "BAMLC8A0C15PY",
            "BAMLEMCBPIOAS", "BAMLHE00EHYIOAS", "BAMLC0A0CMEY", "BAMLH0A0HYM2EY", "DAAA", "DBAA", "AAA10Y", "BAA10Y",
            "DRTSCILM", "DRTSCIS", "DRSDCILM", "NCBDBIQ027S", "DRBLACBS", "TERMCBPER24NS", "DRALACBS", "BAMLC0A0CM", "BAMLH0A0HYM2"]
    res = {}
    for c in cods:
        try:
            r = requests.get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={c}", timeout=(15, 60)); log("GET", c, r.status_code, len(r.content))
            df = pd.read_csv(io.StringIO(r.text)); df.columns = ["data", "v"]; df.v = pd.to_numeric(df.v, errors="coerce"); df = df.dropna()
            res[c] = [len(df), str(df.data.iloc[0]), str(df.data.iloc[-1]), float(df.v.iloc[-1])]
        except Exception as e:
            res[c] = str(e)[:200]
    log(json.dumps(res, indent=0))

@bloco("SGS candidatos")
def sgs():
    for cod in [21083, 21084, 20714, 20786, 20541, 20542, 21082, 25467]:
        try:
            r = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados/ultimos/3?formato=json")
            log(cod, r.text[:300])
        except Exception as e: log(cod, e)

@bloco("ANBIMA SND debentures")
def snd():
    for u in ["https://www.debentures.com.br/exploreosnd/consultaadados/emissoesdedebentures/caracteristicas_f.asp?tip_deb=publicas&op_exc=False",
              "https://www.debentures.com.br/exploreosnd/consultaadados/estoque/estoque_f.asp",
              "https://data.anbima.com.br/"]:
        try:
            r = get(u); log(" trecho:", r.text[:400].replace("\n", " "))
        except Exception as e: log(u, e)

@bloco("ANBIMA debentures mercado secundario (arquivo diario)")
def anbima_deb():
    from datetime import date
    for d in [date(2026, 12, 11), date(2026, 12, 1), date(2026, 6, 1), date(2025, 1, 2), date(2022, 1, 3), date(2018, 1, 2)]:
        for u in [f"https://www.anbima.com.br/informacoes/merc-sec-debentures/arqs/db{d:%y%m%d}.txt",
                  f"https://www.anbima.com.br/informacoes/merc-sec-debentures/arqs/d{d:%y%m%d}.txt"]:
            try:
                r = get(u)
                if r.status_code == 200 and len(r.content) > 1000:
                    t = r.content.decode("latin-1"); log(" trecho:", t[:1500].replace("\r", ""))
                    (OUT / f"deb_{d:%y%m%d}.txt").write_text(t[:400000]); break
            except Exception as e: log(u, e)

for f in [fred, snd]: f()  # rodada 2: os demais blocos já responderam na rodada 1
(OUT / "log.txt").write_text("\n".join(LOG))
