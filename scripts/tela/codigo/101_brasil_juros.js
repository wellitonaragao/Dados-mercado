// ---------------- página Brasil: Selic, curva de juros e leilões

// Selic: decisões do Copom, projeção do Focus e o que a curva de juros precifica.
function brasilSelic({d, ano, selic, focusAte, dataDI, selAnos, ult}) {
  // ---------------- 1. Selic: Copom, Focus e curva DI
  const s1 = secao(
    "Selic: Copom, Focus e curva de juros",
    `Selic meta até a data escolhida; à frente, a Selic implícita nas taxas de ajuste do DI1 da B3${dataDI ? " de " + fd(dataDI) : ""} (taxa a termo entre vencimentos líquidos + 0,10 p.p., a diferença entre a Selic e o CDI) e a mediana do Focus para cada reunião do Copom e para o fim de cada ano. As datas das reuniões seguem o calendário oficial do Copom; nos anos que ele ainda não cobre, são estimadas pelo do ano anterior.`,
  );
  explica(
    s1,
    'a linha cheia mais escura é a Selic definida pelo Copom até a data escolhida (linha vertical). Dali para a frente, "Curva DI" é a Selic que o mercado de juros futuros está cobrando mês a mês, e a tracejada "Focus" é o que os economistas esperam. Curva DI acima do Focus = o mercado precifica juros mais altos que os economistas (cautela com inflação ou fiscal, ou prêmio de risco).',
    "a Selic define o rendimento do CDI e mexe no preço dos prefixados e das NTN-B. A diferença entre mercado e Focus indica se ainda há espaço para ganho (ou perda) ao alongar prazos.",
  );
  {
    const r1 = selAnos.find((r) => r.ano === ano + 1),
      sU2 = ult(selic);
    if (r1 && r1.focus != null && sU2) {
      const dif = (r1.di - r1.focus) * 100;
      leitura(
        s1,
        `Selic em ${f2(sU2.v)}%. Para o fim de ${ano + 1}, a curva DI precifica ${f2(r1.di)}% e o Focus espera ${f2(r1.focus)}%: o mercado está ${Math.abs(dif) < 15 ? "alinhado com os economistas" : dif > 0 ? `${L.format(".0f")(dif)} bps mais conservador (juros mais altos) que os economistas` : `${L.format(".0f")(-dif)} bps mais otimista (juros mais baixos) que os economistas`}.`,
      );
    }
  }
  const gS = areaGrafico(s1);
  (() => {
    const ini = menosDias(d, 730);
    const cam = MACRO.caminho.filter((r) => r.data === dataDI);
    const datasFR = Array.from(new Set(MACRO.focusReun.map((r) => r.data))).sort();
    const dFR = datasFR.filter((x) => x <= d).pop();
    const fr = MACRO.focusReun.filter((r) => r.data === dFR).sort((a, b) => (a.data_reuniao < b.data_reuniao ? -1 : 1));
    const fimCam = cam.length ? cam[cam.length - 1].ate : d;
    const fim = d3.max([fimCam, fr.length ? fr[fr.length - 1].data_reuniao : d, `${ano + 3}-12-31`]);
    const grade = [];
    for (let t = pData(d); t >= pData(ini); t = d3.utcDay.offset(t, -7)) grade.unshift(t);
    for (let t = d3.utcDay.offset(pData(d), 7); t <= pData(fim); t = d3.utcDay.offset(t, 7)) grade.push(t);
    const iso = d3.utcFormat("%Y-%m-%d");
    const vSelic = (t) => {
      const x = iso(t);
      if (x > d) return null;
      const o = ateData(selic, x);
      return o ? o.v : null;
    };
    const vDI = (t) => {
      const x = iso(t);
      if (!dataDI || x < dataDI) return null;
      const c = cam.find((r) => r.de <= x && x < r.ate);
      return c ? c.selic : null;
    };
    const vFR = (t) => {
      const x = iso(t);
      if (!fr.length || x < fr[0].data_reuniao) return null;
      const o = ateData(fr, x, "data_reuniao");
      return o && x <= iso(d3.utcDay.offset(pData(fr[fr.length - 1].data_reuniao), 45)) ? o.mediana : null;
    };
    const pontosAno = [];
    let dFA = null;
    for (let a = ano; a <= ano + 3; a++) {
      const f = focusAte("Selic", a);
      if (!f) continue;
      if (f.data && (!dFA || f.data > dFA)) dFA = f.data;
      const alvo = pData(`${a}-12-31`);
      const xv = d3.least(grade, (t) => Math.abs(t - alvo));
      if (xv) pontosAno.push({x: xv, y: f.mediana});
    }
    const series = [
      {nome: "Selic meta", cor: COR[0], pts: grade.map((t) => ({x: t, y: vSelic(t)}))},
      {nome: "Curva DI – Selic implícita", cor: COR[2], pts: grade.map((t) => ({x: t, y: vDI(t)}))},
      {
        nome: `Focus – por reunião${dFR ? " (" + fdc(dFR) + ")" : ""}`,
        cor: COR[1],
        tracejada: true,
        pts: grade.map((t) => ({x: t, y: vFR(t)})),
      },
      {nome: `Focus – fim de ano${dFA ? " (" + fdc(dFA) + ")" : ""}`, cor: COR[1], soPontos: true, pts: pontosAno},
    ].filter((z) => z.pts.some((p) => p.y != null));
    linhas(gS, {
      fx: d3.utcFormat("%Y"),
      nx: (W) => (W < 600 ? 4 : 7),
      fy: f2,
      fTip: (v) => f2(v) + "%",
      H: 340,
      series,
      destaque: pData(d),
      aria: "Selic meta, Selic implícita na curva DI e Focus",
      tituloTip: fdcMacro,
      vazio: "Sem dados de Selic para esta data.",
    });
    legenda(
      s1,
      series.map((z) => [z.nome, z]),
    );
  })();
  if (selAnos.length) {
    s1.appendChild(el("h3", {class: "resumo-tit", text: `Selic no fim de cada ano – curva DI de ${fd(dataDI)} × Focus`}));
    tabela(
      s1,
      ["Ano", "Focus – mediana", "Top 5 curto prazo", "Top 5 longo prazo", "Curva DI (implícita)", "DI − Focus (bps)"],
      selAnos.map((r) => [
        String(r.ano),
        r.focus != null ? f2(r.focus) : "–",
        r.top5_curto != null ? f2(r.top5_curto) : "–",
        r.top5_longo != null ? f2(r.top5_longo) : "–",
        f2(r.di) + (r.metodo === "jan-fev" ? "" : "*"),
        fmtBps(bps(r.di, r.focus)),
      ]),
    );
    s1.appendChild(
      el("p", {
        class: "sub nota",
        text: "Curva DI: taxa a termo entre o DI1 de janeiro e o de fevereiro do ano seguinte, + 0,10 p.p. (*) Quando não há DI1 de fevereiro líquido, média das taxas a termo antes e depois de janeiro (out → jan e jan → abr). Só aparecem anos até cerca de 2 anos à frente: em prazos maiores a curva embute prêmio de risco e a diferença para o Focus deixa de ser só expectativa.",
      }),
    );
  }
}

// Selic no fim do ano, dia a dia: curva DI contra o Focus.
function brasilSelicFimDeAno({d, ano, EM}) {
  const s1b = secao(
    "Selic no fim do ano – curva DI × Focus ao longo do tempo",
    "Evolução diária da Selic implícita nas taxas de ajuste do DI1 (B3, desde 2015) e da mediana do Focus para o fim do ano escolhido.",
  );
  explica(
    s1b,
    "compare, dia a dia, a Selic de fim de ano que a curva DI precifica (linha cheia) com a esperada pelo Focus. Se a distância diminui, mercado e economistas estão convergindo.",
  );
  const anosOp = Array.from(new Set(MACRO.selicAnos.map((r) => r.ano)))
    .sort()
    .filter((a) => a >= ano && a <= ano + 3);
  if (anosOp.length) {
    if (!EM.selicEvo.op && anosOp.includes(ano + 1)) EM.selicEvo.op = String(ano + 1);
    blocoSeries(
      s1b,
      EM.selicEvo,
      anosOp.map((a) => [
        String(a),
        `Fim de ${a}`,
        () => {
          const rows = MACRO.selicAnos.filter((r) => r.ano === a);
          const fs = (FOCUS_G.get("Selic") || new Map()).get(a) || [];
          return [
            {nome: "Curva DI – implícita", rows: rows.map((r) => ({data: r.data, v: r.di}))},
            {nome: "Focus – mediana", rows: fs.map((r) => ({data: r.data, v: r.mediana}))},
            {nome: "Focus Top 5 – longo prazo", tracejada: true, rows: rows.map((r) => ({data: r.data, v: r.top5_longo}))},
          ];
        },
      ]),
      d,
      {
        preset: "No ano",
        fy: f2,
        fTip: (v) => f2(v) + "%",
        H: 280,
        dicaOtimo: "Começa na data em que a curva DI e o Focus têm dados",
        aria: "Selic implícita na curva DI e Focus ao longo do tempo",
      },
    );
  } else s1b.appendChild(el("div", {class: "vazio", text: "Sem curva DI gravada até esta data."}));
}

// Curva de juros: inclinação e taxas a termo.
function brasilCurva({d}) {
  // "Decisões do Copom" saiu em 15/12/2026: repetia a tabela "Calendário e histórico de decisões do Copom" da aba Política monetária

  // Probabilidades do Copom (opções da B3): saíram desta página e ficam no Resumo (pedido de 15/12/2026), ver copomOpcoes()

  // ---------------- Curva de juros: inclinação e taxas a termo

  const CD = tabObj(MC.curva_di);
  const sC = secao(
    "Curva de juros: inclinação e taxas a termo",
    "Taxas do DI1 em prazos fixos (1, 2, 3, 5 e 10 anos), interpoladas nas taxas de ajuste da B3 desde 2015. Termo 2 → 5 anos = juro que a curva embute para o período entre 2 e 5 anos à frente.",
  );
  explica(
    sC,
    "a inclinação (10 anos − 1 ano) mostra o formato da curva: positiva e subindo = o mercado cobra mais para emprestar no longo prazo (risco fiscal, inflação futura); negativa = o mercado espera cortes de juros. A taxa a termo 2 → 5 anos isola o juro de médio prazo, sem a influência das próximas reuniões do Copom.",
    "é a principal leitura de um gestor de renda fixa para decidir prazo: curva muito inclinada favorece alongar (mais prêmio), curva invertida favorece prazos curtos.",
  );
  const cU = CD.filter((r) => r.data <= d).pop();
  if (cU && cU.di10 != null) {
    const incl = (cU.di10 - cU.di1) * 100;
    leitura(
      sC,
      `Em ${fd(cU.data)}: DI 1 ano em ${f2(cU.di1)}%, 5 anos em ${f2(cU.di5)}% e 10 anos em ${f2(cU.di10)}%. Inclinação de ${L.format("+.0f")(incl)} bps entre 10 e 1 ano: curva ${incl > 50 ? "positivamente inclinada (o mercado cobra prêmio no longo prazo)" : incl < -50 ? "invertida (o mercado espera cortes)" : "quase plana"}.`,
    );
  }
  blocoSeries(
    sC,
    ESTADO.macro.curvaDI || (ESTADO.macro.curvaDI = {}),
    [
      [
        "prazos",
        "Prazos fixos",
        () =>
          [
            ["di1", "DI 1 ano"],
            ["di2", "DI 2 anos"],
            ["di5", "DI 5 anos"],
            ["di10", "DI 10 anos"],
          ].map(([k, n], i) => ({nome: n, cor: COR[i], rows: CD.map((r) => ({data: r.data, v: r[k]}))})),
      ],
      [
        "inclinacao",
        "Inclinação",
        () => [
          {nome: "10 anos − 1 ano (p.p.)", cor: COR[0], rows: CD.map((r) => ({data: r.data, v: r.di10 != null ? r.di10 - r.di1 : null}))},
          {nome: "5 anos − 2 anos (p.p.)", cor: COR[2], rows: CD.map((r) => ({data: r.data, v: r.di5 != null ? r.di5 - r.di2 : null}))},
        ],
      ],
      [
        "termo",
        "Termo 2 → 5 anos",
        () => [
          {nome: "Termo 2 → 5 anos", cor: COR[0], rows: CD.map((r) => ({data: r.data, v: r.fwd2x5}))},
          {nome: "DI 2 anos", cor: COR[2], tracejada: true, rows: CD.map((r) => ({data: r.data, v: r.di2}))},
        ],
      ],
    ],
    d,
    {preset: "5 anos", fy: f1, fTip: (v) => f2(v), zero: true, H: 300, aria: "Curva de juros: prazos, inclinação e termo"},
  );
}

// Juro real ex-ante e ex-post.
function brasilJuroReal({d, EM}) {
  // ---------------- 5. Juro real
  const s5 = secao(
    "Juro real – ex-ante e ex-post",
    "Ex-ante: (1 + Selic meta) ÷ (1 + Focus IPCA 12 meses à frente) − 1. Ex-post (pontilhado): CDI acumulado em 12 meses ÷ IPCA acumulado em 12 meses. Pontos: taxa real de 1 ano da ETTJ (desde 26/11/2026).",
  );
  explica(
    s5,
    "o ex-ante mostra quanto a Selic de hoje paga acima da inflação que o mercado espera: acima da linha cinza (juro neutro, que nem acelera nem freia a economia) a política monetária está restritiva. O ex-post (pontilhado) é o que o CDI de fato rendeu acima do IPCA nos últimos 12 meses.",
    "juro real alto freia o crédito e o consumo e remunera bem quem está em renda fixa; quando ele cai, a economia respira e o investidor precisa de mais risco (prazo, crédito, bolsa) para ganhar o mesmo.",
  );
  blocoSeries(
    s5,
    EM.real,
    [
      [
        "real",
        "Juro real",
        () => [
          {nome: "Ex-ante (Selic ÷ Focus 12 meses)", cor: COR[0], rows: MACRO.juroReal.map((r) => ({data: r.data, v: r.real}))},
          {nome: "Ex-post (CDI 12 meses ÷ IPCA 12 meses)", cor: COR[2], pontilhada: true, largura: 2.5, rows: serieSG("juro_real_expost")},
          {
            nome: "Taxa real 1 ano (ETTJ)",
            cor: COR[1],
            pontos: true,
            soPontos: true,
            rows: MACRO.infl12.map((r) => ({data: r.data, v: r.real})),
          },
          ...((MC.referencias || {}).juro_neutro_real != null
            ? [
                {
                  nome: `Juro neutro do Banco Central (hoje ${f1(MC.referencias.juro_neutro_real)}%)`,
                  cor: CINZA,
                  tracejada: true,
                  largura: 1.2,
                  referencia: true,
                  rows: MACRO.juroReal.map((r) => ({data: r.data, v: neutroBC(r.data)})),
                },
              ]
            : []),
        ],
      ],
    ],
    d,
    {preset: "10 anos", fy: f1, fTip: (v) => f2(v) + "%", zero: true, H: 280, aria: "Juro real ex-ante e ex-post"},
  );

  {
    const jr2 = MACRO.juroReal.filter((r) => r.data <= d).pop(),
      rn = neutroBC(d);
    if (jr2 && rn != null)
      leitura(
        s5,
        `Juro real ex-ante de ${f2(jr2.real)}%, ${jr2.real > rn + 1 ? `${f1(jr2.real - rn)} p.p. acima do juro neutro: política monetária bem restritiva` : jr2.real > rn ? "um pouco acima do juro neutro: política restritiva" : "abaixo do juro neutro: política estimulativa"}.`,
      );
  }
}

// Regra de Taylor.
function brasilTaylor({d, EM}) {
  // ---------------- 5b. Regra de Taylor
  const TY = tabObj(MC.taylor),
    PT = (MC.taylor || {}).parametros || {};
  if (!TY.length) return;
  const s5b = secao(
    "Regra de Taylor",
    `Selic \"recomendada\" = (1 + juro neutro real) × (1 + inflação esperada) − 1 + ${f1(PT.peso_inflacao || 0.5)} × (inflação esperada − meta) + ${f1(PT.peso_hiato || 0.5)} × hiato do produto. Juro neutro = o que o Banco Central usava nos modelos em cada época (hoje ${f1(PT.juro_neutro_real || 5)}%; 3,0% antes de dez/21, valor que tende a ser baixo para os anos mais antigos). Inflação esperada = Focus para 12 meses. Hiato = desvio do IBC-Br em relação à tendência (filtro HP). Como adicional, a mesma regra com o hiato estimado pelo Banco Central no Relatório de Política Monetária (vale o do último relatório, trimestral, desde jun/25).`,
  );
  explica(
    s5b,
    'a regra de Taylor é uma conta simples de quanto a Selic "deveria" estar, dados a inflação esperada e o ritmo da economia. Selic acima da linha da regra = Banco Central mais duro do que a regra pede; abaixo = mais leve. Em "Hiato", acima de zero a economia roda acima do potencial (pressiona a inflação).',
    "ajuda a julgar se há espaço para cortes de juros (bom para prefixados e NTN-B longas) ou risco de alta. É uma referência, não uma previsão: o hiato do filtro HP é revisado quando saem novos dados, e o juro neutro é incerto.",
  );
  const tU = TY.filter((r) => r.data <= d && r.taylor != null).pop();
  if (tU) {
    const gap = tU.selic - tU.taylor;
    leitura(
      s5b,
      `Em ${mesAno(tU.data)}, a regra indica Selic de ${f2(tU.taylor)}% (${f2(tU.taylor_sem_hiato)}% sem o hiato), contra ${f2(tU.selic)}% praticados: o Banco Central está ${Math.abs(gap) < 0.5 ? "alinhado com a regra" : gap > 0 ? `${f1(gap)} p.p. acima da regra (mais duro), o que abre espaço para cortes se as expectativas cederem` : `${f1(-gap)} p.p. abaixo da regra (mais leve)`}.` +
        (tU.taylor_bc != null
          ? ` Com o hiato do Banco Central (${L.format("+.1f")(tU.hiato_bc)}% no último Relatório de Política Monetária, contra ${L.format("+.1f")(tU.hiato)}% no filtro HP), a regra dá ${f2(tU.taylor_bc)}%.`
          : ""),
    );
  }
  blocoSeries(
    s5b,
    EM.taylor || (EM.taylor = {}),
    [
      [
        "regra",
        "Selic × regra",
        () => [
          {nome: "Selic meta", cor: COR[0], rows: TY.map((r) => ({data: r.data, v: r.selic}))},
          {nome: "Regra de Taylor", cor: COR[1], rows: TY.map((r) => ({data: r.data, v: r.taylor}))},
          {nome: "Regra de Taylor sem hiato", cor: COR[2], tracejada: true, rows: TY.map((r) => ({data: r.data, v: r.taylor_sem_hiato}))},
          ...(TY.some((r) => r.taylor_bc != null)
            ? [
                {
                  nome: "Regra de Taylor com o hiato do BC (RPM)",
                  cor: COR[3],
                  rows: TY.filter((r) => r.taylor_bc != null).map((r) => ({data: r.data, v: r.taylor_bc})),
                },
              ]
            : []),
        ],
      ],
      [
        "hiato",
        "Hiato do produto",
        () => [
          {nome: "Hiato do IBC-Br (% da tendência, filtro HP)", cor: COR[0], rows: TY.map((r) => ({data: r.data, v: r.hiato}))},
          ...(TY.some((r) => r.hiato_bc != null)
            ? [
                {
                  nome: "Hiato estimado pelo BC (RPM)",
                  cor: COR[3],
                  pontos: true,
                  rows: TY.filter((r) => r.hiato_bc != null).map((r) => ({data: r.data, v: r.hiato_bc})),
                },
              ]
            : []),
        ],
      ],
    ],
    d,
    {preset: "10 anos", mensal: true, fy: f1, fTip: (v) => f2(v) + "%", zero: true, H: 300, aria: "Regra de Taylor"},
  );
}

// Condições financeiras no Brasil.
function brasilCondicoes({d, EM}) {
  // ---------------- 5c. Condições financeiras no Brasil (scripts/contas/macro_painel.py: condicoes_financeiras)
  const CF = tabObj(MC.condicoes_br),
    CFc = (MC.condicoes_br || {}).componentes || [];
  if (!CF.length) return;
  const s5c = secao(
    "Condições financeiras no Brasil",
    "Índice semanal próprio: média de 6 componentes padronizados (desvio em relação à média da amostra, em desvios-padrão), com sinal tal que acima de zero = condições mais apertadas que a média. Domésticos: DI de 1 ano, juro real de 10 anos (NTN-B), dólar e Ibovespa em 12 meses (dólar subindo e bolsa caindo apertam). Externos: Treasury de 10 anos e Brent em 12 meses. Doméstico + externo = índice. Amostra desde " +
      mesAno(((MC.condicoes_br || {}).amostra || [CF[0].data])[0]) +
      ".",
  );
  explica(
    s5c,
    "resume num número se o dinheiro está caro ou barato para empresas e famílias: juros altos, dólar subindo e bolsa caindo apertam; o contrário afrouxa. Separar o doméstico do externo mostra se o aperto vem daqui (Selic, risco fiscal) ou de fora (juros americanos, petróleo).",
    "condições apertadas por muito tempo esfriam a economia e a inflação, o que costuma anteceder cortes de juros (bom para prefixados e NTN-B longas). Aperto vindo de fora tende a ser menos controlável pelo Banco Central.",
  );
  const cU = CF.filter((r) => r.data <= d).pop();
  if (cU) {
    const ano = CF.filter((r) => r.data <= d && r.data <= String(+cU.data.slice(0, 4) - 1) + cU.data.slice(4)).pop();
    const maior = CFc.map(([k, n]) => [n, cU[k]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    const nivel = (v) =>
      Math.abs(v) < 0.25
        ? "perto da média"
        : v > 0
          ? v > 0.6
            ? "bem mais apertadas que a média"
            : "mais apertadas que a média"
          : v < -0.6
            ? "bem mais folgadas que a média"
            : "mais folgadas que a média";
    leitura(
      s5c,
      `Na semana de ${fdc(cU.data)}, o índice está em ${f2(cU.indice)} (${nivel(cU.indice)}): doméstico ${f2(cU.domestico)} e externo ${f2(cU.externo)}.${ano ? ` Um ano antes estava em ${f2(ano.indice)}.` : ""} Quem mais pesa agora: ${maior[0]} (${f2(maior[1])}).`,
    );
  }
  blocoSeries(
    s5c,
    EM.condbr || (EM.condbr = {}),
    [
      [
        "indice",
        "Índice, doméstico e externo",
        () => [
          {nome: "Índice", cor: COR[0], largura: 2.5, rows: CF.map((r) => ({data: r.data, v: r.indice}))},
          {nome: "Doméstico", cor: COR[1], rows: CF.map((r) => ({data: r.data, v: r.domestico}))},
          {nome: "Externo", cor: COR[2], rows: CF.map((r) => ({data: r.data, v: r.externo}))},
        ],
      ],
      [
        "comp",
        "Contribuição de cada componente",
        () =>
          CFc.map(([k, n], i) => ({
            nome: n,
            cor: COR[i % COR.length],
            tracejada: i >= 4,
            rows: CF.map((r) => ({data: r.data, v: r[k]})),
          })),
      ],
    ],
    d,
    {preset: "5 anos", fy: f1, fTip: f2, zero: true, H: 300, aria: "Condições financeiras no Brasil"},
  );
}

// Leilões de NTN-B do Tesouro.
function leiloesNtnb({d, ano, EM}) {
  // ---------------- 9. Leilões de NTN-B
  const s9 = secao(
    "Leilões de NTN-B do Tesouro",
    "Leilões de venda. Vendido e financeiro somam as duas voltas; % da oferta é só a primeira, e a segunda, em que apenas os dealers compram à taxa média da primeira, tem coluna à parte. Taxas em % a.a. Corte − ANBIMA = taxa de corte − taxa indicativa da ANBIMA no dia do leilão; negativo = Tesouro vendeu mais caro que o mercado secundário.",
  );
  explica(
    s9,
    "cada linha é uma NTN-B vendida pelo Tesouro em leilão. Taxa de corte acima da taxa da ANBIMA no dia = o Tesouro precisou pagar mais para vender (demanda fraca); abaixo = demanda forte.",
    "os leilões mostram o apetite do mercado por NTN-B e a oferta de novos títulos, que influencia as taxas de mercado e a marcação das carteiras.",
  );
  const lei = MACRO.leiloes.filter((r) => r.data <= d);
  if (lei.length) {
    const ultData = lei[lei.length - 1].data;
    const somaFin = (f) => d3.sum(lei.filter(f), (r) => r.financeiro) / 1e9;
    s9.appendChild(
      el(
        "div",
        {class: "mini"},
        [
          ["Último leilão", fd(ultData), `${lei.filter((r) => r.data === ultData).length} vencimento(s)`],
          [`Vendido em ${mesAno(d)}`, "R$ " + f1(somaFin((r) => r.data.slice(0, 7) === d.slice(0, 7))) + " bi", "financeiro de NTN-B"],
          [`Vendido em ${ano}`, "R$ " + f1(somaFin((r) => r.data.slice(0, 4) === d.slice(0, 4))) + " bi", "financeiro de NTN-B"],
        ].map(([a, b, c]) =>
          el("div", {}, el("span", {class: "rot", text: a}), el("strong", {text: b}), el("span", {class: "var", text: c})),
        ),
      ),
    );
    if (!EM.leiloes.n) EM.leiloes.n = "20";
    const box = el("div");
    const desenhaLei = () => {
      box.replaceChildren();
      tabela(
        box,
        [
          "Data",
          "Vencimento",
          "Oferta",
          "Vendido",
          "% da oferta",
          "2ª volta",
          "Taxa média",
          "Taxa de corte",
          "ANBIMA no dia",
          "Corte − ANBIMA (bps)",
          "Financeiro (R$ mi)",
        ],
        lei
          .slice(-+EM.leiloes.n)
          .reverse()
          .map((r) => [
            fd(r.data),
            rotNTNB(r.vencimento).replace("NTN-B ", ""),
            fInt(r.oferta),
            fInt(r.vendido),
            r.pct1 != null ? L.format(".0f")(r.pct1) + "%" : "–",
            r.pct2 != null ? L.format(".0f")(r.pct2) + "%" : "–",
            r.taxa_media != null ? f4(r.taxa_media) : "–",
            r.taxa_corte != null ? f4(r.taxa_corte) : "–",
            r.anbima != null ? f4(r.anbima) : "–",
            fmtBps(r.dif_bps),
            fInt(Math.round(r.financeiro / 1e6)),
          ]),
      );
    };
    s9.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Mostrar:"}),
        grupoOpcoes(
          [
            ["20", "Últimos 20"],
            ["50", "Últimos 50"],
            ["150", "Últimos 150"],
          ],
          EM.leiloes.n,
          (v) => {
            EM.leiloes.n = v;
            desenhaLei();
          },
        ),
      ),
    );
    s9.appendChild(box);
    desenhaLei();
  } else s9.appendChild(el("div", {class: "vazio", text: "Sem leilões de NTN-B até esta data."}));
}
