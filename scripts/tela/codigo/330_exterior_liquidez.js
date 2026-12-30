// ---------------- página Exterior: Liquidez global – bancos centrais, condições financeiras, fluxos e commodities (etapa 08; dados de scripts/contas/liquidez_painel.py)
const LQ = D.lq || {};
const lqNota = (s, k) => {
  const t = ((LQ.cfg || {}).notas || {})[k];
  if (t) s.appendChild(el("p", {class: "nota", text: t}));
};
const lqPerc = (v) => (v == null ? "–" : L.format(".0f")(v));
const lqBi = (v, k = 0) => (v == null ? "–" : `US$ ${erN(v, k)} bi`);
// Diagrama de transmissão: mesmo desenho do diagrama da política monetária, com dados de config/liquidez.json.
function lqDiagrama(s, est, TR) {
  const W = 900,
    H = 380,
    cx = el("div", {class: "pm-diag tabela-wrap"}),
    info = el("div", {class: "pm-diag-info", "aria-live": "polite"});
  s.append(cx, info);
  const svg = d3
    .select(cx)
    .append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "group")
    .attr("aria-label", "Diagrama de transmissão de choques externos aos ativos brasileiros");
  svg
    .append("defs")
    .append("marker")
    .attr("id", "lq-seta")
    .attr("viewBox", "0 0 10 10")
    .attr("refX", 9)
    .attr("refY", 5)
    .attr("markerWidth", 7)
    .attr("markerHeight", 7)
    .attr("orient", "auto")
    .append("path")
    .attr("d", "M0,0L10,5L0,10z")
    .attr("fill", "currentColor");
  const mx = d3.max(TR.nos, (n) => n.x) || 1,
    my = d3.max(TR.nos, (n) => n.y) || 1,
    bw = 160,
    bh = 46;
  const P = new Map(
    TR.nos.map((n) => [
      n.id,
      Object.assign({}, n, {x: (bw / 2 + 8 + (n.x * (W - bw - 16)) / mx) / W, y: (bh / 2 + 8 + (n.y * (H - bh - 16)) / my) / H}),
    ]),
  );
  const quebra = (t) => {
    if (t.length <= 20) return [t];
    const ws = t.split(" ");
    let best = 1,
      dif = 1e9;
    for (let i = 1; i < ws.length; i++) {
      const a = ws.slice(0, i).join(" ").length,
        b = ws.slice(i).join(" ").length;
      if (Math.abs(a - b) < dif) {
        dif = Math.abs(a - b);
        best = i;
      }
    }
    return [ws.slice(0, best).join(" "), ws.slice(best).join(" ")];
  };
  const ponta = (l, eixo) => {
    const a = P.get(l.de),
      b = P.get(l.para),
      dx = (b.x - a.x) * W,
      dy = (b.y - a.y) * H,
      k = Math.max(Math.abs(dx) / (bw / 2 + 6), Math.abs(dy) / (bh / 2 + 6));
    return eixo === "x" ? b.x * W - dx / k : b.y * H - dy / k;
  };
  const lig = svg
    .append("g")
    .selectAll("line")
    .data(TR.ligacoes)
    .join("line")
    .attr("class", "pm-lig")
    .attr("x1", (l) => P.get(l.de).x * W)
    .attr("y1", (l) => P.get(l.de).y * H)
    .attr("x2", (l) => ponta(l, "x"))
    .attr("y2", (l) => ponta(l, "y"))
    .attr("marker-end", "url(#lq-seta)");
  const nos = svg
    .append("g")
    .selectAll("g")
    .data([...P.values()])
    .join("g")
    .attr("class", "pm-no")
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr("aria-label", (n) => n.titulo)
    .attr("transform", (n) => `translate(${n.x * W - bw / 2},${n.y * H - bh / 2})`);
  nos.append("rect").attr("width", bw).attr("height", bh).attr("rx", 8);
  nos
    .append("text")
    .attr("text-anchor", "middle")
    .each(function (n) {
      const ls = quebra(n.titulo),
        t = d3.select(this);
      ls.forEach((x, i) =>
        t
          .append("tspan")
          .attr("x", bw / 2)
          .attr("y", bh / 2 + 4 + (i - (ls.length - 1) / 2) * 14)
          .text(x),
      );
    });
  const sentido = (sg) => (sg === "+" ? "sobe" : sg === "−" || sg === "-" ? "cai" : sg);
  const escolher = (id) => {
    est.no = id;
    const n = P.get(id),
      sai = TR.ligacoes.filter((l) => l.de === id);
    nos.classed("ativo", (o) => o.id === id);
    lig.classed("ativa", (l) => l.de === id).classed("apagada", (l) => l.de !== id);
    const chega = TR.ligacoes.filter((l) => l.para === id).map((l) => P.get(l.de).titulo);
    info.replaceChildren(
      el("h3", {text: n.titulo}),
      chega.length ? el("p", {class: "nota", text: "Recebe efeito de: " + chega.join(", ") + "."}) : el("span"),
      ...sai.map((l) =>
        el(
          "p",
          {},
          el("b", {text: `→ ${P.get(l.para).titulo} (${sentido(l.sinal)} num aperto externo): `}),
          l.texto,
          l.condicao ? el("span", {class: "nota", text: ` Vale quando: ${l.condicao}.`}) : null,
        ),
      ),
      sai.length ? el("span") : el("p", {class: "nota", text: "Este é um ponto de chegada do diagrama."}),
    );
  };
  nos
    .on("click", (ev, n) => escolher(n.id))
    .on("keydown", (ev, n) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        escolher(n.id);
      }
    });
  escolher(P.has(est.no) ? est.no : TR.nos[0].id);
}

// O que mais de uma seção desta aba usa.
function lqComum(d) {
  const est = ESTADO.lq || (ESTADO.lq = {});
  const BC = LQ.bancos_centrais || {},
    CO = LQ.condicoes || {},
    FL = LQ.fluxos || {},
    CT = LQ.cot || {},
    CM = LQ.commodities || {},
    CF = LQ.cfg || {};
  if (!BC.fed && !(CO.tabela || []).length) {
    const s0 = secao("Liquidez global", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados de liquidez global nesta versão da página.");
    return null;
  }
  const FU = BC.fed_ultimo || {},
    IN = BC.internacional || {},
    tot = erUlt(erSer(IN.mensal, "total"));
  const cond = (id) => (CO.tabela || []).find((r) => r.id === id);
  const ofr = cond("ofr"),
    dol = cond("dolar");
  cartoes([
    {
      rot: FU.data ? `Liquidez líquida do Fed – ${fd(FU.data)}` : "Liquidez líquida do Fed",
      val: FU.liquida != null ? `US$ ${erN(FU.liquida / 1000, 2)} tri` : "–",
      var:
        FU.liquida != null
          ? `4 semanas: ${gmSinal(FU.var_liquida_4s, 0, " bi")}; 52 semanas: ${gmSinal(FU.var_liquida_52s, 0, " bi")}`
          : "",
      serie: erSer(BC.fed, "liquida")
        .slice(-104)
        .map((p) => p.y),
    },
    {
      rot: tot ? `Ativos de 6 bancos centrais – ${mesAno(tot.d)}` : "Ativos de 6 bancos centrais",
      val: tot ? `US$ ${erN(tot.y, 1)} tri` : "–",
      var: "Fed, BCE, BoJ, PBoC, BoE e SNB, em dólar (BIS)",
      serie: erSer(IN.mensal, "total")
        .slice(-60)
        .map((p) => p.y),
    },
    {
      rot: ofr ? `Estresse financeiro OFR – ${fd(ofr.data)}` : "Estresse financeiro OFR",
      val: ofr ? erN(ofr.valor, 2) : "–",
      var: ofr ? `percentil ${lqPerc(ofr.percentil)} em 10 anos (0 = média histórica)` : "",
      serie: erSer(CO.estresse, "ofr")
        .slice(-104)
        .map((p) => p.y),
    },
    {
      rot: dol ? `Dólar amplo do Fed – ${fd(dol.data)}` : "Dólar amplo do Fed",
      val: dol ? erN(dol.valor, 1) : "–",
      var: dol ? `percentil ${lqPerc(dol.percentil)} em 10 anos; 12 meses: ${gmSinal(dol.var_12m, 1)}` : "",
      serie: [],
    },
  ]);
  return {est, BC, CO, FL, CT, CM, CF, FU, IN, tot};
}

function visaoLiquidez(d) {
  const comum = lqComum(d);
  if (!comum) return;
  lqFed(comum);
  lqBancosCentrais(comum);
  lqCondicoes(comum);
  lqFluxosBrasil(comum);
  lqPosicoes(comum);
  lqCommodities(comum);
  lqEstoques(comum);
  lqCurvasFuturas(comum);
  lqGraos(comum);
  lqCorrelacoes(comum);
  lqTransmissao(comum);
  lqEntenda(comum);
  lqFontes(comum);
}
