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
    vazio = {"colunas": [], "linhas": [], "grade": []}
    bases = ("di1", "dap", "ntnb", "ettj", "ettj12", "credito", "ima", "ima_carteira", "ida", "ida_rating")
    macro = dados["macro"] or {}
    tira = lambda *ks: {k: v for k, v in macro.items() if k not in ks}
    so_brasil = ("selic_anos", "copom_prob", "selic_caminho", "focus_mensal", "implicita_quadro", "surpresas", "focus_reunioes",
                 "taylor", "meta_atuarial", "leiloes_ntnb", "juro_real", "implicita_di", "curva_di", "infl_anos", "infl_12m", "copom")
    paginas = {
        "index": {**{k: dados[k] for k in bases}, "macro": {}},                       # juros e títulos
        "brasil": {"macro": tira("global")},
        "atividade": {"macro": tira("global", *so_brasil)},
        "exterior": {"macro": {**tira(*[k for k in so_brasil if k != "curva_di"]), "indice8020": indice8020(macro)}},
        "fiscal": {"macro": {"leiloes_ntnb": macro.get("leiloes_ntnb", vazio)}, "fiscal": fiscal_seguro(macro)},
    }
    SAIDA.parent.mkdir(exist_ok=True)
    for nome, conteudo in paginas.items():
        d = {"gerado": dados["gerado"], "pagina": "juros" if nome == "index" else nome, **{k: vazio for k in bases}, **conteudo}
        saida = SAIDA.parent / f"{nome}.html"
        saida.write_text(modelo.replace("/*__DADOS__*/null", json.dumps(d, separators=(",", ":"), ensure_ascii=False)), encoding="utf-8")
        print(f"Página gerada: {saida.relative_to(RAIZ)} ({saida.stat().st_size / 1e6:.1f} MB)")


def indice8020(macro: dict) -> dict:
    """Índice entidade 80/20 (data/indice_8020_a.csv) para a página Exterior: série, estatísticas e retorno por ano contra o CDI."""
    import numpy as np
    import pandas as pd
    c = RAIZ / "data" / "indice_8020_a.csv"
    if not c.exists():
        return {}
    try:
        s = pd.read_csv(c, dtype={"data": str}).set_index("data").valor.astype(float).sort_index()
        cdi = (macro.get("global") or {}).get("cdi") or {}
        cd = pd.Series(cdi.get("v", []), index=cdi.get("d", []), dtype=float).sort_index()
        r = s.pct_change().dropna()
        anos = (pd.Timestamp(s.index[-1]) - pd.Timestamp(s.index[0])).days / 365.25
        cagr = (s.iloc[-1] / s.iloc[0]) ** (1 / anos) - 1
        dd = s / s.cummax() - 1
        st = {"retorno_aa": cagr * 100, "vol_aa": r.std() * np.sqrt(252) * 100, "max_dd": dd.min() * 100}
        fim_dd = dd.idxmin()
        fim = s.groupby(pd.to_datetime(s.index).year).last()
        fim_c = cd.groupby(pd.to_datetime(cd.index).year).last() if len(cd) else pd.Series(dtype=float)
        anos_l = []
        prev, prev_c = s.iloc[0], (cd[cd.index <= s.index[0]].iloc[-1] if len(cd[cd.index <= s.index[0]]) else None)
        for a, v in fim.items():
            vc = fim_c.get(a)
            anos_l.append([int(a), (v / prev - 1) * 100, (vc / prev_c - 1) * 100 if vc is not None and prev_c else None])
            prev, prev_c = v, vc
        dt = pd.to_datetime(pd.Series(s.index))
        manter = ((dt >= dt.max() - pd.DateOffset(years=3)) | (pd.Series(s.index) == pd.Series(s.index).groupby(dt.dt.to_period("W")).transform("max"))).values
        s2 = s[manter]
        st = {k: round(float(v), 4) for k, v in st.items()}
        st.update({"max_dd_de": s[:fim_dd].idxmax(), "max_dd_ate": fim_dd})
        return {"d": list(s2.index), "v": [round(float(x), 4) for x in s2.values], "inicio": s.index[0], "stats": st,
                "anos": [[a, round(x, 4), (round(y, 4) if y is not None else None)] for a, x, y in anos_l]}
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"índice 80/20: {e}")
        return {}


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 60)
    if FALHAS:
        print("Falhas:", "; ".join(FALHAS))
        sys.exit(1)
