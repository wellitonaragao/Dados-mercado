// ============================================================ análises macro (scripts/contas/analises_macro.py)
// Arquivo à parte, juntado ao modelo por scripts/gerar_painel.py antes do primeiro desenho. Cada página que tem
// D.analises ganha suas seções depois das originais; elas entram no lugar indicado por ANC (logo depois da seção âncora).
(function () {
  const AM = D.analises || {};
  if (!Object.keys(AM).length) return;
  const EA = ESTADO.analises || (ESTADO.analises = {});
  const est = (k) => EA[k] || (EA[k] = {});
  const f0 = L.format(",.0f"),
    fSin = (v) => (Math.abs(v) < 0.05 ? "0,0" : L.format("+.1f")(v)),
    fSin2 = L.format("+.2f");
  const pct = (v) => (v == null ? "–" : f1(v) + "%");
  const serie = (x) => (x && x.d ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : []);
  const triData = (t) => `${t.slice(0, 4)}-${String(+t.slice(5) * 3).padStart(2, "0")}-01`; // 2026T3 -> 2026-09-01
  const fTri = (t) => `${t.slice(5)}º tri/${t.slice(2, 4)}`;
  const nota = (s, t) => s.appendChild(el("p", {class: "nota", text: t}));
  // coloca as seções novas logo depois da seção cujo título começa com `ancora` (ou no fim, se não houver)
  function depois(ancora, secs) {
    const alvo = [...conteudo.querySelectorAll(":scope > section.bloco")]
      .filter((x) => (x.querySelector("h2")?.textContent || "").trim().startsWith(ancora))
      .pop();
    if (alvo) alvo.after(...secs.filter(Boolean));
  }
  const nova = (titulo, sub) => {
    const s = secao(titulo, sub);
    if (!s.isConnected) conteudo.appendChild(s);
    return s;
  };

  // ---------------------------------------------------------------- Brasil
  function brasil(d) {
    const A = AM.brasil || {},
      out = [];
    const N = A.neutro || {};
    if (N.focus) {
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
    const G = A.ancoragem || {};
    if (G.beta) {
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
          [
            "beta",
            "Sensibilidade 3 anos × ano corrente",
            () => [{nome: "Sensibilidade (janela de 2 anos)", cor: COR[0], rows: serie(G.beta)}],
          ],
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
    const P = A.phillips || {};
    if (P.linhas && P.linhas.length) {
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
    depois("Regra de Taylor", out);
  }

  // ---------------------------------------------------------------- Juros: prêmio de prazo do DI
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

  // ---------------------------------------------------------------- Atividade
  function atividade(d) {
    const A = AM.atividade || {},
      out = [];
    const W = A.nowcast || {};
    if (W.tri) {
      const a = W.atual;
      const s = nova(
        `Nowcast do PIB: ${fTri(a.tri)}`,
        `Estimativa do crescimento do PIB do trimestre sobre o mesmo trimestre do ano anterior, antes do IBGE. Fator comum de 6 indicadores mensais (IBC-Br, indústria, varejo, serviços, emprego formal e crédito real, variação em 12 meses) por componentes principais e filtro de Kalman, que lida com os meses que ainda não saíram (Giannone, Reichlin e Small, 2008). Ponte: regressão do PIB contra a média trimestral do fator, desde ${fTri(W.inicio)} (R² ${f2(W.r2)}, sem os trimestres da pandemia).`,
      );
      explica(
        s,
        "a linha é o que os indicadores do mês dizem sobre o PIB; os pontos são o PIB que o IBGE já divulgou. No trimestre corrente, quanto menos meses publicados, mais o número pode mudar; a leitura abaixo dá a faixa de erro típica.",
        "antecipa em semanas a surpresa do PIB, que move a curva de juros e as projeções do Focus. Atividade mais fraca que o esperado abre espaço para cortes de juros.",
      );
      leitura(
        s,
        `O nowcast para ${fTri(a.tri)} é ${pct(a.prev)} sobre o mesmo trimestre de ${+a.tri.slice(0, 4) - 1} (faixa de ${pct(a.prev - a.erro)} a ${pct(a.prev + a.erro)}), com ${a.meses} de 3 meses publicados. No trimestre anterior (${fTri(a.tri_ant)}), o PIB cresceu ${pct(a.pib_ant)}.`,
      );
      const rows = W.tri.map((t, i) => ({t, data: triData(t), pib: W.pib[i], prev: W.prev[i]}));
      blocoSeries(
        s,
        est("nowcast"),
        [
          [
            "n",
            "PIB × nowcast",
            () => [
              {nome: "PIB (IBGE)", cor: COR[0], pontos: true, rows: rows.map((r) => ({data: r.data, v: r.pib}))},
              {nome: "Nowcast (fator dos indicadores)", cor: COR[1], rows: rows.map((r) => ({data: r.data, v: r.prev}))},
            ],
          ],
        ],
        d,
        {preset: "10 anos", mensal: true, fy: f1, fTip: (v) => f2(v) + "%", zero: true, H: 280, aria: "Nowcast do PIB"},
      );
      tabela(
        s,
        ["Indicador", "Último mês", "Contra um ano antes, com ajuste sazonal", "Contra a média (desvios-padrão)"],
        W.indicadores.map((r) => [r.nome, mesAno(r.mes + "-01"), r.yoy == null ? "–" : fSin(r.yoy) + "%", r.z == null ? "–" : fSin2(r.z)]),
      );
      nota(
        s,
        "PIB sem ajuste sazonal (IBGE, tabela 6612), comparado ao mesmo trimestre do ano anterior. Faixa: 1,64 erro-padrão do ajuste (cerca de 90%).",
      );
      out.push(s);
    }
    const C = A.credito || {};
    if (C.hiato) {
      const u = C.ult;
      const s = nova(
        "Hiato de crédito e impulso de crédito",
        "Hiato de crédito (padrão do BIS e de Basileia III para o colchão contracíclico): crédito total ÷ PIB de 12 meses menos sua tendência de longo prazo, por filtro HP unilateral (lambda 400 mil, trimestral; só usa o passado de cada data). Impulso de crédito: quanto o crédito novo em 12 meses mudou em relação aos 12 meses anteriores, em % do PIB." +
          (C.bis ? " Linha do BIS: estimativa oficial publicada pelo Banco de Compensações Internacionais." : ""),
      );
      explica(
        s,
        "hiato acima de 2 p.p. é o sinal que Basileia usa para acender o alerta de crédito excessivo (risco de crise bancária à frente); muito negativo = crédito encolhendo em relação à economia. O impulso antecipa a atividade: quando o crédito novo acelera, consumo e investimento costumam vir atrás.",
        "crédito acelerando sustenta lucros de bancos e varejo e o spread de crédito privado; crédito travando antecede inadimplência maior e é sinal para encurtar o risco em debêntures.",
      );
      leitura(
        s,
        `Em ${mesAno(u.data)}, o crédito era ${pct(u.razao)} do PIB e o hiato estava em ${fSin(u.hiato)} p.p. (${u.hiato > 2 ? "acima do alerta de Basileia" : u.hiato > -2 ? "perto da tendência" : "crédito abaixo da tendência"}). O impulso de crédito em ${mesAno(u.data_imp)} foi de ${fSin2(u.impulso)} p.p. do PIB: o crédito novo está ${u.impulso > 0 ? "acelerando" : "desacelerando"}.${C.bis && C.bis.v && C.bis.v.length ? ` O BIS, que soma todo o crédito ao setor privado (inclusive dívida externa e títulos), calcula ${fSin(C.bis.v[C.bis.v.length - 1])} p.p. em ${mesAno(C.bis.d[C.bis.d.length - 1])}, com uma medida de crédito mais ampla que a do site.` : ""}`,
      );
      blocoSeries(
        s,
        est("credito"),
        [
          [
            "h",
            "Hiato de crédito (p.p. do PIB)",
            () => [
              {nome: "Hiato (cálculo do site)", cor: COR[0], rows: serie(C.hiato)},
              ...(C.bis ? [{nome: "Hiato (BIS)", cor: COR[1], tracejada: true, rows: serie(C.bis)}] : []),
            ],
          ],
          [
            "r",
            "Crédito ÷ PIB e tendência",
            () => [
              {nome: "Crédito ÷ PIB (%)", cor: COR[0], rows: serie(C.razao)},
              {nome: "Tendência (HP unilateral)", cor: COR[1], tracejada: true, rows: serie(C.tendencia)},
            ],
          ],
          ["i", "Impulso de crédito", () => [{nome: "Impulso de crédito (p.p. do PIB)", cor: COR[0], rows: serie(C.impulso)}]],
        ],
        d,
        {preset: "Tudo", mensal: true, fy: f1, fTip: (v) => f2(v), zero: true, H: 280, aria: "Hiato de crédito"},
      );
      out.push(s);
    }
    depois("Atividade", out);
  }

  // ---------------------------------------------------------------- Fiscal: leque da dívida
  function leque(g, F) {
    g.replaceChildren();
    const W = Math.max(300, g.clientWidth),
      H = 320,
      m = {t: 12, r: W < 600 ? 34 : 50, b: 28, l: 44};
    const hist = F.historico.anos.map((a, i) => ({a, v: F.historico.v[i]})).filter((r) => r.a >= F.anos[0] - 10 && r.a < F.anos[0]);
    const xs = [...hist.map((r) => r.a), ...F.anos];
    const ys = [...hist.map((r) => r.v), ...F.p["5"], ...F.p["95"], ...F.base];
    const x = d3.scaleLinear(d3.extent(xs), [m.l, W - m.r]),
      y = d3.scaleLinear(d3.extent(ys), [H - m.b, m.t]).nice();
    const svg = d3
      .select(g)
      .append("svg")
      .attr("width", W)
      .attr("height", H)
      .attr("role", "img")
      .attr("aria-label", "Leque da dívida bruta");
    svg
      .append("g")
      .attr("transform", `translate(0,${H - m.b})`)
      .call(
        d3
          .axisBottom(x)
          .ticks(W < 600 ? 5 : 10)
          .tickFormat(d3.format("d"))
          .tickSizeOuter(0),
      );
    svg.append("g").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(f0).tickSizeOuter(0));
    const faixa = (lo, hi, cor) =>
      svg
        .append("path")
        .attr("fill", cor)
        .attr(
          "d",
          d3.area(
            (i) => x(F.anos[i]),
            (i) => y(F.p[lo][i]),
            (i) => y(F.p[hi][i]),
          )(F.anos.map((_, i) => i)),
        );
    faixa("5", "95", "#DDEDFF");
    faixa("10", "90", "#98BFE7");
    faixa("25", "75", "#4A86C8");
    const ln = d3.line(
      (p) => x(p[0]),
      (p) => y(p[1]),
    );
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", "#242F3A")
      .attr("stroke-width", 2)
      .attr("d", ln([...hist.map((r) => [r.a, r.v]), [F.anos[0], F.base[0]]]));
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", "#C98500")
      .attr("stroke-width", 2.5)
      .attr("stroke-dasharray", "5 3")
      .attr("d", ln(F.anos.map((a, i) => [a, F.base[i]])));
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", "#103B60")
      .attr("stroke-width", 2)
      .attr("d", ln(F.anos.map((a, i) => [a, F.p["50"][i]])));
    const ultA = F.anos.length - 1;
    [
      ["90", F.p["90"][ultA]],
      ["50", F.p["50"][ultA]],
      ["10", F.p["10"][ultA]],
    ].forEach(([q, v]) =>
      svg
        .append("text")
        .attr("x", x(F.anos[ultA]) + 4)
        .attr("y", y(v))
        .attr("dy", "0.35em")
        .attr("font-size", 11)
        .attr("fill", "#465768")
        .text(f0(v)),
    );
    // dica
    const tip = el("div", {class: "tip"});
    tip.hidden = true;
    g.appendChild(tip);
    svg
      .append("rect")
      .attr("x", m.l)
      .attr("y", m.t)
      .attr("width", W - m.l - m.r)
      .attr("height", H - m.t - m.b)
      .attr("fill", "transparent")
      .on("pointermove", (ev) => {
        const [px, py] = d3.pointer(ev, g),
          a = Math.round(x.invert(px)),
          i = F.anos.indexOf(a),
          h = hist.find((r) => r.a === a);
        if (i < 0 && !h) {
          tip.hidden = true;
          return;
        }
        tip.replaceChildren(
          el("div", {class: "th", text: String(a)}),
          ...(h
            ? [el("div", {class: "tr"}, el("span", {text: "Dívida bruta (dez)"}), el("span", {text: pct(h.v)}))]
            : [
                ...[
                  ["Focus", F.base[i]],
                  ["Mediana das simulações", F.p["50"][i]],
                ].sort((u, v) => v[1] - u[1]),
                ["50% central", `${f0(F.p["25"][i])} a ${f0(F.p["75"][i])}`],
                ["80% central", `${f0(F.p["10"][i])} a ${f0(F.p["90"][i])}`],
                ["90% central", `${f0(F.p["5"][i])} a ${f0(F.p["95"][i])}`],
              ].map(([k, v]) =>
                el("div", {class: "tr"}, el("span", {text: k}), el("span", {text: typeof v === "number" ? pct(v) : v + "%"})),
              )),
        );
        tip.hidden = false;
        const w = tip.offsetWidth;
        let left = px + 14;
        if (left + w > W) left = px - w - 14;
        tip.style.left = Math.max(0, left) + "px";
        tip.style.top = Math.max(0, py - 10) + "px";
      })
      .on("pointerleave", () => {
        tip.hidden = true;
      });
  }
  function fiscal() {
    const F = (AM.fiscal || {}).leque || {};
    if (!F.anos) return;
    const s = nova(
      "Leque da dívida: cenários com choques (FMI)",
      `Dívida bruta do governo geral (% do PIB) em ${F.n.toLocaleString("pt-BR")} simulações, no formato da análise estocástica do FMI (Sovereign Risk and Debt Sustainability Framework). Cenário central: Focus de ${fd(F.focus_data)} (dívida, primário, PIB e IPCA; os juros implícitos saem da própria trajetória do Focus). Choques: juros implícitos, crescimento nominal e primário sorteados juntos dos erros históricos de 12 meses desde ${F.choques_desde}, com persistência estimada (AR(1)).`,
    );
    explica(
      s,
      "o tom mais escuro é onde a dívida cai em metade das simulações; o mais claro, em 90%. O tracejado laranja é o Focus. Leque largo e inclinado para cima = a dívida sobe na maior parte dos cenários, não só no central.",
      "o FMI usa a chance de a dívida cair em 5 anos e a largura do leque para classificar o risco soberano. Probabilidade baixa de a dívida cair sustenta prêmio fiscal na NTN-B longa e no câmbio.",
    );
    const u = F.anos.length - 1;
    leitura(
      s,
      `Pelo Focus, a dívida vai de ${pct(F.base[0])} do PIB em ${F.anos[0]} a ${pct(F.base[u])} em ${F.anos[u]}. Com os choques históricos, em ${F.anos[u]} ela fica entre ${pct(F.p["10"][u])} e ${pct(F.p["90"][u])} em 80% dos casos. Chance de a dívida de ${F.anos[u]} ser menor que a de ${F.anos[0]}: ${f0(F.prob_cai * 100)}%. Chance de passar de 90% do PIB: ${f0(F.prob_acima["90"] * 100)}%; de 100%: ${f0(F.prob_acima["100"] * 100)}%.`,
    );
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    leque(g, F);
    legenda(s, [
      ["Dívida bruta (histórico, dezembro)", {cor: "#242F3A"}],
      ["Focus", {cor: "#C98500", tracejada: true}],
      ["Mediana das simulações", {cor: "#103B60"}],
      ["50% / 80% / 90% das simulações", {faixa: true}],
    ]);
    nota(
      s,
      `Último dado do BCB: ${pct(F.ultimo.dbgg)} em ${mesAno(F.ultimo.mes + "-01")}. Persistência dos choques (AR(1) anual): juros ${f2(F.rho.i_impl_bruta)}, crescimento ${f2(F.rho.g_nom)}, primário ${f2(F.rho.prim12)}. O Focus só vai até ${F.anos[u]} para PIB e IPCA, por isso o leque tem ${u} anos à frente.`,
    );
    depois("Simulador da dívida bruta", [s]);
  }

  // ---------------------------------------------------------------- Exterior: EUA
  function exterior(d) {
    const E = (AM.exterior || {}).eua || {},
      out = [];
    if (E.juro_real_fed) {
      const s = nova(
        "EUA: juro neutro (r*) e regra de Taylor do Fed",
        "r*: juro real neutro dos EUA estimado pelo modelo de Holston, Laubach e Williams (Fed de Nova York, trimestral). Juro real do Fed: Fed Funds efetivo menos o núcleo do PCE em 12 meses. Regra de Taylor com o r* do modelo: r* + núcleo do PCE + 0,5 × (núcleo − 2%) + 0,5 × hiato, com hiato pela lei de Okun (2 × (4,2% − desemprego)).",
      );
      explica(
        s,
        "juro real do Fed acima do r* = política restritiva. Fed Funds acima da regra = Fed mais duro do que a regra pede, o que costuma anteceder cortes quando a inflação cede.",
        "o juro americano é a referência do dólar e do custo de capital no mundo: um Fed restritivo por mais tempo pressiona o real, encarece o hedge e reduz o espaço para a Selic cair.",
      );
      const ult = (x) => (x && x.v.length ? x.v[x.v.length - 1] : null),
        uD = (x) => (x && x.d.length ? x.d[x.d.length - 1] : null);
      const rstarRecente = E.rstar && uD(E.rstar) >= "2020-01-01";
      if (rstarRecente)
        leitura(
          s,
          `O r* mais recente (${mesAno(uD(E.rstar))}) é ${pct(ult(E.rstar))}; o juro real do Fed em ${mesAno(uD(E.juro_real_fed))} é ${pct(ult(E.juro_real_fed))}, ${ult(E.juro_real_fed) > ult(E.rstar) ? `${f1(ult(E.juro_real_fed) - ult(E.rstar))} p.p. acima do neutro: política restritiva` : "abaixo do neutro: política estimulativa"}.${E.taylor_hlw ? ` A regra de Taylor com esse r* pede Fed Funds de ${pct(ult(E.taylor_hlw))}, contra ${pct(ult(E.fed_funds))}.` : ""}`,
        );
      else nota(s, "O r* do Fed de Nova York entra na próxima coleta; por enquanto, só o juro real do Fed.");
      blocoSeries(
        s,
        est("rstar"),
        [
          [
            "r",
            "Juro real × r*",
            () => [
              {nome: "Juro real do Fed (Fed Funds − núcleo PCE)", cor: COR[0], rows: serie(E.juro_real_fed)},
              ...(rstarRecente ? [{nome: "r* (Holston-Laubach-Williams)", cor: COR[1], rows: serie(E.rstar)}] : []),
            ],
          ],
          ...(rstarRecente && E.taylor_hlw
            ? [
                [
                  "t",
                  "Fed Funds × regra",
                  () => [
                    {nome: "Fed Funds efetivo", cor: COR[0], rows: serie(E.fed_funds)},
                    {nome: "Regra de Taylor com o r*", cor: COR[1], rows: serie(E.taylor_hlw)},
                  ],
                ],
              ]
            : []),
        ],
        d,
        {preset: "10 anos", mensal: true, fy: f1, fTip: (v) => f2(v) + "%", zero: true, H: 280, aria: "Juro neutro dos EUA"},
      );
      out.push(s);
    }
    const temPCE = E.pce_oferta && E.pce_demanda;
    if (temPCE || E.gscpi || E.ebp || E.gdpnow) {
      const s = nova(
        "EUA: inflação por oferta e demanda, cadeias de suprimento, crédito e GDPNow",
        "Inflação do PCE em 12 meses dividida entre o que vem de oferta e de demanda (Shapiro, Fed de São Francisco). Pressão nas cadeias globais de suprimento (GSCPI, Fed de Nova York; zero = média, em desvios-padrão). Excess bond premium (Gilchrist e Zakrajšek, Fed): a parte do spread das empresas que não é risco de calote, um termômetro do apetite por risco. GDPNow: estimativa do PIB do trimestre do Fed de Atlanta (% anualizado).",
      );
      explica(
        s,
        "inflação puxada por demanda responde a juros; a de oferta passa sozinha quando o choque some. GSCPI acima de zero = gargalos. Excess bond premium subindo = investidor exigindo mais para emprestar a empresas, sinal que costuma anteceder desaceleração.",
        "ajuda a ler o próximo passo do Fed (demanda forte segura cortes) e o risco de recessão nos EUA, que mexe com bolsa global, dólar e o índice 80/20.",
      );
      const ult = (x) => (x && x.v.length ? x.v[x.v.length - 1] : null),
        uD = (x) => (x && x.d.length ? x.d[x.d.length - 1] : null);
      const partes = [];
      if (temPCE)
        partes.push(
          `No PCE de ${mesAno(uD(E.pce_demanda))}, demanda contribui ${f2(ult(E.pce_demanda))} p.p., oferta ${f2(ult(E.pce_oferta))} p.p.${E.pce_ambiguo ? ` e a parte ambígua ${f2(ult(E.pce_ambiguo))} p.p.` : ""}.`,
        );
      if (E.gscpi) partes.push(`GSCPI em ${f2(ult(E.gscpi))} (${mesAno(uD(E.gscpi))}).`);
      if (E.ebp) partes.push(`Excess bond premium em ${f2(ult(E.ebp))} p.p. (${mesAno(uD(E.ebp))}).`);
      if (E.gdpnow) {
        const dg = uD(E.gdpnow);
        partes.push(
          `GDPNow: PIB de ${pct(ult(E.gdpnow))} anualizado no ${Math.floor((+dg.slice(5, 7) - 1) / 3) + 1}º trimestre de ${dg.slice(0, 4)}.`,
        );
      }
      leitura(s, partes.join(" "));
      blocoSeries(
        s,
        est("euaExtra"),
        [
          ...(temPCE
            ? [
                [
                  "pce",
                  "PCE: oferta × demanda",
                  () => [
                    {nome: "Demanda", cor: COR[0], rows: serie(E.pce_demanda)},
                    {nome: "Oferta", cor: COR[1], rows: serie(E.pce_oferta)},
                    ...(E.pce_ambiguo ? [{nome: "Ambíguo", cor: CINZA, tracejada: true, rows: serie(E.pce_ambiguo)}] : []),
                  ],
                ],
              ]
            : []),
          ...(E.gscpi ? [["g", "Cadeias de suprimento (GSCPI)", () => [{nome: "GSCPI", cor: COR[0], rows: serie(E.gscpi)}]]] : []),
          ...(E.ebp
            ? [
                [
                  "e",
                  "Excess bond premium",
                  () => [
                    {nome: "Excess bond premium", cor: COR[0], rows: serie(E.ebp)},
                    ...(E.gz_spread ? [{nome: "Spread GZ (total)", cor: COR[1], tracejada: true, rows: serie(E.gz_spread)}] : []),
                  ],
                ],
              ]
            : []),
          ...(E.gdpnow ? [["n", "GDPNow", () => [{nome: "GDPNow (% anualizado)", cor: COR[0], pontos: true, rows: serie(E.gdpnow)}]]] : []),
        ],
        d,
        {preset: "5 anos", mensal: true, fy: f1, fTip: (v) => f2(v), zero: true, H: 280, aria: "Indicadores dos EUA"},
      );
      out.push(s);
    }
    const g = (ORDEM_SECOES.exterior || []).find((x) => x[0] === "Estados Unidos");
    if (g)
      ["EUA: juro neutro", "EUA: inflação por oferta"].forEach((t) => {
        if (!g[1].includes(t)) g[1].push(t);
      });
  }

  // ---------------------------------------------------------------- Posicionamento: regimes
  const COR_REG = {Recuperação: "#006940", Aquecimento: "#C98500", Estagflação: "#B43938", Desaceleração: "#276EAA"};
  function relogio(g, R) {
    g.replaceChildren();
    const W = Math.max(300, Math.min(560, g.clientWidth)),
      H = W * 0.8,
      m = {t: 18, r: 18, b: 34, l: 44};
    const P = R.pontos.filter((p) => p.dc != null && p.di != null);
    const lim = (k) => Math.max(0.3, d3.max(P, (p) => Math.abs(p[k])) * 1.15);
    const x = d3.scaleLinear([-lim("dc"), lim("dc")], [m.l, W - m.r]),
      y = d3.scaleLinear([-lim("di"), lim("di")], [H - m.b, m.t]);
    const svg = d3
      .select(g)
      .append("svg")
      .attr("width", W)
      .attr("height", H)
      .attr("role", "img")
      .attr("aria-label", "Relógio de investimento: crescimento e inflação");
    [
      ["Recuperação", 1, -1],
      ["Aquecimento", 1, 1],
      ["Estagflação", -1, 1],
      ["Desaceleração", -1, -1],
    ].forEach(([n, sx, sy]) => {
      const x0 = sx > 0 ? x(0) : m.l,
        y0 = sy > 0 ? m.t : y(0);
      svg
        .append("rect")
        .attr("x", x0)
        .attr("y", y0)
        .attr("width", (W - m.r - m.l) / 2)
        .attr("height", (H - m.b - m.t) / 2)
        .attr("fill", COR_REG[n])
        .attr("opacity", 0.08);
      svg
        .append("text")
        .attr("x", sx > 0 ? W - m.r - 6 : m.l + 6)
        .attr("y", sy > 0 ? m.t + 14 : H - m.b - 8)
        .attr("text-anchor", sx > 0 ? "end" : "start")
        .attr("font-size", 12)
        .attr("font-weight", 600)
        .attr("fill", COR_REG[n])
        .text(n);
    });
    // números na borda, e só as linhas do zero no meio: o rastro não passa por cima deles
    svg
      .append("g")
      .attr("transform", `translate(0,${H - m.b})`)
      .call(d3.axisBottom(x).ticks(5).tickFormat(fSin).tickSize(0).tickPadding(6))
      .select(".domain")
      .remove();
    svg
      .append("g")
      .attr("transform", `translate(${m.l},0)`)
      .call(d3.axisLeft(y).ticks(5).tickFormat(fSin).tickSize(0).tickPadding(6))
      .select(".domain")
      .remove();
    [
      [x(0), x(0), m.t, H - m.b],
      [m.l, W - m.r, y(0), y(0)],
    ].forEach(([x1, x2, y1, y2]) =>
      svg.append("line").attr("x1", x1).attr("x2", x2).attr("y1", y1).attr("y2", y2).attr("stroke", "#8FA1B2"),
    );
    svg
      .append("text")
      .attr("x", W - m.r)
      .attr("y", H - 2)
      .attr("text-anchor", "end")
      .attr("font-size", 11)
      .style("fill", "var(--texto-2)")
      .text("crescimento acelerando →");
    svg.append("text").attr("x", 4).attr("y", 12).attr("font-size", 11).style("fill", "var(--texto-2)").text("↑ inflação acelerando");
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", "#8FA1B2")
      .attr("stroke-width", 1.5)
      .attr(
        "d",
        d3.line(
          (p) => x(p.dc),
          (p) => y(p.di),
        )(P),
      );
    svg
      .append("g")
      .selectAll("circle")
      .data(P)
      .join("circle")
      .attr("cx", (p) => x(p.dc))
      .attr("cy", (p) => y(p.di))
      .attr("r", (p, i) => (i === P.length - 1 ? 6 : 3))
      .attr("fill", (p, i) => (i === P.length - 1 ? COR_REG[p.reg] : "#AEBDCB"))
      .attr("stroke", "#fff")
      .append("title")
      .text((p) => `${mesAno(p.mes + "-01")}: crescimento ${fSin2(p.dc)} p.p., inflação ${fSin2(p.di)} p.p. (${p.reg})`);
    const u = P[P.length - 1];
    // rótulo do mês atual: do lado de fora do eixo vertical e sem passar da borda; rótulos dos eixos que encostam nele somem
    const lx = x(u.dc),
      esqDoEixo = lx < x(0),
      rot = svg
        .append("text")
        .attr("x", esqDoEixo ? lx - 9 : lx + 9)
        .attr("y", y(u.di))
        .attr("dy", "0.35em")
        .attr("text-anchor", esqDoEixo ? "end" : "start")
        .attr("font-size", 11)
        .attr("font-weight", 600)
        .style("fill", "var(--texto)")
        .text(mesAno(u.mes + "-01"));
    const br = rot.node().getBBox();
    if (!esqDoEixo && br.x + br.width > W - 2) rot.attr("x", lx - 9).attr("text-anchor", "end");
    if (esqDoEixo && br.x < 2) rot.attr("x", lx + 9).attr("text-anchor", "start");
    {
      const p0 = P[0],
        perto = Math.abs(x(p0.dc) - lx) < 60 && Math.abs(y(p0.di) - y(u.di)) < 16; // onde o rastro começa
      if (!perto)
        svg
          .append("text")
          .attr("x", x(p0.dc))
          .attr("y", y(p0.di) - 8)
          .attr("text-anchor", x(p0.dc) - m.l < 30 ? "start" : "middle")
          .attr("font-size", 11)
          .style("fill", "var(--texto-2)")
          .text(mesAno(p0.mes + "-01"));
    }
    const b2 = rot.node().getBBox();
    svg.selectAll(".tick text").each(function () {
      const t = this.getBBox(),
        m2 = this.getCTM(),
        r2 = svg.node().getCTM().inverse().multiply(m2),
        x1 = t.x + r2.e,
        y1 = t.y + r2.f;
      if (x1 < b2.x + b2.width + 2 && x1 + t.width > b2.x - 2 && y1 < b2.y + b2.height && y1 + t.height > b2.y)
        d3.select(this).attr("display", "none");
    });
  }
  function posicionamento() {
    const R = (AM.posicionamento || {}).regimes || {};
    if (!R.tabela) return;
    const a = R.atual;
    const s = nova(
      "Regimes de crescimento e inflação: o que rendeu em cada um",
      `Relógio de investimento (Merrill Lynch, 2004) com dados do Brasil, desde ${mesAno(R.inicio + "-01")}. Crescimento: IBC-Br (média de 3 meses sobre 1 ano antes) contra 3 meses atrás. Inflação: média dos 7 núcleos do IPCA em 12 meses contra 3 meses atrás. Retornos com o regime que se conhecia na época (o de 3 meses antes, porque o IBC-Br sai em meados do segundo mês seguinte). A série do IBC-Br é a de hoje, já revisada: a da época podia ser um pouco diferente.`,
    );
    s.classList.add("regimes-pos"); // só nas abas Visão e cenários e Sugestão de alocação (CSS): antes repetia nas sete
    explica(
      s,
      "cada quadrante é um regime. O ponto colorido é o mês mais recente e o rastro, os 12 meses anteriores. A tabela mostra o retorno anualizado de cada classe nos meses de cada regime e quanto ficou acima ou abaixo do CDI.",
      "mostra quais classes costumam ganhar no regime em que estamos e para onde o rastro aponta. É média histórica, com poucos ciclos: serve para checar se a carteira está coerente com o regime, não como regra de alocação.",
    );
    const linha = R.tabela.find((t) => t.regime === a.reg) || {ativos: {}};
    const CO = linha.comum || {},
      rank = Object.entries(CO.sobre_cdi || {}).sort((p, q) => q[1] - p[1]);
    leitura(
      s,
      `Em ${mesAno(a.mes + "-01")}, o regime é ${a.reg}: o crescimento do IBC-Br ${a.dc >= 0 ? "acelera" : "desacelera"} (${fSin2(a.dc)} p.p. em 3 meses, a ${pct(a.cres)} em 12 meses) e a inflação dos núcleos ${a.di >= 0 ? "acelera" : "desacelera"} (${fSin2(a.di)} p.p., a ${pct(a.infl)})${Math.min(Math.abs(a.dc), Math.abs(a.di)) < 0.1 ? "; o ponto está quase na fronteira entre dois regimes, então a classificação pode mudar com o próximo dado" : ""}. ${rank.length ? `Nos ${CO.meses} meses desse regime em que todas as classes têm dado (desde ${CO.inicio.slice(0, 4)}), o melhor foi ${rank[0][0]} (${fSin(rank[0][1])} p.p. ao ano sobre o CDI) e o pior, ${rank[rank.length - 1][0]} (${fSin(rank[rank.length - 1][1])} p.p.).` : "Ainda não há meses suficientes desse regime para comparar as classes."}`,
    );
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    relogio(g, R);
    // por que o último ponto fica uns dois meses atrás (pergunta de 18/12/2026): o IBC-Br sai cerca de 45 dias depois do mês
    {
      const [ya, ma] = a.mes.split("-").map(Number),
        prox = new Date(Date.UTC(ya, ma, 1)),
        sai = new Date(Date.UTC(ya, ma + 2, 1));
      s.appendChild(
        el("p", {
          class: "nota",
          text: `O último ponto é ${mesAno(a.mes + "-01")}, o mês mais recente com IBC-Br e núcleos publicados. O IBC-Br de ${mesAno(prox.toISOString().slice(0, 10))} sai em meados de ${mesAno(sai.toISOString().slice(0, 10))}; os núcleos do IPCA saem antes, por volta do dia 10 do mês seguinte.`,
        }),
      );
    }
    if (!est("regimes").modo) est("regimes").modo = "sobre_cdi";
    const caixa = el("div");
    const tab = () => {
      caixa.replaceChildren();
      const k = est("regimes").modo;
      tabela(
        caixa,
        ["Classe", ...R.tabela.map((t) => `${t.regime} (${t.meses} meses)`)],
        R.ativos.map((at) => [
          at,
          ...R.tabela.map((t) => {
            const v = t.ativos[at];
            if (!v) return "–";
            const sp = el("span", {text: k === "anual" ? f1(v.anual) + "%" : at === "CDI" ? "–" : fSin(v.sobre_cdi) + " p.p."});
            if (k !== "anual" && at !== "CDI") sp.style.color = v.sobre_cdi >= 0 ? "var(--pos)" : "var(--neg)";
            if (t.regime === a.reg) sp.style.fontWeight = "700";
            return sp;
          }),
        ]),
      );
    };
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Mostrar:"}),
        grupoOpcoes(
          [
            ["sobre_cdi", "Acima do CDI"],
            ["anual", "Retorno anualizado"],
          ],
          est("regimes").modo,
          (v) => {
            est("regimes").modo = v;
            tab();
          },
        ),
      ),
    );
    s.appendChild(caixa);
    tab();
    nota(
      s,
      "Retornos em reais. IDA e índice 80/20 têm menos meses (começam em 2009 e 2008), então a tabela não serve para comparar uma classe com outra em períodos diferentes; a frase acima compara só os meses em comum. Média de poucos ciclos: um regime pode ter sido dominado por um único episódio (2008, 2015, 2020). A aba Indicadores próprios, na página Brasil, classifica o país com o indicador antecedente da OCDE e o IPCA cheio; perto da virada de um regime para outro, as duas páginas podem mostrar regimes diferentes. Não é recomendação de investimento.",
    );
  }

  // ---------------------------------------------------------------- liga nas páginas
  const embrulhar = (chave, f) => {
    const v = VISOES[chave];
    if (!v) return;
    const orig = v.desenhar;
    v.desenhar = (d) => {
      orig(d);
      const p = PARTE;
      PARTE = null;
      try {
        f(d);
      } catch (e) {
        console.error("análises macro:", e);
      }
      PARTE = p;
    };
  };
  if (AM.brasil) embrulhar("brasil", brasil);
  if (AM.atividade) embrulhar("atividade", atividade);
  if (AM.juros) embrulhar("di1", juros);
  if (AM.fiscal) embrulhar("fiscal", fiscal);
  if (AM.exterior) embrulhar("exterior", exterior);
  if (AM.posicionamento) embrulhar("posicionamento", posicionamento);
})();
