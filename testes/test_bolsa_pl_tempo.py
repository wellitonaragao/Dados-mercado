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
