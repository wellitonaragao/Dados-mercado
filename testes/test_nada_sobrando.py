"""Tudo o que está no repositório é usado. Sobrou função, script ou configuração, o teste avisa antes de juntar à main.
Os ramos já juntados são apagados pelo workflow limpeza.yml."""
import ast
import re
import subprocess
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
# rodados uma vez, à mão: ficam porque mostram de onde veio o histórico importado
UMA_VEZ = {"importar_ida_historico", "importar_ntnb_historico"}


def _textos() -> dict[str, str]:
    """{arquivo: texto} do código e da documentação de uso, sem dados."""
    arqs = subprocess.run(["git", "ls-files"], cwd=RAIZ, capture_output=True, text=True, check=True).stdout.splitlines()
    return {a: (RAIZ / a).read_text(encoding="utf-8") for a in arqs if a.endswith((".py", ".js", ".yml", ".html", ".json"))
            and a.startswith(("scripts/", "testes/", "config/", ".github/")) and "/vendor/" not in a and (RAIZ / a).exists()}


T = _textos()
CODIGO = "\n".join(t for a, t in T.items() if not a.endswith(".json") and a != "testes/test_nada_sobrando.py")
PALAVRAS: dict[str, int] = {}
for _p in re.findall(r"[\w$]+", CODIGO):
    PALAVRAS[_p] = PALAVRAS.get(_p, 0) + 1


# conta de referência das fórmulas que a página refaz em JavaScript: só os testes chamam
GABARITO = {"primario_estabilizador", "decompor", "trajetoria", "pu_di1"}


def test_nenhuma_funcao_python_sem_uso():
    """Usada só em teste não conta: a função precisa servir ao site ou às coletas."""
    arvores = {a: ast.parse(t) for a, t in T.items() if a.startswith("scripts/") and a.endswith(".py")}
    usados = set()
    for arv in arvores.values():
        for n in ast.walk(arv):
            if isinstance(n, ast.Name):
                usados.add(n.id)
            elif isinstance(n, ast.Attribute):
                usados.add(n.attr)
            elif isinstance(n, ast.ImportFrom):
                usados |= {x.name for x in n.names}
    sem = [f"{a}: {n.name}" for a, arv in arvores.items() for n in ast.walk(arv) if isinstance(n, (ast.FunctionDef, ast.ClassDef))
           and n.name not in usados | GABARITO and not n.name.startswith(("__", "handle_"))]
    assert not sem


def test_nenhuma_funcao_da_tela_sem_uso():
    nomes = [n for a, t in T.items() if re.match(r"scripts/tela/\w+/", a) and a.endswith(".js") for n in re.findall(r"^(?:(?:async )?function|const|let) ([\w$]+)", t, re.MULTILINE)]
    assert not [n for n in nomes if PALAVRAS[n] == 1]


def test_todo_script_e_chamado():
    sem = []
    for a in T:
        if re.fullmatch(r"scripts/(\w+/)?\w+\.py", a):
            nome = Path(a).stem
            fora = "\n".join(t for b, t in T.items() if b != a and b != "testes/test_nada_sobrando.py" and b != "config/catalogo/series.json")
            if not re.search(rf"\b{nome}\b", fora) and nome not in UMA_VEZ:
                sem.append(a)
    assert not sem


def test_toda_configuracao_e_lida():
    pastas = {"config/academia/aulas"}  # lidas de uma vez, a pasta inteira
    sem = [a for a in T if a.startswith("config/") and str(Path(a).parent) not in pastas and Path(a).name not in CODIGO and f'"{Path(a).stem}"' not in CODIGO]
    assert not sem


def test_secoes_do_posicionamento_nao_repetem_em_todas_as_abas():
    """A regra que esconde estas seções fora de duas abas já se perdeu uma vez numa limpeza do estilo (corrigido em 31/12/2026)."""
    assert any(".regimes-pos" in a.read_text(encoding="utf-8") for a in (RAIZ / "scripts" / "tela" / "estilo").glob("*.css"))
