// ---------------- aba Global Macro: fiscal americano e comparações

// Caixa do Tesouro no Fed.
function gmCaixaTesouro({est, EU}) {
  // ---------------------------------------------------------- 6. TGA
  if (!EU.tga) return;
  const s = secao(
    "Caixa do Tesouro no Fed (TGA)",
    "Saldo da conta geral do Tesouro no Fed, em US$ bilhões, média de cada semana encerrada na quarta-feira (WTREGEN, FRED).",
  );
  erGrafico(
    s,
    est,
    "tga",
    [{nome: "TGA", cor: COR[0], pts: erSer(EU.tga, "tga")}],
    {aria: "Conta do Tesouro no Fed", fTip: (v) => erN(v, 0) + " bi"},
    "5",
  );
  const t = erUlt(erSer(EU.tga, "tga"));
  if (t) leitura(s, `Em ${fd(t.d)}, o Tesouro tinha US$ ${erN(t.y, 0)} bilhões no Fed.`);
  gmNota(s, "tga");
}

// Dívida pública americana.
function gmDivida({est, FI, dp}) {
  // ---------------------------------------------------------- 7. dívida
  if (!FI.divida_tri) return;
  const s = secao(
    "Dívida pública americana",
    "Dívida total e em poder do público, em US$ trilhões (Debt to the Penny, Tesouro) e em % do PIB nominal (PIB do BEA via FRED, cálculo do site).",
  );
  erGrafico(
    s,
    est,
    "div",
    [
      {nome: "Total", cor: COR[0], largura: 2.5, pts: erSer(FI.divida_tri, "total")},
      {nome: "Em poder do público", cor: COR[1], pts: erSer(FI.divida_tri, "publico")},
    ],
    {aria: "Dívida americana em trilhões", fTip: (v) => "US$ " + f2(v) + " tri"},
    "10",
  );
  if (FI.divida_pib) {
    s.appendChild(el("p", {class: "sub", text: "Em % do PIB"}));
    erGrafico(
      s,
      est,
      "divpib",
      [
        {nome: "Total", cor: COR[0], largura: 2.5, pts: erSer(FI.divida_pib, "total")},
        {nome: "Em poder do público", cor: COR[1], pts: erSer(FI.divida_pib, "publico")},
      ],
      {aria: "Dívida americana em % do PIB", fTip: (v) => f1(v) + "%"},
      "99",
    );
  }
  const U = FI.divida_ultima || {};
  if (U.total)
    leitura(
      s,
      `Em ${fd(U.data)}, a dívida total era de US$ ${erN(U.total, 2)} trilhões, dos quais US$ ${erN(U.publico, 2)} trilhões em poder do público${dp ? `, ou ${erPct(dp.y, 0)} do PIB no total` : ""}.`,
    );
  gmNota(s, "divida");
  explica(
    s,
    "a dívida em poder do público é a que o mercado precisa financiar; a diferença para o total são títulos que o próprio governo mantém em fundos, como o da Previdência. Não existe um nível de dívida/PIB que sirva de limite para todos os países: o que pesa é a trajetória, o custo dos juros e a demanda pelos títulos.",
    "mais dívida exige mais emissões, o que pode pressionar os juros longos americanos e, por tabela, os do mundo.",
  );
}

// Déficit, receitas e despesas.
function gmDeficit({est, FI, df}) {
  if (!FI.mts_pib) return;
  const s = secao(
    "Déficit, receitas e despesas em 12 meses",
    "Somas de 12 meses em % do PIB (Monthly Treasury Statement, Tesouro; PIB do BEA). A tabela traz os valores em US$ bilhões no último mês.",
  );
  erGrafico(
    s,
    est,
    "mts",
    [
      {nome: "Receitas", cor: COR[1], pts: erSer(FI.mts_pib, "receitas")},
      {nome: "Despesas", cor: COR[3], pts: erSer(FI.mts_pib, "despesas")},
      {nome: "Déficit", cor: COR[0], largura: 2.5, pts: erSer(FI.mts_pib, "deficit")},
    ],
    {aria: "Resultado fiscal americano em % do PIB", fTip: (v) => f1(v) + "%", zero: true},
    "10",
  );
  const r = erUlt(erSer(FI.mts_12m, "receitas")),
    dd = erUlt(erSer(FI.mts_12m, "despesas")),
    de = erUlt(erSer(FI.mts_12m, "deficit"));
  if (r)
    tabela(
      s,
      ["12 meses até " + mesAno(r.d), "US$ bilhões", "% do PIB"],
      [
        ["Receitas", erN(r.y, 0), erPct((erUlt(erSer(FI.mts_pib, "receitas")) || {}).y, 1)],
        ["Despesas", erN(dd.y, 0), erPct((erUlt(erSer(FI.mts_pib, "despesas")) || {}).y, 1)],
        ["Déficit", erN(de.y, 0), erPct(df && df.y, 1)],
      ],
    );
  if (df)
    leitura(
      s,
      `Nos 12 meses até ${mesAno(df.d)}, o governo americano gastou US$ ${erN(de.y, 0)} bilhões a mais do que arrecadou, ${erPct(df.y, 1)} do PIB.`,
    );
  gmNota(s, "deficit");
}

// Juros da dívida e taxa média.
function gmJurosDivida({est, FI}) {
  if (!FI.juros_12m) return;
  const s = secao(
    "Juros da dívida e taxa média",
    "Juros pagos sobre títulos em poder do público em 12 meses, em % das receitas e do PIB (Tesouro: Interest Expense e MTS). No segundo gráfico, taxa média da dívida negociável por tipo de título, em % ao ano (Average Interest Rates).",
  );
  erGrafico(
    s,
    est,
    "jur",
    [
      {nome: "Juros / receitas", cor: COR[0], largura: 2.5, pts: erSer(FI.juros_12m, "pct_receitas")},
      {nome: "Juros / PIB", cor: COR[2], pts: erSer(FI.juros_12m, "pct_pib")},
    ],
    {aria: "Juros da dívida americana", fTip: (v) => f1(v) + "%", zero: true},
    "10",
  );
  if (FI.taxa_media) {
    s.appendChild(el("p", {class: "sub", text: "Taxa média por tipo de título, % ao ano"}));
    erGrafico(
      s,
      est,
      "txm",
      [
        ["total", "Total negociável", 2.5],
        ["bills", "Bills"],
        ["notes", "Notes"],
        ["bonds", "Bonds"],
        ["tips", "TIPS"],
        ["frn", "FRN"],
      ].map(([k, n, l], i) => ({
        nome: n,
        cor: k === "total" ? COR[0] : COR[i % COR.length],
        largura: l || 1.5,
        pts: erSer(FI.taxa_media, k),
      })),
      {aria: "Taxa média da dívida americana", fTip: (v) => f2(v) + "%"},
      "10",
    );
  }
  const j = erUlt(erSer(FI.juros_12m, "pct_receitas")),
    jv = erUlt(erSer(FI.juros_12m, "juros")),
    tm = erUlt(erSer(FI.taxa_media, "total"));
  if (j)
    leitura(
      s,
      `Nos 12 meses até ${mesAno(j.d)}, os juros sobre a dívida em poder do público somaram US$ ${erN(jv.y, 0)} bilhões, ${erPct(j.y, 1)} das receitas. ${tm ? `A taxa média da dívida negociável estava em ${erPct(tm.y)} em ${mesAno(tm.d)}; ela sobe aos poucos, conforme títulos antigos vencem e são trocados por novos a taxas de mercado.` : ""}`,
    );
  gmNota(s, "juros");
}

// Leilões de Treasuries.
function gmLeiloes({FI}) {
  // ---------------------------------------------------------- 8. leilões
  if (!FI.leiloes_cupom) return;
  const s = secao(
    "Leilões de Treasuries: demanda e emissões",
    `Últimos leilões de Notes, Bonds, TIPS e FRN, com bid-to-cover, fatia de compradores indiretos e de primary dealers, comparados à média dos 6 leilões anteriores do mesmo prazo (Tesouro dos EUA, Fiscal Data; último resultado na fonte: ${fd(FI.leiloes_ultima_data)}).`,
  );
  const LC = FI.leiloes_cupom;
  tabela(
    s,
    ["Data", "Título", "US$ bi", "Taxa", "Bid-to-cover", "Média anterior", "Indiretos", "Média anterior", "Dealers"],
    LC.linhas.map((r) => [
      fd(r[0]),
      r[1] + (r[2] === "sim" ? " (reab.)" : ""),
      erN(r[3], 0),
      r[4] == null ? "–" : erN(r[4], 3) + "%",
      erN(r[5], 2),
      erN(r[6], 2),
      r[7] == null ? "–" : erN(r[7], 1) + "%",
      r[8] == null ? "–" : erN(r[8], 1) + "%",
      r[9] == null ? "–" : erN(r[9], 1) + "%",
    ]),
  );
  const fracos = LC.linhas.filter((r) => r[5] != null && r[6] != null && r[5] < r[6] - 0.1).length;
  // a base do Tesouro às vezes fica semanas parada: com mais de 30 dias, a página avisa em vez de concluir sobre a demanda de agora
  const velho = menosDias(HOJE_PAG, 10) > FI.leiloes_ultima_data; // há leilão toda semana (maior intervalo desde 2000: 8 dias)
  if (velho)
    leitura(
      s,
      `A base do Tesouro americano está parada em ${fd(FI.leiloes_ultima_data)}. Os leilões feitos depois disso não aparecem aqui, então a tabela não diz como está a demanda agora.`,
    );
  else
    leitura(
      s,
      `Dos ${LC.linhas.length} leilões mais recentes, ${fracos} tiveram bid-to-cover mais de 0,1 abaixo da média dos 6 anteriores do mesmo título. ${fracos > LC.linhas.length / 3 ? "É um número alto, que sugere demanda mais fraca." : "Não há sinal geral de demanda fraca."}`,
    );
  if (FI.emissoes_mes) {
    const E0 = FI.emissoes_mes.linhas.slice(-1)[0];
    s.appendChild(
      el("p", {
        class: "sub",
        text:
          "Valor emitido por mês e tipo de título, US$ bilhões (inclui rolagem de Bills; últimos 24 meses; mês com leilões faltando fica de fora)" +
          (FI.leiloes_ultima_data.slice(0, 7) === E0[0].slice(0, 7) &&
          menosDias(FI.leiloes_ultima_data, -4).slice(0, 7) === E0[0].slice(0, 7)
            ? `. ${mesAno(FI.leiloes_ultima_data)} só tem os leilões até ${fd(FI.leiloes_ultima_data)}`
            : ""),
      }),
    );
    const E = FI.emissoes_mes,
      nomes = E.colunas.slice(1);
    const rows = E.linhas.slice(-24).map((r) => ({x: r[0], vals: r.slice(1), total: d3.sum(r.slice(1).filter((v) => v != null))}));
    const cores = nomes.map((n, i) => COR[i % COR.length]);
    barrasEmpilhadas(areaGrafico(s), {
      rows,
      comps: nomes.map((n, i) => ({nome: n, cor: cores[i]})),
      fx: (x) => mesAno(x),
      fy: (v) => erN(v, 0),
      fTip: (v) => "US$ " + erN(v, 1) + " bi",
      fTit: (x) => mesAno(x),
      nomeTotal: "Total",
      H: 280,
      aria: "Emissões do Tesouro americano por tipo",
    });
    legenda(
      s,
      nomes.map((n, i) => [n, {cor: cores[i]}]),
    );
  }
  if ((FI.leiloes_anunciados || []).length) {
    s.appendChild(el("p", {class: "sub", text: "Leilões anunciados"}));
    tabela(
      s,
      ["Leilão", "Título", "Prazo", "Reabertura", "US$ bi", "Anúncio"],
      FI.leiloes_anunciados.map((r) => [fd(r[0]), r[1], r[2], r[3], r[4] == null ? "a definir" : erN(r[4], 1), r[5] ? fd(r[5]) : "–"]),
    );
  }
  gmNota(s, "leiloes");
  explica(
    s,
    "bid-to-cover acima da média e mais indiretos indicam demanda forte; mais títulos ficando com os primary dealers (que são obrigados a dar lance) indica demanda fraca. Compare sempre com leilões do mesmo prazo.",
    "o resultado dos leilões é um termômetro da disposição do mundo em financiar o déficit americano e mexe com os juros longos no dia.",
  );
}

// Quem tem Treasuries fora dos EUA.
function gmDetentores({est, FI}) {
  // ---------------------------------------------------------- 9. estrangeiros
  if (!(FI.tic_paises || []).length) return;
  const s = secao(
    "Quem tem Treasuries fora dos EUA",
    `Maiores detentores estrangeiros em ${mesAno(FI.tic_mes)}, em US$ bilhões, e variação em 12 meses (Tesouro, TIC). O gráfico mostra a fatia da dívida em poder do público que está com estrangeiros (FRED FDHBFIN e Tesouro), trimestral.`,
  );
  tabela(
    s,
    ["País (custodiante)", "US$ bilhões", "Em 12 meses"],
    FI.tic_paises.map((r) => [r[0], erN(r[1], 1), gmSinal(r[2], 1)]),
  );
  if (FI.estrangeiros_pct)
    erGrafico(
      s,
      est,
      "estr",
      [{nome: "Estrangeiros (% da dívida em poder do público)", cor: COR[0], largura: 2.5, pts: erSer(FI.estrangeiros_pct, "pct")}],
      {aria: "Participação estrangeira na dívida americana", fTip: (v) => f1(v) + "%"},
      "99",
    );
  const T = FI.tic_total || {},
    ep = erUlt(erSer(FI.estrangeiros_pct, "pct"));
  if (T.total)
    leitura(
      s,
      `Estrangeiros tinham US$ ${erN(T.total, 0)} bilhões em Treasuries em ${mesAno(FI.tic_mes)}, dos quais US$ ${erN(T.oficial, 0)} bilhões com governos e bancos centrais. ${ep ? `No trimestre encerrado em ${mesAno(d3.utcFormat("%Y-%m-%d")(d3.utcMonth.offset(pData(ep.d), 2)))}, eles tinham ${erPct(ep.y, 0)} da dívida em poder do público, fatia bem menor que a do início dos anos 2010.` : ""}`,
    );
  gmNota(s, "estrangeiros");
}

// Comparação entre economias.
function gmComparacao({est, CP}) {
  if (!(CP.tabela || []).length) return;
  const s = secao(
    "Comparação entre economias",
    `Último dado de cada indicador para EUA, Zona do Euro, China, Japão, Reino Unido e Brasil, e depois México, Chile, Colômbia e Índia. Fontes: BIS, OCDE, Eurostat, IBGE, FMI (estimativa de ${CP.ano_fmi}) e Banco Mundial. Passe o mouse sobre a célula para ver a data e a fonte.`,
  );
  gmCalor(s, CP);
  s.appendChild(
    el("p", {
      class: "sub nota",
      text: "Mais escuro = valor mais alto entre os países naquela coluna. A cor não indica se o número é bom ou ruim; célula vazia = sem dado nessa fonte.",
    }),
  );
  gmNota(s, "comparacao");
  const PI = CP.por_indicador || {},
    NOMES_I = {
      juro_10a: "Juro de 10 anos (%)",
      juro_3m: "Juro de 3 meses (%)",
      desemprego: "Desemprego (%)",
      pib_aa: "PIB contra um ano antes (%)",
      producao_industrial: "Produção industrial em 12 meses (%)",
    };
  const ops = Object.keys(NOMES_I)
    .filter((k) => PI[k])
    .map((k) => [k, NOMES_I[k]]);
  if (ops.length) {
    est.ind = ops.some(([k]) => k === est.ind) ? est.ind : ops[0][0];
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      graficoPaises(box, est, "indP", PI[est.ind], CP.paises || {}, {aria: NOMES_I[est.ind], fTip: (v) => f2(v), zero: true}, "10");
    };
    s.appendChild(el("p", {class: "sub", text: "Um indicador, vários países (OCDE e Eurostat)"}));
    selectEm(s, "Indicador", ops, est.ind, (k) => {
      est.ind = k;
      des();
    });
    s.appendChild(box);
    des();
  }
  explica(
    s,
    "compare a mesma coluna entre países e veja a data de cada célula: fontes e métodos mudam de um país para outro, e diferenças pequenas não querem dizer muito. Juro real alto com inflação caindo indica política monetária apertada.",
    "mostra em que ponto do ciclo cada economia está, o que ajuda a entender diferenciais de juros, câmbio e fluxo de capital.",
  );
}

// Moedas, câmbio real, juro real e crédito.
function gmMoedas({est, CP}) {
  if (!(CP.moedas || CP.juro_real)) return;
  const s = secao(
    "Moedas, câmbio real, juro real e crédito",
    "Moedas contra o dólar (jan/2020 = 100, subindo = moeda local mais forte) e câmbio real efetivo amplo (2020 = 100, subindo = moeda mais cara contra a cesta de parceiros), do BIS. Juro real ex-post = (1 + juro básico) ÷ (1 + inflação em 12 meses) − 1 (BIS, cálculo do site). Crédito ao setor privado em % do PIB (BIS, trimestral).",
  );
  est.mc = est.mc || "moedas";
  const box = el("div");
  const T = {moedas: CP.moedas, cambio_real: CP.cambio_real, juro_real: CP.juro_real, credito: CP.credito};
  const des = () => {
    box.replaceChildren();
    const X = T[est.mc];
    if (!X) return vazio(areaGrafico(box), "Sem dados.");
    graficoPaises(
      box,
      est,
      "mcP",
      X,
      CP.paises || {},
      {aria: "Comparação entre países", fTip: (v) => f1(v), zero: est.mc === "juro_real"},
      est.mc === "credito" ? "99" : "10",
    );
  };
  selectEm(
    s,
    "Mostrar",
    [
      ["moedas", "Moedas contra o dólar"],
      ["cambio_real", "Câmbio real efetivo"],
      ["juro_real", "Juro real"],
      ["credito", "Crédito / PIB"],
    ],
    est.mc,
    (k) => {
      est.mc = k;
      des();
    },
  );
  s.appendChild(box);
  des();
  // cada país no último dado, como na tabela acima: a inflação do Brasil sai semanas antes da dos outros na fonte
  const jr = (CP.tabela || []).filter((l) => (l.celulas || {}).juro_real),
    jb = jr.find((l) => l.pais === "BRA"),
    jo = jr.filter((l) => l.pais !== "BRA");
  if (jb && jo.length)
    leitura(
      s,
      `Com a última inflação de cada país, o juro real ex-post do Brasil é de ${erPct(jb.celulas.juro_real[1], 1)} (${mesAno(jb.celulas.juro_real[0])}), contra ${jo.map((l) => `${l.nome} ${erPct(l.celulas.juro_real[1], 1)}`).join(", ")}.`,
    );
  gmNota(s, "moedas");
  gmNota(s, "credito");
  explica(
    s,
    "moedas que se valorizam juntas contra o dólar costumam indicar dólar fraco no mundo; uma moeda que destoa reflete fatores locais. O câmbio real efetivo desconta inflação e pesa todos os parceiros comerciais.",
    "o diferencial de juro real atrai ou afasta capital e é um dos principais motores do câmbio de emergentes como o Brasil.",
  );
}

// Entenda: economia global.
function gmEntenda({CF}) {
  // ---------------------------------------------------------- entenda, fontes, limitações
  if (!(CF.entenda || []).length) return;
  const s = secao("Entenda: economia global e transmissão ao Brasil", "Conceitos para ler os dados desta aba. Clique em cada tema.");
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
function gmFontes({CF}) {
  {
    const s = secao(
      "Fontes, limitações e referências da economia global",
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
      rc.appendChild(el("ul", {}, ...CF.referencias.map((t) => el("li", {text: t}))));
    }
  }
  icones();
}
