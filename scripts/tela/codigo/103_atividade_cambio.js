// ---------------- páginas Atividade e Brasil: atividade, câmbio e termômetros de recessão

// Atividade, emprego e crédito.
function brasilAtividade({d, EM}) {
  // ---------------- 7. Atividade e fiscal
  const s7 = secao(
    "Atividade, emprego e crédito",
    "IBC-Br: variação da média de 12 meses sobre os 12 meses anteriores. PIB: taxa acumulada em 4 trimestres (IBGE). Emprego, renda e crédito: IBGE e Banco Central. Dívida e resultado primário estão na página Fiscal.",
  );
  explica(
    s7,
    'o IBC-Br é uma prévia mensal do PIB feita pelo Banco Central; acima de zero, a economia está crescendo. "Indústria, varejo e serviços" (IBGE) antecipam o PIB; "Desemprego", "Emprego formal" (Novo Caged), "Renda real" e "Crédito" mostram o ritmo do mercado de trabalho e dos empréstimos: desemprego baixo, renda subindo e crédito crescendo rápido pressionam a inflação.',
    "economia aquecida pressiona a inflação e a Selic; economia esfriando abre espaço para cortes, o que favorece os títulos prefixados e as NTN-B longas.",
  );
  blocoSeries(
    s7,
    EM.ativ,
    [
      [
        "ativ",
        "Atividade",
        () => [
          {nome: "IBC-Br – 12 meses", rows: serieSG("24364_12m")},
          {nome: "PIB – 4 trimestres", pontos: true, rows: MACRO.pib.map((r) => ({data: r.data, v: r.pib_4tri}))},
        ],
      ],
      [
        "ibge",
        "Indústria, varejo e serviços",
        () => {
          const X = MC.extras || {};
          const g = (k) => (X[k] ? X[k].d.map((dd, i) => ({data: dd, v: X[k].v[i]})) : []);
          return [
            {nome: "Produção industrial (PIM)", rows: g("ibge_PIM_12m")},
            {nome: "Varejo (PMC)", rows: g("ibge_PMC_12m")},
            {nome: "Serviços (PMS)", rows: g("ibge_PMS_12m")},
          ];
        },
      ],
      [
        "ibgemm",
        "Mês a mês",
        () => {
          const X = MC.extras || {};
          const g = (k) => (X[k] ? X[k].d.map((dd, i) => ({data: dd, v: X[k].v[i]})) : []);
          return [
            {nome: "Produção industrial (PIM)", pontos: true, rows: g("ibge_PIM_mm")},
            {nome: "Varejo (PMC)", pontos: true, rows: g("ibge_PMC_mm")},
            {nome: "Serviços (PMS)", pontos: true, rows: g("ibge_PMS_mm")},
          ];
        },
      ],
      ["trabalho", "Desemprego", () => [{nome: "Taxa de desocupação (PNAD Contínua)", rows: serieSG("24369")}]],
      [
        "caged",
        "Emprego formal",
        () => {
          const X = MC.extras || {};
          const g = (k) => (X[k] ? X[k].d.map((dd, i) => ({data: dd, v: X[k].v[i]})) : []);
          return [
            {nome: "Saldo de vagas em 12 meses (mil)", rows: g("caged_12m")},
            {nome: "Saldo no mês (mil)", tipo: "colunas", rows: g("caged_mes")},
          ];
        },
        {fy: L.format(",.0f")},
      ],
      [
        "renda",
        "Renda real",
        () => {
          const X = MC.extras || {};
          const g = (k) => (X[k] ? X[k].d.map((dd, i) => ({data: dd, v: X[k].v[i]})) : []);
          return [{nome: "Rendimento médio real – variação em 12 meses", rows: g("renda_real_12m")}];
        },
      ],
      [
        "credito",
        "Crédito",
        () => [
          {nome: "Saldo de crédito – variação em 12 meses", rows: serieSG("credito_12m")},
          {nome: "Inadimplência (crédito total)", rows: serieSG("21082")},
          {nome: "Inadimplência – empresas", tracejada: true, rows: serieSG("21083")},
          {nome: "Inadimplência – famílias", pontilhada: true, rows: serieSG("21084")},
        ],
      ],
    ],
    d,
    {
      preset: "10 anos",
      mensal: true,
      fy: (v) => f1(v) + "%",
      fTip: (v) => f2(v) + "%",
      zero: true,
      H: 300,
      aria: "Atividade e contas públicas",
    },
  );
}

// Câmbio e reservas internacionais.
function brasilCambio({d, EM}) {
  // ---------------- 8. Câmbio e reservas
  const s8 = secao(
    "Câmbio e reservas",
    "Dólar PTAX de venda (Banco Central) e reservas internacionais (conceito caixa), em US$ bilhões; composição por moeda e ouro, mensal, pelo formulário de reservas enviado ao FMI.",
  );
  explica(
    s8,
    "PTAX é a cotação oficial do dólar calculada pelo Banco Central. Reservas são os dólares guardados pelo BC: quanto maiores, mais proteção contra crises cambiais.",
    "dólar em alta encarece importados e pressiona a inflação; também altera o valor em reais dos investimentos no exterior.",
  );
  const RS = ((MC.mundo || {}).reservas || []).filter((r) => r[0] <= d);
  const rsSerie = (k, f = (v) => v) => RS.filter((r) => r[k] != null).map((r) => ({data: r[0], v: f(r[k], r)}));
  const RES_NOMES = ["Total", "Dólar", "Euro", "Yuan", "Libra", "Iene", "Outras moedas", "Ouro"];
  blocoSeries(
    s8,
    EM.cambio,
    [
      ["ptax", "Dólar PTAX", () => [{nome: "PTAX venda (R$)", rows: serieSG("1")}]],
      ["reservas", "Reservas", () => [{nome: "Reservas (US$ bi)", rows: serieSG("13621", (v) => v / 1000)}]],
      ...(RS.length
        ? [
            [
              "ouro_euro",
              "Ouro e euro (US$ bi)",
              () => [
                {nome: "Ouro (US$ bi)", cor: "#F0B21B", largura: 2.5, rows: rsSerie(8)},
                {nome: "Euro (US$ bi)", cor: COR[0], rows: rsSerie(3)},
              ],
            ],
            [
              "composicao",
              "Outras moedas e ouro (% do total)",
              () =>
                [3, 4, 8, 5, 6, 7].map((k, i) => ({
                  nome: RES_NOMES[k - 1] + " (% do total)",
                  ...(k === 8 ? {cor: "#F0B21B", largura: 2.5} : estilo(i)),
                  rows: rsSerie(k, (v, r) => (v / r[1]) * 100),
                })),
            ],
            ["ouro_t", "Ouro (toneladas)", () => [{nome: "Ouro (toneladas)", cor: "#F0B21B", largura: 2.5, rows: rsSerie(9)}]],
          ]
        : []),
    ],
    d,
    {preset: "5 anos", fy: (v) => f2(v), fTip: (v) => f2(v), H: 280, aria: "Dólar e reservas"},
  );
  if (RS.length) {
    const u = RS[RS.length - 1],
      a = RS.find((r) => r[0] === mesMais(u[0], -12));
    s8.appendChild(el("h3", {class: "resumo-tit", text: `Composição das reservas em ${mesAno(u[0])}`}));
    leitura(
      s8,
      `Em ${mesAno(u[0])}, as reservas somavam US$ ${f1(u[1])} bilhões. O ouro valia US$ ${f1(u[8])} bilhões (${f1((u[8] / u[1]) * 100)}% do total, ${f1(u[9])} toneladas) e o euro, US$ ${f1(u[3])} bilhões (${f1((u[3] / u[1]) * 100)}%).` +
        (a
          ? ` Em 12 meses, o ouro ${u[8] >= a[8] ? "subiu" : "caiu"} US$ ${f1(Math.abs(u[8] - a[8]))} bilhões` +
            (u[9] != null && a[9] != null
              ? Math.abs(u[9] - a[9]) < 0.5
                ? " sem compra nem venda (só variação de preço)"
                : `, com ${u[9] > a[9] ? "compra" : "venda"} de ${f1(Math.abs(u[9] - a[9]))} toneladas`
              : "") +
            "."
          : ""),
    );
    tabela(
      s8,
      ["Item", "US$ bilhões", "% do total", "Há 12 meses (US$ bi)"],
      [2, 3, 4, 5, 6, 7, 8]
        .map((k) => [RES_NOMES[k - 1], f1(u[k]), f1((u[k] / u[1]) * 100) + "%", a && a[k] != null ? f1(a[k]) : "–"])
        .concat([[el("b", {text: "Total"}), el("b", {text: f1(u[1])}), "100%", a ? f1(a[1]) : "–"]]),
    );
    s8.appendChild(
      el("p", {
        class: "nota",
        text: 'Composição por moeda e ouro: formulário de reservas que o Banco Central envia todo mês ao FMI (IRFCL, seções I e IV). "Outras moedas" são as que não fazem parte da cesta do DES (como dólar australiano, dólar canadense e won). Itens como DES e posição no FMI completam o total. Os percentuais podem diferir um pouco do Relatório de Gestão das Reservas do BC, que usa o conceito caixa.',
      }),
    );
  }
}

// Termômetros de recessão: EUA e Brasil.
function termometrosRecessao({d, EM}) {
  // ---------------- Termômetros de recessão
  [
    [
      "eua",
      "Termômetro de recessão – EUA",
      "Sinais de alerta de recessão nos EUA, avaliados mês a mês. Nos dados diários (curva, crédito, VIX), o valor é a média do mês. Fontes: FRED (Fed de St. Louis), com dados do Tesouro, do Departamento do Trabalho, da ICE BofA e da Cboe.",
    ],
    [
      "brasil",
      "Termômetro de recessão – Brasil",
      "Sinais de alerta de recessão no Brasil, avaliados mês a mês. Na curva DI, o valor é a média do mês. Fontes: BCB (IBC-Br, crédito, inadimplência, CDI), IBGE (PNAD, IPCA), Ministério do Trabalho (Caged) e B3 (curva DI).",
    ],
  ].forEach(([k, tit, sub]) => {
    const T = (MC.termometros || {})[k];
    if (!T || !(T.itens || []).length) return;
    const st = secao(tit, sub);
    st.id = "termometro-" + k;
    explica(
      st,
      "cada linha é um sinal que costuma acender antes ou no começo de uma recessão. Ponto vermelho = sinal aceso no dado mais recente. Na faixa, cada linha é um sinal e cada coluna é um mês; a primeira linha conta quantos estavam acesos: quanto mais sinais juntos, maior o risco. Um sinal isolado acende com frequência sem recessão.",
      k === "eua"
        ? "recessão nos EUA derruba bolsas globais e o juro americano, mexe no dólar e afeta os investimentos no exterior e o índice 80/20."
        : "recessão no Brasil puxa a Selic para baixo (bom para NTN-B e prefixados) e pesa sobre bolsa e crédito privado.",
    );
    const hs = T.hist.d.map((x, i) => ({data: x, v: T.hist.v[i]})).filter((o) => o.data <= d && o.v != null),
      ul = hs[hs.length - 1];
    const ac = T.itens.filter((i) => i.data <= d && i.alerta).length;
    if (ul) leitura(st, `No dado mais recente de cada indicador, ${ac} de ${T.n_sinais} sinais estão acesos.`);
    const fmt = (it) =>
      it.valor == null
        ? "–"
        : it.fmt === "pct"
          ? fPct(it.valor) + "%"
          : it.fmt === "pp"
            ? L.format("+.2f")(it.valor) + " p.p."
            : it.fmt === "mil"
              ? L.format(",.0f")(it.valor) + " mil"
              : f1(it.valor);
    tabela(
      st,
      ["Sinal", "Aceso?", "Valor", "Dado de", "Regra"],
      T.itens.map((it) => [
        it.nome,
        el("span", {class: "pill " + (it.alerta ? "vermelho" : "verde"), text: it.alerta ? "Sim" : "Não"}),
        fmt(it),
        mesAno(it.data),
        it.limite,
      ]),
    );
    st.appendChild(
      el("p", {class: "sub", text: "Quando cada sinal acendeu, mês a mês (vermelho = aceso; cinza = apagado; vazio = sem dado)"}),
    );
    const et = EM["term_" + k] || (EM["term_" + k] = {}),
      gF = el("div", {class: "grafico"}),
      nM = T.hist.d.filter((x) => x <= d).length;
    const desF = () => {
      const a = +et.p,
        ini = Math.max(0, nM - Math.round(a * 12));
      faixaSinais(
        gF,
        T.hist.d.slice(ini, nM),
        T.itens.map((it) => ({nome: it.nome, v: (it.al || []).slice(ini, nM)})),
        tit,
      );
    };
    erPeriodo(st, et, "p", desF, "99", nM / 12);
    st.appendChild(gF);
    desF();
    st.appendChild(
      el(
        "details",
        {},
        el("summary", {text: "O que cada sinal mede"}),
        ...T.itens.map((it) => el("p", {class: "sub", text: `${it.nome}: ${it.explica}`})),
      ),
    );
  });
}
