// ---------------- página Brasil: inflação e expectativas

// Surpresas de inflação: IPCA do mês contra a mediana do Focus.
function brasilSurpresas({d}) {
  // ---------------- Surpresas de inflação

  const SU = tabObj(MC.surpresas);
  if (!SU.length) return;
  const sS = secao(
    "Surpresas de inflação",
    "Surpresa = índice divulgado menos a mediana do Focus da última pesquisa antes da divulgação (p.p.). Focus mensal desde 2020.",
  );
  explica(
    sS,
    "acima de zero, a inflação veio maior que o mercado esperava; abaixo, menor. Surpresas seguidas para o mesmo lado costumam mudar as apostas para a Selic e mexer nas NTN-B curtas.",
    "o mercado reage à surpresa, não ao número em si. Uma sequência de surpresas para cima é sinal de que as expectativas e a Selic podem subir.",
  );
  const ip = SU.filter((r) => r.indicador === "IPCA" && r.mes <= d);
  const u6 = ip.slice(-6);
  if (u6.length)
    leitura(
      sS,
      `Últimos 6 IPCAs: surpresa acumulada de ${L.format("+.2f")(d3.sum(u6, (r) => r.surpresa))} p.p.; acima do Focus em ${u6.filter((r) => r.surpresa > 0.02).length} e abaixo em ${u6.filter((r) => r.surpresa < -0.02).length}. Último (${mesAno(u6[u6.length - 1].mes)}): ${f2(u6[u6.length - 1].realizado)}% contra ${f2(u6[u6.length - 1].esperado)}% esperados.`,
    );
  blocoSeries(
    sS,
    ESTADO.macro.surpresa || (ESTADO.macro.surpresa = {}),
    [
      [
        "ipca",
        "IPCA",
        () => [
          {
            nome: "Surpresa do IPCA (p.p.)",
            cor: COR[0],
            tipo: "colunas",
            rows: SU.filter((r) => r.indicador === "IPCA").map((r) => ({data: r.mes, v: r.surpresa})),
          },
        ],
      ],
      [
        "igpm",
        "IGP-M",
        () => [
          {
            nome: "Surpresa do IGP-M (p.p.)",
            cor: COR[0],
            tipo: "colunas",
            rows: SU.filter((r) => r.indicador === "IGP-M").map((r) => ({data: r.mes, v: r.surpresa})),
          },
        ],
      ],
    ],
    d,
    {
      preset: "24 meses",
      mensal: true,
      fy: (v) => L.format("+.2f")(v),
      fTip: (v) => L.format("+.2f")(v) + " p.p.",
      zero: true,
      H: 240,
      aria: "Surpresas de inflação",
    },
  );
  const PA =
    MC.projecoes_anbima && MC.projecoes_anbima.linhas
      ? MC.projecoes_anbima.linhas.map((r) => Object.fromEntries(MC.projecoes_anbima.colunas.map((c, i) => [c, r[i]])))
      : [];
  const FMr =
    MC.focus_mensal && MC.focus_mensal.linhas
      ? MC.focus_mensal.linhas.map((r) => Object.fromEntries(MC.focus_mensal.colunas.map((c, i) => [c, r[i]])))
      : [];
  const ultAnb = (ind) =>
    PA.filter((r) => r.indicador === ind && r.data_coleta_anbima <= d)
      .sort((a, b) => (a.data_coleta_anbima < b.data_coleta_anbima ? -1 : 1))
      .pop();
  const focusDe = (ind, mes, ate) =>
    FMr.filter((r) => r.indicador === ind && r.mes === mes && r.data <= ate)
      .sort((a, b) => (a.data < b.data ? -1 : 1))
      .pop();
  const frases = ["IPCA", "IGP-M"]
    .map((ind) => {
      const a = ultAnb(ind);
      if (!a) return null;
      const f = focusDe(ind, a.mes, d);
      return (
        `${ind} de ${mesAno(a.mes)}: ANBIMA projeta ${f2(+a.projecao)}% (coletada em ${fd(a.data_coleta_anbima)})` +
        (f ? `; a mediana do Focus está em ${f2(+f.mediana)}%` : "") +
        "."
      );
    })
    .filter(Boolean);
  if (frases.length)
    sS.appendChild(
      el(
        "div",
        {class: "leitura"},
        el("b", {text: "Projeção da ANBIMA × Focus: "}),
        frases.join(" "),
        el("span", {
          class: "sub",
          text: " A projeção da ANBIMA (Comitê Macroeconômico) corrige o valor nominal das NTN-B até sair o IPCA oficial; diferença grande para o Focus indica surpresa possível.",
        }),
      ),
    );
  tabela(
    sS,
    ["Mês", "Índice", "Divulgado (%)", "Esperado – Focus (%)", "Surpresa (p.p.)", "Pesquisa Focus"],
    SU.filter((r) => r.mes <= d)
      .slice(-200)
      .sort((a, b) => (a.mes < b.mes ? 1 : -1))
      .slice(0, 8)
      .map((r) => [mesAno(r.mes), r.indicador, f2(r.realizado), f2(r.esperado), L.format("+.2f")(r.surpresa), fd(r.pesquisa)]),
  );
}

// Expectativas de mercado: mediana do Focus por indicador e ano.
function brasilFocus({d, ano, EM, focusAte}) {
  // ---------------- 2. Focus
  const s2 = secao(
    "Expectativas de mercado – Focus",
    "Mediana das projeções das instituições que respondem à pesquisa semanal do Banco Central, para o ano escolhido.",
  );
  explica(
    s2,
    "cada ponto é a mediana das projeções de cerca de 100 bancos, gestoras e consultorias naquela semana. Linha subindo = o mercado está revisando a projeção para cima. Escolha o indicador e o ano; o Top 5 (tracejado) é a mediana das 5 instituições que mais acertaram, e pode ser ligado ou desligado.",
    "é o consenso do mercado: serve de base para projeções de inflação, juros e retorno real.",
  );
  const IND = [
    ["IPCA", "IPCA (%)"],
    ["Selic", "Selic (% a.a.)"],
    ["Câmbio", "Câmbio (R$/US$)"],
    ["PIB Total", "PIB (%)"],
    ["IGP-M", "IGP-M (%)"],
  ];
  const EF = EM.focus;
  if (EF.ano == null || EF.ano < ano || EF.ano > ano + 3) EF.ano = ano + 1;
  if (EF.top5 == null) EF.top5 = true;
  const ctl2 = el("div", {class: "atalhos"});
  s2.appendChild(ctl2);
  const g2 = blocoSeries(
    s2,
    EF,
    IND.map(([ind, rot]) => [
      ind,
      rot,
      () => {
        const out = [];
        for (let a = ano; a <= ano + 3; a++) {
          if (EF.ano !== "todos" && a !== EF.ano) continue;
          const rows = (FOCUS_G.get(ind) || new Map()).get(a) || [];
          if (!rows.length) continue;
          const cor = EF.ano === "todos" ? COR[(a - ano) % COR.length] : COR[0];
          out.push({nome: `${a} – mediana`, cor, rows: rows.map((r) => ({data: r.data, v: r.mediana}))});
          if (EF.top5 && rows.some((r) => r.top5 != null))
            out.push({
              nome: `${a} – Top 5`,
              cor: EF.ano === "todos" ? cor : COR[1],
              tracejada: true,
              largura: 1.5,
              rows: rows.map((r) => ({data: r.data, v: r.top5})),
            });
        }
        return out;
      },
    ]),
    d,
    {preset: "24 meses", fy: (v) => f2(v), fTip: (v) => f2(v), H: 300, aria: "Expectativas Focus ao longo do tempo"},
  );
  const bTop5 = el("button", {class: "alternar", text: "Top 5", title: "Mostra a mediana do Top 5 (as instituições que mais acertam)"});
  bTop5.setAttribute("aria-pressed", EF.top5 ? "true" : "false");
  bTop5.onclick = () => {
    EF.top5 = !EF.top5;
    bTop5.setAttribute("aria-pressed", EF.top5 ? "true" : "false");
    g2.redesenhar();
  };
  ctl2.append(
    el("span", {text: "Ano:"}),
    grupoOpcoes([...[0, 1, 2, 3].map((k) => [String(ano + k), String(ano + k)]), ["todos", "Todos"]], String(EF.ano), (v) => {
      EF.ano = v === "todos" ? "todos" : +v;
      g2.redesenhar();
    }),
    bTop5,
  );
  const dF = (FOCUS_G.get("IPCA") && ateData(FOCUS_G.get("IPCA").get(ano) || [], d)) || null;
  if (dF) {
    const d4 = menosDias(dF.data, 28);
    s2.appendChild(el("h3", {class: "resumo-tit", text: `Focus de ${fd(dF.data)} – mediana e, entre parênteses, a mudança em 4 semanas`}));
    tabela(
      s2,
      ["Indicador", ...[0, 1, 2, 3, 4].map((k) => String(ano + k))],
      IND.map(([ind, rot]) => [
        rot,
        ...[0, 1, 2, 3, 4].map((k) => {
          const a = focusAte(ind, ano + k),
            b = focusAte(ind, ano + k, d4);
          return a ? `${f2(a.mediana)}${b ? " (" + fPP(a.mediana - b.mediana) + ")" : ""}` : "–";
        }),
      ]),
    );
  }
}

// Inflação em 12 meses: IPCA, núcleos e grupos, contra a meta.
function brasilInflacao({d, EM, ipca12, ult}) {
  // ---------------- 3. Inflação
  const s3 = secao("Inflação", "Variação acumulada em 12 meses (%), com a meta de inflação (centro e intervalo de tolerância).");
  explica(
    s3,
    'a faixa azul clara é o intervalo de tolerância da meta definida pelo CMN (hoje 3%, entre 1,5% e 4,5%); se a inflação de 12 meses ficar fora dela por seis meses seguidos, o Banco Central descumpre a meta e precisa explicar por carta. Os núcleos tiram ou suavizam os preços mais voláteis (alimentos, energia) e mostram a tendência da inflação. Serviços mostra a inflação mais "teimosa" (ligada a salários); monitorados são preços definidos pelo governo (energia, combustíveis, planos de saúde). Em "Credibilidade", as expectativas do Focus para os próximos anos: quanto mais perto de 3%, mais o mercado confia que o Banco Central vai cumprir a meta.',
    "é o que o Copom olha para decidir a Selic. Inflação alta também corrói o ganho real de quem está em renda fixa prefixada ou em CDI e corrige contratos, salários e aluguéis.",
  );
  {
    const i12b = ult(ipca12),
      m = i12b ? META_INF.get(+i12b.data.slice(0, 4)) : null,
      fa = ult(serieSG("focus_ipca_a1").filter((o) => o.data <= d)),
      sv = ult(serieSG("10844_12m").filter((o) => o.data <= d));
    if (i12b && m)
      leitura(
        s3,
        `IPCA de ${f2(i12b.v)}% em 12 meses até ${mesAno(i12b.data)}, ${i12b.v > m.c + m.b ? `acima do teto da meta (${f1(m.c + m.b)}%; centro de ${f1(m.c)}%)` : i12b.v < m.c - m.b ? `abaixo do piso da meta (${f1(m.c - m.b)}%; centro de ${f1(m.c)}%)` : i12b.v > m.c ? `dentro do intervalo, mas acima do centro da meta (${f1(m.c)}%)` : `dentro do intervalo e abaixo do centro da meta (${f1(m.c)}%)`}.${sv ? ` Serviços em ${f2(sv.v)}%.` : ""}${fa ? ` O Focus espera ${f2(fa.v)}% para o ano seguinte${fa.v > m.c + 0.5 ? ", acima da meta: expectativas ainda desancoradas" : fa.v <= m.c + 0.25 ? ", perto da meta: expectativas ancoradas" : ""}.` : ""}`,
      );
  }
  const metaCentro = () =>
    serieSG("13522").map((o) => {
      const m = META_INF.get(+o.data.slice(0, 4));
      return {data: o.data, v: m ? m.c : null};
    });
  const MEDIDAS = [
    ["ipca", "IPCA", () => serieSG("13522")],
    ["ipca15", "IPCA-15", () => serieSG("7478_12m")],
    ["inpc", "INPC", () => serieSG("188_12m")],
    ["igpm", "IGP-M", () => serieSG("189_12m")],
    ["nucleos", "Média dos sete núcleos", () => serieSG("nucleos_media_12m")],
    ["ex0", "Núcleo EX0", () => serieSG("11427_12m")],
    ["ex3", "Núcleo EX3", () => serieSG("27839_12m")],
    ["ms", "Núcleo MS", () => serieSG("4466_12m")],
    ["dp", "Núcleo DP", () => serieSG("16122_12m")],
    ["servicos", "Serviços", () => serieSG("10844_12m")],
    ["livres", "Preços livres", () => serieSG("11428_12m")],
    ["monitorados", "Monitorados", () => serieSG("4449_12m")],
    ["comerc", "Comercializáveis", () => serieSG("4447_12m")],
    ["naocomerc", "Não comercializáveis", () => serieSG("4448_12m")],
    ["industriais", "Bens industriais", () => serieSG("27863_12m")],
    ["alimdom", "Alimentação no domicílio", () => serieSG("27864_12m")],
    ["naodur", "Bens não duráveis", () => serieSG("10841_12m")],
    ["semidur", "Bens semiduráveis", () => serieSG("10842_12m")],
    ["dur", "Bens duráveis", () => serieSG("10843_12m")],
    ["focus12", "Focus 12 meses à frente", () => MACRO.ipca12f.map((r) => ({data: r.data, v: r.mediana}))],
    ["focusA1", "Focus – ano seguinte", () => serieSG("focus_ipca_a1")],
    ["focusA2", "Focus – 2 anos à frente", () => serieSG("focus_ipca_a2")],
  ];
  const EI = EM.infl;
  if (!EI.sel) EI.sel = new Set(["ipca", "nucleos", "focus12"]);
  let g3 = null;
  seletorVertices(
    s3,
    MEDIDAS.map(([id, rot]) => ({id, rotulo: rot})),
    EI,
    [
      ["Padrão", () => new Set(["ipca", "nucleos", "focus12"])],
      ["Índices cheios", () => new Set(["ipca", "ipca15", "inpc", "igpm"])],
      ["Núcleos", () => new Set(["ipca", "nucleos", "ex0", "ex3", "ms", "dp"])],
      ["Grupos", () => new Set(["ipca", "servicos", "industriais", "alimdom", "monitorados"])],
      ["Bens por durabilidade", () => new Set(["ipca", "naodur", "semidur", "dur", "servicos"])],
      ["Credibilidade", () => new Set(["ipca", "focus12", "focusA1", "focusA2"])],
      ["Limpar", () => new Set()],
    ],
    () => g3 && g3.redesenhar(),
  );
  // no celular não há mouse, e tocar no nome do gráfico o esconde: os botões abaixo mostram a explicação
  {
    const txt = el("p", {class: "nucleo-txt", "aria-live": "polite"});
    const mostrar = (k) => {
      txt.textContent = `${k}: ${NUCLEO_DICA[k]}`;
      caixa.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === k)));
    };
    const caixa = el(
      "div",
      {class: "nucleo-dicas"},
      el("span", {text: "O que é cada núcleo:"}),
      Object.keys(NUCLEO_DICA).map((k) => {
        const b = el("button", {type: "button", class: "opcao", text: k, title: `${k}: ${NUCLEO_DICA[k]}`, "aria-pressed": "false"});
        b.onclick = () => mostrar(k);
        b.onpointerenter = (e) => {
          if (e.pointerType === "mouse") mostrar(k);
        };
        return b;
      }),
    );
    s3.append(caixa, txt);
  }
  g3 = blocoSeries(
    s3,
    EI,
    [
      [
        "sel",
        "Selecionadas",
        () => {
          const ids = MEDIDAS.filter(([id]) => EI.sel.has(id));
          return [
            ...ids.map(([id, rot, f], i) => ({nome: rot, ...estilo(i), ...(id.startsWith("focus") ? {tracejada: true} : {}), rows: f()})),
            /* expectativa = tracejada */ {
              nome: "Meta (centro)",
              cor: CINZA,
              tracejada: true,
              largura: 1.5,
              referencia: true,
              rows: metaCentro(),
            },
          ];
        },
      ],
    ],
    d,
    {
      preset: "5 anos",
      mensal: true,
      fy: (v) => f1(v) + "%",
      fTip: (v) => f2(v) + "%",
      H: 320,
      rotBanda: "Intervalo de tolerância da meta",
      banda: () =>
        serieSG("13522")
          .map((o) => {
            const m = META_INF.get(+o.data.slice(0, 4));
            return m ? {data: o.data, lo: m.c - m.b, hi: m.c + m.b} : null;
          })
          .filter(Boolean),
      aria: "Inflação acumulada em 12 meses e meta",
    },
  );
}

// Inflação mensal: mapa de calor dos últimos 12 meses.
function brasilInflacaoMensal({d}) {
  const mesesCal = serieSG("433")
    .filter((o) => o.data <= d)
    .slice(-12)
    .map((o) => o.data);
  if (!mesesCal.length) return;
  const s3b = secao(
    "Inflação mensal (%)",
    "Variação no mês dos últimos 12 meses divulgados e, nas colunas com *, a projeção do Focus para os próximos meses.",
  );
  explica(
    s3b,
    "cada quadrado é a inflação de um mês. Vermelho mais forte = mês de inflação mais alta; verde = inflação baixa ou deflação. As colunas com * e borda tracejada são projeções (mediana do Focus mensal) e só existem para IPCA e IGP-M.",
    "mostra a sazonalidade (meses de inflação mais alta, como início de ano) e quanto de inflação ainda falta para fechar o ano.",
  );
  const ultMes = mesesCal[mesesCal.length - 1];
  const fmRows = tabObj(MC.focus_mensal).filter((r) => r.data <= d);
  {
    const u = d3.max(fmRows, (r) => r.data),
      sb = s3b.querySelector(":scope > p.sub");
    if (u && sb) sb.textContent = sb.textContent.replace("projeção do Focus", "projeção do Focus de " + fd(u));
  }
  const dFM = fmRows.length ? fmRows[fmRows.length - 1].data : null;
  const proj = fmRows.filter((r) => r.data === dFM && r.mes > ultMes);
  const mesesProj = Array.from(new Set(proj.map((r) => r.mes)))
    .sort()
    .slice(0, 6);
  const todos = [...mesesCal, ...mesesProj];
  const lin = (rot, cod, ind) => {
    const m = new Map(serieSG(cod).map((o) => [o.data, o.v]));
    const pj = new Map(proj.filter((r) => r.indicador === ind).map((r) => [r.mes, r.mediana]));
    const nu = (rot.match(/^Núcleo (\w+)$/) || [])[1];
    return {
      rot,
      sub: nu ? NUCLEO_NOME[nu] : null,
      proj: new Set(todos.filter((x) => !m.has(x) && pj.has(x))),
      v: Object.fromEntries(todos.map((x) => [x, m.has(x) ? m.get(x) : pj.has(x) ? pj.get(x) : null])),
    };
  };
  mapaCalor(
    s3b,
    [
      lin("IPCA", "433", "IPCA"),
      lin("IPCA – serviços", "10844"),
      lin("IPCA – livres", "11428"),
      lin("IPCA – monitorados", "4449"),
      lin("IPCA – industriais", "27863"),
      lin("IPCA – alimentação no domicílio", "27864"),
      lin("IPCA – bens não duráveis", "10841"),
      lin("IPCA – bens semiduráveis", "10842"),
      lin("IPCA – bens duráveis", "10843"),
      lin("IPCA – não comercializáveis", "4448"),
      lin("IPCA-15", "7478"),
      lin("INPC", "188"),
      lin("IGP-M", "189", "IGP-M"),
      lin("Núcleo EX0", "11427"),
      lin("Núcleo EX3", "27839"),
      lin("Núcleo MS", "4466"),
      lin("Núcleo DP", "16122"),
    ],
    todos,
    {
      fmt: (v) => L.format("+.2f")(v),
      fCab: mesAno,
      fTit: mesAno,
      proj: new Set(mesesProj),
      fimVisivel: true,
      legenda: `Vermelho: inflação mais alta; verde: mais baixa ou deflação. * Projeção: mediana do Focus mensal de ${dFM ? fd(dFM) : "–"}.`,
    },
  );
  s3b.appendChild(el("h3", {class: "resumo-tit", text: "Difusão do IPCA: % dos itens com alta no mês"}));
  blocoSeries(
    s3b,
    ESTADO.macro.difusao || (ESTADO.macro.difusao = {}),
    [
      [
        "dif",
        "Difusão",
        () => [
          {nome: "Índice de difusão (%)", tipo: "colunas", cor: COR[2], rows: serieSG("21379")},
          {
            nome: "Média em 12 meses",
            cor: COR[0],
            largura: 2.5,
            rows: (() => {
              const r = serieSG("21379");
              return r.map((o, i) => ({data: o.data, v: i >= 11 ? d3.mean(r.slice(i - 11, i + 1), (z) => z.v) : null}));
            })(),
          },
        ],
      ],
    ],
    d,
    {preset: "5 anos", mensal: true, fy: f1, fTip: (v) => f1(v) + "%", H: 220, aria: "Difusão do IPCA"},
  );
}

// Inflação implícita nos títulos contra o Focus.
function brasilImplicita({d, EM}) {
  // ---------------- 4. Inflação implícita × Focus
  const s4 = secao(
    "Inflação implícita × Focus",
    'Inflação implícita = (1 + taxa prefixada) ÷ (1 + taxa real) − 1. "NTN-B × DI" usa a taxa indicativa de cada NTN-B (ANBIMA) e o DI1 do mesmo prazo (taxas de ajuste da B3), desde 2018; "ETTJ 1 ano" usa a curva da ANBIMA, desde 26/11/2026.',
  );
  explica(
    s4,
    "a inflação implícita é a inflação que faz um título prefixado e uma NTN-B do mesmo prazo renderem o mesmo. Se ela está acima do Focus, o mercado cobra um prêmio para correr o risco de inflação.",
    "com implícita acima do esperado, os prefixados tendem a render mais que as NTN-B se a inflação vier igual ao Focus; com implícita abaixo, a NTN-B (que protege da inflação) fica relativamente barata. O trecho curto da curva real é sensível à sazonalidade do IPCA.",
  );
  const BE = tabObj(MC.implicita_di);
  if (!EM.inflImp.op) EM.inflImp.op = "ntnbdi";
  blocoSeries(
    s4,
    EM.inflImp,
    [
      [
        "ntnbdi",
        "NTN-B × DI: 2, 5 e 10 anos",
        () => [
          {nome: "Implícita 2 anos", rows: BE.map((r) => ({data: r.data, v: r.be2}))},
          {nome: "Implícita 5 anos", rows: BE.map((r) => ({data: r.data, v: r.be5}))},
          {nome: "Implícita 10 anos", rows: BE.map((r) => ({data: r.data, v: r.be10}))},
          {nome: "Focus – IPCA dos próximos 12 meses", tracejada: true, rows: MACRO.ipca12f.map((r) => ({data: r.data, v: r.mediana}))},
        ],
      ],
      [
        "real",
        "Juro real NTN-B: 2, 5 e 10 anos",
        () => [
          {nome: "NTN-B 2 anos", rows: BE.map((r) => ({data: r.data, v: r.real2}))},
          {nome: "NTN-B 5 anos", rows: BE.map((r) => ({data: r.data, v: r.real5}))},
          {nome: "NTN-B 10 anos", rows: BE.map((r) => ({data: r.data, v: r.real10}))},
        ],
      ],
      [
        "um",
        "ETTJ 1 ano (ponta curta)",
        () => [
          {nome: "Implícita 1 ano (ETTJ, 252 d.u.)", rows: MACRO.infl12.map((r) => ({data: r.data, v: r.implicita}))},
          {nome: "Focus – IPCA dos próximos 12 meses", rows: MACRO.ipca12f.map((r) => ({data: r.data, v: r.mediana}))},
        ],
      ],
    ],
    d,
    {preset: "5 anos", fy: f2, fTip: (v) => f2(v) + "%", H: 260, aria: "Inflação implícita e Focus"},
  );
  s4.appendChild(
    el("p", {
      class: "nota",
      text: "A implícita de 1 ano da ETTJ sai da ponta curta da curva real da ANBIMA, que tem poucas NTN-B para se apoiar e carrega a inflação já contratada dos próximos meses (sazonalidade do IPCA). Por isso costuma ficar acima do Focus: serve para ver a direção, não o nível. Para comparar com o Focus, a referência mais firme é a implícita de 2 anos (NTN-B × DI).",
    }),
  );
  const dIA = ateData(MACRO.inflAnos, d);
  const ia = dIA ? MACRO.inflAnos.filter((r) => r.data === dIA.data) : [];
  if (ia.length) {
    s4.appendChild(el("h3", {class: "resumo-tit", text: `Inflação de cada ano – ETTJ de ${fd(dIA.data)} × Focus`}));
    tabela(
      s4,
      ["Ano", "Focus IPCA", "Implícita na ETTJ", "Implícita − Focus (p.p.)", "Pré a termo", "Real a termo"],
      ia.map((r) => [
        String(r.ano),
        r.focus != null ? f2(r.focus) : "–",
        f2(r.implicita),
        r.focus != null ? fPP(r.implicita - r.focus) : "–",
        f2(r.nominal),
        f2(r.real),
      ]),
    );
    s4.appendChild(
      el("p", {
        class: "sub nota",
        text: "Taxas a termo entre o primeiro dia útil de cada ano e o do ano seguinte, calculadas com a curva de Svensson da própria ANBIMA (os mesmos parâmetros que geram a ETTJ). O desenho irregular entre os anos (ex.: juro real a termo mais alto em 2028) vem da curva de mercado, não do cálculo.",
      }),
    );
  }

  {
    const Q = tabObj(MC.implicita_quadro);
    if (Q.length) {
      s4.appendChild(
        el("h3", {class: "resumo-tit", text: `NTN-B por vencimento em ${fd(Q[0].data)}: taxa, inflação implícita e risco (DV01)`}),
      );
      tabela(
        s4,
        ["Vencimento", "Taxa NTN-B", "DI mesmo prazo", "Implícita", "Duration (anos)", "DV01 por título (R$)"],
        Q.map((r) => [
          fd(r.vencimento),
          f4(r.taxa_ntnb),
          r.di != null ? f2(r.di) : "–",
          r.implicita != null ? f2(r.implicita) : "–",
          r.duration != null ? f2(r.duration) : "–",
          r.dv01 != null ? f2(r.dv01) : "–",
        ]),
      );
      s4.appendChild(
        el("p", {
          class: "sub nota",
          text: "Implícita = (1 + DI do mesmo prazo) ÷ (1 + taxa da NTN-B) − 1, com o DI interpolado nas taxas de ajuste da B3 (sem DI além de 2040). DV01 = quanto o preço de um título muda com 0,01 ponto na taxa.",
        }),
      );
    }
  }
}
