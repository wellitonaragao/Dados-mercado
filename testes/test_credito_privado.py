"""Crédito privado (etapa 09): coletor (scripts/coleta/credito_privado.py) e cálculos da aba (scripts/contas/credito_privado_painel.py)."""
from __future__ import annotations

import io
import json
import re
import zipfile
from datetime import date

import numpy as np
import pandas as pd
import pytest

from conftest import RAIZ

import modelo_tela  # noqa: E402
import credito_privado as cp  # noqa: E402
import credito_privado_painel as cpp  # noqa: E402

CFG = json.loads((RAIZ / "config" / "credito_privado.json").read_text(encoding="utf-8"))

# Linhas reais do arquivo da ANBIMA de 11/12/2026 (formato com @), cortadas para o teste.
ARQ = """ANBIMA - Associação Brasileira das Entidades dos Mercados Financeiro e de Capitais

Código@Nome@Repac./  Venc.@Índice/ Correção@Taxa de Compra@Taxa de Venda@Taxa Indicativa@Desvio Padrão@Intervalo Indicativo Minimo@Intervalo Indicativo Máximo@PU@% PU Par / % VNE@Duration@% Reune@Referência NTN-B
AALM12@AURA ALMAS MINERACAO S.A. (*)@02/10/2030@DI + 1,6%@1,0191@0,7577@0,8781@0,0575@0,8206@0,9357@1041,356131@101,3793@485,08@5@
AEGE16@EQUIPAV SANEAMENTO S.A. (*) (**)@11/03/2034@DI + 3,9%@11,479@6,8845@9,3587@0,4442@8,9145@9,803@885,804701@85,0282@773,18@45@
ACRC21@ATLAS LUIZ CARLOS COMERCIALIZADORA DE ENERGIA S.A. (*)@15/07/2044@IPCA + 7,415%@--@--@9,5785@0,1564@9,4222@9,735@1091,668594@87,7757@1589,38@@15/05/2035
AESLA5@RGE SUL DISTRIBUIDORA DE ENERGIA S/A (*)@15/10/2033@IPCA + 6,1774%@8,0243@7,6481@7,8443@0,0837@7,7606@7,9281@1076,989167@92,6566@1227,63@@15/08/2032
BHIAA0@GRUPO CASAS BAHIA S.A. (*) (**)@28/11/2050@100% do DI@--@--@--@--@--@--@0,394719@27,75@N/D@@
AERI11@AERIS INDUSTRIA E COMERCIO DE EQUIPAMENTOS PARA GERACAO DE ENERGIA S.A@30/03/2030@DI + 3%@--@--@--@--@--@--@N/D@14,125@N/D@@
"""


@pytest.fixture
def deb():
    return cp.ler_debentures(ARQ, date(2026, 12, 11))


def test_le_o_arquivo_da_anbima_e_separa_indexadores(deb):
    assert len(deb) == 6
    assert deb.indexador.tolist() == ["DI+", "DI+", "IPCA", "IPCA", "% do DI", "DI+"]
    r = deb.set_index("codigo")
    assert r.loc["ACRC21", "taxa_indicativa"] == pytest.approx(9.5785)
    assert r.loc["ACRC21", "ref_ntnb"] == "2035-05-15"
    assert r.loc["AALM12", "pu"] == pytest.approx(1041.356131)
    assert r.loc["AALM12", "vencimento"] == "2030-10-02"
    assert r.loc["AEGE16", "emissor"] == "EQUIPAV SANEAMENTO S.A." and r.loc["AEGE16", "marcas"] == "(*)(**)"


def test_campos_ausentes_viram_vazio_e_nunca_zero(deb):
    r = deb.set_index("codigo")
    for c in ("taxa_compra", "taxa_indicativa", "duration_du"):
        assert np.isnan(r.loc["BHIAA0", c])
    assert np.isnan(r.loc["AERI11", "pu"]) and np.isnan(r.loc["ACRC21", "taxa_compra"])
    assert not (deb[cp.NUM_DEB] == 0).any().any()


def test_arquivo_sem_cabecalho_devolve_tabela_vazia():
    assert cp.ler_debentures("página de erro", date(2026, 12, 11)).empty


@pytest.mark.parametrize("rem,esperado", [("IPCA + 6,5%", "IPCA"), ("DI + 1,2%", "DI+"), ("100% do DI", "% do DI"), ("108,5% DO DI", "% do DI"),
                                          ("PREFIXADO", "Prefixado"), ("IGP-M + 8%", "IGP-M"), ("TR + 5%", "Outro")])
def test_classifica_indexador(rem, esperado):
    assert cp.indexador(rem) == esperado


def test_spread_ipca_usa_a_ntnb_de_referencia_da_mesma_data(deb):
    ntnb = pd.DataFrame({"data": ["2026-12-11", "2026-12-11", "2026-12-10"], "ref_ntnb": ["2035-05-15", "2032-08-15", "2035-05-15"],
                         "taxa_ntnb": [7.50, 7.40, 1.0]})
    s = cpp.spreads(deb, ntnb).set_index("codigo")
    assert s.loc["ACRC21", "spread"] == pytest.approx((9.5785 - 7.50) * 100)
    assert s.loc["AESLA5", "spread"] == pytest.approx((7.8443 - 7.40) * 100)
    assert s.loc["AALM12", "spread"] == pytest.approx(0.8781)  # DI+: a própria sobretaxa
    assert np.isnan(s.loc["BHIAA0", "spread"])  # % do DI fica fora
    assert s.loc["AALM12", "dur_anos"] == pytest.approx(485.08 / 252)


def test_spread_sem_ntnb_fica_vazio(deb):
    s = cpp.spreads(deb, pd.DataFrame(columns=["data", "ref_ntnb", "taxa_ntnb"])).set_index("codigo")
    assert np.isnan(s.loc["ACRC21", "spread"])


def test_dia_sem_ntnb_ainda_nao_entra_no_painel(deb):
    # 24/12/2026: as debêntures do dia saíram antes das NTN-B e o gráfico de spreads em IPCA ficou vazio
    ntnb = pd.DataFrame({"data": ["2026-12-11"], "ref_ntnb": ["2035-05-15"], "taxa_ntnb": [7.5]})
    an = pd.concat([deb, deb.assign(data="2026-12-14")])
    assert cpp.com_ntnb(an, ntnb).data.unique().tolist() == ["2026-12-11"]
    assert len(cpp.com_ntnb(an, ntnb.iloc[:0])) == len(an)


def test_faixas_de_duration_e_quantis():
    assert cpp.faixa(1.0) == "até 2 anos" and cpp.faixa(5.0) == "4 a 6 anos" and cpp.faixa(9.0) == "acima de 8 anos"
    assert cpp.faixa(float("nan")) is None
    q = cpp._quantis(pd.Series([1.0, 2.0, 3.0, 4.0, np.nan]))
    assert q["n"] == 4 and q["mediana"] == pytest.approx(2.5)
    assert cpp._quantis(pd.Series([np.nan]))["n"] == 0


def test_percentil_pede_historico_minimo():
    assert cpp.percentil(pd.Series(range(100), dtype=float), 50) == pytest.approx(51, abs=1)
    assert cpp.percentil(pd.Series([1.0, 2.0]), 2.0) is None


def _zip_ofertas(series: bool = False) -> bytes:
    antigo = pd.DataFrame({"Tipo_Ativo": ["Debêntures Simples", "Certificados de Recebíveis Imobiliários - CRI", "Ações"],
                           "Tipo_Oferta": ["Primária", "Primária", "Primária"], "Rito_Oferta": ["476", "400", "400"],
                           "Data_Registro_Oferta": ["2021-05-10", "2021-06-01", "2021-06-01"], "Data_Inicio_Oferta": ["2021-05-10", "2021-06-01", "2021-06-01"],
                           "Valor_Total": ["500000000", "100000000", "900000000"], "Nome_Emissor": ["EMPRESA A", "SECURITIZADORA B", "EMPRESA C"],
                           "CNPJ_Emissor": ["1", "2", "3"], "Modalidade_Registro": ["", "", ""], "Numero_Processo": ["a", "b", "c"], "Numero_Registro_Oferta": ["", "", ""], "Data_Encerramento_Oferta": ["", "", ""],
                           "Publico_Alvo": ["Profissionais", "Geral", "Geral"]})
    novo = pd.DataFrame({"Valor_Mobiliario": ["Debêntures", "Notas Comerciais", "Debêntures"], "Status_Requerimento": ["Oferta Encerrada", "Registro Concedido", "Oferta Cancelada"],
                         "Data_Registro": ["2026-11-03", "2026-11-04", "2026-11-05"], "Valor_Total_Registrado": ["1000000000", "50000000", "70000000"],
                         "Nome_Emissor": ["EMPRESA D", "EMPRESA E", "EMPRESA F"], "CNPJ_Emissor": ["4", "5", "6"], "Numero_Requerimento": ["x", "y", "z"],
                         "Publico_alvo": ["Investidores profissionais", "Investidores profissionais", "Público em geral"], "Titulo_incentivado": ["S", "N", "N"],
                         "Titulo_classificado_como_sustentavel": ["N", "N", "N"], "Tipo_Oferta": ["PRIMARIA", "PRIMARIA", "PRIMARIA"], "Tipo_requerimento": ["Automático", "Automático", "Automático"],
                         "Data_requerimento": ["2026-10-01", "2026-10-01", "2026-10-01"]})
    if series:  # duas séries do mesmo tamanho na mesma oferta (uma linha por série) e uma linha repetida idêntica
        antigo = pd.concat([antigo, antigo.iloc[[0]], antigo.iloc[[1]]], ignore_index=True)
        antigo["Serie"] = ["1", "Única", "", "2", "Única"]
        antigo["Ultimo_Comunicado"] = ["", "Anúncio de início", "", "", "Anúncio de encerramento"]
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("oferta_distribuicao.csv", antigo.to_csv(index=False, sep=";").encode("latin-1"))
        z.writestr("oferta_resolucao_160.csv", novo.to_csv(index=False, sep=";").encode("latin-1"))
    return b.getvalue()


def test_ofertas_juntam_as_duas_bases_e_ficam_so_com_credito_concluido():
    try:
        o = cp.ofertas_cvm(_zip_ofertas())
    except (KeyError, ValueError) as e:  # colunas mínimas do arquivo real mudaram: o teste aponta o problema
        pytest.fail(f"leitura das ofertas falhou com colunas do arquivo real: {e}")
    assert set(o.tipo) <= set(cpp.TIPOS)
    assert "EMPRESA C" not in set(o.emissor)  # ações ficam fora
    assert "EMPRESA F" not in set(o.emissor)  # oferta cancelada fica fora
    assert {"EMPRESA A", "SECURITIZADORA B", "EMPRESA D", "EMPRESA E"} <= set(o.emissor)
    assert o.loc[o.emissor == "EMPRESA D", "valor"].iloc[0] == pytest.approx(1e9)


def test_series_iguais_da_mesma_oferta_nao_viram_linhas_repetidas():
    o = cp.ofertas_cvm(_zip_ofertas(series=True))
    a = o[o.emissor == "EMPRESA A"]
    assert len(a) == 2 and set(a.serie) == {"1", "2"}
    assert not o.duplicated().any()
    assert a.valor.sum() == pytest.approx(1e9)
    assert len(o[o.emissor == "SECURITIZADORA B"]) == 1  # mesma série repetida com outro comunicado conta uma vez


def test_grava_recusa_resultado_incompleto(tmp_path, monkeypatch):
    monkeypatch.setattr(cp, "PASTA", tmp_path)
    cp._grava(pd.DataFrame({"a": range(100)}), "x.csv", 50)
    with pytest.raises(RuntimeError):
        cp._grava(pd.DataFrame({"a": range(80)}), "x.csv", 50)  # menos de 90% do anterior
    with pytest.raises(RuntimeError):
        cp._grava(pd.DataFrame({"a": range(10)}), "y.csv", 50)
    assert len(pd.read_csv(tmp_path / "x.csv")) == 100


def _zip_dfp(ano, n):
    """Arquivo da CVM com n empresas, cada uma com uma conta por demonstração."""
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for parte in ("BPA_con", "BPP_con", "DRE_con"):
            conta = next(c for p, c in cp.CONTAS_DFP if p == parte)
            linhas = [[f"{i:014d}", f"EMPRESA {i}", f"{ano}-12-31", str(i), "1", "ÚLTIMO", conta, "100", "MIL"] for i in range(n)]
            d = pd.DataFrame(linhas, columns=["CNPJ_CIA", "DENOM_CIA", "DT_REFER", "CD_CVM", "VERSAO", "ORDEM_EXERC", "CD_CONTA", "VL_CONTA", "ESCALA_MOEDA"])
            z.writestr(f"dfp_cia_aberta_{parte}_{ano}.csv", d.to_csv(index=False, sep=";").encode("latin1"))
    return type("R", (), {"content": b.getvalue()})()


def test_balancos_na_virada_do_ano(tmp_path, monkeypatch):
    """Em janeiro quase ninguém entregou: fica o exercício anterior, sem erro. Quando entregam, o novo soma e o antigo continua."""
    monkeypatch.setattr(cp, "PASTA", tmp_path)
    arq = tmp_path / "emissores_cvm.csv"
    pd.DataFrame({"ano": [2025] * 300, "cnpj": [f"{i:014d}" for i in range(300)]}).to_csv(arq, index=False)
    original = arq.read_bytes()
    for n in (10, 250):  # 250 passa do mínimo absoluto, mas ainda faltam empresas
        monkeypatch.setattr(cp, "_get", lambda url, n=n, **k: _zip_dfp(2026, n))
        cp.emissores_cvm(date(2027, 1, 1))
        assert arq.read_bytes() == original
    monkeypatch.setattr(cp, "_get", lambda url, **k: _zip_dfp(2026, 290))
    cp.emissores_cvm(date(2027, 4, 1))
    assert pd.read_csv(arq).ano.value_counts().to_dict() == {2025: 300, 2026: 290}


def test_painel_monta_sem_erro_e_sem_numeros_inventados():
    d = cpp.montar()
    assert d["cfg"]["entenda"]
    sc = d.get("secundario") or {}
    if sc:
        for r in sc["tabela"]:
            if r["n"]:
                assert r["p25"] <= r["mediana"] <= r["p75"]
    es = d.get("estoque") or {}
    if es:
        assert sum(es["por_indexador"].values()) == pytest.approx(es["valor_total_bi"], rel=0.02)
        assert 0 < es["hhi"] <= 10000


def test_config_tem_os_dez_temas_pedidos_e_enderecos_validos():
    ids = {t["id"] for t in CFG["entenda"]}
    assert {"spread", "riscos", "ratings", "instrumentos", "ig_hy", "cortes", "perda", "oas", "armadilha", "diversificacao"} <= ids
    for t in CFG["entenda"]:
        assert len(t["texto"]) > 120, t["id"]
    for f in CFG["fontes"]:
        assert f["url"].startswith("https://") or (f["status"] == "pendente" and not f["url"]), f["nome"]
        assert f["status"] in ("integrada", "pendente", "parcial"), f["nome"]
        if f["status"] != "integrada":
            assert f.get("motivo"), f["nome"]
    assert len(CFG["limitacoes"]) >= 5 and len(CFG["referencias"]) >= 5
    assert "hipot" in CFG["notas"]["simulador"].lower()


def test_simulador_nao_apresenta_probabilidade_real():
    html = modelo_tela.montar()
    i = html.index("function cpSimulador")
    trecho = html[i:html.index("function visaoCreditoPrivado")]
    assert "hipotético" in html[html.index("Simulador educacional de perda esperada"):][:400]
    assert not re.search(r"PD (de|da) (empresa|emissor) [A-Z]", trecho)
