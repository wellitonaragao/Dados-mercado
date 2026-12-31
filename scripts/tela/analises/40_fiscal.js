// ---------------- análises macro: Fiscal: leque da dívida

function leque(g, F) {
  g.replaceChildren();
  const W = Math.max(300, g.clientWidth),
    H = 320,
    m = {t: 12, r: W < 600 ? 34 : 50, b: 28, l: 44};
  const hist = F.historico.anos.map((a, i) => ({a, v: F.historico.v[i]})).filter((r) => r.a >= F.anos[0] - 10 && r.a < F.anos[0]);
  const xs = [...hist.map((r) => r.a), ...F.anos];
  const ys = [...hist.map((r) => r.v), ...F.p["5"], ...F.p["95"], ...F.base];
  const x = d3.scaleLinear(d3.extent(xs), [m.l, W - m.r]),
    y = d3.scaleLinear(d3.extent(ys), [H - m.b, m.t]).nice();
  const svg = d3.select(g).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", "Leque da dívida bruta");
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(
      d3
        .axisBottom(x)
        .ticks(W < 600 ? 5 : 10)
        .tickFormat(d3.format("d"))
        .tickSizeOuter(0),
    );
  svg.append("g").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(f0).tickSizeOuter(0));
  const faixa = (lo, hi, cor) =>
    svg
      .append("path")
      .attr("fill", cor)
      .attr(
        "d",
        d3.area(
          (i) => x(F.anos[i]),
          (i) => y(F.p[lo][i]),
          (i) => y(F.p[hi][i]),
        )(F.anos.map((_, i) => i)),
      );
  faixa("5", "95", "#DDEDFF");
  faixa("10", "90", "#98BFE7");
  faixa("25", "75", "#4A86C8");
  const ln = d3.line(
    (p) => x(p[0]),
    (p) => y(p[1]),
  );
  svg
    .append("path")
    .attr("fill", "none")
    .attr("stroke", "#242F3A")
    .attr("stroke-width", 2)
    .attr("d", ln([...hist.map((r) => [r.a, r.v]), [F.anos[0], F.base[0]]]));
  svg
    .append("path")
    .attr("fill", "none")
    .attr("stroke", "#C98500")
    .attr("stroke-width", 2.5)
    .attr("stroke-dasharray", "5 3")
    .attr("d", ln(F.anos.map((a, i) => [a, F.base[i]])));
  svg
    .append("path")
    .attr("fill", "none")
    .attr("stroke", "#103B60")
    .attr("stroke-width", 2)
    .attr("d", ln(F.anos.map((a, i) => [a, F.p["50"][i]])));
  const ultA = F.anos.length - 1;
  [
    ["90", F.p["90"][ultA]],
    ["50", F.p["50"][ultA]],
    ["10", F.p["10"][ultA]],
  ].forEach(([q, v]) =>
    svg
      .append("text")
      .attr("x", x(F.anos[ultA]) + 4)
      .attr("y", y(v))
      .attr("dy", "0.35em")
      .attr("font-size", 11)
      .attr("fill", "#465768")
      .text(f0(v)),
  );
  // dica
  const tip = el("div", {class: "tip"});
  tip.hidden = true;
  g.appendChild(tip);
  svg
    .append("rect")
    .attr("x", m.l)
    .attr("y", m.t)
    .attr("width", W - m.l - m.r)
    .attr("height", H - m.t - m.b)
    .attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const [px, py] = d3.pointer(ev, g),
        a = Math.round(x.invert(px)),
        i = F.anos.indexOf(a),
        h = hist.find((r) => r.a === a);
      if (i < 0 && !h) {
        tip.hidden = true;
        return;
      }
      tip.replaceChildren(
        el("div", {class: "th", text: String(a)}),
        ...(h
          ? [el("div", {class: "tr"}, el("span", {text: "Dívida bruta (dez)"}), el("span", {text: pct(h.v)}))]
          : [
              ...[
                ["Focus", F.base[i]],
                ["Mediana das simulações", F.p["50"][i]],
              ].sort((u, v) => v[1] - u[1]),
              ["50% central", `${f0(F.p["25"][i])} a ${f0(F.p["75"][i])}`],
              ["80% central", `${f0(F.p["10"][i])} a ${f0(F.p["90"][i])}`],
              ["90% central", `${f0(F.p["5"][i])} a ${f0(F.p["95"][i])}`],
            ].map(([k, v]) =>
              el("div", {class: "tr"}, el("span", {text: k}), el("span", {text: typeof v === "number" ? pct(v) : v + "%"})),
            )),
      );
      tip.hidden = false;
      const w = tip.offsetWidth;
      let left = px + 14;
      if (left + w > W) left = px - w - 14;
      tip.style.left = Math.max(0, left) + "px";
      tip.style.top = Math.max(0, py - 10) + "px";
    })
    .on("pointerleave", () => {
      tip.hidden = true;
    });
}
function fiscal() {
  const F = (AM.fiscal || {}).leque || {};
  if (!F.anos) return;
  const s = nova(
    "Leque da dívida: cenários com choques (FMI)",
    `Dívida bruta do governo geral (% do PIB) em ${F.n.toLocaleString("pt-BR")} simulações, no formato da análise estocástica do FMI (Sovereign Risk and Debt Sustainability Framework). Cenário central: Focus de ${fd(F.focus_data)} (dívida, primário, PIB e IPCA; os juros implícitos saem da própria trajetória do Focus). Choques: juros implícitos, crescimento nominal e primário sorteados juntos dos erros históricos de 12 meses desde ${F.choques_desde}, com persistência estimada (AR(1)).`,
  );
  explica(
    s,
    "o tom mais escuro é onde a dívida cai em metade das simulações; o mais claro, em 90%. O tracejado laranja é o Focus. Leque largo e inclinado para cima = a dívida sobe na maior parte dos cenários, não só no central.",
    "o FMI usa a chance de a dívida cair em 5 anos e a largura do leque para classificar o risco soberano. Probabilidade baixa de a dívida cair sustenta prêmio fiscal na NTN-B longa e no câmbio.",
  );
  const u = F.anos.length - 1;
  leitura(
    s,
    `Pelo Focus, a dívida vai de ${pct(F.base[0])} do PIB em ${F.anos[0]} a ${pct(F.base[u])} em ${F.anos[u]}. Com os choques históricos, em ${F.anos[u]} ela fica entre ${pct(F.p["10"][u])} e ${pct(F.p["90"][u])} em 80% dos casos. Chance de a dívida de ${F.anos[u]} ser menor que a de ${F.anos[0]}: ${f0(F.prob_cai * 100)}%. Chance de passar de 90% do PIB: ${f0(F.prob_acima["90"] * 100)}%; de 100%: ${f0(F.prob_acima["100"] * 100)}%.`,
  );
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  leque(g, F);
  legenda(s, [
    ["Dívida bruta (histórico, dezembro)", {cor: "#242F3A"}],
    ["Focus", {cor: "#C98500", tracejada: true}],
    ["Mediana das simulações", {cor: "#103B60"}],
    ["50% / 80% / 90% das simulações", {faixa: true}],
  ]);
  nota(
    s,
    `Último dado do BCB: ${pct(F.ultimo.dbgg)} em ${mesAno(F.ultimo.mes + "-01")}. Persistência dos choques (AR(1) anual): juros ${f2(F.rho.i_impl_bruta)}, crescimento ${f2(F.rho.g_nom)}, primário ${f2(F.rho.prim12)}. O Focus só vai até ${F.anos[u]} para PIB e IPCA, por isso o leque tem ${u} anos à frente.`,
  );
  depois("Simulador da dívida bruta", [s]);
}
