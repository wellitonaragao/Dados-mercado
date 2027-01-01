"""Coleta do P/L: B3 lenta não segura a coleta inteira e não apaga o cadastro."""
from datetime import date

import pandas as pd

import bolsa_pl  # noqa: E402

COLS = ["cod", "raiz", "codigo_cvm", "cnpj", "nome", "setor", "isin", "acoes_por_papel", "peso_pn",
        "acoes_on_b3", "acoes_pn_b3", "atualizado"]


def _arquivos(tmp_path, monkeypatch, atualizado):
    emp = pd.DataFrame([{**{c: "" for c in COLS}, "cod": c, "raiz": c[:4], "codigo_cvm": "1", "acoes_por_papel": "1",
                         "atualizado": atualizado} for c in ("AAAA3", "BBBB3")])
    emp.to_csv(tmp_path / "emp.csv", index=False)
    monkeypatch.setattr(bolsa_pl, "ARQ_EMPRESAS", tmp_path / "emp.csv")
    monkeypatch.setattr(bolsa_pl, "ARQ_PROVENTOS", tmp_path / "prov.csv")
    monkeypatch.setattr(bolsa_pl, "ARQ_EVENTOS", tmp_path / "ev.csv")
    return pd.DataFrame({"cod": ["AAAA3", "BBBB3"]})


def test_orcamento_estourado_nao_consulta_e_mantem_cadastro(tmp_path, monkeypatch):
    cart = _arquivos(tmp_path, monkeypatch, "2026-12-01")       # cadastro vencido: refazer
    chamadas = []
    monkeypatch.setattr(bolsa_pl, "_emissor", lambda r: chamadas.append(r))
    relogio = iter([0.0] + [600.0] * 10)                          # 10 minutos depois do início
    monkeypatch.setattr(bolsa_pl.time, "monotonic", lambda: next(relogio))
    emp = bolsa_pl.cadastro_e_proventos(cart, date(2026, 12, 16), orcamento_min=8)
    assert chamadas == []                                          # nenhuma chamada depois do limite
    assert sorted(emp.cod) == ["AAAA3", "BBBB3"]                   # cadastro anterior preservado


def test_emissor_sem_resposta_mantem_cadastro_ao_refazer(tmp_path, monkeypatch):
    cart = _arquivos(tmp_path, monkeypatch, "2026-12-01")
    monkeypatch.setattr(bolsa_pl, "_emissor", lambda r: None)
    emp = bolsa_pl.cadastro_e_proventos(cart, date(2026, 12, 16), orcamento_min=0)
    assert sorted(emp.cod) == ["AAAA3", "BBBB3"]


def test_unit_sem_provento_mantem_composicao(tmp_path, monkeypatch):
    """29/12/2026: a recoleta de 26/12 não achou proventos da unit da Klabin e apagou as 5 ações por unit; ela saiu do P/L."""
    emp = pd.DataFrame([{**{c: "" for c in COLS}, "cod": "KLBN11", "raiz": "KLBN", "codigo_cvm": "1", "acoes_por_papel": "5",
                         "peso_pn": "3", "atualizado": "2026-12-01"}])
    _arquivos(tmp_path, monkeypatch, "2026-12-01")
    emp.to_csv(tmp_path / "emp.csv", index=False)
    monkeypatch.setattr(bolsa_pl, "_emissor", lambda r: {"codeCVM": "1", "cashDividends": [], "numberCommonShares": "1"})
    monkeypatch.setattr(bolsa_pl, "_detalhe", lambda c: {"otherCodes": [{"code": "KLBN11", "isin": "U"}, {"code": "KLBN3", "isin": "O"}]})
    r = bolsa_pl.cadastro_e_proventos(pd.DataFrame({"cod": ["KLBN11"]}), date(2026, 12, 26), orcamento_min=0)
    assert r.acoes_por_papel.tolist() == [5.0] and r.peso_pn.tolist() == [3.0]


def test_cadastro_do_ibovespa_tem_composicao_de_todos():
    """Papel sem composição sai do P/L do índice sem que o número pareça errado."""
    e = pd.read_csv(bolsa_pl.ARQ_EMPRESAS)
    assert e.cod[e.acoes_por_papel.isna()].tolist() == []


def test_vigencia_da_carteira_muda_para_a_segunda_segunda_em_2027():
    """Aviso da B3: a partir de jan/2027 a carteira nova entra na segunda segunda-feira (11/01/2027), não mais na primeira."""
    assert bolsa_pl.inicio_vigencia(date(2027, 1, 8)) == date(2026, 9, 7)
    assert bolsa_pl.inicio_vigencia(date(2027, 1, 11)) == date(2027, 1, 11)
    assert bolsa_pl.inicio_vigencia(date(2026, 5, 4)) == date(2026, 5, 4)


def _carteira(tmp_path, monkeypatch, data):
    pd.DataFrame({"data": [data], "cod": ["AAAA3"], "nome": ["A"], "tipo": ["ON"], "part": [100.0], "qtd": [1.0], "redutor": [1.0]}).to_csv(
        tmp_path / "cart.csv", index=False)
    monkeypatch.setattr(bolsa_pl, "ARQ_CARTEIRA", tmp_path / "cart.csv")


def test_carteira_guardada_so_vale_na_mesma_vigencia_e_por_poucos_pregoes(tmp_path, monkeypatch):
    import pytest
    _carteira(tmp_path, monkeypatch, "2027-01-04")
    assert bolsa_pl.carteira_guardada("2026-12-30")[1] is True     # é a do pregão seguinte: conta de sempre
    assert bolsa_pl.carteira_guardada("2027-01-06")[1] is False    # 2 pregões depois, mesma vigência
    with pytest.raises(RuntimeError, match="atraso"):
        bolsa_pl.carteira_guardada("2027-01-08")                    # 4 pregões
    _carteira(tmp_path, monkeypatch, "2027-01-08")
    with pytest.raises(RuntimeError, match="troca"):
        bolsa_pl.carteira_guardada("2027-01-11")                    # carteira nova em 11/01


def test_b3_recusando_a_carteira_o_pl_segue_com_a_guardada(tmp_path, monkeypatch):
    """01/01/2027: a B3 passou a responder 403 à carteira do dia. Com a guardada (mesma vigência), o P/L do índice inteiro sai igual à
    conta de sempre na proporção do Ibovespa, e o que depende do peso de cada papel fica ausente."""
    real = bolsa_pl.ARQ_CARTEIRA
    c = pd.read_csv(real, dtype={"data": str})
    ult = c.data.max()
    c[c.data == ult].to_csv(tmp_path / "cart.csv", index=False)
    ib = pd.read_csv(bolsa_pl.ARQ_IBOV, index_col="data")[["^BVSP"]].dropna()
    ib = ib[ib.index < ult]
    fech = ib.index[-1]
    ib.to_csv(tmp_path / "ibov.csv")
    for nome in ("ARQ_PL", "ARQ_DETALHE", "ARQ_DY_MES"):
        monkeypatch.setattr(bolsa_pl, nome, tmp_path / f"{nome}.csv")
    monkeypatch.setattr(bolsa_pl, "ARQ_CARTEIRA", tmp_path / "cart.csv")
    monkeypatch.setattr(bolsa_pl, "ARQ_IBOV", tmp_path / "ibov.csv")
    monkeypatch.setattr(bolsa_pl, "carteira", lambda: (_ for _ in ()).throw(RuntimeError("carteira do Ibovespa não lida na B3")))
    monkeypatch.setattr(bolsa_pl, "cadastro_e_proventos", lambda *a: (_ for _ in ()).throw(AssertionError("não consulta a B3")))
    monkeypatch.setattr(bolsa_pl, "lucros_cvm", lambda *a: pd.read_csv(bolsa_pl.ARQ_LUCROS, dtype={"codigo_cvm": str}))
    # conta de sempre no fechamento anterior, com a mesma carteira
    bolsa_pl.atualizar(date.fromisoformat(ult))
    base = pd.read_csv(tmp_path / "ARQ_PL.csv", dtype={"data": str}).set_index("data")
    assert fech in base.index and (tmp_path / "ARQ_DETALHE.csv").exists()
    # agora com o fechamento do próprio dia da carteira
    (tmp_path / "ARQ_DETALHE.csv").unlink()
    ib.loc[ult] = float(ib.loc[fech, "^BVSP"]) * 1.01                # pregão novo: Ibovespa 1% acima
    ib.to_csv(tmp_path / "ibov.csv")
    bolsa_pl.atualizar(date.fromisoformat(ult))
    s = pd.read_csv(tmp_path / "ARQ_PL.csv", dtype={"data": str}).set_index("data")
    assert s.loc[ult, "data_carteira"] == ult                        # marca para a página: carteira até a data
    assert abs(s.loc[ult, "pl"] / s.loc[fech, "pl"] - 1.01) < 0.002  # mesmo lucro, valor 1% maior
    assert s.loc[ult, ["pl_sem_commodities", "pl_mediana", "peso_extremos"]].isna().all()
    assert not (tmp_path / "ARQ_DETALHE.csv").exists()               # detalhe por papel fica o da última carteira lida
