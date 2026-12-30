"""A tela dividida em arquivos (scripts/tela/) continua montando uma página só, na ordem certa."""
import re

import bibliotecas
import modelo_tela


def test_todo_arquivo_entra_uma_vez_e_na_ordem():
    m = modelo_tela.montar()
    for tipo in ("estilo", "codigo"):
        ps = modelo_tela.partes(tipo)
        assert len(ps) > 10 and all(re.fullmatch(r"\d{3}_[a-z0-9_]+\.(css|js)", p.name) for p in ps)
        assert len({p.name[:3] for p in ps}) == len(ps), "dois arquivos com o mesmo número: a ordem fica ambígua"
        onde = [m.index(p.read_text(encoding="utf-8").rstrip("\n")) for p in ps]
        assert onde == sorted(onde)
    assert "__ESTILO__" not in m and "__CODIGO__" not in m
    assert m.startswith("<!") and m.count("<style>") == 1 and m.rstrip().endswith("</html>")


def test_nome_de_funcao_nao_se_repete():
    """As partes dividem o mesmo escopo: uma função repetida apagaria a outra sem aviso."""
    nomes = [n for p in modelo_tela.partes("codigo") for n in re.findall(r"^(?:async )?function (\w+)", p.read_text(encoding="utf-8"), re.M)]
    assert not {n for n in nomes if nomes.count(n) > 1}


def test_troca_de_biblioteca_enxerga_os_icones_da_tela():
    assert {"Search", "Moon", "Maximize2"} & bibliotecas.nomes_usados()
