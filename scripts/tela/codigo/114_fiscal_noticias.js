// ---------------- página Fiscal: notícias, eventos, agenda e episódios

// Notícias fiscais e a reação do mercado.
function fiscalNoticias({d}) {
  // ---------------- notícias
  const ultDia = FIS.diario.length ? FIS.diario[FIS.diario.length - 1].data : d;
  const NT = (FI.noticias || []).filter((n) => d >= ultDia || n.data <= d); // na data mais recente, inclui as notícias de hoje

  const s = secao(
    "Notícias fiscais e a reação do mercado",
    "Manchetes dos feeds públicos da Agência Brasil (Economia), Agência Senado e Agência Câmara (Economia), filtradas por palavras-chave fiscais; o histórico começa em 08/12/2026 e cresce a cada dia. Reação: variação no pregão da notícia (depois das 17h, no pregão seguinte) do DI de 10 anos e da NTN-B de 10 anos, em pontos-base, e do dólar, em %.",
  );
  explica(
    s,
    "a reação no dia ajuda a separar o que é ruído do que o mercado considerou relevante. Atenção: no mesmo dia há outras notícias, então a variação não é causada só por aquela manchete.",
    "notícia que mexe nos juros longos mexe na marcação a mercado dos títulos longos.",
  );
  if (!NT.length) s.appendChild(el("p", {class: "vazio", text: "Sem notícias fiscais guardadas até esta data."}));
  else {
    const tb = el("tbody");
    NT.slice(0, 40).forEach((n) =>
      tb.appendChild(
        el(
          "tr",
          {},
          el("td", {text: fd(n.data)}),
          el("td", {text: n.fonte}),
          el(
            "td",
            {style: "white-space:normal;max-width:520px;text-align:left"},
            el("a", {href: n.link, target: "_blank", rel: "noopener", text: n.titulo}),
          ),
          el("td", {text: n.temas, style: "white-space:normal;text-align:left"}),
          el("td", {text: n.ddi10 == null ? "–" : fBps(n.ddi10)}),
          el("td", {text: n.dreal10 == null ? "–" : fBps(n.dreal10)}),
          el("td", {text: n.dptax == null ? "–" : fPct(n.dptax)}),
        ),
      ),
    );
    s.appendChild(
      el(
        "div",
        {class: "tabela-wrap"},
        el(
          "table",
          {},
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ["Data", "Fonte", "Manchete", "Tema", "DI 10a (bps)", "NTN-B 10a (bps)", "Dólar (%)"].map((c) => el("th", {text: c})),
            ),
          ),
          tb,
        ),
      ),
    );
  }
}

// Como o mercado reage a eventos fiscais.
function fiscalEventos({d}) {
  // ---------------- reação a eventos fiscais
  if (!(FI.eventos || []).length) return;
  const s = secao(
    "Como o mercado reage a eventos fiscais",
    "Variação entre o fechamento do pregão anterior ao evento e o 5º pregão a partir dele: DI de 10 anos e NTN-B de 10 anos em pontos-base, dólar (PTAX) em %. Relatórios bimestrais (dia 22 de mar, mai, jul, set e nov), projeto de LDO (15/04) e de Orçamento (31/08) pelas datas legais, que podem diferir alguns dias da divulgação; os outros eventos são escolhidos à mão. Desde 2016.",
  );
  explica(
    s,
    "a média mostra se, historicamente, aquele tipo de evento costuma trazer alívio (negativo) ou estresse (positivo). Numa janela de uma semana entram outras notícias, então o número de cada evento isolado é só indicativo; a média de vários eventos do mesmo tipo é mais confiável.",
    "ajuda a planejar compras e vendas de títulos em torno das datas fiscais do calendário.",
  );
  const E = FI.eventos.filter((e) => e.ate <= d);
  const tipos = Array.from(
    d3.group(E, (e) => (e.evento.startsWith("Relatório bimestral") || e.evento.startsWith("Projeto de") ? e.evento : "Eventos especiais")),
  );
  tabela(
    s,
    [
      "Tipo de evento",
      "Vezes",
      "DI 10a – média (bps)",
      "DI 10a – mediana",
      "Vezes em que o DI subiu",
      "NTN-B 10a – média (bps)",
      "Dólar – média (%)",
    ],
    tipos.map(([t, g]) => [
      t,
      String(g.length),
      fBps(d3.mean(g, (e) => e.ddi10)),
      fBps(d3.median(g, (e) => e.ddi10)),
      `${g.filter((e) => e.ddi10 > 0).length} de ${g.length}`,
      fBps(d3.mean(g, (e) => e.dreal10)),
      fPct(d3.mean(g, (e) => e.dptax)),
    ]),
  );
  const ult = E.slice(-8).reverse();
  s.appendChild(el("p", {class: "resumo-tit", text: "Últimos eventos"}));
  tabela(
    s,
    ["Data", "Evento", "DI 10a (bps)", "NTN-B 10a (bps)", "Dólar (%)"],
    ult.map((e) => [fd(e.data), e.evento, fBps(e.ddi10), e.dreal10 == null ? "–" : fBps(e.dreal10), e.dptax == null ? "–" : fPct(e.dptax)]),
  );
}

// Agenda fiscal.
function fiscalAgenda({d, ano}) {
  // ---------------- agenda fiscal

  const s = secao(
    "Agenda fiscal",
    "Prazos previstos em lei e datas típicas de divulgação. Dia exato do Tesouro e do Banco Central: ver calendários oficiais.",
  );
  const itens = [];
  for (let a = ano; a <= ano + 1; a++) {
    [
      [3, 22, "Relatório de avaliação do 1º bimestre (bloqueios e contingenciamentos)"],
      [5, 22, "Relatório do 2º bimestre"],
      [7, 22, "Relatório do 3º bimestre"],
      [9, 22, "Relatório do 4º bimestre"],
      [11, 22, "Relatório do 5º bimestre"],
      [4, 15, "Projeto de Lei de Diretrizes Orçamentárias (metas fiscais dos próximos anos)"],
      [8, 31, "Projeto de Lei Orçamentária do ano seguinte"],
      [1, 31, "Plano Anual de Financiamento da dívida (data aproximada)"],
    ].forEach(([m, dd, t]) => itens.push({data: `${a}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`, t}));
    for (let m = 1; m <= 12; m++)
      itens.push({
        data: `${a}-${String(m).padStart(2, "0")}-28`,
        t: "Resultado do Tesouro Nacional e, nos primeiros dias do mês seguinte, estatísticas fiscais do Banco Central (data aproximada)",
      });
  }
  const prox = itens
    .filter((i) => i.data > d)
    .sort((x, y) => x.data.localeCompare(y.data))
    .slice(0, 8);
  tabela(
    s,
    ["Data (até)", "Evento"],
    prox.map((i) => [fd(i.data), i.t]),
  );
}

// Comparação com outros momentos.
function fiscalEpisodios({d, publicado}) {
  // ---------------- comparação com episódios

  const eps = Object.entries(FCFG.episodios || {});
  const s = secao(
    "Comparação com outros momentos",
    "Os mesmos indicadores em episódios de estresse fiscal e na data escolhida. Dados mensais: último mês já publicado na data (o Banco Central divulga cerca de um mês depois); diários: o dia (ou o anterior).",
  );
  explica(
    s,
    "ajuda a calibrar o tamanho do problema: hoje está mais perto de qual episódio?",
    "dá referência histórica para comparar o momento atual.",
  );
  const datas = [...eps, ["Data escolhida", d]];
  const at = (rows, x) => {
    const r = ateData(rows, x);
    return r ? r.v : null;
  };
  const lin = [
    ["Dívida bruta (% PIB)", "dbgg", "m", f1],
    ["Primário 12 meses (% PIB)", "prim12", "m", f2],
    ["Primário que estabiliza (% PIB)", "p_estab", "m", f2],
    ["Juro real NTN-B 10 anos (%)", "real10", "d", f2],
    ["Prêmio real Brasil − EUA (p.p.)", "premio_real", "d", f2],
    ["Implícita 10 anos (%)", "be10", "d", f2],
    ["Dólar (PTAX)", "ptax", "d", f2],
    ["Correlação DI 1 ano × dólar", "corr_di1_dolar", "d", f2],
  ];
  tabela(
    s,
    ["Indicador", ...datas.map(([n, x]) => `${n}`)],
    lin.map(([n, c, t, f]) => [
      n,
      ...datas.map(([, x]) => {
        const v = t === "m" ? (publicado(fM(c), x) || {}).v : at(fD(c), x);
        return v == null ? "–" : f(v);
      }),
    ]),
  );
}
