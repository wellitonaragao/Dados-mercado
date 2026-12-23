"""Temporário: abre o site gerado num navegador de verdade, clica no que mudou e guarda as telas. Removido antes de publicar."""
import functools
import http.server
import pathlib
import threading

from playwright.sync_api import sync_playwright

OUT = pathlib.Path(".verificacao/telas")
OUT.mkdir(parents=True, exist_ok=True)
LOG = []


class Quieto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), functools.partial(Quieto, directory="docs"))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:8765/"


def nota(*t):
    LOG.append(" ".join(str(x) for x in t))
    print(LOG[-1], flush=True)


def passo(nome, fn):
    try:
        fn()
    except Exception as e:  # noqa: BLE001
        nota("FALHOU", nome, str(e).split("\n")[0][:200])


def foto(alvo, nome):
    alvo.screenshot(path=str(OUT / f"{nome}.jpg"), type="jpeg", quality=72, animations="disabled", timeout=20000)


def largura(pg, onde):
    s, w = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    if s > w:
        nota("ROLAGEM LATERAL", onde, s, ">", w)


def rodar(b, w, h, suf, tema=None, so_painel=False):
    ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 600, reduced_motion="reduce", locale="pt-BR", timezone_id="America/Sao_Paulo")
    if tema:
        ctx.add_init_script(f"localStorage.setItem('tema', '{tema}')")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: nota("ERRO JS", suf, str(e)[:200]))
    pg.on("console", lambda m: m.type == "error" and nota("console", suf, m.text[:160]))
    pg.goto(BASE + "index.html", wait_until="load")
    pg.wait_for_timeout(6000)
    largura(pg, "inicial " + suf)
    passo("selic", lambda: foto(pg.locator("section.destaque-macro"), f"selic-{suf}"))
    passo("quadro", lambda: foto(pg.locator("section.kpis.qd"), f"quadro-{suf}"))

    def resumo():
        r = pg.locator("#resumo-do-dia")
        pg.screenshot(path=str(OUT / f"resumo-topo-{suf}.jpg"), type="jpeg", quality=72, clip=None) if False else None
        r.scroll_into_view_if_needed()
        pg.wait_for_timeout(500)
        foto(pg.locator("#resumo-do-dia .rn-topo"), f"botoes-{suf}")
        for aba, arq in (("Posicionamento", "posicionamento"), ("Política", "politica"), ("Resumo do dia", "resumo")):
            r.get_by_role("tab", name=aba, exact=True).click()
            pg.wait_for_timeout(500)
            pg.evaluate("document.querySelector('#resumo-do-dia').scrollIntoView()")
            pg.screenshot(path=str(OUT / f"aba-{arq}-{suf}.jpg"), type="jpeg", quality=72)
        largura(pg, "resumo " + suf)
    if not so_painel:
        passo("resumo", resumo)

    def painel(linha, arq, extra=None):
        pg.locator(".qd-quadro button.qr", has=pg.locator(".nm", has_text=linha)).first.click()
        d = pg.locator("#painel-ed")
        pg.wait_for_timeout(2500)
        nome = d.locator(".qh-nav-nome")
        nota(suf, linha, "->", nome.inner_text().replace("\n", " | ") if nome.count() else "SEM SETAS", "|", d.locator(".qh-v").first.inner_text())
        foto(d, f"painel-{arq}-{suf}")
        prox = d.get_by_role("button", name="Próximo vencimento ou prazo")
        if prox.count() and prox.is_enabled():
            prox.click()
            pg.wait_for_timeout(1500)
            nota(suf, linha, "seta ->", nome.inner_text().replace("\n", " | "), "|", d.locator(".qh-v").first.inner_text())
            foto(d, f"painel-{arq}-seta-{suf}")
        if extra:
            d.get_by_role("button", name=extra, exact=True).click()
            pg.wait_for_timeout(1500)
            nota(suf, linha, extra, "->", nome.inner_text().replace("\n", " | "), "|", d.locator(".qh-v").first.inner_text())
            foto(d, f"painel-{arq}-grupo-{suf}")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(500)

    for linha, arq, extra in (("DI ", "di", None), ("Juro real", "dap", None), ("NTN-B", "ntnb", "Por vencimento"), ("Dólar à vista", "dolar", None), ("Treasury", "ust", None)):
        passo("painel " + linha, lambda: painel(linha, arq, extra))

    def extremos():
        s = pg.locator("section.bloco", has=pg.locator("h2", has_text="extremos históricos"))
        s.scroll_into_view_if_needed()
        foto(s, f"extremos5-{suf}")
        s.get_by_role("button", name="10 anos").click()
        foto(s, f"extremos10-{suf}")

    def eventos():
        s = pg.locator("section.bloco", has=pg.locator("h2", has_text="Eventos que mais pesam"))
        s.scroll_into_view_if_needed()
        foto(s, f"eventos-{suf}")
        nota(suf, "eventos:", s.locator("summary .ev-tit > span:first-child").all_inner_texts())

    def nucleos():
        pg.goto(BASE + "brasil.html#brasil", wait_until="load")
        pg.wait_for_timeout(6000)
        s = pg.locator("section.bloco", has=pg.locator(":scope > h2", has_text="Inflação")).filter(has=pg.locator(".nucleo-dicas"))
        s.scroll_into_view_if_needed()
        s.get_by_role("button", name="Núcleos", exact=True).click()
        s.locator(".nucleo-dicas button", has_text="DP").click()
        g = s.locator(".grafico svg").first
        g.scroll_into_view_if_needed()
        bb = g.bounding_box()
        pg.mouse.move(bb["x"] + bb["width"] * 0.6, bb["y"] + bb["height"] * 0.5)
        pg.wait_for_timeout(500)
        foto(s, f"nucleos-{suf}")
        nota(suf, "legenda flutuante:", s.locator(".grafico .tip").first.inner_text().replace("\n", " · "))
        largura(pg, "brasil " + suf)

    def fiscal():
        pg.goto(BASE + "fiscal.html#fiscal", wait_until="load")
        pg.wait_for_timeout(5000)
        s = pg.locator("section.bloco", has=pg.locator("h2", has_text="A conta fecha"))
        g = s.locator(".grafico svg").first
        g.scroll_into_view_if_needed()
        bb = g.bounding_box()
        pg.mouse.move(bb["x"] + bb["width"] * 0.6, bb["y"] + bb["height"] * 0.5)
        pg.wait_for_timeout(500)
        foto(s, f"conta-{suf}")
        nota(suf, "conta fecha:", s.locator(".grafico .tip").first.inner_text().replace("\n", " · "))

    if not so_painel:
        for nome, fn in (("extremos", extremos), ("eventos", eventos), ("nucleos", nucleos), ("fiscal", fiscal)):
            passo(nome, fn)
    ctx.close()


with sync_playwright() as p:
    nav = p.chromium.launch()
    rodar(nav, 1280, 900, "pc")
    rodar(nav, 375, 812, "cel")
    rodar(nav, 1280, 900, "escuro", tema="escuro", so_painel=True)
    nav.close()
(OUT / "log.txt").write_text("\n".join(LOG) + "\n", encoding="utf-8")
