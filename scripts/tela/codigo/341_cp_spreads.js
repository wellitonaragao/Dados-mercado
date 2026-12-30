// ---------------- aba Crédito privado: spreads e emissões

// Debêntures em DI+ e incentivadas: spread médio.
function cpIndiceSpread({est, IS}) {
  if (!(IS.linhas || []).length) return;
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

// Índices de debêntures (IDA).
function cpIndicesIda({ID}) {
  if (!(ID.linhas || []).length) return;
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

// Spreads no mercado secundário.
function cpSpreads({est, SC, ip}) {
  // ---------------------------------------------------------- 1. secundário
  if (!SC.data) return;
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

// Histórico dos spreads.
function cpHistorico({est, HI, EX}) {
  // ---------------------------------------------------------- 2. histórico curto e privado vs soberano
  if (!((HI.linhas || []).length || (EX.linhas || []).length)) return;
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

// Emissões primárias.
function cpEmissoes({est, OF}) {
  // ---------------------------------------------------------- 3. emissões primárias
  if (!(OF.mensal || {}).linhas) return;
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
