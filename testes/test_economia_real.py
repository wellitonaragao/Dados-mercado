"""Testes da etapa 06 (economia real): leitura das fontes, cálculos de inflação, nowcasts sem olhar o futuro e textos."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import economia_painel as ep  # noqa: E402
import economia_real as er  # noqa: E402

CFG = json.loads((RAIZ / "config" / "economia_real.json").read_text(encoding="utf-8"))


def mensal(valores, ini="2000-01-01"):
    return pd.Series(valores, index=pd.date_range(ini, periods=len(valores), freq="MS"), dtype=float)


# ---------------------------------------------------------------- leitura das fontes
def test_ler_sidra_com_classificacao():
    js = [{"NC": "Nível Territorial (Código)", "D1C": "Brasil (Código)", "D1N": "Brasil", "D2C": "Variável (Código)", "D2N": "Variável",
           "D3C": "Mês (Código)", "D3N": "Mês", "D4C": "Geral, grupo, subgrupo, item e subitem (Código)", "D4N": "Geral, grupo", "V": "Valor"},
          {"D1C": "1", "D2C": "63", "D3C": "202611", "D4C": "7170", "D4N": "1.Alimentação e bebidas", "V": "1.70"},
          {"D1C": "1", "D2C": "66", "D3C": "202611", "D4C": "7170", "D4N": "1.Alimentação e bebidas", "V": "21.5"},
          {"D1C": "1", "D2C": "63", "D3C": "202611", "D4C": "7445", "D4N": "2.Habitação", "V": "..."}]
    df = er.ler_sidra(js)
    assert list(df.columns) == ["periodo", "variavel", "categoria", "categoria_nome", "valor"]
    assert df.periodo.tolist() == ["202611"] * 3 and df.categoria.tolist() == ["7170", "7170", "7445"]
    assert df.valor.iloc[0] == pytest.approx(1.7) and np.isnan(df.valor.iloc[2])  # "..." vira ausente, nunca zero


def test_ler_sidra_sem_classificacao_trimestre_movel():
    js = [{"D1C": "Brasil (Código)", "D2C": "Trimestre Móvel (Código)", "D3C": "Variável (Código)", "V": "Valor"},
          {"D1C": "1", "D2C": "202610", "D3C": "4099", "V": "5.4"}]
    df = er.ler_sidra(js)
    assert df.periodo.tolist() == ["202610"] and df.categoria.tolist() == [""] and df.valor.tolist() == [5.4]
    assert er.ler_sidra([]).empty


def test_datas_do_sidra():
    assert er.data_mensal("202611") == "2026-11-01"
    assert er.data_trimestral("202603") == "2026-09-01" and er.data_trimestral("202601") == "2026-03-01"


def test_carga_mensal_ignora_dia_incompleto():
    linhas = []
    for dia in ("2026-01-01", "2026-01-02"):
        for sub, v in (("N", 10), ("NE", 20), ("S", 30), ("SE", 40)):
            linhas.append({"id_subsistema": sub, "din_instante": dia, "val_cargaenergiamwmed": v})
    linhas.append({"id_subsistema": "N", "din_instante": "2026-01-03", "val_cargaenergiamwmed": 999})  # só um subsistema
    out = er.carga_mensal(pd.DataFrame(linhas))
    assert out.data.tolist() == ["2026-01-01"] and out.dias.tolist() == [2] and out.carga_mwmed.tolist() == [100]


# ---------------------------------------------------------------- inflação
def test_acumulado_e_anualizada():
    s = mensal([1.0] * 12)
    assert ep.acumulado(s).iloc[-1] == pytest.approx((1.01 ** 12 - 1) * 100)
    s3 = mensal([0.5] * 3)
    assert ep.anualizada(s3).iloc[-1] == pytest.approx((1.005 ** 12 - 1) * 100)


def test_dessazonalizar_tira_padrao_sazonal():
    padrao = [0.8, 0.6, 0.4, 0.3, 0.2, 0.2, 0.1, 0.1, 0.3, 0.4, 0.4, 0.6]
    s = mensal(padrao * 12)
    sa = ep.dessazonalizar(s)
    assert len(sa) and sa.std() < 1e-9  # padrão puramente sazonal → série constante
    assert sa.index.min() >= pd.Timestamp("2005-01-01")  # precisa de 5 anos de passado


def test_dessazonalizar_so_usa_passado():
    rng = np.random.default_rng(1)
    s = mensal(rng.normal(0.4, 0.2, 180))
    a = ep.dessazonalizar(s)
    s2 = s.copy()
    s2.iloc[150:] += 5  # muda o futuro
    b = ep.dessazonalizar(s2)
    corte = s.index[149]
    pd.testing.assert_series_equal(a[a.index <= corte], b[b.index <= corte])


def test_percentil():
    s = pd.Series([1, 2, 3, 4], dtype=float)
    assert ep.percentil(s, 3) == 75 and ep.percentil(pd.Series(dtype=float), 1) is None


# ---------------------------------------------------------------- nowcasts
def test_nowcast_ipca_nao_olha_o_futuro():
    rng = np.random.default_rng(2)
    ipca = mensal(rng.normal(0.4, 0.3, 200))
    ipca15 = ipca + rng.normal(0, 0.05, 200)
    alvo = ipca.index[150]
    a = ep.nowcast_ipca(ipca, ipca15, pd.DataFrame(), alvo)
    ipca2 = ipca.copy()
    ipca2.iloc[150:] = 9.0  # realizado e futuro mudam; a previsão não pode mudar
    b = ep.nowcast_ipca(ipca2, ipca15, pd.DataFrame(), alvo)
    assert a == b and set(a) == {"sazonal", "ponte_ipca15"}


def test_ponte_ipca15_exata():
    x = mensal(np.linspace(0.1, 1.0, 60))
    y = 0.9 * x + 0.05
    alvo = x.index[-1]
    p = ep.nowcast_ipca(y, x, pd.DataFrame(), alvo)
    assert p["ponte_ipca15"] == pytest.approx(0.9 * x[alvo] + 0.05)


def test_focus_antes_da_divulgacao():
    f = pd.DataFrame({"data": pd.to_datetime(["2026-10-30", "2026-11-03", "2026-11-09"]), "mes": pd.to_datetime(["2026-10-01"] * 3), "mediana": [0.30, 0.35, 0.50]})
    assert ep.focus_antes_da_divulgacao(f, pd.Timestamp("2026-10-01")) == 0.35  # a pesquisa de 09/11 já é depois da janela


def _mensais_sinteticos(n=200, semente=3):
    rng = np.random.default_rng(semente)
    idx = pd.date_range("2005-01-01", periods=n, freq="MS")
    base = np.cumsum(rng.normal(0.15, 0.6, n))
    m = pd.DataFrame({c: 100 * np.exp((base + rng.normal(0, 0.3, n)) / 100) for c in ("ibc", "pim", "pmc", "pms")}, index=idx)
    return m


def test_nowcast_pib_nao_olha_o_futuro():
    m = _mensais_sinteticos()
    qq, um, _ = ep.indicadores_trimestrais(m)
    y = (qq.ibc * 0.8 + 0.1).dropna()
    alvo = y.index[40]
    a = ep.nowcast_pib(y, qq, um, alvo)
    y2 = y.copy()
    y2.iloc[40:] = 50.0
    b = ep.nowcast_pib(y2, qq, um, alvo)
    assert a == b and set(a) == set(ep.MODELOS_PIB)
    assert a["ponte_ibc"] == pytest.approx(0.8 * qq.loc[alvo, "ibc"] + 0.1)  # relação exata → ponte exata


def test_trimestre_incompleto_repete_ultimo_valor():
    m = _mensais_sinteticos(n=121)  # termina no 1º mês de um trimestre
    ultimo = m.index[-1]
    alvo = ep.trimestre(ultimo)
    qq, _, obs = ep.indicadores_trimestrais(m, alvo)
    assert obs["ibc"] == 1 and alvo in qq.index
    media = m.ibc.iloc[-1]  # os três meses valem o último observado
    anterior = m.ibc[(m.index > alvo - pd.DateOffset(months=6)) & (m.index <= alvo - pd.DateOffset(months=3))].mean()
    assert qq.loc[alvo, "ibc"] == pytest.approx((media / anterior - 1) * 100)
    qq_sem, _, _ = ep.indicadores_trimestrais(m)  # sem alvo, trimestre incompleto fica sem valor
    assert alvo not in qq_sem.dropna(subset=["ibc"]).index


def test_guardar_nowcasts_so_acrescenta_mudancas(tmp_path, monkeypatch):
    arq = tmp_path / "nowcasts.csv"
    monkeypatch.setattr(ep, "NOWCASTS", arq)
    monkeypatch.setattr(ep, "ECO", tmp_path)
    prev = {"ipca": {"periodo": "2026-12-01", "previsoes": {"sazonal": 0.55, "focus": 0.6}}}
    monkeypatch.setattr(ep, "nowcasts_correntes", lambda: prev)
    ep.guardar_nowcasts("2026-12-14")
    ep.guardar_nowcasts("2026-12-15")  # nada mudou: nenhuma linha nova
    prev["ipca"]["previsoes"]["focus"] = 0.62
    ep.guardar_nowcasts("2026-12-16")
    df = pd.read_csv(arq)
    assert len(df) == 3 and df[df.modelo == "focus"].previsao.tolist() == [0.6, 0.62]


def test_metricas():
    m = ep.metricas(pd.Series([1.0, -1.0, np.nan]))
    assert m == {"n": 2, "rmse": 1.0, "mae": 1.0, "vies": 0.0}
    assert ep.metricas(pd.Series(dtype=float))["n"] == 0


# ---------------------------------------------------------------- textos e fontes
def test_entenda_cobre_os_onze_temas():
    ids = [t["id"] for t in CFG["entenda"]]
    assert ids == ["ipca_calculo", "cheia_nucleos", "desinflacao", "servicos", "sazonalidade", "pib_calculo", "nominal_real",
                   "pib_ibcbr", "pnad_caged", "desemprego_inflacao", "nowcasting"]
    assert all(len(t["texto"]) > 200 and t.get("exemplo") for t in CFG["entenda"])


def test_fontes_tem_situacao_e_motivo():
    for f in CFG["fontes"]:
        assert f["status"] in {"integrada", "pendente"} and f["url"].startswith("http")
        if f["status"] == "pendente":
            assert f.get("motivo")
    sub = [f for f in CFG["fontes"] if "subjacentes" in f["nome"]]
    assert sub and sub[0]["status"] == "pendente"  # não inventar a série


def test_limitacoes_de_cada_divulgacao_e_notas():
    for k in ("ipca", "nucleos", "pib", "ibc", "desocupacao", "caged"):
        assert CFG["limitacoes_divulgacao"].get(k)
    for k in ("saar", "nowcast_ipca", "nowcast_pib", "pseudo_tempo_real", "dfm"):
        assert CFG["notas"].get(k)


# ---------------------------------------------------------------- integração (só com os dados coletados)
@pytest.mark.skipif(not (RAIZ / "dados" / "macro" / "bcb_sgs.csv").exists(), reason="sem dados do SGS")
def test_montar_inflacao_plausivel():
    o = ep.montar()
    IN = o["inflacao"]
    ult = [x for x in IN["doze"]["linhas"] if x[1] is not None][-1]  # entre o IPCA-15 e o IPCA, o mês mais novo ainda não tem IPCA
    assert -3 < ult[1] < 15  # IPCA em 12 meses
    assert len(o["divulgacoes"]) >= 6 and all(d["interpretacao"] for d in o["divulgacoes"])
    av = o["nowcasts"]["ipca_avaliacao"]["todos"]
    assert av["ponte_ipca15"]["rmse"] < av["sazonal"]["rmse"]  # o IPCA-15 tem que ajudar


@pytest.mark.skipif(not (RAIZ / "dados" / "economia" / "ipca_grupos.csv").exists(), reason="sem IPCA por grupo")
def test_contribuicoes_somam_o_ipca():
    g = pd.read_csv(RAIZ / "dados" / "economia" / "ipca_grupos.csv")
    ult = g.data.max()
    d = g[g.data == ult]
    soma = (d[d.grupo != "Índice geral"].variacao_mes * d[d.grupo != "Índice geral"].peso / 100).sum()
    geral = d[d.grupo == "Índice geral"].variacao_mes.iloc[0]
    assert abs(soma - geral) < 0.06
    assert d[d.grupo != "Índice geral"].peso.sum() == pytest.approx(100, abs=0.5)


@pytest.mark.skipif(not (RAIZ / "dados" / "economia" / "pib_trimestral.csv").exists(), reason="sem PIB trimestral")
def test_pib_e_nowcast_plausiveis():
    o = ep.montar()
    av = o["nowcasts"]["pib_avaliacao"]["sem_2020"]
    assert av["ponte_ibc"]["n"] > 30 and av["ponte_ibc"]["rmse"] < av["ar1"]["rmse"]  # o IBC-Br tem que ajudar
    assert set(o["atividade"]["pib"]["componentes"][0][0:1]) == {"PIB"}


def test_revisao_guarda_valor_anterior(tmp_path, monkeypatch):
    monkeypatch.setattr(er, "PASTA", tmp_path)
    er._gravar("x.csv", pd.DataFrame({"data": ["2026-03-01", "2026-06-01"], "componente": ["PIB", "PIB"], "var": [1.0, 0.4]}), ["data", "componente"])
    er._gravar("x.csv", pd.DataFrame({"data": ["2026-06-01", "2026-09-01"], "componente": ["PIB", "PIB"], "var": [0.5, 0.2]}), ["data", "componente"])
    x = pd.read_csv(tmp_path / "x.csv")
    assert x["var"].tolist() == [1.0, 0.5, 0.2]  # o trimestre que a fonte não mandou de novo fica
    r = pd.read_csv(tmp_path / "revisoes.csv")
    assert len(r) == 1 and r.chave[0] == "2026-06-01|PIB" and r.valor_anterior[0] == 0.4 and r.valor_novo[0] == 0.5
    er._gravar("x.csv", pd.DataFrame({"data": ["2026-09-01"], "componente": ["PIB"], "var": [0.2]}), ["data", "componente"])
    assert len(pd.read_csv(tmp_path / "revisoes.csv")) == 1  # sem mudança, nada novo


# ---------------------------------------------------------------- confiança e combustíveis (ANP)
def _anp_txt(ufs=27, mes="JAN", ano="2026", produto="ÓLEO DIESEL", valor="1.000,5"):
    cab = "ANO;MÊS;GRANDE REGIÃO;UNIDADE DA FEDERAÇÃO;PRODUTO;VENDAS\n"
    return cab + "".join(f"{ano};{mes};REGIÃO;UF{i};{produto};{valor}\n" for i in range(ufs))


def test_anp_soma_as_27_ufs_com_decimal_de_virgula():
    d = er.anp_brasil(_anp_txt())
    assert d.to_dict("records") == [{"data": "2026-01-01", "produto": "diesel", "vendas_m3": 27013.5}]


def test_anp_descarta_mes_incompleto():
    txt = _anp_txt() + _anp_txt(ufs=20, mes="FEV").split("\n", 1)[1]
    d = er.anp_brasil(txt)
    assert d.data.tolist() == ["2026-01-01"]  # fevereiro com 20 UFs somaria menos e pareceria queda


def test_anp_ignora_produto_fora_da_lista():
    assert er.anp_brasil(_anp_txt(produto="ASFALTO")).empty


def test_padronizar_media_zero_desvio_um():
    s = mensal(np.random.default_rng(1).normal(50, 5, 200))
    z = ep.padronizar(s, "2000-01-01")
    assert abs(z.mean()) < 1e-9 and z.std() == pytest.approx(1)
    assert ep.padronizar(mensal([1.0] * 30), "2000-01-01").empty  # sem variação não há escala


def test_bloco_confianca_e_combustiveis(tmp_path, monkeypatch):
    datas = pd.date_range("2012-01-01", "2026-10-01", freq="MS").strftime("%Y-%m-%d")
    conf = pd.concat([pd.DataFrame({"indicador": k, "data": datas, "valor": np.linspace(a, b, len(datas))})
                      for k, a, b in (("icf", 90, 110), ("icei", 45, 55))])
    conf.to_csv(tmp_path / "confianca.csv", index=False)
    anp = pd.concat([pd.DataFrame({"data": datas, "produto": p, "valor": np.linspace(1e6, 2e6, len(datas))})
                     for p in ("diesel", "gasolina_c", "etanol_hidratado")])
    anp.to_csv(tmp_path / "anp_vendas.csv", index=False)
    monkeypatch.setattr(ep, "ECO", tmp_path)
    icc = pd.Series(np.linspace(80, 120, len(datas)), index=pd.to_datetime(datas))
    c = ep.bloco_confianca(icc)
    assert c["confianca_z"]["colunas"][0] == "data" and set(c["confianca_z"]["colunas"][1:]) == {"fecomercio", "icf", "icei"}
    neutros = {l[0]: l[5] for l in c["confianca_tabela"]["linhas"]}
    assert neutros["Empresário industrial (ICEI)"] == 50 and neutros["Intenção de consumo das famílias (ICF)"] == 100
    f = ep.bloco_combustiveis()
    assert "ciclo_otto" in f["combustiveis_yoy"]["colunas"]
    ult = f["combustiveis_mil_m3"]["linhas"][-1]
    cols = f["combustiveis_mil_m3"]["colunas"]
    assert ult[cols.index("ciclo_otto")] == pytest.approx(ult[cols.index("gasolina_c")] + ult[cols.index("etanol_hidratado")], abs=0.2)
    assert all(v > 0 for v in f["combustiveis_yoy"]["linhas"][-1][1:])  # série crescente: variação positiva


def test_confianca_sem_dados_nao_inventa(tmp_path, monkeypatch):
    monkeypatch.setattr(ep, "ECO", tmp_path)
    assert ep.bloco_confianca(pd.Series([100.0, 101.0], index=pd.to_datetime(["2026-01-01", "2026-02-01"]))) == {}
    assert ep.bloco_combustiveis() == {}


def test_fontes_confianca_e_anp_integradas():
    nomes = {f["nome"]: f["status"] for f in CFG["fontes"]}
    assert nomes.get("ANP – vendas de derivados de petróleo e biocombustíveis") == "integrada"
    assert nomes.get("Ipeadata – pesquisas de confiança") == "integrada"
    assert CFG["notas"].get("confianca") and CFG["notas"].get("anp")


def test_confianca_desiste_quando_ipeadata_nao_conecta(monkeypatch):
    """Ipeadata fora do ar não pode prender a coleta: depois da primeira falha de conexão, os outros índices não são tentados."""
    chamadas = []

    def falso(url, **kw):
        chamadas.append((url, kw))
        raise RuntimeError(f"falha ao acessar {url} (ConnectTimeout)")

    monkeypatch.setattr(er, "_get", falso)
    with pytest.raises(RuntimeError, match="sem resposta"):
        er.confianca()
    assert len(chamadas) == 1
    assert chamadas[0][1]["tentativas"] == 2 and chamadas[0][1]["timeout"][0] <= 30


def test_energia_compara_com_o_mesmo_mes_mesmo_com_mes_incompleto_no_caminho(monkeypatch):
    """Fevereiro de 2014 veio com 27 dias: contar 12 linhas para trás comparava janeiro de 2015 com dezembro de 2013."""
    datas = pd.date_range("2013-01-01", "2015-12-01", freq="MS")
    carga = [1000 * (1.1 ** (d.year - 2013)) + 50 * d.month for d in datas]
    en = pd.DataFrame({"data": datas.strftime("%Y-%m-%d"), "carga_mwmed": carga,
                       "dias": [27 if (d.year, d.month) == (2014, 2) else d.days_in_month for d in datas]})
    monkeypatch.setattr(ep, "_csv", lambda caminho, **kw: en.copy() if caminho.name == "energia_carga.csv" else pd.DataFrame())
    monkeypatch.setattr(ep, "_SGS", None)
    t = ep.bloco_atividade()["energia"]
    yoy = {l[0]: l[2] for l in t["linhas"]}
    assert yoy["2015-01-01"] == pytest.approx((1210 + 50) / (1100 + 50) * 100 - 100, abs=0.05)
    assert yoy["2014-02-01"] is None and yoy["2015-02-01"] is None  # sem o mês completo não há comparação
