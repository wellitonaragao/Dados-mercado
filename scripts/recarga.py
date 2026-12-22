"""Busca, uma vez, o que saiu às sextas (e nos dias sem nada guardado) desde 2023. Só neste ramo."""
import asyncio, time
from datetime import date, timedelta
import pandas as pd
import calendario as c
from openbb_nasdaq.utils import helpers

orig, cache = helpers.get_nasdaq_data, {}
velho = pd.read_csv(c.ARQ_CAL, dtype=str)
cheias = velho.data_hora.str[:10].value_counts()
dias = [d for k in range((date(2026, 12, 21) - date(2023, 1, 1)).days) if (d := date(2023, 1, 1) + timedelta(days=k)).weekday() < 5 and cheias.get(str(d), 0) < 5]
url = lambda d: f"calendar/economicevents?date={d + timedelta(days=1)}"

async def busca(faltam, espera):
    sem = asyncio.Semaphore(4)
    async def um(d):
        async with sem:
            try:
                cache[url(d)] = await asyncio.wait_for(orig(url(d)), espera)
            except Exception as e:  # noqa: BLE001
                return repr(e)[:60]
    r = [x for x in await asyncio.gather(*map(um, faltam)) if x]
    print(len(faltam), "pedidos,", len(r), "sem resposta", pd.Series(r).value_counts().head(3).to_dict(), flush=True)

fim = time.time() + 14 * 60
print(len(dias), "dias a buscar", flush=True)
for espera in (15, 20, 30, 40, 40, 40):
    f = [d for d in dias if url(d) not in cache]
    if not f or time.time() > fim:
        break
    asyncio.run(busca(f, espera))

async def guardado(u):
    return cache[u]
helpers.get_nasdaq_data = guardado
partes = [c._semana(d, d) for d in dias if url(d) in cache]
print(c._gravar(pd.concat([p for p in partes if len(p)], ignore_index=True)), "guardados;", "faltam", [str(d) for d in dias if url(d) not in cache])
