// ============================================================ visão índices ANBIMA (IMA e IDA)
const fPct = L.format("+.2f"),
  fPct4 = L.format("+.4f"),
  fBi = L.format(",.1f");
function serieIndice(nome) {
  if (!SERIES_IDX.has(nome)) {
    const rows = [...B.ima.rows.filter((r) => r.indice === nome), ...B.ida.rows.filter((r) => r.indice === nome)].sort((a, b) =>
      a.data < b.data ? -1 : 1,
    );
    SERIES_IDX.set(nome, rows);
  }
  return SERIES_IDX.get(nome);
}
const SERIES_IDX = new Map();
const ultimoAte = (b, d) => b.datas.filter((x) => x <= d).pop() || null;

// O que mais de uma seção desta aba usa.
function indicesComum(d) {
  const dI = ultimoAte(B.ima, d),
    dD = ultimoAte(B.ida, d);
  const nomesIMA = Array.from(new Set(doDia(B.ima, dI).map((r) => r.indice)));
  const nomesIDA = Array.from(new Set(doDia(B.ida, dD).map((r) => r.indice)));
  const linha = (nome) => [...doDia(B.ima, dI), ...doDia(B.ida, dD)].find((r) => r.indice === nome);

  // período compartilhado pelos gráficos
  const est = ESTADO.idx;
  const todasDatas = Array.from(new Set([...B.ima.datas, ...B.ida.datas])).sort();
  return {d, dI, dD, nomesIMA, nomesIDA, linha, est, todasDatas};
}

function visaoIndices(d) {
  const comum = indicesComum(d);
  indicesCartoes(comum);
  indicesDesempenho(comum);
  indicesMapaDeCalor(comum);
  indicesQuadroIma(comum);
  indicesQuadroIda(comum);
  indicesRating(comum);
  indicesCarteira(comum);
}

// Cartões do alto da aba.
function indicesCartoes({d, linha}) {
  cartoes(
    ["IMA-B", "IMA-B 5", "IMA-B 5+", "IRF-M", "IMA-S", "IDA - DI", "IDA - IPCA Infraestrutura"]
      .map((nome) => {
        const r = linha(nome);
        if (!r) return null;
        return {
          rot: `${nome} – no dia`,
          val: fPct(r.var_dia) + "%",
          var:
            `Mês ${fPct(r.var_mes)}% · ano ${fPct(r.var_ano)}%` +
            (r.duration_du != null ? ` · duration ${L.format(",.1f")(r.duration_du / 252)} anos` : ""),
          serie: serieIndice(nome)
            .filter((o) => o.data <= d)
            .slice(-40)
            .map((o) => o.numero_indice),
        };
      })
      .filter(Boolean),
  );
}

// Desempenho, risco e duration no período escolhido.
function indicesDesempenho({d, nomesIMA, nomesIDA, est, todasDatas}) {
  if (!est.sel) est.sel = new Set(["IMA-B", "IMA-B 5", "IMA-B 5+", "IRF-M", "IMA-S", "IDA - DI"]);
  const menos = (anos, meses = 0) => {
    const t = pData(d);
    t.setUTCFullYear(t.getUTCFullYear() - anos);
    t.setUTCMonth(t.getUTCMonth() - meses);
    return d3.utcFormat("%Y-%m-%d")(t);
  };
  if (!est.ate || est.ate > d || est.dataRef !== d) {
    est.ate = d;
    est.de = est.de && est.de < d ? est.de : menos(1);
    est.dataRef = d;
  }
  if (est.preset === undefined) est.preset = "12 meses";

  const s1 = secao(
    "Desempenho acumulado",
    "Retorno acumulado no período (%), a partir do número-índice. O IMA tem série desde 2001; o IDA desde 2009 (IDA-IPCA Infraestrutura e ex-Infraestrutura desde 2015, IDA LIQ desde 2018). Ligue o Período ótimo para começar na data em que todos os índices marcados têm dados.",
  );
  let redesenhar = () => {};
  seletorVertices(
    s1,
    [...nomesIMA, ...nomesIDA].map((n) => ({id: n, rotulo: n})),
    est,
    [
      ["Família IMA", () => new Set(nomesIMA)],
      ["Família IDA", () => new Set(nomesIDA)],
      ["Principais", () => new Set(["IMA-B", "IMA-B 5", "IMA-B 5+", "IRF-M", "IMA-S", "IDA - DI"])],
      ["Limpar", () => new Set()],
    ],
    () => redesenhar(),
  );
  const inDe = el("input", {type: "date", min: todasDatas[0], max: d}),
    inAte = el("input", {type: "date", min: todasDatas[0], max: d});
  inDe.value = est.de;
  inAte.value = est.ate;
  const grupoP = el("span", {class: "grupo"}),
    ctrl = el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Período:"}),
      grupoP,
      el("label", {class: "controle"}, "De", inDe),
      el("label", {class: "controle"}, "até", inAte),
    );
  const bOt = botaoOtimo(est, () => redesenhar(), "Começa na data em que todos os índices marcados já têm dados");
  ctrl.appendChild(bOt);
  const PRESETS = {
    "No mês": () => d.slice(0, 8) + "01",
    "No ano": () => d.slice(0, 5) + "01-01",
    "12 meses": () => menos(1),
    "24 meses": () => menos(2),
    "5 anos": () => menos(5),
    "10 anos": () => menos(10),
    Tudo: () => todasDatas[0],
  };
  const presets = Object.keys(PRESETS).map((t) => {
    const b = el("button", {class: "opcao", text: t});
    b.onclick = () => {
      bOt.desligar();
      est.preset = t;
      redesenhar();
    };
    grupoP.appendChild(b);
    return [b, t];
  });
  inDe.onchange = () => {
    if (inDe.value) {
      bOt.desligar();
      est.preset = null;
      est.de = inDe.value;
      redesenhar();
    }
  };
  inAte.onchange = () => {
    if (inAte.value) {
      est.ate = inAte.value;
      redesenhar();
    }
  };
  const g1 = el("div", {class: "grafico"});
  s1.append(ctrl, g1);

  const s2 = secao(
    "Yield, duration, PMR e convexidade",
    "Medidas dos índices marcados acima, no mesmo período. Duration e PMR (prazo médio de repactuação) em anos (dias úteis ÷ 252). A ANBIMA publica yield, PMR e convexidade do IMA desde 2017; o IDA só tem duration.",
  );
  const g2 = el("div", {class: "grafico"});
  if (!est.metrica) est.metrica = "yield";
  selectEm(
    s2,
    "Mostrar",
    [
      ["yield", "Yield (% a.a.)"],
      ["duration", "Duration (anos)"],
      ["pmr", "PMR (anos)"],
      ["convexidade", "Convexidade"],
      ["carteira", "Carteira (R$ bi)"],
    ],
    est.metrica,
    (v) => {
      est.metrica = v;
      redesenhar();
    },
  );
  s2.appendChild(g2);

  const pontosPeriodo = (nome) => {
    let rows = noPeriodo(serieIndice(nome), est, true);
    if (rows.length > 700) {
      const sem = d3.group(rows, (o) => +d3.utcMonday.floor(pData(o.data)));
      rows = Array.from(sem.values()).map((v) => v[v.length - 1]);
    }
    return rows;
  };
  redesenhar = () => {
    if (est.otimo) {
      const inicios = [...est.sel].map((n) => (serieIndice(n)[0] || {}).data).filter(Boolean);
      est.de = inicios.length ? inicios.sort().pop() : est.de;
    } else if (est.preset && PRESETS[est.preset]) {
      est.de = PRESETS[est.preset]();
    }
    if (est.de > est.ate) est.de = est.ate;
    presets.forEach(([b, t]) => b.setAttribute("aria-pressed", !est.otimo && est.preset === t ? "true" : "false"));
    inDe.value = est.de;
    inDe.disabled = !!est.otimo;
    const nomes = [...nomesIMA, ...nomesIDA].filter((n) => est.sel.has(n));
    const dados = nomes.map((n, i) => ({n, st: estilo(i), rows: pontosPeriodo(n)}));
    const nDatas = d3.max(dados, (x) => x.rows.length) || 1;
    const fxP = est.ate.slice(0, 4) - est.de.slice(0, 4) >= 2 ? d3.utcFormat("%Y") : d3.utcFormat("%d/%m/%y");
    const nxP = (W) => Math.min(nDatas, W < 600 ? 5 : 8);
    linhas(g1, {
      fx: fxP,
      nx: nxP,
      fy: (v) => L.format("+.1f")(v) + "%",
      zero: true,
      aria: "Retorno acumulado dos índices ANBIMA no período",
      vazio: "Marque ao menos um índice ou escolha um período com dados.",
      series: dados.map(({n, st, rows}) => {
        const b0 = rows.length ? rows[0].numero_indice : null;
        return {nome: n, ...st, pts: rows.map((o) => ({x: pData(o.data), y: (o.numero_indice / b0 - 1) * 100, ni: o.numero_indice}))};
      }),
      fTip: (v, p) => `${fPct(v)}% · ${L.format(",.2f")(p.ni)}`,
      tituloTip: (xv) => fData(new Date(xv)),
    });
    const met = {
      yield: ["yield", (v) => v, f2, (v) => f2(v) + "%"],
      duration: ["duration_du", (v) => v / 252, (v) => L.format(",.1f")(v), (v) => L.format(",.2f")(v) + " anos"],
      pmr: ["pmr", (v) => v / 252, (v) => L.format(",.1f")(v), (v) => L.format(",.2f")(v) + " anos"],
      convexidade: ["convexidade", (v) => v, (v) => L.format(",.0f")(v), (v) => L.format(",.2f")(v)],
      carteira: ["carteira_mercado_mil", (v) => v / 1e6, (v) => fBi(v), (v) => "R$ " + fBi(v) + " bi"],
    }[est.metrica];
    linhas(g2, {
      fx: fxP,
      nx: nxP,
      fy: met[2],
      H: 320,
      aria: "Yield, duration ou carteira dos índices ANBIMA",
      vazio: "Sem dados desta medida para os índices marcados.",
      series: dados.map(({n, st, rows}) => ({
        nome: n,
        ...st,
        pts: rows.filter((o) => o[met[0]] != null).map((o) => ({x: pData(o.data), y: met[1](o[met[0]])})),
      })),
      fTip: met[3],
      tituloTip: (xv) => fData(new Date(xv)),
    });
  };
  redesenhar();
}

// Variação diária por índice.
function indicesMapaDeCalor({d, nomesIMA, nomesIDA, todasDatas}) {
  // mapa de calor
  const sCal = secao("Retorno diário (%)", "Variação diária do número-índice nos últimos pregões.");
  const diasCal = todasDatas.filter((z) => z <= d).slice(-15);
  mapaCalor(
    sCal,
    [...nomesIMA, ...nomesIDA].map((n) => ({
      rot: n,
      v: Object.fromEntries(
        diasCal.map((z) => {
          const r = serieIndice(n).find((o) => o.data === z);
          return [z, r ? r.var_dia : null];
        }),
      ),
    })),
    diasCal,
    {altaBoa: true, fimVisivel: true, fmt: (v) => L.format("+.2f")(v), legenda: "Verde: alta do índice. Vermelho: queda."},
  );
}

// IMA: quadro resumo.
function indicesQuadroIma({dI}) {
  // quadros resumo
  const s3 = secao(
    `IMA – quadro resumo${dI ? " – " + fd(dI) : ""}`,
    "Variações em %. Duration e PMR em dias úteis; yield em % a.a.; carteira a mercado em R$ bilhões.",
  );
  const ordemIMA = ["IRF-M 1", "IRF-M 1+", "IRF-M", "IMA-B 5", "IMA-B 5+", "IMA-B", "IMA-S", "IMA-GERAL ex-C", "IMA-GERAL"];
  const rI = doDia(B.ima, dI)
    .slice()
    .sort((a, b) => ordemIMA.indexOf(a.indice) - ordemIMA.indexOf(b.indice));
  tabela(
    s3,
    ["Índice", "Nº índice", "Dia", "Mês", "Ano", "12 meses", "24 meses", "Duration", "Yield", "PMR", "Convexidade", "Carteira"],
    rI.map((r) => [
      r.indice,
      L.format(",.2f")(r.numero_indice),
      fPct4(r.var_dia),
      fPct(r.var_mes),
      fPct(r.var_ano),
      fPct(r.var_12m),
      fPct(r.var_24m),
      r.duration_du != null ? fInt(r.duration_du) : "–",
      r.yield != null ? f2(r.yield) : "–",
      r.pmr != null ? fInt(r.pmr) : "–",
      r.convexidade != null ? f2(r.convexidade) : "–",
      r.carteira_mercado_mil != null ? fBi(r.carteira_mercado_mil / 1e6) : "–",
    ]),
  );
}

// IDA: quadro resumo.
function indicesQuadroIda({dD}) {
  const s4 = secao(
    `IDA e IDA LIQ – quadro resumo${dD ? " – " + fd(dD) : ""}`,
    "Variações em %. Duration em dias úteis; valor de mercado em R$ bilhões.",
  );
  const rD = doDia(B.ida, dD);
  if (rD.length)
    tabela(
      s4,
      ["Índice", "Nº índice", "Dia", "Mês", "Ano", "12 meses", "24 meses", "Duration", "Peso", "Valor de mercado"],
      rD.map((r) => [
        r.indice,
        L.format(",.2f")(r.numero_indice),
        fPct4(r.var_dia),
        fPct(r.var_mes),
        fPct(r.var_ano),
        fPct(r.var_12m),
        fPct(r.var_24m),
        r.duration_du != null ? fInt(r.duration_du) : "–",
        r.peso != null ? f2(r.peso) + "%" : "–",
        r.valor_mercado_mi != null ? fBi(r.valor_mercado_mi / 1e3) : "–",
      ]),
    );
  else s4.appendChild(el("div", {class: "vazio", text: "Sem dados do IDA para esta data."}));
}

// IDA por rating.
function indicesRating({d}) {
  const dR = ultimoAte(B.idaRat, d);
  const s5 = secao(
    `IDA por rating${dR ? " – " + fd(dR) : ""}`,
    "Participação de cada faixa de rating no índice (% do valor de mercado) e número de debêntures. Vale o menor rating entre as agências.",
  );
  const rR = doDia(B.idaRat, dR);
  const porIdx = d3.group(rR, (r) => r.indice);
  if (rR.length)
    tabela(
      s5,
      ["Índice", "AAA", "AA", "A", "BBB", "Debêntures"],
      Array.from(porIdx, ([idx, v]) => {
        const g = (rt) => v.find((x) => x.rating === rt);
        const p = (rt) => (g(rt) ? f2(g(rt).participacao) + "%" : "–");
        return [idx, p("AAA"), p("AA"), p("A"), p("BBB"), g("TOTAL") ? fInt(g("TOTAL").num_ativos) : "–"];
      }),
    );
  else s5.appendChild(el("div", {class: "vazio", text: "Sem dados de rating para esta data."}));
}

// Carteira teórica do IMA.
function indicesCarteira({d, est}) {
  const dC = ultimoAte(B.imaCart, d);
  const s6 = secao(
    `Carteira teórica do IMA${dC ? " – " + fd(dC) : ""}`,
    "Composição do índice título a título. A ANBIMA só mantém os últimos dias; a página mostra a carteira mais recente até a data escolhida.",
  );
  const gC = el("div");
  const cart = (idx) => {
    est.carteira = idx;
    gC.replaceChildren();
    const rows = doDia(B.imaCart, dC)
      .filter((r) => r.indice === idx)
      .sort((a, b) => (a.vencimento < b.vencimento ? -1 : 1));
    tabela(
      gC,
      ["Título", "Vencimento", "Taxa indicativa", "PU (R$)", "Peso", "Duration (d.u.)", "Carteira (R$ mi)"],
      rows.map((r) => [
        r.titulo,
        fd(r.vencimento),
        r.taxa_indicativa != null ? f4(r.taxa_indicativa) : "–",
        f6(r.pu),
        f2(r.peso) + "%",
        fInt(r.duration_du),
        fInt(Math.round(r.carteira_mercado_mil / 1e3)),
      ]),
    );
    // resumo do índice na mesma data
    const res = doDia(B.ima, dC).find((r) => r.indice.toUpperCase() === idx.toUpperCase());
    const somaPeso = d3.sum(rows, (r) => r.peso) || 0;
    const taxaMedia =
      somaPeso && rows.every((r) => r.taxa_indicativa != null) ? d3.sum(rows, (r) => r.taxa_indicativa * r.peso) / somaPeso : null;
    const real = /^IMA-B/i.test(idx),
      pos = /^IMA-S/i.test(idx);
    const itens = [];
    if (res && res.yield != null) {
      const carrego = (Math.pow(1 + res.yield / 100, 1 / 252) - 1) * 100;
      itens.push([`Yield do ${idx}`, f2(res.yield) + "% a.a.", real ? "taxa real (IPCA +)" : "taxa nominal (pré)"]);
      itens.push(["Carrego do dia", L.format(".4f")(carrego) + "%", real ? "real, por dia útil, sem o IPCA" : "por dia útil"]);
    } else if (pos) {
      itens.push([`Yield do ${idx}`, "–", "índice de LFT: rende a Selic do dia"]);
    }
    if (taxaMedia != null && /^(IRF-M|IMA-B)/i.test(idx))
      itens.push(["Taxa média ponderada", f4(taxaMedia) + "% a.a.", "média das taxas indicativas pelo peso"]);
    if (res && res.duration_du != null)
      itens.push(["Duration", `${fInt(res.duration_du)} d.u.`, `${L.format(",.2f")(res.duration_du / 252)} anos`]);
    if (res && res.pmr != null) itens.push(["PMR", `${fInt(res.pmr)} d.u.`, `${L.format(",.2f")(res.pmr / 252)} anos`]);
    if (res && res.convexidade != null) itens.push(["Convexidade", f2(res.convexidade), ""]);
    itens.push(["Carteira a mercado", "R$ " + fBi(d3.sum(rows, (r) => r.carteira_mercado_mil) / 1e6) + " bi", `${rows.length} títulos`]);
    if (res) itens.push(["Retorno", fPct(res.var_dia) + "% no dia", `mês ${fPct(res.var_mes)}% · ano ${fPct(res.var_ano)}%`]);
    gC.appendChild(el("h3", {class: "resumo-tit", text: `Resumo do ${idx} – ${fd(dC)}`}));
    gC.appendChild(
      el(
        "div",
        {class: "mini"},
        itens.map(([a, b, c]) =>
          el("div", {}, el("span", {class: "rot", text: a}), el("strong", {text: b}), c ? el("span", {class: "var", text: c}) : null),
        ),
      ),
    );
  };
  const idxCart = Array.from(new Set(doDia(B.imaCart, dC).map((r) => r.indice)));
  if (idxCart.length) {
    const ini = idxCart.includes(est.carteira) ? est.carteira : idxCart.includes("IMA-B") ? "IMA-B" : idxCart[0];
    selectEm(
      s6,
      "Índice",
      idxCart.map((x) => [x, x]),
      ini,
      cart,
    );
    s6.appendChild(gC);
    cart(ini);
  } else s6.appendChild(el("div", {class: "vazio", text: "Sem carteira para esta data."}));
}
