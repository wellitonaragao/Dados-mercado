// ---------------- página Exterior: Liquidez global – bancos centrais, condições financeiras, fluxos e commodities (etapa 08; dados de scripts/contas/liquidez_painel.py)
const LQ = D.lq || {};
const lqNota = (s, k) => {
  const t = ((LQ.cfg || {}).notas || {})[k];
  if (t) s.appendChild(el("p", {class: "nota", text: t}));
};
const lqPerc = (v) => (v == null ? "–" : L.format(".0f")(v));
const lqBi = (v, k = 0) => (v == null ? "–" : `US$ ${erN(v, k)} bi`);
// Diagrama de transmissão: mesmo desenho do diagrama da política monetária, com dados de config/liquidez.json.
function lqDiagrama(s, est, TR) {
  const W = 900,
    H = 380,
    cx = el("div", {class: "pm-diag tabela-wrap"}),
    info = el("div", {class: "pm-diag-info", "aria-live": "polite"});
  s.append(cx, info);
  const svg = d3
    .select(cx)
    .append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "group")
    .attr("aria-label", "Diagrama de transmissão de choques externos aos ativos brasileiros");
  svg
    .append("defs")
    .append("marker")
    .attr("id", "lq-seta")
    .attr("viewBox", "0 0 10 10")
    .attr("refX", 9)
    .attr("refY", 5)
    .attr("markerWidth", 7)
    .attr("markerHeight", 7)
    .attr("orient", "auto")
    .append("path")
    .attr("d", "M0,0L10,5L0,10z")
    .attr("fill", "currentColor");
  const mx = d3.max(TR.nos, (n) => n.x) || 1,
    my = d3.max(TR.nos, (n) => n.y) || 1,
    bw = 160,
    bh = 46;
  const P = new Map(
    TR.nos.map((n) => [
      n.id,
      Object.assign({}, n, {x: (bw / 2 + 8 + (n.x * (W - bw - 16)) / mx) / W, y: (bh / 2 + 8 + (n.y * (H - bh - 16)) / my) / H}),
    ]),
  );
  const quebra = (t) => {
    if (t.length <= 20) return [t];
    const ws = t.split(" ");
    let best = 1,
      dif = 1e9;
    for (let i = 1; i < ws.length; i++) {
      const a = ws.slice(0, i).join(" ").length,
        b = ws.slice(i).join(" ").length;
      if (Math.abs(a - b) < dif) {
        dif = Math.abs(a - b);
        best = i;
      }
    }
    return [ws.slice(0, best).join(" "), ws.slice(best).join(" ")];
  };
  const ponta = (l, eixo) => {
    const a = P.get(l.de),
      b = P.get(l.para),
      dx = (b.x - a.x) * W,
      dy = (b.y - a.y) * H,
      k = Math.max(Math.abs(dx) / (bw / 2 + 6), Math.abs(dy) / (bh / 2 + 6));
    return eixo === "x" ? b.x * W - dx / k : b.y * H - dy / k;
  };
  const lig = svg
    .append("g")
    .selectAll("line")
    .data(TR.ligacoes)
    .join("line")
    .attr("class", "pm-lig")
    .attr("x1", (l) => P.get(l.de).x * W)
    .attr("y1", (l) => P.get(l.de).y * H)
    .attr("x2", (l) => ponta(l, "x"))
    .attr("y2", (l) => ponta(l, "y"))
    .attr("marker-end", "url(#lq-seta)");
  const nos = svg
    .append("g")
    .selectAll("g")
    .data([...P.values()])
    .join("g")
    .attr("class", "pm-no")
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr("aria-label", (n) => n.titulo)
    .attr("transform", (n) => `translate(${n.x * W - bw / 2},${n.y * H - bh / 2})`);
  nos.append("rect").attr("width", bw).attr("height", bh).attr("rx", 8);
  nos
    .append("text")
    .attr("text-anchor", "middle")
    .each(function (n) {
      const ls = quebra(n.titulo),
        t = d3.select(this);
      ls.forEach((x, i) =>
        t
          .append("tspan")
          .attr("x", bw / 2)
          .attr("y", bh / 2 + 4 + (i - (ls.length - 1) / 2) * 14)
          .text(x),
      );
    });
  const sentido = (sg) => (sg === "+" ? "sobe" : sg === "−" || sg === "-" ? "cai" : sg);
  const escolher = (id) => {
    est.no = id;
    const n = P.get(id),
      sai = TR.ligacoes.filter((l) => l.de === id);
    nos.classed("ativo", (o) => o.id === id);
    lig.classed("ativa", (l) => l.de === id).classed("apagada", (l) => l.de !== id);
    const chega = TR.ligacoes.filter((l) => l.para === id).map((l) => P.get(l.de).titulo);
    info.replaceChildren(
      el("h3", {text: n.titulo}),
      chega.length ? el("p", {class: "nota", text: "Recebe efeito de: " + chega.join(", ") + "."}) : el("span"),
      ...sai.map((l) =>
        el(
          "p",
          {},
          el("b", {text: `→ ${P.get(l.para).titulo} (${sentido(l.sinal)} num aperto externo): `}),
          l.texto,
          l.condicao ? el("span", {class: "nota", text: ` Vale quando: ${l.condicao}.`}) : null,
        ),
      ),
      sai.length ? el("span") : el("p", {class: "nota", text: "Este é um ponto de chegada do diagrama."}),
    );
  };
  nos
    .on("click", (ev, n) => escolher(n.id))
    .on("keydown", (ev, n) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        escolher(n.id);
      }
    });
  escolher(P.has(est.no) ? est.no : TR.nos[0].id);
}
function visaoLiquidez(d) {
  const est = ESTADO.lq || (ESTADO.lq = {});
  const BC = LQ.bancos_centrais || {},
    CO = LQ.condicoes || {},
    FL = LQ.fluxos || {},
    CT = LQ.cot || {},
    CM = LQ.commodities || {},
    CF = LQ.cfg || {};
  if (!BC.fed && !(CO.tabela || []).length) {
    const s0 = secao("Liquidez global", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados de liquidez global nesta versão da página.");
    return;
  }
  const FU = BC.fed_ultimo || {},
    IN = BC.internacional || {},
    tot = erUlt(erSer(IN.mensal, "total"));
  const cond = (id) => (CO.tabela || []).find((r) => r.id === id);
  const ofr = cond("ofr"),
    dol = cond("dolar");
  cartoes([
    {
      rot: FU.data ? `Liquidez líquida do Fed – ${fd(FU.data)}` : "Liquidez líquida do Fed",
      val: FU.liquida != null ? `US$ ${erN(FU.liquida / 1000, 2)} tri` : "–",
      var:
        FU.liquida != null
          ? `4 semanas: ${gmSinal(FU.var_liquida_4s, 0, " bi")}; 52 semanas: ${gmSinal(FU.var_liquida_52s, 0, " bi")}`
          : "",
      serie: erSer(BC.fed, "liquida")
        .slice(-104)
        .map((p) => p.y),
    },
    {
      rot: tot ? `Ativos de 6 bancos centrais – ${mesAno(tot.d)}` : "Ativos de 6 bancos centrais",
      val: tot ? `US$ ${erN(tot.y, 1)} tri` : "–",
      var: "Fed, BCE, BoJ, PBoC, BoE e SNB, em dólar (BIS)",
      serie: erSer(IN.mensal, "total")
        .slice(-60)
        .map((p) => p.y),
    },
    {
      rot: ofr ? `Estresse financeiro OFR – ${fd(ofr.data)}` : "Estresse financeiro OFR",
      val: ofr ? erN(ofr.valor, 2) : "–",
      var: ofr ? `percentil ${lqPerc(ofr.percentil)} em 10 anos (0 = média histórica)` : "",
      serie: erSer(CO.estresse, "ofr")
        .slice(-104)
        .map((p) => p.y),
    },
    {
      rot: dol ? `Dólar amplo do Fed – ${fd(dol.data)}` : "Dólar amplo do Fed",
      val: dol ? erN(dol.valor, 1) : "–",
      var: dol ? `percentil ${lqPerc(dol.percentil)} em 10 anos; 12 meses: ${gmSinal(dol.var_12m, 1)}` : "",
      serie: [],
    },
  ]);

  // ---------------------------------------------------------- 1. Fed: balanço, TGA, reverse repo e liquidez líquida
  if (BC.fed) {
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

  // ---------------------------------------------------------- 2. bancos centrais pelo mundo
  if (IN.mensal || BC.bce_boj) {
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

  // ---------------------------------------------------------- 3. condições financeiras globais
  if ((CO.tabela || []).length) {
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

  // ---------------------------------------------------------- 4. fluxos para o Brasil
  if ((FL.tabela || []).length) {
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

  // ---------------------------------------------------------- 5. posicionamento (CFTC)
  if ((CT.tabela || []).length) {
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
      box.appendChild(el("p", {class: "sub", text: "Posição líquida em % da posição em aberto"}));
      erGrafico(
        box,
        est,
        "cotP2",
        [{nome: "% da posição em aberto", cor: COR[2], pts: erSer(t, "pct_oi")}],
        {aria: `Posição líquida em % da posição em aberto em ${r.contrato}`, fTip: (v) => erPct(v, 1), zero: "sempre"},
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

  // ---------------------------------------------------------- 6. commodities: preços
  if ((CM.tabela || []).length) {
    const s = secao(
      "Commodities: preços e posição no histórico",
      "Preços médios mensais (Banco Mundial, Pink Sheet) e, para petróleo e gás americano, o último preço diário à vista (EIA, via FRED). Variações e percentil calculados pelo site.",
    );
    tabela(
      s,
      ["Commodity", "Unidade", "Mês", "Preço", "1 mês", "12 meses", "Percentil 10 anos", "Último diário"],
      CM.tabela.map((r) => [
        r.nome,
        r.unidade,
        mesAno(r.data),
        erN(r.preco, 2),
        gmSinal(r.var_1m, 1, "%"),
        gmSinal(r.var_12m, 1, "%"),
        lqPerc(r.percentil_10a),
        r.diario != null ? `${erN(r.diario, 2)} (${fd(r.diario_data)})` : "–",
      ]),
    );
    if (!CM.tabela.some((r) => r.nome === est.com)) est.com = CM.tabela[0].nome;
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      const r = CM.tabela.find((x) => x.nome === est.com);
      erGrafico(
        box,
        est,
        "comP",
        [{nome: `${r.nome} (${r.unidade})`, cor: COR[0], largura: 2, pts: erSer((CM.series || {})[est.com], "preco")}],
        {aria: `Preço de ${r.nome}`, fTip: (v) => `${erN(v, 2)} ${r.unidade}`},
        "10",
      );
    };
    selectEm(
      s,
      "Commodity",
      CM.tabela.map((r) => [r.nome, r.nome]),
      est.com,
      (k) => {
        est.com = k;
        des();
      },
    );
    s.appendChild(box);
    des();
    const alt = CM.tabela.filter((r) => r.percentil_10a >= 85).map((r) => r.nome),
      bai = CM.tabela.filter((r) => r.percentil_10a <= 15).map((r) => r.nome);
    leitura(
      s,
      `Em ${mesAno(CM.tabela[0].data)}, ${alt.length ? `estavam perto do topo de 10 anos: ${alt.join(", ")}` : "nenhuma commodity estava perto do topo de 10 anos"}${bai.length ? `; perto do piso: ${bai.join(", ")}` : ""}. Os preços são nominais em dólar: não descontam a inflação americana nem o câmbio.`,
    );
    lqNota(s, "commodities");
    explica(
      s,
      "a média mensal suaviza os picos diários; o preço diário mostra o movimento mais recente. O percentil diz onde o preço do mês está entre os dos últimos 10 anos.",
      "minério, petróleo, soja, milho, café e açúcar estão entre as principais exportações do Brasil; petróleo, trigo e gás pesam nas importações e na inflação.",
    );
  }

  // ---------------------------------------------------------- 7. estoques nos EUA
  const ES = CM.estoques || {};
  if (ES.petroleo || ES.gas) {
    const s = secao(
      "Estoques de petróleo e gás nos EUA contra os 5 anos anteriores",
      "Estoques semanais (EIA): petróleo comercial sem a reserva estratégica, em mil barris, e gás natural armazenado, em bilhões de pés cúbicos. Faixa = mínimo e máximo dos 5 anos anteriores na mesma semana.",
    );
    if (!ES[est.es]) est.es = ES.petroleo ? "petroleo" : "gas";
    const leg = el("div"),
      g = el("div", {class: "grafico"});
    const des = () => {
      const E = ES[est.es],
        i = (c) => E.colunas.indexOf(c);
      const ser = [
        {
          nome: `${E.ano}`,
          cor: COR[0],
          largura: 2.5,
          pts: E.linhas.filter((r) => r[i("atual")] != null).map((r) => ({x: r[0], y: r[i("atual")]})),
        },
        {
          nome: `${E.ano - 1}`,
          cor: COR[2],
          largura: 1.5,
          pts: E.linhas.filter((r) => r[i("ano_anterior")] != null).map((r) => ({x: r[0], y: r[i("ano_anterior")]})),
        },
        {
          nome: "Média de 5 anos",
          cor: CINZA,
          tracejada: true,
          pts: E.linhas.filter((r) => r[i("media_5a")] != null).map((r) => ({x: r[0], y: r[i("media_5a")]})),
        },
      ];
      leg.replaceChildren();
      legenda(leg, [...ser.map((o) => [o.nome, o]), ["Mínimo a máximo de 5 anos", {faixa: true}]]);
      linhas(g, {
        tipoX: "linear",
        fx: (v) => `sem. ${v}`,
        fy: fMil,
        fTip: (v) => `${erN(v, 0)} ${E.unidade}`,
        aria: "Estoques semanais contra a faixa de 5 anos",
        series: ser,
        H: 300,
        rotX: "Semana do ano",
        tituloTip: (xv) => `Semana ${xv}`,
        banda: E.linhas.filter((r) => r[i("min_5a")] != null).map((r) => ({x: r[0], lo: r[i("min_5a")], hi: r[i("max_5a")]})),
      });
      const t = el("p", {
        class: "nota",
        text: `Último dado: ${fd(E.data)}, ${erN(E.valor, 0)} ${E.unidade} (${gmSinal(E.var_semana, 0)} na semana), ${erN(Math.abs(E.vs_media_5a), 1)}% ${E.vs_media_5a >= 0 ? "acima" : "abaixo"} da média dos 5 anos anteriores para a semana.`,
      });
      leg.appendChild(t);
    };
    selectEm(
      s,
      "Estoque",
      [
        ["petroleo", "Petróleo"],
        ["gas", "Gás natural"],
      ].filter(([k]) => ES[k]),
      est.es,
      (k) => {
        est.es = k;
        des();
      },
    );
    s.append(leg, g);
    des();
    lqNota(s, "estoques");
    explica(
      s,
      "estoques acima da faixa costumam indicar oferta folgada e pesar sobre os preços; abaixo, oferta apertada. O gás tem ciclo sazonal forte: os estoques sobem na primavera e no verão e caem no inverno, por isso a comparação é com a mesma semana dos anos anteriores.",
      "os EUA são o maior produtor de petróleo e gás do mundo; seus estoques semanais são uma das informações mais acompanhadas pelo mercado de energia, que chega ao Brasil pelo preço dos combustíveis e pela Petrobras.",
    );
  }

  // ---------------------------------------------------------- 8. curvas futuras
  const CV = CM.curvas || {};
  const prodCv = Object.keys(CV);
  if (prodCv.length) {
    const s = secao(
      "Curvas futuras: contango ou backwardation",
      "Preços dos contratos futuros mensais de WTI, Brent e gás natural (Yahoo Finance, fonte não oficial) e a inclinação histórica de 2005 a abril de 2024 (EIA, contratos de 1 a 4 meses).",
    );
    if (!CV[est.cv]) est.cv = CV.WTI ? "WTI" : prodCv[0];
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      const C = CV[est.cv],
        A = C.atual;
      if (A) {
        const leg = el("div"),
          g = el("div", {class: "grafico"}),
          ser = [{nome: `Curva em ${fd(A.data)}`, cor: COR[0], largura: 2.5, pts: A.precos.map((v, i) => ({x: i + 1, y: v}))}];
        box.append(leg, g);
        legenda(
          leg,
          ser.map((o) => [o.nome, o]),
        );
        linhas(g, {
          tipoX: "linear",
          fx: (v) => (Number.isInteger(v) && A.vencimentos[v - 1] ? mesAno(A.vencimentos[v - 1] + "-01") : ""),
          fy: f2,
          fTip: (v) => `US$ ${f2(v)}`,
          aria: `Curva futura de ${est.cv}`,
          series: ser,
          H: 260,
          rotX: "Vencimento",
          tituloTip: (xv) => (A.vencimentos[xv - 1] ? `Vencimento ${mesAno(A.vencimentos[xv - 1] + "-01")}` : ""),
        });
        const fase = (v) =>
          v == null ? "–" : `${gmSinal(v, 1, "%")} (${v > 0.5 ? "contango" : v < -0.5 ? "backwardation" : "quase plana"})`;
        tabela(
          box,
          ["Inclinação", `Em ${fd(A.data)}`],
          [
            ["4º contrato contra o 1º", fase(A.inclinacao)],
            ["Mesmo mês do ano seguinte contra o 1º", fase(A.inclinacao_12m)],
          ],
        );
        if ((A.historico || []).length >= 20)
          erGrafico(
            box,
            est,
            "cvY",
            [{nome: "Inclinação de 4 meses (Yahoo)", cor: COR[2], pts: erPar(A.historico)}],
            {aria: "Inclinação recente da curva", fTip: (v) => erPct(v, 1), zero: "sempre"},
            "3",
          );
      } else box.appendChild(el("p", {class: "nota", text: "Sem curva atual para este produto."}));
      if (C.eia) {
        box.appendChild(
          el("p", {
            class: "sub",
            text: `Histórico: 4º contrato contra o 1º, em %, semanal, de 2005 a ${mesAno(C.eia.fim)} (EIA; a série foi descontinuada)`,
          }),
        );
        erGrafico(
          box,
          est,
          "cvH",
          [{nome: "Inclinação de 4 meses (EIA)", cor: COR[0], pts: erSer(C.eia.serie, "inclinacao")}],
          {aria: "Inclinação histórica da curva", fTip: (v) => erPct(v, 1), zero: "sempre"},
          "99",
        );
      }
    };
    selectEm(
      s,
      "Produto",
      prodCv.map((k) => [k, k]),
      est.cv,
      (k) => {
        est.cv = k;
        des();
      },
    );
    s.appendChild(box);
    des();
    const w = (CV.WTI || {}).atual,
      b = (CV.Brent || {}).atual;
    if (w || b)
      leitura(
        s,
        [
          w
            ? `WTI: ${w.inclinacao < -0.5 ? "backwardation" : w.inclinacao > 0.5 ? "contango" : "curva quase plana"} de ${erPct(Math.abs(w.inclinacao), 1)} entre o 1º e o 4º contrato`
            : null,
          b
            ? `Brent: ${b.inclinacao < -0.5 ? "backwardation" : b.inclinacao > 0.5 ? "contango" : "curva quase plana"} de ${erPct(Math.abs(b.inclinacao), 1)}`
            : null,
        ]
          .filter(Boolean)
          .join("; ") + ". Backwardation costuma indicar oferta imediata apertada; contango, oferta folgada e estoques altos.",
      );
    lqNota(s, "curvas");
    explica(
      s,
      "cada ponto é o preço de um contrato com entrega num mês futuro. Curva caindo (backwardation): o mercado paga mais para ter o produto agora. Curva subindo (contango): sobra produto agora. No gás natural, a curva sobe no inverno do hemisfério norte por causa da demanda de aquecimento; por isso a comparação com o mesmo mês do ano seguinte ajuda.",
      "a inclinação diz se a escassez é imediata ou esperada para mais tarde e muda o retorno de quem investe em commodities por futuros, como fundos e ETFs que rolam contratos.",
    );
  }

  // ---------------------------------------------------------- 9. oferta e demanda (USDA)
  const US = CM.usda || {},
    prodUs = Object.keys(US);
  if (prodUs.length) {
    const s = secao(
      "Oferta e demanda mundial de grãos e café (USDA)",
      "Produção, consumo e estoque final mundiais por safra comercial e a participação do Brasil na produção e na exportação mundiais (USDA, PSD; soma dos países publicados). Estoque/uso calculado pelo site.",
    );
    if (!US[est.us]) est.us = US.Soja ? "Soja" : prodUs[0];
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      const U = US[est.us],
        i = (c) => U.colunas.indexOf(c),
        ult = U.linhas.slice(-6).reverse();
      const leg = el("div"),
        g = el("div", {class: "grafico"}),
        ser = [
          {
            nome: "Estoque final ÷ consumo (%)",
            cor: COR[0],
            largura: 2,
            pts: U.linhas.filter((r) => r[i("estoque_uso")] != null).map((r) => ({x: r[0], y: r[i("estoque_uso")]})),
          },
        ];
      box.append(leg, g);
      legenda(
        leg,
        ser.map((o) => [o.nome, o]),
      );
      linhas(g, {
        tipoX: "linear",
        fx: (v) => (Number.isInteger(v) ? String(v) : ""),
        fy: f1,
        fTip: (v) => erPct(v, 1),
        aria: `Estoque sobre uso de ${est.us}`,
        series: ser,
        H: 260,
        rotX: "Safra",
        tituloTip: (xv) => `Safra ${xv}/${String(xv + 1).slice(2)}`,
      });
      const un = /60 KG/.test(U.unidade) ? "mil sacas de 60 kg" : /1000 MT/.test(U.unidade) ? "mil toneladas" : U.unidade;
      tabela(
        box,
        ["Safra", `Produção (${un})`, "Consumo", "Estoque final", "Estoque/uso", "Brasil na produção", "Brasil na exportação"],
        ult.map((r) => [
          `${r[0]}/${String(r[0] + 1).slice(2)}`,
          erN(r[i("producao")], 0),
          erN(r[i("consumo")], 0),
          erN(r[i("estoque_final")], 0),
          erPct(r[i("estoque_uso")], 1),
          erPct(r[i("brasil_producao")], 1),
          erPct(r[i("brasil_exportacao")], 1),
        ]),
      );
    };
    selectEm(
      s,
      "Produto",
      prodUs.map((k) => [k, k]),
      est.us,
      (k) => {
        est.us = k;
        des();
      },
    );
    s.appendChild(box);
    des();
    const so = US.Soja;
    if (so) {
      const r = so.linhas[so.linhas.length - 1],
        i = (c) => so.colunas.indexOf(c);
      leitura(
        s,
        `Na safra ${r[0]}/${String(r[0] + 1).slice(2)} (projeção do USDA), o estoque final mundial de soja equivale a ${erPct(r[i("estoque_uso")], 1)} do consumo, e o Brasil responde por ${erPct(r[i("brasil_producao")], 0)} da produção e ${erPct(r[i("brasil_exportacao")], 0)} das exportações mundiais.`,
      );
    }
    lqNota(s, "usda");
    explica(
      s,
      "estoque/uso alto indica folga (mais produto guardado em relação ao que se consome) e costuma vir com preços mais baixos; baixo, aperto. As safras mais recentes são projeções e mudam a cada relatório mensal do USDA.",
      "o Brasil é o maior produtor e exportador de soja e café e um dos maiores de milho; a oferta mundial afeta os preços recebidos pelo agronegócio, a balança comercial e o câmbio.",
    );
  }

  // ---------------------------------------------------------- 10. relações com câmbio e inflação
  const RL = (CM.relacoes || {}).linhas || [];
  if (RL.length) {
    const s = secao(
      "Commodities, câmbio e inflação de alimentos: correlações",
      `Correlação entre variações em 12 meses, dados mensais desde ${mesAno(RL[0].desde + "-01")}. Commodities em reais = preço do Banco Mundial × PTAX; inflação = IPCA alimentação no domicílio (IBGE, via SGS 27864). Cálculo do site.`,
    );
    tabela(
      s,
      [
        "Commodity",
        "Preço em US$ × dólar contra o real",
        "Em R$ × IPCA alimentos no mesmo mês",
        "× 3 meses depois",
        "× 6 meses depois",
        "Meses",
      ],
      RL.map((r) => [r.nome, erN(r.ptax, 2), erN(r.ipca_lag0, 2), erN(r.ipca_lag3, 2), erN(r.ipca_lag6, 2), String(r.n)]),
    );
    const m = RL.reduce((a, r) => (r.ipca_lag3 != null && (!a || r.ipca_lag3 > a.ipca_lag3) ? r : a), null);
    if (m)
      leitura(
        s,
        `No período, a variação em reais que mais andou junto com o IPCA de alimentos três meses depois foi a de ${m.nome} (correlação de ${erN(m.ipca_lag3, 2)}). As correlações negativas na segunda coluna mostram que, quando as commodities sobem em dólar, o real costuma se valorizar, o que amortece a alta em reais.`,
      );
    lqNota(s, "relacoes");
    explica(
      s,
      "a correlação vai de −1 a 1: perto de 1, as duas variações andam juntas; perto de 0, sem relação linear; negativa, em sentidos opostos. Ela não diz quanto de um repasse para o outro nem que um causa o outro.",
      "ajuda a ver por quais commodities o cenário externo costuma chegar à inflação brasileira, sempre junto com o câmbio.",
    );
  }

  // ---------------------------------------------------------- 11. diagrama de transmissão
  const TR = CF.transmissao || {};
  if ((TR.nos || []).length) {
    const s = secao(
      "Transmissão de choques externos aos ativos brasileiros",
      "Caminhos pelos quais um choque externo chega ao câmbio, aos juros, à bolsa, à inflação e à atividade. Clique (ou use Tab e Enter) em um quadro para ver as ligações que saem dele, com o sentido esperado e as condições em que o efeito vale.",
    );
    lqDiagrama(s, est, TR);
    if (TR._sobre) s.appendChild(el("p", {class: "nota", text: TR._sobre}));
    explica(
      s,
      "as setas mostram o sentido mais comum de cada ligação num aperto externo; num afrouxamento, os sinais se invertem. Os efeitos chegam em tempos diferentes: câmbio, juros e bolsa em dias; inflação em meses; atividade em trimestres.",
      "ajuda a entender por que um dado americano ou uma decisão do Fed mexe com o real e com a curva de juros brasileira antes de mudar a economia.",
    );
  }

  // ---------------------------------------------------------- entenda, fontes, limitações
  if ((CF.entenda || []).length) {
    const s = secao("Entenda: liquidez global, fluxos e commodities", "Conceitos para ler os dados desta aba. Clique em cada tema.");
    CF.entenda.forEach((t) =>
      s.appendChild(
        el(
          "details",
          {class: "explica"},
          el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
          el("p", {text: t.texto}),
          t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
        ),
      ),
    );
  }
  {
    const s = secao(
      "Fontes, limitações e referências da liquidez global",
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
          el("a", {href: f.url, target: "_blank", rel: "noopener", text: f.url.replace(/^https?:\/\//, "").slice(0, 48)}),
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
