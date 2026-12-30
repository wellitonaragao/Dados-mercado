// ---------------- aba Política monetária: Copom

// Histórico de decisões do Copom.
function pmCopomComum({d, est, CP, ultC}) {
  // ---------------------------------------------------------- 6. Copom: calendário e decisões
  const HC = CP.historico || [];
  if (!HC.length) return null;
  return {d, est, CP, ultC, HC};
}

// Calendário e histórico de decisões do Copom.
function pmDecisoes({d, CP, HC}) {
  const s9 = secao(
    "Calendário e histórico de decisões do Copom",
    `Próximas reuniões (${CP.calendario_fonte || "calendário oficial"}) e decisões desde 2000. A taxa das reuniões anteriores a 2015 vem da meta da Selic em vigor no dia seguinte (SGS 432), porque a lista de comunicados do Banco Central não traz a taxa nesses anos.`,
  );
  if ((CP.futuras || []).length)
    s9.appendChild(el("p", {}, el("b", {text: "Próximas reuniões: "}), CP.futuras.map((x) => fd(x)).join(" · ")));
  // seletor de período (pedido de 18/12/2026) e sem a tabela das 12 últimas decisões, que repetia o gráfico (a dica mostra cada decisão)
  const est9 = ESTADO.copomHist || (ESTADO.copomHist = {preset: "Tudo"}),
    fim9 = d3.max([d, HC[HC.length - 1].data]);
  let des9 = () => {};
  const bar9 = barraPeriodo(
    s9,
    est9,
    HC.map((r) => r.data),
    fim9,
    () => des9(),
    () => HC[0].data,
    "Começa na primeira decisão da série (2000)",
  );
  const g9 = areaGrafico(s9);
  des9 = () => {
    bar9.aplicar();
    const rows = HC.filter((r) => r.data >= est9.de && r.data <= est9.ate),
      anos = est9.ate.slice(0, 4) - est9.de.slice(0, 4);
    linhas(g9, {
      fx: anos >= 2 ? d3.utcFormat("%Y") : d3.utcFormat("%m/%y"),
      fy: f1,
      aria: "Decisões do Copom",
      H: 260,
      ticks: anos >= 2 ? ticksAnos(est9.de, est9.ate) : undefined,
      nx: (W) => Math.min(rows.length, W < 600 ? 5 : 8),
      vazio: "Nenhuma reunião no período escolhido.",
      tituloTip: (xv) => {
        const r = HC.find((o) => +pData(o.data) === xv);
        return r ? `${r.reuniao}ª reunião, ${fd(r.data)}` : fData(new Date(xv));
      },
      fTip: (v) => f2(v) + "%",
      extraTip: (xv) => {
        const r = HC.find((o) => +pData(o.data) === xv);
        return r ? [["Decisão", r.var_bps == null ? "–" : r.var_bps === 0 ? "manutenção" : pmBps(r.var_bps)]] : [];
      },
      series: [{nome: "Selic após a reunião", cor: COR[0], pontos: true, pts: rows.map((r) => ({x: pData(r.data), y: r.selic}))}],
    });
  };
  des9();
  {
    const u = HC[HC.length - 1];
    leitura(
      s9,
      `Última decisão: ${u.reuniao}ª reunião, em ${fd(u.data)}: ${u.var_bps == null ? "sem registro da mudança" : u.var_bps === 0 ? "manutenção" : (u.var_bps > 0 ? "alta de " : "corte de ") + Math.abs(u.var_bps) + " bps"}, com a Selic em ${pmPct(u.selic)}.`,
    );
  }
  explica(
    s9,
    "cada ponto é uma reunião. Degraus para cima são altas, para baixo, cortes. Passe o mouse sobre um ponto para ver a decisão; use o período para ver só os últimos anos.",
    "a data das reuniões organiza o calendário de risco da renda fixa: a curva de juros precifica cada reunião separadamente (veja a Selic implícita).",
  );
}

// Ciclos de alta e de corte da Selic.
function pmCiclos({CP, ultC}) {
  const s10 = secao(
    "Ciclos de alta e de corte da Selic",
    "Um ciclo começa na primeira decisão de mudar a Selic numa direção e termina na última decisão na mesma direção. Manutenções no meio não encerram o ciclo; só uma decisão na direção oposta encerra.",
  );
  tabela(
    s10,
    ["Direção", "Início", "Fim", "Selic antes", "Selic no fim", "Total (bps)", "Decisões de mudança", "Duração (meses)"],
    (CP.ciclos || [])
      .slice()
      .reverse()
      .map((c) => [
        c.direcao === "alta" ? "Alta" : "Corte",
        fd(c.inicio),
        fd(c.fim),
        c.selic_inicio != null ? pmPct(c.selic_inicio) : "–",
        pmPct(c.selic_fim),
        pmBps(c.total_bps),
        String(c.decisoes),
        fPM1(c.meses),
      ]),
  );
  const ulc = (CP.ciclos || []).slice(-1)[0];
  if (ulc)
    leitura(
      s10,
      `Último ciclo: ${ulc.direcao === "alta" ? "alta" : "corte"} de ${fInt(Math.abs(ulc.total_bps))} bps entre ${fd(ulc.inicio)} e ${fd(ulc.fim)}, de ${pmPct(ulc.selic_inicio)} para ${pmPct(ulc.selic_fim)}. ${ultC && ultC.data > ulc.fim ? `Desde então, a Selic está parada em ${pmPct(ultC.selic)}.` : ""}`,
    );
  explica(
    s10,
    "compare o tamanho e a duração de cada ciclo. Ciclos de alta costumam ser mais rápidos; os de corte, mais longos e às vezes interrompidos.",
    "saber em que ponto do ciclo estamos ajuda a escolher entre pós-fixado, prefixado e IPCA+: o melhor momento para alongar prazo costuma ser perto do fim de um ciclo de alta.",
  );
}

// Tom da comunicação do Copom.
function pmTom({CP}) {
  // tom
  const TOM = (CP.tom || []).filter((r) => r.data >= "2016-07-01"); // antes disso os comunicados eram curtos demais: o índice pulava de −1 a +1
  if (!TOM.length) return;
  const s11 = secao(
    "Tom da comunicação do Copom",
    'Contagem de palavras e expressões típicas de aperto (como "elevação", "desancoragem", "riscos de alta") e de afrouxamento (como "redução", "desinflação", "riscos de baixa") em cada comunicado. Índice = (aperto − afrouxamento) ÷ (aperto + afrouxamento), de −1 a +1. A lista completa de palavras está no fim da seção.',
  );
  const g11 = areaGrafico(s11);
  linhas(g11, {
    fx: d3.utcFormat("%Y"),
    fy: f1,
    aria: "Índice de tom dos comunicados",
    H: 240,
    zero: "sempre",
    marcos: false,
    variacao: false,
    tituloTip: (xv) => {
      const r = TOM.find((o) => +pData(o.data) === xv);
      return r ? `${r.reuniao}ª reunião, ${fd(r.data)}` : fData(new Date(xv));
    },
    fTip: (v, p) => (p ? `${fPMs(v)} (${p.a} de aperto, ${p.f} de afrouxamento)` : f2(v)),
    series: [
      {
        nome: "Índice de tom",
        cor: COR[0],
        pontos: true,
        pts: TOM.filter((r) => r.pontuacao != null).map((r) => ({
          x: pData(r.data),
          y: r.pontuacao,
          a: r.n_aperto,
          f: r.n_afrouxamento,
        })),
      },
    ],
  });
  const ut = TOM[TOM.length - 1],
    pt = TOM[TOM.length - 2];
  if (ut && pt)
    leitura(
      s11,
      `No comunicado de ${fd(ut.data)}, índice ${fPMs(ut.pontuacao)} (${ut.n_aperto} termos de aperto e ${ut.n_afrouxamento} de afrouxamento), contra ${fPMs(pt.pontuacao)} na reunião anterior: comunicação ${ut.pontuacao > pt.pontuacao + 0.05 ? "mais dura" : ut.pontuacao < pt.pontuacao - 0.05 ? "mais branda" : "parecida"} pela contagem.`,
    );
  const LX = CP.lexico || {};
  s11.appendChild(
    el(
      "details",
      {class: "explica"},
      el("summary", {}, el("i", {"data-lucide": "list"}), "Palavras contadas"),
      el("p", {}, el("b", {text: "Aperto: "}), (LX.aperto || []).join(", ")),
      el("p", {}, el("b", {text: "Afrouxamento: "}), (LX.afrouxamento || []).join(", ")),
    ),
  );
  s11.appendChild(
    el("p", {
      class: "nota",
      text: 'Limitação: é uma contagem de palavras, sem entender a frase ("não há espaço para redução" conta como afrouxamento). Serve para notar mudanças de vocabulário entre reuniões, não para prever a decisão. O gráfico começa em julho de 2016. Antes disso os comunicados tinham poucas linhas, e duas ou três palavras já levavam o índice ao máximo ou ao mínimo.',
    }),
  );
  explica(
    s11,
    "acima de zero, o texto usa mais vocabulário de aperto; abaixo, de afrouxamento. Mais importante que o nível é a mudança de uma reunião para a outra.",
    "o mercado reage tanto ao que o Copom diz quanto ao que faz. Uma virada de tom costuma mexer nos vértices curtos e médios da curva antes de qualquer mudança na Selic.",
  );
}

// Comunicados do Copom: o que mudou.
function pmComunicados({est, CP}) {
  // comunicados: comparação
  if (!(CP.comunicados || []).length) return;
  const s12 = secao(
    "Comunicados do Copom: o que mudou",
    "Comparação frase a frase entre o comunicado escolhido e o da reunião anterior. Sublinhado = texto novo; riscado = texto que saiu. Fonte: API do site do Banco Central (comunicados do Copom).",
  );
  const CM = CP.comunicados;
  if (!est.com || !CM.some((c) => String(c.reuniao) === est.com)) est.com = String(CM[CM.length - 1].reuniao);
  selectEm(
    s12,
    "Reunião",
    CM.slice()
      .reverse()
      .map((c) => [String(c.reuniao), `${c.reuniao}ª – ${fd(c.data)}`]),
    est.com,
    (v) => {
      est.com = v;
      des12();
    },
  );
  const inf12 = el("div"),
    cx12 = el("div", {class: "pm-diff"});
  s12.append(inf12, cx12);
  const des12 = () => {
    const c = CM.find((o) => String(o.reuniao) === est.com);
    inf12.replaceChildren(
      el(
        "div",
        {class: "leitura"},
        el("b", {text: c.titulo + ": "}),
        c.comparacao
          ? `semelhança de ${fPMi(c.comparacao.semelhanca * 100)}% com o comunicado da ${c.anterior}ª reunião. Índice de tom: ${c.tom.pontuacao != null ? fPMs(c.tom.pontuacao) : "–"}.`
          : "sem o comunicado anterior para comparar.",
      ),
    );
    if (c.comparacao) pmDiff(cx12, c.comparacao);
    else cx12.replaceChildren(el("p", {text: c.texto}));
    const rU = (((D && D.rs) || {}).bc || {}).copom;
    const uU = rU && rU.ultimo;
    if (uU && uU.resumo && String(uU.reuniao) === est.com) {
      const t = el("div");
      rsResumoCat(t, uU.resumo);
      if (t.firstChild) inf12.append(el("p", {class: "nota", text: "Frases que mudaram, por tema:"}), ...t.childNodes);
    }
  };
  des12();
  explica(
    s12,
    "o Copom repete muito do texto de uma reunião para outra; por isso as mudanças, mesmo de uma palavra, são lidas com atenção. Frases que somem podem indicar fim de uma orientação; frases novas, um sinal para as próximas decisões.",
    "o forward guidance (orientação futura) do Copom está nessas frases. Mudanças de redação já moveram a curva de juros em vários pontos-base no dia seguinte.",
  );
}

// Atas do Copom: o que mudou.
function pmAtas({est, CP}) {
  // atas
  if (!(CP.atas || []).length) return;
  const s13 = secao(
    "Atas do Copom: o que mudou",
    "As atas saem cerca de uma semana depois da reunião e explicam a decisão em detalhe. Comparação por frase com a ata anterior (só os trechos que mudaram, limitados a 60), índice de tom e link para o PDF oficial.",
  );
  const AT = CP.atas;
  if (!est.ata || !AT.some((c) => String(c.reuniao) === est.ata)) est.ata = String(AT[AT.length - 1].reuniao);
  selectEm(
    s13,
    "Ata",
    AT.slice()
      .reverse()
      .map((c) => [String(c.reuniao), `${c.reuniao}ª – publicada em ${c.publicada ? fd(c.publicada) : fd(c.data)}`]),
    est.ata,
    (v) => {
      est.ata = v;
      des13();
    },
  );
  const inf13 = el("div"),
    cx13 = el("div", {class: "pm-diff"});
  s13.append(inf13, cx13);
  const des13 = () => {
    const c = AT.find((o) => String(o.reuniao) === est.ata);
    inf13.replaceChildren(
      el(
        "div",
        {class: "leitura"},
        el("b", {text: c.titulo + ": "}),
        c.comparacao
          ? `semelhança de ${fPMi(c.comparacao.semelhanca * 100)}% com a ata da ${c.anterior}ª reunião; índice de tom ${c.tom.pontuacao != null ? fPMs(c.tom.pontuacao) : "–"}. `
          : "",
        c.url_pdf ? el("a", {href: c.url_pdf, target: "_blank", rel: "noopener", text: "Abrir o PDF oficial"}) : null,
      ),
    );
    if (c.comparacao) pmDiff(cx13, c.comparacao);
    else cx13.replaceChildren(el("p", {text: "Sem ata anterior guardada para comparar."}));
    const rA = (((D && D.rs) || {}).bc || {}).copom;
    const aA = rA && rA.ata;
    if (aA && aA.resumo && String(aA.reuniao) === est.ata) {
      const t = el("div");
      rsResumoCat(t, aA.resumo);
      if (t.firstChild) inf13.append(el("p", {class: "nota", text: "Frases que mudaram, por tema:"}), ...t.childNodes);
    }
  };
  des13();
  explica(
    s13,
    "procure parágrafos novos sobre o balanço de riscos, o horizonte relevante e as condições para os próximos passos. O tom da ata pode confirmar ou suavizar o do comunicado.",
    "a ata é onde o Copom explica o raciocínio. Ela costuma definir as apostas para a reunião seguinte.",
  );
}

// Reação do mercado às decisões do Copom.
function pmReacao({CP}) {
  // reação do mercado
  const RC = (CP.reacao || []).filter((r) => r.precificado_bps != null || r.reacao_252 != null);
  if (!RC.length) return;
  const s14 = secao(
    "Reação do mercado às decisões do Copom",
    "Para cada decisão desde 2015: mudança da Selic que a curva de DI precificava no próprio dia da reunião (ajuste da B3, que sai antes do anúncio, à noite), decisão tomada, surpresa (decisão − precificado) e variação dos vértices de 1, 2 e 5 anos do dia da reunião para o dia útil seguinte.",
  );
  const g14 = areaGrafico(s14);
  const RG = CELULAR() ? RC.slice(-24) : RC; // no celular, só as últimas 24 decisões: as barras de todas ficariam finas demais
  const ser14 = [
    {
      nome: "Surpresa (bps)",
      cor: COR[0],
      tipo: "colunas",
      pts: RG.filter((r) => r.surpresa_bps != null).map((r) => ({x: pData(r.data), y: r.surpresa_bps})),
    },
    {
      nome: "Reação do DI de 2 anos (bps)",
      cor: COR[2],
      tipo: "colunas",
      pts: RG.filter((r) => r.reacao_504 != null).map((r) => ({x: pData(r.data), y: r.reacao_504})),
    },
  ];
  linhas(g14, {
    fx: d3.utcFormat("%Y"),
    fy: (v) => fPMi(v),
    aria: "Surpresa das decisões e reação do DI de 2 anos",
    H: 280,
    zero: "sempre",
    marcos: false,
    variacao: false,
    tituloTip: (xv) => {
      const r = RC.find((o) => +pData(o.data) === xv);
      return r ? `${r.reuniao}ª reunião, ${fd(r.data)}` : fData(new Date(xv));
    },
    fTip: (v) => fPM1(v) + " bps",
    series: ser14,
  });
  legenda(
    s14,
    ser14.map((o) => [o.nome, o]),
  );
  if (RG.length < RC.length)
    s14.appendChild(el("p", {class: "nota", text: `Gráfico com as últimas ${RG.length} decisões; em tela larga, todas desde 2015.`}));
  tabela(
    s14,
    ["Reunião", "Data", "Precificado", "Decidido", "Surpresa", "DI 1 ano", "DI 2 anos", "DI 5 anos"],
    RC.slice(-12)
      .reverse()
      .map((r) => [
        String(r.reuniao) + "ª",
        fd(r.data),
        r.precificado_bps != null ? pmBps(r.precificado_bps) : "–",
        r.decisao_bps != null ? pmBps(r.decisao_bps) : "–",
        r.surpresa_bps != null ? pmBps(r.surpresa_bps) : "–",
        r.reacao_252 != null ? pmBps(r.reacao_252) : "–",
        r.reacao_504 != null ? pmBps(r.reacao_504) : "–",
        r.reacao_1260 != null ? pmBps(r.reacao_1260) : "–",
      ]),
  );
  const ok = RC.filter((r) => r.surpresa_bps != null),
    grandes = ok.filter((r) => Math.abs(r.surpresa_bps) >= 15);
  leitura(
    s14,
    `Em ${ok.length} decisões com preço calculado, ${grandes.length} tiveram surpresa de 15 bps ou mais. ${grandes.length ? `A mais recente delas: ${grandes[grandes.length - 1].reuniao}ª reunião (${fd(grandes[grandes.length - 1].data)}), ${pmBps(grandes[grandes.length - 1].surpresa_bps)}.` : ""}`,
  );
  s14.appendChild(
    el("p", {
      class: "nota",
      text: "Limitações: o preço vem da mesma Selic implícita da aba Curva e ferramentas (sem suavização), com erro de alguns bps; a reação de um dia mistura a decisão com o comunicado e com outras notícias do dia seguinte. É uma medida descritiva, não um estudo de causa.",
    }),
  );
  explica(
    s14,
    "surpresa positiva = Copom mais duro do que o preço; negativa = mais brando. Compare com a reação dos vértices: se a curva sobe depois de uma decisão sem surpresa, o motivo provavelmente está no comunicado.",
    "a curva já embute boa parte das decisões; o que move os preços é a diferença entre o decidido e o esperado, e a mudança na orientação para as próximas reuniões.",
  );
}

// Copom: decisões, ciclos, tom, comunicados e atas.
function pmCopom(dados) {
  const comum = pmCopomComum(dados);
  if (!comum) return;
  pmDecisoes(comum);
  pmCiclos(comum);
  pmTom(comum);
  pmComunicados(comum);
  pmAtas(comum);
  pmReacao(comum);
}
