"""Dados das páginas em formato menor. A função expandir() de scripts/tela/codigo/010_utilidades.js refaz tudo no navegador, sem perder nada.

- Lista de datas: a primeira data e os dias até a seguinte, guardada uma vez só (muitas séries têm as mesmas datas).
- Tabela (linhas do mesmo tamanho): por coluna; coluna de textos repetidos vira a lista de textos e a posição de cada linha nela.
"""
from __future__ import annotations

import re
from datetime import date

RE_DATA = re.compile(r"\d{4}-\d\d-\d\d")


def _dias(lista) -> list[int] | None:
    """Dias corridos de cada data, ou None se algum item não for uma data AAAA-MM-DD válida."""
    try:
        return [date.fromisoformat(x).toordinal() for x in lista] if all(isinstance(x, str) and RE_DATA.fullmatch(x) for x in lista) else None
    except ValueError:
        return None


def compactar(d: dict) -> dict:
    """Reduz os dados da página: listas de datas iguais viram uma só e tabelas viram colunas. O navegador refaz tudo em expandir(), sem perda."""
    indice: dict[tuple, int] = {}
    datas: list = []

    def lista_datas(o) -> dict | None:
        chave = tuple(o)
        if chave not in indice:
            n = _dias(chave)
            if n is None:
                return None
            indice[chave] = len(datas)
            datas.append([chave[0], [b - a for a, b in zip(n, n[1:])]])
        return {"§": indice[chave]}

    def coluna(c: tuple):
        if not all(x is None or isinstance(x, str) for x in c):
            return c
        r = lista_datas(c)
        if r:
            return r
        textos = list(dict.fromkeys(c))
        if len(textos) > len(c) // 4:
            return c
        pos = {x: i for i, x in enumerate(textos)}
        return {"§v": textos, "§i": [pos[x] for x in c]}

    def anda(o):
        if isinstance(o, dict):
            return {k: anda(v) for k, v in o.items()}
        if not isinstance(o, (list, tuple)) or not o:
            return o
        if len(o) >= 8 and isinstance(o[0], str):
            return (lista_datas(o) if all(isinstance(x, str) for x in o) else None) or o
        if len(o) >= 20 and all(isinstance(r, (list, tuple)) and len(r) == len(o[0]) >= 2 for r in o) and not any(isinstance(x, (list, tuple, dict)) for r in o for x in r):
            return {"§c": [coluna(c) for c in zip(*o)]}
        return [anda(x) for x in o]

    return {"dados": anda(d), "§d": datas}
