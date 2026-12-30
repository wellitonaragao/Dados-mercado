// ---------------- aba Dívida e leilões: estoque e vencimentos

// Três medidas da dívida: bruta, líquida e federal.
function pfMedidas({est, ME, CF, dbgg, dlsp, dpf}) {
  // ---------------------------------------------------------- 1. três medidas
  if (ME) {
    const s = secao(
      "Três medidas da dívida: bruta, líquida e federal",
      "Dívida bruta do governo geral (DBGG, SGS 13762) e dívida líquida do setor público (DLSP, SGS 4513), ambas do Banco Central em % do PIB; Dívida Pública Federal (DPF) = estoque do Tesouro no fim do mês (fatores de variação, Tesouro Transparente) ÷ PIB de 12 meses (SGS 4382), cálculo do site.",
    );
    pfGrafico(
      s,
      est,
      "med",
      [
        {nome: "Bruta do governo geral (DBGG)", cor: COR[0], largura: 2.5, pts: pfCol(ME, "dbgg")},
        {nome: "Líquida do setor público (DLSP)", cor: COR[1], pts: pfCol(ME, "dlsp")},
        {nome: "Dívida Pública Federal (DPF)", cor: COR[2], tracejada: true, pts: pfCol(ME, "dpf")},
      ],
      {aria: "Dívida bruta, líquida e federal em % do PIB", fTip: (v) => f1(v) + "% PIB"},
    );
    if (dbgg && dlsp)
      leitura(
        s,
        `Em ${mesAno(dbgg.d)}, a dívida bruta estava em ${pfPct(dbgg.y)} do PIB e a líquida em ${pfPct(dlsp.y)}. A diferença, de ${f1(dbgg.y - dlsp.y)} p.p., são sobretudo os ativos que a líquida desconta, como as reservas internacionais${dpf ? `; a dívida do Tesouro sozinha equivale a ${pfPct(dpf.y)} do PIB` : ""}.`,
      );
    const C = (CF.conceitos || {}).linhas || [];
    if (C.length)
      tabela(
        s,
        ["Medida", "Fonte", "O que abrange", "Ativos", "Para que serve"],
        C.map((c) => [c.medida, c.fonte, c.abrange, c.ativos, c.uso]),
      );
    if ((CF.conceitos || {})._sobre) s.appendChild(el("p", {class: "nota", text: CF.conceitos._sobre}));
    explica(
      s,
      "a bruta fica sempre acima da líquida, porque a líquida desconta ativos. Quando o real se desvaloriza, a líquida cai (as reservas em dólar valem mais) e a bruta quase não muda. A DPF é menor que a bruta porque não inclui estados, municípios nem as compromissadas do Banco Central.",
      "cada medida responde a uma pergunta: a bruta é a mais usada para sustentabilidade, a líquida para a posição patrimonial e a DPF para a gestão da dívida do Tesouro. Misturar medidas leva a conclusões erradas.",
    );
  }
}

// Custo da dívida.
function pfCusto({est, GE, cu, ce}) {
  // ---------------------------------------------------------- 2. gestão: custo e prazo
  if (!GE.custo) return;
  const s = secao(
    "Custo da dívida: estoque, emissões novas e Selic",
    "Custo médio acumulado em 12 meses do estoque da DPF e da dívida em mercado (DPMFi), custo médio das emissões em oferta pública dos últimos 12 meses (Relatório Mensal da Dívida, anexos 4.2 e 4.3, Tesouro Nacional) e Selic meta no fim do mês (SGS 432). Taxas nominais em % ao ano.",
  );
  pfGrafico(
    s,
    est,
    "custo",
    [
      {nome: "Custo médio do estoque da DPMFi", cor: COR[0], largura: 2.5, pts: pfCol(GE.custo, "custo_dpmfi")},
      {nome: "Custo médio do estoque da DPF", cor: COR[1], pts: pfCol(GE.custo, "custo_dpf")},
      {nome: "Custo das emissões (12 meses)", cor: COR[2], pts: pfCol(GE.custo, "custo_emissao")},
      {nome: "Selic meta", cor: CINZA, tracejada: true, pts: pfCol(GE.custo, "selic")},
    ],
    {aria: "Custo médio da dívida e Selic", fTip: (v) => f2(v) + "%"},
  );
  if (cu && ce)
    leitura(
      s,
      `Em ${mesAno(cu.d)}, o estoque da dívida em mercado custava ${pfPct(cu.y, 2)} ao ano e as emissões dos últimos 12 meses saíram a ${pfPct(ce.y, 2)}. ${ce.y > cu.y + 0.25 ? "Como a dívida nova custa mais que a antiga, o custo médio tende a subir conforme a dívida antiga vence." : ce.y < cu.y - 0.25 ? "Como a dívida nova custa menos que a antiga, o custo médio tende a cair conforme a dívida antiga vence." : "Dívida nova e antiga custam parecido."}`,
    );
  if ((GE.por_titulo || []).length) {
    const dt = GE.por_titulo_data || {};
    s.appendChild(
      el("p", {
        class: "sub",
        text: `Por título, em ${dt.custo ? mesAno(dt.custo) : "–"} (custo do estoque e das emissões, % a.a.; prazo médio, anos)`,
      }),
    );
    tabela(
      s,
      ["Título", "Custo do estoque", "Custo das emissões", "Prazo médio"],
      GE.por_titulo.map((r) => [r[0], r[1] == null ? "–" : f2(r[1]), r[2] == null ? "–" : f2(r[2]), r[3] == null ? "–" : f2(r[3])]),
    );
  }
  explica(
    s,
    "o custo do estoque mexe devagar, porque mistura títulos emitidos em anos diferentes; o das emissões mostra quanto o Tesouro paga hoje. A Selic puxa direto o custo das LFT e, com defasagem, o dos prefixados.",
    'o custo médio é o "i" da conta da dívida: cada ponto a mais exige mais primário para a dívida parar de subir (veja o simulador na aba Fiscal).',
  );
}

// Prazo médio e dívida que vence em 12 meses.
function pfPrazo({est, GE, pz, v12}) {
  if (!(GE.prazo || GE.vencer12)) return;
  const s = secao(
    "Prazo médio e dívida que vence em 12 meses",
    "Prazo médio da DPF e da DPMFi em anos (anexo 3.7) e parcela da DPF que vence nos 12 meses seguintes (anexo 3.3 ÷ estoque do anexo 2.4), do Relatório Mensal da Dívida.",
  );
  const series = [
    {nome: "Prazo médio da DPF (anos)", cor: COR[0], largura: 2.5, pts: pfCol(GE.prazo, "prazo_dpf")},
    {nome: "Prazo médio da DPMFi (anos)", cor: COR[1], pts: pfCol(GE.prazo, "prazo_dpmfi")},
  ];
  pfGrafico(s, est, "prazo", series, {aria: "Prazo médio da dívida", fTip: (v) => f2(v) + " anos"});
  const s2 = el("div");
  s.appendChild(s2);
  if (GE.vencer12) {
    s.appendChild(el("p", {class: "sub", text: "Parcela que vence em 12 meses (% da DPF)"}));
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    pmLinhas(g, [{nome: "Vence em 12 meses", cor: COR[3], pts: pfCol(GE.vencer12, "pct12")}], {
      aria: "Parcela da dívida que vence em 12 meses",
      H: 220,
      fTip: (v) => f1(v) + "%",
    });
  }
  if (pz && v12)
    leitura(
      s,
      `Em ${mesAno(pz.d)}, a dívida federal tinha prazo médio de ${L.format(".2f")(pz.y)} anos e ${pfPct(v12.y)} dela vencia nos 12 meses seguintes.`,
    );
  explica(
    s,
    "prazo maior e menos vencimento no curto prazo = menos dívida para refinanciar de uma vez, e menos exposição a juros altos num momento ruim.",
    "é o risco de refinanciamento: quanto mais dívida vence logo, mais o Tesouro depende das condições do mercado naquele momento.",
  );
}

// Composição por indexador e detentores.
function pfComposicao({est, GE}) {
  if (!(GE.composicao || GE.detentores)) return;
  const s = secao(
    "Composição por indexador e quem tem a dívida",
    "Participação de cada indexador no estoque da DPF (anexo 2.4) e de cada grupo de detentores na dívida em mercado (anexo 2.7), em %, do Relatório Mensal da Dívida. A aba Fiscal mostra a mesma composição calculada pelo site com o estoque por título; aqui está o número oficial.",
  );
  const corDe = (i) => COR[i % COR.length];
  const roscaUlt = (T, titulo, corDe) => {
    const ds = T.linhas.map((r) => r[0]).sort();
    const dl = ds[ds.length - 1];
    rosca(
      s,
      T.series.map((n, i) => ({nome: n, cor: corDe(i), v: (pfCol(T, n).find((p) => p.d === dl) || {}).y})),
      {aria: titulo, centro: [mesAno(dl), "última posição"]},
    );
  };
  if (GE.composicao) {
    s.appendChild(el("p", {class: "sub", text: "Por indexador (% da DPF): hoje e ao longo do tempo"}));
    roscaUlt(GE.composicao, "Dívida federal por indexador", (i) => corTitulo(GE.composicao.series[i]));
    pfGrafico(
      s,
      est,
      "comp",
      ["Taxa Flutuante", "Índice Preços", "Prefixado", "Câmbio", "Demais"]
        .filter((n) => GE.composicao.series.includes(n))
        .map((n) => ({nome: n, cor: corTitulo(n), tipo: "colunas", pts: pfCol(GE.composicao, n)})),
      {empilha: "area", yDom: [0, 100], marcos: false, aria: "Composição da dívida por indexador", fTip: (v) => f1(v) + "%"},
    );
  }
  if (GE.detentores) {
    s.appendChild(el("p", {class: "sub", text: "Por detentor (% da DPMFi): hoje e ao longo do tempo"}));
    roscaUlt(GE.detentores, "Dívida em mercado por detentor", corDe);
    pfGrafico(
      s,
      est,
      "det",
      GE.detentores.series.map((n, i) => ({
        nome: n,
        cor: corDe(i),
        tracejada: n === "Não-residentes",
        largura: n === "Não-residentes" ? 2.5 : 1.5,
        pts: pfCol(GE.detentores, n),
      })),
      {aria: "Detentores da dívida", fTip: (v) => f1(v) + "%"},
    );
  }
  const nr = GE.detentores ? pfUlt(GE.detentores, "Não-residentes") : null,
    tf = GE.composicao ? pfUlt(GE.composicao, "Taxa Flutuante") : null;
  if (nr || tf)
    leitura(
      s,
      [
        tf ? `Em ${mesAno(tf.d)}, ${pfPct(tf.y)} da dívida federal estava em taxa flutuante (sobretudo LFT, que paga a Selic).` : "",
        nr ? `Os não-residentes tinham ${pfPct(nr.y)} da dívida em mercado.` : "",
      ].join(" "),
    );
  explica(
    s,
    "mais dívida prefixada e atrelada à inflação e menos à Selic e ao câmbio = custo mais previsível. Na tabela de detentores, a parcela dos não-residentes mostra quanto o estrangeiro financia o Tesouro.",
    "dívida atrelada à Selic transmite na hora a alta de juros para o custo da dívida; uma base de detentores diversificada reduz o risco de vendas em massa num estresse.",
  );
}

// Cronograma de vencimentos.
function pfCronograma({GE}) {
  if (!GE.cronograma) return;
  const CR = GE.cronograma;
  const s = secao(
    "Cronograma de vencimentos",
    `Vencimentos da dívida em mercado (DPMFi) por mês e título nos 5 anos seguintes, em R$ bilhões, na posição de ${fd(CR.data_base)} (Relatório Mensal da Dívida, anexo 3.4).`,
  );
  const comps = [
    ["ltn_ntnf", "LTN e NTN-F"],
    ["lft", "LFT"],
    ["ntnb", "NTN-B"],
    ["ntnc", "NTN-C"],
    ["demais", "Demais"],
  ];
  const rows = CR.linhas.map((r) => ({
    x: r[0],
    vals: comps.map(([k]) => r[CR.colunas.indexOf(k)]),
    total: r[CR.colunas.indexOf("total")],
  }));
  const g = areaGrafico(s);
  barrasEmpilhadas(g, {
    rows,
    comps: comps.map(([, n]) => ({nome: n, cor: corTitulo(n)})),
    fx: (x) => mesAno(x),
    fy: (v) => f1(v),
    fTip: (v) => f1(v) + " bi",
    fTit: (x) => mesAno(x),
    nomeTotal: "Total",
    H: 280,
    aria: "Cronograma de vencimentos da dívida",
  });
  legenda(s, [...comps.map(([, n]) => [n, {cor: corTitulo(n), tipo: "colunas"}]), ["Total (traço)", {cor: "#242F3A"}]]);
  const tot12 = d3.sum(rows.slice(0, 12), (r) => r.total),
    maior = rows.reduce((a, b) => (b.total > a.total ? b : a), rows[0]);
  leitura(
    s,
    `Nos 12 meses a partir de ${mesAno(rows[0].x)} vencem ${pfBi(tot12)}. O mês mais pesado é ${mesAno(maior.x)}, com ${pfBi(maior.total)}.`,
  );
  explica(
    s,
    "as barras altas são meses de grandes vencimentos, normalmente em janeiro, abril, julho e outubro (LTN) e em março e setembro (LFT). O Tesouro costuma juntar caixa antes desses meses.",
    "mostra quando o Tesouro precisa ir ao mercado com mais força; combinado com a reserva de liquidez, diz quanto fôlego ele tem.",
  );
}

// Emissões, resgates, rolagem e reserva de liquidez.
function pfReserva({est, GE}) {
  if (!(GE.reserva || GE.emissoes)) return;
  const s = secao(
    "Emissões, resgates, rolagem e reserva de liquidez",
    "Emissões e resgates da dívida em mercado por mês, em R$ bilhões (Tesouro Transparente, anexo 1.1 do RMD); taxa de rolagem = emissões ÷ resgates da DPMFi em 12 meses (cálculo do site); reserva de liquidez do Tesouro e índice de liquidez = meses de vencimentos que a reserva cobre (anexo 6.1 do RMD).",
  );
  if (GE.emissoes) {
    const E1 = GE.emissoes,
      i = (c) => E1.colunas.indexOf(c);
    const rows = E1.linhas.slice(-36).map((r) => ({
      x: r[0],
      vals: [r[i("emissoes_dpmfi")], r[i("resgates_dpmfi")] == null ? null : -r[i("resgates_dpmfi")]],
      total: r[i("emissao_liquida_dpmfi")],
    }));
    s.appendChild(el("p", {class: "sub", text: "Emissões (positivo) e resgates (negativo) da DPMFi, últimos 36 meses (R$ bilhões)"}));
    barrasEmpilhadas(areaGrafico(s), {
      rows,
      comps: [
        {nome: "Emissões", cor: COMP_COR[1]},
        {nome: "Resgates", cor: COMP_COR[3]},
      ],
      fx: (x) => mesAno(x),
      fy: (v) => f1(v),
      fTip: (v) => f1(v) + " bi",
      fTit: (x) => mesAno(x),
      nomeTotal: "Emissão líquida",
      H: 260,
      aria: "Emissões e resgates da dívida",
    });
    legenda(s, [
      ["Emissões", {cor: COMP_COR[1], tipo: "colunas"}],
      ["Resgates", {cor: COMP_COR[3], tipo: "colunas"}],
      ["Emissão líquida (traço)", {cor: "#242F3A"}],
    ]);
    s.appendChild(el("p", {class: "sub", text: "Taxa de rolagem em 12 meses (%)"}));
    const g2 = el("div", {class: "grafico"});
    s.appendChild(g2);
    pmLinhas(
      g2,
      [
        {nome: "Rolagem 12 meses", cor: COR[0], pts: pfCol(E1, "rolagem_12m")},
        {nome: "100% (rolagem integral)", cor: CINZA, tracejada: true, pts: pfCol(E1, "rolagem_12m").map((p) => ({x: p.x, y: 100}))},
      ],
      {aria: "Taxa de rolagem", H: 220, fTip: (v) => f1(v) + "%"},
    );
  }
  if (GE.reserva) {
    s.appendChild(el("p", {class: "sub", text: "Reserva de liquidez (R$ bilhões) e índice de liquidez (meses de vencimentos cobertos)"}));
    pfGrafico(
      s,
      est,
      "res",
      [
        {nome: "Reserva de liquidez (R$ bi)", cor: COR[0], largura: 2.5, pts: pfCol(GE.reserva, "reserva")},
        {nome: "Valor prudencial: 3 meses de vencimentos (R$ bi)", cor: CINZA, tracejada: true, pts: pfCol(GE.reserva, "prudencial")},
      ],
      {aria: "Reserva de liquidez do Tesouro", fTip: (v) => f1(v) + " bi", H: 260},
    );
  }
  const ro = GE.emissoes ? pfUlt(GE.emissoes, "rolagem_12m") : null,
    re = GE.reserva ? pfUlt(GE.reserva, "reserva") : null,
    ix = GE.reserva ? pfUlt(GE.reserva, "indice") : null;
  if (ro || re)
    leitura(
      s,
      [
        ro ? `Nos 12 meses até ${mesAno(ro.d)}, o Tesouro emitiu ${pfPct(ro.y)} do que resgatou na dívida em mercado.` : "",
        re
          ? `A reserva de liquidez estava em ${pfBi(re.y)}${ix ? `, o que cobre ${L.format(".1f")(ix.y)} meses de vencimentos` : ""}.`
          : "",
      ].join(" "),
    );
  const F = GE.fatores12;
  if (F) {
    const fl = pfUlt(F, "emissao_liquida_12m"),
      fj = pfUlt(F, "juros_12m"),
      fv = pfUlt(F, "variacao_12m");
    if (fv)
      s.appendChild(
        el("p", {
          class: "nota",
          text: `Fatores de variação da DPF em 12 meses até ${mesAno(fv.d)}: variação do estoque de ${pfBi(fv.y)}, dos quais ${pfBi(fj && fj.y)} de juros apropriados e ${pfBi(fl && fl.y)} de emissão líquida (Tesouro Transparente). Os juros, e não a emissão líquida, costumam ser a maior parte do aumento.`,
        }),
      );
  }
  explica(
    s,
    "rolagem acima de 100% = o Tesouro emitiu mais do que pagou e aumentou a dívida em mercado; abaixo de 100% = usou caixa. O índice de liquidez abaixo de 3 meses é considerado baixo pelo próprio Tesouro.",
    "a reserva é o colchão que permite ao Tesouro não vender títulos em momentos de estresse, quando o mercado cobra caro.",
  );
}
