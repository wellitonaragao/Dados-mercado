"""Coleta do P/L: B3 lenta não segura a coleta inteira e não apaga o cadastro."""
import sys
from datetime import date
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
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
