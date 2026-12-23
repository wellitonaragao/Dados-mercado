"""Taxas de ajuste do DI1 e do DAP (B3), do arquivo público de preços de referência de derivativos.

Fonte: https://www.b3.com.br/pesquisapregao/download?filelist=SPRDAAMMDD.zip (BVBG.187, um registro por contrato).
Grava dados/b3/ajustes.csv com: data, contrato, vencimento, taxa_ajuste, pu_ajuste, taxa_ajuste_anterior,
contratos_abertos, negocios, ultimo, minima, maxima, media, fonte.
O arquivo SPRD só existe desde 16/11/2021. De 02/01/2015 a 15/11/2021, o histórico (só PU de ajuste, com a taxa
calculada por (100000/PU)^(252/du) - 1) veio da página de ajustes da B3, capturada no repositório público
github.com/zanyev/web_screaping_b3; no período em comum, 99,8% dos PUs batem exatamente com o arquivo oficial.

Uso: python scripts/b3_ajustes.py AAAA-MM-DD [AAAA-MM-DD]   (intervalo de datas, em paralelo)
"""
from __future__ import annotations

import io
import re
import sys
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pandas as pd
import requests

from b3_futuros import vencimento
from comum import DADOS, dias_uteis, gravar_csv

ARQUIVO = DADOS / "b3" / "ajustes.csv"
ARQUIVO_COPOM = DADOS / "b3" / "opcoes_copom.csv"  # opções digitais de Copom (CPM): preço ~ probabilidade de cada decisão
URL = "https://www.b3.com.br/pesquisapregao/download?filelist=SPRD{aammdd}.zip"
CAMPOS = {"OpnIntrst": "contratos_abertos", "MinPric": "minima", "MaxPric": "maxima", "TradAvrgPric": "media",
          "LastPric": "ultimo", "RglrTxsQty": "negocios", "AdjstdQt": "pu_ajuste", "AdjstdQtTax": "taxa_ajuste",
          "PrvsAdjstdQtTax": "taxa_ajuste_anterior"}
REG_CPM = re.compile(r"<TckrSymb>(CPM([FGHJKMNQUVXZ])(\d\d)C(\d{6}))</TckrSymb>(.*?)</PricRpt>", re.S)
REG = re.compile(r"<TckrSymb>((?:DI1|DAP)[FGHJKMNQUVXZ]\d\d)</TckrSymb>(.*?)</PricRpt>", re.S)


def _baixar(d: date) -> bytes | None:
    ultimo = ""
    for tentativa in range(4):
        try:
            r = requests.get(URL.format(aammdd=d.strftime("%y%m%d")), timeout=120)
            if r.status_code == 200:
                return r.content if len(r.content) > 1000 else None  # arquivo vazio = sem pregão
            ultimo = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            ultimo = type(e).__name__
        time.sleep(3 * (tentativa + 1))
    raise RuntimeError(f"falha ao baixar ajustes da B3 de {d} depois de 4 tentativas ({ultimo})")


def ler(d: date, com_copom: bool = False):
    conteudo = _baixar(d)
    if not conteudo:
        return (pd.DataFrame(), pd.DataFrame()) if com_copom else pd.DataFrame()
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        nomes = [n for n in z.namelist() if n.lower().endswith(".zip") or n.lower().endswith(".xml")]
        dentro = z.read(sorted(nomes)[-1])
    if dentro[:2] == b"PK":  # zip dentro do zip; a última versão do arquivo é a definitiva
        with zipfile.ZipFile(io.BytesIO(dentro)) as z2:
            xml = z2.read(sorted(z2.namelist())[-1]).decode("utf-8", "replace")
    else:
        xml = dentro.decode("utf-8", "replace")
    linhas = []
    for tk, corpo in REG.findall(xml):
        o = {"data": d.isoformat(), "contrato": tk, "vencimento": vencimento(tk).isoformat()}
        for tag, nome in CAMPOS.items():
            m = re.search(rf"<{tag}[^>]*>([-\d.]+)</{tag}>", corpo)
            o[nome] = float(m.group(1)) if m else None
        o["fonte"] = "B3 – preços referenciais (SPRD)"
        linhas.append(o)
    if not com_copom:
        return pd.DataFrame(linhas)
    cp = []
    for tk, mes, aa, strike, corpo in REG_CPM.findall(xml):
        o = {"data": d.isoformat(), "contrato": tk, "reuniao_mes": f"20{aa}-{'FGHJKMNQUVXZ'.index(mes) + 1:02d}",
             "variacao_bps": round((int(strike) / 1000 - 100) * 100)}
        for tag, nome in [("LastPric", "ultimo"), ("TradAvrgPric", "media"), ("OpnIntrst", "contratos_abertos"), ("RglrTxsQty", "negocios"),
                          ("AdjstdQt", "ajuste")]:
            m = re.search(rf"<{tag}[^>]*>([-\d.]+)</{tag}>", corpo)
            o[nome] = float(m.group(1)) if m else None
        cp.append(o)
    return pd.DataFrame(linhas), pd.DataFrame(cp)


def ajustes(d: date) -> bool:
    df, cp = ler(d, com_copom=True)
    if df.empty:
        return False
    gravar_csv(ARQUIVO, df, chaves=["data", "contrato"], ordem=["data", "vencimento"])
    if len(cp):
        gravar_csv(ARQUIVO_COPOM, cp, chaves=["data", "contrato"], ordem=["data", "reuniao_mes", "variacao_bps"])
    return True


def lote(datas: list[date]) -> None:
    with ThreadPoolExecutor(max_workers=8) as ex:
        res = list(ex.map(lambda d: ler(d, com_copom=True), datas))
    partes = [a for a, _ in res if len(a)]
    cps = [c for _, c in res if len(c)]
    if partes:
        gravar_csv(ARQUIVO, pd.concat(partes), chaves=["data", "contrato"], ordem=["data", "vencimento"])
        print(f"  ajustes B3: {len(partes)} pregões")
    if cps:
        gravar_csv(ARQUIVO_COPOM, pd.concat(cps), chaves=["data", "contrato"], ordem=["data", "reuniao_mes", "variacao_bps"])
        print(f"  opções de Copom: {len(cps)} pregões")


COLETORES = {"ajustes_b3": ajustes}

if __name__ == "__main__":
    ini = date.fromisoformat(sys.argv[1])
    fim = date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else ini
    lote(dias_uteis(ini, fim))
