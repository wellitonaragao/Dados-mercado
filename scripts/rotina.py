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

import sys
from datetime import date, datetime, timedelta, timezone

import anbima
import b3_futuros
import indices_anbima
import macro
import b3_ajustes
from comum import DADOS, datas_no_csv, dias_uteis, hoje_brasilia

COLETORES = {**anbima.COLETORES, **indices_anbima.COLETORES}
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

    erros = []
    for base in bases:
        print(f"[{base}]")
        if base == "macro":  # séries mensais e semanais: não seguem o calendário de pregões
            if macro.atualizar():
                erros.append("macro: ao menos uma fonte falhou (ver acima)")
            continue
        if base == "ima_resumo" and not so_faltantes and len(datas) > 30:
            indices_anbima.ima_resumo_lote(datas)  # série histórica: em paralelo
            continue
        gravados = 0
        for d in datas:
            if so_faltantes and ja_tem(base, d):
                continue
            if base in ("di1", "dap", "ajustes_b3") and d == hoje_brasilia() and agora_brasilia() < (18, 30):
                print(f"  {d}: pregão ainda aberto, fica para a próxima execução")
                continue
            try:
                gravados += coletar(base, d)
            except Exception as e:  # uma base com problema não derruba as outras
                erros.append(f"{base} {d}: {e}")
                print(f"  ERRO {base} {d}: {e}")
        print(f"  {gravados} data(s) gravada(s)")
    if erros:
        print("\nFalhas:\n  " + "\n  ".join(erros))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
