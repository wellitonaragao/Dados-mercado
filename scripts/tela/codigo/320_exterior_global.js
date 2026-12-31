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

// O que mais de uma seção desta aba usa.
function gmComum(d) {
  const est = ESTADO.gm || (ESTADO.gm = {});
  const EU = GM.eua || {},
    FI = GM.fiscal || {},
    CP = GM.comparacoes || {},
    CF = GM.cfg || {};
  if (!EU.curtos && !FI.divida_tri) {
    const s0 = secao("Global Macro", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados de economia global nesta versão da página.");
    return null;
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
  return {est, EU, FI, CP, CF, fe, CU, cn, pn, dp, df};
}

// Comparações entre países: ficam na página Exterior.
function globalPaises() {
  const est = ESTADO.gm || (ESTADO.gm = {}),
    CP = GM.comparacoes || {};
  gmComparacao({est, CP});
  gmRiscoGeopolitico(est);
  gmMoedas({est, CP});
}

function visaoGlobal(d) {
  const comum = gmComum(d);
  if (!comum) return;
  const {est} = comum;
  gmFed(comum);
  gmCurva(comum);
  gmInflacao(comum);

  gmNucleos(est);
  // da coleta de mercado externo, que também serve a página Exterior
  const mc = macroComum(d);
  fedProbabilidades(mc);
  mundoEUA(d);
  economiaAmericana(riscoComum(mc));
  termometrosRecessao(mc, "eua");
  gmTrabalho(comum);
  gmAtividade(comum);
  relacoesAntecedencia(
    "eua",
    "do emprego, dos salários e da inflação nos EUA",
    "Os ciclos americanos são poucos: uma relação pode falhar aqui só porque a segunda metade teve uma recessão fora do comum.",
  );
  gmDivida(comum);
  gmDeficit(comum);
  gmJurosDivida(comum);
  gmLeiloes(comum);
  gmDetentores(comum);

  gmEntenda(comum);
  gmFontes(comum);
}
