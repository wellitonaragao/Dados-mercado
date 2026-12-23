"""Confere quais coletas do dia ainda não rodaram e dispara as que faltam (chamado por .github/workflows/relogio.yml).

O agendamento do GitHub não garante horário: em 21/12/2026 a coleta das 8h começou às 17h02 e outras nem começaram.
Aqui o horário vale como "a partir de": a primeira conferência depois dele dispara a coleta, se ela ainda não rodou.
A rodada que falhou, ou que terminou deixando algo para tentar de novo (arquivos de PENDENCIAS), é tentada mais uma vez;
a que foi cancelada na fila é disparada de novo.
A de pendência sai uma hora depois da rodada anterior.
"""
from __future__ import annotations

import json
import os
import subprocess
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

BRT = timezone(timedelta(hours=-3))
DIARIA, RELOGIO = "coleta-diaria.yml", "relogio.yml"
# (workflow, rodada, horário de Brasília), dias úteis. O horário é o da publicação da fonte, com folga de alguns minutos.
AGENDA = [
    ("leituras-textos.yml", "", "05:20"),
    (DIARIA, "manha", "08:30"),          # Focus de segunda sai às 8h25
    ("coleta-exterior.yml", "", "11:30"),
    (DIARIA, "meio-dia", "12:40"),       # ETTJ das 12h
    (DIARIA, "fechamento", "18:40"),     # ajustes da B3
    (DIARIA, "fechamento", "19:10"),     # taxas indicativas e ETTJ da ANBIMA
    (DIARIA, "completa", "19:40"),
    (DIARIA, "completa", "21:30"),
]
NOTICIAS = "noticias.yml"                # todo dia, uma vez por hora
TENTATIVAS = 2
INTERVALO_PENDENCIA = timedelta(minutes=60)  # fonte fora não volta em um minuto: a nova tentativa espera
ESPERA_MINIMA = 10                       # minutos: sem a espera configurada no GitHub, a corrente não continua
RAIZ = Path(__file__).resolve().parents[1]
# {rodada: dia} gravado pela coleta que terminou verde mas sem todo o dado (rotina.py e coletar.py)
PENDENCIAS = {DIARIA: "dados/pendencias_coleta.json", "coleta-exterior.yml": "data/pendencia_coleta.json"}


def devidas(agora: datetime) -> list[tuple[str, str, datetime]]:
    """Rodadas cujo horário já passou hoje, mais a última do dia útil anterior: se a noite falhou, sem ela os ajustes da B3 e
    as curvas da véspera esperariam até as 18h40 (na sexta, até segunda)."""
    hora = agora.replace(minute=7, second=0, microsecond=0)
    vespera = agora.replace(hour=21, minute=30, second=0, microsecond=0) - timedelta(days=1)
    while vespera.weekday() >= 5:
        vespera -= timedelta(days=1)
    lista = [(NOTICIAS, "", hora if agora >= hora else hora - timedelta(hours=1)), (DIARIA, "completa", vespera)]
    if agora.weekday() < 5:
        for wf, modo, hhmm in AGENDA:
            h, m = map(int, hhmm.split(":"))
            t = agora.replace(hour=h, minute=m, second=0, microsecond=0)
            if t <= agora:
                lista.append((wf, modo, t))
    return lista


def decidir(agora: datetime, rodadas: dict[str, list[dict]], pendentes: dict[str, dict] | None = None) -> list[tuple[str, str]]:
    """O que disparar agora. rodadas[workflow] = [{"criada", "modo", "estado"}], estado: ok, andando, falhou ou cancelada."""
    faltam: dict[str, set[str]] = {}
    for wf, modo, desde in devidas(agora):
        servem = [r for r in rodadas.get(wf, []) if r["criada"] >= desde and (not modo or r["modo"] in (modo, "completa"))]
        if any(r["estado"] == "andando" for r in servem):
            continue
        ok, falhas = (sum(r["estado"] == e for r in servem) for e in ("ok", "falhou"))
        precisa = 2 if (pendentes or {}).get(wf, {}).get(modo) == desde.date().isoformat() else 1
        cedo = ok and any(agora - r["criada"] < INTERVALO_PENDENCIA for r in servem)
        if ok < precisa and ok + falhas < TENTATIVAS and not cedo:
            faltam.setdefault(wf, set()).add(modo)
    # a fila da coleta guarda uma rodada só: com duas pendentes, a completa resolve as duas
    return [(wf, modos.pop() if len(modos) == 1 else "completa") for wf, modos in faltam.items()]


# ------------------------------------------------------------------ GitHub
def gh(caminho: str, *extra: str) -> dict:
    tentativas = 1 if extra else 3  # só a leitura é repetida: repetir um disparo poderia rodar a coleta duas vezes
    for i in range(tentativas):
        r = subprocess.run(["gh", "api", f"repos/{os.environ['GITHUB_REPOSITORY']}/actions/{caminho}", *extra],
                           capture_output=True, text=True)
        if r.returncode == 0:
            return json.loads(r.stdout) if r.stdout.strip() else {}
        if i + 1 < tentativas:
            time.sleep(15 * (i + 1))
    print(f"::error title=Relógio das coletas::a API do GitHub não respondeu ({caminho}): {' '.join(r.stderr.split())[:300]}")
    r.check_returncode()


def ler_pendencias() -> dict[str, dict]:
    out = {}
    for wf, arq in PENDENCIAS.items():
        try:
            out[wf] = json.loads((RAIZ / arq).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            out[wf] = {}
    return out


def disparar(wf: str, modo: str = "") -> None:
    gh(f"workflows/{wf}/dispatches", "-X", "POST", "-f", "ref=main", *(["-f", f"inputs[modo]={modo}"] if modo else []))
    print(f"Disparada: {wf} {modo}".rstrip())


def ler_rodadas(wf: str) -> list[dict]:
    estado = {"success": "ok", "failure": "falhou", "timed_out": "falhou"}
    return [{"id": r["id"], "evento": r["event"], "criada": datetime.fromisoformat(r["created_at"].replace("Z", "+00:00")),
             "modo": r["display_title"].rsplit(": ", 1)[-1],
             "estado": estado.get(r["conclusion"], "cancelada") if r["status"] == "completed" else "andando"}
            for r in gh(f"workflows/{wf}/runs?per_page=50")["workflow_runs"]]


def continuar(agora: datetime) -> None:
    """Mantém uma única corrente de conferências: cada uma, depois da espera, dispara a próxima."""
    relogios = [r for r in ler_rodadas(RELOGIO) if r["evento"] == "workflow_dispatch"]
    minha = next((r for r in relogios if str(r["id"]) == os.environ.get("GITHUB_RUN_ID")), None)
    if any(r["estado"] == "andando" and r is not minha for r in relogios):
        return
    if minha and agora - minha["criada"] < timedelta(minutes=ESPERA_MINIMA):
        print("::notice::O ambiente 'relogio' está sem o tempo de espera (Settings > Environments). Vale só o agendamento do GitHub.")
        return
    disparar(RELOGIO)


def main() -> None:
    agora = datetime.now(BRT)
    rodadas = {wf: ler_rodadas(wf) for wf in {NOTICIAS, *(a[0] for a in AGENDA)}}
    for wf, modo in decidir(agora, rodadas, ler_pendencias()):
        disparar(wf, modo)
    continuar(agora)


if __name__ == "__main__":
    main()
