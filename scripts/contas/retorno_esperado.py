"""Retorno esperado por classe para os próximos 5 anos, montado só com dados que a página já coleta.

Fontes (última data de cada arquivo):
    Focus (BCB)          Selic e câmbio no fim de cada ano, IPCA do ano          dados/macro/focus_anuais.csv
    ETTJ (ANBIMA)        taxas a termo pré e real de cada ano (curva de Svensson) dados/anbima/ettj_parametros.csv
    IMA (ANBIMA)         taxa interna (redemption yield) de IRF-M, IMA-B 5 e 5+   dados/anbima/ima_resumo.csv
    Curvas de crédito    spread AAA e AA sobre a curva soberana no prazo médio do IDA-DI      dados/anbima/curvas_credito.csv
    P/L próprio          lucro/preço do Ibovespa (carteira teórica + CVM)         dados/b3/pl_ibovespa.csv
    FRED                 Treasuries e Fed Funds efetiva                           dados/macro/externo_fred.csv

Duas hipóteses para as taxas dos títulos (a página deixa escolher):
    carrego   cada índice rende, todo ano, a taxa que paga hoje (a curva fica parada)
    a termo   a curva anda como as taxas a termo de hoje preveem; nesse caso todo título do mesmo indexador
              rende, no ano, a taxa a termo daquele ano, qualquer que seja o prazo
CDI, crédito e ações não dependem da hipótese. Nada aqui é premissa manual: tudo vem dos arquivos acima.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import math
from datetime import date

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "dados"
import macro_painel as mp  # noqa: E402

N_ANOS = 5
SPREAD_SELIC_CDI = 0.10  # CDI ≈ Selic − 0,10 p.p.


def _r(x, n=2):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), n)


def _focus() -> tuple[str, dict]:
    f = pd.read_csv(DADOS / "macro" / "focus_anuais.csv", dtype={"data": str})
    f = f[f.indicador.isin(["Selic", "IPCA", "Câmbio"])].dropna(subset=["mediana"])
    d = f.data.max()
    u = f[f.data == d]
    return d, {(i, int(a)): float(v) for i, a, v in zip(u.indicador, u.ano, u.mediana)}


def _fim_de_ano(codigo: int, ano: int) -> float | None:
    """Último valor até 31/12 do ano de uma série do BCB já coletada (432 = Selic meta, 1 = PTAX)."""
    s = pd.read_csv(DADOS / "macro" / "bcb_sgs.csv", usecols=["codigo", "data", "valor"], dtype={"data": str})
    s = s[(s.codigo == codigo) & (s.data <= f"{ano}-12-31")].dropna(subset=["valor"]).sort_values("data")
    return float(s.valor.iloc[-1]) if len(s) else None


def _a_termo(anos: list[int]) -> tuple[str, dict]:
    """Taxa a termo pré e real de cada ano civil pela curva de Svensson da ANBIMA (mesma conta da página Juros)."""
    par = pd.read_csv(DADOS / "anbima" / "ettj_parametros.csv", dtype={"data": str})
    d = par.data.max()
    pp = par[par.data == d]
    rp, ri = pp[pp.curva == "pre"].iloc[0], pp[pp.curva == "ipca"].iloc[0]
    out = {}
    for ano in anos:
        a, b = mp.du(d, mp.primeiro_du(ano)), mp.du(d, mp.primeiro_du(ano + 1))
        alvo = np.array([max(a, 1), b], float)
        ln = np.log(1 + mp.svensson(rp, alvo) / 100) * alvo / 252
        lr = np.log(1 + mp.svensson(ri, alvo) / 100) * alvo / 252
        out[ano] = (math.exp((ln[1] - ln[0]) * 252 / (alvo[1] - alvo[0])) * 100 - 100,
                    math.exp((lr[1] - lr[0]) * 252 / (alvo[1] - alvo[0])) * 100 - 100)
    return d, out


def _ima() -> tuple[str, dict]:
    m = pd.read_csv(DADOS / "anbima" / "ima_resumo.csv", dtype={"data": str}).dropna(subset=["redemption_yield"])
    d = m.data.max()
    u = m[m.data == d].set_index("indice")
    return d, {k: (float(u.loc[k, "redemption_yield"]), float(u.loc[k, "duration_du"])) for k in ["IRF-M", "IMA-B 5", "IMA-B 5+"] if k in u.index}


def _credito() -> tuple[str, float, dict]:
    """Spread AAA e AA no prazo médio (duration) do IDA-DI, por interpolação linear da curva da ANBIMA."""
    c = pd.read_csv(DADOS / "anbima" / "curvas_credito.csv", dtype={"data": str})
    d = c.data.max()
    u = c[c.data == d].sort_values("prazo_anos")
    ida = pd.read_csv(DADOS / "anbima" / "ida_resumo.csv", dtype={"data": str})
    ida = ida[ida.indice == "IDA - DI"].dropna(subset=["duration_du"]).sort_values("data")
    prazo = float(ida.duration_du.iloc[-1]) / 252 if len(ida) else 2.5
    return d, prazo, {k: float(np.interp(prazo, u.prazo_anos, u[k])) for k in ["aaa", "aa"]}


def _bolsa() -> dict | None:
    arq = DADOS / "b3" / "pl_ibovespa.csv"
    if not arq.exists():
        return None
    p = pd.read_csv(arq, dtype={"data": str}).dropna(subset=["lucro_preco"])
    if p.empty:
        return None
    x = p.iloc[-1]
    return {"data": x.data, "ey": float(x.lucro_preco), "pl": float(x.pl), "dy": float(x.dy),
            "pl_sem_commodities": float(x.pl_sem_commodities) if pd.notna(x.pl_sem_commodities) else None}


def _eua(anos: list[int], hoje: str) -> dict | None:
    """Treasury 5 anos (carrego), Fed Funds efetiva e taxa a termo de 1 ano dos Treasuries para cada ano civil."""
    e = pd.read_csv(DADOS / "macro" / "externo_fred.csv", dtype={"data": str})
    ult = lambda s: e[e.serie == s].dropna(subset=["valor"]).sort_values("data").iloc[-1] if (e.serie == s).any() else None  # noqa: E731
    vert = {0.25: "Treasury 3 meses (% a.a.)", 1: "Treasury 1 ano (% a.a.)", 2: "Treasury 2 anos (% a.a.)", 5: "Treasury 5 anos (% a.a.)",
            7: "Treasury 7 anos (% a.a.)", 10: "Treasury 10 anos (% a.a.)"}
    pts = {k: ult(v) for k, v in vert.items()}
    ff = ult("Fed Funds efetiva (% a.a.)")
    if any(v is None for v in pts.values()) or ff is None:
        return None
    mats = np.array(sorted(pts)); ys = np.array([float(pts[k].valor) for k in mats])
    # aproximação: taxa par ≈ taxa zero; acumulado contínuo para tirar a taxa a termo entre dois prazos
    acum = lambda t: t * math.log(1 + float(np.interp(t, mats, ys)) / 100)  # noqa: E731
    h = date.fromisoformat(hoje)
    fwd = {}
    for ano in anos:
        t0 = max((date(ano, 1, 1) - h).days / 365.25, 0.0); t1 = (date(ano + 1, 1, 1) - h).days / 365.25
        fwd[ano] = math.exp((acum(t1) - acum(t0)) / (t1 - t0)) * 100 - 100
    return {"data": pts[5].data, "ust5": float(pts[5].valor), "ff": float(ff.valor), "data_ff": ff.data, "fwd": fwd}


def custo_hedge() -> dict | None:
    """Custo extra do hedge na B3: cupom cambial limpo de 30 dias menos SOFR (p.p. ao ano), média desde abr/2018 e hoje."""
    try:
        c, s = (pd.read_csv(RAIZ / "data" / a, dtype={"data": str}).drop_duplicates("data", keep="last").set_index("data").valor for a in ("cupom_limpo_30d.csv", "sofr.csv"))
    except FileNotFoundError:
        return None
    x = (c - s.reindex(c.index)).dropna()
    return {"media": round(float(x.mean()), 2), "hoje": round(float(x.iloc[-1]), 2), "data": x.index[-1], "desde": x.index[0]} if len(x) > 250 else None


def _media_geo(v: list) -> float | None:
    v = [x for x in v if x is not None]
    return (np.prod([1 + x / 100 for x in v]) ** (1 / len(v)) - 1) * 100 if v else None


def montar() -> dict:
    """Retorno esperado por classe nos próximos 5 anos, em % ao ano: pela taxa de hoje (carrego) e pela curva a termo, com o Focus. O método de
    cada classe vai junto na tabela."""
    hoje_focus, F = _focus()
    a0 = int(hoje_focus[:4]) + (hoje_focus[5:7] > "06")  # no 1º semestre o ano corrente ainda entra; no 2º começa no seguinte
    anos = list(range(a0, a0 + N_ANOS))
    ultimo_focus = {ind: max(a for (i, a) in F if i == ind) for ind in {i for (i, _) in F}}

    def foc(ind, ano):  # anos além do Focus repetem o último ano publicado daquele indicador
        return F.get((ind, min(ano, ultimo_focus.get(ind, ano))))

    selic_fim = {a: foc("Selic", a) for a in [a0 - 1] + anos}
    if selic_fim[a0 - 1] is None:  # depois do último Copom do ano o Focus deixa de publicar a Selic do ano: vale a meta em vigor
        selic_fim[a0 - 1] = _fim_de_ano(432, a0 - 1)
    cdi = {a: (selic_fim[a - 1] + selic_fim[a]) / 2 - SPREAD_SELIC_CDI for a in anos}  # caminho linear entre os fins de ano
    ipca = {a: foc("IPCA", a) for a in anos}
    cambio = {a: foc("Câmbio", a) for a in [a0 - 1] + anos}
    if cambio[a0 - 1] is None:  # ano que já terminou: PTAX do último dia
        cambio[a0 - 1] = _fim_de_ano(1, a0 - 1)
    dcambio = {a: (cambio[a] / cambio[a - 1] - 1) * 100 for a in anos}
    d_ettj, T = _a_termo(anos)
    d_ima, IMA = _ima()
    d_cred, prazo_cred, SP = _credito()
    B = _bolsa()
    U = _eua(anos, d_ettj)

    nom = lambda real, a: ((1 + real / 100) * (1 + ipca[a] / 100) - 1) * 100  # noqa: E731
    classes = []

    def add(nome, curto, grupo, metodo, carrego: dict, termo: dict | None = None, nota=None):
        classes.append({"classe": nome, "curto": curto, "grupo": grupo, "metodo": metodo, "nota": nota,
                        "carrego": [_r(carrego[a]) for a in anos], "termo": [_r((termo or carrego)[a]) for a in anos]})

    add("CDI", "CDI", "Renda fixa", "Selic do Focus no fim de cada ano; CDI do ano = média entre o fim do ano anterior e o do ano, menos 0,10 p.p.", cdi)
    if "IRF-M" in IMA:
        add("Prefixados (IRF-M)", "Prefixados", "Renda fixa", "Carrego: taxa interna do IRF-M hoje, todo ano. A termo: taxa pré a termo do ano na ETTJ.",
            {a: IMA["IRF-M"][0] for a in anos}, {a: T[a][0] for a in anos})
    for k in ["IMA-B 5", "IMA-B 5+"]:
        if k in IMA:
            add(f"Inflação – {k}", k, "Renda fixa", f"Carrego: taxa real do {k} hoje + IPCA do Focus no ano. A termo: juro real a termo do ano + IPCA do Focus.",
                {a: nom(IMA[k][0], a) for a in anos}, {a: nom(T[a][1], a) for a in anos})
    add("Crédito CDI+ – AAA", "Crédito AAA", "Crédito privado", f"CDI do ano composto com o spread AAA da ANBIMA no prazo médio do IDA-DI ({prazo_cred:.1f} anos). Sem desconto de perda por calote.".replace(".", ",", 1),
        {a: ((1 + cdi[a] / 100) * (1 + SP["aaa"] / 100) - 1) * 100 for a in anos})
    add("Crédito CDI+ – AA", "Crédito AA", "Crédito privado", "CDI do ano composto com o spread AA da ANBIMA no mesmo prazo. Sem desconto de perda por calote.",
        {a: ((1 + cdi[a] / 100) * (1 + SP["aa"] / 100) - 1) * 100 for a in anos})
    if B:
        add("Ações Brasil (Ibovespa)", "Ações Brasil", "Renda variável", "Lucro/preço do Ibovespa hoje (P/L próprio da página) como retorno real de longo prazo + IPCA do Focus. Supõe P/L estável e lucro crescendo com a economia.",
            {a: nom(B["ey"], a) for a in anos})
    H = custo_hedge()
    if U and H:
        add("Treasury 5 anos com hedge para R$", "Treasury c/ hedge", "Exterior",
            "Carrego: taxa do Treasury de 5 anos hoje + (CDI do ano − Fed Funds de hoje) − custo extra do hedge na B3. A termo: taxa pré a termo do Brasil menos o mesmo custo, porque o hedge troca o juro americano pelo brasileiro.",
            {a: U["ust5"] + cdi[a] - U["ff"] - H["media"] for a in anos}, {a: T[a][0] - H["media"] for a in anos},
            nota="Desconta {} p.p. ao ano de custo extra do hedge na B3: cupom cambial de 30 dias acima da SOFR, média desde abril de 2018 (hoje, {} p.p.).".format(*(f"{H[k]:.2f}".replace(".", ",") for k in ("media", "hoje"))))
    if U:
        add("Treasury 5 anos sem hedge (em R$)", "Treasury s/ hedge", "Exterior",
            "Carrego: taxa do Treasury de 5 anos hoje. A termo: taxa a termo de 1 ano da curva americana. Mais a variação do dólar que o Focus espera para o ano.",
            {a: ((1 + U["ust5"] / 100) * (1 + dcambio[a] / 100) - 1) * 100 for a in anos},
            {a: ((1 + U["fwd"][a] / 100) * (1 + dcambio[a] / 100) - 1) * 100 for a in anos})
    for c in classes:
        c["media_carrego"], c["media_termo"] = _r(_media_geo(c["carrego"])), _r(_media_geo(c["termo"]))

    macro = [
        {"nome": "Selic no fim do ano", "fonte": "Focus", "v": [_r(selic_fim[a]) for a in anos]},
        {"nome": "CDI médio no ano", "fonte": "Focus", "v": [_r(cdi[a]) for a in anos]},
        {"nome": "IPCA no ano", "fonte": "Focus", "v": [_r(ipca[a]) for a in anos]},
        {"nome": "Dólar no fim do ano (R$)", "fonte": "Focus", "v": [_r(cambio[a]) for a in anos]},
        {"nome": "Taxa pré a termo", "fonte": "ETTJ", "v": [_r(T[a][0]) for a in anos]},
        {"nome": "Juro real a termo", "fonte": "ETTJ", "v": [_r(T[a][1]) for a in anos]},
        {"nome": "Inflação implícita", "fonte": "ETTJ", "v": [_r(((1 + T[a][0] / 100) / (1 + T[a][1] / 100) - 1) * 100) for a in anos]},
    ]
    return {
        "anos": anos,
        "anos_repetidos": [a for a in anos if a > min(ultimo_focus.values())],
        "ultimo_focus": min(ultimo_focus.values()),
        "repetidos": [n for ind, n in (("Selic", "a Selic"), ("IPCA", "o IPCA"), ("Câmbio", "o câmbio")) if ultimo_focus.get(ind, 9999) < anos[-1]],
        "ipca": [_r(ipca[a]) for a in anos],
        "cdi": [_r(cdi[a]) for a in anos],
        "macro": macro,
        "classes": classes,
        "datas": {"focus": hoje_focus, "ettj": d_ettj, "ima": d_ima, "credito": d_cred, "bolsa": B["data"] if B else None, "eua": U["data"] if U else None},
        "bolsa": {k: _r(v) for k, v in B.items() if k != "data"} if B else None,
        "eua": {"ust5": _r(U["ust5"]), "ff": _r(U["ff"]), "custo_hedge": H["media"] if H else None} if U else None,
        "cambio_inicio": _r(cambio[a0 - 1]), "spreads": {k: _r(v) for k, v in SP.items()}, "prazo_credito": _r(prazo_cred, 1),
    }


if __name__ == "__main__":
    r = montar()
    print(json.dumps({k: r[k] for k in ["anos", "anos_repetidos", "datas"]}, ensure_ascii=False))
    for m in r["macro"]:
        print(f"{m['nome']:<28}", m["v"])
    for c in r["classes"]:
        print(f"{c['classe']:<36} carrego {c['carrego']} média {c['media_carrego']}")
        print(f"{'':<36} a termo {c['termo']} média {c['media_termo']}")
