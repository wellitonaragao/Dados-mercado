// ---------------- página Exterior: índice 80/20

// Seção, série do índice e a leitura do ano.
function indice8020Comum({d, ano, EM}) {
  // ---------------- Índice 80/20 (exterior)

  const IX = MC.indice8020 || {};
  if (!(IX.d && IX.d.length)) return null;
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
  const AT = (MC.global || {}).ativos || {},
    ac = AT.ACWI,
    cd = (MC.global || {}).cdi;
  return {d, EM, IX, s8, serI, ac, cd};
}

// Desempenho do índice: estatísticas, gráfico e retorno por ano.
function indice8020Desempenho({d, EM, IX, s8, serI, ac, cd}) {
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
}

// Três desenhos do hedge (A, B e C) e as versões 60/40 e 40/60.
function indice8020Desenhos({d, EM, IX, s8, cd}) {
  const VR = IX.variantes;
  if (!(VR && VR.d && VR.d.length)) return;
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
          String(r[0]) + (String(r[0]) === VR.d[VR.d.length - 1].slice(0, 4) ? ` (até ${fd(VR.d[VR.d.length - 1]).slice(0, 5)})` : ""),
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

// Custo do hedge cambial ao longo do tempo.
function indice8020Hedge({d, EM, IX, s8}) {
  const HG = IX.hedge;
  if (!(HG && HG.d && HG.d.length)) return;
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

// Índice 80/20: referência para investimentos no exterior.
function exterior8020(dados) {
  const comum = indice8020Comum(dados);
  if (!comum) return;
  indice8020Desempenho(comum);
  indice8020Desenhos(comum);
  indice8020Hedge(comum);
}
