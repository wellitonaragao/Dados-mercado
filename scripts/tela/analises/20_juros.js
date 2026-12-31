// ---------------- análises macro: Juros: prêmio de prazo do DI

function juros(d) {
  const T = (AM.juros || {}).premio_di || {};
  if (!T.d) return;
  const rows = (k) => T.d.map((dd, i) => ({data: dd, v: T[k][i]}));
  const s = nova(
    "Prêmio de prazo e fatores da curva de DI",
    `Prêmio de prazo do DI pelo modelo de Adrian, Crump e Moench (2013), o mesmo que o Fed de Nova York usa para os Treasuries: a taxa de cada prazo = média esperada da taxa curta + prêmio que o investidor pede para travar o prazo. Curva zero do DI1 no último pregão de cada mês (taxas de ajuste da B3, desde 2015), 3 fatores. Erro médio do ajuste: ${f1(T.erro_bps)} bps. Fatores de Nelson-Siegel (Diebold e Li, 2006): nível, inclinação (longo menos curto) e curvatura.`,
  );
  explica(
    s,
    'a taxa de 10 anos se divide em duas partes: o caminho esperado da Selic (linha "sem prêmio") e o prêmio de prazo. Prêmio alto = o mercado cobra caro para emprestar longo (incerteza fiscal, inflação, juro global).',
    "quando a curva sobe por prêmio, e não por Selic esperada, alongar prazo paga mais do que o cenário de juros justifica: é aí que prefixados e NTN-B longas costumam ter melhor relação de risco e retorno. Prêmio baixo = pouca gordura para alongar.",
  );
  const n = T.d.length - 1;
  leitura(
    s,
    `Em ${mesAno(T.d[n])}, o DI de 10 anos estava em ${pct(T.y10[n])}: ${pct(T.rn10[n])} de Selic média esperada e ${f2(T.tp10[n])} p.p. de prêmio de prazo (de 5 anos: ${f2(T.tp5[n])} p.p.). ${
      T.tp10[n] >
      d3.quantile(
        T.tp10.filter((v) => v != null),
        0.75,
      )
        ? "O prêmio está entre os 25% mais altos desde 2015."
        : T.tp10[n] <
            d3.quantile(
              T.tp10.filter((v) => v != null),
              0.25,
            )
          ? "O prêmio está entre os 25% mais baixos desde 2015."
          : "O prêmio está na faixa do meio do histórico desde 2015."
    }`,
  );
  blocoSeries(
    s,
    est("premioDI"),
    [
      [
        "tp",
        "Prêmio de prazo",
        () => [
          {nome: "10 anos", cor: COR[0], rows: rows("tp10")},
          {nome: "5 anos", cor: COR[1], rows: rows("tp5")},
          {nome: "2 anos", cor: COR[2], rows: rows("tp2")},
        ],
      ],
      [
        "dec",
        "10 anos: taxa e Selic esperada",
        () => [
          {nome: "DI 10 anos", cor: COR[0], rows: rows("y10")},
          {nome: "Sem prêmio (Selic média esperada)", cor: COR[1], tracejada: true, rows: rows("rn10")},
        ],
      ],
      [
        "ns",
        "Nível, inclinação e curvatura",
        () => [
          {nome: "Nível", cor: COR[0], rows: rows("nivel")},
          {nome: "Inclinação (longo − curto)", cor: COR[1], rows: rows("inclinacao")},
          {nome: "Curvatura", cor: COR[2], rows: rows("curvatura")},
        ],
      ],
    ],
    d,
    {
      preset: "Tudo",
      mensal: true,
      fy: f1,
      fTip: (v) => f2(v) + (est("premioDI").op === "dec" ? "%" : " p.p."),
      zero: true,
      H: 300,
      aria: "Prêmio de prazo do DI",
    },
  );
  nota(
    s,
    "Os prêmios são estimativas de modelo e mudam um pouco quando entram novos meses. A comparação dos EUA (ACM do Fed de Nova York) está na página Exterior.",
  );
}
