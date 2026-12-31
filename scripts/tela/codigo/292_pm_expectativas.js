// ---------------- aba Política monetária: expectativas do Focus

// Nomes dos indicadores do Focus.
function pmFocusComum({est, EX}) {
  // ---------------------------------------------------------- 5. monitor de expectativas
  if (!(EX.tabela || []).length) return null;
  const NOMEI = {IPCA: "IPCA (%)", Selic: "Selic no fim do ano (%)", "PIB Total": "PIB (%)", Câmbio: "Câmbio no fim do ano (R$/US$)"};
  return {est, EX, NOMEI};
}

// Monitor de expectativas: estatísticas e revisões.
function pmMonitorFocus({EX, NOMEI}) {
  const s5 = secao(
    "Monitor de expectativas (Focus): estatísticas e revisões",
    `Focus – Relatório de Mercado de ${fd(EX.data)} (API Olinda do Banco Central): mediana, média, desvio-padrão, mínimo, máximo e número de respondentes de cada projeção anual, com a revisão da mediana em 1, 4 e 13 semanas (referências: ${Object.entries(
      EX.revisoes_ref || {},
    )
      .map(([w, dd]) => `${w} sem. = ${dd ? fd(dd) : "–"}`)
      .join(", ")}). Para o IPCA, a distância até o centro da meta de cada ano.`,
  );
  tabela(
    s5,
    [
      "Indicador",
      "Ano",
      "Mediana",
      "Média",
      "Desvio",
      "Mín.–máx.",
      "Respond.",
      "Rev. 1 sem.",
      "Rev. 4 sem.",
      "Rev. 13 sem.",
      "Meta (centro)",
      "Mediana − meta",
    ],
    EX.tabela.map((r) => [
      NOMEI[r.indicador] || r.indicador,
      String(r.ano),
      f2(r.mediana),
      f2(r.media),
      f2(r.desvio),
      `${f2(r.minimo)} a ${f2(r.maximo)}`,
      r.respondentes != null ? String(r.respondentes) : "–",
      r.rev_1s != null ? fPMs(r.rev_1s) : "–",
      r.rev_4s != null ? fPMs(r.rev_4s) : "–",
      r.rev_13s != null ? fPMs(r.rev_13s) : "–",
      r.meta != null ? f2(r.meta) : "",
      r.desvio_meta != null ? fPMs(r.desvio_meta) : "",
    ]),
  );
  const ip = EX.tabela.filter((r) => r.indicador === "IPCA"),
    ip1 = ip[1] || ip[0];
  if (ip1)
    leitura(
      s5,
      `IPCA esperado para ${ip1.ano}: ${pmPct(ip1.mediana)} (mediana de ${ip1.respondentes} respondentes), ${pmPP(ip1.desvio_meta)} contra o centro da meta de ${pmPct(ip1.meta, 1)}. Em 13 semanas, a mediana ${ip1.rev_13s > 0.05 ? "subiu " + pmPP(ip1.rev_13s).replace("+", "") : ip1.rev_13s < -0.05 ? "caiu " + pmPP(-ip1.rev_13s).replace("+", "") : "ficou praticamente igual"}.`,
    );
  explica(
    s5,
    "mediana e média próximas indicam projeções bem distribuídas; desvio-padrão alto ou mínimo e máximo distantes indicam incerteza e desacordo entre os analistas. Revisões consecutivas na mesma direção mostram para onde o consenso está andando.",
    "o Copom acompanha as expectativas de perto: o regime de metas funciona quando o mercado acredita que a inflação volta para a meta. Revisões para cima nas projeções de prazo mais longo pressionam a curva de juros e tendem a adiar cortes.",
  );
}

// Histórico das expectativas: mediana, média e dispersão.
function pmFocusHistorico({est, EX, NOMEI}) {
  // histórico com faixa mínimo–máximo
  const s6 = secao(
    "Histórico das expectativas: mediana, média e dispersão",
    "Evolução semanal da projeção para um ano escolhido (horizonte fixo): mediana, média, mediana do Top 5 (as cinco instituições que mais acertam) e a faixa entre a menor e a maior projeção. Embaixo, o desvio-padrão; o quadro de cada ponto traz o número de respondentes.",
  );
  const inds = Array.from(new Set(EX.tabela.map((r) => r.indicador)));
  if (!est.ano || !(EX.anos || []).includes(est.ano)) est.ano = (EX.anos || [])[1] || (EX.anos || [])[0];
  selectEm(
    s6,
    "Indicador",
    inds.map((i) => [i, NOMEI[i] || i]),
    est.ind,
    (v) => {
      est.ind = v;
      des6();
    },
  );
  selectEm(
    s6,
    "Ano",
    (EX.anos || []).map((a) => [String(a), String(a)]),
    String(est.ano),
    (v) => {
      est.ano = +v;
      des6();
    },
  );
  const leg6 = el("div"),
    g6 = el("div", {class: "grafico"}),
    g6b = el("div", {class: "grafico"});
  s6.append(leg6, g6, el("p", {class: "sub", text: "Desvio-padrão das projeções"}), g6b);
  const des6 = () => {
    const H = (EX.historico || {})[`${est.ind}|${est.ano}`] || [];
    const ser = [
      {nome: "Mediana", cor: COR[0], largura: 2.5, pts: H.map((r) => ({x: pData(r[0]), y: r[1]}))},
      {nome: "Média", cor: COR[1], tracejada: true, pts: H.map((r) => ({x: pData(r[0]), y: r[2]}))},
    ];
    // mediana das cinco instituições que mais acertam, quando o Focus publica
    const semanas = H.map((r) => r[0]),
      top = ((FOCUS_G.get(est.ind) || new Map()).get(+est.ano) || []).filter(
        (r) => r.top5 != null && semanas.length && r.data >= semanas[0],
      );
    if (top.length)
      ser.push({nome: "Top 5 (mediana)", cor: COR[2], pontilhada: true, pts: top.map((r) => ({x: pData(r.data), y: r.top5}))});
    const ehIPCA = est.ind === "IPCA",
      meta = ehIPCA && PM.metas ? (PM.metas[String(est.ano)] || [])[0] : null;
    if (meta != null && H.length)
      ser.push({
        nome: `Centro da meta de ${est.ano}`,
        cor: CINZA,
        pontilhada: true,
        pts: [
          {x: pData(H[0][0]), y: meta},
          {x: pData(H[H.length - 1][0]), y: meta},
        ],
      });
    leg6.replaceChildren();
    legenda(leg6, [...ser.map((o) => [o.nome, o]), ["Mínimo a máximo", {faixa: true}]]);
    linhas(g6, {
      fx: fMesAnoT,
      fy: f2,
      fTip: (v) => f2(v),
      aria: "Histórico da projeção do Focus",
      series: ser,
      H: 300,
      marcos: false,
      banda: H.filter((r) => r[3] != null && r[4] != null).map((r) => ({x: pData(r[0]), lo: r[3], hi: r[4]})),
      tituloTip: (xv) => "Semana de " + fData(new Date(xv)),
    });
    linhas(g6b, {
      fx: fMesAnoT,
      fy: f2,
      aria: "Desvio-padrão das projeções",
      H: 180,
      marcos: false,
      variacao: false,
      tituloTip: (xv) => "Semana de " + fData(new Date(xv)),
      fTip: (v, p) => (p && p.resp != null ? `${f2(v)} (${p.resp} respondentes)` : f2(v)),
      series: [
        {nome: "Desvio-padrão", cor: COR[4], pts: H.filter((r) => r[5] != null).map((r) => ({x: pData(r[0]), y: r[5], resp: r[6]}))},
      ],
    });
  };
  des6();
  explica(
    s6,
    "cada ponto é a última projeção da semana para o mesmo ano-calendário. Conforme o ano se aproxima, a faixa entre mínimo e máximo estreita, porque parte da inflação ou do PIB já é conhecida.",
    "ver a dispersão evita ler a mediana como certeza. Uma faixa que abre de repente indica choque ou dúvida sobre a política econômica, o que costuma vir junto com mais prêmio na curva de juros.",
  );
}

// Focus por reunião do Copom contra a curva.
function pmFocusReunioes({EX}) {
  // Focus por reunião × curva
  if (!(EX.reunioes || []).length) return;
  const s8 = secao(
    "Focus por reunião do Copom contra a curva de juros",
    `Selic esperada depois de cada reunião: estatísticas do Focus de ${EX.reunioes_data ? fd(EX.reunioes_data) : "–"} (mediana, média, desvio, mínimo, máximo e respondentes) e a Selic implícita na curva de DI${EX.implicita_data ? ` de ${fd(EX.implicita_data)}` : ""} (método da aba Curva e ferramentas de renda fixa). Na segunda tabela, a inflação implícita contra o Focus no mesmo prazo.`,
  );
  tabela(
    s8,
    ["Reunião", "Mediana", "Média", "Desvio", "Mín.–máx.", "Respond.", "Implícita na curva", "Curva − Focus (bps)"],
    EX.reunioes.map((r) => [
      r.reuniao,
      f2(r.mediana),
      f2(r.media),
      f2(r.desvio),
      `${f2(r.minimo)} a ${f2(r.maximo)}`,
      r.respondentes != null ? String(r.respondentes) : "–",
      r.implicita != null ? f2(r.implicita) : "–",
      r.implicita != null ? pmBps((r.implicita - r.mediana) * 100) : "–",
    ]),
  );
  if ((EX.mercado_inflacao || []).length)
    tabela(
      s8,
      ["Prazo", "Inflação implícita (curva real)", "Focus no mesmo prazo", "Diferença (p.p.)"],
      EX.mercado_inflacao
        .filter((r) => r.implicita != null)
        .map((r) => [
          `${r.anos} ${r.anos === 1 ? "ano" : "anos"}`,
          pmPct(r.implicita),
          pmPct(r.focus),
          r.diferenca != null ? fPMs(r.diferenca) : "–",
        ]),
    );
  explica(
    s8,
    "curva acima do Focus = mercado cobra mais juros do que os analistas esperam de Selic (prêmio de risco ou aposta em alta); abaixo = mercado aposta em cortes maiores. Na inflação, implícita acima do Focus inclui prêmio de risco de inflação.",
    "a diferença entre o que os analistas projetam e o que está nos preços é a base de qualquer decisão entre pós-fixado, prefixado e IPCA+.",
  );
}

// Expectativas do Focus: estatísticas, histórico e distância da meta.
function pmExpectativas(dados) {
  const comum = pmFocusComum(dados);
  if (!comum) return;
  const {est} = comum;
  pmMonitorFocus(comum);

  pmFocusGrupos(est);
  pmFocusHistorico(comum);
  pmFocusReunioes(comum);
}
