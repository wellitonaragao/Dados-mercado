"""Relê devagar o calendário da Nasdaq numa faixa de datas e guarda as linhas como vieram. Só neste ramo.
Com muitos pedidos seguidos a Nasdaq responde vazio: um dia de controle separa "sem dado" de "bloqueado"."""
import asyncio, gzip, json, sys, time
from datetime import date, timedelta
from calendario import PAISES
from openbb_nasdaq.utils.helpers import get_nasdaq_data

ini, fim = map(date.fromisoformat, sys.argv[1:3])
prazo = time.time() + 45 * 60

def pede(d):
    for espera in (20, 40):
        try:
            u = f"calendar/economicevents?date={d + timedelta(days=1)}"
            return ((asyncio.run(asyncio.wait_for(get_nasdaq_data(u, use_cache=False), espera)) or {}).get("rows")) or []
        except Exception as e:  # noqa: BLE001
            print("  erro", d, repr(e)[:80], flush=True)
    return []

dias, vazios, faltou = {}, [], []
for k in range((fim - ini).days + 1):
    d = ini + timedelta(days=k)
    if time.time() > prazo:
        faltou.append(str(d)); continue
    for t in range(4):
        r = pede(d); time.sleep(1.5)
        if r:
            dias[str(d)] = [x for x in r if x.get("country") in PAISES]; break
        if pede(date(2026, 12, 10)):
            vazios.append(str(d)); break
        print("  bloqueado em", d, flush=True); time.sleep(60 * (t + 1))
    else:
        faltou.append(str(d))
json.dump({"dias": dias, "vazios": vazios, "faltou": faltou}, gzip.open(f"../recarga_{ini}.json.gz", "wt"))
print("com dado:", len(dias), "sem dado:", len(vazios), "faltou:", faltou)
