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


def test_fonte_lenta_nao_segura_as_outras_tarefas(monkeypatch):
    """Passado o limite, a tarefa para sem gravar, mesmo tratando erro item a item e em paralelo; as outras rodam."""
    import importlib
    from concurrent.futures import ThreadPoolExecutor

    import macro
    import requests

    gravou, seguintes = [], []

    def consulta(i):
        try:
            return requests.get(f"https://exemplo.invalid/{i}")
        except Exception:  # noqa: BLE001
            return None

    def lenta():
        with ThreadPoolExecutor(2) as ex:
            gravou.append(list(ex.map(consulta, range(20))))

    for nome in ("sgs focus focus_mensal externo copom pib leiloes premio_prazo atividade_ibge calendario _global _mundo _fiscal _fiscal_divida "
                 "_economia_real _global_macro _liquidez _credito_privado _b3_participacao _bolsa_pl _indices_b3 _anbima_projecoes _leituras _calendario").split():
        monkeypatch.setattr(macro, nome, lambda *a: seguintes.append(1))
    for modulo in ("cvm_fluxos", "monetario", "cenario_prob", "resumo_diario"):
        monkeypatch.setattr(importlib.import_module(modulo), "atualizar", lambda *a: seguintes.append(1))
    monkeypatch.setattr(macro, "_politica", lenta)
    monkeypatch.setattr(requests.Session, "request", lambda self, *a, **k: "ok")

    assert macro.atualizar() == 0 and gravou == [["ok"] * 20]  # dentro do limite nada muda
    n = len(seguintes)
    monkeypatch.setattr(macro, "LIMITE_TAREFA_MIN", -1)
    assert macro.atualizar() == 1 and macro.FALHAS == ["Política (Câmara e Senado)"]
    assert len(gravou) == 1 and len(seguintes) == 2 * n
    assert requests.get("https://exemplo.invalid") == "ok"  # o limite acaba junto com a tarefa
