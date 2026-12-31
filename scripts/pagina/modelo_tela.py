"""Monta o modelo da página a partir das partes em scripts/tela/.

- base.html: o esqueleto (cabeçalho, menu e rodapé), com um lugar para o estilo e outro para o código;
- estilo/*.css e codigo/*.js: um arquivo por assunto ou por página, juntados na ordem do número do nome;
- analises/*.js: as seções de análise macro, que entram depois das originais de cada página;
- nucleo_estatistico/*.js: as contas do Quant Lab, que só a página Academia leva.

A ordem importa: no estilo, a regra que vem depois vale sobre a anterior; no código, uma constante precisa existir antes de ser usada.
Para criar um arquivo entre o 100 e o 110, use 105. As partes dividem o mesmo escopo: não há import entre elas.
"""
from __future__ import annotations

from pathlib import Path

PASTA = Path(__file__).resolve().parents[1] / "tela"


def partes(tipo: str) -> list[Path]:
    """Arquivos de uma pasta de scripts/tela/, na ordem em que entram na página."""
    return sorted((PASTA / tipo).glob("*.*"))


def juntar(tipo: str) -> str:
    """O texto de todos os arquivos de uma pasta, em ordem."""
    return "".join(p.read_text(encoding="utf-8") for p in partes(tipo))


def analises() -> str:
    """As análises macro, isoladas: os nomes delas não se misturam com os do resto da tela. Só rodam na página que tem os dados."""
    return f"if (Object.keys(D.analises || {{}}).length)\n(function () {{\n{juntar('analises')}}})();\n"


def nucleo_estatistico() -> str:
    """As contas estatísticas do Quant Lab, num objeto só: QL."""
    return f'const QL = (() => {{\n"use strict";\n{juntar("nucleo_estatistico")}return PUBLICO;\n}})();\n'


def montar() -> str:
    """O modelo inteiro num texto só, como o gerador e os testes usam."""
    texto = (PASTA / "base.html").read_text(encoding="utf-8")
    for tipo, lugar in (("estilo", "/*__ESTILO__*/"), ("codigo", "/*__CODIGO__*/")):
        antes, depois = texto.split(lugar)
        texto = antes + juntar(tipo).rstrip("\n") + depois
    return texto
