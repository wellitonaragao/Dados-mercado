"""Probabilidades de juros (scripts/juros_prob.py): divisão entre múltiplos de 25 pontos e resumo do Copom."""
import sys

import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import juros_prob as jp  # noqa: E402


@pytest.mark.parametrize("bps, esperado", [
    (10, {0: 60.0, 25: 40.0}),        # +10 pontos = 40% de alta de 0,25 e 60% de manutenção
    (0, {0: 100.0}),
    (-25, {-25: 100.0}),
    (-30, {-50: 20.0, -25: 80.0}),
])
def test_dist_divide_entre_multiplos_de_25(bps, esperado):
    assert jp._dist(bps) == esperado
    assert sum(esperado.values()) == pytest.approx(100.0)


def test_copom_variacao_esperada_e_probabilidades():
    prob = {"colunas": ["data", "reuniao_mes", "variacao_bps", "prob"],
            "linhas": [["2026-12-18", "2027-01", 0, 70.0], ["2026-12-18", "2027-01", -25, 30.0],
                       ["2026-12-18", "2027-01", -50, 0.01]]}
    (linha,) = jp.copom(prob)
    assert linha[:2] == ["2026-12-18", "2027-01"]
    assert linha[2] == pytest.approx(-7.5)            # 0,3 × (−25)
    assert linha[4] == {0: 70.0, -25: 30.0}           # probabilidade desprezível (0,01%) fica de fora


def test_fed_ignora_coleta_sem_todos_os_contratos(tmp_path, monkeypatch):
    """24/12/2026: o Yahoo devolveu 10 de 15 contratos e a conta parou em jan/2027."""
    import pandas as pd
    meses = [f"2027-{m:02d}" for m in range(1, 9)]
    linhas = [("2026-12-22", m, 96.0) for m in ["2026-12", *meses]]
    linhas += [("2026-12-23", m, 96.0) for m in ["2026-12", *meses] if m != "2027-03"]
    arq = tmp_path / "ff.csv"
    pd.DataFrame(linhas, columns=["data", "mes", "preco"]).to_csv(arq, index=False)
    monkeypatch.setattr(jp, "ARQ_FF", arq)
    out = jp.fed(pd.Series([4.0], index=["2026-12-21"]))
    assert {x[0] for x in out} == {"2026-12-22"} and len(out) >= 4
