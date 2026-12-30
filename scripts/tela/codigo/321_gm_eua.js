// ---------------- aba Global Macro: economia americana

// Fed: decisões, Fed funds e SOFR.
function gmFed({est, EU, fe}) {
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
}

// Curva americana de juros.
function gmCurva({est, EU, CU}) {
  // ---------------------------------------------------------- 2. curva nominal, real e implícita
  if (!EU.curva_mensal) return;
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

// Inflação americana: CPI contra PCE.
function gmInflacao({est, EU, cn, pn}) {
  // ---------------------------------------------------------- 3. CPI x PCE
  if (!EU.inflacao_12m) return;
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

// Mercado de trabalho.
function gmTrabalho({est, EU}) {
  // ---------------------------------------------------------- 4. trabalho
  if (!EU.trabalho) return;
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

// Atividade e crédito.
function gmAtividade({est, EU}) {
  // ---------------------------------------------------------- 5. atividade
  if (!EU.atividade_12m) return;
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
