"""Indicadores próprios do site (etapa 10): índices compostos transparentes, reproduzíveis e documentados.

O que sai daqui (aba "Indicadores próprios" da página Brasil, chave `ip` em brasil.json):
- ICF-BR: índice de condições financeiras do Brasil, mensal (juros reais, curva nominal, câmbio, spread bancário,
  bolsa, volatilidade e concessões de crédito), com variante por componentes principais (PCA);
- Estresse fiscal: revisões das expectativas fiscais do Focus, custo de emissão da dívida, juro real longo e inclinação
  da curva. NÃO é probabilidade de insolvência;
- Surpresas econômicas: inflação contra o consenso do Focus; atividade, emprego e fiscal contra a previsão de um modelo
  simples (identificadas como surpresas de modelo, porque não há consenso público mensal para essas séries);
- Regimes macro (Recuperação, Aquecimento, Estagflação, Desaceleração) por país, pelo indicador antecedente da OCDE e pela
  inflação, com filtro de persistência, zona de incerteza, matriz de transição e retornos por regime;
- Aversão ao risco (semanal) e pressão inflacionária (mensal).

Regras de método, iguais para todos os índices (detalhes em METODOLOGIA.md, "Indicadores próprios"):
- padronização expansiva: o valor de cada mês usa só a média e o desvio-padrão dos dados até aquele mês (sem olhar o
  futuro); exige `janela_minima` observações;
- índice = média ponderada dos componentes disponíveis, com os pesos renormalizados; sem o número mínimo de componentes
  o mês fica vazio (nunca zero, nunca o valor anterior);
- validação fora da amostra com estimação recursiva, comparação com um modelo de referência e teste de Clark e West;
- sensibilidade a pesos: 1.000 sorteios de pesos (Dirichlet com parâmetro 1) e a faixa de 10% a 90% dos resultados;
- versões em config/indicadores_proprios.json; valores publicados guardados em dados/indicadores/publicados.csv,
  só quando mudam (nada é apagado).

Só numpy e pandas. Rodar sozinho imprime um resumo: python scripts/contas/indicadores_proprios.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import math
import traceback

import numpy as np
import pandas as pd

from comum import DADOS, RAIZ, hoje_brasilia, inflacao_paises  # noqa: E402
from analises_macro import _r, ler, retornos_mensais, sgs  # noqa: E402
from macro_painel import META_INFLACAO, NUCLEOS, _curva_acum, du  # noqa: E402

M = DADOS / "macro"
CFG_ARQ = RAIZ / "config" / "indicadores_proprios.json"
PUBLICADOS = DADOS / "indicadores" / "publicados.csv"
FALHAS: list[str] = []


def cfg() -> dict:
    return json.loads(CFG_ARQ.read_text(encoding="utf-8"))


def seguro(nome: str, f, *a, **kw):
    try:
        return f(*a, **kw)
    except Exception as e:  # noqa: BLE001
        traceback.print_exc()
        FALHAS.append(f"{nome}: {e}")
        return {}


# ================================================================== utilidades de método
def z_expandido(x: pd.Series, minimo: int) -> pd.Series:
    """(x − média até a data) ÷ desvio-padrão até a data. Só usa o passado e o próprio mês; vazio antes de `minimo` obs."""
    x = x.astype(float)
    m = x.expanding(minimo).mean()
    s = x.expanding(minimo).std()
    return (x - m) / s.replace(0, np.nan)


def composto(Z: pd.DataFrame, pesos: dict, minimo: int) -> tuple[pd.Series, pd.Series]:
    """Média ponderada dos componentes disponíveis, pesos renormalizados. Devolve o índice e o nº de componentes."""
    w = pd.Series({c: float(pesos.get(c, 0)) for c in Z.columns})
    tem = Z.notna()
    num = Z.fillna(0).mul(w, axis=1).sum(axis=1)
    den = tem.mul(w, axis=1).sum(axis=1)
    n = tem.sum(axis=1)
    idx = (num / den.replace(0, np.nan)).where(n >= minimo)
    return idx, n


def contribuicoes(Z: pd.DataFrame, pesos: dict) -> pd.DataFrame:
    """Contribuição de cada componente = z × peso ÷ soma dos pesos disponíveis no mês (somam o índice)."""
    w = pd.Series({c: float(pesos.get(c, 0)) for c in Z.columns})
    den = Z.notna().mul(w, axis=1).sum(axis=1).replace(0, np.nan)
    return Z.mul(w, axis=1).div(den, axis=0)


def sensibilidade(Z: pd.DataFrame, minimo: int, n: int = 1000, semente: int = 10, completos: int | None = None) -> dict:
    """Pesos sorteados (Dirichlet(1,…,1)): faixa de 10% a 90% do índice em cada data e quanto o sinal é robusto no último
    mês, contando só as primeiras `completos` linhas (deixa de fora o mês em curso)."""
    rng = np.random.default_rng(semente)
    W = rng.dirichlet(np.ones(Z.shape[1]), n)                    # n × k
    A = Z.to_numpy(float)
    tem = ~np.isnan(A)
    num = np.nan_to_num(A) @ W.T
    den = tem.astype(float) @ W.T
    with np.errstate(invalid="ignore", divide="ignore"):
        I = num / den
    I[tem.sum(axis=1) < minimo] = np.nan
    p10, p50, p90 = (np.nanpercentile(I, q, axis=1) if np.isfinite(I).any() else np.full(len(A), np.nan) for q in (10, 50, 90))
    ult = np.where(np.isfinite(I[:completos]).all(axis=1))[0]
    mesmo_sinal = None
    if len(ult):
        v = I[ult[-1]]
        ref = np.nanmedian(v)
        mesmo_sinal = float((np.sign(v) == np.sign(ref)).mean() * 100)
    return {"p10": p10, "p50": p50, "p90": p90, "mesmo_sinal_pct": mesmo_sinal, "sorteios": n}


def pca_expandido(Z: pd.DataFrame, minimo: int = 60) -> tuple[pd.Series, list, dict]:
    """1º componente principal reestimado a cada mês só com os meses completos até ali.
    Versão 1.1 (18/12/2026): as cargas são divididas pela soma dos seus valores absolutos (antes, pela soma simples, que
    chega perto de zero quando há cargas com sinais opostos e fazia o índice explodir, como os −120 de 2023). Assim o
    índice é uma média ponderada dos z, na mesma escala deles. O sinal do autovetor é arbitrário; antes ele era escolhido
    pela soma das cargas, que também fica perto de zero quando o 1º componente opõe juros a câmbio e bolsa, e trocava de
    lado de um mês para o outro. Agora a carga do primeiro componente da tabela fica positiva. Devolve a série, as cargas
    no fim de cada ano e o resumo atual."""
    C = Z.dropna()
    out = pd.Series(np.nan, index=Z.index)
    hist = []
    resumo = {}
    anterior = None
    for i in range(minimo, len(C) + 1):
        X = C.iloc[:i].to_numpy(float)
        R = np.corrcoef(X, rowvar=False)
        val, vec = np.linalg.eigh(R)
        v = vec[:, -1]
        # sinal: a carga do primeiro componente (juro real no ICF-BR: sobe = aperta) fica positiva; se ela for quase
        # zero, segue o sinal do mês anterior (ou, na primeira estimativa, deixa a soma das cargas positiva)
        if abs(v[0]) >= 0.05:
            v = v if v[0] > 0 else -v
        elif anterior is not None:
            v = v if v @ anterior >= 0 else -v
        elif v.sum() < 0:
            v = -v
        anterior = v
        w = v / np.abs(v).sum()
        mes = C.index[i - 1]
        out.loc[mes] = float(C.iloc[i - 1].to_numpy(float) @ w)
        if mes.month == 12 or i == len(C):
            hist.append({"mes": str(mes), "cargas": [_r(x, 3) for x in w], "explicada": _r(val[-1] / val.sum() * 100, 1)})
        if i == len(C):
            resumo = {"mes": str(mes), "cargas": dict(zip(C.columns, [_r(x, 3) for x in w])), "explicada": _r(val[-1] / val.sum() * 100, 1),
                      "meses": int(i), "desde": str(C.index[0])}
    return out, hist, resumo


def nw_t(x: np.ndarray, lags: int) -> float | None:
    """Estatística t da média com erro-padrão de Newey-West (para erros de previsão que se sobrepõem)."""
    x = np.asarray(x, float)
    x = x[np.isfinite(x)]
    n = len(x)
    if n < 20:
        return None
    e = x - x.mean()
    s = e @ e / n
    for L in range(1, lags + 1):
        s += 2 * (1 - L / (lags + 1)) * (e[L:] @ e[:-L]) / n
    return float(x.mean() / math.sqrt(s / n)) if s > 0 else None


def oos(alvo: pd.Series, base: pd.DataFrame, extra: pd.Series, h: int, minimo: int = 60, defasagem: int = 0) -> dict:
    """Previsão fora da amostra, recursiva: em cada mês t estima por MQO, só com os pares (X, y) cujo alvo já era
    conhecido em t (alvo de t−h−defasagem ou antes, onde `defasagem` é o atraso de divulgação do alvo), e prevê o alvo de t+h. Referência: só as colunas de `base`; modelo: base + `extra`.
    Devolve RMSE dos dois, razão (modelo ÷ referência; abaixo de 1 = o índice ajudou) e o teste de Clark e West (2007)."""
    df = pd.concat({"y": alvo.shift(-h), "x": extra, **{f"b{i}": base[c] for i, c in enumerate(base.columns)}}, axis=1, sort=True).dropna(subset=["x", *[f"b{i}" for i in range(base.shape[1])]])
    bcols = [f"b{i}" for i in range(base.shape[1])]
    eb, em, ajuste, datas = [], [], [], []
    idx = list(df.index)
    for k, t in enumerate(idx):
        treino = df.iloc[: max(0, k - h - defasagem + 1)].dropna(subset=["y"])
        if len(treino) < minimo or pd.isna(df.y.iloc[k]):
            continue
        Xb = np.column_stack([np.ones(len(treino)), treino[bcols].to_numpy(float)])
        Xm = np.column_stack([Xb, treino.x.to_numpy(float)])
        yb = treino.y.to_numpy(float)
        bb = np.linalg.lstsq(Xb, yb, rcond=None)[0]
        bm = np.linalg.lstsq(Xm, yb, rcond=None)[0]
        xb = np.r_[1.0, df[bcols].iloc[k].to_numpy(float)]
        xm = np.r_[xb, df.x.iloc[k]]
        fb, fm = xb @ bb, xm @ bm
        y = df.y.iloc[k]
        eb.append(y - fb)
        em.append(y - fm)
        ajuste.append((fb - fm) ** 2)
        datas.append(t)
    if len(eb) < 24:
        return {}
    eb, em, ajuste = np.array(eb), np.array(em), np.array(ajuste)
    f = eb ** 2 - (em ** 2 - ajuste)
    rb, rm = math.sqrt((eb ** 2).mean()), math.sqrt((em ** 2).mean())
    return {"n": int(len(eb)), "desde": str(datas[0]), "ate": str(datas[-1]), "rmse_referencia": _r(rb, 3), "rmse_modelo": _r(rm, 3),
            "razao": _r(rm / rb, 3), "clark_west_t": _r(nw_t(f, max(h - 1, 1)), 2), "horizonte_meses": h}


def sd_mes(s: pd.Series, n: int = 3) -> dict:
    s = s.dropna()
    return {"d": [str(i) + "-01" if isinstance(i, pd.Period) else str(i)[:10] for i in s.index], "v": [_r(v, n) for v in s.values]}


def percentil(s: pd.Series) -> float | None:
    s = s.dropna()
    if len(s) < 24:
        return None
    return _r((s <= s.iloc[-1]).mean() * 100, 0)


def picos(s: pd.Series, n: int = 3, separacao: int = 12) -> list:
    """Maiores valores separados por pelo menos `separacao` períodos (episódios históricos de cada índice)."""
    s = s.dropna().sort_values(ascending=False)
    esc = []
    pos = {k: i for i, k in enumerate(s.sort_index().index)}
    for k, v in s.items():
        if all(abs(pos[k] - pos[e]) >= separacao for e, _ in esc):
            esc.append((k, v))
        if len(esc) >= n:
            break
    return [[str(k), _r(v, 2)] for k, v in esc]


def meta_ano(a: int) -> float | None:
    m = META_INFLACAO.get(int(a))
    return m[0] if m else None


# ================================================================== leitura das séries (índice mensal Period)
def mes(s: pd.Series, como: str = "last") -> pd.Series:
    s = s.dropna().sort_index()
    if s.empty:
        return s
    g = s.groupby(s.index.to_period("M"))
    return g.last() if como == "last" else g.mean()


def var12(s: pd.Series) -> pd.Series:
    """Variação em 12 meses (%) do último dado de cada mês. No mês em curso compara com a mesma data do ano anterior, e
    não com o fim do mês, que ainda não chegou."""
    s = s.dropna().sort_index()
    m = mes(s)
    r = (m / m.shift(12) - 1) * 100
    if len(s) and s.index[-1].to_period("M") == pd.Period(hoje_brasilia(), "M"):
        antes = s[: s.index[-1] - pd.DateOffset(years=1)]
        if len(antes):
            r.iloc[-1] = (s.iloc[-1] / antes.iloc[-1] - 1) * 100
    return r


def sgs_mes(cod: int, como: str = "last") -> pd.Series:
    return mes(sgs(cod), como)


def monetario(cod: int) -> pd.Series:
    d = ler("monetario_sgs.csv")
    g = d[d.codigo == cod].dropna(subset=["valor"])
    return mes(pd.Series(g.valor.astype(float).values, index=pd.to_datetime(g.data)))


def focus_12m(ind: str = "IPCA") -> pd.Series:
    f = ler("focus_inflacao_12m.csv")
    g = f[f.indicador == ind]
    return mes(pd.Series(g.mediana.astype(float).values, index=pd.to_datetime(g.data)))


def focus_anual_revisao(ind: str, meses: int = 3) -> pd.Series:
    """Revisão da mediana do Focus para o ano seguinte em `meses` meses: F(t, a+1) − F(t−meses, a+1), com o mesmo ano-alvo."""
    f = ler("focus_anuais.csv")
    g = f[f.indicador == ind].dropna(subset=["mediana"])
    if g.empty:
        return pd.Series(dtype=float)
    g = g.assign(data=pd.to_datetime(g.data), ano=g.ano.astype(int))
    g["mes"] = g.data.dt.to_period("M")
    ult = g.sort_values("data").groupby(["mes", "ano"]).mediana.last()
    out = {}
    for m in sorted(set(ult.index.get_level_values(0))):
        alvo = m.year + 1
        a = ult.get((m, alvo))
        b = ult.get((m - meses, alvo))
        if a is not None and b is not None:
            out[m] = float(a) - float(b)
    return pd.Series(out, dtype=float)


def ipca_indice() -> pd.Series:
    i = sgs_mes(433)
    return (1 + i / 100).cumprod()


def ibov_diario() -> pd.Series:
    mg = ler("mercados_globais.csv", usecols=["data", "^BVSP"])
    s = pd.Series(pd.to_numeric(mg["^BVSP"], errors="coerce").values, index=pd.to_datetime(mg.data)).dropna().sort_index()
    return s[~s.index.duplicated(keep="last")]


def vol_realizada(s: pd.Series, janela: int) -> pd.Series:
    r = np.log(s).diff()
    return r.rolling(janela, min_periods=int(janela * 0.8)).std() * math.sqrt(252) * 100


def curva_di_mensal() -> pd.DataFrame:
    """Taxas do DI1 (B3, ajuste) em prazos fixos de 1, 2 e 10 anos no último pregão de cada mês, por interpolação
    flat-forward (mesma rotina da página Juros). Sem extrapolar além do último vencimento."""
    a = pd.read_csv(DADOS / "b3" / "ajustes.csv", usecols=["data", "contrato", "vencimento", "taxa_ajuste"], dtype={"data": str})
    a = a[a.contrato.str.startswith("DI1")].dropna(subset=["taxa_ajuste"])
    ultimos = a.groupby(a.data.str[:7]).data.max()
    a = a[a.data.isin(set(ultimos.values))]
    alvos = np.array([252.0, 504.0, 2520.0])
    linhas = []
    for d, g in a.groupby("data"):
        g = g.assign(du=du(d, g.vencimento.values)).query("du > 0").sort_values("du")
        if len(g) < 4:
            continue
        dus, tx = g.du.values.astype(float), g.taxa_ajuste.values.astype(float)
        lf = _curva_acum(dus, tx, alvos.copy())
        taxas = (np.exp(lf * 252 / alvos) - 1) * 100
        taxas[alvos > dus[-1]] = np.nan
        linhas.append({"mes": pd.Period(d[:7], "M"), "di1": taxas[0], "di2": taxas[1], "di10": taxas[2]})
    return pd.DataFrame(linhas).set_index("mes") if linhas else pd.DataFrame(columns=["di1", "di2", "di10"])


def ntnb10_mensal() -> pd.Series:
    """Taxa indicativa da NTN-B (ANBIMA) interpolada em 10 anos de prazo, último dia de cada mês (desde 2009)."""
    t = pd.read_csv(DADOS / "anbima" / "titulos_publicos.csv", usecols=["data", "titulo", "vencimento", "tx_indicativa"])
    t = t[(t.titulo == "NTN-B")].dropna(subset=["tx_indicativa"])
    t["data"] = pd.to_datetime(t.data)
    t = t[t.data == t.groupby(t.data.dt.to_period("M")).data.transform("max")]
    t["anos"] = (pd.to_datetime(t.vencimento) - t.data).dt.days / 365.25
    out = {}
    for d, g in t.groupby("data"):
        g = g.sort_values("anos")
        if len(g) >= 3 and g.anos.min() <= 10 <= g.anos.max():
            out[d.to_period("M")] = float(np.interp(10, g.anos.values, g.tx_indicativa.values))
    return pd.Series(out, dtype=float)


def custo_emissao_dpmfi() -> pd.Series:
    """Custo médio das emissões em oferta pública da DPMFi, acumulado em 12 meses (RMD, anexo 4.3, % a.a.)."""
    r = ler("rmd_divida.csv", DADOS / "fiscal")
    g = r[(r.tabela.astype(str) == "4.3") & (r.serie == "DPMFi")].dropna(subset=["valor"])
    return mes(pd.Series(g.valor.astype(float).values, index=pd.to_datetime(g.data)))


# ================================================================== 1. ICF-BR
def componentes_icf() -> pd.DataFrame:
    """Componentes do índice de condições financeiras por mês, com o sinal ajustado: maior = condição mais apertada."""
    selic = sgs_mes(432)
    real = ((1 + selic / 100) / (1 + focus_12m("IPCA") / 100) - 1) * 100   # a mesma conta do resto do site
    di = curva_di_mensal()
    cambio = var12(sgs(1))
    spread = monetario(20783)
    ib = ibov_diario()
    bolsa = -var12(ib)
    vol = mes(vol_realizada(ib, 63))
    conc = monetario(20631)
    ipc = ipca_indice()
    real_conc = (conc / ipc).dropna()
    c3 = real_conc.rolling(3).sum()
    credito = -(c3 / c3.shift(12) - 1) * 100
    return pd.DataFrame({"juro_real": real, "juro_2a": di.get("di2"), "cambio": cambio, "spread": spread,
                         "bolsa": bolsa, "volatilidade": vol, "credito": credito}).sort_index()


def _conhecido(X: pd.DataFrame, c: dict, minimo_z: int) -> tuple[pd.DataFrame, pd.Series]:
    """Os z e o índice como seriam conhecidos no fim de cada mês, para os testes de previsão: o componente que só sai depois
    do mês entra atrasado em `atraso_divulgacao` meses (config). Sem isso o teste usaria dado que ainda não existia."""
    comps = c["componentes"]
    ult = X.index.max()
    X = pd.DataFrame({k["chave"]: X[k["chave"]].shift(k.get("atraso_divulgacao", 0)) for k in comps})
    Z = X.apply(lambda s: z_expandido(s.dropna(), minimo_z).reindex(X.index))
    idx, _ = composto(Z, {k["chave"]: k["peso"] for k in comps}, c["minimo_componentes"])
    return Z.loc[idx.first_valid_index():ult] if idx.notna().any() else Z.iloc[0:0], idx


def variacao_comparavel(Z: pd.DataFrame, pesos: dict, minimo: int, meses: int = 3) -> float | None:
    """Variação do índice em `meses` até o último mês, só com os componentes que existem nos dois meses. No mês em curso faltam os que
    ainda não saíram: em dez/2026 o estresse fiscal subia 0,10 na conta simples e caía 0,11 com os mesmos componentes."""
    idx, _ = composto(Z, pesos, minimo)
    ult = idx.last_valid_index()
    if ult is None or ult - meses not in Z.index:
        return None
    par = Z.loc[[ult - meses, ult]].dropna(axis=1)
    if par.shape[1] < minimo:
        return None
    w = pd.Series(pesos)[par.columns]
    antes, agora = (par * w).sum(axis=1) / w.sum()
    return float(agora - antes)


def _composto_completo(nome: str, X: pd.DataFrame, c: dict, minimo_z: int) -> dict:
    """Padroniza, compõe, decompõe e testa a sensibilidade de um índice. Devolve o dicionário da página e a série."""
    comps = [k["chave"] for k in c["componentes"]]
    X = X.reindex(columns=comps)
    Z = X.apply(lambda s: z_expandido(s.dropna(), minimo_z).reindex(X.index))
    pesos = {k["chave"]: k["peso"] for k in c["componentes"]}
    idx, n = composto(Z, pesos, c["minimo_componentes"])
    Z = Z.loc[idx.first_valid_index():] if idx.notna().any() else Z.iloc[0:0]
    X = X.loc[Z.index]
    idx, n = idx.loc[Z.index], n.loc[Z.index]
    sens = sensibilidade(Z, c["minimo_componentes"], completos=int((Z.index < pd.Period(hoje_brasilia(), "M")).sum()))
    contr = contribuicoes(Z, pesos)
    ult = idx.last_valid_index()
    estab = {}
    for comp in comps:
        par = pd.concat([Z[comp], idx], axis=1, sort=True).dropna()
        if len(par) >= 48:
            meio = len(par) // 2
            estab[comp] = [_r(par.iloc[:meio].corr().iloc[0, 1], 2), _r(par.iloc[meio:].corr().iloc[0, 1], 2)]
    return {
        "serie": idx,
        "out": {
            "nome": c["nome"], "versao": c["versao"], "frequencia": c["frequencia"],
            "componentes": [{**k, "ultimo_valor": _r(X[k["chave"]].dropna().iloc[-1], 3) if X[k["chave"]].notna().any() else None,
                             "ultima_data": str(X[k["chave"]].last_valid_index()) if X[k["chave"]].notna().any() else None,
                             "z": _r(Z.loc[ult, k["chave"]], 2) if ult is not None else None,
                             "contribuicao": _r(contr.loc[ult, k["chave"]], 3) if ult is not None else None,
                             "desde": str(X[k["chave"]].first_valid_index()) if X[k["chave"]].notna().any() else None,
                             "estabilidade": estab.get(k["chave"])} for k in c["componentes"]],
            "indice": sd_mes(idx), "n_componentes": sd_mes(n.where(idx.notna()), 0),
            "faixa": {"d": [str(i) + "-01" for i in Z.index], "p10": [_r(v, 3) for v in sens["p10"]], "p90": [_r(v, 3) for v in sens["p90"]]},
            "mesmo_sinal_pct": _r(sens["mesmo_sinal_pct"], 0), "sorteios": sens["sorteios"],
            "z": {"colunas": ["mes", *comps], "linhas": [[str(i) + "-01", *[_r(v, 3) for v in r]] for i, r in zip(Z.index, Z.to_numpy())]},
            "pesos": pesos, "minimo_componentes": c["minimo_componentes"],
            "ultimo": {"mes": str(ult) if ult is not None else None, "valor": _r(idx.loc[ult], 2) if ult is not None else None,
                       "variacao_3m": _r(variacao_comparavel(Z, pesos, c["minimo_componentes"]), 2),
                       "percentil": percentil(idx), "n": int(n.loc[ult]) if ult is not None else None,
                       "mes_em_curso": bool(ult is not None and ult == pd.Period(hoje_brasilia(), "M"))},
            "picos": picos(idx), "vales": [[d, v] for d, v in picos(-idx)],
            "desde": str(idx.first_valid_index()) if idx.notna().any() else None,
        },
    }


def icf() -> dict:
    """Índice de condições financeiras do Brasil (pesos iguais), variante por componentes principais e teste de previsão do IBC-Br fora da amostra."""
    C = cfg()
    c = C["indicadores"]["icf"]
    X = componentes_icf()
    r = _composto_completo("icf", X, c, C["janela_minima_meses"])
    idx = r["serie"]
    out = r["out"]
    # variante por componentes principais
    Z = pd.DataFrame({k: v for k, v in zip(out["z"]["colunas"][1:], np.array([l[1:] for l in out["z"]["linhas"]], float).T)},
                     index=pd.PeriodIndex([l[0][:7] for l in out["z"]["linhas"]], freq="M"))
    pca, hist, resumo = pca_expandido(Z)
    out["pca"] = {"versao": c.get("versao_pca", c["versao"]), "indice": sd_mes(pca), "historico_cargas": hist, "atual": resumo, "colunas": list(Z.columns),
                  "correlacao_com_pesos_iguais": _r(pd.concat([pca, idx], axis=1, sort=True).dropna().corr().iloc[0, 1], 2)}
    # validação fora da amostra: o ICF ajuda a prever o crescimento do IBC-Br 6 meses à frente?
    ib = sgs_mes(24364)
    m3 = ib.rolling(3).mean()
    g = (m3 / m3.shift(12) - 1) * 100
    conhecido = g.shift(2)                                  # IBC-Br sai cerca de 45 dias depois do mês
    Z_c, idx_c = _conhecido(X, c, C["janela_minima_meses"])
    out["validacao"] = {"alvo": "crescimento do IBC-Br (média de 3 meses sobre um ano antes), 6 meses à frente",
                        "referencia": "autorregressivo: constante + último crescimento conhecido (2 meses antes)",
                        "pesos_iguais": oos(g, pd.DataFrame({"g": conhecido}), idx_c, 6, defasagem=2),
                        "pca": oos(g, pd.DataFrame({"g": conhecido}), pca_expandido(Z_c)[0], 6, defasagem=2)}
    out["comparacoes"] = []
    return out


def comparar_icf_site(out: dict, cf_site: dict | None) -> None:
    """Correlação com o índice semanal de condições financeiras que o site já mostra (média mensal), quando disponível."""
    if not cf_site or not cf_site.get("linhas") or not out.get("indice", {}).get("d"):
        return
    df = pd.DataFrame(cf_site["linhas"], columns=cf_site["colunas"])
    s = pd.Series(pd.to_numeric(df.indice, errors="coerce").values, index=pd.to_datetime(df.data))
    s = mes(s, "mean")
    ip = pd.Series(out["indice"]["v"], index=pd.PeriodIndex([d[:7] for d in out["indice"]["d"]], freq="M"))
    par = pd.concat([ip, s], axis=1, sort=True).dropna()
    if len(par) >= 24:
        out["comparacoes"].append({"nome": "Índice semanal de condições financeiras do site (média do mês; 6 componentes, inclui fatores externos)",
                                   "correlacao": _r(par.corr().iloc[0, 1], 2), "meses": int(len(par)), "desde": str(par.index[0])})


# ================================================================== 2. estresse fiscal
def componentes_fiscal() -> pd.DataFrame:
    """Componentes do índice de estresse fiscal por mês: revisões do Focus, custo de emissão, juro real longo e inclinação. Maior = mais estresse."""
    di = curva_di_mensal()
    selic12 = sgs_mes(432, "mean").rolling(12).mean()
    custo = custo_emissao_dpmfi()
    return pd.DataFrame({
        "rev_dlsp": focus_anual_revisao("Dívida líquida do setor público"),
        "rev_dbgg": focus_anual_revisao("Dívida bruta do governo geral"),
        "rev_primario": -focus_anual_revisao("Resultado primário"),
        "custo_emissao": custo - selic12,
        "juro_real_longo": ntnb10_mensal(),
        "inclinacao": di.get("di10") - di.get("di1") if len(di) else None,
    }).sort_index()


def estresse_fiscal() -> dict:
    """Índice de estresse fiscal (pesos iguais) e teste de previsão da variação da dívida bruta em 12 meses."""
    C = cfg()
    c = C["indicadores"]["fiscal"]
    X = componentes_fiscal()
    out = _composto_completo("fiscal", X, c, C["janela_minima_meses"])["out"]
    _, idx = _conhecido(X, c, C["janela_minima_meses"])
    dbgg = sgs_mes(13762)
    alvo = dbgg - dbgg.shift(12)                             # variação da dívida bruta em 12 meses
    conhecido = alvo.shift(2)
    out["validacao"] = {"alvo": "variação da dívida bruta do governo geral (% do PIB) nos 12 meses seguintes",
                        "referencia": "autorregressivo: constante + variação em 12 meses conhecida (2 meses antes)",
                        "pesos_iguais": oos(alvo, pd.DataFrame({"g": conhecido}), idx, 12, defasagem=2)}
    out["comparacoes"] = []
    return out


# ================================================================== 3. surpresas
def _surpresa_modelo(x: pd.Series, ordem: int = 2, minimo: int = 36) -> pd.Series:
    """Erro de previsão de um modelo autorregressivo reestimado a cada mês com os dados até o mês anterior."""
    x = x.dropna()
    v = x.to_numpy(float)
    out = {}
    for t in range(minimo + ordem, len(v)):
        y = v[ordem:t]
        X = np.column_stack([np.ones(len(y)), *[v[ordem - L:t - L] for L in range(1, ordem + 1)]])
        b = np.linalg.lstsq(X, y, rcond=None)[0]
        prev = b @ np.r_[1.0, [v[t - L] for L in range(1, ordem + 1)]]
        out[x.index[t]] = v[t] - prev
    return pd.Series(out, dtype=float)


def _padroniza_erros(e: pd.Series, minimo: int = 24) -> pd.Series:
    """Erro ÷ desvio-padrão dos erros ANTERIORES (o próprio mês não entra na régua)."""
    s = e.expanding(minimo).std().shift(1)
    return e / s


def surpresas() -> dict:
    """Surpresas de inflação (contra o Focus) e de atividade, emprego e fiscal (contra um modelo simples), padronizadas e com peso que cai pela
    metade a cada 3 meses."""
    C = cfg()
    c = C["indicadores"]["surpresas"]
    meia = c["meia_vida_meses"]
    itens = {}
    # atividade
    ib = sgs_mes(24364)
    itens["IBC-Br"] = ("atividade", 1, (ib / ib.shift(1) - 1) * 100)
    a = ler("atividade_ibge.csv")
    for nome, curto in (("Produção industrial (PIM)", "Produção industrial"), ("Vendas no varejo (PMC)", "Varejo"), ("Volume de serviços (PMS)", "Serviços")):
        g = a[a.pesquisa == nome]
        s = mes(pd.Series(g.indice_sa.astype(float).values, index=pd.to_datetime(g.data)))
        itens[curto] = ("atividade", 1, (s / s.shift(1) - 1) * 100)
    # emprego
    u = sgs_mes(24369)
    itens["Desocupação (PNAD)"] = ("emprego", -1, u - u.shift(12))
    cg = sgs_mes(28763)
    cg = cg[cg.index >= pd.Period("2010-01", "M")]
    liq = cg.diff()
    itens["Empregos formais (Caged)"] = ("emprego", 1, liq - liq.shift(12))
    # fiscal
    nf = sgs_mes(5793)
    itens["Resultado primário (NFSP 12 meses)"] = ("fiscal", -1, nf.diff())
    tab_ult = []
    padr = {}
    for nome, (cat, sinal, x) in itens.items():
        e = _surpresa_modelo(x)
        zs = _padroniza_erros(e) * sinal
        padr[nome] = (cat, zs)
        if zs.notna().any():
            k = zs.last_valid_index()
            tab_ult.append({"serie": nome, "categoria": cat, "mes": str(k), "erro": _r(e.loc[k], 3), "padronizada": _r(zs.loc[k], 2), "fonte": "modelo"})
    # inflação contra o consenso do Focus (pesquisa mensal antes da divulgação)
    import macro_painel
    sg = ler("bcb_sgs.csv")
    sp = macro_painel.surpresas(sg)
    infl = {}
    if sp.get("linhas"):
        df = pd.DataFrame(sp["linhas"], columns=sp["colunas"])
        for ind, g in df.groupby("indicador"):
            e = pd.Series(g.surpresa.astype(float).values, index=pd.PeriodIndex(g.mes.str[:7], freq="M"))
            zs = e / e.expanding(12).std().shift(1)
            infl[ind] = zs
            padr[f"{ind} (Focus)"] = ("inflacao", zs)
            if zs.notna().any():
                k = zs.last_valid_index()
                tab_ult.append({"serie": f"{ind} (Focus)", "categoria": "inflacao", "mes": str(k), "erro": _r(e.loc[k], 3), "padronizada": _r(zs.loc[k], 2), "fonte": "consenso"})
    cats = {}
    for cat in ("inflacao", "atividade", "emprego", "fiscal"):
        cols = [z for k, (cc, z) in padr.items() if cc == cat]
        if not cols:
            continue
        mm = pd.concat(cols, axis=1, sort=True).mean(axis=1).dropna().sort_index()
        ind = mm.ewm(halflife=meia).mean()
        cats[cat] = {"indice": sd_mes(ind, 2), "ultimo": _r(ind.iloc[-1], 2) if len(ind) else None, "mes": str(ind.index[-1]) if len(ind) else None,
                     "percentil": percentil(ind), "desde": str(ind.index[0]) if len(ind) else None,
                     "fonte": "consenso" if cat == "inflacao" else "modelo"}
    # checagem: a surpresa de modelo do IPCA concorda com a do Focus no período comum?
    checagem = None
    if "IPCA" in infl:
        mod = _padroniza_erros(_surpresa_modelo(sgs_mes(433), ordem=2, minimo=36))
        par = pd.concat([infl["IPCA"], mod], axis=1, sort=True).dropna()
        if len(par) >= 24:
            checagem = {"correlacao": _r(par.corr().iloc[0, 1], 2), "meses": int(len(par)), "desde": str(par.index[0])}
    return {"nome": c["nome"], "versao": c["versao"], "categorias": cats, "ultimas": sorted(tab_ult, key=lambda r: (r["categoria"], r["serie"])),
            "meia_vida_meses": meia, "checagem_ipca_modelo_vs_focus": checagem}


# ================================================================== 4. regimes
NOMES_REG = {(1, -1): "Recuperação", (1, 1): "Aquecimento", (-1, 1): "Estagflação", (-1, -1): "Desaceleração"}
PAISES_REG = {"Brasil": "BR", "EUA": "US", "China": "CN", "Alemanha": "DE", "Japão": "JP"}


def _regime_pais(cli: pd.Series, inf: pd.Series, lim_a: float, lim_i: float, persistencia: int) -> pd.DataFrame:
    """Regime de cada mês (recuperação, aquecimento, estagflação ou desaceleração) pelo CLI e pela inflação em 3 meses; só muda depois de
    repetir por persistencia meses."""
    # calendário completo: o CPI dos EUA de out/2025 nunca saiu, e contar linhas compararia meses errados. A média de 3 meses
    # aceita um mês ausente no meio da série; o mês sem inflação continua fora do histórico.
    inf = inf.reindex(pd.period_range(inf.index.min(), inf.index.max(), freq="M"))
    cli = cli.reindex(pd.period_range(cli.index.min(), cli.index.max(), freq="M"))
    inf3 = inf.rolling(3, min_periods=2).mean()
    d = pd.DataFrame({"cli": cli, "dcli": cli - cli.shift(3), "inf": inf, "dinf": inf3 - inf3.shift(3)}).dropna()
    d["bruto"] = [NOMES_REG[(1 if a >= 0 else -1, 1 if b >= 0 else -1)] for a, b in zip(d.dcli, d.dinf)]
    d["incerto"] = (d.dcli.abs() < lim_a) | (d.dinf.abs() < lim_i)
    reg, atual, cand, cont = [], None, None, 0
    for b, inc in zip(d.bruto, d.incerto):
        if atual is None:
            atual = b
        elif b != atual and not inc:
            cont = cont + 1 if b == cand else 1
            cand = b
            if cont >= persistencia:
                atual, cont = b, 0
        else:
            cont, cand = 0, None
        reg.append(atual)
    d["regime"] = reg
    return d


def regimes() -> dict:
    """Regimes por país: situação atual, histórico, chance de mudar no mês seguinte e retorno das classes de ativo no Brasil em cada regime."""
    C = cfg()
    c = C["indicadores"]["regimes"]
    cli = ler("oecd_cli.csv")
    inf = inflacao_paises()
    paises, hist, trans, ret = [], {}, {}, {}
    for pais, cod in PAISES_REG.items():
        a = cli[cli.pais == pais]
        b = inf[inf.pais == cod]
        if a.empty or b.empty:
            continue
        sa = pd.Series(a.cli.astype(float).values, index=pd.PeriodIndex(a.mes.str[:7], freq="M"))
        sb = pd.Series(b.inflacao.astype(float).values, index=pd.PeriodIndex(b.mes.str[:7], freq="M"))
        d = _regime_pais(sa, sb, c["limiar_atividade"], c["limiar_inflacao"], c["persistencia_meses"])
        d = d[d.index >= pd.Period(c["desde"], "M")]
        if d.empty:
            continue
        u = d.iloc[-1]
        dur = 1
        for r in reversed(d.regime.tolist()[:-1]):
            if r != u.regime:
                break
            dur += 1
        paises.append({"pais": pais, "mes": str(d.index[-1]), "cli": _r(u.cli, 2), "dcli": _r(u.dcli, 2), "inflacao": _r(u.inf, 2), "dinf": _r(u.dinf, 2),
                       "bruto": u.bruto, "incerto": bool(u.incerto), "regime": u.regime, "meses_no_regime": dur})
        hist[pais] = {"d": [str(i) for i in d.index], "reg": list(d.regime), "incerto": [bool(x) for x in d.incerto]}
        nomes = list(NOMES_REG.values())
        mat = pd.crosstab(pd.Categorical(d.regime[:-1].values, nomes), pd.Categorical(d.regime[1:].values, nomes), dropna=False)
        prob = mat.div(mat.sum(axis=1).replace(0, np.nan), axis=0) * 100
        dur_med = {}
        runs = (d.regime != d.regime.shift()).cumsum()
        for nome in nomes:
            tam = d.groupby(runs).regime.agg(["first", "size"])
            t = tam[tam["first"] == nome]["size"]
            dur_med[nome] = _r(t.mean(), 1) if len(t) else None
        trans[pais] = {"regimes": nomes, "prob": [[_r(v, 0) for v in row] for row in prob.to_numpy()], "contagem": mat.to_numpy().tolist(),
                       "duracao_media": dur_med, "meses": int(len(d))}
        if pais == "Brasil":
            R = retornos_mensais()
            conhecido = d.regime.shift(c["defasagem_publicacao_meses"])
            tab = []
            for reg in nomes:
                meses = conhecido[conhecido == reg].index
                linha = {"regime": reg, "meses": int(len(meses)), "ativos": {}}
                for at in R.columns:
                    rr = R[at].reindex(meses).dropna()
                    cc = R["CDI"].reindex(rr.index)
                    if len(rr) < 12:
                        linha["ativos"][at] = None
                        continue
                    anual = (np.prod(1 + rr / 100) ** (12 / len(rr)) - 1) * 100
                    exc = (np.prod(1 + rr / 100) / np.prod(1 + cc / 100)) ** (12 / len(rr)) * 100 - 100
                    linha["ativos"][at] = {"anual": _r(anual, 1), "sobre_cdi": _r(exc, 1), "n": int(len(rr))}
                tab.append(linha)
            ret = {"pais": "Brasil", "ativos": list(R.columns), "tabela": tab}
    return {"nome": c["nome"], "versao": c["versao"], "paises": paises, "historico": hist, "transicoes": trans, "retornos": ret,
            "parametros": {k: c[k] for k in ("limiar_atividade", "limiar_inflacao", "persistencia_meses", "defasagem_publicacao_meses", "desde")}}


# ================================================================== 5. aversão ao risco e pressão inflacionária
def aversao_risco() -> dict:
    """Índice semanal de aversão a risco: VIX, spread de crédito e volatilidade do Ibovespa e do dólar, comparado ao índice do Fed de St. Louis."""
    C = cfg()
    c = C["indicadores"]["aversao"]
    e = ler("externo_fred.csv")

    def fr(cod):
        g = e[e.codigo == cod]
        s = pd.Series(pd.to_numeric(g.valor, errors="coerce").values, index=pd.to_datetime(g.data)).dropna().sort_index()
        return s[~s.index.duplicated(keep="last")]
    ib = ibov_diario()
    pt = sgs(1)
    pt = pt[~pt.index.duplicated(keep="last")]
    X = pd.DataFrame({"vix": fr("VIXCLS"), "vol_ibov": vol_realizada(ib, 21), "vol_cambio": vol_realizada(pt, 21),
                      "credito_eua": fr("DBAA") - fr("DGS10")})
    fim = X.dropna(how="all").index.max()  # a semana em curso leva a data do último dado, não a da sexta que ainda não chegou
    X = X.resample("W-FRI").last()
    X = X[X.index >= pd.Timestamp("2000-01-01")]
    comps = [k["chave"] for k in c["componentes"]]
    Z = X[comps].apply(lambda s: z_expandido(s.dropna(), c["janela_minima_semanas"]).reindex(X.index))
    pesos = {k["chave"]: k["peso"] for k in c["componentes"]}
    idx, n = composto(Z, pesos, c["minimo_componentes"])
    idx = idx.dropna()
    contr = contribuicoes(Z, pesos)
    ult = idx.index[-1] if len(idx) else None
    comp = []
    st = fr("STLFSI4").resample("W-FRI").last()
    par = pd.concat([idx, st], axis=1, sort=True).dropna()
    if len(par) >= 104:
        comp.append({"nome": "Índice de estresse financeiro do Fed de St. Louis (STLFSI4)", "correlacao": _r(par.corr().iloc[0, 1], 2), "semanas": int(len(par)), "desde": str(par.index[0])[:10]})
    datas = [min(d, fim).strftime("%Y-%m-%d") for d in idx.index]
    return {"nome": c["nome"], "versao": c["versao"], "frequencia": c["frequencia"],
            "indice": {"d": datas, "v": [_r(v, 2) for v in idx.values]},
            "componentes": [{**k, "z": _r(Z.loc[ult, k["chave"]], 2) if ult is not None else None,
                             "contribuicao": _r(contr.loc[ult, k["chave"]], 3) if ult is not None else None,
                             "ultimo_valor": _r(X[k["chave"]].dropna().iloc[-1], 2)} for k in c["componentes"]],
            "ultimo": {"data": datas[-1] if datas else None, "valor": _r(idx.iloc[-1], 2) if len(idx) else None, "percentil": percentil(idx),
                       "variacao_4s": _r(idx.iloc[-1] - idx.iloc[-5], 2) if len(idx) > 5 else None},
            "picos": [[d[:10], v] for d, v in picos(idx, 5, 26)], "comparacoes": comp, "desde": datas[0] if datas else None}


def componentes_pressao() -> pd.DataFrame:
    """Componentes do índice de pressão inflacionária por mês: núcleos, serviços e Focus contra a meta, difusão, commodities e dólar."""
    nuc = pd.concat([sgs_mes(c) for c in NUCLEOS], axis=1, sort=True).mean(axis=1).sort_index()
    n3 = ((1 + nuc / 100).rolling(3).apply(np.prod, raw=True) ** 4 - 1) * 100
    meta = pd.Series([meta_ano(p.year) for p in n3.index], index=n3.index, dtype=float)
    serv = sgs_mes(10844)
    serv12 = ((1 + serv / 100).rolling(12).apply(np.prod, raw=True) - 1) * 100
    meta_s = pd.Series([meta_ano(p.year) for p in serv12.index], index=serv12.index, dtype=float)
    icbr = sgs_mes(27574)
    f12 = focus_12m("IPCA")
    meta_f = pd.Series([meta_ano(p.year + 1) for p in f12.index], index=f12.index, dtype=float)
    return pd.DataFrame({"nucleos": n3 - meta, "difusao": sgs_mes(21379).rolling(3).mean(), "servicos": serv12 - meta_s,
                         "commodities": (icbr / icbr.shift(12) - 1) * 100, "cambio": var12(sgs(1)),
                         "expectativas": f12 - meta_f}).sort_index()


def pressao_inflacionaria() -> dict:
    """Índice de pressão inflacionária (pesos iguais) e teste de previsão da inflação dos 6 meses seguintes."""
    C = cfg()
    c = C["indicadores"]["pressao"]
    X = componentes_pressao()
    out = _composto_completo("pressao", X, c, C["janela_minima_meses"])["out"]
    _, idx = _conhecido(X, c, C["janela_minima_meses"])
    i = sgs_mes(433)
    p12 = ((1 + i / 100).rolling(12).apply(np.prod, raw=True) - 1) * 100
    # alvo: inflação em 12 meses daqui a 6 meses menos a última conhecida (IPCA do mês sai no mês seguinte)
    conhecido = p12.shift(1)
    alvo = p12 - p12.shift(7)                                # p12(t+6) − p12(t−1), alinhado em t+6
    base = pd.DataFrame({"d": conhecido - conhecido.shift(6)})
    v = oos(alvo, base, idx, 6, defasagem=1)
    if v:
        # passeio aleatório: prevê variação zero
        df = pd.concat([alvo.shift(-6), idx], axis=1, sort=True).dropna()
        df = df[df.index >= pd.Period(v["desde"], "M")]
        v["rmse_passeio"] = _r(math.sqrt((df.iloc[:, 0] ** 2).mean()), 3) if len(df) else None
    out["validacao"] = {"alvo": "variação do IPCA em 12 meses nos 6 meses seguintes (contra o último dado conhecido)",
                        "referencia": "autorregressivo: constante + variação dos 6 meses anteriores; também o passeio aleatório (variação zero)",
                        "pesos_iguais": v}
    out["comparacoes"] = []
    return out


# ================================================================== registro de valores publicados
def registrar(res: dict, caminho: Path = PUBLICADOS, hoje: str | None = None, ultimos: int = 3) -> int:
    """Acrescenta ao CSV os valores das últimas `ultimos` datas de cada índice que são novos ou mudaram (nada é apagado).
    Guarda as versões publicadas para que revisões dos dados de origem fiquem registradas."""
    hoje = hoje or hoje_brasilia().isoformat()
    linhas = []
    for chave, bloco in (("icf", res.get("icf")), ("icf_pca", (res.get("icf") or {}).get("pca")), ("fiscal", res.get("fiscal")),
                         ("aversao", res.get("aversao")), ("pressao", res.get("pressao"))):
        if not bloco or not (bloco.get("indice") or {}).get("d"):
            continue
        versao = bloco.get("versao") or (res.get(chave) or res.get("icf") or {}).get("versao", "")
        s = bloco["indice"]
        for d, v in list(zip(s["d"], s["v"]))[-ultimos:]:
            linhas.append({"data_calculo": hoje, "indicador": chave, "versao": versao, "referencia": d, "valor": v})
    for cat, b in ((res.get("surpresas") or {}).get("categorias") or {}).items():
        for d, v in list(zip(b["indice"]["d"], b["indice"]["v"]))[-ultimos:]:
            linhas.append({"data_calculo": hoje, "indicador": f"surpresas_{cat}", "versao": res["surpresas"].get("versao", ""), "referencia": d, "valor": v})
    if not linhas:
        return 0
    novo = pd.DataFrame(linhas)
    if caminho.exists():
        ant = pd.read_csv(caminho, dtype=str)
        ult = ant.drop_duplicates(["indicador", "versao", "referencia"], keep="last").set_index(["indicador", "versao", "referencia"]).valor
        def mudou(r):
            k = (r.indicador, str(r.versao), r.referencia)
            if k not in ult.index:
                return True
            a = pd.to_numeric(ult.loc[k], errors="coerce")
            return r.valor is None or pd.isna(a) or abs(float(a) - float(r.valor)) > 0.005
        novo = novo[novo.apply(mudou, axis=1)]
    if novo.empty:
        return 0
    caminho.parent.mkdir(parents=True, exist_ok=True)
    novo.to_csv(caminho, mode="a", header=not caminho.exists(), index=False)
    return int(len(novo))


def historico_publicado(caminho: Path = PUBLICADOS) -> dict:
    if not caminho.exists():
        return {"linhas": 0}
    d = pd.read_csv(caminho, dtype=str)
    return {"linhas": int(len(d)), "desde": d.data_calculo.min(), "revisoes": int(d.duplicated(["indicador", "versao", "referencia"]).sum())}


# ================================================================== montagem
def montar(cf_site: dict | None = None, gravar: bool = False) -> dict:
    """Calcula todos os indicadores próprios; o que falhar vira aviso. Com gravar, guarda os valores do dia em dados/indicadores/publicados.csv."""
    FALHAS.clear()
    C = cfg()
    res = {
        "icf": seguro("ICF-BR", icf),
        "fiscal": seguro("estresse fiscal", estresse_fiscal),
        "surpresas": seguro("surpresas", surpresas),
        "regimes": seguro("regimes", regimes),
        "aversao": seguro("aversão ao risco", aversao_risco),
        "pressao": seguro("pressão inflacionária", pressao_inflacionaria),
    }
    if res["icf"]:
        seguro("comparação com o ICF do site", comparar_icf_site, res["icf"], cf_site)
    if gravar:
        res["gravados_hoje"] = seguro("registro dos valores publicados", registrar, res) or 0
    res["publicados"] = historico_publicado()
    res["cfg"] = {k: C[k] for k in ("versao_biblioteca", "janela_minima_meses", "historico_versoes", "nao_implementados", "conceitos",
                                    "entenda", "formulas", "referencias", "limitacoes", "codigo", "notas") if k in C}
    res["cfg"]["indicadores"] = {k: {kk: vv for kk, vv in v.items() if kk not in ("componentes",)} for k, v in C["indicadores"].items()}
    res["gerado_com"] = hoje_brasilia().isoformat()
    res["falhas"] = list(FALHAS)
    return res


if __name__ == "__main__":
    import time
    t0 = time.time()
    r = montar()
    for k, v in r.items():
        if isinstance(v, dict):
            print(k, "ok" if v else "FALHOU", len(json.dumps(v, default=str)) // 1000, "kB")
    print("ICF:", (r["icf"] or {}).get("ultimo"), (r["icf"] or {}).get("validacao"))
    print("Fiscal:", (r["fiscal"] or {}).get("ultimo"), (r["fiscal"] or {}).get("validacao"))
    print("Pressão:", (r["pressao"] or {}).get("ultimo"), (r["pressao"] or {}).get("validacao"))
    print("Aversão:", (r["aversao"] or {}).get("ultimo"), (r["aversao"] or {}).get("comparacoes"))
    print("Surpresas:", {k: (v["ultimo"], v["mes"]) for k, v in ((r["surpresas"] or {}).get("categorias") or {}).items()}, (r["surpresas"] or {}).get("checagem_ipca_modelo_vs_focus"))
    print("Regimes:", [(p["pais"], p["regime"], p["incerto"]) for p in (r["regimes"] or {}).get("paises", [])])
    print("falhas:", FALHAS, f"{time.time() - t0:.1f}s")
