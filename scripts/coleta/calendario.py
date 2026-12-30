"""Calendário econômico com consenso (fonte Nasdaq, pelo cliente do OpenBB) e indicadores antecedentes da OCDE (via OpenBB).

- dados/cenario/calendario_economico.csv: divulgações de EUA, Zona do Euro (e Alemanha, França, Itália),
  Reino Unido, Japão, China e Brasil, com valor anterior, consenso e resultado. Atualiza a janela de
  10 dias para trás e 10 para frente; resultados novos substituem a linha (o consenso fica o que foi coletado).
- dados/macro/oecd_cli.csv: indicador antecedente composto (CLI) da OCDE, mensal, para EUA, Brasil, China,
  Alemanha, Japão e G20. 100 = tendência de longo prazo; abaixo de 100 e caindo indica desaceleração à frente.

Uso:  python scripts/coleta/calendario.py              (atualização diária)
      python scripts/coleta/calendario.py --desde 2023-01-02   (carga do histórico, semana a semana)
"""
from __future__ import annotations

import asyncio
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
ARQ_CAL = RAIZ / "dados" / "cenario" / "calendario_economico.csv"
ARQ_CLI = RAIZ / "dados" / "macro" / "oecd_cli.csv"
BR = ZoneInfo("America/Sao_Paulo")
NASDAQ = timezone(timedelta(hours=-5))  # a Nasdaq não muda no horário de verão dos EUA: o IPCA das 9h de Brasília vem sempre como 07:00
PAUSA = 5  # segundos antes de repetir um pedido que voltou vazio
PAISES = {"United States": "EUA", "Euro Zone": "Zona do Euro", "Germany": "Alemanha", "France": "França",
          "Italy": "Itália", "United Kingdom": "Reino Unido", "Japan": "Japão", "China": "China", "Brazil": "Brasil"}
CLI_PAISES = {"united_states": "EUA", "brazil": "Brasil", "china": "China", "germany": "Alemanha", "japan": "Japão", "g20": "G20"}
COLUNAS = ["data_hora", "pais", "evento", "anterior", "consenso", "resultado", "coletado_em"]


def _obb():
    from openbb import obb  # importa só quando precisa (o primeiro import monta as extensões)
    return obb


def _semana(ini: date, fim: date) -> pd.DataFrame:
    """Eventos de `ini` a `fim`. A Nasdaq devolve em `date=D` o que sai no dia D−1 (os pedidos de seguro-desemprego dos EUA,
    sempre na quinta, vinham na sexta), então a consulta pede o dia seguinte. A consulta é direta, sem obb.economy.calendar,
    porque ele pula sábado e domingo e com isso perdia o que sai na sexta, como o payroll."""
    from openbb_nasdaq.utils.helpers import get_nasdaq_data

    async def dia(d: date) -> list[dict]:
        url = f"calendar/economicevents?date={d + timedelta(days=1)}"
        try:
            r = await asyncio.wait_for(get_nasdaq_data(url, use_cache=False), 20)
        except Exception:  # noqa: BLE001 - às vezes a chamada fica pendurada por minutos: desiste cedo e pede de novo uma vez
            r = await asyncio.wait_for(get_nasdaq_data(url, use_cache=False), 40)
        if (r or {}).get("rows") is None and d.weekday() < 5:  # com muitos pedidos seguidos, a Nasdaq responde vazio em vez de recusar
            await asyncio.sleep(PAUSA)
            r = await asyncio.wait_for(get_nasdaq_data(url, use_cache=False), 40)
            if (r or {}).get("rows") is None:
                raise RuntimeError(f"resposta vazia para {d}")
        return [{**x, "date": f"{d} {x['gmt'] if ':' in str(x.get('gmt')) else '00:00'}"} for x in (r or {}).get("rows") or []]

    async def todos() -> list[list[dict]]:
        ls = await asyncio.gather(*[dia(ini + timedelta(days=k)) for k in range((fim - ini).days + 1)], return_exceptions=True)
        falhas = [x for x in ls if isinstance(x, BaseException)]
        if len(falhas) == len(ls):
            raise falhas[0]
        if falhas:
            print(f"  Calendário: {len(falhas)} dia(s) sem resposta entre {ini} e {fim} ({str(falhas[0])[:80]})")
        return [x for x in ls if not isinstance(x, BaseException)]

    for i in range(3):
        try:
            df = pd.DataFrame([x for ls in asyncio.run(todos()) for x in ls])
            break
        except Exception:  # noqa: BLE001
            if i == 2:
                raise
            time.sleep(10 * (i + 1))
    if df.empty or not df.country.isin(PAISES).any():
        return pd.DataFrame(columns=COLUNAS)
    df = df[df.country.isin(PAISES)]
    # guardamos no horário de Brasília
    dt = pd.to_datetime(df["date"])
    dt = dt.dt.tz_localize(NASDAQ).dt.tz_convert(BR).dt.strftime("%Y-%m-%d %H:%M")
    out = pd.DataFrame({"data_hora": dt, "pais": df.country.map(PAISES), "evento": df.eventName.astype(str).str.strip(),
                        "anterior": df.previous, "consenso": df.consensus, "resultado": df.actual})
    for c in ("anterior", "consenso", "resultado"):
        out[c] = out[c].astype(str).str.replace("&nbsp;", "").str.strip().replace({"": None, "-": None, "nan": None, "None": None})
    out["coletado_em"] = datetime.now(BR).strftime("%Y-%m-%d")
    return out.dropna(subset=["data_hora"])


def _uma_base(novos: pd.DataFrame, velho: pd.DataFrame) -> pd.DataFrame:
    """A Nasdaq manda a variação no mês e a de 12 meses em duas linhas com o mesmo nome, em ordem que muda a cada consulta. Fica uma só,
    inteira: a do consenso já guardado; senão, a do anterior guardado; senão, a primeira com consenso. A coluna `base` marca essas linhas,
    para o consenso de uma nunca ficar ao lado do resultado da outra (PIB do Reino Unido em 22/12/2026: 1,9% contra 0,6%)."""
    chave = ["data_hora", "pais", "evento"]
    novos = novos.drop_duplicates()
    dup = novos.duplicated(chave, keep=False)
    if not dup.any():
        return novos.assign(base=False)
    x = novos[dup].merge(velho.drop_duplicates(chave, keep="last")[chave + ["anterior", "consenso"]], on=chave, how="left", suffixes=("", "_v"))
    x["nota"] = (x.consenso.notna() & (x.consenso == x.consenso_v)) * 4 + (x.anterior.notna() & (x.anterior == x.anterior_v)) * 2 + x.consenso.notna() * 1
    x = x.sort_values("nota", ascending=False, kind="stable").drop_duplicates(chave)
    return pd.concat([novos[~dup].assign(base=False), x[novos.columns].assign(base=True)], ignore_index=True)


def _gravar(novos: pd.DataFrame) -> int:
    """Junta os eventos novos ao calendário guardado: mantém o consenso lido antes da divulgação e completa o resultado. Devolve o total de linhas."""
    ARQ_CAL.parent.mkdir(parents=True, exist_ok=True)
    velho = pd.read_csv(ARQ_CAL, dtype=str) if ARQ_CAL.exists() else pd.DataFrame(columns=COLUNAS, dtype=str)
    novos = _uma_base(novos, velho)
    if len(velho):
        chave = ["data_hora", "pais", "evento"]
        # o consenso coletado antes da divulgação é o que vale; o resultado novo completa a linha
        junto = velho.merge(novos, on=chave, how="outer", suffixes=("", "_n"))
        for c in ("anterior", "consenso", "resultado"):
            n = junto[c + "_n"]
            junto[c] = junto[c].where(junto[c].notna(), n) if c == "consenso" else n.where(n.notna(), junto[c])
            junto[c] = junto[c].where(junto.base.ne(True), n)  # nome repetido na fonte: a linha nova entra inteira
        junto["coletado_em"] = junto["coletado_em_n"].where(junto["coletado_em_n"].notna(), junto["coletado_em"])
        tudo = junto[COLUNAS]
    else:
        tudo = novos[COLUNAS]
    tudo = tudo.drop_duplicates(["data_hora", "pais", "evento"], keep="last").sort_values(["data_hora", "pais", "evento"])
    tudo.to_csv(ARQ_CAL, index=False)
    return len(tudo)


def calendario(desde: date | None = None) -> None:
    """Lê o calendário econômico da Nasdaq por semanas, de 10 dias atrás (ou desde) a 10 dias à frente, em paralelo e com limite de tempo."""
    hoje = datetime.now(BR).date()
    ini = desde or (hoje - timedelta(days=10))
    fim = hoje + timedelta(days=10)
    from concurrent.futures import ThreadPoolExecutor, wait
    semanas, d = [], ini
    while d <= fim:
        semanas.append((d, min(d + timedelta(days=6), fim)))
        d += timedelta(days=7)
    # em paralelo e com prazo: uma chamada da Nasdaq às vezes fica pendurada sem resposta
    ex = ThreadPoolExecutor(4)
    fut = [ex.submit(_semana, a, b) for a, b in semanas]
    feitos, pend = wait(fut, timeout=900)
    ex.shutdown(wait=False, cancel_futures=True)
    partes = []
    for f in feitos:
        try:
            partes.append(f.result())
        except Exception as e:  # noqa: BLE001
            print(f"  Calendário: uma semana falhou ({str(e)[:80]})")
    if pend:
        print(f"  Calendário: {len(pend)} semana(s) sem resposta no prazo")
    novos = pd.concat([p for p in partes if len(p)], ignore_index=True) if any(len(p) for p in partes) else pd.DataFrame(columns=COLUNAS)
    if novos.empty:
        raise RuntimeError("o calendário da Nasdaq não devolveu nenhum evento")
    n = _gravar(novos)
    print(f"  Calendário econômico: {len(novos)} eventos lidos, {n} guardados")


def cli() -> None:
    """Grava o indicador antecedente da OCDE (CLI) dos países de CLI_PAISES, desde o primeiro mês publicado (EUA, 1955)."""
    obb = _obb()
    linhas = []
    for c, nome in CLI_PAISES.items():
        try:
            df = obb.economy.composite_leading_indicator(provider="oecd", country=c, start_date="1955-01-01").to_df().reset_index()
            linhas += [(str(r.date)[:10], nome, round(float(r.value), 4)) for r in df.itertuples() if pd.notna(r.value)]
        except Exception as e:  # noqa: BLE001
            print(f"  OCDE CLI {nome}: {e}")
    if not linhas:
        raise RuntimeError("a OCDE não devolveu o indicador antecedente")
    out = pd.DataFrame(linhas, columns=["mes", "pais", "cli"])
    if ARQ_CLI.exists():  # a OCDE às vezes devolve só parte dos meses: o que já estava guardado fica
        out = pd.concat([pd.read_csv(ARQ_CLI), out], ignore_index=True)
    out = out.drop_duplicates(["mes", "pais"], keep="last").sort_values(["pais", "mes"])
    ARQ_CLI.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(ARQ_CLI, index=False)
    print(f"  OCDE CLI: {out.pais.nunique()} países, até {out.mes.max()}")


ARQ_FF = RAIZ / "dados" / "macro" / "fed_funds_futuros.csv"
CODIGO_MES = "FGHJKMNQUVXZ"


def fed_futuros(periodo: str = "1mo") -> None:
    """Futuros de 30 dias de Fed Funds (CBOT) no Yahoo, do mês corrente a 14 meses à frente: preço = 100 − taxa média do mês."""
    import yfinance as yf
    hoje = datetime.now(BR).date()
    linhas = []
    for k in range(0, 15):  # contratos de meses passados já venceram e o Yahoo responde 404
        m = (hoje.replace(day=1) + pd.DateOffset(months=k)).date()
        tk = f"ZQ{CODIGO_MES[m.month - 1]}{m.year % 100:02d}.CBT"
        h = None
        for tentativa in range(3):  # o Yahoo falha em alguns contratos, e um mês ausente corta a conta das reuniões seguintes
            try:
                h = yf.Ticker(tk).history(period=periodo, auto_adjust=False)
            except Exception as e:  # noqa: BLE001
                print(f"  Fed Funds {tk}: {str(e)[:60]}")
            if h is not None and len(h):
                break
            time.sleep(2 * (tentativa + 1))
        if h is None or not len(h):
            print(f"  Fed Funds {tk}: sem dado depois de 3 tentativas")
            continue
        for dt_, r in h.iterrows():
            if pd.notna(r.Close) and r.Close > 80:
                linhas.append((dt_.strftime("%Y-%m-%d"), m.strftime("%Y-%m"), round(float(r.Close), 4)))
    if not linhas:
        raise RuntimeError("o Yahoo não devolveu nenhum futuro de Fed Funds")
    novo = pd.DataFrame(linhas, columns=["data", "mes", "preco"])
    if ARQ_FF.exists():
        novo = pd.concat([pd.read_csv(ARQ_FF, dtype={"data": str, "mes": str}), novo])
    novo = novo.drop_duplicates(["data", "mes"], keep="last").sort_values(["data", "mes"])
    novo.to_csv(ARQ_FF, index=False)
    print(f"  Futuros de Fed Funds: {len(linhas)} preços lidos, {len(novo)} guardados")


def atualizar() -> None:
    calendario()
    cli()
    fed_futuros()


if __name__ == "__main__":
    if "--fed" in sys.argv:
        fed_futuros("2y")
    elif "--desde" in sys.argv:
        calendario(date.fromisoformat(sys.argv[sys.argv.index("--desde") + 1]))
        cli()
    else:
        atualizar()
