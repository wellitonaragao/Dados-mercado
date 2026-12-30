// ============================================================ Cenário (página principal)
const HOJE_PAG = (D.gerado || "").replace(/^(\d\d)\/(\d\d)\/(\d{4}).*/, "$3-$2-$1");
const CEN = D.cenario || {};
const REGIOES = [
  ["brasil", "Brasil"],
  ["eua", "Estados Unidos"],
  ["china", "China"],
  ["mundo", "Resto do mundo"],
];
const FOCO_LEIT = {brasil: "Brasil", eua: "EUA", china: "China", mundo: "Resto do mundo"};
const DIRECAO = {alta: "↑ subindo", baixa: "↓ caindo", estavel: "→ estável", misto: "↕ misto"}; // texto ao lado do ícone
const AVAL = {bom: "bom", ruim: "ruim", atencao: "atenção", neutro: "neutro"};
const ICONE_DIR = {alta: "trending-up", baixa: "trending-down", estavel: "move-right", misto: "arrow-up-down"};
// Eventos que mais pesam no cenário (guerras, crises): seção só aparece quando o resumo traz algum
function desenharEventos(R) {
  const ev = (R.eventos || []).filter((x) => x && x.titulo);
  if (!ev.length) return;
  const sec = el("section", {class: "bloco"});
  conteudo.appendChild(sec);
  sec.appendChild(el("h2", {text: "Eventos que mais pesam no cenário"}));
  sec.appendChild(
    el("p", {
      class: "sub",
      text: "Os acontecimentos com maior efeito sobre a economia mundial hoje. Cada um conta a história do começo: por que existe, como começou, o que aconteceu desde então até os últimos dias, e por onde chega aos mercados. Clique no título para ler.",
    }),
  );
  ev.forEach((x, i) => {
    const corpo = el("div", {class: "corpo-ev"});
    (x.secoes || []).forEach((p) => {
      if (p.titulo) corpo.appendChild(el("h4", {text: p.titulo}));
      (Array.isArray(p.texto) ? p.texto : [p.texto]).forEach((t) => corpo.appendChild(el("p", {style: "margin:0 0 8px", text: t})));
    });
    if ((x.fontes || []).length)
      corpo.appendChild(
        el(
          "div",
          {class: "fontes", style: "font-size:12.5px;color:var(--texto-2)"},
          "Fontes: ",
          x.fontes.map((f) => linkExt(f.link, f.nome)),
        ),
      );
    sec.appendChild(
      el(
        "details",
        {class: "evento", ...(i === 0 && ev.length === 1 ? {open: ""} : {})},
        el(
          "summary",
          {},
          el(
            "span",
            {class: "ev-tit"},
            el("span", {text: x.titulo}),
            x.atualizado_em
              ? el("span", {
                  class: "sub",
                  style: "font-weight:400;font-size:12.5px;margin-left:8px",
                  text: "atualizado em " + fd(x.atualizado_em),
                })
              : null,
            x.resumo ? el("span", {class: "lead", text: x.resumo}) : null,
            el("span", {class: "ler", text: "Ler o contexto completo"}),
          ),
        ),
        corpo,
      ),
    );
  });
}
// "83,3% do PIB": o número grande e a unidade pequena; a data de um dado mensal (dia 1º) vira "nov/26"
const comUnidade = (v) => {
  const m = /^(\S*\d\S*) (\D.{2,})$/.exec(String(v));
  return m ? [m[1], el("small", {text: " " + m[2]})] : [String(v)];
};
// "-0,00 pts" e "+0 bps" viram "0"; o hífen vira sinal de menos
const sinalVar = (t) =>
  String(t)
    .replace(/^-/, "−")
    .replace(/^[+−](?=0(,0+)?(?![\d,]))/, "");
const dataNumero = (d) =>
  !d ? "" : d.length === 7 || (d.endsWith("-01") && d < HOJE_PAG.slice(0, 7)) ? `${MES[+d.slice(5, 7) - 1]}/${d.slice(2, 4)}` : fd(d);
function linkExt(href, texto) {
  return el("a", {href, target: "_blank", rel: "noopener", text: texto});
}
// ============================================================ rolagem nativa do navegador; um laço só para o que acompanha a posição
const QUADRO = new Set();
const REDUZIDO = matchMedia("(prefers-reduced-motion: reduce)").matches;
(function laco() {
  QUADRO.forEach((f) => f());
  requestAnimationFrame(laco);
})();

// voltar ao topo: aparece depois de uma tela de rolagem, some enquanto o gráfico da Selic ocupa a tela
(function botaoTopo() {
  const b = document.getElementById("btn-topo"),
    bs = document.getElementById("btn-secoes");
  if (!b) return;
  let vis = null,
    visS = null,
    y0 = scrollY,
    subindo = false;
  QUADRO.add(() => {
    const st = document.querySelector(".selic-stage:not(.parado)"),
      vh = innerHeight;
    let palco = false;
    if (st) {
      const r = st.getBoundingClientRect();
      palco = r.top <= topoFixo() + 1 && r.bottom > vh;
    }
    const v = scrollY > vh * 0.9 && !palco;
    if (v !== vis) {
      vis = v;
      b.classList.toggle("visivel", v);
    }
    // Seções: só no celular e no tablet, quando a página tem índice
    // aparece ao rolar para cima e some ao descer: parado, cobria os números do eixo dos gráficos
    if (Math.abs(scrollY - y0) > 8) {
      subindo = scrollY < y0;
      y0 = scrollY;
    }
    const vs =
      !!bs &&
      subindo &&
      innerWidth <= 1100 &&
      scrollY > vh * 0.6 &&
      !palco &&
      !CHEIO &&
      !document.documentElement.classList.contains("apresentacao");
    if (vs !== visS) {
      visS = vs;
      bs.classList.toggle("visivel", vs);
    }
  });
  b.onclick = () => {
    scrollTo({top: 0, behavior: REDUZIDO ? "auto" : "smooth"});
    // o foco vai para a aba aberta, no topo, para quem navega pelo teclado
    const alvo = document.querySelector("#abas .cat.ativa > button") || document.querySelector("#abas button");
    alvo?.focus({preventScroll: true});
  };
})();
const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  faixaDe = (v, a, b) => limitar((v - a) / (b - a)),
  saida3 = (t) => 1 - (1 - t) ** 3;
