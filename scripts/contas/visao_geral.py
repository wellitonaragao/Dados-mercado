"""Visão geral do mercado (etapa 02): monitor de indicadores, mapa de calor, "O que mudou?" e extremos históricos.

Tudo sai das séries que o projeto já coleta (dados/ e data/) e de cálculos que o site já faz (curva de DI em prazos
fixos e juro real/inflação implícita das NTN-B, no bloco "macro"). Nada é baixado aqui.

Regras (config/visao_geral.json):
- Variações: no dia (pregão anterior), em 1 semana, em 1 mês e no ano (contra o último dado do ano anterior). Só as
  que fazem sentido para a frequência da série: uma série mensal não tem variação "no dia" nem "na semana".
- Juros, spreads e expectativas variam em pontos-base (bps); preços, em %; índices de nível (VIX, NFCI), em pontos.
- Percentil: posição do último valor entre os valores da série nos últimos N anos (padrão 10). Séries com menos de
  `historico_minimo_anos` não entram nos extremos; expectativas do Focus não têm percentil.
- "O que mudou?": frases montadas só com números e regras fixas, cada uma com a regra que a gerou. Nunca atribuem causa.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import math
from datetime import date, datetime

import pandas as pd

from comum import avisar

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "dados"
CONFIG = RAIZ / "config" / "visao_geral.json"
TOLERANCIA = {"diária": 6, "semanal": 11, "mensal": 75}  # dias até o dado ser considerado atrasado


def cfg() -> dict:
    return json.loads(CONFIG.read_text(encoding="utf-8"))


# ------------------------------------------------------------------ leitura das séries
def _serie(datas, valores) -> pd.Series:
    s = pd.Series(pd.to_numeric(pd.Series(list(valores)), errors="coerce").values, index=pd.to_datetime(pd.Series(list(datas))))
    s = s[~s.index.isna()].dropna()
    return s[~s.index.duplicated(keep="last")].sort_index()


def _de_tab(t: dict, col: str) -> pd.Series:
    if not t or col not in (t.get("colunas") or []):
        return pd.Series(dtype=float)
    df = pd.DataFrame(t["linhas"], columns=t["colunas"])
    return _serie(df["data"], df[col])


class Fontes:
    """Lê cada arquivo uma vez só."""

    def __init__(self, macro: dict | None = None, pasta: Path = DADOS):
        self.macro, self.pasta, self._cache = macro or {}, pasta, {}

    def _csv(self, rel: str, **kw) -> pd.DataFrame:
        if rel not in self._cache:
            p = self.pasta / rel
            self._cache[rel] = pd.read_csv(p, **kw) if p.exists() else pd.DataFrame()
        return self._cache[rel]

    def serie(self, origem: dict, ano_base: int | None = None) -> tuple[pd.Series, str]:
        """(série, rótulo do ano para expectativas anuais)."""
        if "sgs" in origem:
            d = self._csv("macro/bcb_sgs.csv", dtype={"data": str})
            g = d[d.codigo == origem["sgs"]] if len(d) else d
            return (_serie(g.data, g.valor) if len(g) else pd.Series(dtype=float)), ""
        if "fred" in origem:
            d = self._csv("macro/externo_fred.csv", dtype={"data": str, "codigo": str})
            g = d[d.codigo == origem["fred"]] if len(d) else d
            return (_serie(g.data, g.valor) if len(g) else pd.Series(dtype=float)), ""
        if "global" in origem:
            d = self._csv("macro/mercados_globais.csv", dtype={"data": str})
            t = origem["global"]
            return (_serie(d.data, d[t]) if t in d else pd.Series(dtype=float)), ""
        if "macro" in origem:
            return _de_tab(self.macro.get(origem["macro"]) or {}, origem["col"]), ""
        if "focus_anual" in origem:
            d = self._csv("macro/focus_anuais.csv", dtype={"data": str})
            if d.empty:
                return pd.Series(dtype=float), ""
            g = d[d.indicador == origem["focus_anual"]]
            base = ano_base or int(g.data.max()[:4])
            ano = base + int(origem.get("ano", 0))
            g = g[g.ano.astype(int) == ano].drop_duplicates("data", keep="last")
            return _serie(g.data, g.mediana), str(ano)
        if "focus_12m" in origem:
            d = self._csv("macro/focus_inflacao_12m.csv", dtype={"data": str})
            g = d[d.indicador == origem["focus_12m"]].drop_duplicates("data", keep="last") if len(d) else d
            return (_serie(g.data, g.mediana) if len(g) else pd.Series(dtype=float)), ""
        raise ValueError(f"origem desconhecida: {origem}")


# ------------------------------------------------------------------ cálculos (testados em testes/test_visao_geral.py)
def ref_ate(s: pd.Series, quando: pd.Timestamp, folga_dias: int | None = None):
    """Último ponto até `quando`; None se não houver ou se estiver mais de `folga_dias` antes de `quando`."""
    a = s[s.index <= quando]
    if a.empty:
        return None
    if folga_dias is not None and (quando - a.index[-1]).days > folga_dias:
        return None
    return a.index[-1], float(a.iloc[-1])


def variacao(v: float, ref: float | None, tipo: str) -> float | None:
    """Taxas e spreads em bps; preços em %; índices de nível em pontos."""
    if ref is None or v is None:
        return None
    if tipo == "taxa":
        return (v - ref) * 100
    if tipo == "preco":
        return None if ref == 0 else (v / ref - 1) * 100
    return v - ref


def variacoes(s: pd.Series, tipo: str, freq: str) -> dict:
    """Variações no dia, na semana, no mês e no ano, conforme a frequência da série."""
    out = {"d": None, "s": None, "m": None, "a": None}
    if s.empty:
        return out
    t, v = s.index[-1], float(s.iloc[-1])
    if freq == "diária" and len(s) >= 2 and (t - s.index[-2]).days <= 7:
        out["d"] = variacao(v, float(s.iloc[-2]), tipo)
    if freq in ("diária", "semanal"):
        r = ref_ate(s, t - pd.Timedelta(days=7), folga_dias=7)
        out["s"] = variacao(v, r[1] if r else None, tipo)
    r = ref_ate(s, t - pd.DateOffset(months=1), folga_dias=10 if freq != "mensal" else 40)
    out["m"] = variacao(v, r[1] if r else None, tipo)
    r = ref_ate(s, pd.Timestamp(t.year - 1, 12, 31), folga_dias=10 if freq != "mensal" else 40)
    out["a"] = variacao(v, r[1] if r else None, tipo)
    return out


def percentil(s: pd.Series, anos: int = 10) -> tuple[float | None, float]:
    """(percentil do último valor na janela, anos de histórico usados). Empates contam pela metade."""
    if s.empty:
        return None, 0.0
    t, v = s.index[-1], float(s.iloc[-1])
    w = s[s.index > t - pd.DateOffset(years=anos)]
    if len(w) < 20:
        return None, 0.0
    p = ((w < v).sum() + 0.5 * (w == v).sum()) / len(w) * 100
    return float(p), round((w.index[-1] - w.index[0]).days / 365.25, 1)


def z_dia(s: pd.Series, tipo: str, janela: int = 252) -> float | None:
    """Variação do último pregão dividida pelo desvio-padrão das variações diárias dos `janela` pregões anteriores."""
    if len(s) < 60:
        return None
    if tipo == "preco":
        dif = s.pct_change() * 100
    else:
        dif = s.diff() * (100 if tipo == "taxa" else 1)
    dif = dif.dropna()
    hist = dif.iloc[-janela - 1:-1]
    if len(hist) < 60:
        return None
    dp = float(hist.std())
    if not dp or math.isnan(dp):
        return None
    return float(dif.iloc[-1]) / dp


def var_z(s: pd.Series, tipo: str, freq: str, var: dict) -> dict:
    """Cada variação dividida pela oscilação típica da série no mesmo prazo: desvio-padrão das variações de um passo
    (últimos 252 pregões nas diárias; últimos 10 anos nas outras) vezes a raiz do número de passos. Serve só para a
    intensidade da cor do mapa de calor."""
    out = {k: None for k in var}
    if len(s) < 30:
        return out
    t = s.index[-1]
    if tipo == "preco":
        dif = (s.pct_change() * 100).dropna()
    else:
        dif = (s.diff() * (100 if tipo == "taxa" else 1)).dropna()
    if freq == "diária":
        dif = dif.iloc[-252:]
    else:
        dif = dif[dif.index > t - pd.DateOffset(years=10)]
    dp = float(dif.std()) if len(dif) >= 20 else 0.0
    if not dp or math.isnan(dp):
        return out
    passos_ano = max(1, int((s.index > pd.Timestamp(t.year - 1, 12, 31)).sum()))
    por_freq = {"diária": {"d": 1, "s": 5, "m": 21, "a": passos_ano}, "semanal": {"s": 1, "m": 4, "a": passos_ano},
                "mensal": {"m": 1, "a": passos_ano}}.get(freq, {})
    for k, x in var.items():
        n = por_freq.get(k)
        if x is not None and n:
            out[k] = round(x / (dp * math.sqrt(n)), 2)
    return out


# ------------------------------------------------------------------ formatação para as frases
def _br(x: float, casas: int = 2) -> str:
    return f"{x:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def fmt_var(x: float | None, tipo: str) -> str:
    if x is None:
        return "–"
    x = round(x, {"taxa": 0, "preco": 1}.get(tipo, 2)) + 0.0  # sem "−0,00": o zero arredondado não leva sinal
    if tipo == "taxa":
        return f"{'+' if x > 0 else ''}{_br(x, 0)} bps"
    if tipo == "preco":
        return f"{'+' if x > 0 else ''}{_br(x, 1)}%"
    return f"{'+' if x > 0 else ''}{_br(x, 2)} pts"


def fmt_val(v: float, unidade: str) -> str:
    if unidade in ("pontos",) and abs(v) >= 1000:
        return _br(v, 0)
    if unidade.startswith("R$"):
        return "R$ " + _br(v, 4 if v < 10 else 2)
    if unidade.startswith("US$"):
        return "US$ " + _br(v, 1)
    if unidade.startswith("%") or unidade == "p.p.":
        return _br(v, 2) + ("%" if unidade.startswith("%") else " p.p.")
    return _br(v, 2)


# ------------------------------------------------------------------ o que o número de hoje quer dizer (botão "Entenda")
def meta_br() -> dict:
    return json.loads((RAIZ / "config" / "metas_inflacao.json").read_text(encoding="utf-8"))["paises"]["BR"]


def _meta_txt(v: float, meta: dict) -> str:
    pos = "acima do teto da" if v > meta["teto"] else "abaixo do piso da" if v < meta["piso"] else \
        "dentro da faixa, acima do centro da" if v > meta["centro"] else "dentro da faixa, até o centro da"
    return f"{pos} meta de {_br(meta['centro'], 1)}% ao ano (faixa de {_br(meta['piso'], 1)}% a {_br(meta['teto'], 1)}%)"


def _no_ano(i: dict) -> str:
    a = (i.get("var") or {}).get("a")
    if a is None:
        return ""
    a = round(a, 1)
    return "No ano está estável." if not a else f"No ano, {'subiu' if a > 0 else 'caiu'} {_br(abs(a), 1)}%."


def leitura(i: dict, por_id: dict, meta: dict) -> list[str]:
    """Frases sobre o nível atual de um indicador, montadas só com os números do dia e regras fixas. Sem previsão."""
    iid, v, p = i["id"], i["valor"], i.get("percentil")
    val = lambda k: (por_id.get(k) or {}).get("valor")  # noqa: E731
    pct = _br(v, 2)
    if iid in ("selic", "cdi"):
        out = [f"O dinheiro de um dia está em {pct}% ao ano."]
        ipca = val("ipca12")
        if ipca is not None:
            real = ((1 + v / 100) / (1 + ipca / 100) - 1) * 100
            out.append(f"Descontada a inflação dos últimos 12 meses ({_br(ipca, 2)}%), sobra um juro real perto de {_br(real, 1)}% ao ano. "
                       "É uma conta olhando para trás, não o juro real esperado.")
        return out
    if iid == "ipca12":
        return [f"Os preços subiram {pct}% em 12 meses: {_meta_txt(v, meta)}."]
    if iid.startswith("focus_ipca"):
        quando = "nos próximos 12 meses" if iid == "focus_ipca12" else "em " + i["nome"].split()[-1]
        return [f"O mercado projeta IPCA de {pct}% {quando}: {_meta_txt(v, meta)}.", "É a mediana das projeções, que muda de semana para semana."]
    if iid in ("di1", "di2", "di5", "di10"):
        selic = val("selic")
        if selic is None:
            return [f"A taxa está em {pct}% ao ano."]
        d = v - selic
        if abs(d) < 0.25:
            return [f"Os {pct}% ao ano estão perto da Selic de hoje ({_br(selic, 2)}%)."]
        lado = "abaixo" if d < 0 else "acima"
        junto = "juros menores à frente" if d < 0 else "juros mais altos à frente ou um prêmio maior por risco"
        return [f"Os {pct}% ao ano estão {_br(abs(d), 2)} ponto percentual {lado} da Selic de hoje ({_br(selic, 2)}%).",
                f"Isso costuma refletir {junto}. A taxa mistura expectativa e prêmio por risco, e este número sozinho não separa os dois."]
    if iid in ("real5", "real10"):
        return [f"Um título desse prazo levado até o vencimento pagaria perto de IPCA + {pct}% ao ano, antes de impostos e custos.",
                "Antes do vencimento o preço oscila: se esta taxa sobe, o título vale menos."]
    if iid in ("be5", "be10"):
        anos = "5" if iid == "be5" else "10"
        return [f"Os preços dos títulos embutem inflação média de {pct}% ao ano por {anos} anos, contra meta de {_br(meta['centro'], 1)}%.",
                "Parte disso é prêmio pelo risco de inflação, então não é exatamente a inflação que o mercado prevê."]
    if iid in ("ibov", "sp500"):
        return [f"São {_br(v, 0)} pontos. {_no_ano(i)}".strip(),
                "Os pontos sozinhos não dizem se a bolsa está cara ou barata. Um índice de preços tende a subir com o tempo, "
                "então estar perto do topo da própria história é comum."]
    if iid == "ptax":
        a = round((i.get("var") or {}).get("a") or 0, 1)
        ano = "" if not a else (f" No ano, o dólar {'subiu' if a > 0 else 'caiu'} {_br(abs(a), 1)}%, "
                                f"ou seja, o real {'perdeu' if a > 0 else 'ganhou'} valor.")
        return [f"1 dólar custa {i['valor_txt']}.{ano}"]
    if iid == "dolar_global":
        d = v - 100
        return [f"A base é 100 em janeiro de 2006: em {pct}, o dólar está {_br(abs(d), 0)}% {'mais forte' if d >= 0 else 'mais fraco'} que naquela data "
                "contra essa cesta, sem descontar a inflação.", _no_ano(i)]
    if iid in ("brent", "minerio", "ouro"):
        un = {"brent": "por barril", "minerio": "por tonelada", "ouro": "por onça"}[iid]
        return [f"{i['valor_txt']} {un}. {_no_ano(i)}".strip(), "É preço em dólar corrente, sem descontar a inflação."]
    if iid == "fed_funds":
        return [f"O teto da faixa fixada pelo Fed para o juro de um dia está em {pct}% ao ano."]
    if iid == "ust2":
        ff = val("fed_funds")
        if ff is None:
            return [f"A taxa está em {pct}% ao ano."]
        d = v - ff
        return [f"Os {pct}% ao ano estão {_br(abs(d), 2)} ponto percentual {'acima' if d >= 0 else 'abaixo'} do teto do Fed ({_br(ff, 2)}%).",
                "Costuma refletir o que o mercado espera para o juro do Fed nos próximos dois anos, mais um prêmio por prazo."]
    if iid == "ust10":
        u2 = val("ust2")
        if u2 is None:
            return [f"A taxa está em {pct}% ao ano."]
        d = v - u2
        forma = "a curva está positiva: o prazo longo paga mais que o curto" if d >= 0 else \
            "a curva está invertida: o prazo curto paga mais que o longo"
        return [f"Os {pct}% ao ano ficam {_br(abs(d), 2)} ponto percentual {'acima' if d >= 0 else 'abaixo'} da taxa de 2 anos, ou seja, {forma}."]
    if iid == "tips10":
        return [f"Quem leva o título até o vencimento recebe a inflação americana mais cerca de {pct}% ao ano."]
    if iid == "vix":
        return [f"Um VIX de {pct} equivale a uma oscilação esperada do S&P 500 perto de {_br(v / 12 ** 0.5, 1)}% em um mês, para cima ou para baixo.",
                "Mede quanto se paga por proteção, não a direção da bolsa."]
    if iid in ("hy", "ig", "latam"):
        out = [f"Essas empresas pagam em média {_br(v, 2)} {'pontos percentuais' if v >= 2 else 'ponto percentual'} ao ano a mais que o governo dos EUA."]
        if p is not None and (p <= 25 or p >= 75):
            curto = ", um período curto para julgar" if i.get("hist_curto") else ""
            out.append(f"Nos últimos {_br(i['anos_hist'], 0)} anos{curto}, isso é cobrar " +
                       ("pouco por esse risco." if p <= 25 else "caro por esse risco."))
        return out
    if iid == "nfci":
        sv = _br(v, 2).replace("-", "−")
        lado = "folgadas" if v < 0 else "apertadas"
        out = [f"Zero é a média desde 1971. Os {sv} indicam condições mais {lado} que essa média: "
               + ("dinheiro e risco mais fáceis que o normal." if v < 0 else "dinheiro e risco mais difíceis que o normal.")]
        if p is not None:
            anos = _br(i["anos_hist"], 0)
            if v < 0 and p >= 60:
                out.append(f"Mesmo assim, estão mais apertadas que em {p:.0f}% do tempo nos últimos {anos} anos: "
                           "folgadas na comparação longa, menos folgadas que o comum recente.")
            elif v > 0 and p <= 40:
                out.append(f"Mesmo assim, estão mais folgadas que em {100 - p:.0f}% do tempo nos últimos {anos} anos.")
        return out
    return []


def _fd(d: pd.Timestamp) -> str:
    return d.strftime("%d/%m/%Y")


# ------------------------------------------------------------------ histórico dos Números do dia
def historico_amostrado(s: pd.Series, freq: str) -> dict | None:
    """Histórico com datas para o painel dos Números do dia (pedido de 18/12/2026): todos os dados dos últimos 400 dias,
    um por semana (o último de cada semana) de 400 dias a 5 anos, e um por mês antes disso; o último dado sempre entra.
    Formato compacto: data inicial, diferenças em dias entre um ponto e o seguinte e os valores. Fica num arquivo à parte,
    que a página busca só quando a pessoa abre o painel."""
    s = s.dropna()
    if len(s) < 3:
        return None
    t = s.index[-1]
    recente = s[s.index > t - pd.Timedelta(days=400)]
    meio = s[(s.index > t - pd.DateOffset(years=5)) & (s.index <= t - pd.Timedelta(days=400))]
    antigo = s[s.index <= t - pd.DateOffset(years=5)]
    if freq == "mensal":
        partes = [s]
    else:
        partes = [antigo.groupby(antigo.index.to_period("M")).tail(1),
                  meio if freq == "semanal" else meio.groupby(meio.index.to_period("W")).tail(1), recente]
    a = pd.concat([x for x in partes if len(x)])
    a = a[~a.index.duplicated(keep="last")].sort_index()
    dias = [int(x) for x in (a.index[1:] - a.index[:-1]).days]
    casas = 2 if float(a.abs().median()) >= 100 else 4
    return {"t0": a.index[0].strftime("%Y-%m-%d"), "dd": dias, "v": [round(float(x), casas) for x in a]}


# ------------------------------------------------------------------ montagem
def montar(macro: dict | None = None, calendario: dict | None = None, agenda: list | None = None,
           hoje: date | None = None, pasta: Path = DADOS, conf: dict | None = None) -> dict:
    """Monta a visão geral: indicadores com variações, percentil e situação do dado, mapa de calor, extremos e o que mudou."""
    c = conf or cfg()
    rg = c["regras"]
    hoje = pd.Timestamp(hoje or datetime.now().date())
    fontes = Fontes(macro, pasta)
    ano_focus = None
    try:
        fa = fontes._csv("macro/focus_anuais.csv", dtype={"data": str})
        ano_focus = int(fa.data.max()[:4]) if len(fa) else None
    except Exception as e:  # noqa: BLE001
        avisar("Números do dia, ano do Focus", e)
    itens, series = [], {}
    for ind in c["indicadores"]:
        s, ano = fontes.serie(ind["origem"], ano_focus)
        nome, curto = (ind.get(k, ind["nome"]).replace("{ano}", ano) for k in ("nome", "curto"))
        if s.empty:
            itens.append({**{k: ind[k] for k in ("id", "grupo", "tipo", "unidade", "freq", "fonte", "ficha", "link", "padrao")}, "nome": nome, "curto": curto,
                          "valor": None, "data": None, "sem_dados": True})
            continue
        series[ind["id"]] = s
        t, v = s.index[-1], float(s.iloc[-1])
        var = variacoes(s, ind["tipo"], ind["freq"])
        pct, anos = (None, 0.0) if ind.get("expectativa") else percentil(s, c["janela_percentil_anos"])
        pct5, anos5 = (None, 0.0) if ind.get("expectativa") else percentil(s, 5)
        z = z_dia(s, ind["tipo"], rg["movimento_janela_pregoes"]) if ind["freq"] == "diária" else None
        atrasado = (hoje - t).days > TOLERANCIA.get(ind["freq"], 30)
        # mini-série para o gráfico: último ano, no máximo 60 pontos
        u = s[s.index > t - pd.DateOffset(years=1)]
        passo = max(1, len(u) // 60)
        spark = [round(float(x), 4) for x in u.iloc[::-passo][::-1]]
        itens.append({"id": ind["id"], "nome": nome, "curto": curto, "grupo": ind["grupo"], "tipo": ind["tipo"], "unidade": ind["unidade"], "freq": ind["freq"],
                      "fonte": ind["fonte"], "ficha": ind.get("ficha"), "link": ind.get("link"), "padrao": ind.get("padrao", True),
                      "expectativa": bool(ind.get("expectativa")), "nota": ind.get("nota", ""), "valor": round(v, 4), "valor_txt": fmt_val(v, ind["unidade"]),
                      "data": t.strftime("%Y-%m-%d"), "var": {k: (None if x is None else round(x, 2)) for k, x in var.items()},
                      "var_z": var_z(s, ind["tipo"], ind["freq"], var), "var_txt": {k: fmt_var(x, ind["tipo"]) for k, x in var.items()},
                      "percentil": None if pct is None else round(pct, 1), "anos_hist": anos,
                      "percentil5": None if pct5 is None else round(pct5, 1), "anos_hist5": anos5,
                      "hist_curto": anos < c["historico_minimo_anos"], "z_dia": None if z is None else round(z, 2),
                      "atrasado": atrasado, "spark": spark})
    por_id = {i["id"]: i for i in itens}
    meta, mede = meta_br(), {ind["id"]: ind["mede"] for ind in c["indicadores"]}
    for i in itens:
        if not i.get("sem_dados"):
            i["mede"], i["leitura"] = mede[i["id"]], [f for f in leitura(i, por_id, meta) if f]
    hist = {}
    for ind in c["indicadores"]:
        if ind["id"] in series:
            h = historico_amostrado(series[ind["id"]], ind["freq"])
            if h:
                hist[ind["id"]] = h
    return {
        "gerado": hoje.strftime("%Y-%m-%d"),
        "historico": hist,  # sai da página em gerar_painel.py e vai para docs/numeros_historico.json
        "grupos": c["grupos"],
        "regras": rg,
        "janela_percentil_anos": c["janela_percentil_anos"],
        "indicadores": itens,
        "mudou": o_que_mudou(itens, series, fontes, calendario or {}, agenda or [], hoje, c),
        "extremos": extremos(itens, rg),
        "extremos_5": extremos([{**i, "percentil": i.get("percentil5"), "anos_hist": i.get("anos_hist5")} for i in itens], rg),
        "curvas": curvas(macro or {}, fontes),
        "monitores": monitores(macro or {}, por_id, agenda or [], calendario or {}, hoje),
        "entenda": c.get("entenda_cenario", []),
        "divulgacoes": c.get("divulgacoes", []),
    }


def extremos(itens: list, rg: dict) -> list:
    """Indicadores no topo ou no fundo da própria história recente (percentil ≥ destaque_alto ou ≤ destaque_baixo)."""
    out = []
    for i in itens:
        p = i.get("percentil")
        if p is None or i.get("hist_curto") or i.get("expectativa"):
            continue
        if p >= rg["destaque_alto"] or p <= rg["destaque_baixo"]:
            out.append({"id": i["id"], "nome": i["nome"], "valor_txt": i["valor_txt"], "data": i["data"], "percentil": i["percentil"], "freq": i.get("freq"),
                        "anos_hist": i["anos_hist"], "lado": "alto" if p >= 50 else "baixo"})
    return sorted(out, key=lambda x: -abs(x["percentil"] - 50))


def o_que_mudou(itens: list, series: dict, fontes: Fontes, cal: dict, agenda: list, hoje: pd.Timestamp, c: dict) -> dict:
    """O que mudou, por regras de config/visao_geral.json: maiores movimentos, revisões do Focus, inclinação, divulgações e próximos eventos."""
    rg = c["regras"]
    out = {"movimentos": [], "expectativas": [], "inclinacao": [], "divulgacoes": [], "proximos": [], "cenario": []}
    # 1) maiores movimentos do último pregão, medidos pela oscilação típica da própria série
    mov = [i for i in itens if i.get("z_dia") is not None and abs(i["z_dia"]) >= rg["movimento_z_minimo"]
           and (hoje - pd.Timestamp(i["data"])).days <= rg["movimento_dias_max"]]
    for i in sorted(mov, key=lambda x: -abs(x["z_dia"]))[:rg["movimento_max"]]:
        out["movimentos"].append({"id": i["id"], "texto": f"{i['nome']}: {fmt_var(i['var']['d'], i['tipo'])} em {_fd(pd.Timestamp(i['data']))}, "
                                  f"{_br(abs(i['z_dia']), 1)} vezes a oscilação diária típica dos últimos 12 meses."})
    # 2) revisões do Focus em N semanas
    try:
        fa = fontes._csv("macro/focus_anuais.csv", dtype={"data": str})
        if len(fa):
            ult = fa.data.max()
            ano = int(ult[:4])
            ref_dia = (pd.Timestamp(ult) - pd.Timedelta(weeks=rg["focus_semanas"])).strftime("%Y-%m-%d")
            for indic, lim in rg["focus_limiares"].items():
                for a in (ano, ano + 1):
                    g = fa[(fa.indicador == indic) & (fa.ano.astype(int) == a)].sort_values("data")
                    agora, antes = g[g.data == ult], g[g.data <= ref_dia]
                    if agora.empty or antes.empty:
                        continue
                    v1, v0 = float(agora.mediana.iloc[-1]), float(antes.mediana.iloc[-1])
                    if abs(v1 - v0) + 1e-9 >= lim:
                        un = "R$ " if indic == "Câmbio" else ""
                        suf = "" if indic == "Câmbio" else "%"
                        nome = {"PIB Total": "do PIB", "Câmbio": "do dólar", "Selic": "da Selic"}.get(indic, "do " + indic)
                        out["expectativas"].append({"texto": f"Focus: mediana {nome} de {a} foi de {un}{_br(v0)}{suf} para {un}{_br(v1)}{suf} "
                                                    f"em {rg['focus_semanas']} semanas (boletim de {_fd(pd.Timestamp(ult))}).",
                                                    "delta": round(v1 - v0, 3)})
    except Exception as e:  # noqa: BLE001
        avisar("o que mudou, expectativas do Focus", e)
    # 3) inclinação das curvas em um mês
    for nome, longo, curto, lim in (("no Brasil (DI 10 anos menos DI 1 ano)", "di10", "di1", rg["inclinacao_bps_br"]),
                                    ("nos EUA (Treasury 10 anos menos 2 anos)", "ust10", "ust2", rg["inclinacao_bps_eua"])):
        if longo in series and curto in series:
            dif = (series[longo] - series[curto]).dropna() * 100
            if len(dif) < 30:
                continue
            t = dif.index[-1]
            r = ref_ate(dif, t - pd.DateOffset(months=1), folga_dias=10)
            if not r:
                continue
            d = float(dif.iloc[-1]) - r[1]
            item = {"nome": nome, "agora": round(float(dif.iloc[-1]), 1), "antes": round(r[1], 1), "delta": round(d, 1), "relevante": abs(d) >= lim,
                    "texto": f"Inclinação {nome}: {_br(r[1], 0)} bps há um mês, {_br(float(dif.iloc[-1]), 0)} bps agora "
                             f"({'+' if d > 0 else ''}{_br(d, 0)} bps; {'curva mais inclinada' if d > 0 else 'curva mais achatada'})."}
            out["inclinacao"].append(item)
    # 4) divulgações recentes e 5) próximos eventos (calendário com consenso + datas oficiais)
    agora_txt = (hoje + pd.Timedelta(hours=23, minutes=59)).strftime("%Y-%m-%d %H:%M")
    sem = cal.get("semana") or []
    out["divulgacoes"] = [r for r in sem if r[0] <= agora_txt and len(r) > 5 and r[5]][-12:][::-1]
    ini = hoje.strftime("%Y-%m-%d")
    fim = (hoje + pd.Timedelta(days=7)).strftime("%Y-%m-%d")
    prox = [[r[0], r[1], r[2], r[4] if len(r) > 4 else ""] for r in sem if r[0][:10] > ini and r[0][:10] <= fim]
    vistos = {(p[0][:10], p[2]) for p in prox}
    prox += [[a[0], a[2], a[1], ""] for a in agenda if ini < a[0] <= fim and (a[0], a[1]) not in vistos]
    out["proximos"] = sorted(prox)[:14]
    # 6) mudanças de cenário: entradas em extremos e decisões de juros recentes
    for i in itens:
        s = series.get(i["id"])
        if s is None or i.get("percentil") is None or i.get("hist_curto") or i.get("expectativa"):
            continue
        p1 = i["percentil"]
        a = s[s.index <= s.index[-1] - pd.DateOffset(months=1)]
        p0, _ = percentil(a, c["janela_percentil_anos"]) if len(a) else (None, 0)
        if p0 is None:
            continue
        if (p1 >= rg["extremo_alto"] > p0) or (p1 <= rg["extremo_baixo"] < p0):
            lado = "máximas" if p1 >= rg["extremo_alto"] else "mínimas"
            out["cenario"].append({"id": i["id"], "texto": f"{i['nome']} entrou na faixa de {lado} dos últimos {_br(i['anos_hist'], 0)} anos "
                                   f"(percentil {_br(p1, 0)}, ante {_br(p0, 0)} um mês antes)."})
    for iid, nome in (("selic", "Copom"), ("fed_funds", "Fed")):
        s = series.get(iid)
        if s is None or len(s) < 2:
            continue
        mud = s[s.diff().fillna(0) != 0]
        mud = mud[mud.index >= hoje - pd.Timedelta(days=rg["decisao_juros_dias"])]
        for d, v in mud.items():
            ant = float(s[s.index < d].iloc[-1])
            out["cenario"].append({"id": iid, "texto": f"{nome}: a taxa passou de {_br(ant)}% para {_br(float(v))}% a partir de {_fd(d)}."})
    return out


def curvas(macro: dict, fontes: Fontes) -> dict:
    """Curvas nominal (DI em prazos fixos), real e implícita (NTN-B) e Treasuries: último dia e um mês antes."""
    def par(t: dict, cols: list, prazos: list) -> dict:
        """Curva de hoje e de um mês atrás nos prazos pedidos (% a.a.)."""
        if not t or not t.get("linhas"):
            return {}
        df = pd.DataFrame(t["linhas"], columns=t["colunas"]).dropna(subset=cols, how="all")
        if df.empty:
            return {}
        df["data"] = pd.to_datetime(df.data)
        u = df.iloc[-1]
        a = df[df.data <= u.data - pd.DateOffset(months=1)]
        linha = lambda r: [None if pd.isna(r[c]) else round(float(r[c]), 3) for c in cols]  # noqa: E731
        return {"prazos": prazos, "hoje": linha(u), "data": u.data.strftime("%Y-%m-%d"),
                "mes": linha(a.iloc[-1]) if len(a) else None, "data_mes": a.data.iloc[-1].strftime("%Y-%m-%d") if len(a) else None}
    out = {"nominal": par(macro.get("curva_di") or {}, ["di1", "di2", "di3", "di5", "di10"], [1, 2, 3, 5, 10]),
           "real": par(macro.get("implicita_di") or {}, ["real2", "real5", "real10"], [2, 5, 10]),
           "implicita": par(macro.get("implicita_di") or {}, ["be2", "be5", "be10"], [2, 5, 10])}
    d = fontes._csv("macro/externo_fred.csv", dtype={"data": str, "codigo": str})
    if len(d):
        cods = ["DGS3MO", "DGS1", "DGS2", "DGS5", "DGS10", "DGS30"]
        w = d[d.codigo.isin(cods)].pivot_table(index="data", columns="codigo", values="valor").dropna()
        if len(w):
            w = w[cods].reset_index()
            out["eua"] = par({"colunas": list(w.columns), "linhas": w.values.tolist()}, cods, [0.25, 1, 2, 5, 10, 30])
    return out


def monitores(macro: dict, por_id: dict, agenda: list, cal: dict, hoje: pd.Timestamp) -> list:
    """Atalhos para os painéis completos, cada um com o número que resume o tema."""
    out = []
    f = por_id.get("focus_ipca_ano")
    if f and f.get("valor") is not None:
        out.append({"id": "focus", "titulo": "Expectativas (Focus)", "texto": f"{f['nome']}: {f['valor_txt']} ({_fd(pd.Timestamp(f['data']))}).",
                    "link": "brasil.html", "icone": "target"})
    term = macro.get("termometros") or {}
    partes = []
    for k, nome in (("brasil", "Brasil"), ("eua", "EUA")):
        t = term.get(k) or {}
        if t.get("itens"):
            partes.append(f"{nome}: {sum(1 for i in t['itens'] if i.get('alerta'))} de {t.get('n_sinais', len(t['itens']))} sinais de recessão")
    if partes:
        out.append({"id": "radar", "titulo": "Radar macro", "texto": "; ".join(partes) + ".", "link": "atividade.html", "icone": "radar"})
    sg = (macro.get("sgs") or {})
    def ult(cod):
        x = sg.get(cod) or sg.get(str(cod)) or {}
        pares = [(d, v) for d, v in zip(x.get("d", []), x.get("v", [])) if v is not None]
        return pares[-1] if pares else None
    db, pr = ult(13762), ult(5793)
    if db or pr:
        txt = []
        if db:
            txt.append(f"dívida bruta em {_br(db[1], 1)}% do PIB ({db[0][5:7]}/{db[0][:4]})")
        if pr:
            txt.append(f"{'déficit' if pr[1] > 0 else 'superávit'} primário de {_br(abs(pr[1]), 2)}% do PIB em 12 meses")
        out.append({"id": "fiscal", "titulo": "Monitor fiscal", "texto": (lambda t: t[:1].upper() + t[1:])("; ".join(txt)) + ".", "link": "fiscal.html", "icone": "landmark"})
    cond = [por_id.get(k) for k in ("nfci", "vix", "hy") if por_id.get(k) and por_id[k].get("valor") is not None]
    if cond:
        out.append({"id": "condicoes", "titulo": "Condições financeiras globais",
                    "texto": "; ".join(f"{i['nome']} {i['valor_txt']}" + (f" (percentil {_br(i['percentil'], 0)} em {_br(i['anos_hist'], 0)} anos)" if i.get("percentil") is not None else "") for i in cond) + ".",
                    "link": "exterior.html", "icone": "globe"})
    prox = [a for a in agenda if a[0] >= hoje.strftime("%Y-%m-%d")][:3]
    if prox:
        out.append({"id": "agenda", "titulo": "Agenda oficial", "texto": "; ".join(f"{a[0][8:10]}/{a[0][5:7]} {a[1]}" for a in prox) + ".",
                    "link": "#calendario-da-semana", "icone": "calendar"})
    return out


if __name__ == "__main__":
    import sys
    import macro_painel
    m = {"curva_di": macro_painel.curva_di_constante(), "implicita_di": macro_painel.implicita_ntnb_di()[0]}
    r = montar(m)
    for i in r["indicadores"]:
        print(f"{i['id']:15} {i.get('valor_txt', '–'):>14} {i.get('data')} {i.get('var')} p={i.get('percentil')} z={i.get('z_dia')} {'ATRASADO' if i.get('atrasado') else ''}")
    print(json.dumps({k: r["mudou"][k] for k in ("movimentos", "expectativas", "inclinacao", "cenario")}, ensure_ascii=False, indent=1))
    print("extremos", r["extremos"])
