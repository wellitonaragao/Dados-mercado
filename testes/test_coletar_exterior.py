"""Coleta do índice 80/20: SOFR do Fed de Nova York quando o FRED recusa (403 desde 18/12/2026). Sem internet."""
import sys

import pandas as pd
import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import coletar  # noqa: E402

# Formato da API de taxas de referência do Fed de Nova York (markets.newyorkfed.org/api/rates/secured/sofr/search.json)
RESPOSTA = {"refRates": [
    {"effectiveDate": "2026-12-17", "type": "SOFR", "percentRate": 4.17, "volumeInBillions": 2900},
    {"effectiveDate": "2026-12-16", "type": "SOFR", "percentRate": 4.15, "volumeInBillions": 2850},
]}


class Resp:
    def __init__(self, dados, status=200):
        self.dados, self.status_code = dados, status

    def raise_for_status(self):
        if self.status_code >= 400:
            raise coletar.requests.HTTPError(f"{self.status_code}")

    def json(self):
        return self.dados


def test_sofr_nyfed_le_a_api_em_percentual_e_ordena(monkeypatch):
    pedidos = []
    monkeypatch.setattr(coletar.requests, "get", lambda url, **k: pedidos.append((url, k["params"])) or Resp(RESPOSTA))
    s = coletar.sofr_nyfed("2026-12-01")
    assert list(s.index) == ["2026-12-16", "2026-12-17"] and list(s.values) == [4.15, 4.17]
    assert pedidos[0][1]["startDate"] == "2026-12-01"


def test_sofr_nyfed_vazio_vira_erro(monkeypatch):
    monkeypatch.setattr(coletar.requests, "get", lambda url, **k: Resp({"refRates": []}))
    monkeypatch.setattr(coletar, "tentar", lambda f: f())
    with pytest.raises(RuntimeError):
        coletar.sofr_nyfed("2026-12-01")


def test_mesmo_valor_do_fred_nao_vira_revisao(monkeypatch):
    """Nos dias já gravados do FRED, o SOFR do Fed de NY é o mesmo número: nada de revisão; só datas novas entram."""
    salvo = pd.DataFrame({"data": ["2026-12-16"], "valor": [4.15], "fonte": ["FRED SOFR"], "data_coleta": ["2026-12-17"]})
    monkeypatch.setattr(coletar, "ler", lambda nome: salvo)
    rev = []
    novo = coletar.novas_linhas("sofr", pd.Series({"2026-12-16": 4.15, "2026-12-17": 4.17}), "NY Fed SOFR", 1e-9, rev)
    assert rev == [] and list(novo.data) == ["2026-12-17"] and set(novo.fonte) == {"NY Fed SOFR"}
