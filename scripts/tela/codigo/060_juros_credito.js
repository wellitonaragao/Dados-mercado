// ============================================================ visão crédito
function visaoCredito(d) {
  const c = B.credito;
  const rows = doDia(c, d)
    .slice()
    .sort((a, b) => a.prazo_anos - b.prazo_anos);
  const dAnt = anteriorEm(c.datas, d);
  const ant = new Map(doDia(c, dAnt).map((x) => [x.prazo_anos, x]));
  const RAT = [
    ["AAA", "aaa", 0],
    ["AA", "aa", 1],
    ["A", "a", 2],
  ];
  const x5 = rows.find((x) => x.prazo_anos === 5),
    a5 = ant.get(5);
  if (x5)
    cartoes(
      RAT.map(([nome, k]) => ({
        rot: `Spread ${nome} – 5 anos`,
        val: f2(x5[k]) + "%",
        var: a5 ? `${fBps(bps(x5[k], a5[k]))} bps vs. ${fdc(dAnt)}` : "",
        serie: c.datas
          .filter((z) => z <= d)
          .slice(-20)
          .map((z) => (doDia(c, z).find((o) => o.prazo_anos === 5) || {})[k]),
      })),
    );

  const s1 = secao(
    "Spread de crédito por prazo",
    "Spread zero-cupom sobre a curva soberana (% a.a.), por rating, estimado pela ANBIMA a partir das debêntures que ela precifica. Tracejado: a data escolhida para comparar.",
  );
  // data de comparação escolhida pelo leitor (pedido de 17/12/2026); padrão: a data anterior publicada
  const estCr = ESTADO.crCmp || (ESTADO.crCmp = {});
  const antes = c.datas
    .filter((z) => z < d)
    .slice()
    .reverse();
  if (!antes.includes(estCr.d)) estCr.d = dAnt || "";
  const leg1 = el("div"),
    g1 = el("div", {class: "grafico"});
  const des1 = () => {
    const dc = estCr.d;
    const ser1 = [
      ...RAT.map(([nome, k, i]) => ({nome, cor: COR[i], pontos: true, pts: rows.map((x) => ({x: x.prazo_anos, y: x[k]}))})),
      ...(dc
        ? RAT.map(([nome, k, i]) => ({
            nome: `${nome} (${fdc(dc)})`,
            cor: COR[i],
            tracejada: true,
            largura: 1.2,
            pts: doDia(c, dc).map((x) => ({x: x.prazo_anos, y: x[k]})),
          }))
        : []),
    ];
    leg1.replaceChildren();
    legenda(leg1, [
      ...RAT.map(([n, , i]) => [n, {cor: COR[i]}]),
      ...(dc ? [[`Comparação (${fd(dc)})`, {cor: CINZA, tracejada: true}]] : []),
    ]);
    g1.replaceChildren();
    linhas(g1, {
      tipoX: "linear",
      fx: (v) => fAnos(v),
      fy: f2,
      fTip: (v) => f4(v) + "%",
      aria: `Curvas de crédito ANBIMA em ${fd(d)}` + (dc ? ` comparadas com ${fd(dc)}` : ""),
      series: ser1,
      vazio: "A curva de crédito desta data ainda não foi publicada.",
      tituloTip: (xv) => `${fAnos(xv)} anos`,
    });
  };
  const ctlCr = compararCom(c.datas, d, estCr.d, (v) => {
    estCr.d = v;
    des1();
  });
  if (ctlCr) s1.appendChild(ctlCr);
  s1.append(leg1, g1);
  des1();

  const s2 = secao("Histórico do spread", "Spread (% a.a.) de cada rating no prazo escolhido, dia a dia.");
  const prazos = Array.from(new Set(c.rows.map((x) => x.prazo_anos))).sort((a, b) => a - b);
  const g2 = el("div", {class: "grafico"});
  const hist = (pz) => {
    pz = +pz;
    linhas(g2, {
      fx: d3.utcFormat("%d/%m"),
      fy: f2,
      fTip: (v) => f4(v) + "%",
      H: 320,
      destaque: pData(d),
      aria: `Histórico do spread de crédito em ${pz} anos`,
      nx: (W) => Math.min(c.datas.length, W < 600 ? 5 : 10),
      series: RAT.map(([nome, k, i]) => ({
        nome,
        cor: COR[i],
        pontos: true,
        pts: c.rows.filter((x) => x.prazo_anos === pz).map((x) => ({x: pData(x.data), y: x[k]})),
      })),
      tituloTip: (xv) => `${fAnos(pz)} anos · ${fData(new Date(xv))}`,
    });
  };
  if (prazos.length) {
    selectEm(
      s2,
      "Prazo (anos)",
      prazos.map((v) => [String(v), fAnos(v)]),
      prazos.includes(5) ? "5" : String(prazos[0]),
      hist,
    );
    s2.appendChild(g2);
    hist(prazos.includes(5) ? 5 : prazos[0]);
  }

  const IC = D.ida_cdi || {};
  if ((IC.d || []).length) {
    const sP = secao(
      "Prêmio que o crédito entregou: IDA-DI menos CDI em 12 meses",
      "Retorno do IDA-DI (índice ANBIMA de debêntures atreladas ao DI) nos 12 meses até cada data, menos o CDI acumulado no mesmo período, em pontos percentuais. Diário nos últimos 3 anos e semanal antes. Fontes: ANBIMA (antes de 26/11/2026, retornos importados de planilha) e BCB.",
    );
    explica(
      sP,
      "o spread da curva é o prêmio prometido; esta linha é o prêmio que de fato chegou ao investidor depois das marcações e dos calotes. Abaixo de zero, a carteira de debêntures rendeu menos que o CDI no ano.",
      "mostra quanto o crédito privado pode devolver em estresse (2020 e o caso Americanas em 2023) contra o pouco que paga nos anos bons: ajuda a calibrar o tamanho da posição.",
    );
    const rowsP = IC.d.map((x, i) => ({data: x, v: IC.v[i]})),
      uP = rowsP.filter((o) => o.data <= d).pop();
    if (uP)
      leitura(
        sP,
        `Nos 12 meses até ${fd(uP.data)}, o IDA-DI rendeu ${L.format(".2f")(Math.abs(uP.v))} p.p. ${uP.v >= 0 ? "acima" : "abaixo"} do CDI.`,
      );
    const ESTC = ESTADO.creditoIda || (ESTADO.creditoIda = {});
    blocoSeries(sP, ESTC, [["p", "IDA-DI − CDI", () => [{nome: "IDA-DI − CDI em 12 meses (p.p.)", cor: COR[0], rows: rowsP}]]], d, {
      preset: "Tudo",
      fy: (v) => L.format("+.1f")(v),
      fTip: (v) => L.format("+.2f")(v) + " p.p.",
      zero: true,
      H: 260,
      aria: "IDA-DI menos CDI em 12 meses",
    });
  }

  const s3 = secao("Spreads por prazo e rating", `Spreads em % a.a. Var. = spread − spread de ${dAnt ? fd(dAnt) : "–"}.`);
  if (rows.length)
    tabela(
      s3,
      ["Prazo (anos)", "AAA", "AA", "A", "Var. AAA (bps)", "Var. AA (bps)", "Var. A (bps)"],
      rows.map((x) => {
        const a = ant.get(x.prazo_anos);
        return [
          fAnos(x.prazo_anos),
          f4(x.aaa),
          f4(x.aa),
          f4(x.a),
          fmtBps(a ? bps(x.aaa, a.aaa) : null),
          fmtBps(a ? bps(x.aa, a.aa) : null),
          fmtBps(a ? bps(x.a, a.a) : null),
        ];
      }),
    );
  else s3.appendChild(el("div", {class: "vazio", text: "Sem curva de crédito para esta data."}));
}
