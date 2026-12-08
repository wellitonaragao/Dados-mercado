"""Gera docs/index.html, uma página autocontida com todas as bases embutidas.

Bases: DI1 e DAP (B3, com intradiário em grade de 5 minutos dos últimos N pregões),
NTN-B (ANBIMA), ETTJ de fechamento e das 12h (ANBIMA) e curvas de crédito (ANBIMA).

Uso:  python scripts/gerar_painel.py [N_PREGOES_INTRADIA]   (padrão: 60)
"""
from __future__ import annotations

import json
import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

import macro_painel

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
MODELO = RAIZ / "scripts" / "painel_modelo.html"
SAIDA = RAIZ / "docs" / "index.html"


def limpo(v):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    if isinstance(v, float):
        return round(v, 6)
    if hasattr(v, "item"):
        return limpo(v.item())
    return v


def tabela(caminho: Path, colunas: list[str], filtro=None) -> dict:
    if not caminho.exists():
        return {"colunas": colunas, "linhas": []}
    df = pd.read_csv(caminho, dtype={"data": str})
    if filtro is not None:
        df = filtro(df)
    return {"colunas": colunas, "linhas": [[limpo(v) for v in r] for r in df[colunas].itertuples(index=False)]}


def grade_5min(arquivo: Path) -> dict:
    b = pd.read_csv(arquivo)
    b["t"] = pd.to_datetime(b.hora, format="%H:%M")
    b["bloco"] = (b.t.dt.floor("5min") + pd.Timedelta(minutes=5)).dt.strftime("%H:%M")
    ult = b.sort_values("t").groupby(["contrato", "bloco"]).fechamento.last().unstack(0).sort_index().ffill()
    return {"t": list(ult.index),
            "c": {c: [None if pd.isna(v) else round(float(v), 3) for v in ult[c]] for c in ult.columns}}


def futuro(prod: str, n: int) -> dict:
    pasta = DADOS / prod
    cols = ["data", "contrato", "vencimento", "abertura", "minima", "maxima", "ultimo", "var_bps", "vwap",
            "negocios", "contratos"]
    t = tabela(pasta / "resumo_diario.csv", cols)
    datas = sorted({r[0] for r in t["linhas"]})
    grade = {}
    for d in datas[-n:]:
        arq = pasta / "barras_1min" / d[:4] / f"{d}.csv.gz"
        if arq.exists():
            grade[d] = grade_5min(arq)
    return {**t, "grade": grade}


COLS_IMA = ["data", "indice", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m", "duration_du",
            "yield", "carteira_mercado_mil", "pmr", "convexidade"]
COLS_IDA = ["data", "familia", "indice", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m",
            "duration_du", "peso", "valor_mercado_mi", "fonte"]


def ima_compacto(caminho: Path, cols: list[str] = COLS_IMA) -> dict:
    """Séries de índices: diário nos últimos 3 anos e semanal (último dia da semana) antes disso."""
    if not caminho.exists():
        return {"colunas": cols, "linhas": []}
    df = pd.read_csv(caminho, dtype={"data": str})
    dt = pd.to_datetime(df.data)
    corte = dt.max() - pd.DateOffset(years=3)
    antigo = df[dt < corte].copy()
    semana = pd.to_datetime(antigo.data).dt.to_period("W")
    ultimo_da_semana = antigo.groupby(semana).data.transform("max")
    df = pd.concat([antigo[antigo.data == ultimo_da_semana], df[dt >= corte]]).sort_values(["data", "indice"])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


def ntnb(A: Path) -> dict:
    """NTN-B: taxas ANBIMA (e histórico importado), com duration; diário nos últimos 3 anos e semanal antes."""
    cols = ["data", "vencimento", "tx_compra", "tx_venda", "tx_indicativa", "pu", "int_inf_d0", "int_sup_d0", "duration_anos"]
    df = pd.read_csv(A / "titulos_publicos.csv", dtype={"data": str})
    df = df[df.titulo == "NTN-B"].copy()
    if "duration_anos" not in df:
        df["duration_anos"] = None
    # duration das datas sem ela: a da carteira do IMA-B (dias úteis / 252)
    arqs = sorted((A / "ima_carteira").glob("*/*.csv.gz"))
    if arqs:
        c = pd.concat([pd.read_csv(a, dtype={"data": str}) for a in arqs])
        c = c[(c.indice == "IMA-B") & (c.titulo == "NTN-B")][["data", "vencimento", "duration_du"]]
        df = df.merge(c, on=["data", "vencimento"], how="left")
        df["duration_anos"] = df.duration_anos.fillna(df.duration_du / 252)
    dt = pd.to_datetime(df.data)
    corte = dt.max() - pd.DateOffset(years=3)
    antigo = df[dt < corte]
    ultimo = antigo.groupby(pd.to_datetime(antigo.data).dt.to_period("W")).data.transform("max")
    df = pd.concat([antigo[antigo.data == ultimo], df[dt >= corte]]).sort_values(["data", "vencimento"])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


def carteiras_ima(pasta: Path, n: int = 5) -> dict:
    cols = ["data", "indice", "titulo", "vencimento", "taxa_indicativa", "pu", "quantidade_mil", "carteira_mercado_mil",
            "peso", "prazo_du", "duration_du"]
    arqs = sorted(pasta.glob("*/*.csv.gz"))[-n:]
    if not arqs:
        return {"colunas": cols, "linhas": []}
    df = pd.concat([pd.read_csv(a, dtype={"data": str}) for a in arqs])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


FALHAS: list[str] = []


def macro_seguro() -> dict:
    """A aba Macro não pode derrubar as outras: se o bloco falhar, a página sai sem ela e a execução fica marcada como erro."""
    try:
        return macro_painel.montar()
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"aba Macro: {e}")
        return {}


def fiscal_seguro(macro: dict) -> dict:
    """A página Fiscal também não derruba as outras."""
    try:
        import fiscal_painel
        return fiscal_painel.montar(macro)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"página Fiscal: {e}")
        return {}


def main(n: int) -> None:
    A = DADOS / "anbima"
    dados = {
        "gerado": datetime.now(timezone(timedelta(hours=-3))).strftime("%d/%m/%Y %H:%M"),
        "di1": futuro("di1", n),
        "dap": futuro("dap", n),
        "ntnb": ntnb(A),
        "ettj": tabela(A / "ettj.csv", ["data", "dias_uteis", "real", "nominal", "implicita"]),
        "ettj12": tabela(A / "ettj_12h.csv", ["data", "curva", "dias_uteis", "fechamento_anterior", "taxa_12h"]),
        "credito": tabela(A / "curvas_credito.csv", ["data", "prazo_anos", "aaa", "aa", "a"]),
        "ima": ima_compacto(A / "ima_resumo.csv"),
        "ima_carteira": carteiras_ima(A / "ima_carteira"),
        "ida": ima_compacto(A / "ida_resumo.csv", COLS_IDA),
        "ida_rating": tabela(A / "ida_rating.csv", ["data", "indice", "rating", "participacao", "valor_mercado_mi", "num_ativos"]),
        "macro": macro_seguro(),
    }
    modelo = MODELO.read_text(encoding="utf-8")
    html = modelo.replace("/*__DADOS__*/null", json.dumps(dados, separators=(",", ":"), ensure_ascii=False))
    SAIDA.parent.mkdir(exist_ok=True)
    SAIDA.write_text(html, encoding="utf-8")
    print(f"Página gerada: {SAIDA.relative_to(RAIZ)} ({SAIDA.stat().st_size / 1e6:.1f} MB)")

    # Página Fiscal: mesmo modelo, só com os dados fiscais (as outras bases vão vazias)
    vazio = {"colunas": [], "linhas": [], "grade": []}
    df = {"gerado": dados["gerado"], "pagina": "fiscal", "fiscal": fiscal_seguro(dados["macro"]),
          **{k: vazio for k in ("di1", "dap", "ntnb", "ettj", "ettj12", "credito", "ima", "ima_carteira", "ida", "ida_rating")}, "macro": {}}
    saida_f = SAIDA.parent / "fiscal.html"
    saida_f.write_text(modelo.replace("/*__DADOS__*/null", json.dumps(df, separators=(",", ":"), ensure_ascii=False)), encoding="utf-8")
    print(f"Página gerada: {saida_f.relative_to(RAIZ)} ({saida_f.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 60)
    if FALHAS:
        print("Falhas:", "; ".join(FALHAS))
        sys.exit(1)
