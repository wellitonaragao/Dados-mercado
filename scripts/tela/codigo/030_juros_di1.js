// ============================================================ visão DI1
function diAoVivo() {
  const s = secao(
    "Curva de DI ao vivo e o ajuste anterior",
    "Taxa (% a.a.) por vencimento na consulta pública de cotações da B3, que pode ter até 15 minutos de atraso. Atualiza a cada minuto enquanto a página está aberta. Linha cinza: taxa de ajuste do pregão anterior; pontos azuis: último negócio do pregão (contratos com 50 negócios ou mais). Com a bolsa fechada, vale o último pregão.",
  );
  const hora = el("p", {class: "sub", text: "Buscando cotações…"});
  s.appendChild(hora);
  const g = areaGrafico(s),
    tab = el("div");
  s.appendChild(tab);
  const leg = legenda(s, [
    ["Último negócio", {cor: COR[0], soPontos: true}],
    ["Ajuste anterior", {cor: CINZA, tracejada: true}],
  ]);
  const sair = ouvirVivo((V) => {
    const L = V.di.filter((x) => x.ajuste != null && x.abertos > 1000);
    g.hidden = leg.hidden = !L.length;
    if (!L.length) {
      hora.textContent = "Cotações ao vivo indisponíveis agora.";
      return;
    }
    const hoje = L.filter((x) => x.taxa != null && x.neg >= 50);
    hora.textContent = !V.hora
      ? ""
      : `${V.hoje ? `B3 às ${V.hora.slice(11, 16)}` : "B3 fechada agora: " + (V.dia ? "pregão de " + V.dia : "último pregão")} · ${hoje.length} contratos negociados`;
    g.replaceChildren();
    linhas(g, {
      fx: d3.utcFormat("%Y"),
      fy: f2,
      fTip: (v) => f3(v) + "%",
      aria: "Curva de DI: último negócio e ajuste anterior",
      series: [
        {nome: "Ajuste anterior", cor: CINZA, tracejada: true, pts: L.map((x) => ({x: pData(x.venc), y: x.ajuste}))},
        {nome: "Último negócio", cor: COR[0], soPontos: true, pontos: true, pts: hoje.map((x) => ({x: pData(x.venc), y: x.taxa}))},
      ],
      tituloTip: (xv) => {
        const x = L.find((o) => +pData(o.venc) === xv);
        return x ? rotVenc(x) : "";
      },
    });
    tab.replaceChildren();
    tabela(
      tab,
      ["Contrato", "Último negócio", "Ajuste anterior", "Variação", "Negócios"],
      L.filter((x) => x.symb.startsWith("DI1F")).map((x) => [
        rotVenc(x),
        x.taxa != null ? fBR(x.taxa, 3) + "%" : "–",
        fBR(x.ajuste, 3) + "%",
        x.taxa != null ? sinalBps((x.taxa - x.ajuste) * 100) : "–",
        fBR(x.neg, 0),
      ]),
    );
  });
  PARAR_VIVO.push(sair);
}

// O que mais de uma seção desta aba usa.
function di1Comum(d) {
  const b = B.di1,
    r = futDia(b, d),
    ant = new Map(futDia(b, anteriorEm(b.datas, d)).map((x) => [x.contrato, x]));
  const ano = +d.slice(0, 4);
  const cs = r.filter((x) => x.negocios >= 100);
  return {d, b, r, ant, ano, cs};
}

function visaoDI1(d) {
  const comum = di1Comum(d);
  const {b} = comum;
  di1Cartoes(comum);

  if (d === b.datas[b.datas.length - 1]) diAoVivo();
  di1CurvaDoDia(comum);
  di1Movimento(comum);
  di1Comparacao(comum);
  di1Variacao(comum);
  di1NoTempo(comum);
  di1MapaDeCalor(comum);
  di1Historico(comum);
  di1Tabela(comum);
}

// Cartões do alto da aba.
function di1Cartoes({d, b, r, ant, ano}) {
  cartoes(
    [1, 2, 3, 5, 10]
      .map((k) => r.find((x) => x.contrato === `DI1F${String((ano + k) % 100).padStart(2, "0")}`))
      .filter(Boolean)
      .map((x) => ({
        rot: rotFut(x.contrato, x.vencimento),
        val: f2(x.ultimo) + "%",
        var: ant.get(x.contrato)
          ? `${fBps(bps(x.ultimo, ant.get(x.contrato).ultimo))} bps vs. pregão anterior`
          : `${fBps(x.var_bps)} bps no dia`,
        serie: b.datas
          .filter((z) => z <= d)
          .slice(-20)
          .map((z) => (doDia(b, z).find((o) => o.contrato === x.contrato) || {}).ultimo),
      })),
  );
}

// Curva do dia em cinco momentos.
function di1CurvaDoDia({d, b, r}) {
  // curva em cinco momentos
  const s1 = secao(
    "Curva do dia em cinco momentos",
    "Taxa (% a.a.) por vencimento, contratos com 500 negócios ou mais. Cada ponto é o último negócio até o horário.",
  );
  const MOM = [
    ["Abertura", null],
    ["12:00", "12:00"],
    ["14:00", "14:00"],
    ["16:00", "16:00"],
    ["Fechamento", null],
  ];
  legenda(
    s1,
    MOM.map(([n], i) => [n, estilo(i)]),
  );
  const gr = b.grade[d],
    liq = r.filter((x) => x.negocios >= 500);
  linhas(areaGrafico(s1), {
    fx: d3.utcFormat("%Y"),
    fy: f2,
    fTip: (v) => f3(v) + "%",
    aria: `Curva DI1 em cinco momentos de ${fd(d)}`,
    series: MOM.map(([nome, h], i) => ({
      nome,
      ...estilo(i),
      pontos: true,
      pts: liq
        .map((x) => {
          let t = nome === "Abertura" ? x.abertura : nome === "Fechamento" ? x.ultimo : null;
          if (h && gr && gr.c[x.contrato]) {
            const k = gr.t.indexOf(h);
            if (k >= 0) t = gr.c[x.contrato][k];
          }
          return t == null ? null : {x: pData(x.vencimento), y: t, c: x.contrato};
        })
        .filter(Boolean),
    })),
    tituloTip: (xv) => {
      const x = liq.find((o) => +pData(o.vencimento) === xv);
      return x ? rotFut(x.contrato, x.vencimento) : "";
    },
  });
}

// Movimento dos vértices no período.
function di1Movimento({d, b, cs}) {
  // movimento intradiário
  const s2 = secao(
    "Movimento dos vértices",
    "Escolha os contratos e o período. Num único pregão, um ponto a cada 5 minutos; em períodos maiores, a página reduz a quantidade de pontos. Contratos com 100 negócios ou mais na data escolhida.",
  );
  const ultAno = () => {
    const m = new Map();
    cs.forEach((x) => m.set(x.vencimento.slice(0, 4), x.contrato));
    return new Set(m.values());
  };
  // padrão com no máximo 6 linhas, só os vencimentos de janeiro, os mais negociados (1, 2, 3, 5, 7 e 10 anos à frente): com 11 contratos as cores se repetem e o gráfico vira um novelo
  const principais = () => {
    const m = new Map();
    cs.filter((x) => x.vencimento.slice(5, 7) === "01").forEach((x) => m.set(+x.vencimento.slice(0, 4), x.contrato));
    const y0 = Math.min(...m.keys());
    return new Set([0, 1, 2, 4, 6, 9].map((k) => m.get(y0 + k)).filter(Boolean));
  };
  const est = ESTADO.di1mov;
  if (!est.sel) est.sel = principais();
  let redesenhar = () => {};
  seletorVertices(
    s2,
    cs.map((x) => ({id: x.contrato, rotulo: rotFut(x.contrato, x.vencimento)})),
    est,
    [
      ["Principais", principais],
      ["Último de cada ano", ultAno],
      ["Janeiros", () => new Set(cs.filter((x) => x.vencimento.slice(5, 7) === "01").map((x) => x.contrato))],
      ["Todos", () => new Set(cs.map((x) => x.contrato))],
      ["Limpar", () => new Set()],
    ],
    () => redesenhar(),
  );
  redesenhar = movimentoPeriodo(s2, b, "DI1", est, d, cs);
  redesenhar();
}

// Curva de fechamento: comparação entre pregões.
function di1Comparacao({d, b}) {
  // comparação entre pregões
  // o mesmo conjunto de contratos nas quatro datas: entra quem teve 500 negócios ou mais em alguma delas;
  // em cada data o ponto só aparece com 20 negócios ou mais (com menos, o último negócio pode estar velho)
  const s3 = secao(
    "Curva de fechamento: comparação entre pregões",
    "Último negócio dos mesmos contratos nas datas comparadas: entram os que tiveram 500 negócios ou mais em alguma delas. Num pregão com menos de 20 negócios no contrato, o ponto não aparece. Passe o mouse para ver quantos negócios houve.",
  );
  const est3c = (ESTADO.di1Cmp ||= {d: "padrao"});
  if (est3c.d !== "padrao" && !(est3c.d < d && b.datas.includes(est3c.d))) est3c.d = "padrao";
  const leg3 = el("div"),
    g3 = el("div", {class: "grafico"});
  const des3 = () => {
    const nomes = {0: "Data escolhida", 1: "1 pregão antes", 5: "5 pregões antes", 20: "20 pregões antes"};
    const alvos =
      est3c.d === "padrao"
        ? [
            [d, 0],
            [anteriorEm(b.datas, d, 1), 1],
            [anteriorEm(b.datas, d, 5), 5],
            [anteriorEm(b.datas, d, 20), 20],
          ].filter(([x]) => x)
        : [
            [d, 0],
            [est3c.d, "c"],
          ];
    const nome = (k) => (k === "c" ? "Comparação" : nomes[k]);
    const est3 =
      alvos.length === 2
        ? [{cor: COR[0]}, {cor: CINZA, tracejada: true}]
        : [{cor: COR[0]}, {cor: COR[1]}, {cor: COR[2]}, {cor: CINZA, tracejada: true}];
    const liq3 = new Set(
      alvos.flatMap(([x]) =>
        futDia(b, x)
          .filter((o) => o.negocios >= 500)
          .map((o) => o.contrato),
      ),
    );
    const ser3 = alvos.map(([x, k], i) => ({
      nome: `${nome(k)} (${fdc(x)})`,
      ...est3[i],
      pontos: true,
      pts: futDia(b, x)
        .filter((o) => liq3.has(o.contrato) && o.negocios >= 20)
        .map((o) => ({x: pData(o.vencimento), y: o.ultimo, c: o.contrato, v: o.vencimento, n: o.negocios})),
    }));
    leg3.replaceChildren();
    legenda(
      leg3,
      ser3.map((s) => [s.nome, s]),
    );
    g3.replaceChildren();
    linhas(g3, {
      fx: d3.utcFormat("%Y"),
      fy: f2,
      fTip: (v) => f3(v) + "%",
      aria: "Curva DI1 de fechamento em várias datas",
      series: ser3,
      tituloTip: (xv, aqui) => (aqui.length ? rotFut(aqui[0].p.c, aqui[0].p.v) : ""),
      extraTip: (xv) =>
        ser3
          .map((s) => {
            const p = s.pts.find((o) => +o.x === xv);
            return p ? [`Negócios em ${s.nome.split("(")[1].replace(")", "")}`, fInt(p.n)] : null;
          })
          .filter(Boolean),
    });
  };
  const ctl3 = compararCom(
    b.datas,
    d,
    est3c.d,
    (v) => {
      est3c.d = v;
      des3();
    },
    ["padrao", "1, 5 e 20 pregões antes"],
  );
  if (ctl3) s3.appendChild(ctl3);
  s3.append(leg3, g3);
  des3();
}

// Quanto cada vencimento andou, em bps.
function di1Variacao({d, b, r}) {
  // quanto cada vencimento andou (estação de trabalho, 16/12/2026): barras em bps e tabela ordenável, só com taxas negociadas nas duas datas, sem interpolar

  const sV = secao(
    "Quanto cada vencimento andou (bps)",
    "Último negócio na data escolhida menos o da data de comparação, para os mesmos contratos. Entram só os contratos com 20 negócios ou mais nas duas datas; nada é interpolado.",
  );
  const estV = (ESTADO.di1var ||= {});
  if (!(estV.d < d && b.datas.includes(estV.d))) estV.d = anteriorEm(b.datas, d) || "";
  const ctlV = compararCom(b.datas, d, estV.d, (v) => {
    estV.d = v;
    desenhaV();
  });
  if (ctlV) sV.appendChild(ctlV);
  const corpo = el("div");
  sV.appendChild(corpo);
  const desenhaV = () => {
    corpo.replaceChildren();
    const dc = estV.d;
    if (!dc) {
      corpo.appendChild(el("p", {class: "nota", text: "Sem pregão anterior para comparar."}));
      return;
    }
    const antes = new Map(
      futDia(b, dc)
        .filter((o) => o.negocios >= 20)
        .map((o) => [o.contrato, o]),
    );
    const L = r
      .filter((o) => o.negocios >= 20 && antes.has(o.contrato) && o.ultimo != null && antes.get(o.contrato).ultimo != null)
      .sort((x, y) => x.vencimento.localeCompare(y.vencimento))
      .map((o) => {
        const p = antes.get(o.contrato);
        return {o, p, dv: bps(o.ultimo, p.ultimo)};
      });
    if (!L.length) {
      corpo.appendChild(el("p", {class: "nota", text: "Nenhum contrato teve 20 negócios ou mais nas duas datas."}));
      return;
    }
    corpo.appendChild(
      el("p", {
        class: "sub",
        text: `${fd(d)} contra ${fd(dc)}. Azul: a taxa subiu; laranja: a taxa caiu. A cor indica só a direção, não se o movimento é bom ou ruim.`,
      }),
    );
    barrasDesvio(
      corpo,
      L.map(({o, p, dv}) => ({
        rot: rotFut(o.contrato, o.vencimento),
        v: dv,
        cor: dv >= 0 ? SOBE : DESCE,
        txt: fBps(dv) + " bps",
        titulo: `${rotFut(o.contrato, o.vencimento)}: ${f3(p.ultimo)}% em ${fd(dc)} e ${f3(o.ultimo)}% em ${fd(d)}`,
      })),
      {fx: (v) => fBps(v), aria: `Variação em bps de cada vencimento do DI1 entre ${fd(dc)} e ${fd(d)}`},
    );
    tabela(
      corpo,
      ["Contrato", "Vencimento", `Taxa em ${fdc(d)} (% a.a.)`, `Taxa em ${fdc(dc)} (% a.a.)`, "Diferença (bps)", "Negócios no dia"],
      L.map(({o, p, dv}) => [rotFut(o.contrato, o.vencimento), fd(o.vencimento), f3(o.ultimo), f3(p.ultimo), fBps(dv), fInt(o.negocios)]),
    );
    tabelasOrdenaveis();
  };
  desenhaV();
  explica(
    sV,
    "cada barra é um vencimento do DI1, do mais curto (em cima) ao mais longo. O tamanho é quanto a taxa do último negócio mudou entre as duas datas, em pontos-base (100 bps = 1 ponto percentual). A tabela tem os mesmos números e ordena por qualquer coluna; o menu da seção baixa a tabela em CSV e abre a tela cheia.",
    "mostra que parte da curva mais se mexeu: quando os curtos andam mais, o mercado está revendo a Selic dos próximos meses; quando os longos andam mais, pesam o risco fiscal e os juros lá fora.",
  );
}

// Curva DI1 ao longo do tempo (animação).
function di1NoTempo({d, b}) {
  // curva ao longo do tempo
  const sAn = secao(
    "Curva DI1 ao longo do tempo",
    "Pregão a pregão: a curva de fechamento de cada dia. Hora a hora: escolha um pregão e veja a curva se formar a cada 5 minutos desde a abertura (só nos pregões com dados intradiários). Contratos com 500 negócios ou mais no pregão.",
  );
  const liqDia = (z) => futDia(b, z).filter((o) => o.negocios >= 500);
  curvaAnimada(sAn, b.datas.filter((z) => z <= d).slice(-250), (z) => liqDia(z).map((o) => ({x: pData(o.vencimento), y: o.ultimo})), {
    est: ((ESTADO.anim ||= {}).di1 ||= {}),
    intradia: {
      datas: Object.keys(b.grade || {}).sort(),
      horas: (z) => (b.grade[z] || {}).t || [],
      curvaHora: (z, k) => {
        const gz = b.grade[z];
        return liqDia(z).map((o) => ({x: pData(o.vencimento), y: gz.c[o.contrato] ? gz.c[o.contrato][k] : null}));
      },
      ref: (z) => {
        const za = anteriorEm(b.datas, z);
        if (!za) return {};
        const cs0 = new Set(liqDia(z).map((o) => o.contrato));
        return {
          nome: `Fechamento de ${fdc(za)}`,
          pts: futDia(b, za)
            .filter((o) => cs0.has(o.contrato))
            .map((o) => ({x: pData(o.vencimento), y: o.ultimo})),
        };
      },
    },
    linhas: {
      fx: d3.utcFormat("%Y"),
      fy: f2,
      fTip: (v) => f3(v) + "%",
      aria: "Curva DI1 ao longo do tempo",
      tituloTip: (xv) => "Vencimento " + d3.utcFormat("%m/%Y")(new Date(xv)),
    },
  });
}

// Variação diária por vértice.
function di1MapaDeCalor({d, b, cs}) {
  // mapa de calor
  const sCal = secao(
    "Variação diária por vértice (bps)",
    "Último negócio do pregão menos o do pregão anterior, para os contratos de janeiro com 100 negócios ou mais.",
  );
  const diasCal = b.datas.filter((z) => z <= d).slice(-16);
  const jan = cs.filter((x) => x.vencimento.slice(5, 7) === "01");
  mapaCalor(
    sCal,
    jan.map((x) => ({
      rot: rotFut(x.contrato, x.vencimento),
      v: Object.fromEntries(
        diasCal.slice(1).map((z, i) => {
          const a = doDia(b, diasCal[i]).find((o) => o.contrato === x.contrato),
            c = doDia(b, z).find((o) => o.contrato === x.contrato);
          return [z, a && c ? bps(c.ultimo, a.ultimo) : null];
        }),
      ),
    })),
    diasCal.slice(1),
    {taxa: true, fimVisivel: true, legenda: LEG_TAXA},
  );
}

// Histórico de um contrato.
function di1Historico({d, b, ano, cs}) {
  // histórico
  const s4 = secao("Histórico de um vértice", "Último negócio de cada pregão (linha) e faixa entre a mínima e a máxima do dia.");
  const padrao = `DI1F${String((ano + 3) % 100).padStart(2, "0")}`;
  const ops = cs.map((x) => [x.contrato, rotFut(x.contrato, x.vencimento)]);
  const g4 = el("div", {class: "grafico"});
  const hist = (c) => {
    const pts = b.rows
      .filter((x) => x.contrato === c)
      .map((x) => ({x: pData(x.data), y: x.ultimo, lo: x.minima, hi: x.maxima, n: x.negocios}));
    linhas(g4, {
      fx: d3.utcFormat("%d/%m"),
      fy: f2,
      H: 320,
      destaque: pData(d),
      aria: `Histórico diário do ${c}`,
      nx: (W) => Math.min(pts.length, W < 600 ? 5 : 10),
      banda: pts.map((p) => ({x: p.x, lo: p.lo, hi: p.hi})),
      series: [{nome: "Último", cor: COR[0], pontos: true, pts}],
      fTip: (v) => f3(v) + "%",
      tituloTip: (xv) => `${c} · ${fData(new Date(xv))}`,
      extraTip: (xv) => {
        const p = pts.find((o) => +o.x === xv);
        return p
          ? [
              ["Mínima", f3(p.lo) + "%"],
              ["Máxima", f3(p.hi) + "%"],
              ["Negócios", fInt(p.n)],
            ]
          : [];
      },
    });
  };
  selectEm(s4, "Contrato", ops, ops.some(([c]) => c === padrao) ? padrao : (ops[0] || [""])[0], hist);
  s4.appendChild(g4);
  if (ops.length) hist(ops.some(([c]) => c === padrao) ? padrao : ops[0][0]);
}

// Resumo do pregão por contrato.
function di1Tabela({r, ant}) {
  // tabela
  const s5 = secao(
    "Resumo do pregão por contrato",
    "Taxas em % a.a. Abre com o essencial: último negócio, variação contra o pregão anterior e negócios, dos quatro primeiros vencimentos e dos de janeiro, com 100 negócios ou mais. Var. no dia = último − primeiro negócio. Var. vs. anterior = último do pregão − último do pregão anterior.",
  );
  tabelaEnxuta(
    s5,
    [
      "Contrato",
      "Vencimento",
      "Abertura",
      "Mínima",
      "Máxima",
      "Último",
      "Var. no dia (bps)",
      "Var. vs. anterior (bps)",
      "Preço médio",
      "Negócios",
      "Contratos",
    ],
    r.map((x) => [
      x.contrato,
      fd(x.vencimento),
      f3(x.abertura),
      f3(x.minima),
      f3(x.maxima),
      f3(x.ultimo),
      fBps(x.var_bps),
      fmtBps(ant.get(x.contrato) ? bps(x.ultimo, ant.get(x.contrato).ultimo) : null),
      f3(x.vwap),
      fInt(x.negocios),
      fInt(x.contratos),
    ]),
    {
      base: [0, 1, 5, 7, 9],
      filtro: (i) => r[i].negocios >= 100 && (i < 4 || r[i].vencimento.slice(5, 7) === "01"),
      rotFiltro: "contratos com menos de 100 negócios e, depois dos quatro primeiros vencimentos, os que não vencem em janeiro",
      est: (ESTADO.tabDI1 ||= {}),
    },
  );
}
