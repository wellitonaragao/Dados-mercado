"""Falhas na coleta: contrato da B3 sem negócio e orçamento de tempo da coleta macro."""
import sys
from datetime import date
from pathlib import Path

import pytest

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


def test_contratos_negociados_le_resumo_salvo(tmp_path, monkeypatch):
    # amostra fixa: com o arquivo do dia, o teste quebrou em 29/12/2026, quando o DAPM27 teve o primeiro negócio
    (tmp_path / "dap").mkdir()
    (tmp_path / "dap" / "resumo_diario.csv").write_text("data,contrato\n2026-12-14,DAPK27\n2026-12-15,DAPK27\n2026-12-15,DAPQ28\n", encoding="utf-8")
    monkeypatch.setattr(b3_futuros, "DADOS", tmp_path)
    assert b3_futuros.contratos_negociados("DAP") == {"DAPK27", "DAPQ28"}
    assert b3_futuros.contratos_negociados("DI1") == set()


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
                 "_economia_real _global_macro _liquidez _credito_privado _b3_participacao _bolsa_pl _indices_b3 _anbima_projecoes _leituras _calendario _focus_extra _fed_sep _gpr").split():
        monkeypatch.setattr(macro, nome, lambda *a: seguintes.append(1))
    for modulo in ("cvm_fluxos", "monetario", "cenario_prob", "resumo_diario"):
        monkeypatch.setattr(importlib.import_module(modulo), "atualizar", lambda *a: seguintes.append(1))
    monkeypatch.setattr(macro, "_politica", lenta)
    monkeypatch.setattr(macro, "ESPERA_REPESCAGEM_S", 0)
    monkeypatch.setattr(requests.Session, "request", lambda self, *a, **k: "ok")

    assert macro.atualizar() == 0 and gravou == [["ok"] * 20]  # dentro do limite nada muda
    n = len(seguintes)
    monkeypatch.setattr(macro, "LIMITE_TAREFA_MIN", -1)
    assert macro.atualizar() == 1 and macro.FALHAS == ["Política (Câmara e Senado)"]
    assert len(gravou) == 1 and len(seguintes) == 2 * n
    assert requests.get("https://exemplo.invalid") == "ok"  # o limite acaba junto com a tarefa


def _macro_de_mentira(monkeypatch, **fontes):
    """Todas as tarefas da coleta macro viram nada, menos as dadas."""
    import importlib

    import macro
    for nome in ("sgs focus focus_mensal externo copom pib leiloes premio_prazo atividade_ibge calendario _global _mundo _fiscal _fiscal_divida "
                 "_economia_real _global_macro _liquidez _credito_privado _b3_participacao _bolsa_pl _indices_b3 _anbima_projecoes _leituras _calendario "
                 "_focus_extra _fed_sep _gpr _politica").split():
        monkeypatch.setattr(macro, nome, fontes.get(nome, lambda *a: None))
    for modulo in ("cvm_fluxos", "monetario", "cenario_prob", "resumo_diario"):
        monkeypatch.setattr(importlib.import_module(modulo), "atualizar", lambda *a: None)
    monkeypatch.setattr(macro, "ESPERA_REPESCAGEM_S", 0)
    return macro


def test_so_o_que_falhou_ganha_nova_tentativa(monkeypatch):
    chamadas = {"copom": 0, "pib": 0, "leiloes": 0}

    def fonte(nome, falhas):
        def f(*a):
            chamadas[nome] += 1
            if chamadas[nome] <= falhas:
                raise RuntimeError(f"{nome} fora do ar")
        return f

    macro = _macro_de_mentira(monkeypatch, copom=fonte("copom", 0), pib=fonte("pib", 1), leiloes=fonte("leiloes", 9))
    assert macro.atualizar() == 1 and macro.FALHAS == ["Leilões"] and "leiloes fora do ar" in macro.MOTIVOS["Leilões"]
    assert chamadas == {"copom": 1, "pib": 2, "leiloes": 2}


def test_sem_folga_de_tempo_nao_ha_nova_tentativa(monkeypatch):
    chamadas = []

    def falha(*a):
        chamadas.append(1)
        raise RuntimeError("fora do ar")

    macro = _macro_de_mentira(monkeypatch, pib=falha)
    monkeypatch.setattr(macro, "REPESCAGEM_ATE_MIN", -1)
    assert macro.atualizar() == 1 and len(chamadas) == 1


def _sgs(monkeypatch, tmp_path, falha):
    import macro

    class R:
        def json(self):
            return [{"data": "01/12/2026", "valor": "1.5"}]

    pedidos = []

    def _get(url, **kw):
        cod = int(url.split("bcdata.sgs.")[1].split("/")[0])
        pedidos.append(cod)
        if falha(cod):
            raise RuntimeError("falha ao acessar")
        return R()

    monkeypatch.setattr(macro, "PASTA", tmp_path)
    monkeypatch.setattr(macro, "SGS", {c: (f"série {c}", "M") for c in (1, 2, 3, 4, 5)})
    monkeypatch.setattr(macro, "_get", _get)
    return macro, pedidos


def test_serie_do_bcb_sem_resposta_nao_passa_em_silencio(monkeypatch, tmp_path):
    import pandas as pd
    macro, _ = _sgs(monkeypatch, tmp_path, lambda c: c == 3)
    pd.DataFrame({"codigo": [3], "serie": ["série 3"], "data": ["2026-11-01"], "valor": [9.0]}).to_csv(tmp_path / "bcb_sgs.csv", index=False)
    with pytest.raises(RuntimeError, match="1 de 5 séries"):
        macro.sgs(date(2026, 10, 20))
    x = pd.read_csv(tmp_path / "bcb_sgs.csv")
    assert x.codigo.tolist() == [1, 2, 3, 4, 5]
    assert x.valor[x.codigo == 3].item() == 9.0  # a que falhou mantém o dado anterior


def test_limite_de_tempo_nao_perde_as_series_que_ja_vieram(monkeypatch, tmp_path):
    import pandas as pd
    macro, _ = _sgs(monkeypatch, tmp_path, lambda c: False)
    normal = macro._get

    def _get(url, **kw):
        if ".4/" in url:
            raise macro.TempoEsgotado()
        return normal(url, **kw)

    monkeypatch.setattr(macro, "_get", _get)
    with pytest.raises(macro.TempoEsgotado):
        macro.sgs(date(2026, 10, 20))
    assert pd.read_csv(tmp_path / "bcb_sgs.csv").codigo.tolist() == [1, 2, 3]


def test_pagina_de_erro_com_codigo_200_e_pedida_de_novo(monkeypatch):
    import macro
    import requests
    respostas = [b"<html>erro</html>", b"[1]"]

    def get(*a, **k):
        r = requests.Response()
        r.status_code, r._content = 200, respostas.pop(0)
        return r

    monkeypatch.setattr(macro.requests, "get", get)
    monkeypatch.setattr(macro.time, "sleep", lambda s: None)
    assert macro._get("https://exemplo.test", js=True).json() == [1]


def test_bcb_fora_do_ar_para_depois_de_tres_series(monkeypatch, tmp_path):
    macro, pedidos = _sgs(monkeypatch, tmp_path, lambda c: True)
    with pytest.raises(RuntimeError, match="5 de 5 séries"):
        macro.sgs(date(2026, 10, 20))
    assert pedidos == [1, 2, 3]


def test_rotina_rebaixa_os_ultimos_pregoes_e_acusa_dia_vazio(monkeypatch):
    """O pregão de 16/12/2026 foi gravado pela metade e nunca mais conferido."""
    import rotina
    monkeypatch.setattr(rotina, "hoje_brasilia", lambda: date(2026, 12, 21))
    monkeypatch.setattr(rotina, "agora_brasilia", lambda: (19, 0))
    monkeypatch.setattr(rotina, "ja_tem", lambda base, d: base == "di1" or d.day != 15)
    monkeypatch.setattr(b3_futuros, "ja_coletado", lambda prod, d: True)
    pedidos = []
    monkeypatch.setattr(rotina, "coletar", lambda base, d: pedidos.append((base, d.day)) or base == "di1")
    assert rotina.main(["di1", "ettj"]) == 1  # a ANBIMA respondeu sem dado num dia com pregão
    assert pedidos == [("di1", 18), ("di1", 21), ("ettj", 15)]
