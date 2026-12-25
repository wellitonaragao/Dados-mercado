"""Probabilidades das próximas decisões de juros.

- Fed: método do CME FedWatch com os futuros de 30 dias de Fed Funds (dados/macro/fed_funds_futuros.csv).
  Nos dias logo depois de uma reunião, a taxa efetiva do FRED ainda é a de antes da decisão; aí a taxa de partida
  sai do futuro do mês da reunião (ver fed()).
  Preço = 100 − taxa média do mês. No mês de uma reunião no dia k (de N dias), a média do mês é
  (k × taxa antes + (N − k) × taxa depois) / N; a taxa antes vem do mês anterior sem reunião (ou da reunião
  anterior), e, quando o mês seguinte não tem reunião, a taxa depois vem direto dele.
  A variação esperada na reunião é dividida entre os dois múltiplos de 25 pontos mais próximos
  (ex.: +10 pontos = 40% de alta de 0,25 e 60% de manutenção).
- Copom: resumo das opções digitais de Copom da B3 (já calculadas em macro_painel.copom_probabilidades).
"""
from __future__ import annotations

import calendar
import json
import math
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parents[1]
ARQ_FF = RAIZ / "dados" / "macro" / "fed_funds_futuros.csv"


def _dist(delta_bps: float) -> dict[int, float]:
    """Divide uma variação esperada entre os dois múltiplos de 25 pontos vizinhos."""
    x = delta_bps / 25
    lo = math.floor(x)
    p_hi = x - lo
    out = {int(lo * 25): round((1 - p_hi) * 100, 1)}
    if p_hi > 0.005:
        out[int((lo + 1) * 25)] = round(p_hi * 100, 1)
    return out


def _effr(macro_externo: pd.DataFrame) -> pd.Series:
    g = macro_externo[macro_externo.codigo == "DFF"].sort_values("data")
    return pd.Series(g.valor.values.astype(float), index=g.data.values)


def fed(dff: pd.Series, n_datas: int = 260, n_reunioes: int = 6) -> list:
    """Linhas: data, reunião, variação esperada (bps), acumulado desde hoje (bps), probabilidades por resultado."""
    if not ARQ_FF.exists() or dff.empty:
        return []
    decisoes = json.loads((RAIZ / "config" / "fomc.json").read_text(encoding="utf-8"))["decisoes"]
    ff = pd.read_csv(ARQ_FF, dtype={"data": str, "mes": str})
    precos = {d: dict(zip(g.mes, g.preco)) for d, g in ff.groupby("data")}
    datas = sorted(precos)[-n_datas:]
    linhas, antes, d_antes = [], None, None
    for d in datas:
        p = precos[d]
        # coleta parcial (o Yahoo às vezes não devolve todos os contratos): faltando um mês das 4 próximas reuniões que o dia
        # anterior tinha, a data fica de fora e vale a última completa (por até 10 dias). Sem isso, a conta parava na 1ª reunião.
        meses = [x[:7] for x in decisoes if x >= d][:4]
        if antes and any(m not in p and m in antes for m in meses) and (pd.Timestamp(d) - pd.Timestamp(d_antes)).days <= 10:
            continue
        antes, d_antes = p, d
        r0 = dff[dff.index <= d]
        if r0.empty:
            continue
        r_atual = float(r0.iloc[-1])
        # A Fed Funds efetiva do FRED sai com 1 a 2 dias de atraso. Se já houve reunião e a taxa efetiva ainda é a de
        # antes dela (a nova vale a partir do dia seguinte à decisão), a taxa de partida vem dos futuros: média do mês
        # da reunião = (k × taxa antes + (N − k) × taxa depois) / N; sem o mês da reunião na tela, o mês corrente.
        passadas = [x for x in decisoes if x < d]
        if passadas and str(r0.index[-1]) <= passadas[-1]:
            ult = passadas[-1]
            mes_u = ult[:7]
            if mes_u in p:
                a_u, m_u = int(mes_u[:4]), int(mes_u[5:])
                n_u, k_u = calendar.monthrange(a_u, m_u)[1], int(ult[8:10])
                if n_u > k_u:
                    r_atual = ((100 - p[mes_u]) * n_u - r_atual * k_u) / (n_u - k_u)
            elif d[:7] in p:
                r_atual = 100 - p[d[:7]]
        futuras = [x for x in decisoes if x >= d][:n_reunioes]  # no dia da decisão a reunião ainda conta (a taxa efetiva só muda no dia seguinte)
        meses_reuniao = {x[:7] for x in futuras}
        taxa_ant = r_atual
        for x in futuras:
            mes = x[:7]
            if mes not in p:
                break
            ano, m = int(mes[:4]), int(mes[5:])
            n = calendar.monthrange(ano, m)[1]
            k = int(x[8:10])  # decisão vale a partir do dia seguinte
            ant = (pd.Timestamp(mes + "-01") - pd.DateOffset(months=1)).strftime("%Y-%m")
            if ant in p and ant not in meses_reuniao and ant >= d[:7] and ant != d[:7]:
                taxa_ant = 100 - p[ant]
            prox = (pd.Timestamp(mes + "-01") + pd.DateOffset(months=1)).strftime("%Y-%m")
            media = 100 - p[mes]
            if prox in p and prox not in meses_reuniao:
                depois = 100 - p[prox]
            else:
                depois = (media * n - taxa_ant * k) / (n - k) if n > k else media
            delta = (depois - taxa_ant) * 100
            linhas.append([d, x, round(delta, 1), round((depois - r_atual) * 100, 1), _dist(delta)])
            taxa_ant = depois
    return linhas


def copom(copom_prob: dict) -> list:
    """Do quadro das opções de Copom (todas as datas) para linhas: data, mês da reunião, variação esperada, probabilidades."""
    if not copom_prob or not copom_prob.get("linhas"):
        return []
    c = pd.DataFrame(copom_prob["linhas"], columns=copom_prob["colunas"])
    out = []
    for (d, r), g in c.groupby(["data", "reuniao_mes"]):
        probs = {int(v): round(float(p), 3) for v, p in zip(g.variacao_bps, g.prob) if p and p > 0.05}  # 3 casas: com 1 a soma das altas mudava, e com 2 a manutenção de 90,447% virava 90,5% no texto e 90,4% no gráfico
        # chances que não somam 100% = decisão sem preço recente na B3: sem a distribuição inteira não há variação esperada
        esp = round(sum(v * p for v, p in probs.items()) / 100, 1) if sum(probs.values()) >= 99 else None
        out.append([d, r, esp, None, probs])
    return sorted(out)


def montar(macro: dict, externo: pd.DataFrame) -> dict:
    return {"fed": fed(_effr(externo)), "copom": copom(macro.get("copom_prob", {}))}


if __name__ == "__main__":
    import sys
    sys.path.insert(0, str(RAIZ / "scripts"))
    e = pd.read_csv(RAIZ / "dados" / "macro" / "externo_fred.csv", dtype={"data": str})
    f = fed(_effr(e))
    for l in [x for x in f if x[0] == f[-1][0]]:
        print(l)
    print(len(f))
