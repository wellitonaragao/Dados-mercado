"""Dados que faltavam no site (22/12/2026): EUA depois do BIS, leilões pelos comunicados em PDF e nome único das séries do FRED."""
import sys
from datetime import date
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import comum  # noqa: E402
import global_macro as gm  # noqa: E402
import global_painel as gp  # noqa: E402
import macro  # noqa: E402


def test_eua_depois_do_bis_vem_do_cpi_sem_ajuste(tmp_path):
    pd.DataFrame({"pais": ["US", "BR"], "mes": ["2026-09-01", "2026-10-01"], "inflacao": [3.7, 4.6]}).to_csv(tmp_path / "inflacao_paises.csv", index=False)
    meses = ["2025-09-01", "2025-11-01", "2026-09-01", "2026-10-01", "2026-11-01"]  # out/2025 não existe
    pd.DataFrame({"codigo": "CPIAUCNS", "serie": "x", "data": meses, "valor": [300.0, 300.0, 311.0, 312.0, 309.0]}).to_csv(tmp_path / "externo_fred.csv", index=False)
    d = comum.inflacao_paises(tmp_path)
    us = d[d.pais == "US"]
    assert us.mes.tolist() == ["2026-09-01", "2026-11-01"]  # o BIS manda em set/26; out/26 não tem base de comparação
    assert us.inflacao.tolist() == [3.7, 3.0]


# texto como os comunicados "Treasury Auction Results" de 08/12/2026 (Note) e 29/10/2026 (Bill)
NOTE = """For Immediate Release: 12/08/2026
.......... Security Term 9-Year 11-Month
.......... Security Type Note
.......... Offering Amount ($) 39,000,000,000
.......... High1 4.977
.......... Allotted at High 14.77
.......... Issue Date 12/15/2026
.......... Original Issue Date 11/16/2026
.......... Primary Dealers4 0 53,979,000,000 0 1,552,000,000
.......... Direct Bidders4 0 15,130,800,000 0 8,762,800,000
.......... Indirect Bidders4 72,587,500 33,748,012,000 72,587,500 28,470,252,400
Grand Total Par Recognized 103,072,812,100 Par Awarded 39,000,052,500
5Bid-to-Cover Ratio: $103,072,812,100/$39,000,052,500 = 2.64
"""
BILL = """For Immediate Release: 10/29/2026
Security Term 28-Day
Security Type Bill
Offering Amount ($) 115,000,000,000
High1 3.910
Allotted at High 16.96
Investment4 3.976
Issue Date 11/03/2026
Original Issue Date 08/04/2026
Primary Dealers 0 209,755,000,000
Direct Bidders 775,000 15,850,000,000
Indirect Bidders 1,227,654,500 123,154,551,000
Total Par Awarded5 115,000,324,600
Primary Dealers 0 26,232,400,000
Direct Bidders 775,000 6,151,760,000
Indirect Bidders 1,227,654,500 74,948,518,000
Grand Total Par Awarded 120,859,718,900
6Bid-to-Cover Ratio: $356,427,197,600/$115,000,324,600 = 3.10
"""


def test_le_comunicado_de_note():
    x = gm.ler_resultado(NOTE)
    assert (x["auction_date"], x["security_term"], x["security_type"], x["reopening"]) == ("2026-12-08", "9-Year 11-Month", "Note", "Yes")
    assert (x["high_yield"], x["bid_to_cover_ratio"], x["offering_amt"], x["total_accepted"]) == (4.977, 2.64, 39.0, 39.0001)
    assert (x["primary_dealer_accepted"], x["direct_bidder_accepted"], x["indirect_bidder_accepted"], x["comp_accepted"]) == (1.552, 8.7628, 28.4703, 38.7851)


def test_le_comunicado_de_bill_em_quadros_separados():
    x = gm.ler_resultado(BILL)
    assert (x["security_term"], x["high_yield"], x["high_discnt_rate"], x["high_investment_rate"]) == ("4-Week", None, 3.91, 3.976)
    assert (x["total_accepted"], x["comp_accepted"]) == (120.8597, 107.3327)


# trecho como o pypdf entrega no modo "layout" (registro da coleta de 22/12): rótulo colado no valor
COLADO = """                 Department of the Treasury | Bureau of the Fiscal Service          For Immediate Release: 12/21/2026
   ...........Security Description13-Week Bill.......................
   ...........Security Term91-Day....................
   ...........Security TypeBill......................
   ...........Offering Amount ($)95,000,000,000PRICE ($)
   ...........High14.345
   ...........Allotted at High4.00
   ...........Issue Date12/24/2026
     Primary Dealers5                                  0      179,765,000,000                  0       30,924,000,000
     Direct Bidders5                             500,000       15,500,000,000            500,000        7,174,000,000
     Indirect Bidders5                     1,060,396,000       69,711,743,000      1,060,396,000       54,221,743,000
     Total Par Recognized6     267,657,803,900      Total Par Awarded6      95,000,803,900
     Grand Total      Par Recognized   275,848,623,200           Par Awarded      103,191,623,200
6Bid-to-Cover Ratio: $267,657,803,900/$95,000,803,900 = 2.82
"""


def test_le_o_texto_com_rotulo_colado():
    x = gm.ler_resultado(COLADO)
    assert (x["security_type"], x["security_term"], x["high_discnt_rate"], x["issue_date"]) == ("Bill", "13-Week", 4.345, "2026-12-24")
    assert (x["total_accepted"], x["comp_accepted"], x["indirect_bidder_accepted"], x["primary_dealer_accepted"]) == (103.1916, 92.3197, 54.2217, 30.924)


def test_comunicado_que_nao_fecha_nao_entra():
    assert gm.ler_resultado(NOTE.replace("= 2.64", "= 3.10")) is None
    x = gm.ler_resultado(NOTE.replace("0 1,552,000,000\n", "0 99,000,000,000\n"))  # compradores somam mais que o aceito
    assert "comp_accepted" not in x and x["bid_to_cover_ratio"] == 2.64


def test_base_parada_completa_com_comunicados_e_guarda_o_ja_lido(monkeypatch, tmp_path):
    linha = lambda dia, prazo: {c: None for c in gm.CAMPOS_LEILAO} | {"auction_date": dia, "security_type": "Note", "security_term": prazo, "bid_to_cover_ratio": 2.5}
    api = pd.DataFrame([linha("2026-10-15", "10-Year")])
    pd.DataFrame([linha("2026-10-15", "10-Year"), linha("2026-12-08", "3-Year")]).to_csv(tmp_path / "tesouro_leiloes.csv", index=False)
    pedidos = []
    monkeypatch.setattr(gm, "PASTA", tmp_path)
    monkeypatch.setattr(gm, "hoje_brasilia", lambda: date(2026, 12, 22))
    monkeypatch.setattr(gm, "resultados_pdf", lambda dias: pedidos.append(dias) or [linha("2026-12-10", "30-Year")])
    d = gm.completar_leiloes(api)
    assert d.auction_date.tolist() == ["2026-10-15", "2026-12-08", "2026-12-10"]
    assert (pedidos[0][0], pedidos[0][-1]) == (date(2026, 12, 22), date(2026, 12, 8))  # o incompleto fica por último
    monkeypatch.setattr(gm, "hoje_brasilia", lambda: date(2026, 10, 20))
    gm.completar_leiloes(api)
    assert len(pedidos) == 1  # base em dia: não busca comunicado


def test_dias_a_ler_pula_o_que_ja_esta_completo():
    extra = pd.DataFrame({"auction_date": ["2026-12-08", "2026-12-09"], "comp_accepted": [38.0, None]})
    d = gm.dias_a_ler(extra, date(2026, 12, 4), date(2026, 12, 22))
    assert date(2026, 12, 8) not in d and d[-1] == date(2026, 12, 9)
    assert d[0] == date(2026, 12, 22) and date(2026, 12, 7) in d


def test_quadro_de_compradores_com_pontos_e_rodape_colado():
    colado = (NOTE.replace("Primary Dealers4 0", "......Primary Dealers40").replace("Direct Bidders4 0", "......Direct Bidders4.....0")
              .replace(" 8,762,800,000\n", " 8,762,800,000......\n"))
    assert gm.ler_resultado(colado)["comp_accepted"] == 38.7851


def test_mes_com_buraco_nao_entra_no_total():
    datas = pd.Series(["2026-09-29", "2026-10-06", "2026-10-13", "2026-11-30", "2026-12-07", "2026-12-14"])
    assert gp.meses_incompletos(datas) == {pd.Timestamp("2026-10-01"), pd.Timestamp("2026-11-01")}


def test_serie_do_fred_tem_um_nome_so(tmp_path):
    f = tmp_path / "externo_fred.csv"
    pd.DataFrame({"codigo": ["WTREGEN", "WTREGEN"], "serie": ["nome antigo", macro.FRED["WTREGEN"]], "data": ["2026-10-21", "2026-10-28"], "valor": [1, 2]}).to_csv(f, index=False)
    macro._nomes_atuais(f)
    assert set(pd.read_csv(f).serie) == {macro.FRED["WTREGEN"]}
