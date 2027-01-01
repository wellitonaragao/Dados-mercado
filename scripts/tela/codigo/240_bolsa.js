// P/L calculado com a carteira de um pregão já passado (a B3 não publicou a do dia): data_carteira até a data do fechamento.
function bolsaCarteiraAntiga(P) {
  return !!(P && P.data_carteira && P.data_carteira <= P.data);
}

// O que mais de uma seção desta aba usa.
function bolsaComum(d) {
  const FL = BOL.fluxo || {},
    MK = BOL.mercado || {},
    FU = BOL.fundos || {},
    PL = BOL.pl || {};
  // P/L e prêmio da data escolhida; na última data, os números completos do dia
  const PS = PL.serie || {},
    iPL = (PS.d || []).filter((x) => x <= d).length - 1;
  const PLu = !PL.ultimo
      ? null
      : PL.ultimo.data <= d
        ? PL.ultimo
        : iPL < 0
          ? null
          : Object.fromEntries(Object.keys(PS).map((k) => [k === "d" ? "data" : k, PS[k][iPL]])),
    fX = (v) => (v == null ? "–" : f1(v) + "x");
  const EB = ESTADO.bolsa || (ESTADO.bolsa = {});
  const fBi1 = L.format("+,.1f"),
    bi = (v) => fBi1(v / 1000) + " bi";
  const dF = (FL.d || []).filter((x) => x <= d),
    tipos = FL.tipos || [];
  const soma = (k, de, ate = d) => d3.sum((FL.d || []).map((x, i) => (x > de && x <= ate ? FL[k][i] : 0)));
  // ano e mês contados pela última data do fluxo, que chega 2 dias úteis depois: na virada, os cartões seguem no período que tem dado
  const dU = dF[dF.length - 1] || d,
    anoIni = `${dU.slice(0, 4) - 1}-12-31`,
    mesIni = menosDias(dU.slice(0, 8) + "01", 1),
    ibIni = `${d.slice(0, 4) - 1}-12-31`;
  const ibS = (MK.d || []).map((x, i) => ({data: x, v: MK.ibov[i]})).filter((o) => o.v != null && o.data <= d);
  const ibU = (MK.d || []).map((x, i) => ({data: x, v: MK.ibov_usd[i]})).filter((o) => o.v != null && o.data <= d);
  const ret = (r, de) => {
    const u = r[r.length - 1],
      b = r.filter((o) => o.data <= de).pop();
    return u && b ? (u.v / b.v - 1) * 100 : null;
  };
  return {d, FL, MK, FU, PL, PLu, fX, EB, fBi1, bi, dF, tipos, soma, dU, anoIni, mesIni, ibIni, ibS, ibU, ret};
}

function visaoBolsa(d) {
  const comum = bolsaComum(d);
  bolsaCartoes(comum);
  bolsaFluxo(comum);
  bolsaCompradores(comum);
  bolsaIbovFluxo(comum);
  bolsaComparada(comum);
  relacoesForaOuAqui("ibov");
  bolsaPrecoLucro(comum);
  bolsaFundos(comum);
  bolsaProximos(comum);
}

// Cartões do alto da página.
function bolsaCartoes({d, FL, PL, PLu, fX, bi, dF, soma, dU, anoIni, mesIni, ibIni, ibS, ibU, ret}) {
  // cartões
  if (!dF.length) return;
  const ult5 = dF.slice(-5)[0];
  cartoes([
    {
      rot: `Estrangeiro em ${dU.slice(0, 4)}`,
      val: bi(soma("estrangeiro", anoIni)),
      var: `até ${fd(dF[dF.length - 1])} · B3`,
      serie: (() => {
        let a = 0;
        return FL.d.map((x, i) => (x > anoIni && x <= d ? (a += FL.estrangeiro[i]) : null));
      })(),
    },
    {rot: `Estrangeiro em ${mesAno(dU)}`, val: bi(soma("estrangeiro", mesIni)), var: `desde ${fd(menosDias(mesIni, -1))}`},
    {rot: "Estrangeiro, 5 pregões", val: bi(soma("estrangeiro", menosDias(ult5, 1))), var: `de ${fd(ult5)} a ${fd(dF[dF.length - 1])}`},
    ...(ibS.length
      ? [
          {
            rot: "Ibovespa no ano",
            val: fPct(ret(ibS, ibIni)) + "%",
            var: `${L.format(",.0f")(ibS[ibS.length - 1].v)} pontos`,
            serie: ibS.slice(-120).map((o) => o.v),
          },
          {rot: "Ibovespa no ano em US$", val: fPct(ret(ibU, ibIni)) + "%", var: "convertido pela PTAX"},
        ]
      : []),
    ...(PLu
      ? [
          {
            rot: "P/L do Ibovespa",
            val: fX(PLu.pl),
            var: bolsaCarteiraAntiga(PLu)
              ? `12 meses; carteira da B3 de ${fd(PLu.data_carteira)}`
              : `12 meses; sem extremos ${fX(PLu.pl_sem_extremos)}; sem commodities ${fX(PLu.pl_sem_commodities)}`,
            serie: (PL.serie || {}).pl,
          },
          {
            rot: "Prêmio de risco da bolsa",
            val: L.format("+.1f")(PLu.premio) + " p.p.",
            var: `lucro/preço ${f1(PLu.lucro_preco)}% − NTN-B 10a ${f1(PLu.juro_real_10a)}%`,
            serie: (PL.serie || {}).premio,
          },
        ]
      : []),
  ]);
}

// Fluxo por tipo de investidor.
function bolsaFluxo({d, FL, EB, fBi1, bi, dF, tipos, soma, anoIni, mesIni}) {
  // 1. fluxo acumulado por tipo
  if (!dF.length) return;
  const s = secao(
    "Fluxo na bolsa por tipo de investidor",
    "Saldo de compras menos vendas no mercado à vista da B3, em R$ bilhões, acumulado desde o início do período. Fonte: B3, Boletim Diário do Mercado (participação dos investidores, divulgada com 2 dias úteis de atraso), atualizado todo dia pela coleta. Histórico desde dez/2025.",
  );
  explica(
    s,
    "cada linha soma o saldo diário de um tipo de investidor. Linha subindo = comprou mais do que vendeu. Como toda compra tem uma venda do outro lado, as linhas somam zero: quando o estrangeiro compra, alguém (em geral o institucional local) está vendendo.",
    "o estrangeiro costuma puxar os movimentos grandes do Ibovespa. Institucional vendendo de forma contínua costuma refletir resgates de fundos de ações e multimercados.",
  );
  const est = EB.acum || (EB.acum = {p: "ano"});
  const g = el("div", {class: "grafico"}),
    leg = el("div"),
    tb = el("div");
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Desde:"}),
      grupoOpcoes(
        [
          ["ano", "Início do ano"],
          ["12m", "12 meses"],
          ["mes", "Início do mês"],
        ],
        est.p,
        (v) => {
          est.p = v;
          pinta();
        },
      ),
    ),
  );
  s.append(g, leg, tb);
  const pinta = () => {
    const de = est.p === "ano" ? anoIni : est.p === "mes" ? mesIni : menosDias(d, 365);
    const idx = FL.d.map((x, i) => i).filter((i) => FL.d[i] > de && FL.d[i] <= d);
    const series = tipos.map(([k, nome], j) => {
      let a = 0;
      return {
        nome,
        cor: k === "outros" ? CINZA : COR[j],
        tracejada: k === "outros",
        pts: idx.map((i) => ({x: pData(FL.d[i]), y: (a += FL[k][i]) / 1000})),
      };
    });
    linhas(g, {
      fx: d3.utcFormat("%d/%m"),
      nx: (W) => (W < 600 ? 4 : 8),
      fy: (v) => L.format(",.0f")(v),
      fTip: (v) => fBi1(v) + " bi",
      zero: true,
      H: 320,
      series,
      aria: "Fluxo acumulado por tipo de investidor",
      tituloTip: fdcMacro,
    });
    leg.replaceChildren();
    legenda(
      leg,
      series.map((z) => [z.nome, z]),
    );
    tb.replaceChildren();
    const u = idx.length ? FL.d[idx[idx.length - 1]] : d;
    const lin = tipos.map(([k, nome]) => [nome, bi(soma(k, mesIni, u)), bi(soma(k, anoIni, u)), bi(soma(k, menosDias(u, 365), u))]);
    tabela(tb, ["Investidor", "No mês", "No ano", "12 meses"], lin);
  };
  pinta();
  const ae = soma("estrangeiro", anoIni),
    ai = soma("institucional", anoIni),
    ap = soma("pessoa_fisica", anoIni);
  leitura(
    s,
    `No ano até ${fd(dF[dF.length - 1])}, o estrangeiro ${ae >= 0 ? "comprou" : "vendeu"} R$ ${L.format(",.1f")(Math.abs(ae) / 1000)} bi a mais do que ${ae >= 0 ? "vendeu" : "comprou"}; o institucional local ficou ${ai >= 0 ? "comprador" : "vendedor"} em R$ ${L.format(",.1f")(Math.abs(ai) / 1000)} bi e a pessoa física, ${ap >= 0 ? "compradora" : "vendedora"} em R$ ${L.format(",.1f")(Math.abs(ap) / 1000)} bi.`,
  );
}

// Quem compra e quem vende, por mês.
function bolsaCompradores({d, FL, fBi1, dF, tipos}) {
  // 2. quem compra e quem vende, por mês
  if (dF.length) {
    const s = secao(
      "Quem compra e quem vende – saldo por mês",
      "Saldo mensal de cada tipo de investidor no mercado à vista da B3, em R$ bilhões. Barras acima de zero = compradores no mês; abaixo = vendedores. Fonte: B3.",
    );
    explica(
      s,
      "cada barra é um mês, dividida pelos tipos de investidor. Como compras e vendas se compensam, a parte de cima e a de baixo têm o mesmo tamanho; o que importa é quem está de cada lado.",
      "mostra se a alta ou a queda do mês veio com o estrangeiro entrando ou saindo, que é o fluxo que mais pesa no preço.",
    );
    const meses = Array.from(new Set(dF.map((x) => x.slice(0, 7))));
    const rows = meses.map((m) => ({
      x: m + "-01",
      vals: tipos.map(([k]) => d3.sum(FL.d.map((x, i) => (x.startsWith(m) && x <= d ? FL[k][i] : 0))) / 1000),
      total: null,
    }));
    const comps = tipos.map(([k, nome], j) => ({nome, cor: k === "outros" ? "#AEBDCB" : COR[j]}));
    // mês incompleto: o primeiro, se a série começa depois do dia 5; o último, se a data vai até antes do dia 25
    const dM = dF.filter((x) => x <= d),
      parciais = new Map();
    if (dM.length && +dM[0].slice(8, 10) > 5) parciais.set(dM[0].slice(0, 7), `${mesAno(dM[0])} começa em ${fd(dM[0]).slice(0, 5)}`);
    if (dM.length && +dM[dM.length - 1].slice(8, 10) < 25)
      parciais.set(dM[dM.length - 1].slice(0, 7), `${mesAno(dM[dM.length - 1])} vai até ${fd(dM[dM.length - 1]).slice(0, 5)}`);
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    barrasEmpilhadas(g, {
      rows,
      comps,
      H: 300,
      fx: (m) => mesAno(m) + (parciais.has(m.slice(0, 7)) ? "*" : ""),
      fy: (v) => L.format(",.0f")(v),
      fTip: (v) => fBi1(v) + " bi",
      fTit: (m) => mesAno(m),
      nomeTotal: "Mês",
      aria: "Saldo mensal por tipo de investidor",
    });
    legenda(
      s,
      comps.map((c) => [c.nome, {...c, tipo: "colunas"}]),
    );
    if (parciais.size) s.appendChild(el("p", {class: "nota", text: `* Mês incompleto: ${[...parciais.values()].join("; ")}.`}));
  }
}

// Ibovespa e fluxo estrangeiro.
function bolsaIbovFluxo({d, FL, fBi1, dF, ibS}) {
  // 3. Ibovespa e fluxo estrangeiro (dois gráficos com o mesmo período; sem eixo duplo)
  if (!(dF.length && ibS.length)) return;
  const s = secao(
    "Ibovespa e fluxo estrangeiro",
    "Em cima, o Ibovespa em pontos; embaixo, o saldo estrangeiro acumulado no mesmo período, em R$ bilhões. Fontes: Yahoo Finance (Ibovespa, fonte não oficial) e B3.",
  );
  explica(
    s,
    "os dois gráficos usam o mesmo período, um embaixo do outro, para comparar os movimentos sem misturar escalas. Quando as duas linhas sobem juntas, o estrangeiro está puxando a alta.",
    "se o Ibovespa sobe sem o estrangeiro, a alta depende do investidor local, que tende a ser mais sensível a resgates de fundos.",
  );
  const de = dF[0],
    g1 = el("div", {class: "grafico", style: "min-height:0"}),
    g2 = el("div", {class: "grafico", style: "min-height:0"});
  s.append(g1, g2);
  linhas(g1, {
    fx: fMesAnoT,
    nx: (W) => (W < 600 ? 4 : 8),
    fy: (v) => L.format(",.0f")(v),
    H: 240,
    aria: "Ibovespa",
    tituloTip: fdcMacro,
    series: [{nome: "Ibovespa (pontos)", cor: COR[0], pts: ibS.filter((o) => o.data >= de).map((o) => ({x: pData(o.data), y: o.v}))}],
  });
  let a = 0;
  linhas(g2, {
    fx: fMesAnoT,
    nx: (W) => (W < 600 ? 4 : 8),
    fy: (v) => L.format(",.0f")(v),
    fTip: (v) => fBi1(v) + " bi",
    zero: true,
    H: 200,
    aria: "Fluxo estrangeiro acumulado",
    tituloTip: fdcMacro,
    series: [
      {
        nome: "Estrangeiro acumulado (R$ bi)",
        cor: COR[1],
        pts: FL.d
          .map((x, i) => ({x, v: FL.estrangeiro[i]}))
          .filter((o) => o.x <= d)
          .map((o) => ({x: pData(o.x), y: (a += o.v) / 1000})),
      },
    ],
  });
  legenda(s, [
    ["Ibovespa (pontos)", {cor: COR[0]}],
    ["Estrangeiro acumulado desde " + fd(de) + " (R$ bi)", {cor: COR[1]}],
  ]);
}

// Ibovespa em reais e em dólar contra o mundo.
function bolsaComparada({d, MK, EB, ibS}) {
  // 4. Ibovespa em reais e em dólar contra emergentes e mundo
  if (!ibS.length) return;
  const s = secao(
    "Ibovespa em reais e em dólar, contra emergentes e o mundo",
    "Retorno acumulado desde o início do período. Ibovespa (retorno total) em pontos e convertido em dólar pela PTAX; MSCI Emergentes e MSCI ACWI pelos ETFs EEM e ACWI, em dólar, com dividendos reinvestidos. Fontes: Yahoo Finance (fonte não oficial) e Banco Central.",
  );
  explica(
    s,
    "a linha do Ibovespa em dólar mostra o que o investidor estrangeiro ganhou: soma a bolsa e o câmbio. Comparar com emergentes e com o mundo mostra se o Brasil está andando junto ou descolado.",
    "a bolsa brasileira barata ou cara contra os pares, em dólar, é o que decide boa parte do fluxo estrangeiro.",
  );
  const sr = (k) => (MK.d || []).map((x, i) => ({data: x, v: MK[k][i]}));
  blocoSeries(
    s,
    EB.comp || (EB.comp = {}),
    [
      [
        "c",
        "Ibovespa × pares",
        () => [
          {nome: "Ibovespa em R$", cor: COR[0], largura: 2.5, acum: true, rows: sr("ibov")},
          {nome: "Ibovespa em US$", cor: COR[4], acum: true, rows: sr("ibov_usd")},
          {nome: "MSCI Emergentes (EEM) em US$", cor: COR[1], acum: true, rows: sr("eem")},
          {nome: "MSCI ACWI (ACWI) em US$", cor: COR[2], acum: true, rows: sr("acwi")},
        ],
      ],
      [
        "dd",
        "Queda desde o pico (Ibovespa)",
        () => {
          let mx = -Infinity;
          return [
            {
              nome: "Ibovespa – queda desde o último pico",
              cor: COR[0],
              rows: sr("ibov")
                .filter((o) => o.v != null)
                .map((o) => {
                  mx = Math.max(mx, o.v);
                  return {data: o.data, v: (o.v / mx - 1) * 100};
                }),
            },
          ];
        },
      ],
    ],
    d,
    {
      preset: "12 meses",
      fy: (v) => L.format("+.0f")(v) + "%",
      fTip: (v) => fPct(v) + "%",
      zero: true,
      H: 300,
      aria: "Ibovespa contra pares",
    },
  );
}

// Preço/lucro, dividendos e prêmio de risco.
function bolsaPrecoLucro({d, PL, PLu, fX, EB}) {
  // 5. P/L, dividend yield e prêmio de risco (carteira teórica da B3 + balanços da CVM)
  if (!PLu) return;
  const s = secao(
    "Preço/lucro, dividendos e prêmio de risco do Ibovespa",
    `Calculados por este site com a carteira teórica do Ibovespa do dia (B3) e os balanços enviados à CVM. P/L = valor da carteira ÷ lucro líquido dos últimos 12 meses atribuído aos controladores, somado empresa a empresa com o peso do índice. Dividend yield = proventos em dinheiro com data-com nos últimos 12 meses ÷ valor. Prêmio = lucro/preço menos o juro real da NTN-B de 10 anos (ETTJ ANBIMA). Fontes: B3 (carteira, cadastro e proventos), CVM (DFP e ITR) e ANBIMA. Série diária desde ${fd(PL.serie.d[0])}.`,
  );
  explica(
    s,
    "o P/L diz quantos anos do lucro atual o preço paga. Sem commodities tira petróleo (exploração e refino), mineração, siderurgia e celulose, cujo lucro segue o preço internacional. O prêmio compara o retorno implícito da bolsa (lucro ÷ preço) com o juro real que o Tesouro paga em 10 anos: quanto menor, menos a bolsa paga pelo risco a mais. Empresas com prejuízo entram com lucro negativo, como no índice.",
    "é o termômetro de preço da bolsa. O lucro é o contábil dos últimos 12 meses, com efeitos que não se repetem: um prejuízo grande (ou um ganho pontual) num trimestre de uma empresa de peso move o P/L do índice inteiro até esse trimestre sair da conta. O P/L sem extremos tira esses casos de forma automática (prejuízo ou P/L acima de 50x); vale olhar a tabela por empresa junto.",
  );
  const DM = PL.dy_mes || {m: [], dy: []},
    iMax = DM.dy.length ? d3.maxIndex(DM.dy) : -1;
  const concentra =
    iMax >= 0 && DM.dy[iMax] > 0.25 * PLu.dy
      ? `, dos quais ${f1(DM.dy[iMax])} p.p. vêm de proventos com data-com em ${mesAno(DM.m[iMax])}` +
        (DM.m[iMax].startsWith("2025-12")
          ? " (muitas empresas anteciparam proventos antes da tributação de dividendos que começou em 2026)"
          : "") +
        `; sem esse mês, ${f1(PLu.dy - DM.dy[iMax])}%`
      : "";
  const antiga = bolsaCarteiraAntiga(PLu);
  leitura(
    s,
    (antiga
      ? `Em ${fd(PLu.data)}, com o Ibovespa a ${L.format(",.0f")(PLu.ibov)} pontos, o P/L de 12 meses é ${fX(PLu.pl)}. A B3 não publicou a carteira teórica desse dia, e a conta usa a de ${fd(PLu.data_carteira)}, da mesma vigência: as quantidades de ações valem até a troca da carteira, e o P/L do índice inteiro depende delas e do fechamento. As divisões que dependem do peso de cada papel (sem extremos, sem commodities e mediana) ficam de fora, e as tabelas por setor e por empresa são da última carteira lida. ` +
        `O lucro sobre o preço, de ${f1(PLu.lucro_preco)}%, fica ${f1(Math.abs(PLu.premio))} p.p. ${PLu.premio >= 0 ? "acima" : "abaixo"} do juro real de 10 anos (${f1(PLu.juro_real_10a)}% em ${fd(PLu.data_juro)}). ` +
        `O dividend yield de 12 meses é de ${f1(PLu.dy)}%${concentra}. ${PLu.papeis_prejuizo} papéis com prejuízo em 12 meses.`
      : "") ||
    `Em ${fd(PLu.data)}, com o Ibovespa a ${L.format(",.0f")(PLu.ibov)} pontos, o P/L de 12 meses é ${fX(PLu.pl)}; sem os extremos (papéis com prejuízo ou P/L acima de 50x, que somam ${f1(PLu.peso_extremos)}% do índice), ${fX(PLu.pl_sem_extremos)}. Sem commodities, ${fX(PLu.pl_sem_commodities)}; nas commodities, que pesam ${f1(PLu.peso_commodities)}% do índice, ${fX(PLu.pl_commodities)}. ` +
      (PLu.pl_sem_vale_petro != null
        ? `Sem Vale e Petrobras (${f1(PLu.peso_vale_petro)}% do índice), ${fX(PLu.pl_sem_vale_petro)}. `
        : "") +
      (PLu.pl_mediana != null ? `A mediana dos P/L dos papéis com lucro é ${fX(PLu.pl_mediana)}. ` : "") +
      `O lucro sobre o preço, de ${f1(PLu.lucro_preco)}%, fica ${f1(Math.abs(PLu.premio))} p.p. ${PLu.premio >= 0 ? "acima" : "abaixo"} do juro real de 10 anos (${f1(PLu.juro_real_10a)}% em ${fd(PLu.data_juro)}). ` +
      `O dividend yield de 12 meses é de ${f1(PLu.dy)}%${concentra}. ${PLu.papeis_prejuizo} papéis com prejuízo em 12 meses (${f1(PLu.peso_prejuizo)}% do índice).`,
  );
  // setores: fatia do lucro menos fatia do valor
  const ST = PL.setores || {nome: []};
  const itens = ST.nome
    .map((n, i) => ({
      rot: n,
      v: ST.peso_lucro[i] - ST.peso[i],
      txt: L.format("+.1f")(ST.peso_lucro[i] - ST.peso[i]),
      cor: ST.peso_lucro[i] >= ST.peso[i] ? COR[0] : COR[1],
      titulo: `${n}: ${f1(ST.peso[i])}% do valor do índice e ${f1(ST.peso_lucro[i])}% do lucro`,
    }))
    .sort((a, b) => b.v - a.v);
  s.appendChild(el("h3", {class: "resumo-tit", text: "Fatia do lucro menos fatia do valor do índice, por setor (p.p.)"}));
  barrasDesvio(s, itens, {
    ml: 128,
    fx: (v) => (v === 0 ? "0" : L.format("+.0f")(v)),
    aria: "Fatia do lucro menos fatia do valor, por setor",
  });
  s.appendChild(
    el("p", {
      class: "nota",
      text: "À direita do zero, o setor responde por mais lucro do que pesa no índice (P/L abaixo do índice); à esquerda, o contrário. Setores pela classificação da B3.",
    }),
  );
  tabela(
    s,
    ["Setor", "No índice", "No lucro", "P/L"],
    itens.map((it) => {
      const i = ST.nome.indexOf(it.rot);
      return [it.rot, f1(ST.peso[i]) + "%", f1(ST.peso_lucro[i]) + "%", ST.pl[i] == null ? "prejuízo" : fX(ST.pl[i])];
    }),
  );
  // proventos por mês da data-com
  if (DM.m.length) {
    s.appendChild(el("h3", {class: "resumo-tit", text: "Dividend yield de 12 meses aberto pelo mês da data-com (% do valor do índice)"}));
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    barrasEmpilhadas(g, {
      rows: DM.m.map((m, i) => ({x: m, vals: [DM.dy[i]], total: null})),
      comps: [{nome: "Proventos", cor: COR[0]}],
      H: 220,
      fx: (m) => mesAno(m),
      fy: (v) => f1(v),
      fTip: (v) => L.format(",.2f")(v) + "%",
      fTit: (m) => mesAno(m),
      nomeTotal: "Mês",
      aria: "Dividend yield por mês da data-com",
    });
  }
  // tabela por empresa
  const E = PL.empresas || {cod: []},
    est = EB.plTab || (EB.plTab = {v: "20"});
  s.appendChild(el("h3", {class: "resumo-tit", text: "Por papel, em ordem de peso no índice"}));
  const tb = el("div");
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      grupoOpcoes(
        [
          ["20", "20 maiores pesos"],
          ["todas", "Todos os papéis"],
          ["cmd", "Só commodities"],
        ],
        est.v,
        (v) => {
          est.v = v;
          pintaTab();
        },
      ),
    ),
  );
  s.appendChild(tb);
  const pintaTab = () => {
    tb.replaceChildren();
    const idx = E.cod
      .map((_, i) => i)
      .filter((i) => est.v !== "cmd" || E.commodity[i])
      .slice(0, est.v === "20" ? 20 : undefined);
    tabela(
      tb,
      ["Papel", "Empresa", "Setor", "Peso", "P/L", "Lucro 12m (R$ bi)", "DY", "Balanço"],
      idx.map((i) => [
        E.cod[i],
        E.nome[i],
        E.setor[i],
        f1(E.peso[i]) + "%",
        E.pl[i] == null ? (E.lucro_bi[i] != null && E.lucro_bi[i] < 0 ? "prejuízo" : "–") : fX(E.pl[i]),
        E.lucro_bi[i] == null ? "–" : L.format(",.2f")(E.lucro_bi[i]),
        f1(E.dy[i]) + "%",
        E.balanco[i] || "–",
      ]),
    );
  };
  pintaTab();
  // série
  const SR = PL.serie || {d: []};
  if (SR.d.length >= 5) {
    const sr = (k) => SR.d.map((x, i) => ({data: x, v: SR[k][i]}));
    blocoSeries(
      s,
      EB.plSer || (EB.plSer = {}),
      [
        [
          "pl",
          "P/L",
          () => [
            {nome: "Ibovespa", cor: COR[0], largura: 2.5, rows: sr("pl")},
            {nome: "Sem extremos", cor: COR[0], pontilhada: true, rows: sr("pl_sem_extremos")},
            {nome: "Sem commodities", cor: COR[1], rows: sr("pl_sem_commodities")},
            {nome: "Commodities", cor: COR[2], rows: sr("pl_commodities")},
          ],
        ],
        [
          "pr",
          "Prêmio de risco",
          () => [
            {nome: "Lucro/preço", cor: COR[0], rows: sr("lucro_preco")},
            {nome: "NTN-B 10 anos (juro real)", cor: COR[1], rows: sr("juro_real_10a")},
            {nome: "Prêmio (p.p.)", cor: COR[2], largura: 2.5, rows: sr("premio")},
          ],
        ],
        ["dy", "Dividend yield", () => [{nome: "Dividend yield 12 meses", cor: COR[0], rows: sr("dy")}]],
      ],
      d,
      {preset: "Tudo", fy: (v) => f1(v), fTip: (v) => f1(v), H: 280, aria: "P/L, prêmio de risco e dividend yield do Ibovespa"},
    );
  } else
    s.appendChild(
      el("p", {
        class: "nota",
        text: `A série histórica começa em ${fd(SR.d[0])} e cresce a cada dia útil; o gráfico no tempo aparece quando houver uma semana de dados.`,
      }),
    );
  s.appendChild(
    el("p", {
      class: "nota",
      text: "Lucro de 12 meses: último ITR (acumulado no ano) mais a DFP do ano anterior menos o mesmo período do ano anterior; demonstração consolidada. Units e preferenciais com direito econômico múltiplo convertidos em ações ordinárias equivalentes pela razão dos proventos (ex.: KLBN11 = 5, IGTI11 = 7). Proventos com data-com antes de desdobramento, grupamento ou bonificação ajustados para a base atual de ações. Valores brutos (juros sobre capital próprio antes do imposto). DY de 0,0% = nenhum provento com data-com nos últimos 12 meses.",
    }),
  );
}

// Fundos de ações: captação líquida.
function bolsaFundos({d, FU, fBi1}) {
  // 6. fundos de ações (CVM)
  if (!(FU.m || []).length) return;
  const s = secao(
    "Fundos de ações – captação líquida por mês",
    "Aplicações menos resgates dos fundos classificados como ações na CVM, em R$ bilhões. Meses com informe incompleto ficam de fora. Fonte: CVM, informe diário dos fundos.",
  );
  explica(
    s,
    "barra abaixo de zero = mais resgates que aplicações no mês. Resgates obrigam os gestores a vender ações, o que aparece como venda do investidor institucional no fluxo da B3.",
    "resgates longos nos fundos de ações deixam a bolsa mais dependente do estrangeiro.",
  );
  const rows = FU.m
    .map((m, i) => ({x: m, vals: [FU.liquida[i]], total: null}))
    .filter((r) => r.x <= d)
    .slice(-36);
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  barrasEmpilhadas(g, {
    rows,
    comps: [{nome: "Captação líquida", cor: COR[0]}],
    H: 260,
    fx: (m) => mesAno(m),
    fy: (v) => L.format(",.0f")(v),
    fTip: (v) => fBi1(v) + " bi",
    fTit: (m) => mesAno(m),
    nomeTotal: "Mês",
    aria: "Captação líquida dos fundos de ações",
  });
  const u12 = rows.slice(-12),
    sm = d3.sum(u12, (r) => r.vals[0]);
  if (u12.length)
    leitura(
      s,
      `Nos últimos 12 meses até ${mesAno(u12[u12.length - 1].x)}, os fundos de ações tiveram ${sm >= 0 ? "captação líquida" : "resgate líquido"} de R$ ${L.format(",.1f")(Math.abs(sm))} bi.`,
    );
}

// Próximos indicadores da aba.
function bolsaProximos({}) {
  // 7. próximos indicadores

  const s = secao("Próximos indicadores desta aba", "O que falta para completar a leitura da bolsa local e de onde viriam os dados.");
  tabelaTexto(
    s,
    ["Indicador", "Como seria calculado", "Fonte pública"],
    [
      [
        "Histórico do P/L antes de dez/2026",
        "a mesma conta com as carteiras e os preços de cada data passada",
        "B3 (carteiras anteriores e cotações históricas) e CVM",
      ],
      [
        "Aluguel de ações (posições vendidas)",
        "saldo de ações alugadas em % do free float, por papel e no total",
        "B3 (empréstimo de ativos, arquivo diário)",
      ],
    ],
  );
  s.appendChild(
    el(
      "p",
      {class: "nota"},
      "O P/L, o dividend yield e o prêmio de risco já estão na seção acima; o histórico deles começa em dez/2026. O fluxo de fundos por classe (ações, multimercado, renda fixa e previdência) já está na página ",
      el("a", {href: "atividade.html?sec=Fluxo%20da%20ind%C3%BAstria%20de%20fundos#atividade", text: "Atividade"}),
      ".",
    ),
  );
}

// Agregados monetários (prévia): M1, M2 e M4 do Banco Central, variação em 12 meses.
function visaoAgregados(d) {
  const A = D.agregados || {};
  if (!(A.d || []).length) return;
  const s = secao(
    "Agregados monetários – M1, M2 e M4",
    "Meios de pagamento no conceito do Banco Central, saldo no fim do mês. M1 = papel-moeda com o público e depósitos à vista; M2 = M1 + depósitos de poupança, a prazo e títulos privados; M4 = M2 + fundos e títulos públicos em poder do público. Fonte: Banco Central, SGS 27791 (M1), 27810 (M2) e 27815 (M4).",
  );
  explica(
    s,
    "o gráfico mostra quanto cada agregado cresceu em 12 meses. M1 é o dinheiro para gastar já; M2 e M4 incluem aplicações. M1 crescendo devagar com juro alto é o sinal clássico de política monetária apertada: as pessoas tiram dinheiro da conta para aplicar.",
    "a aceleração do M1 costuma antecipar a retomada do consumo e do crédito; M4 crescendo bem acima do PIB nominal indica mais poupança financeira, que acaba em títulos públicos, fundos e previdência.",
  );
  const ult = A.d.filter((x) => x <= d).length - 1;
  if (ult >= 12)
    leitura(
      s,
      `Em ${mesAno(A.d[ult])}, em 12 meses: M1 ${fPct(A.m1_12m[ult])}%, M2 ${fPct(A.m2_12m[ult])}% e M4 ${fPct(A.m4_12m[ult])}%. Saldo do M4: R$ ${L.format(",.0f")(A.m4[ult])} bilhões.`,
    );
  const sr = (k) => A.d.map((x, i) => ({data: x, v: A[k][i]}));
  blocoSeries(
    s,
    ESTADO.agr || (ESTADO.agr = {}),
    [
      [
        "v",
        "Variação em 12 meses",
        () => [
          {nome: "M1", cor: COR[0], rows: sr("m1_12m")},
          {nome: "M2", cor: COR[1], rows: sr("m2_12m")},
          {nome: "M4", cor: COR[2], rows: sr("m4_12m")},
        ],
      ],
      [
        "n",
        "Saldo (R$ bilhões)",
        () => [
          {nome: "M1", cor: COR[0], rows: sr("m1")},
          {nome: "M2", cor: COR[1], rows: sr("m2")},
          {nome: "M4", cor: COR[2], rows: sr("m4")},
        ],
      ],
    ],
    d,
    {
      preset: "Tudo",
      mensal: true,
      fy: (v) => L.format(",.0f")(v),
      fTip: (v) => L.format(",.1f")(v),
      zero: true,
      H: 300,
      aria: "Agregados monetários",
    },
  );
  s.appendChild(
    el("p", {
      class: "nota",
      text: "Histórico desde dez/2001, atualizado na coleta diária do SGS (série mensal; o dado novo sai por volta do dia 25 do mês seguinte).",
    }),
  );
}
