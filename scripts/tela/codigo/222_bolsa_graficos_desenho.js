// ---------------- aba Gráficos: o gráfico grande e os painéis pequenos

// Vários gráficos pequenos, lado a lado: o grupo inteiro ou os guardados em Meus.
function grPaineis({doGrupo, E, chip, marcar, s, grupos, grade, semMeus, per, moeda, frase, trocar, pedido, paineis, abrir, tabela2}) {
  const n = ++pedido.paineis,
    L = doGrupo(E.g);
  marcar(grupos, E.g);
  marcar(per, E.p);
  per.querySelectorAll("button").forEach((b) => {
    b.disabled = false;
    b.title = "";
  });
  moeda.replaceChildren(
    ...[
      ["v", "Moeda original"],
      ["brl", "R$"],
      ["usd", "US$"],
    ].map(([k, r]) =>
      chip(r, k, () => {
        E.m = k;
        paineis();
        tabela2();
      }),
    ),
  );
  moeda.hidden = false;
  marcar(moeda, E.m);
  if (!L.length) {
    grade.replaceChildren(semMeus());
    frase.textContent = "";
    return;
  }
  const R = [],
    cx = L.map((id) => {
      const a = GR_AT[id],
        m = grMoeda(a, E.m),
        ret = el("b"),
        area = el("span", {class: "gr-mini-g"}),
        pe = el("small", {text: "Carregando…"});
      const b = el(
        "button",
        {type: "button", class: "gr-mini", title: a.desc},
        el("span", {class: "gr-mini-n", text: a.n}),
        el("span", {class: "gr-mini-v", text: grVal(a, m, a[m].v)}),
        ret,
        area,
        pe,
      );
      b.onclick = () => {
        E.varios = false;
        E.id = id;
        trocar();
        abrir(id);
        irParaSecao(s);
      };
      return {
        b,
        pronto: grBuscar(id).then((h) => {
          if (n !== pedido.paineis || !b.isConnected) return;
          if (!h) {
            pe.textContent = "Histórico indisponível agora";
            return;
          }
          const sd = qdSerieDatada({...h, v: h[m]}).filter((q) => q.v != null),
            j = qdJanela(sd, E.p),
            w = j || sd,
            r = (w[w.length - 1].v / w[0].v - 1) * 100;
          const W = area.clientWidth || 280,
            H = 92,
            x = d3.scaleUtc([w[0].d, w[w.length - 1].d], [1, W - 5]),
            y = d3.scaleLinear(
              d3.extent(w, (q) => q.v),
              [H - 5, 5],
            ),
            u = w[w.length - 1];
          const v = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H).attr("aria-hidden", "true");
          v.append("line").attr("class", "gr-mini-0").attr("x1", 0).attr("x2", W).attr("y1", y(w[0].v)).attr("y2", y(w[0].v));
          v.append("path").attr(
            "d",
            d3.line(
              (q) => x(q.d),
              (q) => y(q.v),
            )(w),
          );
          v.append("circle").attr("cx", x(u.d)).attr("cy", y(u.v)).attr("r", 2.5);
          area.replaceChildren(v.node());
          ret.textContent = grPct(r);
          ret.className = r > 0 ? "sobe" : r < 0 ? "desce" : "";
          pe.textContent = `${j ? "de" : "histórico desde"} ${fData(w[0].d)} a ${fData(u.d)}`;
          b.setAttribute("aria-label", `${a.n}: ${grPct(r)}, ${pe.textContent}. Abrir o gráfico`);
          if (j) R.push([a.n, r]);
        }),
      };
    });
  grade.replaceChildren(...cx.map((q) => q.b));
  Promise.all(cx.map((q) => q.pronto)).then(() => {
    if (n !== pedido.paineis) return;
    const o = R.sort((q, r) => r[1] - q[1]),
      P = GR_PER[E.p][0].toUpperCase() + GR_PER[E.p].slice(1);
    frase.textContent =
      (o.length > 1
        ? `${P}, a maior variação foi de ${o[0][0]} (${grPct(o[0][1])}) e a menor, de ${o[o.length - 1][0]} (${grPct(o[o.length - 1][1])}). `
        : "") +
      "Cada quadro tem a própria escala: compare os números, não a altura das linhas. A linha tracejada é o valor no começo do período.";
  });
}

// O gráfico grande, com médias e comparação.
function grDesenhar({ids, E, marcar, per, medias, g, leg, frase, nums, pedido, calendario}) {
  const n = ++pedido.grafico,
    a = GR_AT[E.id],
    m = grMoeda(a, E.m),
    comp = ids.filter((id) => E.sel.has(id));
  if (!E.varios) pedido.paineis++; // painel que ainda carregava não escreve mais por cima da frase deste gráfico
  if (!g.childElementCount) g.appendChild(el("p", {class: "nota", text: "Carregando o histórico…"}));
  Promise.all([E.id, ...comp].map(grBuscar)).then((hs) => {
    if (n !== pedido.grafico || !g.isConnected) return;
    if (!hs[0]) {
      leg.replaceChildren();
      frase.textContent = "";
      vazio(g, "Não foi possível carregar o histórico deste ativo. Confira a conexão e escolha o ativo de novo.");
      return;
    }
    const sds = hs.map((h, i) => h && qdSerieDatada({...h, v: h[grMoeda(GR_AT[[E.id, ...comp][i]], E.m)]}).filter((q) => q.v != null)),
      sd = sds[0];
    calendario(a, m, sd);
    per.querySelectorAll("button").forEach((b) => {
      const ok = !!qdJanela(sd, b.dataset.v);
      b.disabled = !ok;
      b.title = ok ? "" : "O histórico deste ativo não chega ao começo deste período";
    });
    const p = qdJanela(sd, E.p) ? E.p : "Máx.",
      w = qdJanela(sd, p),
      fim = w[w.length - 1];
    marcar(per, p);
    nums.hidden = !!comp.length; // comparando, os números de todos ficam na tabela de baixo
    medias.setAttribute("aria-pressed", String(E.medias));
    medias.disabled = !!comp.length;
    medias.title = comp.length ? "As médias aparecem quando o gráfico mostra um ativo só" : "Média dos últimos 50 e 200 fechamentos";
    const anos = (fim.d - w[0].d) / (365.25 * 864e5),
      cfg = {
        fx:
          anos > 3
            ? d3.utcFormat("%Y")
            : anos > 0.4
              ? (d) => MESC[d.getUTCMonth()] + "/" + String(d.getUTCFullYear()).slice(2)
              : d3.utcFormat("%d/%m"),
        nx: (W) => (W < 600 ? 4 : 9),
        H: CELULAR() ? 300 : 410,
        variacao: false,
        regiaoMarcos: a.moeda === "BRL" || E.id === "dolar" ? "br" : "mundo",
      };
    const onde = m === "v" ? "" : m === "brl" ? ", em reais" : ", em dólares";
    let series;
    if (comp.length) {
      // todos partem de zero na mesma data: o começo do período ou, se algum for mais novo, a data em que ele começa
      const ini = d3.max(sds.filter(Boolean), (q) => (qdJanela(q, p) || q)[0].d),
        atraso = ini - w[0].d > 15 * 864e5;
      series = [E.id, ...comp]
        .map((id, i) => ({nome: GR_AT[id].n, ...estilo(i), largura: i ? 1.6 : 2.2, pts: sds[i] ? grDesde(sds[i], ini) : []}))
        .filter((z) => z.pts.length);
      linhas(g, {
        ...cfg,
        zero: true,
        fy: (v) => grPct(v, 0),
        fTip: (v) => grPct(v),
        series,
        aria: `Retorno de ${series.map((z) => z.nome).join(", ")} desde ${fData(ini)}`,
      });
      const R = series.map((z) => [z.nome, z.pts[z.pts.length - 1].y]).sort((q, r) => r[1] - q[1]);
      frase.textContent = `Desde ${fData(ini)}: ${R.map(([q, r]) => `${q} ${grPct(r)}`).join("; ")}. ${m === "v" && E.m === "v" ? "Cada ativo na sua moeda original." : `Retornos${onde || (E.m === "usd" ? ", em dólares" : ", em reais")}, menos câmbio e VIX, que não se convertem.`}${atraso ? " O começo é a data em que o ativo mais novo passa a ter dados." : ""}`;
    } else {
      const media = (q) => {
        let t = 0;
        return sd
          .map((o, i) => {
            t += o.v - (i >= q ? sd[i - q].v : 0);
            return {x: o.d, y: i >= q - 1 ? t / q : null};
          })
          .filter((o) => o.x >= w[0].d && o.y != null);
      };
      series = [
        {nome: a.n, ...estilo(0), largura: 2, pts: w.map((q) => ({x: q.d, y: q.v}))},
        ...(E.medias
          ? [
              ["Média de 50 dias", 50],
              ["Média de 200 dias", 200],
            ].map(([nome, q], i) => ({nome, ...estilo(i + 1), largura: 1.4, pts: media(q)}))
          : []),
      ];
      const v0 = w[0].v,
        casas = grCasas(fim.v),
        porX = new Map(w.map((q) => [+q.d, q.v]));
      linhas(g, {
        ...cfg,
        fy: (v) => fBR(v, casas),
        fTip: (v) => grVal(a, m, v),
        series,
        aria: `Gráfico de ${a.n}, ${p}`,
        extraTip: (xv) => (porX.has(xv) && xv > +w[0].d ? [["Desde o início", grPct((porX.get(xv) / v0 - 1) * 100)]] : []),
      });
      const r = (fim.v / v0 - 1) * 100,
        q = grMaiorQueda(w);
      frase.textContent =
        `${a.n}: ${grPct(r)} ${GR_PER[p]}${onde}, de ${fData(w[0].d)} a ${fData(fim.d)}.` +
        (q.q < 0 ? ` A maior queda no período foi de ${fBR(-q.q, 1)}%, entre ${fData(q.de)} e ${fData(q.ate)}.` : "");
    }
    leg.replaceChildren();
    if (series.length > 1)
      legenda(
        leg,
        series.map((z) => [z.nome, z]),
      );
  });
}
