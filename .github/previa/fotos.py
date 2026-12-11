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
                tb = pg.locator("table:not(.calor)").first
                if tb.count():
                    tb.scroll_into_view_if_needed(); time.sleep(1); pg.evaluate("window.scrollBy(0,-200)"); time.sleep(1)
                    pg.screenshot(path=str(saida / f"{tag}-{arq[:-5]}-tabela.png"))
                relato[f"{tag}-{arq}-overflow"] = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            # modo noturno
            pg.goto(base + "/index.html"); pg.evaluate("localStorage.setItem('tema','escuro')"); pg.reload(); esperar(pg)
            rolar(pg, int(pg.evaluate("document.documentElement.scrollHeight") * 0.5))
            pg.screenshot(path=str(saida / f"{tag}-escuro-resumo.png"))
            relato[f"{tag}-erros"] = erros
            ctx.close()
    nav.close()
(saida / "relato.json").write_text(json.dumps(relato, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(relato, ensure_ascii=False, indent=1))
