"""Teses da aba Posicionamento (config/posicionamento.json) com o valor de hoje de cada indicador."""
from __future__ import annotations

import json

from comum import FALHAS_DA_PAGINA, RAIZ, bloco
from resumo_painel import _tabdf


@bloco("página Posicionamento")
def posicionamento(macro: dict, fis: dict, i8020: dict) -> dict:
    """Teses com limites (config/posicionamento.json) com os valores automáticos de cada indicador."""
    cfg = json.loads((RAIZ / "config" / "posicionamento.json").read_text(encoding="utf-8"))
    auto = {}
    fd_ = _tabdf((fis or {}).get("diario", {}))
    def ultcol(df, c, col_data="data"):
        if c not in df or not df[c].notna().any():
            return None
        x = df.dropna(subset=[c])
        return x[col_data].iloc[-1], float(x[c].iloc[-1])
    pr = ultcol(_tabdf((fis or {}).get("premio_ntnb", {})), "premio_ntnb")
    if pr:
        auto["premio_fiscal_ntnb"] = pr
    for k, c in (("corr_di1_dolar", "corr_di1_dolar"), ("dolar_fundamentos", "cambio_residuo")):
        v = ultcol(fd_, c)
        if v:
            auto[k] = v
    if "premio_real" in fd_ and "premio_real_med5a" in fd_:
        x = fd_.dropna(subset=["premio_real", "premio_real_med5a"])
        if len(x):
            auto["premio_real_vs_media"] = (x.data.iloc[-1], float(x.premio_real.iloc[-1] - x.premio_real_med5a.iloc[-1]))
    fm = _tabdf((fis or {}).get("mensal", {}))
    if "dbgg" in fm:
        x = fm.dropna(subset=["dbgg"])
        if len(x) > 12:
            auto["divida_12m"] = (x.mes.iloc[-1], float(x.dbgg.iloc[-1] - x.dbgg.iloc[-13]))
    hg = (i8020 or {}).get("hedge") or {}
    if hg.get("d"):
        auto["custo_hedge"] = (hg["d"][-1], hg["custo"][-1])
    try:
        import indice_8020 as ix
        df = ix.calcular()
        ano = df.index[-1][:4]
        r = df[df.index > f"{int(ano) - 1}-12-31"].r_agg_hedge.dropna()
        cdi = ix.serie("cdi_diario")
        c = cdi[(cdi.index >= df.index[df.index <= f"{int(ano) - 1}-12-31"][-1]) & (cdi.index < df.index[-1])]
        auto["agg_hedge_vs_cdi_ano"] = (df.index[-1], float(((1 + r).prod() - 1) * 100 - ((1 + c / 100).prod() - 1) * 100))
    except Exception as e:  # noqa: BLE001
        FALHAS_DA_PAGINA.append(f"posicionamento (AGG com hedge): {e}")
    for t in cfg.get("teses", []):
        for i in t.get("indicadores", []):
            if i.get("auto"):
                v = auto.get(i["auto"])
                i["valor"], i["data"] = (round(v[1], 4), v[0]) if v else (None, None)
            elif i.get("manual"):
                i["valor"], i["data"], i["texto"] = i["manual"].get("valor"), cfg.get("atualizado_em"), i["manual"].get("texto")
    return cfg
