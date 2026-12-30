"""Versão de um arquivo de dados como estava numa data (vintage), lida do histórico do git.

Cada coleta diária grava um commit. Quando uma fonte revisa números antigos (PIB, produção industrial,
emprego, ajuste sazonal), o arquivo muda e a versão anterior continua no histórico. Este script recupera
a versão que estava no repositório no fim de uma data, sem alterar nada.

Uso:
    python scripts/contas/vintage.py dados/macro/pib_ibge.csv 2027-01-31            # imprime o arquivo daquela data
    python scripts/contas/vintage.py dados/macro/pib_ibge.csv 2027-01-31 saida.csv  # grava em outro arquivo
    python scripts/contas/vintage.py dados/macro/pib_ibge.csv --lista                # datas em que o arquivo mudou

O histórico do repositório começa em 14/12/2026; antes disso não há versões guardadas.
No GitHub Actions, o checkout precisa de fetch-depth: 0 para ver o histórico inteiro.
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]


def _git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=RAIZ, check=True, capture_output=True, text=True).stdout


def mudancas(arquivo: str) -> list[tuple[str, str]]:
    """(commit, data) de cada mudança do arquivo, da mais nova para a mais antiga."""
    linhas = _git("log", "--format=%H %cs", "--", arquivo).splitlines()
    return [tuple(x.split(" ", 1)) for x in linhas if x]


def versao(arquivo: str, data: str) -> str:
    commit = _git("rev-list", "-1", f"--before={data} 23:59:59", "HEAD", "--", arquivo).strip()
    if not commit:
        raise SystemExit(f"Não há versão de {arquivo} até {data} no histórico.")
    return _git("show", f"{commit}:{arquivo}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    arq = sys.argv[1]
    if sys.argv[2] == "--lista":
        for c, d in mudancas(arq):
            print(d, c[:10])
    else:
        txt = versao(arq, sys.argv[2])
        if len(sys.argv) > 3:
            Path(sys.argv[3]).write_text(txt, encoding="utf-8")
        else:
            sys.stdout.write(txt)
