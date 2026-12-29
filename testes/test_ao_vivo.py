"""Mercado agora – ao vivo (23/12/2026): a carteira que a página usa e as abas pedidas."""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import bolsa_painel  # noqa: E402

MODELO = (RAIZ / "scripts" / "painel_modelo.html").read_text(encoding="utf-8")


def test_carteira_viva_do_maior_para_o_menor_peso():
    c = bolsa_painel.carteira_viva()
    codigos = [a[0] for a in c]
    assert len(codigos) == len(set(codigos)) >= 50
    assert [a[3] for a in c] == sorted((a[3] for a in c), reverse=True)
    assert 99 < sum(a[3] for a in c) < 101
    assert all(a[1] and a[2] != "nan" for a in c)
    assert dict((a[0], a[2]) for a in c)["ITUB4"] == "Financeiro"


def test_pagina_ao_vivo_tem_as_onze_abas():
    bloco = MODELO[MODELO.index("const AV_ABAS = ["):]
    bloco = bloco[:bloco.index("];")]
    for aba in ("brasil", "eua", "di", "dap", "dolar", "moedas", "mundo", "calor", "destaques", "commodities", "cripto"):
        assert f'["{aba}",' in bloco, aba


def test_historico_dos_contratos_que_nao_venceram(tmp_path):
    base, saida = tmp_path / "b3", tmp_path / "mercados"
    base.mkdir()
    (base / "ajustes.csv").write_text(
        "data,contrato,vencimento,taxa_ajuste\n2020-01-02,DI1F28,2028-01-03,9\n2026-01-02,DI1F28,2028-01-03,13.5\n2026-01-05,DI1F28,2028-01-03,\n"
        "2026-01-06,DI1F28,2028-01-03,13.371\n2026-01-02,DI1F26,2026-01-05,14.9\n", encoding="utf-8")
    (base / "ajustes_dol.csv").write_text("data,contrato,vencimento,ajuste\n2026-01-06,DOLG26,2026-02-02,5511.971\n", encoding="utf-8")
    assert bolsa_painel.historico_futuros(saida, base) == ["DI1F28", "DOLG26"]  # o vencido fica fora
    # o pregão sem ajuste fica ausente e o que passa de cinco anos não entra
    assert json.loads((saida / "DI1F28.json").read_text()) == {"t0": "2026-01-02", "dd": [4], "v": [13.5, 13.371]}
    assert json.loads((saida / "DOLG26.json").read_text())["v"] == [5.51197]


def test_ajustes_recentes_diz_a_data_do_pregao_anterior(tmp_path, monkeypatch):
    import gerar_painel
    (tmp_path / "b3").mkdir()
    linhas = "data,contrato,{c}\n2026-12-23,{s},1\n2026-12-28,{s},2\n"
    (tmp_path / "b3" / "ajustes.csv").write_text(linhas.format(c="taxa_ajuste", s="DI1F28"), encoding="utf-8")
    (tmp_path / "b3" / "ajustes_dol.csv").write_text(linhas.format(c="ajuste", s="DOLF27"), encoding="utf-8")
    monkeypatch.setattr(gerar_painel, "DADOS", tmp_path)
    r = gerar_painel.ajustes_recentes()
    assert (r["d"], r["d0"], r["a"]["DI1F28"]) == ("2026-12-28", "2026-12-23", [2.0, 1.0])
