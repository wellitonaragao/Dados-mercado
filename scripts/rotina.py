"""Rotina diária: coleta todas as bases e completa os dias que faltarem.

Uso:
    python scripts/rotina.py                          hoje e os dias úteis faltantes dos últimos 10 dias
    python scripts/rotina.py 2026-11-06 2026-12-03    um intervalo de datas
    python scripts/rotina.py 2026-12-03 2026-12-03 di1 dap   só algumas bases

Bases: di1, dap, titulos_publicos, ettj, ettj_12h, curvas_credito,
       ima_resumo, ima_carteira, ida_resumo, ida_rating, ida_carteira, macro
       (macro = BCB, Focus, Copom, IBGE e leilões do Tesouro; atualiza as últimas semanas)
"""
from __future__ import annotations

import json
import sys
from datetime import date, datetime, timedelta, timezone

import anbima
import b3_futuros
import indices_anbima
import macro
import b3_ajustes
from comum import DADOS, datas_no_csv, dias_uteis, hoje_brasilia

COLETORES = {**anbima.COLETORES, **indices_anbima.COLETORES}
# Falha nestas fontes deixa a coleta vermelha na hora. Nas demais, a primeira falha vira só aviso; se a mesma fonte
# falhar de novo num dia diferente dentro de 3 dias, a coleta fica vermelha (registro em dados/falhas_coleta.json).
CRITICAS_MACRO = {"SGS", "Focus"}
ARQ_FALHAS = DADOS / "falhas_coleta.json"
BASES = ["di1", "dap", "ajustes_b3", *COLETORES, "macro"]
ARQUIVO_ANBIMA = {nome: DADOS / "anbima" / f"{nome}.csv" for nome in COLETORES}


def agora_brasilia() -> tuple[int, int]:
    t = datetime.now(timezone(timedelta(hours=-3)))
    return t.hour, t.minute


def ja_tem(base: str, d: date) -> bool:
    if base in ("di1", "dap"):
        return b3_futuros.ja_coletado(base.upper(), d)
    if base == "ajustes_b3":
        return d.isoformat() in datas_no_csv(b3_ajustes.ARQUIVO)
    if base in indices_anbima.ARQUIVOS_DIA:
        return (DADOS / "anbima" / indices_anbima.ARQUIVOS_DIA[base] / str(d.year) / f"{d.isoformat()}.csv.gz").exists()
    return d.isoformat() in datas_no_csv(ARQUIVO_ANBIMA[base])


def coletar(base: str, d: date) -> bool:
    if base in ("di1", "dap"):
        return b3_futuros.coletar(base.upper(), d)
    if base == "ajustes_b3":
        return b3_ajustes.ajustes(d)
    return COLETORES[base](d)


def main(args: list[str]) -> int:
    bases = [a for a in args if a in BASES] or BASES
    datas_arg = [a for a in args if a not in BASES]
    if datas_arg:
        ini = date.fromisoformat(datas_arg[0])
        fim = date.fromisoformat(datas_arg[1]) if len(datas_arg) > 1 else ini
        datas, so_faltantes = dias_uteis(ini, fim), False
    else:
        hoje = hoje_brasilia()
        datas, so_faltantes = dias_uteis(hoje - timedelta(days=10), hoje), True

    # a B3 e a ANBIMA guardam poucos pregões: dia com pregão há dois dias úteis ou mais e ainda sem dado é falha, não feriado
    conferir = datas[-7:-2] if so_faltantes else []
    erros, avisos, falhas_hoje = [], [], set()
    for base in bases:
        print(f"[{base}]")
        if base == "macro":  # séries mensais e semanais: não seguem o calendário de pregões
            if macro.atualizar():
                for nome in macro.FALHAS:
                    falhas_hoje.add(nome)
                    (erros if nome in CRITICAS_MACRO else avisos).append(f"macro: {nome}")
            continue
        if base == "ima_resumo" and not so_faltantes and len(datas) > 30:
            indices_anbima.ima_resumo_lote(datas)  # série histórica: em paralelo
            continue
        gravados = 0
        # DI1 e DAP do último pregão guardado são sempre baixados de novo: em 16/12/2026 a B3 serviu o arquivo pela metade às 18h43
        refazer = [d for d in datas[:-1] if ja_tem(base, d)][-1:] + datas[-1:] if base in ("di1", "dap") else []
        for d in datas:
            if so_faltantes and ja_tem(base, d) and d not in refazer:
                continue
            if base in ("di1", "dap", "ajustes_b3") and d == hoje_brasilia() and agora_brasilia() < (18, 30):
                print(f"  {d}: pregão ainda aberto, fica para a próxima execução")
                continue
            try:
                gravou = coletar(base, d)
                gravados += gravou
                if not gravou and d in conferir and b3_futuros.ja_coletado("DI1", d):
                    erros.append(f"{base} {d}: a fonte respondeu sem dado, e houve pregão")
            except Exception as e:  # uma base com problema não derruba as outras
                erros.append(f"{base} {d}: {e}")
                print(f"  ERRO {base} {d}: {e}")
        print(f"  {gravados} data(s) gravada(s)")
    repetidas = registrar_falhas(falhas_hoje, "macro" in bases and not datas_arg)
    erros += [f"{a} (falhou de novo)" for a in avisos if a.split(": ", 1)[-1] in repetidas]
    avisos = [a for a in avisos if a.split(": ", 1)[-1] not in repetidas]
    for a in avisos:
        print(f"::warning::Coleta: fonte com falha hoje ({a}); o resto foi gravado")
    if erros:
        print("\nFalhas:\n  " + "\n  ".join(erros))
        return 1
    return 0


def registrar_falhas(falhas_hoje: set[str], completa: bool) -> set[str]:
    """Guarda as datas de falha de cada fonte do macro e devolve as que falharam também em outro dia nos últimos 3 dias.
    Fonte que funcionou numa rodada completa sai do registro."""
    if not completa:
        return set()
    hoje = hoje_brasilia().isoformat()
    try:
        reg = json.loads(ARQ_FALHAS.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        reg = {}
    limite = (hoje_brasilia() - timedelta(days=3)).isoformat()
    novo = {}
    for nome in falhas_hoje:
        datas = sorted({d for d in reg.get(nome, []) if d >= limite} | {hoje})
        novo[nome] = datas
    ARQ_FALHAS.write_text(json.dumps(novo, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    return {n for n, ds in novo.items() if len(ds) >= 2}


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
