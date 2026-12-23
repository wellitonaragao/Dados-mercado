"""Setas dos Números do dia, taxa a termo da Selic, extremos em 5 anos e eventos fixos (pedidos de 23/12/2026)."""
import sys
from datetime import date

import pandas as pd

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import mundo_painel  # noqa: E402
import numeros_vertices as nv  # noqa: E402
import resumo_diario  # noqa: E402
from b3_ajustes import dolar  # noqa: E402


def _ajustes(linhas):
    return pd.DataFrame(linhas, columns=["data", "contrato", "vencimento", "taxa_ajuste", "negocios", "contratos_abertos"])


def test_di_so_janeiro_e_cada_contrato_com_o_proprio_historico():
    a = _ajustes([["2026-12-21", "DI1F28", "2028-01-01", 13.58, 10, 100], ["2026-12-22", "DI1F28", "2028-01-01", 13.53, 12, 110],
                  ["2026-12-22", "DI1J28", "2028-04-01", 13.40, 1, 5]])
    r = nv.contratos(a, nv.di_janeiro, "taxa_ajuste", "DI", "taxa", "% a.a.", 3)
    assert [(x["id"], x["rot"], x["txt"], x["var"]["d"], x["neg"]) for x in r] == [("DI1F28", "DI jan/28", "13,530%", "-5 bps", 12)]


def test_dap_um_por_ano_o_mais_liquido():
    dias = ["2026-12-21", "2026-12-22"]
    a = _ajustes([[d, c, v, 7.0, n, o] for d in dias for c, v, n, o in
                  [("DAPK35", "2035-05-15", 100, 500), ("DAPQ35", "2035-08-15", 50, 100), ("DAPK45", "2045-05-15", 1, 900)]])
    r = nv.contratos(a, nv.dap_por_ano, "taxa_ajuste", "DAP", "taxa", "% a.a.", 2)
    assert [x["id"] for x in r] == ["DAPK35"]  # o de 2045 quase não negocia e o de agosto tem menos contratos em aberto


def test_prazo_constante_interpola_entre_as_ntnb():
    d = "2026-12-22"
    t = pd.DataFrame([[d, "NTN-B", "2028-08-15", 6.0], [d, "NTN-B", "2040-08-15", 8.0]], columns=["data", "titulo", "vencimento", "tx_indicativa"])
    r = {x["id"]: x for x in nv.ntnb(t)}
    du2, du5, du40 = nv.du(d, ["2028-08-15"])[0], 5 * 252, nv.du(d, ["2040-08-15"])[0]
    assert r["prazo5"]["h"] is None and r["prazo5"]["txt"] == f"{6 + 2 * (du5 - du2) / (du40 - du2):.2f}%".replace(".", ",")
    assert "prazo20" not in r  # não extrapola além do título mais longo
    assert r["2028-08-15"]["grupo"] == "Por vencimento"


def test_dolar_le_contratos_e_ignora_opcoes():
    xml = ('<TckrSymb>DOLF27</TckrSymb><AdjstdQt Ccy="BRL">5432.1</AdjstdQt><OpnIntrst>10</OpnIntrst></PricRpt>'
           '<TckrSymb>DOLF27C005000</TckrSymb><AdjstdQt>1</AdjstdQt></PricRpt>')
    r = dolar(date(2026, 12, 22), xml)
    assert r[["contrato", "vencimento", "ajuste"]].values.tolist() == [["DOLF27", "2027-01-01", 5432.1]]


def test_selic_termo_do_ano_fecha_com_o_di():
    t = mundo_painel.selic_trajetoria()
    assert [p[0][:4] for p in t["di"]] == [p[0][:4] for p in t["mercado"][1:]] and len(t["di"]) == 4
    # compondo o primeiro termo com o contrato anterior, chega-se ao DI do contrato
    a = pd.read_csv(RAIZ / "dados" / "b3" / "ajustes.csv", usecols=["data", "contrato", "vencimento", "taxa_ajuste"], dtype={"data": str})
    g = a[a.data == t["data_curva"]].set_index("contrato")
    ano = int(t["di"][0][0][:4])
    c1, c2 = f"DI1F{ano % 100:02d}", f"DI1F{(ano + 1) % 100:02d}"
    if c1 in g.index:
        n1, n2 = mundo_painel.du(t["data_curva"], g.loc[[c1, c2]].vencimento.values)
        comp = (1 + g.taxa_ajuste[c1] / 100) ** (n1 / 252) * (1 + t["mercado"][1][1] / 100) ** ((n2 - n1) / 252)
        assert abs(comp ** (252 / n2) - (1 + t["di"][0][1] / 100)) < 1e-5


def test_evento_fixo_volta_se_a_rotina_o_tirar():
    fixos = [{"id": "juros-altos", "titulo": "Juros"}]
    assert resumo_diario.com_eventos_fixos({"eventos": [{"titulo": "Guerra"}]}, fixos)["eventos"][-1]["id"] == "juros-altos"
    novo = {"eventos": [{"id": "juros-altos", "titulo": "Juros, texto novo"}]}
    assert resumo_diario.com_eventos_fixos(novo, fixos)["eventos"] == novo["eventos"]
