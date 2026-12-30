"""Resumo do dia sem repetição: pauta para quem escreve, conferência contra as edições anteriores e registro das edições.

    python scripts/resumo_diario.py pauta      o que já foi dito, os formatos livres e o que saiu do normal
    python scripts/resumo_diario.py conferir   confere config/cenario.json; se passar, registra a edição

O texto continua em config/cenario.json: "resumo_geral" é a história e "edicao" traz formato, título, abertura, notas curtas,
número do dia e "Fique atento"; "mudancas" é o "Em 30 segundos" e o título e a leitura de cada foco, a "Análise completa". A conferência
também olha as aberturas de Política e de Posicionamento. As regras de escrita ficam no "_estilo" do mesmo arquivo. As edições publicadas ficam em
dados/cenario/edicoes.json (só acrescenta; a do dia pode ser refeita). A coleta diária também registra
(macro.atualizar), para o histórico não depender da conferência.
"""
from __future__ import annotations

import caminhos  # noqa: F401  (acha os programas das outras pastas)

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
TRINTA = (4, 6, 115, 8)            # "Em 30 segundos": de 4 a 6 frases, até 115 palavras e 8 números no total
LEITURA_REGIAO = (60, 130, 6)      # "Análise completa": palavras e números por região
# aberturas das outras páginas, no mesmo tom: arquivo, campo, palavras (os parágrafos são de 3 a 5)
PAGINAS = (("analise_politica.json", "sintese", (150, 260)), ("analise_politica.json", "resumo_mercado", (170, 290)), ("analise.json", "sintese", (170, 290)))
MAX_IGUAIS = 0.04     # parte das sequências de 4 palavras que já apareceu em alguma das edições da janela


def ler() -> list[dict]:
    return json.loads(ARQ.read_text(encoding="utf-8")) if ARQ.exists() else []


def edicao(cfg: dict) -> dict:
    """A edição do config num formato só; sem o bloco 'edicao' do mesmo dia, vale só o texto."""
    e = cfg.get("edicao") or {}
    data = str(cfg.get("atualizado_em") or "")[:10]
    return {**({k: v for k, v in e.items() if k != "data"} if e.get("data") == data else {}), "data": data, "texto": cfg.get("resumo_geral") or ""}


def segura(cfg: dict) -> dict:
    """O config sem as partes da edição em formato errado, para um campo malformado não derrubar a página inicial."""
    cfg = {**cfg, "atualizado_em": str(cfg.get("atualizado_em") or "")[:10]}
    if "mudancas" in cfg:
        cfg["mudancas"] = [x for x in cfg["mudancas"] if isinstance(x, str)] if isinstance(cfg["mudancas"], list) else []
    if "focos" in cfg:
        cfg["focos"] = [{**{k: v for k, v in x.items() if k not in ("titulo", "leitura") or isinstance(v, str)}, "temas": [t for t in x["temas"] if isinstance(t, dict)] if isinstance(x.get("temas"), list) else []}
                        for x in (cfg["focos"] if isinstance(cfg["focos"], list) else []) if isinstance(x, dict)]
    e = cfg.get("edicao")
    if not isinstance(e, dict) or not isinstance(e.get("titulo"), str) or not isinstance(cfg.get("resumo_geral"), str):
        return {**{k: v for k, v in cfg.items() if k != "edicao"}, "resumo_geral": cfg.get("resumo_geral") if isinstance(cfg.get("resumo_geral"), str) else ""}
    lista = lambda x: [i for i in x if isinstance(i, dict) and isinstance(i.get("texto"), str)] if isinstance(x, list) else []  # noqa: E731
    e = {**e, "data": str(e.get("data") or "")[:10], "abertura": e.get("abertura") if isinstance(e.get("abertura"), str) else "",
         "notas": [n for n in lista(e.get("notas")) if isinstance(n.get("titulo"), str)],
         "atento": [a if _data(a.get("quando")) else {"texto": a["texto"]} for a in lista(e.get("atento"))]}
    if not (isinstance(e.get("numero"), dict) and all(isinstance(e["numero"].get(k), str) for k in ("indicador", "valor", "texto"))):
        e.pop("numero", None)
    return {**cfg, "edicao": e}


def com_eventos_fixos(cfg: dict, fixos: list) -> dict:
    """Eventos que o usuário pediu para manter (config/eventos_fixos.json): se a rotina que reescreve o cenário deixar um
    deles de fora, a página mostra a cópia guardada, com a data dela."""
    eventos = [e for e in cfg.get("eventos") or [] if isinstance(e, dict)]
    tem = {e.get("id") for e in eventos} | {e.get("titulo") for e in eventos}
    return {**cfg, "eventos": eventos + [f for f in fixos if f["id"] not in tem and f["titulo"] not in tem]}


def _data(x) -> date | None:
    try:
        return date.fromisoformat(x) if isinstance(x, str) and len(x) == 10 else None
    except ValueError:
        return None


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


PROIBIDO = (
    # nomes de programa ("Minha Casa, Minha Vida", "Meu INSS") não são primeira pessoa
    (re.compile(r"\b(eu|acho|achamos|(?!minha (casa|vida)\b|meu inss\b)(meus?|minhas?))\b", re.I), "primeira pessoa"),
    # só o imperativo, no começo da frase: "o mercado espera que o BC compre dólares" é notícia
    (re.compile(r"(?:^|[.!?:;]\s+)(compre|venda já|invista|aplique em)\b|\b(recomendamos|recomendo|vale a pena (comprar|vender)|hora de (comprar|vender))\b", re.I | re.M),
     "conselho de compra ou venda"),
)


def com_sinal(t: str) -> list[str]:
    """Números inteiros do texto, com o sinal de menos: 2,84 não é 12,84 nem −2,84."""
    return [x.replace("−", "-") for x in re.findall(r"(?:(?<![\w,.])[-−])?\d+(?:[.,]\d+)*", t)]


def avisos(nova: dict) -> list[str]:
    """Números para reler antes de publicar: os citados junto do Focus que não estão nas pesquisas do último mês."""
    f = RAIZ / "dados" / "macro" / "focus_anuais.csv"
    if not f.exists():
        return []
    import pandas as pd
    d = pd.read_csv(f, dtype={"data": str})
    v = [abs(x) for x in d[d.data >= sorted(d.data.unique())[-20:][0]].mediana.dropna().unique()]
    fora = []
    for frase in re.split(r"(?<=[.!?])\s+", corrido(nova)):
        for n in numeros(frase) if "Focus" in frase else []:
            casas, x = len(n.partition(",")[2]), float(n.replace(".", "").replace(",", "."))
            if not any(abs(round(y, casas) - x) < 10 ** -casas * 0.51 for y in v):
                fora.append(f"{n} aparece junto do Focus e não está nas medianas das últimas pesquisas: \"{frase[:110]}\"")
    return fora


def conferir(nova: dict, hist: list[dict], ids: set[str] | dict[str, str]) -> list[str]:
    """Lista do que falta para a edição não repetir as anteriores; vazia = pode publicar. `ids` pode trazer o valor que a
    página mostra para cada indicador; aí o número do dia precisa ser igual a ele."""
    tipos = [k for k, t in (("abertura", str), ("notas", list), ("atento", list), ("numero", dict)) if nova.get(k) is not None and not isinstance(nova[k], t)]
    tipos += [k for k in ("notas", "atento") if k not in tipos and not all(isinstance(x, dict) for x in nova.get(k) or [])]
    if tipos or not isinstance(nova["texto"], str):
        return [f"formato errado em {', '.join(tipos) or 'resumo_geral'}: veja o '_estilo' (notas e atento são listas de {{'titulo', 'texto'}} e {{'texto', 'quando'}})."]
    ant = [h for h in hist if h["data"] < nova["data"]][-JANELA:]
    pars, texto, titulo = paragrafos(nova["texto"]), nova["texto"], nova.get("titulo") or ""
    erros = []
    if not titulo or len(titulo) > 90:
        erros.append("edicao.titulo: escreva um título de até 90 letras (e edicao.data igual a atualizado_em).")
    if titulo.endswith(".") or re.search(r"\b(?!24/7\b)(0?[1-9]|[12]\d|3[01])/(0?[1-9]|1[0-2])\b", titulo):
        erros.append("edicao.titulo: sem data e sem ponto final.")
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
    elif isinstance(ids, dict) and (na_pagina := com_sinal(ids[num["indicador"]] or "")) and na_pagina[0] not in com_sinal(str(num["valor"])):
        erros.append(f"edicao.numero: a página mostra {ids[num['indicador']]} para '{num['indicador']}', e a edição diz {num['valor']}.")
    quando = [a["quando"] for a in atento if a.get("quando")]
    if not ATENTO[0] <= len(atento) <= ATENTO[1] or not all(a.get("texto") for a in atento) or not quando or not all(re.fullmatch(r"\d{4}-\d\d-\d\d", q) for q in quando):
        erros.append(f"edicao.atento: de {ATENTO[0]} a {ATENTO[1]} itens com texto, e 'quando' (AAAA-MM-DD) nos que têm data; pelo menos um tem.")
    elif any(_data(q) is None for q in quando) or quando != sorted(quando) or quando[0] < nova["data"]:
        erros.append("edicao.atento: as datas precisam existir, vir em ordem e não ser anteriores à edição.")
    from ultimas_noticias import BLOQUEIO
    tudo = " ".join([titulo, corrido(nova), *(n.get("titulo") or "" for n in notas), *(a.get("texto") or "" for a in atento), str(num.get("texto") or "")])
    if BLOQUEIO.search(tudo):
        erros.append("O texto cita entidade, fundo de pensão ou plano de benefício, que não podem aparecer no site.")
    sem_aspas = re.sub(r"[\"“][^\"”]*[\"”]", " ", tudo)
    for padrao, nome in PROIBIDO:
        if m := padrao.search(sem_aspas):
            erros.append(f"Sem {nome} no texto (\"{m.group(0)}\").")
    if re.search(r"[–—]", " ".join([titulo, corrido(nova), *(n.get("titulo") or "" for n in notas), *(a.get("texto") or "" for a in atento)])):
        erros.append("Sem travessão no título, na abertura, na história, nas notas e no 'Fique atento'.")
    return erros


def _proibido(nome: str, texto: str) -> list[str]:
    from ultimas_noticias import BLOQUEIO
    sem_aspas = re.sub(r"[\"“][^\"”]*[\"”]", " ", texto)
    return ([f"{nome}: cita entidade, fundo de pensão ou plano de benefício, que não podem aparecer no site."] if BLOQUEIO.search(texto) else []) + (
        [f"{nome}: sem travessão."] if re.search(r"[–—]", texto) else []) + [f"{nome}: sem {oque} (\"{m.group(0)}\")." for padrao, oque in PROIBIDO if (m := padrao.search(sem_aspas))]


def conferir_niveis(cfg: dict) -> list[str]:
    """'Em 30 segundos' (mudancas) e 'Análise completa' (titulo e leitura de cada região) no tom da leitura do dia."""
    m, erros = [x for x in cfg.get("mudancas") or [] if isinstance(x, str)], []
    n, k = len(" ".join(m).split()), len(numeros(" ".join(m)))
    if not TRINTA[0] <= len(m) <= TRINTA[1] or n > TRINTA[2] or k > TRINTA[3]:
        erros.append(f"mudancas: {len(m)} frases, {n} palavras e {k} números; para caber em 30 segundos, de {TRINTA[0]} a {TRINTA[1]} frases, até {TRINTA[2]} palavras e {TRINTA[3]} números.")
    erros += _proibido("mudancas", " ".join(m))
    for f in cfg.get("focos") or []:
        t, x = f.get("titulo") or "", f.get("leitura") or ""
        n, k = len(x.split()), len(numeros(x))
        if not t or len(t) > 60 or t.endswith(".") or not LEITURA_REGIAO[0] <= n <= LEITURA_REGIAO[1] or k > LEITURA_REGIAO[2]:
            erros.append(f"focos '{f.get('id')}': título de até 60 letras sem ponto final (tem {len(t)}) e leitura de {LEITURA_REGIAO[0]} a {LEITURA_REGIAO[1]} palavras e até {LEITURA_REGIAO[2]} números (tem {n} e {k}).")
        erros += _proibido(f"focos '{f.get('id')}'", f"{t}. {x}")
    return erros


def conferir_paginas(pasta: Path = CFG.parent) -> list[str]:
    """As aberturas de Política e de Posicionamento."""
    erros = []
    for arq, campo, (a, b) in PAGINAS:
        v = json.loads((pasta / arq).read_text(encoding="utf-8")).get(campo) or ""
        pars = v if isinstance(v, list) else paragrafos(v)
        n = len(" ".join(pars).split())
        if not a <= n <= b or not PARAGRAFOS[0] <= len(pars) <= PARAGRAFOS[1]:
            erros.append(f"{arq}, {campo}: {n} palavras em {len(pars)} parágrafos; o tamanho é de {a} a {b} palavras em {PARAGRAFOS[0]} a {PARAGRAFOS[1]} parágrafos.")
        erros += _proibido(f"{arq}, {campo}", " ".join(pars))
    return erros


def pauta(hist: list[dict], hoje: date) -> str:
    """Texto de apoio para quem escreve o resumo: formatos livres, assuntos e números já usados, promessas a cobrar e movimentos do dia."""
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
    """Linha de comando: "pauta" mostra o apoio à escrita; "conferir" valida o texto do dia antes de publicar."""
    acao = sys.argv[1] if len(sys.argv) > 1 else ""
    cfg = json.loads(CFG.read_text(encoding="utf-8"))
    if acao == "pauta":
        from comum import hoje_brasilia
        print(pauta(ler(), hoje_brasilia()))
        return 0
    if acao != "conferir":
        print(__doc__)
        return 2
    ids = {i["id"]: "" for i in json.loads(INDICADORES.read_text(encoding="utf-8"))["indicadores"]}
    import visao_geral
    ids |= {i["id"]: i.get("valor_txt") or "" for i in visao_geral.montar()["indicadores"] if not i.get("sem_dados")}
    erros = conferir(edicao(cfg), ler(), ids) + conferir_niveis(cfg) + conferir_paginas()
    if erros:
        print("Ajuste antes de publicar:\n- " + "\n- ".join(erros))
        return 1
    atualizar()
    if av := avisos(edicao(cfg)):
        print("Releia (não impede de publicar):\n- " + "\n- ".join(av))
    print("Edição conferida e registrada em dados/cenario/edicoes.json.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
