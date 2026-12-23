"""Mercado agora – ao vivo (23/12/2026): a carteira que a página usa e as abas pedidas."""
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
