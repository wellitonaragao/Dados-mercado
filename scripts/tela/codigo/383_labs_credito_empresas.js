// ---------------- laboratórios da Academia: crédito e empresas

function labEmissorEstresse(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const div = e.divida + e.extra,
      dl = div - e.caixa,
      alav = e.ebitda > 0 ? dl / e.ebitda : NaN,
      jur = (div * e.custo) / 100,
      cob = jur > 0 ? e.ebitda / jur : NaN;
    const eb2 = e.ebitda * (1 - e.queda / 100),
      jur2 = (div * (e.custo + e.juros)) / 100,
      alav2 = eb2 > 0 ? dl / eb2 : NaN,
      cob2 = jur2 > 0 ? eb2 / jur2 : NaN;
    const folga = e.limite > 0 && e.ebitda > 0 ? (1 - dl / e.limite / e.ebitda) * 100 : NaN,
      rompe = alav2 > e.limite || !(eb2 > 0);
    acLeitura(
      res,
      `Hoje a alavancagem é ${acN(alav)} vezes e a cobertura de juros ${acN(cob)} vezes. ` +
        (e.extra > 0
          ? `Os R$ ${acN(e.extra, 0)} de dívida escondida (como risco sacado) somam ${acN(e.extra / e.ebitda)} vez à alavancagem. `
          : "") +
        `No estresse (EBITDA −${acN(e.queda, 0)}% e juros +${acN(e.juros, 1)} ponto), a alavancagem vai a ${isFinite(alav2) ? acN(alav2) : "infinito"} vezes e a cobertura a ${acN(cob2)} vez. ` +
        (rompe ? `O covenant de ${acN(e.limite, 1)} vezes é rompido.` : `O covenant de ${acN(e.limite, 1)} vezes ainda é cumprido.`) +
        (isFinite(folga) ? ` Com a dívida atual, o EBITDA pode cair até ${acPct(Math.max(folga, 0), 1)} antes de romper o limite.` : ""),
    );
    tabela(
      res,
      ["Indicador", "Hoje", "Estresse"],
      [
        ["EBITDA (R$)", acN(e.ebitda, 0), acN(eb2, 0)],
        ["Dívida bruta, com a escondida (R$)", acN(div, 0), acN(div, 0)],
        ["Dívida líquida (R$)", acN(dl, 0), acN(dl, 0)],
        ["Despesa financeira (R$)", acN(jur, 0), acN(jur2, 0)],
        ["Dívida líquida / EBITDA (vezes)", acN(alav), isFinite(alav2) ? acN(alav2) : "–"],
        ["EBITDA / juros (vezes)", acN(cob), acN(cob2)],
      ],
    );
    const g = acGrafArea(res, "Alavancagem para cada queda do EBITDA");
    const pts = d3
      .range(0, 71, 2.5)
      .map((q) => ({x: q, y: dl / (e.ebitda * (1 - q / 100))}))
      .filter((p) => isFinite(p.y) && p.y < 40);
    acLinear(
      g,
      [
        {nome: "Dívida líquida / EBITDA", ...estilo(0), pts},
        {
          nome: "Limite do covenant",
          ...estilo(5),
          tracejada: true,
          pts: [
            {x: 0, y: e.limite},
            {x: 70, y: e.limite},
          ],
        },
        {nome: "Cenário escolhido", ...estilo(1), soPontos: true, pts: isFinite(alav2) ? [{x: e.queda, y: alav2}] : []},
      ],
      {rotX: "Queda do EBITDA (%)", fx: (v) => L.format(",.0f")(v) + "%", fy: (v) => L.format(",.1f")(v) + "x"},
    );
    legenda(res, [
      ["Dívida líquida / EBITDA", estilo(0)],
      ["Limite do covenant", {...estilo(5), tracejada: true}],
    ]);
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("EBITDA 12 meses", e, "ebitda", {min: 1, passo: 50, unid: "R$"}, rodar),
      acNum("Dívida bruta", e, "divida", {min: 0, passo: 100, unid: "R$"}, rodar),
      acNum("Caixa", e, "caixa", {min: 0, passo: 50, unid: "R$"}, rodar),
      acNum("Dívida escondida (risco sacado etc.)", e, "extra", {min: 0, passo: 100, unid: "R$"}, rodar),
    ),
    el(
      "div",
      {class: "atalhos"},
      acNum("Custo médio da dívida", e, "custo", {min: 0, max: 60, passo: 0.5, unid: "% a.a."}, rodar),
      acNum("Limite do covenant", e, "limite", {min: 0.5, max: 20, passo: 0.25, unid: "vezes"}, rodar),
      acNum("Queda do EBITDA no estresse", e, "queda", {min: 0, max: 95, passo: 5, unid: "%"}, rodar),
      acNum("Alta dos juros no estresse", e, "juros", {min: 0, max: 20, passo: 0.5, unid: "p.p."}, rodar),
    ),
  );
  rodar();
}

function labPerdaEsperada(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const pd = e.pd / 100,
      lgd = 1 - e.recuperacao / 100,
      pe = pd * lgd * 100,
      premio = e.spread - pe,
      pdi = lgd > 0 ? e.spread / lgd : NaN;
    const sobrev = Math.pow(1 - pd, e.prazo) * 100;
    acLeitura(
      res,
      `Com PD de ${acPct(e.pd)} ao ano e recuperação de ${acPct(e.recuperacao, 0)}, a perda esperada é ${acPct(pe)} ao ano. O spread de ${acPct(e.spread)} deixa ${acPct(premio)} de prêmio por risco e liquidez. ` +
        `O spread equivale a uma PD implícita de ${acPct(pdi)} ao ano. A chance de chegar ao fim de ${acN(e.prazo, 0)} anos sem default é ${acPct(sobrev, 1)}.` +
        (premio < 0 ? " O spread não cobre nem a perda esperada." : ""),
    );
    tabela(
      res,
      ["Medida", "Valor"],
      [
        ["Perda esperada (% a.a.)", acN(pe)],
        ["Prêmio além da perda (p.p.)", acN(premio)],
        ["PD implícita no spread (% a.a.)", acN(pdi)],
        ["Probabilidade de sobreviver no prazo", acPct(sobrev, 1)],
        ["Perda esperada acumulada no prazo (% do valor)", acN((1 - sobrev / 100) * lgd * 100)],
      ],
    );
    const g = acGrafArea(res, "Probabilidade de não haver default até cada ano");
    const n = Math.max(1, Math.round(e.prazo)),
      pts = d3.range(0, n + 1).map((t) => ({x: t, y: Math.pow(1 - pd, t) * 100})),
      pts2 = d3.range(0, n + 1).map((t) => ({x: t, y: lgd > 0 ? Math.pow(1 - Math.min(pdi / 100, 1), t) * 100 : 100}));
    acLinear(
      g,
      [
        {nome: "Com a PD estimada", ...estilo(0), pts},
        {nome: "Com a PD implícita no spread", ...estilo(1), tracejada: true, pts: pts2},
      ],
      {rotX: "Anos", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.0f")(v) + "%"},
    );
    legenda(res, [
      ["Com a PD estimada", estilo(0)],
      ["Com a PD implícita no spread", {...estilo(1), tracejada: true}],
    ]);
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Probabilidade de default", e, "pd", {min: 0, max: 100, passo: 0.25, unid: "% a.a."}, rodar),
      acNum("Recuperação", e, "recuperacao", {min: 0, max: 100, passo: 5, unid: "%"}, rodar),
      acNum("Spread do título", e, "spread", {min: 0, max: 50, passo: 0.25, unid: "% a.a."}, rodar),
      acNum("Prazo", e, "prazo", {min: 1, max: 30, passo: 1, unid: "anos"}, rodar),
    ),
  );
  rodar();
}

function labFidcCascata(ctl, res, e) {
  const corte = (perda, sub, mez) => {
    const j = Math.min(perda, sub),
      m = Math.min(Math.max(perda - sub, 0), mez),
      s = Math.max(perda - sub - mez, 0);
    return [j, m, s];
  };
  const rodar = () => {
    res.replaceChildren();
    const sen = Math.min(e.senior, 100),
      mez = Math.min(e.mezanino, 100 - sen),
      sub = Math.max(100 - sen - mez, 0);
    const bruta = e.inad * (1 - e.recuperacao / 100),
      liq = Math.max(bruta - e.excesso, 0),
      [pj, pm, ps] = corte(liq, sub, mez);
    const pct = (p, t) => (t > 0 ? (p / t) * 100 : 0);
    acLeitura(
      res,
      `Estrutura: sênior ${acN(sen, 0)}%, mezanino ${acN(mez, 0)}% e subordinada ${acN(sub, 0)}%. Inadimplência de ${acPct(e.inad, 1)} com recuperação de ${acPct(e.recuperacao, 0)} dá perda bruta de ${acPct(bruta, 1)}; o excesso de spread absorve ${acPct(Math.min(e.excesso, bruta), 1)} e sobra perda de ${acPct(liq, 1)} da carteira. ` +
        `A subordinada perde ${acPct(pct(pj, sub), 0)} do seu valor, a mezanino ${acPct(pct(pm, mez), 0)} e a sênior ${acPct(pct(ps, sen), 1)}. O sênior aguenta perda líquida de até ${acPct(sub + mez, 0)} da carteira.`,
    );
    tabela(
      res,
      ["Cota", "Tamanho (% do fundo)", "Perda absorvida (p.p. da carteira)", "Perda da cota (% do seu valor)"],
      [
        ["Subordinada (júnior)", acN(sub, 0), acN(pj, 1), acPct(pct(pj, sub), 0)],
        ["Mezanino", acN(mez, 0), acN(pm, 1), acPct(pct(pm, mez), 0)],
        ["Sênior", acN(sen, 0), acN(ps, 1), acPct(pct(ps, sen), 1)],
      ],
    );
    const g = acGrafArea(res, "Perda de cada cota para cada perda líquida da carteira");
    const xs = d3.range(0, 61, 1),
      lin = (k, t) => xs.map((x) => ({x, y: pct(corte(x, sub, mez)[k], t)}));
    acLinear(
      g,
      [
        {nome: "Subordinada", ...estilo(2), pts: lin(0, sub)},
        {nome: "Mezanino", ...estilo(1), pts: lin(1, mez)},
        {nome: "Sênior", ...estilo(0), pts: lin(2, sen)},
        {nome: "Cenário escolhido", ...estilo(5), soPontos: true, pts: [{x: Math.min(liq, 60), y: pct(ps, sen)}]},
      ],
      {rotX: "Perda líquida da carteira (%)", fx: (v) => L.format(",.0f")(v) + "%", fy: (v) => L.format(",.0f")(v) + "%"},
    );
    legenda(res, [
      ["Subordinada", estilo(2)],
      ["Mezanino", estilo(1)],
      ["Sênior", estilo(0)],
    ]);
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Cota sênior", e, "senior", {min: 0, max: 100, passo: 5, unid: "% do fundo"}, rodar),
      acNum("Cota mezanino", e, "mezanino", {min: 0, max: 100, passo: 5, unid: "% do fundo"}, rodar),
      acNum("Excesso de spread do período", e, "excesso", {min: 0, max: 30, passo: 0.5, unid: "% da carteira"}, rodar),
    ),
    el(
      "div",
      {class: "atalhos"},
      acNum("Inadimplência da carteira", e, "inad", {min: 0, max: 100, passo: 1, unid: "%"}, rodar),
      acNum("Recuperação dos inadimplentes", e, "recuperacao", {min: 0, max: 100, passo: 5, unid: "%"}, rodar),
    ),
    el("p", {class: "nota", text: "A subordinada é o que sobra: 100% menos sênior e mezanino."}),
  );
  rodar();
}

function labDcf(ctl, res, e) {
  const avaliar = (w, g) => {
    const W = w / 100,
      G = g / 100,
      n = Math.max(1, Math.round(e.anos));
    let vp = 0,
      f = e.fcff;
    const fl = [];
    for (let t = 1; t <= n; t++) {
      if (t > 1) f *= 1 + e.g1 / 100;
      const d = f / Math.pow(1 + W, t);
      vp += d;
      fl.push([t, f, d]);
    }
    const vt = W > G ? (f * (1 + G)) / (W - G) : NaN,
      vpt = vt / Math.pow(1 + W, n);
    return {vp, vt, vpt, ev: vp + vpt, fl};
  };
  const rodar = () => {
    res.replaceChildren();
    const a = avaliar(e.wacc, e.g),
      eq = a.ev - e.divida,
      pa = e.acoes > 0 ? eq / e.acoes : NaN;
    if (!(e.wacc > e.g)) {
      acLeitura(res, "O crescimento perpétuo precisa ser menor que o WACC; caso contrário, a perpetuidade não tem valor finito.");
      return;
    }
    acLeitura(
      res,
      `Valor da firma de R$ ${acN(a.ev, 0)}: R$ ${acN(a.vp, 0)} dos fluxos explícitos e R$ ${acN(a.vpt, 0)} do valor terminal, que responde por ${acPct((a.vpt / a.ev) * 100, 0)} do total. ` +
        `Menos a dívida líquida, o acionista fica com R$ ${acN(eq, 0)}, ou R$ ${acN(pa)} por ação.` +
        (a.vpt / a.ev > 0.75 ? " Mais de três quartos do valor vêm da perpetuidade: as hipóteses de longo prazo mandam no resultado." : ""),
    );
    tabela(
      res,
      ["Ano", "FCFF (R$)", "Valor presente (R$)"],
      a.fl.map(([t, f, d]) => [String(t), acN(f, 1), acN(d, 1)]).concat([["Valor terminal", acN(a.vt, 0), acN(a.vpt, 0)]]),
    );
    res.appendChild(el("h3", {text: "Valor por ação para combinações de WACC (linhas) e crescimento perpétuo (colunas)"}));
    const gs = [-1, -0.5, 0, 0.5, 1].map((x) => e.g + x),
      ws = [-1, -0.5, 0, 0.5, 1].map((x) => e.wacc + x);
    tabela(
      res,
      ["WACC \\ g", ...gs.map((x) => acPct(x, 1))],
      ws.map((w) => [
        acPct(w, 1),
        ...gs.map((g) => {
          const v = avaliar(w, g);
          return w > g ? acN((v.ev - e.divida) / e.acoes) : "–";
        }),
      ]),
    );
    const g = acGrafArea(res, "Valor por ação para cada crescimento perpétuo");
    const pts = d3
      .range(Math.min(0, e.g - 3), e.wacc - 0.49, 0.25)
      .map((x) => {
        const v = avaliar(e.wacc, x);
        return {x, y: (v.ev - e.divida) / e.acoes};
      })
      .filter((p) => isFinite(p.y));
    acLinear(
      g,
      [
        {nome: "Valor por ação", ...estilo(0), pts},
        {nome: "Hipótese escolhida", ...estilo(1), soPontos: true, pts: [{x: e.g, y: pa}]},
      ],
      {rotX: "Crescimento perpétuo (%)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => "R$ " + L.format(",.0f")(v)},
    );
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("FCFF do próximo ano", e, "fcff", {passo: 10, unid: "R$"}, rodar),
      acNum("Crescimento na fase explícita", e, "g1", {min: -50, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
      acNum("Anos da fase explícita", e, "anos", {min: 1, max: 30, passo: 1}, rodar),
    ),
    el(
      "div",
      {class: "atalhos"},
      acNum("Crescimento perpétuo", e, "g", {min: -5, max: 30, passo: 0.25, unid: "% a.a."}, rodar),
      acNum("WACC", e, "wacc", {min: 0.5, max: 50, passo: 0.25, unid: "% a.a."}, rodar),
      acNum("Dívida líquida", e, "divida", {passo: 10, unid: "R$"}, rodar),
      acNum("Número de ações", e, "acoes", {min: 1, passo: 1}, rodar),
    ),
  );
  rodar();
}

function labDupont(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const roa = e.margem * e.giro,
      roe = roa * e.alavancagem,
      pl = 100 / e.alavancagem;
    acLeitura(
      res,
      `Margem de ${acPct(e.margem, 1)} vezes giro de ${acN(e.giro)} dá ROA de ${acPct(roa, 1)}. Com ativo ${acN(e.alavancagem)} vezes o patrimônio, o ROE é ${acPct(roe, 1)}. ` +
        `De cada R$ 100 de ativo, R$ ${acN(pl, 0)} são capital próprio e R$ ${acN(100 - pl, 0)} vêm de terceiros. Uma perda de ${acPct(pl, 0)} do ativo zeraria o patrimônio.`,
    );
    tabela(
      res,
      ["Motor", "Valor", "Contribuição"],
      [
        ["Margem líquida", acPct(e.margem, 1), "Quanto sobra de cada real vendido"],
        ["Giro do ativo", acN(e.giro), "Receita gerada por real de ativo"],
        ["Ativo / PL", acN(e.alavancagem), "Quanto do ativo vem de dívida"],
        ["ROA", acPct(roa, 1), "Margem × giro"],
        ["ROE", acPct(roe, 1), "ROA × alavancagem"],
      ],
    );
    const g = acGrafArea(res, "ROE para cada nível de alavancagem, com a margem e o giro escolhidos");
    acLinear(
      g,
      [
        {nome: "ROE", ...estilo(0), pts: d3.range(1, 10.01, 0.25).map((x) => ({x, y: roa * x}))},
        {nome: "Escolha", ...estilo(1), soPontos: true, pts: [{x: e.alavancagem, y: roe}]},
      ],
      {rotX: "Ativo / patrimônio líquido", fx: (v) => L.format(",.1f")(v) + "x", fy: (v) => L.format(",.0f")(v) + "%"},
    );
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Margem líquida", e, "margem", {min: -50, max: 80, passo: 0.5, unid: "%"}, rodar),
      acNum("Giro do ativo", e, "giro", {min: 0.05, max: 10, passo: 0.05, unid: "vezes"}, rodar),
      acNum("Ativo / PL", e, "alavancagem", {min: 1, max: 30, passo: 0.25, unid: "vezes"}, rodar),
    ),
  );
  rodar();
}

function labVplTir(ctl, res, e) {
  const fluxos = () => {
    const n = Math.max(1, Math.round(e.anos));
    return d3.range(1, n + 1).map((t) => e.fluxo * Math.pow(1 + e.cresc / 100, t - 1));
  };
  const vpl = (r, f) => f.reduce((s, x, i) => s + x / Math.pow(1 + r / 100, i + 1), -e.investimento);
  const tir = (f) => {
    let lo = -99,
      hi = 1000;
    if (vpl(lo, f) * vpl(hi, f) > 0) return NaN;
    for (let i = 0; i < 200; i++) {
      const m = (lo + hi) / 2;
      if (vpl(m, f) > 0) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const rodar = () => {
    res.replaceChildren();
    const f = fluxos(),
      v = vpl(e.taxa, f),
      t = tir(f);
    let ac = -e.investimento,
      pb = NaN;
    f.forEach((x, i) => {
      if (isNaN(pb) && ac + x >= 0) pb = i + -ac / x;
      ac += x;
    });
    acLeitura(
      res,
      `Com custo de capital de ${acPct(e.taxa, 1)}, o VPL é R$ ${acN(v)}: o projeto ${v >= 0 ? "cria" : "destrói"} valor. ` +
        (isFinite(t)
          ? `A TIR é ${acPct(t)}, ${t >= e.taxa ? "acima" : "abaixo"} do custo de capital. `
          : "Não há TIR para esses fluxos. ") +
        (isFinite(pb)
          ? `O investimento volta em ${acN(pb, 1)} anos (payback simples, sem desconto).`
          : "O investimento não é recuperado no prazo."),
    );
    tabela(
      res,
      ["Ano", "Fluxo (R$)", "Valor presente (R$)"],
      [
        ["0", acN(-e.investimento, 0), acN(-e.investimento, 0)],
        ...f.map((x, i) => [String(i + 1), acN(x, 1), acN(x / Math.pow(1 + e.taxa / 100, i + 1), 1)]),
      ],
    );
    const g = acGrafArea(res, "VPL para cada taxa de desconto");
    const top = Math.max(30, isFinite(t) ? t * 1.6 : 30),
      pts = d3.range(0, top + 0.01, top / 60).map((r) => ({x: r, y: vpl(r, f)}));
    acLinear(
      g,
      [
        {nome: "VPL", ...estilo(0), pts},
        {nome: "Taxa escolhida", ...estilo(1), soPontos: true, pts: [{x: e.taxa, y: v}]},
        {nome: "TIR", ...estilo(2), soPontos: true, pts: isFinite(t) && t >= 0 ? [{x: t, y: 0}] : []},
      ],
      {rotX: "Taxa de desconto (% a.a.)", fx: (x) => L.format(",.0f")(x) + "%", fy: (x) => "R$ " + L.format(",.0f")(x), zero: true},
    );
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Investimento inicial", e, "investimento", {min: 0, passo: 50, unid: "R$"}, rodar),
      acNum("Fluxo do ano 1", e, "fluxo", {passo: 50, unid: "R$"}, rodar),
      acNum("Anos", e, "anos", {min: 1, max: 50, passo: 1}, rodar),
      acNum("Crescimento do fluxo", e, "cresc", {min: -50, max: 100, passo: 1, unid: "% a.a."}, rodar),
      acNum("Custo de capital", e, "taxa", {min: 0, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
    ),
  );
  rodar();
}
