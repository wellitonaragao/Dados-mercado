"""Resumo do dia sem repetição: pauta para quem escreve, conferência contra as edições anteriores e registro das edições.

    python scripts/resumo_diario.py pauta      o que já foi dito, os formatos livres e o que saiu do normal
    python scripts/resumo_diario.py conferir   confere config/cenario.json; se passar, registra a edição

O texto continua em config/cenario.json: "resumo_geral" é a história e "edicao" traz formato, título, abertura, notas curtas,
número do dia e "Fique atento". As regras de escrita ficam no "_estilo" do mesmo arquivo. As edições publicadas ficam em
dados/cenario/edicoes.json (só acrescenta; a do dia pode ser refeita). A coleta diária também registra
(macro.atualizar), para o histórico não depender da conferência.
"""
from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CFG = RAIZ / "config" / "cenario.json"
ARQ = RAIZ / "dados" / "cenario" / "edicoes.json"
INDICADORES = RAIZ / "config" / "visao_geral.json"

FORMATOS = {
    "historia": "um fato só: de onde veio, o que mudou e até onde pode chegar",
    "contraste": "dois mercados ou dois dados que contam histórias diferentes no mesmo dia",
    "pergunta": "a pergunta que o mercado está fazendo, com o que pesa de cada lado",
    "numero": "começa por um número pouco comum e explica o que está por trás dele",
    "semana": "segunda-feira: o que decide a semana; sexta-feira: o que a semana mudou",
}
ASSUNTOS = {
    "petróleo e Irã": r"\bBrent\b|petr[óo]leo|petroleir|Ormuz|\bIrã\b",
    "Ibovespa": r"Ibovespa",
    "dólar": r"\bdólar\b",
    "juros futuros": r"juros futuros|\bDIs?\b",
    "Copom e Selic": r"Copom|\bSelic\b",
    "ajuste fiscal": r"\bfiscal\b|Orçamento|emendas|dívida (bruta|pública)",
    "Fed": r"\bFed\b",
    "Treasury": r"Treasur",
    "bolsa americana": r"S&P|Nasdaq",
    "China": r"China|chines|Pequim",
}
ABERTURAS_GASTAS = ("no brasil", "lá fora", "para acompanhar", "no exterior", "no fiscal", "aqui,", "enquanto isso")
JANELA = 5            # edições anteriores que contam
MAX_NUMEROS = 8       # os números do dia já estão no quadro ao lado
PALAVRAS = (150, 290)
PARAGRAFOS = (3, 5)
PALAVRAS_ABERTURA = (40, 100)
PALAVRAS_NOTA = (12, 90)
NOTAS, ATENTO = (3, 5), (2, 5)
MAX_IGUAIS = 0.04     # parte das sequências de 4 palavras que já apareceu em alguma das edições da janela


def ler() -> list[dict]:
    return json.loads(ARQ.read_text(encoding="utf-8")) if ARQ.exists() else []


def edicao(cfg: dict) -> dict:
    """A edição do config num formato só; sem o bloco 'edicao' do mesmo dia, vale só o texto."""
    e = cfg.get("edicao") or {}
    data = str(cfg.get("atualizado_em") or "")[:10]
    return {**({k: v for k, v in e.items() if k != "data"} if e.get("data") == data else {}), "data": data, "texto": cfg.get("resumo_geral") or ""}


def combinar(hist: list[dict], nova: dict) -> list[dict]:
    if not nova["data"] or not nova["texto"]:
        return hist
    return sorted([h for h in hist if h["data"] != nova["data"]] + [nova], key=lambda h: h["data"])


def atualizar() -> list[dict]:
    hist = combinar(ler(), edicao(json.loads(CFG.read_text(encoding="utf-8"))))
    ARQ.write_text(json.dumps(hist, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return hist


def paragrafos(texto: str) -> list[str]:
    return [p.strip() for p in re.split(r"\n\s*\n", texto) if p.strip()]


def abertura(par: str) -> str:
    return " ".join(par.lower().split()[:2])


def numeros(texto: str) -> list[str]:
    """Números que pesam na leitura: fora datas, anos, prazos ("10 anos") e nomes de índice."""
    t = re.sub(r"S&P 500|\d{1,2}/\d{1,2}(/\d{4})?|\d{1,2}º?\s+de\s+[a-zç]+|\b(19|20)\d\d\b|\b\d+\s+(anos?|meses|mês|dias?)\b", " ", texto)
    return re.findall(r"\d+(?:[.,]\d+)*", t)


def assuntos(texto: str) -> set[str]:
    return {a for a, padrao in ASSUNTOS.items() if re.search(padrao, texto)}


def sequencias(texto: str) -> set[tuple]:
    p = re.findall(r"\w+", texto.lower())
    return set(zip(*(p[i:] for i in range(4))))


def corrido(e: dict) -> str:
    """Tudo o que a pessoa lê na edição, para comparar uma com a outra."""
    return "\n\n".join([e.get("abertura") or "", e["texto"], *(n.get("texto") or "" for n in e.get("notas") or [])])


def gastos(anteriores: list[dict]) -> set[str]:
    """Assuntos que estiveram em pelo menos 3 das últimas 5 edições."""
    vistos = [assuntos(e["texto"]) for e in anteriores[-JANELA:]]
    return {a for a in ASSUNTOS if sum(a in v for v in vistos) >= 3}


def conferir(nova: dict, hist: list[dict], ids: set[str]) -> list[str]:
    """Lista do que falta para a edição não repetir as anteriores; vazia = pode publicar."""
    ant = [h for h in hist if h["data"] < nova["data"]][-JANELA:]
    pars, texto, titulo = paragrafos(nova["texto"]), nova["texto"], nova.get("titulo") or ""
    erros = []
    if not titulo or len(titulo) > 90:
        erros.append("edicao.titulo: escreva um título de até 90 letras (e edicao.data igual a atualizado_em).")
    if nova.get("formato") not in FORMATOS:
        erros.append(f"edicao.formato: use um destes: {', '.join(FORMATOS)}.")
    elif nova["formato"] in [h.get("formato") for h in ant[-2:]]:
        erros.append(f"edicao.formato: '{nova['formato']}' já foi usado numa das duas últimas edições; troque.")
    n = len(texto.split())
    if not PALAVRAS[0] <= n <= PALAVRAS[1] or not PARAGRAFOS[0] <= len(pars) <= PARAGRAFOS[1]:
        erros.append(f"resumo_geral: {n} palavras em {len(pars)} parágrafos; o tamanho é de {PALAVRAS[0]} a {PALAVRAS[1]} palavras em {PARAGRAFOS[0]} a {PARAGRAFOS[1]} parágrafos.")
    abre, notas, atento = nova.get("abertura") or "", nova.get("notas") or [], nova.get("atento") or []
    if not PALAVRAS_ABERTURA[0] <= len(abre.split()) <= PALAVRAS_ABERTURA[1] or len(paragrafos(abre)) != 2 or re.match(r"(bom dia|boa tarde|boa noite|olá|oi)\b", abre, re.I):
        erros.append(f"edicao.abertura: 2 parágrafos, de {PALAVRAS_ABERTURA[0]} a {PALAVRAS_ABERTURA[1]} palavras, sem cumprimento (a página põe o da hora de quem lê).")
    elif numeros(abre):
        erros.append("edicao.abertura: sem números; eles entram no corpo.")
    elif abertura(abre) in {abertura(h.get("abertura") or "") for h in ant}:
        erros.append("edicao.abertura: começa como a de uma edição recente; mude.")
    if not NOTAS[0] <= len(notas) <= NOTAS[1]:
        erros.append(f"edicao.notas: de {NOTAS[0]} a {NOTAS[1]} notas; esta tem {len(notas)}.")
    velhos = {(n.get("titulo") or "").lower() for h in ant for n in h.get("notas") or []}
    for n in notas:
        t, k = n.get("titulo") or "", len((n.get("texto") or "").split())
        if not t or len(t) > 45 or not PALAVRAS_NOTA[0] <= k <= PALAVRAS_NOTA[1]:
            erros.append(f"edicao.notas: '{t}' precisa de título de até 45 letras e texto de {PALAVRAS_NOTA[0]} a {PALAVRAS_NOTA[1]} palavras (tem {k}).")
        if t.lower() in velhos:
            erros.append(f"edicao.notas: '{t}' já foi título nas últimas {JANELA} edições; escreva outro.")
    if len(numeros(texto)) > MAX_NUMEROS:
        erros.append(f"resumo_geral: {len(numeros(texto))} números; fique com até {MAX_NUMEROS}, os que a história precisa.")
    usadas = {abertura(p) for h in ant for p in paragrafos(h["texto"])}
    for p in pars:
        if p.lower().startswith(ABERTURAS_GASTAS) or abertura(p) in usadas:
            erros.append(f"resumo_geral: parágrafo começa como outro recente (\"{' '.join(p.split()[:3])}…\"); mude a abertura.")
    for a in sorted(gastos(ant) & assuntos(texto) - assuntos(titulo)):
        erros.append(f"resumo_geral: '{a}' já esteve em 3 das últimas {JANELA} edições; só volta se for o tema do título, ou então numa nota, com o que mudou.")
    seqs = sequencias(corrido(nova))
    for h in ant:
        iguais = len(seqs & sequencias(corrido(h))) / max(1, len(seqs))
        if iguais > MAX_IGUAIS:
            erros.append(f"{iguais:.0%} das frases repetem a edição de {h['data']}; reescreva.")
    num = nova.get("numero") or {}
    if num.get("indicador") not in ids or not num.get("valor") or not num.get("texto"):
        erros.append("edicao.numero: precisa de valor, texto e indicador (um id de config/visao_geral.json, para o gráfico).")
    elif num["indicador"] in [(h.get("numero") or {}).get("indicador") for h in ant]:
        erros.append(f"edicao.numero: o indicador '{num['indicador']}' já foi o número do dia nas últimas {JANELA} edições; escolha outro.")
    quando = [a["quando"] for a in atento if a.get("quando")]
    if not ATENTO[0] <= len(atento) <= ATENTO[1] or not all(a.get("texto") for a in atento) or not quando or not all(re.fullmatch(r"\d{4}-\d\d-\d\d", q) for q in quando):
        erros.append(f"edicao.atento: de {ATENTO[0]} a {ATENTO[1]} itens com texto, e 'quando' (AAAA-MM-DD) nos que têm data; pelo menos um tem.")
    if re.search(r"[–—]", " ".join([titulo, corrido(nova), *(n.get("titulo") or "" for n in notas), *(a.get("texto") or "" for a in atento)])):
        erros.append("Sem travessão no título, na abertura, na história, nas notas e no 'Fique atento'.")
    return erros


def pauta(hist: list[dict], hoje: date) -> str:
    import visao_geral
    ant = [h for h in hist if h["data"] < hoje.isoformat()][-JANELA:]
    usados = [h.get("formato") for h in ant[-2:]]
    ind = [i for i in visao_geral.montar()["indicadores"] if not i.get("sem_dados")]
    lin = ["FORMATOS LIVRES HOJE"] + [f"- {k}: {v}" for k, v in FORMATOS.items() if k not in usados]
    lin += ["", f"ASSUNTOS GASTOS (3 ou mais das últimas {JANELA} edições): só no título ou numa nota, com o que mudou",
            "- " + (", ".join(sorted(gastos(ant))) or "nenhum")]
    lin += ["", "JÁ USADOS", *(f"- {h['data']}: {h.get('titulo') or h['texto'][:90]} | número: {(h.get('numero') or {}).get('indicador') or 'nenhum'}" for h in ant)]
    lin += ["", "FIQUE ATENTO DAS EDIÇÕES ANTERIORES (conte o que aconteceu com o que venceu)",
            *(f"- {h['data']}, para {a.get('quando') or 'sem data'}: {a['texto']}" for h in ant for a in h.get("atento") or [])]
    for k, nome in (("d", "NO DIA"), ("s", "NA SEMANA")):
        mov = sorted((i for i in ind if i["var_z"].get(k)), key=lambda i: -abs(i["var_z"][k]))[:6]
        lin += ["", f"MAIS FORA DO NORMAL {nome}", *(f"- {i['nome']} ({i['id']}): {i['var_txt'][k]}, {abs(i['var_z'][k]):.1f} vez(es) a oscilação típica, dado de {i['data']}" for i in mov)]
    ext = [i for i in ind if i.get("percentil") is not None and not 5 < i["percentil"] < 95]
    lin += ["", "PERTO DO EXTREMO DA PRÓPRIA HISTÓRIA", *(f"- {i['nome']} ({i['id']}): {i['valor_txt']}, acima de {i['percentil']:.0f}% dos últimos {i['anos_hist']} anos" for i in ext)]
    return "\n".join(lin)


def main() -> int:
    acao = sys.argv[1] if len(sys.argv) > 1 else ""
    cfg = json.loads(CFG.read_text(encoding="utf-8"))
    if acao == "pauta":
        from comum import hoje_brasilia
        print(pauta(ler(), hoje_brasilia()))
        return 0
    if acao != "conferir":
        print(__doc__)
        return 2
    ids = {i["id"] for i in json.loads(INDICADORES.read_text(encoding="utf-8"))["indicadores"]}
    erros = conferir(edicao(cfg), ler(), ids)
    if erros:
        print("Ajuste antes de publicar:\n- " + "\n- ".join(erros))
        return 1
    atualizar()
    print("Edição conferida e registrada em dados/cenario/edicoes.json.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
