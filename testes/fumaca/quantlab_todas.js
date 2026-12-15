// Roda cada ferramenta e cada estudo pronto do Quant Lab com a base real (docs/quantlab.json) e falha se houver erro
// de JavaScript ou se a ferramenta não produzir leitura, tabela ou gráfico.
const fs = require("fs"), path = require("path"), {JSDOM, VirtualConsole} = require("jsdom");
const nm = (p) => fs.readFileSync(path.join(__dirname, "node_modules", p), "utf8");
const LIBS = {"d3.min.js": nm("d3/dist/d3.min.js"), "lucide.min.js": nm("lucide/dist/umd/lucide.min.js"), "lenis.min.js": nm("lenis/dist/lenis.min.js")};
const IGNORAR = /getTotalLength|getPointAtLength|getBBox|getComputedTextLength|Not implemented/;
const pasta = process.argv[2] || "../../docs";
const base = fs.readFileSync(path.join(pasta, "quantlab.json"), "utf8");
let html = fs.readFileSync(path.join(pasta, "academia.html"), "utf8").replace(/<script[^>]*src="[^"]*\/([^/"]+)"[^>]*><\/script>/g, (m, n) => LIBS[n] ? `<script>${LIBS[n]}</script>` : "");
const erros = [], vc = new VirtualConsole();
vc.on("jsdomError", (e) => { const t = String((e && e.message) || e); if (!IGNORAR.test(t)) erros.push(t.slice(0, 300)); });
vc.on("error", (...a) => { const t = a.map((x) => (x && x.stack) || String(x)).join(" "); if (!IGNORAR.test(t)) erros.push(t.slice(0, 400)); });
const dom = new JSDOM(html, {runScripts: "dangerously", pretendToBeVisual: true, url: "https://exemplo.test/academia.html#quantlab", virtualConsole: vc,
  beforeParse(w) {
    w.matchMedia = () => ({matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}});
    w.ResizeObserver = class { observe() {} disconnect() {} }; w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
    w.fetch = async (u) => (String(u).includes("quantlab.json") ? {ok: true, json: async () => JSON.parse(base)} : {ok: true, json: async () => [], text: async () => ""});
  }});
setTimeout(() => {
  const d = dom.window.document, sel = [...d.querySelectorAll("select")].find((s) => s.getAttribute("aria-label") === "Ferramenta");
  const out = {erros, ferramentas: {}, estudos: {}};
  if (!sel) { out.erros.push("seletor de ferramenta ausente"); console.log(JSON.stringify(out)); process.exit(1); }
  const res = d.querySelector(".ql-res"), medir = () => ({leitura: !!res.querySelector(".leitura"), tabelas: res.querySelectorAll("table").length, graficos: res.querySelectorAll("svg").length,
    falhou: /Não foi possível calcular|Poucos dados|Não deu para estimar|Nenhum evento|São necessários|Limites impossíveis/.test(res.textContent), avisos: res.querySelectorAll(".ql-avisos li").length});
  [...sel.options].forEach((o) => { const n0 = erros.length; sel.value = o.value; sel.dispatchEvent(new dom.window.Event("change")); out.ferramentas[o.value] = {...medir(), novosErros: erros.slice(n0), texto: (res.querySelector(".leitura")||{}).textContent, ruim: /NaN|undefined|Infinity/.test(res.textContent)}; });
  [...d.querySelectorAll(".ql-estudo")].forEach((c) => { const n0 = erros.length; c.querySelector("button").click(); out.estudos[c.querySelector("h3").textContent] = {...medir(), novosErros: erros.slice(n0), texto: (res.querySelector(".leitura")||{}).textContent, ruim: /NaN|undefined|Infinity/.test(res.textContent)}; });
  out.secoes = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
  const ruins = Object.entries({...out.ferramentas, ...out.estudos}).filter(([, v]) => v.ruim || v.novosErros.length || !v.leitura || !(v.tabelas + v.graficos)).map(([n]) => n);
  console.log(JSON.stringify(out, null, 1));
  console.error(ruins.length || erros.length ? `Quant Lab com problema em: ${ruins.join(", ")} ${erros.join(" | ")}` : `Quant Lab: ${Object.keys(out.ferramentas).length} ferramentas e ${Object.keys(out.estudos).length} estudos sem erro`);
  process.exit(ruins.length || erros.length ? 1 : 0);
}, 4000);
