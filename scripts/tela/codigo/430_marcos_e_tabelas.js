// ============================================================ marcos de eventos nos gráficos de série histórica
// Datas que mudaram o rumo dos mercados; aparecem como linhas finas nos gráficos com eixo de datas (dá para esconder no menu da seção).
// O que é cada núcleo do IPCA (Banco Central, Relatório de Inflação de jun/2018, boxe "Novas medidas de núcleo"); pedido de 18/12/2026
// explicação dos núcleos ao passar o mouse ou tocar, sem trocar os nomes (pedido de 23/12/2026)
const NUCLEO_DICA = {
  EX0: "tira do IPCA a alimentação no domicílio e os preços monitorados (administrados).",
  EX3: "fica só com serviços e bens industriais menos sujeitos a choques passageiros.",
  MS: "médias aparadas com suavização: corta os itens que mais subiram e mais caíram no mês e dilui em 12 meses os reajustes concentrados.",
  DP: "dupla ponderação: todos os itens entram, com peso menor para os de preço mais instável.",
};
const dicaNucleo = (nome) => {
  const m = /^Núcleo (EX0|EX3|MS|DP)$/.exec(nome);
  return m ? `${m[1]}: ${NUCLEO_DICA[m[1]]}` : "";
};
const NUCLEO_NOME = {
  MS: "médias aparadas com suavização",
  MA: "médias aparadas",
  DP: "dupla ponderação",
  EX0: "sem alimentação no domicílio e monitorados",
  EX1: "sem alimentos voláteis e combustíveis",
  EX2: "serviços, industriais e alimentos selecionados",
  EX3: "serviços e industriais selecionados",
};
// Cada marco diz em que gráficos aparece (pedido de 18/12/2026): [data, nome nos gráficos do Brasil, nome nos gráficos do exterior];
// null = não aparece naquela região. Eventos globais que mexem com o Brasil aparecem nos dois.
const MARCOS_TODOS = [
  ["2008-09-15", "Quebra do Lehman", "Quebra do Lehman"],
  ["2012-07-26", null, 'BCE: "o que for preciso"'],
  ["2013-05-22", "Taper tantrum", "Taper tantrum"],
  ["2015-09-09", "Perda do grau de investimento", null],
  ["2015-12-16", null, "Fed volta a subir"],
  ["2016-06-23", null, "Brexit"],
  ["2016-08-31", "Impeachment", null],
  ["2016-10-19", "Copom começa a cortar", null],
  ["2016-11-08", null, "Eleição nos EUA"],
  ["2017-05-18", "Joesley Day", null],
  ["2018-10-28", "Eleição 2018", null],
  ["2019-07-31", null, "Fed começa a cortar"],
  ["2020-03-11", "Pandemia", "Pandemia"],
  ["2020-11-03", null, "Eleição nos EUA"],
  ["2021-03-17", "Copom começa a subir", null],
  ["2022-02-24", "Guerra na Ucrânia", "Guerra na Ucrânia"],
  ["2022-03-16", null, "Fed começa a subir"],
  ["2022-10-30", "Eleição 2022", null],
  ["2023-03-10", null, "Quebra do SVB"],
  ["2023-08-02", "Copom começa a cortar", null],
  ["2024-09-18", "Copom volta a subir", "Fed começa a cortar"],
  ["2024-11-05", null, "Eleição nos EUA"],
  ["2025-04-02", "Tarifas dos EUA", "Tarifas dos EUA"],
  ["2026-10-04", "Eleição 2026", null],
].map(([d, br, mundo]) => ({d: pData(d), br, mundo}));
// páginas sobre o resto do mundo: exterior e bancos centrais; o resto do site é Brasil (um gráfico pode forçar com cfg.regiaoMarcos)
const VISOES_MUNDO = new Set(["exterior", "global", "liquidez", "bancoscentrais"]);
function marcosDe(regiao) {
  return MARCOS_TODOS.filter((o) => o[regiao]).map((o) => [o.d, o[regiao]]);
}
let MARCOS_ON = true;
try {
  MARCOS_ON = localStorage.getItem("marcos") !== "nao";
} catch (e) {
  /* sem armazenamento */
}
// esconde as dicas abertas por toque quando a pessoa toca fora do gráfico
document.addEventListener(
  "pointerdown",
  (e) =>
    document.querySelectorAll(".grafico").forEach((g) => {
      if (g._esconder && !g.contains(e.target)) g._esconder();
    }),
  {passive: true},
);

// ============================================================ números escritos em português (ordenar tabelas, comparar valores)
const MES_ORD = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function numeroDe(txt) {
  const t = String(txt == null ? "" : txt)
    .replace(/ /g, " ")
    .trim();
  if (!t || /^[–—-]$/.test(t)) return null;
  let m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  m = t.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
  if (m) return Date.UTC(2000 + +m[3], +m[2] - 1, +m[1]);
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = t.toLowerCase().match(/^(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\/(\d{4}|\d{2})$/);
  if (m) return Date.UTC(m[2].length === 2 ? 2000 + +m[2] : +m[2], MES_ORD.indexOf(m[1]), 1);
  m = t.match(/^(\d{2})\/(\d{2})$/);
  if (m) return +m[2] * 100 + +m[1];
  m = t.replace(/^(R\$|US\$|€)\s*/, "").match(/^([+\-−]?)\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?/);
  if (!m) return null;
  return (m[1] === "-" || m[1] === "−" ? -1 : 1) * parseFloat(m[2].replace(/\./g, "") + "." + (m[3] || "0"));
}

// ============================================================ tabelas ordenáveis: tocar no título da coluna ordena (maior primeiro nos números)
const vazioCel = (v) => v == null || v === "" || /^[–—-]$/.test(v);
// tabelas longas (pedido de 16/12/2026): abrem com as 6 primeiras linhas e um botão "Ver mais" logo abaixo;
// a ordenação continua valendo, porque o corte é feito no CSS sobre a ordem que estiver na tela
const LINHAS_COMPACTA = 6;
// recolher para esconder uma linha só não ajuda: só recolhe quando sobram pelo menos 2 linhas escondidas (8 linhas ou mais)
const MIN_ESCONDIDAS = 2;
function botaoVerMais(caixa, alvo, n) {
  if (caixa.nextElementSibling && caixa.nextElementSibling.classList.contains("ver-mais")) caixa.nextElementSibling.remove();
  const b = el("button", {type: "button", class: "opcao ver-mais"});
  const pinta = () => {
    const aberta = !alvo.classList.contains("compacta");
    b.textContent = aberta ? "Ver menos" : `Ver mais (${n} ${n === 1 ? "linha" : "linhas"})`;
    b.setAttribute("aria-expanded", aberta ? "true" : "false");
  };
  b.onclick = () => {
    const fechando = !alvo.classList.contains("compacta");
    alvo.classList.toggle("compacta");
    pinta();
    if (!fechando) return;
    const r = caixa.getBoundingClientRect();
    if (r.top >= topoFixo()) return; // ao recolher, volta para o começo da tabela se ele saiu da tela
    const top = Math.round(r.top + scrollY - topoFixo() - 12);
    scrollTo({top});
  };
  pinta();
  caixa.after(b);
}
function tabelasCompactas() {
  // desde 18/12/2026 vale para todas, inclusive calendários (as linhas de dia contam) e mapas de calor
  document.querySelectorAll("#conteudo .tabela-wrap > table:not([data-compacta])").forEach((t) => {
    t.dataset.compacta = "0";
    const corpo = t.tBodies[0],
      wrap = t.parentElement;
    if (!corpo || t.tBodies.length !== 1 || corpo.rows.length < LINHAS_COMPACTA + MIN_ESCONDIDAS) return;
    t.dataset.compacta = "1";
    t.classList.add("compacta");
    botaoVerMais(wrap, t, corpo.rows.length - LINHAS_COMPACTA);
  });
}
// Colunas de texto à esquerda: numa tabela comum, a coluna com menos de 40% de números é texto; se for longo, quebra linha.
function alinharColunas() {
  document.querySelectorAll("#conteudo .tabela-wrap > table:not([class]):not([data-colunas])").forEach((t) => {
    t.dataset.colunas = "1";
    const corpo = t.tBodies[0],
      cab = t.tHead && t.tHead.rows[0];
    if (!corpo || !cab) return;
    [...cab.cells].forEach((th, k) => {
      const cel = [...corpo.rows].map((r) => r.cells[k]).filter(Boolean),
        v = cel.map((c) => c.textContent.trim()).filter((x) => !vazioCel(x));
      if (!k || !v.length || v.filter((x) => numeroDe(x) != null || /^\d\d\/\d\d/.test(x)).length >= v.length * 0.4) return;
      const maior = Math.max(...v.map((x) => x.length)),
        cls = maior > 90 ? ["longo", "texto-longo"] : maior > 40 ? ["longo"] : [];
      th.classList.add("tx");
      cel.forEach((c) => c.classList.add("tx", ...cls));
    });
  });
}
function tabelasOrdenaveis() {
  alinharColunas();
  document.querySelectorAll("#conteudo .tabela-wrap > table:not(.calor):not(.cal):not([data-ordem])").forEach((t) => {
    t.dataset.ordem = "0";
    const cab = t.tHead && t.tHead.rows.length === 1 ? t.tHead.rows[0] : null,
      corpo = t.tBodies[0];
    if (!cab || !corpo || t.tBodies.length !== 1 || corpo.rows.length < 3) return;
    if (
      [...cab.cells].some(
        (c) => c.colSpan > 1 || c.rowSpan > 1 || c.hasAttribute("aria-sort") || c.querySelector("button, a, input, select"),
      )
    )
      return;
    if (
      [...corpo.rows].some(
        (r) =>
          r.classList.contains("dia") || r.cells.length !== cab.cells.length || [...r.cells].some((c) => c.colSpan > 1 || c.rowSpan > 1),
      )
    )
      return;
    t.dataset.ordem = "1";
    [...corpo.rows].forEach((r, i) => {
      r._i = i;
    });
    [...cab.cells].forEach((th, k) => {
      const al = getComputedStyle(th).textAlign;
      const b = el(
        "button",
        {type: "button", class: "ordena", title: "Ordenar por esta coluna"},
        el("span", {text: th.textContent}),
        el("span", {class: "seta", "aria-hidden": "true"}),
      );
      b.style.justifyContent = al === "left" || al === "start" ? "flex-start" : al === "center" ? "center" : "flex-end";
      th.replaceChildren(b);
      th.classList.add("ordenavel");
      b.onclick = () => ordenarTabela(t, k, th);
    });
  });
  tabelasCompactas();
}
function ordenarTabela(t, k, th) {
  const corpo = t.tBodies[0],
    rows = [...corpo.rows];
  const vals = rows.map((r) => (r.cells[k] ? r.cells[k].textContent : "").trim()),
    nums = vals.map(numeroDe);
  const cheios = vals.filter((v) => !vazioCel(v)).length,
    numerico = cheios > 0 && nums.filter((v) => v != null).length >= cheios * 0.6;
  const primeiro = numerico ? "descending" : "ascending",
    segundo = numerico ? "ascending" : "descending";
  const atual = th.getAttribute("aria-sort"),
    prox = !atual ? primeiro : atual === primeiro ? segundo : null;
  [...t.tHead.rows[0].cells].forEach((c) => c.removeAttribute("aria-sort"));
  let ordem;
  if (!prox) ordem = rows.slice().sort((a, b) => a._i - b._i);
  else {
    th.setAttribute("aria-sort", prox);
    const s = prox === "ascending" ? 1 : -1;
    const itens = rows.map((r, i) => ({r, v: numerico ? nums[i] : vals[i], vazio: numerico ? nums[i] == null : vazioCel(vals[i])}));
    itens.sort((a, b) => {
      if (a.vazio !== b.vazio) return a.vazio ? 1 : -1; // vazios sempre no fim
      if (a.vazio) return a.r._i - b.r._i;
      const c = numerico ? a.v - b.v : String(a.v).localeCompare(String(b.v), "pt-BR", {numeric: true, sensitivity: "base"});
      return c * s || a.r._i - b.r._i;
    });
    ordem = itens.map((x) => x.r);
  }
  corpo.append(...ordem);
}
