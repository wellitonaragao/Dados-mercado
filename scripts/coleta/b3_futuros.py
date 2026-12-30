"""Negócios intradiários de contratos futuros de juros da B3 (DI1 e DAP).

Fonte: arquivo público DD-MM-AAAA_NEGOCIOSAVISTA da B3, um por contrato:
    https://arquivos.b3.com.br/rapinegocios/tickercsv/<CONTRATO>/<AAAA-MM-DD>
A B3 mantém só os ~20 pregões mais recentes nesse endereço; scripts/coleta/arquivo_b3.py guarda todos.

Produtos:
    DI1  Futuro de DI de um dia (taxa pré). Vence no 1º dia útil do mês.
    DAP  Futuro de cupom de IPCA (taxa real, equivalente listado da NTN-B). Vence no dia 15 do mês.

Saídas, por produto (di1 ou dap) e pregão:
    dados/<produto>/barras_1min/AAAA/AAAA-MM-DD.csv.gz   barras de 1 minuto por contrato
    dados/<produto>/resumo_diario.csv                     uma linha por contrato e pregão (acumulado)
    brutos/<produto>/AAAA-MM-DD/*.zip                     arquivos originais (arquivo_b3.py guarda para sempre)
"""
from __future__ import annotations

import io
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pandas as pd
import requests

from comum import BRUTOS, DADOS, gravar_csv

URL = "https://arquivos.b3.com.br/rapinegocios/tickercsv/{ticker}/{data}"
MESES = "FGHJKMNQUVXZ"  # jan..dez
PRODUTOS = {
    "DI1": {"dia": 1, "anos": 16},
    "DAP": {"dia": 15, "anos": 40},
}
COLUNAS_RESUMO = ["data", "contrato", "vencimento", "abertura", "minima", "maxima", "ultimo",
                  "var_bps", "vwap", "negocios", "contratos"]


def vencimento(ticker: str) -> date:
    prod = ticker[:3]
    return date(2000 + int(ticker[4:6]), MESES.index(ticker[3]) + 1, PRODUTOS[prod]["dia"])


def contratos_possiveis(prod: str, d: date) -> list[str]:
    out = []
    for ano in range(d.year, d.year + PRODUTOS[prod]["anos"]):
        for m in MESES:
            t = f"{prod}{m}{ano % 100:02d}"
            if vencimento(t) > d:
                out.append(t)
    return out


def baixar(sessao: requests.Session, ticker: str, d: date) -> tuple[str, bytes | None]:
    """Baixa os negócios de um contrato num pregão. Devolve (contrato, conteúdo), com None se não houve negócio; erro depois de 4 tentativas."""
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
        texto = z.read(z.namelist()[0]).decode("latin-1")
    if not texto.strip():
        return pd.DataFrame()
    return pd.read_csv(io.StringIO(texto), sep=";", dtype=str)


def limpar(df: pd.DataFrame, d: date) -> pd.DataFrame:
    """Tira os negócios cancelados e converte taxa, quantidade e hora (Brasília). Uma linha por negócio, em ordem de hora."""
    # Cancelamentos vêm com AcaoAtualizacao = 2 e o mesmo identificador do negócio original.
    cancelados = set(df.loc[df.AcaoAtualizacao == "2", ["CodigoInstrumento", "CodigoIdentificadorNegocio"]]
                     .itertuples(index=False, name=None))
    df = df[df.AcaoAtualizacao == "0"].copy()
    if cancelados:
        df = df[[k not in cancelados for k in zip(df.CodigoInstrumento, df.CodigoIdentificadorNegocio)]]
    df["taxa"] = df.PrecoNegocio.str.replace(".", "", regex=False).str.replace(",", ".", regex=False).astype(float)
    df["qtd"] = df.QuantidadeNegociada.str.replace(".", "", regex=False).astype(int)
    hora = df.HoraFechamento.str.zfill(9)  # HHMMSSmmm, horário de Brasília
    df["hora"] = pd.to_datetime(d.isoformat() + " " + hora.str[:6] + "." + hora.str[6:], format="%Y-%m-%d %H%M%S.%f")
    return (df[["CodigoInstrumento", "hora", "taxa", "qtd"]]
            .rename(columns={"CodigoInstrumento": "contrato"}).sort_values(["contrato", "hora"]))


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


def ja_coletado(prod: str, d: date) -> bool:
    return (DADOS / prod.lower() / "barras_1min" / str(d.year) / f"{d.isoformat()}.csv.gz").exists()


def contratos_negociados(prod: str) -> set[str]:
    """Contratos que já tiveram negócio em algum pregão salvo no resumo diário."""
    arq = DADOS / prod.lower() / "resumo_diario.csv"
    if not arq.exists():
        return set()
    return set(pd.read_csv(arq, usecols=["contrato"])["contrato"].astype(str))


def separar_falhas(falhas: list[str], negociados: set[str]) -> tuple[list[str], list[str]]:
    """Divide os contratos que falharam em (críticos, ignoráveis).

    Crítico: contrato que já teve negócio; sem ele o pregão ficaria incompleto.
    Ignorável: contrato que nunca foi negociado (a B3 às vezes responde com erro
    em vez de 404 para esses); a falha vira aviso e o resto do pregão é gravado.
    """
    criticos = sorted(t for t in falhas if t in negociados)
    ignoraveis = sorted(t for t in falhas if t not in negociados)
    return criticos, ignoraveis


def coletar(prod: str, d: date) -> bool:
    """Baixa e grava um pregão. Devolve False se não houve negócios."""
    tickers = contratos_possiveis(prod, d)

    def tentar(s: requests.Session, t: str) -> tuple[str, bytes | None, bool]:
        try:
            return (*baixar(s, t, d), False)
        except RuntimeError:
            return t, None, True

    with requests.Session() as s, ThreadPoolExecutor(max_workers=12) as ex:
        brutos = list(ex.map(lambda t: tentar(s, t), tickers))
    falhas = [t for t, _, falhou in brutos if falhou]
    if falhas:
        criticos, ignoraveis = separar_falhas(falhas, contratos_negociados(prod))
        if criticos:
            raise RuntimeError(f"falha ao baixar {', '.join(criticos)} {d}")
        print(f"  aviso: {prod} {d}: sem resposta da B3 para {', '.join(ignoraveis)} "
              "(nunca negociado; pregão gravado sem ele)")
    resultados = [(t, c) for t, c, _ in brutos]

    pasta_bruta = BRUTOS / prod.lower() / d.isoformat()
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
        return False
    df = limpar(pd.concat(partes, ignore_index=True), d)
    if df.empty:
        return False

    base = DADOS / prod.lower()
    destino = base / "barras_1min" / str(d.year) / f"{d.isoformat()}.csv.gz"
    destino.parent.mkdir(parents=True, exist_ok=True)
    barras_1min(df).to_csv(destino, index=False, compression={"method": "gzip", "mtime": 0})
    gravar_csv(base / "resumo_diario.csv", resumo(df, d), chaves=["data"], ordem=["data", "vencimento"])
    print(f"  {prod} {d}: {df.contrato.nunique()} contratos, {len(df):,} negócios")
    return True
