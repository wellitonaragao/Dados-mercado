// ---------------- aba Crédito privado: fundos, FIDC, emissores e ciclo

// Crédito privado e ações na carteira dos fundos.
function cpNosFundos({est}) {
  // ---------------------------------------------------------- crédito e ações na carteira dos fundos (CVM, CDA)
  const FU = CPV.fundos || {};
  if (!(FU.linhas || []).length) return;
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

// Captação dos fundos de crédito.
function cpCaptacao({est}) {
  // ---------------------------------------------------------- captação dos fundos de crédito e FIDC (CVM)
  const FX = CPV.fluxo || {};
  if (!((FX.liquida || {}).linhas || []).length) return;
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

// FIDC: patrimônio, atrasos e lastro.
function cpFidc({est}) {
  const FD = CPV.fidc || {};
  if (!(FD.linhas || []).length) return;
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

// Estoque, concentração e vencimentos.
function cpEstoque({ES}) {
  // ---------------------------------------------------------- 4. estoque, concentração e vencimentos
  if (!ES.data) return;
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

// Monitor de refinanciamento e papéis com desconto.
function cpRefinanciamento({SC, ES}) {
  // ---------------------------------------------------------- 5. refinanciamento e desconto
  const RFN = ES.refin || {},
    DS = SC.desconto || {};
  if (!((RFN.emissores || []).length || (DS.linhas || []).length)) return;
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

// Indicadores financeiros dos emissores.
function cpEmissores({EM}) {
  // ---------------------------------------------------------- 6. indicadores dos emissores
  if (!(EM.linhas || []).length) return;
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

// Crédito corporativo nos EUA.
function cpEua({est, XT}) {
  // ---------------------------------------------------------- 7. exterior
  const OA = XT.oas || {};
  if (!(Object.keys(OA).length || (XT.moodys || {}).linhas)) return;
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

// Ciclo do crédito no Brasil.
function cpCiclo({est, CI}) {
  // ---------------------------------------------------------- 8. ciclo no Brasil
  if (!(CI.linhas || []).length) return;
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

// Simulador de perda esperada.
function cpSimulacao({est}) {
  // ---------------------------------------------------------- 9. simulador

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

// Entenda: crédito privado.
function cpEntenda({CF}) {
  // ---------------------------------------------------------- entenda, fontes, limitações
  if (!(CF.entenda || []).length) return;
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

// Fontes, limitações e referências.
function cpFontes({CF}) {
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
