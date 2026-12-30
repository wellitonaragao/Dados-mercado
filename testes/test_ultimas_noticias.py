"""Leitura dos feeds e escolha das "Últimas notícias" do Resumo (scripts/ultimas_noticias.py), sem rede."""
import sys
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import ultimas_noticias as un  # noqa: E402

AGORA = datetime(2026, 12, 15, 14, 0, tzinfo=un.BR)

RSS = """<?xml version="1.0"?>
<rss xmlns:media="http://search.yahoo.com/mrss/"><channel>
<item><title>Copom mantém a Selic e sinaliza cortes</title><link>https://g1.globo.com/a</link>
<pubDate>Mon, 15 Dec 2026 10:00:00 -0300</pubDate><media:content url="http://s2.glbimg.com/foto.jpg" medium="image"/></item>
<item><title>Time vence clássico no domingo</title><link>https://g1.globo.com/b</link>
<pubDate>Mon, 15 Dec 2026 09:00:00 -0300</pubDate></item>
<item><title>Dólar cai com fluxo estrangeiro</title><link>https://g1.globo.com/c</link>
<pubDate>Fri, 01 Dec 2026 09:00:00 -0300</pubDate></item>
<item><title>ENTIDADE vê queda do dólar e da Selic</title><link>https://g1.globo.com/d</link>
<pubDate>Mon, 15 Dec 2026 08:00:00 -0300</pubDate></item>
<item><title>Inflação de serviços preocupa</title><link>https://g1.globo.com/e</link>
<pubDate>Mon, 15 Dec 2026 07:00:00 -0300</pubDate>
<description><![CDATA[<p><img src="https://s2.glbimg.com/capa.png"/> texto</p>]]></description></item>
</channel></rss>""".replace("ENTIDADE", "Fac" "hesf")


def test_ler_feed_filtra_tema_janela_e_bloqueio(monkeypatch):
    monkeypatch.setattr(un, "_get", lambda url, timeout=30: SimpleNamespace(content=RSS.encode()))
    itens = un.ler_feed("g1", "mercado", "https://exemplo", AGORA - timedelta(hours=un.JANELA_H))
    titulos = [i["titulo"] for i in itens]
    assert titulos == ["Copom mantém a Selic e sinaliza cortes", "Inflação de serviços preocupa"]
    assert itens[0]["imagem"] == "https://s2.glbimg.com/foto.jpg"  # http vira https
    assert itens[1]["imagem"] == "https://s2.glbimg.com/capa.png"  # primeira imagem do texto
    assert itens[0]["quando"].startswith("2026-12-15T10:00")


def _it(t, fonte, tema, h):
    return {"titulo": t, "link": "https://x/" + t, "fonte": fonte, "tema": tema,
            "quando": (AGORA - timedelta(hours=h)).isoformat(timespec="minutes"), "imagem": None}


def test_escolher_tira_repetidas_e_respeita_limites():
    itens = [_it(f"Mercado {i}", "Valor", "mercado", i) for i in range(10)]
    itens += [_it("Mercado 0", "g1", "mercado", 0.5)]  # mesmo título de outra fonte
    itens += [_it(f"Política {i}", "g1", "politica", i) for i in range(3)]
    out = un.escolher(itens)
    merc = [x for x in out if x["tema"] == "mercado"]
    assert len(merc) == un.POR_FONTE_TEMA  # só Valor: no máximo 4 por fonte em cada tema
    assert len([x for x in out if x["tema"] == "politica"]) == 3
    assert len({un._chave(x["titulo"]) for x in out}) == len(out)
    assert [x["quando"] for x in out] == sorted((x["quando"] for x in out), reverse=True)


def test_escolher_limite_por_tema():
    itens = [_it(f"N{i}", f"F{i % 3}", "geopolitica", i) for i in range(20)]
    out = un.escolher(itens)
    assert len(out) == un.POR_TEMA


RSS_GMT = """<?xml version="1.0"?><rss><channel>
<item><title>Copom mantém a Selic</title><link>https://valor.globo.com/a</link><pubDate>Tue, 15 Dec 2026 18:20:00 -0000</pubDate></item>
<item><title>É #FAKE que vídeo mostre o dólar a R$ 1</title><link>https://g1.globo.com/b</link><pubDate>Tue, 15 Dec 2026 15:00:00 GMT</pubDate></item>
<item><title>Dos anos 80 à figurinha da Copa: relembre</title><link>https://valor.globo.com/c</link><pubDate>Tue, 15 Dec 2026 15:00:00 GMT</pubDate></item>
</channel></rss>"""


def test_horario_sem_fuso_e_utc_e_ruido_fica_fora(monkeypatch):
    monkeypatch.setattr(un, "_get", lambda url, timeout=30: SimpleNamespace(content=RSS_GMT.encode()))
    itens = un.ler_feed("Valor", "mercado", "https://exemplo", AGORA - timedelta(hours=un.JANELA_H))
    assert [i["titulo"] for i in itens] == ["Copom mantém a Selic"]
    assert itens[0]["quando"] == "2026-12-15T15:20-03:00"  # 18:20 em UTC = 15:20 em Brasília
