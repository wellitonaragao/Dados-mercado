"""Retorno esperado: o Focus deixa de publicar a Selic do ano depois do último Copom; a conta usa a meta em vigor."""
import sys

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import retorno_esperado as re_  # noqa: E402


def test_sem_selic_do_ano_usa_a_meta_e_indicadores_com_horizontes_diferentes(monkeypatch):
    F = {("Selic", a): 12.0 for a in range(2027, 2032)}
    F |= {("IPCA", a): 4.0 for a in range(2026, 2031)} | {("Câmbio", a): 5.5 for a in range(2026, 2031)}
    monkeypatch.setattr(re_, "_focus", lambda: ("2026-12-11", F))
    monkeypatch.setattr(re_, "_fim_de_ano", lambda cod, ano: 13.75)
    m = re_.montar()
    assert m["anos"][0] == 2027
    assert m["ultimo_focus"] == 2030
