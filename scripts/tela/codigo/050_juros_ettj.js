// ============================================================ visão ETTJ

// O que mais de uma seção desta aba usa.
function ettjComum(d) {
  const e = B.ettj,
    h = B.ettj12;
  const dRef = e.datas.filter((x) => x <= d).pop() || null; // último fechamento publicado até a data
  const curva = doDia(e, dRef)
    .slice()
    .sort((a, b) => a.dias_uteis - b.dias_uteis);
  const dAnt = dRef ? anteriorEm(e.datas, dRef) : null;
  const aviso = dRef && dRef !== d ? ` O fechamento de ${fd(d)} ainda não foi publicado; mostrando o de ${fd(dRef)}.` : "";
  const ant = new Map(doDia(e, dAnt).map((x) => [x.dias_uteis, x]));
  const ponto = (du) => curva.find((x) => x.dias_uteis === du);
  const itens = [
    ["Real 3 anos", 756, "real"],
    ["Real 5 anos", 1260, "real"],
    ["Real 10 anos", 2520, "real"],
    ["Nominal 5 anos", 1260, "nominal"],
    ["Implícita 5 anos", 1260, "implicita"],
  ];

  const anos = (du) => du / 252,
    semRuido = (k, pts) => (k === "nominal" ? pts : semCurto(pts));
  return {d, e, h, dRef, curva, dAnt, aviso, ant, ponto, itens, anos, semRuido};
}

function visaoETTJ(d) {
  const comum = ettjComum(d);
  ettjCartoes(comum);
  ettjFechamento(comum);
  ettjNoTempo(comum);
  ettj12h(comum);
  ettjComparacao(comum);
  ettjVertices(comum);
}

// Cartões do alto da aba.
function ettjCartoes({e, dRef, curva, dAnt, ant, ponto, itens}) {
  if (curva.length)
    cartoes(
      itens
        .map(([rot, du, k]) => {
          const x = ponto(du),
            a = ant.get(du);
          return x && x[k] != null
            ? {
                rot,
                val: f2(x[k]) + "%",
                var: a ? `${fBps(bps(x[k], a[k]))} bps vs. ${fdc(dAnt)}` : "",
                serie: e.datas
                  .filter((z) => z <= dRef)
                  .slice(-20)
                  .map((z) => (doDia(e, z).find((o) => o.dias_uteis === du) || {})[k]),
              }
            : null;
        })
        .filter(Boolean),
    );
}

// Curvas de fechamento: real, nominal e implícita.
function ettjFechamento({dRef, curva, aviso, anos, semRuido}) {
  const s1 = secao(
    `Curvas de fechamento${dRef ? " – " + fd(dRef) : ""}`,
    "Taxas zero-cupom (% a.a., base 252) por prazo em anos. A ANBIMA publica a curva nominal e a inflação implícita até 10 anos; quando ela para antes, por falta de título prefixado desse prazo, o ponto de 10 anos sai dos parâmetros da própria curva." +
      NOTA_CURTO +
      aviso,
  );
  const ser1 = [
    ["Real (IPCA)", "real", 0],
    ["Nominal (pré)", "nominal", 1],
    ["Inflação implícita", "implicita", 2],
  ].map(([nome, k, i]) => ({
    nome,
    cor: COR[i],
    pts: semRuido(
      k,
      curva.filter((x) => x[k] != null).map((x) => ({x: anos(x.dias_uteis), y: x[k]})),
    ),
  }));
  legenda(
    s1,
    ser1.map((s) => [s.nome, s]),
  );
  linhas(areaGrafico(s1), {
    tipoX: "linear",
    fx: (v) => fAnos(v),
    fy: f2,
    fTip: (v) => f4(v) + "%",
    aria: `ETTJ ANBIMA de ${dRef ? fd(dRef) : ""}`,
    vazio: "A ETTJ de fechamento desta data ainda não foi publicada (a ANBIMA divulga à noite).",
    series: ser1,
    tituloTip: (xv) => `${fAnos(xv)} anos (${fInt(Math.round(xv * 252))} d.u.)`,
  });
}

// Curva ao longo do tempo (animação).
function ettjNoTempo({d, e, anos, semRuido}) {
  // curva ao longo do tempo
  const sAn = secao(
    "Curva ANBIMA ao longo do tempo",
    "Aperte Reproduzir para ver a curva de fechamento mudar dia a dia, ou arraste a barra até uma data.",
  );
  const estAn = ((ESTADO.anim ||= {}).ettj ||= {k: "real"}),
    boxAn = el("div");
  const montaAn = () => {
    boxAn.replaceChildren();
    curvaAnimada(
      boxAn,
      e.datas.filter((z) => z <= d).slice(-250),
      (z) =>
        semRuido(
          estAn.k,
          doDia(e, z)
            .filter((x) => x[estAn.k] != null)
            .map((x) => ({x: anos(x.dias_uteis), y: x[estAn.k]})),
        ),
      {
        est: estAn,
        linhas: {
          tipoX: "linear",
          fx: (v) => fAnos(v),
          fy: f2,
          fTip: (v) => f4(v) + "%",
          aria: "ETTJ ANBIMA ao longo do tempo",
          tituloTip: (xv) => `${fAnos(xv)} anos`,
        },
      },
    );
    icones();
  };
  selectEm(
    sAn,
    "Curva",
    [
      ["real", "Real (IPCA)"],
      ["nominal", "Nominal (pré)"],
      ["implicita", "Inflação implícita"],
    ],
    estAn.k,
    (k) => {
      estAn.k = k;
      montaAn();
    },
  );
  sAn.appendChild(boxAn);
  montaAn();
}

// Curva das 12h.
function ettj12h({d, h, dRef, curva, anos, semRuido}) {
  // 12h
  const s2 = secao(
    "Curva das 12h",
    "ETTJ intradiária publicada pela ANBIMA às 12h, comparada com o fechamento do dia anterior e, quando já publicado, com o fechamento do dia.",
  );
  const g2 = el("div", {class: "grafico"});
  const leg2 = el("div");
  const des12 = (c) => {
    const rows = doDia(h, d)
      .filter((x) => x.curva === c)
      .sort((a, b) => a.dias_uteis - b.dias_uteis);
    const k = c === "pre" ? "nominal" : "real";
    const ser = [
      {nome: "Fechamento anterior", cor: CINZA, tracejada: true, pts: rows.map((x) => ({x: anos(x.dias_uteis), y: x.fechamento_anterior}))},
      {nome: "12h", cor: COR[1], pontos: true, pts: rows.map((x) => ({x: anos(x.dias_uteis), y: x.taxa_12h}))},
      {
        nome: "Fechamento do dia",
        cor: COR[0],
        pts: dRef === d ? curva.filter((x) => x[k] != null).map((x) => ({x: anos(x.dias_uteis), y: x[k]})) : [],
      },
    ].map((o) => ({...o, pts: semRuido(k, o.pts)}));
    leg2.replaceChildren();
    legenda(
      leg2,
      ser.filter((s) => s.pts.length).map((s) => [s.nome, s]),
    );
    linhas(g2, {
      tipoX: "linear",
      fx: (v) => fAnos(v),
      fy: f2,
      fTip: (v) => f4(v) + "%",
      aria: "ETTJ das 12h",
      series: ser,
      vazio: "Sem curva das 12h para esta data.",
      tituloTip: (xv) => `${fAnos(xv)} anos`,
      extraTip: (xv) => {
        const r = rows.find((x) => anos(x.dias_uteis) === xv);
        return r ? [["12h − fech. anterior", fBps(bps(r.taxa_12h, r.fechamento_anterior)) + " bps"]] : [];
      },
    });
  };
  selectEm(
    s2,
    "Curva",
    [
      ["ipca", "Real (IPCA)"],
      ["pre", "Nominal (pré)"],
    ],
    "ipca",
    des12,
  );
  s2.append(leg2, g2);
  des12("ipca");
}

// Comparação entre datas.
function ettjComparacao({e, dRef, aviso, anos, semRuido}) {
  // comparação entre datas
  const s3 = secao(
    "Comparação entre datas",
    "Curva de fechamento na data escolhida e na data de comparação. As colunas mostram a diferença em cada prazo." + aviso,
  );
  const g3 = el("div", {class: "grafico"}),
    leg3 = el("div"),
    rDif = el("p", {class: "sub", text: "Diferença por prazo, em pontos-base (azul subiu, laranja caiu)"}),
    gDif = el("div", {class: "grafico"});
  const estE = (ESTADO.ettjCmp ||= {k: "real"});
  if (!(dRef && estE.d < dRef && e.datas.includes(estE.d))) estE.d = dRef ? anteriorEm(e.datas, dRef, 1) : null;
  const comp = (k) => {
    estE.k = k;
    const alvos = [dRef, estE.d].filter(Boolean),
      est = [{cor: COR[0]}, {cor: CINZA, tracejada: true}];
    const ser = alvos.map((x, i) => ({
      nome: fd(x),
      ...est[i],
      pts: semRuido(
        k,
        doDia(e, x)
          .filter((o) => o[k] != null)
          .map((o) => ({x: anos(o.dias_uteis), y: o[k]})),
      ),
    }));
    leg3.replaceChildren();
    legenda(
      leg3,
      ser.map((s) => [s.nome, s]),
    );
    linhas(g3, {
      tipoX: "linear",
      fx: (v) => fAnos(v),
      fy: f2,
      fTip: (v) => f4(v) + "%",
      aria: "ETTJ em várias datas",
      series: ser,
      tituloTip: (xv) => `${fAnos(xv)} anos`,
    });
    rDif.hidden = gDif.hidden = ser.length < 2;
    if (ser.length > 1)
      colunasDif(gDif, ser[0].pts, ser[1].pts, {
        tipoX: "linear",
        fx: (v) => fAnos(v),
        aria: "Diferença entre as curvas ANBIMA",
        tituloTip: (xv) => `${fAnos(xv)} anos`,
      });
  };
  selectEm(
    s3,
    "Curva",
    [
      ["real", "Real (IPCA)"],
      ["nominal", "Nominal (pré)"],
      ["implicita", "Inflação implícita"],
    ],
    estE.k,
    comp,
  );
  const ctlE = dRef
    ? compararCom(e.datas, dRef, estE.d, (v) => {
        estE.d = v;
        comp(estE.k);
      })
    : null;
  if (ctlE) s3.appendChild(ctlE);
  s3.append(leg3, g3, rDif, gDif);
  comp(estE.k);
}

// Taxa e variação por vértice.
function ettjVertices({d, e, dRef}) {
  // mapa de calor
  const sCal = secao("Variação diária por vértice (bps)", "Fechamento do dia menos o do dia anterior.");
  const sNiv = secao(
    "Taxa de fechamento por vértice (% a.a.)",
    "Taxa final de cada dia na ETTJ da ANBIMA. Cores iguais às da tabela de variação.",
  );
  const par = el("div", {class: "lado-a-lado"});
  conteudo.insertBefore(par, sCal);
  par.append(sCal, sNiv);
  const diasE = e.datas.filter((z) => z <= (dRef || d)).slice(-16);
  const defsE = [
    ["Real", "real", [252, 504, 756, 1260, 2520, 5040, 7560]],
    ["Nominal", "nominal", [252, 504, 756, 1260, 2520]],
    ["Implícita", "implicita", [252, 756, 1260, 2520]],
  ].flatMap(([nome, k, dus]) => dus.map((du) => ({nome, k, du})));
  const valE = (z, du, k) => {
    const o = doDia(e, z).find((x) => x.dias_uteis === du);
    return o && o[k] != null ? o[k] : null;
  };
  const varE = (i, z, du, k) => {
    const a = valE(diasE[i], du, k),
      c = valE(z, du, k);
    return a != null && c != null ? bps(c, a) : null;
  };
  const linhasE = defsE.map(({nome, k, du}) => ({
    rot: `${nome} ${fAnos(du / 252)}a`,
    v: Object.fromEntries(diasE.slice(1).map((z, i) => [z, varE(i, z, du, k)])),
  }));
  mapaCalor(sCal, linhasE, diasE.slice(1), {taxa: true, fimVisivel: true, legenda: LEG_TAXA});
  const linhasN = defsE.map(({nome, k, du}) => ({
    rot: `${nome} ${fAnos(du / 252)}a`,
    v: Object.fromEntries(diasE.slice(1).map((z) => [z, valE(z, du, k)])),
    cor: Object.fromEntries(diasE.slice(1).map((z, i) => [z, varE(i, z, du, k)])),
  }));
  mapaCalor(sNiv, linhasN, diasE.slice(1), {
    taxa: true,
    fimVisivel: true,
    fmt: (v) => f2(v),
    legenda: "Azul: a taxa subiu no dia. Laranja: caiu.",
  });
}
