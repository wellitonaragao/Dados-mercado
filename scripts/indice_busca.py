"""Monta docs/busca.json, o índice que a busca do site usa para achar blocos nas outras páginas.

Abre cada página gerada num navegador sem janela (Playwright), passa por todas as visões (abas) e guarda,
para cada bloco, o título, um trecho e o texto sem acento. Se o Playwright ou o navegador não estiverem
disponíveis, não faz nada: a busca continua procurando na página aberta.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
DOCS = RAIZ / "docs"

# Roda dentro da página: lista os blocos da visão aberta.
COLETA = r"""
() => {
  const norm1 = (c) => { const n = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); return n.length === 1 ? n : c.toLowerCase().slice(0, 1) || " "; };
  const norm = (t) => Array.from(t || "", norm1).join("");
  const limpa = (t) => (t || "").replace(/\s+/g, " ").trim();
  const texto = (no) => { const c = no.cloneNode(true);
    c.querySelectorAll("svg, script, style, tbody").forEach((x) => x.remove());  // tabelas: só o cabeçalho
    return limpa(c.textContent); };
  const tituloH2 = (h) => limpa(h.firstElementChild && h.firstElementChild.tagName === "SPAN" ? h.firstElementChild.textContent : h.textContent);
  const out = [];
  const conteudo = document.getElementById("conteudo");
  conteudo.querySelectorAll("section.bloco, .kpis").forEach((sec) => {
    const h = sec.querySelector("h2"); if (!h) return;
    const t = tituloH2(h);
    const eventos = [...sec.querySelectorAll("details.evento")];
    eventos.forEach((ev) => { const tt = limpa(ev.querySelector(".ev-tit span")?.textContent); const tx = texto(ev);
      out.push({t: tt, s: limpa(ev.querySelector(".lead")?.textContent) || tx.slice(0, 220), x: norm(tx).slice(0, 6000)}); });
    const c = sec.cloneNode(true); c.querySelectorAll("details.evento").forEach((x) => x.remove());
    const tx = texto(c);
    const sub = limpa(sec.querySelector(":scope > p.sub, :scope > .manchete, :scope > p")?.textContent);
    out.push({t, s: (sub || tx.replace(t, "")).slice(0, 220).trim(), x: norm(tx).slice(0, 4000)});
  });
  // aba Gráficos: cada ativo é um resultado que abre direto o gráfico dele
  conteudo.querySelectorAll("tr[data-busca]").forEach((r) => { const id = r.dataset.busca, a = GR_AT[id];
    out.push({t: "Gráfico: " + a.n, s: a.desc[0].toUpperCase() + a.desc.slice(1) + ".", x: norm("grafico " + a.n + " " + a.desc), l: GR_LINK(id)}); });
  return out;
}
"""


def main() -> int:
    """Abre cada visão do site gerado num navegador, lê os títulos e textos e grava docs/busca.json."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Índice da busca: Playwright não instalado; pulado.")
        return 0
    paginas = sorted(DOCS.glob("*.html"))
    if not paginas:
        print("Índice da busca: nenhuma página em docs/; pulado.")
        return 0
    itens: list[dict] = []
    with sync_playwright() as p:
        nav = None
        for opc in ({}, {"channel": "chrome"}):
            try:
                nav = p.chromium.launch(**opc)
                break
            except Exception as e:  # navegador não instalado
                erro = e
        if nav is None:
            print(f"Índice da busca: navegador indisponível ({str(erro).splitlines()[0]}); pulado.")
            return 0
        pg = nav.new_page(viewport={"width": 1280, "height": 900})
        pg.set_default_timeout(60000)
        n_visoes = 0
        for arq in paginas:  # cada página abre uma vez; as outras visões dela são abertas pelo endereço (#visão), sem recarregar
            pg.goto(arq.as_uri(), wait_until="domcontentloaded")
            pg.wait_for_function("document.getElementById('conteudo').children.length > 0")
            for v in pg.evaluate("(a) => Object.keys(ARQUIVO).filter((v) => ARQUIVO[v] === a)", arq.name):
                n_visoes += 1
                try:
                    pg.evaluate("(v) => { if (location.hash !== '#' + v) location.hash = v; }", v)
                    pg.wait_for_timeout(300)
                    pg.wait_for_function("(v) => base === v && document.getElementById('conteudo').children.length > 0", arg=v)
                    for it in pg.evaluate(COLETA):
                        if it["t"]:
                            itens.append({"a": arq.name, "v": v, **it})
                except Exception as e:  # uma visão com problema não derruba o índice
                    print(f"Índice da busca: {arq.name}#{v} falhou ({str(e).splitlines()[0]})")
        nav.close()
    # tira repetidos (mesmo título na mesma visão)
    vistos, unicos = set(), []
    for it in itens:
        k = (it["a"], it["v"], it["t"])
        if k not in vistos:
            vistos.add(k)
            unicos.append(it)
    saida = DOCS / "busca.json"
    saida.write_text(json.dumps(unicos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Índice da busca: {len(unicos)} blocos em {n_visoes} visões ({saida.stat().st_size / 1e3:.0f} kB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
