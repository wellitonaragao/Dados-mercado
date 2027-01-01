"""Coleta, pelo OpenBB e sem chave, dados dos Feds regionais e os swaps em reais negociados fora do Brasil.

Cada fonte é independente: se uma falhar, as outras seguem. Tudo entra por acréscimo: o que já está guardado não sai.
  dados/macro/swaps_brl.csv        swaps de juros em reais (pré contra CDI) por prazo: taxa, negócios e volume (repositório de negócios da DTCC, regras da CFTC)
  dados/macro/eua_feds.csv         codigo, data, valor: inflação do mês em curso (Cleveland), expectativas das famílias e posição dos dealers (Nova York),
                                   juro efetivo com os efeitos da comunicação e do balanço e tom do noticiário (São Francisco) e índice semanal de atividade (Dallas)
  dados/macro/pesquisa_mercado_fed.csv  pesquisa do Fed de Nova York com o mercado, feita antes de cada reunião do Fed
Uso: python scripts/coleta/openbb_eua.py [historico]   (historico: tenta os últimos 360 dias de swaps, tudo o que o repositório guarda)
"""
from __future__ import annotations

import sys
from datetime import timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import pandas as pd  # noqa: E402

from comum import DADOS, gravar_csv, hoje_brasilia  # noqa: E402

M = DADOS / "macro"
DIAS_SWAPS = 7  # por rodada: cobre fim de semana, feriado e um dia que tenha falhado
NOWCAST = {"CPI Inflation": "CPI", "Core CPI Inflation": "NUCLEO_CPI", "PCE Inflation": "PCE", "Core PCE Inflation": "NUCLEO_PCE"}
FAMILIAS = {"Median one-year ahead expected inflation rate": "FAMILIAS_1A", "Median three-year ahead expected inflation rate": "FAMILIAS_3A",
            "Median five-year ahead expected inflation rate": "FAMILIAS_5A"}
# posição líquida dos dealers em Treasuries, por prazo (US$ milhões)
DEALERS = {
    "DEALERS_BILLS": ["bills"],
    "DEALERS_ATE_3": ["coupons_lte_2_years", "coupons_gt_2_years_lt_3_years"],
    "DEALERS_3_7": ["coupons_gt_3_years_lt_6_years", "coupons_gt_6_years_lt_7_years"],
    "DEALERS_7_11": ["coupons_gt_7_years_lt_11_years"],
    "DEALERS_ACIMA_11": ["coupons_gt_11_years_lt_21_years", "coupons_gt_21_years"],
    "DEALERS_TIPS_FRN": ["tips_lt_2_years", "tips_gt_2_years_lt_6_years", "tips_gt_6_years_lt_11_years", "tips_gt_11_years", "floating_rate_notes"],
}
# perguntas da pesquisa do Fed de Nova York que o site mostra: marca da pergunta -> medida
PERGUNTAS = {"fftr_pathofmodes": "juro", "mkt_tsy_yield_10yr_nom_pathofmodes": "treasury10", "usrecession_prob_6months": "recessao_6m",
             "headlinecpi_modalpe_5y": "cpi_5a", "headlinecpi_modalpe_5y5y": "cpi_5a5a", "fftr_modalpe_longerrun": "juro_longo"}


def _obb():
    import openpyxl  # noqa: F401  (antes do OpenBB: ele lê planilhas e importa pela metade se vier primeiro)
    from openbb import obb  # importa só quando precisa (o primeiro import monta as extensões)
    return obb


def _tabela(resposta) -> pd.DataFrame:
    t = resposta.to_df().reset_index()
    t["data"] = pd.to_datetime(t["date"]).dt.strftime("%Y-%m-%d")
    return t


def ler_swaps(t: pd.DataFrame) -> pd.DataFrame:
    """Uma linha por prazo do dia em que houve negócio; taxa em % a.a., volume na moeda do contrato (R$)."""
    return pd.DataFrame({"data": pd.to_datetime(t["as_of_date"]).dt.strftime("%Y-%m-%d"), "prazo": t["tenor"], "dias": t["tenor_days"].astype(int),
                         "taxa": t["rate"].astype(float).round(4), "minima": t["min_rate"].astype(float).round(4), "maxima": t["max_rate"].astype(float).round(4),
                         "negocios": t["num_trades"].astype(int), "volume": t["total_notional"].astype(float).round(0)})


def swaps(dias: int = DIAS_SWAPS) -> None:
    """Swaps em reais de cada um dos últimos `dias`. Dia sem negócio (fim de semana, feriado) não gera linha."""
    obb, partes, erros = _obb(), [], []
    for k in range(dias):
        d = hoje_brasilia() - timedelta(days=k)
        if d.weekday() > 4:
            continue
        try:
            partes.append(ler_swaps(obb.cftc.ois_curve(currency="BRL", source="slice", date=str(d)).to_df().reset_index()))
        except Exception as e:  # noqa: BLE001 - dia sem negócio também chega como erro; só falha se nenhum dia responder
            erros.append(f"{d}: {str(e).strip()[:120]}")
    if not partes:
        raise RuntimeError(f"swaps em reais: nenhum dia respondeu ({'; '.join(erros[:3])})")
    novo = pd.concat(partes).drop_duplicates(["data", "prazo"])
    gravar_csv(M / "swaps_brl.csv", novo, ["data", "prazo"], ["data", "dias"])
    print(f"  swaps em reais: {novo.data.nunique()} dias, até {novo.data.max()}")


def _serie(codigo: str, datas: pd.Series, valores: pd.Series) -> pd.DataFrame:
    return pd.DataFrame({"codigo": codigo, "data": datas, "valor": pd.to_numeric(valores, errors="coerce").round(5)}).dropna()


def ler_nowcast(t: pd.DataFrame, sufixo: str) -> list[pd.DataFrame]:
    """Estimativa (NOWCAST_*) e número que saiu (SAIU_*) de cada medida. `sufixo`: 12M ou MES."""
    return [_serie(f"{p}_{cod}_{sufixo}", t["data"], t[pre + nome]) for nome, cod in NOWCAST.items() for p, pre in (("NOWCAST", ""), ("SAIU", "Actual "))]


def ler_dealers(t: pd.DataFrame) -> list[pd.DataFrame]:
    """Soma as faixas de prazo; semana em que falta uma das parcelas fica de fora (soma pela metade enganaria)."""
    return [_serie(cod, t["data"], t[cols].astype(float).sum(axis=1, skipna=False)) for cod, cols in DEALERS.items()]


def _posicao_dos_dealers(obb):
    """Com a extensão openbb-economy instalada (é o caso da coleta diária), o OpenBB tira este comando da área do Fed de Nova York e o põe em economy."""
    economia = getattr(obb, "economy", None)
    if hasattr(economia, "primary_dealer_positioning"):
        return economia.primary_dealer_positioning(provider="federal_reserve")
    return obb.federal_reserve.ny.primary_dealer_positioning()


def feds() -> None:
    """Séries dos Feds regionais em eua_feds.csv. Fonte com erro não impede as outras; no fim, avisa qual falhou."""
    obb = _obb()
    f = obb.federal_reserve
    fontes = {
        "inflação do mês em curso (Cleveland)": lambda: ler_nowcast(_tabela(f.cleveland.inflation_nowcast(frequency="year")), "12M")
        + ler_nowcast(_tabela(f.cleveland.inflation_nowcast(frequency="month")), "MES"),
        "expectativas das famílias (Nova York)": lambda: [_serie(c, t["data"], t[n]) for t in [_tabela(f.ny.consumer_expectations())] for n, c in FAMILIAS.items()],
        "posição dos dealers (Nova York)": lambda: ler_dealers(_tabela(_posicao_dos_dealers(obb))),
        "juro com comunicação e balanço (São Francisco)": lambda: [_serie("PROXY_FUNDS", t["data"].str[:7] + "-01", t["proxy_funds_rate"]) for t in [_tabela(f.sf.proxy_funds_rate())]],
        "tom do noticiário (São Francisco)": lambda: [_serie("NOTICIAS", t["data"], t["news_sentiment"]) for t in [_tabela(f.sf.news_sentiment())]],
        "índice semanal de atividade (Dallas)": lambda: [_serie("WEI", t["data"], t["wei"]) for t in [_tabela(f.dallas.weekly_economic_index())]],
    }
    erros = []
    for nome, ler in fontes.items():
        try:
            novo = pd.concat(ler())
            if len(novo) < 100:
                raise ValueError(f"só {len(novo)} linhas")
            gravar_csv(M / "eua_feds.csv", novo, ["codigo", "data"], ["codigo", "data"])
            print(f"  {nome}: {len(novo)} linhas, até {novo.data.max()}")
        except Exception as e:  # noqa: BLE001
            erros.append(f"{nome}: {str(e).strip()[:150]}")
    if erros:
        raise RuntimeError("; ".join(erros))


def ler_pesquisa(t: pd.DataFrame) -> pd.DataFrame:
    """Mediana e quartis de cada pergunta, em %, no conjunto dos dois painéis (dealers e demais participantes do mercado)."""
    t = t[t["question_tag"].isin(PERGUNTAS) & t["aggregation"].isin(["pctl25", "pctl50", "pctl75"]) & (t["panel_type"] == "Combined")]
    t = t.assign(data=pd.to_datetime(t["date"]).dt.strftime("%Y-%m-%d"), medida=t["question_tag"].map(PERGUNTAS), valor=t["aggregation_value"].astype(float) * 100)
    t["horizonte"] = pd.to_datetime(t["horizon_date"]).dt.strftime("%Y-%m-%d").fillna("longo prazo")
    r = t.pivot_table(index=["data", "medida", "horizonte"], columns="aggregation", values="valor", aggfunc="first").reset_index()
    r = r.rename(columns={"pctl25": "p25", "pctl50": "mediana", "pctl75": "p75"}).round(3)
    return r.dropna(subset=["mediana"])[["data", "medida", "horizonte", "p25", "mediana", "p75"]]


def pesquisa() -> None:
    novo = ler_pesquisa(_obb().federal_reserve.ny.market_expectations().to_df().reset_index())
    if len(novo) < 300:
        raise ValueError(f"pesquisa do Fed de Nova York: só {len(novo)} linhas")
    gravar_csv(M / "pesquisa_mercado_fed.csv", novo, ["data", "medida", "horizonte"], ["data", "medida", "horizonte"])
    print(f"  pesquisa com o mercado (Fed de Nova York): {novo.data.nunique()} pesquisas, até {novo.data.max()}")


def atualizar(historico: bool = False) -> None:
    erros = []
    for nome, f in (("swaps", lambda: swaps(360 if historico else DIAS_SWAPS)), ("Feds", feds), ("pesquisa", pesquisa)):
        try:
            f()
        except Exception as e:  # noqa: BLE001
            erros.append(f"{nome}: {e}")
    if erros:
        raise RuntimeError(" | ".join(erros))


if __name__ == "__main__":
    atualizar(historico=len(sys.argv) > 1 and sys.argv[1] == "historico")
