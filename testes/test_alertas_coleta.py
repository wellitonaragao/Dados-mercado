"""Coleta vermelha só quando o dado não chegou, e cada falha diz o motivo."""
import json
import sys
from datetime import date, datetime
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import macro  # noqa: E402
import rotina  # noqa: E402
import vigia_coletas as v  # noqa: E402

HOJE = date(2026, 12, 22)


@pytest.fixture
def ambiente(monkeypatch, tmp_path):
    monkeypatch.setattr(rotina, "hoje_brasilia", lambda: HOJE)
    monkeypatch.setattr(rotina, "ARQ_PENDENCIAS", tmp_path / "pendencias.json")
    monkeypatch.setattr(rotina, "ARQ_FALHAS", tmp_path / "falhas.json")
    monkeypatch.setattr(rotina, "ja_tem", lambda base, d: d < HOJE)
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(tmp_path / "resumo.md"))

    def rodar(rodada, hora, falha=True):
        monkeypatch.setenv("RODADA", rodada)
        monkeypatch.setattr(rotina, "agora_brasilia", lambda: (hora, 0))

        def coletar(base, d):
            if falha:
                raise RuntimeError("B3 fora (HTTP 503)")
            return True

        monkeypatch.setattr(rotina, "coletar", coletar)
        return rotina.main(["ajustes_b3"])

    rodar.pendencias = lambda: json.loads((tmp_path / "pendencias.json").read_text())
    rodar.resumo = lambda: (tmp_path / "resumo.md").read_text(encoding="utf-8")
    return rodar


def test_so_a_ultima_rodada_fica_vermelha_e_o_motivo_aparece(ambiente, capsys):
    assert ambiente("fechamento", 19) == 0
    assert ambiente.pendencias() == {"fechamento": "2026-12-22"}
    assert "B3 fora (HTTP 503)" in ambiente.resumo() and "::warning" in capsys.readouterr().out
    assert ambiente("completa", 20) == 0  # a completa das 19h30 ainda não é a última
    assert ambiente.pendencias() == {"completa": "2026-12-22"}
    assert ambiente("completa", 21) == 1
    assert ambiente.pendencias() == {}
    assert "::error title=ALERTA::ajustes_b3 2026-12-22 – B3 fora (HTTP 503)" in capsys.readouterr().out


def test_rodada_que_da_certo_limpa_a_pendencia(ambiente):
    ambiente("manha", 19)
    assert ambiente.pendencias() == {"manha": "2026-12-22"}
    ambiente("manha", 19, falha=False)
    assert ambiente.pendencias() == {}


def test_falha_de_outro_dia_fica_vermelha_em_qualquer_rodada(ambiente, monkeypatch):
    monkeypatch.setattr(rotina, "ja_tem", lambda base, d: d.day != 21)
    assert ambiente("fechamento", 19) == 1


def test_sgs_de_manha_so_avisa_e_alerta_se_ja_falhou_ontem(ambiente, monkeypatch):
    monkeypatch.setattr(macro, "atualizar", lambda: 1)
    monkeypatch.setattr(macro, "FALHAS", ["SGS"])
    monkeypatch.setattr(macro, "MOTIVOS", {"SGS": "SGS sem resposta"})
    monkeypatch.setenv("RODADA", "manha")
    monkeypatch.setattr(rotina, "agora_brasilia", lambda: (9, 0))
    assert rotina.main(["macro"]) == 0
    rotina.ARQ_FALHAS.write_text(json.dumps({"SGS": ["2026-12-21"]}))
    assert rotina.main(["macro"]) == 1
    assert "SGS sem resposta" in ambiente.resumo()


def test_falha_so_de_aviso_tambem_pede_nova_rodada(ambiente, monkeypatch):
    monkeypatch.setattr(macro, "atualizar", lambda: 1)
    monkeypatch.setattr(macro, "FALHAS", ["Liquidez global"])
    monkeypatch.setattr(macro, "MOTIVOS", {"Liquidez global": "USDA sem resposta"})
    monkeypatch.setenv("RODADA", "completa")
    monkeypatch.setattr(rotina, "agora_brasilia", lambda: (21, 40))
    assert rotina.main(["macro"]) == 0  # primeira falha: aviso, sem e-mail
    assert ambiente.pendencias() == {"completa": "2026-12-22"}  # mas o relógio roda de novo uma hora depois


def test_motivo_de_fonte_composta_vem_do_texto_impresso():
    m = macro._motivo(RuntimeError("uma ou mais fontes fiscais falharam (ver acima)"), "  Tesouro: ok\n  ERRO IFI: HTTP 503\n")
    assert m.endswith(": ERRO IFI: HTTP 503") and "ver acima" not in m


def test_exterior_tenta_de_novo_antes_de_alertar(monkeypatch, tmp_path):
    coletar = pytest.importorskip("coletar")
    monkeypatch.setattr(coletar, "DADOS", tmp_path)
    monkeypatch.setattr(coletar, "RAIZ", tmp_path)
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    monkeypatch.delenv("GITHUB_STEP_SUMMARY", raising=False)
    assert coletar.falha_de_download(RuntimeError("Read timed out")) == 0
    assert coletar.falha_de_download(RuntimeError("Read timed out")) == 2
    assert "Read timed out" in (tmp_path / "erro_coleta.txt").read_text(encoding="utf-8")


def test_vigia_repete_a_rodada_que_deixou_pendencia():
    agora = datetime(2026, 12, 21, 8, 50, tzinfo=v.BRT)
    ok = {"criada": agora.replace(minute=31), "modo": "manha", "estado": "ok"}
    base = {"noticias.yml": [{**ok, "modo": ""}], "leituras-textos.yml": [{**ok, "criada": agora.replace(hour=5, minute=30)}],
            v.DIARIA: [{**ok, "criada": datetime(2026, 12, 18, 21, 35, tzinfo=v.BRT), "modo": "completa"}, ok]}
    pend = {v.DIARIA: {"manha": "2026-12-21"}}
    assert v.decidir(agora, base) == []
    assert v.decidir(agora, base, pend) == []  # a nova tentativa espera uma hora
    depois = agora.replace(hour=9, minute=40)
    base["noticias.yml"] = [{**ok, "criada": depois, "modo": ""}]
    assert v.decidir(depois, base, pend) == [(v.DIARIA, "manha")]
    base[v.DIARIA].append(ok)  # só mais uma tentativa
    assert v.decidir(depois, base, pend) == []
