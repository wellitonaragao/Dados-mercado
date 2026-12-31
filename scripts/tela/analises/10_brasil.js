// ---------------- análises macro: Brasil

// Dados da página Brasil e a lista das seções criadas (out).
function brasilComum(d) {
  const A = AM.brasil || {},
    out = [];
  return {d, A, out};
}

function brasil(d) {
  const comum = brasilComum(d);
  const {out} = comum;
  juroNeutro(comum);
  ancoragem(comum);
  phillips(comum);
  out.push(
    relacoesAntecedencia(
      "inflacao",
      "da inflação",
      '"Não se confirmou" não quer dizer que a Selic não segure os preços: o Banco Central sobe o juro quando a inflação já está subindo, e isso esconde o efeito numa comparação simples.',
    ),
  );
  depois("Regra de Taylor", out);
}

// Juro neutro: faixa de estimativas.
function juroNeutro({d, A, out}) {
  const N = A.neutro || {};
  if (!N.focus) return;
  const s = nova(
    "Juro neutro: faixa de estimativas",
    "Juro real neutro (% a.a.) por quatro caminhos: Focus (Selic esperada daqui a 4 anos ÷ IPCA esperado no mesmo ano), NTN-B (juro real a termo de 5 anos começando daqui a 5, interpolado pela duration; inclui prêmio de prazo), estimativas publicadas e a hipótese que o Banco Central usa nos modelos, a mesma da regra de Taylor do site. A faixa sombreada vai da menor à maior medida de mercado e o parâmetro do site, mês a mês.",
  );
  explica(
    s,
    "o juro neutro é a taxa real que nem acelera nem freia a economia. Ninguém observa esse número: cada método dá um valor, e a faixa mostra essa incerteza. Juro real ex-ante acima da faixa toda = política monetária restritiva por qualquer medida.",
    "o neutro define até onde a Selic pode cair sem reacender a inflação. Um neutro mais alto (risco fiscal, prêmio de prazo) significa juros reais altos por mais tempo: bom para quem carrega NTN-B e pós-fixado, ruim para bolsa e para o custo da dívida.",
  );
  const R = N.referencias || [];
  const ult = (x) => (x && x.v.length ? x.v[x.v.length - 1] : null);
  leitura(
    s,
    `Hoje as medidas vão de ${pct(N.faixa.lo)} a ${pct(N.faixa.hi)} (mediana ${pct(N.faixa.mediana)}). O juro real ex-ante de ${pct(N.exante_ult)} (${mesAno(N.exante_data)}) está ${N.exante_ult > N.faixa.hi ? `${f1(N.exante_ult - N.faixa.hi)} p.p. acima da maior estimativa: restritivo por qualquer medida` : N.exante_ult > N.faixa.lo ? "dentro da faixa: o grau de aperto depende do método" : "abaixo da menor estimativa: estimulativo"}. A regra de Taylor do site usa ${pct(N.site)}; com o neutro na mediana das estimativas, a Selic recomendada subiria cerca de ${f1(1.0 * (N.faixa.mediana - N.site))} p.p.`,
  );
  const banda = () =>
    (N.banda.d || []).map((dd, i) => ({data: dd, lo: N.banda.lo[i], hi: N.banda.hi[i]})).filter((b) => b.lo != null && b.hi != null);
  blocoSeries(
    s,
    est("neutro"),
    [
      [
        "n",
        "Juro real × neutro",
        () => [
          {nome: "Juro real ex-ante (Selic ÷ Focus 12 meses)", cor: COR[0], rows: serie(N.exante)},
          {nome: "Focus: Selic ÷ IPCA daqui a 4 anos", cor: COR[1], rows: serie(N.focus)},
          {nome: "NTN-B: real a termo 5 anos daqui a 5", cor: COR[2], rows: serie(N.ntnb)},
          {
            nome: `Banco Central (hoje ${f1(N.site)}%)`,
            cor: CINZA,
            tracejada: true,
            largura: 1.2,
            referencia: true,
            rows: serie(N.exante).map((r) => ({data: r.data, v: neutroBC(r.data)})),
          },
        ],
      ],
    ],
    d,
    {
      preset: "10 anos",
      mensal: true,
      fy: f1,
      fTip: (v) => f2(v) + "%",
      H: 300,
      banda,
      rotBanda: "Faixa das estimativas",
      aria: "Juro real ex-ante contra a faixa do juro neutro",
    },
  );
  tabela(
    s,
    ["Estimativa", "% a.a.", "Data", "Fonte"],
    R.map((r) => [r.nome, r.v == null ? "–" : f2(r.v), r.data ? fd(r.data) : "–", r.fonte || ""]),
  );
  // regra de Taylor com o neutro em faixa (a regra é linear no neutro: desloca a linha do site)
  const TY = tabObj(MC.taylor);
  if (TY.length) {
    const bmap = new Map(banda().map((b) => [b.data.slice(0, 7), b]));
    const faixaT = TY.filter((r) => r.taylor != null && bmap.has(r.data.slice(0, 7))).map((r) => {
      const b = bmap.get(r.data.slice(0, 7));
      const e = 1 + r.focus12 / 100;
      return {data: r.data, lo: r.taylor + (b.lo - r.neutro) * e, hi: r.taylor + (b.hi - r.neutro) * e};
    });
    const sT = el("div");
    s.appendChild(el("h3", {text: "Regra de Taylor com o juro neutro em faixa"}));
    s.appendChild(sT);
    blocoSeries(
      sT,
      est("taylorFaixa"),
      [
        [
          "t",
          "Selic × regra",
          () => [
            {nome: "Selic meta", cor: COR[0], rows: TY.map((r) => ({data: r.data, v: r.selic}))},
            {
              nome: "Regra de Taylor (neutro do Banco Central em cada época)",
              cor: COR[1],
              rows: TY.map((r) => ({data: r.data, v: r.taylor})),
            },
          ],
        ],
      ],
      d,
      {
        preset: "10 anos",
        mensal: true,
        fy: f1,
        fTip: (v) => f2(v) + "%",
        H: 280,
        banda: () => faixaT,
        rotBanda: "Regra com o neutro na faixa",
        aria: "Regra de Taylor com faixa de juro neutro",
      },
    );
    const tu = TY.filter((r) => r.taylor != null).pop(),
      fu = faixaT[faixaT.length - 1];
    if (tu && fu)
      leitura(
        s,
        `Em ${mesAno(tu.data)}, com o neutro entre ${pct(N.faixa.lo)} e ${pct(N.faixa.hi)}, a regra pede Selic entre ${pct(fu.lo)} e ${pct(fu.hi)}, contra ${f2(tu.selic)}% praticados.`,
      );
  }
  nota(
    s,
    `NTN-B a termo só desde 2022: antes disso faltava NTN-B com menos de 5 anos de duration na base. A linha do Banco Central muda nas datas em que ele mudou a hipótese: 3,5% em dez/21, 4,0% em jun/22, 4,5% em jun/23, 4,75% em jun/24 e 5,0% em dez/24; antes disso vale 3,0%, o número que ele usava até dez/21, e por isso a comparação com anos mais antigos é só aproximada. No Focus, o ano-alvo avança em cada 1º de janeiro, e a medida pode saltar sem notícia nova. A estimativa da IFI foi lida em reportagem sobre a nota técnica, não na nota.`,
  );
  out.push(s);
}

// Ancoragem das expectativas de inflação.
function ancoragem({d, A, out}) {
  const G = A.ancoragem || {};
  if (!G.beta) return;
  const s = nova(
    "Ancoragem das expectativas de inflação",
    (G.desvio1 ? "Três" : "Duas") +
      " medidas com o Focus. 1) Sensibilidade: quanto a expectativa de IPCA para daqui a 3 anos muda quando a do ano corrente muda 1 p.p. (variações semanais, janela móvel de 2 anos; Gürkaynak, Levin e Swanson, 2010). 2) Distância das expectativas de 1, 2 e 3 anos à meta de cada ano." +
      (G.desvio1 ? " 3) Dispersão: desvio-padrão das projeções entre as instituições." : ""),
  );
  explica(
    s,
    "expectativa ancorada é a que não se mexe com a inflação de curto prazo. Sensibilidade perto de zero = ancorada; perto de 1 = o mercado repassa toda surpresa para o longo prazo. Distância à meta acima de zero no horizonte de 3 anos = o mercado não acredita que a meta será cumprida nem no longo prazo.",
    "expectativa desancorada obriga o Banco Central a manter juro alto por mais tempo e encarece a NTN-B e o prefixado longo (mais prêmio de inflação). Ancoragem voltando costuma anteceder o fechamento da curva.",
  );
  const u = G.ult || {};
  leitura(
    s,
    `Em ${fd(u.data)}, o Focus espera IPCA de ${pct(u.e1)} para o ano que vem (meta ${pct(u.meta1)}) e ${pct(u.e3)} para daqui a 3 anos (meta ${pct(u.meta3)}). A sensibilidade do longo prazo ao curto está em ${f2(u.beta)} (média desde 2017: ${f2(u.beta_media)}): ${u.beta < 0.1 ? "as expectativas longas quase não reagem às surpresas de curto prazo" : u.beta < 0.3 ? "as expectativas longas reagem pouco, mas reagem, às surpresas de curto prazo" : "as expectativas longas acompanham as de curto prazo: sinal de desancoragem"}. ${u.e3 - u.meta3 >= 0.5 ? `A distância de ${f1(u.e3 - u.meta3)} p.p. à meta em 3 anos mostra expectativa longa desancorada.` : "A expectativa longa está perto da meta."}`,
  );
  blocoSeries(
    s,
    est("ancora"),
    [
      [
        "dist",
        "Distância à meta (p.p.)",
        () => [
          {nome: "1 ano à frente", cor: COR[0], rows: serie(G.dist1)},
          {nome: "2 anos", cor: COR[1], rows: serie(G.dist2)},
          {nome: "3 anos", cor: COR[2], rows: serie(G.dist3)},
        ],
      ],
      ["beta", "Sensibilidade 3 anos × ano corrente", () => [{nome: "Sensibilidade (janela de 2 anos)", cor: COR[0], rows: serie(G.beta)}]],
      ...(G.desvio1
        ? [
            [
              "disp",
              "Dispersão entre as projeções",
              () => [
                {nome: "Desvio-padrão, 1 ano à frente", cor: COR[0], rows: serie(G.desvio1)},
                {nome: "Desvio-padrão, 3 anos à frente", cor: COR[2], rows: serie(G.desvio3)},
              ],
            ],
          ]
        : []),
    ],
    d,
    {
      preset: "10 anos",
      mensal: true,
      fy: (v) => L.format(",.2~f")(v),
      fTip: (v) => f2(v),
      zero: true,
      H: 280,
      aria: "Ancoragem das expectativas de inflação",
    },
  );
  out.push(s);
}

// O que move a inflação: curva de Phillips.
function phillips({A, out}) {
  const P = A.phillips || {};
  if (!(P.linhas && P.linhas.length)) return;
  const s = nova(
    "O que move a inflação: curva de Phillips dos preços livres",
    `IPCA livres acumulado em 4 trimestres, decomposto pela curva de Phillips no formato do Relatório de Política Monetária do BCB: inércia (inflação do trimestre anterior), expectativas (Focus 12 meses), hiato do produto (IBC-Br contra a tendência HP), commodities em reais (IC-Br) e o que o modelo não explica. Inércia + expectativas = 1. Estimada de ${fTri(P.inicio)} a ${fTri(P.fim)} (${P.n} trimestres, R² ${f2(P.r2)}).`,
  );
  explica(
    s,
    'cada cor é quanto um motor explica da inflação dos preços livres nos últimos 12 meses; o traço preto é a inflação de fato. "Não explicado" grande e positivo = choque que o modelo não vê (clima, energia, um setor específico).',
    "separa a inflação que vem de expectativas e inércia (que só cede com juro alto por muito tempo) da que vem de choques passageiros (commodities, câmbio). Isso ajuda a julgar se a Selic precisa ficar alta e quanto dura o ciclo.",
  );
  const ult = P.linhas[P.linhas.length - 1];
  const maior = [
    ["inércia", ult.inercia],
    ["expectativas", ult.expectativas],
    ["hiato", ult.hiato],
    ["commodities", ult.commodities],
  ].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  leitura(
    s,
    `Em 4 trimestres até ${fTri(ult.tri)}, os preços livres subiram ${pct(ult.total)}. Expectativas respondem por ${f1(ult.expectativas)} p.p. e inércia por ${f1(ult.inercia)} p.p.; commodities em reais, ${fSin(ult.commodities)} p.p.; hiato, ${fSin(ult.hiato)} p.p. O maior motor é ${maior[0]}.`,
  );
  const comps = [
    {k: "expectativas", nome: "Expectativas", cor: "#103B60"},
    {k: "inercia", nome: "Inércia", cor: "#3291A4"},
    {k: "hiato", nome: "Hiato", cor: "#006940"},
    {k: "commodities", nome: "Commodities em reais", cor: "#F0B21B"},
    {k: "sazonal", nome: "Constante", cor: "#AEBDCB"},
    {k: "residuo", nome: "Não explicado", cor: "#D9694A"},
  ];
  blocoBarras(
    s,
    est("phillips"),
    P.linhas.map((r) => ({x: r.tri, vals: comps.map((c) => r[c.k]), total: r.total})),
    {
      comps,
      nomeTotal: "IPCA livres em 4 trimestres",
      fx: (t) => t.slice(0, 4),
      fTit: fTri,
      fTip: (v) => fSin2(v) + " p.p.",
      fy: f1,
      padrao: "40",
      aria: "Decomposição do IPCA livres",
    },
  );
  tabela(
    s,
    ["Coeficiente", "Valor", "Estatística t"],
    P.coef.map((c) => [c.nome, f2(c.b), c.t == null ? "–" : f1(c.t)]),
  );
  nota(
    s,
    "Estatística t com erros de Newey-West. Hiato estatisticamente fraco é comum em versões simples como esta; o BCB usa hiato estimado por modelo semiestrutural. Trimestres com t abaixo de 2 em módulo merecem cautela.",
  );
  out.push(s);
}
