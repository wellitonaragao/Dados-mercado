// ---------------- página Juros: crédito privado – spreads, emissões, estoque, vencimentos e exterior (etapa 09; dados de scripts/contas/credito_privado_painel.py)
const CPV = D.cp || {};
const cpNota = (s, k) => {
  const t = ((CPV.cfg || {}).notas || {})[k];
  if (t) s.appendChild(el("p", {class: "nota", text: t}));
};
const cpBi = (v, k = 1) => (v == null ? "–" : `R$ ${erN(v, k)} bi`);
const cpPerc = (v) => (v == null ? "–" : L.format(".0f")(v));
// Dispersão própria: cada ponto é uma debênture; o título do círculo traz código, emissor, duration e spread (leitor de tela e passar o mouse).
function cpDispersao(g, pts, cfg) {
  if (!pts.length) return vazio(g, "Sem debêntures com taxa e referência nesta data.");
  g.replaceChildren();
  const H = 340,
    m = {t: 10, r: 16, b: 40, l: 56},
    W = Math.max(300, g.clientWidth);
  const svg = d3.select(g).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", cfg.aria);
  const ys = pts.map((p) => p[1]).sort(d3.ascending),
    lo = d3.quantile(ys, 0.01),
    hi = d3.quantile(ys, 0.98);
  const x = d3.scaleLinear([0, Math.min(15, d3.max(pts, (p) => p[0]) || 1)], [m.l, W - m.r]).nice();
  const y = d3.scaleLinear([Math.min(0, lo), hi], [H - m.b, m.t]).nice();
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(
      d3
        .axisBottom(x)
        .ticks(W < 600 ? 5 : 10)
        .tickFormat((v) => erN(v, 0))
        .tickSizeOuter(0),
    );
  svg
    .append("text")
    .attr("x", W - m.r)
    .attr("y", H - 6)
    .attr("text-anchor", "end")
    .attr("font-size", 12)
    .attr("fill", "currentColor")
    .text("duration (anos)");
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
  if (y.domain()[0] < 0)
    svg
      .append("line")
      .attr("x1", m.l)
      .attr("x2", W - m.r)
      .attr("y1", y(0))
      .attr("y2", y(0))
      .attr("stroke", "#8FA1B2");
  const dentro = pts.filter((p) => p[1] >= y.domain()[0] && p[1] <= y.domain()[1] && p[0] <= x.domain()[1]);
  svg
    .append("g")
    .selectAll("circle")
    .data(dentro)
    .join("circle")
    .attr("cx", (p) => x(p[0]))
    .attr("cy", (p) => y(p[1]))
    .attr("r", 3)
    .attr("fill", cfg.cor)
    .attr("fill-opacity", 0.45)
    .attr("stroke", cfg.cor)
    .attr("stroke-width", 0.6)
    .append("title")
    .text((p) => `${p[2]} – ${p[3]}: duration ${erN(p[0], 1)} anos, ${cfg.fTip(p[1])}`);
  if ((cfg.mediana || []).length)
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", "#103B60")
      .attr("stroke-width", 2.5)
      .attr(
        "d",
        d3.line(
          (p) => x(p[0]),
          (p) => y(p[1]),
        )(cfg.mediana.filter((p) => p[1] != null)),
      );
  const fora = pts.length - dentro.length;
  if (fora)
    g.appendChild(
      el("p", {
        class: "nota",
        text: `${fora} papéis com spread fora da escala (abaixo do percentil 1 ou acima do 98) ou duration acima de ${erN(x.domain()[1], 0)} anos não aparecem no gráfico, mas entram na tabela.`,
      }),
    );
}
// Simulador de perda esperada: PD, EAD e LGD hipotéticos; perdas da carteira pelo modelo de um fator (Vasicek), com aproximação normal da inversa.
function cpNormInv(p) {
  // Acklam
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924],
    b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857],
    c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878],
    d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
  const pl = 0.02425;
  let q, r;
  if (p < pl) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5;
  r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}
function cpNormCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x)),
    y =
      0.3989422804014327 *
      Math.exp((-x * x) / 2) *
      t *
      (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - y : y;
}
// fração de emissores em default que só é superada com probabilidade 1 − q: dado o fator comum, cada um dos n emissores quebra com
// probabilidade p(z), e o número de quebras é binomial; a mistura é integrada em z de −8 a 8 (modelo de um fator de Vasicek)
function cpDefaults(pd, rho, n, qs) {
  const pk = new Float64Array(n + 1),
    a = cpNormInv(pd),
    h = 0.05;
  for (let z = -8; z <= 8.0001; z += h) {
    const p = Math.min(1 - 1e-12, Math.max(1e-12, cpNormCdf((a + Math.sqrt(rho) * z) / Math.sqrt(1 - rho)))),
      w = 0.3989422804014327 * Math.exp((-z * z) / 2) * h,
      r = Math.log(p / (1 - p));
    let l = n * Math.log(1 - p);
    pk[0] += w * Math.exp(l);
    for (let k = 1; k <= n; k++) {
      l += Math.log((n - k + 1) / k) + r;
      pk[k] += w * Math.exp(l);
    }
  }
  return qs.map((q) => {
    let s = 0;
    for (let k = 0; k <= n; k++) {
      s += pk[k];
      if (s >= q) return k;
    }
    return n;
  });
}
function cpSimulador(s, est) {
  const v = est.sim || (est.sim = {ead: 10, pd: 2, lgd: 60, rho: 15, n: 20});
  const box = el("div", {class: "sim-campos"}),
    res = el("div", {"aria-live": "polite"});
  const campo = (k, rot, min, max, passo, suf) => {
    const inp = el("input", {
      type: "number",
      min: String(min),
      max: String(max),
      step: String(passo),
      value: String(v[k]),
      id: "cp-sim-" + k,
    });
    inp.addEventListener("input", () => {
      const n = parseFloat(inp.value);
      if (isFinite(n)) {
        v[k] = Math.min(max, Math.max(min, n));
        calc();
      }
    });
    return el(
      "div",
      {class: "campo-sim"},
      el("label", {for: "cp-sim-" + k, text: rot}),
      el("div", {class: "cs-ctl"}, inp, el("span", {text: suf})),
    );
  };
  box.append(
    campo("ead", "Exposição (EAD)", 0.01, 1e6, 0.5, "R$ milhões"),
    campo("pd", "Probabilidade de default em 1 ano (PD)", 0.01, 99, 0.1, "%"),
    campo("lgd", "Perda em caso de default (LGD)", 0, 100, 1, "%"),
    campo("n", "Número de emissores iguais na carteira", 1, 500, 1, ""),
    campo("rho", "Correlação entre os emissores (ρ)", 0, 90, 1, "%"),
  );
  s.append(box, res);
  const calc = () => {
    const pd = v.pd / 100,
      lgd = v.lgd / 100,
      rho = Math.max(0.0001, v.rho / 100),
      el_ = pd * lgd * v.ead,
      n = Math.round(v.n);
    const sp = pd * lgd * 10000,
      spAprox = -Math.log(1 - pd * lgd) * 10000;
    const linhasT = [
      ["Perda esperada em 1 ano (PD × LGD × EAD)", `R$ ${erN(el_ * 1000, 1)} mil (${erN(pd * lgd * 100, 2)}% da exposição)`],
      ["Spread que só cobre a perda esperada", `${erN(sp, 0)} bps ao ano (aprox. contínua: ${erN(spAprox, 0)} bps)`],
    ];
    if (n > 1) {
      const exp = v.ead * n,
        ks = cpDefaults(pd, rho, n, [0.95, 0.99, 0.999]),
        p = (i) => `${erN((ks[i] / n) * lgd * 100, 1)}% da carteira (${ks[i]} de ${n} emissores em default)`;
      linhasT.push(
        ["Carteira (exposição total)", `R$ ${erN(exp, 1)} milhões em ${n} emissores`],
        ["Perda da carteira num ano ruim (1 em 20)", p(0)],
        ["Perda da carteira num ano muito ruim (1 em 100)", p(1)],
        ["Perda da carteira no pior ano em 1.000", p(2)],
      );
    }
    res.replaceChildren();
    tabela(res, ["Resultado", "Valor"], linhasT);
    res.appendChild(
      el("p", {
        class: "nota",
        text:
          n > 1
            ? `Com ${n} emissores, a média da perda continua ${erN(pd * lgd * 100, 2)}% ao ano; o que muda com a correlação é o tamanho do ano ruim. Teste ρ = 0 e ρ = 40% para ver a diferença. A conta considera o número de emissores escolhido, todos do mesmo tamanho: com poucos nomes, um só default já pesa, e aumentar o número deles reduz o ano ruim.`
            : "Aumente o número de emissores para ver a perda da carteira em anos ruins.",
      }),
    );
  };
  calc();
}
function visaoCreditoPrivado(d) {
  const est = ESTADO.cp || (ESTADO.cp = {});
  const SC = CPV.secundario || {},
    HI = CPV.historico || {},
    EX = CPV.excesso_ipca || {},
    OF = CPV.ofertas || {},
    ES = CPV.estoque || {},
    EM = CPV.emissores || {},
    XT = CPV.exterior || {},
    CI = CPV.ciclo || {},
    CF = CPV.cfg || {};
  if (!SC.data && !ES.data && !OF.mensal) {
    const s0 = secao("Crédito privado", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados de crédito privado nesta versão da página.");
    return;
  }
  const tb = (g) => (SC.tabela || []).find((r) => r.grupo === g) || {};
  const ip = tb("IPCA: todas"),
    di = tb("DI+: todas"),
    hy = (XT.oas || {}).BAMLH0A0HYM2;
  cartoes([
    {
      rot: SC.data ? `Spread mediano, debêntures IPCA – ${fd(SC.data)}` : "Spread mediano, debêntures IPCA",
      val: ip.mediana != null ? `${erN(ip.mediana, 0)} bps` : "–",
      var: ip.n ? `sobre a NTN-B de referência; ${ip.n} papéis (ANBIMA)` : "",
      serie: [],
    },
    {
      rot: SC.data ? `Spread mediano, debêntures DI+ – ${fd(SC.data)}` : "Spread mediano, debêntures DI+",
      val: di.mediana != null ? `DI + ${erN(di.mediana, 2)}%` : "–",
      var: di.n ? `${di.n} papéis (ANBIMA)` : "",
      serie: [],
    },
    {
      rot: OF.ultima_data ? `Emissões em 12 meses – até ${fd(OF.ultima_data)}` : "Emissões em 12 meses",
      val: OF.total_12m != null ? cpBi(OF.total_12m) : "–",
      var: "debêntures, CRI, CRA e notas comerciais (CVM)",
      serie: erSer(OF.soma_12m, "Debêntures")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: hy ? `High yield EUA – ${fd(hy.data)}` : "High yield EUA",
      val: hy ? `${erN(hy.valor, 2)} p.p.` : "–",
      var: hy ? `OAS ICE BofA; percentil ${cpPerc(hy.percentil)} desde ${mesAno(hy.desde)}` : "",
      serie: (hy ? hy.serie : []).slice(-260).map((p) => p[1]),
    },
  ]);

  // ---------------------------------------------------------- spread médio, diferencial e índices (pedido de 23/12/2026)
  const IS = CPV.indice_spread || {},
    ID = CPV.indices_ida || {};
  if ((IS.linhas || []).length) {
    const U = IS.ultimo,
      s = secao(
        "Debêntures em DI+ e incentivadas: spread médio e diferencial",
        `Média das debêntures da carteira do IDA, ponderada pelo valor de mercado, sem os 2,5% de spread mais baixo e os 2,5% mais alto. DI+: sobretaxa ao DI. Incentivadas: debêntures em IPCA do IDA${IS.part_infra != null ? ` (${erN(IS.part_infra, 0)}% do valor é do IDA-IPCA Infraestrutura, da Lei 12.431)` : ""}, spread sobre a NTN-B. Diferencial = DI+ menos incentivadas, em p.p. Cálculo do site, desde ${fd(IS.desde)}.`,
      );
    s.appendChild(el("p", {class: "sub", text: "Spread médio e diferencial, em p.p. ao ano"}));
    erGrafico(
      s,
      est,
      "isP",
      [
        ["di", "DI+ (sobre o DI)", 0],
        ["ipca_pp", "Incentivadas (sobre a NTN-B)", 1],
        ["dif", "Diferencial", 2],
      ].map(([k, nome, c]) => ({nome, cor: COR[c], largura: 2, pontos: IS.n_dias < 60, pts: erSer(IS, k)})),
      {
        aria: "Spread médio das debêntures em DI+ e incentivadas e a diferença entre eles",
        fTip: (v) => `${erN(v, 2)} p.p.`,
        fy: (v) => erN(v, 2),
        zero: "sempre",
      },
      "99",
    );
    leitura(
      s,
      `Em ${fd(U.data)}, as debêntures em DI+ pagavam DI + ${erN(U.di, 2)}% (${U.n_di} papéis) e as incentivadas, ${erN(U.ipca, 0)} bps sobre a NTN-B (${U.n_ipca} papéis). O diferencial era de ${gmSinal(U.dif, 2, " p.p.")}${U.dif < 0 ? ": as incentivadas pagavam mais spread que as DI+" : ""}.`,
    );
    s.appendChild(
      el("p", {class: "sub", text: "Fim de cada mês e variação contra o fim do mês anterior (o mês em curso vai até o último dado)"}),
    );
    const vb = (v) => (v == null ? "–" : gmSinal(v, 0, " bps"));
    tabela(
      s,
      ["Mês", "DI+ (% a.a.)", "Variação", "Incentivadas (bps)", "Variação", "Diferencial (p.p.)", "Variação"],
      IS.mensal
        .slice(-13)
        .reverse()
        .map((r) => [mesAno(r[0]), erN(r[2], 2), vb(r[3]), erN(r[4], 0), vb(r[5]), erN(r[6], 2), vb(r[7])]),
    );
    s.appendChild(
      el("p", {
        class: "nota",
        text: "Os dois spreads têm bases diferentes (DI e NTN-B), então o diferencial serve para acompanhar a direção, não para dizer qual paga mais depois de impostos. A entrada e a saída de papéis da carteira, ou a ANBIMA deixar de precificar um emissor, mudam a média sem que o resto do mercado tenha mudado. A ANBIMA só mantém no site os dias mais recentes, por isso o histórico começa em novembro de 2026.",
      }),
    );
    explica(
      s,
      "diferencial caindo significa que o spread das incentivadas subiu em relação ao das DI+ (ou que o das DI+ caiu); subindo, o contrário.",
      "a relação entre os dois mostra onde o mercado está pagando mais pelo risco de crédito e ajuda a comparar o resultado de uma carteira com a média do mercado.",
    );
  }
  if ((ID.linhas || []).length) {
    const s = secao(
      "Índices de debêntures para acompanhar (IDA ANBIMA)",
      `Retorno dos índices em ${fd(ID.data)}. IDA-IPCA Infraestrutura é o índice das incentivadas; IDA-DI, o das atreladas ao DI. O histórico e os gráficos estão em Índices ANBIMA.`,
    );
    const pc = (v) => (v == null ? "–" : gmSinal(v, 2, "%"));
    tabela(
      s,
      ["Índice", "No mês", "No ano", "12 meses", "Duration (anos)", "Valor de mercado (R$ bi)"],
      ID.linhas.map((r) => [r[0].replace("IDA - ", "IDA-"), pc(r[1]), pc(r[2]), pc(r[3]), erN(r[4], 1), erN(r[5], 1)]),
    );
    explica(
      s,
      "o retorno junta o que a debênture paga com a variação de preço: spreads abrindo ou juros subindo derrubam o índice.",
      "são as referências públicas mais usadas para comparar o resultado de fundos e carteiras de debêntures.",
    );
  }

  // ---------------------------------------------------------- 1. secundário
  if (SC.data) {
    const s = secao(
      "Spreads no mercado secundário de debêntures",
      `Taxas indicativas da ANBIMA em ${fd(SC.data)} para ${fInt(SC.n_total)} debêntures. Debêntures em IPCA: spread = taxa da debênture − taxa da NTN-B que a própria ANBIMA indica como referência, em pontos-base (bps; 100 bps = 1 p.p.). Debêntures DI+: a sobretaxa ao DI. Cada ponto é um papel; a linha escura liga as medianas por faixa de duration. Cálculo do site.`,
    );
    est.ix = est.ix || "IPCA";
    // sem os estressados (pedido de 18/12/2026): spread acima da cerca de Tukey do indexador (3º quartil + 1,5 × distância entre quartis)
    const temEst = !!(SC.estresse && SC.tabela_sem_estresse);
    est.pap = temEst ? est.pap || "todos" : "todos";
    const g = el("div", {class: "grafico"}),
      notaEst = el("p", {class: "nota"}),
      boxTab = el("div");
    const des = () => {
      const sem = est.pap === "sem",
        mf = (sem ? SC.mediana_faixa_sem_estresse : SC.mediana_faixa) || {};
      const pts = ((SC.pontos || {})[est.ix] || []).filter((p) => !(sem && p[4]));
      cpDispersao(
        g,
        pts,
        est.ix === "IPCA"
          ? {
              aria: "Spread das debêntures em IPCA contra a duration",
              cor: COR[1],
              fy: (v) => erN(v, 0),
              fTip: (v) => `${erN(v, 0)} bps sobre a NTN-B`,
              mediana: mf.IPCA,
            }
          : {
              aria: "Sobretaxa das debêntures DI+ contra a duration",
              cor: COR[0],
              fy: (v) => erN(v, 1),
              fTip: (v) => `DI + ${erN(v, 2)}%`,
              mediana: mf["DI+"],
            },
      );
      const c = temEst ? SC.estresse[est.ix] : null;
      notaEst.textContent = !c
        ? ""
        : `Estressados: ${c.n} papéis com ${est.ix === "IPCA" ? `spread acima de ${erN(c.limite, 0)} bps` : `sobretaxa acima de ${erN(c.limite, 2)}%`}, o limite estatístico de valor atípico do próprio grupo (3º quartil + 1,5 vez a distância entre o 1º e o 3º quartis). ${sem ? "Fora do gráfico e da tabela." : "Incluídos no gráfico e na tabela."}`;
      boxTab.replaceChildren();
      tabela(
        boxTab,
        ["Grupo", "Unidade", "Papéis", "Percentil 25", "Mediana", "Percentil 75"],
        ((sem ? SC.tabela_sem_estresse : SC.tabela) || []).map((r) => [
          r.grupo,
          r.unidade,
          String(r.n),
          erN(r.p25, r.unidade.startsWith("bps") ? 0 : 2),
          erN(r.mediana, r.unidade.startsWith("bps") ? 0 : 2),
          erN(r.p75, r.unidade.startsWith("bps") ? 0 : 2),
        ]),
      );
      tabelasOrdenaveis();
    };
    selectEm(
      s,
      "Indexador",
      [
        ["IPCA", "IPCA + taxa (spread sobre a NTN-B)"],
        ["DI+", "DI + sobretaxa"],
      ],
      est.ix,
      (k) => {
        est.ix = k;
        des();
      },
    );
    if (temEst)
      selectEm(
        s,
        "Papéis",
        [
          ["todos", "Todos"],
          ["sem", "Sem os estressados"],
        ],
        est.pap,
        (k) => {
          est.pap = k;
          des();
        },
      );
    s.append(g, notaEst, boxTab);
    des();
    const px = SC.por_indexador || {};
    leitura(
      s,
      `Das ${fInt(SC.n_total)} debêntures da ANBIMA em ${fd(SC.data)}, ${px.IPCA || 0} são em IPCA, ${px["DI+"] || 0} em DI + sobretaxa, ${px.Prefixado || 0} prefixadas e ${px["% do DI"] || 0} em % do DI. A mediana do spread das debêntures em IPCA estava em ${erN(ip.mediana, 0)} bps, com metade dos papéis entre ${erN(ip.p25, 0)} e ${erN(ip.p75, 0)} bps. A distância entre o percentil 25 e o 75 mostra o quanto o mercado separa emissores bons dos arriscados.`,
    );
    cpNota(s, "spread_ipca");
    cpNota(s, "spread_di");
    explica(
      s,
      "cada ponto é uma debênture. Quanto mais alto, mais o mercado cobra de taxa sobre o título público. Spreads muito acima da linha mediana costumam indicar emissor visto como mais arriscado ou papel pouco negociado; spreads negativos em IPCA aparecem em debêntures incentivadas (isentas de IR para pessoa física), que pagam menos que a NTN-B por causa da isenção.",
      "o spread é o preço do risco de crédito. Acompanhar onde ele está, por prazo e por indexador, ajuda a saber se o investidor está sendo pago pelo risco que corre.",
    );
  }

  // ---------------------------------------------------------- 2. histórico curto e privado vs soberano
  if ((HI.linhas || []).length || (EX.linhas || []).length) {
    const s = secao(
      "Histórico dos spreads e prêmio do crédito sobre o título público",
      "Medianas diárias calculadas pelo site desde o início da coleta e, para um histórico longo, o retorno do IDA-IPCA menos o do IMA-B em 12 meses (ANBIMA), que mede quanto a carteira de debêntures em IPCA rendeu a mais (ou a menos) que as NTN-B.",
    );
    if ((HI.linhas || []).length) {
      const ser = (u, c) => (HI.linhas || []).filter((r) => r[1] === u && r[c] != null).map((r) => ({x: pData(r[0]), y: r[c], d: r[0]}));
      s.appendChild(
        el("p", {
          class: "sub",
          text: `Spread mediano das debêntures em IPCA, bps sobre a NTN-B (desde ${fd(HI.desde)}; base curta, ainda sem histórico longo)`,
        }),
      );
      erGrafico(
        s,
        est,
        "hiP",
        [
          {nome: "Todas as debêntures da ANBIMA", cor: COR[0], largura: 2, pontos: true, pts: ser("ANBIMA (todas)", 2)},
          {nome: "Debêntures da carteira do IDA", cor: COR[2], largura: 2, pontos: true, pts: ser("Carteira do IDA", 2)},
        ],
        {aria: "Spread mediano das debêntures em IPCA ao longo do tempo", fTip: (v) => `${erN(v, 0)} bps`, fy: (v) => erN(v, 0)},
        "99",
      );
      cpNota(s, "historico");
    }
    if ((EX.linhas || []).length) {
      s.appendChild(
        el("p", {
          class: "sub",
          text: "IDA-IPCA e IDA-IPCA Infraestrutura (incentivadas) menos IMA-B: diferença de retorno em 12 meses, em p.p. (ANBIMA; cálculo do site)",
        }),
      );
      erGrafico(
        s,
        est,
        "exP",
        [
          {nome: "IDA-IPCA − IMA-B em 12 meses", cor: COR[1], largura: 2, pts: erSer(EX, "excesso_12m")},
          {nome: "Incentivadas (IDA-IPCA Infraestrutura) − IMA-B", cor: COR[2], largura: 1.5, pts: erSer(EX, "excesso_infra_12m")},
        ],
        {aria: "Retorno do IDA-IPCA menos o do IMA-B em 12 meses", fTip: (v) => gmSinal(v, 2, " p.p."), zero: "sempre"},
        "99",
      );
      const u = erUlt(erSer(EX, "excesso_12m"));
      if (u)
        leitura(
          s,
          `Em 12 meses até ${mesAno(u.d)}, as debêntures em IPCA renderam ${gmSinal(u.y, 2, " p.p.")} em relação às NTN-B, percentil ${cpPerc(EX.percentil)} desde 2010 (média ${gmSinal(EX.media, 2, " p.p.")}). ${EX.minimo ? `O pior momento foi ${EX.minimo[0].split("-").reverse().join("/")}, com ${gmSinal(EX.minimo[1], 2, " p.p.").replace(/\.$/, "")}.` : ""} A diferença mistura o spread recebido com ganhos e perdas por abertura ou fechamento de spreads e por diferença de duration entre os dois índices.`,
        );
    }
    explica(
      s,
      "acima de zero, o crédito em IPCA rendeu mais que o título público no período; abaixo, rendeu menos, normalmente porque os spreads abriram (os preços das debêntures caíram). O prêmio do IDA-DI sobre o CDI está na aba Curvas de crédito ANBIMA.",
      "mostra se o risco de crédito foi recompensado e em que momentos ele custou caro. Spread alto no começo de um período nem sempre vira retorno alto no fim.",
    );
  }

  // ---------------------------------------------------------- 3. emissões primárias
  if ((OF.mensal || {}).linhas) {
    const s = secao(
      "Emissões primárias: debêntures, CRI, CRA e notas comerciais",
      `Ofertas públicas registradas na CVM (instruções 400 e 476 até 2022 e Resolução 160 desde 2023), por data de registro ou de encerramento, em R$ bilhões. Desde ${mesAno(OF.desde)}; última oferta em ${fd(OF.ultima_data)}. Soma do site.`,
    );
    // barras empilhadas por mês, um pedaço por instrumento (pedido de 17/12/2026); a soma em 12 meses fica como segunda opção
    est.ofv = est.ofv || "mensal";
    est.ofP = est.ofP || "60";
    const tipos = OF.mensal.colunas.slice(1),
      comps = tipos.map((t, i) => ({nome: t, cor: COR[i % COR.length]}));
    const g = el("div", {class: "grafico"});
    const des = () => {
      const t = OF[est.ofv],
        rows = t.linhas.map((r) => ({x: r[0], vals: r.slice(1), total: d3.sum(r.slice(1).filter((v) => v != null))}));
      barrasEmpilhadas(g, {
        rows: rows.slice(-+est.ofP),
        comps,
        semTraco: true,
        H: 320,
        fx: (m) => mesAno(m),
        fTit: (m) => (est.ofv === "mensal" ? "" : "12 meses até ") + mesAno(m),
        fy: (v) => erN(v, 0),
        fTip: (v) => cpBi(v, 2),
        nomeTotal: "Total",
        aria: `Emissões primárias de crédito privado, ${est.ofv === "mensal" ? "por mês" : "soma em 12 meses"}, em R$ bilhões, barras empilhadas por instrumento`,
      });
    };
    selectEm(
      s,
      "Mostrar",
      [
        ["mensal", "Por mês"],
        ["soma_12m", "Soma em 12 meses"],
      ],
      est.ofv,
      (k) => {
        est.ofv = k;
        des();
      },
    );
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Período:"}),
        grupoOpcoes(
          [
            ["36", "3 anos"],
            ["60", "5 anos"],
            ["120", "10 anos"],
            ["400", "Tudo"],
          ],
          est.ofP,
          (v) => {
            est.ofP = v;
            des();
          },
        ),
      ),
    );
    legenda(
      s,
      comps.map((c) => [c.nome, {cor: c.cor, tipo: "colunas"}]),
    );
    s.appendChild(g);
    des();
    tabela(
      s,
      ["Instrumento", "Últimos 12 meses", "Ofertas", "12 meses anteriores", "Variação"],
      (OF.resumo || []).map((r) => [
        r.tipo,
        cpBi(r.valor_12m),
        String(r.n_12m),
        cpBi(r.valor_12m_ant),
        r.var == null ? "–" : gmSinal(r.var, 1, "%"),
      ]),
    );
    const PF = OF.perfil || {};
    if (PF.incentivadas_pct != null)
      leitura(
        s,
        `Nos 12 meses até ${mesAno(PF.incentivadas_ate + "-01")}, ${erN(PF.incentivadas_pct, 0)}% do valor das debêntures da Resolução 160 foi de debêntures incentivadas (Lei 12.431)${PF.incentivadas_em_dia ? "" : "; depois disso a CVM deixou de preencher esse campo na maior parte das ofertas, e o número não pode ser atualizado"}. Nos últimos 12 meses, ${erN(PF.sustentaveis_pct, 0)}% das ofertas foram classificadas pelo emissor como sustentáveis. ${
          Object.keys(PF.publico || {}).length
            ? "Por público-alvo: " +
              Object.entries(PF.publico)
                .map(([k, v]) => `${k}, ${cpBi(v)}`)
                .join("; ") +
              "."
            : ""
        }`,
      );
    if ((OF.top_emissores || []).length) {
      s.appendChild(el("p", {class: "sub", text: "Maiores emissores nos últimos 12 meses"}));
      tabela(
        s,
        ["Emissor", "Valor", "% do total"],
        OF.top_emissores.map((r) => [r[0], cpBi(r[1], 2), erPct(r[2], 1)]),
      );
    }
    if ((OF.recentes || []).length) {
      const det = el("details", {class: "explica"}, el("summary", {}, el("i", {"data-lucide": "list"}), "Ofertas mais recentes"));
      tabela(
        det,
        ["Data", "Instrumento", "Emissor", "R$ milhões", "Base", "Público"],
        OF.recentes.map((r) => [fd(r[0]), r[1], r[2], erN(r[3], 1), r[4], r[5]]),
      );
      s.appendChild(det);
    }
    cpNota(s, "ofertas");
    explica(
      s,
      "volume alto de emissões indica mercado aberto e apetite dos investidores; queda forte costuma vir com spreads abrindo e empresas adiando captações. A troca da Instrução 476 pela Resolução 160 em 2023 muda a forma de registro, então compare 2023 em diante com cuidado.",
      "o mercado primário mostra quanto as empresas conseguem se financiar fora dos bancos, e a que custo. É também a fonte de novos papéis para as carteiras de renda fixa.",
    );
  }

  // ---------------------------------------------------------- crédito e ações na carteira dos fundos (CVM, CDA)
  const FU = CPV.fundos || {};
  if ((FU.linhas || []).length) {
    const s = secao(
      "Crédito privado e ações na carteira dos fundos",
      "Quanto do patrimônio dos fundos de investimento está em crédito corporativo (debêntures, notas comerciais e promissórias), crédito bancário (CDB, RDB, DPGE e letras financeiras) e ações. CVM, Composição e Diversificação das Aplicações; o patrimônio desconta as cotas de outros fundos. Cálculo do site.",
    );
    const NOMES_CL = [
      ["corporativo", "Crédito corporativo"],
      ["bancario", "Crédito bancário"],
      ["acoes", "Ações"],
    ];
    erGrafico(
      s,
      est,
      "fuP",
      NOMES_CL.map(([k, nome], i) => ({nome, cor: COR[i], largura: 2, pontos: true, pts: erSer(FU, k + "_pct")})),
      {aria: "Participação de crédito e ações no patrimônio dos fundos", fTip: (v) => erPct(v, 1), fy: (v) => erN(v, 0), zero: "sempre"},
      "99",
    );
    const col = (r, k) => r[FU.colunas.indexOf(k)];
    // dezembro de cada ano e o mês mais novo
    const anos = FU.linhas
      .filter((r, i) => r[0].endsWith("-12") || i === FU.linhas.length - 1)
      .slice(-12)
      .reverse();
    tabela(
      s,
      ["Mês"].concat(...NOMES_CL.map(([, n]) => [`${n} (R$ bi)`, "% do PL"])),
      anos.map((r) => [mesAno(r[0])].concat(...NOMES_CL.map(([k]) => [erN(col(r, k + "_bi"), 0), erPct(col(r, k + "_pct"), 1)]))),
    );
    s.appendChild(
      el("p", {
        class: "nota",
        text: "Os meses mais recentes podem mudar: fundos podem manter posições em sigilo por até 90 dias e há entregas atrasadas. A série não é a mesma do boletim da ANBIMA, que usa outra base de fundos.",
      }),
    );
    explica(
      s,
      "compare a participação, não só o valor em reais: o valor cresce com o tamanho da indústria.",
      "mostra para onde vai o dinheiro dos fundos. Muito dinheiro entrando em crédito costuma comprimir os spreads; saída costuma abrir.",
    );
  }

  // ---------------------------------------------------------- captação dos fundos de crédito e FIDC (CVM)
  const FX = CPV.fluxo || {};
  if (((FX.liquida || {}).linhas || []).length) {
    const s = secao(
      "Captação dos fundos de crédito privado e de infraestrutura",
      `Entradas menos saídas de dinheiro por mês, em R$ bilhões (CVM, informe diário; último dia ${fd(FX.ultimo_dia)}, o mês em curso é parcial). O grupo sai do nome do fundo ("crédito privado"; "infra" ou "incentivado"), e os fundos em cotas ficam fora. Cálculo do site.`,
    );
    erGrafico(
      s,
      est,
      "fxP",
      FX.grupos.map((g, i) => ({nome: g, cor: COR[i], tipo: "colunas", pts: erSer(FX.liquida, g)})),
      {aria: "Captação líquida mensal dos fundos de crédito", fTip: (v) => `R$ ${erN(v, 1)} bi`, fy: (v) => erN(v, 0), zero: "sempre"},
      "5",
    );
    tabela(
      s,
      ["Grupo", "Patrimônio (R$ bi)", "Captação no mês (R$ bi)", "Acumulada (R$ bi)", "Meses somados", "Fundos"],
      FX.resumo.map((r) => [r[0], erN(r[1], 0), erN(r[2], 1), erN(r[3], 1), String(r[4]), erN(r[5], 0)]),
    );
    explica(
      s,
      "acima de zero, entrou mais dinheiro do que saiu. Meses seguidos de saída obrigam os fundos a vender papéis.",
      "o fluxo dos fundos é um dos motores do spread: captação forte costuma comprimir, resgate costuma abrir.",
    );
  }
  const FD = CPV.fidc || {};
  if ((FD.linhas || []).length) {
    const u = FD.linhas[FD.linhas.length - 1],
      NOMES_SEG = {
        industria: "Indústria",
        imobiliario: "Imobiliário",
        comercio: "Comércio",
        servicos: "Serviços",
        agronegocio: "Agronegócio",
        financeiro: "Financeiro",
        cartao: "Cartão de crédito",
        factoring: "Factoring",
        setor_publico: "Setor público",
        judicial: "Ações judiciais",
        marcas: "Marcas e patentes",
      };
    const s = secao(
      "FIDC: tamanho, atraso e setor dos direitos creditórios",
      `Soma dos informes mensais dos FIDC entregues à CVM. Em ${mesAno(u[0])}: ${erN(u[4], 0)} fundos, patrimônio de R$ ${erN(u[1], 0)} bilhões e direitos creditórios de R$ ${erN(u[2], 0)} bilhões. Atraso = vencidos e não pagos sobre os direitos creditórios, como cada fundo declara. Cálculo do site.`,
    );
    s.appendChild(el("p", {class: "sub", text: "Patrimônio e direitos creditórios, R$ bilhões"}));
    erGrafico(
      s,
      est,
      "fdP",
      [
        {nome: "Patrimônio", cor: COR[0], largura: 2, pts: erSer(FD, "pl_bi")},
        {nome: "Direitos creditórios", cor: COR[2], largura: 2, pts: erSer(FD, "direitos_bi")},
      ],
      {aria: "Patrimônio e direitos creditórios dos FIDC", fTip: (v) => `R$ ${erN(v, 0)} bi`, fy: (v) => erN(v, 0)},
      "99",
    );
    s.appendChild(el("p", {class: "sub", text: "Vencidos e não pagos, % dos direitos creditórios"}));
    erGrafico(
      s,
      est,
      "fdA",
      [{nome: "Atraso", cor: COR[1], largura: 2, pts: erSer(FD, "atraso_pct")}],
      {aria: "Atraso dos direitos creditórios dos FIDC", fTip: (v) => erPct(v, 2), fy: (v) => erN(v, 1), zero: "sempre"},
      "99",
    );
    if ((FD.setores || []).length)
      tabela(
        s,
        [`Setor do lastro em ${mesAno(FD.setores_mes)}`, "R$ bilhões", "% do total"],
        FD.setores.map((r) => [NOMES_SEG[r[0]] || r[0], erN(r[1], 1), erPct(r[2], 1)]),
      );
    s.appendChild(
      el("p", {
        class: "nota",
        text: `Os valores são os declarados pelos fundos, sem revisão do site. FIDC que investe em cotas de outro FIDC faz parte do patrimônio aparecer duas vezes. Os meses mais recentes podem mudar. Até outubro de 2019, o atraso conta só os créditos em que o fundo ficou com os riscos e benefícios, porque o informe não separava os demais. O salto do atraso em 2019 e a queda em julho de 2024 vêm de um só fundo de créditos já vencidos (Atlântico), que declarava cerca de R$ 17 bilhões em atraso; sem ele, o atraso ficava perto de 10%, e não de 20%, entre 2019 e 2021.${(FD.sem_dado || []).length ? ` Sem dado na CVM: ${FD.sem_dado.map(mesAno).join(", ")}.` : ""}`,
      }),
    );
    explica(
      s,
      "atraso subindo pede atenção ao lastro e à proteção das cotas subordinadas; a média esconde diferenças grandes entre fundos e setores.",
      "o FIDC é uma das principais formas de crédito privado e não aparece nos índices de debêntures.",
    );
  }

  // ---------------------------------------------------------- 4. estoque, concentração e vencimentos
  if (ES.data) {
    const s = secao(
      "Estoque, concentração e vencimentos das debêntures do IDA",
      `Carteira teórica do IDA-GERAL (ANBIMA) em ${fd(ES.data)}: ${ES.n_papeis} debêntures de ${ES.n_emissores} emissores, R$ ${erN(ES.valor_total_bi, 1)} bilhões a valor de mercado e duration média de ${erN(ES.duration_media_anos, 1)} anos. O IDA não cobre todo o estoque de debêntures do país, só os papéis que entram no índice.`,
    );
    const PI = ES.por_indexador || {};
    tabela(
      s,
      ["Indexador", "R$ bilhões", "% do IDA"],
      Object.entries(PI)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => [k, erN(v, 1), erPct((v / ES.valor_total_bi) * 100, 1)]),
    );
    if ((ES.muro || {}).linhas) {
      s.appendChild(el("p", {class: "sub", text: "Muro de vencimentos: valor a mercado que vence em cada ano, por indexador, R$ bilhões"}));
      // barras empilhadas do componente comum (pedido de 18/12/2026): o quadro do mouse mostra o total do ano e cada indexador com cor e valor
      const M = ES.muro,
        cols = M.colunas.slice(1),
        comps = cols.map((c, i) => ({nome: c, cor: COR[i % COR.length]}));
      legenda(
        s,
        comps.map((c) => [c.nome, {cor: c.cor, tipo: "colunas"}]),
      );
      barrasEmpilhadas(areaGrafico(s), {
        rows: M.linhas.map((r) => ({
          x: String(r[0]),
          vals: cols.map((c, i) => r[i + 1] || 0),
          total: d3.sum(cols, (c, i) => r[i + 1] || 0),
        })),
        comps,
        semTraco: true,
        H: 300,
        fx: (a) => a,
        fy: (v) => erN(v, 0),
        fTip: (v) => `R$ ${erN(v, 2)} bi`,
        fTit: (a) => `Vencem em ${a}`,
        nomeTotal: "Total",
        aria: "Vencimentos das debêntures do IDA por ano e indexador",
      });
    }
    if ((ES.top_emissores || []).length) {
      s.appendChild(el("p", {class: "sub", text: "Maiores emissores do IDA (grupo econômico como a ANBIMA informa)"}));
      tabela(
        s,
        ["Emissor", "R$ bilhões", "% do IDA"],
        ES.top_emissores.map((r) => [r[0], erN(r[1], 2), erPct(r[2], 1)]),
      );
    }
    leitura(
      s,
      `Os 10 maiores emissores somam ${erN(ES.top10_pct, 0)}% do IDA, e o índice de concentração HHI é ${erN(ES.hhi, 0)} numa escala de 0 a 10.000 (abaixo de 1.500, mercado pouco concentrado pelo critério usado em defesa da concorrência). ${
        ES.pct_sem_setor != null && ES.pct_sem_setor < 60 && (ES.setores || []).length
          ? "Setores (cadastro da CVM): " +
            ES.setores
              .slice(0, 5)
              .map((r) => `${r[0]} ${erN(r[2], 0)}%`)
              .join(", ") +
            "."
          : "O setor de cada emissor ainda não pôde ser ligado ao cadastro da CVM para a maior parte do índice."
      }`,
    );
    if ((ES.setores || []).length && ES.pct_sem_setor < 60)
      tabela(
        s,
        ["Setor (CVM)", "R$ bilhões", "% do IDA"],
        ES.setores.map((r) => [r[0], erN(r[1], 1), erPct(r[2], 1)]),
      );
    cpNota(s, "estoque");
    cpNota(s, "setores");
    explica(
      s,
      "anos com muito vencimento concentram a necessidade de rolagem das empresas; se coincidirem com juros altos ou mercado fechado, aumentam o risco de refinanciamento. A concentração mostra quanto um índice ou uma carteira depende de poucos nomes.",
      "diversificar entre emissores e setores reduz o impacto de um default isolado. O IDA é a referência mais usada para medir o mercado de debêntures negociadas.",
    );
  }

  // ---------------------------------------------------------- 5. refinanciamento e desconto
  const RFN = ES.refin || {},
    DS = SC.desconto || {};
  if ((RFN.emissores || []).length || (DS.linhas || []).length) {
    const s = secao(
      "Monitor de refinanciamento e de papéis negociados com desconto",
      "Debêntures do IDA que vencem nos próximos 24 meses e debêntures da ANBIMA cujo preço está abaixo de 90% do valor de face atualizado (PU par). Monitores do site, não alertas de default.",
    );
    if ((RFN.emissores || []).length) {
      s.appendChild(
        el("p", {
          class: "sub",
          text: `Vencem em até 24 meses: R$ ${erN(RFN.total_bi, 1)} bilhões em ${RFN.n} papéis. Por semestre: ${(RFN.por_semestre || []).map((r) => `${r[0]} ${cpBi(r[1])}`).join(" · ")}`,
        }),
      );
      tabela(
        s,
        ["Emissor", "R$ bilhões", "Papéis", "Primeiro vencimento", "Menor % do PU par"],
        RFN.emissores.map((r) => [r[0], erN(r[1], 2), String(r[2]), fd(r[3]), r[4] == null ? "–" : erN(r[4], 1)]),
      );
    }
    if ((DS.linhas || []).length) {
      s.appendChild(
        el("p", {
          class: "sub",
          text: `${DS.n} debêntures de ${DS.n_emissores} emissores negociadas abaixo de ${erN(DS.limite, 0)}% do PU par (as 25 com maior desconto)`,
        }),
      );
      tabela(
        s,
        ["Código", "Emissor", "Indexador", "Remuneração", "Taxa indicativa", "Spread", "% do PU par", "Duration (anos)", "Vencimento"],
        DS.linhas.map((r) => [
          r[0],
          r[1],
          r[2],
          r[3],
          r[4] == null ? "–" : erN(r[4], 2),
          r[5] == null ? "–" : erN(r[5], r[2] === "IPCA" ? 0 : 2),
          erN(r[6], 1),
          r[7] == null ? "–" : erN(r[7], 1),
          fd(r[8]),
        ]),
      );
      cpNota(s, "desconto");
    }
    explica(
      s,
      "preço muito abaixo do PU par indica que o mercado exige taxa bem maior do que a emissão paga, o que pode refletir risco de crédito, baixa liquidez, prazo longo com juros que subiram ou um evento já conhecido (renegociação, recuperação judicial). Um emissor com vencimento próximo e papéis com desconto merece atenção, mas o dado sozinho não prova dificuldade.",
      "eventos de crédito costumam aparecer antes no preço do que no rating. O monitor ajuda a encontrar onde olhar primeiro.",
    );
  }

  // ---------------------------------------------------------- 6. indicadores dos emissores
  if ((EM.linhas || []).length) {
    const s = secao(
      "Indicadores financeiros dos emissores do IDA",
      `Demonstrações financeiras padronizadas (DFP) entregues à CVM, consolidadas, dos emissores do IDA que são companhias abertas não financeiras e foram achados no cadastro (pelo nome ou por apelido): ${EM.n_casados} emissores, ${erN(EM.pct_valor_casado, 0)}% do valor do índice. Cálculo do site.`,
    );
    tabela(
      s,
      [
        "Emissor",
        "Setor",
        "Exercício",
        "Debêntures no IDA (R$ bi)",
        "Dívida líquida (R$ bi)",
        "Dívida líquida / PL",
        "Dívida líquida / EBIT",
        "EBIT / despesas financeiras",
      ],
      EM.linhas.map((r) => [r[0], r[1], String(r[2]), erN(r[3], 2), erN(r[4], 2), erN(r[5], 2), erN(r[6], 1), erN(r[7], 1)]),
    );
    leitura(
      s,
      `Mediana de dívida líquida sobre EBIT: ${erN(EM.mediana_dl_ebit, 1)} vezes; mediana da cobertura (EBIT sobre despesas financeiras): ${erN(EM.mediana_cobertura, 1)} vezes. Bancos, sociedades de propósito específico e empresas sem demonstrações na CVM não entram aqui.`,
    );
    cpNota(s, "emissores");
    explica(
      s,
      "dívida líquida sobre EBIT mostra quantos anos de lucro operacional pagariam a dívida; cobertura mostra quantas vezes o lucro operacional paga os juros. Números altos de alavancagem e baixos de cobertura indicam mais risco. O EBIT da DFP não é o EBITDA que as empresas divulgam, e os critérios mudam entre setores.",
      "o spread deveria refletir a saúde financeira do emissor. Comparar os dois ajuda a ver papéis que pagam pouco para o risco ou muito para um emissor sólido.",
    );
  }

  // ---------------------------------------------------------- 7. exterior
  const OA = XT.oas || {};
  if (Object.keys(OA).length || (XT.moodys || {}).linhas) {
    const s = secao(
      "Crédito corporativo nos EUA e em emergentes",
      "Spreads ajustados por opção (OAS) dos índices ICE BofA, em p.p. sobre Treasuries (FRED; a série gratuita cobre só os últimos 3 anos); Moody's Baa e Aaa desde 1986 (FRED: DBAA, DAAA) e pesquisa do Fed com bancos sobre condições de crédito (SLOOS).",
    );
    est.oav = est.oav || "geral";
    const grupos = {
      geral: ["BAMLC0A0CM", "BAMLH0A0HYM2", "BAMLEMCBPIOAS", "BAMLEMRLCRPILAOAS"],
      rating: ["BAMLC0A1CAAA", "BAMLC0A2CAA", "BAMLC0A3CA", "BAMLC0A4CBBB"],
      hy: ["BAMLH0A1HYBB", "BAMLH0A2HYB", "BAMLH0A3HYC"],
    };
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      erGrafico(
        box,
        est,
        "oaP",
        grupos[est.oav]
          .filter((c) => OA[c])
          .map((c, i) => ({nome: OA[c].nome, cor: COR[i % COR.length], largura: 2, pts: erPar(OA[c].serie)})),
        {regiaoMarcos: "mundo", aria: "Spreads de crédito corporativo", fTip: (v) => `${erN(v, 2)} p.p.`, fy: (v) => erN(v, 1)},
        "99",
      );
    };
    selectEm(
      s,
      "Mostrar",
      [
        ["geral", "Grau de investimento, high yield e emergentes"],
        ["rating", "Grau de investimento por rating"],
        ["hy", "High yield por rating"],
      ],
      est.oav,
      (k) => {
        est.oav = k;
        des();
      },
    );
    s.appendChild(box);
    des();
    tabela(
      s,
      ["Índice", "Último", "Data", "Percentil desde o início da série"],
      Object.values(OA).map((o) => [o.nome, `${erN(o.valor, 2)} p.p.`, fd(o.data), cpPerc(o.percentil)]),
    );
    if ((XT.curva_prazo || []).length) {
      s.appendChild(el("p", {class: "sub", text: "Grau de investimento por prazo: OAS hoje e um ano antes, p.p."}));
      tabela(
        s,
        ["Prazo", "Hoje", "Um ano antes"],
        XT.curva_prazo.map((r) => [r[1], erN(r[2], 2), erN(r[3], 2)]),
      );
    }
    const MO = XT.moodys || {};
    if ((MO.linhas || []).length) {
      s.appendChild(
        el("p", {
          class: "sub",
          text: `Moody's: Baa menos Aaa e Baa menos Treasury de 10 anos, média mensal, p.p. (desde ${mesAno(MO.desde)})`,
        }),
      );
      erGrafico(
        s,
        est,
        "moP",
        [
          {nome: "Baa − Aaa", cor: COR[0], largura: 2, pts: erSer(MO, "baa_aaa")},
          {nome: "Baa − Treasury 10 anos", cor: COR[2], largura: 1.5, pts: erSer(MO, "baa_t10")},
        ],
        {regiaoMarcos: "mundo", aria: "Spreads de crédito da Moody's", fTip: (v) => `${erN(v, 2)} p.p.`},
        "99",
      );
      leitura(
        s,
        `A diferença entre Baa e Aaa estava em ${erN(MO.ultimo, 2)} p.p., percentil ${cpPerc(MO.percentil)} desde ${mesAno(MO.desde)}.`,
      );
    }
    const SL = XT.sloos || {};
    if (Object.keys(SL).length) {
      s.appendChild(
        el("p", {
          class: "sub",
          text: "Bancos que apertaram as condições de crédito para empresas, saldo líquido em % (Fed, SLOOS, trimestral)",
        }),
      );
      erGrafico(
        s,
        est,
        "slP",
        Object.values(SL).map((o, i) => ({nome: o.nome, cor: COR[i % COR.length], largura: 2, pts: erPar(o.serie)})),
        {regiaoMarcos: "mundo", aria: "Condições de crédito dos bancos americanos", fTip: (v) => gmSinal(v, 1, "%"), zero: "sempre"},
        "99",
      );
    }
    cpNota(s, "exterior");
    explica(
      s,
      "OAS é o spread sobre Treasuries depois de descontar o valor das opções embutidas (como o direito do emissor de resgatar antes). High yield são empresas abaixo do grau de investimento. Na SLOOS, saldo positivo indica mais bancos apertando do que afrouxando; aperto forte costuma anteceder desaceleração.",
      "o crédito americano é o termômetro mais acompanhado do apetite global por risco. Quando os spreads lá abrem, o custo de captação de empresas brasileiras no exterior e o fluxo para emergentes tendem a piorar.",
    );
  }

  // ---------------------------------------------------------- 8. ciclo no Brasil
  if ((CI.linhas || []).length) {
    const s = secao(
      "Ciclo do crédito no Brasil: inadimplência, juros, atividade e prêmio",
      "Inadimplência das empresas no crédito livre e direcionado (Banco Central, SGS 21083), Selic meta (432), IBC-Br em 12 meses (24364) e prêmio do IDA-DI sobre o CDI em 12 meses (ANBIMA). Mensal; correlações calculadas pelo site.",
    );
    est.civ = est.civ || "inad";
    const box = el("div");
    const op = {
      inad: [
        ["inad_pj", "Inadimplência PJ (%)", COR[0]],
        ["premio_ida_di", "Prêmio do IDA-DI sobre o CDI em 12 meses (p.p.)", COR[2]],
      ],
      juros: [
        ["selic", "Selic meta (%)", COR[1]],
        ["ibc_12m", "IBC-Br em 12 meses (%)", COR[3]],
      ],
    };
    const des = () => {
      box.replaceChildren();
      erGrafico(
        box,
        est,
        "ciP",
        op[est.civ].map(([k, n, c]) => ({nome: n, cor: c, largura: 2, pts: erSer(CI, k)})),
        {aria: "Ciclo do crédito no Brasil", fTip: (v) => erN(v, 2), zero: true},
        "10",
      );
    };
    selectEm(
      s,
      "Mostrar",
      [
        ["inad", "Inadimplência e prêmio do crédito"],
        ["juros", "Selic e atividade"],
      ],
      est.civ,
      (k) => {
        est.civ = k;
        des();
      },
    );
    s.appendChild(box);
    des();
    if ((CI.correlacoes || []).length)
      tabela(
        s,
        ["Relação", "Correlação", "Meses", "Desde"],
        CI.correlacoes.map((r) => [r.par, erN(r.corr, 2), String(r.n), mesAno(r.desde + "-01")]),
      );
    const U = CI.ultimo || {};
    if (U.inad_pj != null)
      leitura(
        s,
        `Em ${mesAno(U.data)}, a inadimplência das empresas estava em ${erN(U.inad_pj, 2)}%, percentil ${cpPerc(U.percentil)} da série. A tabela mostra a correlação no mesmo mês: perto de 1, as duas variáveis andam juntas; perto de zero, não há relação linear no período.`,
      );
    explica(
      s,
      "juros altos encarecem a dívida das empresas e, com alguns meses de atraso, aumentam a inadimplência. Spreads costumam abrir quando o mercado antecipa esse movimento, e às vezes também depois de cortes de juros, se os cortes vierem por causa de uma economia fraca. A correlação mede só relação linear no mesmo mês, não causa.",
      "ajuda a situar o crédito privado no ciclo: inadimplência subindo com spreads ainda apertados é um sinal de que o mercado pode estar cobrando pouco pelo risco.",
    );
  }

  // ---------------------------------------------------------- 9. simulador
  {
    const s = secao(
      "Simulador educacional de perda esperada",
      "Perda esperada = probabilidade de default (PD) × perda em caso de default (LGD) × exposição (EAD). Todos os números são hipotéticos e escolhidos por você; o site não estima a probabilidade de default de nenhuma empresa.",
    );
    cpSimulador(s, est);
    cpNota(s, "simulador");
    explica(
      s,
      "a perda esperada é a média de longo prazo; o spread precisa cobrir pelo menos isso para o investidor não perder dinheiro em média. A perda num ano ruim vem do modelo de um fator de Vasicek, o mesmo da regulação bancária de Basileia: quanto maior a correlação entre os emissores, maior a chance de vários quebrarem juntos.",
      "um spread pode parecer alto e ainda assim não pagar o risco, se a PD ou a perda em caso de default forem maiores do que o investidor imagina. O simulador ajuda a ligar o spread a esses números.",
    );
  }

  // ---------------------------------------------------------- entenda, fontes, limitações
  if ((CF.entenda || []).length) {
    const s = secao("Entenda: crédito privado", "Conceitos para ler os dados desta aba. Clique em cada tema.");
    CF.entenda.forEach((t) =>
      s.appendChild(
        el(
          "details",
          {class: "explica", id: "cp-" + t.id},
          el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
          el("p", {text: t.texto}),
          t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
        ),
      ),
    );
  }
  {
    const s = secao(
      "Fontes, limitações e referências do crédito privado",
      "Situação de cada fonte, o que ainda falta e as referências de método.",
    );
    const rc = recolhe("Ver fontes, limitações e referências");
    s.appendChild(rc);
    if ((CF.fontes || []).length)
      tabela(
        rc,
        ["Fonte", "O que traz", "Situação", "Endereço"],
        CF.fontes.map((f) => [
          f.nome,
          f.conteudo + (f.motivo ? `. ${f.motivo}` : ""),
          f.status,
          f.url ? el("a", {href: f.url, target: "_blank", rel: "noopener", text: f.url.replace(/^https?:\/\//, "").slice(0, 48)}) : "–",
        ]),
      );
    if ((CF.limitacoes || []).length) {
      rc.appendChild(el("p", {}, el("b", {text: "Limitações"})));
      rc.appendChild(el("ul", {}, ...CF.limitacoes.map((t) => el("li", {text: t}))));
    }
    if ((CF.referencias || []).length) {
      rc.appendChild(el("p", {}, el("b", {text: "Referências"})));
      rc.appendChild(
        el(
          "ul",
          {},
          ...CF.referencias.map((r) => {
            const m = /^(.*?)\s*(https:\/\/\S+)$/.exec(r);
            return el("li", {}, m ? m[1] + " " : r, m ? el("a", {href: m[2], target: "_blank", rel: "noopener", text: m[2]}) : null);
          }),
        ),
      );
    }
  }
  icones();
}
