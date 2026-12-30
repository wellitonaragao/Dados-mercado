#!/usr/bin/env python3
"""Mapa do site para quem vai auditar: de cada número na tela até a fonte.

Lê o próprio código (sem executar nada) e escreve documentacao/MAPA.md, com quatro tabelas:
1. visão do menu -> página -> função que desenha;
2. seção da tela -> função que desenha -> bloco de dados que ela usa;
3. bloco de dados da página -> script que calcula -> arquivos CSV que ele lê;
4. arquivo CSV -> script que coleta -> fonte -> unidade.

Uso: python scripts/mapa_auditoria.py            regrava o mapa
     python scripts/mapa_auditoria.py --conferir  só diz se o mapa está em dia (é o que o teste faz)
"""
from __future__ import annotations

import ast
import json
import re
import sys
from pathlib import Path

import modelo_tela

RAIZ = Path(__file__).resolve().parents[1]
SCRIPTS = RAIZ / "scripts"
SERIES = RAIZ / "config" / "catalogo" / "series.json"
SAIDA = RAIZ / "documentacao" / "MAPA.md"


def funcoes_js(modelo: str) -> dict[str, str]:
    """{nome: código} das funções de primeiro nível do modelo (as que começam na margem)."""
    marcas = list(re.finditer(r"^(?:async )?function (\w+)\(|^(?:const|let|var) (\w+) ?=", modelo, re.M))
    fim = [m.start() for m in marcas[1:]] + [len(modelo)]
    return {(m[1] or m[2]): modelo[m.start():f] for m, f in zip(marcas, fim)}


def visoes(modelo: str) -> list[tuple[str, str, str, str]]:
    """(visão, página, título, função que desenha), na ordem do objeto VISOES do modelo."""
    fs = funcoes_js(modelo)
    arquivo = dict(re.findall(r"(\w+): \"([\w.]+\.html)\"", fs["ARQUIVO"]))
    saida = []
    for parte in re.split(r"^  (?=\w+: \{titulo: )", fs["VISOES"], flags=re.M)[1:]:
        nome, titulo = re.match(r"(\w+): \{titulo: [^\"]*\"([^\"]+)\"", parte).groups()
        desenha = re.search(r"desenhar: (?:\(\w*\) => )?\{? ?(\w+)", parte)
        saida.append((nome, arquivo[nome], titulo, desenha[1]))
    return saida


def apelidos(modelo: str) -> dict[str, str]:
    """{constante do JavaScript: bloco de dados da página}, como RF -> rf (de "const RF = D.rf || {}")."""
    diretos = dict(re.findall(r"^const (\w+) = (?:\(D && )?\(?D(?: && D)?\.(\w+)", modelo, re.M))
    derivados = re.findall(r"^const (\w+) = (?:\{\s*\w+: )?(?:\w+\()?(\w+)\.\w+", modelo, re.M)  # const SG = MC.sgs: também é o bloco macro
    return {**{a: diretos[de] for a, de in derivados if de in diretos}, **diretos}


def secoes(modelo: str) -> list[tuple[str, str, list[str]]]:
    """(título da seção, função que desenha, blocos de dados que a função usa)."""
    fs, ap = funcoes_js(modelo), apelidos(modelo)
    conhecidos = set(ap.values()) | {b for _, b, _, _ in blocos()}

    def usa(nome: str, fundo: int = 2) -> set[str]:
        cod = fs.get(nome, "")
        # uma variável local com o mesmo nome do apelido não é o bloco de dados
        achou = {b for a, b in ap.items() if re.search(rf"(?<![\w.$]){a}\b", cod) and not re.search(rf"[\s,]{a} = ", cod)}
        achou |= set(re.findall(r"(?<![\w.])(?:D|B)\.(\w+)", cod)) & conhecidos
        if not achou and fundo:
            for f in set(re.findall(r"(?<![\w.])(\w+)\b", cod)) & set(fs) - {nome}:
                achou |= usa(f, fundo - 1)
        return achou - {"gerado", "pagina"}

    saida = []
    for nome, cod in fs.items():
        for m in re.finditer(r"(?<!function )\bsecao\((?:\"([^\"]+)\"|`([^`]+)`)", cod):
            titulo = re.sub(r"\$\{.*?\}+", "…", m[1] or m[2])
            saida.append((titulo, nome, sorted(usa(nome))))
    return saida


def blocos() -> list[tuple[str, str, str, list[str]]]:
    """(página, bloco, função do gerar_painel, scripts que ela chama), lidos do código do gerador."""
    arvore = ast.parse((SCRIPTS / "gerar_painel.py").read_text(encoding="utf-8"))
    nossos = {p.stem for p in SCRIPTS.glob("*.py")}
    funcs = {f.name: f for f in arvore.body if isinstance(f, ast.FunctionDef)}
    no_topo = {a.name for n in arvore.body if isinstance(n, ast.Import) for a in n.names} & nossos

    def chamadas(no: ast.AST) -> list[str]:
        return [c.func.id for c in ast.walk(no) if isinstance(c, ast.Call) and isinstance(c.func, ast.Name) and c.func.id in funcs]

    def modulos(nome: str) -> set[str]:
        achou = set()
        for n in ast.walk(funcs[nome]):
            if isinstance(n, ast.Import):
                achou |= {a.name for a in n.names} & nossos
            elif isinstance(n, ast.ImportFrom) and n.module in nossos:
                achou.add(n.module)
            elif isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name) and n.value.id in no_topo:
                achou.add(n.value.id)
        return achou - {"comum"}

    principal, valores, saida = funcs["main"], {}, []
    for n in ast.walk(principal):  # variável calculada antes e usada depois na página: guarda de onde ela veio
        if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name) and chamadas(n.value):
            valores.setdefault(n.targets[0].id, []).append((n.lineno, chamadas(n.value)))
    achar = lambda nome: next(n.value for n in ast.walk(principal) if isinstance(n, ast.Assign) and ast.unparse(n.targets[0]) == nome)
    dados, bases = achar("dados"), ast.literal_eval(achar("bases"))
    vistos = set()

    def anotar(pagina: str, bloco: str, valor: ast.AST):
        nomes = {x.id for x in ast.walk(valor) if isinstance(x, ast.Name)}
        fs = chamadas(valor) or [f for x in sorted(nomes) for f in ([c for linha, c in valores.get(x, []) if linha < valor.lineno] or [[]])[-1]]
        fs = list(dict.fromkeys((["macro_seguro"] if "tira" in nomes else []) + fs))  # tira() recorta o que macro_seguro montou
        if fs and (pagina, bloco) not in vistos:
            vistos.add((pagina, bloco))
            saida.append((pagina, bloco, ", ".join(fs), sorted({m for f in fs for m in modulos(f)})))

    for n in ast.walk(principal):
        if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name) and n.targets[0].id == "paginas":
            for pagina, conteudo in zip(n.value.keys, n.value.values):
                for k, v in zip(conteudo.keys, conteudo.values):
                    if k is not None:
                        anotar(pagina.value, k.value, v)
                    elif isinstance(v, ast.DictComp):  # {k: dados[k] for k in bases}: as curvas e carteiras lidas direto dos CSVs
                        for b, base in zip(dados.keys, dados.values):
                            if b.value in bases:
                                anotar(pagina.value, b.value, base)
        elif isinstance(n, ast.For) and "['analises']" in ast.unparse(n.body[0]):
            for pagina in n.iter.elts:
                saida.append((pagina.value, "analises", "analises_seguro", sorted(modulos("analises_seguro"))))
        elif isinstance(n, ast.Assign) and re.fullmatch(r"paginas\['(\w+)'\]\['(\w+)'\]", ast.unparse(n.targets[0])):
            anotar(*re.findall(r"'(\w+)'", ast.unparse(n.targets[0])), n.value)
    return sorted(saida)


def leituras(series: list[dict]) -> dict[str, list[str]]:
    """{script: CSVs do catálogo citados nele, com os dos scripts de cálculo que ele importa}."""
    textos = {p.stem: p.read_text(encoding="utf-8") for p in SCRIPTS.glob("*.py")}
    nomes = {}
    for s in series:
        nomes.setdefault(Path(s["arquivo"]).name, []).append(s["arquivo"])
    return {m: sorted(a for n, arqs in nomes.items() if n in t for a in arqs) for m, t in textos.items()}


def _tabela(cab: list[str], linhas) -> str:
    limpa = lambda x: str(x).replace("|", "\\|").replace("\n", " ")
    return "\n".join(["| " + " | ".join(cab) + " |", "|" + "---|" * len(cab),
                      *("| " + " | ".join(limpa(c) for c in l) + " |" for l in linhas)])


def montar() -> str:
    """Texto completo do mapa."""
    modelo = modelo_tela.montar()
    series = json.loads(SERIES.read_text(encoding="utf-8"))["series"]
    le = leituras(series)
    onde = {f: p.name for p in modelo_tela.partes("codigo") for f in funcoes_js(p.read_text(encoding="utf-8"))}
    cod = lambda xs: ", ".join(f"`{x}`" for x in xs) or "–"
    return "\n\n".join([
        "# Mapa do site: da tela até a fonte",
        "Gerado por `python scripts/mapa_auditoria.py` a partir do código. Não edite à mão: um teste avisa quando fica velho. "
        "O passo a passo de uso está em [COMO_AUDITAR.md](COMO_AUDITAR.md).",
        "## 1. Visões do menu",
        "O nome da visão é o que aparece no endereço depois do `#`. O arquivo está em `scripts/tela/codigo/`.",
        _tabela(["Visão", "Página", "Título", "Função que desenha", "Arquivo"], ((f"`{v}`", p, t, f"`{f}`", f"`{onde[f]}`") for v, p, t, f in visoes(modelo))),
        "## 2. Seções da tela",
        "Procure pelo título que aparece na tela. \"…\" marca um trecho que muda com os dados. O bloco de dados leva à tabela 3.",
        _tabela(["Seção", "Função que desenha", "Arquivo", "Blocos de dados"], ((t, f"`{f}`", f"`{onde[f]}`", cod(b) if b else "cotações buscadas pelo navegador") for t, f, b in secoes(modelo))),
        "## 3. Blocos de dados de cada página",
        "O bloco é a chave dentro de `dados-da-pagina`, no HTML da página. A função do gerador está em `scripts/gerar_painel.py` e o cálculo, no script da última coluna.",
        _tabela(["Página", "Bloco", "Função do gerador", "Script do cálculo"],
                ((p, f"`{b}`", f"`{f}`", cod([f"{m}.py" for m in ms] or ["gerar_painel.py"])) for p, b, f, ms in blocos())),
        "### Arquivos que cada script cita",
        "Inclui o que ele lê e o que ele grava.",
        _tabela(["Script", "Arquivos"], ((f"`{m}.py`", cod(a)) for m, a in sorted(le.items()) if a and m != "catalogo_series")),
        "## 4. Arquivos de dados",
        "Situação de cada um (em dia, atrasado) na página Dados do site.",
        _tabela(["Arquivo", "O que é", "Quem grava", "Fonte", "Unidade"],
                ((f"`{s['arquivo']}`", s["nome"], f"`{s['coletor']}`", s["fonte"], s["unidade"]) for s in sorted(series, key=lambda s: s["arquivo"]))),
    ]) + "\n"


def main() -> int:
    """Regrava o mapa; com --conferir, devolve 1 se ele estiver diferente do código."""
    novo = montar()
    if "--conferir" in sys.argv:
        em_dia = SAIDA.exists() and SAIDA.read_text(encoding="utf-8") == novo
        print("mapa em dia" if em_dia else "mapa desatualizado: rode python scripts/mapa_auditoria.py")
        return 0 if em_dia else 1
    SAIDA.write_text(novo, encoding="utf-8")
    print(f"{SAIDA.relative_to(RAIZ)}: {len(novo.splitlines())} linhas")
    return 0


if __name__ == "__main__":
    sys.exit(main())
