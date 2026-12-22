"""Temporário (sai antes do PR): roda os coletores novos de verdade e guarda o resultado."""
import os, shutil, sys, time
from datetime import timedelta
sys.path.insert(0, "scripts")
import pandas as pd
import macro, coleta_extra

NOVOS = [29034, 29037, 29038, 20740, 20718, 29723, 29722]
macro.SGS = {c: macro.SGS[c] for c in NOVOS}
os.makedirs("saida", exist_ok=True)
for nome, f in [("sgs", lambda: macro.sgs(macro.hoje_brasilia() - timedelta(days=120))),
                ("focus", lambda: coleta_extra.focus(coleta_extra.FOCUS_INICIO)), ("gpr", coleta_extra.gpr)]:
    t = time.time()
    try:
        f()
    except Exception as e:
        print("ERRO", nome, e)
    print(nome, round(time.time() - t), "s", flush=True)
d = pd.read_csv("dados/macro/bcb_sgs.csv", dtype={"data": str})
d = d[d.codigo.isin(NOVOS)]
d.to_csv("saida/sgs_novos.csv", index=False)
print(d.groupby("codigo").data.agg(["count", "min", "max"]))
for c in ["dados/macro/focus_extra.csv", "dados/global/gpr_diario.csv", "dados/global/gpr_mensal.csv"]:
    if os.path.exists(c):
        shutil.copy(c, "saida/")
        x = pd.read_csv(c)
        print(c, len(x), x.head(1).to_dict("records"), x.tail(1).to_dict("records"))
