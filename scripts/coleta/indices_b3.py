"""Fechamento diário dos índices de ações da B3, para a aba Gráficos (dados/b3/indices.csv, uma coluna por código).

Fonte oficial: B3, "Estatísticas históricas" dos índices (indexStatisticsProxy), um ano por consulta, sem chave. São índices de
retorno total (dividendos reinvestidos). A primeira rodada busca desde 2000; as seguintes, só o ano corrente e, em janeiro, o anterior.
Reserva: se essa consulta for recusada, os dias que faltam vêm do boletim diário de índices da B3 (arquivo "IR" da Pesquisa por
pregão, com os mesmos fechamentos). Com acesso recusado (403), a coleta não insiste nem tenta disfarçar o pedido.
"""
from __future__ import annotations

import base64
import json
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import pandas as pd
import requests

import b3_ajustes
from comum import dias_uteis

ARQ = Path(__file__).resolve().parents[2] / "dados" / "b3" / "indices.csv"
URL = "https://sistemaswebb3-listados.b3.com.br/indexStatisticsProxy/IndexCall/GetPortfolioDay/"
CODIGOS = ["IBOV", "IBXX", "SMLL", "MLCX", "IDIV", "IFIX", "IFNC", "IMAT", "IEEX", "UTIL", "ICON", "INDX", "IMOB", "AGFS", "ISEE", "BDRX"]
INICIO = 2000
# Reserva: boletim diário de índices da B3, arquivo aberto para download (Pesquisa por pregão, "Índices"). Só tem o dia, não o histórico.
URL_DIARIO = "https://www.b3.com.br/pesquisapregao/download?filelist=IR{aammdd}.zip"
MAX_DIAS_RESERVA = 30


class AcessoRecusado(RuntimeError):
    """A B3 respondeu 403: insistir não adianta."""


def ler_ano(resposta: dict, ano: int) -> dict[str, float]:
    """A B3 manda uma linha por dia do mês e uma coluna por mês (rateValue1 a 12), com número em formato brasileiro."""
    out = {}
    for linha in resposta.get("results") or []:
        for mes in range(1, 13):
            v = linha.get(f"rateValue{mes}")
            if v:
                out[f"{ano}-{mes:02d}-{int(linha['day']):02d}"] = float(str(v).replace(".", "").replace(",", "."))
    return out


def buscar(codigo: str, ano: int) -> dict[str, float]:
    """Fechamentos de um índice da B3 num ano: {data: pontos}. Erro depois de 3 tentativas."""
    q = base64.b64encode(json.dumps({"index": codigo, "language": "pt-br", "year": str(ano)}).encode()).decode()
    for tentativa in range(3):
        try:
            r = requests.get(URL + q, timeout=40, headers={"User-Agent": "Mozilla/5.0"})
            if r.status_code == 403:
                raise AcessoRecusado("acesso recusado (403)")
            r.raise_for_status()
            return ler_ano(r.json(), ano)
        except (requests.RequestException, ValueError):
            if tentativa == 2:
                raise
            time.sleep(5 * (tentativa + 1))
    return {}


def ler_diario(xml: str) -> dict[str, float]:
    """Fechamento de cada índice no boletim diário: {código: pontos}."""
    out = {}
    for bloco in xml.split("<IndxInf>")[1:]:
        cod, v = re.search(r"<TckrSymb>(\w+)</TckrSymb>", bloco), re.search(r"<ClsgPric[^>]*>([\d.]+)</ClsgPric>", bloco)
        if cod and v and cod.group(1) in CODIGOS and float(v.group(1)) > 0:
            out[cod.group(1)] = float(v.group(1))
    return out


def pela_reserva(codigos: set[str], antigo: pd.DataFrame, hoje: date) -> tuple[dict, set]:
    """Dias que faltam a cada índice, pelo boletim diário. Devolve (novos, índices que continuam faltando)."""
    ultimos = {c: antigo[c].last_valid_index() for c in codigos if c in antigo and antigo[c].notna().any()}
    if not ultimos:
        return {}, codigos
    dias = dias_uteis(date.fromisoformat(min(ultimos.values())) + timedelta(days=1), hoje)
    if len(dias) > MAX_DIAS_RESERVA:
        return {}, codigos
    novos, faltam = {}, codigos - set(ultimos)
    for d in dias:
        try:
            xml = b3_ajustes._xml(d, URL_DIARIO)
        except Exception as e:  # noqa: BLE001
            print(f"  boletim diário da B3: {e}")
            return novos, codigos
        if not xml:  # sem pregão, ou boletim ainda não publicado
            continue
        lidos = ler_diario(xml)
        for c, ultimo in ultimos.items():
            if d.isoformat() <= ultimo:
                continue
            if c in lidos:
                novos.setdefault(c, {})[d.isoformat()] = lidos[c]
            else:
                faltam.add(c)
    print(f"  Índices da B3: histórico recusado, conferidos {len(dias)} dias pelo boletim diário; {sum(map(len, novos.values()))} valores novos")
    return novos, faltam


def atualizar(hoje: date | None = None) -> int:
    """Devolve quantos índices falharam. Falha num índice não apaga o que já estava guardado."""
    hoje = hoje or date.today()
    antigo = pd.read_csv(ARQ, index_col="data") if ARQ.exists() else pd.DataFrame()
    pedidos = [(c, a) for c in CODIGOS
               for a in range(hoje.year - (hoje.month == 1) if c in antigo and antigo[c].notna().any() else INICIO, hoje.year + 1)]
    novos, falhas, recusado = {}, set(), threading.Event()

    def um(p):
        if recusado.is_set():
            return p, None
        try:
            return p, buscar(*p)
        except Exception as e:  # noqa: BLE001
            if isinstance(e, AcessoRecusado):
                recusado.set()
            print(f"  B3 {p[0]} {p[1]}: {e}")
            return p, None
    with ThreadPoolExecutor(4) as ex:
        for (c, _), dias in ex.map(um, pedidos):
            if dias is None:
                falhas.add(c)
            else:
                novos.setdefault(c, {}).update(dias)
    # a B3 às vezes responde "sem dados" num ano que existe: pede de novo o ano vazio no meio da série
    for c, dias in novos.items():
        anos = {int(d[:4]) for d in dias}
        for a in [a for a in range(min(anos), hoje.year) if a not in anos] if anos else []:
            outra = um((c, a))[1]
            dias.update(outra or {})
            if not outra:
                print(f"  B3 {c}: ano {a} vazio no meio da série")
                falhas.add(c)
    if falhas:
        extras, falhas = pela_reserva(falhas, antigo, hoje)
        for c, dias in extras.items():
            novos.setdefault(c, {}).update(dias)
    novos = {c: v for c, v in novos.items() if v and (c in antigo or c not in falhas)}  # a primeira carga só entra completa
    if novos:
        x = pd.DataFrame(novos).combine_first(antigo).sort_index()
        x.index.name = "data"
        x[[c for c in CODIGOS if c in x]].to_csv(ARQ)
        print(f"  Índices da B3: {x.shape[1]} índices até {x.index.max()}")
    return len(falhas)


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
