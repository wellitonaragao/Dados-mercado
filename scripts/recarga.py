"""Busca devagar os sábados desde 2023 e as sextas que vieram vazias. Só neste ramo.
A Nasdaq responde vazio quando recebe muitos pedidos seguidos: um dia de controle separa "sem dado" de "bloqueado"."""
import asyncio, time
from datetime import date, timedelta
import pandas as pd
import calendario as c
from openbb_nasdaq.utils import helpers

SEXTAS = [date.fromisoformat(x) for x in "2026-03-06 2025-11-21 2023-01-06 2023-06-09 2023-07-07 2023-08-11 2023-08-18 2023-11-03 2023-11-10 2023-12-22".split()]
SABADOS = [d for k in range((date(2026, 12, 20) - date(2023, 1, 7)).days) if (d := date(2023, 1, 7) + timedelta(days=k)).weekday() == 5]
url = lambda d: f"calendar/economicevents?date={d + timedelta(days=1)}"
CONTROLE = url(date(2026, 12, 10))
orig, cache = helpers.get_nasdaq_data, {}
fim = time.time() + 33 * 60

def pede(u):
    for espera in (20, 40):
        try:
            return ((asyncio.run(asyncio.wait_for(orig(u, use_cache=False), espera)) or {}).get("rows")) or []
        except Exception as e:  # noqa: BLE001
            print("  erro", u[-10:], repr(e)[:80], flush=True)
    return []

vazios = []
for d in SEXTAS + SABADOS[::-1]:
    if time.time() > fim:
        print("tempo esgotado em", d); break
    for t in range(4):
        r = pede(url(d))
        time.sleep(2)
        if r:
            cache[url(d)] = {"rows": r}; break
        if pede(CONTROLE):
            vazios.append(str(d)); break  # o controle respondeu: o dia não tem dado mesmo
        print("  bloqueado em", d, "espera", 60 * (t + 1), flush=True); time.sleep(60 * (t + 1))
    if d in SEXTAS:
        print(d, len(cache.get(url(d), {}).get("rows", [])), flush=True)
print("com dado:", len(cache), "sem dado:", len(vazios), vazios[:60], flush=True)

async def guardado(u, **kw):
    return cache[u]
helpers.get_nasdaq_data = guardado
partes = [c._semana(d, d) for d in SEXTAS + SABADOS if url(d) in cache]
partes = [p for p in partes if len(p)]
print("guardados:", c._gravar(pd.concat(partes, ignore_index=True)) if partes else "nada novo")
