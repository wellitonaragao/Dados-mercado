// ---------------- aba Curva e renda fixa: NTN-B e inflação implícita

// Condição para a parte real aparecer.
function rfRealComum({R, est, anosDu}) {
  // ---------------------------------------------------------- 5. curva real
  if (!(R.titulos && R.titulos.length)) return null;
  return {R, est, anosDu};
}

// Curva real: títulos e valor relativo.
function rfTitulosReais({R, anosDu}) {
  const s10 = secao(
    `Curva real (NTN-B): títulos e valor relativo – ${fd(R.data)}`,
    "Taxas indicativas da ANBIMA para cada NTN-B (pontos) e curva real zero-cupom ajustada pelo modelo de Svensson aos preços de todos os títulos ao mesmo tempo (linha). Resíduo = taxa do título − taxa que o modelo dá para o mesmo fluxo." +
      NOTA_CURTO,
  );
  const ser10 = [
    {nome: "NTN-B (taxa indicativa)", cor: COR[0], soPontos: true, pts: R.titulos.map((b) => ({x: anosDu(b.du), y: b.taxa}))},
    {
      nome: `Curva real zero-cupom (erro médio ${nPt(R.parametros.rmse_bps)} bps)`,
      cor: COR[2],
      pts: R.grade.du.map((du, i) => ({x: anosDu(du), y: R.grade.real[i]})),
    },
  ].map((o) => ({...o, pts: semCurto(o.pts)}));
  legenda(
    s10,
    ser10.map((o) => [o.nome, o]),
  );
  linhas(areaGrafico(s10), {
    tipoX: "linear",
    fx: fAnos,
    fy: f2,
    fTip: (v) => f3(v) + "%",
    aria: "Curva real das NTN-B",
    series: ser10,
    tituloTip: (xv) => `${fAnos(xv)} anos`,
  });
  tabela(
    s10,
    [
      "Vencimento",
      "D.u.",
      "Taxa",
      "Modelo",
      "Resíduo (bps)",
      "Resíduo médio 1 ano",
      "Percentil do resíduo",
      "Duration (anos)",
      "Duration mod.",
      "Convexidade",
      "PU (R$)",
    ],
    R.titulos.map((b) => [
      rotNTNB(b.vencimento),
      fInt(b.du),
      f4(b.taxa),
      f4(b.modelo),
      fmtBps(b.resid_bps),
      fmtBps(b.resid_media_bps),
      nPt(b.resid_percentil, 0),
      f2(b.duration),
      f2(b.duration_mod),
      f2(b.convexidade),
      L.format(",.2f")(b.pu),
    ]),
  );
  const caros = R.titulos.filter((b) => b.resid_percentil != null && b.resid_percentil <= 10).map((b) => rotNTNB(b.vencimento)),
    baratos = R.titulos.filter((b) => b.resid_percentil != null && b.resid_percentil >= 90).map((b) => rotNTNB(b.vencimento));
  leitura(
    s10,
    `Monitor de valor relativo: ${baratos.length ? `${baratos.join(", ")} ${baratos.length > 1 ? "estão" : "está"} com taxa acima do modelo mais do que em 90% do último ano (relativamente baratas)` : "nenhuma NTN-B está com resíduo acima do percentil 90"}; ${caros.length ? `${caros.join(", ")} ${caros.length > 1 ? "estão" : "está"} abaixo do modelo mais do que em 90% do último ano (relativamente caras)` : "nenhuma abaixo do percentil 10"}. Resíduos de poucos bps estão dentro do erro do modelo e da diferença entre taxas indicativas e negócios.`,
  );
  explica(
    s10,
    "resíduo positivo: o título paga mais que a curva sugere para o seu prazo (relativamente barato). O percentil compara o resíduo de hoje com o do próprio título no último ano.",
    "o valor relativo ajuda a escolher entre NTN-B de prazos parecidos. Diferenças podem ter motivo (liquidez, demanda por vencimentos específicos, leilões do Tesouro) e não são garantia de convergência.",
  );
  s10.appendChild(
    el("p", {
      class: "nota",
      text: "Títulos com menos de 63 dias úteis ficam fora do ajuste. A taxa das NTN-B curtas é muito sensível à inflação já conhecida dos próximos meses (a ANBIMA projeta o IPCA do mês para corrigir o valor nominal), por isso o vértice real de 1 ano oscila mais e deve ser lido com cautela.",
    }),
  );
}

// Vértices reais, taxas a termo reais e histórico.
function rfVerticesReais({R, est}) {
  const s11 = secao(
    "Vértices reais, taxas a termo reais e histórico",
    "Juro real zero-cupom em prazos fixos, com o percentil desde o início do histórico de cada vértice, e taxas a termo reais entre vértices.",
  );
  tabela(
    s11,
    ["Prazo", "Juro real", "Percentil", "Início do histórico"],
    R.vertices.map((v) => [`${v.anos} ${v.anos > 1 ? "anos" : "ano"}`, f3(v.real), nPt(v.percentil, 0), v.inicio ? fd(v.inicio) : "–"]),
  );
  tabela(
    s11,
    ["Termo real", "Taxa (% a.a. acima do IPCA)"],
    (R.termos || []).map((t) => [`${t.de} → ${t.ate} anos`, f3(t.taxa)]),
  );
  const g11 = el("div", {class: "grafico"}),
    leg11 = el("div");
  const des11 = () => {
    const H = R.historico || {},
      pre = est.hist === "real" ? "real" : "be";
    const ser = [2, 5, 10].map((n, i) => ({nome: `${n} anos`, cor: COR[i], pts: seriesHist(H[`${pre}${n}`])}));
    leg11.replaceChildren();
    legenda(
      leg11,
      ser.map((o) => [o.nome, o]),
    );
    linhas(g11, {
      fx: d3.utcFormat("%Y"),
      fy: f2,
      fTip: (v) => f2(v) + "%",
      aria: "Histórico da curva real",
      series: ser,
      tituloTip: (xv) => fData(new Date(xv)),
    });
  };
  selectEm(
    s11,
    "Histórico",
    [
      ["real", "Juro real"],
      ["be", "Inflação implícita"],
    ],
    est.hist,
    (v) => {
      est.hist = v;
      des11();
    },
  );
  s11.append(leg11, g11);
  des11();
  s11.appendChild(
    el("p", {
      class: "nota",
      text: "O histórico anterior a 26/11/2026 foi importado de planilha e só traz parte das NTN-B (as mais longas, nos anos antigos). Cada vértice só é calculado quando há títulos que o cercam, sem extrapolar; por isso o de 2 anos começa mais tarde que o de 10. Semanal antes do último ano, diário depois.",
    }),
  );
  explica(
    s11,
    "juro real é o retorno acima da inflação. Percentil alto significa juro real alto para os padrões do histórico disponível.",
    "o juro real longo é a base de comparação para o custo de capital de empresas e para o desconto de ativos de longo prazo.",
  );
}

// Inflação implícita: curva, Focus e prêmio.
function rfImplicita({R, anosDu}) {
  // ---------------------------------------------------------- 6. inflação implícita
  const s12 = secao(
    "Inflação implícita: curva, Focus e prêmio",
    "Inflação implícita = (1 + taxa prefixada) ÷ (1 + juro real) − 1, com as duas curvas na mesma base: DI zero-cupom e NTN-B zero-cupom no mesmo prazo. O Focus vem da mediana do IPCA em 12 meses (1º ano) e das medianas anuais, combinadas pro rata.",
  );
  const ser12 = [
    {
      nome: "Implícita na curva",
      cor: COR[0],
      pts: R.grade.du
        .map((du, i) => ({
          x: anosDu(du),
          y: R.grade.nominal[i] != null ? ((1 + R.grade.nominal[i] / 100) / (1 + R.grade.real[i] / 100) - 1) * 100 : null,
        }))
        .filter((p) => p.y != null && p.x <= 10.5),
    },
    {
      nome: "Focus no mesmo prazo",
      cor: COR[1],
      soPontos: true,
      pts: R.vertices.filter((v) => v.focus != null).map((v) => ({x: v.anos, y: v.focus})),
    },
  ];
  legenda(
    s12,
    ser12.map((o) => [o.nome, o]),
  );
  linhas(areaGrafico(s12), {
    tipoX: "linear",
    fx: fAnos,
    fy: f2,
    fTip: (v) => f2(v) + "%",
    aria: "Inflação implícita e Focus",
    series: ser12,
    tituloTip: (xv) => `${fAnos(xv)} anos`,
  });
  tabela(
    s12,
    ["Prazo", "Prefixado (DI)", "Real (NTN-B)", "Implícita", "Percentil", "Focus", "Implícita − Focus (p.p.)"],
    R.vertices
      .filter((v) => v.implicita != null)
      .map((v) => [
        `${v.anos} ${v.anos > 1 ? "anos" : "ano"}`,
        f3(v.nominal),
        f3(v.real),
        f3(v.implicita),
        nPt(v.percentil_impl, 0),
        v.focus != null ? f3(v.focus) : "–",
        v.diferenca != null ? f2(v.diferenca) : "–",
      ]),
  );
  if (R.anbima && R.anbima.length)
    tabela(
      s12,
      ["Conferência com a ETTJ da ANBIMA", "Real ANBIMA", "Real aqui", "Implícita ANBIMA", "Implícita aqui"],
      R.anbima.map((a) => {
        const v = R.vertices.find((o) => o.anos === a.anos) || {};
        return [
          `${a.anos} anos`,
          a.real != null ? f3(a.real) : "–",
          f3(v.real),
          a.implicita != null ? f3(a.implicita) : "–",
          v.implicita != null ? f3(v.implicita) : "–",
        ];
      }),
    );
  s12.appendChild(
    el(
      "div",
      {class: "leitura"},
      el("b", {text: "O que a diferença contém: "}),
      "implícita acima do Focus não quer dizer que o mercado espera mais inflação do que os economistas. A diferença junta prêmio de risco de inflação, diferença de liquidez entre DI e NTN-B, efeitos de convexidade e de método. Separar essas partes exige um modelo próprio, que esta página não estima.",
    ),
  );
  s12.appendChild(
    el("p", {
      class: "nota",
      text: `Focus de ${R.focus && R.focus.doze_meses != null ? "IPCA 12 meses e medianas anuais" : "–"} até ${R.focus ? R.focus.ultimo_ano : "–"}; prazos além do último ano do Focus repetem a mediana desse ano. A ANBIMA usa outra interpolação e outros títulos na curva nominal (LTN e NTN-F, em vez do DI), por isso os números diferem: a implícita costuma ficar de 10 a 30 bps distante da dela.`,
    }),
  );
  explica(
    s12,
    "a implícita é a inflação que iguala o retorno de um prefixado e de um título IPCA+ do mesmo prazo. Se a inflação realizada vier acima dela, o IPCA+ rende mais; abaixo, o prefixado rende mais.",
    "é a medida de mercado das expectativas de inflação, com prêmio embutido. Junto com o Focus, ajuda a avaliar a credibilidade da meta e a escolher entre prefixados e títulos atrelados à inflação.",
  );
}

// Juro real no Brasil e nos EUA.
function rfRealMundo({R}) {
  const I = R.internacional || {};
  if (!(I.linhas && I.linhas.length)) return;
  const s13 = secao(
    "Juro real no Brasil e nos EUA (10 anos)",
    `Juro real zero-cupom de 10 anos das NTN-B contra o rendimento do TIPS de 10 anos. ${I.fonte}.`,
  );
  const ser13 = [
    {nome: "Brasil (NTN-B, zero-cupom)", cor: COR[0], pts: I.linhas.map((r) => ({x: pData(r[0]), y: r[1]}))},
    {nome: "EUA (TIPS)", cor: COR[1], pts: I.linhas.filter((r) => r[2] != null).map((r) => ({x: pData(r[0]), y: r[2]}))},
  ];
  legenda(
    s13,
    ser13.map((o) => [o.nome, o]),
  );
  linhas(areaGrafico(s13), {
    fx: d3.utcFormat("%Y"),
    fy: f2,
    fTip: (v) => f2(v) + "%",
    zero: true,
    aria: "Juro real Brasil e EUA",
    series: ser13,
    tituloTip: (xv) => fData(new Date(xv)),
    extraTip: (xv) => {
      const r = I.linhas.find((o) => +pData(o[0]) === xv);
      return r && r[3] != null ? [["Diferença", nPt(r[3], 0) + " bps"]] : [];
    },
  });
  explica(
    s13,
    "a diferença é o juro real extra que o Brasil paga sobre os EUA no mesmo prazo. Os dois números não são perfeitamente comparáveis: o TIPS é uma taxa de título com cupom e usa outro índice de inflação (CPI).",
    "a diferença reflete risco-país, risco cambial e prêmio fiscal. Ela costuma subir em momentos de estresse e cair quando o apetite por emergentes aumenta.",
  );
}

// Curva real (NTN-B) e inflação implícita.
function rfCurvaReal(dados) {
  const comum = rfRealComum(dados);
  if (!comum) return;
  rfTitulosReais(comum);
  rfVerticesReais(comum);
  rfImplicita(comum);
  rfRealMundo(comum);
}
