// Teste de fumaça: abre cada página de docs/ num navegador simulado (jsdom), com as mesmas versões de D3, Lucide e Lenis
// que o site carrega do CDN, e falha se aparecer erro de JavaScript. Também abre uma ficha "Entenda", o glossário e o
// explorador de dados. Limite: o jsdom não desenha nem mede SVG (getTotalLength, getBBox), então esses erros são ignorados
// e a aparência não é conferida; isso continua exigindo um navegador de verdade.
const fs = require("fs"), path = require("path"), {JSDOM, VirtualConsole} = require("jsdom");
const nm = (p) => fs.readFileSync(path.join(__dirname, "node_modules", p), "utf8");
const LIBS = {"d3.min.js": nm("d3/dist/d3.min.js"), "lucide.min.js": nm("lucide/dist/umd/lucide.min.js"), "lenis.min.js": nm("lenis/dist/lenis.min.js")};
const IGNORAR = /getTotalLength|getPointAtLength|getBBox|getComputedTextLength|Not implemented/;
const COM_FICHA = new Set(["juros.html", "brasil.html", "fiscal.html", "exterior.html"]);
const pasta = process.argv[2] || "../../docs";

function abrir(arquivo) {
  return new Promise((ok) => {
    let html = fs.readFileSync(arquivo, "utf8").replace(/<script[^>]*src="[^"]*\/([^/"]+)"[^>]*><\/script>/g, (m, n) => LIBS[n] ? `<script>${LIBS[n]}</script>` : "");
    const erros = [], vc = new VirtualConsole();
    vc.on("jsdomError", (e) => { const t = String((e && e.message) || e); if (!IGNORAR.test(t)) erros.push(t.slice(0, 300)); });
    const dom = new JSDOM(html, {runScripts: "dangerously", pretendToBeVisual: true, url: "https://exemplo.test/" + path.basename(arquivo), virtualConsole: vc,
      beforeParse(w) {
        w.matchMedia = () => ({matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}});
        w.ResizeObserver = class { observe() {} disconnect() {} }; w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
        w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
        w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
        w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
        w.fetch = async () => ({ok: true, json: async () => [], text: async () => "data,valor\n2026-01-02,1.5\n2026-01-05,\n2026-01-06,1.7\n"});
      }});
    setTimeout(() => {
      const d = dom.window.document, r = {pagina: path.basename(arquivo), secoes: d.querySelectorAll("section.bloco").length, entenda: d.querySelectorAll("button.entenda").length, erros};
      const b = d.querySelector("button.entenda");
      if (b) { b.click(); r.ficha = d.getElementById("painel-ed").open && d.querySelectorAll("#ed-corpo h3").length > 0; }
      if (r.pagina === "index.html") {  // visão geral do mercado (etapa 02)
        r.vg = {linhas: d.querySelectorAll("table.vg-tab tbody tr").length, mapa: d.querySelectorAll(".vg-mapa-l:not(.cab)").length,
          mudou: d.querySelectorAll(".vg-mudou").length, curvas: d.querySelectorAll(".vg-curva svg").length, entenda: d.querySelectorAll(".vg-ent").length};
        const bi = d.querySelector(".vg-info"); if (bi) { bi.click(); r.vg.ficha = d.getElementById("painel-ed").open && d.querySelectorAll("#ed-corpo h3").length > 0; d.getElementById("painel-ed").close(); }
        const cb = d.querySelector(".vg-pers-in input[data-id]"), salvar = [...d.querySelectorAll(".vg-pers-in button")].find((x) => x.textContent === "Salvar");
        if (cb && salvar) { cb.checked = !cb.checked; salvar.click(); try { r.vg.pref = JSON.parse(dom.window.localStorage.getItem("visao_geral") || "{}"); } catch (e) { r.vg.pref = null; } }
      }
      d.getElementById("btn-glossario").click(); r.glossario = d.querySelectorAll("#ed-corpo .gl-lista dt").length;
      const lb = d.querySelector(".link-botao");
      if (lb && r.pagina === "dados.html") { lb.click(); setTimeout(() => { r.explorador = !!d.querySelector(".expl-area svg"); ok(r); }, 500); }
      else { ok(r); }
    }, 1500);
  });
}

// Cada página roda num processo próprio, porque o jsdom não para as animações de uma página fechada.
const {execFileSync} = require("child_process");
if (process.argv[2] === "--pagina") {
  abrir(process.argv[3]).then((r) => { process.stdout.write(JSON.stringify(r)); process.exit(0); });
} else {
  const paginas = fs.readdirSync(pasta).filter((f) => f.endsWith(".html")).sort();
  let falhou = paginas.length === 0;
  for (const p of paginas) {
    let r;
    try { r = JSON.parse(execFileSync(process.execPath, [__filename, "--pagina", path.join(pasta, p)], {encoding: "utf8", maxBuffer: 1 << 24, timeout: 120000})); }
    catch (e) { r = {pagina: p, secoes: 0, entenda: 0, glossario: 0, erros: ["a página não terminou de abrir: " + String(e.message).slice(0, 200)]}; }
    const problemas = [...r.erros];
    if (!r.secoes) problemas.push("nenhuma seção desenhada");
    if (!r.glossario) problemas.push("glossário vazio");
    if (COM_FICHA.has(p) && (!r.entenda || !r.ficha)) problemas.push("sem botão Entenda ou ficha não abriu");
    if (p === "index.html") {
      const v = r.vg || {};
      if (!(v.linhas >= 15)) problemas.push(`monitor de mercado com ${v.linhas || 0} linhas`);
      if (!(v.mapa >= 15)) problemas.push("mapa de calor vazio");
      if (v.mudou !== 6) problemas.push(`"O que mudou?" com ${v.mudou || 0} de 6 blocos`);
      if (!(v.curvas >= 3)) problemas.push("curvas não desenhadas");
      if (!v.entenda) problemas.push("Entenda o cenário vazio");
      if (!v.ficha) problemas.push("ficha do monitor não abriu");
      if (!v.pref || !Array.isArray(v.pref.ocultos) || !v.pref.ocultos.length) problemas.push("personalização não foi salva");
    }
    if (p === "dados.html" && !r.explorador) problemas.push("explorador não desenhou o gráfico");
    console.log(`${problemas.length ? "FALHOU" : "ok"}  ${p}: ${r.secoes} seções, ${r.entenda} botões Entenda${problemas.length ? " | " + problemas.join(" | ") : ""}`);
    if (problemas.length) falhou = true;
  }
  process.exit(falhou ? 1 : 0);
}
