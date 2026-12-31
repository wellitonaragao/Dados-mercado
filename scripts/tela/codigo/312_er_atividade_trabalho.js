// ---------------- aba Economia real: atividade, trabalho e estimativas

// PIB por componente.
function erPib({AT}) {
  // ---------------------------------------------------------- 3. atividade
  if (AT.pib) {
    const P = AT.pib,
      ult = P.trimestres.length - 1;
    const s = secao(
      "PIB por componente: contra o trimestre anterior e contra o mesmo trimestre do ano anterior",
      "Variação em volume, em %, das Contas Nacionais Trimestrais do IBGE (SIDRA 5932): com ajuste sazonal contra o trimestre anterior e sem ajuste contra o mesmo trimestre do ano anterior.",
    );
    const tri = (t) => `${+t.slice(5, 7) / 3}º tri/${t.slice(2, 4)}`;
    const ult4 = P.trimestres.slice(-4);
    tabela(
      s,
      ["Componente", ...ult4.map((t) => tri(t) + " (t/t−1)"), `${tri(P.trimestres[ult])} (contra um ano antes)`],
      P.componentes.map(([c, qq, yy]) => [
        c,
        ...qq.slice(-4).map((v) => (v == null ? "–" : erN(v, 1))),
        yy[ult] == null ? "–" : erN(yy[ult], 1),
      ]),
    );
    const pib = P.componentes.find((c) => c[0] === "PIB"),
      fb = P.componentes.find((c) => c[0] === "Investimento (FBCF)"),
      fa = P.componentes.find((c) => c[0] === "Consumo das famílias");
    if (pib)
      leitura(
        s,
        `No ${tri(P.trimestres[ult])}, o PIB variou ${erPct(pib[1][ult], 1)} contra o trimestre anterior e ${erPct(pib[2][ult], 1)} contra o mesmo trimestre de um ano antes${fa ? `; o consumo das famílias, ${erPct(fa[1][ult], 1)}` : ""}${fb ? ` e o investimento, ${erPct(fb[1][ult], 1)}` : ""}.`,
      );
    const g = el("div", {class: "grafico"});
    s.appendChild(el("p", {class: "sub", text: "PIB contra o trimestre anterior, com ajuste (%)"}));
    s.appendChild(g);
    pmLinhas(g, [{nome: "PIB t/t−1", cor: COR[0], tipo: "colunas", pts: erPar(AT.pib_serie, "2010-01-01")}], {
      aria: "PIB contra o trimestre anterior",
      H: 240,
      fTip: (v) => f1(v) + "%",
      zero: true,
    });
    explica(
      s,
      "a comparação contra o trimestre anterior (com ajuste) mostra o ritmo recente; contra o mesmo trimestre do ano anterior (sem ajuste) é mais estável e não depende do ajuste sazonal. Importações entram com sinal negativo no PIB: na tabela aparece a variação delas, não a contribuição.",
      "a composição diz se o crescimento vem de consumo, investimento ou setor externo, e isso muda a leitura para inflação e juros.",
    );
  }
}

// Indicadores mensais de atividade.
function erMensais({est, AT}) {
  if (!AT.mensais) return;
  const s = secao(
    "Indicadores mensais de atividade: IBC-Br, indústria, varejo e serviços",
    "Índices com ajuste sazonal, média de 2019 = 100 (rebase do site): IBC-Br (SGS 24364), PIM, PMC restrito e ampliado e PMS (IBGE, SIDRA 8888, 8880, 8881 e 5906).",
  );
  const cs = [
    ["ibc", "IBC-Br"],
    ["pim", "Indústria (PIM)"],
    ["pmc", "Varejo restrito"],
    ["pmc_ampliado", "Varejo ampliado"],
    ["pms", "Serviços (PMS)"],
  ];
  erGrafico(
    s,
    est,
    "mens",
    cs.map(([k, n], i) => ({nome: n, cor: COR[i], largura: k === "ibc" ? 2.5 : 1.5, pts: erSer(AT.mensais, k)})),
    {aria: "Indicadores mensais de atividade", fTip: (v) => f1(v)},
    "10",
  );
  if ((AT.resumo || {}).linhas)
    tabela(
      s,
      AT.resumo.colunas,
      AT.resumo.linhas.map((r) => [r[0], mesAno(r[1]), ...r.slice(2).map((v) => erN(v, 1))]),
    );
  const ext = (k) =>
    (MC.extras || {})[k] ? MC.extras[k].d.map((dd, i) => ({x: pData(dd), y: MC.extras[k].v[i]})).filter((o) => o.y != null) : [];
  s.appendChild(el("h3", {class: "resumo-tit", text: "Variação em 12 meses, com o PIB em 4 trimestres (%)"}));
  erGrafico(
    s,
    est,
    "mens12",
    [
      {nome: "IBC-Br", cor: COR[0], largura: 2.5, pts: serieSG("24364_12m").map((o) => ({x: pData(o.data), y: o.v}))},
      {nome: "Indústria (PIM)", cor: COR[1], pts: ext("ibge_PIM_12m")},
      {nome: "Varejo (PMC)", cor: COR[2], pts: ext("ibge_PMC_12m")},
      {nome: "Serviços (PMS)", cor: COR[4], pts: ext("ibge_PMS_12m")},
      {
        nome: "PIB em 4 trimestres",
        cor: CINZA,
        tracejada: true,
        pts: MACRO.pib.map((r) => ({x: pData(r.data), y: r.pib_4tri})).filter((o) => o.y != null),
      },
    ],
    {aria: "Atividade em 12 meses", fTip: (v) => f1(v) + "%", zero: true},
    "10",
  );
  const ib = (AT.resumo || {linhas: []}).linhas.find((r) => r[0] === "IBC-Br");
  if (ib)
    leitura(
      s,
      `Em ${mesAno(ib[1])}, o IBC-Br variou ${erPct(ib[2], 1)} no mês e ${erPct(ib[3], 1)} nos últimos 3 meses contra os 3 anteriores.`,
    );
  explica(
    s,
    "a variação de um mês é volátil e muda com revisões; a de 3 meses contra os 3 anteriores mostra melhor a tendência. A distância do recorde indica se o setor já recuperou o nível mais alto da série.",
    "são os primeiros sinais do PIB do trimestre e entram nos nowcasts desta página.",
  );
}

// Energia e comércio exterior.
function erEnergiaComercio({AT}) {
  if (!(AT.energia || AT.comex)) return;
  const s = secao(
    "Energia e comércio exterior",
    "Carga de energia do SIN em MW médios (ONS, soma dos subsistemas) e exportações e importações de bens em US$ bilhões (MDIC, Comex Stat).",
  );
  if (AT.energia) {
    s.appendChild(el("p", {class: "sub", text: "Carga de energia: variação contra o mesmo mês do ano anterior (%)"}));
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    pmLinhas(g, [{nome: "Carga do SIN", cor: COR[0], pts: erSer(AT.energia, "yoy", "2012-01-01")}], {
      aria: "Carga de energia contra um ano antes",
      H: 220,
      fTip: (v) => f1(v) + "%",
      zero: true,
    });
    erNota(s, "energia");
  }
  if (AT.comex) {
    s.appendChild(el("p", {class: "sub", text: "Exportações, importações e saldo em 12 meses (US$ bilhões)"}));
    legenda(s, [
      ["Exportações", {cor: COR[1]}],
      ["Importações", {cor: COR[3]}],
      ["Saldo", {cor: COR[0], tipo: "colunas"}],
    ]);
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    pmLinhas(
      g,
      [
        {nome: "Exportações", cor: COR[1], pts: erSer(AT.comex, "exp_12m")},
        {nome: "Importações", cor: COR[3], pts: erSer(AT.comex, "imp_12m")},
        {nome: "Saldo", tipo: "colunas", cor: COR[0], pts: erSer(AT.comex, "saldo_12m")},
      ],
      {aria: "Comércio exterior em 12 meses", H: 260, fTip: (v) => f1(v) + " bi", zero: true},
    );
    const cx = erUlt(erSer(AT.comex, "saldo_12m"));
    if (cx) leitura(s, `Nos 12 meses até ${mesAno(cx.d)}, o saldo comercial de bens somou US$ ${erN(cx.y, 1)} bilhões.`);
  }
  explica(
    s,
    "consumo de energia acompanha a produção industrial e o clima; importações sobem com a demanda interna e o câmbio. Os valores do Comex Stat são em dólar e não descontam preços.",
    "ajudam a confirmar o que os indicadores do IBGE mostram e afetam o câmbio.",
  );
}

// Confiança de famílias e empresas.
function erConfianca({est, AT}) {
  if (!AT.confianca_tabela) return;
  const s = secao(
    "Confiança de famílias e empresas",
    "Pesquisas de opinião: consumidor da Fecomercio SP (SGS 4393), intenção de consumo das famílias (ICF) e empresário do comércio (ICEC) da CNC, empresário industrial (ICEI) da CNI e construção da FGV IBRE, as quatro últimas pelo Ipeadata. Cada instituição usa sua própria escala.",
  );
  const tb = AT.confianca_tabela;
  tabela(
    s,
    tb.colunas,
    tb.linhas.map((r) => [
      r[0],
      r[1],
      mesAno(r[2]),
      erN(r[3], 1),
      r[4] == null ? "–" : (r[4] > 0 ? "+" : "") + erN(r[4], 1),
      r[5] == null ? "não definida" : String(r[5]),
      r[6] == null ? "–" : (r[6] > 0 ? "+" : "") + erN(r[6], 2),
    ]),
  );
  const nomes = {
    fecomercio: "Consumidor (Fecomercio SP)",
    icf: "Famílias (ICF, CNC)",
    icei: "Indústria (ICEI, CNI)",
    icec: "Comércio (ICEC, CNC)",
    icst: "Construção (FGV)",
  };
  const z = AT.confianca_z;
  if (z) {
    s.appendChild(el("p", {class: "sub", text: "Distância da média desde 2013, em desvios-padrão (0 = média do período)"}));
    erGrafico(
      s,
      est,
      "confz",
      z.colunas
        .slice(1)
        .map((k, i) => ({nome: nomes[k] || k, cor: COR[i % COR.length], largura: k === "icei" ? 2.5 : 1.6, pts: erSer(z, k)})),
      {aria: "Confiança padronizada", fTip: (v) => (v > 0 ? "+" : "") + f2(v) + " dp", zero: true},
      "99",
    );
  }
  const ab = tb.linhas.filter((r) => r[6] != null && r[6] < -0.5).map((r) => r[0]),
    ac = tb.linhas.filter((r) => r[6] != null && r[6] > 0.5).map((r) => r[0]);
  leitura(
    s,
    (ab.length ? `Abaixo da média do período em mais de meio desvio: ${ab.join("; ")}. ` : "") +
      (ac.length ? `Acima em mais de meio desvio: ${ac.join("; ")}. ` : "") +
      (!ab.length && !ac.length ? "Todos os índices estão a menos de meio desvio da média desde 2013." : ""),
  );
  explica(
    s,
    "cada índice vem de uma pesquisa com perguntas sobre a situação atual e as expectativas. A linha neutra é a que a própria fonte define (50 no ICEI, 100 no ICF e no ICEC); para comparar escalas diferentes, o gráfico mostra quantos desvios-padrão cada índice está da sua média desde 2013.",
    "confiança costuma mudar antes do consumo, da produção e do investimento, mas é opinião: às vezes cai sem que a atividade acompanhe.",
  );
  erNota(s, "confianca");
}

// Concessões de crédito com ajuste sazonal.
function erConcessoes({AT}) {
  if (!AT.concessoes) return;
  const s = secao(
    "Concessões de crédito com ajuste sazonal",
    "Crédito novo concedido no mês, com ajuste sazonal, em R$ bilhões (SGS 24439 total, 24441 pessoas físicas e 24440 pessoas jurídicas).",
  );
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  pmLinhas(
    g,
    [
      {nome: "Total", cor: COR[0], largura: 2.5, pts: erSer(AT.concessoes, "total")},
      {nome: "Pessoas físicas", cor: COR[1], pts: erSer(AT.concessoes, "pf")},
      {nome: "Pessoas jurídicas", cor: COR[3], pts: erSer(AT.concessoes, "pj")},
    ],
    {aria: "Concessões de crédito", H: 240, fTip: (v) => f1(v) + " bi"},
  );
  explica(
    s,
    "concessões mostram quanto crédito novo entra na economia a cada mês, em valores nominais.",
    "juros altos reduzem as concessões com alguns meses de defasagem: é um dos canais da política monetária.",
  );
}

// Vendas de combustíveis.
function erCombustiveis({est, AT}) {
  if (!AT.combustiveis_yoy) return;
  const s = secao(
    "Vendas de combustíveis (ANP)",
    "Vendas das distribuidoras em todo o Brasil, em m³, somadas pelo site a partir dos dados por estado da ANP. Variação dos últimos 3 meses contra os mesmos 3 meses do ano anterior, em %.",
  );
  const nomes = {
    diesel: "Óleo diesel",
    ciclo_otto: "Gasolina C + etanol hidratado",
    gasolina_c: "Gasolina C",
    etanol_hidratado: "Etanol hidratado",
    glp: "GLP (gás de cozinha)",
    qav: "Querosene de aviação",
    oleo_combustivel: "Óleo combustível",
  };
  const y = AT.combustiveis_yoy,
    cols = y.colunas.slice(1);
  erGrafico(
    s,
    est,
    "anp",
    cols.map((k, i) => ({
      nome: nomes[k] || k,
      cor: COR[i % COR.length],
      largura: k === "diesel" || k === "ciclo_otto" ? 2.5 : 1.4,
      pts: erSer(y, k, "2016-01-01"),
    })),
    {aria: "Vendas de combustíveis, 3 meses contra um ano antes", fTip: (v) => f1(v) + "%", zero: true},
    "10",
  );
  const d = erUlt(erSer(y, "diesel")),
    o = erUlt(erSer(y, "ciclo_otto"));
  if (d)
    leitura(
      s,
      `Nos 3 meses até ${mesAno(d.d)}, as vendas de diesel ficaram ${erPct(d.y, 1)} contra o mesmo período do ano anterior${o ? ` e as de gasolina C mais etanol hidratado, ${erPct(o.y, 1)}` : ""}.`,
    );
  explica(
    s,
    "diesel move caminhões, máquinas agrícolas e ônibus e por isso acompanha a produção e o frete; gasolina e etanol acompanham o uso de carros. Gasolina C e etanol hidratado são somados em volume: um litro de etanol rende menos que um de gasolina, então a soma é só uma aproximação do consumo de combustível dos carros.",
    "sai antes do PIB e de parte das pesquisas do IBGE e confirma ou contradiz o que elas mostram.",
  );
  erNota(s, "anp");
}

// Mercado de trabalho.
function erDesemprego({est, TR, de}) {
  // ---------------------------------------------------------- 4. trabalho

  const s = secao(
    "Mercado de trabalho: desocupação, subutilização, participação e informalidade",
    "PNAD Contínua do IBGE, em %: desocupação (SGS 24369) e subutilização composta (SIDRA 6438, cálculo do site) por trimestre móvel; participação na força de trabalho (6461) e informalidade (8529) por trimestre civil.",
  );
  erGrafico(
    s,
    est,
    "trab",
    [
      {nome: "Desocupação", cor: COR[0], largura: 2.5, pts: erPar(TR.desocupacao)},
      {nome: "Subutilização composta", cor: COR[1], pts: erPar(TR.subutilizacao)},
      {nome: "Participação", cor: COR[2], pts: erPar(TR.participacao)},
      {nome: "Informalidade", cor: COR[3], pts: erPar(TR.informalidade)},
    ],
    {aria: "Indicadores da PNAD Contínua", fTip: (v) => f1(v) + "%"},
    "99",
  );
  const su = erUlt(erPar(TR.subutilizacao)),
    inf = erUlt(erPar(TR.informalidade));
  if (de)
    leitura(
      s,
      `No trimestre até ${mesAno(de.d)}, a desocupação era ${erPct(de.y, 1)}${su ? ` e a subutilização ${erPct(su.y, 1)}` : ""}${inf ? `; a informalidade estava em ${erPct(inf.y, 1)} no trimestre até ${mesAno(inf.d)}` : ""}.`,
    );
  erNota(s, "pnad_trimestral");
  explica(
    s,
    "desocupação conta quem procurou trabalho e não achou; a subutilização soma quem trabalha menos horas do que gostaria e quem desistiu de procurar. Participação baixa pode deixar a desocupação menor sem que o mercado esteja melhor.",
    "um mercado de trabalho apertado tende a elevar salários e a inflação de serviços, mas a relação depende de produtividade e expectativas (veja o Entenda).",
  );
}

// Renda e emprego formal.
function erRendaEmprego({TR}) {
  if (!((TR.rendimento || []).length || (TR.caged_saldo || []).length)) return;
  const s = secao(
    "Renda e emprego formal",
    "Rendimento médio real habitual em R$ (SGS 24382) e massa de rendimento real em R$ milhões (SIDRA 6392), da PNAD Contínua; saldo de empregos formais do Novo Caged em mil vagas (variação do estoque, SGS 28763).",
  );
  if ((TR.massa_real || []).length) {
    s.appendChild(el("p", {class: "sub", text: "Massa de rendimento real (R$ bilhões por mês)"}));
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    pmLinhas(g, [{nome: "Massa real", tipo: "area", cor: COR[0], pts: erPar(TR.massa_real).map((p) => ({...p, y: p.y / 1000}))}], {
      aria: "Massa de rendimento real",
      H: 220,
      fTip: (v) => f1(v) + " bi",
    });
  }
  if ((TR.caged_saldo || []).length) {
    s.appendChild(el("p", {class: "sub", text: "Saldo do Novo Caged (mil vagas) e média de 3 meses"}));
    legenda(s, [
      ["Saldo do mês", {cor: COR[2], tipo: "colunas"}],
      ["Média de 3 meses", {cor: COR[0]}],
    ]);
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    pmLinhas(
      g,
      [
        {nome: "Saldo do mês", tipo: "colunas", cor: COR[2], pts: erPar(TR.caged_saldo).map((p) => ({...p, y: p.y / 1000}))},
        {nome: "Média de 3 meses", cor: COR[0], largura: 2.5, pts: erPar(TR.caged_mm3).map((p) => ({...p, y: p.y / 1000}))},
      ],
      {aria: "Saldo do Novo Caged", H: 240, fTip: (v) => f1(v) + " mil", zero: true},
    );
  }
  const ext = (k) =>
    (MC.extras || {})[k] ? MC.extras[k].d.map((dd, i) => ({x: pData(dd), y: MC.extras[k].v[i]})).filter((o) => o.y != null) : [];
  s.appendChild(el("p", {class: "sub", text: "Rendimento médio real, variação em 12 meses (%)"}));
  pmLinhas(areaGrafico(s), [{nome: "Rendimento médio real", cor: COR[0], pts: ext("renda_real_12m")}], {
    aria: "Rendimento médio real em 12 meses",
    H: 200,
    fTip: (v) => f1(v) + "%",
    zero: true,
  });
  s.appendChild(el("p", {class: "sub", text: "Vagas formais criadas em 12 meses (mil)"}));
  pmLinhas(areaGrafico(s), [{nome: "Vagas em 12 meses", cor: COR[1], pts: ext("caged_12m")}], {
    aria: "Vagas formais em 12 meses",
    H: 200,
    fTip: (v) => fPMi(v) + " mil",
    zero: true,
  });
  const rd = erUlt(erPar(TR.rendimento)),
    cg = erUlt(erPar(TR.caged_mm3));
  if (rd)
    leitura(
      s,
      `O rendimento médio real era R$ ${erN(rd.y, 0)} no trimestre até ${mesAno(rd.d)}${cg ? `; o Novo Caged ${cg.y >= 0 ? "criou" : "fechou"} em média ${erN(Math.abs(cg.y) / 1000, 1)} mil vagas formais por mês nos 3 meses até ${mesAno(cg.d)}` : ""}.`,
    );
  erNota(s, "caged");
  explica(
    s,
    "a massa real soma a renda de todos os ocupados e mostra o poder de compra total das famílias; o Caged mostra só o emprego com carteira.",
    "renda real em alta sustenta o consumo e pode pressionar a inflação de serviços.",
  );
}

// Estimativas do IPCA do mês e do PIB do trimestre.
function erNowcasts({NC, ncI, ncP}) {
  // ---------------------------------------------------------- 5. nowcasts

  const s = secao(
    "Nowcasts: IPCA do mês e PIB do trimestre ainda não divulgados",
    "Modelos simples e transparentes, estimados pelo site com mínimos quadrados e janela crescente. Validação fora da amostra: cada período é previsto só com o que existia antes dele.",
  );
  const nomeI = {sazonal: "Média sazonal (5 anos)", ponte_ipca15: "Ponte com o IPCA-15", focus: "Mediana do Focus"},
    nomeP = NC.modelos_pib || {};
  if (ncI) {
    s.appendChild(
      el("p", {
        class: "sub",
        text: `IPCA de ${mesAno(ncI.periodo)} (% no mês)${ncI.ipca15_disponivel ? "" : ": o IPCA-15 do mês ainda não saiu"}`,
      }),
    );
    const AV = (NC.ipca_avaliacao || {}).comum || {},
      AT2 = (NC.ipca_avaliacao || {}).todos || {};
    tabela(
      s,
      ["Modelo", "Previsão", "Erro médio absoluto (amostra comum)", "Raiz do erro quadrático (amostra comum)", "Meses avaliados (total)"],
      Object.keys(nomeI).map((k) => [
        nomeI[k],
        ncI.previsoes[k] == null ? "–" : erPct(ncI.previsoes[k]),
        AV[k] ? erN(AV[k].mae, 2) + " p.p." : "–",
        AV[k] ? erN(AV[k].rmse, 2) + " p.p." : "–",
        AT2[k] ? String(AT2[k].n) : "–",
      ]),
    );
    if ((NC.ipca_avaliacao || {}).comum_desde)
      s.appendChild(
        el("p", {
          class: "nota",
          text: `Amostra comum: meses desde ${mesAno(NC.ipca_avaliacao.comum_desde)} em que os três modelos existem.`,
        }),
      );
  }
  if (NC.ipca_historico) {
    const g = el("div", {class: "grafico"});
    s.appendChild(el("p", {class: "sub", text: "IPCA realizado e previsto fora da amostra (% no mês)"}));
    const ser = [
      {nome: "Realizado", cor: COR[0], largura: 2.5, pts: erSer(NC.ipca_historico, "realizado")},
      {nome: "Ponte IPCA-15", cor: COR[1], pts: erSer(NC.ipca_historico, "ponte_ipca15")},
      {nome: "Focus", cor: COR[3], tracejada: true, pts: erSer(NC.ipca_historico, "focus")},
    ];
    legenda(
      s,
      ser.map((o) => [o.nome, o]),
    );
    s.appendChild(g);
    pmLinhas(g, ser, {aria: "IPCA realizado e previsto", H: 240, fTip: (v) => f2(v) + "%", zero: true});
  }
  erNota(s, "nowcast_ipca");
  if (ncP) {
    const obs = ncP.meses_observados || {},
      tri = (t) => `${+t.slice(5, 7) / 3}º trimestre de ${t.slice(0, 4)}`;
    s.appendChild(
      el("p", {
        class: "sub",
        text: `PIB do ${tri(ncP.periodo)} (% contra o trimestre anterior, com ajuste). Meses já divulgados: IBC-Br ${obs.ibc ?? 0}, PIM ${obs.pim ?? 0}, PMC ${obs.pmc ?? 0}, PMS ${obs.pms ?? 0} de 3.`,
      }),
    );
    const AV = (NC.pib_avaliacao || {}).todos || {},
      AS = (NC.pib_avaliacao || {}).sem_2020 || {};
    tabela(
      s,
      ["Modelo", "Previsão", "Raiz do erro quadrático", "Sem 2020", "Trimestres avaliados"],
      Object.keys(nomeP).map((k) => [
        nomeP[k],
        ncP.previsoes[k] == null ? "–" : erPct(ncP.previsoes[k], 1),
        AV[k] ? erN(AV[k].rmse, 2) + " p.p." : "–",
        AS[k] ? erN(AS[k].rmse, 2) + " p.p." : "–",
        AV[k] ? String(AV[k].n) : "–",
      ]),
    );
    const vs = Object.values(ncP.previsoes).filter((v) => v != null);
    if (vs.length)
      leitura(
        s,
        `Os modelos apontam de ${erPct(d3.min(vs), 1)} a ${erPct(d3.max(vs), 1)} para o PIB do ${tri(ncP.periodo)}. ${Math.min(obs.ibc ?? 0, 3) < 3 ? "Como nem todos os meses do trimestre saíram, a incerteza é maior que a dos erros mostrados na tabela, que usam o trimestre completo." : "Os três meses do trimestre já saíram."}`,
      );
  }
  if (NC.pib_historico) {
    const g = el("div", {class: "grafico"});
    s.appendChild(el("p", {class: "sub", text: "PIB realizado e previsto fora da amostra (% t/t−1)"}));
    const ser = [
      {nome: "Realizado", cor: COR[0], largura: 2.5, pts: erSer(NC.pib_historico, "realizado")},
      {nome: "Ponte IBC-Br", cor: COR[1], pts: erSer(NC.pib_historico, "ponte_ibc")},
      {nome: "Fator comum", cor: COR[2], pts: erSer(NC.pib_historico, "fator")},
      {nome: "AR(1)", cor: CINZA, tracejada: true, pts: erSer(NC.pib_historico, "ar1")},
    ];
    legenda(
      s,
      ser.map((o) => [o.nome, o]),
    );
    s.appendChild(g);
    pmLinhas(g, ser, {aria: "PIB realizado e previsto", H: 260, fTip: (v) => f1(v) + "%", zero: true});
  }
  erNota(s, "nowcast_pib");
  erNota(s, "pseudo_tempo_real");
  erNota(s, "dfm");
  if ((NC.guardados || {}).linhas && NC.guardados.linhas.length) {
    s.appendChild(el("p", {class: "sub", text: "Histórico das previsões calculadas pelo site (só as que mudaram; mais recentes)"}));
    tabela(
      s,
      ["Calculado em", "Alvo", "Período", "Modelo", "Previsão (%)"],
      NC.guardados.linhas
        .slice(-15)
        .reverse()
        .map((r) => [fd(r[0]), r[1] === "ipca" ? "IPCA" : "PIB", mesAno(r[2]), nomeI[r[3]] || nomeP[r[3]] || r[3], erN(r[4], 2)]),
    );
  }
  explica(
    s,
    "a raiz do erro quadrático mede o erro típico, pesando mais os erros grandes; o erro médio absoluto, o erro médio em pontos percentuais. Compare os modelos sempre na mesma amostra. Um modelo melhor que o AR(1) e que a média sazonal agrega informação.",
    "o mercado reage à diferença entre o dado divulgado e o esperado; saber o tamanho típico do erro ajuda a não exagerar uma surpresa pequena.",
  );
}

// Entenda: inflação, atividade e trabalho.
function erEntenda({CF}) {
  // ---------------------------------------------------------- 6. entenda, fontes e limitações
  if (!(CF.entenda || []).length) return;
  const s = secao("Entenda: inflação, atividade e trabalho", "Conceitos para ler os dados desta aba. Clique em cada tema.");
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

// Fontes, limitações e referências.
function erFontes({CF}) {
  {
    const s = secao("Fontes, limitações e referências", "Situação de cada fonte, o que ainda falta e as referências de método.");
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
