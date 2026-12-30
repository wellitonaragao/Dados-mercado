// ---------------- aba Política monetária: juros, liquidez e crédito

// Política monetária hoje: Selic meta, efetiva e CDI.
function pmHoje({IND, U}) {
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
}

// Juro real ex-ante contra o juro neutro.
function pmJuroNeutro({JR}) {
  // ---------------------------------------------------------- 2. juro real × neutro
  if (!(JR.exante || []).length) return;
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

// Liquidez: base monetária, compulsórios e compromissadas.
function pmLiquidez({est, IND}) {
  // ---------------------------------------------------------- 3. liquidez
  const LQ = IND.liquidez || {};
  if (!Object.keys(LQ).length) return;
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

// Crédito: estoque, concessões, taxas, spread e inadimplência.
function pmCredito({est, IND}) {
  // ---------------------------------------------------------- 4. crédito
  const CR = IND.credito || {};
  if (!Object.keys(CR).length) return;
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
