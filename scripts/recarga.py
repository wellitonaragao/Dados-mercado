"""Relê devagar o calendário da Nasdaq numa faixa de datas e guarda as linhas como vieram. Só neste ramo.
Com muitos pedidos seguidos a Nasdaq responde vazio: um dia de controle separa "sem dado" de "bloqueado"."""
import asyncio, gzip, json, sys, time
from datetime import date, timedelta
from pathlib import Path
from calendario import PAISES
from openbb_nasdaq.utils.helpers import get_nasdaq_data

ini, fim = map(date.fromisoformat, sys.argv[1:3])
prazo = time.time() + 30 * 60

def pede(d):
    for espera in (20, 40):
        try:
            u = f"calendar/economicevents?date={d + timedelta(days=1)}"
            return ((asyncio.run(asyncio.wait_for(get_nasdaq_data(u, use_cache=False), espera)) or {}).get("rows")) or []
        except Exception as e:  # noqa: BLE001
            print("  erro", d, repr(e)[:80], flush=True)
    return []

arq = Path(f"../recarga_{ini}.json.gz")
dias = json.load(gzip.open(arq, "rt"))["dias"] if arq.exists() else {}
todos = [ini + timedelta(days=k) for k in range((fim - ini).days + 1)]
for volta in range(12):  # dia vazio pode ser recusa passageira: volta nele em outra hora; fim de semana, só nas duas primeiras voltas
    alvo = [d for d in todos if str(d) not in dias and (d.weekday() < 5 or volta < 2)]
    antes = len(dias)
    for d in alvo:
        if time.time() > prazo:
            break
        r = pede(d); time.sleep(1.5)
        if r:
            dias[str(d)] = [x for x in r if x.get("country") in PAISES]
    print("volta", volta, "pedidos:", len(alvo), "novos:", len(dias) - antes, flush=True)
    if time.time() > prazo or (volta > 3 and len(dias) == antes):
        break
    time.sleep(20)
vazios = [str(d) for d in todos if str(d) not in dias]
json.dump({"dias": dias, "vazios": vazios, "faltou": []}, gzip.open(arq, "wt"))
print("com dado:", len(dias), "dias úteis sem dado:", [v for v in vazios if date.fromisoformat(v).weekday() < 5])
