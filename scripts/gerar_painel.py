"""Gera o site inteiro em docs/, a partir dos arquivos de dados.

Este arquivo só diz o que cada página leva. O caminho é sempre o mesmo:
    contas (scripts/contas/) → blocos (scripts/pagina/blocos.py) → páginas (aqui) → arquivos (scripts/pagina/gravacao.py)

Uso:  python scripts/gerar_painel.py [N_PREGOES_INTRADIA]   (padrão: 60)
"""
from __future__ import annotations

import caminhos  # noqa: F401  (acha os programas das outras pastas)

import re
import sys
from datetime import datetime, timedelta, timezone

import pandas as pd

import blocos as b
import gravacao
import indice_busca
import macro_painel
import modelo_tela
from calendario_semana import agenda_proxima, oficiais_na_semana
from comum import DADOS, FALHAS_DA_PAGINA, avisar
from indice_8020_painel import indice8020
from noticias import noticias
from politica_recente import politica_recente
from posicionamento_painel import posicionamento
from pregao_b3 import ajustes_recentes
from resumo_painel import cenario
from tabelas_juros import COLS_IDA, carteiras_ima, futuro, ida_menos_cdi, ima_compacto, ntnb, tabela

VAZIO = {"colunas": [], "linhas": [], "grade": []}
# partes do bloco macro que só a página Brasil usa
SO_BRASIL = ("selic_anos", "copom_prob", "selic_caminho", "focus_mensal", "implicita_quadro", "surpresas", "focus_reunioes", "taylor",
             "projecoes_anbima", "juro_real", "implicita_di", "curva_di", "condicoes_br", "infl_anos", "infl_12m", "copom")
# indicadores da faixa de números que aparece em todas as páginas (pedido de 15/12/2026)
FAIXA = ("ibov", "ptax", "di2", "di5", "di10", "real10", "selic", "cdi", "ipca12", "be5", "focus_ipca_prox", "sp500", "vix", "fed_funds", "ust10",
         "dolar_global", "brent", "minerio", "ouro", "hy")


def tabelas_de_juros(n: int) -> dict:
    """Tabelas da página Juros, direto dos arquivos da B3 e da ANBIMA. n: pregões com a grade de 5 em 5 minutos."""
    A = DADOS / "anbima"
    return {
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
    }


def sem(macro: dict, *chaves: str) -> dict:
    """O bloco macro sem as partes que a página não usa."""
    return {k: v for k, v in macro.items() if k not in chaves}


def so_o_que_a_tela_mostra(macro: dict, tela: str) -> dict:
    """O bloco macro com apenas as séries que o código da tela cita pelo nome: as outras seguem nos arquivos e nas contas, sem pesar na página."""
    citadas = set(re.findall(r"\w+", tela))
    return {k: {s: x for s, x in v.items() if s in citadas} if k in ("sgs", "externo", "extras") else v for k, v in macro.items()}


def ultimo_dia(linhas: list) -> list:
    """Só as linhas da data mais recente (a primeira coluna é a data)."""
    return [x for x in linhas if x[0] == linhas[-1][0]]


def ultimos_400_dias(quadro: dict) -> dict:
    lim = (pd.Timestamp.today() - pd.Timedelta(days=400)).strftime("%Y-%m-%d")
    return {"colunas": quadro["colunas"], "linhas": [r for r in quadro["linhas"] if str(r[0]) >= lim]}


def montar_paginas(juros: dict) -> dict[str, dict]:
    """{página: {bloco: dados}}. Cada página leva só o que mostra, para abrir rápido."""
    # contas que mais de uma página usa
    macro = b.macro_brasil()
    fis = b.fiscal_pagina(macro)
    i8020 = indice8020(macro)
    cal = b.calendario()
    cal["semana"] = semana = oficiais_na_semana(macro, cal.get("semana", []))
    agenda = agenda_proxima(macro)
    jp = b.probabilidades_de_juros(macro)
    retorno = b.retorno_por_classe()
    mundo = b.comparacao_paises()
    visao = b.visao_geral_do_mercado(macro, cal, agenda)
    analise = b.analise_do_cenario(jp)
    an_pol = b.analise_da_politica(jp)
    pol = b.politica()
    recente = politica_recente(pol, an_pol)
    pm = b.politica_monetaria_aba()
    ip = b.indicadores_proprios_aba(macro)
    rel = b.relacoes_entre_dados()
    rs = b.briefing(pm, ip, visao or None)
    bc = rs.get("bc") or {}
    paginas = {}

    paginas["index"] = {  # Resumo
        "macro": {"copom_prob": ultimos_400_dias(macro.get("copom_prob") or VAZIO)},
        "cenario": cenario(macro, fis),
        "calendario": {"semana": semana, "fonte": cal.get("fonte", ""), "agenda": agenda},
        "visao": visao,
        "juros_prob": {"fed": ultimo_dia(jp.get("fed", [])), "copom": ultimo_dia(jp.get("copom", []))},
        "selic_traj": b.trajetoria_selic(),
        "noticias": noticias(),
        "pol_recente": recente,
        "pos_recente": {"texto_em": analise.get("atualizado_em"), "sintese": analise.get("sintese")},
    }
    paginas["juros"] = {**juros, "macro": {}, "ida_cdi": ida_menos_cdi(), "rf": b.renda_fixa_aba(), "cp": b.credito_privado_aba()}
    paginas["posicionamento"] = {
        "macro": {},
        "posicionamento": posicionamento(macro, fis, i8020),
        "analise": analise,
        "prob_hist": b.probabilidades_dos_cenarios(),
        "retorno_esperado": retorno,
        "alocacao": b.alocacao(jp, retorno),
    }
    paginas["brasil"] = {
        "macro": sem(macro, "global"),
        "calendario": {"semana": [r for r in semana if r[1] == "Brasil"], "fonte": cal.get("fonte", "")},
        "agregados": b.agregados(),
        "pm": pm,
        "ip": ip,
        "rs": {"bc": {"copom": bc.get("copom") or {}}},
    }
    paginas["atividade"] = {
        "macro": {**sem(macro, "global", *SO_BRASIL), "mundo": {"pib_br": mundo.get("pib_br", []), "reservas": mundo.get("reservas", [])}},
        "er": b.economia_real_aba(),
    }
    paginas["exterior"] = {
        "macro": {**sem(macro, *[k for k in SO_BRASIL if k != "curva_di"]), "indice8020": i8020, "mundo": sem(mundo, "pib_br", "reservas")},
        "calendario": {k: cal.get(k) for k in ("indices", "ultimas", "cli", "fonte")},
        "juros_prob": {"fed": jp.get("fed", [])},
        "gm": b.global_macro_aba(),
        "lq": b.liquidez_aba(),
        "rs": {"bc": sem(bc, "copom")},  # comunicação do Fed
    }
    paginas["fiscal"] = {"macro": {}, "fiscal": fis, "pf": b.politica_fiscal_aba()}
    paginas["bolsa"] = {"macro": {}, "bolsa": {**b.bolsa(), "graficos": b.graficos()}, "ig": b.indices_globais_pagina()}
    paginas["aovivo"] = {"macro": {}, "vivo": {"acoes": b.acoes_ao_vivo()}}
    paginas["politica"] = {"macro": {}, "politica": {**pol, "analise": an_pol}, "pol_recente": recente}
    paginas["dados"] = {"macro": {}, "dados": b.catalogo_dos_dados()}
    brf = rs.get("briefing") or {}
    paginas["academia"] = {
        "macro": {},
        "ac": b.academia_conteudo(),
        "ql": b.quant_lab(ip),
        "rs": {"briefing": {k: brf.get(k) for k in ("data", "gerado", "fuso", "rotulos", "entenda", "conceito", "destaque_indicador")} if brf else None,
               "assistente": rs.get("assistente") or {}},
    }

    an = b.analises()
    for nome in ("brasil", "juros", "atividade", "fiscal", "exterior", "posicionamento"):
        paginas[nome]["analises"] = {nome: an.get(nome, {})}
    for nome in ("brasil", "atividade", "exterior", "bolsa", "posicionamento"):
        paginas[nome]["relacoes"] = rel.get(nome, {})
    # faixa de números e pregão, em todas as páginas; vai o indicador inteiro porque clicar nele abre o gráfico (pedido de 21/12/2026)
    faixa, pregao = [i for i in visao.get("indicadores", []) if i.get("id") in FAIXA], ajustes_recentes()
    for conteudo in paginas.values():
        conteudo["ticker"], conteudo["pregao"] = faixa, pregao
    return paginas


def main(n: int) -> None:
    """Gera o site: calcula, monta as páginas e grava. n: pregões com a grade de 5 em 5 minutos."""
    gerado = datetime.now(timezone(timedelta(hours=-3))).strftime("%d/%m/%Y %H:%M")
    modelo = gravacao.com_analises(modelo_tela.montar())
    juros = tabelas_de_juros(n)
    paginas = montar_paginas(juros)
    for nome in ("brasil", "atividade", "exterior"):
        paginas[nome]["macro"] = so_o_que_a_tela_mostra(paginas[nome]["macro"], modelo)
    b.historico_dos_futuros()
    b.outros_vencimentos()
    gravacao.gravar(modelo, b.catalogo_educacional(modelo, paginas["academia"]["ac"]), paginas, {"gerado": gerado, **{k: VAZIO for k in juros}})
    try:  # índice da busca nas outras páginas; se falhar, a busca segue só na página aberta
        indice_busca.main()
    except Exception as e:  # noqa: BLE001
        avisar("índice da busca", e)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 60)
    if FALHAS_DA_PAGINA:
        print("Falhas:", "; ".join(FALHAS_DA_PAGINA))
        sys.exit(1)
