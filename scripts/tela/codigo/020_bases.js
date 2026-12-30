// ============================================================ bases
const B = {
  di1: {rows: objetos(D.di1), grade: D.di1.grade},
  dap: {rows: objetos(D.dap), grade: D.dap.grade},
  ntnb: {rows: objetos(D.ntnb)},
  ettj: {rows: objetos(D.ettj)},
  ettj12: {rows: objetos(D.ettj12)},
  credito: {rows: objetos(D.credito)},
  ima: {rows: objetos(D.ima)},
  ida: {rows: objetos(D.ida)},
  imaCart: {rows: objetos(D.ima_carteira)},
  idaRat: {rows: objetos(D.ida_rating)},
};
Object.values(B).forEach((b) => {
  b.datas = datasDe(b.rows);
  b.porData = d3.group(b.rows, (r) => r.data);
});
const doDia = (b, d) => b.porData.get(d) || [];
const ESTADO = {di1mov: {}, dapmov: {}, idx: {}, ntnbHist: {}};
const futDia = (b, d) =>
  doDia(b, d)
    .slice()
    .sort((a, c) => (a.vencimento < c.vencimento ? -1 : 1));

// Gráfico intradiário de futuros (DI1 ou DAP) num único pregão.
function intradiario(g, base, d, sel, nome, modo = "bps") {
  const gr = base.grade[d];
  if (!gr)
    return vazio(
      g,
      "O intradiário desta data não está na página (ela traz só os pregões mais recentes). Os dados completos estão no repositório.",
    );
  const cs = futDia(base, d).filter((x) => sel.has(x.contrato));
  if (!cs.length) return vazio(g, "Marque ao menos um contrato acima.");
  const horas = gr.t.map((h) => pHora(h));
  const emBps = modo === "bps";
  if (emBps && cs.length > 6) {
    // mais de 6 linhas quase iguais não se distinguem: mapa de hora × contrato, a cada meia hora e no último horário
    const ks = gr.t.map((h, k) => k).filter((k) => +gr.t[k].slice(3) % 30 === 0 || k === gr.t.length - 1),
      ate = (vs, k) => {
        for (let i = k; i >= 0; i--) if (vs[i] != null) return vs[i];
        return null;
      };
    g.replaceChildren();
    return mapaCalor(
      g,
      cs.map((x) => ({
        rot: rotFut(x.contrato, x.vencimento),
        v: Object.fromEntries(
          ks.map((k) => {
            const v = ate(gr.c[x.contrato] || [], k);
            return [gr.t[k], v == null ? null : (v - x.abertura) * 100];
          }),
        ),
      })),
      ks.map((k) => gr.t[k]),
      {
        taxa: true,
        fimVisivel: true,
        fCab: (h) => h,
        fTit: (h) => h,
        legenda:
          "Variação em pontos-base sobre o primeiro negócio do dia. Azul: a taxa subiu. Laranja: caiu. Com até 6 contratos marcados, o gráfico volta a ser de linhas.",
      },
    );
  }
  linhas(g, {
    tipoX: "time",
    fx: d3.timeFormat("%Hh"),
    fy: emBps ? fBpsEixo : f2,
    zero: emBps,
    H: 380,
    nx: (W) => d3.timeHour.every(W < 600 ? 2 : 1),
    aria: `Movimento intradiário dos contratos ${nome} selecionados em ${fd(d)}`,
    series: cs.map((x, i) => ({
      nome: rotFut(x.contrato, x.vencimento),
      ...estilo(i),
      largura: 1.8,
      pts: (gr.c[x.contrato] || [])
        .map((v, k) => (v == null ? null : {x: horas[k], y: emBps ? (v - x.abertura) * 100 : v, t: v}))
        .filter(Boolean),
    })),
    tituloTip: (xv) => `${fdc(d)} ${d3.timeFormat("%H:%M")(new Date(xv))}`,
    fTip: (v, p) => (emBps ? `${fBps(v)} bps · ${f3(p.t)}%` : `${f3(v)}%`),
  });
}

// Movimento ao longo de um período de pregões, com amostragem que depende do tamanho do período.
const HORAS_4 = ["10:00", "12:00", "14:00", "16:00"];
function movimentoPeriodo(s, base, nome, est, dFim, lista) {
  const ds = base.datas.filter((x) => x <= dFim);
  if (!est.de || !ds.includes(est.de) || est.de > dFim) est.de = dFim;
  est.ate = dFim;
  est.modo = est.modo || "bps";
  if (est.preset === undefined) est.preset = 0;
  const selDe = el("select"),
    selAte = el("select");
  [...ds].reverse().forEach((x) => {
    selDe.add(new Option(fd(x), x));
    selAte.add(new Option(fd(x), x));
  });
  const selModo = grupoOpcoes(
    [
      ["bps", "Variação (bps)"],
      ["taxa", "Taxa (% a.a.)"],
    ],
    est.modo,
    (v) => {
      est.modo = v;
      desenhar();
    },
  );
  selDe.value = est.de;
  selAte.value = est.ate;
  const bOt = botaoOtimo(est, () => desenhar(), "Começa no primeiro pregão em que todos os contratos marcados já tinham negócios");
  const grupoP = el("span", {class: "grupo"}),
    ctrl = el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Período:"}),
      grupoP,
      el("label", {class: "controle"}, "De", selDe),
      el("label", {class: "controle"}, "até", selAte),
      bOt,
    );
  const presets = [
    ["Só o dia", 0],
    ["5 pregões", 4],
    ["20 pregões", 19],
    ["60 pregões", 59],
    ["Tudo", 1e6],
  ].map(([t, k]) => {
    const b = el("button", {class: "opcao", text: t});
    b.onclick = () => {
      bOt.desligar();
      est.preset = k;
      desenhar();
    };
    grupoP.appendChild(b);
    return [b, k];
  });
  const ctrlModo = el("div", {class: "atalhos"}, el("span", {text: "Mostrar:"}), selModo);
  const nota = el("p", {class: "sub nota"}),
    g = el("div", {class: "grafico"});
  s.append(ctrl, ctrlModo, nota, g);
  selDe.onchange = () => {
    bOt.desligar();
    est.preset = null;
    est.de = selDe.value;
    if (est.de > est.ate) {
      est.ate = est.de;
      selAte.value = est.ate;
    }
    desenhar();
  };
  selAte.onchange = () => {
    est.ate = selAte.value;
    if (est.de > est.ate) {
      est.de = est.ate;
      selDe.value = est.de;
    }
    desenhar();
  };

  function desenhar() {
    if (est.otimo) {
      const marcados = lista.filter((x) => est.sel.has(x.contrato)).map((x) => x.contrato);
      const inicios = marcados.map((c) => ds.find((z) => z <= est.ate && doDia(base, z).some((o) => o.contrato === c))).filter(Boolean);
      est.de = inicios.length ? inicios.sort().pop() : est.ate;
    } else if (est.preset != null) {
      const i = ds.indexOf(est.ate);
      est.de = ds[Math.max(0, i - est.preset)];
    }
    presets.forEach(([b, k]) => b.setAttribute("aria-pressed", !est.otimo && est.preset === k ? "true" : "false"));
    selDe.value = est.de;
    selDe.disabled = !!est.otimo;
    const dias = base.datas.filter((x) => x >= est.de && x <= est.ate);
    if (dias.length <= 1) {
      nota.textContent = "Um ponto a cada 5 minutos. A variação é medida sobre o primeiro negócio do dia.";
      return intradiario(g, base, est.ate, est.sel, nome, est.modo);
    }
    const n = dias.length;
    const tipo = n <= 5 ? "15min" : n <= 20 ? "4dia" : n <= 80 ? "dia" : "semana";
    const slots = [];
    let semGrade = 0;
    if (tipo === "15min" || tipo === "4dia") {
      dias.forEach((d) => {
        const gr = base.grade[d];
        slots.push({d, tipo: "ab", rot: `${fdc(d)} abertura`});
        if (gr)
          gr.t.forEach((h, k) => {
            if (tipo === "15min" ? +h.slice(3) % 15 === 0 : HORAS_4.includes(h)) slots.push({d, k, rot: `${fdc(d)} ${h}`});
          });
        else semGrade++;
        slots.push({d, tipo: "fe", rot: `${fdc(d)} fechamento`});
      });
    } else if (tipo === "dia") {
      dias.forEach((d) => slots.push({d, tipo: "fe", rot: fd(d)}));
    } else {
      const sem = d3.group(dias, (d) => +d3.utcMonday.floor(pData(d)));
      Array.from(sem.values()).forEach((v) => {
        const d = v[v.length - 1];
        slots.push({d, tipo: "fe", rot: `semana até ${fd(d)}`});
      });
    }
    nota.textContent =
      {
        "15min": "Pontos a cada 15 minutos, mais a abertura e o fechamento de cada pregão.",
        "4dia": "Seis pontos por pregão: abertura, 10h, 12h, 14h, 16h e fechamento.",
        dia: "Um ponto por pregão: o último negócio do dia.",
        semana: "Um ponto por semana: o último negócio da semana.",
      }[tipo] +
      (est.modo === "bps" ? " Variação medida sobre o primeiro ponto do período." : "") +
      (semGrade ? ` ${semGrade} pregão(ões) do período não têm intradiário na página e aparecem só com abertura e fechamento.` : "");
    const cs = lista.filter((x) => est.sel.has(x.contrato));
    if (!cs.length) return vazio(g, "Marque ao menos um contrato acima.");
    const emBps = est.modo === "bps";
    const series = cs.map((x, i) => {
      let base0 = null;
      const pts = slots
        .map((sl, idx) => {
          const r = doDia(base, sl.d).find((o) => o.contrato === x.contrato);
          if (!r) return null;
          let t = sl.tipo === "ab" ? r.abertura : sl.tipo === "fe" ? r.ultimo : (base.grade[sl.d].c[x.contrato] || [])[sl.k];
          if (t == null) return null;
          if (base0 == null) base0 = t;
          return {x: idx, t, y: emBps ? (t - base0) * 100 : t};
        })
        .filter(Boolean);
      return {nome: rotFut(x.contrato, x.vencimento), ...estilo(i), largura: 1.8, pontos: slots.length <= 60, pts};
    });
    const inicios = slots.map((sl, i) => (i === 0 || slots[i - 1].d !== sl.d ? i : null)).filter((v) => v != null);
    const W = g.clientWidth || 800,
      maxRot = W < 600 ? 5 : 9;
    const passo = Math.ceil(inicios.length / maxRot);
    linhas(g, {
      tipoX: "linear",
      ticks: inicios.filter((_, k) => k % passo === 0),
      fx: (i) => {
        const sl = slots[Math.round(i)];
        return sl ? fdc(sl.d) : "";
      },
      fy: emBps ? fBpsEixo : f2,
      zero: emBps,
      H: 380,
      series,
      aria: `Movimento dos contratos ${nome} selecionados de ${fd(est.de)} a ${fd(est.ate)}`,
      tituloTip: (xv) => (slots[xv] || {}).rot || "",
      fTip: (v, p) => (emBps ? `${fBps(v)} bps · ${f3(p.t)}%` : `${f3(v)}%`),
    });
  }
  return desenhar;
}

// Mapa de calor: variação por linha (vértice, título, índice) e por data.
// Diferença entre duas curvas, prazo a prazo, em pontos-base: azul = subiu, laranja = caiu. Só entra o prazo que existe nas duas datas.
function colunasDif(g, hoje, antes, cfg = {}) {
  const A = new Map(antes.map((p) => [+p.x, p.y])),
    pts = hoje.filter((p) => p.y != null && A.get(+p.x) != null).map((p) => ({x: p.x, y: (p.y - A.get(+p.x)) * 100}));
  linhas(g, {
    H: 170,
    fy: fBpsEixo,
    fTip: (v) => `${fBps(v)} bps`,
    zero: "sempre",
    marcos: false,
    ...cfg,
    empilha: "colunas",
    vazio: "Sem prazos em comum entre as duas datas.",
    series: [
      {nome: "Subiu", cor: SOBE, pts: pts.filter((p) => p.y >= 0)},
      {nome: "Caiu", cor: DESCE, pts: pts.filter((p) => p.y < 0)},
    ].filter((s) => s.pts.length),
  });
}
// Faixa de sinais: uma linha por sinal, uma coluna por mês. A primeira linha soma os acesos (mais escuro = mais sinais juntos).
function faixaSinais(g, meses, linhasS, aria) {
  g.replaceChildren();
  if (!meses.length) return vazio(g, "Sem dados para esta data.");
  const W = Math.max(300, g.clientWidth),
    cel = W < 600,
    mL = cel ? 2 : Math.min(370, d3.max(linhasS, (l) => l.nome.length) * 6.6 + 14),
    hb = 16,
    passo = cel ? 38 : 24,
    topo = cel ? 16 : 4;
  const todas = [{nome: "Total de sinais acesos", tot: true, v: meses.map((_, i) => d3.sum(linhasS, (l) => l.v[i] || 0))}, ...linhasS],
    H = topo + todas.length * passo + 26,
    lw = (W - mL - 4) / meses.length;
  const svg = d3
      .select(g)
      .append("svg")
      .attr("width", W)
      .attr("height", H)
      .attr("role", "img")
      .attr("aria-label", `${aria}: sinais acesos por mês`),
    X = (i) => mL + i * lw;
  const maxT = Math.max(1, d3.max(todas[0].v)),
    tom = d3
      .scaleLinear()
      .domain([0, maxT])
      .range(ESCURO() ? ["#26364B", "#E27E76"] : ["#E3ECF6", "#912E2C"]);
  todas.forEach((l, j) => {
    const y = topo + j * passo;
    svg
      .append("text")
      .attr("x", cel ? mL : mL - 10)
      .attr("y", cel ? y - 4 : y + hb / 2)
      .attr("dy", cel ? null : "0.35em")
      .attr("text-anchor", cel ? "start" : "end")
      .attr("font-size", 12)
      .attr("font-weight", l.tot ? 600 : 400)
      .style("fill", "var(--texto)")
      .text(l.nome);
    // meses seguidos iguais viram um retângulo só
    for (let i = 0; i < meses.length;) {
      let f = i;
      while (f + 1 < meses.length && l.v[f + 1] === l.v[i]) f++;
      if (l.v[i] != null)
        svg
          .append("rect")
          .attr("x", X(i))
          .attr("y", y)
          .attr("width", Math.max(0.6, (f - i + 1) * lw))
          .attr("height", hb)
          .style("fill", l.tot ? tom(l.v[i]) : l.v[i] ? "var(--faixa-aceso)" : "var(--faixa-apagado)");
      i = f + 1;
    }
  });
  const anos = meses.map((m, i) => [m, i]).filter(([m]) => m.slice(5, 7) === "01"),
    pula = Math.max(1, Math.ceil(anos.length / (W < 600 ? 5 : 12)));
  anos
    .filter((_, i) => i % pula === 0)
    .forEach(([m, i]) => {
      const x = X(i);
      svg
        .append("line")
        .attr("x1", x)
        .attr("x2", x)
        .attr("y1", H - 24)
        .attr("y2", H - 19)
        .attr("stroke", "#8FA1B2");
      svg
        .append("text")
        .attr("x", x)
        .attr("y", H - 6)
        .attr("text-anchor", x < mL + 14 ? "start" : x > W - 18 ? "end" : "middle")
        .attr("font-size", 12)
        .style("fill", "var(--texto-2)")
        .text(m.slice(0, 4));
    });
  const mira = svg
      .append("line")
      .attr("class", "mira")
      .attr("y1", topo)
      .attr("y2", H - 24)
      .attr("visibility", "hidden"),
    tip = el("div", {class: "tip"});
  tip.hidden = true;
  g.appendChild(tip);
  svg
    .append("rect")
    .attr("x", mL)
    .attr("y", 0)
    .attr("width", W - mL)
    .attr("height", H)
    .attr("fill", "transparent")
    .style("touch-action", "pan-y")
    .on("pointermove pointerdown", (ev) => {
      const [px, py] = d3.pointer(ev, g),
        i = Math.max(0, Math.min(meses.length - 1, Math.floor((px - mL) / lw)));
      mira
        .attr("x1", X(i) + lw / 2)
        .attr("x2", X(i) + lw / 2)
        .attr("visibility", "visible");
      const ac = linhasS.filter((l) => l.v[i]);
      tip.replaceChildren(
        el("div", {class: "th", text: `${mesAno(meses[i])}: ${ac.length} de ${linhasS.filter((l) => l.v[i] != null).length} acesos`}),
        ...ac.map((l) => el("div", {class: "tr"}, el("span", {text: l.nome}))),
      );
      tip.hidden = false;
      const w = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(W - w, px + (px + 14 + w > W ? -w - 14 : 14))) + "px";
      tip.style.top = Math.max(0, py - 10) + "px";
    })
    .on("pointerleave", (ev) => {
      if (ev.pointerType !== "touch") {
        tip.hidden = true;
        mira.attr("visibility", "hidden");
      }
    });
}
function mapaCalor(s, linhasHM, datas, opts = {}) {
  // opts.cor: valores usados só para colorir (ex.: tabela de níveis colorida pela variação do dia)
  const corDe = (l, d) => (l.cor ? l.cor[d] : l.v[d]);
  const vals = linhasHM.flatMap((l) => datas.map((d) => corDe(l, d))).filter((v) => v != null && isFinite(v));
  if (!vals.length) {
    s.appendChild(el("div", {class: "vazio", text: "Sem dados suficientes para o mapa."}));
    return;
  }
  const absol = vals.map(Math.abs).sort((a, b) => a - b);
  const m = Math.max(absol[Math.floor(absol.length * 0.95)] || 0, 1e-9);
  const escala5 = ESCURO()
    ? ["#B23B3A", "#5E2D31", "#1B3049", "#22513C", "#2B8A55"]
    : ["#B43938", "#FEC6C0", "#F0F8FF", "#BAE1C9", "#006940"];
  const taxas = ESCURO()
    ? ["#B5611A", "#4F3520", "#1B3049", "#28507A", "#3F7FC0"]
    : ["#C96B17", "#F6D3B3", "#F0F8FF", "#BED9F6", "#276EAA"];
  const cores = opts.taxa ? taxas : opts.altaBoa ? escala5 : escala5.slice().reverse();
  const escala = d3
    .scaleLinear()
    .domain([-m, -m / 2, 0, m / 2, m])
    .range(cores)
    .clamp(true);
  const fmt = opts.fmt || ((v) => fBps(v));
  const tb = el("tbody");
  // opts.grupos: [{rot, n}] — rótulo vertical à esquerda e linha separando os grupos (ex.: avançados × emergentes)
  const inicioGrupo = new Map();
  let acc = 0;
  (opts.grupos || []).forEach((g) => {
    if (g.n > 0) inicioGrupo.set(acc, g);
    acc += g.n;
  });
  linhasHM.forEach((l, iL) => {
    if (opts.grupos && iL > 0 && inicioGrupo.has(iL))
      tb.appendChild(el("tr", {class: "sep-grupo"}, el("td", {colspan: String(datas.length + 2)})));
    const tr = el("tr", {}, el("td", {class: "rot"}, l.rot, l.sub ? el("small", {text: l.sub}) : null));
    if (opts.grupos) {
      // uma célula por linha com a linha vertical; o nome do grupo fica na linha do meio (sem rowspan, que não funciona nesta tabela)
      const ini = Math.max(...Array.from(inicioGrupo.keys()).filter((k) => k <= iL)),
        g = inicioGrupo.get(ini);
      tr.prepend(el("td", {class: "grupo"}, iL === ini + Math.floor((g.n - 1) / 2) ? el("span", {text: g.rot}) : null));
    }
    datas.forEach((d) => {
      const v = l.v[d],
        td = el("td", {
          text: v == null ? "" : fmt(v),
          ...(v != null && (l.proj ? l.proj.has(d) : opts.proj && opts.proj.has(d)) ? {class: "proj"} : {}),
        });
      const vc = corDe(l, d),
        outro = l.outro && l.outro[d]; // valor de outro mês que não o da coluna: cinza, com o mês escrito
      if (outro) {
        td.classList.add("outro-mes");
        td.appendChild(el("small", {text: outro}));
      } else if (v != null && vc != null) {
        td.style.background = escala(vc);
        td.style.color = textoSobre(td.style.background);
      }
      if (v != null) {
        td.title = `${l.rot} · ${outro || (opts.fTit || fd)(d)}: ${fmt(v)}`;
      }
      tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  const wrap = el(
    "div",
    {class: "tabela-wrap"},
    el(
      "table",
      {class: "calor" + (opts.grupos ? " com-grupos" : "")},
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          opts.grupos ? el("th", {text: ""}) : null,
          el("th", {text: ""}),
          datas.map((d) =>
            el("th", {
              text: (opts.fCab || fdc)(d) + (opts.proj && opts.proj.has(d) ? "*" : ""),
              ...(opts.proj && opts.proj.has(d) ? {class: "proj"} : {}),
            }),
          ),
        ),
      ),
      tb,
    ),
  );
  s.appendChild(wrap);
  if (opts.fimVisivel)
    requestAnimationFrame(() => {
      if (CELULAR()) nomesLargos();
      const p1 = wrap.querySelector("thead th.proj"); // com projeções, para no último mês divulgado
      wrap.scrollLeft = p1 ? p1.offsetLeft - wrap.clientWidth : wrap.scrollWidth;
    }); // tela estreita: mostra primeiro as colunas mais recentes
  s.appendChild(el("p", {class: "sub nota", text: opts.legenda || ""}));
}
