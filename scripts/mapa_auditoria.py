#!/usr/bin/env python3
"""Mapa do site para quem vai auditar: cada seção da tela, a conta por trás dela e os arquivos de dados que ela usa.

Uso: python scripts/mapa_auditoria.py "juro real"   mostra só as seções com esse texto, já com a fonte de cada arquivo
     python scripts/mapa_auditoria.py               regrava documentacao/MAPA.md
     python scripts/mapa_auditoria.py --conferir    só diz se o mapa está em dia (é o que o teste faz)

Lê o código sem executar nada. O caminho seguido é: seção -> blocos de dados que o trecho dela usa (JavaScript) -> função que
monta cada bloco (Python) -> arquivos citados nessa função e nas funções que ela chama.
"""
from __future__ import annotations

import caminhos  # noqa: F401  (acha os programas das outras pastas)

import ast
import json
import re
import sys
import unicodedata
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

import modelo_tela

RAIZ = Path(__file__).resolve().parents[1]
SCRIPTS = RAIZ / "scripts"
SERIES = RAIZ / "config" / "catalogo" / "series.json"
SAIDA = RAIZ / "documentacao" / "MAPA.md"
TEXTOS = {"cfg", "entenda", "referencias", "impactos", "transmissao", "ferramentas", "grupos", "regras"}  # partes escritas em config/, sem arquivo de dados
SEM_CONTA = {"comum", "compacta"}  # utilidades: não são a conta de ninguém


# ---------------------------------------------------------------- Python: que função monta o bloco e que arquivos ela alcança
class Codigo:
    """Índice das funções e constantes dos scripts, com quem cada uma chama."""

    def __init__(self, series: list[dict]):
        """Lê todos os scripts e guarda funções, constantes e imports de cada um."""
        self.csvs = defaultdict(list)
        for s in series:
            self.csvs[Path(s["arquivo"]).name].append(s["arquivo"])
        self.nos, self.mods = {}, {}  # {(script, nome): código}, {script: {apelido: (script, nome ou None)}}
        self.onde = {p.stem: p.relative_to(SCRIPTS).as_posix() for p in SCRIPTS.rglob("*.py")}  # {programa: caminho dentro de scripts/}
        arvores = {m: ast.parse((SCRIPTS / p).read_text(encoding="utf-8")) for m, p in self.onde.items()}
        for m, arv in arvores.items():
            self.mods[m] = {}
            for n in ast.walk(arv):
                if isinstance(n, ast.Import):
                    self.mods[m].update({a.asname or a.name: (a.name, None) for a in n.names if a.name in arvores})
                elif isinstance(n, ast.ImportFrom) and n.module in arvores:
                    self.mods[m].update({a.asname or a.name: (n.module, a.name) for a in n.names})
            for n in arv.body:
                if isinstance(n, (ast.FunctionDef, ast.ClassDef)):
                    self.nos[m, n.name] = n
                elif isinstance(n, ast.Assign):
                    self.nos.update({(m, t.id): n.value for t in n.targets if isinstance(t, ast.Name)})

    def refs(self, m: str, no: ast.AST) -> set[tuple[str, str]]:
        """Funções e constantes dos nossos scripts citadas neste trecho."""
        achou = set()
        for n in ast.walk(no):
            if isinstance(n, ast.Name):
                de = self.mods[m].get(n.id)
                achou.add(de if de and de[1] else (m, n.id))
            elif isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name) and n.value.id in self.mods[m]:
                achou.add((self.mods[m][n.value.id][0], n.attr))
        return achou & self.nos.keys()

    def arquivos(self, m: str, nos: list[ast.AST]) -> set[str]:
        """Arquivos do catálogo citados no trecho e em tudo o que ele chama."""
        fila, vistos, textos = [(m, n) for n in nos], set(), set()
        while fila:
            mod, no = fila.pop()
            textos |= {n.value for n in ast.walk(no) if isinstance(n, ast.Constant) and isinstance(n.value, str) and len(n.value) < 80}
            for r in self.refs(mod, no) - vistos:
                vistos.add(r)
                fila.append((r[0], self.nos[r]))
        for t in [t for t in textos if t.endswith(".json") and (RAIZ / "config" / t).is_file()]:  # config que diz de que CSV sai cada indicador
            textos |= set(re.findall(r'[\w/]+\.csv', (RAIZ / "config" / t).read_text(encoding="utf-8")))
        achou = set()
        for t in textos:
            nome = t.rsplit("/", 1)[-1]
            opcoes = self.csvs.get(nome) or self.csvs.get(nome + ".csv") or []
            pasta = [a for a in opcoes if set(Path(a).parts[:-1]) - {"dados", "data"} <= textos | set(t.split("/"))]
            achou |= set(pasta if len(opcoes) > 1 and pasta else opcoes)
        return achou

    def partes(self, m: str, f: str) -> dict[str | None, tuple[list[ast.AST], str]]:
        """{chave do dicionário que a função devolve: (trechos que a montam, script)}; None é a função inteira."""
        no = self.nos[m, f]
        saida: dict = {None: ([no], m)}
        if not isinstance(no, ast.FunctionDef):
            return saida
        locais = defaultdict(list)
        for n in ast.walk(no):
            if isinstance(n, ast.Assign):
                for t in n.targets:
                    for x in ast.walk(t):
                        if isinstance(x, ast.Name) and not isinstance(t, ast.Subscript):
                            locais[x.id].append(n.value)

        def abrir(v: ast.AST) -> list[ast.AST]:
            """O valor e as variáveis locais que entram nele."""
            fila, usados, out = [v], set(), []
            while fila:
                x = fila.pop()
                out.append(x)
                for n in {n.id for n in ast.walk(x) if isinstance(n, ast.Name)} & locais.keys() - usados:
                    usados.add(n)
                    fila += locais[n]
            return out

        for n in ast.walk(no):
            if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "montar":  # só embrulha o montar de outro script
                for r2 in self.refs(m, n.func):
                    saida.update({k: x for k, x in self.partes(*r2).items() if k is not None})
            elif isinstance(n, ast.For) and isinstance(n.iter, ast.List):  # for nome, f in [("ofertas", ofertas), ...]
                saida.update({t.elts[0].value: (abrir(t.elts[1]), m) for t in n.iter.elts
                              if isinstance(t, ast.Tuple) and len(t.elts) == 2 and isinstance(t.elts[0], ast.Constant)})
        for r in ast.walk(no):
            if not isinstance(r, ast.Return) or r.value is None:
                continue
            valores = [r.value] + (locais[r.value.id] if isinstance(r.value, ast.Name) else [])
            for v in valores:
                if isinstance(v, ast.Dict):
                    saida.update({k.value: (abrir(x), m) for k, x in zip(v.keys, v.values) if isinstance(k, ast.Constant)})
            if isinstance(r.value, ast.Name):
                for n in ast.walk(no):  # out["chave"] = ...
                    alvo = n.targets[0] if isinstance(n, ast.Assign) else None
                    if (isinstance(alvo, ast.Subscript) and isinstance(alvo.value, ast.Name) and alvo.value.id == r.value.id
                            and isinstance(alvo.slice, ast.Constant)):
                        saida[alvo.slice.value] = (abrir(n.value), m)
        return saida

    def contas(self, m: str, nos: list[ast.AST]) -> list[str]:
        """Funções chamadas no trecho, como "pasta/script.py: função"; as auxiliares (com _ na frente) e as utilidades ficam fora."""
        rs = {r for n in nos for r in self.refs(m, n) if isinstance(self.nos[r], ast.FunctionDef)}
        for r in [r for r in rs if r[0] == "blocos"]:  # a função de blocos.py só chama o montar de outro script: vale o de lá
            if dela := {x for x in self.refs(r[0], self.nos[r]) if x[1] == "montar"}:
                rs = rs - {r} | dela
        return sorted(f"{self.onde[a]}: {b}" for a, b in rs if a not in SEM_CONTA and not b.startswith(("_", "ler", "com_", "cfg"))
                      and b not in ("limpo", "tab", "serie", "ntnb_por_data", "semanal_antes"))


def blocos(c: Codigo) -> dict[tuple[str, str | None], tuple[list[ast.AST], str]]:
    """{(bloco da página, parte): (trechos que montam, script)}, a partir do gerar_painel."""
    G = "gerar_painel"
    saida: dict = {}

    def anotar(bloco: str, v: ast.AST):
        fs = sorted(r for r in c.refs(G, v) if isinstance(c.nos[r], ast.FunctionDef))
        antes = saida.get((bloco, None), ([], G))[0]
        saida[bloco, None] = (antes + [v], G)
        for r in fs:
            saida.update({(bloco, k): x for k, x in c.partes(*r).items() if k is not None and (bloco, k) not in saida})

    def dicionario(d: ast.Dict):
        """{"bloco": valor, ...} de uma página: cada valor, com as variáveis que entram nele."""
        for k, v in zip(d.keys, d.values):
            if k is None or k.value == "rs":  # **juros; o rs é anotado inteiro, abaixo
                continue
            anotar(k.value, v)
            for x in sorted({x.id for x in ast.walk(v) if isinstance(x, ast.Name)} & variaveis.keys() - {"macro"}):
                anotar(k.value, variaveis[x])
            if isinstance(v, ast.Dict):  # "macro": {"indice8020": i8020}: a parte já vem com nome
                for k2, v2 in zip(v.keys, v.values):
                    de = [variaveis[x.id] for x in ast.walk(v2) if isinstance(x, ast.Name) and x.id in variaveis and x.id != "macro"]
                    if not de and isinstance(k2, ast.Constant) and (k.value, k2.value) not in saida and c.refs(G, v2):
                        de = [v2]
                    if isinstance(k2, ast.Constant) and de:
                        saida[k.value, k2.value] = (de, G)

    variaveis: dict = {}
    anotar("macro", next(n.value for n in c.nos[G, "montar_paginas"].body if isinstance(n, ast.Assign) and ast.unparse(n.targets[0]) == "macro"))
    for n in c.nos[G, "montar_paginas"].body:
        if isinstance(n, ast.Assign) and isinstance(n.value, ast.Dict) and isinstance(n.targets[0], ast.Subscript):  # paginas["x"] = {...}
            dicionario(n.value)
        elif isinstance(n, ast.Assign):
            for t in n.targets:
                if isinstance(t, ast.Name):
                    variaveis.setdefault(t.id, n.value)
    dicionario(next(n.value for n in c.nos[G, "tabelas_de_juros"].body if isinstance(n, ast.Return)))
    anotar("rs", variaveis["rs"])
    anotar("analises", variaveis["an"])
    anotar("relacoes", variaveis["rel"])
    return saida


# ---------------------------------------------------------------- JavaScript: que blocos cada seção usa
def funcoes_js(modelo: str) -> dict[str, str]:
    """{nome: código} das funções e constantes de primeiro nível (as que começam na margem)."""
    marcas = list(re.finditer(r"^(?:async )?function (\w+)\(|^(?:const|let|var) (\w+) ?=", modelo, re.MULTILINE))
    fim = [m.start() for m in marcas[1:]] + [len(modelo)]
    return {(m[1] or m[2]): modelo[m.start():f] for m, f in zip(marcas, fim)}


def visoes(modelo: str) -> list[tuple[str, str, str, str]]:
    """(visão, página, título, função que desenha), na ordem do objeto VISOES."""
    fs = funcoes_js(modelo)
    arquivo = dict(re.findall(r"(\w+): \"([\w.]+\.html)\"", fs["ARQUIVO"]))
    saida = []
    for parte in re.split(r"^  (?=\w+: \{\s*titulo: )", fs["VISOES"], flags=re.MULTILINE)[1:]:
        nome, titulo = re.match(r"(\w+): \{\s*titulo: [^\"]*\"([^\"]+)\"", parte).groups()
        desenha = re.search(r"desenhar: (?:\(\w*\) => )?\{?\s*(\w+)", parte)
        saida.append((nome, arquivo[nome], titulo, desenha[1]))
    return saida


Uso = tuple[str, "str | None"]  # (bloco, parte do bloco)


def usos_por_secao(modelo: str, conhecidos: set[Uso]) -> list[tuple[str, str, set[Uso]]]:
    """(título da seção, função que desenha, partes dos blocos de dados usadas no trecho dela)."""
    fs = funcoes_js(modelo)
    nomes_blocos = {b for b, _ in conhecidos}
    apelido: dict[str, set[Uso]] = {"D": set(), "B": set()}
    membros: dict[tuple[str, str], set[Uso]] = {}  # FIS = {mensal: tabObj(FI.mensal)}: FIS.mensal é só a parte mensal

    def diretos(cod: str, ap: dict[str, set[Uso]]) -> set[Uso]:
        """Blocos citados pelo nome (D.pm) ou por um apelido (PM.juro_real)."""
        achou = set()
        for m in re.finditer(r"(?<![\w.$\"'])([A-Za-z_$][\w$]*)(?:\??\.(\w+))?(?:\??\.(\w+))?", cod):
            nome, a, b = m.groups()
            if nome in ("D", "B") and a in nomes_blocos:
                achou.add((a, b if (a, b) in conhecidos else None))
            elif (nome, a) in membros and nome in ap:
                achou |= membros[nome, a]
            elif nome in ap:
                for bloco, parte in ap[nome]:
                    achou.add((bloco, a) if parte is None and (bloco, a) in conhecidos else (bloco, parte))
        return achou

    for nome, cod in fs.items():  # const PM = D.pm; const SG = MC.sgs
        if re.match(r"(?:const|let|var) ", cod) and nome not in ("VISOES", "D", "B") and len(cod) < 4000 and "=>" not in cod.split("\n")[0]:
            u = diretos(cod.split("=", 1)[1], apelido)
            if u:
                apelido[nome] = u
                if re.match(r"const \w+ = \{\s*\w+: ", cod):
                    membros.update({(nome, k): diretos(v, apelido) for k, v in re.findall(r"[{,]\s*(\w+): ([^,]+)", cod)})

    @lru_cache(None)
    def de_funcao(nome: str, fundo: int) -> frozenset[Uso]:
        """Blocos que uma função auxiliar lê por conta própria (até duas chamadas de distância)."""
        cod = fs[nome].split("\n", 1)[-1] if "\n" in fs[nome].strip() else fs[nome]
        locais = set(re.findall(r"[\s,(]([A-Za-z_$][\w$]*) = ", cod)) | set(re.findall(r"[\w$]+", re.split(r"\) \{|=>", fs[nome])[0])) - {nome}  # variáveis e parâmetros dela
        achou = diretos(cod, {k: v for k, v in apelido.items() if k not in locais})
        if fundo:
            for f in chamadas(cod) - locais - {nome}:
                achou |= de_funcao(f, fundo - 1)
        return frozenset(achou)

    def chamadas(cod: str) -> set[str]:
        return {f for f in re.findall(r"(?<![\w.$])(\w+)\(", cod) if f in fs and (fs[f].startswith(("function", "async")) or re.match(r"const \w+ = \([^)]*\) =>", fs[f])) and not f.startswith("visao")} - {"secao"}

    def base(nome: str) -> str:
        """Código que cria os valores que a seção recebe prontos: em "const comum = pfComum(d); pfCusto(comum);", o de pfComum."""
        if not re.match(r"function \w+\((?:\{|dados\))", fs[nome]):
            return ""
        for cod in fs.values():
            if (m := re.search(r"const comum = (\w+)\(", cod)) and re.search(rf"\b{nome}\((?:comum|dados)\)", cod):
                quem = re.match(r"function (\w+)", cod)[1]  # a função que chama as duas também pode receber valores prontos
                return base(quem) + fs[m[1]]
        return ""

    saida = []
    for nome in fs:
        antes_dela = base(nome)
        cod = antes_dela + fs[nome]
        cortes = [m for m in re.finditer(r"(?<!function )\bsecao\(\s*(?:\"([^\"]+)\"|`([^`]+)`)", cod) if m.start() >= len(antes_dela)]
        if not cortes:
            continue
        assinatura = re.match(r"function \w+\(\{([^}]*)\}", fs[nome])
        prontos = set(re.findall(r"[\w$]+", assinatura[1])) if assinatura and antes_dela else set()  # nomes que a base entrega
        # variáveis locais: (posição, nomes, valor). Um nome vale pela declaração mais próxima antes do uso
        decl = [(m.start(), re.findall(r"[\w$]+", m[1]), m[2]) for m in re.finditer(
            r"(?:\b(?:const|let|var)\s+|,\s*)(\{[^}=]*\}|\[[^\]=]*\]|[\w$]+)\s*=\s*(?![=>])([^;]*?)(?=;|,\s*[\w$]+\s*=\s*[^=>])", cod)]

        proprios = {n for d in decl for n in d[1]}  # nome declarado aqui dentro esconde o de fora

        def usa(texto: str, pos: int, vistos: frozenset = frozenset(), decl=decl, proprios=proprios, prontos=prontos) -> set[Uso]:
            """Blocos usados num trecho que começa em pos, seguindo as variáveis locais até a origem."""
            fim = pos + len(texto)
            parametros = {n for g in re.findall(r"\(([\w$\s,{}\[\]]*)\)\s*=>|\b([\w$]+)\s*=>", texto) for n in re.findall(r"[\w$]+", " ".join(g))}
            achou = diretos(texto, {k: v for k, v in apelido.items() if k not in parametros | proprios})
            for f in chamadas(texto) - proprios - parametros:
                achou |= de_funcao(f, 1)
            for m in re.finditer(r"(?<![\w.$\"'])([A-Za-z_$][\w$]*)(?!\s*:)(?:\??\.(\w+))?", texto):
                nome_local, parte = m.groups()
                if nome_local in parametros or nome_local in apelido and nome_local not in proprios:
                    continue
                antes = [d for d in decl if nome_local in d[1] and d[0] < pos + m.start() and d[0] not in vistos]
                if not antes or (len(nome_local) == 1 and nome_local.islower() and nome_local not in prontos and not pos <= antes[-1][0] < fim):
                    continue
                d = antes[-1]
                if not pos <= d[0] < fim:  # declarada fora do trecho: vale o que ela carrega
                    de_la = usa(d[2], d[0], vistos | {d[0]})
                    achou |= {(b, parte) if p is None and (b, parte) in conhecidos else (b, p) for b, p in de_la}
            return achou

        for i, m in enumerate(cortes):
            trecho = cod[m.start(): cortes[i + 1].start() if i + 1 < len(cortes) else len(cod)]
            u = usa(trecho, m.start())
            for f in (nome, *re.findall(r"^function (\w+)", antes_dela, re.MULTILINE)):  # nada no trecho: vale a função, e depois a base dela
                u = u or set(de_funcao(f, 1))
            com_parte = {b for b, p in u if p}
            saida.append((re.sub(r"\$\{.*?\}+", "…", m[1] or m[2]), nome, {(b, p) for b, p in u if p or b not in com_parte}))
    return saida


# ---------------------------------------------------------------- junta tudo
def _series() -> list[dict]:
    return json.loads(SERIES.read_text(encoding="utf-8"))["series"]


def secoes() -> list[dict]:
    """Uma linha por seção da tela: título, arquivo e função que desenham, conta e arquivos de dados."""
    c = Codigo(_series())
    bs, modelo = blocos(c), modelo_tela.montar()
    onde = {f: p.name for p in modelo_tela.partes("codigo") for f in funcoes_js(p.read_text(encoding="utf-8"))}
    saida = []
    for titulo, funcao, usos in usos_por_secao(modelo, {u for u in bs if u[0] != "gerado"}):
        contas, arqs = set(), set()
        for bloco, parte in usos:
            nos, m = bs[bloco, parte]
            contas |= set(c.contas(m, nos))
            arqs |= c.arquivos(m, nos)
        if not arqs and not {p for _, p in usos} <= TEXTOS:  # a parte não cita arquivo (ex.: grade do pregão, um arquivo por dia): vale o bloco
            for bloco in {b for b, _ in usos}:
                nos, m = bs[bloco, None]
                contas |= set(c.contas(m, nos))
                arqs |= c.arquivos(m, nos) or ({f"dados/{bloco}/resumo_diario.csv"} if bloco in ("di1", "dap") else set())
        if ("dados", "series") in usos:  # a página Dados mostra o catálogo inteiro
            arqs = set()
        saida.append({"secao": titulo.strip(" –"), "funcao": funcao, "tela": onde[funcao], "blocos": sorted(b + (f".{p}" if p else "") for b, p in usos),
                      "contas": sorted(contas), "arquivos": sorted(arqs)})
    return saida


def _tabela(cab: list[str], linhas) -> str:
    limpa = lambda x: str(x).replace("|", "\\|").replace("\n", " ")
    return "\n".join(["| " + " | ".join(cab) + " |", "|" + "---|" * len(cab), *("| " + " | ".join(limpa(x) for x in l) + " |" for l in linhas)])


def montar() -> str:
    """Texto completo do mapa."""
    ss = secoes()
    varios = lambda xs, pasta="": "<br>".join(f"[{Path(x.split(':')[0]).name}{x[len(x.split(':')[0]):]}](../{pasta}{x.split(':')[0]})" for x in xs)
    grupos = defaultdict(list)
    for s in ss:
        grupos[s["tela"]].append(s)
    partes = ["# Mapa do site: cada seção, a conta e os dados",
              "Procure (Ctrl+F) pelo título que aparece na tela. A linha mostra a função que faz a conta e os arquivos de dados que entram nela; clique para abrir.",
              "Gerado do código por `python scripts/mapa_auditoria.py`: não edite à mão. Como usar e o que o mapa não mostra: [COMO_AUDITAR.md](COMO_AUDITAR.md).",
              "## Seções da tela"]
    for tela, l in grupos.items():
        partes.append(f"### {tela[4:-3].replace('_', ' ').capitalize()} ([{tela}](../scripts/tela/codigo/{tela}))")
        partes.append(_tabela(["Seção", "Conta", "Dados"], ((s["secao"], varios(s["contas"], "scripts/") or ("lida direto do arquivo" if s["arquivos"] else "só texto (config/)" if s["blocos"] else "feita no navegador"), varios(s["arquivos"]) or ("todos" if "dados.series" in s["blocos"] else "–")) for s in l)))
    partes += ["## Páginas do menu", "O nome da visão é o que aparece no endereço depois do `#`.",
               _tabela(["Visão", "Página", "Título", "Função que desenha"], ((f"`{v}`", p, t, f"`{f}`") for v, p, t, f in visoes(modelo_tela.montar()))),
               "## Arquivos de dados", "A situação de cada um (em dia, atrasado) está na página Dados do site.",
               _tabela(["Arquivo", "O que é", "Quem grava", "Fonte", "Unidade"],
                       ((f"[{s['arquivo']}](../{s['arquivo']})", s["nome"], f"`{s['coletor']}`", s["fonte"], s["unidade"]) for s in sorted(_series(), key=lambda s: s["arquivo"])))]
    return "\n\n".join(partes) + "\n"


def procurar(texto: str) -> int:
    """Mostra no terminal o caminho completo das seções cujo título tem o texto. Devolve quantas achou."""
    sem = lambda t: unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()
    fontes, achadas = {s["arquivo"]: s for s in _series()}, [s for s in secoes() if sem(texto) in sem(s["secao"])]
    for s in achadas:
        print(f"\n{s['secao']}\n  desenho: scripts/tela/codigo/{s['tela']}, função {s['funcao']}")
        for x in s["contas"]:
            print(f"  conta:   scripts/{x}")
        for a in s["arquivos"]:
            print(f"  dado:    {a} | {fontes[a]['fonte']} | {fontes[a]['unidade']} | gravado por {fontes[a]['coletor']}")
    print(f"\n{len(achadas)} seção(ões).")
    return len(achadas)


def main() -> int:
    """Regrava o mapa, confere se está em dia (--conferir) ou procura uma seção."""
    args = [a for a in sys.argv[1:] if a != "--conferir"]
    if args:
        return 0 if procurar(" ".join(args)) else 1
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
