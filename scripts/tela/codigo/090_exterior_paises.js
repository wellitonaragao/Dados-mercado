// ============================================================ comparação entre países (scripts/contas/mundo_painel.py)
const MUNDO_AV = ["US", "XM", "DE", "FR", "IT", "ES", "GB", "JP", "CA", "AU", "CH", "KR"];
const MUNDO_EM = ["CN", "IN", "ID", "BR", "MX", "CL", "CO", "PE", "ZA", "TR"];
const NOME_PAIS = {
  US: "EUA",
  XM: "Zona do Euro",
  DE: "Alemanha",
  FR: "França",
  IT: "Itália",
  ES: "Espanha",
  GB: "Reino Unido",
  JP: "Japão",
  CA: "Canadá",
  AU: "Austrália",
  CH: "Suíça",
  KR: "Coreia do Sul",
  CN: "China",
  IN: "Índia",
  ID: "Indonésia",
  BR: "Brasil",
  MX: "México",
  CL: "Chile",
  CO: "Colômbia",
  PE: "Peru",
  ZA: "África do Sul",
  TR: "Turquia",
  G20: "G20",
};
const mapaDe = (x) => (x ? new Map(x.d.map((dd, i) => [dd, x.v[i]])) : new Map());
const mesMais = (m, k) => d3.utcFormat("%Y-%m-01")(d3.utcMonth.offset(pData(m), k));
const fTri = (m) => {
  const mm = +m.slice(5, 7);
  return mm % 3 ? mesAno(m) : `${mm / 3}º tri/${m.slice(2, 4)}`;
};
const ultAte = (mp, d) => {
  let r = null;
  for (const [k, v] of mp) if (k <= d && v != null && (!r || k > r[0])) r = [k, v];
  return r;
};

// Colunas do mapa de calor: últimos 13 meses, ou fins de trimestre dos últimos 3 anos mais o mês mais recente.
function colunasMapa(ult, modo) {
  const meses = d3
    .range(modo === "mes" ? 13 : 38)
    .map((k) => mesMais(ult, -k))
    .reverse();
  if (modo === "mes") return meses;
  const tri = meses.filter((m) => +m.slice(5, 7) % 3 === 0).slice(-12);
  if (tri[tri.length - 1] !== ult) tri.push(ult);
  return tri;
}
// Valor da coluna: no trimestre, aceita o mês anterior se o país ainda não publicou o último mês do trimestre (inflação trimestral).
const valorCol = (mp, c, modo) =>
  mp.has(c) ? mp.get(c) : modo === "tri" && +c.slice(5, 7) % 3 === 0 ? (mp.get(mesMais(c, -1)) ?? mp.get(mesMais(c, -2)) ?? null) : null;

// Mês de referência de um mapa entre países: o último dado da maioria (no empate, o mais novo).
const mesComum = (meses) =>
  d3.greatest(
    d3.rollup(
      meses,
      (v) => v.length,
      (m) => m,
    ),
    ([m, n]) => `${String(n).padStart(3, "0")} ${m}`,
  )[0];
// Quem não tem o mês da última coluna mostra o último mês que publicou (mais antigo ou mais novo), marcado como tal.
function ultimoNaColuna(v, c, mp, col, d) {
  const u = ultAte(mp, d);
  if (!u || u[0] === col) return null;
  v[col] = u[1];
  c[col] = null;
  return {[col]: mesAno(u[0])};
}
function blocoMapa(s, est, padrao, desenhar) {
  if (!est.modo) est.modo = padrao;
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Colunas:"}),
      grupoOpcoes(
        [
          ["tri", "Trimestres"],
          ["mes", "Meses"],
        ],
        est.modo,
        (v) => {
          est.modo = v;
          box.replaceChildren();
          desenhar(box, v);
        },
      ),
    ),
  );
  const box = el("div");
  s.appendChild(box);
  desenhar(box, est.modo);
}

// Barras horizontais em torno de zero (ex.: inflação menos a meta).
function barrasDesvio(s, itens, cfg) {
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  const H = itens.length * (itens.length > 16 ? 21 : 26) + 30,
    m = {t: 6, r: cfg.mr || 56, b: 24, l: cfg.ml || 110},
    W = Math.max(300, g.clientWidth || 640);
  const ext = d3.extent([0, ...itens.map((i) => i.v)]);
  const x = d3.scaleLinear(ext, [m.l, W - m.r]).nice(),
    y = d3
      .scaleBand(
        itens.map((i) => i.rot),
        [m.t, H - m.b],
      )
      .padding(0.25);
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
          .axisBottom(x)
          .ticks(W < 600 ? 4 : 8)
          .tickFormat(fEixo(x.ticks(W < 600 ? 4 : 8), cfg.fx))
          .tickSizeOuter(0),
      ),
  );
  svg
    .append("line")
    .attr("x1", x(0))
    .attr("x2", x(0))
    .attr("y1", m.t)
    .attr("y2", H - m.b)
    .attr("stroke", "#8FA1B2");
  const lin = svg.append("g").selectAll("g").data(itens).join("g");
  lin
    .append("text")
    .attr("x", m.l - 8)
    .attr("y", (i) => y(i.rot) + y.bandwidth() / 2)
    .attr("dy", "0.35em")
    .attr("text-anchor", "end")
    .attr("fill", "#242F3A")
    .attr("font-size", 12)
    .text((i) => i.rot);
  lin
    .append("rect")
    .attr("x", (i) => x(Math.min(0, i.v)))
    .attr("width", (i) => Math.abs(x(i.v) - x(0)))
    .attr("y", (i) => y(i.rot))
    .attr("height", y.bandwidth())
    .attr("fill", (i) => i.cor)
    .append("title")
    .text((i) => i.titulo);
  lin
    .append("text")
    .attr("x", (i) => (i.v >= 0 ? x(i.v) + 4 : x(0) + 4))
    .attr("y", (i) => y(i.rot) + y.bandwidth() / 2)
    .attr("dy", "0.35em")
    .attr("text-anchor", "start")
    .attr("fill", "#465768")
    .attr("font-size", 11)
    .text((i) => (i.txt == null ? "" : sinalVar(i.txt)));
}

// Colunas pequenas (small multiples): um valor por mês, positivo em azul e negativo em laranja, com a escala do próprio gráfico.
function colunasMini(g, rows, cfg) {
  const box = el("div", {class: "grafico"});
  g.appendChild(box);
  const W = Math.max(220, box.clientWidth || 300),
    H = cfg.H || 130,
    m = {t: 8, r: 8, b: 20, l: 40};
  const x = d3
    .scaleBand(
      rows.map((r) => r.data),
      [m.l, W - m.r],
    )
    .padding(0.2);
  const y = d3
    .scaleLinear(
      [
        Math.min(
          0,
          d3.min(rows, (r) => r.v),
        ),
        Math.max(
          0,
          d3.max(rows, (r) => r.v),
        ),
      ],
      [H - m.b, m.t],
    )
    .nice();
  const svg = d3
    .select(box)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", cfg.aria || "");
  // marcas só em janeiro (o ano), longe das bordas
  const ticks = rows.map((r) => r.data).filter((s) => s.slice(5, 7) === "01");
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(
      d3
        .axisBottom(x)
        .tickValues(ticks)
        .tickFormat((s) => s.slice(0, 4))
        .tickSizeOuter(0)
        .tickSize(0),
    )
    .call((a) => a.select(".domain").remove());
  const amp = y.domain()[1] - y.domain()[0];
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(3)
        .tickFormat((v) => L.format(amp < 6 ? ",.1~f" : ",.0f")(v))
        .tickSizeOuter(0),
    );
  svg
    .append("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#8FA1B2");
  svg
    .append("g")
    .selectAll("rect")
    .data(rows)
    .join("rect")
    .attr("x", (r) => x(r.data))
    .attr("width", x.bandwidth())
    .attr("y", (r) => y(Math.max(0, r.v)))
    .attr("height", (r) => Math.max(1, Math.abs(y(r.v) - y(0))))
    .attr("rx", 1.5)
    .attr("fill", (r) => (r.v >= 0 ? COR[0] : COR[5]))
    .append("title")
    .text((r) => `${mesAno(r.data)}: ${cfg.fTip(r.v)}`);
}

// Sazonalidade do IPCA (18/12/2026, no lugar da tabela): colunas com a média de cada mês nos 10 anos anteriores
// e, por cima, o ano anterior e o ano corrente como linhas com pontos. Passar o mouse num mês mostra os três valores.
function graficoSazonal(g, SZ, cfg) {
  g.replaceChildren();
  const rows = SZ.linhas,
    W = Math.max(300, g.clientWidth || 640),
    H = cfg.H || 280,
    m = {t: 14, r: 12, b: 28, l: 44};
  const cats = rows.map((r) => MES[r[0] - 1].slice(0, 3));
  const x = d3.scaleBand(cats, [m.l, W - m.r]).padding(0.22);
  const vals = rows.flatMap((r) => [r[1], r[2], r[3]]).filter((v) => v != null);
  const y = d3.scaleLinear([Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals))], [H - m.b, m.t]).nice();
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
      .call(d3.axisBottom(x).tickSizeOuter(0).tickSize(0))
      .call((a) => a.select(".domain").remove()),
  );
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickFormat((v) => L.format(",.1~f")(v))
        .tickSizeOuter(0),
    );
  svg
    .append("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#8FA1B2");
  svg
    .append("g")
    .selectAll("rect")
    .data(rows.filter((r) => r[1] != null))
    .join("rect")
    .attr("x", (r) => x(MES[r[0] - 1].slice(0, 3)))
    .attr("width", x.bandwidth())
    .attr("y", (r) => y(Math.max(0, r[1])))
    .attr("height", (r) => Math.max(1, Math.abs(y(r[1]) - y(0))))
    .attr("rx", 1.5)
    .attr("fill", cfg.corMedia)
    .attr("opacity", 0.55);
  const cx = (r) => x(MES[r[0] - 1].slice(0, 3)) + x.bandwidth() / 2;
  [
    [2, cfg.corAnt, true],
    [3, cfg.corAno, false],
  ].forEach(([k, cor, trac]) => {
    const pts = rows.filter((r) => r[k] != null);
    svg
      .append("path")
      .datum(pts)
      .attr("fill", "none")
      .attr("stroke", cor)
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", trac ? "5 4" : null)
      .attr(
        "d",
        d3
          .line()
          .x(cx)
          .y((r) => y(r[k])),
      );
    svg
      .append("g")
      .selectAll("circle")
      .data(pts)
      .join("circle")
      .attr("cx", cx)
      .attr("cy", (r) => y(r[k]))
      .attr("r", trac ? 3.5 : 4.5)
      .attr("fill", trac ? "var(--superficie, #fff)" : cor)
      .attr("stroke", cor)
      .attr("stroke-width", 2);
  });
  // faixa invisível por mês, só para a dica com os três valores
  svg
    .append("g")
    .selectAll("rect")
    .data(rows)
    .join("rect")
    .attr("x", (r) => x(MES[r[0] - 1].slice(0, 3)) - (x.step() * x.paddingInner()) / 2)
    .attr("width", x.step())
    .attr("y", m.t)
    .attr("height", H - m.t - m.b)
    .attr("fill", "transparent")
    .append("title")
    .text(
      (r) =>
        `${MES[r[0] - 1][0].toUpperCase() + MES[r[0] - 1].slice(1)}: ` +
        [
          ["média de 10 anos", r[1]],
          [SZ.ano - 1, r[2]],
          [SZ.ano, r[3]],
        ]
          .sort((a, b) => (b[1] ?? -Infinity) - (a[1] ?? -Infinity))
          .map(([n, v]) => `${n}: ${cfg.fmt(v)}`)
          .join("; "),
    );
}

// Barras empilhadas no tempo (contribuições para o crescimento), com o total marcado por um traço.
function barrasEmpilhadas(g, cfg) {
  g.replaceChildren();
  const rows = cfg.rows;
  if (!rows.length) return vazio(g, "Sem dados no período escolhido.");
  const W = Math.max(300, g.clientWidth),
    H = cfg.H || 300,
    m = {t: 10, r: W < 600 ? 22 : 12, b: 28, l: 44}; // margem maior no celular: o rótulo do último mês não corta
  const soma = (r, sinal) => d3.sum(r.vals.filter((v) => v != null && sinal * v > 0));
  const y = d3
    .scaleLinear(
      [
        Math.min(
          0,
          d3.min(rows, (r) => Math.min(soma(r, -1), r.total ?? 0)),
        ),
        Math.max(
          0,
          d3.max(rows, (r) => Math.max(soma(r, 1), r.total ?? 0)),
        ),
      ],
      [H - m.b, m.t],
    )
    .nice();
  m.l = Math.max(44, 14 + 7 * d3.max(y.ticks(6), (v) => String(cfg.fy(v)).length)); // números longos no eixo (−400,0) não cortam
  const x = d3
    .scaleBand(
      rows.map((r) => r.x),
      [m.l, W - m.r],
    )
    .padding(0.25);
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", cfg.aria || "");
  const passo = Math.ceil(rows.length / (W < 600 ? 5 : 10));
  semSobrepor(
    svg
      .append("g")
      .attr("transform", `translate(0,${H - m.b})`)
      .call(
        d3
          .axisBottom(x)
          .tickValues(rows.map((r) => r.x).filter((_, i) => (rows.length - 1 - i) % passo === 0))
          .tickFormat(cfg.fx)
          .tickSizeOuter(0),
      ),
  );
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(6)
        .tickFormat(fEixo(y.ticks(6), cfg.fy))
        .tickSizeOuter(0),
    );
  rows.forEach((r) => {
    let p = 0,
      n = 0;
    r.vals.forEach((v, k) => {
      if (v == null || v === 0) return;
      const y0 = v > 0 ? p : n,
        y1 = y0 + v;
      if (v > 0) p = y1;
      else n = y1;
      svg
        .append("rect")
        .attr("x", x(r.x))
        .attr("width", x.bandwidth())
        .attr("y", y(Math.max(y0, y1)))
        .attr("height", Math.abs(y(y0) - y(y1)))
        .attr("fill", cfg.comps[k].cor);
    });
  });
  if (y.domain()[0] < 0)
    svg
      .append("line")
      .attr("x1", m.l)
      .attr("x2", W - m.r)
      .attr("y1", y(0))
      .attr("y2", y(0))
      .attr("stroke", "#8FA1B2");
  rows
    .filter((r) => r.total != null && !cfg.semTraco)
    .forEach((r) =>
      svg
        .append("line")
        .attr("x1", x(r.x) - 2)
        .attr("x2", x(r.x) + x.bandwidth() + 2)
        .attr("y1", y(r.total))
        .attr("y2", y(r.total))
        .attr("stroke", "#242F3A")
        .attr("stroke-width", 3),
    );
  const tip = el("div", {class: "tip"});
  tip.hidden = true;
  g.appendChild(tip);
  svg
    .append("g")
    .selectAll("rect")
    .data(rows)
    .join("rect")
    .attr("x", (r) => x(r.x) - (x.step() * x.paddingInner()) / 2)
    .attr("width", x.step())
    .attr("y", m.t)
    .attr("height", H - m.t - m.b)
    .attr("fill", "transparent")
    .on("pointermove", (ev, r) => {
      const [px, py] = d3.pointer(ev, g);
      tip.replaceChildren(
        el("div", {class: "th", text: cfg.fTit(r.x)}),
        el("div", {class: "tr"}, el("b", {text: cfg.nomeTotal}), el("b", {text: r.total == null ? "–" : cfg.fTip(r.total)})),
        ...cfg.comps
          .map((c, k) => [c, r.vals[k]])
          .sort((a2, b2) => (b2[1] ?? -Infinity) - (a2[1] ?? -Infinity))
          .map(([c, v]) => {
            const a = el("span", {text: c.nome});
            a.style.color = c.cor === "#BAE1C9" ? "#0D4E2C" : c.cor;
            return el("div", {class: "tr"}, a, el("span", {text: v == null ? "–" : cfg.fTip(v)}));
          }),
      );
      tip.hidden = false;
      const w = tip.offsetWidth;
      let left = px + 14;
      if (left + w > W) left = px - w - 14;
      if (left < 0) left = 0;
      tip.style.left = left + "px";
      tip.style.top = Math.max(0, py - 10) + "px";
    })
    .on("pointerleave", () => {
      tip.hidden = true;
    });
}
function blocoBarras(s, est, todas, cfg) {
  if (!est.p) est.p = cfg.padrao || "20";
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Período:"}),
      grupoOpcoes(
        [
          ["8", "2 anos"],
          ["20", "5 anos"],
          ["40", "10 anos"],
          ["400", "Tudo"],
        ],
        est.p,
        (v) => {
          est.p = v;
          des();
        },
      ),
    ),
  );
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  const des = () => barrasEmpilhadas(g, {...cfg, rows: todas.slice(-+est.p)});
  des();
  legenda(s, [...cfg.comps.map((c) => [c.nome, {cor: c.cor, tipo: "colunas"}]), [cfg.nomeTotal + " (traço)", {cor: "#242F3A"}]]);
}
const COMP_COR = ["#103B60", "#3291A4", "#006940", "#F0B21B", "#AEBDCB"];

// ---------------- página Exterior: PIB dos EUA por componente e curva dos Treasuries
function mundoEUA(d) {
  const W = MC.mundo || {},
    EM = ESTADO.macro;
  const PU = (W.pib_us || []).filter((r) => r[0] <= d);
  if (PU.length) {
    const s = secao(
      "Crescimento dos EUA por componente",
      "PIB real: variação do trimestre contra o anterior, anualizada (%), e contribuição de cada componente em pontos percentuais. Fonte: BEA (Departamento de Comércio), via FRED.",
    );
    explica(
      s,
      "cada barra soma a contribuição do consumo, do investimento privado (inclui estoques), do governo e das exportações líquidas; o traço escuro é o crescimento do PIB. Barra do setor externo negativa = importações crescendo mais que as exportações.",
      "mostra se o crescimento americano vem da demanda das famílias (mais duradouro) ou de estoques e comércio exterior (que oscilam e se revertem). Consumo forte sustenta inflação e juros altos por mais tempo.",
    );
    const u = PU[PU.length - 1],
      tri = (m) => `${(+m.slice(5, 7) + 2) / 3}º tri/${m.slice(0, 4)}`;
    const nomes = ["consumo", "investimento", "governo", "setor externo"],
      maior = d3.greatest(
        u.slice(1, 5).map((v, i) => [nomes[i], v]),
        (x) => Math.abs(x[1]),
      );
    leitura(
      s,
      `No ${tri(u[0])}, o PIB americano cresceu ${f1(u[5])}% (anualizado). O consumo contribuiu com ${L.format("+.1f")(u[1])} p.p.; a maior contribuição em módulo foi do ${maior[0]} (${L.format("+.1f")(maior[1])} p.p.).`,
    );
    blocoBarras(
      s,
      EM.pibUS || (EM.pibUS = {}),
      PU.map((r) => ({x: r[0], vals: r.slice(1, 5), total: r[5]})),
      {
        comps: [
          {nome: "Consumo das famílias", cor: COMP_COR[0]},
          {nome: "Investimento privado", cor: COMP_COR[1]},
          {nome: "Governo", cor: COMP_COR[2]},
          {nome: "Exportações líquidas", cor: COMP_COR[3]},
        ],
        nomeTotal: "PIB (anualizado)",
        fx: (m) => `${(+m.slice(5, 7) + 2) / 3}T${m.slice(2, 4)}`,
        fTit: tri,
        fy: (v) => f1(v),
        fTip: (v) => L.format("+.2f")(v),
        aria: "Contribuições para o crescimento do PIB dos EUA",
      },
    );
  }
  const TV = W.treasuries;
  if (TV && TV.curvas && TV.curvas.length) {
    const s = secao(
      "Curva dos Treasuries: hoje contra o fim do ano passado",
      "Taxa dos títulos do Tesouro americano por prazo (% a.a.), na data mais recente, no último dia útil do ano anterior e um ano antes. Fonte: Tesouro americano, via FRED.",
    );
    explica(
      s,
      "cada linha é a curva de juros em uma data. Curva subindo inteira = juros mais altos em todos os prazos. Prazos longos subindo mais que os curtos (curva mais inclinada) costuma refletir dívida, inflação esperada ou prêmio de risco maiores; prazos curtos caindo refletem cortes esperados do Fed.",
      "o Treasury de 10 anos é o juro de referência do mundo: quando sobe, encarece o crédito em todos os países e pesa sobre as moedas e os juros longos dos emergentes.",
    );
    const [h, f, a] = TV.curvas,
      k10 = TV.vertices.findIndex((x) => x[0] === "DGS10"),
      k2 = TV.vertices.findIndex((x) => x[0] === "DGS2"),
      k3m = 0;
    const dp = (x, y) => L.format("+.2f")(x - y);
    if (f)
      leitura(
        s,
        `Em ${fd(h.data)}, o Treasury de 10 anos estava em ${f2(h.v[k10])}% (${dp(h.v[k10], f.v[k10])} p.p. no ano) e o de 2 anos em ${f2(h.v[k2])}% (${dp(h.v[k2], f.v[k2])} p.p.). ` +
          `A diferença entre 10 anos e 3 meses é de ${dp(h.v[k10], h.v[k3m])} p.p., contra ${dp(f.v[k10], f.v[k3m])} p.p. no fim do ano passado.`,
      );
    const rot = [
      `Hoje (${fd(h.data)})`,
      f ? `Fim de ${f.data.slice(0, 4)} (${fd(f.data)})` : null,
      a ? `Um ano antes (${fd(a.data)})` : null,
    ];
    const series = TV.curvas.map((c, i) => ({
      nome: rot[i],
      cor: [COR[0], COR[2], CINZA][i],
      tracejada: i === 2,
      largura: 2,
      pontos: true,
      pts: c.v.map((v, k) => ({x: k, y: v})),
    }));
    const g = areaGrafico(s);
    linhas(g, {
      tipoX: "linear",
      series,
      fx: (k) => (TV.vertices[k] || [, , ""])[2],
      ticks: d3.range(TV.vertices.length),
      fy: (v) => f1(v) + "%",
      fTip: (v) => f2(v) + "%",
      tituloTip: (xv) => "Prazo: " + TV.vertices[xv][2],
      H: 280,
      aria: "Curva de juros dos Treasuries",
    });
    legenda(
      s,
      series.map((z) => [z.nome, z]),
    );
    if (f) {
      s.appendChild(
        el("p", {
          class: "sub",
          text: `Quanto cada prazo andou desde o fim de ${f.data.slice(0, 4)}, em pontos-base (azul subiu, laranja caiu)`,
        }),
      );
      colunasDif(areaGrafico(s), series[0].pts, series[1].pts, {
        tipoX: "linear",
        fx: (k) => (TV.vertices[k] || [, , ""])[2],
        ticks: d3.range(TV.vertices.length),
        aria: "Variação dos Treasuries no ano",
        tituloTip: (xv) => "Prazo: " + TV.vertices[xv][2],
      });
    }
  }
}

// ---------------- página Atividade: PIB do Brasil por componente e câmbio real efetivo
function pibBrasil(d) {
  const PB = ((MC.mundo || {}).pib_br || []).filter((r) => r[0] <= d);
  if (!PB.length) return;
  const s = secao(
    "PIB por componente – Brasil",
    'Crescimento do PIB contra o mesmo trimestre do ano anterior (%) e contribuição de cada componente da demanda em pontos percentuais, calculada pelos valores a preços de 1995 (IBGE, Contas Nacionais Trimestrais, tabela 6612). "Estoques e outros" inclui a variação de estoques e a pequena diferença do encadeamento.',
  );
  explica(
    s,
    "cada barra soma o que cada parte da economia acrescentou ao crescimento: consumo das famílias, consumo do governo, investimento (formação bruta de capital fixo) e exportações menos importações. O traço escuro é o crescimento do PIB.",
    "crescimento puxado por consumo pressiona inflação e juros; puxado por investimento amplia a capacidade de produzir sem inflação. Exportações líquidas fortes costumam vir de agro e petróleo, mais sensíveis a preços de commodities.",
  );
  const u = PB[PB.length - 1],
    tri = (m) => `${(+m.slice(5, 7) + 2) / 3}º tri/${m.slice(0, 4)}`;
  leitura(
    s,
    `No ${tri(u[0])}, o PIB cresceu ${f1(u[6])}% contra o mesmo trimestre de ${+u[0].slice(0, 4) - 1}. Contribuições: famílias ${L.format("+.1f")(u[1])} p.p., governo ${L.format("+.1f")(u[2])}, investimento ${L.format("+.1f")(u[3])}, setor externo ${L.format("+.1f")(u[4])} e estoques e outros ${L.format("+.1f")(u[5])}.`,
  );
  blocoBarras(
    s,
    ESTADO.macro.pibBR || (ESTADO.macro.pibBR = {}),
    PB.map((r) => ({x: r[0], vals: r.slice(1, 6), total: r[6]})),
    {
      comps: [
        {nome: "Consumo das famílias", cor: COMP_COR[0]},
        {nome: "Consumo do governo", cor: COMP_COR[2]},
        {nome: "Investimento (FBCF)", cor: COMP_COR[1]},
        {nome: "Exportações líquidas", cor: COMP_COR[3]},
        {nome: "Estoques e outros", cor: COMP_COR[4]},
      ],
      nomeTotal: "PIB (contra o mesmo trimestre)",
      fx: (m) => `${(+m.slice(5, 7) + 2) / 3}T${m.slice(2, 4)}`,
      fTit: tri,
      fy: (v) => f1(v),
      fTip: (v) => L.format("+.2f")(v),
      aria: "Contribuições para o crescimento do PIB do Brasil",
    },
  );
}
function cambioReal(d) {
  const r = serieSG("11752").filter((o) => o.data <= d && o.data >= "2000-01-01");
  if (!r.length) return;
  const s = secao(
    "Câmbio real efetivo",
    "Índice da taxa de câmbio real efetiva do real contra uma cesta de moedas dos parceiros comerciais, corrigido pela inflação (IPCA e índices de preços dos parceiros). Base junho de 1994 = 100. Fonte: Banco Central (SGS 11752). Subindo = real mais fraco.",
  );
  explica(
    s,
    "o dólar sozinho não diz se o real está caro ou barato: o câmbio real efetivo compara com várias moedas e desconta a inflação daqui e de fora. Acima da média histórica, o real está mais barato que o normal (bom para exportadores, ruim para a inflação); abaixo, mais caro.",
    'um real muito fraco tende a voltar com o tempo e pressiona a inflação de bens; um real muito forte ajuda a inflação, mas tira competitividade da indústria. A balança comercial está em "Fluxo cambial e setor externo".',
  );
  const med = d3.mean(r, (o) => o.v),
    u = r[r.length - 1],
    a = r.find((o) => o.data === mesMais(u.data, -12));
  leitura(
    s,
    `Em ${mesAno(u.data)}, o índice estava em ${f1(u.v)}, ${f1(Math.abs(u.v / med - 1) * 100)}% ${u.v >= med ? "acima" : "abaixo"} da média desde 2000 (${f1(med)}): real ${u.v >= med ? "mais fraco" : "mais forte"} que o normal.` +
      (a
        ? ` Em 12 meses, o real ${u.v > a.v ? "enfraqueceu" : "se fortaleceu"} ${f1(Math.abs(u.v / a.v - 1) * 100)}% em termos reais.`
        : ""),
  );
  blocoSeries(
    s,
    ESTADO.macro.reer || (ESTADO.macro.reer = {}),
    [
      [
        "reer",
        "Câmbio real efetivo",
        () => [
          {nome: "Índice (jun/1994 = 100)", nome100: "Índice (início do período = 100)", cor: COR[0], rows: r},
          {nome: "Média desde 2000", cor: CINZA, tracejada: true, referencia: true, rows: r.map((o) => ({data: o.data, v: med}))},
        ],
      ],
    ],
    d,
    {
      preset: "Tudo",
      mensal: true,
      fy: (v) => f1(v),
      fTip: (v) => f1(v),
      H: 280,
      aria: "Câmbio real efetivo",
      base100: true,
      leituraPeriodo: (rp, emBase) => {
        const i = rp[0],
          f = rp[rp.length - 1],
          vr = (f.v / i.v - 1) * 100;
        const dir =
          Math.abs(vr) < 0.05
            ? "ficou praticamente igual"
            : vr > 0
              ? `ficou ${f1(Math.abs(vr))}% mais fraco`
              : `ficou ${f1(Math.abs(vr))}% mais forte`;
        return emBase
          ? `Com ${mesAno(i.data)} = 100, o índice chegou a ${f1((f.v / i.v) * 100)} em ${mesAno(f.data)}: no período, o real ${dir} em termos reais.`
          : `De ${mesAno(i.data)} a ${mesAno(f.data)}, o índice foi de ${f1(i.v)} para ${f1(f.v)}: no período, o real ${dir} em termos reais.`;
      },
    },
  );
}
