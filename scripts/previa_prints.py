"""Prints da prévia (temporário, só para conferir o PR): abre as páginas geradas em docs/ com o Chromium do Playwright,
registra erros de JavaScript e largura que estoura a tela, e salva prints das seções novas no computador e no celular."""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "previa"
SAIDA.mkdir(exist_ok=True)
ALVOS = [  # página, âncora da visão, títulos (começo) das seções novas
    ("brasil.html", "brasil", ["Juro neutro", "Ancoragem das expectativas", "O que move a inflação"]),
    ("juros.html", "di1", ["Prêmio de prazo e fatores"]),
    ("atividade.html", "atividade", ["Nowcast do PIB", "Hiato de crédito"]),
    ("fiscal.html", "fiscal", ["Leque da dívida"]),
    ("exterior.html", "exterior", ["EUA: juro neutro", "EUA: inflação por oferta"]),
    ("posicionamento.html", "posicionamento", ["Regimes de crescimento"]),
]
TELAS = {"computador": {"width": 1280, "height": 900}, "celular": {"width": 375, "height": 800}}
relatorio = []
with sync_playwright() as p:
    nav = p.chromium.launch()
    for tela, vp in TELAS.items():
        for tema in ("claro", "escuro"):
            if tela == "celular" and tema == "escuro":
                continue
            ctx = nav.new_context(viewport=vp, device_scale_factor=2 if tela == "celular" else 1, locale="pt-BR", timezone_id="America/Sao_Paulo")
            if tema == "escuro":
                ctx.add_init_script("try{localStorage.setItem('tema','escuro')}catch(e){}")
            for arq, ancora, titulos in ALVOS:
                pg = ctx.new_page()
                erros = []
                pg.on("pageerror", lambda e, erros=erros: erros.append(str(e)))
                pg.on("console", lambda m, erros=erros: erros.append(m.text) if m.type == "error" else None)
                pg.goto((RAIZ / "docs" / arq).as_uri() + "#" + ancora, wait_until="networkidle")
                pg.wait_for_timeout(2500)
                # cabeçalho fixo some só no print, para não cobrir o topo das seções
                pg.add_style_tag(content="header,nav,.topo,#btn-topo{position:static!important}")
                largura = pg.evaluate("document.documentElement.scrollWidth")
                for t in titulos:
                    sec = pg.locator("section.bloco", has=pg.locator("h2", has_text=t)).first
                    ok = sec.count() > 0
                    item = {"tela": tela, "tema": tema, "pagina": arq, "secao": t, "achou": ok, "largura_pagina": largura, "erros": erros[:5]}
                    if ok:
                        sec.scroll_into_view_if_needed()
                        pg.wait_for_timeout(400)
                        item["largura_secao"] = sec.evaluate("e => e.scrollWidth - e.clientWidth")
                        nome = f"{tela}-{tema}-{arq.split('.')[0]}-{t.replace(':', '').replace(' ', '-').lower()}.png"
                        sec.screenshot(path=str(SAIDA / nome))
                        item["print"] = nome
                    relatorio.append(item)
                pg.close()
            ctx.close()
    nav.close()
(SAIDA / "relatorio.json").write_text(json.dumps(relatorio, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(relatorio, ensure_ascii=False, indent=1))
sys.exit(0)
