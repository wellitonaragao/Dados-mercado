// ============================================================ visão NTN-B e DAP

// O que mais de uma seção desta aba usa.
function ntnbComum(d) {
  const n = B.ntnb,
    p = B.dap;
  const tit = doDia(n, d)
    .slice()
    .sort((a, b) => (a.vencimento < b.vencimento ? -1 : 1));
  const dAntN = anteriorEm(n.datas, d) || n.datas.filter((x) => x < d).pop() || null;
  const antN = new Map(doDia(n, dAntN).map((x) => [x.vencimento, x]));
  const dap = futDia(p, d),
    dapV = new Map(dap.map((x) => [x.vencimento, x]));
  const ano = +d.slice(0, 4);
  return {d, n, p, tit, dAntN, antN, dap, dapV, ano};
}

function visaoNTNB(d) {
  const comum = ntnbComum(d);
  ntnbCartoes(comum);
  ntnbCurva(comum);
  ntnbNoTempo(comum);
  ntnbDap(comum);
  ntnbMapaDeCalor(comum);
  ntnbHistorico(comum);
  ntnbTabela(comum);
  ntnbTabelaDap(comum);
}

// Cartões do alto da aba.
function ntnbCartoes({d, n, tit, dAntN, antN, ano}) {
  if (!tit.length) return;
  const escolhidos = [3, 5, 10, 20, 30]
    .map((k) => d3.least(tit, (x) => Math.abs(+x.vencimento.slice(0, 4) - (ano + k))))
    .filter((x, i, a) => x && a.indexOf(x) === i);
  cartoes(
    escolhidos.map((x) => ({
      rot: rotNTNB(x.vencimento),
      val: f2(x.tx_indicativa) + "%",
      var: antN.get(x.vencimento)
        ? `${fBps(bps(x.tx_indicativa, antN.get(x.vencimento).tx_indicativa))} bps vs. ${fdc(dAntN)}`
        : "taxa indicativa ANBIMA",
      serie: n.rows
        .filter((o) => o.vencimento === x.vencimento && o.data <= d)
        .map((o) => o.tx_indicativa)
        .slice(-20),
    })),
  );
}

// Curva de NTN-B: taxa indicativa e comparação entre datas.
function ntnbCurva({d, n, tit, dAntN, dapV}) {
  // curva NTN-B
  const s1 = secao(
    "Curva de NTN-B: taxa indicativa ANBIMA",
    "Taxa indicativa (% a.a.) por vencimento, intervalo indicativo da ANBIMA (faixa) e o último negócio do DAP com o mesmo vencimento (pontos)." +
      NOTA_CURTO,
  );
  const estN = (ESTADO.ntnbCmp ||= {});
  if (!(estN.d < d && n.datas.includes(estN.d))) estN.d = dAntN;
  const leg1 = el("div"),
    g1 = el("div", {class: "grafico"}),
    rDif = el("p", {class: "sub"}),
    gDif = el("div", {class: "grafico"});
  const ctlN = compararCom(n.datas, d, estN.d, (v) => {
    estN.d = v;
    desN();
  });
  if (ctlN) s1.appendChild(ctlN);
  s1.append(leg1, g1, rDif, gDif);
  const desN = () => {
    const dCmp = estN.d;
    const ser1 = [
      {
        nome: `Indicativa (${fdc(d)})`,
        cor: COR[0],
        pontos: true,
        pts: tit.map((x) => ({x: pData(x.vencimento), y: x.tx_indicativa, v: x.vencimento})),
      },
      dCmp
        ? {
            nome: `Indicativa (${fdc(dCmp)})`,
            cor: CINZA,
            tracejada: true,
            pts: doDia(n, dCmp).map((x) => ({x: pData(x.vencimento), y: x.tx_indicativa, v: x.vencimento})),
          }
        : null,
      {
        nome: "DAP – último negócio",
        cor: COR[1],
        soPontos: true,
        pts: tit
          .filter((x) => dapV.has(x.vencimento) && dapV.get(x.vencimento).negocios >= 10)
          .map((x) => ({x: pData(x.vencimento), y: dapV.get(x.vencimento).ultimo, v: x.vencimento})),
      },
    ]
      .filter(Boolean)
      .map((o) => ({...o, pts: semCurto(o.pts, d)}));
    leg1.replaceChildren();
    legenda(leg1, [...ser1.map((s) => [s.nome, s]), ["Intervalo indicativo", {faixa: true}]]);
    g1.replaceChildren();
    linhas(g1, {
      ultimo: false,
      fx: d3.utcFormat("%Y"),
      fy: f2,
      fTip: (v) => f4(v) + "%",
      aria: `Curva de NTN-B em ${fd(d)}`,
      vazio: "Sem taxas da ANBIMA para esta data (a ANBIMA só tem dados a partir de 26/11/2026).",
      banda: semCurto(
        tit.map((x) => ({x: pData(x.vencimento), lo: x.int_inf_d0, hi: x.int_sup_d0})),
        d,
      ),
      series: tit.length ? ser1 : [],
      tituloTip: (xv) => {
        const x = tit.find((o) => +pData(o.vencimento) === xv);
        return x ? rotNTNB(x.vencimento) : fData(new Date(xv));
      },
      extraTip: (xv) => {
        const x = tit.find((o) => +pData(o.vencimento) === xv);
        return x
          ? [
              ...(x.int_inf_d0 != null ? [["Intervalo", `${f2(x.int_inf_d0)} – ${f2(x.int_sup_d0)}`]] : []),
              ["PU", "R$ " + f6(x.pu)],
              ...(x.duration_anos != null ? [["Duration", L.format(",.2f")(x.duration_anos) + " anos"]] : []),
            ]
          : [];
      },
    });
    rDif.hidden = gDif.hidden = !dCmp || !tit.length;
    if (!rDif.hidden) {
      rDif.textContent = `Quanto cada vencimento andou de ${fd(dCmp)} a ${fd(d)}, em pontos-base (azul subiu, laranja caiu)`;
      colunasDif(gDif, ser1[0].pts, ser1[1].pts, {
        fx: d3.utcFormat("%Y"),
        aria: `Variação da taxa das NTN-B entre ${fd(dCmp)} e ${fd(d)}`,
        tituloTip: (xv) => {
          const x = tit.find((o) => +pData(o.vencimento) === xv);
          return x ? rotNTNB(x.vencimento) : fData(new Date(xv));
        },
      });
    }
  };
  desN();
}

// Curva de NTN-B ao longo do tempo (animação).
function ntnbNoTempo({d, n}) {
  // curva ao longo do tempo
  const sAn = secao(
    "Curva de NTN-B ao longo do tempo",
    "Aperte Reproduzir para ver a taxa indicativa da ANBIMA mudar dia a dia, ou arraste a barra até uma data.",
  );
  curvaAnimada(
    sAn,
    n.datas.filter((z) => z <= d).slice(-250),
    (z) =>
      semCurto(
        doDia(n, z).map((x) => ({x: pData(x.vencimento), y: x.tx_indicativa})),
        d,
      ),
    {
      est: ((ESTADO.anim ||= {}).ntnb ||= {}),
      linhas: {
        fx: d3.utcFormat("%Y"),
        fy: f2,
        fTip: (v) => f4(v) + "%",
        aria: "Curva de NTN-B ao longo do tempo",
        tituloTip: (xv) => "Vencimento " + d3.utcFormat("%m/%Y")(new Date(xv)),
      },
    },
  );
}

// Movimento do DAP (cupom de IPCA).
function ntnbDap({d, p, dap}) {
  // DAP intradiário
  const s2 = secao(
    "Movimento do DAP (cupom de IPCA)",
    "O DAP é o equivalente negociado em bolsa da NTN-B e vence no dia 15 do mês, como ela. Escolha os contratos e o período; contratos com 20 negócios ou mais na data.",
  );
  const cs = dap.filter((x) => x.negocios >= 20);
  const est = ESTADO.dapmov;
  if (!est.sel) est.sel = new Set(cs.map((x) => x.contrato));
  let redesenhar = () => {};
  seletorVertices(
    s2,
    cs.map((x) => ({id: x.contrato, rotulo: rotFut(x.contrato, x.vencimento)})),
    est,
    [
      ["Todos", () => new Set(cs.map((x) => x.contrato))],
      ["Limpar", () => new Set()],
    ],
    () => redesenhar(),
  );
  if (cs.length && p.datas.includes(d)) {
    redesenhar = movimentoPeriodo(s2, p, "DAP", est, d, cs);
    redesenhar();
  } else {
    const g2 = areaGrafico(s2);
    vazio(g2, "Sem negócios de DAP nesta data.");
  }
}

// Variação diária por título.
function ntnbMapaDeCalor({d, n, tit}) {
  // mapa de calor NTN-B
  const sCal = secao("Variação diária da taxa indicativa (bps)", "Taxa indicativa ANBIMA do dia menos a do dia anterior, por vencimento.");
  const diasN = n.datas.filter((z) => z <= d).slice(-16);
  mapaCalor(
    sCal,
    tit.map((x) => ({
      rot: rotNTNB(x.vencimento),
      v: Object.fromEntries(
        diasN.slice(1).map((z, i) => {
          const a = doDia(n, diasN[i]).find((o) => o.vencimento === x.vencimento),
            c = doDia(n, z).find((o) => o.vencimento === x.vencimento);
          return [z, a && c ? bps(c.tx_indicativa, a.tx_indicativa) : null];
        }),
      ),
    })),
    diasN.slice(1),
    {taxa: true, fimVisivel: true, legenda: LEG_TAXA},
  );
}

// Histórico das NTN-B.
function ntnbHistorico({d, n, tit, ano}) {
  // histórico das NTN-B
  const s3 = secao(
    "Histórico das NTN-B",
    "Taxa indicativa, PU ou duration de cada título ao longo do tempo. Desde 26/11/2026, dados da ANBIMA; antes disso, série importada de planilha (diária nos últimos 3 anos e semanal antes, na página).",
  );
  const estH = ESTADO.ntnbHist;
  const vencsDia = Array.from(new Set(tit.map((x) => x.vencimento))).sort();
  const vencs = vencsDia.length ? vencsDia : Array.from(new Set(n.rows.filter((x) => x.data <= d).map((x) => x.vencimento))).sort();
  const perto = (k) => d3.least(vencs, (v) => Math.abs(+v.slice(0, 4) - (ano + k)));
  const padraoH = () => new Set([perto(3), perto(10), perto(20), perto(30)].filter(Boolean));
  if (!estH.sel) estH.sel = padraoH();
  let redesH = () => {};
  seletorVertices(
    s3,
    vencs.map((v) => ({id: v, rotulo: rotNTNB(v)})),
    estH,
    [
      ["Padrão", padraoH],
      ["Até 5 anos", () => new Set(vencs.filter((v) => +v.slice(0, 4) <= ano + 5))],
      ["Mais de 10 anos", () => new Set(vencs.filter((v) => +v.slice(0, 4) > ano + 10))],
      ["Todas", () => new Set(vencs)],
      ["Limpar", () => new Set()],
    ],
    () => redesH(),
  );
  const serieN = (v) => n.rows.filter((x) => x.vencimento === v);
  const bar = barraPeriodo(
    s3,
    estH,
    n.datas,
    d,
    () => redesH(),
    () => {
      const ini = [...estH.sel].map((v) => (serieN(v)[0] || {}).data).filter(Boolean);
      return ini.length ? ini.sort().pop() : null;
    },
    "Começa na data em que todas as NTN-B marcadas já tinham taxa",
  );
  if (!estH.metrica) estH.metrica = "tx_indicativa";
  const MET = {
    tx_indicativa: ["Taxa indicativa (% a.a.)", f2, (v) => f4(v) + "%"],
    pu: ["PU (R$)", (v) => L.format(",.0f")(v), (v) => "R$ " + f6(v)],
    duration_anos: ["Duration (anos)", (v) => L.format(",.1f")(v), (v) => L.format(",.2f")(v) + " anos"],
  };
  s3.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      grupoOpcoes(
        Object.entries(MET).map(([k, v]) => [k, v[0]]),
        estH.metrica,
        (v) => {
          estH.metrica = v;
          redesH();
        },
      ),
    ),
  );
  const g3 = el("div", {class: "grafico"});
  s3.appendChild(g3);
  redesH = () => {
    bar.aplicar();
    const m = MET[estH.metrica];
    const dados = vencs
      .filter((v) => estH.sel.has(v))
      .map((v, i) => {
        let rows = serieN(v).filter((x) => x.data >= estH.de && x.data <= estH.ate && x[estH.metrica] != null);
        if (rows.length > 700) {
          const sem = d3.group(rows, (o) => +d3.utcMonday.floor(pData(o.data)));
          rows = Array.from(sem.values()).map((z) => z[z.length - 1]);
        }
        return {nome: rotNTNB(v), ...estilo(i), largura: 1.8, pts: rows.map((x) => ({x: pData(x.data), y: x[estH.metrica]}))};
      });
    const nMax = d3.max(dados, (s) => s.pts.length) || 1;
    linhas(g3, {
      fx: estH.ate.slice(0, 4) - estH.de.slice(0, 4) >= 2 ? d3.utcFormat("%Y") : d3.utcFormat("%d/%m/%y"),
      nx: (W) => Math.min(nMax, W < 600 ? 5 : 8),
      fy: m[1],
      fTip: m[2],
      H: 340,
      series: dados,
      aria: "Histórico das NTN-B selecionadas",
      vazio: "Marque ao menos um título ou escolha um período com dados.",
      tituloTip: (xv) => fData(new Date(xv)),
    });
  };
  redesH();
}

// Taxas indicativas da ANBIMA.
function ntnbTabela({tit, dAntN, antN, dapV}) {
  // tabelas
  const s4 = secao(
    "NTN-B – taxas ANBIMA",
    `Taxas em % a.a. Abre com taxa indicativa, variação, duration e a diferença para o DAP; "Todas as colunas" mostra compra, venda, PU e intervalo. Var. = taxa indicativa − taxa indicativa de ${dAntN ? fd(dAntN) : "–"}. DAP − NTN-B = último negócio do DAP − taxa indicativa.`,
  );
  if (tit.length)
    tabelaEnxuta(
      s4,
      [
        "Vencimento",
        "Tx. compra",
        "Tx. venda",
        "Tx. indicativa",
        "PU (R$)",
        "Duration (anos)",
        "Intervalo mín.",
        "Intervalo máx.",
        "Var. (bps)",
        "DAP último",
        "DAP − NTN-B (bps)",
      ],
      tit.map((x) => {
        const dd = dapV.get(x.vencimento),
          a = antN.get(x.vencimento);
        const nz = (f, v) => (v == null ? "–" : f(v));
        return [
          fd(x.vencimento),
          nz(f4, x.tx_compra),
          nz(f4, x.tx_venda),
          f4(x.tx_indicativa),
          f6(x.pu),
          nz((v) => L.format(",.2f")(v), x.duration_anos),
          nz(f4, x.int_inf_d0),
          nz(f4, x.int_sup_d0),
          fmtBps(a ? bps(x.tx_indicativa, a.tx_indicativa) : null),
          dd ? f3(dd.ultimo) : "–",
          fmtBps(dd ? bps(dd.ultimo, x.tx_indicativa) : null),
        ];
      }),
      {base: [0, 3, 8, 5, 10], est: (ESTADO.tabNTNB ||= {})},
    );
  else s4.appendChild(el("div", {class: "vazio", text: "Sem taxas da ANBIMA para esta data."}));
}

// DAP: resumo do pregão.
function ntnbTabelaDap({dap}) {
  const s5 = secao(
    "DAP – resumo do pregão",
    "Taxas em % a.a. Abre com último negócio, variação no dia e negócios dos contratos com 10 negócios ou mais. Var. no dia = último − primeiro negócio.",
  );
  if (dap.length)
    tabelaEnxuta(
      s5,
      ["Contrato", "Vencimento", "Abertura", "Mínima", "Máxima", "Último", "Var. no dia (bps)", "Preço médio", "Negócios", "Contratos"],
      dap.map((x) => [
        x.contrato,
        fd(x.vencimento),
        f3(x.abertura),
        f3(x.minima),
        f3(x.maxima),
        f3(x.ultimo),
        fBps(x.var_bps),
        f3(x.vwap),
        fInt(x.negocios),
        fInt(x.contratos),
      ]),
      {
        base: [0, 1, 5, 6, 8],
        filtro: (i) => dap[i].negocios >= 10,
        rotFiltro: "contratos com menos de 10 negócios no dia",
        est: (ESTADO.tabDAP ||= {}),
      },
    );
  else s5.appendChild(el("div", {class: "vazio", text: "Sem negócios de DAP nesta data."}));
}
