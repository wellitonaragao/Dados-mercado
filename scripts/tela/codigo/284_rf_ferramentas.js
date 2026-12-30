// ---------------- aba Curva e renda fixa: ferramentas

// Curva de DI em qualquer prazo, por interpolação.
function rfFerramentasComum({C, R, est}) {
  // ---------------------------------------------------------- 7. ferramentas
  const lfDI = lfCurva(C.grade.du, C.grade.spot),
    spotDI = spotDe(lfDI);
  return {C, R, est, lfDI, spotDI};
}

// Calculadora de títulos públicos.
function rfCalculadora({R, est, spotDI}) {
  const sCalc = secao(
    "Calculadora de títulos públicos",
    "Preço, duration, convexidade e DV01 de um título com prazo e taxa que você escolhe. Prazo em anos de 252 dias úteis e cupons semestrais exatos; o Tesouro usa o calendário real de pagamentos e regras de truncamento, então o preço oficial difere um pouco.",
  );
  if (est.taxa == null) est.taxa = +spotDI(est.anos * 252).toFixed(2);
  selectEm(
    sCalc,
    "Título",
    [
      ["ltn", "LTN (prefixado sem cupom)"],
      ["ntnf", "NTN-F (prefixado, cupom 10% a.a.)"],
      ["ntnb", "NTN-B (IPCA+, cupom 6% a.a.)"],
    ],
    est.bond,
    (v) => {
      est.bond = v;
      const rv = v === "ntnb" ? [...(R.vertices || [])].sort((a, b) => Math.abs(a.anos - est.anos) - Math.abs(b.anos - est.anos))[0] : null;
      est.taxa = rv ? +rv.real.toFixed(2) : +spotDI(est.anos * 252).toFixed(2);
      montaCalc();
    },
  );
  const boxCalc = el("div");
  sCalc.appendChild(boxCalc);
  const montaCalc = () => {
    boxCalc.replaceChildren();
    const campos = el("div", {class: "sim-campos"}),
      saida = el("div"),
      g = el("div", {class: "grafico"}),
      leg = el("div"),
      anim = el("div", {class: "anim-ctl"});
    campos.append(
      campoNum("Prazo (anos)", "rf-anos", 0.5, 30, 0.5, est.anos, (v) => {
        est.anos = v;
        des();
      }),
      campoNum("Taxa (% a.a.)", "rf-taxa", 0, 25, 0.01, est.taxa, (v) => {
        est.taxa = v;
        des();
      }),
    );
    let choque = 0,
      timer = null;
    const btn = el("button", {type: "button", class: "play", text: "Reproduzir"}),
      rg = el("input", {type: "range", min: "-300", max: "300", step: "10", value: "0", "aria-label": "Mudança na taxa (bps)"}),
      out = el("output", {text: "+0 bps"});
    rg.oninput = () => {
      choque = +rg.value;
      des();
    };
    btn.onclick = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
        btn.textContent = "Reproduzir";
        return;
      }
      btn.textContent = "Pausar";
      let dir = 1;
      timer = setInterval(() => {
        choque += 20 * dir;
        if (choque >= 300 || choque <= -300) dir = -dir;
        rg.value = String(choque);
        des();
        if (!g.isConnected) {
          clearInterval(timer);
          timer = null;
        }
      }, 180);
    };
    anim.append(btn, el("span", {text: "Mudança na taxa:"}), rg, out);
    boxCalc.append(campos, saida, anim, leg, g);
    const des = () => {
      const b = precoTitulo(est.bond, est.anos, est.taxa),
        y2 = est.taxa + choque / 100,
        b2 = precoTitulo(est.bond, est.anos, y2);
      const unid = est.bond === "ntnb" ? "% do valor nominal atualizado (VNA)" : "% do valor de face";
      out.textContent = fBps(choque) + " bps";
      const dExato = (b2.preco / b.preco - 1) * 100,
        dDur = (-b.mod * choque) / 100,
        dConv = dDur + 0.5 * b.conv * (choque / 1e4) ** 2 * 100;
      saida.replaceChildren(
        el(
          "div",
          {class: "leitura"},
          el("b", {text: "Resultado: "}),
          `preço de ${f4(b.preco)} ${unid}. Duration de Macaulay ${f2(b.mac)} anos, duration modificada ${f2(b.mod)}, convexidade ${f2(b.conv)}. DV01: R$ ${f2(b.dv01)} por R$ 1.000 de face, para 1 bp de alta na taxa.` +
            (choque
              ? ` Com a taxa ${choque > 0 ? "subindo" : "caindo"} ${fInt(Math.abs(choque))} bps, o preço muda ${f2(dExato)}% (exato); a duration sozinha estima ${f2(dDur)}% e duration mais convexidade, ${f2(dConv)}%.`
              : " Mova a barra ou aperte Reproduzir para ver o preço reagir à taxa."),
        ),
      );
      const xs = d3.range(Math.max(0.5, est.taxa - 5), est.taxa + 5.01, 0.1);
      const ser = [
        {nome: "Preço exato", cor: COR[0], largura: 2.5, pts: xs.map((x) => ({x, y: precoTitulo(est.bond, est.anos, x).preco}))},
        {
          nome: "Aproximação pela duration (reta)",
          cor: CINZA,
          tracejada: true,
          pts: xs.map((x) => ({x, y: b.preco * (1 - (b.mod * (x - est.taxa)) / 100)})),
        },
        {
          nome: "Duration + convexidade",
          cor: COR[2],
          pontilhada: true,
          pts: xs.map((x) => ({x, y: b.preco * (1 - (b.mod * (x - est.taxa)) / 100 + 0.5 * b.conv * ((x - est.taxa) / 100) ** 2)})),
        },
        {nome: "Taxa escolhida", cor: COR[1], soPontos: true, pts: [{x: y2, y: b2.preco}]},
      ];
      leg.replaceChildren();
      legenda(
        leg,
        ser.map((o) => [o.nome, o]),
      );
      linhas(g, {
        tipoX: "linear",
        fx: (v) => f1rf(v) + "%",
        fy: f2,
        fTip: f3,
        H: 300,
        aria: "Preço contra taxa",
        series: ser,
        tituloTip: (xv) => `Taxa ${f2(xv)}%`,
      });
    };
    des();
  };
  montaCalc();
  explica(
    sCalc,
    "a linha azul mostra que o preço cai quando a taxa sobe, e cai mais devagar quanto mais alta a taxa (a curva é convexa). A reta da duration acerta movimentos pequenos; em movimentos grandes ela erra, e a convexidade corrige a maior parte do erro.",
    "duration e DV01 medem o risco de marcação a mercado: quanto se ganha ou perde para cada movimento da taxa. São as medidas usadas para comparar títulos de prazos diferentes e para dimensionar proteções.",
  );
}

// Carry e roll-down na curva de DI.
function rfCarry({C, est, lfDI, spotDI}) {
  const sCar = secao(
    "Carry e roll-down na curva de DI",
    `Retorno de um título prefixado zero-cupom de cada prazo se a curva de ${fd(C.data)} ficar parada, contra o CDI que a própria curva embute para o mesmo período.`,
  );
  selectEm(
    sCar,
    "Horizonte",
    (RF.ferramentas.horizontes_meses || [3, 6, 12]).map((m) => [String(m), `${m} meses`]),
    String(est.horiz),
    (v) => {
      est.horiz = +v;
      desCar();
    },
  );
  const tabCar = el("div");
  sCar.appendChild(tabCar);
  const desCar = () => {
    const h = est.horiz * 21,
      fund = (Math.exp(lfDI(h)) - 1) * 100;
    tabCar.replaceChildren();
    const linhasCar = [504, 756, 1260, 1764, 2520]
      .filter((T) => T - h >= 21 && T <= C.grade.du[C.grade.du.length - 1])
      .map((T) => {
        const rT = spotDI(T),
          rTh = spotDI(T - h);
        const ret = (Math.exp(lfDI(T) - lfDI(T - h)) - 1) * 100,
          carry = ((1 + rT / 100) ** (h / 252) - 1) * 100 - fund,
          roll = ret - fund - carry;
        const dmod1 = (T - h) / 252 / (1 + rTh / 100),
          be = ((ret - fund) / 100 / dmod1) * 1e4;
        return [
          `${fAnos(T / 252)} anos`,
          f3(rT),
          f3(rTh),
          f2(ret) + "%",
          f2(fund) + "%",
          fmtBps(carry * 100),
          fmtBps(roll * 100),
          fmtBps((ret - fund) * 100),
          fInt(Math.round(be)),
        ];
      });
    tabela(
      tabCar,
      [
        "Prazo hoje",
        "Taxa hoje",
        `Taxa do prazo ${est.horiz} meses menor`,
        "Retorno no horizonte",
        "CDI do período (curva)",
        "Carry (bps)",
        "Roll-down (bps)",
        "Excesso sobre o CDI (bps)",
        "Alta que zera o excesso (bps)",
      ],
      linhasCar,
    );
  };
  desCar();
  sCar.appendChild(
    el("p", {
      class: "nota",
      text: "Carry = taxa do título no período − CDI do período. Roll-down = ganho de preço por o título passar a ser descontado por uma taxa de prazo menor. Alta que zera o excesso = quanto a taxa do título no fim do horizonte pode subir antes de o excesso virar zero (excesso ÷ duration modificada no fim). Sem custos, impostos ou margem.",
    }),
  );
  explica(
    sCar,
    "com curva crescente, o roll-down é positivo: o título 'escorrega' para uma taxa menor. Com curva invertida, ele é negativo. A última coluna é a margem de segurança.",
    "carry e roll-down são o retorno esperado de uma posição se nada mudar; o risco é a curva se mover contra a posição mais do que essa margem.",
  );
}

// Choques na curva.
function rfChoques({C, est, spotDI}) {
  const sCho = secao(
    "Choques na curva: paralelo, inclinação e borboleta",
    "Aplique um choque à curva de DI e veja o efeito no preço de títulos zero-cupom em cada prazo. Inclinação gira em torno de 2 anos (curtos para um lado, longos para o outro); borboleta mexe o meio da curva (5 anos) e deixa as pontas de 2 e 10 anos paradas.",
  );
  selectEm(
    sCho,
    "Choque",
    [
      ["paralelo", "Paralelo"],
      ["inclinacao", "Inclinação"],
      ["borboleta", "Borboleta"],
    ],
    est.choque,
    (v) => {
      est.choque = v;
      desCho();
    },
  );
  selectEm(
    sCho,
    "Tamanho",
    (RF.ferramentas.choques_bps || [-100, 100]).map((b) => [String(b), fBps(b).replace(",0", "") + " bps"]),
    String(est.tam),
    (v) => {
      est.tam = +v;
      desCho();
    },
  );
  const legCho = el("div"),
    gCho = el("div", {class: "grafico"}),
    tabCho = el("div");
  sCho.append(legCho, gCho, tabCho);
  const delta = (t, k) =>
    est.choque === "paralelo"
      ? k
      : est.choque === "inclinacao"
        ? (k * (t - 2)) / 8
        : t <= 5
          ? k * Math.max(0, (t - 2) / 3)
          : k * Math.max(0, (10 - t) / 5);
  const desCho = () => {
    const k = est.tam / 100,
      du = C.grade.du,
      sp = C.grade.spot;
    const ser = [
      {nome: "Curva atual", cor: COR[0], pts: du.map((x, i) => ({x: x / 252, y: sp[i]}))},
      {nome: "Depois do choque", cor: COR[1], tracejada: true, pts: du.map((x, i) => ({x: x / 252, y: sp[i] + delta(x / 252, k)}))},
    ];
    legCho.replaceChildren();
    legenda(
      legCho,
      ser.map((o) => [o.nome, o]),
    );
    linhas(gCho, {
      tipoX: "linear",
      fx: fAnos,
      fy: f2,
      fTip: (v) => f3(v) + "%",
      H: 280,
      aria: "Curva antes e depois do choque",
      series: ser,
      tituloTip: (xv) => `${fAnos(xv)} anos`,
    });
    tabCho.replaceChildren();
    tabela(
      tabCho,
      ["Prazo", "Taxa", "Choque (bps)", "Variação do preço (exata)", "Pela duration", "Resultado por R$ 1 milhão"],
      [252, 504, 756, 1260, 1764, 2520]
        .filter((T) => T <= du[du.length - 1])
        .map((T) => {
          const t = T / 252,
            r = spotDI(T),
            dl = delta(t, k),
            p0 = (1 + r / 100) ** -t,
            p1 = (1 + (r + dl) / 100) ** -t,
            dm = t / (1 + r / 100);
          return [
            `${fAnos(t)} ${t > 1 ? "anos" : "ano"}`,
            f3(r),
            fmtBps(dl * 100),
            f2((p1 / p0 - 1) * 100) + "%",
            f2(-dm * dl) + "%",
            "R$ " + L.format(",.0f")((p1 / p0 - 1) * 1e6),
          ];
        }),
    );
  };
  desCho();
  explica(
    sCho,
    "o mesmo choque pesa muito mais nos prazos longos, porque a duration é maior. Num choque de inclinação, curtos e longos andam em direções opostas, e uma carteira pode ganhar numa ponta e perder na outra.",
    "testes de estresse com choques não paralelos mostram riscos que o DV01 total da carteira esconde, como uma posição comprada em longos e vendida em curtos.",
  );
}

// Prefixado, pós-fixado ou IPCA+: comparação.
function rfComparacao({R, est}) {
  const sCmp = secao(
    "Prefixado, pós-fixado ou IPCA+: comparação",
    "Retorno bruto acumulado até o vencimento de três escolhas para o mesmo prazo, com as taxas de hoje: prefixado (DI zero-cupom), pós-fixado (100% do CDI médio que você supõe) e IPCA+ (NTN-B zero-cupom mais a inflação média que você supõe). Sem impostos, custos, risco de crédito ou marcação a mercado.",
  );
  const prazos = (R.vertices || []).filter((v) => v.implicita != null && v.anos >= 1).map((v) => v.anos);
  if (prazos.length) {
    if (!prazos.includes(est.prazo)) est.prazo = prazos[Math.min(3, prazos.length - 1)];
    const boxCmp = el("div");
    selectEm(
      sCmp,
      "Prazo",
      prazos.map((a) => [String(a), `${a} ${a > 1 ? "anos" : "ano"}`]),
      String(est.prazo),
      (v) => {
        est.prazo = +v;
        est.cdiM = null;
        est.ipcaM = null;
        montaCmp();
      },
    );
    sCmp.appendChild(boxCmp);
    const montaCmp = () => {
      const v = R.vertices.find((o) => o.anos === est.prazo);
      if (est.cdiM == null) est.cdiM = +v.nominal.toFixed(2);
      if (est.ipcaM == null) est.ipcaM = +(v.focus != null ? v.focus : v.implicita).toFixed(2);
      boxCmp.replaceChildren();
      const campos = el("div", {class: "sim-campos"}),
        res = el("div"),
        tw = el("div");
      campos.append(
        campoNum("CDI médio no período (% a.a.)", "rf-cdi", 2, 25, 0.05, est.cdiM, (x) => {
          est.cdiM = x;
          desCmp();
        }),
        campoNum("IPCA médio no período (% a.a.)", "rf-ipca", 0, 15, 0.05, est.ipcaM, (x) => {
          est.ipcaM = x;
          desCmp();
        }),
      );
      boxCmp.append(campos, res, tw);
      const desCmp = () => {
        const n = est.prazo,
          cdi = Math.abs(est.cdiM - v.nominal) < 0.006 ? v.nominal : est.cdiM; // o campo mostra 2 casas: igual à curva é igual
        const pre = ((1 + v.nominal / 100) ** n - 1) * 100,
          pos = ((1 + cdi / 100) ** n - 1) * 100,
          ipca = (((1 + v.real / 100) * (1 + est.ipcaM / 100)) ** n - 1) * 100;
        const ops = [
          ["Prefixado", pre, v.nominal],
          ["Pós-fixado (100% CDI)", pos, est.cdiM],
          ["IPCA+", ipca, ((1 + v.real / 100) * (1 + est.ipcaM / 100) - 1) * 100],
        ].sort((a, b) => b[1] - a[1]);
        res.replaceChildren(
          el(
            "div",
            {class: "leitura"},
            el("b", {text: "Resultado: "}),
            (Math.abs(ops[0][2] - ops[1][2]) < 0.01
              ? `com essas hipóteses, ${ops[0][0]} e ${ops[1][0]} empatam em ${n} ${n > 1 ? "anos" : "ano"} (${f2(ops[0][1])}% acumulado).`
              : `com essas hipóteses, ${ops[0][0]} rende mais em ${n} ${n > 1 ? "anos" : "ano"} (${f2(ops[0][1])}% acumulado).`) +
              ` O IPCA+ empata com o prefixado se a inflação média ficar em ${f2(v.implicita)}% (a implícita); o pós-fixado empata se o CDI médio ficar em ${f2(v.nominal)}%.`,
          ),
        );
        tw.replaceChildren();
        tabela(
          tw,
          ["Escolha", "Taxa usada", "Retorno acumulado", "Retorno ao ano", "Empata com o prefixado se"],
          [
            ["Prefixado", `${f2(v.nominal)}% a.a.`, f2(pre) + "%", f2(v.nominal) + "%", "–"],
            [
              "Pós-fixado (100% CDI)",
              `CDI de ${f2(est.cdiM)}% a.a. (hipótese)`,
              f2(pos) + "%",
              f2(est.cdiM) + "%",
              `CDI médio = ${f2(v.nominal)}%`,
            ],
            [
              "IPCA+",
              `${f2(v.real)}% + IPCA de ${f2(est.ipcaM)}% (hipótese)`,
              f2(ipca) + "%",
              f2(((1 + v.real / 100) * (1 + est.ipcaM / 100) - 1) * 100) + "%",
              `IPCA médio = ${f2(v.implicita)}%`,
            ],
          ],
        );
      };
      desCmp();
    };
    montaCmp();
  }
  explica(
    sCmp,
    "os valores iniciais usam a própria curva para o CDI (o que empata pós e pré) e o Focus para a inflação. Mude as hipóteses para o seu cenário.",
    "a escolha entre os três indexadores é uma aposta sobre juros e inflação, mas também sobre risco: o pós-fixado quase não oscila, o prefixado e o IPCA+ longos oscilam muito até o vencimento.",
  );
}

// Ferramentas: calculadora, carry, choques e comparação de indexadores.
function rfFerramentas(dados) {
  const comum = rfFerramentasComum(dados);
  rfCalculadora(comum);
  rfCarry(comum);
  rfChoques(comum);
  rfComparacao(comum);
}

// Entenda a renda fixa.
function rfEntenda({}) {
  // ---------------------------------------------------------- 8. educação
  if (!(RF.entenda || []).length) return;
  const sEd = secao(
    "Entenda a renda fixa",
    "Dez conceitos para ler esta aba. Abra cada um para ver a explicação e um exemplo com números.",
  );
  RF.entenda.forEach((t) =>
    sEd.appendChild(
      el(
        "details",
        {class: "explica"},
        el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
        el("p", {text: t.texto}),
        t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
      ),
    ),
  );
  sEd.appendChild(
    el("p", {
      class: "nota",
      text: "Fórmulas e referências (Nelson e Siegel, 1987; Svensson, 1994; Litterman e Scheinkman, 1991; metodologias da ANBIMA, do Tesouro Nacional e da B3) estão nas fichas de cada seção (ícone de informação no título) e em METODOLOGIA.md, no repositório do projeto.",
    }),
  );
}
