"""Fotos da página antes/depois para revisar o design (uso temporário)."""
import functools, http.server, json, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

antes, depois, saida = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
saida.mkdir(parents=True, exist_ok=True)

def servir(pasta, porta):
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(pasta))
    s = http.server.ThreadingHTTPServer(("127.0.0.1", porta), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()

servir(antes, 8001); servir(depois, 8002)
relato = {}

def esperar(pg):
    pg.wait_for_load_state("networkidle", timeout=30000)
    time.sleep(1.5)

SELS = ["header.banda", ".banda-in", ".banda h1", ".banda .sub", "nav.abas", "nav.abas a", "nav.abas a.ativa", "aside.indice", ".bloco", ".cartao", ".mini>div",
        "th", "td", ".kpis", ".kpi .v", ".frase", ".selic-stage", ".selic-pin", ".subabas", ".subabas button", ".pill", ".regiao-num .var", "table.cal", ".ticker-in"]
PROPS = ["position", "top", "height", "padding", "margin", "border-top", "border-bottom", "border-radius", "background-color", "color", "font-size", "font-weight",
         "letter-spacing", "box-shadow", "scroll-margin-top", "max-height", "display", "flex-wrap", "overflow-x"]
ESTILOS = {}

def estilos(pg, chave):
    ESTILOS[chave] = pg.evaluate("""([sels, props]) => Object.fromEntries(sels.map((q) => { const e = document.querySelector(q); if (!e) return [q, null];
        const c = getComputedStyle(e); return [q, Object.fromEntries(props.map((p) => [p, c.getPropertyValue(p)]))]; }))""", [SELS, PROPS])

def rolar(pg, y):
    pg.evaluate(f"window.scrollTo(0,{y})"); time.sleep(1.2)

with sync_playwright() as p:
    nav = p.chromium.launch()
    for nome, porta in (("antes", 8001), ("depois", 8002)):
        for larg, alt in ((1280, 900), (375, 812)):
            ctx = nav.new_context(viewport={"width": larg, "height": alt}, device_scale_factor=1, reduced_motion="reduce")
            pg = ctx.new_page()
            erros = []
            pg.on("pageerror", lambda e: erros.append(str(e)))
            base = f"http://127.0.0.1:{porta}"
            tag = f"{nome}-{larg}"
            # Resumo
            pg.goto(base + "/index.html"); esperar(pg)
            pg.screenshot(path=str(saida / f"{tag}-resumo-topo.png"))
            estilos(pg, f"{nome}|{larg}|claro|index")
            alto = pg.evaluate("document.documentElement.scrollHeight")
            for frac in (0.35, 0.5, 0.65):
                rolar(pg, int(alto * frac))
                pg.screenshot(path=str(saida / f"{tag}-resumo-{int(frac*100)}.png"))
            # calendário
            cal = pg.locator("table.cal").first
            if cal.count():
                cal.scroll_into_view_if_needed(); time.sleep(1)
                pg.evaluate("window.scrollBy(0,-160)"); time.sleep(1)
                pg.screenshot(path=str(saida / f"{tag}-resumo-calendario.png"))
            # índice lateral: clicar no primeiro item a partir do topo
            if larg >= 1280:
                rolar(pg, 0)
                link = pg.locator("aside.indice a").first
                if link.count():
                    link.click(); time.sleep(2.5)
                    pg.screenshot(path=str(saida / f"{tag}-resumo-clique-indice.png"))
                    alvo = link.get_attribute("href")
                    relato[f"{tag}-clique-indice"] = pg.evaluate(f"(() => {{ const r = document.querySelector('{alvo}').getBoundingClientRect(); return {{alvo: '{alvo}', topo: Math.round(r.top)}}; }})()")
            relato[f"{tag}-overflow"] = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            # Juros (tabelas) e Exterior
            for arq in ("juros.html", "exterior.html"):
                pg.goto(base + "/" + arq); esperar(pg)
                pg.screenshot(path=str(saida / f"{tag}-{arq[:-5]}-topo.png"))
                estilos(pg, f"{nome}|{larg}|claro|{arq}")
                tb = pg.locator("table:not(.calor)").first
                if tb.count():
                    tb.scroll_into_view_if_needed(); time.sleep(1); pg.evaluate("window.scrollBy(0,-200)"); time.sleep(1)
                    pg.screenshot(path=str(saida / f"{tag}-{arq[:-5]}-tabela.png"))
                relato[f"{tag}-{arq}-overflow"] = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            # modo noturno
            pg.goto(base + "/index.html"); pg.evaluate("localStorage.setItem('tema','escuro')"); pg.reload(); esperar(pg)
            estilos(pg, f"{nome}|{larg}|escuro|index")
            rolar(pg, int(pg.evaluate("document.documentElement.scrollHeight") * 0.5))
            pg.screenshot(path=str(saida / f"{tag}-escuro-resumo.png"))
            relato[f"{tag}-erros"] = erros
            ctx.close()
        # medidas com animação ligada (Lenis ativo), só na tela larga e no celular
        for larg, alt in ((1280, 900), (375, 812)):
            ctx = nav.new_context(viewport={"width": larg, "height": alt})
            pg = ctx.new_page(); base = f"http://127.0.0.1:{porta}"; tag = f"{nome}-{larg}-animado"
            pg.goto(base + "/index.html"); esperar(pg)
            m = {}
            m["aba_ativa_visivel"] = pg.evaluate("(() => { const a = document.querySelector('nav.abas a.ativa'), b = a && a.parentElement; if (!a) return null; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.left >= rb.left - 1 && ra.right <= rb.right + 1; })()")
            m["abas_com_sinal_de_mais"] = pg.evaluate("document.getElementById('abas').classList.contains('mais')")
            links = pg.locator("aside.indice a")
            if larg >= 1280 and links.count() >= 3:
                for k in (0, 2):
                    pg.mouse.wheel(0, -20000); time.sleep(1.5)
                    alvo = links.nth(k).get_attribute("href"); links.nth(k).click()
                    trilha = []
                    for _ in range(8):
                        time.sleep(0.5); trilha.append(pg.evaluate("[Math.round(scrollY), typeof LENIS !== 'undefined' && LENIS ? Math.round(LENIS.limit) : null, typeof LENIS !== 'undefined' && LENIS ? Math.round(LENIS.targetScroll) : null, document.documentElement.scrollHeight]"))
                    m[f"trilha_{k}"] = trilha
                    m[f"clique_indice_{k}"] = pg.evaluate(f"(() => ({{alvo: '{alvo}', topo_secao: Math.round(document.querySelector('{alvo}').getBoundingClientRect().top), scrollY: Math.round(scrollY)}}))()")
            pg.mouse.wheel(0, 2500); time.sleep(2)
            pg.evaluate("window.scrollTo(0, document.documentElement.scrollHeight * 0.5)"); time.sleep(2)
            m["meio_da_pagina"] = pg.evaluate("""(() => { const n = document.querySelector('nav.abas').getBoundingClientRect(), t = document.querySelector('.ticker');
                return {abas_topo: Math.round(n.top), abas_base: Math.round(n.bottom), faixa_on: t ? t.classList.contains('on') : null, faixa_topo: t ? Math.round(t.getBoundingClientRect().top) : null}; })()""")
            pg.screenshot(path=str(saida / f"{tag}-meio.png"))
            m["th"] = pg.evaluate("(() => { const th = document.querySelector('table:not(.calor) th'); if (!th) return null; const c = getComputedStyle(th); return [c.backgroundColor, c.color]; })()")
            m["cartao_borda_topo"] = pg.evaluate("(() => { const c = document.querySelector('.cartao'); return c ? getComputedStyle(c).borderTopWidth : null; })()")
            m["calendario_amostra"] = pg.evaluate("[...document.querySelectorAll('table.cal tbody tr:not(.dia)')].slice(0, 6).map((tr) => [...tr.children].slice(3).map((td) => td.textContent).join(' | '))")
            relato[tag] = m
            ctx.close()
    nav.close()
dif = []
for k, v in ESTILOS.items():
    if not k.startswith("antes|"): continue
    w = ESTILOS.get("depois|" + k[6:], {})
    for q, props in v.items():
        for pp, val in (props or {}).items():
            nv = ((w.get(q) or {}).get(pp))
            if nv != val: dif.append(f"{k[6:]} {q} {pp}: {val} -> {nv}")
relato["estilos_diferentes"] = dif
(saida / "relato.json").write_text(json.dumps(relato, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(relato, ensure_ascii=False, indent=1))
