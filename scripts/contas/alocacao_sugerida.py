"""Sugestão de alocação por classe (aba Posicionamento), a partir do cenário e de sinais de preço.

Para cada classe de config/alocacao.json:
    sinal de preço   um número da coleta (analise_numeros.calcular) contra dois limites: +1, 0 ou -1
    visão do cenário a ideia correspondente em config/analise.json: Favorável +1, Neutra 0, Cautela -1
    sugestão         soma dos dois (-2 a +2): Abaixo, Levemente abaixo, Neutro, Levemente acima, Acima

É uma leitura relativa a uma carteira neutra, não recomendação. Os limites ficam em config/alocacao.json.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import json
import math

from comum import avisar

RAIZ = Path(__file__).resolve().parents[2]
CONFIG = RAIZ / "config" / "alocacao.json"

VISAO = {"favorável": 1, "favoravel": 1, "neutra": 0, "neutro": 0, "cautela": -1, "desfavorável": -1}
ROTULO = {2: "Acima", 1: "Levemente acima", 0: "Neutro", -1: "Levemente abaixo", -2: "Abaixo"}


def _media_geo(v):
    v = [x for x in v if x is not None]
    if not v:
        return None
    return (math.prod(1 + x / 100 for x in v) ** (1 / len(v)) - 1) * 100


def _f(x, n=2):
    return f"{x:.{n}f}".replace(".", ",")


def _num(N, k):
    x = N.get(k)
    return None if x is None else x[0]


def _data(N, *ks):
    ds = [N[k][2] for k in ks if k in N and N[k][2]]
    return min(ds) if ds else ""


def _ref_ifi():
    """Estimativa publicada mais nova (IFI), só para comparar."""
    p = RAIZ / "config" / "juro_neutro.json"
    try:
        r = json.loads(p.read_text(encoding="utf-8"))["referencias"]
        return f"; na IFI, {_f(float(r[-1]['valor']), 1)}%"
    except (OSError, ValueError, KeyError, IndexError) as e:  # a comparação sai do texto; a sugestão não muda
        avisar("estimativa da IFI na sugestão de alocação", e)
        return ""


def _sinais(N: dict, RE: dict | None) -> dict:
    """{regra: (valor, texto do número, data)}; só entra o que tem dado."""
    out = {}
    # o mesmo juro neutro do resto do site: a hipótese do Banco Central (config/referencias.json)
    jn = json.loads((RAIZ / "config" / "referencias.json").read_text(encoding="utf-8")).get("juro_neutro_real")
    jr = _num(N, "juro_real_exante")
    if jr is not None and jn is not None:
        out["juro_real_vs_neutro"] = (jr - jn, f"{_f(jr, 1)}% − {_f(jn, 1)}% (neutro do Banco Central{_ref_ifi()})", _data(N, "juro_real_exante"))
    ipca = (RE or {}).get("ipca") or []
    i3 = _num(N, "impl_3a")
    if i3 is not None and len(ipca) >= 3:
        f3 = _media_geo(ipca[:3])
        out["implicita_curta"] = (i3 - f3, f"{_f(i3)}% implícita − {_f(f3)}% Focus", _data(N, "impl_3a"))
    i10, fl = _num(N, "impl_10a"), _num(N, "focus_ipca_longo")
    if i10 is not None and fl is not None:
        out["implicita_longa"] = (i10 - fl, f"{_f(i10)}% implícita − {_f(fl)}% Focus", _data(N, "impl_10a"))
    sp = _num(N, "cred_aa_2a")
    if sp is not None:
        out["spread_aa"] = (sp, f"AA 2 anos: {_f(sp)} p.p.", _data(N, "cred_aa_2a"))
    pl, r10 = _num(N, "pl_ibov"), _num(N, "real_10a")
    if pl and r10 is not None:
        out["premio_bolsa"] = (100 / pl - r10, f"{_f(100 / pl, 1)}% lucro/preço − {_f(r10, 1)}% NTN-B 10a", _data(N, "pl_ibov", "real_10a"))
    eua = (RE or {}).get("eua") or {}
    cdi = _num(N, "cdi")
    if cdi is not None and eua.get("ff") is not None:
        out["diferencial_juros"] = (cdi - eua["ff"], f"CDI {_f(cdi)}% − Fed Funds {_f(eua['ff'])}%", _data(N, "cdi"))
    if eua.get("ust5") is not None and eua.get("ff") is not None:
        out["treasury_hedge"] = (eua["ust5"] - eua["ff"], f"Treasury 5a {_f(eua['ust5'])}% − Fed Funds {_f(eua['ff'])}%", (RE.get("datas") or {}).get("eua", ""))
    return out


def montar(N: dict, analise: dict, RE: dict | None) -> dict:
    """Sugestão por classe (acima, neutro ou abaixo): junta o sinal de preço da regra (config/alocacao.json) com a visão escrita na análise do
    cenário."""
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    S = _sinais(N, RE)
    ideias = {i["classe"]: i for g in (analise.get("ideias") or {}).values() for i in g}
    linhas = []
    for c in cfg["classes"]:
        regra = c.get("regra") or ""
        texto = c.get("texto_regra", "").format(**{k: f"{v:.1f}".replace(".", ",") if isinstance(v, (int, float)) and not isinstance(v, bool) else v for k, v in c.items()})
        sinal = valor = numero = data = None
        if regra and regra in S:
            valor, numero, data = S[regra]
            if regra == "treasury_hedge":
                custo = ((RE or {}).get("eua") or {}).get("custo_hedge")
                if custo is None:
                    custo = c.get("custo_b3", 0.0)
                valor -= custo
                numero += f" − {_f(custo)} p.p. de hedge na B3"
            sinal = 1 if valor >= c["alto"] else -1 if valor <= c["baixo"] else 0
            if c.get("inverte"):
                sinal = -sinal
        ide = ideias.get(c.get("ideia") or "")
        vis = VISAO.get((ide or {}).get("visao", "").strip().lower()) if ide else None
        tem = [x for x in (sinal, vis) if x is not None]
        nota = sum(tem) if tem else None
        if nota is not None and len(tem) == 1:
            nota = max(-1, min(1, nota))  # com um só sinal, no máximo "levemente"
        linhas.append({
            "classe": c["classe"], "grupo": c.get("grupo", ""), "regra": texto,
            "valor": None if valor is None else round(valor, 2), "numero": numero or "", "data": data or "",
            "sinal": sinal, "visao": (ide or {}).get("visao"), "conviccao": (ide or {}).get("conviccao"),
            "ideia": (ide or {}).get("classe"), "porque": (ide or {}).get("porque", ""),
            "nota": nota, "sugestao": ROTULO.get(nota, "Sem sugestão") if nota is not None else "Sem sugestão",
            "alto": c.get("alto"), "baixo": c.get("baixo"), "inverte": bool(c.get("inverte")),
        })
    return {"atualizado_em": cfg.get("atualizado_em"), "analise_em": analise.get("atualizado_em"), "linhas": linhas}


if __name__ == "__main__":
    import sys
    import analise_numeros
    import retorno_esperado
    N = analise_numeros.calcular()
    an = json.loads((RAIZ / "config" / "analise.json").read_text(encoding="utf-8"))
    r = montar(N, an, retorno_esperado.montar())
    for x in r["linhas"]:
        print(f"{x['classe']:<38} {x['sugestao']:<18} preço {x['sinal']!s:>4} ({x['numero']}) cenário {x['visao']}")
