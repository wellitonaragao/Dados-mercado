"""Taxas de ajuste do DI1 e do DAP e preços de ajuste do dólar futuro (DOL), da B3, do arquivo público de preços de
referência de derivativos.

Fonte: https://www.b3.com.br/pesquisapregao/download?filelist=SPRDAAMMDD.zip (BVBG.187, um registro por contrato).
Grava dados/b3/ajustes.csv com: data, contrato, vencimento, taxa_ajuste, pu_ajuste, taxa_ajuste_anterior,
contratos_abertos, negocios, ultimo, minima, maxima, media, fonte.
O arquivo SPRD só existe desde 16/11/2021. De 02/01/2015 a 15/11/2021, o histórico (só PU de ajuste, com a taxa
calculada por (100000/PU)^(252/du) - 1) veio da página de ajustes da B3, capturada no repositório público
github.com/zanyev/web_screaping_b3; no período em comum, 99,8% dos PUs batem exatamente com o arquivo oficial.

O dólar futuro vai para dados/b3/ajustes_dol.csv, desde 16/11/2021, com ajuste em R$ por US$ 1.000.

Uso: python scripts/coleta/b3_ajustes.py AAAA-MM-DD [AAAA-MM-DD]          (intervalo de datas, em paralelo)
     python scripts/coleta/b3_ajustes.py --dol AAAA-MM-DD [AAAA-MM-DD]    (só o dólar futuro, para completar o histórico)
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import re
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pandas as pd
import requests

from b3_futuros import MESES, vencimento
from comum import DADOS, dias_uteis, gravar_csv

ARQUIVO = DADOS / "b3" / "ajustes.csv"
ARQUIVO_DOL = DADOS / "b3" / "ajustes_dol.csv"
ARQUIVO_COPOM = DADOS / "b3" / "opcoes_copom.csv"  # opções digitais de Copom (CPM): preço ~ probabilidade de cada decisão
URL = "https://www.b3.com.br/pesquisapregao/download?filelist=SPRD{aammdd}.zip"
CAMPOS = {"OpnIntrst": "contratos_abertos", "MinPric": "minima", "MaxPric": "maxima", "TradAvrgPric": "media",
          "LastPric": "ultimo", "RglrTxsQty": "negocios", "AdjstdQt": "pu_ajuste", "AdjstdQtTax": "taxa_ajuste",
          "PrvsAdjstdQtTax": "taxa_ajuste_anterior"}
REG_CPM = re.compile(r"<TckrSymb>(CPM([FGHJKMNQUVXZ])(\d\d)C(\d{6}))</TckrSymb>(.*?)</PricRpt>", re.S)
REG = re.compile(r"<TckrSymb>((?:DI1|DAP)[FGHJKMNQUVXZ]\d\d)</TckrSymb>(.*?)</PricRpt>", re.S)
REG_DOL = re.compile(r"<TckrSymb>(DOL([FGHJKMNQUVXZ])(\d\d))</TckrSymb>(.*?)</PricRpt>", re.S)
CAMPOS_DOL = {"AdjstdQt": "ajuste", "PrvsAdjstdQt": "ajuste_anterior", "OpnIntrst": "contratos_abertos", "RglrTxsQty": "negocios",
              "MinPric": "minima", "MaxPric": "maxima", "TradAvrgPric": "media", "LastPric": "ultimo"}


def _baixar(d: date, url: str = URL) -> bytes | None:
    """Baixa o arquivo diário da B3 (preços de referência, SPRD, se não for pedido outro). None quando não houve pregão; erro depois de 4 tentativas."""
    ultimo = ""
    for tentativa in range(4):
        try:
            r = requests.get(url.format(aammdd=d.strftime("%y%m%d")), timeout=120)
            if r.status_code == 200:
                return r.content if len(r.content) > 1000 else None  # arquivo vazio = sem pregão
            ultimo = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            ultimo = type(e).__name__
        time.sleep(3 * (tentativa + 1))
    raise RuntimeError(f"falha ao baixar o arquivo da B3 de {d} depois de 4 tentativas ({ultimo})")


def _xml(d: date, url: str = URL) -> str | None:
    """Texto do XML do dia, tirado do zip dentro do zip; se houver mais de uma versão, vale a última."""
    conteudo = _baixar(d, url)
    if not conteudo:
        return None
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        nomes = [n for n in z.namelist() if n.lower().endswith(".zip") or n.lower().endswith(".xml")]
        dentro = z.read(sorted(nomes)[-1])
    if dentro[:2] == b"PK":  # zip dentro do zip; a última versão do arquivo é a definitiva
        with zipfile.ZipFile(io.BytesIO(dentro)) as z2:
            xml = z2.read(sorted(z2.namelist())[-1]).decode("utf-8", "replace")
    else:
        xml = dentro.decode("utf-8", "replace")
    return xml


def _numeros(corpo: str, campos: dict) -> dict:
    out = {}
    for tag, nome in campos.items():
        m = re.search(rf"<{tag}[^>]*>([-\d.]+)</{tag}>", corpo)
        out[nome] = float(m.group(1)) if m else None
    return out


def dolar(d: date, xml: str) -> pd.DataFrame:
    """Contratos de dólar futuro do dia (só os que têm preço de ajuste); vencimento no 1º dia do mês do contrato."""
    linhas = []
    for tk, mes, aa, corpo in REG_DOL.findall(xml):
        o = {"data": d.isoformat(), "contrato": tk, "vencimento": date(2000 + int(aa), MESES.index(mes) + 1, 1).isoformat(),
             **_numeros(corpo, CAMPOS_DOL)}
        if o["ajuste"] is not None:
            linhas.append(o)
    return pd.DataFrame(linhas)


def ler(d: date, com_copom: bool = False):
    """DI1 e DAP do dia; com_copom=True devolve também as opções de Copom e o dólar futuro, do mesmo arquivo."""
    xml = _xml(d)
    if not xml:
        return (pd.DataFrame(), pd.DataFrame(), pd.DataFrame()) if com_copom else pd.DataFrame()
    linhas = []
    for tk, corpo in REG.findall(xml):
        o = {"data": d.isoformat(), "contrato": tk, "vencimento": vencimento(tk).isoformat()}
        o.update(_numeros(corpo, CAMPOS))
        o["fonte"] = "B3 – preços referenciais (SPRD)"
        linhas.append(o)
    if not com_copom:
        return pd.DataFrame(linhas)
    cp = []
    for tk, mes, aa, strike, corpo in REG_CPM.findall(xml):
        o = {"data": d.isoformat(), "contrato": tk, "reuniao_mes": f"20{aa}-{'FGHJKMNQUVXZ'.index(mes) + 1:02d}",
             "variacao_bps": round((int(strike) / 1000 - 100) * 100),
             **_numeros(corpo, {"LastPric": "ultimo", "TradAvrgPric": "media", "OpnIntrst": "contratos_abertos", "RglrTxsQty": "negocios",
                                "AdjstdQt": "ajuste"})}
        cp.append(o)
    return pd.DataFrame(linhas), pd.DataFrame(cp), dolar(d, xml)


def _gravar_dol(partes: list[pd.DataFrame]) -> None:
    partes = [x for x in partes if len(x)]
    if partes:
        gravar_csv(ARQUIVO_DOL, pd.concat(partes), chaves=["data", "contrato"], ordem=["data", "vencimento"])


def lote_dolar(datas: list[date], bloco: int = 100) -> None:
    """Completa o histórico do dólar futuro, gravando a cada bloco; dia que falha fica listado no fim."""
    falhas = []

    def um(d):
        try:
            xml = _xml(d)
            return dolar(d, xml) if xml else pd.DataFrame()
        except Exception as e:  # noqa: BLE001
            falhas.append(f"{d}: {e}")
            return pd.DataFrame()

    with ThreadPoolExecutor(max_workers=8) as ex:
        for i in range(0, len(datas), bloco):
            _gravar_dol(list(ex.map(um, datas[i:i + bloco])))
            print(f"  dólar futuro: {min(i + bloco, len(datas))} de {len(datas)} datas", flush=True)
    if falhas:
        print(f"  {len(falhas)} datas sem download: {falhas[:10]}")





def ajustes(d: date) -> bool:
    df, cp, dol = ler(d, com_copom=True)
    if df.empty:
        return False
    _gravar_dol([dol])
    gravar_csv(ARQUIVO, df, chaves=["data", "contrato"], ordem=["data", "vencimento"])
    if len(cp):
        gravar_csv(ARQUIVO_COPOM, cp, chaves=["data", "contrato"], ordem=["data", "reuniao_mes", "variacao_bps"])
    return True


def lote(datas: list[date]) -> None:
    """Lê várias datas em paralelo e grava os ajustes de DI1/DAP, as opções de Copom e o dólar futuro."""
    with ThreadPoolExecutor(max_workers=8) as ex:
        res = list(ex.map(lambda d: ler(d, com_copom=True), datas))
    partes = [a for a, _, _ in res if len(a)]
    cps = [c for _, c, _ in res if len(c)]
    _gravar_dol([x for _, _, x in res])
    if partes:
        gravar_csv(ARQUIVO, pd.concat(partes), chaves=["data", "contrato"], ordem=["data", "vencimento"])
        print(f"  ajustes B3: {len(partes)} pregões")
    if cps:
        gravar_csv(ARQUIVO_COPOM, pd.concat(cps), chaves=["data", "contrato"], ordem=["data", "reuniao_mes", "variacao_bps"])
        print(f"  opções de Copom: {len(cps)} pregões")


COLETORES = {"ajustes_b3": ajustes}

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--dol"]
    ini = date.fromisoformat(args[0])
    fim = date.fromisoformat(args[1]) if len(args) > 1 else ini
    (lote_dolar if "--dol" in sys.argv else lote)(dias_uteis(ini, fim))
