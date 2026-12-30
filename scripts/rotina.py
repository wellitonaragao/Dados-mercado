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

import caminhos  # noqa: F401  (acha os programas das outras pastas)

import json
import os
import sys
from datetime import date, datetime, timedelta, timezone

import anbima
import b3_futuros
import indices_anbima
import macro
import b3_ajustes
from comum import DADOS, avisar, datas_no_csv, dias_uteis, hoje_brasilia, relatar

COLETORES = {**anbima.COLETORES, **indices_anbima.COLETORES}
# Quando a coleta fica vermelha (e o GitHub manda e-mail): só quando o dado não chegou. Antes da última rodada do dia
# (a completa das 21h30), a falha vira aviso e a próxima rodada tenta de novo (dados/pendencias_coleta.json avisa o
# vigia_coletas.py). Falha que já vem de um dia anterior fica vermelha em qualquer rodada, para uma última rodada que
# não saiu não esconder o problema. No macro, SGS e Focus alertam na última rodada; as demais fontes, só se falharem
# também em outro dia dentro de 3 dias (registro em dados/falhas_coleta.json).
CRITICAS_MACRO = {"SGS", "Focus"}
HORA_FINAL = 21
ARQ_PENDENCIAS = DADOS / "pendencias_coleta.json"
RODADAS_CURTAS = ("manha", "meio-dia", "fechamento")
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
    """Coleta diária: descobre os dias que faltam em cada base, coleta, registra falhas e pendências e avisa o que falhou. Aceita bases e datas
    na linha de comando."""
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
    # rodada do GitHub (coleta-diaria.yml); fora dele, ou num intervalo pedido à mão, toda falha é vermelha
    rodada = "" if datas_arg else os.environ.get("RODADA", "")
    final = not rodada or (rodada == "completa" and agora_brasilia()[0] >= HORA_FINAL)
    falhas, do_macro, falhas_hoje = [], {}, set()  # falhas: (situação, item, motivo)
    for base in bases:
        print(f"[{base}]")
        if base == "macro":  # séries mensais e semanais: não seguem o calendário de pregões
            if macro.atualizar():
                for nome in macro.FALHAS:
                    falhas_hoje.add(nome)
                    do_macro[nome] = macro.MOTIVOS.get(nome, "sem detalhe")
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
                    falhas.append(("alerta", f"{base} {d}", "a fonte respondeu sem dado, e houve pregão"))
            except Exception as e:  # uma base com problema não derruba as outras
                if rodada and ja_tem(base, d):  # era só a conferência de um dado que já está guardado
                    situacao = "aviso"
                else:
                    situacao = "alerta" if final or d < hoje_brasilia() else "pendente"
                falhas.append((situacao, f"{base} {d}", str(e)))
                print(f"  ERRO {base} {d}: {e}")
        print(f"  {gravados} data(s) gravada(s)")
    if "titulos_publicos" in bases:  # curvas de NTN-B dos dias novos, para a página não refazer todas a cada geração
        try:
            import renda_fixa
            print(f"[curva_real] {renda_fixa.guardar_curvas()} curva(s) nova(s)")
        except Exception as e:  # sem elas a página ajusta na hora, só demora mais
            avisar("curvas de NTN-B guardadas", e)
    repetidas = registrar_falhas(falhas_hoje, "macro" in bases and not datas_arg)
    for nome, motivo in do_macro.items():
        critica, repetida = nome in CRITICAS_MACRO, nome in repetidas
        if critica:
            situacao = "alerta" if final or repetida else "pendente"
        elif repetida:
            situacao = "alerta" if final else "pendente"
        else:
            situacao = "aviso"
        falhas.append((situacao, f"macro: {nome}", motivo))
    if rodada:
        # fonte do macro que só gerou aviso também merece outra rodada no mesmo dia (o relógio faz uma, uma hora depois)
        marcar_pendencia(rodada, bool(do_macro) or any(s == "pendente" for s, _, _ in falhas))
    relatar(falhas)
    return 1 if any(s == "alerta" for s, _, _ in falhas) else 0


def marcar_pendencia(rodada: str, pendente: bool) -> None:
    """Anota {rodada: dia} quando ficou algo para tentar de novo; a completa responde também pelas rodadas curtas."""
    try:
        reg = json.loads(ARQ_PENDENCIAS.read_text(encoding="utf-8"))
    except FileNotFoundError:
        reg = {}
    except ValueError as e:  # arquivo corrompido: recomeça do zero, com aviso
        avisar(f"registro {ARQ_PENDENCIAS.name}", e)
        reg = {}
    novo = {k: v for k, v in reg.items() if k != rodada and not (rodada == "completa" and k in RODADAS_CURTAS)}
    if pendente:
        novo[rodada] = hoje_brasilia().isoformat()
    if novo != reg:
        ARQ_PENDENCIAS.write_text(json.dumps(novo, indent=1, sort_keys=True) + "\n", encoding="utf-8")


def registrar_falhas(falhas_hoje: set[str], completa: bool) -> set[str]:
    """Guarda as datas de falha de cada fonte do macro e devolve as que falharam também em outro dia nos últimos 3 dias.
    Fonte que funcionou numa rodada completa sai do registro."""
    if not completa:
        return set()
    hoje = hoje_brasilia().isoformat()
    try:
        reg = json.loads(ARQ_FALHAS.read_text(encoding="utf-8"))
    except FileNotFoundError:
        reg = {}
    except ValueError as e:  # arquivo corrompido: recomeça do zero, com aviso
        avisar(f"registro {ARQ_FALHAS.name}", e)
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
