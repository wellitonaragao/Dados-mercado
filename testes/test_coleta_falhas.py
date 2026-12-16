"""Falhas na coleta: contrato da B3 sem negócio e orçamento de tempo da coleta macro."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import b3_futuros  # noqa: E402


def test_contrato_nunca_negociado_vira_aviso():
    criticos, ignoraveis = b3_futuros.separar_falhas(["DAPM27"], {"DAPK27", "DAPQ28"})
    assert criticos == []
    assert ignoraveis == ["DAPM27"]


def test_contrato_ja_negociado_continua_critico():
    criticos, ignoraveis = b3_futuros.separar_falhas(["DAPK27", "DAPM27"], {"DAPK27"})
    assert criticos == ["DAPK27"]
    assert ignoraveis == ["DAPM27"]


def test_sem_historico_tudo_ignoravel():
    assert b3_futuros.separar_falhas(["DI1F27"], set()) == ([], ["DI1F27"])


def test_contratos_negociados_le_resumo_salvo():
    dap = b3_futuros.contratos_negociados("DAP")
    di1 = b3_futuros.contratos_negociados("DI1")
    assert "DAPM27" not in dap  # nunca teve negócio até 15/12/2026
    assert len(dap) > 0 and len(di1) > 0


def test_orcamento_da_coleta_macro():
    import macro
    assert not macro.sem_tempo(0, 44 * 60, 45)
    assert macro.sem_tempo(0, 46 * 60, 45)
    assert not macro.sem_tempo(0, 999 * 60, 0)  # 0 desliga o limite
