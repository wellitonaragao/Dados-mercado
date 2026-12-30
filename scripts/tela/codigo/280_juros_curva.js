// ============================================================ visão Curva e ferramentas de renda fixa (scripts/contas/renda_fixa.py)
const RF = D.rf || {};
const f1rf = L.format(".1f");
const pct = (v, k = 2) => (v == null ? "–" : L.format(`.${k}f`)(v) + "%");
const nPt = (v, k = 1) => (v == null ? "–" : L.format(`.${k}f`)(v));
// Fator acumulado de uma curva spot (% a.a., base 252) em du dias úteis, interpolação flat-forward (log do fator linear entre os pontos).
function lfCurva(dus, taxas) {
  const lf = dus.map((du, i) => (du / 252) * Math.log(1 + taxas[i] / 100));
  return (du) => {
    if (du <= 0) return 0;
    if (du <= dus[0]) return (du / 252) * Math.log(1 + taxas[0] / 100);
    const n = dus.length - 1;
    if (du >= dus[n]) return (du / 252) * Math.log(1 + taxas[n] / 100);
    const i = d3.bisectRight(dus, du) - 1,
      w = (du - dus[i]) / (dus[i + 1] - dus[i]);
    return lf[i] + w * (lf[i + 1] - lf[i]);
  };
}
const spotDe = (lf) => (du) => (Math.exp((lf(du) * 252) / du) - 1) * 100;
// Título com cupons semestrais (LTN: sem cupom). Prazo em anos inteiros ou meios anos; taxa em % a.a. base 252.
function precoTitulo(tipo, anos, taxa) {
  const y = taxa / 100,
    cup = tipo === "ntnf" ? (Math.sqrt(1.1) - 1) * 100 : tipo === "ntnb" ? (Math.sqrt(1.06) - 1) * 100 : 0;
  const fluxos = [];
  if (cup > 0) {
    for (let t = anos; t > 1e-9; t -= 0.5) fluxos.unshift([t, cup]);
    fluxos[fluxos.length - 1][1] += 100;
  } else fluxos.push([anos, 100]);
  let P = 0,
    Dm = 0,
    Cx = 0;
  fluxos.forEach(([t, c]) => {
    const pv = c / (1 + y) ** t;
    P += pv;
    Dm += t * pv;
    Cx += t * (t + 1) * pv;
  });
  const mac = Dm / P,
    mod = mac / (1 + y),
    conv = Cx / (P * (1 + y) ** 2);
  return {preco: P, mac, mod, conv, dv01: mod * P * 1e-4 * 10, fluxos}; // DV01 em R$ por R$ 1.000 de valor de face
}
function campoNum(rot, id, mi, ma, pa, val, aoMudar) {
  const r = el("input", {type: "range", id, min: String(mi), max: String(ma), step: String(pa)});
  const nu = el("input", {
    type: "number",
    min: String(mi),
    max: String(ma),
    step: String(pa),
    inputmode: "decimal",
    "aria-label": rot + ", valor exato",
  });
  r.value = String(val);
  nu.value = String(val);
  r.oninput = () => {
    nu.value = r.value;
    aoMudar(+r.value);
  };
  nu.oninput = () => {
    const v = parseFloat(String(nu.value).replace(",", "."));
    if (!isNaN(v)) {
      r.value = String(v);
      aoMudar(v);
    }
  };
  return el("div", {class: "campo-sim"}, el("label", {for: id, text: rot}), el("div", {class: "cs-ctl"}, r, nu));
}
function seriesHist(pares) {
  return (pares || []).map(([dd, v]) => ({x: pData(dd), y: v}));
}

function visaoCurvaRF() {
  if (!RF.curva) {
    const s = secao(
      "Curva e ferramentas de renda fixa",
      "Os cálculos desta aba não foram gerados nesta atualização. As demais abas de juros seguem normais.",
    );
    vazio(areaGrafico(s), "Sem dados nesta atualização.");
    return;
  }
  const C = RF.curva,
    M = RF.movimentos || {},
    S = RF.selic || {},
    R = RF.real || {};
  const est = (ESTADO.rf ||= {
    comp: "Pregão anterior",
    modelo: "nss",
    premio: 0,
    suav: "sim",
    hist: "real",
    bond: "ltn",
    anos: 5,
    taxa: null,
    horiz: 12,
    choque: "paralelo",
    tam: 100,
    prazo: 5,
  });
  const v1 = (C.vertices || []).find((v) => v.du === 252),
    v10 = (C.vertices || []).find((v) => v.du === 2520),
    rb5 = (R.vertices || []).find((v) => v.anos === 5);
  cartoes(
    [
      v1 ? {rot: "DI 1 ano (spot)", val: pct(v1.spot, 2), var: "taxa de ajuste, zero-cupom"} : null,
      v10 ? {rot: "DI 10 anos (spot)", val: pct(v10.spot, 2), var: "taxa de ajuste, zero-cupom"} : null,
      (M.inclinacoes || [])[3]
        ? {
            rot: "Inclinação 1–10 anos",
            val: nPt(M.inclinacoes[3].bps) + " bps",
            var: `percentil ${nPt(M.inclinacoes[3].percentil, 0)} em 10 anos`,
          }
        : null,
      rb5
        ? {
            rot: "Juro real 5 anos",
            val: pct(rb5.real, 2),
            var: `percentil ${nPt(rb5.percentil, 0)} desde ${(R.historico.real5[0] || [""])[0].slice(0, 4)}`,
          }
        : null,
      rb5 && rb5.implicita != null
        ? {rot: "Inflação implícita 5 anos", val: pct(rb5.implicita, 2), var: rb5.focus != null ? `Focus: ${pct(rb5.focus, 2)}` : ""}
        : null,
    ].filter(Boolean),
  );

  // ---------------------------------------------------------- 1. curva nominal
  const s1 = secao(
    `Curva prefixada (DI1): ajuste, último negócio e modelos – ${fd(C.data)}`,
    "Taxa de cada contrato de DI futuro (% a.a., base 252) contra o prazo em anos. A taxa de ajuste é a oficial da B3, usada na liquidação diária; o último negócio é o preço da última operação do dia. As linhas são os modelos de Nelson-Siegel (NS) e Nelson-Siegel-Svensson (NSS) ajustados às taxas de ajuste.",
  );
  const anosDu = (du) => du / 252;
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

  // ---------------------------------------------------------- 4. Selic implícita
  if (S.reunioes && S.reunioes.length) {
    const s7 = secao(
      `Selic implícita na curva de DI por reunião do Copom – ${fd(S.data)}`,
      `Trajetória da Selic que reproduz as taxas de ajuste dos contratos de DI até ${S.reunioes[S.reunioes.length - 1].reuniao}, usando o calendário oficial do Copom e a regra de que a nova taxa vale a partir do dia útil seguinte à decisão. CDI de hoje: ${pct(S.cdi, 2)}; Selic: ${pct(S.selic, 2)}; diferença Selic − CDI usada: ${f2(S.spread)} ponto.`,
    );
    s7.appendChild(
      el(
        "div",
        {class: "leitura"},
        el("b", {text: "Não é previsão: "}),
        "a curva mistura a expectativa de juros com prêmio de risco e efeitos de liquidez. O resultado não é a probabilidade de cada decisão do Copom, e sim a trajetória que, sem prêmio, justificaria as taxas de hoje. Use o controle de prêmio para ver como a leitura muda.",
      ),
    );
    const box = el("div", {class: "sim-campos"});
    box.append(
      campoNum("Prêmio de risco a descontar (bps por ano de prazo)", "rf-premio", 0, 60, 1, est.premio, (v) => {
        est.premio = v;
        des7();
      }),
    );
    s7.appendChild(box);
    selectEm(
      s7,
      "Trajetória",
      [
        ["sim", "Suavizada (padrão)"],
        ["nao", "Sem suavização"],
      ],
      est.suav,
      (v) => {
        est.suav = v;
        des7();
      },
    );
    const leg7 = el("div"),
      g7 = el("div", {class: "grafico"}),
      tab7 = el("div"),
      lei7 = el("div");
    s7.append(lei7, leg7, g7, tab7);
    const des7 = () => {
      const k = est.suav === "sim" ? "selic" : "selic_sem_suav";
      const aj = (r) => r[k] - (est.premio / 100) * r.anos;
      const hoje = {x: pData(S.data), y: S.selic};
      const ser = [
        {
          nome: est.premio ? `Implícita menos prêmio de ${est.premio} bps/ano` : "Implícita na curva",
          cor: COR[0],
          largura: 2.5,
          pontos: true,
          pts: [hoje, ...S.reunioes.map((r) => ({x: pData(r.vigencia), y: aj(r)}))],
        },
        {
          nome: `Focus (mediana de ${fd(S.focus_data)})`,
          cor: COR[1],
          soPontos: true,
          pts: S.reunioes.filter((r) => r.focus != null).map((r) => ({x: pData(r.vigencia), y: r.focus})),
        },
        {nome: "Selic atual", cor: CINZA, tracejada: true, pts: [hoje, {x: pData(S.reunioes[S.reunioes.length - 1].vigencia), y: S.selic}]},
      ];
      if (est.premio)
        ser.splice(1, 0, {
          nome: "Implícita sem desconto",
          cor: COR[0],
          pontilhada: true,
          pts: [hoje, ...S.reunioes.map((r) => ({x: pData(r.vigencia), y: r[k]}))],
        });
      leg7.replaceChildren();
      legenda(
        leg7,
        ser.map((o) => [o.nome, o]),
      );
      linhas(g7, {
        fx: fMesAnoT,
        fy: f2,
        fTip: (v) => f2(v) + "%",
        aria: "Selic implícita por reunião",
        series: ser,
        marcos: false,
        variacao: false,
        tituloTip: (xv) => {
          const r = S.reunioes.find((o) => +pData(o.vigencia) === xv);
          return r ? `${r.reuniao} – decisão em ${fd(r.data)}` : fData(new Date(xv));
        },
      });
      const ult = S.reunioes[S.reunioes.length - 1];
      lei7.replaceChildren(
        el(
          "div",
          {class: "leitura"},
          el("b", {text: "Leitura da data: "}),
          `a curva embute Selic de ${pct(aj(ult), 2)} depois de ${ult.reuniao}${ult.focus != null ? `, contra ${pct(ult.focus, 2)} na mediana do Focus` : ""}. ${est.premio ? `Descontando ${est.premio} bps de prêmio por ano de prazo, a diferença para o Focus muda para ${ult.focus != null ? fBps((aj(ult) - ult.focus) * 100) + " bps" : "–"}.` : "Diferenças persistentes entre curva e Focus costumam refletir prêmio de risco, e não só opinião diferente sobre o Copom."}`,
        ),
      );
      tab7.replaceChildren();
      tabela(
        tab7,
        ["Reunião", "Decisão", "Vigência", "Selic implícita", "Mudança (bps)", "Sem suavização", "Focus", "Curva − Focus (bps)"],
        S.reunioes.map((r, i) => {
          const a = aj(r),
            ant = i ? aj(S.reunioes[i - 1]) : S.selic;
          return [
            r.reuniao,
            fd(r.data),
            fd(r.vigencia),
            f2(a),
            fmtBps((a - ant) * 100),
            f2(r.selic_sem_suav - (est.premio / 100) * r.anos),
            r.focus != null ? f2(r.focus) : "–",
            r.focus != null ? fmtBps((a - r.focus) * 100) : "–",
          ];
        }),
      );
    };
    des7();
    s7.appendChild(
      el("p", {
        class: "nota",
        text: `Método: a curva de CDI é constante entre as vigências das reuniões; os níveis saem de mínimos quadrados sobre o fator de juros dos ${S.contratos.length} contratos que vencem até dois meses depois da última reunião, com peso maior para os mais negociados (raiz dos contratos em aberto). A versão suavizada penaliza mudanças bruscas entre reuniões vizinhas (λ = ${S.suavizacao}); erro máximo de ${nPt(S.erro_max_bps)} bps contra as taxas de ajuste (${nPt(S.erro_max_bps_sem_suav)} bps sem suavização). Calendário: ${S.calendario_fonte}.`,
      }),
    );
    explica(
      s7,
      "cada ponto é a Selic que valeria depois da reunião. Mudança positiva indica que a curva precifica alta; negativa, corte. Mudanças de poucos bps estão dentro do ruído do método e não devem ser lidas como uma decisão parcial.",
      "comparar a curva com o Focus e com o seu próprio cenário mostra o que já está nos preços. Se o seu cenário de Selic for diferente do que a curva embute, ele vira uma ideia de posição em juros, com os riscos de qualquer posição.",
    );

    // a tabela "Fim de ano: Selic implícita na curva e no Focus" saiu em 15/12/2026 (pedido); a comparação curva × Focus segue no gráfico da Selic

    const rv = S.revisoes || {};
    if (rv.linhas && rv.linhas.length) {
      const s9 = secao(
        `Revisões da Selic implícita: ${rv.alvo}`,
        `Selic implícita após a reunião ${rv.alvo} (decisão em ${fd(rv.alvo_data)}) calculada a cada semana com o mesmo método e calendário, ao lado da mediana do Focus para a mesma reunião, quando disponível.`,
      );
      const ser9 = [
        {nome: "Implícita na curva", cor: COR[0], pts: rv.linhas.map((r) => ({x: pData(r.data), y: r.alvo}))},
        {
          nome: "Focus para a mesma reunião",
          cor: COR[1],
          pts: rv.linhas.filter((r) => r.focus_alvo != null).map((r) => ({x: pData(r.data), y: r.focus_alvo})),
        },
      ];
      legenda(
        s9,
        ser9.map((o) => [o.nome, o]),
      );
      linhas(areaGrafico(s9), {
        fx: fMesAnoT,
        fy: f2,
        fTip: (v) => f2(v) + "%",
        aria: "Revisões da Selic implícita",
        series: ser9,
        tituloTip: (xv) => fData(new Date(xv)),
        extraTip: (xv) => {
          const r = rv.linhas.find((o) => +pData(o.data) === xv);
          return r ? [[`Próxima reunião (${r.prox_reuniao})`, fmtBps(r.prox_var_bps) + " bps"]] : [];
        },
      });
      explica(
        s9,
        "a linha mostra como a expectativa embutida na curva para a mesma reunião mudou ao longo das semanas. Saltos coincidem com dados de inflação, comunicação do Copom ou notícias fiscais.",
        "o histórico de revisões mostra a velocidade com que o mercado muda de ideia e ajuda a separar ruído de mudança de cenário.",
      );
    }
  }

  // ---------------------------------------------------------- 5. curva real
  if (R.titulos && R.titulos.length) {
    const s10 = secao(
      `Curva real (NTN-B): títulos e valor relativo – ${fd(R.data)}`,
      "Taxas indicativas da ANBIMA para cada NTN-B (pontos) e curva real zero-cupom ajustada pelo modelo de Svensson aos preços de todos os títulos ao mesmo tempo (linha). Resíduo = taxa do título − taxa que o modelo dá para o mesmo fluxo." +
        NOTA_CURTO,
    );
    const ser10 = [
      {nome: "NTN-B (taxa indicativa)", cor: COR[0], soPontos: true, pts: R.titulos.map((b) => ({x: anosDu(b.du), y: b.taxa}))},
      {
        nome: `Curva real zero-cupom (erro médio ${nPt(R.parametros.rmse_bps)} bps)`,
        cor: COR[2],
        pts: R.grade.du.map((du, i) => ({x: anosDu(du), y: R.grade.real[i]})),
      },
    ].map((o) => ({...o, pts: semCurto(o.pts)}));
    legenda(
      s10,
      ser10.map((o) => [o.nome, o]),
    );
    linhas(areaGrafico(s10), {
      tipoX: "linear",
      fx: fAnos,
      fy: f2,
      fTip: (v) => f3(v) + "%",
      aria: "Curva real das NTN-B",
      series: ser10,
      tituloTip: (xv) => `${fAnos(xv)} anos`,
    });
    tabela(
      s10,
      [
        "Vencimento",
        "D.u.",
        "Taxa",
        "Modelo",
        "Resíduo (bps)",
        "Resíduo médio 1 ano",
        "Percentil do resíduo",
        "Duration (anos)",
        "Duration mod.",
        "Convexidade",
        "PU (R$)",
      ],
      R.titulos.map((b) => [
        rotNTNB(b.vencimento),
        fInt(b.du),
        f4(b.taxa),
        f4(b.modelo),
        fmtBps(b.resid_bps),
        fmtBps(b.resid_media_bps),
        nPt(b.resid_percentil, 0),
        f2(b.duration),
        f2(b.duration_mod),
        f2(b.convexidade),
        L.format(",.2f")(b.pu),
      ]),
    );
    const caros = R.titulos.filter((b) => b.resid_percentil != null && b.resid_percentil <= 10).map((b) => rotNTNB(b.vencimento)),
      baratos = R.titulos.filter((b) => b.resid_percentil != null && b.resid_percentil >= 90).map((b) => rotNTNB(b.vencimento));
    leitura(
      s10,
      `Monitor de valor relativo: ${baratos.length ? `${baratos.join(", ")} ${baratos.length > 1 ? "estão" : "está"} com taxa acima do modelo mais do que em 90% do último ano (relativamente baratas)` : "nenhuma NTN-B está com resíduo acima do percentil 90"}; ${caros.length ? `${caros.join(", ")} ${caros.length > 1 ? "estão" : "está"} abaixo do modelo mais do que em 90% do último ano (relativamente caras)` : "nenhuma abaixo do percentil 10"}. Resíduos de poucos bps estão dentro do erro do modelo e da diferença entre taxas indicativas e negócios.`,
    );
    explica(
      s10,
      "resíduo positivo: o título paga mais que a curva sugere para o seu prazo (relativamente barato). O percentil compara o resíduo de hoje com o do próprio título no último ano.",
      "o valor relativo ajuda a escolher entre NTN-B de prazos parecidos. Diferenças podem ter motivo (liquidez, demanda por vencimentos específicos, leilões do Tesouro) e não são garantia de convergência.",
    );
    s10.appendChild(
      el("p", {
        class: "nota",
        text: "Títulos com menos de 63 dias úteis ficam fora do ajuste. A taxa das NTN-B curtas é muito sensível à inflação já conhecida dos próximos meses (a ANBIMA projeta o IPCA do mês para corrigir o valor nominal), por isso o vértice real de 1 ano oscila mais e deve ser lido com cautela.",
      }),
    );

    const s11 = secao(
      "Vértices reais, taxas a termo reais e histórico",
      "Juro real zero-cupom em prazos fixos, com o percentil desde o início do histórico de cada vértice, e taxas a termo reais entre vértices.",
    );
    tabela(
      s11,
      ["Prazo", "Juro real", "Percentil", "Início do histórico"],
      R.vertices.map((v) => [`${v.anos} ${v.anos > 1 ? "anos" : "ano"}`, f3(v.real), nPt(v.percentil, 0), v.inicio ? fd(v.inicio) : "–"]),
    );
    tabela(
      s11,
      ["Termo real", "Taxa (% a.a. acima do IPCA)"],
      (R.termos || []).map((t) => [`${t.de} → ${t.ate} anos`, f3(t.taxa)]),
    );
    const g11 = el("div", {class: "grafico"}),
      leg11 = el("div");
    const des11 = () => {
      const H = R.historico || {},
        pre = est.hist === "real" ? "real" : "be";
      const ser = [2, 5, 10].map((n, i) => ({nome: `${n} anos`, cor: COR[i], pts: seriesHist(H[`${pre}${n}`])}));
      leg11.replaceChildren();
      legenda(
        leg11,
        ser.map((o) => [o.nome, o]),
      );
      linhas(g11, {
        fx: d3.utcFormat("%Y"),
        fy: f2,
        fTip: (v) => f2(v) + "%",
        aria: "Histórico da curva real",
        series: ser,
        tituloTip: (xv) => fData(new Date(xv)),
      });
    };
    selectEm(
      s11,
      "Histórico",
      [
        ["real", "Juro real"],
        ["be", "Inflação implícita"],
      ],
      est.hist,
      (v) => {
        est.hist = v;
        des11();
      },
    );
    s11.append(leg11, g11);
    des11();
    s11.appendChild(
      el("p", {
        class: "nota",
        text: "O histórico anterior a 26/11/2026 foi importado de planilha e só traz parte das NTN-B (as mais longas, nos anos antigos). Cada vértice só é calculado quando há títulos que o cercam, sem extrapolar; por isso o de 2 anos começa mais tarde que o de 10. Semanal antes do último ano, diário depois.",
      }),
    );
    explica(
      s11,
      "juro real é o retorno acima da inflação. Percentil alto significa juro real alto para os padrões do histórico disponível.",
      "o juro real longo é a base de comparação para o custo de capital de empresas e para o desconto de ativos de longo prazo.",
    );

    // ---------------------------------------------------------- 6. inflação implícita
    const s12 = secao(
      "Inflação implícita: curva, Focus e prêmio",
      "Inflação implícita = (1 + taxa prefixada) ÷ (1 + juro real) − 1, com as duas curvas na mesma base: DI zero-cupom e NTN-B zero-cupom no mesmo prazo. O Focus vem da mediana do IPCA em 12 meses (1º ano) e das medianas anuais, combinadas pro rata.",
    );
    const ser12 = [
      {
        nome: "Implícita na curva",
        cor: COR[0],
        pts: R.grade.du
          .map((du, i) => ({
            x: anosDu(du),
            y: R.grade.nominal[i] != null ? ((1 + R.grade.nominal[i] / 100) / (1 + R.grade.real[i] / 100) - 1) * 100 : null,
          }))
          .filter((p) => p.y != null && p.x <= 10.5),
      },
      {
        nome: "Focus no mesmo prazo",
        cor: COR[1],
        soPontos: true,
        pts: R.vertices.filter((v) => v.focus != null).map((v) => ({x: v.anos, y: v.focus})),
      },
    ];
    legenda(
      s12,
      ser12.map((o) => [o.nome, o]),
    );
    linhas(areaGrafico(s12), {
      tipoX: "linear",
      fx: fAnos,
      fy: f2,
      fTip: (v) => f2(v) + "%",
      aria: "Inflação implícita e Focus",
      series: ser12,
      tituloTip: (xv) => `${fAnos(xv)} anos`,
    });
    tabela(
      s12,
      ["Prazo", "Prefixado (DI)", "Real (NTN-B)", "Implícita", "Percentil", "Focus", "Implícita − Focus (p.p.)"],
      R.vertices
        .filter((v) => v.implicita != null)
        .map((v) => [
          `${v.anos} ${v.anos > 1 ? "anos" : "ano"}`,
          f3(v.nominal),
          f3(v.real),
          f3(v.implicita),
          nPt(v.percentil_impl, 0),
          v.focus != null ? f3(v.focus) : "–",
          v.diferenca != null ? f2(v.diferenca) : "–",
        ]),
    );
    if (R.anbima && R.anbima.length)
      tabela(
        s12,
        ["Conferência com a ETTJ da ANBIMA", "Real ANBIMA", "Real aqui", "Implícita ANBIMA", "Implícita aqui"],
        R.anbima.map((a) => {
          const v = R.vertices.find((o) => o.anos === a.anos) || {};
          return [
            `${a.anos} anos`,
            a.real != null ? f3(a.real) : "–",
            f3(v.real),
            a.implicita != null ? f3(a.implicita) : "–",
            v.implicita != null ? f3(v.implicita) : "–",
          ];
        }),
      );
    s12.appendChild(
      el(
        "div",
        {class: "leitura"},
        el("b", {text: "O que a diferença contém: "}),
        "implícita acima do Focus não quer dizer que o mercado espera mais inflação do que os economistas. A diferença junta prêmio de risco de inflação, diferença de liquidez entre DI e NTN-B, efeitos de convexidade e de método. Separar essas partes exige um modelo próprio, que esta página não estima.",
      ),
    );
    s12.appendChild(
      el("p", {
        class: "nota",
        text: `Focus de ${R.focus && R.focus.doze_meses != null ? "IPCA 12 meses e medianas anuais" : "–"} até ${R.focus ? R.focus.ultimo_ano : "–"}; prazos além do último ano do Focus repetem a mediana desse ano. A ANBIMA usa outra interpolação e outros títulos na curva nominal (LTN e NTN-F, em vez do DI), por isso os números diferem: a implícita costuma ficar de 10 a 30 bps distante da dela.`,
      }),
    );
    explica(
      s12,
      "a implícita é a inflação que iguala o retorno de um prefixado e de um título IPCA+ do mesmo prazo. Se a inflação realizada vier acima dela, o IPCA+ rende mais; abaixo, o prefixado rende mais.",
      "é a medida de mercado das expectativas de inflação, com prêmio embutido. Junto com o Focus, ajuda a avaliar a credibilidade da meta e a escolher entre prefixados e títulos atrelados à inflação.",
    );

    const I = R.internacional || {};
    if (I.linhas && I.linhas.length) {
      const s13 = secao(
        "Juro real no Brasil e nos EUA (10 anos)",
        `Juro real zero-cupom de 10 anos das NTN-B contra o rendimento do TIPS de 10 anos. ${I.fonte}.`,
      );
      const ser13 = [
        {nome: "Brasil (NTN-B, zero-cupom)", cor: COR[0], pts: I.linhas.map((r) => ({x: pData(r[0]), y: r[1]}))},
        {nome: "EUA (TIPS)", cor: COR[1], pts: I.linhas.filter((r) => r[2] != null).map((r) => ({x: pData(r[0]), y: r[2]}))},
      ];
      legenda(
        s13,
        ser13.map((o) => [o.nome, o]),
      );
      linhas(areaGrafico(s13), {
        fx: d3.utcFormat("%Y"),
        fy: f2,
        fTip: (v) => f2(v) + "%",
        zero: true,
        aria: "Juro real Brasil e EUA",
        series: ser13,
        tituloTip: (xv) => fData(new Date(xv)),
        extraTip: (xv) => {
          const r = I.linhas.find((o) => +pData(o[0]) === xv);
          return r && r[3] != null ? [["Diferença", nPt(r[3], 0) + " bps"]] : [];
        },
      });
      explica(
        s13,
        "a diferença é o juro real extra que o Brasil paga sobre os EUA no mesmo prazo. Os dois números não são perfeitamente comparáveis: o TIPS é uma taxa de título com cupom e usa outro índice de inflação (CPI).",
        "a diferença reflete risco-país, risco cambial e prêmio fiscal. Ela costuma subir em momentos de estresse e cair quando o apetite por emergentes aumenta.",
      );
    }
  }

  // ---------------------------------------------------------- 7. ferramentas
  const lfDI = lfCurva(C.grade.du, C.grade.spot),
    spotDI = spotDe(lfDI);
  const sCalc = secao(
    "Calculadora de títulos públicos",
    "Preço, duration, convexidade e DV01 de um título com prazo e taxa que você escolhe. Prazo em anos de 252 dias úteis e cupons semestrais exatos; o Tesouro usa o calendário real de pagamentos e regras de truncamento, então o preço oficial difere um pouco.",
  );
  if (est.taxa == null) est.taxa = +spotDI(est.anos * 252).toFixed(2);
  selectEm(
    sCalc,
    "Título",
    [
      ["ltn", "LTN (prefixado sem cupom)"],
      ["ntnf", "NTN-F (prefixado, cupom 10% a.a.)"],
      ["ntnb", "NTN-B (IPCA+, cupom 6% a.a.)"],
    ],
    est.bond,
    (v) => {
      est.bond = v;
      const rv = v === "ntnb" ? [...(R.vertices || [])].sort((a, b) => Math.abs(a.anos - est.anos) - Math.abs(b.anos - est.anos))[0] : null;
      est.taxa = rv ? +rv.real.toFixed(2) : +spotDI(est.anos * 252).toFixed(2);
      montaCalc();
    },
  );
  const boxCalc = el("div");
  sCalc.appendChild(boxCalc);
  const montaCalc = () => {
    boxCalc.replaceChildren();
    const campos = el("div", {class: "sim-campos"}),
      saida = el("div"),
      g = el("div", {class: "grafico"}),
      leg = el("div"),
      anim = el("div", {class: "anim-ctl"});
    campos.append(
      campoNum("Prazo (anos)", "rf-anos", 0.5, 30, 0.5, est.anos, (v) => {
        est.anos = v;
        des();
      }),
      campoNum("Taxa (% a.a.)", "rf-taxa", 0, 25, 0.01, est.taxa, (v) => {
        est.taxa = v;
        des();
      }),
    );
    let choque = 0,
      timer = null;
    const btn = el("button", {type: "button", class: "play", text: "Reproduzir"}),
      rg = el("input", {type: "range", min: "-300", max: "300", step: "10", value: "0", "aria-label": "Mudança na taxa (bps)"}),
      out = el("output", {text: "+0 bps"});
    rg.oninput = () => {
      choque = +rg.value;
      des();
    };
    btn.onclick = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
        btn.textContent = "Reproduzir";
        return;
      }
      btn.textContent = "Pausar";
      let dir = 1;
      timer = setInterval(() => {
        choque += 20 * dir;
        if (choque >= 300 || choque <= -300) dir = -dir;
        rg.value = String(choque);
        des();
        if (!g.isConnected) {
          clearInterval(timer);
          timer = null;
        }
      }, 180);
    };
    anim.append(btn, el("span", {text: "Mudança na taxa:"}), rg, out);
    boxCalc.append(campos, saida, anim, leg, g);
    const des = () => {
      const b = precoTitulo(est.bond, est.anos, est.taxa),
        y2 = est.taxa + choque / 100,
        b2 = precoTitulo(est.bond, est.anos, y2);
      const unid = est.bond === "ntnb" ? "% do valor nominal atualizado (VNA)" : "% do valor de face";
      out.textContent = fBps(choque) + " bps";
      const dExato = (b2.preco / b.preco - 1) * 100,
        dDur = (-b.mod * choque) / 100,
        dConv = dDur + 0.5 * b.conv * (choque / 1e4) ** 2 * 100;
      saida.replaceChildren(
        el(
          "div",
          {class: "leitura"},
          el("b", {text: "Resultado: "}),
          `preço de ${f4(b.preco)} ${unid}. Duration de Macaulay ${f2(b.mac)} anos, duration modificada ${f2(b.mod)}, convexidade ${f2(b.conv)}. DV01: R$ ${f2(b.dv01)} por R$ 1.000 de face, para 1 bp de alta na taxa.` +
            (choque
              ? ` Com a taxa ${choque > 0 ? "subindo" : "caindo"} ${fInt(Math.abs(choque))} bps, o preço muda ${f2(dExato)}% (exato); a duration sozinha estima ${f2(dDur)}% e duration mais convexidade, ${f2(dConv)}%.`
              : " Mova a barra ou aperte Reproduzir para ver o preço reagir à taxa."),
        ),
      );
      const xs = d3.range(Math.max(0.5, est.taxa - 5), est.taxa + 5.01, 0.1);
      const ser = [
        {nome: "Preço exato", cor: COR[0], largura: 2.5, pts: xs.map((x) => ({x, y: precoTitulo(est.bond, est.anos, x).preco}))},
        {
          nome: "Aproximação pela duration (reta)",
          cor: CINZA,
          tracejada: true,
          pts: xs.map((x) => ({x, y: b.preco * (1 - (b.mod * (x - est.taxa)) / 100)})),
        },
        {
          nome: "Duration + convexidade",
          cor: COR[2],
          pontilhada: true,
          pts: xs.map((x) => ({x, y: b.preco * (1 - (b.mod * (x - est.taxa)) / 100 + 0.5 * b.conv * ((x - est.taxa) / 100) ** 2)})),
        },
        {nome: "Taxa escolhida", cor: COR[1], soPontos: true, pts: [{x: y2, y: b2.preco}]},
      ];
      leg.replaceChildren();
      legenda(
        leg,
        ser.map((o) => [o.nome, o]),
      );
      linhas(g, {
        tipoX: "linear",
        fx: (v) => f1rf(v) + "%",
        fy: f2,
        fTip: f3,
        H: 300,
        aria: "Preço contra taxa",
        series: ser,
        tituloTip: (xv) => `Taxa ${f2(xv)}%`,
      });
    };
    des();
  };
  montaCalc();
  explica(
    sCalc,
    "a linha azul mostra que o preço cai quando a taxa sobe, e cai mais devagar quanto mais alta a taxa (a curva é convexa). A reta da duration acerta movimentos pequenos; em movimentos grandes ela erra, e a convexidade corrige a maior parte do erro.",
    "duration e DV01 medem o risco de marcação a mercado: quanto se ganha ou perde para cada movimento da taxa. São as medidas usadas para comparar títulos de prazos diferentes e para dimensionar proteções.",
  );

  const sCar = secao(
    "Carry e roll-down na curva de DI",
    `Retorno de um título prefixado zero-cupom de cada prazo se a curva de ${fd(C.data)} ficar parada, contra o CDI que a própria curva embute para o mesmo período.`,
  );
  selectEm(
    sCar,
    "Horizonte",
    (RF.ferramentas.horizontes_meses || [3, 6, 12]).map((m) => [String(m), `${m} meses`]),
    String(est.horiz),
    (v) => {
      est.horiz = +v;
      desCar();
    },
  );
  const tabCar = el("div");
  sCar.appendChild(tabCar);
  const desCar = () => {
    const h = est.horiz * 21,
      fund = (Math.exp(lfDI(h)) - 1) * 100;
    tabCar.replaceChildren();
    const linhasCar = [504, 756, 1260, 1764, 2520]
      .filter((T) => T - h >= 21 && T <= C.grade.du[C.grade.du.length - 1])
      .map((T) => {
        const rT = spotDI(T),
          rTh = spotDI(T - h);
        const ret = (Math.exp(lfDI(T) - lfDI(T - h)) - 1) * 100,
          carry = ((1 + rT / 100) ** (h / 252) - 1) * 100 - fund,
          roll = ret - fund - carry;
        const dmod1 = (T - h) / 252 / (1 + rTh / 100),
          be = ((ret - fund) / 100 / dmod1) * 1e4;
        return [
          `${fAnos(T / 252)} anos`,
          f3(rT),
          f3(rTh),
          f2(ret) + "%",
          f2(fund) + "%",
          fmtBps(carry * 100),
          fmtBps(roll * 100),
          fmtBps((ret - fund) * 100),
          fInt(Math.round(be)),
        ];
      });
    tabela(
      tabCar,
      [
        "Prazo hoje",
        "Taxa hoje",
        `Taxa do prazo ${est.horiz} meses menor`,
        "Retorno no horizonte",
        "CDI do período (curva)",
        "Carry (bps)",
        "Roll-down (bps)",
        "Excesso sobre o CDI (bps)",
        "Alta que zera o excesso (bps)",
      ],
      linhasCar,
    );
  };
  desCar();
  sCar.appendChild(
    el("p", {
      class: "nota",
      text: "Carry = taxa do título no período − CDI do período. Roll-down = ganho de preço por o título passar a ser descontado por uma taxa de prazo menor. Alta que zera o excesso = quanto a taxa do título no fim do horizonte pode subir antes de o excesso virar zero (excesso ÷ duration modificada no fim). Sem custos, impostos ou margem.",
    }),
  );
  explica(
    sCar,
    "com curva crescente, o roll-down é positivo: o título 'escorrega' para uma taxa menor. Com curva invertida, ele é negativo. A última coluna é a margem de segurança.",
    "carry e roll-down são o retorno esperado de uma posição se nada mudar; o risco é a curva se mover contra a posição mais do que essa margem.",
  );

  const sCho = secao(
    "Choques na curva: paralelo, inclinação e borboleta",
    "Aplique um choque à curva de DI e veja o efeito no preço de títulos zero-cupom em cada prazo. Inclinação gira em torno de 2 anos (curtos para um lado, longos para o outro); borboleta mexe o meio da curva (5 anos) e deixa as pontas de 2 e 10 anos paradas.",
  );
  selectEm(
    sCho,
    "Choque",
    [
      ["paralelo", "Paralelo"],
      ["inclinacao", "Inclinação"],
      ["borboleta", "Borboleta"],
    ],
    est.choque,
    (v) => {
      est.choque = v;
      desCho();
    },
  );
  selectEm(
    sCho,
    "Tamanho",
    (RF.ferramentas.choques_bps || [-100, 100]).map((b) => [String(b), fBps(b).replace(",0", "") + " bps"]),
    String(est.tam),
    (v) => {
      est.tam = +v;
      desCho();
    },
  );
  const legCho = el("div"),
    gCho = el("div", {class: "grafico"}),
    tabCho = el("div");
  sCho.append(legCho, gCho, tabCho);
  const delta = (t, k) =>
    est.choque === "paralelo"
      ? k
      : est.choque === "inclinacao"
        ? (k * (t - 2)) / 8
        : t <= 5
          ? k * Math.max(0, (t - 2) / 3)
          : k * Math.max(0, (10 - t) / 5);
  const desCho = () => {
    const k = est.tam / 100,
      du = C.grade.du,
      sp = C.grade.spot;
    const ser = [
      {nome: "Curva atual", cor: COR[0], pts: du.map((x, i) => ({x: x / 252, y: sp[i]}))},
      {nome: "Depois do choque", cor: COR[1], tracejada: true, pts: du.map((x, i) => ({x: x / 252, y: sp[i] + delta(x / 252, k)}))},
    ];
    legCho.replaceChildren();
    legenda(
      legCho,
      ser.map((o) => [o.nome, o]),
    );
    linhas(gCho, {
      tipoX: "linear",
      fx: fAnos,
      fy: f2,
      fTip: (v) => f3(v) + "%",
      H: 280,
      aria: "Curva antes e depois do choque",
      series: ser,
      tituloTip: (xv) => `${fAnos(xv)} anos`,
    });
    tabCho.replaceChildren();
    tabela(
      tabCho,
      ["Prazo", "Taxa", "Choque (bps)", "Variação do preço (exata)", "Pela duration", "Resultado por R$ 1 milhão"],
      [252, 504, 756, 1260, 1764, 2520]
        .filter((T) => T <= du[du.length - 1])
        .map((T) => {
          const t = T / 252,
            r = spotDI(T),
            dl = delta(t, k),
            p0 = (1 + r / 100) ** -t,
            p1 = (1 + (r + dl) / 100) ** -t,
            dm = t / (1 + r / 100);
          return [
            `${fAnos(t)} ${t > 1 ? "anos" : "ano"}`,
            f3(r),
            fmtBps(dl * 100),
            f2((p1 / p0 - 1) * 100) + "%",
            f2(-dm * dl) + "%",
            "R$ " + L.format(",.0f")((p1 / p0 - 1) * 1e6),
          ];
        }),
    );
  };
  desCho();
  explica(
    sCho,
    "o mesmo choque pesa muito mais nos prazos longos, porque a duration é maior. Num choque de inclinação, curtos e longos andam em direções opostas, e uma carteira pode ganhar numa ponta e perder na outra.",
    "testes de estresse com choques não paralelos mostram riscos que o DV01 total da carteira esconde, como uma posição comprada em longos e vendida em curtos.",
  );

  const sCmp = secao(
    "Prefixado, pós-fixado ou IPCA+: comparação",
    "Retorno bruto acumulado até o vencimento de três escolhas para o mesmo prazo, com as taxas de hoje: prefixado (DI zero-cupom), pós-fixado (100% do CDI médio que você supõe) e IPCA+ (NTN-B zero-cupom mais a inflação média que você supõe). Sem impostos, custos, risco de crédito ou marcação a mercado.",
  );
  const prazos = (R.vertices || []).filter((v) => v.implicita != null && v.anos >= 1).map((v) => v.anos);
  if (prazos.length) {
    if (!prazos.includes(est.prazo)) est.prazo = prazos[Math.min(3, prazos.length - 1)];
    const boxCmp = el("div");
    selectEm(
      sCmp,
      "Prazo",
      prazos.map((a) => [String(a), `${a} ${a > 1 ? "anos" : "ano"}`]),
      String(est.prazo),
      (v) => {
        est.prazo = +v;
        est.cdiM = null;
        est.ipcaM = null;
        montaCmp();
      },
    );
    sCmp.appendChild(boxCmp);
    const montaCmp = () => {
      const v = R.vertices.find((o) => o.anos === est.prazo);
      if (est.cdiM == null) est.cdiM = +v.nominal.toFixed(2);
      if (est.ipcaM == null) est.ipcaM = +(v.focus != null ? v.focus : v.implicita).toFixed(2);
      boxCmp.replaceChildren();
      const campos = el("div", {class: "sim-campos"}),
        res = el("div"),
        tw = el("div");
      campos.append(
        campoNum("CDI médio no período (% a.a.)", "rf-cdi", 2, 25, 0.05, est.cdiM, (x) => {
          est.cdiM = x;
          desCmp();
        }),
        campoNum("IPCA médio no período (% a.a.)", "rf-ipca", 0, 15, 0.05, est.ipcaM, (x) => {
          est.ipcaM = x;
          desCmp();
        }),
      );
      boxCmp.append(campos, res, tw);
      const desCmp = () => {
        const n = est.prazo,
          cdi = Math.abs(est.cdiM - v.nominal) < 0.006 ? v.nominal : est.cdiM; // o campo mostra 2 casas: igual à curva é igual
        const pre = ((1 + v.nominal / 100) ** n - 1) * 100,
          pos = ((1 + cdi / 100) ** n - 1) * 100,
          ipca = (((1 + v.real / 100) * (1 + est.ipcaM / 100)) ** n - 1) * 100;
        const ops = [
          ["Prefixado", pre, v.nominal],
          ["Pós-fixado (100% CDI)", pos, est.cdiM],
          ["IPCA+", ipca, ((1 + v.real / 100) * (1 + est.ipcaM / 100) - 1) * 100],
        ].sort((a, b) => b[1] - a[1]);
        res.replaceChildren(
          el(
            "div",
            {class: "leitura"},
            el("b", {text: "Resultado: "}),
            (Math.abs(ops[0][2] - ops[1][2]) < 0.01
              ? `com essas hipóteses, ${ops[0][0]} e ${ops[1][0]} empatam em ${n} ${n > 1 ? "anos" : "ano"} (${f2(ops[0][1])}% acumulado).`
              : `com essas hipóteses, ${ops[0][0]} rende mais em ${n} ${n > 1 ? "anos" : "ano"} (${f2(ops[0][1])}% acumulado).`) +
              ` O IPCA+ empata com o prefixado se a inflação média ficar em ${f2(v.implicita)}% (a implícita); o pós-fixado empata se o CDI médio ficar em ${f2(v.nominal)}%.`,
          ),
        );
        tw.replaceChildren();
        tabela(
          tw,
          ["Escolha", "Taxa usada", "Retorno acumulado", "Retorno ao ano", "Empata com o prefixado se"],
          [
            ["Prefixado", `${f2(v.nominal)}% a.a.`, f2(pre) + "%", f2(v.nominal) + "%", "–"],
            [
              "Pós-fixado (100% CDI)",
              `CDI de ${f2(est.cdiM)}% a.a. (hipótese)`,
              f2(pos) + "%",
              f2(est.cdiM) + "%",
              `CDI médio = ${f2(v.nominal)}%`,
            ],
            [
              "IPCA+",
              `${f2(v.real)}% + IPCA de ${f2(est.ipcaM)}% (hipótese)`,
              f2(ipca) + "%",
              f2(((1 + v.real / 100) * (1 + est.ipcaM / 100) - 1) * 100) + "%",
              `IPCA médio = ${f2(v.implicita)}%`,
            ],
          ],
        );
      };
      desCmp();
    };
    montaCmp();
  }
  explica(
    sCmp,
    "os valores iniciais usam a própria curva para o CDI (o que empata pós e pré) e o Focus para a inflação. Mude as hipóteses para o seu cenário.",
    "a escolha entre os três indexadores é uma aposta sobre juros e inflação, mas também sobre risco: o pós-fixado quase não oscila, o prefixado e o IPCA+ longos oscilam muito até o vencimento.",
  );

  // ---------------------------------------------------------- 8. educação
  if ((RF.entenda || []).length) {
    const sEd = secao(
      "Entenda a renda fixa",
      "Dez conceitos para ler esta aba. Abra cada um para ver a explicação e um exemplo com números.",
    );
    RF.entenda.forEach((t) =>
      sEd.appendChild(
        el(
          "details",
          {class: "explica"},
          el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
          el("p", {text: t.texto}),
          t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
        ),
      ),
    );
    sEd.appendChild(
      el("p", {
        class: "nota",
        text: "Fórmulas e referências (Nelson e Siegel, 1987; Svensson, 1994; Litterman e Scheinkman, 1991; metodologias da ANBIMA, do Tesouro Nacional e da B3) estão nas fichas de cada seção (ícone de informação no título) e em METODOLOGIA.md, no repositório do projeto.",
      }),
    );
  }
  icones();
}
