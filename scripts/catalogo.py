"""Catálogo educacional central (config/catalogo/): fichas dos indicadores, glossário e cobertura.

As fichas explicam, em três níveis, o que cada indicador mede, como é calculado, por que importa e como
interpretá-lo. O site liga uma ficha a uma seção quando o título da seção começa por um dos padrões em
"secoes" da ficha. A cobertura conta quantas seções do modelo do site têm ficha.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
PASTA = RAIZ / "config" / "catalogo"

# Títulos literais das seções no modelo: secao("..." ou secao(`...` (cortados no primeiro ${ de um texto dinâmico).
_SECAO = re.compile(r'secao\(\s*(?:"((?:[^"\\]|\\.)*)"|`([^`]*)`)')


def titulos_secoes(modelo: str) -> list[str]:
    vistos, saida = set(), []
    for m in _SECAO.finditer(modelo):
        t = (m.group(1) if m.group(1) is not None else m.group(2)).split("${")[0].strip(" –-")
        if t and t not in vistos:
            vistos.add(t)
            saida.append(t)
    return saida


def tem_ficha(titulo: str, fichas: list[dict]) -> bool:
    return any(titulo == p or titulo.startswith(p) for f in fichas for p in f.get("secoes", []))


def carregar(modelo: str) -> dict:
    """Fichas, glossário e cobertura, prontos para entrar nos dados de cada página."""
    fichas = json.loads((PASTA / "indicadores.json").read_text(encoding="utf-8"))["fichas"]
    glossario = json.loads((PASTA / "glossario.json").read_text(encoding="utf-8"))
    titulos = titulos_secoes(modelo)
    sem = [t for t in titulos if not tem_ficha(t, fichas)]
    return {"fichas": fichas, "glossario": glossario,
            "cobertura": {"total": len(titulos), "com_ficha": len(titulos) - len(sem), "sem_ficha": sem}}
