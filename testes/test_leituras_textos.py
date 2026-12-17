"""Textos das leituras oficiais para a tarefa do resumo (scripts/leituras_textos.py), sem rede."""
import json
import sys
from pathlib import Path
from types import SimpleNamespace

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import leituras_textos as lt  # noqa: E402

PARAG = "O comitê avaliou que o cenário segue exigindo cautela na condução da política monetária. " * 3
PAGINA = f"""<html><head><title>Discurso</title>
<meta property="og:title" content="Discurso do presidente"><meta name="description" content="Resumo curto">
</head><body><nav><p>{'Menu do site com muitos links e itens de navegação ' * 2}</p></nav>
<article><h2>Inflação e juros no horizonte relevante</h2><p>{PARAG}</p><p>{PARAG}</p><p>{PARAG}</p>
<p>curto</p><script>var x = "não é texto";</script></article>
<footer><p>{'Rodapé com direitos e contato do órgão oficial ' * 2}</p></footer></body></html>"""


def test_extrair_fica_com_o_artigo_sem_menu_nem_rodape():
    r = lt.extrair(PAGINA)
    assert r["titulo_pagina"] == "Discurso do presidente"
    assert r["descricao"] == "Resumo curto"
    assert "Inflação e juros" in r["texto"]
    assert r["texto"].count(PARAG.strip()) == 1          # parágrafo repetido entra uma vez
    assert "Menu do site" not in r["texto"] and "Rodapé" not in r["texto"]
    assert "não é texto" not in r["texto"] and "curto" not in r["texto"]


def test_selecionar_so_fontes_oficiais_e_desde_a_data(tmp_path, monkeypatch):
    csv = tmp_path / "leituras.csv"
    csv.write_text(
        "data,fonte,foco,titulo,link,trecho,coletado_em\n"
        "2026-12-16,Fed – discursos,EUA,Discurso,https://www.federalreserve.gov/a,,2026-12-16\n"
        "2026-12-17,BCE,Resto do mundo,Decisão,https://www.ecb.europa.eu/b,,2026-12-17\n"
        "2026-12-17,Valor Econômico,Brasil,Notícia,https://valor.globo.com/c,,2026-12-17\n"
        "2026-12-17,FGV IBRE – Blog,Brasil,Artigo,https://blogdoibre.fgv.br/d,,2026-12-17\n"
        "2026-12-10,BIS – discursos,,Antigo,https://www.bis.org/e,,2026-12-10\n", encoding="utf-8")
    monkeypatch.setattr(lt, "LEITURAS", csv)
    sel = lt.selecionar(lt.date(2026, 12, 16), 10)
    assert [s["fonte"] for s in sel] == ["BCE", "Fed – discursos"]   # mais nova primeiro; jornal e IBRE fora


def test_baixar_marca_pouco_texto_e_erro(monkeypatch):
    item = {"data": "2026-12-17", "fonte": "BCE", "foco": "", "titulo": "t", "link": "https://x/a", "trecho": ""}
    monkeypatch.setattr(lt.requests, "get", lambda *a, **k: SimpleNamespace(
        status_code=200, headers={"Content-Type": "text/html"}, encoding="utf-8", apparent_encoding="utf-8",
        text="<html><body><p>Página feita em JavaScript, quase sem texto aqui.</p></body></html>"))
    assert lt.baixar(item)["status"].startswith("pouco texto")
    monkeypatch.setattr(lt.requests, "get", lambda *a, **k: SimpleNamespace(status_code=404, headers={}))
    assert lt.baixar(item)["status"] == "erro HTTP 404"


def test_copom_usa_o_texto_do_feed():
    item = {"data": "2026-12-10", "fonte": "BCB – Copom", "foco": "Brasil", "titulo": "Ata", "link": "https://bcb/ata",
            "trecho": ""}
    r = lt.baixar(item, {"https://bcb/ata": PARAG * 3})
    assert r["status"] == "ok" and r["texto"].startswith("O comitê")


def test_saida_dentro_do_repositorio_e_recusada(tmp_path, monkeypatch):
    assert lt.main(["--saida", str(RAIZ / "dados" / "x.json")]) == 2
    monkeypatch.setattr(lt, "selecionar", lambda d, m: [])
    destino = tmp_path / "t.json"
    assert lt.main(["--desde", "2026-12-16", "--saida", str(destino)]) == 0
    dados = json.loads(destino.read_text(encoding="utf-8"))
    assert dados["desde"] == "2026-12-16" and dados["itens"] == [] and "BCE" in dados["fontes_com_texto"]
