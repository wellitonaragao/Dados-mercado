"""Os blocos de dados das páginas: cada função chama a conta de uma aba e devolve o que o navegador vai ler.

Todas têm @bloco (comum.py): se uma conta falhar, só aquele bloco sai vazio, com aviso, e o resto do site é publicado.
Para acrescentar um bloco: a conta em scripts/contas/, uma função aqui e uma linha em gerar_painel.py, na página em que ele aparece.
"""
from __future__ import annotations

import json
from functools import cache
from pathlib import Path

import pandas as pd

import macro_painel
from comum import DADOS, FALHAS_DA_PAGINA, RAIZ, SITE, bloco


def gravar_json(arquivo: Path, conteudo) -> None:
    """JSON sem espaços, para o arquivo que a página busca sob demanda."""
    arquivo.parent.mkdir(exist_ok=True)
    arquivo.write_text(json.dumps(conteudo, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


@bloco("aba Macro")
def macro_brasil() -> dict:
    """A aba Macro não pode derrubar as outras: se o bloco falhar, a página sai sem ela e a execução fica marcada como erro."""
    return macro_painel.montar()


@bloco("probabilidades de juros")
def probabilidades_de_juros(macro: dict) -> dict:
    """Probabilidades das próximas decisões do Fed (futuros de Fed Funds) e do Copom (opções da B3)."""
    import juros_prob
    e = pd.read_csv(DADOS / "macro" / "externo_fred.csv", dtype={"data": str})
    return juros_prob.montar(macro, e)


@bloco("página Política")
def politica() -> dict:
    import politica_painel
    return politica_painel.montar()


@bloco("página Índices globais")
def indices_globais_pagina() -> dict:
    import indices_globais
    return indices_globais.montar(SITE / "mercados")


@bloco("agregados monetários")
def agregados() -> dict:
    import bolsa_painel
    return bolsa_painel.agregados()


@bloco("calendário econômico")
def calendario() -> dict:
    """Calendário econômico com consenso e índices de surpresa (scripts/contas/calendario_painel.py)."""
    import calendario_painel
    return calendario_painel.montar()


@bloco("política monetária")
def politica_monetaria_aba() -> dict:
    """Aba Política monetária da página Brasil (scripts/contas/politica_monetaria.py, etapa 04)."""
    import politica_monetaria
    return politica_monetaria.montar(rfdados=renda_fixa_aba())


@bloco("política fiscal")
def politica_fiscal_aba() -> dict:
    """Aba Dívida, leilões e expectativas da página Fiscal (scripts/contas/politica_fiscal.py, etapa 05)."""
    import politica_fiscal
    return politica_fiscal.montar()


@bloco("economia real")
def economia_real_aba() -> dict:
    """Aba Economia real da página Atividade (scripts/contas/economia_painel.py, etapa 06)."""
    import economia_painel
    return economia_painel.montar()


@bloco("global macro")
def global_macro_aba() -> dict:
    """Aba Global Macro da página Exterior (scripts/contas/global_painel.py, etapa 07)."""
    import global_painel
    return global_painel.montar()


@bloco("liquidez global")
def liquidez_aba() -> dict:
    """Aba Liquidez global da página Exterior (scripts/contas/liquidez_painel.py, etapa 08)."""
    import liquidez_painel
    return liquidez_painel.montar()


@bloco("crédito privado")
def credito_privado_aba() -> dict:
    """Aba Crédito privado da página Juros (scripts/contas/credito_privado_painel.py, etapa 09)."""
    import credito_privado_painel
    return credito_privado_painel.montar()


@bloco("indicadores próprios")
def indicadores_proprios_aba(macro: dict) -> dict:
    """Aba Indicadores próprios da página Brasil (scripts/contas/indicadores_proprios.py, etapa 10); grava os valores publicados
    em dados/indicadores/publicados.csv quando mudam."""
    import indicadores_proprios
    r = indicadores_proprios.montar(cf_site=macro.get("condicoes_br"), gravar=True)
    FALHAS_DA_PAGINA.extend(f"indicadores próprios – {f}" for f in indicadores_proprios.FALHAS)
    return r


@bloco("quant lab")
def quant_lab(ip: dict) -> dict:
    """Quant Lab da página Dados (etapa 11): grava a base de séries em docs/quantlab.json, lida sob demanda pelo navegador,
    e devolve a configuração (ferramentas, tutoriais, estudos, episódios)."""
    import quantlab
    r = quantlab.montar(ip=ip or None, destino=SITE / "quantlab.json")
    FALHAS_DA_PAGINA.extend(f"quant lab – {f}" for f in r["resumo"]["falhas"])
    return {**quantlab.cfg(), "resumo": r["resumo"]}


@bloco("academia")
def academia_conteudo() -> dict:
    """Conteúdo da Macro Academy (etapa 14), lido de config/academia/. Se faltar ou tiver erro, a página abre com aviso."""
    import academia
    ac = academia.carregar()
    pr = academia.validar(ac)
    if pr:
        FALHAS_DA_PAGINA.append(f"academia: {len(pr)} problemas de estrutura (ex.: {pr[0]})")
    gravar_json(SITE / "academia_completo.json", academia.completo_site(ac))  # aulas completas, lidas sob demanda
    return academia.para_site(ac)


@bloco("research")
def briefing(pm: dict, ip: dict, visao: dict) -> dict:
    """Research (etapa 12): briefing diário por regras, monitor dos bancos centrais e consultas prontas."""
    import research
    return research.montar(ip=ip, pm=pm, visao=visao)


@bloco("trajetória da Selic")
def trajetoria_selic() -> dict:
    """Trajetória da Selic para o painel que se desenha na rolagem (página Resumo)."""
    import mundo_painel
    return mundo_painel.selic_trajetoria()


@bloco("comparação entre países")
def comparacao_paises() -> dict:
    """Comparação entre países (inflação, atividade, juro real, dívida), PIB por componente e curva dos Treasuries."""
    import mundo_painel
    return mundo_painel.montar()


@bloco("histórico das probabilidades")
def probabilidades_dos_cenarios() -> dict:
    """Histórico das probabilidades dos cenários (dados/cenario/probabilidades.csv + config do dia)."""
    import cenario_prob
    return cenario_prob.para_pagina()


@bloco("retorno esperado")
def retorno_por_classe() -> dict:
    """Retorno esperado por classe nos próximos 5 anos (scripts/contas/retorno_esperado.py)."""
    import retorno_esperado
    return retorno_esperado.montar()


@bloco("análise do cenário")
def analise_do_cenario(jp: dict) -> dict:
    """Análise do cenário e ideias de investimento (config/analise.json) com os números do dia."""
    import analise_numeros
    return analise_numeros.montar(jp)


@bloco("sugestão de alocação")
def alocacao(jp: dict, re: dict) -> dict:
    """Sugestão de alocação por classe (scripts/contas/alocacao_sugerida.py, limites em config/alocacao.json)."""
    import alocacao_sugerida
    import analise_numeros
    an = json.loads((RAIZ / "config" / "analise.json").read_text(encoding="utf-8"))
    nums = analise_numeros.calcular(jp)
    # o "porquê" de cada classe vem das ideias da análise: os números entre chaves são preenchidos como no resto da página
    an = analise_numeros.preencher({k: v for k, v in an.items() if not k.startswith("_")}, nums)
    return alocacao_sugerida.montar(nums, an, re or None)


@bloco("análise da política")
def analise_da_politica(jp: dict) -> dict:
    """Resumos por esfera e opinião sobre os projetos (config/analise_politica.json) com os números do dia."""
    import analise_numeros
    return analise_numeros.montar_politica(jp)


@bloco("página Fiscal")
def fiscal_pagina(macro: dict) -> dict:
    """A página Fiscal também não derruba as outras."""
    import fiscal_painel
    return fiscal_painel.montar(macro)


@bloco("catálogo das séries", vazio=lambda: {"series": []}, so_avisa=True)
def catalogo_dos_dados() -> dict:
    """Catálogo das séries com a situação de cada arquivo (página Dados)."""
    import catalogo_series
    return {"series": catalogo_series.situacao()}


@cache
@bloco("curva e ferramentas de renda fixa")
def renda_fixa_aba() -> dict:
    """Curva e ferramentas de renda fixa da página Juros (scripts/contas/renda_fixa.py). Calculada uma vez só: a aba Política monetária
    reaproveita a Selic implícita e a inflação implícita."""
    import renda_fixa
    return renda_fixa.montar()


@bloco("análises macro")
def analises() -> dict:
    """Análises macro (scripts/contas/analises_macro.py): cada uma é independente; a que falhar some sozinha."""
    import analises_macro
    r = analises_macro.montar()
    FALHAS_DA_PAGINA.extend(f"análises macro – {f}" for f in analises_macro.FALHAS)
    return r


@bloco("relações entre os dados")
def relacoes_entre_dados() -> dict:
    """Relações entre os dados (scripts/contas/relacoes.py), já separadas pela página em que cada uma aparece."""
    import relacoes
    r = relacoes.montar()
    FALHAS_DA_PAGINA.extend(f"relações entre os dados – {f}" for f in relacoes.FALHAS)
    return relacoes.por_pagina(r)


@bloco("página Bolsa")
def bolsa() -> dict:
    """Página Bolsa: Ibovespa, preço e lucro, fluxo e as listas de ativos."""
    import bolsa_painel
    return bolsa_painel.montar()


@bloco("aba Gráficos")
def graficos() -> dict:
    """Aba Gráficos: a tabela vai na página e o histórico de cada ativo em docs/mercados/, buscado só ao abrir o gráfico."""
    import graficos_mercado
    return graficos_mercado.montar(SITE / "mercados")


@bloco("Mercado ao vivo")
def acoes_ao_vivo() -> list:
    """Lista de ações da página Ao vivo."""
    import bolsa_painel
    return bolsa_painel.carteira_viva()


@bloco("Mercado ao vivo, histórico dos contratos")
def historico_dos_futuros() -> None:
    """Grava em docs/mercados/ o histórico de DI, DAP e dólar futuro, para os prazos acima de 1 dia da página Ao vivo."""
    import bolsa_painel
    bolsa_painel.historico_futuros(SITE / "mercados")


@bloco("visão geral do mercado")
def visao_geral_do_mercado(macro: dict, cal: dict, agenda: list) -> dict:
    """Números do dia, mapa de calor e "O que mudou?" da página principal (scripts/contas/visao_geral.py). O histórico de cada número vai
    para docs/numeros_historico.json, que a página busca só quando o painel abre."""
    import visao_geral
    vg = visao_geral.montar(macro, cal, agenda)
    gravar_json(SITE / "numeros_historico.json", vg.pop("historico", None) or {})
    return vg


@bloco("setas dos Números do dia")
def outros_vencimentos() -> None:
    """Grava docs/numeros_vertices.json: os outros vencimentos de cada número (setas do painel)."""
    import numeros_vertices
    gravar_json(SITE / "numeros_vertices.json", numeros_vertices.montar())


@bloco("catálogo educacional", vazio=lambda modelo, aulas: {"fichas": [], "glossario": {}, "cobertura": None}, so_avisa=True)
def catalogo_educacional(modelo: str, aulas: dict) -> dict:
    """Fichas dos indicadores e glossário, com as aulas da Academia que explicam cada termo."""
    import academia
    import catalogo
    cat = catalogo.carregar(modelo)
    cat["academia"] = academia.aulas_por_termo(aulas, cat.get("glossario", {}))
    return cat
