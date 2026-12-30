"""Fluxo no mercado à vista da B3 por tipo de investidor (Boletim Diário do Mercado, tabela "Participação dos investidores").

A tabela do boletim de cada dia traz compras e vendas ACUMULADAS no mês até o pregão de dois dias úteis antes
(o texto da tabela diz "até o dia dd/mm/aaaa"). O saldo de um pregão é a diferença entre dois acumulados seguidos
do mesmo mês; no primeiro pregão do mês, é o próprio acumulado. O boletim guarda só cerca de 21 dias para trás.

Grava em dados/b3/participacao_investidores.csv (R$ milhões, compras menos vendas), só acrescentando datas novas.
"""
from __future__ import annotations

import re
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path

import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parents[1]
ARQ = RAIZ / "dados" / "b3" / "participacao_investidores.csv"
URL = "https://arquivos.b3.com.br/bdi/table/SharesInvesVolum/{d}/{d}/1/100"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)", "Content-Type": "application/json"}
COLUNAS = {"Investidor Estrangeiro": "estrangeiro", "Institucionais": "institucional", "Investidores Individuais": "pessoa_fisica",
           "Instituições Financeiras": "inst_financeira", "Outros": "outros"}
DIAS = 30  # janela de boletins consultados (o boletim aceita até D-21 dias úteis)


def _boletim(d: date) -> tuple[date, dict] | None:
    """Lê o boletim diário de participação dos investidores: (data de referência, {tipo: compras e vendas acumuladas no mês}). None se não houver."""
    for i in range(3):
        try:
            r = requests.post(URL.format(d=d.isoformat()), json={}, headers=CAB, timeout=60)
            if r.status_code != 200:
                return None
            t = r.json().get("table") or {}
            break
        except (requests.RequestException, ValueError):
            time.sleep(3 * (i + 1))
    else:
        return None
    textos = " ".join(x.get("textPt") or "" for x in t.get("texts") or [])
    m = re.search(r"até o dia (\d{2}/\d{2}/\d{4})", textos)
    if not m or not t.get("values"):
        return None
    ref = datetime.strptime(m.group(1), "%d/%m/%Y").date()
    acum = {COLUNAS[v[0]]: (v[1] - v[3]) / 1000 for v in t["values"] if v[0] in COLUNAS}  # R$ mil -> R$ milhões
    return ref, acum


def atualizar(hoje: date | None = None) -> int:
    """Relê os boletins dos últimos dias, transforma o acumulado do mês em saldo diário por tipo de investidor e grava. 0 = ok, 1 = nada lido."""
    hoje = hoje or date.today()
    lidos: dict[date, dict] = {}
    for k in range(DIAS + 1):
        d = hoje - timedelta(days=k)
        if d.weekday() >= 5:
            continue
        b = _boletim(d)
        if b:
            lidos[b[0]] = b[1]
    if not lidos:
        print("  Participação dos investidores: nenhum boletim lido")
        return 1
    refs = sorted(lidos)
    novos = []
    for i, r in enumerate(refs):
        if i == 0:
            continue  # sem o acumulado anterior não dá para separar o dia (a menos que seja o 1º do mês, ver abaixo)
        ant = refs[i - 1]
        if ant.month == r.month:
            novos.append({"data": r.isoformat(), **{c: round(lidos[r][c] - lidos[ant][c], 2) for c in COLUNAS.values()}})
        else:
            novos.append({"data": r.isoformat(), **{c: round(lidos[r][c], 2) for c in COLUNAS.values()}})
    novo = pd.DataFrame(novos, columns=["data", *COLUNAS.values()])
    antigo = pd.read_csv(ARQ, dtype={"data": str}) if ARQ.exists() else pd.DataFrame(columns=novo.columns)
    # confere com o que já está gravado: diferença grande indica mudança de formato no boletim
    comum = antigo.merge(novo, on="data", suffixes=("", "_n"))
    if len(comum):
        dif = max((comum[c] - comum[c + "_n"]).abs().max() for c in COLUNAS.values())
        if dif > 1:
            print(f"  aviso: boletim difere do histórico em até R$ {dif:.1f} mi; datas antigas mantidas")
    acrescentar = novo[~novo.data.isin(antigo.data)]
    out = pd.concat([antigo, acrescentar]).sort_values("data")
    ARQ.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(ARQ, index=False)
    print(f"  Participação dos investidores: {len(acrescentar)} pregões novos, último {out.data.iloc[-1]}")
    return 0


if __name__ == "__main__":
    sys.exit(atualizar())
