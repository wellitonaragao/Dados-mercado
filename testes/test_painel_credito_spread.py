"""Spread médio das debêntures, índices IDA e carteira dos fundos (CVM, CDA). Exemplos hipotéticos."""
from __future__ import annotations

import io
import sys
import zipfile
from datetime import date

import numpy as np
import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import credito_privado_painel as cpp  # noqa: E402
import fidc  # noqa: E402
import fluxo_credito as fx  # noqa: E402
import fundos_carteira as fc  # noqa: E402


def test_media_aparada_corta_as_pontas_e_pondera_pelo_valor():
    g = pd.DataFrame({"spread": [-1000.0] + [100.0] * 30 + [200.0] * 10 + [5000.0],
                      "valor_mercado_mi": [1.0] + [1.0] * 30 + [3.0] * 10 + [1.0]})
    assert cpp.media_aparada(g) == pytest.approx((30 * 100 + 30 * 200) / 60)
    assert np.isnan(cpp.media_aparada(g.head(5)))  # poucos papéis: fica sem número


def test_papel_sem_preco_na_carteira_do_ida_nao_vira_spread_negativo():
    ida = cpp.ler_ida()
    assert not ((ida.taxa_indicativa == 0) & (ida.duration_du == 0)).any()


def test_indice_do_site_tem_diferencial_e_variacao_mensal():
    d = cpp.indice_spread(cpp.ler_ida(), cpp.ler_anbima(), cpp.ntnb_por_data())
    for r in d["linhas"]:
        assert r[4] == pytest.approx(r[1] - r[2] / 100, abs=0.02)
    assert d["mensal"][0][3] is None  # o primeiro mês não tem variação
    assert d["mensal"][1][5] == pytest.approx(d["mensal"][1][4] - d["mensal"][0][4], abs=1)
    assert 90 < d["part_infra"] <= 100


@pytest.mark.parametrize("aplic,ativo,classe", [
    ("Debêntures", "Debênture simples", "corporativo"),
    ("Títulos de Crédito Privado", "Nota promissória", "corporativo"),
    ("Depósitos a prazo e outros títulos de IF", "CDB/RDB", "bancario"),
    ("Depósitos a prazo e outros títulos de IF", "Letra Financeira", "bancario"),
    ("Depósitos a prazo e outros títulos de IF", "Letra de Crédito Imobiliário", None),
    ("Ações", "Ação preferencial", "acoes"),
    ("Ações e outros TVM cedidos em empréstimo", "Ação ordinária", "acoes"),
    ("Obrigações por ações recebidas em empréstimo", "Ação ordinária", None),
    ("Ações e outros TVM cedidos em empréstimo", "", "acoes"),
    ("Certificado ou recibo de depósito de valores mobiliários", "", "acoes"),
    ("Títulos Públicos", "LFT", None),
])
def test_classifica_o_tipo_de_ativo(aplic, ativo, classe):
    assert cpp.classe_ativo(aplic, ativo) == classe


def test_participacao_desconta_cotas_de_fundos(tmp_path):
    p = tmp_path / "f.csv"
    pd.DataFrame([["2025-12", "_PL", "", 1000e9], ["2025-12", "Cotas de Fundos", "", 200e9],
                  ["2025-12", "Debêntures", "Debênture simples", 80e9], ["2025-12", "Ações", "Ação ordinária", 40e9],
                  ["2025-12", "Depósitos a prazo e outros títulos de IF", "CDB/RDB", 160e9]],
                 columns=["mes", "tp_aplic", "tp_ativo", "valor"]).to_csv(p, index=False)
    r = dict(zip(cpp.carteira_fundos(p)["colunas"], cpp.carteira_fundos(p)["linhas"][0]))
    assert (r["base_bi"], r["corporativo_pct"], r["bancario_pct"], r["acoes_pct"]) == (800, 10.0, 20.0, 5.0)


def test_soma_o_zip_do_cda_so_do_mes_pedido():
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("cda_fi_BLC_4_202512.csv", "DT_COMPTC;TP_APLIC;TP_ATIVO;VL_MERC_POS_FINAL\n"
                   "2025-12-31;Ações;Ação ordinária;10\n2025-12-31;Ações;Ação ordinária;5\n2025-11-30;Ações;Ação ordinária;99\n".encode("latin-1"))
        z.writestr("cda_fi_PL_202512.csv", "DT_COMPTC;VL_PATRIM_LIQ\n2025-12-31;100\n".encode("latin-1"))
    t = fc.somar(zipfile.ZipFile(b), "2025-12").set_index("tp_aplic").valor
    assert t["Ações"] == 15 and t["_PL"] == 100
    with pytest.raises(RuntimeError):
        fc.conferir(fc.somar(zipfile.ZipFile(b), "2025-12"), "2025-12")  # PL pequeno demais: não grava


def test_soma_do_cda_deixa_os_fundos_de_participacoes_de_fora():
    """FIP só entrega a carteira no fim do trimestre: somado, a fatia de ações saltava a cada três meses."""
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("cda_fi_BLC_4_202512.csv", "TP_FUNDO_CLASSE;DT_COMPTC;TP_APLIC;TP_ATIVO;VL_MERC_POS_FINAL\n"
                   "FI;2025-12-31;Ações;Ação ordinária;10\nCLASSES - FIP;2025-12-31;Ações;Ação ordinária;90\n".encode("latin-1"))
        z.writestr("cda_fi_PL_202512.csv", "TP_FUNDO;DT_COMPTC;VL_PATRIM_LIQ\nFI;2025-12-31;100\nFIP;2025-12-31;900\n".encode("latin-1"))
    t = fc.somar(zipfile.ZipFile(b), "2025-12").set_index("tp_aplic").valor
    assert t["Ações"] == 10 and t["_PL"] == 100


def test_baixa_poucos_meses_por_rodada_do_mais_novo_para_o_mais_antigo():
    vazio = pd.DataFrame(columns=fc.COLUNAS)
    assert fc.a_baixar(date(2026, 12, 23), vazio) == ["2026-11", "2026-10", "2026-09"]
    feito = pd.DataFrame({"mes": ["2026-11", "2026-10"], "coletado_em": ["2026-12-20", "2026-11-01"]})
    assert fc.a_baixar(date(2026, 12, 23), feito) == ["2026-10", "2026-09", "2026-08"]  # outubro venceu: baixa de novo


def test_fidc_soma_as_tabelas_do_informe_e_calcula_o_atraso(tmp_path):
    b = io.BytesIO()
    cols = {t: ["DT_COMPTC"] + [c for cs in g.values() for c in cs] for t, g in fidc.TABELAS.items()}
    with zipfile.ZipFile(b, "w") as z:
        for t, c in cols.items():
            linha = ";".join(["2026-10-31"] + ["100"] * (len(c) - 1))
            z.writestr(f"inf_mensal_fidc_tab_{t}_202610.csv", (";".join(c) + "\n" + linha + "\n" + linha + "\n").encode("latin-1"))
    t = fidc.ler(zipfile.ZipFile(b))
    r = t.iloc[0]
    assert (r.mes, r.n_fundos, r.pl, r.direitos, r.atrasados) == ("2026-10", 2, 200, 400, 400)
    p = tmp_path / "f.csv"
    pd.DataFrame([{**{k: 0 for k in fidc.COLUNAS}, "mes": "2026-09", "n_fundos": 100, "pl": 5e9, "direitos": 4e9, "atrasados": 4e8},
                  {**{k: 0 for k in fidc.COLUNAS}, "mes": "2026-10", "n_fundos": 40, "pl": 2e9, "direitos": 1e9, "atrasados": 0}]).to_csv(p, index=False)
    assert cpp.fidcs(p)["linhas"] == [["2026-09", 5.0, 4.0, 10.0, 100]]  # mês incompleto fica de fora


def _zip_fidc(mes, sem=()):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for t, g in fidc.TABELAS.items():
            c = ["DT_COMPTC"] + [c for cs in g.values() for c in cs if c not in sem]
            z.writestr(f"inf_mensal_fidc_tab_{t}_{mes.replace('-', '')}.csv", ";".join(c) + "\n" + ";".join([mes + "-28"] + ["100"] * (len(c) - 1)))
    return zipfile.ZipFile(b)


def test_fidc_coluna_de_atraso_que_so_existe_desde_2019():
    r = fidc.ler(_zip_fidc("2018-05", fidc.SO_DESDE_2019)).iloc[0]
    assert (r.direitos, r.atrasados) == (200, 100)
    with pytest.raises(RuntimeError, match="sem as colunas"):  # depois disso, coluna que some é erro
        fidc.ler(_zip_fidc("2026-05", fidc.SO_DESDE_2019))


def test_fidc_declaracao_com_erro_conhecido_fica_de_fora():
    b = io.BytesIO()
    cnpj, mes = next(iter(fidc.ERROS))
    with zipfile.ZipFile(b, "w") as z:
        for t, g in fidc.TABELAS.items():
            c = ["CNPJ_FUNDO", "DT_COMPTC"] + [c for cs in g.values() for c in cs]
            z.writestr(f"inf_mensal_fidc_tab_{t}_1.csv", "\n".join([";".join(c)] + [";".join([k, mes + "-31"] + ["100"] * (len(c) - 2)) for k in (cnpj, "1")]))
    r = fidc.ler(zipfile.ZipFile(b)).iloc[0]
    assert (r.n_fundos, r.pl, r.direitos) == (2, 100, 200)


def test_grupo_de_credito_pelo_nome_do_fundo():
    nomes = pd.Series(["ALFA RF CRÉDITO PRIVADO", "BETA RF CRED PRIV LP", "GAMA INFRA RF CRÉD PRIV", "DELTA INCENTIVADO DE INFRAESTRUTURA",
                       "EPSILON AÇÕES INFRA", "ZETA RF CURTO PRAZO", "ETA RF CP"])
    classe = pd.Series(["Renda Fixa"] * 4 + ["Ações", "Renda Fixa", "Renda Fixa"])
    assert fx.grupo_pelo_nome(nomes, classe).tolist() == [fx.CREDITO, fx.CREDITO, fx.INFRA, fx.INFRA, "Outros", "Outros", "Outros"]


def test_fluxo_mensal_soma_o_mes_e_usa_o_patrimonio_do_ultimo_dia():
    d = pd.DataFrame({"data": ["2026-10-01", "2026-10-02"], "grupo": [fx.CREDITO] * 2, "captacao": [10.0, 5.0], "resgate": [2.0, 9.0],
                      "liquida": [8.0, -4.0], "pl": [100.0, 110.0], "fundos": [3, 4]})
    r = fx.mensal(d, "2026-10").iloc[0]
    assert (r.liquida, r.pl, r.fundos, r.ultimo_dia) == (4.0, 110.0, 4, "2026-10-02")


def test_fluxo_ignora_dias_finais_incompletos():
    d = pd.DataFrame({"data": ["2026-12-01", "2026-12-02"], "grupo": [fx.CREDITO] * 2, "captacao": [10.0, 5.0], "resgate": [2.0, 9.0],
                      "liquida": [8.0, -4.0], "pl": [100.0, 40.0], "fundos": [100, 60]})
    r = fx.mensal(d, "2026-12").iloc[0]
    assert (r.liquida, r.pl, r.ultimo_dia) == (8.0, 100.0, "2026-12-01")
