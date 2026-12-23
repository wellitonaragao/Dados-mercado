"""A conferência do resumo do dia barra repetição e aceita a edição publicada."""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import resumo_diario as r  # noqa: E402

IDS = {"sp500", "ust10", "brent"}
CORPO = ("A safra recorde de soja virou assunto de todos os produtores do Centro-Oeste nesta semana. "
         + "Cada cooperativa conta uma história própria sobre frete, armazém e preço pago na porteira da fazenda. " * 4
         + "\n\nO frete é outra conversa. " + "Caminhão parado custa caro e ninguém quer pagar a espera na fila do porto. " * 2
         + "\n\nQuem compra ração também sente a mudança. " + "O produtor de frango faz contas novas e espera pagar menos pelo milho nos meses seguintes. " * 3).strip()


def _ed(**k):
    return {"data": "2026-12-22", "texto": CORPO, "titulo": "A safra muda a conta da ração", "formato": "historia",
            "abertura": "Se você achou o frango caro no mercado, a explicação começa bem longe da prateleira, numa lavoura do Centro-Oeste.\n\n"
                        "Nesta edição, você vê também por que o caminhão parado virou o item mais caro da viagem e quem ganha com a espera na fila do porto.",
            "notas": [{"titulo": x, "texto": "Uma frase curta conta o que mudou, e outra diz por que isso importa para quem lê."} for x in ("O caminhão", "O porto", "O frango")],
            "atento": [{"texto": "Sai o preço do frete.", "quando": "2026-12-23"}, {"texto": "A chuva no Centro-Oeste."}],
            "numero": {"indicador": "sp500", "valor": "6%", "texto": "x"}, **k}


def _hist(n=5, texto="Texto antigo sobre outro tema qualquer.", **k):
    return [{"data": f"2026-12-{10 + i}", "texto": texto, **k} for i in range(n)]


def test_edicao_boa_passa():
    assert r.conferir(_ed(), _hist(), IDS) == []


def test_barra_formato_numero_e_abertura_repetidos():
    h = _hist(formato="historia", numero={"indicador": "sp500"}, texto="A safra boa do ano passado foi outra história.")
    e = " ".join(r.conferir(_ed(), h, IDS))
    assert "edicao.formato" in e and "número do dia" in e and "começa como outro" in e


def test_assunto_gasto_so_no_titulo_ou_em_nota():
    h = _hist(texto="O Brent subiu com o Irã no noticiário.")
    com = _ed(texto=CORPO + " O Brent subiu.")
    assert any("petróleo e Irã" in e for e in r.conferir(com, h, IDS))
    assert not any("petróleo e Irã" in e for e in r.conferir({**com, "titulo": "O petróleo volta a mandar no dia"}, h, IDS))
    assert not any("petróleo e Irã" in e for e in r.conferir(_ed(notas=[*_ed()["notas"], {"titulo": "O barril", "texto": "O Brent caiu para US$ 80, depois de passar a semana inteira acima de US$ 90."}]), h, IDS))


def test_barra_texto_copiado_e_excesso_de_numeros():
    e = " ".join(r.conferir(_ed(), [{"data": "2026-12-21", "texto": "Antes. " + CORPO}], IDS))
    assert "repetem a edição de 2026-12-21" in e
    assert any("números" in x for x in r.conferir(_ed(texto=CORPO + " Foram 1,2, 3,4, 5,6, 7,8, 9,1, 2,3, 4,5, 6,7 e 8,9."), [], IDS))


def test_newsletter_abertura_notas_e_atento():
    assert any("sem cumprimento" in e for e in r.conferir(_ed(abertura="Bom dia. " + _ed()["abertura"]), [], IDS))
    assert any("sem números" in e for e in r.conferir(_ed(abertura=_ed()["abertura"] + " Subiu 5,9%."), [], IDS))
    assert any("esta tem 1" in e for e in r.conferir(_ed(notas=_ed()["notas"][:1]), [], IDS))
    assert any("edicao.atento" in e for e in r.conferir(_ed(atento=[{"texto": "a"}, {"texto": "b"}]), [], IDS))
    e = " ".join(r.conferir(_ed(), _hist(abertura="Se você dormiu tarde", notas=[{"titulo": "O FRANGO", "texto": "x"}]), IDS))
    assert "começa como a de uma edição recente" in e and "'O frango' já foi título" in e


def test_nota_copiada_conta_como_repeticao():
    velha = {"data": "2026-12-21", "texto": "Outro assunto.", "notas": _ed()["notas"]}
    assert any("repetem a edição de 2026-12-21" in e for e in r.conferir(_ed(), [velha], IDS))


def test_datas_prazos_e_nomes_nao_contam_como_numero():
    assert r.numeros("Em 23/12, o S&P 500 e o título de 10 anos subiram 1,5% desde abril de 2025 e 27 de janeiro.") == ["1,5"]


def test_edicao_de_outro_dia_nao_vale():
    cfg = {"atualizado_em": "2026-12-22", "resumo_geral": "novo", "edicao": {"data": "2026-12-21", "titulo": "velho"}}
    assert r.edicao(cfg) == {"data": "2026-12-22", "texto": "novo"}


def test_historico_so_acrescenta_e_refaz_o_dia():
    h = _hist(2)
    novo = r.combinar(h, {"data": "2026-12-11", "texto": "refeito"})
    assert [x["data"] for x in novo] == ["2026-12-10", "2026-12-11"] and novo[1]["texto"] == "refeito"
    assert r.combinar(h, {"data": "2026-12-12", "texto": ""}) == h


def test_arquivo_de_edicoes_em_ordem():
    datas = [h["data"] for h in json.loads(r.ARQ.read_text(encoding="utf-8"))]
    assert datas == sorted(set(datas))


def test_niveis_no_tom_da_leitura():
    foco = {"id": "brasil", "titulo": "a calma que engana", "leitura": "Uma frase curta sobre o dia. " * 12}
    bom = {"mudancas": ["O juro subiu e a bolsa não ligou."] * 4, "focos": [foco]}
    assert r.conferir_niveis(bom) == []
    assert len(r.conferir_niveis({"mudancas": ["O índice foi de 5,32% para 5,38%, com 0,6% e 12,75%."] * 5, "focos": []})) == 1
    ruins = [{**foco, "titulo": "x" * 61}, {**foco, "leitura": "curta demais"}, {**foco, "leitura": foco["leitura"] + " Eu acho que sim."}, {"id": "eua", "manchete": "só a manchete"}]
    for f in ruins:
        assert len(r.conferir_niveis({**bom, "focos": [f]})) == 1, f


def test_aberturas_das_paginas(tmp_path):
    import json
    par = "Uma frase simples que conta o que mudou no dia e por que isso importa. " * 5
    (tmp_path / "analise_politica.json").write_text(json.dumps({"sintese": "\n\n".join([par] * 3), "resumo_mercado": [par] * 3}), encoding="utf-8")
    (tmp_path / "analise.json").write_text(json.dumps({"sintese": "\n\n".join([par] * 3)}), encoding="utf-8")
    assert r.conferir_paginas(tmp_path) == []
    (tmp_path / "analise.json").write_text(json.dumps({"sintese": par * 3}), encoding="utf-8")  # num bloco só
    assert len(r.conferir_paginas(tmp_path)) == 1
