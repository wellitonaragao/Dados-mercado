"""Revisão de 22/12/2026 (tentativa de falsear o site): um teste para cada tipo de erro de cálculo corrigido."""
import json
import re
import shutil
import subprocess
import sys

import numpy as np
import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import modelo_tela  # noqa: E402
import analise_numeros as an  # noqa: E402
import bolsa_pl  # noqa: E402
import comum  # noqa: E402
import credito_privado_painel as cpp  # noqa: E402
import cvm_fluxos as cf  # noqa: E402
import global_painel as gp  # noqa: E402
import indicadores_proprios as ip  # noqa: E402
import liquidez_painel as lp  # noqa: E402
import monetario  # noqa: E402
import mundo_painel as mu  # noqa: E402
import resumo_diario as rd  # noqa: E402
import retorno_esperado as re_  # noqa: E402

MODELO = modelo_tela.montar()


# ---------------------------------------------------------------- fundos e bolsa
def test_fundo_encerrado_e_classificado_pelo_cadastro_antigo_ou_pelo_nome():
    classe = pd.DataFrame({"CNPJ_Classe": ["1"], "Classificacao": ["Ações"], "Classificacao_Anbima": [None], "Tipo_Classe": [None], "Classe_Cotas": ["N"]})
    fundo = pd.DataFrame({"CNPJ_Fundo": ["2", "3", "4"], "Denominacao_Social": ["X", "ABC FIC RENDA FIXA", "ABC PREV MULTIMERCADO"]})
    hist = pd.DataFrame({"CNPJ_FUNDO": ["2"], "DT_INI_CLASSE": ["2020-01-01"], "CLASSE": ["Multimercado"]})
    m = cf.montar_grupos(classe, fundo, hist, pd.DataFrame({"CNPJ_FUNDO": ["2"], "DT_INI_ST_COTAS": ["2020-01-01"], "FUNDO_COTAS": ["N"]})).set_index("cnpj")
    m.index = m.index.str.lstrip("0")
    assert m.grupo.to_dict() == {"1": "Ações", "2": "Multimercado", "3": "Renda fixa", "4": "Previdência"}
    assert m.fic.to_dict() == {"1": False, "2": False, "3": True, "4": False}


def test_lucro_ignora_o_atribuido_zerado_das_operacoes_continuadas():
    linha = lambda conta, ds, v: {"CD_CVM": "1", "CNPJ_CIA": "c", "DT_REFER": "2026-09-30", "ORDEM_EXERC": "ÚLTIMO", "DT_INI_EXERC": "a", "DT_FIM_EXERC": "b",  # noqa: E731
                                  "VERSAO": "1", "ESCALA_MOEDA": "UNIDADE", "CD_CONTA": conta, "DS_CONTA": ds, "VL_CONTA": v}
    dre = pd.DataFrame([linha("3.09.01", "Atribuído a Sócios da Empresa Controladora", "0"), linha("3.11", "Lucro/Prejuízo Consolidado do Período", "110"),
                        linha("3.11.01", "Atribuído a Sócios da Empresa Controladora", "100"), linha("3.11.02", "Atribuído a Sócios Não Controladores", "10")])
    assert bolsa_pl._lucro_doc(dre, True).lucro.tolist() == [100]


def test_provento_com_pagamento_remarcado_conta_uma_vez():
    p = lambda pag, com="2026-04-29", v=3.7: {"isin": "A", "data_com": com, "pagamento": pag, "tipo": "DIV", "valor": v}  # noqa: E731
    j = bolsa_pl.juntar_proventos(pd.DataFrame([p("2026-12-22"), p("2020-02-01", "2020-01-10")]), pd.DataFrame([p("2026-12-31")]))
    assert sorted(j.pagamento) == ["2020-02-01", "2026-12-31"]


# ---------------------------------------------------------------- juros, inflação e fiscal
def test_juro_neutro_por_epoca_termina_no_valor_usado_hoje():
    ref = json.loads((RAIZ / "config" / "referencias.json").read_text(encoding="utf-8"))
    assert comum.juro_neutro_bc("2026-12-22") == ref["juro_neutro_real"]
    assert comum.juro_neutro_bc("2021-06-30") == 3.0 and comum.juro_neutro_bc("2023-01-31") == 4.0
    datas = [d for d, *_ in ref["juro_neutro_historico"]]
    assert datas == sorted(datas)


def test_teste_de_previsao_so_usa_o_que_ja_tinha_saido():
    i = pd.period_range("2010-01", periods=40, freq="M")
    X = pd.DataFrame({"a": np.arange(40.0), "b": np.arange(40.0) ** 1.5}, index=i)
    c = {"componentes": [{"chave": "a", "peso": 1, "atraso_divulgacao": 1}, {"chave": "b", "peso": 1}], "minimo_componentes": 2}
    Z, _ = ip._conhecido(X, c, 12)
    assert Z.a.iloc[-1] == pytest.approx(ip.z_expandido(X.a, 12).iloc[-2])  # atrasado: no fim do mês só se conhece o mês anterior
    assert Z.b.iloc[-1] == pytest.approx(ip.z_expandido(X.b, 12).iloc[-1])


def test_oferta_conjunta_do_leilao_conta_uma_vez():
    l = pd.DataFrame({"data": ["2022-01-04"] * 2 + ["2024-01-04"] * 2, "titulo": "LFT", "tipo": "Venda", "volta": 1,
                      "oferta": [100.0] * 4, "quantidade_aceita": [60.0, 30.0, 60.0, 30.0]})
    assert comum.oferta_uma_vez(l).oferta.tolist() == [100.0, 0.0, 100.0, 100.0]  # desde jul/2023 cada linha tem a sua oferta
    # NTN-F de 28/04/2022: ofertas iguais e separadas; a 2029 não vendeu nada e a colocação do dia é 50%, não 100%
    f = pd.DataFrame({"data": "2022-04-28", "titulo": "NTN-F", "tipo": "Venda", "volta": 1, "oferta": [150.0, 150.0], "quantidade_aceita": [0.0, 150.0]})
    assert comum.oferta_uma_vez(f).oferta.tolist() == [150.0, 150.0]


def test_tabela_da_ata_nao_cola_os_numeros():
    t = monetario.texto_limpo("<p>Projeções</p><table><tr><td>2026</td>\n<td>2027</td></tr><tr><td>5,5</td><td>3,6</td></tr></table>")
    assert t.split("\n") == ["Projeções", "2026 | 2027", "5,5 | 3,6"]


def test_distancia_para_o_focus_compara_o_mesmo_periodo():
    n = an.calcular()
    # a taxa a termo cobre de 1 a 2 anos à frente: a distância é contra o CDI médio desse ano, e não contra a Selic do fim dele
    assert "gap_selic_c" in n and n["gap_selic_c"][0] < n["fwd_1a1a"][0] - n["focus_selic_c"][0]


# ---------------------------------------------------------------- crédito
def test_perda_da_carteira_depende_do_numero_de_emissores():
    js = MODELO[MODELO.index("function cpNormInv"):MODELO.index("function cpSimulador")]
    js += "console.log(JSON.stringify([20, 500].map((n) => cpDefaults(0.02, 0.15, n, [0.95, 0.99, 0.999]).map((k) => k / n * 60))))"
    poucos, muitos = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    assert poucos == pytest.approx([6, 9, 15]) and all(m < p for m, p in zip(muitos, poucos))


def test_emissor_com_nome_abreviado_acha_o_cadastro():
    c = cpp._cadastro(pd.DataFrame({"emissor": ["SABESP", "EMPRESA QUE NAO EXISTE"]}))
    assert c.cnpj.iloc[0] == "43776517000180" and c.setor.notna().tolist() == [True, False]


# ---------------------------------------------------------------- exterior e liquidez
def test_commodity_compara_o_mesmo_mes_do_ano_anterior():
    s = pd.Series(range(1, 15), index=pd.date_range("2025-11-01", periods=14, freq="MS"), dtype=float)  # nov/2025 = 1 ... dez/2026 = 14
    assert lp._mes(s, 12) == 600.0 and lp._mes(s, 1) == pytest.approx(7.69)
    assert lp._mes(s.drop(pd.Timestamp("2025-12-01")), 12) is None  # sem a base, fica sem número


def test_juro_de_10_anos_do_brasil_nao_e_a_tjlp():
    c = gp.bloco_comparacoes()
    br = next(l for l in c["tabela"] if l["pais"] == "BRA")["celulas"]
    assert "BRA" not in c["por_indicador"]["juro_10a"]["colunas"]
    assert br["juro_10a"][1] == pytest.approx(gp._juro10_brasil()[1]) and br["juro_10a"][1] > 10


def test_primario_por_pais_nao_some_na_virada_do_ano():
    ult = int(pd.read_csv(RAIZ / "dados" / "fiscal" / "fmi_pares.csv").ano.max())
    assert len(mu.primario_estabiliza(ult - 4)["linhas"]) > 10 and mu.primario_estabiliza(ult - 4)["anos"][1] == ult


# ---------------------------------------------------------------- posicionamento e textos
def test_treasury_com_hedge_desconta_o_custo_na_b3():
    r, h = re_.montar(), re_.custo_hedge()
    c = {x["curto"]: x for x in r["classes"]}
    assert 0 < h["media"] < 3 and r["eua"]["custo_hedge"] == h["media"]
    for termo, pre in zip(c["Treasury c/ hedge"]["termo"], c["Prefixados"]["termo"]):
        assert pre - termo == pytest.approx(h["media"], abs=0.011)


def test_site_nao_nega_o_uso_de_ia():
    textos = [MODELO, *(p.read_text(encoding="utf-8") for p in (RAIZ / "config").rglob("*.json"))]
    assert not [t for t in textos if re.search(r"sem uso de intelig|nenhuma intelig\w+ artificial|não usa intelig|escrito por IA", t, re.I)]


CFG = {"atualizado_em": "2026-12-22T06:16", "resumo_geral": "Texto.", "edicao": {"data": "2026-12-22", "titulo": "T", "abertura": 3, "numero": "x",
       "notas": ["solta", {"titulo": "A", "texto": "b"}], "atento": [{"quando": "23/12", "texto": "c"}, {"quando": "2026-12-23", "texto": "d"}]}}


def test_edicao_malformada_nao_derruba_a_pagina():
    s = rd.segura(CFG)
    assert s["atualizado_em"] == s["edicao"]["data"] == "2026-12-22" and s["edicao"]["abertura"] == "" and "numero" not in s["edicao"]
    assert s["edicao"]["notas"] == [{"titulo": "A", "texto": "b"}] and s["edicao"]["atento"] == [{"texto": "c"}, {"quando": "2026-12-23", "texto": "d"}]
    r = rd.segura({**CFG, "mudancas": "texto solto", "focos": {"id": "brasil"}})
    assert r["mudancas"] == [] and r["focos"] == [] and rd.segura({**CFG, "focos": [{"id": "brasil", "temas": "x"}]})["focos"] == [{"id": "brasil", "temas": []}]
    assert "edicao" not in rd.segura({**CFG, "edicao": ["x"]}) and rd.segura({"resumo_geral": None})["resumo_geral"] == ""


def test_conferencia_pega_formato_numero_data_e_conselho():
    from test_resumo_diario import _ed
    assert "formato errado em notas" in rd.conferir(_ed(notas=["solta"]), [], {"sp500"})[0]
    assert any("a página mostra 2,84%" in e for e in rd.conferir(_ed(numero={"indicador": "sp500", "valor": "28,4%", "texto": "x"}), [], {"sp500": "2,84%"}))
    assert any("as datas precisam" in e for e in rd.conferir(_ed(atento=[{"texto": "a", "quando": "2025-12-23"}, {"texto": "b"}]), [], {"sp500"}))
    e = " ".join(rd.conferir(_ed(titulo="Compre a safra de 23/12."), [], {"sp500"}))
    assert "conselho de compra" in e and "sem data e sem ponto" in e


def test_conferencia_do_resumo_nao_barra_noticia():
    def acusa(t):
        return [n for p, n in rd.PROIBIDO if p.search(t)]
    for t in ("O Minha Casa, Minha Vida muda.", "O Meu INSS saiu do ar.", "O mercado espera que o Banco Central compre dólares.", "O plano quer que o Estado invista mais."):
        assert acusa(t) == [], t
    for t in ("Caiu. Compre agora.", "Vale a pena comprar prefixados.", "É hora de vender bolsa.", "Acho que a bolsa sobe.", "Na minha conta, sobe."):
        assert acusa(t), t
    assert rd.com_sinal("12,84% e −2,84%") == ["12,84", "-2,84"] and rd.com_sinal("2,84%") == ["2,84"]


def test_divulgacao_do_ibge_nao_sai_duas_vezes_na_semana():
    import gerar_painel
    hoje = pd.Timestamp.now(tz="America/Sao_Paulo").strftime("%Y-%m-%d")
    cal = {"colunas": ["data", "evento", "pais", "fonte"], "linhas": [[hoje, "Desemprego (PNAD Contínua)", "Brasil", "IBGE"], [hoje, "Serviços (PMS)", "Brasil", "IBGE"]]}
    semana = [[f"{hoje} 09:00", "Brasil", "Taxa de desemprego", "", "", "", "", ""], [f"{hoje} 10:00", "Brasil", "PMI de serviços", "", "", "", "", ""],
              [f"{hoje} 15:00", "Brasil", "Reunião do CMN", "", "", "", "", ""]]
    r = [x[2] for x in gerar_painel.oficiais_na_semana({"calendario": cal}, semana)]
    assert "Desemprego (PNAD Contínua)" not in r and "Serviços (PMS)" in r


# ---------------------------------------------------------------- eixo dos gráficos
@pytest.mark.skipif(shutil.which("node") is None, reason="Node não instalado")
def test_eixo_se_ajusta_quando_a_legenda_esconde_linhas():
    f = re.search(r"^const zeroNoEixo = .*?;$", MODELO, re.M | re.S).group(0)
    casos = [[1.17, 1.23, "sempre", False], [1.17, 1.23, "sempre", True], [-0.2, 0.3, "sempre", True], [0.05, 0.4, True, True],
             [-5.2, -4.8, True, True], [-5.2, -4.8, True, False], [13, 15, True, False]]
    js = f"{f}\nconsole.log(JSON.stringify({json.dumps(casos)}.map((c) => zeroNoEixo(...c))));"
    r = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    assert r == [True, False, True, True, False, True, False]


@pytest.mark.skipif(shutil.which("node") is None, reason="Node não instalado")
def test_eixo_de_milhares_em_portugues_e_zero_sem_sinal():
    f = "\n".join(re.search(rf"^const {n} = .*?;$", MODELO, re.M | re.S).group(0) for n in ("fMil", "sinalVar"))
    fmt = 'const L = {format: (f) => (v) => v.toLocaleString("pt-BR", {maximumFractionDigits: f.includes(".1") ? 1 : 0}).replace("-", "−")};'
    js = f'{fmt}\n{f}\nconsole.log(JSON.stringify([-81465, 50000, 0, 850].map(fMil).concat(["−0,0", "+0", "−0,5 bps", "US$ 0,0 bi"].map(sinalVar))));'
    r = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    assert r == ["−81,5 mil", "50 mil", "0", "850", "0,0", "0", "−0,5 bps", "US$ 0,0 bi"]
