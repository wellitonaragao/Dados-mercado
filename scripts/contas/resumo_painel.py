"""Página principal (Resumo): texto do dia, números-chave por região e leituras recentes."""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import pandas as pd

from comum import DADOS, RAIZ, bloco
from noticias import fora_do_tema


def _ult(serie: dict | None, desloc_dias: int | None = None):
    """Último ponto de uma série {d, v} (ou o ponto até desloc_dias antes do último)."""
    if not serie or not serie.get("d"):
        return None
    pares = [(d, v) for d, v in zip(serie["d"], serie["v"]) if v is not None]
    if not pares:
        return None
    if desloc_dias is None:
        return pares[-1]
    alvo = (pd.Timestamp(pares[-1][0]) - pd.Timedelta(days=desloc_dias)).strftime("%Y-%m-%d")
    antes = [p for p in pares if p[0] <= alvo]
    return antes[-1] if antes else None


def _tabdf(t: dict) -> pd.DataFrame:
    return pd.DataFrame(t.get("linhas", []), columns=t.get("colunas", [])) if t else pd.DataFrame()


def _br(txt: str) -> str:
    """Número formatado em inglês (1,234.5) para o padrão brasileiro (1.234,5)."""
    return txt.replace(",", "\0").replace(".", ",").replace("\0", ".")


def _ultimo_csv(p: Path, col: str = "valor") -> tuple | None:
    """Último (data, valor) de um CSV com coluna data."""
    d = pd.read_csv(p, dtype={"data": str}).dropna(subset=[col]) if p.exists() else pd.DataFrame()
    return (d.data.iloc[-1], float(d[col].iloc[-1])) if len(d) else None


def _num(rot: str, ult, fmt: str, var: str = "", fonte: str = "") -> dict | None:
    if not ult:
        return None
    return {"rot": rot, "val": _br(fmt.format(ult[1])), "data": ult[0], "var": var, "fonte": fonte}


@bloco("página Cenário")
def cenario(macro: dict, fis: dict) -> dict:
    """Página principal: resumo escrito (config/cenario.json), números-chave por região e leituras recentes."""
    cfg_c = RAIZ / "config" / "cenario.json"
    resumo = json.loads(cfg_c.read_text(encoding="utf-8")) if cfg_c.exists() else {}
    import resumo_diario
    fixos = json.loads((RAIZ / "config" / "eventos_fixos.json").read_text(encoding="utf-8"))
    resumo = resumo_diario.com_eventos_fixos(resumo_diario.segura(resumo), fixos)
    resumo = {k: v for k, v in resumo.items() if not k.startswith("_")}  # instruções de escrita não vão para a página
    for k in ("implicacoes", "mostrar_implicacoes"):  # o site é só de análise econômica (pedido de 24/12/2026)
        resumo.pop(k, None)
    sg, ex, gl = macro.get("sgs", {}), macro.get("externo", {}), macro.get("global", {}) or {}
    def var12(serie, rot="em 12 meses", pct=False):
        a, b = _ult(serie), _ult(serie, 365)
        if not a or not b or b[1] in (0, None):
            return ""
        return f"{_br(f'{(a[1] / b[1] - 1) * 100:+.1f}')}% {rot}" if pct else f"{_br(f'{a[1] - b[1]:+.2f}')} p.p. {rot}"
    def ativo(t):
        a = (gl.get("ativos") or {}).get(t)
        return {"d": a["d"], "v": a["loc"]} if a else None
    jb = gl.get("juros_bc") or {}
    def fmi(pais, ind, ano):
        f = gl.get("fmi") or {}
        for i, p, a, v, *_ in f.get("linhas", []):
            if i == ind and p == pais and a == ano:
                return v
        return None
    ano = datetime.now().year
    fis_d = _tabdf((fis or {}).get("diario", {}))
    term = macro.get("termometros", {})
    def sinais(k):
        t = term.get(k) or {}
        return sum(1 for i in t.get("itens", []) if i["alerta"]), t.get("n_sinais", 0)
    nums = {
        "brasil": [
            _num("Selic", _ult(sg.get("432")), "{:.2f}%", var12(sg.get("432")), "BCB"),
            _num("IPCA em 12 meses", _ult(sg.get("13522")), "{:.2f}%", var12(sg.get("13522")), "IBGE"),
            _num("Dólar (PTAX)", _ult(sg.get("1")), "R$ {:.2f}", var12(sg.get("1"), pct=True), "BCB"),
            _num("Juro real NTN-B 10 anos", (fis_d.data.iloc[-1], float(fis_d.real10.dropna().iloc[-1])) if len(fis_d) and fis_d.real10.notna().any() else None, "{:.2f}%",
                 var12({"d": fis_d.data.tolist(), "v": fis_d.real10.astype(object).where(fis_d.real10.notna(), None).tolist()}) if len(fis_d) else "", "ANBIMA"),
            _num("Dívida bruta", _ult(sg.get("13762")), "{:.1f}% do PIB", var12(sg.get("13762")), "BCB"),
            {"rot": "Sinais de recessão", "val": "{} de {}".format(*sinais("brasil")), "data": "", "var": "termômetro da página Atividade", "fonte": ""} if term.get("brasil") else None,
        ],
        "eua": [
            _num("Fed Funds (teto da meta)", _ult(ex.get("DFEDTARU")), "{:.2f}%", var12(ex.get("DFEDTARU")), "Fed"),
            _num("Núcleo do PCE em 12 meses", _ult((macro.get("extras") or {}).get("us_PCEPILFE_12m")), "{:.2f}%", "", "BEA"),
            _num("Treasury 10 anos", _ult(ex.get("DGS10")), "{:.2f}%", var12(ex.get("DGS10")), "Tesouro dos EUA"),
            _num("Desemprego", _ult(ex.get("UNRATE")), "{:.1f}%", var12(ex.get("UNRATE")), "BLS"),
            _num("Dólar global (índice do Fed)", _ult(ex.get("DTWEXBGS")), "{:.1f}", var12(ex.get("DTWEXBGS"), pct=True), "Fed"),
            {"rot": "Sinais de recessão", "val": "{} de {}".format(*sinais("eua")), "data": "", "var": "termômetro da página Exterior", "fonte": ""} if term.get("eua") else None,
        ],
        "china": [
            _num("Juro básico (PBoC)", _ult(jb.get("CN")), "{:.2f}%", var12(jb.get("CN")), "BIS"),
            {"rot": f"PIB {ano} (FMI)", "val": _br(f"{fmi('CHN', 'NGDP_RPCH', ano):.1f}%"), "data": "", "var": "projeção do World Economic Outlook", "fonte": "FMI"} if fmi("CHN", "NGDP_RPCH", ano) is not None else None,
            {"rot": f"Inflação {ano} (FMI)", "val": _br(f"{fmi('CHN', 'PCPIEPCH', ano):.1f}%"), "data": "", "var": "fim do ano, projeção", "fonte": "FMI"} if fmi("CHN", "PCPIEPCH", ano) is not None else None,
            _num("Bolsa de Xangai", _ult(ativo("000001.SS")), "{:,.0f}", var12(ativo("000001.SS"), pct=True), "Yahoo"),
            _num("Minério de ferro", _ult(ex.get("PIORECRUSDM")), "US$ {:.0f}/t", var12(ex.get("PIORECRUSDM"), pct=True), "FMI via FRED"),
        ],
        "mundo": [
            _num("Juro do BCE (depósito)", _ult((gl.get("euro") or {}).get("dfr")), "{:.2f}%", var12((gl.get("euro") or {}).get("dfr")), "BCE"),
            _num("Inflação da Zona do Euro", _ult((gl.get("euro") or {}).get("hicp")), "{:.1f}%", "", "Eurostat"),
            # o preço é o do ETF; a variação usa a série com dividendos, a mesma dos gráficos e do índice 80/20
            _num("Bolsas globais (ETF ACWI, US$)", _ultimo_csv(RAIZ / "dados" / "macro" / "mercados_globais.csv", "ACWI"), "{:.2f}", var12(ativo("ACWI"), "em 12 meses, com dividendos", pct=True), "Yahoo"),
            # Brent do dia = futuro mais próximo da ICE (o mesmo que os gráficos de mercado mostram). O Brent à vista
            # (Dated Brent, EIA via FRED) sai uma vez por semana, com atraso, e em crise fica bem acima do futuro.
            _num("Petróleo Brent (futuro)", _ult(ativo("BZ=F")), "US$ {:.1f}", var12(ativo("BZ=F"), pct=True), "ICE via Yahoo"),
            _num("Brent à vista (semanal)", _ult(ex.get("DCOILBRENTEU")), "US$ {:.1f}", "Dated Brent, sai com atraso", "EIA via FRED"),
            _num("VIX", _ult(ex.get("VIXCLS")), "{:.1f}", "", "Cboe"),
            {"rot": f"PIB mundial {ano} (FMI)", "val": _br(f"{fmi('WEOWORLD', 'NGDP_RPCH', ano):.1f}%"), "data": "", "var": "projeção", "fonte": "FMI"} if fmi("WEOWORLD", "NGDP_RPCH", ano) is not None else None,
        ],
    }
    nums = {k: [x for x in v if x] for k, v in nums.items()}
    lt = DADOS / "cenario" / "leituras.csv"
    leit = []
    if lt.exists():
        l = pd.read_csv(lt, dtype=str).fillna("")
        l = l[l.data >= (pd.Timestamp.now() - pd.Timedelta(days=30)).strftime("%Y-%m-%d")].sort_values("data", ascending=False)
        l = l[~fora_do_tema(l.titulo)]
        leit = l[["data", "fonte", "foco", "titulo", "link"]].head(120).values.tolist()
    return {"resumo": resumo, "numeros": nums, "leituras": leit}
