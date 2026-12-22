"""Sugestão de alocação por classe (scripts/alocacao_sugerida.py)."""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
import alocacao_sugerida as al  # noqa: E402

N = {"juro_real_exante": (7.8, 1, "2026-12-11", ""), "impl_3a": (6.07, 2, "2026-12-14", ""), "impl_10a": (6.77, 2, "2026-12-10", ""),
     "focus_ipca_longo": (4.0, 1, "2026-12-11", ""), "cred_aa_2a": (0.94, 2, "2026-12-11", ""), "pl_ibov": (9.31, 1, "2026-12-14", ""),
     "real_10a": (7.4, 2, "2026-12-14", ""), "cdi": (13.65, 2, "2026-12-11", "")}
RE = {"ipca": [5.32, 4.02, 4.0, 3.92, 3.92], "eua": {"ust5": 4.73, "ff": 4.14}, "datas": {"eua": "2026-12-11"}}
AN = {"atualizado_em": "2026-12-15", "ideias": {"Brasil": [
    {"classe": "Prefixados de 2 a 5 anos", "visao": "Favorável"}, {"classe": "NTN-B de até 5 anos (IMA-B 5)", "visao": "Favorável"},
    {"classe": "Crédito privado", "visao": "Cautela"}, {"classe": "Ações brasileiras", "visao": "Neutra"}]}}


def _por_classe():
    return {x["classe"]: x for x in al.montar(N, AN, RE)["linhas"]}


def test_config_valida():
    cfg = json.loads((RAIZ / "config" / "alocacao.json").read_text(encoding="utf-8"))
    for c in cfg["classes"]:
        if c.get("regra"):
            assert c["alto"] > c["baixo"], c["classe"]


def test_cdi_usa_o_juro_neutro_do_banco_central():
    neutro = json.loads((RAIZ / "config" / "referencias.json").read_text(encoding="utf-8"))["juro_neutro_real"]
    x = _por_classe()["Pós-fixado (CDI)"]
    assert x["valor"] == round(7.8 - neutro, 2) and "Banco Central" in x["numero"] and "IFI" in x["numero"]


def test_par_prefixado_ntnb_espelhado():
    L = _por_classe()
    pre, ntnb = L["Prefixado curto (até 3 anos)"], L["NTN-B curta (IMA-B 5)"]
    assert pre["sinal"] == 1 and ntnb["sinal"] == -1  # implícita bem acima do Focus: prefixado ganha da NTN-B
    assert pre["sugestao"] == "Acima" and ntnb["sugestao"] == "Neutro"  # cenário favorável aos dois


def test_dois_sinais_contra_dao_abaixo():
    assert _por_classe()["Crédito privado (CDI+)"]["sugestao"] == "Abaixo"


def test_um_sinal_so_fica_leve():
    x = _por_classe()["Prefixado longo (5 a 10 anos)"]
    assert x["visao"] is None and x["sugestao"] == "Levemente acima"


def test_sem_dado_sem_sugestao():
    x = _por_classe()["Multimercado"]
    assert x["sinal"] is None and x["sugestao"] == "Sem sugestão"


def test_numero_em_formato_brasileiro():
    assert "," in _por_classe()["Crédito privado (CDI+)"]["numero"] and "p.p." in _por_classe()["Crédito privado (CDI+)"]["numero"]
