"""Busca de novo as 13 sextas que a Nasdaq devolveu vazias, cada uma em três datas de pedido. Só neste ramo."""
import asyncio
from datetime import date, timedelta
import pandas as pd
import calendario as c
from openbb_nasdaq.utils import helpers

DIAS = [date.fromisoformat(x) for x in "2023-01-06 2023-06-09 2023-07-07 2023-08-11 2023-08-18 2023-11-03 2023-11-10 2023-12-22 2024-01-05 2024-05-03 2024-07-05 2025-11-21 2026-03-06".split()]
url = lambda d: f"calendar/economicevents?date={d}"
orig, cache = helpers.get_nasdaq_data, {}

async def busca():
    sem = asyncio.Semaphore(3)
    async def um(d):
        for espera in (20, 30, 40):
            async with sem:
                try:
                    r = await asyncio.wait_for(orig(url(d)), espera)
                except Exception as e:  # noqa: BLE001
                    print(d, repr(e)[:60], flush=True); continue
            rows = (r or {}).get("rows") or []
            if rows:
                cache[url(d)] = r; break
            await asyncio.sleep(5)
        rows = (cache.get(url(d)) or {}).get("rows") or []
        print("pedido", d, len(rows), [x.get("eventName") for x in rows if x.get("country") == "United States"][:4], flush=True)
    await asyncio.gather(*[um(d + timedelta(days=k)) for d in DIAS for k in (0, 1, 2)])

asyncio.run(busca())

async def guardado(u):
    return cache[u]
helpers.get_nasdaq_data = guardado
partes = [c._semana(d, d) for d in DIAS if url(d + timedelta(days=1)) in cache]
print(c._gravar(pd.concat([p for p in partes if len(p)], ignore_index=True)) if any(len(p) for p in partes) else "nada novo")
