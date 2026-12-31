// ---------------- análises macro: Posicionamento: regimes

const COR_REG = {Recuperação: "#006940", Aquecimento: "#C98500", Estagflação: "#B43938", Desaceleração: "#276EAA"};
function relogio(g, R) {
  g.replaceChildren();
  const W = Math.max(300, Math.min(560, g.clientWidth)),
    H = W * 0.8,
    m = {t: 18, r: 18, b: 34, l: 44};
  const P = R.pontos.filter((p) => p.dc != null && p.di != null);
  const lim = (k) => Math.max(0.3, d3.max(P, (p) => Math.abs(p[k])) * 1.15);
  const x = d3.scaleLinear([-lim("dc"), lim("dc")], [m.l, W - m.r]),
    y = d3.scaleLinear([-lim("di"), lim("di")], [H - m.b, m.t]);
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", "Relógio de investimento: crescimento e inflação");
  [
    ["Recuperação", 1, -1],
    ["Aquecimento", 1, 1],
    ["Estagflação", -1, 1],
    ["Desaceleração", -1, -1],
  ].forEach(([n, sx, sy]) => {
    const x0 = sx > 0 ? x(0) : m.l,
      y0 = sy > 0 ? m.t : y(0);
    svg
      .append("rect")
      .attr("x", x0)
      .attr("y", y0)
      .attr("width", (W - m.r - m.l) / 2)
      .attr("height", (H - m.b - m.t) / 2)
      .attr("fill", COR_REG[n])
      .attr("opacity", 0.08);
    svg
      .append("text")
      .attr("x", sx > 0 ? W - m.r - 6 : m.l + 6)
      .attr("y", sy > 0 ? m.t + 14 : H - m.b - 8)
      .attr("text-anchor", sx > 0 ? "end" : "start")
      .attr("font-size", 12)
      .attr("font-weight", 600)
      .attr("fill", COR_REG[n])
      .text(n);
  });
  // números na borda, e só as linhas do zero no meio: o rastro não passa por cima deles
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(fSin).tickSize(0).tickPadding(6))
    .select(".domain")
    .remove();
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat(fSin).tickSize(0).tickPadding(6))
    .select(".domain")
    .remove();
  [
    [x(0), x(0), m.t, H - m.b],
    [m.l, W - m.r, y(0), y(0)],
  ].forEach(([x1, x2, y1, y2]) => svg.append("line").attr("x1", x1).attr("x2", x2).attr("y1", y1).attr("y2", y2).attr("stroke", "#8FA1B2"));
  svg
    .append("text")
    .attr("x", W - m.r)
    .attr("y", H - 2)
    .attr("text-anchor", "end")
    .attr("font-size", 11)
    .style("fill", "var(--texto-2)")
    .text("crescimento acelerando →");
  svg.append("text").attr("x", 4).attr("y", 12).attr("font-size", 11).style("fill", "var(--texto-2)").text("↑ inflação acelerando");
  svg
    .append("path")
    .attr("fill", "none")
    .attr("stroke", "#8FA1B2")
    .attr("stroke-width", 1.5)
    .attr(
      "d",
      d3.line(
        (p) => x(p.dc),
        (p) => y(p.di),
      )(P),
    );
  svg
    .append("g")
    .selectAll("circle")
    .data(P)
    .join("circle")
    .attr("cx", (p) => x(p.dc))
    .attr("cy", (p) => y(p.di))
    .attr("r", (p, i) => (i === P.length - 1 ? 6 : 3))
    .attr("fill", (p, i) => (i === P.length - 1 ? COR_REG[p.reg] : "#AEBDCB"))
    .attr("stroke", "#fff")
    .append("title")
    .text((p) => `${mesAno(p.mes + "-01")}: crescimento ${fSin2(p.dc)} p.p., inflação ${fSin2(p.di)} p.p. (${p.reg})`);
  const u = P[P.length - 1];
  // rótulo do mês atual: do lado de fora do eixo vertical e sem passar da borda; rótulos dos eixos que encostam nele somem
  const lx = x(u.dc),
    esqDoEixo = lx < x(0),
    rot = svg
      .append("text")
      .attr("x", esqDoEixo ? lx - 9 : lx + 9)
      .attr("y", y(u.di))
      .attr("dy", "0.35em")
      .attr("text-anchor", esqDoEixo ? "end" : "start")
      .attr("font-size", 11)
      .attr("font-weight", 600)
      .style("fill", "var(--texto)")
      .text(mesAno(u.mes + "-01"));
  const br = rot.node().getBBox();
  if (!esqDoEixo && br.x + br.width > W - 2) rot.attr("x", lx - 9).attr("text-anchor", "end");
  if (esqDoEixo && br.x < 2) rot.attr("x", lx + 9).attr("text-anchor", "start");
  {
    const p0 = P[0],
      perto = Math.abs(x(p0.dc) - lx) < 60 && Math.abs(y(p0.di) - y(u.di)) < 16; // onde o rastro começa
    if (!perto)
      svg
        .append("text")
        .attr("x", x(p0.dc))
        .attr("y", y(p0.di) - 8)
        .attr("text-anchor", x(p0.dc) - m.l < 30 ? "start" : "middle")
        .attr("font-size", 11)
        .style("fill", "var(--texto-2)")
        .text(mesAno(p0.mes + "-01"));
  }
  const b2 = rot.node().getBBox();
  svg.selectAll(".tick text").each(function () {
    const t = this.getBBox(),
      m2 = this.getCTM(),
      r2 = svg.node().getCTM().inverse().multiply(m2),
      x1 = t.x + r2.e,
      y1 = t.y + r2.f;
    if (x1 < b2.x + b2.width + 2 && x1 + t.width > b2.x - 2 && y1 < b2.y + b2.height && y1 + t.height > b2.y)
      d3.select(this).attr("display", "none");
  });
}
function posicionamento() {
  regimesDeMercado();
  const s = relacoesPioresMeses();
  if (s) s.classList.add("regimes-pos");
}

// O que rendeu em cada regime de crescimento e inflação.
function regimesDeMercado() {
  const R = (AM.posicionamento || {}).regimes || {};
  if (!R.tabela) return;
  const a = R.atual;
  const s = nova(
    "Regimes de crescimento e inflação: o que rendeu em cada um",
    `Relógio de investimento (Merrill Lynch, 2004) com dados do Brasil, desde ${mesAno(R.inicio + "-01")}. Crescimento: IBC-Br (média de 3 meses sobre 1 ano antes) contra 3 meses atrás. Inflação: média dos 7 núcleos do IPCA em 12 meses contra 3 meses atrás. Retornos com o regime que se conhecia na época (o de 3 meses antes, porque o IBC-Br sai em meados do segundo mês seguinte). A série do IBC-Br é a de hoje, já revisada: a da época podia ser um pouco diferente.`,
  );
  s.classList.add("regimes-pos"); // só nas abas Visão e cenários e Sugestão de alocação (CSS): antes repetia nas sete
  explica(
    s,
    "cada quadrante é um regime. O ponto colorido é o mês mais recente e o rastro, os 12 meses anteriores. A tabela mostra o retorno anualizado de cada classe nos meses de cada regime e quanto ficou acima ou abaixo do CDI.",
    "mostra quais classes costumam ganhar no regime em que estamos e para onde o rastro aponta. É média histórica, com poucos ciclos: serve para checar se a carteira está coerente com o regime, não como regra de alocação.",
  );
  const linha = R.tabela.find((t) => t.regime === a.reg) || {ativos: {}};
  const CO = linha.comum || {},
    rank = Object.entries(CO.sobre_cdi || {}).sort((p, q) => q[1] - p[1]);
  leitura(
    s,
    `Em ${mesAno(a.mes + "-01")}, o regime é ${a.reg}: o crescimento do IBC-Br ${a.dc >= 0 ? "acelera" : "desacelera"} (${fSin2(a.dc)} p.p. em 3 meses, a ${pct(a.cres)} em 12 meses) e a inflação dos núcleos ${a.di >= 0 ? "acelera" : "desacelera"} (${fSin2(a.di)} p.p., a ${pct(a.infl)})${Math.min(Math.abs(a.dc), Math.abs(a.di)) < 0.1 ? "; o ponto está quase na fronteira entre dois regimes, então a classificação pode mudar com o próximo dado" : ""}. ${rank.length ? `Nos ${CO.meses} meses desse regime em que todas as classes têm dado (desde ${CO.inicio.slice(0, 4)}), o melhor foi ${rank[0][0]} (${fSin(rank[0][1])} p.p. ao ano sobre o CDI) e o pior, ${rank[rank.length - 1][0]} (${fSin(rank[rank.length - 1][1])} p.p.).` : "Ainda não há meses suficientes desse regime para comparar as classes."}`,
  );
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  relogio(g, R);
  // por que o último ponto fica uns dois meses atrás (pergunta de 18/12/2026): o IBC-Br sai cerca de 45 dias depois do mês
  {
    const [ya, ma] = a.mes.split("-").map(Number),
      prox = new Date(Date.UTC(ya, ma, 1)),
      sai = new Date(Date.UTC(ya, ma + 2, 1));
    s.appendChild(
      el("p", {
        class: "nota",
        text: `O último ponto é ${mesAno(a.mes + "-01")}, o mês mais recente com IBC-Br e núcleos publicados. O IBC-Br de ${mesAno(prox.toISOString().slice(0, 10))} sai em meados de ${mesAno(sai.toISOString().slice(0, 10))}; os núcleos do IPCA saem antes, por volta do dia 10 do mês seguinte.`,
      }),
    );
  }
  if (!est("regimes").modo) est("regimes").modo = "sobre_cdi";
  const caixa = el("div");
  const tab = () => {
    caixa.replaceChildren();
    const k = est("regimes").modo;
    tabela(
      caixa,
      ["Classe", ...R.tabela.map((t) => `${t.regime} (${t.meses} meses)`)],
      R.ativos.map((at) => [
        at,
        ...R.tabela.map((t) => {
          const v = t.ativos[at];
          if (!v) return "–";
          const sp = el("span", {text: k === "anual" ? f1(v.anual) + "%" : at === "CDI" ? "–" : fSin(v.sobre_cdi) + " p.p."});
          if (k !== "anual" && at !== "CDI") sp.style.color = v.sobre_cdi >= 0 ? "var(--pos)" : "var(--neg)";
          if (t.regime === a.reg) sp.style.fontWeight = "700";
          return sp;
        }),
      ]),
    );
  };
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      grupoOpcoes(
        [
          ["sobre_cdi", "Acima do CDI"],
          ["anual", "Retorno anualizado"],
        ],
        est("regimes").modo,
        (v) => {
          est("regimes").modo = v;
          tab();
        },
      ),
    ),
  );
  s.appendChild(caixa);
  tab();
  nota(
    s,
    "Retornos em reais. IDA e índice 80/20 têm menos meses (começam em 2009 e 2008), então a tabela não serve para comparar uma classe com outra em períodos diferentes; a frase acima compara só os meses em comum. Média de poucos ciclos: um regime pode ter sido dominado por um único episódio (2008, 2015, 2020). A aba Indicadores próprios, na página Brasil, classifica o país com o indicador antecedente da OCDE e o IPCA cheio; perto da virada de um regime para outro, as duas páginas podem mostrar regimes diferentes. Não é recomendação de investimento.",
  );
}
