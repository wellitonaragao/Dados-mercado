// ---------------- página Exterior: Global Macro – EUA detalhado, fiscal americano e comparação entre economias (etapa 07; dados de scripts/contas/global_painel.py)
const GM = D.gm || {};
const gmNota = (s, k) => {
  const t = ((GM.cfg || {}).notas || {})[k];
  if (t) s.appendChild(el("p", {class: "nota", text: t}));
};
const gmSinal = (v, k = 1, suf = "") => (v == null ? "–" : L.format(`+,.${k}f`)(v) + suf);
function gmCalor(s, CP) {
  // Cada coluna é colorida pela posição do país entre os 10 (mais escuro = valor mais alto). A cor não diz se é bom ou ruim.
  const cols = CP.colunas || [],
    linhas = CP.tabela || [];
  const pos = {};
  cols.forEach((c) => {
    const vs = linhas
      .map((l) => (l.celulas[c.id] || [])[1])
      .filter((v) => v != null)
      .sort((a, b) => a - b);
    pos[c.id] = (v) => (vs.length < 2 ? 0.5 : vs.filter((x) => x < v).length / (vs.length - 1));
  });
  const fmt = (c, v) => (c.unidade.includes("US$") ? erN(v, 0) : erN(v, 1));
  const tb = el("tbody");
  linhas.forEach((l) => {
    const tr = el("tr", {}, el("td", {class: "rot"}, l.nome));
    cols.forEach((c) => {
      const cel = l.celulas[c.id],
        v = cel ? cel[1] : null;
      const td = el("td", {text: v == null ? "" : fmt(c, v)});
      if (v != null) {
        const a = 0.12 + 0.6 * pos[c.id](v);
        td.style.background = ESCURO() ? `rgba(96,165,250,${(a * 0.7).toFixed(3)})` : `rgba(29,99,181,${a})`;
        td.style.color = ESCURO() ? "#F2F6FA" : "#0B1724"; // texto escuro no claro: contraste ≥ 5 até a célula mais escura
        td.title = `${l.nome} · ${c.nome} (${c.unidade}, ${c.fonte}): ${fmt(c, v)} em ${mesAno(cel[0])}`;
      } else td.title = `${l.nome} · ${c.nome}: sem dado nesta fonte`;
      tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  const th = (c) => el("th", {title: `${c.nome} (${c.unidade}) · ${c.fonte}`}, c.nome, el("br"), el("small", {text: c.unidade}));
  s.appendChild(
    el(
      "div",
      {class: "tabela-wrap"},
      el("table", {class: "calor"}, el("thead", {}, el("tr", {}, el("th", {text: ""}), ...cols.map(th))), tb),
    ),
  );
}
// Projeções do Fed (SEP) contra os futuros, inflação subjacente e risco geopolítico (dados de scripts/contas/extra_painel.py).
function gmProjecoesFed(est) {
  const P = (GM.extra || {}).sep;
  if (!P || !(P.tabela || []).length) return;
  const s = secao(
    "Projeções do Fed contra o mercado",
    `Mediana das projeções dos dirigentes do Fed (Summary of Economic Projections, via FRED) publicada em ${fd(P.ultima)}. A linha dos futuros é a taxa que os contratos de Fed funds de dezembro indicavam${P.futuros_data ? " em " + fd(P.futuros_data) : ""}.`,
  );
  const c = (v) => (v == null ? "–" : erN(v, 2));
  const linhasT = P.tabela.slice();
  if ((P.mercado || []).some((v) => v != null)) linhasT.splice(1, 0, ["Futuros de Fed funds, dezembro (%)", ...P.mercado]);
  tabela(
    s,
    ["Variável", ...P.anos.map(String)],
    linhasT.map(([n, ...v]) => [n, ...v.map(c)]),
  );
  if (P.longo_prazo != null)
    s.appendChild(
      el("p", {
        class: "nota",
        text: `Fed funds no longo prazo: ${erPct(P.longo_prazo)}, a estimativa dos próprios dirigentes para a taxa neutra.`,
      }),
    );
  const degraus = []; // a projeção vale até a publicação seguinte
  (P.fed_alvo || []).forEach(([dd, v], i) => {
    const fim =
      i + 1 < P.fed_alvo.length ? d3.utcDay.offset(pData(P.fed_alvo[i + 1][0]), -1) : P.futuros_data ? pData(P.futuros_data) : pData(dd);
    degraus.push({x: pData(dd), y: v}, {x: fim, y: v});
  });
  const mk = erPar(P.mercado_alvo);
  if (degraus.length || mk.length) {
    s.appendChild(
      el("p", {class: "sub", text: `Fim de ${P.alvo}: o que o Fed projetava em cada publicação e o que os futuros indicavam, % ao ano`}),
    );
    erGrafico(
      s,
      est,
      "sep",
      [
        {nome: "Projeção do Fed", cor: COR[0], largura: 2.5, pts: degraus},
        {nome: "Futuros de dezembro", cor: COR[1], pts: mk},
      ],
      {aria: "Projeção do Fed contra futuros", fTip: (v) => f2(v) + "%"},
      "3",
    );
  }
  const i = P.anos.indexOf(P.alvo),
    fedV = (P.tabela[0] || [])[i + 1],
    mkV = (P.mercado || [])[i];
  if (fedV != null && mkV != null) {
    const dif = mkV - fedV;
    leitura(
      s,
      `Para o fim de ${P.alvo}, a mediana do Fed é ${erPct(fedV)} e os futuros indicam ${erPct(mkV)}: ${Math.abs(dif) < 0.125 ? "mercado e Fed estão praticamente alinhados." : dif > 0 ? `o mercado espera juros ${erN(dif, 2)} ponto acima do que o Fed projeta.` : `o mercado espera juros ${erN(-dif, 2)} ponto abaixo do que o Fed projeta.`}`,
    );
  }
  explica(
    s,
    "cada dirigente informa onde acha que a taxa deve estar no fim de cada ano; a mediana é o ponto do meio. A comparação é aproximada: o futuro reflete a média da taxa efetiva no mês de dezembro, inclui prêmio de risco, e o Fed projeta o meio da faixa no fim do ano.",
    "quando o mercado precifica um caminho diferente do projetado pelo Fed, um dos dois vai ter de se ajustar, e o ajuste costuma mexer nos Treasuries, no dólar e, por tabela, no real.",
  );
}
function gmNucleos(est) {
  const N = (GM.extra || {}).nucleos;
  if (!N) return;
  const s = secao(
    "Inflação subjacente e salários nos EUA",
    "Variação em 12 meses, em %, de cinco medidas do núcleo da inflação e do custo do emprego com salários no setor privado (trimestral). BLS e BEA; mediana do Fed de Cleveland, preços rígidos do Fed de Atlanta e média aparada do Fed de Dallas, via FRED. A mediana em 12 meses é o acumulado das taxas mensais, calculado pelo site.",
  );
  const defs = [
    ["cpi_nucleo", "Núcleo do CPI", COR[0]],
    ["pce_nucleo", "Núcleo do PCE", COR[1]],
    ["mediana", "CPI mediano", COR[2]],
    ["rigidos", "Núcleo de preços rígidos", COR[3]],
    ["aparada", "PCE de média aparada", COR[4]],
    ["salarios", "Salários (custo do emprego)", CINZA],
  ];
  const ser = defs.map(([k, nome, cor]) => ({nome, cor, tracejada: k === "salarios", pts: erSer(N, k)})).filter((o) => o.pts.length);
  erGrafico(s, est, "nucleosEUA", ser, {aria: "Núcleos de inflação e salários nos EUA", fTip: (v) => f2(v) + "%", zero: true}, "5");
  const ult = defs.map(([k, nome]) => [nome, erUlt(erSer(N, k))]).filter(([, u]) => u);
  tabela(
    s,
    ["Medida", "Último dado", "12 meses (%)"],
    ult.map(([n, u]) => [n, mesAno(u.d), erN(u.y, 2)]),
  );
  const infl = ult.filter(([n]) => !n.startsWith("Salários")).map(([, u]) => u.y);
  if (infl.length >= 3)
    leitura(
      s,
      `As medidas de núcleo vão de ${erPct(Math.min(...infl))} a ${erPct(Math.max(...infl))} em 12 meses, contra a meta de 2% do Fed (definida para o PCE cheio). ${Math.min(...infl) > 2.5 ? "Todas estão acima de 2,5%: a pressão é espalhada." : Math.max(...infl) < 2.5 ? "Todas estão abaixo de 2,5%." : "Elas discordam sobre o quanto a pressão é espalhada."}`,
    );
  explica(
    s,
    "cada medida limpa o ruído de um jeito: tirar alimentos e energia, olhar o item do meio da distribuição, cortar os extremos ou acompanhar só preços que mudam pouco. Quando todas apontam na mesma direção, o sinal é mais firme.",
    "o Fed reage à inflação persistente, não a um preço isolado; salários rodando muito acima de 3,5% tendem a dificultar a volta à meta, porque pesam nos serviços.",
  );
}
function gmRiscoGeopolitico(est) {
  const G = (GM.extra || {}).gpr;
  if (!G || !G.diario) return;
  const s = secao(
    "Risco geopolítico (índice GPR)",
    "Índice de Caldara e Iacoviello: proporção de notícias sobre tensões, ameaças e conflitos em grandes jornais (1985 a 2019 = 100). O gráfico diário usa média de 30 dias; o do Brasil é mensal. Fonte: matteoiacoviello.com/gpr.htm, licença Creative Commons com crédito aos autores.",
  );
  erGrafico(
    s,
    est,
    "gpr",
    [
      {nome: "Índice geral", cor: COR[0], largura: 2.5, pts: erSer(G.diario, "gpr")},
      {nome: "Ameaças", cor: COR[1], pts: erSer(G.diario, "ameacas")},
      {nome: "Atos", cor: COR[3], pts: erSer(G.diario, "atos")},
    ],
    {aria: "Índice de risco geopolítico, média de 30 dias", fTip: (v) => erN(v, 0)},
    "5",
  );
  if (G.ultimo)
    leitura(
      s,
      `Em ${fd(G.ultimo[0])}, a média de 30 dias era ${erN(G.ultimo[2], 0)}, contra ${erN(G.ultimo[3], 0)} na média desde 1985: risco ${G.ultimo[2] > G.ultimo[3] * 1.25 ? "claramente acima" : G.ultimo[2] < G.ultimo[3] * 0.8 ? "abaixo" : "perto"} do normal da série.`,
    );
  if (G.mensal) {
    s.appendChild(el("p", {class: "sub", text: "Brasil: parcela das notícias que citam risco geopolítico ligado ao país, em %, mensal"}));
    erGrafico(
      s,
      est,
      "gprBR",
      [{nome: "Brasil", cor: COR[2], pts: erSer(G.mensal, "brasil")}],
      {aria: "Risco geopolítico do Brasil", fy: f2, fTip: (v) => f2(v) + "%"},
      "10",
    );
  }
  explica(
    s,
    "o índice conta notícias, não mede preço: sobe quando a imprensa fala mais de guerra, sanções e terrorismo. É preliminar no dia e pode ser revisado.",
    "ajuda a separar um movimento de petróleo, ouro ou dólar de origem geopolítica de um movimento explicado pela economia. Não prova causa.",
  );
}
function visaoGlobal(d) {
  const est = ESTADO.gm || (ESTADO.gm = {});
  const EU = GM.eua || {},
    FI = GM.fiscal || {},
    CP = GM.comparacoes || {},
    CF = GM.cfg || {};
  if (!EU.curtos && !FI.divida_tri) {
    const s0 = secao("Global Macro", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados de economia global nesta versão da página.");
    return;
  }
  const fe = (EU.fed_decisoes || []).slice(-1)[0],
    CU = EU.curva_ultimos || {},
    cn = erUlt(erSer(EU.inflacao_12m, "cpi_nucleo")),
    pn = erUlt(erSer(EU.inflacao_12m, "pce_nucleo"));
  const dp = erUlt(erSer(FI.divida_pib, "total")),
    df = erUlt(erSer(FI.mts_pib, "deficit"));
  cartoes([
    {
      rot: fe ? `Meta do Fed – desde ${fd(fe[0])}` : "Meta do Fed",
      val: fe ? (fe[1] === fe[2] ? erPct(fe[1]) : `${erN(fe[1], 2)}–${erPct(fe[2])}`) : "–",
      var: fe ? `última mudança: ${gmSinal(fe[3], 0, " bps")}` : "",
      serie: erSer(EU.curtos, "hi")
        .slice(-500)
        .map((p) => p.y),
    },
    {
      rot: CU.n10 ? `Treasury 10 anos – ${fd(CU.n10[0])}` : "Treasury 10 anos",
      val: CU.n10 ? erPct(CU.n10[1]) : "–",
      var: CU.r10 && CU.b10 ? `juro real (TIPS) ${erPct(CU.r10[1])} + inflação implícita ${erPct(CU.b10[1])}` : "",
      serie: erSer(EU.curva_mensal, "n10")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: cn ? `Núcleo do CPI em 12 meses – ${mesAno(cn.d)}` : "Núcleo do CPI",
      val: erPct(cn && cn.y),
      var: pn ? `núcleo do PCE: ${erPct(pn.y)} em ${mesAno(pn.d)} (a meta do Fed é 2% no PCE)` : "",
      serie: erSer(EU.inflacao_12m, "cpi_nucleo")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: dp ? `Dívida americana total – ${mesAno(dp.d)}` : "Dívida americana",
      val: dp ? erPct(dp.y, 0) + " do PIB" : "–",
      var: df ? `déficit em 12 meses: ${erPct(df.y, 1)} do PIB (${mesAno(df.d)})` : "",
      serie: erSer(FI.divida_pib, "total")
        .slice(-36)
        .map((p) => p.y),
    },
  ]);

  // ---------------------------------------------------------- 1. Fed e juros curtos
  if (EU.curtos) {
    const s = secao(
      "Fed: decisões do FOMC, Fed funds e SOFR",
      "Banda da meta dos Fed funds, taxa efetiva (DFF) e SOFR, em % ao ano, diárias (FRED: DFEDTARL, DFEDTARU, DFF e SOFR, do Fed de Nova York). Cada degrau da banda é uma decisão do FOMC.",
    );
    erGrafico(
      s,
      est,
      "curtos",
      [
        {nome: "Teto da meta", cor: CINZA, tracejada: true, pts: erSer(EU.curtos, "hi")},
        {nome: "Piso da meta", cor: CINZA, tracejada: true, pts: erSer(EU.curtos, "lo")},
        {nome: "Fed funds efetiva", cor: COR[0], largura: 2, pts: erSer(EU.curtos, "dff")},
        {nome: "SOFR", cor: COR[2], pts: erSer(EU.curtos, "sofr")},
      ],
      {aria: "Meta do Fed, Fed funds efetiva e SOFR", fTip: (v) => f2(v) + "%"},
      "3",
    );
    // a tabela das últimas mudanças da meta saiu em 18/12/2026: repetia os degraus da banda no gráfico; a leitura abaixo traz a meta atual e a data
    const sd = erUlt(erSer(EU.sofr_menos_dff, "bps"));
    if (fe)
      leitura(
        s,
        `A meta do Fed está em ${fe[1] === fe[2] ? erPct(fe[1]) : `${erN(fe[1], 2)} a ${erPct(fe[2])}`} desde ${fd(fe[0])}. ${sd ? `Em ${fd(sd.d)}, a SOFR estava ${erN(Math.abs(sd.y), 0)} pontos-base ${sd.y >= 0 ? "acima" : "abaixo"} da Fed funds efetiva${Math.abs(sd.y) >= 10 ? ", diferença grande, que costuma indicar aperto de liquidez no mercado de compromissadas." : ", diferença pequena, sem sinal de aperto de liquidez."}` : ""}`,
      );
    if (EU.sofr_menos_dff) {
      s.appendChild(el("p", {class: "sub", text: "SOFR menos Fed funds efetiva, em pontos-base"}));
      erGrafico(
        s,
        est,
        "sofrdff",
        [{nome: "SOFR − Fed funds", cor: COR[3], pts: erSer(EU.sofr_menos_dff, "bps")}],
        {aria: "Diferença entre SOFR e Fed funds", fTip: (v) => f1(v) + " bps", zero: true},
        "3",
      );
    }
    gmNota(s, "fed");
    explica(
      s,
      "a meta é decidida nas reuniões do FOMC, oito por ano. A Fed funds efetiva fica dentro da banda; a SOFR mede o custo das compromissadas com Treasuries e costuma andar junto. Quando a SOFR se afasta para cima, falta caixa no sistema.",
      "a taxa do Fed é o custo do dinheiro em dólar e serve de base para os juros do mundo todo, inclusive para o diferencial de juros que mexe com o real.",
    );
  }

  gmProjecoesFed(est);

  // ---------------------------------------------------------- 2. curva nominal, real e implícita
  if (EU.curva_mensal) {
    const C = EU.curva_mensal;
    const s = secao(
      "Curva americana: Treasuries, TIPS e inflação implícita",
      "Médias mensais, em % ao ano (FRED: DGS2, DGS5, DGS10, DGS30; TIPS DFII5, DFII10, DFII30; inflação implícita T5YIE, T10YIE e T5YIFR; a de 30 anos é DGS30 − DFII30, cálculo do site). A tabela usa o último dia disponível.",
    );
    est.curva = est.curva || "nominal";
    const box = el("div");
    const series = {
      nominal: [
        ["n2", "2 anos"],
        ["n5", "5 anos"],
        ["n10", "10 anos"],
        ["n30", "30 anos"],
      ],
      real: [
        ["r5", "TIPS 5 anos"],
        ["r10", "TIPS 10 anos"],
        ["r30", "TIPS 30 anos"],
      ],
      implicita: [
        ["b5", "Implícita 5 anos"],
        ["b10", "Implícita 10 anos"],
        ["b30", "Implícita 30 anos"],
        ["f5y5y", "5 anos daqui a 5"],
      ],
    };
    const des = () => {
      box.replaceChildren();
      erGrafico(
        box,
        est,
        "curvaP",
        series[est.curva].map(([k, n], i) => ({
          nome: n,
          cor: COR[i],
          largura: k === "n10" || k === "r10" || k === "b10" ? 2.5 : 1.5,
          pts: erSer(C, k),
        })),
        {aria: "Curva americana", fTip: (v) => f2(v) + "%", zero: est.curva === "real"},
        "10",
      );
    };
    selectEm(
      s,
      "Curva",
      [
        ["nominal", "Nominal (Treasuries)"],
        ["real", "Real (TIPS)"],
        ["implicita", "Inflação implícita"],
      ],
      est.curva,
      (k) => {
        est.curva = k;
        des();
      },
    );
    s.appendChild(box);
    des();
    const u = (k) => (CU[k] ? CU[k][1] : null);
    tabela(
      s,
      ["Prazo", "Nominal", "Real (TIPS)", "Inflação implícita"],
      [
        ["5 anos", "n5", "r5", "b5"],
        ["10 anos", "n10", "r10", "b10"],
        ["30 anos", "n30", "r30", "b30"],
      ].map(([p, a, b, c]) => [p, erPct(u(a)), erPct(u(b)), erPct(u(c))]),
    );
    const n2 = u("n2"),
      n10 = u("n10");
    if (n2 != null && n10 != null)
      leitura(
        s,
        `No último dado, o Treasury de 10 anos pagava ${erPct(n10)} e o de 2 anos ${erPct(n2)}: a curva está ${n10 < n2 ? "invertida (longo abaixo do curto), sinal de que o mercado espera juros menores à frente" : n10 - n2 < 0.25 ? "quase plana" : "positivamente inclinada"}. ${u("r10") != null ? `Dos ${erPct(n10)}, ${erPct(u("r10"))} são juro real e ${erPct(u("b10"))} inflação implícita.` : ""}${u("f5y5y") != null ? ` A inflação implícita de 5 anos daqui a 5 estava em ${erPct(u("f5y5y"))}.` : ""}`,
      );
    gmNota(s, "curva");
    explica(
      s,
      "nominal = real + inflação implícita (aproximadamente). Uma alta do juro nominal puxada pelo juro real costuma vir de juros esperados maiores ou de prêmio de prazo; puxada pela implícita, de expectativa ou risco de inflação. A diferença 10 anos − 2 anos mostra a inclinação.",
      "Treasuries são a taxa livre de risco de referência do mundo; o prêmio de prazo (seção Risco e condições financeiras, na aba Mercados e economia global) e a decomposição real/implícita ajudam a entender por que os juros longos se movem.",
    );
  }

  // ---------------------------------------------------------- 3. CPI x PCE
  if (EU.inflacao_12m) {
    const s = secao(
      "Inflação americana: CPI contra PCE",
      "Variação em 12 meses e média de 3 meses anualizada, em % (BLS: CPIAUCSL e CPILFESL; BEA: PCEPI e PCEPILFE, via FRED, com ajuste sazonal). Cálculos do site.",
    );
    est.inf = est.inf || "12";
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      const T = est.inf === "12" ? EU.inflacao_12m : EU.inflacao_3m;
      erGrafico(
        box,
        est,
        "infP",
        [
          {nome: "CPI", cor: COR[0], pts: erSer(T, "cpi")},
          {nome: "Núcleo do CPI", cor: COR[0], tracejada: true, pts: erSer(T, "cpi_nucleo")},
          {nome: "PCE", cor: COR[1], pts: erSer(T, "pce")},
          {nome: "Núcleo do PCE", cor: COR[1], tracejada: true, largura: 2.5, pts: erSer(T, "pce_nucleo")},
          {nome: "Meta do Fed (2%)", cor: CINZA, tracejada: true, pts: erSer(T, "pce").map((o) => ({...o, y: 2}))},
        ],
        {aria: "CPI e PCE", fTip: (v) => f2(v) + "%", zero: true},
        "5",
      );
    };
    selectEm(
      s,
      "Medida",
      [
        ["12", "12 meses"],
        ["3", "3 meses anualizada"],
      ],
      est.inf,
      (k) => {
        est.inf = k;
        des();
      },
    );
    s.appendChild(box);
    des();
    const c3 = erUlt(erSer(EU.inflacao_3m, "cpi_nucleo")),
      p3 = erUlt(erSer(EU.inflacao_3m, "pce_nucleo"));
    if (cn)
      leitura(
        s,
        `O núcleo do CPI acumulava ${erPct(cn.y)} em 12 meses até ${mesAno(cn.d)}${c3 ? `, e o ritmo dos últimos 3 meses, anualizado, era ${erPct(c3.y)}: ${c3.y > cn.y + 0.3 ? "aceleração recente" : c3.y < cn.y - 0.3 ? "desaceleração recente" : "ritmo parecido com o de 12 meses"}` : ""}. ${pn ? `O núcleo do PCE, medida usada pelo Fed, estava em ${erPct(pn.y)} em ${mesAno(pn.d)}${p3 ? ` (${erPct(p3.y)} no ritmo de 3 meses)` : ""}.` : ""}`,
      );
    gmNota(s, "inflacao");
    explica(
      s,
      "a linha de 2% é a meta do Fed, definida para o PCE cheio. O CPI costuma ficar acima do PCE porque dá mais peso a habitação; os núcleos excluem alimentos e energia.",
      "o Fed decide olhando o PCE; o mercado reage na hora ao CPI, que sai antes. A diferença entre os dois ajuda a antecipar o PCE.",
    );
  }

  gmNucleos(est);

  // ---------------------------------------------------------- 4. trabalho
  if (EU.trabalho) {
    const s = secao(
      "Mercado de trabalho: JOLTS, pedidos de demissão e salários",
      "Vagas abertas por desempregado, taxa de pedidos de demissão (quits, % do emprego) e salário médio por hora em 12 meses, em % (BLS: JTSJOL, UNEMPLOY, JTSQUR e CES0500000003, via FRED). No segundo gráfico, níveis em milhões.",
    );
    erGrafico(
      s,
      est,
      "trab",
      [
        {nome: "Vagas por desempregado", cor: COR[0], largura: 2.5, pts: erSer(EU.trabalho, "vagas_por_desempregado")},
        {nome: "Pedidos de demissão (%)", cor: COR[2], pts: erSer(EU.trabalho, "quits")},
        {nome: "Salário/hora em 12 meses (%)", cor: COR[3], pts: erSer(EU.trabalho, "salario_12m")},
      ],
      {aria: "JOLTS e salários", fTip: (v) => f2(v)},
      "10",
    );
    if (EU.jolts_nivel) {
      s.appendChild(el("p", {class: "sub", text: "Vagas abertas, contratações e desempregados, em milhões"}));
      erGrafico(
        s,
        est,
        "jolts",
        [
          {nome: "Vagas abertas", cor: COR[0], pts: erSer(EU.jolts_nivel, "vagas")},
          {nome: "Contratações", cor: COR[1], pts: erSer(EU.jolts_nivel, "contratacoes")},
          {nome: "Desempregados", cor: CINZA, tracejada: true, pts: erSer(EU.jolts_nivel, "desempregados")},
        ],
        {aria: "JOLTS em milhões", fTip: (v) => f2(v) + " mi"},
        "10",
      );
    }
    const v = erUlt(erSer(EU.trabalho, "vagas_por_desempregado")),
      w = erUlt(erSer(EU.trabalho, "salario_12m"));
    if (v || w)
      leitura(
        s,
        `${v ? `Em ${mesAno(v.d)}, havia ${erN(v.y, 2)} vaga aberta por desempregado${v.y < 1 ? ": menos vagas que desempregados, mercado mais folgado." : ": mais vagas que desempregados, mercado ainda apertado."} ` : ""}${w ? `O salário médio por hora subia ${erPct(w.y, 1)} em 12 meses até ${mesAno(w.d)}.` : ""}`,
      );
    gmNota(s, "trabalho");
    explica(
      s,
      "mais vagas por desempregado e mais pedidos de demissão indicam um mercado de trabalho apertado, em que as pessoas trocam de emprego com facilidade e os salários sobem mais. O desemprego e o payroll estão na seção Economia americana, na aba Mercados e economia global.",
      "salários são o principal custo dos serviços; um mercado de trabalho apertado dificulta a queda da inflação de serviços e mantém o Fed cauteloso.",
    );
  }

  // ---------------------------------------------------------- 5. atividade
  if (EU.atividade_12m) {
    const s = secao(
      "Atividade e crédito: consumo, produção e empréstimos",
      "Variação em 12 meses, em % (BEA: consumo real PCEC96; Fed: produção industrial INDPRO, crédito comercial e industrial BUSLOANS e crédito ao consumidor TOTALSL; via FRED). No segundo gráfico, utilização da capacidade instalada (TCU, %).",
    );
    erGrafico(
      s,
      est,
      "ativ",
      [
        {nome: "Consumo real", cor: COR[0], largura: 2.5, pts: erSer(EU.atividade_12m, "consumo_real")},
        {nome: "Produção industrial", cor: COR[1], pts: erSer(EU.atividade_12m, "producao")},
        {nome: "Crédito a empresas", cor: COR[2], pts: erSer(EU.atividade_12m, "credito_empresas")},
        {nome: "Crédito ao consumidor", cor: COR[3], pts: erSer(EU.atividade_12m, "credito_consumidor")},
      ],
      {aria: "Atividade e crédito nos EUA em 12 meses", fTip: (v) => f1(v) + "%", zero: true},
      "10",
    );
    if (EU.capacidade) {
      s.appendChild(el("p", {class: "sub", text: "Utilização da capacidade instalada, % (Fed)"}));
      erGrafico(
        s,
        est,
        "tcu",
        [{nome: "Utilização da capacidade", cor: COR[4], pts: erSer(EU.capacidade, "tcu")}],
        {aria: "Utilização da capacidade", fTip: (v) => f1(v) + "%"},
        "10",
      );
    }
    const c = erUlt(erSer(EU.atividade_12m, "consumo_real")),
      p = erUlt(erSer(EU.atividade_12m, "producao"));
    if (c || p)
      leitura(
        s,
        `${c ? `O consumo real das famílias crescia ${erPct(c.y, 1)} em 12 meses até ${mesAno(c.d)}. ` : ""}${p ? `A produção industrial variava ${gmSinal(p.y, 1, "%")} até ${mesAno(p.d)}.` : ""}`,
      );
    gmNota(s, "atividade");
    explica(
      s,
      "consumo é cerca de dois terços do PIB americano; produção industrial e utilização da capacidade mostram o ciclo da indústria; crédito mostra se bancos e famílias estão expandindo ou se retraindo.",
      "um consumo forte mantém a demanda global por bens e commodities; crédito encolhendo costuma anteceder desaceleração.",
    );
  }

  // ---------------------------------------------------------- 6. TGA
  if (EU.tga) {
    const s = secao(
      "Caixa do Tesouro no Fed (TGA)",
      "Saldo da conta geral do Tesouro no Fed, em US$ bilhões, média de cada semana encerrada na quarta-feira (WTREGEN, FRED).",
    );
    erGrafico(
      s,
      est,
      "tga",
      [{nome: "TGA", cor: COR[0], pts: erSer(EU.tga, "tga")}],
      {aria: "Conta do Tesouro no Fed", fTip: (v) => erN(v, 0) + " bi"},
      "5",
    );
    const t = erUlt(erSer(EU.tga, "tga"));
    if (t) leitura(s, `Em ${fd(t.d)}, o Tesouro tinha US$ ${erN(t.y, 0)} bilhões no Fed.`);
    gmNota(s, "tga");
  }

  // ---------------------------------------------------------- 7. dívida
  if (FI.divida_tri) {
    const s = secao(
      "Dívida pública americana",
      "Dívida total e em poder do público, em US$ trilhões (Debt to the Penny, Tesouro) e em % do PIB nominal (PIB do BEA via FRED, cálculo do site).",
    );
    erGrafico(
      s,
      est,
      "div",
      [
        {nome: "Total", cor: COR[0], largura: 2.5, pts: erSer(FI.divida_tri, "total")},
        {nome: "Em poder do público", cor: COR[1], pts: erSer(FI.divida_tri, "publico")},
      ],
      {aria: "Dívida americana em trilhões", fTip: (v) => "US$ " + f2(v) + " tri"},
      "10",
    );
    if (FI.divida_pib) {
      s.appendChild(el("p", {class: "sub", text: "Em % do PIB"}));
      erGrafico(
        s,
        est,
        "divpib",
        [
          {nome: "Total", cor: COR[0], largura: 2.5, pts: erSer(FI.divida_pib, "total")},
          {nome: "Em poder do público", cor: COR[1], pts: erSer(FI.divida_pib, "publico")},
        ],
        {aria: "Dívida americana em % do PIB", fTip: (v) => f1(v) + "%"},
        "99",
      );
    }
    const U = FI.divida_ultima || {};
    if (U.total)
      leitura(
        s,
        `Em ${fd(U.data)}, a dívida total era de US$ ${erN(U.total, 2)} trilhões, dos quais US$ ${erN(U.publico, 2)} trilhões em poder do público${dp ? `, ou ${erPct(dp.y, 0)} do PIB no total` : ""}.`,
      );
    gmNota(s, "divida");
    explica(
      s,
      "a dívida em poder do público é a que o mercado precisa financiar; a diferença para o total são títulos que o próprio governo mantém em fundos, como o da Previdência. Não existe um nível de dívida/PIB que sirva de limite para todos os países: o que pesa é a trajetória, o custo dos juros e a demanda pelos títulos.",
      "mais dívida exige mais emissões, o que pode pressionar os juros longos americanos e, por tabela, os do mundo.",
    );
  }
  if (FI.mts_pib) {
    const s = secao(
      "Déficit, receitas e despesas em 12 meses",
      "Somas de 12 meses em % do PIB (Monthly Treasury Statement, Tesouro; PIB do BEA). A tabela traz os valores em US$ bilhões no último mês.",
    );
    erGrafico(
      s,
      est,
      "mts",
      [
        {nome: "Receitas", cor: COR[1], pts: erSer(FI.mts_pib, "receitas")},
        {nome: "Despesas", cor: COR[3], pts: erSer(FI.mts_pib, "despesas")},
        {nome: "Déficit", cor: COR[0], largura: 2.5, pts: erSer(FI.mts_pib, "deficit")},
      ],
      {aria: "Resultado fiscal americano em % do PIB", fTip: (v) => f1(v) + "%", zero: true},
      "10",
    );
    const r = erUlt(erSer(FI.mts_12m, "receitas")),
      dd = erUlt(erSer(FI.mts_12m, "despesas")),
      de = erUlt(erSer(FI.mts_12m, "deficit"));
    if (r)
      tabela(
        s,
        ["12 meses até " + mesAno(r.d), "US$ bilhões", "% do PIB"],
        [
          ["Receitas", erN(r.y, 0), erPct((erUlt(erSer(FI.mts_pib, "receitas")) || {}).y, 1)],
          ["Despesas", erN(dd.y, 0), erPct((erUlt(erSer(FI.mts_pib, "despesas")) || {}).y, 1)],
          ["Déficit", erN(de.y, 0), erPct(df && df.y, 1)],
        ],
      );
    if (df)
      leitura(
        s,
        `Nos 12 meses até ${mesAno(df.d)}, o governo americano gastou US$ ${erN(de.y, 0)} bilhões a mais do que arrecadou, ${erPct(df.y, 1)} do PIB.`,
      );
    gmNota(s, "deficit");
  }
  if (FI.juros_12m) {
    const s = secao(
      "Juros da dívida e taxa média",
      "Juros pagos sobre títulos em poder do público em 12 meses, em % das receitas e do PIB (Tesouro: Interest Expense e MTS). No segundo gráfico, taxa média da dívida negociável por tipo de título, em % ao ano (Average Interest Rates).",
    );
    erGrafico(
      s,
      est,
      "jur",
      [
        {nome: "Juros / receitas", cor: COR[0], largura: 2.5, pts: erSer(FI.juros_12m, "pct_receitas")},
        {nome: "Juros / PIB", cor: COR[2], pts: erSer(FI.juros_12m, "pct_pib")},
      ],
      {aria: "Juros da dívida americana", fTip: (v) => f1(v) + "%", zero: true},
      "10",
    );
    if (FI.taxa_media) {
      s.appendChild(el("p", {class: "sub", text: "Taxa média por tipo de título, % ao ano"}));
      erGrafico(
        s,
        est,
        "txm",
        [
          ["total", "Total negociável", 2.5],
          ["bills", "Bills"],
          ["notes", "Notes"],
          ["bonds", "Bonds"],
          ["tips", "TIPS"],
          ["frn", "FRN"],
        ].map(([k, n, l], i) => ({
          nome: n,
          cor: k === "total" ? COR[0] : COR[i % COR.length],
          largura: l || 1.5,
          pts: erSer(FI.taxa_media, k),
        })),
        {aria: "Taxa média da dívida americana", fTip: (v) => f2(v) + "%"},
        "10",
      );
    }
    const j = erUlt(erSer(FI.juros_12m, "pct_receitas")),
      jv = erUlt(erSer(FI.juros_12m, "juros")),
      tm = erUlt(erSer(FI.taxa_media, "total"));
    if (j)
      leitura(
        s,
        `Nos 12 meses até ${mesAno(j.d)}, os juros sobre a dívida em poder do público somaram US$ ${erN(jv.y, 0)} bilhões, ${erPct(j.y, 1)} das receitas. ${tm ? `A taxa média da dívida negociável estava em ${erPct(tm.y)} em ${mesAno(tm.d)}; ela sobe aos poucos, conforme títulos antigos vencem e são trocados por novos a taxas de mercado.` : ""}`,
      );
    gmNota(s, "juros");
  }

  // ---------------------------------------------------------- 8. leilões
  if (FI.leiloes_cupom) {
    const s = secao(
      "Leilões de Treasuries: demanda e emissões",
      `Últimos leilões de Notes, Bonds, TIPS e FRN, com bid-to-cover, fatia de compradores indiretos e de primary dealers, comparados à média dos 6 leilões anteriores do mesmo prazo (Tesouro dos EUA, Fiscal Data; último resultado na fonte: ${fd(FI.leiloes_ultima_data)}).`,
    );
    const LC = FI.leiloes_cupom;
    tabela(
      s,
      ["Data", "Título", "US$ bi", "Taxa", "Bid-to-cover", "Média anterior", "Indiretos", "Média anterior", "Dealers"],
      LC.linhas.map((r) => [
        fd(r[0]),
        r[1] + (r[2] === "sim" ? " (reab.)" : ""),
        erN(r[3], 0),
        r[4] == null ? "–" : erN(r[4], 3) + "%",
        erN(r[5], 2),
        erN(r[6], 2),
        r[7] == null ? "–" : erN(r[7], 1) + "%",
        r[8] == null ? "–" : erN(r[8], 1) + "%",
        r[9] == null ? "–" : erN(r[9], 1) + "%",
      ]),
    );
    const fracos = LC.linhas.filter((r) => r[5] != null && r[6] != null && r[5] < r[6] - 0.1).length;
    // a base do Tesouro às vezes fica semanas parada: com mais de 30 dias, a página avisa em vez de concluir sobre a demanda de agora
    const velho = menosDias(HOJE_PAG, 10) > FI.leiloes_ultima_data; // há leilão toda semana (maior intervalo desde 2000: 8 dias)
    if (velho)
      leitura(
        s,
        `A base do Tesouro americano está parada em ${fd(FI.leiloes_ultima_data)}. Os leilões feitos depois disso não aparecem aqui, então a tabela não diz como está a demanda agora.`,
      );
    else
      leitura(
        s,
        `Dos ${LC.linhas.length} leilões mais recentes, ${fracos} tiveram bid-to-cover mais de 0,1 abaixo da média dos 6 anteriores do mesmo título. ${fracos > LC.linhas.length / 3 ? "É um número alto, que sugere demanda mais fraca." : "Não há sinal geral de demanda fraca."}`,
      );
    if (FI.emissoes_mes) {
      const E0 = FI.emissoes_mes.linhas.slice(-1)[0];
      s.appendChild(
        el("p", {
          class: "sub",
          text:
            "Valor emitido por mês e tipo de título, US$ bilhões (inclui rolagem de Bills; últimos 24 meses; mês com leilões faltando fica de fora)" +
            (FI.leiloes_ultima_data.slice(0, 7) === E0[0].slice(0, 7) &&
            menosDias(FI.leiloes_ultima_data, -4).slice(0, 7) === E0[0].slice(0, 7)
              ? `. ${mesAno(FI.leiloes_ultima_data)} só tem os leilões até ${fd(FI.leiloes_ultima_data)}`
              : ""),
        }),
      );
      const E = FI.emissoes_mes,
        nomes = E.colunas.slice(1);
      const rows = E.linhas.slice(-24).map((r) => ({x: r[0], vals: r.slice(1), total: d3.sum(r.slice(1).filter((v) => v != null))}));
      const cores = nomes.map((n, i) => COR[i % COR.length]);
      barrasEmpilhadas(areaGrafico(s), {
        rows,
        comps: nomes.map((n, i) => ({nome: n, cor: cores[i]})),
        fx: (x) => mesAno(x),
        fy: (v) => erN(v, 0),
        fTip: (v) => "US$ " + erN(v, 1) + " bi",
        fTit: (x) => mesAno(x),
        nomeTotal: "Total",
        H: 280,
        aria: "Emissões do Tesouro americano por tipo",
      });
      legenda(
        s,
        nomes.map((n, i) => [n, {cor: cores[i]}]),
      );
    }
    if ((FI.leiloes_anunciados || []).length) {
      s.appendChild(el("p", {class: "sub", text: "Leilões anunciados"}));
      tabela(
        s,
        ["Leilão", "Título", "Prazo", "Reabertura", "US$ bi", "Anúncio"],
        FI.leiloes_anunciados.map((r) => [fd(r[0]), r[1], r[2], r[3], r[4] == null ? "a definir" : erN(r[4], 1), r[5] ? fd(r[5]) : "–"]),
      );
    }
    gmNota(s, "leiloes");
    explica(
      s,
      "bid-to-cover acima da média e mais indiretos indicam demanda forte; mais títulos ficando com os primary dealers (que são obrigados a dar lance) indica demanda fraca. Compare sempre com leilões do mesmo prazo.",
      "o resultado dos leilões é um termômetro da disposição do mundo em financiar o déficit americano e mexe com os juros longos no dia.",
    );
  }

  // ---------------------------------------------------------- 9. estrangeiros
  if ((FI.tic_paises || []).length) {
    const s = secao(
      "Quem tem Treasuries fora dos EUA",
      `Maiores detentores estrangeiros em ${mesAno(FI.tic_mes)}, em US$ bilhões, e variação em 12 meses (Tesouro, TIC). O gráfico mostra a fatia da dívida em poder do público que está com estrangeiros (FRED FDHBFIN e Tesouro), trimestral.`,
    );
    tabela(
      s,
      ["País (custodiante)", "US$ bilhões", "Em 12 meses"],
      FI.tic_paises.map((r) => [r[0], erN(r[1], 1), gmSinal(r[2], 1)]),
    );
    if (FI.estrangeiros_pct)
      erGrafico(
        s,
        est,
        "estr",
        [{nome: "Estrangeiros (% da dívida em poder do público)", cor: COR[0], largura: 2.5, pts: erSer(FI.estrangeiros_pct, "pct")}],
        {aria: "Participação estrangeira na dívida americana", fTip: (v) => f1(v) + "%"},
        "99",
      );
    const T = FI.tic_total || {},
      ep = erUlt(erSer(FI.estrangeiros_pct, "pct"));
    if (T.total)
      leitura(
        s,
        `Estrangeiros tinham US$ ${erN(T.total, 0)} bilhões em Treasuries em ${mesAno(FI.tic_mes)}, dos quais US$ ${erN(T.oficial, 0)} bilhões com governos e bancos centrais. ${ep ? `No trimestre encerrado em ${mesAno(d3.utcFormat("%Y-%m-%d")(d3.utcMonth.offset(pData(ep.d), 2)))}, eles tinham ${erPct(ep.y, 0)} da dívida em poder do público, fatia bem menor que a do início dos anos 2010.` : ""}`,
      );
    gmNota(s, "estrangeiros");
  }

  // ---------------------------------------------------------- 10. comparação entre economias
  gmRiscoGeopolitico(est);

  if ((CP.tabela || []).length) {
    const s = secao(
      "Comparação entre economias",
      `Último dado de cada indicador para EUA, Zona do Euro, China, Japão, Reino Unido e Brasil, e depois México, Chile, Colômbia e Índia. Fontes: BIS, OCDE, Eurostat, IBGE, FMI (estimativa de ${CP.ano_fmi}) e Banco Mundial. Passe o mouse sobre a célula para ver a data e a fonte.`,
    );
    gmCalor(s, CP);
    s.appendChild(
      el("p", {
        class: "sub nota",
        text: "Mais escuro = valor mais alto entre os países naquela coluna. A cor não indica se o número é bom ou ruim; célula vazia = sem dado nessa fonte.",
      }),
    );
    gmNota(s, "comparacao");
    const PI = CP.por_indicador || {},
      NOMES_I = {
        juro_10a: "Juro de 10 anos (%)",
        juro_3m: "Juro de 3 meses (%)",
        desemprego: "Desemprego (%)",
        pib_aa: "PIB contra um ano antes (%)",
        producao_industrial: "Produção industrial em 12 meses (%)",
      };
    const ops = Object.keys(NOMES_I)
      .filter((k) => PI[k])
      .map((k) => [k, NOMES_I[k]]);
    if (ops.length) {
      est.ind = ops.some(([k]) => k === est.ind) ? est.ind : ops[0][0];
      const box = el("div");
      const des = () => {
        box.replaceChildren();
        graficoPaises(box, est, "indP", PI[est.ind], CP.paises || {}, {aria: NOMES_I[est.ind], fTip: (v) => f2(v), zero: true}, "10");
      };
      s.appendChild(el("p", {class: "sub", text: "Um indicador, vários países (OCDE e Eurostat)"}));
      selectEm(s, "Indicador", ops, est.ind, (k) => {
        est.ind = k;
        des();
      });
      s.appendChild(box);
      des();
    }
    explica(
      s,
      "compare a mesma coluna entre países e veja a data de cada célula: fontes e métodos mudam de um país para outro, e diferenças pequenas não querem dizer muito. Juro real alto com inflação caindo indica política monetária apertada.",
      "mostra em que ponto do ciclo cada economia está, o que ajuda a entender diferenciais de juros, câmbio e fluxo de capital.",
    );
  }
  if (CP.moedas || CP.juro_real) {
    const s = secao(
      "Moedas, câmbio real, juro real e crédito",
      "Moedas contra o dólar (jan/2020 = 100, subindo = moeda local mais forte) e câmbio real efetivo amplo (2020 = 100, subindo = moeda mais cara contra a cesta de parceiros), do BIS. Juro real ex-post = (1 + juro básico) ÷ (1 + inflação em 12 meses) − 1 (BIS, cálculo do site). Crédito ao setor privado em % do PIB (BIS, trimestral).",
    );
    est.mc = est.mc || "moedas";
    const box = el("div");
    const T = {moedas: CP.moedas, cambio_real: CP.cambio_real, juro_real: CP.juro_real, credito: CP.credito};
    const des = () => {
      box.replaceChildren();
      const X = T[est.mc];
      if (!X) return vazio(areaGrafico(box), "Sem dados.");
      graficoPaises(
        box,
        est,
        "mcP",
        X,
        CP.paises || {},
        {aria: "Comparação entre países", fTip: (v) => f1(v), zero: est.mc === "juro_real"},
        est.mc === "credito" ? "99" : "10",
      );
    };
    selectEm(
      s,
      "Mostrar",
      [
        ["moedas", "Moedas contra o dólar"],
        ["cambio_real", "Câmbio real efetivo"],
        ["juro_real", "Juro real"],
        ["credito", "Crédito / PIB"],
      ],
      est.mc,
      (k) => {
        est.mc = k;
        des();
      },
    );
    s.appendChild(box);
    des();
    // cada país no último dado, como na tabela acima: a inflação do Brasil sai semanas antes da dos outros na fonte
    const jr = (CP.tabela || []).filter((l) => (l.celulas || {}).juro_real),
      jb = jr.find((l) => l.pais === "BRA"),
      jo = jr.filter((l) => l.pais !== "BRA");
    if (jb && jo.length)
      leitura(
        s,
        `Com a última inflação de cada país, o juro real ex-post do Brasil é de ${erPct(jb.celulas.juro_real[1], 1)} (${mesAno(jb.celulas.juro_real[0])}), contra ${jo.map((l) => `${l.nome} ${erPct(l.celulas.juro_real[1], 1)}`).join(", ")}.`,
      );
    gmNota(s, "moedas");
    gmNota(s, "credito");
    explica(
      s,
      "moedas que se valorizam juntas contra o dólar costumam indicar dólar fraco no mundo; uma moeda que destoa reflete fatores locais. O câmbio real efetivo desconta inflação e pesa todos os parceiros comerciais.",
      "o diferencial de juro real atrai ou afasta capital e é um dos principais motores do câmbio de emergentes como o Brasil.",
    );
  }

  // ---------------------------------------------------------- entenda, fontes, limitações
  if ((CF.entenda || []).length) {
    const s = secao("Entenda: economia global e transmissão ao Brasil", "Conceitos para ler os dados desta aba. Clique em cada tema.");
    CF.entenda.forEach((t) =>
      s.appendChild(
        el(
          "details",
          {class: "explica"},
          el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
          el("p", {text: t.texto}),
          t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
        ),
      ),
    );
  }
  {
    const s = secao(
      "Fontes, limitações e referências da economia global",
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
          el("a", {href: f.url, target: "_blank", rel: "noopener", text: f.url.replace(/^https?:\/\//, "").slice(0, 48)}),
        ]),
      );
    if ((CF.limitacoes || []).length) {
      rc.appendChild(el("p", {}, el("b", {text: "Limitações"})));
      rc.appendChild(el("ul", {}, ...CF.limitacoes.map((t) => el("li", {text: t}))));
    }
    if ((CF.referencias || []).length) {
      rc.appendChild(el("p", {}, el("b", {text: "Referências"})));
      rc.appendChild(el("ul", {}, ...CF.referencias.map((t) => el("li", {text: t}))));
    }
  }
  icones();
}
