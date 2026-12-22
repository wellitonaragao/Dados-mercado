"""Texto da página Política contra o que andou no Congresso depois dele."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from gerar_painel import andou_depois  # noqa: E402

POL = {"propostas": [
    {"id": "1", "item": "PLP 226/2025", "casa": "Câmara", "situacao": "Aguardando Envio ao Senado Federal", "passos": [],
     "eventos": [{"data": "2026-12-21", "passo": "Votação no Plenário"}]},
    {"id": "2", "item": "PLP 45/2026", "casa": "Senado", "situacao": "APROVADA", "eventos": [{"data": "2026-12-16"}],
     "passos": [{"data": "2026-12-21", "passo": "Anexado o texto revisado."}]},
    {"id": "3", "item": "PL 9/2026", "casa": "Senado", "situacao": "SANCIONADA", "eventos": [], "passos": [{"data": "2026-12-22", "passo": "SANCIONADA. LEI"}]}]}


def test_so_entra_o_que_andou_de_verdade_depois_do_texto():
    projetos = [{"id": "1"}, {"id": "2"}]
    assert andou_depois(POL, {"atualizado_em": "2026-12-21", "projetos": projetos}) == [["PLP 226/2025", "Câmara", "2026-12-21", "Aguardando Envio ao Senado Federal"]]
    assert andou_depois(POL, {"atualizado_em": "2026-12-22", "projetos": projetos}) == []
    assert andou_depois(POL, {"atualizado_em": "2026-12-22", "projetos": [{"id": "3"}]})[0][0] == "PL 9/2026"
    assert andou_depois(POL, {}) == []


def test_acha_o_projeto_na_outra_casa_e_o_segundo_do_cartao():
    projetos = [{"id": "2579088", "item": "PL 4.632/2020 e PLP 226/2025"}, {"id": "175870", "item": "MP 1.393/2026"}]
    voto = lambda i, item, casa: {"id": i, "item": item, "casa": casa, "situacao": "", "passos": [], "eventos": [{"data": "2027-02-03"}]}  # noqa: E731
    pol = {"propostas": [voto("999", "PLP 226/2025", "Senado"), voto("888", "PL 4632/2020", "Câmara"), voto("777", "MPV 1393/2026", "Câmara"), voto("666", "PL 226/2025", "Câmara")]}
    assert [x[0] for x in andou_depois(pol, {"atualizado_em": "2027-02-02", "projetos": projetos})] == ["PLP 226/2025", "PL 4.632/2020", "MP 1.393/2026"]
