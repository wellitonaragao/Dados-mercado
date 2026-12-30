function visaoMacro(d, parte = null) {
  PARTE = parte;
  const ano = +d.slice(0, 4);
  const EM = ESTADO.macro;
  const selic = serieSG("432").filter((o) => o.data <= d);
  const ipca12 = serieSG("13522").filter((o) => o.data <= d),
    ipcaM = serieSG("433").filter((o) => o.data <= d);
  const ptax = serieSG("1").filter((o) => o.data <= d);
  const focusAte = (ind, a, dd = d) => ateData((FOCUS_G.get(ind) || new Map()).get(a) || [], dd);
  const dDI = ateData(MACRO.selicAnos, d),
    dataDI = dDI ? dDI.data : null;
  const selAnos = MACRO.selicAnos.filter((r) => r.data === dataDI);
  const jr = ateData(MACRO.juroReal, d);
  const ult = (a) => (a.length ? a[a.length - 1] : null);

  // ---------------- cartões
  const cs = [];
  const sU = ult(selic);
  if (sU) {
    const mud = selic.filter((o, i) => i === 0 || o.v !== selic[i - 1].v);
    const desde = ult(mud.filter((o) => o.v === sU.v && o.data <= sU.data));
    cs.push({rot: "Selic meta", val: f2(sU.v) + "%", var: desde ? `desde ${fd(desde.data)}` : "", serie: mud.slice(-16).map((o) => o.v)});
  }
  const i12 = ult(ipca12),
    im = ult(ipcaM);
  if (i12)
    cs.push({
      rot: `IPCA 12 meses – ${mesAno(i12.data)}`,
      val: f2(i12.v) + "%",
      var: im ? `no mês: ${fPct(im.v)}%` : "",
      serie: ipca12.slice(-24).map((o) => o.v),
    });
  const fI0 = focusAte("IPCA", ano),
    fI1 = focusAte("IPCA", ano + 1);
  if (fI0)
    cs.push({
      rot: `Focus IPCA ${ano}`,
      val: f2(fI0.mediana) + "%",
      var: fI1 ? `${ano + 1}: ${f2(fI1.mediana)}%` : "",
      serie: ((FOCUS_G.get("IPCA") || new Map()).get(ano) || [])
        .filter((r) => r.data <= d)
        .slice(-20)
        .map((r) => r.mediana),
    });
  const fS1 = focusAte("Selic", ano + 1),
    di1 = selAnos.find((r) => r.ano === ano + 1);
  if (fS1)
    cs.push({
      rot: `Selic fim de ${ano + 1} – Focus`,
      val: f2(fS1.mediana) + "%",
      var: di1 ? `curva DI: ${f2(di1.di)}%` : "",
      serie: ((FOCUS_G.get("Selic") || new Map()).get(ano + 1) || [])
        .filter((r) => r.data <= d)
        .slice(-20)
        .map((r) => r.mediana),
    });
  if (jr)
    cs.push({
      rot: "Juro real ex-ante",
      val: f2(jr.real) + "%",
      var: "Selic ÷ Focus IPCA 12 meses",
      serie: MACRO.juroReal
        .filter((r) => r.data <= d)
        .slice(-52)
        .map((r) => r.real),
    });
  const pU = ult(ptax);
  if (pU) {
    const p12 = ateData(ptax, menosDias(pU.data, 365));
    cs.push({
      rot: "Dólar PTAX (R$)",
      val: f4(pU.v),
      var: p12 ? `12 meses: ${fPct((pU.v / p12.v - 1) * 100)}%` : "",
      serie: ptax.slice(-60).map((o) => o.v),
    });
  }
  const pib = ateData(MACRO.pib, d);
  if (pib)
    cs.push({
      rot: "PIB – 4 trimestres",
      val: fPct(pib.pib_4tri) + "%",
      var: pib.rotulo,
      serie: MACRO.pib
        .filter((r) => r.data <= d)
        .slice(-12)
        .map((r) => r.pib_4tri),
    });
  if (!PARTE || PARTE === "brasil") cartoes(cs);

  // ---------------- Agenda
  {
    const CAL = tabObj(MC.calendario)
      .filter((r) => r.data >= d)
      .slice(0, 12);
    if (CAL.length) {
      const sA = secao(
        "Agenda – próximas divulgações",
        "Reuniões do Copom e do Fed e divulgações do IBGE e, abaixo, a semana do Brasil (Focus, atas, IGPs, atividade). Fontes: Banco Central, Federal Reserve, calendário do IBGE e Nasdaq.",
      );
      explica(
        sA,
        "os eventos que mais mexem com juros e câmbio nas próximas semanas. As datas do Copom marcadas como estimadas seguem o calendário do ano anterior até o Banco Central publicar o novo.",
      );
      tabela(
        sA,
        ["Data", "Evento", "País"],
        CAL.map((r) => [fd(r.data), r.evento, r.pais]),
      );
      if ((CALE.semana || []).length) {
        sA.appendChild(el("h3", {class: "resumo-tit", text: "Brasil na semana: divulgações e consenso do mercado"}));
        sA.appendChild(el("p", {class: "sub", text: `Últimos 3 dias úteis e próximos 7 dias. ${FUSO_NOTA} Fonte: ${CALE.fonte}.`}));
        tabelaCalendario(sA, CALE.semana);
      }
    }
  }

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

  // "Decisões do Copom" saiu em 15/12/2026: repetia a tabela "Calendário e histórico de decisões do Copom" da aba Política monetária

  // Probabilidades do Copom (opções da B3): saíram desta página e ficam no Resumo (pedido de 15/12/2026), ver copomOpcoes()

  // ---------------- Curva de juros: inclinação e taxas a termo
  {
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

  // ---------------- Surpresas de inflação
  {
    const SU = tabObj(MC.surpresas);
    if (SU.length) {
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
  }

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
  const mesesCal = serieSG("433")
    .filter((o) => o.data <= d)
    .slice(-12)
    .map((o) => o.data);
  if (mesesCal.length) {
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

  // ---------------- 5b. Regra de Taylor
  const TY = tabObj(MC.taylor),
    PT = (MC.taylor || {}).parametros || {};
  if (TY.length) {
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

  // ---------------- 5c. Condições financeiras no Brasil (scripts/contas/macro_painel.py: condicoes_financeiras)
  const CF = tabObj(MC.condicoes_br),
    CFc = (MC.condicoes_br || {}).componentes || [];
  if (CF.length) {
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
  pibBrasil(d);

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
  cambioReal(d);

  // ---------------- 8b. Cenário externo
  const EXT = MC.externo || {};
  const serieEX = (cod, f = (v) => v) => {
    const x = EXT[cod];
    return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i] == null ? null : f(x.v[i])})) : [];
  };
  const degrausEX = (cod) => {
    const r = serieEX(cod),
      out = [];
    r.forEach((o, i) => {
      out.push(o);
      if (i + 1 < r.length) out.push({data: menosDias(r[i + 1].data, 1), v: o.v});
    });
    return out;
  };
  const s8b = secao(
    "Cenário externo",
    "Juros americanos, Fed Funds, dólar global, VIX e petróleo Brent. Fonte: FRED (Fed de St. Louis), com dados do Tesouro americano, do Fed, da Cboe e da EIA. O Brent é publicado com cerca de uma semana de atraso.",
  );
  explica(
    s8b,
    'o Treasury de 10 anos é o juro de referência do mundo; o Fed Funds é a "Selic" dos EUA (as linhas cinza tracejadas são os limites da meta do Fed). O dólar global é um índice do dólar contra as principais moedas (substitui o DXY, que não tem fonte pública gratuita). O VIX mede o medo no mercado americano: acima de 30 é estresse. O Brent é a referência do petróleo. O diferencial real compara a NTN-B de cerca de 10 anos com o título americano indexado à inflação (TIPS) do mesmo prazo: é o prêmio que o investidor ganha para ficar no Brasil.',
    "juros americanos subindo, dólar forte e VIX alto costumam tirar dinheiro de emergentes como o Brasil, o que pressiona o câmbio e as NTN-B longas. O petróleo mexe na inflação via combustíveis.",
  );
  blocoSeries(
    s8b,
    EM.externo || (EM.externo = {}),
    [
      [
        "juros",
        "Juros dos EUA",
        () => [
          {nome: "Treasury 10 anos", cor: COR[0], rows: serieEX("DGS10")},
          {nome: "Treasury 2 anos", cor: COR[2], rows: serieEX("DGS2")},
          {nome: "Treasury 10 anos real (TIPS)", cor: COR[1], rows: serieEX("DFII10")},
          {nome: "Fed Funds efetiva", cor: COR[5], rows: serieEX("DFF")},
          {
            nome: "Meta do Fed – limite superior",
            cor: CINZA,
            tracejada: true,
            largura: 1.2,
            referencia: true,
            rows: [...degrausEX("DFEDTAR"), ...degrausEX("DFEDTARU")],
          },
          {nome: "Meta do Fed – limite inferior", cor: CINZA, tracejada: true, largura: 1.2, referencia: true, rows: degrausEX("DFEDTARL")},
        ],
      ],
      [
        "diferencial",
        "Diferencial Brasil – EUA",
        () => [
          {
            nome: "Selic meta − Fed Funds efetiva (p.p.)",
            cor: COR[0],
            rows: (() => {
              const sel = serieSG("432");
              return serieEX("DFF").map((o) => {
                const x = ateData(sel, o.data);
                return {data: o.data, v: x ? x.v - o.v : null};
              });
            })(),
          },
        ],
      ],
      [
        "difreal",
        "Diferencial real Brasil – EUA",
        () => {
          const dr = tabObj(MC.diferencial_real);
          return [
            {nome: "NTN-B ~10 anos − TIPS 10 anos (p.p.)", cor: COR[0], rows: dr.map((r) => ({data: r.data, v: r.dif}))},
            {nome: "NTN-B ~10 anos (taxa ANBIMA)", cor: COR[2], rows: dr.map((r) => ({data: r.data, v: r.tx_indicativa}))},
            {nome: "TIPS 10 anos", cor: COR[1], rows: dr.map((r) => ({data: r.data, v: r.tips}))},
          ];
        },
      ],
      ["dolar", "Dólar global", () => [{nome: "Dólar global – índice amplo do Fed", cor: COR[0], rows: serieEX("DTWEXBGS")}]],
      [
        "vix",
        "VIX",
        () => [
          {nome: "VIX", cor: COR[0], rows: serieEX("VIXCLS")},
          {
            nome: "Nível de estresse (30)",
            cor: CINZA,
            tracejada: true,
            referencia: true,
            rows: serieEX("VIXCLS").map((o) => ({data: o.data, v: 30})),
          },
        ],
      ],
      ["brent", "Brent", () => [{nome: "Brent (US$/barril)", cor: COR[0], rows: serieEX("DCOILBRENTEU")}]],
    ],
    d,
    {preset: "5 anos", fy: (v) => f2(v), fTip: (v) => f2(v), H: 300, zero: false, aria: "Cenário externo"},
  );

  // ---------------- Cenário global: bolsas e benchmarks, juros e inflação no mundo, projeções do FMI
  {
    const GL = MC.global || {},
      AT = GL.ativos || {},
      JB = GL.juros_bc || {},
      EU = GL.euro || {},
      EXG = MC.externo || {};
    const sA = (t, k) => {
      const x = AT[t];
      return x ? x.d.map((dd, i) => ({data: dd, v: x[k][i]})).filter((o) => o.v != null) : [];
    };
    const sCDI = () => {
      const x = GL.cdi;
      return x && x.d ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
    };
    const ateD = (r, x) => r.filter((o) => o.data <= x).pop();
    const fimMesAnt = menosDias(d.slice(0, 8) + "01", 1),
      fimAnoAnt = `${ano - 1}-12-31`,
      ha12 = menosDias(d, 365);
    const retorno = (r, de) => {
      const u = ateD(r, d),
        b = ateD(r, de);
      return u && b && b.data < u.data ? (u.v / b.v - 1) * 100 : null;
    };
    const fR = (v) => (v == null ? "–" : fPct(v) + "%");
    const nomeMoeda = {USD: "US$", EUR: "euro", GBP: "libra", JPY: "iene", HKD: "dólar HK", CNY: "yuan", BRL: "R$"};
    const ordem = Object.keys(AT);
    if (ordem.length) {
      const sG = secao(
        "Bolsas e benchmarks globais – em moeda original e em reais",
        "Índices de ações e ETFs que replicam os índices MSCI e Bloomberg Global Aggregate. Fonte: Yahoo Finance (fonte não oficial); câmbio para reais pela PTAX do Banco Central e, para euro, libra, iene, dólar de Hong Kong e yuan, cruzado pelo dólar (Yahoo). ETFs com dividendos reinvestidos (retorno total); S&P 500, Nasdaq, Euro Stoxx, FTSE, Nikkei, Hang Seng e Xangai sem dividendos; DAX e Ibovespa já são de retorno total. Os índices MSCI oficiais não são abertos: os ETFs carregam taxa de administração (0,03% a 0,7% ao ano).",
      );
      explica(
        sG,
        'cada linha mostra o retorno na moeda do próprio ativo e o mesmo retorno convertido para reais. A diferença entre as duas colunas é o efeito do câmbio: com o dólar subindo contra o real, o investimento no exterior rende mais em reais. Global Aggregate com hedge (BNDW) tira o efeito das outras moedas contra o dólar, mas continua exposto ao dólar contra o real; convertido pela PTAX, sobe e desce com o câmbio. A linha "com hedge para R$" troca também o dólar por reais: soma ao retorno em dólar a diferença entre o CDI e o juro americano (SOFR), que é o carrego de quem faz o hedge no Brasil. O sem hedge (AGGG) fica exposto a todas as moedas. Nos gráficos, o retorno é acumulado desde o início do período escolhido.',
        "é uma régua comum para investimentos no exterior. Para quem investe do Brasil, o que conta é o retorno em reais, comparado com o CDI e com a inflação: metade da história é o câmbio.",
      );
      sG.appendChild(
        el(
          "p",
          {class: "nota"},
          "Para ver um índice por vez, com o valor de cada dia, abra os ",
          el("a", {href: "bolsa.html#graficos", text: "gráficos de mercado"}),
          ".",
        ),
      );
      {
        const acwi = sA("ACWI", "usd"),
          acwiR = sA("ACWI", "brl"),
          bw = sA("BNDW", "usd"),
          bwR = sA("BNDW", "brl"),
          pt = serieSG("1"),
          cdi = sCDI();
        const a1 = retorno(acwi, fimAnoAnt),
          a2 = retorno(acwiR, fimAnoAnt),
          b1 = retorno(bw, fimAnoAnt),
          b2 = retorno(bwR, fimAnoAnt),
          da = ateD(acwi, d) ? ateD(acwi, d).data : d,
          c = retorno(
            pt.filter((o) => o.data <= da),
            fimAnoAnt,
          ),
          k = retorno(
            cdi.filter((o) => o.data <= da),
            fimAnoAnt,
          );
        if (a1 != null && a2 != null && c != null)
          leitura(
            sG,
            `No ano até ${fd(ateD(acwi, d).data)}: MSCI ACWI (ETF) ${fR(a1)} em dólar e ${fR(a2)} em reais${b1 != null ? `; Global Aggregate com hedge (BNDW) ${fR(b1)} em dólar e ${fR(b2)} em reais` : ""}. O dólar ${c >= 0 ? "subiu" : "caiu"} ${f2(Math.abs(c))}% contra o real (PTAX)${k != null ? ` e o CDI rendeu ${f2(k)}%` : ""}${k != null ? ` — ações globais em reais ${a2 > k ? "à frente" : "atrás"} do CDI` : ""}.`,
          );
      }
      const grupos = ["Bolsas", "MSCI", "Renda fixa", "Outros"];
      const lin = [];
      grupos.forEach((g) =>
        ordem
          .filter((t) => AT[t].g === g)
          .forEach((t) => {
            const x = AT[t],
              loc = sA(t, "loc"),
              br = sA(t, "brl"),
              u = ateD(loc, d);
            if (!u) return;
            lin.push([
              g === "MSCI" ? "Ações – MSCI" : g === "Bolsas" ? "Ações – índices" : g,
              x.n,
              nomeMoeda[x.m] || x.m,
              fd(u.data),
              fR(retorno(loc, fimMesAnt)),
              fR(retorno(loc, fimAnoAnt)),
              fR(retorno(loc, ha12)),
              fR(retorno(br, fimMesAnt)),
              fR(retorno(br, fimAnoAnt)),
              fR(retorno(br, ha12)),
            ]);
          }),
      );
      {
        const cdi = sCDI();
        if (cdi.length)
          lin.push([
            "Referência",
            "CDI",
            "R$",
            fd(ateD(cdi, d).data),
            "",
            "",
            "",
            fR(retorno(cdi, fimMesAnt)),
            fR(retorno(cdi, fimAnoAnt)),
            fR(retorno(cdi, ha12)),
          ]);
      }
      tabela(
        sG,
        ["Grupo", "Ativo", "Moeda", "Último dado", "No mês", "No ano", "12 meses", "No mês em R$", "No ano em R$", "12 meses em R$"],
        lin,
      );
      const ac = (t, k, nome, extra = {}) => ({nome, acum: true, rows: sA(t, k), ...extra});
      const cdiL = () => ({nome: "CDI", acum: true, cor: CINZA, tracejada: true, rows: sCDI()});
      blocoSeries(
        sG,
        EM.globalMerc || (EM.globalMerc = {}),
        [
          [
            "msci",
            "MSCI em US$ e em R$",
            () => [
              ac("ACWI", "usd", "MSCI ACWI em US$", {cor: COR[0]}),
              ac("ACWI", "brl", "MSCI ACWI em R$", {cor: COR[0], pontilhada: true}),
              ac("EEM", "usd", "MSCI Emergentes em US$", {cor: COR[1]}),
              ac("EEM", "brl", "MSCI Emergentes em R$", {cor: COR[1], pontilhada: true}),
              cdiL(),
            ],
          ],
          [
            "rf",
            "Renda fixa global em US$ e em R$",
            () => [
              ac("BNDW", "usd", "Global Aggregate com hedge para US$", {cor: COR[0]}),
              ac("BNDW", "brl", "Global Aggregate com hedge para US$, convertido em R$", {cor: COR[0], pontilhada: true}),
              ac("BNDW", "brlh", "Global Aggregate com hedge para R$ (+ CDI − SOFR)", {cor: COR[3], largura: 2.5}),
              ac("AGGG.L", "usd", "Global Aggregate sem hedge em US$", {cor: COR[1]}),
              ac("AGGG.L", "brl", "Global Aggregate sem hedge em R$", {cor: COR[1], pontilhada: true}),
              cdiL(),
            ],
          ],
          [
            "bolsas",
            "Bolsas – moeda original",
            () => ["^GSPC", "^STOXX50E", "^FTSE", "^N225", "^HSI", "^BVSP"].map((t) => ac(t, "loc", AT[t] ? AT[t].n : t)),
          ],
          [
            "bolsasR",
            "Bolsas – em R$",
            () => [...["^GSPC", "^STOXX50E", "^FTSE", "^N225", "^HSI", "^BVSP"].map((t) => ac(t, "brl", AT[t] ? AT[t].n : t)), cdiL()],
          ],
        ],
        d,
        {
          preset: "12 meses",
          fy: (v) => L.format("+.0f")(v) + "%",
          fTip: (v) => fPct(v) + "%",
          zero: true,
          H: 320,
          aria: "Bolsas e benchmarks globais",
        },
      );
    }

    // Juros e inflação no mundo
    const jb = (p) => {
      const x = JB[p];
      return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
    };
    const eu = (k) => {
      const x = EU[k];
      return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
    };
    const ex = (c) => {
      const x = EXG[c];
      return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
    };
    const degraus = (r) => {
      const out = [];
      r.forEach((o, i) => {
        out.push(o);
        out.push({data: i + 1 < r.length ? menosDias(r[i + 1].data, 1) : d, v: o.v});
      });
      return out;
    };
    const J10 = [
      ["IRLTLT01USM156N", "EUA"],
      ["IRLTLT01DEM156N", "Alemanha"],
      ["IRLTLT01FRM156N", "França"],
      ["IRLTLT01ITM156N", "Itália"],
      ["IRLTLT01ESM156N", "Espanha"],
      ["IRLTLT01GBM156N", "Reino Unido"],
      ["IRLTLT01JPM156N", "Japão"],
    ].filter(([c]) => EXG[c]);
    if (Object.keys(JB).length) {
      const sJ = secao(
        "Juros e inflação no mundo",
        "Juros básicos dos bancos centrais (BIS – Banco de Compensações Internacionais, mensal, último dia do mês). Zona do Euro: taxa de depósito e juros de 2 e 10 anos da curva AAA (BCE); inflação HICP (Eurostat). Curva de juros dos EUA (Tesouro americano via FRED)." +
          (J10.length ? " Juros de 10 anos por país: títulos do governo, média do mês (OCDE, via FRED)." : ""),
      );
      explica(
        sJ,
        'a taxa de depósito é a "Selic" do Banco Central Europeu. A curva AAA da Zona do Euro é feita só com títulos dos países de melhor nota (Alemanha, Holanda e outros). A curva dos EUA mostra juros de 3 meses a 30 anos: quando os prazos curtos ficam acima dos longos (curva invertida), o mercado espera corte de juros.',
        "o ciclo de juros lá fora define o diferencial que atrai ou afasta capital do Brasil, e o retorno esperado da renda fixa global. Bancos centrais cortando juros juntos costumam favorecer emergentes.",
      );
      {
        const fu = ateD(ex("DFEDTARU"), d),
          fl = ateD(ex("DFEDTARL"), d),
          df = ateD(eu("dfr"), d),
          hi = ateD(eu("hicp"), d),
          jp = ateD(jb("JP"), d),
          gb = ateD(jb("GB"), d);
        const partes = [];
        if (fu && fl) partes.push(`Fed entre ${f2(fl.v)}% e ${f2(fu.v)}%`);
        // taxa já decidida que ainda vai valer (o BCE publica com a data de vigência); os demais vêm do BIS, com o mês do dado
        const prox = eu("dfr").find((o) => o.data > d),
          noMes = (o) => (o.data.slice(0, 7) < d.slice(0, 7) ? ` em ${mesAno(o.data)}` : "");
        if (df)
          partes.push(
            `BCE em ${f2(df.v)}% no depósito${prox && prox.v !== df.v ? ` (${f2(prox.v)}% a partir de ${fd(prox.data).slice(0, 5)})` : ""}`,
          );
        if (gb) partes.push(`Banco da Inglaterra com ${f2(gb.v)}%${noMes(gb)}`);
        if (jp) partes.push(`Banco do Japão com ${f2(jp.v)}%${noMes(jp)}`);
        const atrasado = [gb, jp].some((o) => o && noMes(o))
          ? " Fora dos EUA e da Zona do Euro, a fonte (BIS) é mensal: decisões tomadas depois do mês indicado ainda não aparecem."
          : "";
        const u10 = J10.map(([c, n]) => [n, ateD(ex(c), d)]).filter((x) => x[1]);
        const t10 = u10.length
          ? ` Juros de 10 anos em ${mesAno(d3.max(u10, (x) => x[1].data))} (média do mês): ${u10.map(([n, o]) => `${n} ${f2(o.v)}%`).join(", ")}.`
          : "";
        if (partes.length)
          leitura(
            sJ,
            partes.join(", ") +
              "." +
              atrasado +
              (hi ? ` Inflação da Zona do Euro em ${f1(hi.v)}% em 12 meses (${mesAno(hi.data)}), contra meta de 2%.` : "") +
              t10,
          );
      }
      {
        const lin = Object.keys(JB)
          .map((p) => {
            const r = jb(p),
              u = ateD(r, d);
            if (!u) return null;
            const a = ateD(r, menosDias(u.data, 360));
            return [JB[p].n, mesAno(u.data), f2(u.v) + "%", a ? f2(a.v) + "%" : "–", a ? L.format("+.2f")(u.v - a.v) : "–", u.v];
          })
          .filter(Boolean)
          .sort((x, y) => y[5] - x[5]);
        tabela(
          sJ,
          ["País", "Mês", "Juro básico", "Há 12 meses", "Variação (p.p.)"],
          lin.map((r) => r.slice(0, 5)),
        );
      }
      const lp = (ps) => ps.filter((p) => JB[p]).map((p) => ({nome: JB[p].n, rows: jb(p)}));
      blocoSeries(
        sJ,
        EM.globalJuros || (EM.globalJuros = {}),
        [
          ["desenv", "Juros – desenvolvidos", () => lp(["US", "XM", "GB", "JP", "CA", "CH"])],
          ["emerg", "Juros – emergentes", () => lp(["BR", "MX", "CL", "CO", "ZA", "CN", "IN"])],
          [
            "euroj",
            "Zona do Euro: juros",
            () => [
              {nome: "BCE – taxa de depósito", cor: COR[0], rows: degraus(eu("dfr"))},
              {nome: "2 anos (curva AAA)", cor: COR[2], rows: eu("aaa_2a")},
              {nome: "10 anos (curva AAA)", cor: COR[1], rows: eu("aaa_10a")},
              {nome: "Treasury 10 anos (EUA)", cor: CINZA, tracejada: true, rows: ex("DGS10")},
            ],
          ],
          [
            "euroi",
            "Zona do Euro: inflação",
            () => [
              {nome: "HICP – 12 meses", cor: COR[0], rows: eu("hicp")},
              {nome: "Núcleo (sem energia, alimentos, álcool e fumo)", cor: COR[1], rows: eu("hicp_nucleo")},
              {
                nome: "Meta do BCE (2%)",
                cor: CINZA,
                tracejada: true,
                referencia: true,
                rows: eu("hicp").map((o) => ({data: o.data, v: 2})),
              },
            ],
          ],
          [
            "curvaUS",
            "Curva dos EUA",
            () =>
              [
                ["DGS3MO", "3 meses"],
                ["DGS2", "2 anos"],
                ["DGS5", "5 anos"],
                ["DGS10", "10 anos"],
                ["DGS30", "30 anos"],
              ].map(([c, n]) => ({nome: "Treasury " + n, rows: ex(c)})),
          ],
          ...(J10.length
            ? [
                ["j10", "Juros de 10 anos", () => J10.map(([c, n], i) => ({nome: n, ...estilo(i), rows: ex(c)}))],
                [
                  "j10de",
                  "10 anos: diferença para a Alemanha",
                  () => {
                    const de = new Map(ex("IRLTLT01DEM156N").map((o) => [o.data, o.v]));
                    return J10.filter(([c]) => c !== "IRLTLT01DEM156N").map(([c, n], i) => ({
                      nome: n,
                      ...estilo(i),
                      rows: ex(c)
                        .filter((o) => de.has(o.data))
                        .map((o) => ({data: o.data, v: o.v - de.get(o.data)})),
                    }));
                  },
                ],
              ]
            : []),
        ],
        d,
        {preset: "5 anos", fy: (v) => f1(v), fTip: (v) => f2(v) + "%", zero: true, H: 300, aria: "Juros e inflação no mundo"},
      );
    }

    // Projeções do FMI
    const FM = GL.fmi || {};
    if (FM.linhas && FM.linhas.length) {
      const sP = secao(
        "Projeções do FMI (World Economic Outlook)",
        `Crescimento do PIB real e inflação no fim do ano (dezembro contra dezembro, comparável ao IPCA do Focus), pela edição mais recente do WEO, publicado em abril e outubro. Fonte: FMI (DataMapper). Edição em uso vista pela primeira vez em ${fd(FM.versao)}${FM.versao_anterior ? `; entre parênteses, a revisão contra a edição anterior (vista em ${fd(FM.versao_anterior)})` : ""}.`,
      );
      explica(
        sP,
        "anos já encerrados são o dado realizado; os seguintes são projeção. O FMI revisa as projeções duas vezes por ano: revisões para cima no PIB mundial e para baixo na inflação são um cenário favorável a ativos de risco.",
        "dá o pano de fundo do cenário global e uma segunda opinião, independente do Focus, para o Brasil.",
      );
      const anos = [ano - 1, ano, ano + 1, ano + 2];
      const val = (ind, p, a) => FM.linhas.find((r) => r[0] === ind && r[1] === p && r[2] === a);
      const cel = (r) => (r ? f1(r[3]) + (r[4] != null && Math.abs(r[3] - r[4]) > 1e-9 ? ` (${L.format("+.1f")(r[3] - r[4])})` : "") : "–");
      {
        const fb = val("PCPIEPCH", "BRA", ano + 1),
          pb = val("NGDP_RPCH", "BRA", ano + 1),
          fI = focusAte("IPCA", ano + 1),
          fP = focusAte("PIB Total", ano + 1);
        if (fb && fI)
          leitura(
            sP,
            `Para o Brasil em ${ano + 1}, o FMI projeta inflação de ${f1(fb[3])}% no fim do ano${pb ? ` e PIB de ${f1(pb[3])}%` : ""}; o Focus espera IPCA de ${f2(fI.mediana)}%${fP ? ` e PIB de ${f2(fP.mediana)}%` : ""}.`,
          );
      }
      tabela(
        sP,
        ["País ou região", ...anos.map((a) => `PIB ${a}`), ...anos.map((a) => `Inflação ${a}`)],
        Object.entries(FM.paises).map(([p, n]) => [
          n,
          ...anos.map((a) => cel(val("NGDP_RPCH", p, a))),
          ...anos.map((a) => cel(val("PCPIEPCH", p, a))),
        ]),
      );
    }
    mundoMapas(d, JB);
  }

  // ---------------- Risco e condições financeiras
  {
    const EXT2 = MC.externo || {},
      XT = MC.extras || {};
    const sx = (cod, f = (v) => v) => {
      const x = EXT2[cod];
      return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i] == null ? null : f(x.v[i])})) : [];
    };
    const xt = (k) => {
      const x = XT[k];
      return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
    };
    const sR = secao(
      "Risco e condições financeiras",
      "Spreads de crédito (ICE BofA), condições financeiras do Fed de Chicago (NFCI), prêmio de prazo do Treasury (modelo ACM do Fed de Nova York), inflação implícita americana, inclinação da curva dos EUA e balanço do Fed (FRED).",
    );
    explica(
      sR,
      "spreads de crédito são o juro extra que empresas pagam acima do governo americano: subindo, o mercado está com medo. O NFCI acima de zero indica condições financeiras mais apertadas que a média. O prêmio de prazo é a parte do Treasury de 10 anos que paga o risco de prazo, além do juro esperado. Curva americana 10 − 2 anos negativa historicamente antecede recessões.",
      "aperto financeiro lá fora costuma tirar dinheiro de emergentes, pressionando câmbio e juros longos no Brasil. Para o risco-país atual não há fonte pública gratuita (CDS e EMBI+ são pagos); o diferencial real na seção de cenário externo é a melhor aproximação.",
    );
    {
      const hy = sx("BAMLH0A0HYM2")
          .filter((o) => o.data <= d)
          .pop(),
        nf = sx("NFCI")
          .filter((o) => o.data <= d)
          .pop();
      if (hy && nf)
        leitura(
          sR,
          `Spread high yield dos EUA em ${f2(hy.v)} p.p. e NFCI em ${f2(nf.v)}: condições financeiras ${nf.v > 0 ? "mais apertadas que a média histórica" : "mais folgadas que a média histórica"}${hy.v < 3.5 ? ", com pouco prêmio de risco no crédito" : hy.v > 5 ? ", com estresse no crédito" : ""}.`,
        );
    }
    blocoSeries(
      sR,
      ESTADO.macro.risco || (ESTADO.macro.risco = {}),
      [
        [
          "spreads",
          "Spreads de crédito",
          () => [
            {nome: "High yield EUA", rows: sx("BAMLH0A0HYM2")},
            {nome: "Grau de investimento EUA", rows: sx("BAMLC0A0CM")},
            {nome: "Corporativo emergentes", rows: sx("BAMLEMCBPIOAS")},
            {nome: "Corporativo América Latina", rows: sx("BAMLEMRLCRPILAOAS")},
          ],
        ],
        ["nfci", "Condições financeiras", () => [{nome: "NFCI – Fed de Chicago", rows: sx("NFCI")}]],
        [
          "premio",
          "Prêmio de prazo EUA",
          () => [
            {nome: "Treasury 10 anos", rows: sx("DGS10")},
            {nome: "Juro médio esperado em 10 anos (ACM)", rows: xt("acm_esperado")},
            {nome: "Prêmio de prazo 10 anos (ACM)", rows: xt("acm_premio")},
          ],
        ],
        [
          "breakeven",
          "Inflação implícita EUA",
          () => [
            {nome: "10 anos", rows: sx("T10YIE")},
            {nome: "5 anos daqui a 5 anos", rows: sx("T5YIFR")},
          ],
        ],
        ["curva", "Curva EUA 10 − 2 anos", () => [{nome: "Treasury 10 anos − 2 anos (p.p.)", rows: sx("T10Y2Y")}]],
        ["balanco", "Balanço do Fed", () => [{nome: "Ativos do Fed (US$ trilhões)", rows: xt("us_balanco_fed")}]],
      ],
      d,
      {preset: "5 anos", fy: (v) => f2(v), fTip: (v) => f2(v), zero: true, H: 300, aria: "Risco e condições financeiras"},
    );

    // ---------------- Commodities
    const sK = secao(
      "Commodities",
      "Índice de Commodities – Brasil (IC-Br, Banco Central, em reais), minério de ferro, cobre e soja (FMI, mensais, via FRED) e petróleo Brent (EIA, diário).",
    );
    explica(
      sK,
      "o IC-Br mede, em reais, os preços das commodities que o Brasil produz. Minério e cobre refletem principalmente a demanda da China; soja e petróleo pesam na balança comercial e na inflação.",
      "commodities em alta melhoram as contas externas e tendem a valorizar o real, mas pressionam a inflação de alimentos e combustíveis.",
    );
    blocoSeries(
      sK,
      ESTADO.macro.commod || (ESTADO.macro.commod = {}),
      [
        ["icbr", "IC-Br", () => [{nome: "IC-Br (índice)", rows: serieSG("27574")}]],
        ["minerio", "Minério de ferro", () => [{nome: "Minério de ferro (US$/t)", rows: sx("PIORECRUSDM")}]],
        ["cobre", "Cobre", () => [{nome: "Cobre (US$/t)", rows: sx("PCOPPUSDM")}]],
        ["soja", "Soja", () => [{nome: "Soja (US$/t)", rows: sx("PSOYBUSDM")}]],
        ["brent", "Petróleo Brent", () => [{nome: "Brent (US$/barril)", rows: sx("DCOILBRENTEU")}]],
      ],
      d,
      {preset: "5 anos", fy: (v) => L.format(",.0f")(v), fTip: (v) => f2(v), H: 260, aria: "Commodities"},
    );

    // ---------------- Setor externo e fluxo cambial
    const sF = secao(
      "Fluxo cambial e setor externo",
      "Fluxo cambial contratado (Banco Central, diário, somado por mês): comercial = exportações menos importações; financeiro = investimentos, remessas e empréstimos. Balança comercial e transações correntes acumuladas em 12 meses.",
    );
    explica(
      sF,
      "fluxo positivo = entraram mais dólares do que saíram. O comercial costuma ser positivo (o Brasil exporta mais do que importa); o financeiro mostra se o investidor está trazendo ou levando dinheiro.",
      "saída financeira forte e persistente pressiona o real. A posição dos estrangeiros em dólar futuro e DI na B3 não tem arquivo público aberto; o fluxo financeiro é o sinal mais próximo disponível.",
    );
    {
      const f12 = xt("fluxo_13970_12m")
          .filter((o) => o.data <= d)
          .pop(),
        c12 = xt("fluxo_13967_12m")
          .filter((o) => o.data <= d)
          .pop();
      if (f12 && c12)
        leitura(
          sF,
          `Em 12 meses até ${mesAno(f12.data)}: fluxo comercial de US$ ${f1(c12.v)} bi e financeiro de US$ ${f1(f12.v)} bi, com ${f12.v < 0 ? "saída de recursos pela conta financeira" : "entrada de recursos pela conta financeira"}.`,
        );
    }
    blocoSeries(
      sF,
      ESTADO.macro.fluxo || (ESTADO.macro.fluxo = {}),
      [
        [
          "f12",
          "Fluxo em 12 meses",
          () => [
            {nome: "Total", rows: xt("fluxo_13961_12m")},
            {nome: "Comercial", rows: xt("fluxo_13967_12m")},
            {nome: "Financeiro", rows: xt("fluxo_13970_12m")},
          ],
        ],
        [
          "fm",
          "Fluxo no mês",
          () => [
            {nome: "Comercial", tipo: "colunas", cor: COR[1], rows: xt("fluxo_13967_mes")},
            {nome: "Financeiro", tipo: "colunas", cor: COR[2], rows: xt("fluxo_13970_mes")},
            {nome: "Total", cor: COR[0], largura: 2.5, rows: xt("fluxo_13961_mes")},
          ],
        ],
        [
          "bp",
          "Balança e transações correntes",
          () => [
            {nome: "Balança comercial – 12 meses", rows: xt("bp_22707_12m")},
            {nome: "Transações correntes – 12 meses", rows: xt("bp_22701_12m")},
          ],
        ],
      ],
      d,
      {
        preset: "5 anos",
        mensal: true,
        fy: (v) => L.format(",.0f")(v),
        fTip: (v) => "US$ " + f1(v) + " bi",
        zero: true,
        H: 280,
        aria: "Fluxo cambial e setor externo",
      },
    );

    // ---------------- Fluxo da indústria de fundos (CVM)
    const FF = tabObj(MC.fluxo_fundos);
    if (FF.length) {
      const sFF = secao(
        "Fluxo da indústria de fundos (CVM)",
        "Captação líquida (aplicações − resgates) e patrimônio dos fundos brasileiros por classe, somados a partir do informe diário da CVM. Fundos de cotas ficam de fora para não contar o mesmo dinheiro duas vezes, e os encerrados continuam na conta da sua classe. FIDC não aparece porque só informa à CVM uma vez por mês. Desde 2021.",
      );
      explica(
        sFF,
        "mostra para onde o investidor local está levando o dinheiro: resgates seguidos em multimercados e ações e entrada em renda fixa indicam aversão a risco ou atração do CDI alto.",
        "é a principal leitura de posicionamento do investidor brasileiro, um complemento ao fluxo cambial (estrangeiro). Fluxo forte para renda fixa ajuda a sustentar a demanda por títulos públicos e crédito privado.",
      );
      const GR = ["Renda fixa", "Multimercado", "Ações", "Previdência", "Cambial"];
      const porG = (g, k) => FF.filter((r) => r.grupo === g).map((r) => ({data: r.mes, v: r[k]}));
      const acum12 = (g) => {
        const r = porG(g, "liquida");
        return r.map((o, i) => ({data: o.data, v: i >= 11 ? d3.sum(r.slice(i - 11, i + 1), (z) => z.v) : null}));
      };
      {
        const u = (g) =>
          acum12(g)
            .filter((o) => o.data < d.slice(0, 7) + "-01" && o.v != null)
            .pop();
        const rf = u("Renda fixa"),
          mm = u("Multimercado"),
          ac = u("Ações");
        if (rf && mm && ac)
          leitura(
            sFF,
            `Em 12 meses até ${mesAno(rf.data)}: renda fixa ${rf.v >= 0 ? "captou" : "perdeu"} R$ ${f1(Math.abs(rf.v))} bi, multimercados ${mm.v >= 0 ? "captaram" : "perderam"} R$ ${f1(Math.abs(mm.v))} bi e fundos de ações ${ac.v >= 0 ? "captaram" : "perderam"} R$ ${f1(Math.abs(ac.v))} bi.`,
          );
      }
      // barras: 12 meses (ou o mês) por classe e, abaixo, a captação de cada mês em pequenos gráficos, cada um com a sua escala
      {
        const ref = d.slice(0, 7) + "-01",
          estF = ESTADO.macro.fundosB || (ESTADO.macro.fundosB = {j: "12m"});
        const caixaB = el("div");
        sFF.appendChild(
          el(
            "div",
            {class: "atalhos"},
            el("span", {text: "Barras:"}),
            grupoOpcoes(
              [
                ["12m", "Captação em 12 meses"],
                ["mes", "Captação no último mês fechado"],
              ],
              estF.j,
              (v) => {
                estF.j = v;
                desB();
              },
            ),
          ),
        );
        sFF.appendChild(caixaB);
        const desB = () => {
          caixaB.replaceChildren();
          const itens = GR.map((g) => {
            const r = (estF.j === "12m" ? acum12(g) : porG(g, "liquida")).filter((o) => o.data < ref && o.v != null).pop();
            return r ? {rot: g, v: r.v, mes: r.data} : null;
          })
            .filter(Boolean)
            .sort((x, y) => y.v - x.v);
          if (!itens.length) return;
          caixaB.appendChild(
            el("h3", {
              class: "resumo-tit",
              text: `${estF.j === "12m" ? "Captação líquida em 12 meses" : "Captação líquida no mês"} até ${mesAno(itens[0].mes)}, por classe (R$ bilhões)`,
            }),
          );
          barrasDesvio(
            caixaB,
            itens.map((i) => ({...i, cor: i.v >= 0 ? COR[0] : COR[5], txt: L.format("+,.1f")(i.v), titulo: `${i.rot}: R$ ${f1(i.v)} bi`})),
            {ml: 96, fx: (v) => L.format(",.0f")(v), aria: "Captação líquida por classe de fundo"},
          );
        };
        desB();
        const ult24 = (g) =>
          porG(g, "liquida")
            .filter((o) => o.data < ref && o.v != null)
            .slice(-24);
        const grade = el("div", {class: "multiplos"});
        sFF.appendChild(
          el("h3", {class: "resumo-tit", text: "Captação líquida mês a mês, últimos 24 meses (R$ bilhões; cada gráfico tem a sua escala)"}),
        );
        sFF.appendChild(grade);
        GR.forEach((g) => {
          const rows = ult24(g);
          if (!rows.length) return;
          const cx = el("div", {class: "multiplo"}, el("div", {class: "multiplo-tit", text: g}));
          grade.appendChild(cx);
          colunasMini(cx, rows, {aria: "Captação líquida mensal – " + g, fTip: (v) => "R$ " + f1(v) + " bi"});
        });
      }
      sFF.appendChild(el("h3", {class: "resumo-tit", text: "Patrimônio por classe (R$ trilhões)"}));
      blocoSeries(
        sFF,
        ESTADO.macro.fundos || (ESTADO.macro.fundos = {}),
        [["pl", "Patrimônio", () => GR.map((g) => ({nome: g, rows: porG(g, "pl")}))]],
        d,
        {
          preset: "Tudo",
          mensal: true,
          fy: (v) => L.format(",.1f")(v),
          fTip: (v) => "R$ " + f2(v) + " tri",
          zero: true,
          H: 280,
          aria: "Patrimônio dos fundos por classe",
        },
      );
      sFF.appendChild(
        el("p", {
          class: "sub nota",
          text: "O mês corrente do patrimônio é parcial. Fonte: CVM, informe diário e cadastro de classes (dados abertos).",
        }),
      );
    }

    // ---------------- Economia americana
    const sU = secao(
      "Economia americana",
      "Inflação ao consumidor (CPI) e núcleo em 12 meses, desemprego, vagas criadas no mês (payroll) e pedidos semanais de seguro-desemprego (média de 4 semanas). Fonte: BLS e Departamento do Trabalho, via FRED.",
    );
    explica(
      sU,
      "inflação e emprego são o duplo mandato do Fed. Inflação acima de 2% e mercado de trabalho apertado (desemprego baixo, muitas vagas) levam o Fed a manter juros altos; pedidos de seguro-desemprego subindo são o primeiro sinal de enfraquecimento.",
      "juros altos nos EUA por mais tempo encarecem o dólar e limitam o espaço para o Copom cortar a Selic.",
    );
    blocoSeries(
      sU,
      ESTADO.macro.eua || (ESTADO.macro.eua = {}),
      [
        [
          "infl",
          "Inflação",
          () => [
            {nome: "CPI – 12 meses", rows: xt("us_CPIAUCSL_12m")},
            {nome: "Núcleo do CPI – 12 meses", rows: xt("us_CPILFESL_12m")},
            {nome: "Núcleo do PCE – 12 meses (medida do Fed)", rows: xt("us_PCEPILFE_12m")},
            {nome: "PCE – 12 meses", tracejada: true, rows: xt("us_PCEPI_12m")},
            {
              nome: "Meta do Fed (2%)",
              cor: CINZA,
              tracejada: true,
              referencia: true,
              rows: xt("us_CPIAUCSL_12m").map((o) => ({data: o.data, v: 2})),
            },
          ],
        ],
        ["desemprego", "Desemprego", () => [{nome: "Taxa de desemprego (%)", rows: sx("UNRATE")}]],
        ["payroll", "Payroll", () => [{nome: "Vagas criadas no mês (mil)", tipo: "colunas", rows: xt("us_payroll")}]],
        ["claims", "Seguro-desemprego", () => [{nome: "Pedidos semanais – média de 4 semanas (mil)", rows: xt("us_claims_4s")}]],
      ],
      d,
      {preset: "5 anos", mensal: true, fy: (v) => L.format(",.1f")(v), fTip: (v) => f2(v), zero: true, H: 260, aria: "Economia americana"},
    );
  }
  mundoEUA(d);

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

  // ---------------- Fed: probabilidades nos futuros de Fed Funds
  if ((JP.fed || []).length) {
    const sf = secao(
      "Fed: probabilidades de corte, manutenção ou alta",
      "Contratos futuros de 30 dias de Fed Funds da CBOT (via Yahoo Finance, fonte não oficial), pelo método do CME FedWatch: o preço de cada mês (100 − taxa média) mostra quanto de mudança o mercado espera em cada reunião; a variação esperada é dividida entre os dois múltiplos de 0,25 ponto mais próximos. Datas das reuniões: calendário do Federal Reserve.",
    );
    explica(
      sf,
      "cada barra é uma reunião do Fed. Verde = corte, cinza = manutenção, vermelho = alta; o número à direita é a variação esperada naquela reunião, em pontos-base (25 = 0,25 ponto). O gráfico de linhas mostra como a aposta para a próxima reunião mudou com o tempo.",
      "juros mais altos nos EUA fortalecem o dólar, encarecem o hedge e pressionam os juros longos no Brasil; cortes fazem o contrário.",
    );
    const datasF = Array.from(new Set(JP.fed.map((r) => r[0]))).sort(),
      dF = d === VISOES[base].datas().slice(-1)[0] ? datasF[datasF.length - 1] : datasF.filter((x) => x <= d).pop(); // na data mais recente da página, o preço mais novo, como no Resumo
    const atual = JP.fed.filter((r) => r[0] === dF);
    if (atual.length)
      leitura(
        sf,
        frasePrincipal(atual[0], "Próxima reunião") +
          ` Até ${nomeReuniao(atual[atual.length - 1][1])}, o mercado precifica ${L.format("+.0f")(atual[atual.length - 1][3])} bps no acumulado.`,
      );
    barrasProb(sf, atual, `Por reunião – preços de ${fd(dF)}`);
    const prox = (dd) => JP.fed.filter((r) => r[0] === dd)[0];
    const hist = datasF.map((dd) => ({dd, l: prox(dd)})).filter((o) => o.l);
    blocoSeries(
      sf,
      EM.fedProb || (EM.fedProb = {}),
      [
        [
          "esp",
          "Variação esperada na próxima reunião",
          () => [{nome: "Variação esperada (bps)", cor: COR[0], rows: hist.map((o) => ({data: o.dd, v: o.l[2]}))}],
        ],
        [
          "acum",
          "Acumulado nas próximas reuniões",
          () => [
            {
              nome: "Até 6 reuniões à frente (bps)",
              cor: COR[1],
              rows: datasF.map((dd) => {
                const g = JP.fed.filter((r) => r[0] === dd);
                return {data: dd, v: g.length ? g[g.length - 1][3] : null};
              }),
            },
          ],
        ],
      ],
      d,
      {
        preset: "12 meses",
        fy: (v) => L.format("+.0f")(v),
        fTip: (v) => L.format("+.1f")(v) + " bps",
        zero: true,
        H: 240,
        aria: "Probabilidades do Fed ao longo do tempo",
      },
    );
  }

  // ---------------- Surpresas econômicas (calendário com consenso)
  if (CALE.indices && Object.keys(CALE.indices).length) {
    const ss = secao(
      "Surpresas econômicas – dados acima ou abaixo do esperado",
      `Para cada divulgação com consenso, conta +1 quando o resultado vem acima do esperado e −1 quando vem abaixo; o índice é a média dos últimos 30 dias, de −100 a +100, quando há pelo menos 4 divulgações na janela (inflação da China e do Brasil não chega a isso e fica de fora). Atividade inclui PIB, produção, vendas, PMIs, confiança e emprego (desemprego entra com sinal trocado); inflação inclui CPI, PPI, PCE e salários. Fonte: ${CALE.fonte}.`,
    );
    explica(
      ss,
      "acima de zero, os dados estão vindo melhores (atividade) ou mais quentes (inflação) do que o mercado esperava; abaixo de zero, piores ou mais frios. A linha verde é atividade e a azul, inflação.",
      "surpresas de atividade positivas com inflação também acima do esperado costumam empurrar os juros para cima; atividade fraca com inflação abaixo do esperado abre espaço para cortes.",
    );
    const IX = CALE.indices;
    const ult = (k, g) => {
      const o = IX[k] && IX[k][g];
      if (!o) return null;
      const i = o.d.map((x, j) => x <= d && o.v[j] != null).lastIndexOf(true);
      return i >= 0 && pData(d) - pData(o.d[i]) <= 30 * 864e5 ? o.v[i] : null;
    };
    const fr = (v) => (v == null ? "sem dado" : (v > 0 ? "+" : "") + L.format(".0f")(v));
    leitura(
      ss,
      Object.keys(IX)
        .map(
          (k) =>
            `${k}: ` +
            [
              ["atividade", "atividade"],
              ["inflacao", "inflação"],
            ]
              .filter(([g]) => IX[k][g])
              .map(([g, n]) => `${n} ${fr(ult(k, g))}`)
              .join(", "),
        )
        .join(" · ") + ".",
    );
    const serie = (k, g) => (IX[k] && IX[k][g] ? IX[k][g].d.map((x, i) => ({data: x, v: IX[k][g].v[i]})) : []);
    blocoSeries(
      ss,
      EM.surpresas || (EM.surpresas = {}),
      Object.keys(IX).map((k) => [
        k,
        k,
        () =>
          [
            {nome: "Atividade", cor: COR[1], furos: true, rows: serie(k, "atividade")},
            {nome: "Inflação", cor: COR[0], furos: true, rows: serie(k, "inflacao")},
          ].filter((s) => s.rows.length),
      ]),
      d,
      {
        preset: "24 meses",
        fy: (v) => L.format("+.0f")(v),
        fTip: (v) => L.format("+.0f")(v),
        zero: true,
        H: 260,
        aria: "Índice de surpresas econômicas",
      },
    );
    const U = (CALE.ultimas || []).filter((r) => r[0].slice(0, 10) <= d).slice(0, 15);
    if (U.length) {
      ss.appendChild(el("h3", {class: "resumo-tit", text: "Últimas surpresas"}));
      const tb = el("tbody");
      U.forEach((r) =>
        tb.appendChild(
          el(
            "tr",
            {},
            [fd(r[0].slice(0, 10)), r[1], r[2], numBR(r[3]) || "–", numBR(r[4]) || "–"]
              .map((v, i) => el("td", {class: i >= 3 ? "num" : "", text: v}))
              .concat([
                el(
                  "td",
                  {class: "num"},
                  el("span", {class: "pill " + (r[6] === "bom" ? "verde" : r[6] === "ruim" ? "vermelho" : "neutro"), text: r[5]}),
                ),
              ]),
          ),
        ),
      );
      ss.appendChild(
        el(
          "div",
          {class: "tabela-wrap"},
          el(
            "table",
            {class: "cal"},
            el(
              "thead",
              {},
              el(
                "tr",
                {},
                ["Data", "País", "Divulgação", "Consenso", "Resultado", "Surpresa"].map((c, i) =>
                  el("th", {class: i >= 3 ? "num" : "", text: c}),
                ),
              ),
            ),
            tb,
          ),
        ),
      );
    }
  }

  // ---------------- Índice 80/20 (exterior)
  {
    const IX = MC.indice8020 || {};
    if (IX.d && IX.d.length) {
      const s8 = secao(
        "Índice 80/20 – referência para investimentos no exterior",
        "80% MSCI ACWI pelo ETF ACWI, em dólar, sem conversão; 20% Bloomberg US Aggregate pelo ETF AGG, com hedge para o real (carrego = CDI − SOFR; variante com o custo de mercado do hedge pelas curvas de pré e cupom cambial da B3). Rebalanceamento mensal, histórico desde 03/2008, base 100 em 04/01/2010. Fonte: Yahoo Finance (fonte não oficial), BCB e FRED; coleta própria diária às 7h, só por acréscimo (metodologia em METODOLOGIA.md). Comparações em R$: ETF ACWI convertido pela PTAX e CDI.",
      );
      explica(
        s8,
        "a linha do índice mostra quanto rendeu a carteira de referência do exterior desde o início do período escolhido. As ações entram em dólar, então o índice não sobe nem cai com o câmbio; a renda fixa com hedge rende o AGG mais a diferença entre CDI e juro americano.",
        "é uma régua para avaliar investimentos no exterior: um fundo global pode ser comparado a ele, ao CDI e a uma meta de IPCA + taxa.",
      );
      const serI = IX.d.map((x, i) => ({data: x, v: IX.v[i]}));
      const u = ateData(serI, d),
        ini = ateData(serI, `${ano - 1}-12-31`),
        a12 = ateData(serI, menosDias(d, 365));
      if (u && ini)
        leitura(
          s8,
          `No ano até ${fd(u.data)}, o índice 80/20 rende ${fPct((u.v / ini.v - 1) * 100)}%` +
            (a12 ? ` e ${fPct((u.v / a12.v - 1) * 100)}% em 12 meses` : "") +
            ".",
        );
      const st = IX.stats || {};
      if (st.retorno_aa != null)
        s8.appendChild(
          el(
            "div",
            {class: "mini"},
            ...[
              ["Retorno ao ano", fPct(st.retorno_aa) + "%"],
              ["Volatilidade ao ano", f2(st.vol_aa) + "%"],
              ["Maior queda", f2(st.max_dd) + (st.max_dd_de ? `% (${mesAno(st.max_dd_de)} a ${mesAno(st.max_dd_ate)})` : "%")],
            ].map(([r, v]) => el("div", {}, el("span", {class: "rot", text: r}), el("strong", {text: v}))),
            el(
              "div",
              {},
              el("span", {class: "rot", text: "Período"}),
              el("strong", {text: `${fd(IX.inicio || IX.d[0])} a ${fd(IX.d[IX.d.length - 1])}`}),
            ),
          ),
        );
      const AT = (MC.global || {}).ativos || {},
        ac = AT.ACWI,
        cd = (MC.global || {}).cdi;
      blocoSeries(
        s8,
        EM.i8020 || (EM.i8020 = {}),
        [
          [
            "i",
            "Índice × ACWI × CDI",
            () => [
              {nome: "Índice 80/20", cor: COR[0], largura: 2.5, acum: true, rows: serI},
              ...(ac
                ? [
                    {nome: "MSCI ACWI (ETF) em US$", cor: COR[2], acum: true, rows: ac.d.map((x, i) => ({data: x, v: ac.usd[i]}))},
                    {
                      nome: "MSCI ACWI (ETF) em R$",
                      cor: COR[2],
                      pontilhada: true,
                      acum: true,
                      rows: ac.d.map((x, i) => ({data: x, v: ac.brl[i]})),
                    },
                  ]
                : []),
              ...(IX.b3 && IX.b3.d
                ? [
                    {
                      nome: "80/20 com hedge a preço de mercado (B3)",
                      cor: COR[1],
                      tracejada: true,
                      acum: true,
                      rows: IX.b3.d.map((x, i) => ({data: x, v: IX.b3.v[i]})),
                    },
                  ]
                : []),
              ...(cd && cd.d
                ? [{nome: "CDI", cor: CINZA, tracejada: true, acum: true, rows: cd.d.map((x, i) => ({data: x, v: cd.v[i]}))}]
                : []),
            ],
          ],
        ],
        d,
        {preset: "No ano", fy: (v) => L.format("+.0f")(v) + "%", fTip: (v) => fPct(v) + "%", zero: true, H: 300, aria: "Índice 80/20"},
      );
      if ((IX.anos || []).length)
        tabela(
          s8,
          ["Ano", "Índice 80/20", "CDI", "Diferença (p.p.)"],
          IX.anos
            .filter((r) => String(r[0]) <= d.slice(0, 4))
            .slice()
            .reverse()
            .map(([a, ri, rc]) => [
              String(a) + (String(a) === IX.d[IX.d.length - 1].slice(0, 4) ? ` (até ${fd(IX.d[IX.d.length - 1]).slice(0, 5)})` : ""),
              fPct(ri) + "%",
              rc == null ? "–" : fPct(rc) + "%",
              rc == null ? "–" : L.format("+.1f")(ri - rc),
            ]),
        );
      const VR = IX.variantes;
      if (VR && VR.d && VR.d.length) {
        const sv = el("div");
        s8.appendChild(sv);
        sv.appendChild(el("h3", {class: "resumo-tit", text: "Hedge no 80/20: três desenhos possíveis, e o 60/40 e o 40/60 para comparar"}));
        explica(
          sv,
          'a versão atual (A) mistura moedas: as ações entram em dólar sem conversão e a renda fixa entra com hedge para reais, somando o carrego do hedge. Assim, só a parte de renda fixa ganha o diferencial de juros. B converte as ações para reais (o investidor sente o câmbio) e troca o US Aggregate pelo Global Aggregate com hedge para reais. C faz hedge de tudo para reais: ações e renda fixa somam o carrego do hedge e o câmbio sai da conta. Os botões 60/40 e 40/60 mostram os mesmos três desenhos com mais renda fixa, e "Comparar divisões" põe as três divisões de um mesmo desenho lado a lado. É só uma comparação de qual divisão entre ações e renda fixa gerou mais valor para as carteiras, não uma recomendação.',
          "a escolha muda bastante o retorno do benchmark e, com ele, a avaliação dos gestores de investimentos no exterior. Benchmarks de exterior costumam citar Global Aggregate e MSCI ACWI sem dizer a moeda nem o hedge, e cada desenho dá um número diferente.",
        );
        const estV = EM.v8020p || (EM.v8020p = {p: "80"});
        const NOMES = {
          A: "A – desenho atual (ações em US$ + US Agg com hedge)",
          B: "B – ações em R$ + Global Agg com hedge",
          C: "C – tudo com hedge para R$",
        };
        const lv = (k) => VR.d.map((x, i) => ({data: x, v: VR[k][i]}));
        const caixa = el("div");
        sv.appendChild(
          el(
            "div",
            {class: "atalhos"},
            el("span", {text: "Pesos:"}),
            grupoOpcoes(
              [
                ["80", "80/20"],
                ["60", "60/40"],
                ["40", "40/60"],
                ["cmp", "Comparar divisões"],
              ],
              estV.p,
              (v) => {
                estV.p = v;
                pintaV();
              },
            ),
          ),
        );
        const linhaK = el("div", {class: "atalhos"});
        sv.appendChild(linhaK);
        sv.appendChild(caixa);
        const pintaV = () => {
          caixa.replaceChildren();
          linhaK.replaceChildren();
          const DIV = {"": "80/20", 60: "60/40", 40: "40/60"},
            CH = VR.chaves || ["A", "B", "C", "A60", "B60", "C60"];
          const cmp = estV.p === "cmp",
            kd = estV.k || (estV.k = "B");
          if (cmp)
            linhaK.append(
              el("span", {text: "Desenho:"}),
              grupoOpcoes(
                [
                  ["A", "A – atual"],
                  ["B", "B – ações em R$"],
                  ["C", "C – tudo com hedge"],
                ],
                kd,
                (v) => {
                  estV.k = v;
                  pintaV();
                },
              ),
            );
          // cada linha: [chave, nome curto (tabela), nome longo (legenda)]
          const ks = cmp
            ? ["", "60", "40"].filter((sf) => CH.includes(kd + sf)).map((sf) => [kd + sf, DIV[sf], DIV[sf]])
            : ["A", "B", "C"]
                .map((k) => {
                  const sf = estV.p === "80" ? "" : estV.p;
                  return [k + sf, k, (sf ? DIV[sf] + " " : "") + NOMES[k]];
                })
                .filter(([k]) => CH.includes(k));
          const series = ks.map(([k, , nome], i) => ({nome, cor: COR[i], largura: 2.5, acum: true, rows: lv(k)}));
          blocoSeries(
            caixa,
            EM["v8020" + estV.p + (cmp ? kd : "")] || (EM["v8020" + estV.p + (cmp ? kd : "")] = {}),
            [
              [
                "v",
                "Versões",
                () => [
                  ...series,
                  ...(cd && cd.d
                    ? [{nome: "CDI", cor: CINZA, pontilhada: true, acum: true, rows: cd.d.map((x, i) => ({data: x, v: cd.v[i]}))}]
                    : []),
                ],
              ],
            ],
            d,
            {
              preset: "5 anos",
              fy: (v) => L.format("+.0f")(v) + "%",
              fTip: (v) => fPct(v) + "%",
              zero: true,
              H: 300,
              aria: "Versões do índice exterior",
            },
          );
          const pos = (k) => CH.indexOf(k) + 1,
            pc = CH.length + 1;
          if (cmp) {
            // retorno médio ao ano (geométrico) e anos acima do CDI, só anos completos
            const an = VR.anos.filter((r) => String(r[0]) < VR.d[VR.d.length - 1].slice(0, 4) && r[pc] != null);
            if (an.length) {
              const g = (i) =>
                (Math.pow(
                  an.reduce((f, r) => f * (1 + r[i] / 100), 1),
                  1 / an.length,
                ) -
                  1) *
                100;
              const partes = ks.map(
                ([k, curto]) =>
                  `${curto} ${fPct(g(pos(k)))}% ao ano (acima do CDI em ${an.filter((r) => r[pos(k)] > r[pc]).length} de ${an.length} anos)`,
              );
              caixa.appendChild(
                el(
                  "div",
                  {class: "leitura"},
                  el("b", {text: "Histórico: "}),
                  `De ${an[0][0]} a ${an[an.length - 1][0]}, no desenho ${kd}: ${partes.join("; ")}; CDI ${fPct(g(pc))}% ao ano. Só comparação histórica entre divisões, não recomendação.`,
                ),
              );
            }
          }
          tabela(
            caixa,
            ["Ano", ...ks.map(([, curto]) => curto), "CDI"],
            VR.anos
              .filter((r) => String(r[0]) <= d.slice(0, 4))
              .slice()
              .reverse()
              .map((r) => [
                String(r[0]) +
                  (String(r[0]) === VR.d[VR.d.length - 1].slice(0, 4) ? ` (até ${fd(VR.d[VR.d.length - 1]).slice(0, 5)})` : ""),
                ...ks.map(([k]) => fPct(r[pos(k)]) + "%"),
                r[pc] == null ? "–" : fPct(r[pc]) + "%",
              ]),
          );
        };
        pintaV();
        sv.appendChild(
          el("p", {
            class: "nota",
            text: "Nas três versões, o hedge usa o custo de mercado da B3 (taxa pré menos cupom cambial, 30 dias) desde 2008; por isso a versão A daqui rende um pouco menos que a linha oficial do índice, que usa só o carrego teórico. Global Aggregate com hedge pelo ETF BNDW desde 09/2018 (antes, US Aggregate pelo AGG). Rebalanceamento mensal.",
          }),
        );
      }
      const HG = IX.hedge;
      if (HG && HG.d && HG.d.length) {
        const sub = el("div");
        s8.appendChild(sub);
        const hs = HG.d.map((x, i) => ({data: x, i})).filter((o) => o.data <= d),
          ul = hs[hs.length - 1];
        sub.appendChild(el("h3", {class: "resumo-tit", text: "Quanto custa o hedge de verdade"}));
        explica(
          sub,
          "o índice calcula o hedge pelo carrego teórico, CDI − SOFR. Na prática, quem faz o hedge na B3 ganha a taxa pré e paga o cupom cambial, o juro em dólar dentro do Brasil. O cupom costuma ficar acima do SOFR; a diferença é o custo extra do hedge. A linha tracejada verde no gráfico acima mostra o índice com esse custo de mercado (curvas de 30 dias da B3, desde 2008).",
          "se o custo extra ficar alto por muito tempo, a renda fixa no exterior com hedge rende menos que o índice indica, e a comparação com o CDI fica pior.",
        );
        if (ul)
          leitura(
            sub,
            `Em ${fd(ul.data)}, o cupom cambial de 30 dias está em ${f2(HG.cupom[ul.i])}% ao ano, ${f2(HG.custo[ul.i])} p.p. acima do SOFR (${f2(HG.sofr[ul.i])}%). O carrego do hedge na B3 (pré − cupom) é ${f2(HG.carrego_b3[ul.i])}% ao ano, contra ${f2(HG.carrego_livro[ul.i])}% no carrego teórico (CDI − SOFR).`,
          );
        const lin = (k) => HG.d.map((x, i) => ({data: x, v: HG[k][i]}));
        blocoSeries(
          sub,
          EM.hedgeB3 || (EM.hedgeB3 = {}),
          [
            ["custo", "Custo extra (cupom − SOFR)", () => [{nome: "Cupom cambial − SOFR (p.p.)", rows: lin("custo")}]],
            [
              "carrego",
              "Carrego do hedge",
              () => [
                {nome: "Na B3: pré − cupom", cor: COR[0], rows: lin("carrego_b3")},
                {nome: "Teórico: CDI − SOFR", cor: CINZA, tracejada: true, rows: lin("carrego_livro")},
              ],
            ],
            [
              "taxas",
              "Cupom × SOFR",
              () => [
                {nome: "Cupom cambial limpo 30 dias", cor: COR[0], rows: lin("cupom")},
                {nome: "SOFR", cor: CINZA, tracejada: true, rows: lin("sofr")},
              ],
            ],
          ],
          d,
          {preset: "5 anos", fy: (v) => L.format(",.1f")(v), fTip: (v) => f2(v), zero: true, H: 240, aria: "Custo do hedge cambial"},
        );
      }
    }
  }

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
