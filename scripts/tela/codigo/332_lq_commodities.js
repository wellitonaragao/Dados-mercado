// ---------------- aba Liquidez global: commodities

// Commodities: preços e posição no histórico.
function lqCommodities({est, CM}) {
  // ---------------------------------------------------------- 6. commodities: preços
  if (!(CM.tabela || []).length) return;
  const s = secao(
    "Commodities: preços e posição no histórico",
    "Preços médios mensais (Banco Mundial, Pink Sheet) e, para petróleo e gás americano, o último preço diário à vista (EIA, via FRED). O IC-Br mede, em reais, as commodities que o Brasil produz. Variações e percentil calculados pelo site.",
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
  s.appendChild(el("h3", {class: "resumo-tit", text: "Commodities em reais: IC-Br, do Banco Central"}));
  erGrafico(
    s,
    est,
    "icbr",
    [{nome: "IC-Br", cor: COR[0], largura: 2, pts: serieSG("27574").map((o) => ({x: pData(o.data), y: o.v}))}],
    {aria: "Índice de commodities em reais", fTip: (v) => f1(v)},
    "10",
  );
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

// Estoques de petróleo e gás nos EUA.
function lqEstoques({est, CM}) {
  // ---------------------------------------------------------- 7. estoques nos EUA
  const ES = CM.estoques || {};
  if (!(ES.petroleo || ES.gas)) return;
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

// Curvas futuras: contango ou backwardation.
function lqCurvasFuturas({est, CM}) {
  // ---------------------------------------------------------- 8. curvas futuras
  const CV = CM.curvas || {};
  const prodCv = Object.keys(CV);
  if (!prodCv.length) return;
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

// Oferta e demanda mundial de grãos e café.
function lqGraos({est, CM}) {
  // ---------------------------------------------------------- 9. oferta e demanda (USDA)
  const US = CM.usda || {},
    prodUs = Object.keys(US);
  if (!prodUs.length) return;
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

// Commodities, câmbio e inflação de alimentos.
function lqCorrelacoes({CM}) {
  // ---------------------------------------------------------- 10. relações com câmbio e inflação
  const RL = (CM.relacoes || {}).linhas || [];
  if (!RL.length) return;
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

// Transmissão de choques externos.
function lqTransmissao({est, CF}) {
  // ---------------------------------------------------------- 11. diagrama de transmissão
  const TR = CF.transmissao || {};
  if (!(TR.nos || []).length) return;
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

// Entenda: liquidez, fluxos e commodities.
function lqEntenda({CF}) {
  // ---------------------------------------------------------- entenda, fontes, limitações
  if (!(CF.entenda || []).length) return;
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

// Fontes, limitações e referências.
function lqFontes({CF}) {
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
