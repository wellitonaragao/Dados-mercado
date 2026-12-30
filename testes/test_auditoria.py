"""Testes da auditoria final (etapa 16): cada um cobre um problema encontrado e corrigido na revisão."""
import json
import sys

import pandas as pd

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import modelo_tela  # noqa: E402
import catalogo_series as cs  # noqa: E402


def test_tolerancia_ignora_explicacao_entre_parenteses():
    # O Focus ficava fora do controle de atraso porque a explicação tem vírgula.
    assert cs.tolerancia("semanal (dados diários, publicados às segundas)") == cs.TOLERANCIA["semanal"]
    assert cs.tolerancia("mensal (mês corrente parcial, coluna dias)") == cs.TOLERANCIA["mensal"]
    assert cs.tolerancia("diária") == cs.TOLERANCIA["diária"]


def test_tolerancia_sem_prazo_para_frequencias_misturadas_e_eventos():
    assert cs.tolerancia("diária, mensal e trimestral, conforme a série") is None
    assert cs.tolerancia("por evento") is None
    assert cs.tolerancia("irregular") is None


def test_trimestre_em_data_iso_e_em_aaaatt():
    iso = cs._data(pd.Series(["2026-03-01", "2026-06-01"]), "trimestre")
    assert iso.max() == pd.Timestamp("2026-06-01")
    ibge = cs._data(pd.Series(["202601", "202602"]), "trimestre")
    assert ibge.max() == pd.Timestamp("2026-06-01")


def test_focus_entra_no_controle_de_atraso():
    s = {x["arquivo"]: x for x in cs.situacao()}
    f = s["dados/macro/focus_anuais.csv"]
    assert f["situacao"] in ("em dia", "atrasada")
    # Um mês sem Focus novo tem de aparecer como atrasado.
    futuro = pd.Timestamp(f["ultima"]) + pd.Timedelta(days=40)
    s2 = {x["arquivo"]: x for x in cs.situacao(futuro.date())}
    assert s2["dados/macro/focus_anuais.csv"]["situacao"] == "atrasada"


def test_defasagem_da_fonte_amplia_a_folga():
    s = {x["arquivo"]: x for x in cs.situacao()}
    cat = {x["arquivo"]: x for x in json.loads((RAIZ / "config/catalogo/series.json").read_text(encoding="utf-8"))["series"]}
    tic = s["dados/global/tic_detentores.csv"]
    ult = pd.Timestamp(tic["ultima"])
    dentro = (ult + pd.Timedelta(days=cat["dados/global/tic_detentores.csv"]["defasagem_dias"] - 1)).date()
    fora = (ult + pd.Timedelta(days=cat["dados/global/tic_detentores.csv"]["defasagem_dias"] + 1)).date()
    assert {x["arquivo"]: x for x in cs.situacao(dentro)}["dados/global/tic_detentores.csv"]["situacao"] == "em dia"
    assert {x["arquivo"]: x for x in cs.situacao(fora)}["dados/global/tic_detentores.csv"]["situacao"] == "atrasada"


def test_juro_neutro_ntnb_acompanha_a_ultima_data():
    # A ANBIMA não traz a duration na coleta diária; o juro a termo parava na última data com duration gravada.
    import analises_macro as am
    t = pd.read_csv(RAIZ / "dados/anbima/titulos_publicos.csv", usecols=["data", "titulo"], dtype={"data": str})
    ultimo_mes = t[t.titulo == "NTN-B"].data.max()[:7]
    r = am.juro_neutro()
    ntnb = [x for x in r["referencias"] if x["nome"].startswith("NTN-B")][0]
    assert ntnb["data"][:7] == ultimo_mes


def test_duration_ntnb_bate_com_a_anbima():
    import macro_painel as mp
    t = pd.read_csv(RAIZ / "dados/anbima/titulos_publicos.csv", dtype={"data": str})
    t = t[(t.titulo == "NTN-B") & t.duration_anos.notna() & (t.fonte == "ANBIMA")]
    d = t.data.max()
    for _, r in t[t.data == d].iterrows():
        assert abs(mp.duration_ntnb(d, r.vencimento, r.tx_indicativa) - r.duration_anos) < 1e-3


def test_contraste_dos_textos_no_modo_claro():
    def lum(h):
        h = h.lstrip("#")
        c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

    def razao(a, b):
        x, y = sorted([lum(a), lum(b)], reverse=True)
        return (x + 0.05) / (y + 0.05)

    import re
    m = modelo_tela.montar()
    assert re.search(r"\.pill\.verde \{\s*background: var\(--pos-suave\);\s*color: var\(--pos\);", m)
    assert re.search(r"\.vg-na \{\s*color: var\(--cinza-600\);", m) and "--cinza-600: var(--texto-2)" in m
    # As cores saem das variáveis da fundação: confere os pares de texto nos dois modos.
    claro = dict(re.findall(r"--([a-z0-9-]+): (#[0-9A-Fa-f]{6})", m[m.index(":root {"):m.index('html[data-tema="escuro"] {')]))
    i = m.index('html[data-tema="escuro"] {')
    escuro = dict(re.findall(r"--([a-z0-9-]+): (#[0-9A-Fa-f]{6})", m[i:m.index("}", i)]))
    pares = [("pos", "pos-suave"), ("neg", "neg-suave"), ("alerta", "alerta-suave"), ("info", "info-suave"),
             ("violeta", "violeta-suave"), ("marca", "marca-suave"), ("texto-2", "superficie"), ("texto-3", "superficie"),
             ("texto-2", "fundo-2"), ("texto", "superficie-2"), ("marca-2", "superficie"), ("sobre-marca", "marca"),
             ("banda-texto-2", "banda-fundo")]
    for tema in (claro, escuro):
        for a, b in pares:
            assert razao(tema[a], tema[b]) >= 4.5, (a, b, tema[a], tema[b])


def test_auditoria_so_avisa_o_que_importa():
    """Atraso normal, revisão da fonte e falha de uma série só não viram alerta; valor diferente e grupo inteiro sem conferir, sim."""
    import auditoria
    base = {"grupo": "FRED", "serie": "X", "detalhe": "d"}
    res = [{**base, "status": st} for st in ("ok", "atrasado", "revisado", "aviso", "erro_fonte")]
    assert auditoria.alertas(res) == []
    res += [{**base, "status": "diferente"}, {**base, "serie": "(grupo inteiro)", "status": "erro_fonte"}]
    assert len(auditoria.alertas(res)) == 2
