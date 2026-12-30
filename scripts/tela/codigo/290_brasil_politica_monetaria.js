// ============================================================ visão Política monetária (scripts/contas/politica_monetaria.py, etapa 04)
const PM = D.pm || {};
const fPMs = L.format("+.2f"),
  fPM1 = L.format(",.1f"),
  fPMi = L.format(",.0f");
const pmPct = (v, k = 2) => (v == null ? "–" : L.format(`.${k}f`)(v) + "%");
const pmPP = (v, k = 2) => (v == null ? "–" : L.format(`+.${k}f`)(v) + " p.p.");
const pmBps = (v) => (v == null ? "–" : L.format("+,.0f")(v) + " bps");
const pmSer = (pares) => (pares || []).filter((p) => p[1] != null).map(([dd, v]) => ({x: pData(dd), y: v}));
const pmIso = d3.utcFormat("%Y-%m-%d");
function pmLinhas(g, series, opts = {}) {
  const todos = series.flatMap((s) => s.pts);
  linhas(
    g,
    Object.assign(
      {
        fx: d3.utcFormat("%Y"),
        fy: f1,
        fTip: (v) => f2(v),
        aria: opts.aria || "",
        series,
        H: 300,
        tituloTip: (xv) => fData(new Date(xv)),
        ticks: todos.length ? ticksAnos(pmIso(d3.min(todos, (p) => p.x)), pmIso(d3.max(todos, (p) => p.x))) : null,
      },
      opts,
    ),
  );
}
// Comparação de dois textos: frases novas (sublinhadas), removidas (riscadas) e alteradas (só as palavras trocadas marcadas).
function pmDiff(caixa, cmp) {
  caixa.replaceChildren();
  (cmp.blocos || []).forEach((b) => {
    if (b.tipo === "igual") {
      caixa.appendChild(
        el("p", {class: "pm-igual", text: `(${b.n} ${b.n === 1 ? "frase igual" : "frases iguais"} ao documento anterior)`}),
      );
      return;
    }
    if (b.tipo === "nova") {
      caixa.appendChild(el("p", {}, el("ins", {text: b.texto})));
      return;
    }
    if (b.tipo === "removida") {
      caixa.appendChild(el("p", {}, el("del", {text: b.texto})));
      return;
    }
    const p = el("p");
    b.palavras.forEach(([t, txt], i) => {
      if (i) p.appendChild(document.createTextNode(" "));
      p.appendChild(t === "=" ? document.createTextNode(txt) : el(t === "+" ? "ins" : "del", {text: txt}));
    });
    caixa.appendChild(p);
  });
}
// Crédito das famílias, swap cambial e Focus por grupo (dados de scripts/contas/extra_painel.py).
function pmFamilias(est) {
  const F = (PM.extra || {}).familias;
  if (!F) return;
  const s = secao(
    "Famílias: dívida, parcela da renda e juros do crédito livre",
    "Parcela da renda comprometida com o serviço da dívida (SGS 29034), dívida em relação à renda de 12 meses, com e sem crédito imobiliário (SGS 29037 e 29038), e taxa média do crédito livre para pessoas físicas e empresas (SGS 20740 e 20718). Banco Central, mensal.",
  );
  erGrafico(
    s,
    est,
    "famRenda",
    [
      {nome: "Renda comprometida", cor: COR[0], largura: 2.5, pts: erSer(F, "comprometimento")},
      {nome: "Endividamento", cor: COR[1], pts: erSer(F, "endividamento")},
      {nome: "Endividamento sem imóvel", cor: COR[2], tracejada: true, pts: erSer(F, "sem_imobiliario")},
    ],
    {aria: "Dívida das famílias em relação à renda", fTip: (v) => f2(v) + "%"},
    "10",
  );
  s.appendChild(el("p", {class: "sub", text: "Juros do crédito livre, % ao ano"}));
  erGrafico(
    s,
    est,
    "famJuros",
    [
      {nome: "Pessoas físicas", cor: COR[3], pts: erSer(F, "juros_pf")},
      {nome: "Empresas", cor: COR[4], pts: erSer(F, "juros_pj")},
    ],
    {aria: "Juros do crédito livre", fTip: (v) => f1(v) + "%"},
    "10",
  );
  const c = erSer(F, "comprometimento"),
    u = erUlt(c),
    pf = erUlt(erSer(F, "juros_pf"));
  if (u) {
    const max = Math.max(...c.map((p) => p.y)),
      ano = c.find((p) => p.d === `${+u.d.slice(0, 4) - 1}${u.d.slice(4)}`);
    leitura(
      s,
      `Em ${mesAno(u.d)}, as famílias gastavam ${erPct(u.y)} da renda com dívidas${ano ? `, ${u.y >= ano.y ? "alta" : "queda"} de ${erN(Math.abs(u.y - ano.y), 2)} ponto em 12 meses` : ""}${u.y >= max ? ", o maior valor da série" : `; o maior valor da série é ${erPct(max)}`}.${pf ? ` O crédito livre custava ${erPct(pf.y, 1)} ao ano para pessoas físicas em ${mesAno(pf.d)}.` : ""}`,
    );
  }
  explica(
    s,
    "a parcela comprometida mede o aperto do mês (juros e amortização sobre a renda); o endividamento mede o estoque. O crédito livre é o de taxa negociada entre banco e cliente, onde a Selic chega mais rápido.",
    "renda comprometida alta costuma anteceder mais atraso e menos consumo, o que afeta bancos, varejo e crédito privado.",
  );
}
function pmSwap(est) {
  const W = (PM.extra || {}).swap;
  if (!W) return;
  const s = secao(
    "Swap cambial e linhas de dólar do Banco Central",
    "Valor em aberto dos contratos de swap cambial (SGS 29723) e saldo das linhas de dólar com compromisso de recompra (SGS 29722), em US$ bilhões, diários. O cronograma de vencimentos não entra: o BC não oferece mais um arquivo aberto para ele.",
  );
  erGrafico(
    s,
    est,
    "swap",
    [
      {nome: "Swap cambial", cor: COR[0], largura: 2.5, pts: erSer(W, "swap")},
      {nome: "Linhas com recompra", cor: COR[1], pts: erSer(W, "linhas")},
    ],
    {aria: "Swap cambial e linhas de dólar", fTip: (v) => "US$ " + f1(v) + " bi", zero: true},
    "10",
  );
  const p = erSer(W, "swap"),
    u = erUlt(p),
    l = u && erSer(W, "linhas").find((x) => x.d === u.d);
  if (u) {
    const ref = d3.utcYear.offset(u.x, -1),
      a = p.filter((x) => x.x <= ref).slice(-1)[0];
    leitura(
      s,
      `Em ${fd(u.d)}, o BC tinha US$ ${erN(u.y, 1)} bilhões em swaps cambiais${a ? ` (US$ ${erN(a.y, 1)} bilhões um ano antes)` : ""}${l ? ` e US$ ${erN(l.y, 1)} bilhões em linhas com recompra` : ""}.`,
    );
  }
  explica(
    s,
    "no swap cambial o BC paga a variação do dólar e recebe juros: equivale a vender proteção em dólar sem gastar reservas. Nas linhas com recompra ele entrega dólares e os recebe de volta na data combinada.",
    "o estoque mostra quanta proteção o mercado tem do BC e quanto precisa ser rolado; reduzir o estoque retira proteção e pode pressionar o real.",
  );
}
function pmFocusGrupos(est) {
  const F = (PM.extra || {}).focus;
  if (!F || !(F.tabela || []).length) return;
  const s = secao(
    "Focus: preços por grupo, desocupação e contas externas",
    `Medianas do Focus de ${fd(F.data)} (API Olinda do Banco Central) para o ano corrente e o seguinte, comparadas com ${fd(F.antes)}, quatro semanas antes. Preços e desocupação em %; contas externas em US$ bilhões.`,
  );
  tabela(
    s,
    ["Indicador", "Unidade", "Ano", "Mediana", "4 semanas antes", "Mudança", "Respondentes"],
    F.tabela.map((r) => [
      r.indicador,
      r.unidade,
      String(r.ano),
      erN(r.mediana, 2),
      r.antes == null ? "–" : erN(r.antes, 2),
      r.antes == null ? "–" : fPMs(r.mediana - r.antes),
      r.respondentes == null ? "–" : String(r.respondentes),
    ]),
  );
  const nomes = Object.keys(F.series || {});
  if (nomes.length) {
    if (!nomes.includes(est.grupo)) est.grupo = nomes[0];
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      box.appendChild(el("p", {class: "sub", text: `Mediana para ${F.ano_serie}, semanal (${F.unidades[est.grupo]})`}));
      const g = el("div", {class: "grafico"});
      box.appendChild(g);
      pmLinhas(g, [{nome: est.grupo, cor: COR[0], pts: pmSer(F.series[est.grupo])}], {aria: "Expectativa do Focus: " + est.grupo, H: 260});
    };
    selectEm(
      s,
      "Gráfico",
      nomes.map((n) => [n, n]),
      est.grupo,
      (v) => {
        est.grupo = v;
        des();
      },
    );
    s.appendChild(box);
    des();
  }
  const sv = F.tabela.find((r) => r.indicador === "IPCA Serviços" && r.ano === F.ano_serie);
  if (sv)
    leitura(
      s,
      `O mercado espera IPCA de serviços em ${erPct(sv.mediana)} em ${sv.ano}${sv.antes != null ? (Math.abs(sv.mediana - sv.antes) < 0.05 ? ", praticamente sem mudança em quatro semanas" : `, ${sv.mediana > sv.antes ? "acima" : "abaixo"} dos ${erPct(sv.antes)} de quatro semanas antes`) : ""}.`,
    );
  explica(
    s,
    "o IPCA se divide em preços livres e administrados; serviços são a parte dos livres que mais responde ao aquecimento do mercado de trabalho. Nas contas externas, conta corrente negativa é coberta por investimento e dívida vindos de fora.",
    "serviços são o que o Copom mais observa para saber se a inflação está perdendo força; as contas externas ajudam a avaliar a dependência de capital estrangeiro e o risco para o câmbio.",
  );
}
function visaoPoliticaMonetaria(d) {
  const est =
    ESTADO.pm ||
    (ESTADO.pm = {
      ind: "IPCA",
      ano: null,
      com: null,
      ata: null,
      h: "1",
      neutro: null,
      pinf: null,
      phi: null,
      fonteHiato: "hp",
      no: "selic",
      var: "taxa_credito",
      liq: "nivel",
    });
  const IND = PM.indicadores || {},
    JR = PM.juro_real || {},
    EX = PM.expectativas || {},
    CP = PM.copom || {};
  if (!IND.selic_meta) {
    const s0 = secao("Política monetária", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados de política monetária nesta versão da página.");
    return;
  }
  const U = IND.ultimos || {},
    ultC = (CP.historico || []).slice(-1)[0],
    prox = (CP.futuras || [])[0];
  cartoes([
    {
      rot: "Selic meta",
      val: pmPct(U.selic_meta && U.selic_meta.valor),
      var: ultC
        ? `${ultC.var_bps ? (ultC.var_bps > 0 ? "alta" : "corte") + " de " + Math.abs(ultC.var_bps) + " bps" : "mantida"} em ${fd(ultC.data)}`
        : "",
      serie: (IND.selic_meta || []).slice(-104).map((p) => p[1]),
    },
    {
      rot: "Selic efetiva",
      val: pmPct(U.selic_efetiva && U.selic_efetiva.valor),
      var: U.selic_efetiva ? `taxa média das operações compromissadas de 1 dia, ${fd(U.selic_efetiva.data)}` : "",
    },
    {rot: "CDI", val: pmPct(U.cdi && U.cdi.valor), var: U.cdi ? `taxa dos depósitos interbancários, ${fd(U.cdi.data)}` : ""},
    {
      rot: "Juro real ex-ante",
      val: pmPct(JR.ultimo_exante),
      var:
        JR.ultimo_neutro_focus != null
          ? `contra ${pmPct(JR.ultimo_neutro_focus)} de juro real de longo prazo no Focus`
          : "Selic meta ÷ IPCA esperado em 12 meses",
    },
    {
      rot: "Próxima reunião do Copom",
      val: prox ? fd(prox) : "–",
      var: prox ? "calendário oficial do Banco Central" : "calendário não publicado",
    },
  ]);

  // ---------------------------------------------------------- 1. painel
  const s1 = secao(
    "Política monetária hoje: Selic meta, efetiva e CDI",
    "A Selic meta é a taxa que o Copom decide. A Selic efetiva é a média das operações compromissadas de um dia com títulos públicos (SGS 1178) e o CDI é a média dos empréstimos de um dia entre bancos (SGS 4389). As duas ficam um pouco abaixo da meta, porque o Banco Central faz as operações em torno dela.",
  );
  if ((IND.efetiva_menos_meta || []).length) {
    const g1 = areaGrafico(s1);
    s1.insertBefore(el("p", {class: "sub", text: "Diferença entre a Selic efetiva e a meta (pontos-base)"}), g1);
    pmLinhas(g1, [{nome: "Efetiva − meta", cor: COR[0], pts: pmSer(IND.efetiva_menos_meta)}], {
      aria: "Selic efetiva menos meta",
      H: 240,
      marcos: false,
      fy: (v) => fPMi(v),
      fTip: (v) => fPM1(v) + " bps",
      zero: true,
    });
  }
  if (U.selic_meta && U.selic_efetiva)
    leitura(
      s1,
      `Selic meta de ${pmPct(U.selic_meta.valor)} e efetiva de ${pmPct(U.selic_efetiva.valor)} (${fPMi((U.selic_efetiva.valor - U.selic_meta.valor) * 100)} bps). ${U.cdi ? `O CDI, que remunera a maior parte da renda fixa pós-fixada, está em ${pmPct(U.cdi.valor)}.` : ""}`,
    );
  explica(
    s1,
    "as três taxas andam juntas, por isso o gráfico mostra só a distância entre a efetiva e a meta, pequena e estável (hoje perto de 0,10 ponto); o histórico da meta está no calendário do Copom, mais abaixo. Diferenças fora do normal costumam vir de fim de mês, de fim de ano ou de pressão de liquidez.",
    "é a taxa que remunera o caixa de famílias, empresas e fundos e a base de toda a curva de juros. O que o Copom faz com a meta muda o custo do crédito, o retorno do CDI e o preço de títulos prefixados.",
  );

  // ---------------------------------------------------------- 2. juro real × neutro
  if ((JR.exante || []).length) {
    const s2 = secao(
      "Juro real ex-ante contra o juro neutro",
      `Juro real ex-ante = (1 + Selic meta) ÷ (1 + IPCA esperado pelo Focus nos 12 meses seguintes) − 1. Como medida de mercado do juro neutro, a Selic real esperada pelo Focus para daqui a três anos (Selic ÷ IPCA do mesmo ano). Estimativas publicadas do juro neutro aparecem como pontos de referência. O juro ex-post e a comparação com outras estimativas estão na aba Brasil – juros e inflação. O ano-alvo do Focus avança em cada 1º de janeiro, e essa medida pode saltar na virada sem notícia nova.`,
    );
    const refs = JR.referencias || [];
    const ser2 = [
      {nome: "Juro real ex-ante", cor: COR[0], largura: 2.5, pts: pmSer(JR.exante)},
      {nome: "Juro real de longo prazo no Focus (aproximação do neutro)", cor: COR[1], tracejada: true, pts: pmSer(JR.neutro_focus)},
      ...refs
        .filter((r) => r.valor != null && r.data)
        .map((r, i) => ({nome: r.nome, cor: COR[2 + (i % 5)], soPontos: true, pts: [{x: pData(r.data), y: r.valor}]})),
    ];
    legenda(
      s2,
      ser2.map((o) => [o.nome, o]),
    );
    pmLinhas(areaGrafico(s2), ser2, {aria: "Juro real ex-ante e juro neutro", fTip: (v) => f2(v) + "%", zero: true});
    if (JR.ultimo_exante != null && JR.ultimo_neutro_focus != null) {
      const gap = JR.ultimo_exante - JR.ultimo_neutro_focus;
      leitura(
        s2,
        `Em ${fd(JR.data)}, o juro real ex-ante é ${pmPct(JR.ultimo_exante)}, ${pmPP(gap)} contra o juro real de longo prazo esperado pelo Focus (${pmPct(JR.ultimo_neutro_focus)}). ${gap > 1 ? "Pela régua do próprio mercado, a política está claramente restritiva." : gap > 0 ? "Política levemente restritiva por essa régua." : "Por essa régua, a política não está restritiva."} A conclusão depende da estimativa de neutro escolhida.`,
      );
    }
    s2.appendChild(
      el("p", {
        class: "nota",
        text:
          "Referências: " +
          (refs.length
            ? refs.map((r) => `${r.nome}: ${pmPct(r.valor, 1)} (${r.fonte})`).join("; ")
            : "nenhuma estimativa publicada cadastrada") +
          ". O juro neutro não é observado: cada método dá um número, e a diferença entre eles costuma passar de 1 ponto.",
      }),
    );
    explica(
      s2,
      "linha do ex-ante acima da linha do neutro = juro real acima do nível que não estimula nem freia a economia (política contracionista); abaixo = estimulativa. A distância é mais informativa que o nível.",
      "é a medida do aperto monetário que gestores usam para calibrar quanto espaço há para cortes. Juro real muito acima do neutro tende a esfriar a atividade e o crédito e a favorecer títulos longos quando os cortes chegam.",
    );
  }

  // ---------------------------------------------------------- 3. liquidez
  const LQ = IND.liquidez || {};
  if (Object.keys(LQ).length) {
    const s3 = secao(
      "Liquidez: base monetária, compulsórios e compromissadas",
      "Base monetária restrita (papel-moeda emitido + reservas bancárias, SGS 1788), recolhimentos compulsórios (saldo total, SGS 17633) e operações compromissadas com títulos federais em poder do público, componente dos agregados M3 e M4 (SGS 1839). Valores em R$ bilhões, ou variação em 12 meses.",
    );
    selectEm(
      s3,
      "Mostrar",
      [
        ["nivel", "Saldo (R$ bilhões)"],
        ["var12", "Variação em 12 meses (%)"],
      ],
      est.liq,
      (v) => {
        est.liq = v;
        des3();
      },
    );
    const leg3 = el("div"),
      g3 = el("div", {class: "grafico"});
    s3.append(leg3, g3);
    const NOM = {
      base: "Base monetária restrita",
      compulsorios: "Compulsórios",
      compromissadas: "Compromissadas com títulos federais (M3/M4)",
    };
    const des3 = () => {
      const ser = Object.keys(NOM)
        .filter((k) => LQ[k])
        .map((k, i) => ({nome: NOM[k], cor: COR[i], pts: pmSer(LQ[k][est.liq])}));
      leg3.replaceChildren();
      legenda(
        leg3,
        ser.map((o) => [o.nome, o]),
      );
      pmLinhas(g3, ser, {
        aria: "Agregados de liquidez",
        fy: est.liq === "nivel" ? (v) => fPMi(v) : f1,
        fTip: (v) => (est.liq === "nivel" ? "R$ " + fPMi(v) + " bi" : f1(v) + "%"),
        zero: est.liq === "var12",
        H: 280,
      });
    };
    des3();
    const ub = LQ.base && LQ.base.nivel.slice(-1)[0],
      uc = LQ.compulsorios && LQ.compulsorios.nivel.slice(-1)[0];
    if (ub && uc)
      leitura(s3, `Em ${mesAno(ub[0])}, base monetária de R$ ${fPMi(ub[1])} bilhões e compulsórios de R$ ${fPMi(uc[1])} bilhões.`);
    s3.appendChild(
      el("p", {
        class: "nota",
        text: "Limitação: a série do estoque de compromissadas do próprio Banco Central (que mede quanto ele enxuga do sistema todo dia) não foi localizada no SGS com nome conferido; a série usada aqui é a parte das compromissadas que entra nos agregados monetários, como informa o SGS.",
      }),
    );
    explica(
      s3,
      "a base sobe com mais papel-moeda e reservas; os compulsórios são a parte dos depósitos que os bancos deixam presa no Banco Central. Aumento do compulsório retira dinheiro que poderia virar crédito; redução libera.",
      "no regime de metas, a Selic é o instrumento principal, e a liquidez se ajusta para a taxa ficar na meta. Compulsórios e compromissadas mostram a outra ponta: quanto dinheiro sobra ou falta no sistema e como o Banco Central age em momentos de estresse.",
    );
  }

  // ---------------------------------------------------------- 4. crédito
  const CR = IND.credito || {};
  if (Object.keys(CR).length) {
    const s4 = secao(
      "Crédito: estoque, concessões, taxas, spread e inadimplência",
      "Saldo total de crédito (SGS 20539), concessões novas somadas em 12 meses (SGS 20631), taxa média de juros das operações (SGS 20714), spread médio (SGS 20783) e inadimplência acima de 90 dias (SGS 21082, 21083 e 21084). Linha tracejada: Selic meta média do mês, para comparar.",
    );
    const OP = [
      ["taxa", "Taxa média e spread (% a.a.)"],
      ["inad", "Inadimplência (% da carteira)"],
      ["concessoes", "Concessões em 12 meses (R$ bilhões)"],
      ["cresc", "Crescimento em 12 meses (%)"],
      ["estoque", "Saldo (R$ bilhões)"],
    ];
    if (!OP.some((o) => o[0] === est.cred)) est.cred = "taxa";
    selectEm(s4, "Mostrar", OP, est.cred, (v) => {
      est.cred = v;
      des4();
    });
    const leg4 = el("div"),
      g4 = el("div", {class: "grafico"});
    s4.append(leg4, g4);
    const sel = {nome: "Selic meta (média do mês)", cor: CINZA, tracejada: true, pts: pmSer(CR.selic_media_mes)};
    const des4 = () => {
      const ser =
        est.cred === "taxa"
          ? [
              {nome: "Taxa média do crédito", cor: COR[0], pts: pmSer(CR.taxa)},
              {nome: "Spread médio", cor: COR[1], pts: pmSer(CR.spread)},
              sel,
            ]
          : est.cred === "inad"
            ? [
                {nome: "Total", cor: COR[0], pts: pmSer(CR.inadimplencia)},
                {nome: "Pessoa física", cor: COR[1], pts: pmSer(CR.inadimplencia_pf)},
                {nome: "Pessoa jurídica", cor: COR[2], pts: pmSer(CR.inadimplencia_pj)},
              ]
            : est.cred === "concessoes"
              ? [{nome: "Concessões em 12 meses", cor: COR[0], pts: pmSer(CR.concessoes_12m)}]
              : est.cred === "cresc"
                ? [
                    {nome: "Saldo", cor: COR[0], pts: pmSer(CR.estoque_var12)},
                    {nome: "Concessões em 12 meses", cor: COR[1], pts: pmSer(CR.concessoes_var12)},
                  ]
                : [{nome: "Saldo de crédito", cor: COR[0], pts: pmSer(CR.estoque)}];
      leg4.replaceChildren();
      legenda(
        leg4,
        ser.map((o) => [o.nome, o]),
      );
      const bi = est.cred === "concessoes" || est.cred === "estoque";
      pmLinhas(g4, ser, {
        aria: "Indicadores de crédito",
        fy: bi ? (v) => fPMi(v) : f1,
        fTip: (v) => (bi ? "R$ " + fPMi(v) + " bi" : f2(v) + "%"),
        zero: est.cred === "cresc",
        H: 280,
      });
    };
    des4();
    const t = (CR.taxa || []).slice(-1)[0],
      sp = (CR.spread || []).slice(-1)[0],
      ina = (CR.inadimplencia || []).slice(-1)[0];
    if (t && sp)
      leitura(
        s4,
        `Em ${mesAno(t[0])}, taxa média de ${pmPct(t[1])} ao ano, spread de ${f2(sp[1])} pontos${ina ? ` e inadimplência de ${pmPct(ina[1])} da carteira` : ""}. Séries de taxas, spread e concessões começam em 2011.`,
      );
    explica(
      s4,
      "a taxa do crédito acompanha a Selic com atraso de alguns meses; o spread é a diferença entre o que o banco cobra e quanto paga para captar e sobe quando cresce o risco de calote. Concessões são o crédito novo: respondem antes do saldo.",
      "o crédito é o principal canal pelo qual a Selic chega ao consumo e ao investimento. Concessões caindo e inadimplência subindo costumam aparecer meses depois do início de um ciclo de alta e pesam sobre bancos, varejo e debêntures de empresas mais alavancadas.",
    );
  }

  pmFamilias(est);
  pmSwap(est);

  // ---------------------------------------------------------- 5. monitor de expectativas
  if ((EX.tabela || []).length) {
    const s5 = secao(
      "Monitor de expectativas (Focus): estatísticas e revisões",
      `Focus – Relatório de Mercado de ${fd(EX.data)} (API Olinda do Banco Central): mediana, média, desvio-padrão, mínimo, máximo e número de respondentes de cada projeção anual, com a revisão da mediana em 1, 4 e 13 semanas (referências: ${Object.entries(
        EX.revisoes_ref || {},
      )
        .map(([w, dd]) => `${w} sem. = ${dd ? fd(dd) : "–"}`)
        .join(", ")}). Para o IPCA, a distância até o centro da meta de cada ano.`,
    );
    const NOMEI = {IPCA: "IPCA (%)", Selic: "Selic no fim do ano (%)", "PIB Total": "PIB (%)", Câmbio: "Câmbio no fim do ano (R$/US$)"};
    tabela(
      s5,
      [
        "Indicador",
        "Ano",
        "Mediana",
        "Média",
        "Desvio",
        "Mín.–máx.",
        "Respond.",
        "Rev. 1 sem.",
        "Rev. 4 sem.",
        "Rev. 13 sem.",
        "Meta (centro)",
        "Mediana − meta",
      ],
      EX.tabela.map((r) => [
        NOMEI[r.indicador] || r.indicador,
        String(r.ano),
        f2(r.mediana),
        f2(r.media),
        f2(r.desvio),
        `${f2(r.minimo)} a ${f2(r.maximo)}`,
        r.respondentes != null ? String(r.respondentes) : "–",
        r.rev_1s != null ? fPMs(r.rev_1s) : "–",
        r.rev_4s != null ? fPMs(r.rev_4s) : "–",
        r.rev_13s != null ? fPMs(r.rev_13s) : "–",
        r.meta != null ? f2(r.meta) : "",
        r.desvio_meta != null ? fPMs(r.desvio_meta) : "",
      ]),
    );
    const ip = EX.tabela.filter((r) => r.indicador === "IPCA"),
      ip1 = ip[1] || ip[0];
    if (ip1)
      leitura(
        s5,
        `IPCA esperado para ${ip1.ano}: ${pmPct(ip1.mediana)} (mediana de ${ip1.respondentes} respondentes), ${pmPP(ip1.desvio_meta)} contra o centro da meta de ${pmPct(ip1.meta, 1)}. Em 13 semanas, a mediana ${ip1.rev_13s > 0.05 ? "subiu " + pmPP(ip1.rev_13s).replace("+", "") : ip1.rev_13s < -0.05 ? "caiu " + pmPP(-ip1.rev_13s).replace("+", "") : "ficou praticamente igual"}.`,
      );
    explica(
      s5,
      "mediana e média próximas indicam projeções bem distribuídas; desvio-padrão alto ou mínimo e máximo distantes indicam incerteza e desacordo entre os analistas. Revisões consecutivas na mesma direção mostram para onde o consenso está andando.",
      "o Copom acompanha as expectativas de perto: o regime de metas funciona quando o mercado acredita que a inflação volta para a meta. Revisões para cima nas projeções de prazo mais longo pressionam a curva de juros e tendem a adiar cortes.",
    );

    pmFocusGrupos(est);

    // histórico com faixa mínimo–máximo
    const s6 = secao(
      "Histórico das expectativas: mediana, média e dispersão",
      "Evolução semanal da projeção para um ano escolhido (horizonte fixo): mediana, média e a faixa entre a menor e a maior projeção. Embaixo, o desvio-padrão; o quadro de cada ponto traz o número de respondentes.",
    );
    const inds = Array.from(new Set(EX.tabela.map((r) => r.indicador)));
    if (!est.ano || !(EX.anos || []).includes(est.ano)) est.ano = (EX.anos || [])[1] || (EX.anos || [])[0];
    selectEm(
      s6,
      "Indicador",
      inds.map((i) => [i, NOMEI[i] || i]),
      est.ind,
      (v) => {
        est.ind = v;
        des6();
      },
    );
    selectEm(
      s6,
      "Ano",
      (EX.anos || []).map((a) => [String(a), String(a)]),
      String(est.ano),
      (v) => {
        est.ano = +v;
        des6();
      },
    );
    const leg6 = el("div"),
      g6 = el("div", {class: "grafico"}),
      g6b = el("div", {class: "grafico"});
    s6.append(leg6, g6, el("p", {class: "sub", text: "Desvio-padrão das projeções"}), g6b);
    const des6 = () => {
      const H = (EX.historico || {})[`${est.ind}|${est.ano}`] || [];
      const ser = [
        {nome: "Mediana", cor: COR[0], largura: 2.5, pts: H.map((r) => ({x: pData(r[0]), y: r[1]}))},
        {nome: "Média", cor: COR[1], tracejada: true, pts: H.map((r) => ({x: pData(r[0]), y: r[2]}))},
      ];
      const ehIPCA = est.ind === "IPCA",
        meta = ehIPCA && PM.metas ? (PM.metas[String(est.ano)] || [])[0] : null;
      if (meta != null && H.length)
        ser.push({
          nome: `Centro da meta de ${est.ano}`,
          cor: CINZA,
          pontilhada: true,
          pts: [
            {x: pData(H[0][0]), y: meta},
            {x: pData(H[H.length - 1][0]), y: meta},
          ],
        });
      leg6.replaceChildren();
      legenda(leg6, [...ser.map((o) => [o.nome, o]), ["Mínimo a máximo", {faixa: true}]]);
      linhas(g6, {
        fx: fMesAnoT,
        fy: f2,
        fTip: (v) => f2(v),
        aria: "Histórico da projeção do Focus",
        series: ser,
        H: 300,
        marcos: false,
        banda: H.filter((r) => r[3] != null && r[4] != null).map((r) => ({x: pData(r[0]), lo: r[3], hi: r[4]})),
        tituloTip: (xv) => "Semana de " + fData(new Date(xv)),
      });
      linhas(g6b, {
        fx: fMesAnoT,
        fy: f2,
        aria: "Desvio-padrão das projeções",
        H: 180,
        marcos: false,
        variacao: false,
        tituloTip: (xv) => "Semana de " + fData(new Date(xv)),
        fTip: (v, p) => (p && p.resp != null ? `${f2(v)} (${p.resp} respondentes)` : f2(v)),
        series: [
          {nome: "Desvio-padrão", cor: COR[4], pts: H.filter((r) => r[5] != null).map((r) => ({x: pData(r[0]), y: r[5], resp: r[6]}))},
        ],
      });
    };
    des6();
    explica(
      s6,
      "cada ponto é a última projeção da semana para o mesmo ano-calendário. Conforme o ano se aproxima, a faixa entre mínimo e máximo estreita, porque parte da inflação ou do PIB já é conhecida.",
      "ver a dispersão evita ler a mediana como certeza. Uma faixa que abre de repente indica choque ou dúvida sobre a política econômica, o que costuma vir junto com mais prêmio na curva de juros.",
    );

    // desancoragem
    const s7 = secao(
      "Desancoragem: expectativas contra a meta",
      `IPCA esperado pelo Focus para o ano seguinte e para dois anos à frente, menos o centro da meta de cada ano. Faixas de leitura: até ${f2(EX.limiar_desancoragem)} ponto = expectativas próximas da meta; acima disso = desancoragem (regra didática deste site, não do Banco Central). O botão "12 meses à frente" usa o IPCA esperado nos 12 meses seguintes (horizonte móvel).`,
    );
    selectEm(
      s7,
      "Horizonte",
      [
        ["1", "Ano seguinte"],
        ["2", "Dois anos à frente"],
        ["movel", "12 meses à frente (móvel)"],
      ],
      est.h,
      (v) => {
        est.h = v;
        des7();
      },
    );
    const leg7 = el("div"),
      g7 = el("div", {class: "grafico"});
    s7.append(leg7, g7);
    const des7 = () => {
      let ser;
      if (est.h === "movel") ser = [{nome: "IPCA esperado nos 12 meses seguintes", cor: COR[0], pts: pmSer(EX.movel_ipca12m)}];
      else {
        const R = (EX.desancoragem || {})[est.h] || [];
        ser = [
          {
            nome: "Mediana − centro da meta (p.p.)",
            cor: COR[0],
            largura: 2.5,
            pts: R.filter((r) => r[4] != null).map((r) => ({x: pData(r[0]), y: r[4], ano: r[1], med: r[2], meta: r[3]})),
          },
          {
            nome: "Limite didático de desancoragem",
            cor: CINZA,
            pontilhada: true,
            pts: R.length
              ? [
                  {x: pData(R[0][0]), y: EX.limiar_desancoragem},
                  {x: pData(R[R.length - 1][0]), y: EX.limiar_desancoragem},
                ]
              : [],
          },
        ];
      }
      leg7.replaceChildren();
      legenda(
        leg7,
        ser.map((o) => [o.nome, o]),
      );
      linhas(g7, {
        fx: d3.utcFormat("%Y"),
        fy: f1,
        aria: "Desancoragem das expectativas",
        series: ser,
        H: 280,
        zero: est.h !== "movel",
        tituloTip: (xv) => "Semana de " + fData(new Date(xv)),
        fTip: (v, p) => (p && p.ano ? `${fPMs(v)} p.p. (IPCA ${p.ano}: ${f2(p.med)}% contra meta de ${f2(p.meta)}%)` : f2(v)),
      });
    };
    des7();
    const D1 = ((EX.desancoragem || {})["1"] || []).slice(-1)[0],
      D2 = ((EX.desancoragem || {})["2"] || []).slice(-1)[0];
    if (D1 && D2)
      leitura(
        s7,
        `IPCA esperado para ${D1[1]} está ${pmPP(D1[4])} da meta e para ${D2[1]}, ${pmPP(D2[4])}. ${Math.max(D1[4], D2[4]) > EX.limiar_desancoragem ? "Pela régua deste site, as expectativas estão desancoradas também no horizonte mais longo, o que costuma manter o Copom mais duro." : "As expectativas de prazo mais longo estão perto da meta."}`,
      );
    explica(
      s7,
      "acima de zero, o mercado espera inflação acima da meta naquele ano. O horizonte de dois anos pesa mais, porque é onde a política monetária atual ainda consegue agir e onde o Copom diz mirar (horizonte relevante).",
      "expectativas desancoradas tornam a inflação mais difícil de baixar (reajustes de preços e salários passam a embutir a inflação esperada) e exigem juro real mais alto por mais tempo.",
    );

    // Focus por reunião × curva
    if ((EX.reunioes || []).length) {
      const s8 = secao(
        "Focus por reunião do Copom contra a curva de juros",
        `Selic esperada depois de cada reunião: estatísticas do Focus de ${EX.reunioes_data ? fd(EX.reunioes_data) : "–"} (mediana, média, desvio, mínimo, máximo e respondentes) e a Selic implícita na curva de DI${EX.implicita_data ? ` de ${fd(EX.implicita_data)}` : ""} (método da aba Curva e ferramentas de renda fixa). Na segunda tabela, a inflação implícita contra o Focus no mesmo prazo.`,
      );
      tabela(
        s8,
        ["Reunião", "Mediana", "Média", "Desvio", "Mín.–máx.", "Respond.", "Implícita na curva", "Curva − Focus (bps)"],
        EX.reunioes.map((r) => [
          r.reuniao,
          f2(r.mediana),
          f2(r.media),
          f2(r.desvio),
          `${f2(r.minimo)} a ${f2(r.maximo)}`,
          r.respondentes != null ? String(r.respondentes) : "–",
          r.implicita != null ? f2(r.implicita) : "–",
          r.implicita != null ? pmBps((r.implicita - r.mediana) * 100) : "–",
        ]),
      );
      if ((EX.mercado_inflacao || []).length)
        tabela(
          s8,
          ["Prazo", "Inflação implícita (curva real)", "Focus no mesmo prazo", "Diferença (p.p.)"],
          EX.mercado_inflacao
            .filter((r) => r.implicita != null)
            .map((r) => [
              `${r.anos} ${r.anos === 1 ? "ano" : "anos"}`,
              pmPct(r.implicita),
              pmPct(r.focus),
              r.diferenca != null ? fPMs(r.diferenca) : "–",
            ]),
        );
      explica(
        s8,
        "curva acima do Focus = mercado cobra mais juros do que os analistas esperam de Selic (prêmio de risco ou aposta em alta); abaixo = mercado aposta em cortes maiores. Na inflação, implícita acima do Focus inclui prêmio de risco de inflação.",
        "a diferença entre o que os analistas projetam e o que está nos preços é a base de qualquer decisão entre pós-fixado, prefixado e IPCA+.",
      );
    }
  }

  // ---------------------------------------------------------- 6. Copom: calendário e decisões
  const HC = CP.historico || [];
  if (HC.length) {
    const s9 = secao(
      "Calendário e histórico de decisões do Copom",
      `Próximas reuniões (${CP.calendario_fonte || "calendário oficial"}) e decisões desde 2000. A taxa das reuniões anteriores a 2015 vem da meta da Selic em vigor no dia seguinte (SGS 432), porque a lista de comunicados do Banco Central não traz a taxa nesses anos.`,
    );
    if ((CP.futuras || []).length)
      s9.appendChild(el("p", {}, el("b", {text: "Próximas reuniões: "}), CP.futuras.map((x) => fd(x)).join(" · ")));
    // seletor de período (pedido de 18/12/2026) e sem a tabela das 12 últimas decisões, que repetia o gráfico (a dica mostra cada decisão)
    const est9 = ESTADO.copomHist || (ESTADO.copomHist = {preset: "Tudo"}),
      fim9 = d3.max([d, HC[HC.length - 1].data]);
    let des9 = () => {};
    const bar9 = barraPeriodo(
      s9,
      est9,
      HC.map((r) => r.data),
      fim9,
      () => des9(),
      () => HC[0].data,
      "Começa na primeira decisão da série (2000)",
    );
    const g9 = areaGrafico(s9);
    des9 = () => {
      bar9.aplicar();
      const rows = HC.filter((r) => r.data >= est9.de && r.data <= est9.ate),
        anos = est9.ate.slice(0, 4) - est9.de.slice(0, 4);
      linhas(g9, {
        fx: anos >= 2 ? d3.utcFormat("%Y") : d3.utcFormat("%m/%y"),
        fy: f1,
        aria: "Decisões do Copom",
        H: 260,
        ticks: anos >= 2 ? ticksAnos(est9.de, est9.ate) : undefined,
        nx: (W) => Math.min(rows.length, W < 600 ? 5 : 8),
        vazio: "Nenhuma reunião no período escolhido.",
        tituloTip: (xv) => {
          const r = HC.find((o) => +pData(o.data) === xv);
          return r ? `${r.reuniao}ª reunião, ${fd(r.data)}` : fData(new Date(xv));
        },
        fTip: (v) => f2(v) + "%",
        extraTip: (xv) => {
          const r = HC.find((o) => +pData(o.data) === xv);
          return r ? [["Decisão", r.var_bps == null ? "–" : r.var_bps === 0 ? "manutenção" : pmBps(r.var_bps)]] : [];
        },
        series: [{nome: "Selic após a reunião", cor: COR[0], pontos: true, pts: rows.map((r) => ({x: pData(r.data), y: r.selic}))}],
      });
    };
    des9();
    {
      const u = HC[HC.length - 1];
      leitura(
        s9,
        `Última decisão: ${u.reuniao}ª reunião, em ${fd(u.data)}: ${u.var_bps == null ? "sem registro da mudança" : u.var_bps === 0 ? "manutenção" : (u.var_bps > 0 ? "alta de " : "corte de ") + Math.abs(u.var_bps) + " bps"}, com a Selic em ${pmPct(u.selic)}.`,
      );
    }
    explica(
      s9,
      "cada ponto é uma reunião. Degraus para cima são altas, para baixo, cortes. Passe o mouse sobre um ponto para ver a decisão; use o período para ver só os últimos anos.",
      "a data das reuniões organiza o calendário de risco da renda fixa: a curva de juros precifica cada reunião separadamente (veja a Selic implícita).",
    );

    const s10 = secao(
      "Ciclos de alta e de corte da Selic",
      "Um ciclo começa na primeira decisão de mudar a Selic numa direção e termina na última decisão na mesma direção. Manutenções no meio não encerram o ciclo; só uma decisão na direção oposta encerra.",
    );
    tabela(
      s10,
      ["Direção", "Início", "Fim", "Selic antes", "Selic no fim", "Total (bps)", "Decisões de mudança", "Duração (meses)"],
      (CP.ciclos || [])
        .slice()
        .reverse()
        .map((c) => [
          c.direcao === "alta" ? "Alta" : "Corte",
          fd(c.inicio),
          fd(c.fim),
          c.selic_inicio != null ? pmPct(c.selic_inicio) : "–",
          pmPct(c.selic_fim),
          pmBps(c.total_bps),
          String(c.decisoes),
          fPM1(c.meses),
        ]),
    );
    const ulc = (CP.ciclos || []).slice(-1)[0];
    if (ulc)
      leitura(
        s10,
        `Último ciclo: ${ulc.direcao === "alta" ? "alta" : "corte"} de ${fInt(Math.abs(ulc.total_bps))} bps entre ${fd(ulc.inicio)} e ${fd(ulc.fim)}, de ${pmPct(ulc.selic_inicio)} para ${pmPct(ulc.selic_fim)}. ${ultC && ultC.data > ulc.fim ? `Desde então, a Selic está parada em ${pmPct(ultC.selic)}.` : ""}`,
      );
    explica(
      s10,
      "compare o tamanho e a duração de cada ciclo. Ciclos de alta costumam ser mais rápidos; os de corte, mais longos e às vezes interrompidos.",
      "saber em que ponto do ciclo estamos ajuda a escolher entre pós-fixado, prefixado e IPCA+: o melhor momento para alongar prazo costuma ser perto do fim de um ciclo de alta.",
    );

    // tom
    const TOM = (CP.tom || []).filter((r) => r.data >= "2016-07-01"); // antes disso os comunicados eram curtos demais: o índice pulava de −1 a +1
    if (TOM.length) {
      const s11 = secao(
        "Tom da comunicação do Copom",
        'Contagem de palavras e expressões típicas de aperto (como "elevação", "desancoragem", "riscos de alta") e de afrouxamento (como "redução", "desinflação", "riscos de baixa") em cada comunicado. Índice = (aperto − afrouxamento) ÷ (aperto + afrouxamento), de −1 a +1. A lista completa de palavras está no fim da seção.',
      );
      const g11 = areaGrafico(s11);
      linhas(g11, {
        fx: d3.utcFormat("%Y"),
        fy: f1,
        aria: "Índice de tom dos comunicados",
        H: 240,
        zero: "sempre",
        marcos: false,
        variacao: false,
        tituloTip: (xv) => {
          const r = TOM.find((o) => +pData(o.data) === xv);
          return r ? `${r.reuniao}ª reunião, ${fd(r.data)}` : fData(new Date(xv));
        },
        fTip: (v, p) => (p ? `${fPMs(v)} (${p.a} de aperto, ${p.f} de afrouxamento)` : f2(v)),
        series: [
          {
            nome: "Índice de tom",
            cor: COR[0],
            pontos: true,
            pts: TOM.filter((r) => r.pontuacao != null).map((r) => ({
              x: pData(r.data),
              y: r.pontuacao,
              a: r.n_aperto,
              f: r.n_afrouxamento,
            })),
          },
        ],
      });
      const ut = TOM[TOM.length - 1],
        pt = TOM[TOM.length - 2];
      if (ut && pt)
        leitura(
          s11,
          `No comunicado de ${fd(ut.data)}, índice ${fPMs(ut.pontuacao)} (${ut.n_aperto} termos de aperto e ${ut.n_afrouxamento} de afrouxamento), contra ${fPMs(pt.pontuacao)} na reunião anterior: comunicação ${ut.pontuacao > pt.pontuacao + 0.05 ? "mais dura" : ut.pontuacao < pt.pontuacao - 0.05 ? "mais branda" : "parecida"} pela contagem.`,
        );
      const LX = CP.lexico || {};
      s11.appendChild(
        el(
          "details",
          {class: "explica"},
          el("summary", {}, el("i", {"data-lucide": "list"}), "Palavras contadas"),
          el("p", {}, el("b", {text: "Aperto: "}), (LX.aperto || []).join(", ")),
          el("p", {}, el("b", {text: "Afrouxamento: "}), (LX.afrouxamento || []).join(", ")),
        ),
      );
      s11.appendChild(
        el("p", {
          class: "nota",
          text: 'Limitação: é uma contagem de palavras, sem entender a frase ("não há espaço para redução" conta como afrouxamento). Serve para notar mudanças de vocabulário entre reuniões, não para prever a decisão. O gráfico começa em julho de 2016. Antes disso os comunicados tinham poucas linhas, e duas ou três palavras já levavam o índice ao máximo ou ao mínimo.',
        }),
      );
      explica(
        s11,
        "acima de zero, o texto usa mais vocabulário de aperto; abaixo, de afrouxamento. Mais importante que o nível é a mudança de uma reunião para a outra.",
        "o mercado reage tanto ao que o Copom diz quanto ao que faz. Uma virada de tom costuma mexer nos vértices curtos e médios da curva antes de qualquer mudança na Selic.",
      );
    }

    // comunicados: comparação
    if ((CP.comunicados || []).length) {
      const s12 = secao(
        "Comunicados do Copom: o que mudou",
        "Comparação frase a frase entre o comunicado escolhido e o da reunião anterior. Sublinhado = texto novo; riscado = texto que saiu. Fonte: API do site do Banco Central (comunicados do Copom).",
      );
      const CM = CP.comunicados;
      if (!est.com || !CM.some((c) => String(c.reuniao) === est.com)) est.com = String(CM[CM.length - 1].reuniao);
      selectEm(
        s12,
        "Reunião",
        CM.slice()
          .reverse()
          .map((c) => [String(c.reuniao), `${c.reuniao}ª – ${fd(c.data)}`]),
        est.com,
        (v) => {
          est.com = v;
          des12();
        },
      );
      const inf12 = el("div"),
        cx12 = el("div", {class: "pm-diff"});
      s12.append(inf12, cx12);
      const des12 = () => {
        const c = CM.find((o) => String(o.reuniao) === est.com);
        inf12.replaceChildren(
          el(
            "div",
            {class: "leitura"},
            el("b", {text: c.titulo + ": "}),
            c.comparacao
              ? `semelhança de ${fPMi(c.comparacao.semelhanca * 100)}% com o comunicado da ${c.anterior}ª reunião. Índice de tom: ${c.tom.pontuacao != null ? fPMs(c.tom.pontuacao) : "–"}.`
              : "sem o comunicado anterior para comparar.",
          ),
        );
        if (c.comparacao) pmDiff(cx12, c.comparacao);
        else cx12.replaceChildren(el("p", {text: c.texto}));
        const rU = (((D && D.rs) || {}).bc || {}).copom;
        const uU = rU && rU.ultimo;
        if (uU && uU.resumo && String(uU.reuniao) === est.com) {
          const t = el("div");
          rsResumoCat(t, uU.resumo);
          if (t.firstChild) inf12.append(el("p", {class: "nota", text: "Frases que mudaram, por tema:"}), ...t.childNodes);
        }
      };
      des12();
      explica(
        s12,
        "o Copom repete muito do texto de uma reunião para outra; por isso as mudanças, mesmo de uma palavra, são lidas com atenção. Frases que somem podem indicar fim de uma orientação; frases novas, um sinal para as próximas decisões.",
        "o forward guidance (orientação futura) do Copom está nessas frases. Mudanças de redação já moveram a curva de juros em vários pontos-base no dia seguinte.",
      );
    }
    // atas
    if ((CP.atas || []).length) {
      const s13 = secao(
        "Atas do Copom: o que mudou",
        "As atas saem cerca de uma semana depois da reunião e explicam a decisão em detalhe. Comparação por frase com a ata anterior (só os trechos que mudaram, limitados a 60), índice de tom e link para o PDF oficial.",
      );
      const AT = CP.atas;
      if (!est.ata || !AT.some((c) => String(c.reuniao) === est.ata)) est.ata = String(AT[AT.length - 1].reuniao);
      selectEm(
        s13,
        "Ata",
        AT.slice()
          .reverse()
          .map((c) => [String(c.reuniao), `${c.reuniao}ª – publicada em ${c.publicada ? fd(c.publicada) : fd(c.data)}`]),
        est.ata,
        (v) => {
          est.ata = v;
          des13();
        },
      );
      const inf13 = el("div"),
        cx13 = el("div", {class: "pm-diff"});
      s13.append(inf13, cx13);
      const des13 = () => {
        const c = AT.find((o) => String(o.reuniao) === est.ata);
        inf13.replaceChildren(
          el(
            "div",
            {class: "leitura"},
            el("b", {text: c.titulo + ": "}),
            c.comparacao
              ? `semelhança de ${fPMi(c.comparacao.semelhanca * 100)}% com a ata da ${c.anterior}ª reunião; índice de tom ${c.tom.pontuacao != null ? fPMs(c.tom.pontuacao) : "–"}. `
              : "",
            c.url_pdf ? el("a", {href: c.url_pdf, target: "_blank", rel: "noopener", text: "Abrir o PDF oficial"}) : null,
          ),
        );
        if (c.comparacao) pmDiff(cx13, c.comparacao);
        else cx13.replaceChildren(el("p", {text: "Sem ata anterior guardada para comparar."}));
        const rA = (((D && D.rs) || {}).bc || {}).copom;
        const aA = rA && rA.ata;
        if (aA && aA.resumo && String(aA.reuniao) === est.ata) {
          const t = el("div");
          rsResumoCat(t, aA.resumo);
          if (t.firstChild) inf13.append(el("p", {class: "nota", text: "Frases que mudaram, por tema:"}), ...t.childNodes);
        }
      };
      des13();
      explica(
        s13,
        "procure parágrafos novos sobre o balanço de riscos, o horizonte relevante e as condições para os próximos passos. O tom da ata pode confirmar ou suavizar o do comunicado.",
        "a ata é onde o Copom explica o raciocínio. Ela costuma definir as apostas para a reunião seguinte.",
      );
    }

    // reação do mercado
    const RC = (CP.reacao || []).filter((r) => r.precificado_bps != null || r.reacao_252 != null);
    if (RC.length) {
      const s14 = secao(
        "Reação do mercado às decisões do Copom",
        "Para cada decisão desde 2015: mudança da Selic que a curva de DI precificava no próprio dia da reunião (ajuste da B3, que sai antes do anúncio, à noite), decisão tomada, surpresa (decisão − precificado) e variação dos vértices de 1, 2 e 5 anos do dia da reunião para o dia útil seguinte.",
      );
      const g14 = areaGrafico(s14);
      const RG = CELULAR() ? RC.slice(-24) : RC; // no celular, só as últimas 24 decisões: as barras de todas ficariam finas demais
      const ser14 = [
        {
          nome: "Surpresa (bps)",
          cor: COR[0],
          tipo: "colunas",
          pts: RG.filter((r) => r.surpresa_bps != null).map((r) => ({x: pData(r.data), y: r.surpresa_bps})),
        },
        {
          nome: "Reação do DI de 2 anos (bps)",
          cor: COR[2],
          tipo: "colunas",
          pts: RG.filter((r) => r.reacao_504 != null).map((r) => ({x: pData(r.data), y: r.reacao_504})),
        },
      ];
      linhas(g14, {
        fx: d3.utcFormat("%Y"),
        fy: (v) => fPMi(v),
        aria: "Surpresa das decisões e reação do DI de 2 anos",
        H: 280,
        zero: "sempre",
        marcos: false,
        variacao: false,
        tituloTip: (xv) => {
          const r = RC.find((o) => +pData(o.data) === xv);
          return r ? `${r.reuniao}ª reunião, ${fd(r.data)}` : fData(new Date(xv));
        },
        fTip: (v) => fPM1(v) + " bps",
        series: ser14,
      });
      legenda(
        s14,
        ser14.map((o) => [o.nome, o]),
      );
      if (RG.length < RC.length)
        s14.appendChild(el("p", {class: "nota", text: `Gráfico com as últimas ${RG.length} decisões; em tela larga, todas desde 2015.`}));
      tabela(
        s14,
        ["Reunião", "Data", "Precificado", "Decidido", "Surpresa", "DI 1 ano", "DI 2 anos", "DI 5 anos"],
        RC.slice(-12)
          .reverse()
          .map((r) => [
            String(r.reuniao) + "ª",
            fd(r.data),
            r.precificado_bps != null ? pmBps(r.precificado_bps) : "–",
            r.decisao_bps != null ? pmBps(r.decisao_bps) : "–",
            r.surpresa_bps != null ? pmBps(r.surpresa_bps) : "–",
            r.reacao_252 != null ? pmBps(r.reacao_252) : "–",
            r.reacao_504 != null ? pmBps(r.reacao_504) : "–",
            r.reacao_1260 != null ? pmBps(r.reacao_1260) : "–",
          ]),
      );
      const ok = RC.filter((r) => r.surpresa_bps != null),
        grandes = ok.filter((r) => Math.abs(r.surpresa_bps) >= 15);
      leitura(
        s14,
        `Em ${ok.length} decisões com preço calculado, ${grandes.length} tiveram surpresa de 15 bps ou mais. ${grandes.length ? `A mais recente delas: ${grandes[grandes.length - 1].reuniao}ª reunião (${fd(grandes[grandes.length - 1].data)}), ${pmBps(grandes[grandes.length - 1].surpresa_bps)}.` : ""}`,
      );
      s14.appendChild(
        el("p", {
          class: "nota",
          text: "Limitações: o preço vem da mesma Selic implícita da aba Curva e ferramentas (sem suavização), com erro de alguns bps; a reação de um dia mistura a decisão com o comunicado e com outras notícias do dia seguinte. É uma medida descritiva, não um estudo de causa.",
        }),
      );
      explica(
        s14,
        "surpresa positiva = Copom mais duro do que o preço; negativa = mais brando. Compare com a reação dos vértices: se a curva sobe depois de uma decisão sem surpresa, o motivo provavelmente está no comunicado.",
        "a curva já embute boa parte das decisões; o que move os preços é a diferença entre o decidido e o esperado, e a mudança na orientação para as próximas reuniões.",
      );
    }
  }

  // ---------------------------------------------------------- 7. Taylor interativa
  const TY = tabObj(MC.taylor),
    PT = (MC.taylor || {}).parametros || {};
  if (TY.length) {
    const s15 = secao(
      "Regra de Taylor interativa",
      "Escolha o juro neutro, o peso da inflação, o peso do hiato e a fonte do hiato. Selic pela regra = (1 + neutro) × (1 + inflação esperada) − 1 + peso da inflação × (inflação esperada − meta) + peso do hiato × hiato. Inflação esperada = Focus 12 meses; meta = centro do ano; hiato pelo filtro HP do IBC-Br ou o do último Relatório de Política Monetária. Os mesmos dados da Regra de Taylor da aba Brasil – juros e inflação.",
    );
    if (est.neutro == null) {
      est.neutro = PT.juro_neutro_real || 5;
      est.pinf = PT.peso_inflacao || 0.5;
      est.phi = PT.peso_hiato || 0.5;
    }
    const box = el("div", {class: "sim-campos"});
    box.append(
      campoNum("Juro neutro real (% a.a.)", "pm-neutro", 2, 9, 0.1, est.neutro, (v) => {
        est.neutro = v;
        des15();
      }),
      campoNum("Peso da inflação", "pm-pinf", 0, 2, 0.1, est.pinf, (v) => {
        est.pinf = v;
        des15();
      }),
      campoNum("Peso do hiato", "pm-phi", 0, 2, 0.1, est.phi, (v) => {
        est.phi = v;
        des15();
      }),
    );
    s15.appendChild(box);
    selectEm(
      s15,
      "Hiato",
      [
        ["hp", "Filtro HP do IBC-Br"],
        ["bc", "Banco Central (RPM)"],
      ],
      est.fonteHiato,
      (v) => {
        est.fonteHiato = v;
        des15();
      },
    );
    const lei15 = el("div"),
      leg15 = el("div"),
      g15 = el("div", {class: "grafico"});
    s15.append(lei15, leg15, g15);
    const regra = (r) => {
      const h = est.fonteHiato === "bc" ? r.hiato_bc : r.hiato;
      if (r.focus12 == null || r.meta == null || h == null) return null;
      return ((1 + est.neutro / 100) * (1 + r.focus12 / 100) - 1) * 100 + est.pinf * (r.focus12 - r.meta) + est.phi * h;
    };
    const des15 = () => {
      const ser = [
        {
          nome: "Selic meta",
          cor: COR[0],
          largura: 2.5,
          pts: TY.filter((r) => r.selic != null).map((r) => ({x: pData(r.data), y: r.selic})),
        },
        {
          nome: "Selic pela regra (seus parâmetros)",
          cor: COR[1],
          pts: TY.map((r) => ({x: pData(r.data), y: regra(r)})).filter((p) => p.y != null),
        },
      ];
      leg15.replaceChildren();
      legenda(
        leg15,
        ser.map((o) => [o.nome, o]),
      );
      linhas(g15, {
        fx: d3.utcFormat("%Y"),
        fy: f1,
        fTip: (v) => f2(v) + "%",
        aria: "Regra de Taylor interativa",
        series: ser,
        H: 300,
        ticks: ticksAnos(TY[0].data, TY[TY.length - 1].data),
        tituloTip: (xv) => mesAno(new Date(xv).toISOString().slice(0, 10)),
      });
      const u = TY.filter((r) => regra(r) != null && r.selic != null).pop();
      lei15.replaceChildren(
        u
          ? el(
              "div",
              {class: "leitura"},
              el("b", {text: "Leitura com seus parâmetros: "}),
              `em ${mesAno(u.data)}, a regra dá ${pmPct(regra(u))} contra Selic de ${pmPct(u.selic)} (${pmPP(u.selic - regra(u))}). Inflação esperada ${pmPct(u.focus12)}, meta ${pmPct(u.meta, 2)}, hiato ${est.fonteHiato === "bc" ? "do BC" : "HP"} de ${L.format("+.1f")(est.fonteHiato === "bc" ? u.hiato_bc : u.hiato)}%.`,
            )
          : el("div", {class: "leitura", text: "Sem o hiato escolhido para os meses recentes."}),
      );
    };
    des15();
    s15.appendChild(
      el("p", {
        class: "nota",
        text: "A regra não é previsão da decisão do Copom: o Banco Central olha um conjunto maior de informações (balanço de riscos, câmbio, fiscal, expectativas de prazo longo) e não segue fórmula. Taylor (1993) propôs a regra para descrever, de forma aproximada, o comportamento do Fed; os pesos de 0,5 são os da proposta original.",
      }),
    );
    explica(
      s15,
      "mexa no neutro e veja quanto a regra se desloca: cada ponto de neutro move a regra em cerca de um ponto. Peso maior na inflação deixa a regra mais dura quando as expectativas estão acima da meta.",
      "testar a sensibilidade evita conclusões fortes com base em um único número. Se a Selic fica acima da regra mesmo com parâmetros conservadores, há espaço para cortes quando as expectativas cederem.",
    );
  }

  // ---------------------------------------------------------- 8. transmissão (diagrama)
  const TR = PM.transmissao || {};
  if ((TR.nos || []).length) {
    const s16 = secao(
      "Mecanismos de transmissão: diagrama interativo",
      "Caminhos pelos quais uma mudança da Selic chega à economia e à inflação. Clique (ou use Tab e Enter) em um quadro para ver as ligações que saem dele, com o sentido esperado e as condições em que o efeito vale.",
    );
    const W = 900,
      H = 330,
      cx = el("div", {class: "pm-diag tabela-wrap"}),
      info = el("div", {class: "pm-diag-info", "aria-live": "polite"});
    s16.append(cx, info);
    const svg = d3
      .select(cx)
      .append("svg")
      .attr("viewBox", `0 0 ${W} ${H}`)
      .attr("role", "group")
      .attr("aria-label", "Diagrama de transmissão da política monetária");
    svg
      .append("defs")
      .append("marker")
      .attr("id", "pm-seta")
      .attr("viewBox", "0 0 10 10")
      .attr("refX", 9)
      .attr("refY", 5)
      .attr("markerWidth", 7)
      .attr("markerHeight", 7)
      .attr("orient", "auto")
      .append("path")
      .attr("d", "M0,0L10,5L0,10z")
      .attr("fill", "currentColor");
    const mx = d3.max(TR.nos, (n) => n.x) || 1,
      my = d3.max(TR.nos, (n) => n.y) || 1,
      bw = 160,
      bh = 46;
    const P = new Map(
      TR.nos.map((n) => [
        n.id,
        Object.assign({}, n, {x: (bw / 2 + 8 + (n.x * (W - bw - 16)) / mx) / W, y: (bh / 2 + 8 + (n.y * (H - bh - 16)) / my) / H}),
      ]),
    );
    const quebra = (t) => {
      if (t.length <= 20) return [t];
      const ws = t.split(" ");
      let best = 1,
        dif = 1e9;
      for (let i = 1; i < ws.length; i++) {
        const a = ws.slice(0, i).join(" ").length,
          b = ws.slice(i).join(" ").length;
        if (Math.abs(a - b) < dif) {
          dif = Math.abs(a - b);
          best = i;
        }
      }
      return [ws.slice(0, best).join(" "), ws.slice(best).join(" ")];
    };
    const lig = svg
      .append("g")
      .selectAll("line")
      .data(TR.ligacoes)
      .join("line")
      .attr("class", "pm-lig")
      .attr("x1", (l) => P.get(l.de).x * W)
      .attr("y1", (l) => P.get(l.de).y * H)
      .attr("x2", (l) => {
        const a = P.get(l.de),
          b = P.get(l.para),
          dx = (b.x - a.x) * W,
          dy = (b.y - a.y) * H,
          k = Math.max(Math.abs(dx) / (bw / 2 + 6), Math.abs(dy) / (bh / 2 + 6));
        return b.x * W - dx / k;
      })
      .attr("y2", (l) => {
        const a = P.get(l.de),
          b = P.get(l.para),
          dx = (b.x - a.x) * W,
          dy = (b.y - a.y) * H,
          k = Math.max(Math.abs(dx) / (bw / 2 + 6), Math.abs(dy) / (bh / 2 + 6));
        return b.y * H - dy / k;
      })
      .attr("marker-end", "url(#pm-seta)");
    const nos = svg
      .append("g")
      .selectAll("g")
      .data([...P.values()])
      .join("g")
      .attr("class", "pm-no")
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("aria-label", (n) => n.titulo)
      .attr("transform", (n) => `translate(${n.x * W - bw / 2},${n.y * H - bh / 2})`);
    nos.append("rect").attr("width", bw).attr("height", bh).attr("rx", 8);
    nos
      .append("text")
      .attr("text-anchor", "middle")
      .each(function (n) {
        const ls = quebra(n.titulo),
          t = d3.select(this);
        ls.forEach((x, i) =>
          t
            .append("tspan")
            .attr("x", bw / 2)
            .attr("y", bh / 2 + 4 + (i - (ls.length - 1) / 2) * 14)
            .text(x),
        );
      });
    const escolher = (id) => {
      est.no = id;
      const n = P.get(id),
        sai = TR.ligacoes.filter((l) => l.de === id);
      nos.classed("ativo", (o) => o.id === id);
      lig.classed("ativa", (l) => l.de === id).classed("apagada", (l) => l.de !== id);
      const chega = TR.ligacoes.filter((l) => l.para === id).map((l) => P.get(l.de).titulo);
      info.replaceChildren(
        el("h3", {text: n.titulo}),
        chega.length ? el("p", {class: "nota", text: "Recebe efeito de: " + chega.join(", ") + "."}) : el("span"),
        ...sai.map((l) =>
          el(
            "p",
            {},
            el("b", {
              text: `→ ${P.get(l.para).titulo} (${l.sinal === "+" ? "sobe" : l.sinal === "−" || l.sinal === "-" ? "cai" : l.sinal} numa alta da Selic): `,
            }),
            l.texto,
            l.condicao ? el("span", {class: "nota", text: ` Vale quando: ${l.condicao}`}) : null,
          ),
        ),
        sai.length ? el("span") : el("p", {class: "nota", text: "Este é um ponto de chegada do diagrama."}),
      );
    };
    nos
      .on("click", (ev, n) => escolher(n.id))
      .on("keydown", (ev, n) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          escolher(n.id);
        }
      });
    escolher(P.has(est.no) ? est.no : TR.nos[0].id);
    s16.appendChild(el("p", {class: "sub", text: "Sentido indicado para uma alta da Selic; num corte, os sinais se invertem."}));
    if (TR._sobre) s16.appendChild(el("p", {class: "nota", text: TR._sobre}));
    explica(
      s16,
      "as setas mostram o sentido esperado de cada ligação quando a Selic sobe (o contrário vale para cortes). Os efeitos chegam com defasagens diferentes: câmbio e preços de ativos em dias; crédito em meses; atividade e inflação em trimestres.",
      "entender os canais ajuda a ler por que o mercado reage a uma decisão antes de ela mudar a economia, e por que a inflação demora a responder.",
    );
  }

  // ---------------------------------------------------------- 9. ciclos: estudo de eventos
  const EC = PM.estudo_ciclos || {};
  if ((EC.ciclos || []).length) {
    const NV = {
      taxa_credito: "Taxa média do crédito (p.p.)",
      spread: "Spread do crédito (p.p.)",
      concessoes: "Concessões em 12 meses (variação em 12 meses, p.p.)",
      ibc: "IBC-Br (variação em 12 meses, p.p.)",
      ipca12m: "IPCA em 12 meses (p.p.)",
      inadimplencia: "Inadimplência (p.p.)",
      ptax: "Dólar PTAX (variação em 12 meses, p.p.)",
    };
    const s17 = secao(
      "Ciclos passados: o que aconteceu depois",
      `Variação de cada indicador desde o mês anterior ao início de cada ciclo com pelo menos 3 decisões (mês 0 = mês da primeira decisão), de 6 meses antes a ${EC.horizonte[EC.horizonte.length - 1]} meses depois, para ${EC.ciclos.length} ciclos desde 2003. Linhas grossas: média dos ciclos de alta e de corte (só nos meses com pelo menos dois ciclos).`,
    );
    if (!EC.variaveis.includes(est.var)) est.var = EC.variaveis[0];
    selectEm(
      s17,
      "Indicador",
      EC.variaveis.map((k) => [k, NV[k] || k]),
      est.var,
      (v) => {
        est.var = v;
        des17();
      },
    );
    const leg17 = el("div"),
      g17 = el("div", {class: "grafico"});
    s17.append(leg17, g17);
    const des17 = () => {
      const ser = EC.ciclos.map((c) => ({
        nome: `${c.direcao === "alta" ? "Alta" : "Corte"} desde ${mesAno(c.inicio)}`,
        cor: c.direcao === "alta" ? "#D9694A" : "#4A86C8",
        largura: 1,
        pontilhada: true,
        pts: EC.horizonte.map((h, i) => ({x: h, y: c.trilhas[est.var][i]})).filter((p) => p.y != null),
      }));
      ["alta", "corte"].forEach((dd) => {
        const m = ((EC.medias || {})[dd] || {})[est.var];
        if (m)
          ser.push({
            nome: `Média dos ciclos de ${dd}`,
            cor: dd === "alta" ? "#B43938" : "#103B60",
            largura: 3,
            pts: EC.horizonte.map((h, i) => ({x: h, y: m[i]})).filter((p) => p.y != null),
          });
      });
      leg17.replaceChildren();
      legenda(
        leg17,
        ser.filter((o) => o.largura === 3).map((o) => [o.nome, o]),
      );
      linhas(g17, {
        tipoX: "linear",
        fx: L.format("+d"),
        fy: f1,
        fTip: (v) => fPMs(v),
        aria: "Indicadores em torno do início dos ciclos",
        series: ser,
        H: 320,
        zero: "sempre",
        destaque: 0,
        rotX: "Meses desde o início",
        tituloTip: (xv) => `Mês ${xv > 0 ? "+" : ""}${xv} do ciclo`,
      });
    };
    des17();
    s17.appendChild(
      el("p", {
        class: "nota",
        text: "Estudo descritivo: mostra o que aconteceu depois do início dos ciclos, mas não isola o efeito dos juros (no mesmo período agiram choques externos, política fiscal, pandemia). Com poucos ciclos, a média é sensível a cada episódio.",
      }),
    );
    explica(
      s17,
      "escolha um indicador e compare as linhas finas (cada ciclo) com a média. Nos ciclos de alta, a taxa do crédito costuma subir logo; concessões e atividade desaceleram depois de alguns meses; a inflação reage mais tarde.",
      "ajuda a calibrar o tempo dos efeitos da política monetária, tema central para quem decide quando alongar ou encurtar a carteira de renda fixa.",
    );
  }

  // ---------------------------------------------------------- 10. impactos nos investimentos
  const IM = PM.impactos || {};
  if ((IM.linhas || []).length) {
    const s18 = secao(
      "Política monetária e os investimentos",
      "Efeitos esperados de cada movimento da política monetária sobre as classes de ativos, com as condições em que costumam valer e os limites da leitura. Relações qualitativas, apoiadas na literatura e na experiência de mercado; não são previsão nem recomendação.",
    );
    // painel interativo (pedido de 18/12/2026): escolhe o movimento e vê o efeito em cada classe em cartões, sem a tabela larga com rolagem lateral
    const estI = ESTADO.pmImp || (ESTADO.pmImp = {i: "0"});
    if (!IM.linhas[+estI.i]) estI.i = "0";
    if (IM._sobre) s18.appendChild(el("p", {class: "nota pm-aviso", text: IM._sobre}));
    const caixaI = el("div", {class: "pm-imp", "aria-live": "polite"});
    const CLASSES = [
      ["renda_fixa", "Renda fixa", "landmark"],
      ["renda_variavel", "Ações", "line-chart"],
      ["credito", "Crédito privado", "building-2"],
      ["cambio", "Câmbio", "repeat"],
    ];
    const desI = () => {
      const r = IM.linhas[+estI.i];
      caixaI.replaceChildren(
        el("p", {class: "pm-mov"}, el("span", {class: "q", text: "Se acontecer: "}), el("b", {text: r.indicador})),
        el(
          "div",
          {class: "pm-cards"},
          ...CLASSES.map(([k, t, ic]) =>
            el("div", {class: "pm-card"}, el("h4", {}, el("i", {"data-lucide": ic}), t), el("p", {text: r[k] || "–"})),
          ),
        ),
        r.condicoes ? el("p", {class: "pm-cond"}, el("b", {text: "Condições e limites: "}), r.condicoes) : null,
      );
      icones();
    };
    s18.appendChild(
      el(
        "div",
        {class: "atalhos pm-escolha"},
        el("span", {text: "Movimento:"}),
        grupoOpcoes(
          IM.linhas.map((r, k) => [String(k), r.indicador]),
          estI.i,
          (v) => {
            estI.i = v;
            desI();
          },
        ),
      ),
    );
    s18.appendChild(caixaI);
    desI();
    explica(
      s18,
      'escolha um movimento e leia cada cartão como "se acontecer isto, o efeito mais comum nesta classe é aquilo", desde que as condições e limites abaixo dos cartões valham. Os efeitos podem se inverter se o movimento vier junto com piora fiscal ou choque externo.',
      "é a ponte entre o monitor desta aba e a carteira: Selic, expectativas e tom do Copom ajudam a decidir entre pós-fixado, prefixado, IPCA+, bolsa e crédito.",
    );
  }

  // ---------------------------------------------------------- 11. educação
  if ((PM.entenda || []).length) {
    const sEd = secao("Entenda a política monetária", "Dez conceitos para ler esta aba. Abra cada um para ver a explicação e um exemplo.");
    PM.entenda.forEach((t) =>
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
    if ((PM.referencias || []).length)
      sEd.appendChild(
        recolhe(
          "Ver as referências",
          el(
            "ul",
            {},
            ...PM.referencias.map((r) => {
              const m = /^(.*?)\s*(https:\/\/\S+)$/.exec(r);
              return el("li", {}, m ? m[1] + " " : r, m ? el("a", {href: m[2], target: "_blank", rel: "noopener", text: m[2]}) : null);
            }),
          ),
        ),
      );
  }
  icones();
}
