"""Macro Academy (etapa 14): junta e confere o conteúdo educacional que vai para a página academia.html.

O conteúdo fica em config/academia/: academia.json (trilhas, níveis, laboratórios e estudos de caso) e
aulas/<trilha>.json (as aulas de cada trilha). Este módulo só lê, confere a estrutura e monta o dicionário
que o site usa; nada aqui busca dados na internet. Os gráficos das aulas usam as séries de docs/quantlab.json.
"""
from __future__ import annotations

import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
PASTA = RAIZ / "config" / "academia"
NIVEIS = ("essencial", "analista", "avancado")
TIPOS_FORMULA = ("definicao", "identidade", "convencao", "modelo", "empirica")
PARTES = ("objetivo", "introducao", "conceitos", "formulas", "exemplo", "grafico", "aplicacao", "limitacoes", "exercicios", "referencias", "links")


def carregar(pasta: Path = PASTA) -> dict:
    base = json.loads((pasta / "academia.json").read_text(encoding="utf-8"))
    aulas = []
    for t in base.get("trilhas", []):
        arq = pasta / "aulas" / f"{t['id']}.json"
        if arq.exists():
            for a in json.loads(arq.read_text(encoding="utf-8")):
                a.setdefault("trilha", t["id"])
                aulas.append(a)
    base["aulas"] = aulas
    return base


def validar(ac: dict, series: set[str] | None = None, visoes: set[str] | None = None) -> list[str]:
    """Lista os problemas de estrutura. series: ids da base do Quant Lab; visoes: abas do site (ARQUIVO)."""
    erros: list[str] = []
    trilhas = {t["id"] for t in ac.get("trilhas", [])}
    labs = {lab["id"] for lab in ac.get("laboratorios", [])}
    ids: set[str] = set()
    for a in ac.get("aulas", []):
        k = a.get("id", "?")
        if k in ids:
            erros.append(f"aula repetida: {k}")
        ids.add(k)
        for p in PARTES:
            if not a.get(p):
                erros.append(f"{k}: falta {p}")
        if a.get("trilha") not in trilhas:
            erros.append(f"{k}: trilha desconhecida {a.get('trilha')}")
        if a.get("nivel") not in NIVEIS:
            erros.append(f"{k}: nível inválido {a.get('nivel')}")
        for f in a.get("formulas", []):
            if f.get("tipo") not in TIPOS_FORMULA:
                erros.append(f"{k}: fórmula {f.get('nome')} sem tipo válido")
        g = a.get("grafico") or {}
        if g.get("tipo") == "lab" and g.get("lab") not in labs:
            erros.append(f"{k}: laboratório do gráfico não existe: {g.get('lab')}")
        if g.get("tipo") == "empirico":
            if not g.get("series"):
                erros.append(f"{k}: gráfico sem séries")
            if series is not None:
                erros += [f"{k}: série {s} fora da base" for s in g.get("series", []) if s not in series]
        for lab in a.get("laboratorios", []):
            if lab not in labs:
                erros.append(f"{k}: laboratório {lab} não existe")
        for i, ex in enumerate(a.get("exercicios", [])):
            if ex.get("tipo") == "multipla":
                ops, exp = ex.get("opcoes", []), ex.get("explicacoes", [])
                if len(ops) < 2 or not isinstance(ex.get("certa"), int) or not 0 <= ex["certa"] < len(ops):
                    erros.append(f"{k}: exercício {i + 1} com alternativa certa inválida")
                if len(exp) != len(ops) or not all(isinstance(x, str) and len(x) > 15 for x in exp):
                    erros.append(f"{k}: exercício {i + 1} sem explicação para cada alternativa")
            elif ex.get("tipo") == "numero":
                if not isinstance(ex.get("resposta"), (int, float)) or not isinstance(ex.get("tolerancia"), (int, float)) or len(ex.get("explicacao", "")) < 20:
                    erros.append(f"{k}: exercício numérico {i + 1} incompleto")
            else:
                erros.append(f"{k}: exercício {i + 1} de tipo desconhecido")
        if visoes is not None:
            erros += [f"{k}: link para aba inexistente {lk.get('visao')}" for lk in a.get("links", []) if lk.get("visao") not in visoes]
    for lab in ac.get("laboratorios", []):
        if lab.get("trilha") not in trilhas:
            erros.append(f"laboratório {lab.get('id')}: trilha desconhecida")
        erros += [f"laboratório {lab.get('id')}: aula {x} não existe" for x in lab.get("aulas", []) if x not in ids]
        if series is not None:
            erros += [f"laboratório {lab.get('id')}: série {s} fora da base" for s in lab.get("series", []) if s not in series]
            erros += [f"laboratório {lab.get('id')}: série {v.get('serie')} fora da base" for v in lab.get("variaveis", []) if v.get("serie") not in series]
    for c in ac.get("casos", []):
        cid = c.get("id", "?")
        for p in ("titulo", "resumo", "contexto", "linha_do_tempo", "depois", "licoes", "referencias"):
            if not c.get(p):
                erros.append(f"caso {cid}: falta {p}")
        datas = [x.get("data", "") for x in c.get("linha_do_tempo", [])]
        if datas != sorted(datas):
            erros.append(f"caso {cid}: linha do tempo fora de ordem")
        erros += [f"caso {cid}: aula {x} não existe" for x in c.get("aulas", []) if x not in ids]
        if series is not None:
            for g in c.get("graficos", []):
                erros += [f"caso {cid}: série {s} fora da base" for s in g.get("series", []) if s not in series]
            e = c.get("expectativa") or {}
            erros += [f"caso {cid}: série {s} fora da base" for s in (e.get("esperado"), e.get("realizado")) if e and s not in series]
        if visoes is not None:
            erros += [f"caso {cid}: link para aba inexistente {lk.get('visao')}" for lk in c.get("links", []) if lk.get("visao") not in visoes]
    return erros


def aulas_por_termo(ac: dict, glossario: dict) -> dict:
    """Termo do glossário -> aulas que o explicam ([[id, título], ...]); liga o glossário de todas as páginas às aulas."""
    chave = {k.lower(): k for k in glossario}
    out: dict[str, list] = {}
    for a in ac.get("aulas", []):
        for t in a.get("termos", []):
            k = chave.get(t.lower())
            if k and [a["id"], a["titulo"]] not in out.setdefault(k, []):
                out[k].append([a["id"], a["titulo"]])
    return out


def para_site(ac: dict) -> dict:
    """O que vai para a página (sem campos internos)."""
    return {k: ac.get(k) for k in ("versao", "subtitulo", "introducao", "aviso", "niveis", "trilhas", "aulas", "laboratorios", "casos", "casos_intro")}


if __name__ == "__main__":
    ac = carregar()
    pr = validar(ac)
    print(f"{len(ac['aulas'])} aulas, {len(ac.get('laboratorios', []))} laboratórios, {len(ac.get('casos', []))} casos; {len(pr)} problemas")
    for p in pr:
        print(" -", p)
