"""Visão geral do mercado (scripts/visao_geral.py): cálculos das variações, percentis, regras do "O que mudou?" e configuração."""
import json
import sys

import numpy as np
import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import visao_geral as vg  # noqa: E402

CONF = json.loads((RAIZ / "config" / "visao_geral.json").read_text(encoding="utf-8"))
FICHAS = {f["id"] for f in json.loads((RAIZ / "config" / "catalogo" / "indicadores.json").read_text(encoding="utf-8"))["fichas"]}


def diaria(valores, fim="2026-12-11"):
    idx = pd.bdate_range(end=fim, periods=len(valores))
    return pd.Series(np.asarray(valores, float), index=idx)


# ------------------------------------------------------------------ variações
def test_variacao_por_tipo():
    assert vg.variacao(13.75, 13.50, "taxa") == pytest.approx(25)       # bps
    assert vg.variacao(110, 100, "preco") == pytest.approx(10)          # %
    assert vg.variacao(26.2, 20.7, "nivel") == pytest.approx(5.5)       # pontos
    assert vg.variacao(1, None, "taxa") is None
    assert vg.variacao(1, 0, "preco") is None


def test_variacoes_serie_diaria():
    s = diaria(np.arange(1, 301))  # sobe 1 por pregão; último = 300 em 11/12/2026
    v = vg.variacoes(s, "preco", "diária")
    assert v["d"] == pytest.approx((300 / 299 - 1) * 100)
    sem = s[s.index <= s.index[-1] - pd.Timedelta(days=7)].iloc[-1]
    assert v["s"] == pytest.approx((300 / sem - 1) * 100)
    mes = s[s.index <= s.index[-1] - pd.DateOffset(months=1)].iloc[-1]
    assert v["m"] == pytest.approx((300 / mes - 1) * 100)
    ano = s[s.index <= "2025-12-31"].iloc[-1]
    assert v["a"] == pytest.approx((300 / ano - 1) * 100)


def test_variacoes_mensal_sem_dia_nem_semana():
    s = pd.Series([4.0, 4.5, 4.8, 5.0], index=pd.to_datetime(["2025-11-01", "2025-12-01", "2026-10-01", "2026-11-01"]))
    v = vg.variacoes(s, "taxa", "mensal")
    assert v["d"] is None and v["s"] is None
    assert v["m"] == pytest.approx(20)        # 5,0 contra 4,8 em out/26
    assert v["a"] == pytest.approx(50)        # contra dez/25


def test_referencia_velha_nao_vira_variacao():
    # buraco de dois meses antes do último dado: não há referência de 1 mês que preste
    s = pd.Series([10.0, 11.0], index=pd.to_datetime(["2026-09-01", "2026-12-11"]))
    v = vg.variacoes(s, "taxa", "diária")
    assert v["d"] is None and v["s"] is None and v["m"] is None


def test_percentil_e_empates():
    s = diaria(np.arange(1, 101))
    p, anos = vg.percentil(s, 10)
    assert p == pytest.approx(99.5)
    assert anos > 0
    s2 = diaria([5.0] * 50)
    assert vg.percentil(s2, 10)[0] == pytest.approx(50)
    assert vg.percentil(diaria([1.0, 2.0]), 10)[0] is None  # poucos pontos


def test_percentil_usa_so_a_janela():
    s = diaria(list(range(1000, 0, -1)) + [500] * 10)  # valores altos no começo saem da janela curta
    p_curta, _ = vg.percentil(s, 1)
    p_longa, _ = vg.percentil(s, 10)
    assert p_curta > p_longa


def test_z_dia_destaca_movimento_fora_do_comum():
    rng = np.random.default_rng(1)
    base = 100 * np.cumprod(1 + rng.normal(0, 0.01, 300))
    normal = vg.z_dia(diaria(base), "preco")
    choque = vg.z_dia(diaria(np.append(base, base[-1] * 0.94)), "preco")
    assert abs(normal) < 4
    assert choque < -4


def test_var_z_escala_pelo_prazo():
    rng = np.random.default_rng(2)
    s = diaria(13 + np.cumsum(rng.normal(0, 0.05, 400)))
    var = vg.variacoes(s, "taxa", "diária")
    z = vg.var_z(s, "taxa", "diária", var)
    dp = float((s.diff() * 100).dropna().iloc[-252:].std())
    assert z["d"] == pytest.approx(var["d"] / dp, abs=0.01)
    assert z["s"] == pytest.approx(var["s"] / (dp * np.sqrt(5)), abs=0.01)


def test_formatos():
    assert vg.fmt_var(25, "taxa") == "+25 bps"
    assert vg.fmt_var(-7.92, "preco") == "-7,9%"
    assert vg.fmt_var(5.5, "nivel") == "+5,50 pts"
    assert vg.fmt_val(165174.2, "pontos") == "165.174"
    assert vg.fmt_val(5.7407, "R$") == "R$ 5,7407"
    assert vg.fmt_val(13.75, "% a.a.") == "13,75%"


# ------------------------------------------------------------------ regras do "O que mudou?" e extremos
def item(id_, **kw):
    base = {"id": id_, "nome": id_.upper(), "tipo": "taxa", "freq": "diária", "data": "2026-12-11", "var": {"d": 0, "s": 0, "m": 0, "a": 0},
            "z_dia": 0.1, "percentil": 50.0, "anos_hist": 10.0, "hist_curto": False, "expectativa": False, "valor_txt": "1"}
    base.update(kw)
    return base


def test_extremos_ignora_historico_curto_e_expectativas():
    rg = CONF["regras"]
    itens = [item("a", percentil=97), item("b", percentil=3), item("c", percentil=97, hist_curto=True),
             item("d", percentil=99, expectativa=True), item("e", percentil=60)]
    ext = vg.extremos(itens, rg)
    assert [x["id"] for x in ext] == ["a", "b"]
    assert ext[0]["lado"] == "alto" and ext[1]["lado"] == "baixo"


def test_o_que_mudou_movimentos_inclinacao_e_decisoes(tmp_path):
    hoje = pd.Timestamp("2026-12-11")
    longo = diaria(np.r_[np.full(270, 14.0), np.linspace(14.0, 14.5, 30)])  # DI 10 anos sobe 50 bps no último mês
    curto = diaria(np.full(300, 13.7))                     # DI 1 ano parado: curva inclina
    selic = pd.Series([15.0] * 280 + [14.5] * 20, index=pd.date_range(end=hoje, periods=300))  # corte há 20 dias
    itens = [item("di10", z_dia=3.1, var={"d": 12.0, "s": 0, "m": 0, "a": 0}), item("di1", z_dia=0.2), item("selic", z_dia=0)]
    m = vg.o_que_mudou(itens, {"di10": longo, "di1": curto, "selic": selic}, vg.Fontes({}, tmp_path), {"semana": []}, [], hoje, CONF)
    assert [x["id"] for x in m["movimentos"]] == ["di10"]
    assert "3,1 vezes" in m["movimentos"][0]["texto"]
    br = m["inclinacao"][0]
    assert br["delta"] > 0 and br["relevante"] and "mais inclinada" in br["texto"]
    assert any("Copom: a taxa passou de 15,00% para 14,50%" in x["texto"] for x in m["cenario"])
    # nenhuma frase atribui causa
    textos = " ".join(x["texto"] for k in ("movimentos", "inclinacao", "cenario") for x in m[k]).lower()
    for palavra in ("porque", "por causa", "devido", "em razão"):
        assert palavra not in textos


def test_o_que_mudou_ignora_movimento_de_dado_velho(tmp_path):
    hoje = pd.Timestamp("2026-12-11")
    itens = [item("x", z_dia=5.0, data="2026-11-20")]
    m = vg.o_que_mudou(itens, {}, vg.Fontes({}, tmp_path), {}, [], hoje, CONF)
    assert m["movimentos"] == []


def test_divulgacoes_e_proximos(tmp_path):
    hoje = pd.Timestamp("2026-12-11")
    semana = [["2026-12-10 10:30", "EUA", "CPI", "0.2%", "0.3%", "0.4%", "+0,1 p.p.", "ruim"],
              ["2026-12-12 09:00", "Brasil", "IBC-Br", "0.1%", "0.2%", "", "", ""],
              ["2026-12-30 09:00", "Brasil", "Longe", "", "", "", "", ""]]
    agenda = [["2026-12-16", "Copom", "Brasil"], ["2027-01-20", "Copom", "Brasil"]]
    m = vg.o_que_mudou([], {}, vg.Fontes({}, tmp_path), {"semana": semana}, agenda, hoje, CONF)
    assert [r[2] for r in m["divulgacoes"]] == ["CPI"]
    assert [p[2] for p in m["proximos"]] == ["IBC-Br", "Copom"]


def test_entrada_em_extremo(tmp_path):
    hoje = pd.Timestamp("2026-12-11")
    s = diaria(np.concatenate([np.linspace(10, 12, 2400), np.linspace(12, 9, 30), [13.0] * 5]))
    p, anos = vg.percentil(s, 10)
    itens = [item("x", percentil=p, anos_hist=anos)]
    m = vg.o_que_mudou(itens, {"x": s}, vg.Fontes({}, tmp_path), {}, [], hoje, CONF)
    assert any("faixa de máximas" in x["texto"] for x in m["cenario"])


# ------------------------------------------------------------------ montagem e configuração
def test_montar_com_pasta_minima(tmp_path):
    (tmp_path / "macro").mkdir()
    s = diaria(np.linspace(5.0, 5.7, 600))
    pd.DataFrame({"codigo": 1, "serie": "PTAX", "data": s.index.strftime("%Y-%m-%d"), "valor": s.values}).to_csv(tmp_path / "macro" / "bcb_sgs.csv", index=False)
    conf = {**CONF, "indicadores": [i for i in CONF["indicadores"] if i["id"] in ("ptax", "ibov")]}
    r = vg.montar({}, {}, [], hoje=pd.Timestamp("2026-12-11").date(), pasta=tmp_path, conf=conf)
    por = {i["id"]: i for i in r["indicadores"]}
    assert por["ibov"]["sem_dados"] is True          # arquivo ausente: aparece como sem dados, nunca como zero
    assert por["ptax"]["valor"] == pytest.approx(5.7)
    assert por["ptax"]["var"]["d"] > 0 and por["ptax"]["atrasado"] is False
    assert por["ptax"]["percentil"] == pytest.approx(99.9, abs=0.2)
    for k in ("mudou", "extremos", "curvas", "monitores", "entenda", "divulgacoes"):
        assert k in r


def test_configuracao_coerente():
    ids = [i["id"] for i in CONF["indicadores"]]
    assert len(ids) == len(set(ids))
    grupos = {g for g, _ in CONF["grupos"]}
    for i in CONF["indicadores"]:
        assert i["grupo"] in grupos
        assert i["tipo"] in ("taxa", "preco", "nivel")
        assert i["freq"] in vg.TOLERANCIA
        assert i["ficha"] in FICHAS, f"{i['id']}: ficha {i['ficha']} não existe no catálogo"
        assert i["fonte"] and i["unidade"]
    for d in CONF["divulgacoes"]:
        for campo in ("o_que", "mede", "por_que", "surpresa", "ativos", "junto"):
            assert len(d[campo]) > 20, f"{d['nome']}: {campo}"
    assert len(CONF["entenda_cenario"]) >= 5


def test_series_do_monitor_existem_nos_dados():
    """Toda série apontada pela configuração existe nos arquivos coletados (sem inventar séries)."""
    f = vg.Fontes({}, RAIZ / "dados")
    for i in CONF["indicadores"]:
        o = i["origem"]
        if "macro" in o:  # calculadas pelo site a partir de dados/b3 e dados/anbima
            continue
        s, _ = f.serie(o)
        assert len(s) > 0, f"{i['id']}: série vazia"


def test_calendario_sem_surpresa_quando_consenso_esta_em_outra_base():
    import calendario_painel as cp
    d = pd.DataFrame({"evento": ["CPI", "Retail Sales", "Durable Goods Orders", "CPI"],
                      "anterior": ["0.5%", "6.90%", "-2.0%", "3.5%"], "consenso": ["3.7%", "0.0%", "0.3%", "3.6%"],
                      "resultado": ["-0.3%", "6.20%", "-2.2%", "3.6%"]})
    d["a"], d["c"], d["r"] = d.anterior.map(cp.numero), d.consenso.map(cp.numero), d.resultado.map(cp.numero)
    assert cp.bases_diferentes(d).tolist() == [True, True, False, False]


def test_historico_amostrado_guarda_datas_e_afina_o_passado():
    idx = pd.bdate_range("2015-01-01", "2026-12-17")
    s = pd.Series(np.arange(len(idx), dtype=float) + 100, index=idx)
    h = vg.historico_amostrado(s, "diária")
    datas = pd.Timestamp(h["t0"]) + pd.to_timedelta(np.cumsum([0] + h["dd"]), unit="D")
    assert len(datas) == len(h["v"]) and datas[-1] == idx[-1] and h["v"][-1] == s.iloc[-1]
    assert (datas > idx[-1] - pd.Timedelta(days=400)).sum() == (idx > idx[-1] - pd.Timedelta(days=400)).sum()  # último ano completo
    assert len(h["v"]) < 1000 and datas[0] < pd.Timestamp("2015-02-01")
    assert dict(zip(datas, h["v"]))[datas[0]] == s[datas[0]]


# ------------------------------------------------------------------ botão "Entenda": leitura do nível
def _item(iid, valor, **kw):
    return {"id": iid, "valor": valor, "valor_txt": str(valor), "nome": "x 2026", "percentil": None, "anos_hist": 10.0, "var": {}, **kw}


def test_todo_indicador_tem_o_que_mede_e_leitura():
    for ind in CONF["indicadores"]:
        assert ind["mede"]
        i = _item(ind["id"], 1.0, percentil=50.0)
        assert vg.leitura(i, {ind["id"]: i}, vg.meta_br()), ind["id"]


def test_leitura_nfci_segue_o_sinal_e_o_percentil():
    frases = " ".join(vg.leitura(_item("nfci", -0.43, percentil=68.0), {}, vg.meta_br()))
    assert "mais folgadas que essa média" in frases and "mais apertadas que em 68%" in frases
    frases = " ".join(vg.leitura(_item("nfci", 0.5, percentil=95.0), {}, vg.meta_br()))
    assert "mais apertadas que essa média" in frases and "Mesmo assim" not in frases


def test_leitura_compara_com_meta_selic_e_base():
    meta = vg.meta_br()
    assert "acima do teto" in vg.leitura(_item("ipca12", 5.0), {}, meta)[0]
    assert "dentro da faixa, acima do centro" in vg.leitura(_item("ipca12", 4.0), {}, meta)[0]
    por_id = {"selic": _item("selic", 14.0)}
    assert "1,00 ponto percentual abaixo da Selic" in vg.leitura(_item("di1", 13.0), por_id, meta)[0]
    assert "perto da Selic" in vg.leitura(_item("di1", 14.1), por_id, meta)[0]
    assert "4,9% em um mês" in vg.leitura(_item("vix", 17.0), {}, meta)[0]


def test_variacao_que_arredonda_para_zero_nao_leva_sinal():
    assert vg.fmt_var(-0.001, "nivel") == "0,00 pts"
    assert vg.fmt_var(-0.4, "taxa") == "0 bps"
    assert vg.fmt_var(-0.2, "preco") == "-0,2%"
