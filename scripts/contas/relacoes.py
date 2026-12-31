"""Relações entre os dados do site: três contas, cada uma independente das outras. Cada resultado aparece na página do assunto dele
(por_pagina, no fim deste arquivo).

1. fora_ou_aqui: quanto do movimento do dólar e do Ibovespa acompanhou o exterior;
2. antecedencia: que indicador costuma vir antes de qual, com a defasagem escolhida na primeira metade e conferida na segunda;
3. protecao: o que as classes de ativos renderam nos piores meses da bolsa, e a bolsa contra os juros no tempo.
Só numpy e pandas, com os dados já gravados. Métodos em METODOLOGIA.md ("Relações entre os dados"). Rodar sozinho imprime um resumo.
"""
from __future__ import annotations

import sys
from functools import lru_cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import numpy as np
import pandas as pd

from analises_macro import _r, ler, retornos_mensais, sd, sgs  # noqa: E402
from comum import DADOS, RAIZ  # noqa: E402
from macro_painel import acum12, curva_di_constante  # noqa: E402

FALHAS: list[str] = []
JANELA = 156            # semanas da regressão móvel (3 anos)
HORIZONTE = 6           # meses à frente no teste de previsão
MAX_DEF = 24            # maior defasagem procurada, em meses
CORR_MINIMA = 0.3       # correlação mínima na segunda metade, no sinal esperado
GANHO_MINIMO = 3.0      # queda mínima do erro de previsão, em %
PARES = ["MXN=X", "KRW=X", "INR=X", "CAD=X", "AUDUSD=X", "TWD=X"]   # moedas de emergentes e de exportadores de matérias-primas
GRUPOS = {"moedas": "Moedas parecidas", "bolsa": "Bolsa dos EUA", "juro": "Juro dos EUA", "commodities": "Petróleo e cobre"}


# ------------------------------------------------------------------ leitura
def fred(cod: str) -> pd.Series:
    e = ler("externo_fred.csv")
    e = e[e.codigo == cod]
    return pd.Series(e.valor.astype(float).values, index=pd.to_datetime(e.data)).sort_index()


@lru_cache(maxsize=1)
def curva_di() -> pd.DataFrame:
    """DI1 em prazos fixos (di1, di5...), por dia. A conta é demorada, então fica guardada enquanto o programa roda."""
    c = curva_di_constante()
    d = pd.DataFrame(c["linhas"], columns=c["colunas"])
    d.index = pd.to_datetime(d.pop("data"))
    return d.apply(pd.to_numeric)


def precos_diarios() -> pd.DataFrame:
    """Preços do dia usados nas contas 1 e 3: Brasil (PTAX, Ibovespa, DI de 5 anos) e fora (moedas, S&P 500, Treasury, petróleo e cobre)."""
    mg = ler("mercados_globais.csv", index_col=0)
    mg.index = pd.to_datetime(mg.index)
    x = {"dolar": sgs(1), "ibov": mg["^BVSP"], "di5": curva_di().di5,
         "spx": mg["^GSPC"], "ust10": fred("DGS10"), "brent": mg["BZ=F"], "cobre": mg["HG=F"]}
    for p in PARES:
        x[p] = 1 / mg[p] if p.startswith("AUD") else mg[p]   # sempre moeda local por dólar: subir = dólar mais forte
    return pd.DataFrame(x).sort_index()


# ------------------------------------------------------------------ 1. fora ou aqui dentro?
def decompor(y: pd.Series, X: pd.DataFrame, janela: int = JANELA) -> pd.DataFrame:
    """Parte de cada semana que o exterior explica, com coeficientes estimados só nas `janela` semanas anteriores (sem olhar o futuro).
    Colunas: contribuição de cada variável de fora, `y` (o que aconteceu) e `resto` = y − soma das contribuições."""
    d = X.assign(y=y).dropna()
    linhas = {}
    for k in range(janela, len(d)):
        t = d.iloc[k - janela:k]
        b, *_ = np.linalg.lstsq(np.column_stack([np.ones(janela), t[X.columns].values]), t.y.values, rcond=None)
        linhas[d.index[k]] = d.iloc[k][X.columns].values * b[1:]
    p = pd.DataFrame.from_dict(linhas, orient="index", columns=X.columns)
    p["y"] = d.y.reindex(p.index)
    p["resto"] = p.y - p[list(X.columns)].sum(axis=1)
    return p


def fora_ou_aqui() -> dict:
    """Dólar e Ibovespa contra o exterior, em médias semanais (a PTAX é do meio do dia e as bolsas são do fechamento;
    a média da semana reduz essa diferença de horário)."""
    x = precos_diarios()
    fim = x[["dolar", "ibov"]].dropna().index[-1]
    w = x[:fim].ffill(limit=3).resample("W-FRI").mean()
    w.index = [min(d, fim) for d in w.index]
    L = np.log(w.drop(columns=["di5", "ust10"])).diff() * 100
    X = pd.DataFrame({"moedas": L[PARES].mean(axis=1), "bolsa": L.spx, "juro": w.ust10.diff() * 100, "petroleo": L.brent, "cobre": L.cobre})
    out = {}
    for chave, nome in (("dolar", "Dólar"), ("ibov", "Ibovespa")):
        p = decompor(L[chave][L.index >= "2010"], X)
        p["commodities"] = p.pop("petroleo") + p.pop("cobre")
        r2 = 1 - (p.resto ** 2).sum() / (p.y ** 2).sum()
        ruido = p.resto.iloc[-JANELA:].std()
        janelas = []
        no_ano = int((p.index.year == fim.year).sum())
        for rot, n in (("4 semanas", 4), ("13 semanas", 13), (f"{fim.year} até agora", no_ano), ("52 semanas", 52)):
            if n < 4:   # começo de janeiro: o ano ainda não tem o que dividir
                continue
            t = p.iloc[-n:].sum()
            # de variação em log para %: cada parte leva a mesma proporção
            f = (np.exp(t.y / 100) - 1) * 100 / t.y if abs(t.y) > 1e-9 else 1.0
            banda = ruido * np.sqrt(n)
            janelas.append({"rotulo": rot, "total": _r(t.y * f, 1), "fora": _r((t.y - t.resto) * f, 1), "resto": _r(t.resto * f, 1),
                            "banda": _r(banda * abs(f), 1), "fora_do_comum": bool(abs(t.resto) > banda),
                            "partes": {g: _r(t[g] * f, 1) for g in GRUPOS}})
        u = p.iloc[-104:]
        ac = pd.DataFrame({"obs": u.y.cumsum(), "fora": (u.y - u.resto).cumsum()})
        ac = (np.exp(ac / 100) - 1) * 100
        out[chave] = {"nome": nome, "r2": _r(r2 * 100, 0), "desde": str(p.index[0])[:10], "janelas": janelas,
                      "obs": sd(ac.obs, 2), "fora": sd(ac.fora, 2)}
    return {"ativos": out, "grupos": GRUPOS, "data": str(fim)[:10]}


# ------------------------------------------------------------------ 2. o que costuma vir antes do quê
def _mes(s: pd.Series, como: str = "last") -> pd.Series:
    return getattr(s.sort_index().groupby(s.sort_index().index.to_period("M")), como)()


def _ano(s: pd.Series) -> pd.Series:
    return (s / s.shift(12) - 1) * 100


def _ac12(cod: int) -> pd.Series:
    return acum12(_mes(sgs(cod)))


def _csv(arquivo: str, coluna: str, valor) -> pd.Series:
    t = ler(arquivo, DADOS / "economia")
    t = t[t[coluna] == valor]
    return _mes(pd.Series(t.valor.astype(float).values, index=pd.to_datetime(t.data)))


def relacoes_testadas() -> list[dict]:
    """As relações, escolhidas pela teoria. Todas ficam na tabela, também as que falharam.
    sinal: +1 quando uma alta de x deveria vir antes de alta de y; −1 quando deveria vir antes de queda."""
    ibc = _ano(_mes(sgs(24364)).rolling(3).mean())
    selic, ipca12 = _mes(sgs(432), "mean"), _mes(sgs(13522))
    igpm, livres, industriais, servicos = _ac12(189), _ac12(11428), _ac12(27863), _ac12(10844)
    credito, pib = _mes(sgs(20539)), _mes(sgs(4382))
    novo = credito.diff(12) / pib * 100
    concessoes = _csv("sgs_extra.csv", "codigo", 24439).rolling(3).mean()
    inclinacao = _mes(curva_di().di5 - curva_di().di1)
    desemp_eua = _mes(fred("UNRATE")).diff(12)
    sloos = _mes(fred("DRTSCILM"))
    sloos = sloos.reindex(pd.period_range(sloos.index[0], sloos.index[-1] + 2, freq="M")).ffill(limit=2)
    r = lambda grupo, a, b, x, y, sinal: {"grupo": grupo, "a": a, "b": b, "x": x, "y": y, "sinal": sinal}  # noqa: E731
    return [
        r("Inflação", "Commodities em reais (IC-Br), 12 meses", "IPCA de alimentação no domicílio, 12 meses", _ano(_mes(sgs(27574))), _ac12(27864), 1),
        r("Inflação", "IGP-M, 12 meses", "IPCA de bens industriais, 12 meses", igpm, industriais, 1),
        r("Inflação", "IGP-M, 12 meses", "IPCA de preços livres, 12 meses", igpm, livres, 1),
        r("Inflação", "Dólar, 12 meses", "IPCA de bens industriais, 12 meses", _ano(_mes(sgs(1), "mean")), industriais, 1),
        r("Inflação", "Desemprego", "IPCA de serviços, 12 meses", _mes(sgs(24369)), servicos, -1),
        r("Inflação", "Atividade (IBC-Br), 12 meses", "IPCA de serviços, 12 meses", ibc, servicos, 1),
        r("Inflação", "Difusão do IPCA, média de 3 meses", "IPCA, 12 meses", _mes(sgs(21379)).rolling(3).mean(), ipca12, 1),
        r("Inflação", "Selic, variação em 12 meses", "IPCA de preços livres, 12 meses", selic.diff(12), livres, -1),
        r("Atividade", "Selic menos IPCA de 12 meses", "Atividade (IBC-Br), 12 meses", selic - ipca12, ibc, -1),
        r("Atividade", "Selic, variação em 12 meses", "Atividade (IBC-Br), 12 meses", selic.diff(12), ibc, -1),
        r("Atividade", "Impulso de crédito (crédito novo ÷ PIB, contra 1 ano antes)", "Atividade (IBC-Br), 12 meses", novo - novo.shift(12), ibc, 1),
        r("Atividade", "Concessões de crédito, 12 meses", "Atividade (IBC-Br), 12 meses", _ano(concessoes), ibc, 1),
        r("Atividade", "Inclinação da curva (DI de 5 anos menos 1 ano)", "Atividade (IBC-Br), 12 meses", inclinacao, ibc, 1),
        r("Atividade", "Confiança da indústria (ICEI)", "Atividade (IBC-Br), 12 meses", _csv("confianca.csv", "indicador", "icei"), ibc, 1),
        r("Crédito", "Selic, variação em 12 meses", "Inadimplência das famílias, variação em 12 meses", selic.diff(12), _mes(sgs(21084)).diff(12), 1),
        r("Crédito", "Selic, variação em 12 meses", "Concessões de crédito, 12 meses", selic.diff(12), _ano(concessoes), -1),
        r("Estados Unidos", "Pedidos de demissão (JOLTS)", "Salário por hora, 12 meses", _mes(fred("JTSQUR")), _ano(_mes(fred("CES0500000003"))), 1),
        r("Estados Unidos", "Bancos apertando o crédito (SLOOS)", "Desemprego, variação em 12 meses", sloos, desemp_eua, 1),
        r("Estados Unidos", "Treasury de 10 anos menos 2 anos", "Desemprego, variação em 12 meses", _mes(fred("T10Y2Y")), desemp_eua, -1),
        r("Estados Unidos", "Dinheiro em circulação (M2), 12 meses", "CPI, 12 meses", _ano(_mes(fred("M2SL"))), _ano(_mes(fred("CPIAUCSL"))), 1),
    ]


def _ajuste(t: pd.DataFrame, cols: list[str]) -> np.ndarray:
    return np.linalg.lstsq(np.column_stack([np.ones(len(t)), t[cols].values]), t.alvo.values, rcond=None)[0]


def testar(x: pd.Series, y: pd.Series, sinal: int, h: int = HORIZONTE) -> dict | None:
    """Escolhe a defasagem na primeira metade da amostra e confere na segunda. Depois prevê y daqui a h meses de dois jeitos, só com o que
    se conhecia em cada mês da segunda metade: com o próprio y, e com y e x. ganho = queda (%) do erro quadrático médio (raiz) ao incluir x."""
    x, y = x.dropna(), y.dropna()
    x, y = x[x.index >= "2002-01"], y[y.index >= "2003-01"]   # câmbio flutuante e metas já em regime
    d = pd.DataFrame({"x": x, "y": y}).dropna()
    if len(d) < 120:
        return None
    meio = d.index[len(d) // 2]

    def corr(k, a=None, b=None):
        q = pd.DataFrame({"x": x.shift(k), "y": y}).dropna().loc[a:b]
        return float(q.x.corr(q.y))
    antes = {k: corr(k, None, meio) for k in range(MAX_DEF + 1)}
    k = max(antes, key=lambda i: sinal * antes[i])
    base = pd.DataFrame({"y": y, "x": x.shift(max(k - h, 0))}).dropna()
    t = base.assign(alvo=y.shift(-h).reindex(base.index)).dropna()
    so_y, com_x = [], []
    for i in np.flatnonzero(t.index > meio):
        treino = t.iloc[:i - h + 1]        # o alvo do mês i−h já era conhecido em i
        for cols, erros in ((["y"], so_y), (["y", "x"], com_x)):
            erros.append(t.alvo.iloc[i] - np.r_[1.0, t[cols].iloc[i].values] @ _ajuste(treino, cols))
    raiz = lambda e: float(np.sqrt(np.mean(np.square(e))))  # noqa: E731
    r1, r2, ganho = antes[k], corr(k, meio + 1, None), (1 - raiz(com_x) / raiz(so_y)) * 100
    passou = sinal * r2 >= CORR_MINIMA and sinal * r1 > 0
    veredito = "antecipa" if passou and ganho >= GANHO_MINIMO and k > 0 else "juntas" if passou else "nao"
    u = base.iloc[-1]
    return {"defasagem": int(k), "r1": _r(r1, 2), "r2": _r(r2, 2), "ganho": _r(ganho, 0), "veredito": veredito, "meses": int(len(d)), "desde": str(d.index[0]),
            "meio": str(meio), "x_atual": _r(x.iloc[-1], 1), "x_mes": str(x.index[-1]), "y_atual": _r(y.iloc[-1], 1), "y_mes": str(y.index[-1]),
            "previsto": _r(np.r_[1.0, u.y, u.x] @ _ajuste(t, ["y", "x"]), 1), "previsto_mes": str(base.index[-1] + h), "erro": _r(raiz(com_x), 1)}


def antecedencia() -> dict:
    """Tabela das relações testadas, com as séries para o gráfico."""
    linhas = []
    for q in relacoes_testadas():
        res = testar(q["x"], q["y"], q["sinal"])
        if not res:
            continue
        serie = lambda s: sd(s[s.index >= "2002-01"].dropna().to_timestamp(), 2)  # noqa: E731
        linhas.append({**{c: q[c] for c in ("grupo", "a", "b", "sinal")}, **res, "sx": serie(q["x"]), "sy": serie(q["y"])})
    ordem = {"antecipa": 0, "juntas": 1, "nao": 2}
    linhas.sort(key=lambda q: (ordem[q["veredito"]], -abs(q["r2"])))
    return {"linhas": linhas, "horizonte": HORIZONTE, "corr_minima": CORR_MINIMA, "ganho_minimo": GANHO_MINIMO}


# ------------------------------------------------------------------ 3. o que protege quando a bolsa cai
def retornos_das_classes() -> pd.DataFrame:
    """As classes de retornos_mensais() mais três de fora convertidas para reais, sem hedge: bolsa mundial, renda fixa dos EUA e ouro."""
    R = retornos_mensais()
    ptax = _mes(sgs(1))

    def em_reais(s):
        return (_mes(s.dropna()) * ptax).pct_change(fill_method=None) * 100
    etf = lambda nome: ler(nome, RAIZ / "data", index_col=0).iloc[:, 0].astype(float).rename(index=pd.to_datetime)  # noqa: E731
    R["Bolsa mundial em reais (ACWI)"] = em_reais(etf("etf_acwi_ajustado.csv"))
    R["Renda fixa dos EUA em reais (AGG)"] = em_reais(etf("etf_agg_ajustado.csv"))
    mg = ler("mercados_globais.csv", index_col=0, usecols=["data", "GC=F"])
    R["Ouro em reais"] = em_reais(mg["GC=F"].rename(index=pd.to_datetime))
    return R.rename(columns={"IRF-M": "Prefixados (IRF-M)", "IMA-B": "NTN-B (IMA-B)", "IMA-B 5": "NTN-B até 5 anos (IMA-B 5)", "IDA-DI": "Debêntures em DI (IDA-DI)",
                             "IDA-IPCA": "Debêntures em IPCA (IDA-IPCA)"}).drop(columns="Índice 80/20", errors="ignore")


def protecao() -> dict:
    """Retorno de cada classe nos 10% piores meses do Ibovespa (só meses em que todas têm dado) e correlação de 52 semanas entre bolsa e
    juros. Nos juros entra a queda da taxa (título sobe quando a taxa cai): positivo = bolsa e prefixado caem juntos."""
    R = retornos_das_classes().dropna()
    fim = precos_diarios()[["dolar", "ibov"]].dropna().index[-1]
    if fim < (fim + pd.offsets.MonthEnd(0)) - pd.Timedelta(days=3):
        R = R[R.index < fim.to_period("M")]    # mês pela metade não entra
    n = max(10, int(round(len(R) * 0.10)))
    P = R.sort_values("Ibovespa").iloc[:n]
    classes = [{"nome": c, "media": _r(P[c].mean(), 1), "geral": _r(R[c].mean(), 1), "subiu": int((P[c] > 0).sum()),
                "ganhou_cdi": int((P[c] > P["CDI"]).sum()), "pior": _r(P[c].min(), 1)} for c in R.columns]
    classes.sort(key=lambda q: -q["media"])
    w = precos_diarios().resample("W-FRI").last().ffill(limit=1)
    ret = lambda c: np.log(w[c]).diff()  # noqa: E731
    movel = lambda a, b: a.rolling(52, min_periods=45).corr(b).dropna()  # noqa: E731
    br, eua, dol = movel(ret("ibov"), -w.di5.diff()), movel(ret("spx"), -w.ust10.diff()), movel(ret("ibov"), ret("dolar"))
    for s in (br, eua, dol):
        s.index = [min(d, fim) for d in s.index]
    corte = br.index[0]
    return {"classes": classes, "n": n, "total": int(len(R)), "desde": str(R.index[0]), "ate": str(R.index[-1]),
            "piores": [{"mes": str(i), **{c: _r(v, 1) for c, v in r.items()}} for i, r in P.iterrows()], "colunas": list(R.columns),
            "br": sd(br, 2), "eua": sd(eua[eua.index >= corte], 2), "dolar": sd(dol[dol.index >= corte], 2),
            "br_percentil": _r((br < br.iloc[-1]).mean() * 100, 0)}


def montar() -> dict:
    FALHAS.clear()
    out = {}
    for nome, f in (("fora", fora_ou_aqui), ("antes", antecedencia), ("protege", protecao)):
        try:
            out[nome] = f()
        except Exception as e:  # noqa: BLE001  (uma conta com problema não derruba as outras; a falha aparece no fim da geração)
            FALHAS.append(f"{f.__name__}: {type(e).__name__}: {e}")
            out[nome] = {}
    return out


def por_pagina(r: dict) -> dict:
    """Separa o resultado de montar() pela página em que cada parte aparece, para nenhuma página baixar o que não mostra."""
    fora, antes, protege = r.get("fora") or {}, r.get("antes") or {}, r.get("protege") or {}
    ativo = lambda k: {**fora, "ativos": {k: fora["ativos"][k]}} if fora else {}  # noqa: E731
    grupos = lambda *g: {**antes, "total": len(antes["linhas"]), "linhas": [q for q in antes["linhas"] if q["grupo"] in g]} if antes else {}  # noqa: E731
    series = ("br", "eua", "dolar", "br_percentil")
    return {"brasil": {"antes": grupos("Inflação")},
            "atividade": {"fora": ativo("dolar"), "antes": grupos("Atividade", "Crédito")},
            "exterior": {"antes": grupos("Estados Unidos")},
            "bolsa": {"fora": ativo("ibov"), "protege": {k: protege[k] for k in series} if protege else {}},
            "posicionamento": {"protege": {k: v for k, v in protege.items() if k not in series}}}


if __name__ == "__main__":
    r = montar()
    for k, a in r["fora"].get("ativos", {}).items():
        print(k, a["r2"], a["janelas"])
    for q in r["antes"].get("linhas", []):
        print(f"{q['veredito']:9s} L{q['defasagem']:2d} {q['r1']:5} {q['r2']:5} ganho {q['ganho']:4}% | {q['a']} → {q['b']} | hoje {q['y_atual']} ({q['y_mes']}) → {q['previsto']} ± {q['erro']} em {q['previsto_mes']}")
    print({k: v for k, v in r["protege"].items() if k not in ("br", "eua", "dolar", "piores")})
    print("falhas:", FALHAS)
