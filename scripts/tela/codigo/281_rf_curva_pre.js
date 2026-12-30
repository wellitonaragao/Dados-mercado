// ---------------- aba Curva e renda fixa: curva prefixada

// Curva prefixada (DI1): ajuste, último negócio e modelos.
function rfCurvaPre({C, est, anosDu}) {
  // ---------------------------------------------------------- 1. curva nominal
  const s1 = secao(
    `Curva prefixada (DI1): ajuste, último negócio e modelos – ${fd(C.data)}`,
    "Taxa de cada contrato de DI futuro (% a.a., base 252) contra o prazo em anos. A taxa de ajuste é a oficial da B3, usada na liquidação diária; o último negócio é o preço da última operação do dia. As linhas são os modelos de Nelson-Siegel (NS) e Nelson-Siegel-Svensson (NSS) ajustados às taxas de ajuste.",
  );
  const g1 = el("div", {class: "grafico"}),
    leg1 = el("div");
  const comps = C.comparacao || [];
  selectEm(s1, "Comparar com", [["nenhuma", "Nenhuma"], ...comps.map((c) => [c.nome, `${c.nome} (${fd(c.data)})`])], est.comp, (v) => {
    est.comp = v;
    des1();
  });
  s1.append(leg1, g1);
  const des1 = () => {
    const ct = C.contratos;
    const ser = [
      {nome: "Ajuste (oficial B3)", cor: COR[0], soPontos: true, pts: ct.map((c) => ({x: anosDu(c.du), y: c.ajuste}))},
      {
        nome: "Último negócio",
        cor: COR[1],
        soPontos: true,
        pts: ct.filter((c) => c.ultimo != null).map((c) => ({x: anosDu(c.du), y: c.ultimo})),
      },
      {
        nome: `NSS (erro médio ${nPt(C.nss && C.nss.rmse_bps)} bps)`,
        cor: COR[2],
        pts: C.grade.nss.map((v, i) => ({x: anosDu(C.grade.du[i]), y: v})),
      },
      {
        nome: `NS (erro médio ${nPt(C.ns && C.ns.rmse_bps)} bps)`,
        cor: CINZA,
        tracejada: true,
        pts: C.grade.ns.map((v, i) => ({x: anosDu(C.grade.du[i]), y: v})),
      },
    ];
    const cmp = comps.find((c) => c.nome === est.comp);
    if (cmp)
      ser.push({
        nome: `Ajuste em ${fd(cmp.data)}`,
        cor: COR[3],
        pontilhada: true,
        pts: cmp.du.map((du, i) => ({x: anosDu(du), y: cmp.taxa[i]})),
      });
    leg1.replaceChildren();
    legenda(
      leg1,
      ser.map((x) => [x.nome, x]),
    );
    linhas(g1, {
      tipoX: "linear",
      fx: fAnos,
      fy: f2,
      fTip: (v) => f3(v) + "%",
      aria: "Curva prefixada do DI1",
      series: ser,
      tituloTip: (xv) => `${fAnos(xv)} anos (${fInt(Math.round(xv * 252))} d.u.)`,
    });
  };
  des1();
  const baixas = C.contratos.filter((c) => c.baixa_liquidez);
  leitura(
    s1,
    `${C.contratos.length} vencimentos com taxa de ajuste. ${baixas.length} têm baixa liquidez (menos de ${fInt(C.regras.oi_min)} contratos em aberto ou menos de ${C.regras.negocios_min} negócios no dia) e aparecem marcados na tabela: neles, a taxa de ajuste pode refletir pouco negócio. O modelo NSS passa a ${nPt(C.nss && C.nss.rmse_bps)} bps, em média, das taxas observadas.`,
  );
  explica(
    s1,
    "cada ponto é um vencimento. A curva costuma ser crescente quando o mercado pede prêmio para prazos longos ou espera juros maiores adiante; decrescente quando espera cortes. A diferença entre o último negócio e o ajuste mostra quanto a taxa andou no fim do pregão. Para a comparação hora a hora dentro do dia e entre pregões, use a aba Juros futuros – DI1.",
    "a curva de DI é a referência para precificar títulos prefixados, crédito e o custo da dívida pública. Os modelos suavizam o ruído de vencimentos pouco negociados e permitem ler a curva em qualquer prazo.",
  );
  s1.appendChild(
    el(
      "p",
      {class: "nota"},
      "Variação intradiária e comparação entre pregões: ",
      el("a", {href: "juros.html#di1", text: "aba Juros futuros – DI1"}),
      ".",
    ),
  );
}

// Contratos de DI1: taxas, liquidez e sensibilidade.
function rfContratos({C}) {
  const sT = secao(
    `Contratos de DI1: taxas, liquidez e sensibilidade – ${fd(C.data)}`,
    `Volume (contratos negociados) do pregão de ${C.volume_data ? fd(C.volume_data) : "–"}, último resumo diário coletado. PU = preço unitário pela taxa de ajuste (valor de face 100.000 pontos). DV01 = quanto o PU muda para 1 bp de alta na taxa. Resíduo = ajuste − NSS.`,
  );
  tabela(
    sT,
    [
      "Contrato",
      "Vencimento",
      "D.u.",
      "Ajuste",
      "Último",
      "Últ. − aj. (bps)",
      "Negócios",
      "Volume",
      "Em aberto",
      "PU",
      "DV01",
      "Resíduo NSS (bps)",
      "Liquidez",
    ],
    C.contratos.map((c) => [
      c.contrato,
      fd(c.vencimento),
      fInt(c.du),
      f3(c.ajuste),
      c.ultimo != null ? f3(c.ultimo) : "–",
      fmtBps(c.dif_bps),
      c.negocios != null ? fInt(c.negocios) : "–",
      c.contratos != null ? fInt(c.contratos) : "–",
      c.abertos != null ? fInt(c.abertos) : "–",
      L.format(",.2f")(c.pu),
      f2(c.dv01),
      fmtBps(c.resid_bps),
      c.baixa_liquidez ? "baixa" : "normal",
    ]),
  );
}

// Vértices, taxas a termo e fatores de desconto.
function rfVertices({C}) {
  // ---------------------------------------------------------- 2. vértices
  const s2 = secao(
    "Vértices, taxas a termo e fatores de desconto",
    "Curva em prazos fixos (vértices), calculada por interpolação flat-forward entre os vencimentos: o fator de juros cresce de forma exponencial entre dois contratos, sem criar arbitragem. Termo = taxa entre o vértice e o seguinte que a curva trava hoje. Fator de desconto = valor hoje de R$ 1 pago no vértice.",
  );
  tabela(
    s2,
    ["Vértice", "D.u.", "Spot (% a.a.)", "Termo até o próximo", "Fator de desconto", "NS", "NSS"],
    (C.vertices || []).map((v) => [
      v.vertice,
      fInt(v.du),
      f3(v.spot),
      v.termo_ate_prox != null ? `${f3(v.termo_ate_prox)} (até ${v.prox})` : "–",
      f6(v.desconto),
      f3(v.ns),
      f3(v.nss),
    ]),
  );
  if (C.nss)
    s2.appendChild(
      el("p", {
        class: "nota",
        text: `Parâmetros NSS: β0 = ${f3(C.nss.b0)} (nível de longo prazo), β1 = ${f3(C.nss.b1)} (inclinação), β2 = ${f3(C.nss.b2)} e β3 = ${f3(C.nss.b3)} (curvaturas), τ1 = ${f2(C.nss.tau1)} e τ2 = ${f2(C.nss.tau2)} anos. NS: β0 = ${f3(C.ns.b0)}, β1 = ${f3(C.ns.b1)}, β2 = ${f3(C.ns.b2)}, τ = ${f2(C.ns.tau)}. Os τ são escolhidos numa grade fixa e os β por mínimos quadrados, o que torna o ajuste estável de um dia para o outro.`,
      }),
    );
  explica(
    s2,
    "a taxa spot de 5 anos é a taxa média de hoje até 5 anos; a taxa a termo de 5 a 7 anos é a taxa só desse intervalo. Se o termo é maior que o spot, a curva sobe naquele trecho.",
    "taxas a termo mostram o que a curva já embute para um período futuro; fatores de desconto são o que se usa para trazer qualquer fluxo prefixado a valor presente.",
  );
}

// Movimentos da curva por janela.
function rfMovimentos({C, M}) {
  // ---------------------------------------------------------- 3. movimentos
  const s3 = secao(
    "Movimentos da curva por janela (bps)",
    `Variação da taxa spot de cada vértice entre a data indicada e ${fd(M.data || C.data)}, em pontos-base (1 bp = 0,01 ponto percentual). O regime compara a variação de 1 ano com a de 10 anos.`,
  );
  const rowsCal = (M.calor || []).map((l) => ({
    rot: l.janela,
    sub: `${l.regime} · desde ${fd(l.ref)}`,
    v: Object.fromEntries(M.vertices.map((vv, i) => [vv, l.bps[i]])),
  }));
  mapaCalor(s3, rowsCal, M.vertices || [], {fCab: (x) => x, fTit: (x) => x, taxa: true, legenda: LEG_TAXA});
  tabela(
    s3,
    ["Janela", "Regime", "O que aconteceu"],
    (M.calor || []).map((l) => [l.janela, l.regime, l.regime_txt]),
  );
  explica(
    s3,
    "bull = taxas caindo (preço dos títulos subindo); bear = taxas subindo. Steepening = curva mais inclinada (longos sobem mais ou caem menos que os curtos); flattening = menos inclinada. Abaixo de 5 bps de diferença entre as pontas, o movimento é tratado como paralelo.",
    "a forma do movimento ajuda a separar notícias de política monetária (que mexem mais nos curtos) de notícias de risco fiscal ou de prêmio (que mexem mais nos longos). É uma pista, não uma prova da causa.",
  );
}

// Inclinações e borboleta.
function rfInclinacoes({M, est}) {
  const s4 = secao(
    "Inclinações e borboleta da curva de DI",
    "Diferenças entre vértices, em bps, com o percentil e o z-score nos últimos 10 anos. No gráfico, um a cada cinco pregões. Borboleta 2-5-10 = 2 × 5 anos − 2 anos − 10 anos: positiva quando o meio da curva está acima da média das pontas.",
  );
  tabela(
    s4,
    ["Medida", "Hoje (bps)", "Variação no mês", "Percentil 10 anos", "Z-score"],
    (M.inclinacoes || []).map((x) => [x.nome, nPt(x.bps), fmtBps(x.var_mes), nPt(x.percentil, 0), f2(x.z)]),
  );
  const g4 = el("div", {class: "grafico"}),
    leg4 = el("div");
  const ops4 = (M.inclinacoes || []).map((x) => [x.nome, x.nome]);
  if (!est.incl) est.incl = ops4.length > 3 ? ops4[3][0] : (ops4[0] || [null])[0];
  const des4 = () => {
    const x = (M.inclinacoes || []).find((o) => o.nome === est.incl);
    if (!x) return vazio(g4, "Sem histórico.");
    const ser = [{nome: x.nome, cor: COR[0], pts: seriesHist(x.serie)}];
    leg4.replaceChildren();
    legenda(
      leg4,
      ser.map((o) => [o.nome, o]),
    );
    linhas(g4, {
      fx: d3.utcFormat("%Y"),
      fy: (v) => fBpsEixo(v),
      fTip: (v) => nPt(v) + " bps",
      zero: true,
      aria: "Histórico da inclinação",
      series: ser,
      tituloTip: (xv) => fData(new Date(xv)),
    });
  };
  if (ops4.length)
    selectEm(s4, "Histórico", ops4, est.incl, (v) => {
      est.incl = v;
      des4();
    });
  s4.append(leg4, g4);
  des4();
  explica(
    s4,
    "percentil 80 significa que a inclinação foi menor que a de hoje em 80% das observações dos últimos 10 anos. Z-score mede quantos desvios-padrão o valor está da média do período.",
    "inclinação alta costuma acompanhar prêmio de prazo elevado ou expectativa de alta de juros à frente; inclinação negativa costuma acompanhar expectativa de cortes. Os dois casos têm exceções, e o percentil depende do período escolhido.",
  );
}

// Nível e volatilidade por vértice.
function rfVolatilidade({}) {
  const s5 = secao(
    "Nível e volatilidade por vértice",
    "Taxa de hoje contra os últimos 10 anos e volatilidade das variações diárias, anualizada (desvio-padrão diário × √252), em bps.",
  );
  const volDe = new Map((RF.volatilidade || []).map((v) => [v.vertice, v]));
  tabela(
    s5,
    [
      "Vértice",
      "Taxa",
      "Percentil 10 anos",
      "Z-score",
      "Mínima 10 anos",
      "Máxima 10 anos",
      "Vol. 3 meses (bps)",
      "Vol. 12 meses (bps)",
      "Percentil da vol. 3 meses",
    ],
    (RF.niveis || []).map((n) => {
      const v = volDe.get(n.vertice) || {};
      return [
        n.vertice,
        f3(n.taxa),
        nPt(n.percentil, 0),
        f2(n.z),
        f2(n.min10),
        f2(n.max10),
        nPt(v.vol_3m, 0),
        nPt(v.vol_12m, 0),
        nPt(v.percentil_3m, 0),
      ];
    }),
  );
  explica(
    s5,
    "a volatilidade mostra quanto o vértice costuma oscilar. Um vértice com volatilidade de 200 bps por ano tem desvio-padrão diário perto de 13 bps.",
    "a volatilidade alta aumenta o risco de marcação a mercado e o tamanho dos ajustes diários em derivativos. Saltos isolados (dia de notícia forte) pesam muito na janela de 3 meses.",
  );
}

// Componentes principais: nível, inclinação e curvatura.
function rfComponentes({}) {
  const s6 = secao(
    "Componentes principais da curva: nível, inclinação e curvatura",
    `Análise de componentes principais (PCA) das variações diárias de 6 vértices, de ${fd(RF.pca.inicio)} a ${fd(RF.pca.fim)} (${fInt(RF.pca.obs)} dias). Cada linha mostra quanto cada vértice se move quando o componente anda uma unidade.`,
  );
  const P = RF.pca;
  const ser6 = P.componentes.map((c, i) => ({
    nome: `${c.nome} (${nPt(c.variancia_pct)}% da variância)`,
    cor: COR[i],
    pontos: true,
    pts: c.cargas.map((v, k) => ({x: k, y: v})),
  }));
  legenda(
    s6,
    ser6.map((o) => [o.nome, o]),
  );
  linhas(areaGrafico(s6), {
    tipoX: "linear",
    fx: (v) => P.vertices[Math.round(v)] || "",
    ticks: P.vertices.map((_, k) => k),
    fy: f2,
    fTip: f3,
    zero: "sempre",
    H: 280,
    aria: "Cargas dos componentes principais",
    series: ser6,
    tituloTip: (xv) => P.vertices[Math.round(xv)],
  });
  tabela(
    s6,
    ["Componente", "Variância explicada", `Movimento desde ${fd(P.mes_ref)}`],
    P.componentes.map((c) => [c.nome, nPt(c.variancia_pct) + "%", fmtBps(c.mes_bps) + " (unidades do componente)"]),
  );
  leitura(
    s6,
    `No último mês, os três componentes explicam ${nPt(P.mes_explicado_pct)}% do movimento dos 6 vértices. O componente de nível andou ${fmtBps(P.componentes[0].mes_bps)}, o de inclinação ${fmtBps(P.componentes[1].mes_bps)} e o de curvatura ${fmtBps(P.componentes[2].mes_bps)}.`,
  );
  explica(
    s6,
    "o primeiro componente move todos os vértices na mesma direção (nível); o segundo move curtos e longos em direções opostas (inclinação); o terceiro move o meio contra as pontas (curvatura). Os sinais são normalizados para que o nível seja positivo e a inclinação suba nos longos.",
    "a decomposição mostra que quase todo risco da curva vem de poucos fatores, o que ajuda a montar e proteger carteiras de renda fixa. O peso de cada fator muda conforme a janela.",
  );
}
