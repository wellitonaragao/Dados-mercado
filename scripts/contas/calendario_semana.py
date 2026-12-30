"""Datas oficiais (IBGE, Copom e Fed) no calendário da semana e na agenda do Resumo."""
from __future__ import annotations

from datetime import date

import pandas as pd

from comum import RAIZ, bloco


# Divulgações oficiais que entram no "Calendário da semana" mesmo quando o feed da Nasdaq não traz (o IPCA só aparece lá depois de sair)
HORA_OFICIAL = {"IBGE": "09:00", "Banco Central": "18:30", "Federal Reserve": "16:00"}
FOCUS_MENSAL = {"IPCA": "IPCA", "IGP-M": "IGP-M"}
# começo do nome no calendário do IBGE → como a mesma divulgação aparece no da Nasdaq
MESMA_DIVULGACAO = {"IPCA": ("ipca", "inflação ao", "cpi"), "INPC": ("ipca", "inflação ao", "cpi"), "Desemprego": ("desemprego",), "Produção industrial": ("produção industrial",),
                    "Serviços": ("(pms)",), "Varejo": ("varejo",), "PIB": ("pib",)}


@bloco("calendário oficial na semana", vazio=lambda macro, semana: semana)
def oficiais_na_semana(macro: dict, semana: list) -> list:
    """Junta ao calendário da Nasdaq as datas oficiais (IBGE, Copom e Fed) da mesma janela, com o consenso do Focus para o IPCA."""
    cal = macro.get("calendario") or {}
    cols, linhas = cal.get("colunas") or [], cal.get("linhas") or []
    if not cols:
        return semana
    df = pd.DataFrame(linhas, columns=cols)
    hoje = pd.Timestamp.now(tz="America/Sao_Paulo").tz_localize(None).normalize()
    ini, fim = (hoje - pd.tseries.offsets.BDay(3)).strftime("%Y-%m-%d"), (hoje + pd.Timedelta(days=8)).strftime("%Y-%m-%d")
    df = df[(df.data >= ini) & (df.data < fim)].drop_duplicates(["data", "evento"])
    sgs = pd.read_csv(RAIZ / "dados" / "macro" / "bcb_sgs.csv", dtype={"data": str})
    foc = pd.read_csv(RAIZ / "dados" / "macro" / "focus_mensais.csv", dtype={"data": str, "mes": str})
    txt = {}
    for r in semana:
        txt[(r[0][:10], r[1])] = txt.get((r[0][:10], r[1]), "") + "; " + r[2].lower()
    novos = []
    for r in df.itertuples():
        ev = r.evento
        # o feed já trouxe a mesma divulgação (depois de publicada, com resultado): fica a linha da Nasdaq
        if any(ev.startswith(of) and any(k in txt.get((r.data, r.pais), "") for k in ks) for of, ks in MESMA_DIVULGACAO.items()):
            continue
        anterior = consenso = resultado = ""
        base = ev.split(" (")[0]
        cod = {"IPCA": 433, "INPC": 188, "IPCA-15": 7478}.get(base)
        if cod:
            x = sgs[sgs.codigo == cod].sort_values("data").reset_index(drop=True)
            ref_mes = (pd.Timestamp(r.data) - pd.DateOffset(months=1)).strftime("%Y-%m-01")
            i = x.index[x.data == ref_mes]
            if len(i) and r.data <= hoje.strftime("%Y-%m-%d"):  # já divulgado: resultado do mês e o anterior
                resultado = f"{x.valor[i[0]]:.2f}%"
                anterior = f"{x.valor[i[0] - 1]:.2f}%" if i[0] > 0 else ""
            elif len(x):
                anterior = f"{x.valor.iloc[-1]:.2f}%"
        if base in FOCUS_MENSAL:
            ref = (pd.Timestamp(r.data) - pd.DateOffset(months=1)).strftime("%Y-%m-01")
            f = foc[(foc.indicador == FOCUS_MENSAL[base]) & (foc.mes == ref) & (foc.data < r.data)].sort_values("data")
            if len(f):
                consenso = f"{f.mediana.iloc[-1]:.2f}%"
        novos.append([f"{r.data} {HORA_OFICIAL.get(r.fonte, '')}".strip(), r.pais, ev, anterior, consenso, resultado, "", ""])
    # decisões do Copom que já saíram dentro da janela: Selic anterior, mediana do Focus para a reunião e decisão
    cp = pd.read_csv(RAIZ / "dados" / "macro" / "copom.csv", dtype={"data": str}).dropna(subset=["selic"]).sort_values("data").reset_index(drop=True)
    fr = pd.read_csv(RAIZ / "dados" / "macro" / "focus_selic_reunioes.csv", dtype={"data": str})
    for i, c in cp[(cp.data >= ini) & (cp.data < fim)].iterrows():
        k = int((cp.data.str[:4] == c.data[:4])[: i + 1].sum())
        f = fr[(fr.reuniao == f"R{k}/{c.data[:4]}") & (fr.data < c.data)].sort_values("data")
        novos_c = [f"{c.data} 18:30", "Brasil", f"Decisão do Copom ({k}ª reunião de {c.data[:4]})",
                   f"{cp.selic[i - 1]:.2f}%" if i > 0 else "", f"{f.mediana.iloc[-1]:.2f}%" if len(f) else "", f"{c.selic:.2f}%", "", ""]
        if not any(n[2].startswith("Decisão do Copom") and n[0][:10] == c.data for n in novos):
            novos.append(novos_c)
    return sorted(semana + novos, key=lambda x: x[0])


def agenda_proxima(macro: dict, n: int = 12) -> list:
    """Próximas datas oficiais (Copom, Fed, IBGE) para o Resumo; a Agenda saiu da página Brasil."""
    cal = macro.get("calendario") or {}
    cols = cal.get("colunas") or []
    if not cols:
        return []
    hoje = date.today().isoformat()
    vistos, out = set(), []
    for l in cal.get("linhas") or []:
        r = dict(zip(cols, l))
        k = (r["data"], r["evento"])
        if r["data"] >= hoje and k not in vistos:
            vistos.add(k)
            out.append([r["data"], r["evento"], r["pais"]])
    return sorted(out)[:n]
