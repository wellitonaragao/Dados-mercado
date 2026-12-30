"""Os dados só crescem: trava depois da coleta e arquivo permanente dos negócios da B3."""
import io
import zipfile
from datetime import date

import pandas as pd
import pytest

import arquivo_b3
import trava_dados as t


def tab(*linhas, colunas=("data", "serie", "valor")):
    return pd.DataFrame(list(linhas), columns=list(colunas), dtype=str)


def test_linha_que_sumiu_volta_e_valor_revisado_fica():
    antes = tab(("2026-01-01", "a", "1"), ("2026-01-02", "a", "2"), ("2026-01-03", "a", "3"))
    depois = tab(("2026-01-02", "a", "2.5"), ("2026-01-04", "a", "4"))
    completo, sumiu = t.devolver(antes, depois)
    assert completo.valor.tolist() == ["1", "2.5", "3", "4"]
    assert len(sumiu) == 2


def test_serie_com_nome_reescrito_nao_duplica():
    col = ("codigo", "serie", "data", "valor")
    antes = tab(("1", "Nome velho", "2026-01-01", "1"), ("1", "Nome velho", "2026-01-02", "2"), colunas=col)
    depois = tab(("1", "Nome novo", "2026-01-01", "1"), ("1", "Nome novo", "2026-01-02", "2"), colunas=col)
    completo, sumiu = t.devolver(antes, depois)
    assert sumiu.empty and len(completo) == 2


def test_dia_provisorio_pode_sair_mas_o_historico_nao():
    antes = tab(("2026-01-01", "a", "1"), ("2026-12-29", "a", "0"))
    completo, _ = t.devolver(antes, tab(("2026-02-01", "a", "5")), desde="2026-12-23")
    assert completo.data.tolist() == ["2026-01-01", "2026-02-01"]


def test_excecoes_da_trava_existem():
    for nome in {*t.RETRATOS, *t.CHAVES, *t.PROVISORIOS}:
        assert (t.RAIZ / nome).exists(), nome
    for nome, k in t.CHAVES.items():
        assert set(k) <= set(pd.read_csv(t.RAIZ / nome, nrows=1).columns), nome


TEXTO = ("DataReferencia;CodigoInstrumento;AcaoAtualizacao;PrecoNegocio;QuantidadeNegociada;HoraFechamento;"
         "CodigoIdentificadorNegocio;TipoSessaoPregao;DataNegocio;CodigoParticipanteComprador;CodigoParticipanteVendedor\n"
         "2026-12-29;{c};0;13,653;33;101142309;10;1;2026-12-29;1;2\n")


def zip_b3(contrato):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr(f"29-12-2026_NEGOCIOSAVISTA_{contrato}.txt", TEXTO.format(c=contrato))
    return b.getvalue()


@pytest.fixture
def pregao(tmp_path, monkeypatch):
    monkeypatch.setattr(arquivo_b3, "BRUTOS", tmp_path)
    pasta = tmp_path / "di1" / "2026-12-29"
    pasta.mkdir(parents=True)
    (pasta / "DI1F27_2026-12-29.zip").write_bytes(zip_b3("DI1F27"))
    return pd.DataFrame({"contrato": ["DI1F27", "DI1F28"], "negocios": [1, 1]})


def test_contrato_que_falta_e_buscado_na_b3(pregao, monkeypatch):
    pedidos = []
    monkeypatch.setattr(arquivo_b3.b3_futuros, "baixar", lambda s, c, d: (pedidos.append(c), (c, zip_b3(c)))[1])
    arquivos, faltam = arquivo_b3.reunir("DI1", date(2026, 12, 29), pregao)
    assert pedidos == ["DI1F28"] and len(arquivos) == 2 and not faltam


def test_pregao_incompleto_e_acusado(pregao, monkeypatch):
    monkeypatch.setattr(arquivo_b3.b3_futuros, "baixar", lambda s, c, d: (c, None))
    assert arquivo_b3.reunir("DI1", date(2026, 12, 29), pregao)[1] == ["DI1F28"]


def test_pacote_guarda_os_textos_identicos_e_nada_e_substituido(tmp_path):
    arquivos = arquivo_b3.textos([zip_b3("DI1F27"), zip_b3("DI1F28")])
    sha = arquivo_b3.empacotar(arquivos, tmp_path / "a.zip")
    assert sha == arquivo_b3.empacotar(arquivos, tmp_path / "b.zip")
    assert arquivo_b3.textos([(tmp_path / "a.zip").read_bytes()]) == arquivos
    codigo = (t.RAIZ / "scripts" / "coleta" / "arquivo_b3.py").read_text(encoding="utf-8")
    assert "--clobber" not in codigo and '"delete' not in codigo


def test_versao_parcial_do_pregao_nao_conta_em_dobro():
    parcial = {"x_DI1F27_1828.txt": b"a"}
    assert arquivo_b3.finais(parcial) == parcial
    assert arquivo_b3.finais({**parcial, "x_DI1F27.txt": b"ab"}) == {"x_DI1F27.txt": b"ab"}
