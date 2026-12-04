"""Coleta os negócios intradiários de todos os contratos DI1 de um pregão da B3.

Fonte: arquivo público DD-MM-AAAA_NEGOCIOSAVISTA da B3, um por contrato:
    https://arquivos.b3.com.br/rapinegocios/tickercsv/<CONTRATO>/<AAAA-MM-DD>
A B3 mantém só os ~20 pregões mais recentes nesse endereço.

Saídas (por pregão):
    dados/di1/barras_1min/AAAA/AAAA-MM-DD.csv.gz   barras de 1 minuto por contrato
    dados/di1/resumo_diario.csv                     uma linha por contrato e pregão (acumulado)
    brutos/di1/AAAA-MM-DD/*.zip                     arquivos originais da B3 (vão para a Release do GitHub)

Uso:
    python scripts/coletar.py                   pregão de hoje (horário de Brasília)
    python scripts/coletar.py 2026-12-03        um pregão
    python scripts/coletar.py 2026-11-06 2026-12-03   todos os dias úteis do intervalo
"""
from __future__ import annotations

import io
import sys
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados" / "di1"
BRUTOS = RAIZ / "brutos" / "di1"
RESUMO = DADOS / "resumo_diario.csv"
URL = "https://arquivos.b3.com.br/rapinegocios/tickercsv/{ticker}/{data}"
MESES = "FGHJKMNQUVXZ"  # jan..dez
ANOS_A_FRENTE = 16

COLUNAS_RESUMO = ["data", "contrato", "vencimento", "abertura", "minima", "maxima", "ultimo",
                  "var_bps", "vwap", "negocios", "contratos"]


def hoje_brasilia() -> date:
    return datetime.now(timezone(timedelta(hours=-3))).date()


def vencimento(ticker: str) -> date:
    """Mês de vencimento do DI1 (vence no 1º dia útil do mês; aqui guardamos o dia 1)."""
    return date(2000 + int(ticker[4:6]), MESES.index(ticker[3]) + 1, 1)


def contratos_possiveis(d: date) -> list[str]:
    out = []
    for ano in range(d.year, d.year + ANOS_A_FRENTE):
        for i, m in enumerate(MESES):
            t = f"DI1{m}{ano % 100:02d}"
            if vencimento(t) > d:
                out.append(t)
    return out


def baixar(sessao: requests.Session, ticker: str, d: date) -> tuple[str, bytes | None]:
    url = URL.format(ticker=ticker, data=d.isoformat())
    for tentativa in range(4):
        try:
            r = sessao.get(url, timeout=60)
            if r.status_code == 200:
                return ticker, (r.content or None)
            if r.status_code == 404:
                return ticker, None
        except requests.RequestException:
            pass
        time.sleep(2 * (tentativa + 1))
    raise RuntimeError(f"falha ao baixar {ticker} {d}")


def ler_zip(conteudo: bytes) -> pd.DataFrame:
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        nome = z.namelist()[0]
        texto = z.read(nome).decode("latin-1")
    if not texto.strip():
        return pd.DataFrame()
    return pd.read_csv(io.StringIO(texto), sep=";", dtype=str)


def limpar(df: pd.DataFrame, d: date) -> pd.DataFrame:
    # Negócios cancelados aparecem com AcaoAtualizacao = 2 e o mesmo identificador do negócio original.
    cancelados = set(df.loc[df.AcaoAtualizacao == "2", ["CodigoInstrumento", "CodigoIdentificadorNegocio"]]
                     .itertuples(index=False, name=None))
    df = df[df.AcaoAtualizacao == "0"].copy()
    if cancelados:
        chave = list(zip(df.CodigoInstrumento, df.CodigoIdentificadorNegocio))
        df = df[[k not in cancelados for k in chave]]
    df["taxa"] = df.PrecoNegocio.str.replace(".", "", regex=False).str.replace(",", ".", regex=False).astype(float)
    df["qtd"] = df.QuantidadeNegociada.str.replace(".", "", regex=False).astype(int)
    hora = df.HoraFechamento.str.zfill(9)  # HHMMSSmmm, horário de Brasília (UTC-3)
    df["hora"] = pd.to_datetime(d.isoformat() + " " + hora.str[:6] + "." + hora.str[6:], format="%Y-%m-%d %H%M%S.%f")
    return df[["CodigoInstrumento", "hora", "taxa", "qtd"]].rename(columns={"CodigoInstrumento": "contrato"}).sort_values(["contrato", "hora"])


def barras_1min(df: pd.DataFrame) -> pd.DataFrame:
    df = df.assign(minuto=df.hora.dt.floor("1min"))
    g = df.groupby(["contrato", "minuto"])
    b = g.taxa.agg(abertura="first", maxima="max", minima="min", fechamento="last")
    b["contratos"] = g.qtd.sum()
    b["negocios"] = g.size()
    b = b.reset_index()
    b["hora"] = b.minuto.dt.strftime("%H:%M")
    return b[["contrato", "hora", "abertura", "maxima", "minima", "fechamento", "contratos", "negocios"]]


def resumo(df: pd.DataFrame, d: date) -> pd.DataFrame:
    g = df.groupby("contrato")
    r = pd.DataFrame({
        "abertura": g.taxa.first(), "minima": g.taxa.min(), "maxima": g.taxa.max(), "ultimo": g.taxa.last(),
        "vwap": g.apply(lambda x: (x.taxa * x.qtd).sum() / x.qtd.sum(), include_groups=False).round(4),
        "negocios": g.size(), "contratos": g.qtd.sum(),
    }).reset_index()
    r["var_bps"] = ((r.ultimo - r.abertura) * 100).round(1)
    r["vencimento"] = r.contrato.map(lambda t: vencimento(t).isoformat())
    r["data"] = d.isoformat()
    return r.sort_values("vencimento")[COLUNAS_RESUMO]


def coletar(d: date) -> bool:
    tickers = contratos_possiveis(d)
    with requests.Session() as s, ThreadPoolExecutor(max_workers=12) as ex:
        resultados = list(ex.map(lambda t: baixar(s, t, d), tickers))

    pasta_bruta = BRUTOS / d.isoformat()
    partes = []
    for ticker, conteudo in resultados:
        if not conteudo:
            continue
        df = ler_zip(conteudo)
        if df.empty:
            continue
        pasta_bruta.mkdir(parents=True, exist_ok=True)
        (pasta_bruta / f"{ticker}_{d.isoformat()}.zip").write_bytes(conteudo)
        partes.append(df)

    if not partes:
        print(f"{d}: sem negócios (feriado, fim de semana ou fora da janela da B3)")
        return False

    df = limpar(pd.concat(partes, ignore_index=True), d)
    if df.empty:
        print(f"{d}: só negócios cancelados")
        return False

    destino = DADOS / "barras_1min" / str(d.year) / f"{d.isoformat()}.csv.gz"
    destino.parent.mkdir(parents=True, exist_ok=True)
    barras_1min(df).to_csv(destino, index=False, compression={"method": "gzip", "mtime": 0})

    novo = resumo(df, d)
    if RESUMO.exists():
        antigo = pd.read_csv(RESUMO, dtype={"data": str})
        antigo = antigo[antigo.data != d.isoformat()]
        novo = pd.concat([antigo, novo], ignore_index=True)
    novo.sort_values(["data", "vencimento"]).to_csv(RESUMO, index=False)

    print(f"{d}: {df.contrato.nunique()} contratos, {len(df):,} negócios, {df.qtd.sum():,} contratos negociados")
    return True


def dias_uteis(ini: date, fim: date):
    d = ini
    while d <= fim:
        if d.weekday() < 5:
            yield d
        d += timedelta(days=1)


def main(args: list[str]) -> int:
    if not args:
        datas = [hoje_brasilia()]
    elif len(args) == 1:
        datas = [date.fromisoformat(args[0])]
    else:
        datas = list(dias_uteis(date.fromisoformat(args[0]), date.fromisoformat(args[1])))
    coletados = [d for d in datas if coletar(d)]
    print(f"Pregões gravados: {len(coletados)} de {len(datas)} datas")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
