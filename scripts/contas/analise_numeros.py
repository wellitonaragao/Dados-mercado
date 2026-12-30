"""Números automáticos da análise do cenário (aba Posicionamento, config/analise.json).

Cada texto da análise pode citar um número entre chaves, como {di_1a}; o gerador troca pelo valor mais
recente, no formato brasileiro. Chave sem valor vira "–".
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import re
from datetime import date

import numpy as np
import pandas as pd

from comum import DADOS
from macro_painel import completar_ettj

RAIZ = DADOS.parent
M = DADOS / "macro"


def _ler(caminho, **kw):
    return pd.read_csv(caminho, **kw) if caminho.exists() else pd.DataFrame()


class Numeros(dict):
    """{chave: (valor, casas, data, rótulo)}: os números que os textos citam entre chaves."""

    def put(self, k, v, casas=2, data="", rot=""):
        """Guarda o número; ausente fica de fora."""
        if v is not None and pd.notna(v):
            self[k] = (float(v), casas, str(data)[:10], rot)


def _banco_central(n: Numeros) -> None:
    """Séries do Banco Central (SGS): Selic, IPCA, dólar, desemprego, dívida, crédito, atividade e câmbio real."""
    s = _ler(M / "bcb_sgs.csv")
    def sgs(cod):
        x = s[s.codigo == cod].dropna(subset=["valor"]).sort_values("data")
        return (x.data.iloc[-1], float(x.valor.iloc[-1])) if len(x) else (None, None)
    for k, cod, casas, rot in (("selic", 432, 2, "Selic"), ("cdi", 4389, 2, "CDI (% a.a.)"), ("ipca12", 13522, 2, "IPCA em 12 meses (%)"),
                               ("ptax", 1, 2, "Dólar PTAX (R$)"), ("inadimplencia", 21082, 1, "Inadimplência do crédito (%)")):
        d, v = sgs(cod)
        n.put(k, v, casas, d, rot)
    d, v = sgs(24369)
    n.put("desemprego", v, 1, d, "Desemprego – PNAD Contínua (%)")
    x = s[s.codigo == 13762].dropna(subset=["valor"]).sort_values("data")
    if len(x):  # dívida bruta e quanto subiu desde dezembro do ano anterior ao último dado
        u = x.iloc[-1]
        dez = x[x.data == f"{int(str(u.data)[:4]) - 1}-12-01"]
        n.put("dbgg", u.valor, 1, u.data, "Dívida bruta do governo geral (% do PIB)")
        if len(dez):
            n.put("dbgg_var", u.valor - dez.valor.iloc[0], 1, u.data, "Dívida bruta: variação no ano (pontos do PIB)")
    def acum12(cod):
        x = s[s.codigo == cod].dropna(subset=["valor"]).sort_values("data").tail(12)
        return (x.data.iloc[-1], ((1 + x.valor / 100).prod() - 1) * 100) if len(x) == 12 else (None, None)
    d, v = acum12(10844)
    n.put("servicos12", v, 1, d, "IPCA serviços em 12 meses (%)")
    x = s[s.codigo == 21082].dropna(subset=["valor"]).sort_values("data")
    if len(x) > 12:
        n.put("inad_12m", x.valor.iloc[-1] - x.valor.iloc[-13], 1, x.data.iloc[-1], "Inadimplência: variação em 12 meses (p.p.)")
    x = s[s.codigo == 21083].dropna(subset=["valor"]).sort_values("data")
    if len(x) > 12:
        n.put("inad_pj", x.valor.iloc[-1], 1, x.data.iloc[-1], "Inadimplência do crédito às empresas (%)")
        n.put("inad_pj_12m", x.valor.iloc[-1] - x.valor.iloc[-13], 1, x.data.iloc[-1], "Inadimplência das empresas: variação em 12 meses (p.p.)")
    x = s[s.codigo == 24364].dropna(subset=["valor"]).sort_values("data").tail(12)
    if len(x):
        n.put("ibcbr_pico", (1 - x.valor.iloc[-1] / x.valor.max()) * 100, 1, x.data.iloc[-1], "IBC-Br: queda desde o pico dos últimos 12 meses (%)")
    fi = _ler(M / "focus_inflacao_12m.csv")
    if len(fi):
        fi = fi[fi.indicador == "IPCA"].sort_values("data")
        n.put("focus_ipca_12m", fi.mediana.iloc[-1], 2, fi.data.iloc[-1], "Focus: IPCA esperado para os próximos 12 meses (%)")
    x = s[(s.codigo == 11752) & (s.data >= "2000-01-01")].sort_values("data")
    if len(x):
        n.put("reer_vs_media", (x.valor.iloc[-1] / x.valor.mean() - 1) * 100, 1, x.data.iloc[-1], "Câmbio real contra a média desde 2000 (%)")


def _focus(n: Numeros) -> None:
    """Projeções da última pesquisa Focus."""
    f = _ler(M / "focus_anuais.csv")
    ano = int(f.data.max()[:4]) if len(f) else date.today().year
    n["ano_a"], n["ano_b"], n["ano_c"] = (ano, 0, "", ""), (ano + 1, 0, "", ""), (ano + 2, 0, "", "")
    if len(f):
        fu = f[f.data == f.data.max()]
        def foc(ind, a):
            r = fu[(fu.indicador == ind) & (fu.ano == a)]
            return float(r.mediana.iloc[0]) if len(r) else None
        dF = f.data.max()
        n.put("focus_ipca_a", foc("IPCA", ano), 1, dF, f"Focus: IPCA {ano}")
        n.put("focus_ipca_b", foc("IPCA", ano + 1), 1, dF, f"Focus: IPCA {ano + 1}")
        n.put("focus_ipca_longo", foc("IPCA", ano + 3), 1, dF, f"Focus: IPCA {ano + 3}")
        n.put("focus_selic_b", foc("Selic", ano + 1), 2, dF, f"Focus: Selic no fim de {ano + 1}")
        n.put("focus_selic_c", foc("Selic", ano + 2), 2, dF, f"Focus: Selic no fim de {ano + 2}")
        n.put("focus_pib_b", foc("PIB Total", ano + 1), 1, dF, f"Focus: PIB {ano + 1}")
        # o mesmo número com o ano na chave, para frases que citam um ano: na virada, "_b" passa a ser o ano seguinte
        for a in range(ano, ano + 4):
            for chave, ind, casas in (("ipca", "IPCA", 1), ("selic", "Selic", 2), ("pib", "PIB Total", 1)):
                n.put(f"focus_{chave}_{a}", foc(ind, a), casas, dF, f"Focus: {ind} {a}")
            if (v := foc("Resultado primário", a)) is not None:
                n.put(f"focus_deficit_{a}", -v, 2, dF, f"Focus: déficit primário {a} (% do PIB)")
        n.put("focus_divida_b", foc("Dívida bruta do governo geral", ano + 1), 1, dF, f"Focus: dívida bruta {ano + 1} (% do PIB)")


def _curvas(n: Numeros) -> None:
    """Juro prefixado, juro real e inflação implícita por prazo (ETTJ da ANBIMA) e a taxa a termo de 1 ano daqui a 1 ano."""
    ano = n["ano_a"][0]
    e = _ler(DADOS / "anbima" / "ettj.csv")
    if len(e):
        e = completar_ettj(e)
        u = e[e.data == e.data.max()].set_index("dias_uteis")
        dE = e.data.max()
        def em(du, col):
            return float(u.at[du, col]) if du in u.index and pd.notna(u.at[du, col]) else None

        def em_d(du, col):
            # vértice sem valor no último dia (curva publicada mais curta): usa o dia mais recente que o tem
            v = em(du, col)
            if v is not None:
                return v, dE
            x = e[(e.dias_uteis == du)].dropna(subset=[col]).sort_values("data")
            return (float(x[col].iloc[-1]), x.data.iloc[-1]) if len(x) else (None, dE)
        for anos, du in ((1, 252), (2, 504), (3, 756), (5, 1260), (10, 2520)):
            v, d = em_d(du, "nominal")
            n.put(f"di_{anos}a", v, 2, d, f"Juro prefixado de {anos} ano{'s' if anos > 1 else ''} (ANBIMA)")
            v, d = em_d(du, "real")
            n.put(f"real_{anos}a", v, 2, d, f"Juro real de {anos} ano{'s' if anos > 1 else ''} (NTN-B, ANBIMA)")
            v, d = em_d(du, "implicita")
            n.put(f"impl_{anos}a", v, 2, d, f"Inflação implícita de {anos} ano{'s' if anos > 1 else ''}")
        n1, n2 = em(252, "nominal"), em(504, "nominal")
        if n1 and n2:
            fwd = ((1 + n2 / 100) ** 2 / (1 + n1 / 100) - 1) * 100
            n.put("fwd_1a1a", fwd, 2, dE, "Taxa a termo: 1 ano daqui a 1 ano")
            # CDI médio que o Focus vê no mesmo período da taxa a termo (de 1 a 2 anos à frente), pela linha reta entre as Selics de
            # fim de ano menos 0,10 p.p.; comparar com a Selic do fim do ano somaria ao prêmio os cortes que ainda estão por vir
            pt = [(date(a, 12, 31).toordinal(), n[f"focus_selic_{a}"][0]) for a in range(ano, ano + 4) if f"focus_selic_{a}" in n]
            ini = date.fromisoformat(str(dE)[:10]).toordinal() + 365
            if len(pt) >= 2 and pt[-1][0] >= ini + 330:
                dias = np.arange(ini, ini + 365)
                n.put("gap_selic_c", fwd - (float(np.interp(dias, *zip(*pt)).mean()) - 0.10), 1, dE, "Taxa a termo de 1 ano daqui a 1 ano menos o CDI médio do Focus no mesmo período (p.p.)")


def _juro_real(n: Numeros) -> None:
    """Juro real da Selic: descontando a inflação esperada (Focus, 12 meses) e a passada (IPCA em 12 meses)."""
    if "selic" in n:
        sl = n["selic"][0]
        if "focus_ipca_12m" in n:
            n.put("juro_real_exante", ((1 + sl / 100) / (1 + n["focus_ipca_12m"][0] / 100) - 1) * 100, 1, n["focus_ipca_12m"][2], "Juro real da Selic sobre o IPCA esperado em 12 meses (%)")
        if "ipca12" in n:
            n.put("juro_real_expost", ((1 + sl / 100) / (1 + n["ipca12"][0] / 100) - 1) * 100, 1, n["ipca12"][2], "Juro real da Selic sobre o IPCA dos últimos 12 meses (%)")


def _bolsa_e_credito(n: Numeros) -> None:
    """P/L do Ibovespa (lucro dos últimos 12 meses, cálculo do site), spreads de crédito e índices da ANBIMA."""
    pl = _ler(DADOS / "b3" / "pl_ibovespa.csv")
    if len(pl):
        u = pl.sort_values("data").iloc[-1]
        n.put("pl_ibov", u.pl, 1, u.data, "P/L do Ibovespa, lucro de 12 meses (cálculo do site)")

    # crédito privado e índices ANBIMA
    c = _ler(DADOS / "anbima" / "curvas_credito.csv")
    if len(c):
        cu = c[(c.data == c.data.max()) & (c.prazo_anos == 2.0)]
        if len(cu):
            n.put("cred_aaa_2a", cu.aaa.iloc[0], 2, c.data.max(), "Spread de crédito AAA, 2 anos (p.p. sobre a curva soberana)")
            n.put("cred_aa_2a", cu.aa.iloc[0], 2, c.data.max(), "Spread de crédito AA, 2 anos (p.p. sobre a curva soberana)")
    ima = _ler(DADOS / "anbima" / "ima_resumo.csv")
    if len(ima):
        iu = ima[ima.data == ima.data.max()].set_index("indice")
        for k, ind in (("ima_b5_ano", "IMA-B 5"), ("ima_b5p_ano", "IMA-B 5+"), ("ima_s_ano", "IMA-S"), ("irfm1p_ano", "IRF-M 1+")):
            if ind in iu.index:
                n.put(k, iu.at[ind, "var_ano"], 1, ima.data.max(), f"{ind} no ano (%)")
    ida = _ler(DADOS / "anbima" / "ida_resumo.csv")
    if len(ida):
        r = ida[(ida.data == ida.data.max()) & (ida.indice == "IDA - DI")]
        if len(r):
            n.put("ida_di_ano", r.var_ano.iloc[0], 1, ida.data.max(), "IDA-DI no ano (%)")


def _eua(n: Numeros) -> None:
    """Juros, inflação implícita, crédito, petróleo e VIX (FRED) e o prêmio de prazo do Treasury."""
    fr = _ler(M / "externo_fred.csv")
    def fred(cod):
        x = fr[fr.codigo == cod].dropna(subset=["valor"]).sort_values("data")
        return (x.data.iloc[-1], float(x.valor.iloc[-1])) if len(x) else (None, None)
    for k, cod, casas, rot in (("t2", "DGS2", 2, "Treasury 2 anos (%)"), ("t10", "DGS10", 2, "Treasury 10 anos (%)"), ("tips10", "DFII10", 2, "Juro real TIPS 10 anos (%)"),
                               ("be10", "T10YIE", 2, "Inflação implícita EUA 10 anos (%)"), ("hy", "BAMLH0A0HYM2", 2, "Spread high yield EUA (p.p.)"),
                               ("brent", "DCOILBRENTEU", 0, "Petróleo Brent (US$)"), ("vix", "VIXCLS", 1, "VIX")):
        d, v = fred(cod)
        n.put(k, v, casas, d, rot)
    p = _ler(M / "premio_prazo_acm.csv")
    if len(p):
        n.put("premio_prazo", p.premio_10a.iloc[-1], 2, p.data.iloc[-1], "Prêmio de prazo do Treasury 10 anos (p.p.)")


def _ocde(n: Numeros) -> None:
    """Indicador antecedente da OCDE para o G20 e a China."""
    o = _ler(M / "oecd_atividade.csv")
    if len(o):
        for k, pais in (("cli_g20", "G20"), ("cli_china", "CN")):
            x = o[(o.indicador == "cli") & (o.pais == pais)].sort_values("mes")
            if len(x):
                n.put(k, x.valor.iloc[-1], 1, x.mes.iloc[-1], f"Indicador antecedente da OCDE – {'G20' if pais == 'G20' else 'China'}")


def _mercados(n: Numeros) -> None:
    """Variação no ano dos mercados (Yahoo)."""
    ano = n["ano_a"][0]
    g = _ler(M / "mercados_globais.csv", index_col="data")
    for k, t, rot in (("tlt_ano", "TLT", "Treasuries longos (TLT) no ano (%)"), ("ouro_ano", "GC=F", "Ouro no ano (%)"), ("hsi_ano", "^HSI", "Hang Seng no ano (%)"),
                      ("xangai_ano", "000001.SS", "Xangai no ano (%)"), ("ibov_ano", "^BVSP", "Ibovespa no ano (%)"), ("spx_ano", "^GSPC", "S&P 500 no ano (%)")):
        if t in g:
            x = g[t].dropna()
            base = x[x.index < f"{ano}-01-01"]
            if len(base):
                n.put(k, (x.iloc[-1] / base.iloc[-1] - 1) * 100, 1, x.index[-1], rot)


def _chances(n: Numeros, jp: dict) -> None:
    """Chances das próximas decisões do Copom (opções da B3) e do Fed (futuros de Fed Funds)."""
    cp = jp.get("copom") or []
    if cp:
        dC = max(r[0] for r in cp)
        reun = sorted([r for r in cp if r[0] == dC], key=lambda r: r[1])
        if reun:
            n.put("copom_manut", sum(v for kk, v in reun[0][4].items() if int(float(kk)) == 0), 0, dC, "Copom na próxima reunião: chance de manutenção (%)")
            # chance de corte numa reunião: só vale o dia com preço nas opções de corte e de manutenção (com uma só, a conta daria 0% ou 100% sem sentido)
            def corte(filtro):
                ok = [r for r in cp if filtro(r[1]) and any(int(float(k)) < 0 for k in r[4]) and any(int(float(k)) == 0 for k in r[4])]
                if not ok:
                    return None, dC
                r = max(ok, key=lambda r: r[0])
                return sum(v for k, v in r[4].items() if int(float(k)) < 0), r[0]
            for chave, mm, nome in (("copom_corte_mar", "-03", "março"), ("copom_corte_abr", "-04", "abril")):
                alvo = next((r[1] for r in reun if r[1].endswith(mm)), None)  # a próxima reunião daquele mês, em qualquer virada de ano
                if alvo:
                    v, d = corte(lambda m: m == alvo)
                    n.put(chave, v, 0, d, f"Copom de {nome} de {alvo[:4]}: chance de corte (%)")
    fd = jp.get("fed") or []
    if fd:
        dF2 = max(r[0] for r in fd)
        reun = sorted([r for r in fd if r[0] == dF2], key=lambda r: r[1])
        if reun:
            n.put("fed_alta_hoje", sum(v for kk, v in reun[0][4].items() if int(float(kk)) > 0), 0, dF2, f"Fed na reunião de {reun[0][1][8:10]}/{reun[0][1][5:7]}/{reun[0][1][:4]}: chance de alta (%)")
            julho = f"{int(dF2[:4]) + (dF2[5:] > '07-31')}-07-31"  # o próximo 31 de julho: não pula um ano na virada
            ate = [r for r in reun if r[1] <= julho]
            if ate and ate[-1][1][5:7] == "07" and ate[-1][3] is not None:  # o texto diz "até julho": só vale com a reunião de julho na conta
                n.put("fed_acum", ate[-1][3], 0, dF2, f"Fed: alta acumulada esperada até {ate[-1][1][8:10]}/{ate[-1][1][5:7]}/{ate[-1][1][:4]} (pontos-base)")


def calcular(juros_prob: dict | None = None) -> dict:
    """Todos os números da análise: {chave: (valor, casas, data, rótulo)}. A ordem importa: a curva usa o Focus, e o juro real usa a Selic."""
    n = Numeros()
    for conta in (_banco_central, _focus, _curvas, _juro_real, _bolsa_e_credito, _eua, _ocde, _mercados):
        conta(n)
    _chances(n, juros_prob or {})
    return n


def _fmt(v, casas):
    if isinstance(v, int) and casas == 0:
        return str(v)
    return f"{v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def preencher(obj, nums: dict):
    if isinstance(obj, str):
        return re.sub(r"\{([a-z0-9_]+)\}", lambda m: _fmt(nums[m.group(1)][0], nums[m.group(1)][1]) if m.group(1) in nums else "–", obj)
    if isinstance(obj, list):
        return [preencher(x, nums) for x in obj]
    if isinstance(obj, dict):
        return {k: preencher(v, nums) for k, v in obj.items()}
    return obj


TABELA = ["selic", "cdi", "ipca12", "servicos12", "focus_ipca_12m", "focus_ipca_b", "focus_selic_b", "focus_selic_c", "di_1a", "di_2a", "di_5a", "di_10a", "fwd_1a1a",
          "real_2a", "real_5a", "real_10a", "impl_3a", "impl_10a", "ptax", "reer_vs_media", "desemprego", "ibcbr_pico", "inad_12m", "cred_aa_2a", "copom_manut", "copom_corte_abr",
          "t2", "t10", "tips10", "be10", "premio_prazo", "hy", "fed_alta_hoje", "fed_acum", "brent", "vix", "cli_g20", "cli_china",
          "ibov_ano", "spx_ano", "ouro_ano"]


def montar(juros_prob: dict | None = None) -> dict:
    cfg = json.loads((RAIZ / "config" / "analise.json").read_text(encoding="utf-8"))
    if not cfg.get("mostrar"):
        return {}
    nums = calcular(juros_prob)
    out = preencher({k: v for k, v in cfg.items() if not k.startswith("_")}, nums)
    out["numeros"] = [[nums[k][3], _fmt(nums[k][0], nums[k][1]), nums[k][2]] for k in TABELA if k in nums and nums[k][3]]
    return out


def montar_politica(juros_prob: dict | None = None) -> dict:
    """Texto da aba Política (config/analise_politica.json) com os números do dia."""
    arq = RAIZ / "config" / "analise_politica.json"
    if not arq.exists():
        return {}
    cfg = json.loads(arq.read_text(encoding="utf-8"))
    if not cfg.get("mostrar"):
        return {}
    return preencher({k: v for k, v in cfg.items() if not k.startswith("_")}, calcular(juros_prob))


if __name__ == "__main__":
    a = montar()
    print(json.dumps(a["numeros"], ensure_ascii=False, indent=0))
    faltam = sorted(set(re.findall(r"\{([a-z0-9_]+)\}", (RAIZ / "config" / "analise.json").read_text(encoding="utf-8"))) - set(calcular()))
    print("sem valor:", faltam)
