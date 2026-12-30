// ---------------- página Fiscal: dívida, leilões, expectativas e guia (etapa 05; dados de scripts/contas/politica_fiscal.py)
const PF = D.pf || {};
const pfCol = (t, c) => {
  if (!t || !t.colunas) return [];
  const i = t.colunas.indexOf(c);
  return i < 0 ? [] : t.linhas.filter((r) => r[i] != null).map((r) => ({x: pData(r[0]), y: r[i], d: r[0]}));
};
const pfUlt = (t, c) => {
  const s = pfCol(t, c);
  return s.length ? s[s.length - 1] : null;
};
const pfPct = (v, k = 1) => (v == null ? "–" : L.format(`.${k}f`)(v) + "%");
const pfBi = (v) => (v == null ? "–" : "R$ " + L.format(",.1f")(v) + " bi");
const pfPeriodo = (s, est, chave, desenhar) => erPeriodo(s, est, chave, desenhar);
const pfCorte = (pts, anos) => {
  if (!pts.length || anos >= 99) return pts;
  const lim = new Date(pts[pts.length - 1].x);
  lim.setUTCFullYear(lim.getUTCFullYear() - anos);
  return pts.filter((p) => p.x >= lim);
};
// Rosca da composição na última data: fatias com a cor da série, separadas por um vão da cor do fundo,
// e a lista ao lado com o nome e o valor de cada parte (a cor nunca é o único sinal).
function rosca(s, itens, cfg = {}) {
  const it = itens.filter((o) => o.v != null && o.v > 0).sort((a, b) => b.v - a.v);
  if (!it.length) return;
  const box = el("div", {class: "rosca"}),
    R = 78,
    r0 = 48,
    tot = d3.sum(it, (o) => o.v);
  const svg = d3
    .create("svg")
    .attr("width", 2 * R + 4)
    .attr("height", 2 * R + 4)
    .attr("role", "img")
    .attr("aria-label", (cfg.aria || "Composição") + ": " + it.map((o) => `${o.nome} ${f1((o.v / tot) * 100)}%`).join("; "));
  const gg = svg.append("g").attr("transform", `translate(${R + 2},${R + 2})`);
  gg.selectAll("path")
    .data(
      d3
        .pie()
        .sort(null)
        .value((o) => o.v)(it),
    )
    .join("path")
    .attr("d", d3.arc().innerRadius(r0).outerRadius(R).padAngle(0.012))
    .attr("fill", (a) => a.data.cor)
    .attr("class", "rosca-fatia");
  if (cfg.centro) {
    gg.append("text").attr("text-anchor", "middle").attr("dy", "-0.2em").attr("class", "rosca-c1").text(cfg.centro[0]);
    gg.append("text").attr("text-anchor", "middle").attr("dy", "1.1em").attr("class", "rosca-c2").text(cfg.centro[1]);
  }
  box.appendChild(svg.node());
  box.appendChild(
    el(
      "ul",
      {class: "rosca-lista"},
      it.map((o) =>
        el(
          "li",
          {},
          el("i", {class: "amostra coluna-leg", style: `background:${o.cor}`}),
          el("span", {text: o.nome}),
          el("b", {text: f1((o.v / tot) * 100) + "%"}),
        ),
      ),
    ),
  );
  s.appendChild(box);
}
function pfGrafico(s, est, chave, series, opts = {}) {
  const g = el("div", {class: "grafico"});
  legenda(
    s,
    series.map((o) => [o.nome, o]),
  );
  const des = () => {
    const a = +est[chave];
    pmLinhas(
      g,
      series.map((o) => ({...o, pts: pfCorte(o.pts, a)})),
      opts,
    );
  };
  pfPeriodo(s, est, chave, des);
  s.appendChild(g);
  des();
}
function visaoPoliticaFiscal(d) {
  const est = ESTADO.pf || (ESTADO.pf = {});
  const ME = PF.medidas,
    GE = PF.gestao || {},
    LE = PF.leiloes || {},
    EX = PF.expectativas || {},
    CF = PF.cfg || {};
  if (!ME && !GE.custo) {
    const s0 = secao("Dívida, leilões e expectativas", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados da dívida nesta versão da página.");
    return;
  }
  const dbgg = pfUlt(ME, "dbgg"),
    dlsp = pfUlt(ME, "dlsp"),
    dpf = pfUlt(ME, "dpf"),
    cu = pfUlt(GE.custo, "custo_dpmfi"),
    ce = pfUlt(GE.custo, "custo_emissao"),
    pz = pfUlt(GE.prazo, "prazo_dpf"),
    v12 = pfUlt(GE.vencer12, "pct12");
  cartoes([
    {
      rot: `Dívida bruta (DBGG) – ${dbgg ? mesAno(dbgg.d) : ""}`,
      val: pfPct(dbgg && dbgg.y) + " PIB",
      var: dlsp ? `líquida (DLSP): ${pfPct(dlsp.y)} do PIB` : "",
      serie: pfCol(ME, "dbgg")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: "Dívida Pública Federal ÷ PIB",
      val: pfPct(dpf && dpf.y),
      var: "estoque do Tesouro ÷ PIB de 12 meses (cálculo do site)",
      serie: pfCol(ME, "dpf")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: `Custo médio da dívida em mercado – ${cu ? mesAno(cu.d) : ""}`,
      val: pfPct(cu && cu.y, 2) + " a.a.",
      var: ce ? `emissões dos últimos 12 meses: ${pfPct(ce.y, 2)}` : "",
      serie: pfCol(GE.custo, "custo_dpmfi")
        .slice(-36)
        .map((p) => p.y),
    },
    {rot: "Prazo médio da DPF", val: pz ? L.format(".2f")(pz.y) + " anos" : "–", var: v12 ? `${pfPct(v12.y)} vence em 12 meses` : ""},
  ]);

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

  // ---------------------------------------------------------- 2. gestão: custo e prazo
  if (GE.custo) {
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
  if (GE.prazo || GE.vencer12) {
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
  if (GE.composicao || GE.detentores) {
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
  if (GE.cronograma) {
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
  if (GE.reserva || GE.emissoes) {
    const s = secao(
      "Emissões, resgates, rolagem e reserva de liquidez",
      "Emissões e resgates da dívida em mercado por mês, em R$ bilhões (Tesouro Transparente, anexo 1.1 do RMD); taxa de rolagem = emissões ÷ resgates da DPMFi em 12 meses (cálculo do site); reserva de liquidez do Tesouro e índice de liquidez = meses de vencimentos que a reserva cobre (anexo 6.1 do RMD).",
    );
    if (GE.emissoes) {
      const E1 = GE.emissoes,
        i = (c) => E1.colunas.indexOf(c);
      const rows = E1.linhas
        .slice(-36)
        .map((r) => ({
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

  // ---------------------------------------------------------- 3. monitor de leilões
  if (LE.recentes) {
    const s = secao(
      "Monitor de leilões do Tesouro",
      `Leilões de venda (tradicionais e extraordinários) desde ${fd(LE.recentes.linhas.length ? LE.recentes.linhas[LE.recentes.linhas.length - 1][0] : LE.ultima_data)}, por título e vencimento. Colocação = quantidade vendida ÷ quantidade ofertada na primeira volta, a que mede a demanda. Na segunda, só os dealers compram, à taxa média da primeira, uma oferta própria de até 25% a mais; ela tem coluna à parte. Secundário = taxa indicativa da ANBIMA no mesmo dia; diferença = taxa de corte − secundário, em pontos-base (positiva = o Tesouro pagou acima do mercado). LFT fica sem diferença porque sua taxa é ágio ou deságio sobre a Selic.`,
    );
    const R = LE.recentes,
      ix = (c) => R.colunas.indexOf(c);
    const fT = (v, k = 4) => (v == null ? "–" : L.format(`.${k}f`)(v));
    tabela(
      s,
      [
        "Data",
        "Título",
        "Vencimento",
        "Ofertado (mil)",
        "Vendido (mil)",
        "Colocação",
        "2ª volta",
        "Taxa média",
        "Taxa de corte",
        "Secundário",
        "Diferença (bps)",
        "Financeiro (R$ mi)",
      ],
      R.linhas
        .slice(0, 40)
        .map((r) => [
          fd(r[0]),
          r[1],
          mesAno(r[2]),
          r[ix("oferta")] == null ? "–" : fPMi(r[ix("oferta")] / 1000),
          r[ix("aceita")] == null ? "–" : fPMi(r[ix("aceita")] / 1000),
          r[ix("colocacao")] == null ? "–" : f1(r[ix("colocacao")]) + "%",
          r[ix("colocacao2")] == null ? "–" : f1(r[ix("colocacao2")]) + "%",
          fT(r[ix("taxa_media")]),
          fT(r[ix("taxa_corte")]),
          fT(r[ix("secundario")]),
          r[ix("dif_bps")] == null ? "–" : L.format("+.1f")(r[ix("dif_bps")]),
          r[ix("financeiro")] == null ? "–" : fPMi(r[ix("financeiro")]),
        ]),
    );
    if (LE.mensal) {
      const M = LE.mensal;
      s.appendChild(
        el("p", {class: "sub", text: "Histórico mensal por título: colocação (%) e diferença média entre corte e secundário (bps)"}),
      );
      const GR = ["LFT", "NTN-B", "LTN", "NTN-F"].map((t) => [t, corTitulo(t)]);
      est.leil = est.leil || "colocacao";
      const box = el("div"),
        des = () => {
          box.replaceChildren();
          const g = el("div", {class: "grafico"});
          const ser = GR.filter(([t]) => est.leil !== "dif_bps" || t !== "LFT").map(([t, c]) => ({
            nome: t,
            cor: c,
            pts: pfCorte(pfCol(M, `${est.leil}_${t}`), 5),
          }));
          legenda(
            box,
            ser.map((o) => [o.nome, o]),
          );
          box.appendChild(g);
          pmLinhas(g, ser, {
            aria: "Histórico mensal dos leilões",
            H: 260,
            fTip: (v) =>
              est.leil === "dif_bps" ? L.format("+.1f")(v) + " bps" : est.leil === "financeiro" ? fPMi(v) + " mi" : f1(v) + "%",
            zero: est.leil === "dif_bps",
          });
        };
      s.appendChild(
        el(
          "div",
          {class: "atalhos"},
          el("span", {text: "Mostrar:"}),
          grupoOpcoes(
            [
              ["colocacao", "Colocação"],
              ["dif_bps", "Corte − secundário"],
              ["financeiro", "Financeiro (R$ mi)"],
            ],
            est.leil,
            (v) => {
              est.leil = v;
              des();
            },
          ),
        ),
      );
      s.appendChild(box);
      des();
      s.appendChild(
        el("p", {
          class: "nota",
          text: "Últimos 5 anos. A comparação com o secundário só existe para NTN-B desde 2009 e para LTN e NTN-F desde 26/11/2026 (início da coleta diária da ANBIMA neste projeto); antes disso a linha fica vazia.",
        }),
      );
    }
    const ult = R.linhas.filter((r) => r[0] === LE.ultima_data);
    if (ult.length) {
      const fin = d3.sum(ult, (r) => r[ix("financeiro")]),
        cOf = ult.filter((r) => r[ix("oferta")] > 0),
        col = cOf.length ? (d3.sum(cOf, (r) => r[ix("aceita")]) / d3.sum(cOf, (r) => r[ix("oferta")])) * 100 : null,
        dif = d3.mean(
          ult.filter((r) => r[ix("dif_bps")] != null),
          (r) => r[ix("dif_bps")],
        );
      leitura(
        s,
        `No leilão de ${fd(LE.ultima_data)}, o Tesouro vendeu R$ ${fPMi(fin)} milhões${col != null ? `, com ${f1(col)}% da oferta vendida na primeira volta` : ""}${dif != null ? ` e taxa de corte em média ${L.format("+.1f")(dif)} bps contra o secundário` : ""}.`,
      );
    }
    explica(
      s,
      "colocação alta e taxa de corte perto do secundário = demanda firme. Segunda volta cheia costuma indicar que o preço melhorou depois do leilão, porque o dealer compra à taxa que já saiu. Colocação baixa ou corte bem acima do mercado = o Tesouro teve de pagar mais ou vender menos. A comparação com o secundário é aproximada: a taxa indicativa da ANBIMA é do fim do dia, e o leilão acontece no meio dele.",
      "o leilão é o termômetro mais direto de quanto o mercado está disposto a financiar o governo, e a que preço. Sinais de demanda fraca costumam aparecer antes nos leilões do que nos números fiscais.",
    );
  }

  // ---------------------------------------------------------- 4. expectativas comparadas
  if (EX.linhas) {
    const s = secao(
      "Expectativas fiscais: Focus, Prisma Fiscal, IFI, FMI e meta do governo",
      `Projeções mais recentes de dívida bruta, resultado primário e resultado nominal, em % do PIB (positivo = superávit). Focus de ${EX.datas && EX.datas.focus ? fd(EX.datas.focus) : "–"} (mediana, BCB); Prisma Fiscal de ${EX.datas && EX.datas.prisma ? mesAno(EX.datas.prisma) : "–"} (mediana, Ministério da Fazenda); IFI de ${EX.datas && EX.datas.ifi ? mesAno(EX.datas.ifi) : "–"} (cenário base, Senado); FMI (World Economic Outlook mais recente); meta do governo central na LDO (centro da meta).`,
    );
    tabela(
      s,
      EX.colunas,
      EX.linhas.map((r) =>
        r.map((v, k) =>
          k < 3
            ? v == null
              ? "–"
              : String(v)
            : v == null
              ? "–"
              : L.format(k > 2 && String(r[0]).startsWith("Dívida") ? ".1f" : "+.2f")(v),
        ),
      ),
    );
    const N = CF.notas || {};
    [N.abrangencia, N.prisma_pct, N.prisma_divida].filter(Boolean).forEach((t) => s.appendChild(el("p", {class: "nota", text: t})));
    const RV = EX.revisoes || {},
      anos = Object.keys(RV);
    if (anos.length) {
      est.revAno = est.revAno && RV[est.revAno] ? est.revAno : anos[0];
      est.revVar = est.revVar || "primario";
      s.appendChild(
        el("p", {class: "sub", text: "Revisões das projeções ao longo do tempo (Focus: último dado de cada mês; Prisma: cada envio)"}),
      );
      const box = el("div");
      const des = () => {
        box.replaceChildren();
        const R = RV[est.revAno] || {},
          v = est.revVar;
        const ser = [
          {nome: "Focus", cor: COR[0], largura: 2.5, pts: pmSer(R[`focus_${v}`])},
          {nome: "Prisma Fiscal", cor: COR[1], pts: pmSer(R[`prisma_${v}`])},
        ];
        legenda(
          box,
          ser.map((o) => [o.nome, o]),
        );
        const g = el("div", {class: "grafico"});
        box.appendChild(g);
        pmLinhas(g, ser, {
          aria: `Revisões das projeções de ${v} para ${est.revAno}`,
          H: 260,
          fTip: (x) => L.format(v === "dbgg" ? ".1f" : "+.2f")(x) + "% PIB",
          zero: v !== "dbgg",
        });
      };
      s.appendChild(
        el(
          "div",
          {class: "atalhos"},
          el("span", {text: "Ano projetado:"}),
          grupoOpcoes(
            anos.map((a) => [a, a]),
            est.revAno,
            (a) => {
              est.revAno = a;
              des();
            },
          ),
          el("span", {text: " Variável:"}),
          grupoOpcoes(
            [
              ["primario", "Primário"],
              ["dbgg", "Dívida bruta"],
            ],
            est.revVar,
            (x) => {
              est.revVar = x;
              des();
            },
          ),
        ),
      );
      s.appendChild(box);
      des();
    }
    const lin = (f, v) => EX.linhas.find((r) => r[0].startsWith(v) && r[1].startsWith(f));
    const fp = lin("Focus", "Resultado primário"),
      mt = lin("Meta", "Resultado primário");
    if (fp && mt)
      leitura(
        s,
        `Para ${EX.anos[0]}, a mediana do Focus está em ${L.format("+.2f")(fp[3])}% do PIB de primário e a meta do governo central em ${L.format("+.2f")(mt[3])}%. As duas não medem a mesma coisa (setor público consolidado contra governo central), mas a distância mostra quanto o mercado duvida da meta. Para ${EX.anos[1]}: Focus ${fp[4] == null ? "–" : L.format("+.2f")(fp[4])}% e meta ${mt[4] == null ? "–" : L.format("+.2f")(mt[4])}%.`,
      );
    explica(
      s,
      "compare só linhas com a mesma abrangência; a coluna Abrangência diz qual é. Diferença entre a meta e as projeções de mercado = dúvida sobre o cumprimento. As revisões mostram a direção: projeções piorando mês após mês são sinal mais forte que o nível de um mês só.",
      "as expectativas fiscais entram no preço dos juros longos e do câmbio antes de os números saírem; acompanhar as revisões ajuda a antecipar mudanças de prêmio.",
    );
  }

  // ---------------------------------------------------------- 5. renúncias
  const RN = PF.renuncias;
  if (RN && RN.linhas && RN.linhas.length) {
    const s = secao(
      "Gastos tributários (renúncias de receita)",
      "Estimativa da Receita Federal do que deixa de ser arrecadado com isenções, reduções e regimes especiais (Demonstrativo dos Gastos Tributários): bases efetivas, com valores realizados e projeções, e a previsão que acompanha o projeto de lei orçamentária (PLOA). São estimativas, não receitas perdidas com certeza: sem o benefício, parte da atividade não existiria.",
    );
    const ix = (c) => RN.colunas.indexOf(c);
    tabela(
      s,
      ["Relatório", "Ano", "Tipo", "R$ bilhões", "% do PIB", "% da arrecadação"],
      RN.linhas.map((r) => [
        r[0],
        String(Math.round(r[1])),
        r[ix("tipo")],
        r[ix("gasto_rs_bi")] == null ? "–" : f1(r[ix("gasto_rs_bi")]),
        r[ix("gt_pib_pct")] == null ? "–" : f2(r[ix("gt_pib_pct")]),
        r[ix("gt_arrecadacao_pct")] == null ? "–" : f1(r[ix("gt_arrecadacao_pct")]),
      ]),
    );
    const ul = RN.linhas[RN.linhas.length - 1];
    leitura(
      s,
      `Na estimativa mais recente (${ul[0]}), os gastos tributários de ${Math.round(ul[1])} somam ${pfBi(ul[ix("gasto_rs_bi")])}, ou ${f2(ul[ix("gt_pib_pct")])}% do PIB.`,
    );
    explica(
      s,
      "cada relatório refaz as estimativas, então compare anos dentro do mesmo relatório. Bases efetivas usam dados realizados; a PLOA é previsão.",
      "renúncia é uma forma de gasto que não aparece na despesa: reduzir benefícios é uma das fontes de receita mais discutidas nos ajustes fiscais.",
    );
  }

  // ---------------------------------------------------------- 6. educação, fontes e referências
  if ((CF.entenda || []).length) {
    const sEd = secao(
      "Entenda as estatísticas fiscais",
      "Dez conceitos para ler as abas fiscais. Abra cada um para ver a explicação e um exemplo numérico. Os exemplos usam números redondos, não projeções.",
    );
    CF.entenda.forEach((t) =>
      sEd.appendChild(
        el(
          "details",
          {class: "explica"},
          el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
          el("p", {text: t.texto}),
          t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
        ),
      ),
    );
    if ((CF.notas || {}).limite) sEd.appendChild(el("p", {class: "nota", text: CF.notas.limite}));
    if (cu || dbgg) {
      // exemplo com os números do dia: decomposição de um ano com a dívida e o custo mais recentes
      const dd = dbgg ? dbgg.y : 80,
        i = cu ? cu.y : 12,
        foc = (ind) => {
          const a = +d.slice(0, 4) + 1,
            r = FIS.focus.filter((x) => x.indicador === ind && x.ano === a && x.data <= d).pop();
          return r ? r.mediana : null;
        },
        gg = foc("PIB Total") ?? 2,
        pp = foc("IPCA") ?? 3.5,
        G = (1 + gg / 100) * (1 + pp / 100),
        pst = (dd * (1 + i / 100 - G)) / G;
      sEd.appendChild(
        el("p", {
          class: "nota",
          text: `Com os números mais recentes (dívida bruta de ${f1(dd)}% do PIB e custo médio da dívida em mercado de ${f2(i)}%) e o crescimento de ${f1(gg)}% e a inflação de ${f1(pp)}% que o Focus espera para ${+d.slice(0, 4) + 1}, o primário que estabiliza a dívida seria de ${f1(pst)}% do PIB. É uma conta ilustrativa: a DBGG inclui dívidas com custo diferente do da DPMFi, e o número muda bastante conforme o juro, o crescimento e a inflação usados (compare com a página Fiscal).`,
        }),
      );
    }
  }
  if ((CF.fontes || []).length) {
    const s = secao(
      "Catálogo das fontes fiscais",
      "Todas as fontes usadas nas abas fiscais, com o que trazem e a situação no projeto. Fontes avaliadas e não integradas ficam listadas com o motivo.",
    );
    tabela(
      s,
      ["Fonte", "O que traz", "Situação", "Endereço"],
      CF.fontes.map((f) => [
        f.nome,
        f.conteudo + (f.motivo ? `. ${f.motivo}` : ""),
        f.status,
        el("a", {href: f.url, target: "_blank", rel: "noopener", text: f.url.replace(/^https:\/\//, "").slice(0, 48)}),
      ]),
    );
    if ((CF.referencias || []).length)
      s.appendChild(
        el(
          "div",
          {},
          el("p", {}, el("b", {text: "Referências"})),
          el(
            "ul",
            {},
            ...CF.referencias.map((r) => {
              const m = /^(.*?)\s*(https:\/\/\S+)$/.exec(r);
              return el("li", {}, m ? m[1] + " " : r, m ? el("a", {href: m[2], target: "_blank", rel: "noopener", text: m[2]}) : null);
            }),
          ),
        ),
      );
    recolherSecao(s, "Ver as fontes e referências");
  }
  icones();
}
