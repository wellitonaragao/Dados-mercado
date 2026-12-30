// ---------------- página Exterior: probabilidades do Fed e surpresas econômicas

// Fed: probabilidades de corte, manutenção ou alta.
function fedProbabilidades({d, EM}) {
  // ---------------- Fed: probabilidades nos futuros de Fed Funds
  if (!(JP.fed || []).length) return;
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

// Surpresas econômicas: dados divulgados contra o consenso.
function surpresasMundo({d, EM}) {
  // ---------------- Surpresas econômicas (calendário com consenso)
  if (!(CALE.indices && Object.keys(CALE.indices).length)) return;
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
