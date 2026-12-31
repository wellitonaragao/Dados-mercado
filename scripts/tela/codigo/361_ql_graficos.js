// ---------------- Quant Lab: gráficos e tabelas dos resultados

function qlColunas(g, itens, cfg) {
  g.replaceChildren();
  if (!itens.length) return vazio(g, "Sem resultado para mostrar.");
  const W = Math.max(300, g.clientWidth || 640),
    H = cfg.H || 280,
    m = {t: 12, r: 12, b: 34, l: 52};
  const x = d3
    .scaleBand(
      itens.map((i) => i.rot),
      [m.l, W - m.r],
    )
    .padding(0.15);
  const ys = [0, ...itens.map((i) => i.v)].concat(itens.flatMap((i) => i.lim || []));
  const y = d3.scaleLinear(d3.extent(ys), [H - m.b, m.t]).nice();
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", cfg.aria || "");
  const passo = Math.max(1, Math.ceil(itens.length / (W < 600 ? 8 : 16)));
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(
      d3
        .axisBottom(x)
        .tickValues(itens.map((i) => i.rot).filter((_, k) => k % passo === 0))
        .tickSizeOuter(0),
    );
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickFormat(cfg.fy || ((v) => L.format(",.2~f")(v)))
        .tickSizeOuter(0),
    );
  svg
    .append("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#8FA1B2");
  if (cfg.limites)
    cfg.limites.forEach((l) =>
      svg
        .append("line")
        .attr("x1", m.l)
        .attr("x2", W - m.r)
        .attr("y1", y(l))
        .attr("y2", y(l))
        .attr("stroke", "#AEBDCB")
        .attr("stroke-dasharray", "4 3"),
    );
  svg
    .append("g")
    .selectAll("rect")
    .data(itens)
    .join("rect")
    .attr("x", (i) => x(i.rot))
    .attr("width", x.bandwidth())
    .attr("y", (i) => y(Math.max(0, i.v)))
    .attr("height", (i) => Math.max(1, Math.abs(y(i.v) - y(0))))
    .attr("fill", (i) => i.cor || (i.v >= 0 ? COR[0] : COR[5]))
    .append("title")
    .text((i) => i.titulo || `${i.rot}: ${qlN(i.v, 3)}`);
  if (cfg.rotX)
    svg
      .append("text")
      .attr("x", (m.l + W - m.r) / 2)
      .attr("y", H - 4)
      .attr("text-anchor", "middle")
      .attr("font-size", 12)
      .attr("fill", "#465768")
      .text(cfg.rotX);
}
function qlHistograma(g, x, cfg) {
  g.replaceChildren();
  const h = QL.histograma(x, cfg.bins || 40);
  if (!h.length) return vazio(g, "Poucos dados para o histograma.");
  const W = Math.max(300, g.clientWidth || 640),
    H = 280,
    m = {t: 12, r: 12, b: 34, l: 52};
  const xs = d3.scaleLinear([h[0].x0, h[h.length - 1].x1], [m.l, W - m.r]);
  const mu = QL.media(x),
    sd = QL.desvio(x),
    pdf = (v) => Math.exp(-0.5 * ((v - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
  const topo = Math.max(...h.map((b) => b.dens), sd ? pdf(mu) : 0),
    y = d3.scaleLinear([0, topo], [H - m.b, m.t]).nice();
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", cfg.aria || "");
  semSobrepor(
    svg
      .append("g")
      .attr("transform", `translate(0,${H - m.b})`)
      .call(
        d3
          .axisBottom(xs)
          .ticks(W < 600 ? 5 : 10)
          .tickFormat((v) => L.format(",.2~f")(v))
          .tickSizeOuter(0),
      ),
  );
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(4)
        .tickFormat((v) => L.format(",.2~f")(v))
        .tickSizeOuter(0),
    );
  svg
    .append("g")
    .selectAll("rect")
    .data(h)
    .join("rect")
    .attr("x", (b) => xs(b.x0) + 0.5)
    .attr("width", (b) => Math.max(0.5, xs(b.x1) - xs(b.x0) - 1))
    .attr("y", (b) => y(b.dens))
    .attr("height", (b) => y(0) - y(b.dens))
    .attr("fill", COR[2])
    .append("title")
    .text((b) => `${qlN(b.x0)} a ${qlN(b.x1)}: ${b.n} observações`);
  if (sd) {
    const pts = d3.range(0, 121).map((i) => h[0].x0 + ((h[h.length - 1].x1 - h[0].x0) * i) / 120);
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", COR[1])
      .attr("stroke-width", 2)
      .attr(
        "d",
        d3.line(
          (v) => xs(v),
          (v) => y(pdf(v)),
        )(pts),
      );
  }
  (cfg.marcas || []).forEach(([v, rot]) => {
    if (v == null) return;
    svg
      .append("line")
      .attr("x1", xs(v))
      .attr("x2", xs(v))
      .attr("y1", m.t)
      .attr("y2", H - m.b)
      .attr("stroke", COR[5])
      .attr("stroke-dasharray", "4 3");
    svg
      .append("text")
      .attr("x", xs(v) + 4)
      .attr("y", m.t + 12)
      .attr("font-size", 12)
      .attr("fill", "#465768")
      .text(rot);
  });
}
function qlLinhasTempo(g, datas, series, cfg = {}) {
  const ss = series.map((s, i) => ({
    nome: s.nome,
    ...(s.estilo || estilo(i)),
    largura: s.largura,
    pts: datas.map((k, t) => ({x: qlData(k), y: s.v[t]})).filter((p) => p.y != null),
  }));
  linhas(g, {
    series: ss,
    fx: (d) => d3.utcFormat(datas.length && datas[0].length === 7 ? "%Y" : "%m/%Y")(d),
    fy: cfg.fy || ((v) => L.format(",.2~f")(v)),
    fTip: cfg.fTip,
    aria: cfg.aria || "",
    zero: cfg.zero,
    banda: cfg.banda,
    marcos: false,
    variacao: false,
    H: cfg.H,
    tituloTip: (xv) => (datas.length && datas[0].length === 7 ? fMesAnoT(new Date(xv)) : fData(new Date(xv))),
  });
}
function qlDispersao(g, x, y, cfg) {
  const pts = [];
  x.forEach((v, i) => {
    if (v != null && y[i] != null) pts.push({x: v, y: y[i]});
  });
  const series = [{nome: cfg.nome || "Observações", cor: COR[0], soPontos: true, pts}];
  if (cfg.reta && pts.length > 2) {
    const [a, b] = cfg.reta,
      lo = d3.min(pts, (p) => p.x),
      hi = d3.max(pts, (p) => p.x);
    series.push({
      nome: "Reta da regressão",
      cor: COR[1],
      largura: 2.5,
      pts: [
        {x: lo, y: a + b * lo},
        {x: hi, y: a + b * hi},
      ],
    });
  }
  linhas(g, {
    series,
    tipoX: "linear",
    fx: (v) => L.format(",.3~f")(v),
    fy: (v) => L.format(",.3~f")(v),
    aria: cfg.aria || "",
    variacao: false,
    marcos: false,
    rotX: cfg.rotX,
    tituloTip: (xv) => `${cfg.rotX || "x"}: ${L.format(",.3~f")(xv)}`,
  });
}
function qlCorCel(r) {
  if (r == null) return "transparent";
  const a = Math.min(1, Math.abs(r)) * 0.75;
  return r >= 0 ? `rgba(50,145,164,${a})` : `rgba(217,105,74,${a})`;
}

function qlEstatTab(saida, titulo, cab, linhasT) {
  saida.tabelas.push({titulo, cab, linhas: linhasT});
}

function qlColunasGrupo(g, cfg) {
  g.replaceChildren();
  const W = Math.max(300, g.clientWidth || 640),
    H = 280,
    m = {t: 12, r: 12, b: 30, l: 52};
  const aperta = d3.max(cfg.cats, (c) => c.length) * 6.6 > (W - m.l - m.r) / cfg.cats.length;
  if (aperta) m.b += 14; // nomes que se encostariam ficam em duas alturas
  const x0 = d3.scaleBand(cfg.cats, [m.l, W - m.r]).padding(0.2),
    x1 = d3
      .scaleBand(
        cfg.series.map((s) => s.nome),
        [0, x0.bandwidth()],
      )
      .padding(0.08);
  const ys = [0, ...cfg.series.flatMap((s) => s.v.filter((v) => v != null))],
    y = d3.scaleLinear(d3.extent(ys), [H - m.b, m.t]).nice();
  const svg = d3.select(g).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", cfg.titulo);
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x0).tickSizeOuter(0))
    .selectAll(".tick text")
    .attr("dy", (c, i) => (aperta && i % 2 ? "2em" : "0.71em"));
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickFormat((v) => L.format(",.0f")(v))
        .tickSizeOuter(0),
    );
  svg
    .append("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#8FA1B2");
  cfg.series.forEach((s, i) =>
    svg
      .append("g")
      .selectAll("rect")
      .data(cfg.cats.map((c, k) => [c, s.v[k]]).filter(([, v]) => v != null))
      .join("rect")
      .attr("x", ([c]) => x0(c) + x1(s.nome))
      .attr("width", x1.bandwidth())
      .attr("y", ([, v]) => y(Math.max(0, v)))
      .attr("height", ([, v]) => Math.max(1, Math.abs(y(v) - y(0))))
      .attr("fill", COR[i % COR.length])
      .append("title")
      .text(([c, v]) => `${s.nome}, ${c}: ${qlN(v, 1)}%`),
  );
}
function qlDesenharGrafico(box, gr) {
  const s = el("div", {class: "ql-graf"}, el("h3", {text: gr.titulo}));
  box.appendChild(s);
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  if (gr.tipo === "tempo") {
    if (gr.series.length > 1)
      legenda(
        s,
        gr.series.map((x, i) => [x.nome, x.estilo || estilo(i)]),
      );
    s.appendChild(g);
    qlLinhasTempo(g, gr.datas, gr.series, {zero: gr.zero, fy: gr.fy, aria: gr.titulo});
  } else if (gr.tipo === "disp") qlDispersao(g, gr.x, gr.y, {reta: gr.reta, rotX: gr.rotX, aria: gr.titulo});
  else if (gr.tipo === "hist") qlHistograma(g, gr.x, {marcas: gr.marcas, aria: gr.titulo});
  else if (gr.tipo === "colunas") qlColunas(g, gr.itens, {rotX: gr.rotX, limites: gr.limites, aria: gr.titulo});
  else if (gr.tipo === "colunasGrupo") {
    legenda(
      s,
      gr.series.map((x, i) => [x.nome, {cor: COR[i % COR.length]}]),
    );
    s.appendChild(g);
    qlColunasGrupo(g, gr);
  } else if (gr.tipo === "barras") {
    g.remove();
    barrasDesvio(s, gr.itens, {fx: (v) => L.format(",.0f")(v), aria: gr.titulo, ml: 150});
  } else if (gr.tipo === "linear")
    linhas(g, {
      series: gr.series.map((x, i) => ({nome: x.nome, ...estilo(i), pontos: true, pts: gr.x.map((k, j) => ({x: k, y: x.v[j]}))})),
      tipoX: "linear",
      fx: (v) => String(v),
      fy: (v) => L.format(",.2~f")(v),
      zero: "sempre",
      marcos: false,
      variacao: false,
      rotX: gr.rotX,
      aria: gr.titulo,
      tituloTip: (xv) => `Dia ${xv}`,
    });
  else if (gr.tipo === "cargas") {
    legenda(
      s,
      gr.cargas.map((_, i) => [`CP${i + 1}`, estilo(i)]),
    );
    s.appendChild(g);
    linhas(g, {
      series: gr.cargas.map((c, i) => ({nome: `CP${i + 1}`, ...estilo(i), pontos: true, pts: c.map((v, j) => ({x: j, y: v}))})),
      tipoX: "linear",
      ticks: gr.nomes.map((_, j) => j),
      fx: (v) => gr.nomes[Math.round(v)] || "",
      fy: (v) => L.format(",.2~f")(v),
      zero: "sempre",
      marcos: false,
      variacao: false,
      aria: gr.titulo,
      tituloTip: (xv) => gr.nomes[Math.round(xv)] || "",
    });
  } else if (gr.tipo === "leque")
    linhas(g, {
      series: ["p25", "p50", "p75"].map((q, i) => ({
        nome: {p25: "Percentil 25", p50: "Mediana", p75: "Percentil 75"}[q],
        ...(i === 1 ? estilo(0) : {cor: COR[2], tracejada: true}),
        pts: gr.leque.map((o, h) => ({x: h, y: o[q]})),
      })),
      banda: gr.leque.map((o, h) => ({x: h, lo: o.p5, hi: o.p95})),
      tipoX: "linear",
      fx: (v) => String(v),
      fy: (v) => "R$ " + L.format(",.2f")(v),
      marcos: false,
      variacao: false,
      rotX: "Meses",
      aria: gr.titulo,
      tituloTip: (xv) => `Mês ${xv}`,
    });
  else if (gr.tipo === "fronteira") {
    legenda(s, [
      ["Fronteira", estilo(0)],
      ["Ativos", {cor: COR[1]}],
      ["Mínima variância e máximo Sharpe", {cor: COR[3]}],
    ]);
    s.appendChild(g);
    const pr = [
      {nome: "Fronteira", ...estilo(0), pontos: true, pts: gr.f.pontos.map((p) => ({x: p.risco, y: p.ret}))},
      ...gr.ativos.map((a) => ({nome: a.nome, cor: COR[1], soPontos: true, pts: [{x: a.risco, y: a.ret}]})),
      {nome: "Mínima variância", cor: COR[3], soPontos: true, pts: [{x: gr.f.minimaVariancia.risco, y: gr.f.minimaVariancia.ret}]},
      {nome: "Máximo Sharpe", cor: COR[3], soPontos: true, pts: [{x: gr.f.maxSharpe.risco, y: gr.f.maxSharpe.ret}]},
    ];
    linhas(g, {
      series: pr,
      tipoX: "linear",
      fx: (v) => L.format(",.0f")(v) + "%",
      fy: (v) => L.format(",.1f")(v) + "%",
      marcos: false,
      variacao: false,
      rotX: "Volatilidade anual",
      aria: gr.titulo,
      tituloTip: (xv) => `Volatilidade ${qlN(xv, 1)}%`,
    });
  }
}
function qlMatriz(box, mt) {
  const tb = el(
    "tbody",
    {},
    mt.M.map((r, i) =>
      el(
        "tr",
        {},
        el("td", {text: mt.nomes[i]}),
        r.map((v) => {
          const td = el("td", {text: qlN(v, 2), class: "ql-cel"});
          td.style.background = qlCorCel(i === r.indexOf(v) && v === 1 ? null : v);
          return td;
        }),
      ),
    ),
  );
  box.appendChild(
    el(
      "div",
      {class: "tabela-wrap"},
      el(
        "table",
        {class: "ql-matriz"},
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            el("th", {text: ""}),
            mt.nomes.map((n) => el("th", {text: n})),
          ),
        ),
        tb,
      ),
    ),
  );
  box.appendChild(
    el("p", {
      class: "nota",
      text: "Azul: correlação positiva; laranja: negativa. Quanto mais forte a cor, maior a correlação em valor absoluto.",
    }),
  );
}
