"""Temporário (sai antes do PR): confere o histórico do swap ano a ano e grava os resultados no ramo."""
import os, shutil, sys, time
sys.path.insert(0, "scripts")
import pandas as pd, requests
import macro, coleta_extra

os.makedirs("amostra", exist_ok=True)
partes = []
for cod in (29723, 29722):
    for ano in range(2016, 2027):
        u = f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json&dataInicial=01/01/{ano}&dataFinal=31/12/{ano}"
        for tentativa in range(3):
            r = requests.get(u, headers=macro.CAB, timeout=60)
            try:
                d = r.json()
                break
            except ValueError:
                d = None
                time.sleep(6)
        if isinstance(d, list) and d:
            print(cod, ano, len(d), d[0], d[-1], "tentativas", tentativa + 1)
            x = pd.DataFrame(d)
            x["data"] = pd.to_datetime(x.data, format="%d/%m/%Y").dt.strftime("%Y-%m-%d")
            x.insert(0, "codigo", cod)
            partes.append(x)
        else:
            print(cod, ano, "sem dados", r.status_code, r.text[:80].replace("\n", " "))
        time.sleep(2)
for nome, f in [("focus", lambda: coleta_extra.focus(coleta_extra.FOCUS_INICIO)), ("gpr", coleta_extra.gpr)]:
    f()
for c in ["dados/macro/focus_extra.csv", "dados/global/gpr_diario.csv", "dados/global/gpr_mensal.csv"]:
    shutil.copy(c, "amostra/")
NOVOS = [29034, 29037, 29038, 20740, 20718]
macro.SGS = {c: macro.SGS[c] for c in NOVOS}
macro.sgs(macro.hoje_brasilia())
s = pd.read_csv("dados/macro/bcb_sgs.csv", dtype={"data": str})
s = s[s.codigo.isin(NOVOS)][["codigo", "data", "valor"]]
pd.concat([s, *[p[["codigo", "data", "valor"]] for p in partes]]).to_csv("amostra/sgs_novos.csv", index=False)
