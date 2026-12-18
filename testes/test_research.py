"""Research (etapa 12): coletor dos textos do Fed, briefing por regras, histórico só acrescentado, monitor dos bancos centrais
e consultas prontas do assistente. Nada aqui acessa a internet: o coletor recebe uma função de download falsa."""
import json
import re
import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import fomc_textos  # noqa: E402
import research  # noqa: E402

CONF = research.cfg()

COM_HTML = """<html><head><title>Federal Reserve Board - Federal Reserve issues FOMC statement</title></head><body>
<div id="article"><h3 class="title">Federal Reserve issues FOMC statement</h3>
<p>Recent indicators suggest that economic activity has been expanding at a solid pace. Job gains have remained low.</p>
<p>Inflation has moved up and remains somewhat elevated &amp; the Committee is attentive to the risks to both sides of its dual mandate.</p>
<p>In support of its goals, the Committee decided to lower the target range for the federal funds rate by 1/4 percentage point.</p>
<p>For media inquiries, e-mail media@frb.gov</p><p>Texto depois do fim que não pode entrar.</p></div></body></html>"""


# ------------------------------------------------------------------ coletor do Fed
def test_extrair_comunicado_para_no_rodape():
    x = fomc_textos.extrair(COM_HTML, "comunicado")
    assert x["titulo"] == "Federal Reserve issues FOMC statement"
    assert x["texto"].count("\n") == 2
    assert "&amp;" not in x["texto"] and "elevated & the Committee" in x["texto"]
    assert "media inquiries" not in x["texto"] and "depois do fim" not in x["texto"]


def test_reparar_corrige_codificacao_e_tira_restos_de_html():
    quebrado = "For release at 2:00 p.m. EDT Share\nInflation \u00e2\u0080\u0093 still elevated.\n --> --> -->\nThe Committee\u00e2\u0080\u0099s goals."
    t = fomc_textos.reparar(quebrado)
    assert t == "Inflation \u2013 still elevated.\nThe Committee\u2019s goals."
    assert fomc_textos.reparar("Texto j\u00e1 certo \u2013 sem mudan\u00e7a.") == "Texto j\u00e1 certo \u2013 sem mudan\u00e7a."


def test_extrair_ata_para_na_votacao_por_notacao():
    pag = '<div id="article"><p>Developments in Financial Markets</p><p>Attendance</p><p>Participants discussed inflation.</p><p>Notation Vote</p><p>Fim</p></div>'
    x = fomc_textos.extrair(pag, "ata")
    assert x["texto"].split("\n") == ["Developments in Financial Markets", "Attendance", "Participants discussed inflation."]


def test_datas_links():
    pag = 'a href="/newsevents/pressreleases/monetary20261209a.htm" b "/monetarypolicy/fomcminutes20261028.htm" "/monetarypolicy/fomcminutes20261028.htm"'
    assert fomc_textos.datas_links(pag) == {"comunicados": ["20261209"], "atas": ["20261028"]}


def _ambiente_fed(tmp_path, monkeypatch, decisoes):
    conf = tmp_path / "fomc.json"
    conf.write_text(json.dumps({"decisoes": decisoes}), encoding="utf-8")
    monkeypatch.setattr(fomc_textos, "CONF", conf)
    monkeypatch.setattr(fomc_textos, "ARQ", tmp_path / "fomc_textos.json")
    monkeypatch.setattr(fomc_textos, "LEITURAS", tmp_path / "leituras.csv")


def test_datas_leituras_le_comunicados_e_atas(tmp_path, monkeypatch):
    _ambiente_fed(tmp_path, monkeypatch, [])
    pd.DataFrame([
        {"data": "2026-12-09", "fonte": "Fed", "foco": "EUA", "titulo": "Federal Reserve issues FOMC statement",
         "link": "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm"},
        {"data": "2026-11-18", "fonte": "Fed", "foco": "EUA", "titulo": "Minutes of the Federal Open Market Committee, October 27-28, 2026",
         "link": "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261118a.htm"},
        {"data": "2026-11-18", "fonte": "Outro", "foco": "EUA", "titulo": "Federal Reserve issues FOMC statement", "link": "https://exemplo.com/monetary20260101a.htm"},
    ]).to_csv(tmp_path / "leituras.csv", index=False)
    d = fomc_textos.datas_leituras()
    assert d["comunicados"] == {"20261209"}
    assert d["atas"] == {"20261028"}


def test_candidatos_respeitam_defasagem_da_ata(tmp_path, monkeypatch):
    _ambiente_fed(tmp_path, monkeypatch, ["2026-10-28", "2026-12-09", "2027-01-27"])
    c = fomc_textos.candidatos(date(2026, 12, 15))
    assert c["comunicados"] == ["20261028", "20261209"]      # decisão futura não entra
    assert c["atas"] == ["20261028"]                          # a de dezembro ainda não saiu


def test_coletar_so_acrescenta_e_recusa_pagina_curta(tmp_path, monkeypatch):
    _ambiente_fed(tmp_path, monkeypatch, ["2026-10-28", "2026-12-09"])
    chamadas = []

    def get(url):
        chamadas.append(url)
        if url.endswith("fomccalendars.htm"):
            return None
        if "monetary20261209a" in url:
            return COM_HTML.replace("<p>Recent", "<p>" + "x " * 400 + "</p><p>Recent")
        if "monetary20261028a" in url:
            return "<div id='article'><p>Page not found</p></div>"   # página de erro: não pode ser gravada
        return None
    r = fomc_textos.coletar(date(2026, 12, 15), get=get, pausa=0)
    assert r["novos"] == ["comunicado 2026-12-09"]
    assert any("2026-10-28" in f for f in r["falhas"])
    d = json.loads((tmp_path / "fomc_textos.json").read_text(encoding="utf-8"))
    assert list(d["comunicados"]) == ["2026-12-09"] and d["comunicados"]["2026-12-09"]["url"].startswith("https://www.federalreserve.gov/")
    # segunda execução: o que já existe não é baixado de novo nem sobrescrito
    d["comunicados"]["2026-12-09"]["texto"] = "TEXTO GUARDADO"
    (tmp_path / "fomc_textos.json").write_text(json.dumps(d), encoding="utf-8")
    chamadas.clear()
    fomc_textos.coletar(date(2026, 12, 15), get=get, pausa=0)
    assert not any("20261209" in u for u in chamadas)
    assert json.loads((tmp_path / "fomc_textos.json").read_text(encoding="utf-8"))["comunicados"]["2026-12-09"]["texto"] == "TEXTO GUARDADO"


# ------------------------------------------------------------------ fatos e regras
def _serie_diaria(n=600, inicio=10.0, passo=0.01, ultimo=None):
    idx = pd.bdate_range("2023-01-02", periods=n)
    v = inicio + passo * np.sin(np.arange(n) / 5)
    if ultimo is not None:
        v[-1] = ultimo
    return pd.Series(v, index=idx)


def test_fato_calcula_variacoes_e_z():
    s = _serie_diaria(ultimo=10.5)
    hoje = s.index[-1]
    f = research.fato(s, {"nome": "Taxa", "freq": "D", "mostrar": "bps", "unidade": "% a.a.", "fonte": "Teste"}, hoje, CONF)
    assert f["data"] == hoje.strftime("%Y-%m-%d") and f["fonte"] == "Teste" and f["tipo"] == "fato"
    assert f["var"]["dia"] == pytest.approx((10.5 - s.iloc[-2]) * 100, abs=0.01)
    assert f["z_dia"] > 2 and not f["atrasado"]
    assert research.destaque(f, CONF["regras"]).startswith("movimento do dia")


def test_fato_marca_atraso_e_nao_destaca():
    s = _serie_diaria(ultimo=10.5)
    f = research.fato(s, {"nome": "Taxa", "freq": "D", "mostrar": "bps", "unidade": "%", "fonte": "T"}, s.index[-1] + pd.Timedelta(days=30), CONF)
    assert f["atrasado"] and research.destaque(f, CONF["regras"]) is None


def test_fato_mensal_e_evento():
    m = pd.Series([1.0, 1.2, 1.5] * 50, index=pd.date_range("2014-01-01", periods=150, freq="MS"))
    f = research.fato(m, {"nome": "Inflação", "freq": "M", "mostrar": "pp", "unidade": "%", "fonte": "T"}, m.index[-1], CONF)
    assert f["var"]["1m"] == pytest.approx(0.3) and "12m" in f["var"]
    assert "em " + m.index[-1].strftime("%m/%Y") in research.frase(f)
    e = pd.Series([2.0, 2.0, 2.25, 2.25], index=pd.to_datetime(["2026-01-01", "2026-03-01", "2026-06-01", "2026-09-01"]))
    f = research.fato(e, {"nome": "Taxa do BC", "freq": "evento", "mostrar": "pp", "unidade": "% a.a.", "fonte": "T"}, pd.Timestamp("2026-12-01"), CONF)
    assert f["desde"] == "2026-06-01" and f["var"]["ultima_mudanca"] == pytest.approx(0.25)


def test_fato_sem_dados_ate_a_data():
    s = _serie_diaria()
    assert research.fato(s, {"nome": "x", "freq": "D"}, s.index[0] - pd.Timedelta(days=1), CONF) is None


def test_fmt_var_sem_menos_zero():
    assert research.fmt_var(-0.04, "pct") == "0,0%" and research.fmt_var(-0.4, "bps") == "0 bps"
    assert research.fmt_var(12.6, "bps") == "+13 bps" and research.fmt_var(-1.234, "pct") == "−1,2%"


def test_gatilhos():
    fatos = {"cambio.ptax": {"valor": 5.8, "var": {"1m": 3.5}, "atrasado": False}}
    ok, x = research.disparou({"serie": "cambio.ptax", "medida": "var_1m", "op": ">=", "valor": 3.0}, fatos)
    assert ok and x == 3.5
    assert not research.disparou({"serie": "cambio.ptax", "medida": "var_1m", "op": "<=", "valor": -3.0}, fatos)[0]
    fatos["cambio.ptax"]["atrasado"] = True
    assert not research.disparou({"serie": "cambio.ptax", "medida": "var_1m", "op": ">=", "valor": 3.0}, fatos)[0]
    assert not research.disparou({"serie": "nada.x", "medida": "nivel", "op": ">=", "valor": 1}, fatos)[0]


def test_entenda_sem_gatilho_traz_tema_de_estudo_marcado():
    out = research.entenda(CONF, {}, pd.Timestamp("2026-12-15"), [])
    assert len(out) == 1 and out[0]["disparado"] is False and out[0]["gatilho"] is None
    assert all(i["tipo"] == "hipotese" for i in out[0]["interpretacoes"])


def test_config_coerente():
    ids_areas = {a["id"] for a in CONF["areas"]}
    assert len(CONF["areas"]) == 11
    chaves = {f"{a['id']}.{i.get('id') or i.get('ql')}" for a in CONF["areas"] for i in a["indicadores"]}
    chaves |= {f"{x['area']}.{x['ql']}" for x in CONF["series_extra"]}
    for e in CONF["entenda"]:
        assert e["gatilho"]["serie"] in chaves, e["id"]
        assert set(e["evidencias"]) <= chaves, e["id"]
        assert len(e["interpretacoes"]) >= 2 and len(e["cadeia"]) >= 3
        for _, h in e["links"]:
            assert re.match(r"^[a-z]+\.html", h), h
    import quantlab
    ql = {x["id"] for x in quantlab.lista_series(None)}
    for a in CONF["areas"]:
        for i in a["indicadores"]:
            if "ql" in i:
                assert i["ql"] in ql, i
            else:
                assert i.get("fonte") and i.get("freq") in ("D", "M", "evento") and i.get("unidade"), i
    assert {"brasil", "eua", "europa", "china", "monetaria", "fiscal", "renda_fixa", "cambio", "commodities", "credito", "liquidez"} == ids_areas


def test_aulas_e_casos_do_entenda_existem():
    import academia
    ac = academia.carregar()
    aulas, casos = {a["id"] for a in ac["aulas"]}, {c["id"] for c in ac["casos"]}
    for e in CONF["entenda"]:
        assert set(e["aulas"]) <= aulas, e["id"]
        assert e.get("caso") is None or e["caso"] in casos, e["id"]


# ------------------------------------------------------------------ briefing do dia e histórico
@pytest.fixture(scope="module")
def briefing():
    return research.briefing()


def test_briefing_estrutura(briefing):
    b = briefing
    assert b["automatico"] is True and "inteligência artificial" in b["aviso"]
    assert re.match(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}$", b["gerado"]) and b["fuso"] == "horário de Brasília"
    assert [a["id"] for a in b["areas"]] == [a["id"] for a in CONF["areas"]]
    n = 0
    for a in b["areas"]:
        assert a["importa"] and a["mercados"]
        for f in a["fatos"]:
            if f.get("sem_dados"):
                continue
            n += 1
            assert f["fonte"] and re.match(r"\d{4}-\d{2}-\d{2}$", f["data"]) and f["tipo"] == "fato", f
            assert f["data"] <= b["data"], f        # nada do futuro
        for m in a["manchetes"]:
            assert m["tipo"] == "manchete" and m["fonte"]
            assert m["link"] is None or m["link"].startswith("https://")
        for ev in a["agenda"]:
            assert ev["tipo"] == "evento" and ev["data_hora"][:10] >= b["data"]
    assert n >= 30
    for e in b["entenda"]:
        assert all(i["tipo"] == "hipotese" for i in e["interpretacoes"])


def test_manchetes_recentes(briefing):
    lim = (pd.Timestamp(briefing["data"]) - pd.Timedelta(days=CONF["regras"]["manchetes_dias"])).strftime("%Y-%m-%d")
    for a in briefing["areas"]:
        assert all(m["data"] >= lim for m in a["manchetes"])


def test_salvar_so_acrescenta_versoes(tmp_path, monkeypatch, briefing):
    monkeypatch.setattr(research, "briefing", lambda hoje=None, pasta=None: dict(briefing, gerado="2026-12-15 08:00"))
    r1 = research.salvar(destino=tmp_path)
    assert r1["nova_versao"] and r1["versoes"] == 1
    monkeypatch.setattr(research, "briefing", lambda hoje=None, pasta=None: dict(briefing, gerado="2026-12-15 09:00"))
    assert research.salvar(destino=tmp_path)["nova_versao"] is False          # só mudou a hora: nada novo
    monkeypatch.setattr(research, "briefing", lambda hoje=None, pasta=None: dict(briefing, gerado="2026-12-15 19:00", destaques=["mudou"]))
    r3 = research.salvar(destino=tmp_path)
    assert r3["nova_versao"] and r3["versoes"] == 2
    d = json.loads(Path(r3["arquivo"]).read_text(encoding="utf-8"))
    assert [v["gerado"] for v in d["versoes"]] == ["2026-12-15 08:00", "2026-12-15 19:00"]   # a primeira continua lá


def test_publicar_aplica_revisao(tmp_path, monkeypatch):
    src = tmp_path / "b"
    src.mkdir()
    b = {"data": "2026-12-14", "entenda": [{"id": "dolar_alta"}, {"id": "vix"}]}
    (src / "2026-12-14.json").write_text(json.dumps({"data": "2026-12-14", "versoes": [{"briefing": b}]}), encoding="utf-8")
    monkeypatch.setattr(research, "revisao", lambda: {"notas": {"2026-12-14": ["Conferido."]}, "ocultar": {"2026-12-14": ["vix"]}})
    assert research.publicar(tmp_path / "docs", src) == 1
    x = json.loads((tmp_path / "docs" / "2026-12-14.json").read_text(encoding="utf-8"))
    assert [e["id"] for e in x["entenda"]] == ["dolar_alta"] and x["notas_editor"] == ["Conferido."] and x["n_versoes"] == 1
    assert research.arquivo(src)["datas"] == ["2026-12-14"]


def test_revisao_valida():
    r = json.loads(research.REVISAO.read_text(encoding="utf-8"))
    assert isinstance(r["notas"], dict) and isinstance(r["ocultar"], dict)
    for k in list(r["notas"]) + list(r["ocultar"]):
        assert re.match(r"\d{4}-\d{2}-\d{2}$", k)


def test_briefings_guardados_validos():
    for arq in sorted(research.ARQ_BRIEF.glob("*.json")) if research.ARQ_BRIEF.exists() else []:
        d = json.loads(arq.read_text(encoding="utf-8"))
        assert d["data"] == arq.stem and d["versoes"]
        assert all(v["briefing"]["data"] == arq.stem for v in d["versoes"])


# ------------------------------------------------------------------ bancos centrais
def test_categorias_e_resumo():
    cats = CONF["bancos_centrais"]["categorias"]
    assert "inflação" in research.categorias("A inflação acelerou e as expectativas subiram", cats)
    assert research.categorias("Texto sem palavra-chave", cats) == ["outros"]
    cmp = {"semelhanca": 0.9, "blocos": [{"tipo": "igual", "n": 3}, {"tipo": "nova", "texto": "Inflation remains elevated."},
                                         {"tipo": "alterada", "palavras": [["=", "The labor market"], ["-", "softened"], ["+", "stabilized"]]}]}
    r = research.resumo_comparacao(cmp, cats)
    assert r["n_mudancas"] == 2 and r["por_categoria"]["inflação"]["nova"] == 1
    assert r["por_categoria"]["atividade e emprego"]["alterada"] == 1


def test_media_movel():
    s = [{"pontuacao": x} for x in (0.0, 0.3, 0.6, None, 0.9)]
    assert research._media_movel(s, 3) == [0.0, 0.15, 0.3, None, None]   # janela com documento sem pontuação fica vazia


def test_bancos_centrais_com_fed(tmp_path):
    import politica_monetaria as pmod
    (tmp_path / "macro").mkdir()
    txt1 = "Inflation has eased. The Committee decided to lower the target range. Job gains have slowed."
    txt2 = "Inflation remains elevated. The Committee decided to maintain the target range. Job gains have slowed."
    (tmp_path / "macro" / "fomc_textos.json").write_text(json.dumps({"fonte": "Fed", "comunicados": {
        "2026-10-28": {"titulo": "a", "url": "https://www.federalreserve.gov/x", "texto": txt1},
        "2026-12-09": {"titulo": "b", "url": "https://www.federalreserve.gov/y", "texto": txt2}}, "atas": {}}), encoding="utf-8")
    bc = research.bancos_centrais(pm={"copom": {}}, pasta=tmp_path)
    f = bc["fed"]
    assert [x["data"] for x in f["tom"]] == ["2026-10-28", "2026-12-09"]
    assert f["tom"][1]["pontuacao"] == pmod.tom(txt2, CONF["bancos_centrais"]["lexico_fed"])["pontuacao"]
    assert f["comunicados"][1]["anterior"] == "2026-10-28" and f["comunicados"][1]["resumo"]["n_mudancas"] >= 1
    vazio = research.bancos_centrais(pm={"copom": {}}, pasta=tmp_path / "nada")
    assert vazio["fed"]["comunicados"] == []          # sem textos: seção vazia, nada inventado


def test_lexico_fed_em_ingles_e_sem_repeticao():
    lx = CONF["bancos_centrais"]["lexico_fed"]
    assert lx["aperto"] and lx["afrouxamento"] and not set(lx["aperto"]) & set(lx["afrouxamento"])


# ------------------------------------------------------------------ assistente
@pytest.fixture(scope="module")
def assistente():
    return research.assistente()


def test_consultas_completas(assistente):
    ids = [c["id"] for c in assistente["consultas"]]
    assert ids == ["ntnb_cortes", "fiscal_di", "divergencia_juros", "regimes"]
    for c in assistente["consultas"]:
        for k in ("pergunta", "resposta", "fontes", "metodologia", "periodo", "limitacoes", "palavras"):
            assert c.get(k), (c["id"], k)
        assert c["tabela"]["linhas"] and all(len(l) == len(c["tabela"]["colunas"]) for l in c["tabela"]["linhas"])
    assert len(assistente["estudos"]) >= 5 and all(e["link"].startswith("academia.html?ql=") for e in assistente["estudos"])


def test_ntnb_cortes_confere_com_conta_independente(assistente):
    import politica_monetaria as pmod
    import quantlab
    c = next(x for x in assistente["consultas"] if x["id"] == "ntnb_cortes")
    q = {x["id"]: x for x in quantlab.lista_series(None)}
    imab = q["imab"]["f"]()
    imab.index = pd.to_datetime(pd.Index(imab.index).astype(str))
    cic = [x for x in pmod.ciclos(pmod.decisoes(research.DADOS)) if x["direcao"] == "corte"]
    linha = next(l for l in c["tabela"]["linhas"] if l[0].startswith("19/10/2016"))
    x = next(x for x in cic if x["inicio"].startswith("2016-10-19"))
    v0 = imab[imab.index <= pd.Timestamp(x["inicio"])].iloc[-1]
    v1 = imab[imab.index <= pd.Timestamp(x["fim"])].iloc[-1]
    assert linha[3] == pytest.approx((v1 / v0 - 1) * 100, abs=0.06)


def test_hac_beta_recupera_inclinacao():
    rng = np.random.default_rng(1)
    x = rng.normal(size=400)
    y = 2.0 + 3.0 * x + rng.normal(scale=0.5, size=400)
    b, se, t = research._hac_beta(y, x)
    assert b == pytest.approx(3.0, abs=0.1) and se > 0 and t > 20


def test_divergencia_regra(assistente):
    c = next(x for x in assistente["consultas"] if x["id"] == "divergencia_juros")
    for l in c["tabela"]["linhas"]:
        assert l[1] is not None and l[2] is not None and np.sign(l[1]) != np.sign(l[2])


# ------------------------------------------------------------------ segurança e site
def test_sem_chaves_nem_segredos():
    for arq in (RAIZ / "scripts" / "research.py", RAIZ / "scripts" / "fomc_textos.py", RAIZ / "config" / "research.json"):
        t = arq.read_text(encoding="utf-8")
        assert not re.search(r"(api[_-]?key|secret|token|sk-[A-Za-z0-9]{10,}|ANTHROPIC|OPENAI)", t, flags=re.I), arq.name


def test_visoes_no_site():
    """Research saiu em 15/12/2026: a parte educativa foi para a Academia e os bancos centrais para a página Brasil."""
    m = (RAIZ / "scripts" / "painel_modelo.html").read_text(encoding="utf-8")
    for v, arq in (("conceitos", "academia.html"), ("assistente", "academia.html"), ("bancoscentrais", "brasil.html")):
        assert re.search(rf"\b{v}: \{{titulo:", m), v
        assert f'{v}: "{arq}"' in m, v
        assert f'<option value="{v}">' in m, v
    assert '"research.html"' not in m
