"""Histórico do índice 80/20 antes de 2010 (rodar uma vez).

A coleta diária (scripts/coleta/coletar.py) começou em 2010. Este script baixa, das mesmas fontes, o período de
março de 2008 (início do ETF ACWI) até 31/12/2009 e ACRESCENTA essas datas em data/: ETFs ACWI e AGG
(fechamento bruto, ajustado e dividendos; Yahoo Finance, fonte não oficial), PTAX venda e CDI (BCB SGS 1 e 12)
e Fed Funds efetivo (FRED DFF). Nada já salvo é alterado: só entram datas anteriores a 2010-01-01.
O índice é recalculado depois por scripts/contas/indice_8020.py, que mantém a base 100 em 04/01/2010.

Checagens (se falhar, nada é salvo e o script sai com código 2):
- data repetida;
- buraco de mais de 7 dias úteis em série diária;
- nos primeiros dias de 2010, os fechamentos baixados agora têm de bater com os já salvos (mesma fonte e formato).
Saltos diários grandes (out/2008) são listados para conferência, sem bloquear.

Opção --b3: estende também o cupom cambial limpo e a taxa pré de 30 dias da B3 (arquivo TaxaSwap), que a
coleta diária só tem desde 2015, para o período de 2008 a 2014. Mesma leitura de scripts/coleta/coletar.py
(curva DOC, cupom limpo DI × dólar, antes de 04/2022); confere jan/2015 com o já salvo.

Uso:
  python scripts/uma_vez/backfill_8020.py            # baixa e grava
  python scripts/uma_vez/backfill_8020.py --b3       # só o cupom cambial e a pré da B3 de 2008 a 2014
  python scripts/uma_vez/backfill_8020.py --testar   # só baixa e confere, sem gravar
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import argparse

import numpy as np
import pandas as pd

import coletar as c  # noqa: E402

DESDE = "2008-01-01"     # o ETF ACWI começou a negociar no fim de março de 2008
ATE = c.INICIO           # "2010-01-01": a partir daqui a série já existe
CONFERIR_ATE = "2010-02-01"
DIARIAS = ["etf_acwi_fechamento", "etf_agg_fechamento", "ptax_venda", "cdi_diario"]


def baixar() -> dict[str, pd.Series]:
    d = c.yahoo(DESDE)
    d["ptax_venda"] = c.sgs(1, DESDE)
    d["cdi_diario"] = c.sgs(12, DESDE)
    d["fed_funds"] = c.fred("DFF", DESDE)
    return d


def b3(testar: bool) -> int:
    """Cupom cambial limpo e pré de 30 dias (B3 TaxaSwap) de 2008 a 2014; só acrescenta datas antes das já salvas.

    Um arquivo por vez, com pausa: a B3 para de responder quando recebe muitos pedidos seguidos.
    Antes, confere alguns dias de jan/2015 com o que já está salvo (mesma leitura, mesmo resultado)."""
    import time
    salvos = {n: c.ler(n).set_index("data").valor.astype(float) for n in ("cupom_limpo_30d", "pre_30d")}
    inicio_salvo = min(s.index.min() for s in salvos.values())

    def pegar(d):
        for espera in (0, 10, 30):
            time.sleep(espera or 0.7)
            r = c._taxaswap(d)
            if r:
                return r
        return None

    conferir = [x.date() for x in pd.bdate_range("2015-01-05", "2015-01-09")]
    ok = 0
    for d in conferir:
        r = pegar(d)
        if r is None:
            continue
        dt, cup, pre = r
        if abs(salvos["cupom_limpo_30d"].get(dt, np.nan) - round(cup, 4)) > 1e-3 or abs(salvos["pre_30d"].get(dt, np.nan) - round(pre, 4)) > 1e-3:
            print(f"Conferência falhou em {dt}: salvo {salvos['cupom_limpo_30d'].get(dt)} / {salvos['pre_30d'].get(dt)}, agora {cup} / {pre}")
            return 2
        ok += 1
    print(f"  conferência jan/2015: {ok} de {len(conferir)} dias iguais ao salvo")
    if ok < 3:
        print("B3 não respondeu na conferência; nada gravado.")
        return 2

    ja = set(salvos["cupom_limpo_30d"].index)
    dias = [x.date() for x in pd.bdate_range(DESDE, pd.Timestamp(inicio_salvo) - pd.Timedelta(days=1)) if x.strftime("%Y-%m-%d") not in ja]
    res, falhas_seguidas = [], 0
    for d in dias:
        r = pegar(d)
        if r:
            res.append(r)
            falhas_seguidas = 0
        else:
            falhas_seguidas += 1
            if falhas_seguidas >= 15:  # feriados não passam de 2–3 seguidos: a B3 parou de responder
                print(f"  B3 parou de responder em {d}; gravo o que veio até aqui")
                break
    print(f"  {len(res)} arquivos lidos de {len(dias)} dias úteis pedidos")
    if not res or testar:
        return 0
    idx = [x for x, _, _ in res]
    novos = {"cupom_limpo_30d": pd.Series([y for _, y, _ in res], index=idx).round(4),
             "pre_30d": pd.Series([z for _, _, z in res], index=idx).round(4)}
    for nome, s in novos.items():
        antigo = c.ler(nome)
        s = s[~s.index.isin(antigo.data)]
        nv = pd.DataFrame({"data": s.index, "valor": s.values, "fonte": c.SERIES[nome][0], "data_coleta": c.COLETA})
        pd.concat([nv, antigo]).sort_values("data").to_csv(c.DADOS / f"{nome}.csv", index=False)
        print(f"  {nome}: +{len(nv)} datas ({s.index.min()} a {s.index.max()})")
    return 0


def main() -> int:
    """Baixa o histórico antigo dos insumos do índice 80/20, confere com o que já existe e grava só o que falta. Com --testar, só confere."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--testar", action="store_true", help="só baixa e confere, sem gravar")
    ap.add_argument("--b3", action="store_true", help="só o cupom cambial e a pré da B3 de 2008 a 2014")
    a = ap.parse_args()
    if a.b3:
        return b3(a.testar)
    dados = baixar()

    erros, avisos, gravar = [], [], {}
    for nome, s in dados.items():
        fonte = c.SERIES[nome][0]
        antigo = c.ler(nome)
        salvo = antigo.set_index("data").valor.astype(float) if len(antigo) else pd.Series(dtype=float)
        s = s.dropna().sort_index()
        if s.index.duplicated().any():
            erros.append(f"{nome}: data repetida no download")
        # conferência com o que já está salvo, no começo de 2010
        if nome in ("etf_acwi_fechamento", "etf_agg_fechamento", "ptax_venda", "cdi_diario"):
            comum = s.index.intersection(salvo.index)
            comum = comum[comum < CONFERIR_ATE]
            if len(comum) == 0:
                erros.append(f"{nome}: sem datas em comum com o arquivo salvo para conferir")
            dif = [(d, float(salvo[d]), float(s[d])) for d in comum
                   if abs(float(salvo[d]) - float(s[d])) > 1e-4 * max(1.0, abs(float(salvo[d])))]
            if dif:
                erros.append(f"{nome}: {len(dif)} datas de jan/2010 não batem com o salvo, ex.: {dif[:3]}")
        novo = s[(s.index < ATE) & ~s.index.isin(salvo.index)]
        if nome in DIARIAS and len(novo) > 1:
            d = pd.to_datetime(novo.index)
            buraco = np.busday_count(d[:-1].values.astype("datetime64[D]"), d[1:].values.astype("datetime64[D]"))
            if buraco.max() > 7:
                i = int(buraco.argmax())
                erros.append(f"{nome}: buraco de {buraco.max()} dias úteis entre {novo.index[i]} e {novo.index[i + 1]}")
        if nome in c.SALTO_MAX and len(novo) > 1:
            r = novo.pct_change().dropna()
            for dt, v in r[r.abs() > c.SALTO_MAX[nome]].items():
                avisos.append(f"{nome}: variação de {v:+.2%} em {dt} (conferir)")
        gravar[nome] = (antigo, pd.DataFrame({"data": novo.index, "valor": novo.values, "fonte": fonte, "data_coleta": c.COLETA}))
        if len(novo):
            print(f"  {nome}: {len(novo)} datas de {novo.index[0]} a {novo.index[-1]}")
        else:
            print(f"  {nome}: nada novo antes de {ATE}")

    for x in avisos:
        print("  aviso:", x)
    if erros:
        msg = "Backfill não gravado.\n\n" + "\n".join(f"- {e}" for e in erros)
        print(msg)
        (c.RAIZ / "erro_coleta.txt").write_text(msg + "\n", encoding="utf-8")
        return 2
    if a.testar:
        print("Teste: nada gravado.")
        return 0
    for nome, (antigo, novo) in gravar.items():
        if len(novo):
            pd.concat([novo, antigo]).sort_values("data").to_csv(c.DADOS / f"{nome}.csv", index=False)
    print("Backfill gravado.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
