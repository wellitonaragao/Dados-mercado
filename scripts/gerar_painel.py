"""Gera docs/index.html, uma página autocontida com todas as bases embutidas.

Bases: DI1 e DAP (B3, com intradiário em grade de 5 minutos dos últimos N pregões),
NTN-B (ANBIMA), ETTJ de fechamento e das 12h (ANBIMA) e curvas de crédito (ANBIMA).

Uso:  python scripts/gerar_painel.py [N_PREGOES_INTRADIA]   (padrão: 60)
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import shutil
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

import macro_painel
from compacta import compactar
from comum import avisar

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
MODELO = RAIZ / "scripts" / "painel_modelo.html"
SAIDA = RAIZ / "docs" / "index.html"


def limpo(v):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    if isinstance(v, float):
        return round(v, 6)
    if hasattr(v, "item"):
        return limpo(v.item())
    return v


def tabela(caminho: Path, colunas: list[str], filtro=None) -> dict:
    if not caminho.exists():
        return {"colunas": colunas, "linhas": []}
    df = pd.read_csv(caminho, dtype={"data": str})
    if filtro is not None:
        df = filtro(df)
    return {"colunas": colunas, "linhas": [[limpo(v) for v in r] for r in df[colunas].itertuples(index=False)]}


def grade_5min(arquivo: Path) -> dict:
    b = pd.read_csv(arquivo)
    b["t"] = pd.to_datetime(b.hora, format="%H:%M")
    b["bloco"] = (b.t.dt.floor("5min") + pd.Timedelta(minutes=5)).dt.strftime("%H:%M")
    ult = b.sort_values("t").groupby(["contrato", "bloco"]).fechamento.last().unstack(0).sort_index().ffill()
    return {"t": list(ult.index),
            "c": {c: [None if pd.isna(v) else round(float(v), 3) for v in ult[c]] for c in ult.columns}}


def futuro(prod: str, n: int) -> dict:
    """DI1 ou DAP para a página: resumo de todos os pregões e a grade de 5 em 5 minutos dos últimos n."""
    pasta = DADOS / prod
    cols = ["data", "contrato", "vencimento", "abertura", "minima", "maxima", "ultimo", "var_bps", "vwap",
            "negocios", "contratos"]
    t = tabela(pasta / "resumo_diario.csv", cols)
    datas = sorted({r[0] for r in t["linhas"]})
    grade = {}
    for d in datas[-n:]:
        arq = pasta / "barras_1min" / d[:4] / f"{d}.csv.gz"
        if arq.exists():
            grade[d] = grade_5min(arq)
    return {**t, "grade": grade}


COLS_IMA = ["data", "indice", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m", "duration_du",
            "yield", "carteira_mercado_mil", "pmr", "convexidade"]
COLS_IDA = ["data", "familia", "indice", "numero_indice", "var_dia", "var_mes", "var_ano", "var_12m", "var_24m",
            "duration_du", "peso", "valor_mercado_mi", "fonte"]


def _yield_de_vencimento(df: pd.DataFrame) -> pd.Series:
    """No 1º dia útil de cada trimestre vence uma LTN, e a ANBIMA ainda a conta no yield do IRF-M e do IRF-M 1, que cai de 1 a 5
    pontos por um dia só, sem o mercado ter mudado. Verdadeiro nesses dias: o yield fica vazio no gráfico (o arquivo não muda)."""
    dt = pd.to_datetime(df.data)
    pre = df.indice.isin(["IRF-M", "IRF-M 1"]) & df["yield"].notna()
    tri = dt.dt.to_period("Q")
    primeiro = pre & (df.data == df[pre].groupby(tri[pre]).data.min().reindex(tri).values)
    ant = df[pre].sort_values("data").groupby("indice")["yield"].shift().reindex(df.index)
    return primeiro & ((ant - df["yield"]) > 0.35)


def ima_compacto(caminho: Path, cols: list[str] = COLS_IMA) -> dict:
    """Séries de índices: diário nos últimos 3 anos e semanal (último dia da semana) antes disso."""
    if not caminho.exists():
        return {"colunas": cols, "linhas": []}
    df = pd.read_csv(caminho, dtype={"data": str})
    if "yield" in df:
        df["yield"] = df["yield"].mask(_yield_de_vencimento(df))
    dt = pd.to_datetime(df.data)
    corte = dt.max() - pd.DateOffset(years=3)
    antigo = df[dt < corte].copy()
    semana = pd.to_datetime(antigo.data).dt.to_period("W")
    ultimo_da_semana = antigo.groupby(semana).data.transform("max")
    df = pd.concat([antigo[antigo.data == ultimo_da_semana], df[dt >= corte]]).sort_values(["data", "indice"])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


def ntnb(A: Path) -> dict:
    """NTN-B: taxas ANBIMA (e histórico importado), com duration; diário nos últimos 3 anos e semanal antes."""
    cols = ["data", "vencimento", "tx_compra", "tx_venda", "tx_indicativa", "pu", "int_inf_d0", "int_sup_d0", "duration_anos"]
    df = pd.read_csv(A / "titulos_publicos.csv", dtype={"data": str})
    df = df[df.titulo == "NTN-B"].copy()
    if "duration_anos" not in df:
        df["duration_anos"] = None
    # duration das datas sem ela: a da carteira do IMA-B (dias úteis / 252)
    arqs = sorted((A / "ima_carteira").glob("*/*.csv.gz"))
    if arqs:
        c = pd.concat([pd.read_csv(a, dtype={"data": str}) for a in arqs])
        c = c[(c.indice == "IMA-B") & (c.titulo == "NTN-B")][["data", "vencimento", "duration_du"]]
        df = df.merge(c, on=["data", "vencimento"], how="left")
        df["duration_anos"] = df.duration_anos.fillna(df.duration_du / 252)
    # a carteira do IMA-B sai depois das taxas: até lá, a duration é calculada com a taxa do dia
    falta = df.duration_anos.isna() & df.tx_indicativa.notna() & (df.data > df[df.duration_anos.notna()].data.max())
    df.loc[falta, "duration_anos"] = [macro_painel.duration_ntnb(d, v, x) for d, v, x in df.loc[falta, ["data", "vencimento", "tx_indicativa"]].itertuples(index=False)]
    dt = pd.to_datetime(df.data)
    corte = dt.max() - pd.DateOffset(years=3)
    antigo = df[dt < corte]
    ultimo = antigo.groupby(pd.to_datetime(antigo.data).dt.to_period("W")).data.transform("max")
    df = pd.concat([antigo[antigo.data == ultimo], df[dt >= corte]]).sort_values(["data", "vencimento"])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


def carteiras_ima(pasta: Path, n: int = 5) -> dict:
    cols = ["data", "indice", "titulo", "vencimento", "taxa_indicativa", "pu", "quantidade_mil", "carteira_mercado_mil",
            "peso", "prazo_du", "duration_du"]
    arqs = sorted(pasta.glob("*/*.csv.gz"))[-n:]
    if not arqs:
        return {"colunas": cols, "linhas": []}
    df = pd.concat([pd.read_csv(a, dtype={"data": str}) for a in arqs])
    return {"colunas": cols, "linhas": [[limpo(v) for v in r] for r in df[cols].itertuples(index=False)]}


FALHAS: list[str] = []


def macro_seguro() -> dict:
    """A aba Macro não pode derrubar as outras: se o bloco falhar, a página sai sem ela e a execução fica marcada como erro."""
    try:
        return macro_painel.montar()
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"aba Macro: {e}")
        return {}


def analises_seguro() -> dict:
    """Análises macro (scripts/analises_macro.py): cada uma é independente; se falhar, a seção some e a execução fica marcada."""
    try:
        import analises_macro
        r = analises_macro.montar()
        FALHAS.extend(f"análises macro – {f}" for f in analises_macro.FALHAS)
        return r
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"análises macro: {e}")
        return {}


def com_analises(modelo: str) -> str:
    """Junta o desenho das análises macro (scripts/analises_macro.js) ao modelo, antes do primeiro desenho da página."""
    js = RAIZ / "scripts" / "analises_macro.js"
    marca = "montarDatas(); render(); Busca.chegada();"
    if not js.exists() or marca not in modelo:
        FALHAS.append("análises macro: scripts/analises_macro.js ausente ou modelo sem o ponto de entrada")
        return modelo
    return modelo.replace(marca, js.read_text(encoding="utf-8") + "\n" + marca, 1)


def juros_prob_seguro(macro: dict) -> dict:
    """Probabilidades das próximas decisões do Fed (futuros de Fed Funds) e do Copom (opções da B3)."""
    try:
        import pandas as pd
        sys.path.insert(0, str(RAIZ / "scripts"))
        import juros_prob
        e = pd.read_csv(DADOS / "macro" / "externo_fred.csv", dtype={"data": str})
        return juros_prob.montar(macro, e)
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"probabilidades de juros: {e}")
        return {}


# Divulgações oficiais que entram no "Calendário da semana" mesmo quando o feed da Nasdaq não traz (o IPCA só aparece lá depois de sair)
HORA_OFICIAL = {"IBGE": "09:00", "Banco Central": "18:30", "Federal Reserve": "16:00"}
FOCUS_MENSAL = {"IPCA": "IPCA", "IGP-M": "IGP-M"}


# começo do nome no calendário do IBGE → como a mesma divulgação aparece no da Nasdaq
MESMA_DIVULGACAO = {"IPCA": ("ipca", "inflação ao", "cpi"), "INPC": ("ipca", "inflação ao", "cpi"), "Desemprego": ("desemprego",), "Produção industrial": ("produção industrial",),
                    "Serviços": ("(pms)",), "Varejo": ("varejo",), "PIB": ("pib",)}


def oficiais_na_semana(macro: dict, semana: list) -> list:
    """Junta ao calendário da Nasdaq as datas oficiais (IBGE, Copom e Fed) da mesma janela, com o consenso do Focus para o IPCA."""
    import pandas as pd
    try:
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
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"calendário oficial na semana: {e}")
        return semana


def agenda_proxima(macro: dict, n: int = 12) -> list:
    """Próximas datas oficiais (Copom, Fed, IBGE) para o Resumo; a Agenda saiu da página Brasil."""
    from datetime import date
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


def politica_seguro() -> dict:
    try:
        import politica_painel
        return politica_painel.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"página Política: {e}")  # a página sai sem os dados, mas a rodada avisa (antes só ia para o log)
        return {}



RE_PROJETO = re.compile(r"\b(PEC|PLP|PLN|PL|MPV?|PDL|PRS) ([\d.]+)/(\d{4})")


def andou_depois(pol: dict, ap: dict) -> list:
    """Projetos acompanhados no texto que foram a voto, sancionados ou vetados no dia do texto ou depois dele: [item, casa, data, situação].
    O texto da página é escrito uma vez por dia; em 21/12/2026 ele dizia "pode votar hoje" de um projeto já aprovado.
    Câmara e Senado dão ids diferentes ao mesmo projeto, e um cartão pode juntar dois: vale o id ou o número citado no cartão.
    atalho: voto do mesmo dia que o texto já conta também aparece; some quando o texto guardar a hora."""
    chave = lambda m: (m[1].replace("MPV", "MP"), m[2].replace(".", ""), m[3])  # noqa: E731
    projetos = (ap or {}).get("projetos", [])
    texto, ids = (ap or {}).get("atualizado_em") or "9999", {str(p["id"]): p.get("item") for p in projetos if p.get("id")}
    citados = {chave(m): m[0] for p in projetos for m in RE_PROJETO.finditer(p.get("item") or "")}
    out = []
    for x in pol.get("propostas") or []:
        datas = [e["data"] for e in x.get("eventos") or []]
        datas += [p["data"] for p in x.get("passos") or [] if re.search(r"sancionad|promulgad|vetad", p.get("passo") or "", re.I)]
        m = RE_PROJETO.search(x.get("item") or "")
        nome = citados.get(chave(m)) if m else None  # como está no cartão, para a página achar o cartão
        if (nome or str(x.get("id")) in ids) and datas and max(datas) >= texto:
            s = (x.get("situacao") or "").strip()
            out.append([nome or ids[str(x["id"])] or x["item"], x["casa"], max(datas), s.capitalize() if s.isupper() else s])
    return out


def politica_recente(pol: dict, ap: dict) -> dict:
    """Resumo automático da política para o Resumo e para a aba Em evidência: notícias com tema econômico dos últimos 3 dias,
    votações dos últimos 7 dias e a pauta dos próximos dias (tudo da coleta diária), mais a manchete e a síntese escritas."""
    def curto(t: str, n: int = 150) -> str:
        t = " ".join(str(t or "").split())
        return t if len(t) <= n else t[:n].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    try:
        nots = [n for n in pol.get("noticias", []) if len(n) > 5 and n[5]]
        if not nots:
            return {}
        ult = max(n[0] for n in pol.get("noticias", []))
        lim3 = (pd.Timestamp(ult) - pd.Timedelta(days=3)).strftime("%Y-%m-%d")
        lim7 = (pd.Timestamp(ult) - pd.Timedelta(days=7)).strftime("%Y-%m-%d")
        vistos, noticias = set(), []
        for n in sorted(nots, key=lambda x: (x[0], x[1]), reverse=True):
            if n[0] < lim3 or n[3] in vistos:
                continue
            vistos.add(n[3]); noticias.append(n[:6])
        vot, vv = [], set()
        for v in pol.get("votacoes", []):
            if v[1] >= lim7 and ("provad" in v[3] or "ejeitad" in v[3]) and (v[0], v[2]) not in vv:
                vv.add((v[0], v[2])); vot.append([v[0], v[1], v[2], v[3], curto(v[4], 180), v[-1] if str(v[-1]).startswith("http") else ""])
        acomp = {str(x.get("id")) for x in (ap or {}).get("projetos", []) if x.get("id")}
        itens_ap = " | ".join(str(x.get("item", "")) for x in (ap or {}).get("projetos", []))
        peso = lambda i: (0 if str(i.get("id")) in acomp or (i.get("item") and i["item"] in itens_ap) else 1 if str(i.get("item", "")).split(" ")[0] in ("PEC", "PLN", "PLP", "MPV") else 2)  # noqa: E731
        pauta, pv = [], set()
        cand = [i for i in (pol.get("pauta") or {}).get("itens", []) if i.get("data", "") >= ult and i.get("tema") and i.get("situacao") not in ("Cancelada", "Suspensa")]
        for i in sorted(cand, key=lambda x: (peso(x), x.get("data", ""), x.get("hora") or "")):
            if i.get("item") not in pv:
                pv.add(i.get("item")); pauta.append([i["data"], i["casa"], i["item"], i.get("apelido") or curto(i.get("ementa")), i.get("tema"), i.get("link") or ""])
        sint = (ap or {}).get("sintese") or ""
        return {"atualizado": pol.get("atualizado"), "texto_em": (ap or {}).get("atualizado_em"), "manchete": (ap or {}).get("manchete"),
                "sintese": sint, "resumo_mercado": (ap or {}).get("resumo_mercado") or [], "agenda": (ap or {}).get("agenda") or [],
                "noticias": noticias[:8], "votacoes": vot[:6], "pauta": pauta[:8], "depois": andou_depois(pol, ap)}
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"resumo da política: {e}")
        return {}

def bolsa_seguro() -> dict:
    """Dados da página Bolsa e os históricos de cada ativo em docs/mercados. Falha vai para FALHAS e segura a publicação."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import bolsa_painel
        out = bolsa_painel.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"página Bolsa: {e}")
        out = {}
    try:  # aba Gráficos: a tabela vai na página e o histórico de cada ativo em docs/mercados/, buscado só ao abrir o gráfico
        import graficos_mercado
        out["graficos"] = graficos_mercado.montar(SAIDA.parent / "mercados")
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"aba Gráficos: {e}")
    return out


def proximo_pregao_b3(d: str) -> str:
    """Pregão seguinte ao dia d: pula fim de semana, feriados nacionais e os dias 24 e 31/12, em que a B3 não abre."""
    a = int(d[:4])
    vesperas = np.array([f"{x}-12-{y}" for x in (a, a + 1) for y in (24, 31)], dtype="datetime64[D]")
    return str(np.busday_offset(np.datetime64(d, "D") + np.timedelta64(1, "D"), 0, roll="forward", holidays=np.concatenate([macro_painel.FERIADOS, vesperas])))


def ajustes_recentes() -> dict:
    """Ajustes dos dois últimos pregões de DI, DAP e dólar futuro. Com a bolsa fechada, a consulta ao vivo da B3 já traz o ajuste do
    próprio pregão no lugar do anterior; a página usa estes para medir a variação contra o pregão certo."""
    try:
        out, dias, antes = {}, set(), set()
        for arq, col in ((DADOS / "b3" / "ajustes.csv", "taxa_ajuste"), (DADOS / "b3" / "ajustes_dol.csv", "ajuste")):
            a = pd.read_csv(arq, usecols=["data", "contrato", col], dtype={"data": str}).dropna()
            d1, d0 = sorted(a.data.unique())[-2:][::-1]
            dias.add(d1)
            antes.add(d0)
            ant = a[a.data == d0].set_index("contrato")[col]
            for r in a[a.data == d1].itertuples(index=False):
                out[r.contrato] = [round(float(r[2]), 3), round(float(ant[r.contrato]), 3) if r.contrato in ant.index else None]
        if len(dias) != 1:
            return {}
        d = dias.pop()
        return {"d": d, "d0": antes.pop() if len(antes) == 1 else None, "prox": proximo_pregao_b3(d), "a": out}
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"ajustes dos últimos pregões: {e}")
        return {}


def vivo_seguro() -> dict:
    """Lista de ações da página Ao vivo e o histórico dos contratos futuros para os prazos acima de 1 dia."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import bolsa_painel
        out = {"acoes": bolsa_painel.carteira_viva()}
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"Mercado ao vivo: {e}")
        out = {}
    try:  # prazos acima de 1 dia nos gráficos de DI, DAP e dólar futuro
        bolsa_painel.historico_futuros(SAIDA.parent / "mercados")
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"Mercado ao vivo, histórico dos contratos: {e}")
    return out


def indices_globais_seguro() -> dict:
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import indices_globais
        return indices_globais.montar(SAIDA.parent / "mercados")
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"página Índices globais: {e}")
        return {}


def agregados_seguro() -> dict:
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import bolsa_painel
        return bolsa_painel.agregados()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"agregados monetários: {e}")
        return {}


def calendario_seguro() -> dict:
    """Calendário econômico com consenso e índices de surpresa (scripts/calendario_painel.py)."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import calendario_painel
        return calendario_painel.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"calendário econômico: {e}")
        return {}


_RF: dict = {}


def renda_fixa_segura() -> dict:
    """Curva e ferramentas de renda fixa da página Juros (scripts/renda_fixa.py); se falhar, a página segue sem a aba.
    Calculada uma vez por build: a aba Política monetária reaproveita a Selic implícita e a inflação implícita."""
    if "r" in _RF:
        return _RF["r"]
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import renda_fixa
        _RF["r"] = renda_fixa.montar()
        return _RF["r"]
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"curva e ferramentas de renda fixa: {e}")
        _RF["r"] = {}
        return {}


def politica_monetaria_segura() -> dict:
    """Aba Política monetária da página Brasil (scripts/politica_monetaria.py, etapa 04); se falhar, a página segue sem a aba."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import politica_monetaria
        return politica_monetaria.montar(rfdados=renda_fixa_segura())
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"política monetária: {e}")
        return {}


def politica_fiscal_segura() -> dict:
    """Aba Dívida, leilões e expectativas da página Fiscal (scripts/politica_fiscal.py, etapa 05); se falhar, a página segue sem a aba."""
    try:
        import politica_fiscal
        return politica_fiscal.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"política fiscal: {e}")
        print(f"  aviso: política fiscal não montada ({e})")
        return {}


def economia_segura() -> dict:
    """Aba Economia real da página Atividade (scripts/economia_painel.py, etapa 06); se falhar, a página segue sem a aba."""
    try:
        import economia_painel
        return economia_painel.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"economia real: {e}")
        print(f"  aviso: economia real não montada ({e})")
        return {}


def global_segura() -> dict:
    """Aba Global Macro da página Exterior (scripts/global_painel.py, etapa 07); se falhar, a página segue sem a aba."""
    try:
        import global_painel
        return global_painel.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"global macro: {e}")
        print(f"  aviso: global macro não montada ({e})")
        return {}


def liquidez_segura() -> dict:
    """Aba Liquidez global da página Exterior (scripts/liquidez_painel.py, etapa 08); se falhar, a página segue sem a aba."""
    try:
        import liquidez_painel
        return liquidez_painel.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"liquidez global: {e}")
        print(f"  aviso: liquidez global não montada ({e})")
        return {}


def credito_privado_segura() -> dict:
    """Aba Crédito privado da página Juros (scripts/credito_privado_painel.py, etapa 09); se falhar, a página segue sem a aba."""
    try:
        import credito_privado_painel
        return credito_privado_painel.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"crédito privado: {e}")
        print(f"  aviso: crédito privado não montado ({e})")
        return {}


def indicadores_proprios_segura(macro: dict) -> dict:
    """Aba Indicadores próprios da página Brasil (scripts/indicadores_proprios.py, etapa 10); grava os valores publicados
    em dados/indicadores/publicados.csv quando mudam. Se falhar, a página segue sem a aba."""
    try:
        import indicadores_proprios
        r = indicadores_proprios.montar(cf_site=macro.get("condicoes_br"), gravar=True)
        FALHAS.extend(f"indicadores próprios – {f}" for f in indicadores_proprios.FALHAS)
        return r
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"indicadores próprios: {e}")
        print(f"  aviso: indicadores próprios não montados ({e})")
        return {}


def quantlab_segura(ip: dict) -> dict:
    """Quant Lab da página Dados (etapa 11): grava a base de séries em docs/quantlab.json, lida sob demanda pelo navegador,
    e devolve a configuração (ferramentas, tutoriais, estudos, episódios). Se falhar, a página segue sem o laboratório."""
    try:
        import quantlab
        r = quantlab.montar(ip=ip or None, destino=SAIDA.parent / "quantlab.json")
        FALHAS.extend(f"quant lab – {f}" for f in r["resumo"]["falhas"])
        return {**quantlab.cfg(), "resumo": r["resumo"]}
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"quant lab: {e}")
        print(f"  aviso: quant lab não montado ({e})")
        return {}


def academia_segura() -> dict:
    """Conteúdo da Macro Academy (etapa 14), lido de config/academia/. Se faltar ou tiver erro, a página abre com aviso."""
    try:
        import academia
        ac = academia.carregar()
        pr = academia.validar(ac)
        if pr:
            FALHAS.append(f"academia: {len(pr)} problemas de estrutura (ex.: {pr[0]})")
        SAIDA.parent.mkdir(exist_ok=True)  # conteúdo completo das aulas, lido sob demanda pela página (18/12/2026)
        (SAIDA.parent / "academia_completo.json").write_text(
            json.dumps(academia.completo_site(ac), separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
        return academia.para_site(ac)
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"academia: {e}")
        return {}


def nucleo_quantlab() -> str:
    """Núcleo estatístico do Quant Lab (scripts/quantlab_nucleo.js) com as tabelas de MacKinnon, só para a página Academia."""
    try:
        js = (RAIZ / "scripts" / "quantlab_nucleo.js").read_text(encoding="utf-8").replace(
            'if (typeof module !== "undefined") module.exports = QL;', "")
        mk = (RAIZ / "config" / "quantlab_mackinnon.json").read_text(encoding="utf-8")
        return js + "\nQL.tabelasMacKinnon(" + mk + ");\n"
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"quant lab (núcleo): {e}")
        return ""


def separar(modelo: str, vendor: Path, catalogo: dict) -> str:
    """Tira do modelo o que é igual em todas as páginas (estilo, código e catálogo) e grava em docs/vendor/: o navegador baixa uma
    vez e as outras páginas abrem do cache. O ?v= muda com o conteúdo, para ninguém ficar com a versão antiga. Devolve o modelo da
    página, com os marcadores dos dados e do Quant Lab."""
    def gravar(nome: str, texto: str) -> str:
        (vendor / nome).write_text(texto, encoding="utf-8")
        return f"vendor/{nome}?v={hashlib.sha256(texto.encode()).hexdigest()[:10]}"

    ini, fim = modelo.index("<style>"), modelo.index("</style>")
    css = gravar("estilo.css", modelo[ini + len("<style>"):fim])
    modelo = modelo[:ini] + f'<link rel="stylesheet" href="{css}">\n__ADIANTAR__' + modelo[fim + len("</style>"):]
    leitura = "expandir(/*__DADOS__*/null)"
    meio = modelo.index(leitura)
    ini, fim = modelo.rindex("<script>", 0, meio), modelo.index("</script>", meio)
    app = gravar("site.js", modelo[ini + len("<script>"):fim].replace(
        leitura, 'Object.assign(expandir(JSON.parse(document.getElementById("dados-da-pagina").textContent)), {catalogo: CATALOGO})', 1).replace("/*__QUANTLAB__*/", ""))
    cat = gravar("catalogo.js", "const CATALOGO = " + json.dumps(catalogo, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c") + ";")
    adiantar = "".join(f'<link rel="preload" as="script" href="{u}">\n' for u in (cat, app))  # baixa junto com os dados, não depois deles
    return (modelo[:ini] + '<script type="application/json" id="dados-da-pagina">/*__DADOS__*/</script>\n'
            + f'<script src="{cat}"></script>\n/*__QUANTLAB__*/<script src="{app}">' + modelo[fim:]).replace("__ADIANTAR__", adiantar, 1)


def research_segura(pm: dict, ip: dict, visao: dict) -> dict:
    """Research (etapa 12): briefing diário por regras, monitor dos bancos centrais e consultas prontas. Se falhar, a página abre com aviso."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import research
        return research.montar(ip=ip, pm=pm, visao=visao)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"research: {e}")
        return {}


def fora_do_tema(textos) -> "pd.Series":
    """Verdadeiro nas linhas sobre fundo de pensão, plano de benefício ou entidade, que não entram no site (pedido de 24/12/2026)."""
    from ultimas_noticias import BLOQUEIO
    return textos.fillna("").map(lambda t: bool(BLOQUEIO.search(str(t))))


def noticias_seguras() -> dict:
    """Últimas notícias do carrossel do Resumo. A página lê o arquivo do ramo "noticias" (atualizado de hora em hora por
    .github/workflows/noticias.yml); esta cópia entra na página para o caso de o arquivo não abrir. Ordem: arquivo local,
    arquivo do ramo no GitHub e, se nenhum existir, as manchetes já coletadas (política e leituras), sem foto."""
    import os
    try:
        loc = DADOS / "noticias" / "ultimas.json"
        if loc.exists():
            return {**json.loads(loc.read_text(encoding="utf-8")), "origem": "arquivo"}
        repo = os.environ.get("GITHUB_REPOSITORY") or "wellitonaragao/Dados-mercado"
        try:
            import requests
            r = requests.get(f"https://raw.githubusercontent.com/{repo}/noticias/ultimas.json", timeout=15)
            if r.ok:
                return {**r.json(), "origem": "ramo"}
        except Exception as e:  # noqa: BLE001
            print(f"  aviso: últimas notícias do ramo não lidas ({e})")
        itens = []
        lim = (pd.Timestamp.today() - pd.Timedelta(days=3)).strftime("%Y-%m-%d")
        pol = DADOS / "politica" / "noticias.csv"
        if pol.exists():
            x = pd.read_csv(pol, dtype=str).fillna("")
            x = x[(x.data >= lim) & x.fonte.isin(["g1", "Valor"]) & (x.tema != "") & ~fora_do_tema(x.titulo)]
            itens += [{"titulo": r.titulo, "link": r.link, "fonte": r.fonte, "tema": "politica", "quando": f"{r.data}T{r.hora or '12:00'}-03:00", "imagem": None}
                      for r in x.itertuples()]
        lei = DADOS / "cenario" / "leituras.csv"
        if lei.exists():
            x = pd.read_csv(lei, dtype=str).fillna("")
            x = x[(x.data >= lim) & x.fonte.isin(["Valor Econômico", "g1 – Economia", "FGV IBRE – Blog"]) & ~fora_do_tema(x.titulo)]
            nome = {"Valor Econômico": "Valor", "g1 – Economia": "g1", "FGV IBRE – Blog": "FGV IBRE"}
            itens += [{"titulo": r.titulo, "link": r.link, "fonte": nome[r.fonte], "tema": "mercado", "quando": f"{r.data}T12:00-03:00", "imagem": None, "so_dia": True}
                      for r in x.itertuples()]
        itens = sorted({i["link"]: i for i in itens if str(i["link"]).startswith("http")}.values(), key=lambda i: i["quando"], reverse=True)[:18]
        return {"atualizado": None, "itens": itens, "origem": "coleta diária"} if itens else {}
    except Exception as e:  # noqa: BLE001
        avisar("últimas notícias", e)
        return {}


def visao_segura(macro: dict, cal: dict, agenda: list) -> dict:
    """Visão geral do mercado da página inicial (scripts/visao_geral.py); se falhar, a página segue sem ela."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import visao_geral
        vg = visao_geral.montar(macro, cal, agenda)
        # histórico com datas dos Números do dia, buscado pela página só quando o painel abre (18/12/2026)
        hist = vg.pop("historico", None) or {}
        SAIDA.parent.mkdir(exist_ok=True)
        (SAIDA.parent / "numeros_historico.json").write_text(json.dumps(hist, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
        try:  # outros vencimentos de cada número (setas do painel); se falhar, o painel abre sem as setas
            import numeros_vertices
            vert = json.dumps(numeros_vertices.montar(), separators=(",", ":"), ensure_ascii=False)
            (SAIDA.parent / "numeros_vertices.json").write_text(vert, encoding="utf-8")
        except Exception as e:  # noqa: BLE001
            FALHAS.append(f"setas dos Números do dia: {e}")
        return vg
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"visão geral do mercado: {e}")
        return {}


def selic_traj_segura() -> dict:
    """Trajetória da Selic para o painel que se desenha na rolagem (página Resumo)."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import mundo_painel
        return mundo_painel.selic_trajetoria()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"trajetória da Selic: {e}")
        return {}


def mundo_seguro() -> dict:
    """Comparação entre países (inflação, atividade, juro real, dívida), PIB por componente e curva dos Treasuries."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import mundo_painel
        return mundo_painel.montar()
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"comparação entre países: {e}")
        return {}


def prob_hist() -> dict:
    """Histórico das probabilidades dos cenários (dados/cenario/probabilidades.csv + config do dia)."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import cenario_prob
        return cenario_prob.para_pagina()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"histórico das probabilidades: {e}")
        return {}


def retorno_seguro() -> dict:
    """Retorno esperado por classe nos próximos 5 anos (scripts/retorno_esperado.py)."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import retorno_esperado
        return retorno_esperado.montar()
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"retorno esperado: {e}")
        return {}


def analise_segura(jp: dict) -> dict:
    """Análise do cenário e ideias de investimento (config/analise.json) com os números do dia."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import analise_numeros
        return analise_numeros.montar(jp)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"análise do cenário: {e}")
        return {}


def alocacao_segura(jp: dict, re: dict) -> dict:
    """Sugestão de alocação por classe (scripts/alocacao_sugerida.py, limites em config/alocacao.json)."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import alocacao_sugerida
        import analise_numeros
        an = json.loads((RAIZ / "config" / "analise.json").read_text(encoding="utf-8"))
        nums = analise_numeros.calcular(jp)
        # o "porquê" de cada classe vem das ideias da análise: os números entre chaves são preenchidos como no resto da página
        an = analise_numeros.preencher({k: v for k, v in an.items() if not k.startswith("_")}, nums)
        return alocacao_sugerida.montar(nums, an, re or None)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"sugestão de alocação: {e}")
        return {}


def analise_politica_segura(jp: dict) -> dict:
    """Resumos por esfera e opinião sobre os projetos (config/analise_politica.json) com os números do dia."""
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import analise_numeros
        return analise_numeros.montar_politica(jp)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"análise da política: {e}")
        return {}


def fiscal_seguro(macro: dict) -> dict:
    """A página Fiscal também não derruba as outras."""
    try:
        import fiscal_painel
        return fiscal_painel.montar(macro)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"página Fiscal: {e}")
        return {}


def main(n: int) -> None:
    """Gera o site: calcula os blocos, separa o que cada página usa e grava docs/*.html, docs/vendor e o índice da busca. n = pregões com grade
    intradiária."""
    A = DADOS / "anbima"
    dados = {
        "gerado": datetime.now(timezone(timedelta(hours=-3))).strftime("%d/%m/%Y %H:%M"),
        "di1": futuro("di1", n),
        "dap": futuro("dap", n),
        "ntnb": ntnb(A),
        "ettj": tabela(A / "ettj.csv", ["data", "dias_uteis", "real", "nominal", "implicita"], macro_painel.completar_ettj),
        "ettj12": tabela(A / "ettj_12h.csv", ["data", "curva", "dias_uteis", "fechamento_anterior", "taxa_12h"]),
        "credito": tabela(A / "curvas_credito.csv", ["data", "prazo_anos", "aaa", "aa", "a"]),
        "ima": ima_compacto(A / "ima_resumo.csv"),
        "ima_carteira": carteiras_ima(A / "ima_carteira"),
        "ida": ima_compacto(A / "ida_resumo.csv", COLS_IDA),
        "ida_rating": tabela(A / "ida_rating.csv", ["data", "indice", "rating", "participacao", "valor_mercado_mi", "num_ativos"]),
        "macro": macro_seguro(),
    }
    modelo = com_analises(MODELO.read_text(encoding="utf-8"))
    vazio = {"colunas": [], "linhas": [], "grade": []}
    bases = ("di1", "dap", "ntnb", "ettj", "ettj12", "credito", "ima", "ima_carteira", "ida", "ida_rating")
    macro = dados["macro"] or {}
    tira = lambda *ks: {k: v for k, v in macro.items() if k not in ks}
    so_brasil = ("selic_anos", "copom_prob", "selic_caminho", "focus_mensal", "implicita_quadro", "surpresas", "focus_reunioes",
                 "taylor", "leiloes_ntnb", "projecoes_anbima", "juro_real", "implicita_di", "curva_di", "condicoes_br", "infl_anos", "infl_12m", "copom")
    fis = fiscal_seguro(macro)
    i8020 = indice8020(macro)
    cal = calendario_seguro()
    if cal.get("semana") is not None:
        cal["semana"] = oficiais_na_semana(macro, cal["semana"])
    jp = juros_prob_seguro(macro)
    re_pos = retorno_seguro()
    mundo = mundo_seguro()
    ult = lambda linhas: [l for l in linhas if linhas and l[0] == linhas[-1][0]]  # noqa: E731
    paginas = {
        "index": {"macro": {}, "cenario": cenario(macro, fis), "calendario": {"semana": cal.get("semana", []), "fonte": cal.get("fonte", ""), "agenda": (ag := agenda_proxima(macro))},
                  "visao": visao_segura(macro, cal, ag),
                  "juros_prob": {"fed": ult(jp.get("fed", [])), "copom": ult(jp.get("copom", []))},
                  "selic_traj": selic_traj_segura()},                       # página principal: resumo do cenário
        "juros": {**{k: dados[k] for k in bases}, "macro": {}, "ida_cdi": ida_menos_cdi(), "rf": renda_fixa_segura(), "cp": credito_privado_segura()},  # juros e títulos
        "posicionamento": {"macro": {}, "posicionamento": posicionamento(macro, fis, i8020), "analise": analise_segura(jp), "prob_hist": prob_hist(), "retorno_esperado": re_pos, "alocacao": alocacao_segura(jp, re_pos)},
        "brasil": {"macro": tira("global"), "calendario": {"semana": [r for r in cal.get("semana", []) if r[1] == "Brasil"], "fonte": cal.get("fonte", "")}},
        "atividade": {"macro": {**tira("global", *so_brasil), "mundo": {"pib_br": mundo.get("pib_br", []), "reservas": mundo.get("reservas", [])}}},
        "exterior": {"macro": {**tira(*[k for k in so_brasil if k != "curva_di"]), "indice8020": i8020,
                                "mundo": {k: v for k, v in mundo.items() if k not in ("pib_br", "reservas")}}, "calendario": {k: cal.get(k) for k in ("indices", "ultimas", "cli", "fonte")},
                     "juros_prob": {"fed": jp.get("fed", [])}},
        "fiscal": {"macro": {"leiloes_ntnb": macro.get("leiloes_ntnb", vazio)}, "fiscal": fis},
        "bolsa": {"macro": {}, "bolsa": bolsa_seguro()},                             # prévia: bolsa local
        "aovivo": {"macro": {}, "vivo": vivo_seguro()},                              # cotações buscadas pelo navegador
        "indicesglobais": {"macro": {}, "ig": indices_globais_seguro()},
        "politica": {"macro": {}, "politica": {**politica_seguro(), "analise": analise_politica_segura(jp)}},                    # Congresso
        "dados": {"macro": {}, "dados": dados_seguro()},                            # qualidade, catálogo e explorador
        "academia": {"macro": {}, "ac": academia_segura()},                        # Macro Academy (etapa 14), com o Quant Lab
    }
    # Resumo: probabilidades do Copom nas opções da B3 (tabela por reunião e histórico de 12 meses; saiu da página Brasil em 15/12/2026)
    try:
        cp = macro.get("copom_prob") or vazio
        lim = (pd.Timestamp.today() - pd.Timedelta(days=400)).strftime("%Y-%m-%d")
        paginas["index"]["macro"] = {"copom_prob": {"colunas": cp["colunas"], "linhas": [r for r in cp["linhas"] if str(r[0]) >= lim]}}
    except Exception as e:  # noqa: BLE001
        print(f"Probabilidades do Copom para o Resumo não geradas: {e}")
    # faixa de números em todas as páginas (pedido de 15/12/2026): só os indicadores que ela usa
    TICKER_IDS = ("ibov", "ptax", "di2", "di5", "di10", "real10", "selic", "cdi", "ipca12", "be5", "focus_ipca_prox",
                  "sp500", "vix", "fed_funds", "ust10", "dolar_global", "brent", "minerio", "ouro", "hy")
    # vai o indicador inteiro: clicar no item da faixa abre o gráfico em qualquer página (pedido de 21/12/2026)
    tk = [i for i in (paginas["index"].get("visao") or {}).get("indicadores", []) if i.get("id") in TICKER_IDS]
    aj = ajustes_recentes()
    for c in paginas.values():
        c["ticker"] = tk
        c["pregao"] = aj
    paginas["index"]["noticias"] = noticias_seguras()
    pr = politica_recente(paginas["politica"]["politica"], paginas["politica"]["politica"].get("analise") or {})
    paginas["index"]["pol_recente"] = pr
    paginas["politica"]["pol_recente"] = pr
    an = paginas["posicionamento"].get("analise") or {}  # o mesmo texto de abertura da aba, no botão do Resumo do dia
    paginas["index"]["pos_recente"] = {"texto_em": an.get("atualizado_em"), "sintese": an.get("sintese")}
    paginas["brasil"]["agregados"] = agregados_seguro()
    paginas["brasil"]["pm"] = politica_monetaria_segura()
    paginas["brasil"]["ip"] = indicadores_proprios_segura(macro)
    paginas["academia"]["ql"] = quantlab_segura(paginas["brasil"]["ip"])  # Quant Lab foi da página Dados para a Academia (15/12/2026)
    paginas["fiscal"]["pf"] = politica_fiscal_segura()
    paginas["atividade"]["er"] = economia_segura()
    paginas["exterior"]["gm"] = global_segura()
    paginas["exterior"]["lq"] = liquidez_segura()
    # Research e Institucional saíram em 15/12/2026: a parte educativa (Entenda o impacto, conceito da semana, assistente) foi para a
    # Academia e a comunicação dos bancos centrais para a página Brasil; o briefing diário continua guardado em dados/research.
    rs = research_segura(paginas["brasil"]["pm"], paginas["brasil"]["ip"], paginas["index"].get("visao") or None)
    b = rs.get("briefing") or {}
    paginas["academia"]["rs"] = {"briefing": {k: b.get(k) for k in ("data", "gerado", "fuso", "rotulos", "entenda", "conceito", "destaque_indicador")} if b else None,
                                 "assistente": rs.get("assistente") or {}}
    paginas["brasil"]["rs"] = {"bc": rs.get("bc") or {}}
    an = analises_seguro()
    for nome in ("brasil", "juros", "atividade", "fiscal", "exterior", "posicionamento"):
        paginas[nome]["analises"] = {nome: an.get(nome, {})}
    try:  # catálogo educacional (fichas e glossário); se faltar, o site segue sem as fichas
        import catalogo
        cat = catalogo.carregar(modelo)
    except Exception as e:  # noqa: BLE001
        print(f"Catálogo educacional não carregado: {e}")
        cat = {"fichas": [], "glossario": {}, "cobertura": None}
    try:  # termo do glossário -> aulas da Macro Academy que o explicam (o glossário de todas as páginas aponta para elas)
        import academia
        cat["academia"] = academia.aulas_por_termo(paginas["academia"]["ac"], cat.get("glossario", {}))
    except Exception as e:  # noqa: BLE001
        print(f"Ligação glossário-academia não gerada: {e}")
    SAIDA.parent.mkdir(exist_ok=True)
    shutil.copytree(RAIZ / "scripts" / "vendor", SAIDA.parent / "vendor", dirs_exist_ok=True)  # D3 e Lucide no próprio site
    esqueleto = separar(modelo, SAIDA.parent / "vendor", cat)
    for nome, conteudo in paginas.items():
        d = {"gerado": dados["gerado"], "pagina": "cenario" if nome == "index" else nome, **{k: vazio for k in bases}, **conteudo}
        saida = SAIDA.parent / f"{nome}.html"
        ql = nucleo_quantlab() if nome == "academia" and (conteudo.get("ql") or conteudo.get("ac")) else ""
        html = esqueleto.replace("/*__QUANTLAB__*/", f"<script>{ql}</script>\n" if ql else "", 1)
        # "<" escapado: uma manchete com "</script>" fecharia o bloco e quebraria a página
        saida.write_text(html.replace("/*__DADOS__*/", json.dumps(compactar(d), separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")), encoding="utf-8")
        print(f"Página gerada: {saida.relative_to(RAIZ)} ({saida.stat().st_size / 1e6:.1f} MB)")
    try:  # índice da busca nas outras páginas; se falhar, a busca segue só na página aberta
        import indice_busca
        indice_busca.main()
    except Exception as e:  # noqa: BLE001
        print(f"Índice da busca não gerado: {e}")


def dados_seguro() -> dict:
    """Catálogo das séries com a situação de cada arquivo (página Dados). Se falhar, a página avisa."""
    try:
        import catalogo_series
        return {"series": catalogo_series.situacao()}
    except Exception as e:  # noqa: BLE001
        print(f"Catálogo das séries não gerado: {e}")
        return {"series": []}


def ida_menos_cdi() -> dict:
    """IDA-DI menos CDI em 12 meses (p.p.), dia a dia: o prêmio do crédito privado que de fato se realizou."""
    try:
        x = pd.read_csv(DADOS / "anbima" / "ida_resumo.csv", dtype={"data": str})
        ida = x[x.indice == "IDA - DI"].set_index("data").numero_indice.astype(float).sort_index()
        c = pd.read_csv(RAIZ / "data" / "cdi_diario.csv", dtype={"data": str}).set_index("data").valor.astype(float).sort_index()
        # CDI de t-1 rende de t-1 a t; acumulado no calendário do IDA
        fator = (1 + c / 100).cumprod().shift(1).reindex(ida.index.union(c.index)).ffill().reindex(ida.index)
        df = pd.DataFrame({"ida": ida, "cdi": fator}).dropna()
        dt = pd.to_datetime(df.index)
        out = []
        for i in range(len(df)):
            j = dt.searchsorted(dt[i] - pd.DateOffset(years=1), side="right") - 1
            if j < 0:
                continue
            out.append((df.index[i], ((df.ida.iloc[i] / df.ida.iloc[j]) - (df.cdi.iloc[i] / df.cdi.iloc[j])) * 100))
        r = pd.Series(dict(out))
        d = pd.to_datetime(pd.Series(r.index))
        manter = ((d >= d.max() - pd.DateOffset(years=3)) | (pd.Series(r.index) == pd.Series(r.index).groupby(d.dt.to_period("W")).transform("max"))).values
        r = r[manter]
        return {"d": list(r.index), "v": [round(float(v), 3) for v in r.values]}
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"IDA-DI menos CDI: {e}")
        return {}


# ---------------------------------------------------------------- auxiliares das páginas Cenário e Posicionamento
def _ult(serie: dict | None, desloc_dias: int | None = None):
    """Último ponto de uma série {d, v} (ou o ponto até desloc_dias antes do último)."""
    if not serie or not serie.get("d"):
        return None
    pares = [(d, v) for d, v in zip(serie["d"], serie["v"]) if v is not None]
    if not pares:
        return None
    if desloc_dias is None:
        return pares[-1]
    alvo = (pd.Timestamp(pares[-1][0]) - pd.Timedelta(days=desloc_dias)).strftime("%Y-%m-%d")
    antes = [p for p in pares if p[0] <= alvo]
    return antes[-1] if antes else None


def _tabdf(t: dict) -> pd.DataFrame:
    return pd.DataFrame(t.get("linhas", []), columns=t.get("colunas", [])) if t else pd.DataFrame()


def _br(txt: str) -> str:
    """Número formatado em inglês (1,234.5) para o padrão brasileiro (1.234,5)."""
    return txt.replace(",", "\0").replace(".", ",").replace("\0", ".")


def _ultimo_csv(p: Path, col: str = "valor") -> tuple | None:
    """Último (data, valor) de um CSV com coluna data."""
    d = pd.read_csv(p, dtype={"data": str}).dropna(subset=[col]) if p.exists() else pd.DataFrame()
    return (d.data.iloc[-1], float(d[col].iloc[-1])) if len(d) else None


def _num(rot: str, ult, fmt: str, var: str = "", fonte: str = "") -> dict | None:
    if not ult:
        return None
    return {"rot": rot, "val": _br(fmt.format(ult[1])), "data": ult[0], "var": var, "fonte": fonte}


def cenario(macro: dict, fis: dict) -> dict:
    """Página principal: resumo escrito (config/cenario.json), números-chave por região e leituras recentes."""
    try:
        cfg_c = RAIZ / "config" / "cenario.json"
        resumo = json.loads(cfg_c.read_text(encoding="utf-8")) if cfg_c.exists() else {}
        import resumo_diario
        fixos = json.loads((RAIZ / "config" / "eventos_fixos.json").read_text(encoding="utf-8"))
        resumo = resumo_diario.com_eventos_fixos(resumo_diario.segura(resumo), fixos)
        resumo = {k: v for k, v in resumo.items() if not k.startswith("_")}  # instruções de escrita não vão para a página
        for k in ("implicacoes", "mostrar_implicacoes"):  # o site é só de análise econômica (pedido de 24/12/2026)
            resumo.pop(k, None)
        sg, ex, gl = macro.get("sgs", {}), macro.get("externo", {}), macro.get("global", {}) or {}
        def var12(serie, rot="em 12 meses", pct=False):
            a, b = _ult(serie), _ult(serie, 365)
            if not a or not b or b[1] in (0, None):
                return ""
            return f"{_br(f'{(a[1] / b[1] - 1) * 100:+.1f}')}% {rot}" if pct else f"{_br(f'{a[1] - b[1]:+.2f}')} p.p. {rot}"
        def ativo(t):
            a = (gl.get("ativos") or {}).get(t)
            return {"d": a["d"], "v": a["loc"]} if a else None
        jb = gl.get("juros_bc") or {}
        def fmi(pais, ind, ano):
            f = gl.get("fmi") or {}
            for i, p, a, v, *_ in f.get("linhas", []):
                if i == ind and p == pais and a == ano:
                    return v
            return None
        ano = datetime.now().year
        fis_d = _tabdf((fis or {}).get("diario", {}))
        term = macro.get("termometros", {})
        def sinais(k):
            t = term.get(k) or {}
            return sum(1 for i in t.get("itens", []) if i["alerta"]), t.get("n_sinais", 0)
        nums = {
            "brasil": [
                _num("Selic", _ult(sg.get("432")), "{:.2f}%", var12(sg.get("432")), "BCB"),
                _num("IPCA em 12 meses", _ult(sg.get("13522")), "{:.2f}%", var12(sg.get("13522")), "IBGE"),
                _num("Dólar (PTAX)", _ult(sg.get("1")), "R$ {:.2f}", var12(sg.get("1"), pct=True), "BCB"),
                _num("Juro real NTN-B 10 anos", (fis_d.data.iloc[-1], float(fis_d.real10.dropna().iloc[-1])) if len(fis_d) and fis_d.real10.notna().any() else None, "{:.2f}%",
                     var12({"d": fis_d.data.tolist(), "v": fis_d.real10.astype(object).where(fis_d.real10.notna(), None).tolist()}) if len(fis_d) else "", "ANBIMA"),
                _num("Dívida bruta", _ult(sg.get("13762")), "{:.1f}% do PIB", var12(sg.get("13762")), "BCB"),
                {"rot": "Sinais de recessão", "val": "{} de {}".format(*sinais("brasil")), "data": "", "var": "termômetro da página Atividade", "fonte": ""} if term.get("brasil") else None,
            ],
            "eua": [
                _num("Fed Funds (teto da meta)", _ult(ex.get("DFEDTARU")), "{:.2f}%", var12(ex.get("DFEDTARU")), "Fed"),
                _num("Núcleo do PCE em 12 meses", _ult((macro.get("extras") or {}).get("us_PCEPILFE_12m")), "{:.2f}%", "", "BEA"),
                _num("Treasury 10 anos", _ult(ex.get("DGS10")), "{:.2f}%", var12(ex.get("DGS10")), "Tesouro dos EUA"),
                _num("Desemprego", _ult(ex.get("UNRATE")), "{:.1f}%", var12(ex.get("UNRATE")), "BLS"),
                _num("Dólar global (índice do Fed)", _ult(ex.get("DTWEXBGS")), "{:.1f}", var12(ex.get("DTWEXBGS"), pct=True), "Fed"),
                {"rot": "Sinais de recessão", "val": "{} de {}".format(*sinais("eua")), "data": "", "var": "termômetro da página Exterior", "fonte": ""} if term.get("eua") else None,
            ],
            "china": [
                _num("Juro básico (PBoC)", _ult(jb.get("CN")), "{:.2f}%", var12(jb.get("CN")), "BIS"),
                {"rot": f"PIB {ano} (FMI)", "val": _br(f"{fmi('CHN', 'NGDP_RPCH', ano):.1f}%"), "data": "", "var": "projeção do World Economic Outlook", "fonte": "FMI"} if fmi("CHN", "NGDP_RPCH", ano) is not None else None,
                {"rot": f"Inflação {ano} (FMI)", "val": _br(f"{fmi('CHN', 'PCPIEPCH', ano):.1f}%"), "data": "", "var": "fim do ano, projeção", "fonte": "FMI"} if fmi("CHN", "PCPIEPCH", ano) is not None else None,
                _num("Bolsa de Xangai", _ult(ativo("000001.SS")), "{:,.0f}", var12(ativo("000001.SS"), pct=True), "Yahoo"),
                _num("Minério de ferro", _ult(ex.get("PIORECRUSDM")), "US$ {:.0f}/t", var12(ex.get("PIORECRUSDM"), pct=True), "FMI via FRED"),
            ],
            "mundo": [
                _num("Juro do BCE (depósito)", _ult((gl.get("euro") or {}).get("dfr")), "{:.2f}%", var12((gl.get("euro") or {}).get("dfr")), "BCE"),
                _num("Inflação da Zona do Euro", _ult((gl.get("euro") or {}).get("hicp")), "{:.1f}%", "", "Eurostat"),
                # o preço é o do ETF; a variação usa a série com dividendos, a mesma dos gráficos e do índice 80/20
                _num("Bolsas globais (ETF ACWI, US$)", _ultimo_csv(RAIZ / "dados" / "macro" / "mercados_globais.csv", "ACWI"), "{:.2f}", var12(ativo("ACWI"), "em 12 meses, com dividendos", pct=True), "Yahoo"),
                # Brent do dia = futuro mais próximo da ICE (o mesmo que os gráficos de mercado mostram). O Brent à vista
                # (Dated Brent, EIA via FRED) sai uma vez por semana, com atraso, e em crise fica bem acima do futuro.
                _num("Petróleo Brent (futuro)", _ult(ativo("BZ=F")), "US$ {:.1f}", var12(ativo("BZ=F"), pct=True), "ICE via Yahoo"),
                _num("Brent à vista (semanal)", _ult(ex.get("DCOILBRENTEU")), "US$ {:.1f}", "Dated Brent, sai com atraso", "EIA via FRED"),
                _num("VIX", _ult(ex.get("VIXCLS")), "{:.1f}", "", "Cboe"),
                {"rot": f"PIB mundial {ano} (FMI)", "val": _br(f"{fmi('WEOWORLD', 'NGDP_RPCH', ano):.1f}%"), "data": "", "var": "projeção", "fonte": "FMI"} if fmi("WEOWORLD", "NGDP_RPCH", ano) is not None else None,
            ],
        }
        nums = {k: [x for x in v if x] for k, v in nums.items()}
        lt = DADOS / "cenario" / "leituras.csv"
        leit = []
        if lt.exists():
            l = pd.read_csv(lt, dtype=str).fillna("")
            l = l[l.data >= (pd.Timestamp.now() - pd.Timedelta(days=30)).strftime("%Y-%m-%d")].sort_values("data", ascending=False)
            l = l[~fora_do_tema(l.titulo)]
            leit = l[["data", "fonte", "foco", "titulo", "link"]].head(120).values.tolist()
        return {"resumo": resumo, "numeros": nums, "leituras": leit}
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"página Cenário: {e}")
        return {}


def posicionamento(macro: dict, fis: dict, i8020: dict) -> dict:
    """Teses com limites (config/posicionamento.json) com os valores automáticos de cada indicador."""
    try:
        cfg = json.loads((RAIZ / "config" / "posicionamento.json").read_text(encoding="utf-8"))
        auto = {}
        fd_ = _tabdf((fis or {}).get("diario", {}))
        def ultcol(df, c, col_data="data"):
            if c not in df or not df[c].notna().any():
                return None
            x = df.dropna(subset=[c])
            return x[col_data].iloc[-1], float(x[c].iloc[-1])
        pr = ultcol(_tabdf((fis or {}).get("premio_ntnb", {})), "premio_ntnb")
        if pr:
            auto["premio_fiscal_ntnb"] = pr
        for k, c in (("corr_di1_dolar", "corr_di1_dolar"), ("dolar_fundamentos", "cambio_residuo")):
            v = ultcol(fd_, c)
            if v:
                auto[k] = v
        if "premio_real" in fd_ and "premio_real_med5a" in fd_:
            x = fd_.dropna(subset=["premio_real", "premio_real_med5a"])
            if len(x):
                auto["premio_real_vs_media"] = (x.data.iloc[-1], float(x.premio_real.iloc[-1] - x.premio_real_med5a.iloc[-1]))
        fm = _tabdf((fis or {}).get("mensal", {}))
        if "dbgg" in fm:
            x = fm.dropna(subset=["dbgg"])
            if len(x) > 12:
                auto["divida_12m"] = (x.mes.iloc[-1], float(x.dbgg.iloc[-1] - x.dbgg.iloc[-13]))
        hg = (i8020 or {}).get("hedge") or {}
        if hg.get("d"):
            auto["custo_hedge"] = (hg["d"][-1], hg["custo"][-1])
        try:
            sys.path.insert(0, str(RAIZ / "scripts"))
            import indice_8020 as ix
            df = ix.calcular()
            ano = df.index[-1][:4]
            r = df[df.index > f"{int(ano) - 1}-12-31"].r_agg_hedge.dropna()
            cdi = ix.serie("cdi_diario")
            c = cdi[(cdi.index >= df.index[df.index <= f"{int(ano) - 1}-12-31"][-1]) & (cdi.index < df.index[-1])]
            auto["agg_hedge_vs_cdi_ano"] = (df.index[-1], float(((1 + r).prod() - 1) * 100 - ((1 + c / 100).prod() - 1) * 100))
        except Exception as e:  # noqa: BLE001
            FALHAS.append(f"posicionamento (AGG com hedge): {e}")
        for t in cfg.get("teses", []):
            for i in t.get("indicadores", []):
                if i.get("auto"):
                    v = auto.get(i["auto"])
                    i["valor"], i["data"] = (round(v[1], 4), v[0]) if v else (None, None)
                elif i.get("manual"):
                    i["valor"], i["data"], i["texto"] = i["manual"].get("valor"), cfg.get("atualizado_em"), i["manual"].get("texto")
        return cfg
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        FALHAS.append(f"página Posicionamento: {e}")
        return {}


def indice8020(macro: dict) -> dict:
    """Índice 80/20 (data/indice_8020_a.csv) para a página Exterior: série, estatísticas e retorno por ano contra o CDI."""
    import numpy as np
    import pandas as pd
    c = RAIZ / "data" / "indice_8020_a.csv"
    if not c.exists():
        return {}
    try:
        s = pd.read_csv(c, dtype={"data": str}).set_index("data").valor.astype(float).sort_index()
        cdi = (macro.get("global") or {}).get("cdi") or {}
        cd = pd.Series(cdi.get("v", []), index=cdi.get("d", []), dtype=float).sort_index()
        r = s.pct_change().dropna()
        anos = (pd.Timestamp(s.index[-1]) - pd.Timestamp(s.index[0])).days / 365.25
        cagr = (s.iloc[-1] / s.iloc[0]) ** (1 / anos) - 1
        dd = s / s.cummax() - 1
        st = {"retorno_aa": cagr * 100, "vol_aa": r.std() * np.sqrt(252) * 100, "max_dd": dd.min() * 100}
        fim_dd = dd.idxmin()
        fim = s.groupby(pd.to_datetime(s.index).year).last()
        cd = cd[cd.index <= s.index[-1]]  # CDI até a última data do índice
        fim_c = cd.groupby(pd.to_datetime(cd.index).year).last() if len(cd) else pd.Series(dtype=float)
        anos_l = []
        prev, prev_c = s.iloc[0], (cd[cd.index <= s.index[0]].iloc[-1] if len(cd[cd.index <= s.index[0]]) else None)
        for a, v in fim.items():
            vc = fim_c.get(a)
            anos_l.append([int(a), (v / prev - 1) * 100, (vc / prev_c - 1) * 100 if vc is not None and prev_c else None])
            prev, prev_c = v, vc
        dt = pd.to_datetime(pd.Series(s.index))
        manter = ((dt >= dt.max() - pd.DateOffset(years=3)) | (pd.Series(s.index) == pd.Series(s.index).groupby(dt.dt.to_period("W")).transform("max"))).values
        s2 = s[manter]
        st = {k: round(float(v), 4) for k, v in st.items()}
        st.update({"max_dd_de": s[:fim_dd].idxmax(), "max_dd_ate": fim_dd})
        out = {"d": list(s2.index), "v": [round(float(x), 4) for x in s2.values], "inicio": s.index[0], "stats": st,
               "anos": [[a, round(x, 4), (round(y, 4) if y is not None else None)] for a, x, y in anos_l]}
        out.update(hedge_b3(s, manter))
        out.update(variantes_8020(cd))
        return out
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"índice 80/20: {e}")
        return {}


def variantes_8020(cd) -> dict:
    """Prévia: três desenhos do 80/20 para discutir o hedge (A atual; B ações em R$ + RF global com hedge; C tudo com hedge)."""
    import pandas as pd
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import indice_8020 as ix
        v = ix.variantes()
        K = ("A", "B", "C", "A60", "B60", "C60", "A40", "B40", "C40")
        df = pd.DataFrame({k: v[k] for k in K}).dropna()
        anos = []
        fim = df.groupby(pd.to_datetime(df.index).year).last()
        cd = cd[cd.index <= df.index[-1]]  # CDI até a mesma data das versões, para a linha do ano corrente bater
        fim_c = cd.groupby(pd.to_datetime(cd.index).year).last() if len(cd) else pd.Series(dtype=float)
        prev = df.iloc[0]
        prev_c = cd[cd.index <= df.index[0]].iloc[-1] if len(cd[cd.index <= df.index[0]]) else None
        for a, row in fim.iterrows():
            vc = fim_c.get(a)
            anos.append([int(a)] + [round((row[k] / prev[k] - 1) * 100, 3) for k in K] + [round((vc / prev_c - 1) * 100, 3) if vc is not None and prev_c else None])
            prev, prev_c = row, vc
        dt = pd.to_datetime(pd.Series(df.index))
        manter = ((dt >= dt.max() - pd.DateOffset(years=3)) | (pd.Series(df.index) == pd.Series(df.index).groupby(dt.dt.to_period("W")).transform("max"))).values
        d2 = df[manter]
        return {"variantes": {"d": list(d2.index), **{k: [round(float(x), 4) for x in d2[k]] for k in K}, "anos": anos, "chaves": list(K)}}
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"variantes do 80/20: {e}")
        return {}


def hedge_b3(s, manter) -> dict:
    """Variante do 80/20 com o custo de mercado do hedge (cupom cambial e pré da B3, 30 dias) e o custo do hedge ao longo do tempo."""
    import pandas as pd
    try:
        sys.path.insert(0, str(RAIZ / "scripts"))
        import indice_8020 as ix
        if not (RAIZ / "data" / "cupom_limpo_30d.csv").exists():
            return {}
        b = ix.calcular(hedge="b3").indice
        b = b * float(s[b.index[0]]) / float(b.iloc[0])  # começa no mesmo nível da versão A
        b = b[b.index.isin(s.index[manter])]
        cup, pre, sofr, cdi = (ix.serie(n) for n in ("cupom_limpo_30d", "pre_30d", "sofr", "cdi_diario"))
        df = pd.DataFrame({"cupom": cup, "pre": pre}).join(sofr.rename("sofr"), how="left").join(cdi.rename("cdi"), how="left").ffill().dropna()
        cdi_aa = ((1 + df.cdi / 100) ** 252 - 1) * 100
        df = df.assign(custo=df.cupom - df.sofr, carrego_b3=df.pre - df.cupom, carrego_livro=cdi_aa - df.sofr)
        dt = pd.to_datetime(pd.Series(df.index))
        m = ((dt >= dt.max() - pd.DateOffset(years=3)) | (pd.Series(df.index) == pd.Series(df.index).groupby(dt.dt.to_period("W")).transform("max"))).values
        df = df[m]
        r = lambda x: [round(float(v), 3) for v in x]  # noqa: E731
        return {"b3": {"d": list(b.index), "v": r(b.values)},
                "hedge": {"d": list(df.index), "cupom": r(df.cupom), "sofr": r(df.sofr), "custo": r(df.custo),
                          "carrego_b3": r(df.carrego_b3), "carrego_livro": r(df.carrego_livro)}}
    except Exception as e:  # noqa: BLE001
        FALHAS.append(f"índice 80/20 com hedge B3: {e}")
        return {}


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 60)
    if FALHAS:
        print("Falhas:", "; ".join(FALHAS))
        sys.exit(1)
