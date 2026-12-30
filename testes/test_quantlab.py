"""Testes do Quant Lab (etapa 11).

O núcleo estatístico roda no navegador (scripts/tela/avulsos/quantlab_nucleo.js). Aqui ele é executado pelo Node e comparado com
NumPy e SciPy (calculados na hora) e com valores de referência do statsmodels gravados em
testes/referencias/quantlab_statsmodels.json (gerados uma vez com statsmodels 0.15, que não é dependência do projeto).
Sem Node, os testes do núcleo são pulados; os da base de dados e da configuração rodam sempre.
"""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest
from scipy import stats

RAIZ = Path(__file__).resolve().parent.parent
NUCLEO = RAIZ / "scripts" / "tela" / "avulsos" / "quantlab_nucleo.js"
MK = RAIZ / "config" / "quantlab_mackinnon.json"
REF = json.loads((RAIZ / "testes" / "referencias" / "quantlab_statsmodels.json").read_text())
CONFIG = json.loads((RAIZ / "config" / "quantlab.json").read_text())

NODE = shutil.which("node")
precisa_node = pytest.mark.skipif(NODE is None, reason="Node não instalado")


def js(codigo: str, dados=None):
    """Roda `codigo` (que deve terminar com `return ...`) com Q = núcleo e D = dados; devolve o JSON."""
    prog = (
        f"const Q=require({json.dumps(str(NUCLEO))});Q.tabelasMacKinnon(require({json.dumps(str(MK))}));"
        "const D=JSON.parse(require('fs').readFileSync(0,'utf8'));"
        f"const f=()=>{{{codigo}}};process.stdout.write(JSON.stringify(f()));"
    )
    r = subprocess.run([NODE, "-e", prog], input=json.dumps(dados), capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


S = REF["series"]


# ---------------------------------------------------------------- estatística básica
@precisa_node
def test_descritivas_iguais_ao_numpy_scipy():
    rng = np.random.default_rng(1)
    x = rng.standard_t(4, 500).tolist()
    y = (0.6 * np.array(x) + rng.normal(size=500)).tolist()
    r = js("return {m:Q.media(D.x),s:Q.desvio(D.x),c:Q.correlacao(D.x,D.y),cv:Q.covariancia(D.x,D.y),"
           "sp:Q.spearman(D.x,D.y),q:[0.01,0.05,0.5,0.95].map(p=>Q.quantil(D.x,p)),sk:Q.assimetria(D.x),"
           "ku:Q.curtoseExcesso(D.x),jb:Q.jarqueBera(D.x),tc:Q.testeCorrelacao(Q.correlacao(D.x,D.y),500)}", {"x": x, "y": y})
    a = np.array(x)
    assert r["m"] == pytest.approx(a.mean(), rel=1e-12)
    assert r["s"] == pytest.approx(a.std(ddof=1), rel=1e-12)
    assert r["c"] == pytest.approx(np.corrcoef(x, y)[0, 1], rel=1e-12)
    assert r["cv"] == pytest.approx(np.cov(x, y)[0, 1], rel=1e-12)
    assert r["sp"] == pytest.approx(stats.spearmanr(x, y).statistic, rel=1e-12)
    assert r["q"] == pytest.approx(np.quantile(a, [0.01, 0.05, 0.5, 0.95]), rel=1e-12)
    assert r["sk"] == pytest.approx(stats.skew(a), rel=1e-10)
    assert r["ku"] == pytest.approx(stats.kurtosis(a), rel=1e-10)
    jb = stats.jarque_bera(a)
    assert r["jb"]["jb"] == pytest.approx(jb.statistic, rel=1e-10)
    assert r["jb"]["p"] == pytest.approx(jb.pvalue, rel=1e-8, abs=1e-12)
    assert r["tc"]["p"] == pytest.approx(stats.pearsonr(x, y).pvalue, rel=1e-6, abs=1e-12)


@precisa_node
def test_ausentes_nao_viram_zero():
    r = js("return {m:Q.media([1,null,3]),c:Q.correlacao([1,2,null,4,5],[2,4,9,8,10.5]),"
           "t:Q.transformar([100,null,110,121],'var'),z:Q.zscores([1,null,3])}")
    assert r["m"] == 2
    assert r["c"] == pytest.approx(np.corrcoef([1, 2, 4, 5], [2, 4, 8, 10.5])[0, 1])
    assert r["t"] == [None, None, None, pytest.approx(10.0)]  # 110 não tem anterior conhecido
    assert r["z"][1] is None


@precisa_node
def test_distribuicoes():
    pts = [(-3.2, 5), (-1.0, 12), (0.3, 30), (2.1, 200)]
    r = js("return {t:D.p.map(([x,g])=>Q.tCdf(x,g)),n:[-2.5,-1,0,1.7].map(Q.normCdf),ni:[0.001,0.05,0.5,0.975].map(Q.normInv),"
           "f:[[2.3,3,40],[0.7,5,12]].map(([x,a,b])=>Q.fCdf(x,a,b)),c:[[3.84,1],[10,4]].map(([x,g])=>Q.chi2Cdf(x,g))}", {"p": pts})
    assert r["t"] == pytest.approx([stats.t.cdf(x, g) for x, g in pts], abs=1e-10)
    assert r["n"] == pytest.approx(stats.norm.cdf([-2.5, -1, 0, 1.7]), abs=2e-7)
    assert r["ni"] == pytest.approx(stats.norm.ppf([0.001, 0.05, 0.5, 0.975]), abs=1e-8)
    assert r["f"] == pytest.approx([stats.f.cdf(2.3, 3, 40), stats.f.cdf(0.7, 5, 12)], abs=1e-10)
    assert r["c"] == pytest.approx([stats.chi2.cdf(3.84, 1), stats.chi2.cdf(10, 4)], abs=1e-10)


# ---------------------------------------------------------------- regressão
@precisa_node
def test_mqo_igual_ao_statsmodels():
    m = REF["mqo"]
    r = js("const a=Q.mqo(D.y,[D.x1,D.x2]),b=Q.mqo(D.y,[D.x1,D.x2],{nw:4});"
           "return {coef:a.coef,ep:a.ep,r2:a.r2,r2aj:a.r2aj,F:a.F,pF:a.pF,aic:a.aic,bic:a.bic,dw:a.dw,p:a.p,nw:b.ep}", m)
    assert r["coef"] == pytest.approx(m["coef"], rel=1e-9)
    assert r["ep"] == pytest.approx(m["ep"], rel=1e-9)
    assert r["r2"] == pytest.approx(m["r2"], rel=1e-9)
    assert r["r2aj"] == pytest.approx(m["r2aj"], rel=1e-9)
    assert r["F"] == pytest.approx(m["F"], rel=1e-8)
    assert r["aic"] == pytest.approx(m["aic"], rel=1e-9)
    assert r["bic"] == pytest.approx(m["bic"], rel=1e-9)
    assert r["dw"] == pytest.approx(m["dw"], rel=1e-9)
    assert r["p"] == pytest.approx(m["p"], rel=1e-6, abs=1e-12)
    assert r["nw"] == pytest.approx(m["ep_nw4"], rel=1e-9)


@precisa_node
def test_correlacao_defasada_e_movel():
    rng = np.random.default_rng(3)
    x = rng.normal(size=300)
    y = np.r_[np.zeros(2), x[:-2]] * 0.9 + rng.normal(size=300) * 0.3
    r = js("const d=Q.correlacaoDefasada(D.x,D.y,4);return {melhor:d.reduce((a,b)=>Math.abs(b.r)>Math.abs(a.r)?b:a).def,"
           "mov:Q.correlacaoMovel(D.x,D.y,60)}", {"x": x.tolist(), "y": y.tolist()})
    assert r["melhor"] == 2  # x lidera y em dois períodos
    assert r["mov"][58] is None
    assert r["mov"][59] == pytest.approx(np.corrcoef(x[:60], y[:60])[0, 1], rel=1e-10)


# ---------------------------------------------------------------- estacionariedade e cointegração
@precisa_node
@pytest.mark.parametrize("chave", sorted(REF["adf"]))
def test_adf_igual_ao_statsmodels(chave):
    nome, reg, al = chave.split("|")
    r = js(f"return Q.adf(D.x,{{reg:'{reg}',autolag:'{al.lower()}'}})", {"x": S[nome]})
    e = REF["adf"][chave]
    assert r["defasagens"] == e["defasagens"]
    assert r["nobs"] == e["nobs"]
    assert r["estatistica"] == pytest.approx(e["estatistica"], rel=1e-8)
    assert r["p"] == pytest.approx(e["p"], rel=1e-6, abs=1e-12)
    assert r["criticos"] == pytest.approx(e["criticos"], rel=1e-10)


@precisa_node
@pytest.mark.parametrize("chave", sorted(REF["kpss"]))
def test_kpss_igual_ao_statsmodels(chave):
    nome, reg = chave.split("|")
    r = js(f"return Q.kpss(D.x,{{reg:'{reg}'}})", {"x": S[nome]})
    e = REF["kpss"][chave]
    assert r["defasagens"] == e["defasagens"]
    assert r["estatistica"] == pytest.approx(e["estatistica"], rel=1e-8)


@precisa_node
@pytest.mark.parametrize("caso", ["coint", "espuria"])
def test_engle_granger_igual_ao_statsmodels(caso):
    X = "[D.x1,D.x2]" if caso == "coint" else "[D.ruido]"
    r = js(f"const e=Q.engleGranger(D.y,{X});return {{s:e.estatistica,p:e.p,c:e.criticos}}", S)
    e = REF["coint"][caso]
    assert r["s"] == pytest.approx(e["estatistica"], rel=1e-8)
    assert r["p"] == pytest.approx(e["p"], rel=1e-5, abs=1e-12)
    assert r["c"] == pytest.approx(e["criticos"], rel=1e-10)


# ---------------------------------------------------------------- PCA, risco, simulação, otimização
@precisa_node
def test_pca_igual_ao_numpy():
    rng = np.random.default_rng(5)
    f = rng.normal(size=400)
    cols = [f + rng.normal(size=400) * s for s in (0.3, 0.5, 0.8, 1.2)]
    r = js("const p=Q.pca(D.c);return {v:p.valores,e:p.explicada,c:p.cargas[0]}", {"c": [c.tolist() for c in cols]})
    z = np.column_stack([(c - c.mean()) / c.std(ddof=1) for c in cols])
    w, v = np.linalg.eigh(np.cov(z, rowvar=False))
    assert r["v"] == pytest.approx(sorted(w, reverse=True), rel=1e-9)
    assert sum(r["e"]) == pytest.approx(100)
    v1 = v[:, -1] * np.sign(v[:, -1].sum())
    assert r["c"] == pytest.approx(v1, rel=1e-7, abs=1e-9)


@precisa_node
def test_var_es_drawdown_e_kupiec():
    rng = np.random.default_rng(9)
    ret = (rng.standard_t(5, 1000) * 1.2).tolist()
    r = js("return {h:Q.var_es(D.r,{nivel:0.95}),n:Q.var_es(D.r,{nivel:0.99,metodo:'normal'}),cf:Q.var_es(D.r,{metodo:'cornish'}),"
           "dd:Q.drawdown([100,120,90,95,130,104]),k:Q.kupiec(18,250,0.95)}", {"r": ret})
    a = np.array(ret)
    q = np.quantile(a, 0.05)
    assert r["h"]["var"] == pytest.approx(-q, rel=1e-12)
    assert r["h"]["es"] == pytest.approx(-a[a <= q].mean(), rel=1e-12)
    m, s = a.mean(), a.std(ddof=1)
    assert r["n"]["var"] == pytest.approx(-(m + stats.norm.ppf(0.01) * s), rel=1e-7)
    assert r["n"]["es"] == pytest.approx(-(m - s * stats.norm.pdf(stats.norm.ppf(0.01)) / 0.01), rel=1e-6)
    assert r["cf"]["var"] > 0
    assert r["dd"]["maximo"] == pytest.approx(-25.0)
    assert r["dd"]["iRecuperacao"] == 4
    lr = -2 * (232 * np.log(0.95) + 18 * np.log(0.05) - 232 * np.log(232 / 250) - 18 * np.log(18 / 250))
    assert r["k"]["LR"] == pytest.approx(lr, rel=1e-10)
    assert r["k"]["p"] == pytest.approx(stats.chi2.sf(lr, 1), rel=1e-8)


@precisa_node
def test_monte_carlo_reprodutivel_e_coerente():
    rng = np.random.default_rng(11)
    a = (rng.normal(0.8, 4, 180)).tolist()
    b = (rng.normal(0.4, 1, 180)).tolist()
    r = js("const x=Q.monteCarlo([D.a,D.b],[0.5,0.5],{n:2000,seed:7}),y=Q.monteCarlo([D.a,D.b],[0.5,0.5],{n:2000,seed:7}),"
           "z=Q.monteCarlo([D.a,D.b],[0.5,0.5],{n:4000,seed:3,metodo:'normal'});return {x:x.mediana,y:y.mediana,p5:x.p5,p95:x.p95,"
           "zm:z.mediana,pp:x.probPerda,l:x.leque.length}", {"a": a, "b": b})
    assert r["x"] == r["y"]  # mesma semente, mesmo resultado
    assert r["p5"] < r["x"] < r["p95"]
    esperado = (1 + (np.mean(a) + np.mean(b)) / 200) ** 12
    assert r["x"] == pytest.approx(esperado, rel=0.03)
    assert r["zm"] == pytest.approx(esperado, rel=0.03)
    assert 0 <= r["pp"] <= 100 and r["l"] == 13


@precisa_node
def test_fronteira_respeita_limites_e_bate_solucao_analitica():
    mu = [8.0, 5.0, 11.0]
    S = [[100, 20, 30], [20, 25, 5], [30, 5, 400]]
    r = js("const f=Q.fronteira(D.mu,D.S,{lo:[0,0,0],hi:[1,1,0.3],rf:4});"
           "return {mv:f.minimaVariancia.w,ms:f.maxSharpe.w,pts:f.pontos.map(p=>p.w)}", {"mu": mu, "S": S})
    for w in r["pts"] + [r["mv"], r["ms"]]:
        assert sum(w) == pytest.approx(1, abs=1e-8)
        assert all(-1e-9 <= x <= 1 + 1e-9 for x in w) and w[2] <= 0.3 + 1e-9
    Si = np.linalg.inv(np.array(S, float))  # mínima variância sem limites ativos: Σ⁻¹1 / 1'Σ⁻¹1
    wmv = Si @ np.ones(3) / (np.ones(3) @ Si @ np.ones(3))
    assert all(wmv > 0) and wmv[2] < 0.3
    assert r["mv"] == pytest.approx(wmv, abs=1e-5)


@precisa_node
def test_backtest_sem_olhar_o_futuro_e_custos():
    ret = [1, -2, 3, 1, -1, 2]
    r = js("const sempre=Q.backtest(D.r,D.r.map(()=>0),D.r.map(()=>1)),"
           "futuro=Q.backtest(D.r,D.r.map(()=>0),D.r.map(x=>x>0?1:0)),"
           "custo=Q.backtest(D.r,D.r.map(()=>0),[1,0,1,0,1,0],{custoBps:100});return {s:sempre.estrategia,f:futuro.estrategia,c:custo}", {"r": ret})
    assert r["s"][0] is None  # sem sinal conhecido no primeiro período
    assert r["s"][-1] == pytest.approx(np.prod([1 + x / 100 for x in ret[1:]]))
    # o sinal de t é aplicado em t + 1: usar o sinal "perfeito" do próprio período não dá resultado perfeito
    perfeito = np.prod([1 + max(x, 0) / 100 for x in ret[1:]])
    assert r["f"][-1] < perfeito
    assert r["c"]["trocas"] == 5


@precisa_node
def test_backtest_so_comeca_quando_ha_caixa():
    r = js("return Q.backtest([1,2,3,4],[null,null,1,1],[0,0,0,0])")
    assert r["estrategia"][:2] == [None, None]  # sem CDI não vale 0%
    assert r["estrategia"][-1] == pytest.approx(1.01 ** 2)
    assert r["comprado"][-1] == pytest.approx(1.03 * 1.04)  # mesmo período para os dois
    assert r["periodos"] == 2


@precisa_node
def test_doze_meses_contados_pela_data():
    r = js("return {t:Q.transformar([100,101,102,103,110],'var12',12,['2024-03','2024-06','2024-09','2024-12','2025-03']),"
           "b:Q.transformar([1,2,9,10],'dif',12,['2024-01','2024-02','2024-05','2024-06'])}")
    assert r["t"][:4] == [None] * 4 and r["t"][4] == pytest.approx(10)  # série trimestral: 4 observações, não 12
    assert r["b"] == [None, 1, None, 1]  # não atravessa o buraco de março e abril


@precisa_node
def test_cornish_fisher_so_no_dominio_de_validade():
    r = js("const n=Array.from({length:400},(_,i)=>Q.normInv((i+.5)/400));return [Q.cornishValido(n),Q.cornishValido(n.concat([40,-5]))]")
    assert r == [True, False]


@precisa_node
def test_estudo_de_eventos_detecta_efeito_plantado():
    rng = np.random.default_rng(13)
    ret = rng.normal(0, 1, 2000)
    eventos = list(range(300, 1900, 80))
    for e in eventos:
        ret[e] += 3
    r = js("const s=Q.estudoEventos(D.r,null,D.e,{antes:3,depois:3});return {car:s.mediaCAR,t:s.tCAR,p:s.pFinal,n:s.eventos.length}",
           {"r": ret.tolist(), "e": eventos})
    assert r["n"] == len(eventos)
    assert r["car"][6] - r["car"][2] == pytest.approx(3, abs=0.8)
    assert r["p"] < 0.05


@precisa_node
def test_reamostrar_fica_com_o_ultimo_valor_do_periodo():
    r = js("return [Q.reamostrar(['2024-01-30','2024-01-31','2024-02-01','2024-02-29'],[1,2,3,null],'M'),"
           "Q.chavePeriodo('2024-06-12','W'),Q.chavePeriodo('2024-06-14','W')]")
    assert r[0] == {"datas": ["2024-01", "2024-02"], "valores": [2, 3]}
    assert r[1] == r[2] == "2024-06-14"  # semana termina na sexta


# ---------------------------------------------------------------- configuração e conteúdo educacional
CAMPOS_TUTORIAL = ["definicao", "formula", "exemplo", "aplicacao", "hipoteses", "interpretacao", "limitacoes", "erros_comuns"]


def test_cada_ferramenta_tem_tutorial_completo():
    ids = {f["id"] for f in CONFIG["ferramentas"]}
    assert len(ids) == len(CONFIG["ferramentas"])
    for f in CONFIG["ferramentas"]:
        for c in CAMPOS_TUTORIAL:
            assert len(f["tutorial"].get(c, "")) > 30, (f["id"], c)
    exigidas = {"correlacao", "correlacao_movel", "matriz_correlacao", "correlacao_defasada", "regressao", "regressao_movel",
                "distribuicao", "estacionariedade", "pca", "cointegracao", "backtest", "eventos", "montecarlo", "cenarios",
                "estresse", "var", "drawdown", "fronteira", "fatores", "regimes"}
    assert exigidas <= ids


def test_temas_especiais_explicados():
    temas = {t["id"] for t in CONFIG["temas"]}
    assert {"causalidade", "espuria", "significancia", "overfitting", "lookahead", "sobrevivencia", "periodo", "otimizacao"} <= temas
    for t in CONFIG["temas"]:
        assert len(t["texto"]) > 120, t["id"]


def test_estudos_prontos_usam_ferramentas_e_series_existentes():
    ids = {f["id"] for f in CONFIG["ferramentas"]}
    assert len(CONFIG["estudos"]) >= 7
    base = RAIZ / "docs" / "quantlab.json"
    series = set(json.loads(base.read_text())["series"]) if base.exists() else None
    for e in CONFIG["estudos"]:
        assert e["ferramenta"] in ids, e["id"]
        assert len(e["pergunta"]) > 40 and len(e["leitura"]) > 80, e["id"]
        if series is not None:
            for s in e["series"]:
                assert s in series, (e["id"], s)


def test_episodios_de_estresse_tem_datas_validas():
    for ep in CONFIG["estresse"]:
        assert ep["inicio"] < ep["fim"], ep["nome"]
        assert len(ep["descricao"]) > 40


def test_aviso_de_nao_recomendacao():
    assert "recomenda" in CONFIG["aviso_geral"].lower()
