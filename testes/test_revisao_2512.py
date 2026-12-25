"""Erros achados na revisão completa do site em 25/12/2026: cada um vira teste para não voltar."""
import sys
from pathlib import Path
from types import SimpleNamespace

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import bolsa_painel  # noqa: E402
import calendario  # noqa: E402
import calendario_painel as cp  # noqa: E402


def test_mes_e_12_meses_com_o_mesmo_nome_nao_se_misturam(monkeypatch, tmp_path):
    """22/12/2026: o consenso do PIB do Reino Unido em 12 meses (1,9%) ficou ao lado do resultado no trimestre (0,6%)."""
    monkeypatch.setattr(calendario, "ARQ_CAL", tmp_path / "c.csv")
    k = ["2026-12-22 04:00", "Reino Unido", "GDP"]
    ano, tri = k + ["1.9%", "1.9%", "1.8%", "2026-12-22"], k + ["0.7%", None, "0.6%", "2026-12-22"]
    outro = ["2026-12-22 10:00", "EUA", "Retail Control", "0.6%", "0.4%", None, "2026-12-21"]
    calendario._gravar(pd.DataFrame([tri[:5] + [None] + tri[6:], outro], columns=calendario.COLUNAS))
    calendario._gravar(pd.DataFrame([ano, tri, outro[:4] + [None, "0.7%", "2026-12-22"]], columns=calendario.COLUNAS))
    for linhas in ([ano, tri], [tri, ano], [ano, tri]):
        calendario._gravar(pd.DataFrame(linhas, columns=calendario.COLUNAS))
        d = pd.read_csv(calendario.ARQ_CAL).set_index("evento")
        assert d.loc["GDP", ["anterior", "consenso", "resultado"]].fillna("–").tolist() in (["1.9%", "1.9%", "1.8%"], ["0.7%", "–", "0.6%"])
    assert d.loc["Retail Control", ["consenso", "resultado"]].tolist() == ["0.4%", "0.7%"]  # consenso de antes da divulgação continua


def test_rotulos_do_pce_trimestral_e_do_ipca():
    ev = lambda e, pais="EUA", *v: SimpleNamespace(evento=e, pais=pais, anterior=v[0], consenso=None, resultado=v[1])
    assert cp.rotulo(ev("PCE Prices", "EUA", "5.0%", "2.2%")) == "Inflação PCE (trimestre, anualizada)"
    assert cp.rotulo(ev("Core PCE Prices", "EUA", "3.3%", "2.6%")) == "Núcleo do PCE (trimestre, anualizado)"
    assert cp.rotulo(ev("Mid-Month CPI", "Brasil", "4.64%", "5.08%")) == "IPCA-15 (em 12 meses)"
    assert cp.rotulo(ev("Mid-Month CPI", "Brasil", "0.22%", "0.67%")) == "IPCA-15 (no mês)"


def test_divulgacao_remarcada_aparece_uma_vez():
    base = {"pais": "Brasil", "evento": "Unemployment Rate", "anterior": "5.1%", "consenso": None, "resultado": None, "surpresa": float("nan"), "avaliacao": ""}
    d = pd.DataFrame([{**base, "data_hora": "2026-12-28 09:00", "coletado_em": "2026-12-23"}, {**base, "data_hora": "2026-12-29 09:00", "coletado_em": "2026-12-24"}])
    d["dt"] = pd.to_datetime(d.data_hora)
    assert [r[0] for r in cp.semana(d, pd.Timestamp("2026-12-24"))] == ["2026-12-29 09:00"]


def test_emergentes_e_mundo_entram_com_dividendos():
    """O Ibovespa já é de retorno total; EEM e ACWI só pelo preço ficavam em desvantagem na mesma tela."""
    m = bolsa_painel.mercado()
    p = pd.read_csv(bolsa_painel.RAIZ / "dados" / "macro" / "mercados_globais.csv", usecols=["data", "EEM"]).set_index("data").EEM.dropna()
    a, z = m["d"][0], m["d"][-1]
    assert m["eem"][-1] / m["eem"][0] > p[:z].iloc[-1] / p[:a].iloc[-1] * 1.01


def test_setor_do_quadro_ao_vivo_sai_com_virgula():
    assert not [s for _, _, s, _ in bolsa_painel.carteira_viva() if ". " in s]


def test_transformacao_dos_graficos_das_aulas_existe_no_painel():
    """Transformação desconhecida passa sem aviso na página e o gráfico sai no nível, com a linha menor achatada no zero."""
    import json
    aulas = [a for f in (bolsa_painel.RAIZ / "config" / "academia" / "aulas").glob("*.json") for a in json.loads(f.read_text(encoding="utf-8"))]
    casos = json.loads((bolsa_painel.RAIZ / "config" / "academia" / "academia.json").read_text(encoding="utf-8"))["casos"]
    gs = [a["grafico"] for a in aulas if (a.get("grafico") or {}).get("tipo") == "empirico"] + [g for c in casos for g in c.get("graficos", [])]
    assert len(gs) > 200
    assert not [g["titulo"] for g in gs if not set(g.get("tr", {}).values()) <= {"var12", "base100"} or not set(g.get("tr", {})) <= set(g["series"])]


def test_tema_da_noticia_sai_da_manchete():
    from politica import tema_noticia
    casos = {"Fachin reclama da demora de Lula para indicar ministro ao STF": "", "Comissão do Senado aprova CBS de 10,5% para 2027": "Tributos",
             "Congresso promulga emenda constitucional do ajuste fiscal": "Fiscal e orçamento", "Grupo suspeito tinha “banco de talentos”": "",
             "Senado aprova arcabouço jurídico das infraestruturas do mercado financeiro": "", "Data centers: mais do que incentivos fiscais": "Tributos",
             "Celina envia projeto para reestruturação do BRB": "Crédito e sistema financeiro"}
    assert {t: tema_noticia(t) for t in casos} == casos


def test_saldo_nao_e_ldo():
    import fiscal
    assert "Meta e arcabouço" not in fiscal._temas("Saldo da balança comercial bate recorde")
    assert "Meta e arcabouço" in fiscal._temas("Congresso aprova LDO de 2027")
