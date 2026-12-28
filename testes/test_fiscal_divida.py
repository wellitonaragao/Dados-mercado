"""Etapa 05: coletor da dívida e das expectativas fiscais (scripts/fiscal_divida.py) e cálculos (scripts/politica_fiscal.py).

Os parsers são testados com planilhas sintéticas no formato das oficiais; os testes de integração só rodam quando os
arquivos coletados existem em dados/fiscal/.
"""
import json
import sys
from datetime import date, datetime

import numpy as np
import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import fiscal_divida as fd  # noqa: E402
import politica_fiscal as pf  # noqa: E402

FIS = RAIZ / "dados" / "fiscal"
CFG = json.loads((RAIZ / "config" / "politica_fiscal.json").read_text(encoding="utf-8"))


# ---------------------------------------------------------------- dinâmica da dívida
def test_primario_estabilizador_mantem_divida():
    for d, i, g, pi in [(80, 12, 2, 4), (60, 6, 3, 3), (95, 14, -1, 5), (70, 3, 2, 4)]:
        p = pf.primario_estabilizador(d, i, g, pi)
        assert pf.proxima_divida(d, i, g, pi, p) == pytest.approx(d, abs=1e-9)


def test_exemplo_da_pagina_educacional():
    # números usados nos textos de config/politica_fiscal.json (tópico "dinamica")
    assert pf.fator_crescimento(2, 4) == pytest.approx(1.0608)
    assert pf.proxima_divida(80, 12, 2, 4, 0) == pytest.approx(84.465, abs=1e-3)
    assert pf.primario_estabilizador(80, 12, 2, 4) == pytest.approx(4.4646, abs=1e-3)
    dec = pf.decompor(80, 12, 2, 4, 1)
    assert dec["juros"] == pytest.approx(9.05, abs=0.01)
    assert dec["inflacao"] == pytest.approx(-3.08, abs=0.01)
    assert dec["crescimento"] == pytest.approx(-1.51, abs=0.01)
    # cada ponto de custo a mais pede cerca de 0,75 p.p. de primário a mais (tópico "estoque_custo")
    assert pf.primario_estabilizador(80, 12, 2, 4) - pf.primario_estabilizador(80, 11, 2, 4) == pytest.approx(0.754, abs=1e-3)


def test_decomposicao_soma_a_variacao():
    for args in [(80, 12, 2, 4, 1, 0), (90, 10, -1, 6, -0.5, 0.3), (55, 4, 3, 2, 2, -0.2)]:
        d, i, g, pi, p, sfa = args
        dec = pf.decompor(*args)
        partes = dec["juros"] + dec["inflacao"] + dec["crescimento"] + dec["primario"] + dec["ajuste"]
        assert partes == pytest.approx(dec["total"])
        assert dec["total"] == pytest.approx(pf.proxima_divida(d, i, g, pi, p, sfa) - d)


def test_equivalencia_com_juro_real():
    # (1 + i)/[(1 + g)(1 + π)] = (1 + r)/(1 + g), com 1 + r = (1 + i)/(1 + π): a conta nominal repete a do simulador antigo
    d, i, g, pi, p = 80, 12, 2, 4, 0.5
    r = ((1 + i / 100) / (1 + pi / 100) - 1) * 100
    assert pf.proxima_divida(d, i, g, pi, p) == pytest.approx(d * (1 + r / 100) / (1 + g / 100) - p)


def test_trajetoria_aceita_listas_e_repete_o_ultimo():
    t = pf.trajetoria(80, 3, 12, 2, 4, [0.5, 1.0])
    assert len(t) == 4 and t[0] == 80
    assert t[3] == pytest.approx(pf.proxima_divida(t[2], 12, 2, 4, 1.0))
    est = pf.trajetoria(80, 10, 12, 2, 4, pf.primario_estabilizador(80, 12, 2, 4))
    assert max(est) - min(est) < 1e-9


# ---------------------------------------------------------------- parsers (planilhas sintéticas)
def test_rotulos_e_meses():
    assert fd._rotulo("Previdência 3") == "Previdência"
    assert fd._rotulo("  LTN   /  NTN-F ") == "LTN / NTN-F"
    assert fd.mes_rotulo("Out/26") == "2026-10-01"
    assert fd.mes_rotulo("dez/2015") == "2015-12-01"
    assert fd.mes_rotulo(datetime(2027, 3, 15)) == "2027-03-01"
    assert fd.mes_rotulo("Total") is None and fd.mes_rotulo(3.5) is None


def test_cronograma_ignora_titulo_com_vencimentos():
    # o título do anexo 3.4 também contém a palavra "vencimentos"; o cabeçalho é a linha que traz as colunas por título
    n = np.nan
    df = pd.DataFrame([
        [n, n, n, n, n, n, n, n],
        ["ANEXO 3.4 - CRONOGRAMA DE VENCIMENTOS DA DPMFi", n, n, n, n, n, n, n],
        [n, n, n, n, n, n, n, "Fechamento de 31/10/2026"],
        ["Data de Vencimento", "LTN / NTN-F", "LFT", "NTN-B", "NTN-C", "Demais", "TOTAL", "PART %"],
        [datetime(2026, 11, 1), 0, 0, 100.0, 0, 5.0, 105.0, 0.01],
        [datetime(2027, 1, 1), 300.0, 0, 0, 2.0, 1.0, 303.0, 0.03],
    ], dtype=object)
    c = fd.cronograma(df)
    assert list(c.columns) == ["data_base", "vencimento", "ltn_ntnf", "lft", "ntnb", "ntnc", "demais", "total"]
    assert c.data_base.iat[0] == "2026-10-31" and len(c) == 2
    assert c.ltn_ntnf.iat[1] == 300.0 and c.total.iat[0] == 105.0


def test_tabela_pares_le_valor_e_participacao():
    n = np.nan
    df = pd.DataFrame([
        ["ANEXO 2.4", n, n, n, n, n, n],
        ["Mês", "Prefixado", n, "Taxa Flutuante 1", n, "Total", n],
        ["Set/26", 100.0, 0.4, 150.0, 0.6, 250.0, 1.0],
        ["Out/26", 110.0, 0.42, 152.0, 0.58, 262.0, 1.0],
    ], dtype=object)
    t = fd.tabela_pares(df, "2.4", "R$ bilhões")
    assert set(t.serie) == {"Prefixado", "Prefixado (%)", "Taxa Flutuante", "Taxa Flutuante (%)"}  # Total fica de fora
    v = t[(t.serie == "Taxa Flutuante (%)") & (t.data == "2026-10-01")].valor.iat[0]
    assert v == pytest.approx(58.0)


def test_tabela_linhas_usa_cme_no_43():
    n = np.nan
    df = pd.DataFrame([
        ["ANEXO 4.3", n, n, n, n, n, n],
        [n, n, n, n, n, n, n],
        [n, "Set/26", n, n, "Out/26", n, n],
        [n, "Taxa média", "Var. indexador", "CME", "Taxa média", "Var. indexador", "CME"],
        ["DPMFi", 13.0, 4.0, 13.5, 13.2, 4.1, 13.9],
    ], dtype=object)
    t = fd.tabela_linhas(df, "4.3", ["DPMFi"], "% a.a.")
    assert dict(zip(t.data, t.valor)) == {"2026-09-01": 13.5, "2026-10-01": 13.9}


# ---------------------------------------------------------------- configuração e textos
def test_config_tem_dez_topicos_com_exemplo():
    ent = CFG["entenda"]
    assert len(ent) == 10 and len({t["id"] for t in ent}) == 10
    for t in ent:
        assert len(t["texto"]) > 80 and len(t["exemplo"]) > 40, t["id"]


def test_sem_limite_universal_de_divida():
    # Etapa 05: não apresentar um nível de dívida/PIB como limite universal de sustentabilidade
    assert "Não existe um nível" in CFG["notas"]["limite"]
    texto = json.dumps(CFG, ensure_ascii=False).lower()
    for proibido in ("limite de sustentabilidade é", "dívida insustentável acima de", "teto seguro"):
        assert proibido not in texto


def test_fontes_tem_status_e_motivo():
    for f in CFG["fontes"]:
        assert f["url"].startswith("https://") and f["status"], f["nome"]
        if f["status"].startswith("avaliada"):
            assert len(f.get("motivo", "")) > 30, f["nome"]


def test_cenarios_sao_hipoteses():
    c = CFG["cenarios"]
    assert "hipótese" in c["otimista"]["nome"].lower() and "hipótese" in c["adverso"]["nome"].lower()
    assert c["otimista"]["custo_pp"] < 0 < c["adverso"]["custo_pp"]


# ---------------------------------------------------------------- integração com os arquivos coletados
precisa = pytest.mark.skipif(not (FIS / "rmd_divida.csv").exists(), reason="arquivos da etapa 05 ainda não coletados")


@precisa
def test_montar_tem_todos_os_blocos():
    m = pf.montar()
    for k in ("medidas", "gestao", "leiloes", "expectativas", "renuncias", "sim", "cfg"):
        assert m.get(k), k
    for k in ("custo", "prazo", "vencer12", "composicao", "detentores", "reserva", "cronograma", "emissoes"):
        assert m["gestao"].get(k), k


@precisa
def test_valores_plausiveis():
    r = pf.rmd()
    custo = pf.rmd_largo(r, "4.2", ["DPMFi"]).DPMFi.dropna()
    assert custo.between(3, 30).all()
    prazo = pf.rmd_largo(r, "3.7", ["DPF"]).DPF.dropna()
    assert prazo.between(1, 10).all()
    comp = pf.rmd_largo(r, "2.4")
    pct = comp[[c for c in comp.columns if c.endswith("(%)")]].dropna(how="all")
    assert (pct.sum(axis=1) - 100).abs().max() < 1.0  # participações somam 100%
    m = pf.montar()
    v12 = [x[1] for x in m["gestao"]["vencer12"]["linhas"]]
    assert all(5 < x < 60 for x in v12)
    assert 0 < m["sim"]["pct_flutuante"] < 100


@precisa
def test_colocacao_e_diferenca_dos_leiloes():
    rec = pf.montar()["leiloes"]["recentes"]
    ix = {c: i for i, c in enumerate(rec["colunas"])}
    for lin in rec["linhas"]:
        if lin[ix["titulo"]] == "LFT":
            assert lin[ix["dif_bps"]] is None  # LFT não se compara em bps
        if lin[ix["oferta"]] and lin[ix["aceita"]] is not None:
            assert lin[ix["colocacao"]] == pytest.approx(lin[ix["aceita"]] / lin[ix["oferta"]] * 100, abs=0.01)


def test_cada_volta_do_leilao_sobre_a_propria_oferta(tmp_path, monkeypatch):
    """NTN-F 2033 de 17/12/2026: vendeu 60% na 1.ª volta e quase tudo na 2.ª; juntar as duas daria 85% e esconderia a demanda fraca."""
    (tmp_path / "macro").mkdir()
    (tmp_path / "macro/leiloes_tesouro.csv").write_text(
        "data,titulo,tipo,volta,liquidacao,vencimento,oferta,taxa_media,taxa_corte,quantidade_aceita,financeiro\n"
        "2026-12-17,NTN-F,Venda,1.ª volta,2026-12-18,2033-01-01,500000,14.233,14.234,300000,266000000\n"
        "2026-12-17,NTN-F,Venda,2.ª volta,2026-12-21,2033-01-01,125000,14.233,14.233,124990,111000000\n", encoding="utf-8")
    monkeypatch.setattr(pf, "DADOS", tmp_path)
    r = pf.leiloes()
    x = dict(zip(r["recentes"]["colunas"], r["recentes"]["linhas"][0]))
    assert x["colocacao"] == pytest.approx(60) and x["colocacao2"] == pytest.approx(99.99, abs=0.01) and x["financeiro"] == pytest.approx(377)
    assert dict(zip(r["mensal"]["colunas"], r["mensal"]["linhas"][0]))["colocacao_NTN-F"] == pytest.approx(60)


@precisa
def test_expectativas_trazem_abrangencia():
    ex = pf.montar()["expectativas"]
    assert ex["colunas"][:3] == ["Variável", "Fonte", "Abrangência"]
    assert all(l[2] for l in ex["linhas"])
    fontes = {l[1].split(" ")[0] for l in ex["linhas"]}
    assert {"Focus", "Prisma", "IFI", "FMI", "Meta"} <= fontes


def test_prisma_usa_o_mes_da_aba():
    # a célula "Mês de envio" da aba Ago2024 repete julho; o nome da aba decide
    n = np.nan
    df = pd.DataFrame([
        ["Mês de envio:", "Jul/2024", n],
        ["Previsões Anuais", n, n],
        ["Variável", "Estatística", 2024],
        ["Resultado Primário do Governo Central", "Mediana", -30000.0],
    ], dtype=object)
    assert fd.ler_prisma_aba(df, "Ago2024").envio.unique().tolist() == ["2024-08-01"]
    assert fd.ler_prisma_aba(df).envio.unique().tolist() == ["2024-07-01"]


# ---------------------------------------------------------------- projeções da IFI no RAF
RAF_MP = """Dívida Bruta do Governo Geral (% do PIB)  82,5 82,8 ▲ 86,4 86,2 ▼
MÉDIO PRAZO
  Projeções
2025 2026 2027 2028 2029
PIB – crescimento real (% a.a.) 2,51 1,71 0,87 1,67 2,29
PIB – nominal (R$ bilhões) 12.818 13.706 14.621 15.566 16.596
IPCA – acum. (% no ano) 4,26 5,17 5,14 3,92 3,46
Taxa de câmbio – fim de período
(R$/US$) 5,50 5,65 5,71 5,76 5,86
Ocupação – crescimento (%) 1,79 1,00 0,35 0,54 0,78
Massa salarial – crescimento (%) 6,07 4,43 2,61 1,67 2,29
Selic – fim de período (% a.a.) 15,00 13,75 12,25 10,50 9,50
Juros reais ex ante (% a.a.) 9,60 6,96 6,38 5,55 5,53
Resultado Primário do Setor Público
Consolidado (% do PIB) −0,43 −0,47 −0,26 -0,23 0,10
dos quais Governo Central −0,48 −0,37 −0,20 −0,18 0,10
Juros Nominais Líquidos (% do PIB) 7,86 9,04 8,77 8,08 7,61
Resultado Nominal (% do PIB) −8,29 −9,51 −9,03 −8,30 −7,51
Dívida Bruta do Governo Geral (%
do PIB) 78,2 82,8 86,2 89,4 91,5
"""  # recorte do RAF 119 (dez/2026), com os dois sinais de menos que os relatórios usam


def test_ler_raf_medio_prazo():
    df = fd.ler_raf(RAF_MP, "2026-12-01")
    v = df.set_index(["variavel", "ano"]).valor
    assert len(df) == 13 * 5 and set(df.atualizacao) == {"2026-12-01"}
    assert v[("Dívida Bruta do Governo Geral (% do PIB)", 2029)] == 91.5
    assert v[("PIB – nominal (R$ bilhões)", 2026)] == 13706
    assert v[(pf.IFI_NOMES["primario"], 2026)] == -0.47 and v[(pf.IFI_NOMES["primario"], 2028)] == -0.23
    assert v[(pf.IFI_NOMES["primario_central"], 2029)] == 0.10


def test_ler_raf_sem_tabela_ou_com_linha_faltando():
    assert fd.ler_raf("Relatório de novembro, só com o curto prazo", "2026-11-01").empty
    with pytest.raises(RuntimeError, match="Selic"):
        fd.ler_raf(RAF_MP.replace("Selic", "Taxa básica"), "2026-12-01")


@pytest.mark.skipif(not (FIS / "ifi_projecoes.csv").exists(), reason="sem dados coletados")
def test_projecoes_ifi_mesmas_variaveis_em_cada_atualizacao():
    d = pd.read_csv(FIS / "ifi_projecoes.csv")
    assert d.groupby("atualizacao").variavel.apply(lambda x: tuple(sorted(set(x)))).nunique() == 1


# ---------------------------------------------------------------- anexo do RMD indisponível no Tesouro
def _rmd_guardado(monkeypatch, tmp_path, hoje):
    pd.DataFrame({"tabela": ["2.4"], "data": ["2026-10-01"], "serie": ["LFT"], "valor": [1.0], "unidade": ["R$ bilhões"]}).to_csv(tmp_path / "rmd_divida.csv", index=False)
    monkeypatch.setattr(fd, "PASTA", tmp_path)
    monkeypatch.setattr(fd, "hoje_brasilia", lambda: hoje)
    return (tmp_path / "rmd_divida.csv").read_bytes()


def _sem_anexo():
    raise fd.AnexoIndisponivel("a página do Tesouro responde com erro")


def test_pagina_do_tesouro_quebrada_nao_e_falha_enquanto_o_dado_esta_no_prazo(monkeypatch, tmp_path, capsys):
    antes = _rmd_guardado(monkeypatch, tmp_path, date(2027, 1, 7))  # o RMD de novembro ainda está no prazo (mais 7 dias)
    monkeypatch.setattr(fd, "_anexo_rmd_url", _sem_anexo)
    fd.rmd()
    assert "::warning title=RMD do Tesouro indisponível::" in capsys.readouterr().out
    assert (tmp_path / "rmd_divida.csv").read_bytes() == antes


def test_pagina_do_tesouro_quebrada_vira_falha_quando_o_dado_atrasa(monkeypatch, tmp_path):
    _rmd_guardado(monkeypatch, tmp_path, date(2027, 1, 8))
    monkeypatch.setattr(fd, "_anexo_rmd_url", _sem_anexo)
    with pytest.raises(fd.AnexoIndisponivel):
        fd.rmd()


def test_anexo_mais_antigo_que_o_guardado_nao_sobrescreve(monkeypatch, tmp_path):
    antes = _rmd_guardado(monkeypatch, tmp_path, date(2026, 12, 28))
    velho = pd.DataFrame({"tabela": ["2.4"], "data": ["2026-09-01"], "serie": ["LFT"], "valor": [2.0], "unidade": ["R$ bilhões"]})
    monkeypatch.setattr(fd, "_anexo_rmd_url", lambda: ("https://x/publicacao-anexo/1", b"PK"))
    monkeypatch.setattr(fd, "ler_anexo_rmd", lambda b: (velho, pd.DataFrame({"data_base": ["2026-09-30"]})))
    fd.rmd()
    assert (tmp_path / "rmd_divida.csv").read_bytes() == antes


def test_erro_de_integracao_do_tesouro_aparece_no_motivo(monkeypatch):
    monkeypatch.setattr(fd, "_get", lambda url, **k: type("R", (), {"text": "<h1>Erro</h1> Falha na integração THOT/3PRO."}))
    with pytest.raises(fd.AnexoIndisponivel, match="Falha na integração THOT/3PRO"):
        fd._anexo_rmd_url()
