// ---------------- aba Liquidez global: bancos centrais, condições e fluxos

// Fed: balanço, TGA, reverse repo e liquidez líquida.
function lqFed({est, BC, FU}) {
  // ---------------------------------------------------------- 1. Fed: balanço, TGA, reverse repo e liquidez líquida
  if (!BC.fed) return;
  const s = secao(
    "Fed: balanço, TGA, reverse repo e liquidez líquida",
    "Posição das quartas-feiras (a TGA é a média da semana), em US$ bilhões (Fed, H.4.1, e Fed de Nova York, via FRED: WALCL, WTREGEN, RRPONTSYD, WRESBAL, WSHOTSL e WSHOMCB). Liquidez líquida = ativos − TGA − reverse repo, cálculo do site.",
  );
  est.fedv = est.fedv || "liquida";
  const box = el("div");
  const op = {
    liquida: [
      ["ativos", "Ativos totais", COR[0], 1.5],
      ["liquida", "Liquidez líquida (ativos − TGA − reverse repo)", COR[1], 2.5],
      ["tga", "TGA", COR[2], 1.5],
      ["rrp", "Reverse repo overnight", COR[3], 1.5],
    ],
    reservas: [
      ["reservas", "Reservas bancárias", COR[0], 2.5],
      ["liquida", "Liquidez líquida", COR[1], 1.5],
    ],
    carteira: [
      ["treasuries", "Treasuries", COR[0], 2],
      ["mbs", "MBS (hipotecários)", COR[2], 2],
    ],
  };
  const des = () => {
    box.replaceChildren();
    erGrafico(
      box,
      est,
      "fedP",
      op[est.fedv].map(([k, n, c, w]) => ({nome: n, cor: c, largura: w, pts: erSer(BC.fed, k)})),
      {aria: "Balanço do Fed e liquidez líquida", fTip: (v) => lqBi(v), fy: (v) => erN(v, 0)},
      "10",
    );
  };
  selectEm(
    s,
    "Mostrar",
    [
      ["liquida", "Liquidez líquida e componentes"],
      ["reservas", "Reservas bancárias"],
      ["carteira", "Treasuries e MBS"],
    ],
    est.fedv,
    (k) => {
      est.fedv = k;
      des();
    },
  );
  s.appendChild(box);
  des();
  tabela(
    s,
    ["Item", `Em ${FU.data ? fd(FU.data) : "–"}`],
    [
      ["Ativos totais", lqBi(FU.ativos)],
      ["− TGA (conta do Tesouro)", lqBi(FU.tga)],
      ["− Reverse repo overnight", lqBi(FU.rrp, 1)],
      ["= Liquidez líquida", lqBi(FU.liquida)],
      ["Reservas bancárias", lqBi(FU.reservas)],
    ],
  );
  if (FU.liquida != null)
    leitura(
      s,
      `Em ${fd(FU.data)}, o Fed tinha ${lqBi(FU.ativos)} em ativos, ${erN((1 - FU.ativos / FU.pico_ativos) * 100, 0)}% abaixo do pico de ${lqBi(FU.pico_ativos)} (${fd(FU.pico_ativos_data)}). Descontadas a TGA (${lqBi(FU.tga)}) e o reverse repo (${lqBi(FU.rrp, 1)}), a liquidez líquida estava em ${lqBi(FU.liquida)}, ${FU.var_liquida_4s >= 0 ? "alta" : "queda"} de ${lqBi(Math.abs(FU.var_liquida_4s))} em 4 semanas. ${FU.rrp != null && FU.rrp < 50 ? "Com o reverse repo quase zerado, uma nova redução do balanço sairia direto das reservas bancárias." : ""}`,
    );
  lqNota(s, "fed");
  if (BC.ritmo) {
    s.appendChild(el("p", {class: "sub", text: "Ritmo do balanço: variação de Treasuries + MBS em 4 semanas, em US$ bilhões"}));
    erGrafico(
      s,
      est,
      "ritmo",
      [{nome: "Variação em 4 semanas", cor: COR[0], pts: erSer(BC.ritmo, "titulos_4s")}],
      {aria: "Ritmo de compra ou redução de títulos pelo Fed", fTip: (v) => gmSinal(v, 0, " bi"), zero: "sempre"},
      "10",
    );
    lqNota(s, "ritmo");
  }
  explica(
    s,
    "o balanço sobe quando o Fed compra títulos (QE) e cai quando deixa títulos vencerem sem reinvestir (QT). A TGA e o reverse repo tiram dinheiro das reservas dos bancos sem mudar o tamanho do balanço; por isso a liquidez líquida pode subir mesmo com o balanço encolhendo, como em 2023, quando o reverse repo esvaziou.",
    "a liquidez em dólar afeta o custo de financiamento no mundo todo. Mudanças rápidas na liquidez líquida costumam coincidir com movimentos de ativos de risco, mas a relação não é mecânica e muda com o tempo (veja o tema sobre correlação mais abaixo).",
  );
}

// Balanços dos bancos centrais somados.
function lqBancosCentrais({est, BC, IN, tot}) {
  // ---------------------------------------------------------- 2. bancos centrais pelo mundo
  if (!(IN.mensal || BC.bce_boj)) return;
  const s = secao(
    "Bancos centrais pelo mundo: balanços somados, em moeda local e em % do PIB",
    "Ativos totais do Fed, BCE, Banco do Japão, Banco do Povo da China, Banco da Inglaterra e Banco Nacional Suíço em US$ trilhões (BIS, mensal, com cerca de dois meses de atraso), BCE e Banco do Japão em moeda local (FRED: ECBASSETSW, JPNASSETS) e M2 dos EUA (FRED: M2SL).",
  );
  est.bcv = est.bcv || "total";
  const box = el("div"),
    A = IN.areas || {};
  const des = () => {
    box.replaceChildren();
    if (est.bcv === "total")
      erGrafico(
        box,
        est,
        "bcP",
        [
          {nome: "Soma em dólar", cor: COR[0], largura: 2.5, pts: erSer(IN.mensal, "total")},
          {
            nome: `Soma a câmbio fixo de ${mesAno(IN.base_cambio || "2019-12-01")}`,
            cor: COR[2],
            tracejada: true,
            pts: erSer(IN.mensal, "total_cambio_fixo"),
          },
        ],
        {aria: "Ativos somados dos bancos centrais", fTip: (v) => `US$ ${f2(v)} tri`},
        "99",
      );
    else if (est.bcv === "cada")
      erGrafico(
        box,
        est,
        "bcP",
        Object.keys(A).map((k, i) => ({nome: A[k], cor: COR[i % COR.length], pts: erSer(IN.mensal, k)})),
        {aria: "Ativos de cada banco central em dólar", fTip: (v) => `US$ ${f2(v)} tri`},
        "99",
      );
    else if (est.bcv === "local") {
      const B = BC.bce_boj || {};
      box.appendChild(el("p", {class: "sub", text: "BCE, em € bilhões (semanal)"}));
      erGrafico(
        box,
        est,
        "bceP",
        [{nome: "BCE", cor: COR[0], pts: erSer(B.bce, "bce")}],
        {aria: "Ativos do BCE", fTip: (v) => `€ ${erN(v, 0)} bi`},
        "99",
      );
      box.appendChild(el("p", {class: "sub", text: "Banco do Japão, em ¥ trilhões (mensal)"}));
      erGrafico(
        box,
        est,
        "bojP",
        [{nome: "Banco do Japão", cor: COR[2], pts: erSer(B.boj, "boj")}],
        {aria: "Ativos do Banco do Japão", fTip: (v) => `¥ ${erN(v, 1)} tri`},
        "99",
      );
    } else
      erGrafico(
        box,
        est,
        "m2P",
        [{nome: "M2 dos EUA, variação em 12 meses", cor: COR[0], pts: erSer(BC.m2, "m2_12m")}],
        {aria: "M2 dos EUA em 12 meses", fTip: (v) => erPct(v, 1), zero: true},
        "99",
      );
  };
  selectEm(
    s,
    "Mostrar",
    [
      ["total", "Soma em dólar e a câmbio fixo"],
      ["cada", "Cada banco central"],
      ["local", "BCE e BoJ em moeda local"],
      ["m2", "M2 dos EUA"],
    ],
    est.bcv,
    (k) => {
      est.bcv = k;
      des();
    },
  );
  s.appendChild(box);
  des();
  if ((IN.tabela || []).length)
    tabela(
      s,
      ["Banco central", "Mês", "Ativos (US$ bi)", "12 meses em US$", "12 meses em moeda local", "% do PIB", "Pico em % do PIB"],
      IN.tabela.map((r) => [
        r.nome,
        mesAno(r.data),
        erN(r.usd_bi, 0),
        gmSinal(r.var12_usd, 1, "%"),
        gmSinal(r.var12_local, 1, "%"),
        r.pct_pib != null ? `${erN(r.pct_pib, 1)}% (${mesAno(r.pct_pib_data)})` : "–",
        r.pct_pib_pico != null ? `${erN(r.pct_pib_pico, 1)}% (${mesAno(r.pct_pib_pico_data)})` : "–",
      ]),
    );
  const fx = erUlt(erSer(IN.mensal, "total_cambio_fixo"));
  if (tot && fx)
    leitura(
      s,
      `Em ${mesAno(tot.d)}, os seis bancos centrais somavam US$ ${erN(tot.y, 1)} trilhões em ativos. Ao câmbio de ${mesAno(IN.base_cambio)}, seriam US$ ${erN(fx.y, 1)} trilhões: a diferença de US$ ${erN(Math.abs(tot.y - fx.y), 1)} trilhão ${tot.y < fx.y ? "é o efeito do dólar mais forte desde então, que reduz o valor em dólar dos balanços em euro, iene e yuan" : "é o efeito do dólar mais fraco desde então"}.`,
    );
  lqNota(s, "internacional");
  explica(
    s,
    "a soma em dólar mistura duas coisas: o que os bancos centrais fizeram com seus balanços e o câmbio. A linha a câmbio fixo tira o segundo efeito. Em % do PIB, os balanços ficam comparáveis entre países: o Banco do Japão e o Banco Nacional Suíço têm balanços próximos ou acima do PIB; o Fed, cerca de um quinto.",
    "a liquidez global não vem só do Fed. Movimentos do BCE, do Banco do Japão e do Banco do Povo da China mexem com juros, moedas e fluxos que chegam ao Brasil.",
  );
}

// Condições financeiras globais.
function lqCondicoes({est, CO}) {
  // ---------------------------------------------------------- 3. condições financeiras globais
  if (!(CO.tabela || []).length) return;
  const s = secao(
    "Condições financeiras globais",
    "Último valor, variações e percentil histórico de dólar, volatilidade, spreads, juro real, índices de condições financeiras, prêmio de prazo, estresse financeiro e pressão nas cadeias globais. Fontes na tabela.",
  );
  tabela(
    s,
    ["Indicador", "Data", "Valor", "Unidade", "1 mês", "12 meses", "Percentil", "Fonte"],
    CO.tabela.map((r) => [
      r.nome,
      fd(r.data),
      erN(r.valor, 2),
      r.unidade,
      gmSinal(r.var_1m, 2),
      gmSinal(r.var_12m, 2),
      `${lqPerc(r.percentil)}${r.anos_percentil < 9.9 ? ` (${erN(r.anos_percentil, 0)} anos)` : ""}`,
      r.fonte,
    ]),
  );
  const altos = CO.tabela.filter((r) => r.percentil != null && r.percentil >= 80),
    baixos = CO.tabela.filter((r) => r.percentil != null && r.percentil <= 20);
  leitura(
    s,
    `${altos.length} de ${CO.tabela.length} indicadores estão no quinto mais alto do próprio histórico (condição mais apertada ou pressão maior)${altos.length ? `: ${altos.map((r) => r.nome).join(", ")}` : ""}. ${baixos.length ? `No quinto mais baixo (condição mais folgada): ${baixos.map((r) => r.nome).join(", ")}.` : "Nenhum está no quinto mais baixo."}`,
  );
  est.cov = est.cov || "estresse";
  const box = el("div");
  const op = {
    estresse: [
      [CO.estresse, "ofr", "OFR"],
      [CO.estresse, "stlfsi", "Fed de St. Louis"],
    ],
    componentes: [
      [CO.ofr_componentes, "credito", "Crédito"],
      [CO.ofr_componentes, "valuation_acoes", "Valuation de ações"],
      [CO.ofr_componentes, "ativos_seguros", "Ativos seguros"],
      [CO.ofr_componentes, "financiamento", "Financiamento"],
      [CO.ofr_componentes, "volatilidade", "Volatilidade"],
    ],
    regioes: [
      [CO.ofr_regioes, "eua", "EUA"],
      [CO.ofr_regioes, "outras_avancadas", "Outras avançadas"],
      [CO.ofr_regioes, "emergentes", "Emergentes"],
    ],
  };
  const des = () => {
    box.replaceChildren();
    erGrafico(
      box,
      est,
      "coP",
      op[est.cov].map(([t, k, n], i) => ({nome: n, cor: COR[i], largura: i ? 1.5 : 2, pts: erSer(t, k)})),
      {aria: "Índices de estresse financeiro", fTip: (v) => f2(v), zero: true},
      "10",
    );
  };
  selectEm(
    s,
    "Gráfico",
    [
      ["estresse", "Estresse: OFR e St. Louis (semanal)"],
      ["componentes", "OFR por componente (média mensal)"],
      ["regioes", "OFR por região (média mensal)"],
    ],
    est.cov,
    (k) => {
      est.cov = k;
      des();
    },
  );
  s.appendChild(box);
  des();
  lqNota(s, "condicoes");
  explica(
    s,
    "os índices de estresse são construídos para ter média zero: acima de zero, estresse maior que o normal; abaixo, menor. O percentil diz onde o valor de hoje está entre os dos últimos 10 anos (100 = o mais alto). Valores altos em vários indicadores ao mesmo tempo indicam aperto amplo; um só alto pode ser um caso isolado.",
    "condições financeiras apertadas encarecem o crédito para empresas e países, inclusive o Brasil, e costumam vir com saída de capital de emergentes e dólar forte.",
  );
}

// Fluxos de capital para o Brasil.
function lqFluxosBrasil({est, FL}) {
  // ---------------------------------------------------------- 4. fluxos para o Brasil
  if (!(FL.tabela || []).length) return;
  const s = secao(
    "Fluxos de capital para o Brasil",
    "Investimento direto e em carteira (balanço de pagamentos, Banco Central, SGS 22885, 22924 e 22927), fluxo cambial financeiro (SGS 13970), reservas (SGS 13621) e saldo de estrangeiros no mercado à vista da B3. Somas em 12 meses calculadas pelo site.",
  );
  tabela(
    s,
    ["Medida", "Até", "Valor", "Variação em 12 meses", "Fonte"],
    FL.tabela.map((r) => [
      r.nome.trim(),
      r.freq === "mensal" ? mesAno(r.data) : fd(r.data),
      `${r.unidade === "R$ bi" ? "R$" : "US$"} ${erN(r.valor, 1)} bi`,
      r.var_12m == null ? "–" : gmSinal(r.var_12m, 1, " bi"),
      r.fonte,
    ]),
  );
  erGrafico(
    s,
    est,
    "flP",
    [
      {nome: "Investimento direto no país", cor: COR[0], largura: 2, pts: erSer(FL.serie_12m, "idp")},
      {nome: "Carteira (ações e títulos)", cor: COR[2], largura: 2, pts: erSer(FL.serie_12m, "carteira")},
      {nome: "dos quais ações", cor: COR[3], tracejada: true, pts: erSer(FL.serie_12m, "acoes")},
    ],
    {aria: "Investimento estrangeiro no Brasil em 12 meses", fTip: (v) => `US$ ${erN(v, 1)} bi`, zero: true},
    "10",
  );
  const idp = FL.tabela.find((r) => r.nome.startsWith("Investimento direto")),
    car = FL.tabela.find((r) => r.nome.startsWith("Investimento estrangeiro em carteira"));
  if (idp && car)
    leitura(
      s,
      `Nos 12 meses até ${mesAno(idp.data)}, entraram US$ ${erN(idp.valor, 1)} bilhões em investimento direto e ${car.valor >= 0 ? "entraram" : "saíram"} US$ ${erN(Math.abs(car.valor), 1)} bilhões em investimento em carteira. O investimento direto costuma ser mais estável; o de carteira reage mais rápido a juros e aversão a risco.`,
    );
  lqNota(s, "fluxos");
  explica(
    s,
    "valores positivos são entrada líquida de recursos estrangeiros; negativos, saída. O balanço de pagamentos registra o investimento pela natureza; o fluxo cambial registra o câmbio contratado nos bancos; o saldo da B3 olha só ações à vista. Por isso as medidas não batem entre si.",
    "fluxo estrangeiro mexe com o real e com a bolsa no curto prazo; o investimento direto ajuda a financiar o déficit em conta corrente com menos risco de reversão.",
  );
}

// Posicionamento em futuros nos EUA (CFTC).
function lqPosicoes({est, CT}) {
  // ---------------------------------------------------------- 5. posicionamento (CFTC)
  if (!(CT.tabela || []).length) return;
  const s = secao(
    "Posicionamento em futuros nos EUA (CFTC)",
    "Posição líquida da categoria mais especulativa em cada mercado (gestores de recursos em commodities; fundos alavancados em juros, moedas e índices), percentis e índice COT. Relatórios Commitments of Traders; desde 16/12/2026, duas vezes por semana (antes, posições de terça-feira).",
  );
  tabela(
    s,
    [
      "Contrato",
      "Categoria",
      "Data",
      "Posição líquida",
      "Em uma semana",
      "% da posição em aberto",
      "Percentil 3 anos",
      "Percentil 10 anos",
      "Índice COT 3 anos",
    ],
    CT.tabela.map((r) => [
      r.contrato,
      r.categoria.replace(/ \(.*\)/, ""),
      fd(r.data),
      erN(r.liquido, 0),
      gmSinal(r.var_semana, 0),
      erPct(r.pct_oi, 1),
      lqPerc(r.percentil_3a),
      lqPerc(r.percentil_10a),
      lqPerc(r.indice_cot_3a),
    ]),
  );
  const ext = CT.tabela.filter((r) => r.percentil_3a != null && (r.percentil_3a >= 90 || r.percentil_3a <= 10));
  leitura(
    s,
    ext.length
      ? `Posições nos extremos dos últimos 3 anos: ${ext.map((r) => `${r.contrato} (${r.percentil_3a >= 90 ? (r.liquido > 0 ? "muito compradas" : "bem menos vendidas que o normal") : r.liquido < 0 ? "muito vendidas" : "bem menos compradas que o normal"}, percentil ${lqPerc(r.percentil_3a)})`).join("; ")}. Extremos indicam posições concentradas, que podem acelerar o movimento contrário se forem desfeitas; não dizem quando isso acontece.`
      : "Nenhuma posição está nos extremos dos últimos 3 anos.",
  );
  if (!CT.tabela.some((r) => r.codigo === est.cot)) est.cot = CT.tabela[0].codigo;
  const box = el("div");
  const des = () => {
    box.replaceChildren();
    const r = CT.tabela.find((x) => x.codigo === est.cot),
      t = (CT.series || {})[est.cot];
    erGrafico(
      box,
      est,
      "cotP",
      [{nome: `${r.contrato}: posição líquida (contratos)`, cor: COR[0], largura: 2, pts: erSer(t, "liquido")}],
      {aria: `Posição líquida em ${r.contrato}`, fTip: (v) => erN(v, 0) + " contratos", fy: fMil, zero: "sempre"},
      "10",
    );
    box.appendChild(el("p", {class: "sub", text: "Quem está do outro lado: posição líquida de cada grupo, em % da posição em aberto"}));
    erGrafico(
      box,
      est,
      "cotP2",
      Object.entries(CT.nomes || {})
        .filter(([k]) => t && t.colunas.includes(k))
        .map(([k, nome], i) => ({
          nome,
          cor: COR[i % COR.length],
          largura: ["gestores", "alavancados"].includes(k) ? 2.5 : 1.4,
          pts: erSer(t, k),
        })),
      {aria: `Posição líquida de cada grupo, em % da posição em aberto, em ${r.contrato}`, fTip: (v) => erPct(v, 1), zero: "sempre"},
      "10",
    );
  };
  selectEm(
    s,
    "Contrato",
    CT.tabela.map((r) => [r.codigo, r.contrato]),
    est.cot,
    (k) => {
      est.cot = k;
      des();
    },
  );
  s.appendChild(box);
  des();
  lqNota(s, "cot");
  explica(
    s,
    "posição líquida positiva = a categoria está comprada (aposta em alta); negativa, vendida. Em Treasuries, os fundos alavancados costumam ficar vendidos em futuros como parte de operações de base (compram o título e vendem o futuro), então a posição vendida não é, por si só, uma aposta em alta de juros. O percentil e o índice COT mostram o quanto a posição de hoje é extrema perto do histórico.",
    "posicionamento extremo mostra onde o mercado está concentrado. Se uma notícia contraria a maioria, o desmonte das posições pode ampliar o movimento de preços.",
  );
}
