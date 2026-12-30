// ---------------- página Exterior: risco, commodities, fluxos e economia americana

// Séries do FRED e as calculadas pelo site.
function riscoComum({d}) {
  // ---------------- Risco e condições financeiras

  const EXT2 = MC.externo || {},
    XT = MC.extras || {};
  const sx = (cod, f = (v) => v) => {
    const x = EXT2[cod];
    return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i] == null ? null : f(x.v[i])})) : [];
  };
  const xt = (k) => {
    const x = XT[k];
    return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
  };
  return {d, sx, xt};
}

// Risco e condições financeiras: spreads de crédito e índices de condições.
function spreadsDeCredito({d, sx, xt}) {
  const sR = secao(
    "Risco e condições financeiras",
    "Spreads de crédito (ICE BofA), condições financeiras do Fed de Chicago (NFCI), prêmio de prazo do Treasury (modelo ACM do Fed de Nova York), inflação implícita americana, inclinação da curva dos EUA e balanço do Fed (FRED).",
  );
  explica(
    sR,
    "spreads de crédito são o juro extra que empresas pagam acima do governo americano: subindo, o mercado está com medo. O NFCI acima de zero indica condições financeiras mais apertadas que a média. O prêmio de prazo é a parte do Treasury de 10 anos que paga o risco de prazo, além do juro esperado. Curva americana 10 − 2 anos negativa historicamente antecede recessões.",
    "aperto financeiro lá fora costuma tirar dinheiro de emergentes, pressionando câmbio e juros longos no Brasil. Para o risco-país atual não há fonte pública gratuita (CDS e EMBI+ são pagos); o diferencial real na seção de cenário externo é a melhor aproximação.",
  );
  {
    const hy = sx("BAMLH0A0HYM2")
        .filter((o) => o.data <= d)
        .pop(),
      nf = sx("NFCI")
        .filter((o) => o.data <= d)
        .pop();
    if (hy && nf)
      leitura(
        sR,
        `Spread high yield dos EUA em ${f2(hy.v)} p.p. e NFCI em ${f2(nf.v)}: condições financeiras ${nf.v > 0 ? "mais apertadas que a média histórica" : "mais folgadas que a média histórica"}${hy.v < 3.5 ? ", com pouco prêmio de risco no crédito" : hy.v > 5 ? ", com estresse no crédito" : ""}.`,
      );
  }
  blocoSeries(
    sR,
    ESTADO.macro.risco || (ESTADO.macro.risco = {}),
    [
      [
        "spreads",
        "Spreads de crédito",
        () => [
          {nome: "High yield EUA", rows: sx("BAMLH0A0HYM2")},
          {nome: "Grau de investimento EUA", rows: sx("BAMLC0A0CM")},
          {nome: "Corporativo emergentes", rows: sx("BAMLEMCBPIOAS")},
          {nome: "Corporativo América Latina", rows: sx("BAMLEMRLCRPILAOAS")},
        ],
      ],
      ["nfci", "Condições financeiras", () => [{nome: "NFCI – Fed de Chicago", rows: sx("NFCI")}]],
      [
        "premio",
        "Prêmio de prazo EUA",
        () => [
          {nome: "Treasury 10 anos", rows: sx("DGS10")},
          {nome: "Juro médio esperado em 10 anos (ACM)", rows: xt("acm_esperado")},
          {nome: "Prêmio de prazo 10 anos (ACM)", rows: xt("acm_premio")},
        ],
      ],
      [
        "breakeven",
        "Inflação implícita EUA",
        () => [
          {nome: "10 anos", rows: sx("T10YIE")},
          {nome: "5 anos daqui a 5 anos", rows: sx("T5YIFR")},
        ],
      ],
      ["curva", "Curva EUA 10 − 2 anos", () => [{nome: "Treasury 10 anos − 2 anos (p.p.)", rows: sx("T10Y2Y")}]],
      ["balanco", "Balanço do Fed", () => [{nome: "Ativos do Fed (US$ trilhões)", rows: xt("us_balanco_fed")}]],
    ],
    d,
    {preset: "5 anos", fy: (v) => f2(v), fTip: (v) => f2(v), zero: true, H: 300, aria: "Risco e condições financeiras"},
  );
}

// Commodities.
function commodities({d, sx}) {
  // ---------------- Commodities
  const sK = secao(
    "Commodities",
    "Índice de Commodities – Brasil (IC-Br, Banco Central, em reais), minério de ferro, cobre e soja (FMI, mensais, via FRED) e petróleo Brent (EIA, diário).",
  );
  explica(
    sK,
    "o IC-Br mede, em reais, os preços das commodities que o Brasil produz. Minério e cobre refletem principalmente a demanda da China; soja e petróleo pesam na balança comercial e na inflação.",
    "commodities em alta melhoram as contas externas e tendem a valorizar o real, mas pressionam a inflação de alimentos e combustíveis.",
  );
  blocoSeries(
    sK,
    ESTADO.macro.commod || (ESTADO.macro.commod = {}),
    [
      ["icbr", "IC-Br", () => [{nome: "IC-Br (índice)", rows: serieSG("27574")}]],
      ["minerio", "Minério de ferro", () => [{nome: "Minério de ferro (US$/t)", rows: sx("PIORECRUSDM")}]],
      ["cobre", "Cobre", () => [{nome: "Cobre (US$/t)", rows: sx("PCOPPUSDM")}]],
      ["soja", "Soja", () => [{nome: "Soja (US$/t)", rows: sx("PSOYBUSDM")}]],
      ["brent", "Petróleo Brent", () => [{nome: "Brent (US$/barril)", rows: sx("DCOILBRENTEU")}]],
    ],
    d,
    {preset: "5 anos", fy: (v) => L.format(",.0f")(v), fTip: (v) => f2(v), H: 260, aria: "Commodities"},
  );
}

// Fluxo cambial e setor externo.
function fluxoCambial({d, xt}) {
  // ---------------- Setor externo e fluxo cambial
  const sF = secao(
    "Fluxo cambial e setor externo",
    "Fluxo cambial contratado (Banco Central, diário, somado por mês): comercial = exportações menos importações; financeiro = investimentos, remessas e empréstimos. Balança comercial e transações correntes acumuladas em 12 meses.",
  );
  explica(
    sF,
    "fluxo positivo = entraram mais dólares do que saíram. O comercial costuma ser positivo (o Brasil exporta mais do que importa); o financeiro mostra se o investidor está trazendo ou levando dinheiro.",
    "saída financeira forte e persistente pressiona o real. A posição dos estrangeiros em dólar futuro e DI na B3 não tem arquivo público aberto; o fluxo financeiro é o sinal mais próximo disponível.",
  );
  {
    const f12 = xt("fluxo_13970_12m")
        .filter((o) => o.data <= d)
        .pop(),
      c12 = xt("fluxo_13967_12m")
        .filter((o) => o.data <= d)
        .pop();
    if (f12 && c12)
      leitura(
        sF,
        `Em 12 meses até ${mesAno(f12.data)}: fluxo comercial de US$ ${f1(c12.v)} bi e financeiro de US$ ${f1(f12.v)} bi, com ${f12.v < 0 ? "saída de recursos pela conta financeira" : "entrada de recursos pela conta financeira"}.`,
      );
  }
  blocoSeries(
    sF,
    ESTADO.macro.fluxo || (ESTADO.macro.fluxo = {}),
    [
      [
        "f12",
        "Fluxo em 12 meses",
        () => [
          {nome: "Total", rows: xt("fluxo_13961_12m")},
          {nome: "Comercial", rows: xt("fluxo_13967_12m")},
          {nome: "Financeiro", rows: xt("fluxo_13970_12m")},
        ],
      ],
      [
        "fm",
        "Fluxo no mês",
        () => [
          {nome: "Comercial", tipo: "colunas", cor: COR[1], rows: xt("fluxo_13967_mes")},
          {nome: "Financeiro", tipo: "colunas", cor: COR[2], rows: xt("fluxo_13970_mes")},
          {nome: "Total", cor: COR[0], largura: 2.5, rows: xt("fluxo_13961_mes")},
        ],
      ],
      [
        "bp",
        "Balança e transações correntes",
        () => [
          {nome: "Balança comercial – 12 meses", rows: xt("bp_22707_12m")},
          {nome: "Transações correntes – 12 meses", rows: xt("bp_22701_12m")},
        ],
      ],
    ],
    d,
    {
      preset: "5 anos",
      mensal: true,
      fy: (v) => L.format(",.0f")(v),
      fTip: (v) => "US$ " + f1(v) + " bi",
      zero: true,
      H: 280,
      aria: "Fluxo cambial e setor externo",
    },
  );
}

// Fluxo da indústria de fundos (CVM).
function fluxoDosFundos({d}) {
  // ---------------- Fluxo da indústria de fundos (CVM)
  const FF = tabObj(MC.fluxo_fundos);
  if (!FF.length) return;
  const sFF = secao(
    "Fluxo da indústria de fundos (CVM)",
    "Captação líquida (aplicações − resgates) e patrimônio dos fundos brasileiros por classe, somados a partir do informe diário da CVM. Fundos de cotas ficam de fora para não contar o mesmo dinheiro duas vezes, e os encerrados continuam na conta da sua classe. FIDC não aparece porque só informa à CVM uma vez por mês. Desde 2021.",
  );
  explica(
    sFF,
    "mostra para onde o investidor local está levando o dinheiro: resgates seguidos em multimercados e ações e entrada em renda fixa indicam aversão a risco ou atração do CDI alto.",
    "é a principal leitura de posicionamento do investidor brasileiro, um complemento ao fluxo cambial (estrangeiro). Fluxo forte para renda fixa ajuda a sustentar a demanda por títulos públicos e crédito privado.",
  );
  const GR = ["Renda fixa", "Multimercado", "Ações", "Previdência", "Cambial"];
  const porG = (g, k) => FF.filter((r) => r.grupo === g).map((r) => ({data: r.mes, v: r[k]}));
  const acum12 = (g) => {
    const r = porG(g, "liquida");
    return r.map((o, i) => ({data: o.data, v: i >= 11 ? d3.sum(r.slice(i - 11, i + 1), (z) => z.v) : null}));
  };
  {
    const u = (g) =>
      acum12(g)
        .filter((o) => o.data < d.slice(0, 7) + "-01" && o.v != null)
        .pop();
    const rf = u("Renda fixa"),
      mm = u("Multimercado"),
      ac = u("Ações");
    if (rf && mm && ac)
      leitura(
        sFF,
        `Em 12 meses até ${mesAno(rf.data)}: renda fixa ${rf.v >= 0 ? "captou" : "perdeu"} R$ ${f1(Math.abs(rf.v))} bi, multimercados ${mm.v >= 0 ? "captaram" : "perderam"} R$ ${f1(Math.abs(mm.v))} bi e fundos de ações ${ac.v >= 0 ? "captaram" : "perderam"} R$ ${f1(Math.abs(ac.v))} bi.`,
      );
  }
  // barras: 12 meses (ou o mês) por classe e, abaixo, a captação de cada mês em pequenos gráficos, cada um com a sua escala
  {
    const ref = d.slice(0, 7) + "-01",
      estF = ESTADO.macro.fundosB || (ESTADO.macro.fundosB = {j: "12m"});
    const caixaB = el("div");
    sFF.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Barras:"}),
        grupoOpcoes(
          [
            ["12m", "Captação em 12 meses"],
            ["mes", "Captação no último mês fechado"],
          ],
          estF.j,
          (v) => {
            estF.j = v;
            desB();
          },
        ),
      ),
    );
    sFF.appendChild(caixaB);
    const desB = () => {
      caixaB.replaceChildren();
      const itens = GR.map((g) => {
        const r = (estF.j === "12m" ? acum12(g) : porG(g, "liquida")).filter((o) => o.data < ref && o.v != null).pop();
        return r ? {rot: g, v: r.v, mes: r.data} : null;
      })
        .filter(Boolean)
        .sort((x, y) => y.v - x.v);
      if (!itens.length) return;
      caixaB.appendChild(
        el("h3", {
          class: "resumo-tit",
          text: `${estF.j === "12m" ? "Captação líquida em 12 meses" : "Captação líquida no mês"} até ${mesAno(itens[0].mes)}, por classe (R$ bilhões)`,
        }),
      );
      barrasDesvio(
        caixaB,
        itens.map((i) => ({...i, cor: i.v >= 0 ? COR[0] : COR[5], txt: L.format("+,.1f")(i.v), titulo: `${i.rot}: R$ ${f1(i.v)} bi`})),
        {ml: 96, fx: (v) => L.format(",.0f")(v), aria: "Captação líquida por classe de fundo"},
      );
    };
    desB();
    const ult24 = (g) =>
      porG(g, "liquida")
        .filter((o) => o.data < ref && o.v != null)
        .slice(-24);
    const grade = el("div", {class: "multiplos"});
    sFF.appendChild(
      el("h3", {class: "resumo-tit", text: "Captação líquida mês a mês, últimos 24 meses (R$ bilhões; cada gráfico tem a sua escala)"}),
    );
    sFF.appendChild(grade);
    GR.forEach((g) => {
      const rows = ult24(g);
      if (!rows.length) return;
      const cx = el("div", {class: "multiplo"}, el("div", {class: "multiplo-tit", text: g}));
      grade.appendChild(cx);
      colunasMini(cx, rows, {aria: "Captação líquida mensal – " + g, fTip: (v) => "R$ " + f1(v) + " bi"});
    });
  }
  sFF.appendChild(el("h3", {class: "resumo-tit", text: "Patrimônio por classe (R$ trilhões)"}));
  blocoSeries(
    sFF,
    ESTADO.macro.fundos || (ESTADO.macro.fundos = {}),
    [["pl", "Patrimônio", () => GR.map((g) => ({nome: g, rows: porG(g, "pl")}))]],
    d,
    {
      preset: "Tudo",
      mensal: true,
      fy: (v) => L.format(",.1f")(v),
      fTip: (v) => "R$ " + f2(v) + " tri",
      zero: true,
      H: 280,
      aria: "Patrimônio dos fundos por classe",
    },
  );
  sFF.appendChild(
    el("p", {
      class: "sub nota",
      text: "O mês corrente do patrimônio é parcial. Fonte: CVM, informe diário e cadastro de classes (dados abertos).",
    }),
  );
}

// Economia americana: inflação, emprego e atividade.
function economiaAmericana({d, sx, xt}) {
  // ---------------- Economia americana
  const sU = secao(
    "Economia americana",
    "Inflação ao consumidor (CPI) e núcleo em 12 meses, desemprego, vagas criadas no mês (payroll) e pedidos semanais de seguro-desemprego (média de 4 semanas). Fonte: BLS e Departamento do Trabalho, via FRED.",
  );
  explica(
    sU,
    "inflação e emprego são o duplo mandato do Fed. Inflação acima de 2% e mercado de trabalho apertado (desemprego baixo, muitas vagas) levam o Fed a manter juros altos; pedidos de seguro-desemprego subindo são o primeiro sinal de enfraquecimento.",
    "juros altos nos EUA por mais tempo encarecem o dólar e limitam o espaço para o Copom cortar a Selic.",
  );
  blocoSeries(
    sU,
    ESTADO.macro.eua || (ESTADO.macro.eua = {}),
    [
      [
        "infl",
        "Inflação",
        () => [
          {nome: "CPI – 12 meses", rows: xt("us_CPIAUCSL_12m")},
          {nome: "Núcleo do CPI – 12 meses", rows: xt("us_CPILFESL_12m")},
          {nome: "Núcleo do PCE – 12 meses (medida do Fed)", rows: xt("us_PCEPILFE_12m")},
          {nome: "PCE – 12 meses", tracejada: true, rows: xt("us_PCEPI_12m")},
          {
            nome: "Meta do Fed (2%)",
            cor: CINZA,
            tracejada: true,
            referencia: true,
            rows: xt("us_CPIAUCSL_12m").map((o) => ({data: o.data, v: 2})),
          },
        ],
      ],
      ["desemprego", "Desemprego", () => [{nome: "Taxa de desemprego (%)", rows: sx("UNRATE")}]],
      ["payroll", "Payroll", () => [{nome: "Vagas criadas no mês (mil)", tipo: "colunas", rows: xt("us_payroll")}]],
      ["claims", "Seguro-desemprego", () => [{nome: "Pedidos semanais – média de 4 semanas (mil)", rows: xt("us_claims_4s")}]],
    ],
    d,
    {preset: "5 anos", mensal: true, fy: (v) => L.format(",.1f")(v), fTip: (v) => f2(v), zero: true, H: 260, aria: "Economia americana"},
  );
}

// Risco, commodities, fluxos e economia americana.
function exteriorRisco(dados) {
  const comum = riscoComum(dados);
  spreadsDeCredito(comum);
  commodities(comum);
  fluxoCambial(comum);
  fluxoDosFundos(comum);
  economiaAmericana(comum);
}
