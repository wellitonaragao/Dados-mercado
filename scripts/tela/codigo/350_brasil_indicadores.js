// ============================================================ visão Indicadores próprios (scripts/contas/indicadores_proprios.py, etapa 10)
const IPV = D.ip || {};
const ipD = (d) => pData(d.length === 7 ? d + "-01" : d.slice(0, 10));
const ipSer = (o) =>
  o && o.d ? o.d.map((d, i) => ({x: ipD(d), y: o.v[i], d: d.length === 7 ? d + "-01" : d.slice(0, 10)})).filter((p) => p.y != null) : [];
const ipMes = (m) => (m ? mesAno(m.length === 7 ? m + "-01" : m) : "–");
const ipNota = (s, k) => {
  const t = ((IPV.cfg || {}).notas || {})[k];
  if (t) s.appendChild(el("p", {class: "nota", text: t}));
};
function ipGrafico(s, est, chave, series, opts = {}, padrao = "10", banda = null) {
  const g = el("div", {class: "grafico"});
  legenda(
    s,
    series.map((o) => [o.nome, o]),
  );
  const des = () => {
    const a = +est[chave],
      sc = series.map((o) => ({...o, pts: pfCorte(o.pts, a)}));
    const x0 = d3.min(
      sc.flatMap((o) => o.pts),
      (p) => p.x,
    );
    pmLinhas(g, sc, {...opts, banda: banda ? banda.filter((b) => !x0 || b.x >= x0) : undefined});
  };
  erPeriodo(s, est, chave, des, padrao);
  s.appendChild(g);
  des();
}
function ipComponentes(s, I) {
  tabela(
    s,
    ["Componente", "Fonte", "Último valor", "Desde", "Z-score", "Contribuição", "Correlação com o índice (1ª e 2ª metade)"],
    (I.componentes || []).map((c) => [
      c.nome,
      c.fonte,
      c.ultimo_valor == null ? "–" : `${erN(c.ultimo_valor, 2)} ${c.unidade}`,
      c.desde ? ipMes(c.desde) : "–",
      c.z == null ? "sem dado no mês" : gmSinal(c.z, 2),
      c.contribuicao == null ? "–" : gmSinal(c.contribuicao, 2),
      c.estabilidade ? `${erN(c.estabilidade[0], 2)} e ${erN(c.estabilidade[1], 2)}` : "–",
    ]),
  );
}
function ipValidacao(s, V, rotulos) {
  if (!V) return;
  const linhas = Object.entries(rotulos).map(([k, nome]) => {
    const v = V[k];
    if (!v || !v.n) return [nome, "amostra insuficiente", "–", "–", "–", "–", "–"];
    return [
      nome,
      String(v.n),
      `${ipMes(v.desde)} a ${ipMes(v.ate)}`,
      erN(v.rmse_referencia, 2),
      erN(v.rmse_modelo, 2),
      erN(v.razao, 3),
      v.clark_west_t == null ? "–" : erN(v.clark_west_t, 2),
    ];
  });
  s.appendChild(el("p", {class: "sub", text: `Validação fora da amostra. Alvo: ${V.alvo}. Referência: ${V.referencia}.`}));
  tabela(
    s,
    ["Variante", "Meses testados", "Período", "Erro da referência (RMSE)", "Erro com o índice (RMSE)", "Razão", "Clark-West (t)"],
    linhas,
  );
  const v = V.pesos_iguais;
  if (v && v.n) {
    const txt =
      v.razao < 1 && v.clark_west_t != null && v.clark_west_t > 1.28
        ? "o índice reduziu o erro de previsão e a melhora passa no teste de Clark e West a 10%"
        : v.razao < 1
          ? "o índice reduziu o erro de previsão, mas pouco, sem significância estatística"
          : "o índice não melhorou a previsão do modelo de referência nesse alvo";
    leitura(
      s,
      `Em ${v.n} meses testados, ${txt} (razão ${erN(v.razao, 3)}).${v.rmse_passeio != null ? ` O passeio aleatório (prever que nada muda) teve erro de ${erN(v.rmse_passeio, 2)}.` : ""} Um resultado fraco aqui não invalida o índice como retrato das condições do momento; mostra só que ele não é uma ferramenta de previsão para esse alvo.`,
    );
  }
}
function ipComparacoes(s, I) {
  if (!(I.comparacoes || []).length) return;
  tabela(
    s,
    ["Comparação", "Correlação", "Observações", "Desde"],
    I.comparacoes.map((c) => [
      c.nome,
      erN(c.correlacao, 2),
      String(c.meses || c.semanas),
      c.desde.length === 7 ? ipMes(c.desde) : fd(c.desde),
    ]),
  );
}
function ipEntenda(s, k, I) {
  const E = ((IPV.cfg || {}).entenda || {})[k];
  if (!E) return;
  const itens = [
    ["O problema que resolve", E.problema],
    ["Por que essas variáveis", E.variaveis],
    ["Transformações", E.transformacoes],
    ["O que significam os pesos", E.pesos],
    ["Como interpretar", E.interpretacao],
    ["Quando falha", E.quando_falha],
    ["Uso em investimentos", E.aplicacao],
  ].filter((x) => x[1]);
  const det = el(
    "details",
    {class: "explica"},
    el("summary", {}, el("i", {"data-lucide": "book-open"}), "Metodologia explicada: problema, variáveis, pesos, interpretação e limites"),
    ...itens.map(([t, v]) => el("p", {}, el("b", {text: t + ": "}), v)),
  );
  if (I && (I.picos || []).length)
    det.appendChild(
      el(
        "p",
        {},
        el("b", {text: "Episódios históricos (maiores valores, calculados pelo site): "}),
        I.picos.map(([d, v]) => `${ipMes(d)} (${gmSinal(v, 2)})`).join("; ") + ".",
      ),
    );
  if (I && (I.vales || []).length)
    det.appendChild(
      el("p", {}, el("b", {text: "Menores valores: "}), I.vales.map(([d, v]) => `${ipMes(d)} (${gmSinal(-v, 2)})`).join("; ") + "."),
    );
  s.appendChild(det);
}
function ipFaixa(I) {
  const F = I.faixa || {};
  return (F.d || []).map((d, i) => ({x: ipD(d), lo: F.p10[i], hi: F.p90[i]})).filter((b) => b.lo != null && b.hi != null);
}
function ipCartao(rot, I, unid = "desvios-padrão") {
  const U = I.ultimo || {};
  return {
    rot: U.mes || U.data ? `${rot} – ${U.mes ? ipMes(U.mes) + (U.mes_em_curso ? " (mês em curso)" : "") : fd(U.data)}` : rot,
    val: U.valor == null ? "–" : gmSinal(U.valor, 2),
    var: U.valor == null ? "" : `${unid}; percentil ${cpPerc(U.percentil)} do histórico`,
    serie: ipSer(I.indice)
      .slice(-36)
      .map((p) => p.y),
  };
}
function ipSimulador(s, est) {
  const opcoes = [
    ["icf", "Condições financeiras (ICF-BR)"],
    ["fiscal", "Estresse fiscal"],
    ["pressao", "Pressão inflacionária"],
  ].filter(([k]) => (IPV[k] || {}).z);
  if (!opcoes.length) return;
  est.simK = est.simK || opcoes[0][0];
  est.simW = est.simW || {};
  const box = el("div"),
    campos = el("div", {class: "sim-campos"}),
    res = el("div", {"aria-live": "polite"}),
    g = el("div");
  const desenha = () => {
    const I = IPV[est.simK],
      Z = I.z,
      cols = Z.colunas.slice(1),
      W = est.simW[est.simK] || (est.simW[est.simK] = {...I.pesos});
    campos.replaceChildren(
      ...cols.map((c) => {
        const nome = ((I.componentes || []).find((x) => x.chave === c) || {}).nome || c,
          id = `ip-sim-${est.simK}-${c}`;
        const inp = el("input", {type: "number", min: "0", max: "5", step: "0.5", value: String(W[c]), id});
        inp.addEventListener("input", () => {
          const n = parseFloat(inp.value);
          if (isFinite(n)) {
            W[c] = Math.min(5, Math.max(0, n));
            calc();
          }
        });
        return el(
          "div",
          {class: "campo-sim"},
          el("label", {for: id, text: nome}),
          el("div", {class: "cs-ctl"}, inp, el("span", {text: "peso"})),
        );
      }),
    );
    calc();
  };
  const calc = () => {
    const I = IPV[est.simK],
      Z = I.z,
      cols = Z.colunas.slice(1),
      W = est.simW[est.simK],
      min = I.minimo_componentes;
    const sim = Z.linhas
      .map((r) => {
        let num = 0,
          den = 0,
          n = 0;
        cols.forEach((c, j) => {
          const z = r[j + 1];
          if (z != null) {
            n++;
            num += W[c] * z;
            den += W[c];
          }
        });
        return {x: ipD(r[0]), y: n >= min && den > 0 ? num / den : null, d: r[0]};
      })
      .filter((p) => p.y != null);
    const of = ipSer(I.indice);
    g.replaceChildren();
    ipGrafico(
      g,
      est,
      "simP",
      [
        {nome: "Índice oficial (pesos iguais)", cor: COR[0], largura: 2, pts: of},
        {nome: "Sua configuração (experimental)", cor: COR[2], largura: 2, tracejada: true, pts: sim},
      ],
      {aria: "Índice oficial e índice com os pesos escolhidos", fTip: (v) => gmSinal(v, 2), zero: "sempre"},
      "10",
    );
    const u = sim.length ? sim[sim.length - 1] : null,
      uo = of.length ? of[of.length - 1] : null;
    res.replaceChildren(
      el("p", {
        text:
          u && uo
            ? `Com os seus pesos, o último valor seria ${gmSinal(u.y, 2)} (oficial: ${gmSinal(uo.y, 2)}). ${Math.sign(u.y) === Math.sign(uo.y) ? "O sinal é o mesmo do índice oficial." : "O sinal muda: a leitura depende dos pesos escolhidos."}`
            : "Sem dados suficientes com esses pesos.",
      }),
    );
  };
  selectEm(s, "Índice", opcoes, est.simK, (k) => {
    est.simK = k;
    desenha();
  });
  box.append(campos, res, g);
  s.appendChild(box);
  desenha();
}

// O que mais de uma seção desta aba usa.
function ipComum(d) {
  const est = ESTADO.ip || (ESTADO.ip = {});
  const CF = IPV.cfg || {},
    IC = IPV.icf || {},
    FI = IPV.fiscal || {},
    SU = IPV.surpresas || {},
    RG = IPV.regimes || {},
    AV = IPV.aversao || {},
    PR = IPV.pressao || {};
  if (!IC.indice && !FI.indice && !RG.paises) {
    const s0 = secao("Indicadores próprios", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem indicadores próprios nesta versão da página.");
    return null;
  }
  return {est, CF, IC, FI, SU, RG, AV, PR};
}

function visaoIndicadores(d) {
  const comum = ipComum(d);
  if (!comum) return;
  ipCartoes(comum);
  ipComoLer(comum);
  ipCondicoes(comum);
  ipEstresseFiscal(comum);
  ipSurpresas(comum);
  ipRegimes(comum);
  ipAversao(comum);
  ipPressao(comum);
  ipPesos(comum);
  ipVersoes(comum);
  icones();
}

// Cartões do alto da aba.
function ipCartoes({IC, FI, AV, PR}) {
  cartoes([
    ipCartao("Condições financeiras (ICF-BR)", IC),
    ipCartao("Estresse fiscal", FI),
    ipCartao("Pressão inflacionária", PR),
    ipCartao("Aversão ao risco", AV),
  ]);
}

// Como ler os indicadores próprios.
function ipComoLer({CF}) {
  // ---------------------------------------------------------- 0. como ler

  const s = secao(
    "Como ler os indicadores próprios",
    `Índices compostos calculados pelo site com dados públicos, versão ${CF.versao_biblioteca || "1.0"}. Todos estão em desvios-padrão: zero é a média histórica até a data, +1 é um desvio-padrão acima. Cada componente é padronizado só com o passado, para o índice de uma data não depender do que aconteceu depois. São ferramentas de contexto, não recomendação de investimento.`,
  );
  (CF.conceitos || []).forEach((t) =>
    s.appendChild(
      el(
        "details",
        {class: "explica", id: "ip-" + t.id},
        el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
        el("p", {text: t.texto}),
        t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
      ),
    ),
  );
}

// Condições financeiras do Brasil (ICF-BR).
function ipCondicoes({est, CF, IC}) {
  // ---------------------------------------------------------- 1. ICF-BR
  if (!IC.indice) return;
  const s = secao(
    "Índice de condições financeiras do Brasil (ICF-BR)",
    `Mensal, desde ${ipMes(IC.desde)}. ${(CF.indicadores || {}).icf ? CF.indicadores.icf.leitura : ""} Faixa azul-clara atrás das linhas: onde ficam 80% dos ${IC.sorteios || 1000} índices com pesos sorteados. Cálculo do site, versão ${IC.versao}${IC.pca && IC.pca.versao && IC.pca.versao !== IC.versao ? ` (variante por componentes principais: versão ${IC.pca.versao})` : ""}.`,
  );
  const series = [{nome: "ICF-BR (pesos iguais)", cor: COR[0], largura: 2, pts: ipSer(IC.indice)}];
  if (IC.pca && IC.pca.indice && IC.pca.indice.d.length)
    series.push({nome: "Variante por componentes principais", cor: COR[2], largura: 1.5, tracejada: true, pts: ipSer(IC.pca.indice)});
  ipGrafico(
    s,
    est,
    "icfP",
    series,
    {aria: "Índice de condições financeiras do Brasil", fTip: (v) => gmSinal(v, 2), zero: "sempre"},
    "10",
    ipFaixa(IC),
  );
  const U = IC.ultimo || {};
  leitura(
    s,
    `Em ${ipMes(U.mes)}${U.mes_em_curso ? " (mês em curso, com os dados disponíveis até agora)" : ""}, o ICF-BR estava em ${gmSinal(U.valor, 2)} desvio-padrão, percentil ${cpPerc(U.percentil)} do histórico, ${U.variacao_3m == null ? "" : `${U.variacao_3m > 0 ? "mais apertado" : "mais folgado"} que 3 meses antes (mudança de ${gmSinal(U.variacao_3m, 2)}, com os mesmos componentes nos dois meses)`}. Calculado com ${U.n} dos ${(IC.componentes || []).length} componentes. ${IC.mesmo_sinal_pct != null ? `${erN(IC.mesmo_sinal_pct, 0)}% dos pesos sorteados dão o mesmo sinal no último mês completo.` : ""}`,
  );
  ipComponentes(s, IC);
  const P = (IC.pca || {}).atual || {};
  if (P.cargas)
    s.appendChild(
      el("p", {
        class: "nota",
        text: `Componentes principais: o 1º componente explica ${erN(P.explicada, 0)}% da variação comum (${P.meses} meses completos desde ${ipMes(P.desde)}). Cargas atuais: ${Object.entries(
          P.cargas,
        )
          .map(([k, v]) => `${((IC.componentes || []).find((c) => c.chave === k) || {}).nome || k} ${erN(v, 2)}`)
          .join("; ")}. Correlação com o índice de pesos iguais: ${erN(IC.pca.correlacao_com_pesos_iguais, 2)}.`,
      }),
    );
  ipComparacoes(s, IC);
  ipValidacao(s, IC.validacao, {pesos_iguais: "Pesos iguais", pca: "Componentes principais"});
  ipEntenda(s, "icf", IC);
  explica(
    s,
    "acima de zero, ficou mais caro ou mais difícil se financiar do que na média; abaixo, mais fácil. A contribuição de cada componente mostra de onde vem o movimento. A faixa mostra quanto a conclusão depende dos pesos.",
    "condições financeiras afetam a atividade e o crédito com alguns meses de atraso. Ajuda a situar a política monetária: a Selic pode estar parada e as condições apertando por câmbio, bolsa ou crédito.",
  );
}

// Estresse fiscal.
function ipEstresseFiscal({est, CF, FI}) {
  // ---------------------------------------------------------- 2. estresse fiscal
  if (!FI.indice) return;
  const s = secao(
    "Índice de estresse fiscal",
    `Mensal, desde ${ipMes(FI.desde)}. ${(CF.indicadores || {}).fiscal ? CF.indicadores.fiscal.leitura : ""} Cálculo do site, versão ${FI.versao}.`,
  );
  ipGrafico(
    s,
    est,
    "fiP",
    [{nome: "Estresse fiscal (pesos iguais)", cor: COR[1], largura: 2, pts: ipSer(FI.indice)}],
    {aria: "Índice de estresse fiscal", fTip: (v) => gmSinal(v, 2), zero: "sempre"},
    "10",
    ipFaixa(FI),
  );
  const U = FI.ultimo || {};
  leitura(
    s,
    `Em ${ipMes(U.mes)}${U.mes_em_curso ? " (mês em curso)" : ""}, o índice estava em ${gmSinal(U.valor, 2)} desvio-padrão, percentil ${cpPerc(U.percentil)} do histórico, com ${U.n} dos ${(FI.componentes || []).length} componentes${U.variacao_3m == null ? "" : ` (mudança de ${gmSinal(U.variacao_3m, 2)} em 3 meses, com os mesmos componentes nos dois meses)`}. O número resume sinais de expectativas e de preços; não diz se a dívida é ou não sustentável.`,
  );
  ipComponentes(s, FI);
  ipComparacoes(s, FI);
  ipValidacao(s, FI.validacao, {pesos_iguais: "Pesos iguais"});
  ipEntenda(s, "fiscal", FI);
  explica(
    s,
    "positivo indica mais sinais de estresse do que a média: expectativas de dívida sendo revistas para cima, Tesouro pagando mais caro acima da Selic, juro real longo alto e curva inclinada. Juros longos também sobem por motivos externos e monetários; por isso a tabela mostra cada componente.",
    "o risco fiscal aparece primeiro no preço dos títulos longos e no câmbio. Ajuda a decidir quanto prêmio de prazo vale a pena carregar.",
  );
}

// Surpresas econômicas.
function ipSurpresas({est, CF, SU}) {
  // ---------------------------------------------------------- 3. surpresas
  if (!SU.categorias) return;
  const s = secao(
    "Índices de surpresas econômicas",
    `${(CF.indicadores || {}).surpresas ? CF.indicadores.surpresas.leitura : ""} Média móvel exponencial com meia-vida de ${SU.meia_vida_meses} meses, por mês de referência do dado. Cálculo do site, versão ${SU.versao}.`,
  );
  const nomes = {
    inflacao: "Inflação (contra o Focus)",
    atividade: "Atividade (contra modelo)",
    emprego: "Emprego (contra modelo)",
    fiscal: "Fiscal (contra modelo)",
  };
  const ks = Object.keys(SU.categorias);
  ipGrafico(
    s,
    est,
    "suP",
    ks.map((k, i) => ({
      nome: nomes[k] || k,
      cor: COR[i % COR.length],
      largura: 2,
      tracejada: k !== "inflacao",
      pts: ipSer(SU.categorias[k].indice),
    })),
    {aria: "Índices de surpresas econômicas", fTip: (v) => gmSinal(v, 2), zero: "sempre"},
    "5",
  );
  tabela(
    s,
    ["Série", "Categoria", "Mês", "Realizado − esperado", "Padronizada", "Expectativa"],
    (SU.ultimas || []).map((r) => [
      r.serie,
      (nomes[r.categoria] || r.categoria).split(" (")[0],
      ipMes(r.mes),
      gmSinal(r.erro, Math.abs(r.erro) >= 100 ? 0 : 2),
      gmSinal(r.padronizada, 2),
      r.fonte === "consenso" ? "Focus (consenso)" : "modelo autorregressivo",
    ]),
  );
  const C = SU.checagem_ipca_modelo_vs_focus;
  leitura(
    s,
    `${ks.map((k) => `${(nomes[k] || k).split(" (")[0]}: ${gmSinal(SU.categorias[k].ultimo, 2)} (${ipMes(SU.categorias[k].mes)})`).join("; ")}. ${C ? `Para conferir a qualidade do modelo, a surpresa do IPCA contra o modelo teve correlação de ${erN(C.correlacao, 2)} com a surpresa contra o Focus em ${C.meses} meses: o modelo é uma aproximação grosseira da expectativa do mercado.` : ""}`,
  );
  ipEntenda(s, "surpresas");
  explica(
    s,
    "acima de zero, os dados vieram mais fortes (ou a inflação mais alta) do que o esperado nos últimos meses. As linhas tracejadas usam a previsão de um modelo, não o consenso do mercado, e devem ser lidas com mais cuidado.",
    "juros e bolsa reagem à diferença entre o dado e a expectativa. Uma sequência de surpresas para cima na inflação costuma levar a revisões da Selic esperada.",
  );
}

// Regimes macroeconômicos por país.
function ipRegimes({est, CF, RG}) {
  // ---------------------------------------------------------- 4. regimes
  if (!(RG.paises || []).length) return;
  const P = RG.parametros || {};
  const s = secao(
    "Regimes macroeconômicos por país",
    `${(CF.indicadores || {}).regimes ? CF.indicadores.regimes.leitura : ""} Indicador antecedente: OCDE (CLI); inflação: fontes oficiais de cada país compiladas pelo site. Regime muda só após ${P.persistencia_meses} meses seguidos no novo quadrante; variações menores que ${erN(P.limiar_atividade, 1)} ficam marcadas como incertas. Cálculo do site, versão ${RG.versao}.`,
  );
  tabela(
    s,
    [
      "País",
      "Mês",
      "Variação do CLI em 3 meses",
      "Inflação em 12 meses",
      "Variação da inflação em 3 meses",
      "Quadrante do mês",
      "Regime (com filtro)",
      "Meses no regime",
    ],
    RG.paises.map((p) => [
      p.pais,
      ipMes(p.mes),
      gmSinal(p.dcli, 2),
      erPct(p.inflacao, 1),
      gmSinal(p.dinf, 2, " p.p."),
      p.bruto + (p.incerto ? " (incerto)" : ""),
      p.regime,
      String(p.meses_no_regime),
    ]),
  );
  est.rgP = est.rgP || "Brasil";
  const box = el("div");
  const des = () => {
    box.replaceChildren();
    const T = (RG.transicoes || {})[est.rgP];
    if (!T) return;
    box.appendChild(
      el("p", {
        class: "sub",
        text: `${est.rgP}: probabilidade de, estando num regime (linha), estar em cada regime no mês seguinte, em %. ${T.meses} meses desde ${P.desde ? ipMes(P.desde) : ""}.`,
      }),
    );
    tabela(
      box,
      ["De \\ Para", ...T.regimes, "Duração média (meses)"],
      T.regimes.map((r, i) => [r, ...T.prob[i].map((v) => (v == null ? "–" : erN(v, 0))), erN(T.duracao_media[r], 1)]),
    );
    const H = (RG.historico || {})[est.rgP];
    if (H) {
      const ult = H.d.slice(-24).map((d, i, a) => `${ipMes(d)}: ${H.reg[H.reg.length - a.length + i]}`);
      box.appendChild(el("p", {class: "nota", text: "Últimos 24 meses: " + ult.join(" · ")}));
    }
  };
  selectEm(
    s,
    "País",
    RG.paises.map((p) => [p.pais, p.pais]),
    est.rgP,
    (k) => {
      est.rgP = k;
      des();
    },
  );
  s.appendChild(box);
  des();
  const RT = RG.retornos || {};
  if ((RT.tabela || []).length) {
    s.appendChild(
      el("p", {
        class: "sub",
        text: `Brasil: retorno anualizado de cada classe de ativo nos meses em cada regime, usando o regime que se conhecia na época (${P.defasagem_publicacao_meses} meses de defasagem). Entre parênteses, acima ou abaixo do CDI. Mínimo de 12 meses.`,
      }),
    );
    tabela(
      s,
      ["Regime", "Meses", ...RT.ativos],
      RT.tabela.map((l) => [
        l.regime,
        String(l.meses),
        ...RT.ativos.map((a) => {
          const v = l.ativos[a];
          return v ? `${erN(v.anual, 1)}% (${gmSinal(v.sobre_cdi, 1)})` : "–";
        }),
      ]),
    );
  }
  ipEntenda(s, "regimes");
  explica(
    s,
    "cada país cai num quadrante conforme a atividade antecedente e a inflação estão acelerando ou desacelerando. 'Incerto' indica que uma das variações está perto de zero e o quadrante pode virar com a próxima revisão. A matriz de transição mostra quanto cada regime costuma durar. A página Posicionamento classifica o Brasil com outros dados: o IBC-Br (atividade já realizada) no lugar do indicador antecedente da OCDE, e a média dos núcleos no lugar do IPCA cheio. Por isso o regime do Brasil pode ser diferente nas duas páginas no mesmo mês; em geral isso acontece perto da virada de um regime para outro.",
    "classes de ativos tendem a render diferente em cada fase do ciclo. O histórico é curto e cada regime tem poucos episódios, então os retornos médios servem de contexto, não de regra.",
  );
}

// Aversão ao risco.
function ipAversao({est, CF, AV}) {
  // ---------------------------------------------------------- 5. aversão ao risco
  if (!AV.indice) return;
  const s = secao(
    "Índice de aversão ao risco",
    `Semanal, desde ${fd(AV.desde)}. ${(CF.indicadores || {}).aversao ? CF.indicadores.aversao.leitura : ""} Cálculo do site, versão ${AV.versao}.`,
  );
  ipGrafico(
    s,
    est,
    "avP",
    [{nome: "Aversão ao risco", cor: COR[3], largura: 1.5, pts: ipSer(AV.indice)}],
    {aria: "Índice de aversão ao risco", fTip: (v) => gmSinal(v, 2), zero: "sempre"},
    "5",
  );
  tabela(
    s,
    ["Componente", "Fonte", "Último valor", "Z-score", "Contribuição"],
    (AV.componentes || []).map((c) => [
      c.nome,
      c.fonte,
      `${erN(c.ultimo_valor, 2)} ${c.unidade}`,
      gmSinal(c.z, 2),
      gmSinal(c.contribuicao, 2),
    ]),
  );
  ipComparacoes(s, {comparacoes: (AV.comparacoes || []).map((c) => ({...c, meses: c.semanas}))});
  const U = AV.ultimo || {};
  leitura(
    s,
    `Na semana de ${fd(U.data)}, o índice estava em ${gmSinal(U.valor, 2)} desvio-padrão, percentil ${cpPerc(U.percentil)} desde ${fd(AV.desde)}${U.variacao_4s == null ? "" : `, ${gmSinal(U.variacao_4s, 2)} em 4 semanas`}. Maiores picos: ${(AV.picos || []).map(([dd, v]) => `${fd(dd)} (${gmSinal(v, 1)})`).join("; ")}.`,
  );
  ipEntenda(s, "aversao");
  explica(
    s,
    "sobe quando a volatilidade e o prêmio do crédito sobem juntos, típico de fuga de risco. Picos costumam ser curtos.",
    "momentos de aversão alta encarecem a proteção e costumam coincidir com saída de capital de emergentes e real mais fraco.",
  );
}

// Pressão inflacionária.
function ipPressao({est, CF, PR}) {
  // ---------------------------------------------------------- 6. pressão inflacionária
  if (!PR.indice) return;
  const s = secao(
    "Índice de pressão inflacionária",
    `Mensal, desde ${ipMes(PR.desde)}. ${(CF.indicadores || {}).pressao ? CF.indicadores.pressao.leitura : ""} Cálculo do site, versão ${PR.versao}.`,
  );
  ipGrafico(
    s,
    est,
    "prP",
    [{nome: "Pressão inflacionária (pesos iguais)", cor: COR[4 % COR.length], largura: 2, pts: ipSer(PR.indice)}],
    {aria: "Índice de pressão inflacionária", fTip: (v) => gmSinal(v, 2), zero: "sempre"},
    "10",
    ipFaixa(PR),
  );
  const U = PR.ultimo || {};
  leitura(
    s,
    `Em ${ipMes(U.mes)}, o índice estava em ${gmSinal(U.valor, 2)} desvio-padrão, percentil ${cpPerc(U.percentil)} do histórico${U.variacao_3m == null ? "" : `, ${gmSinal(U.variacao_3m, 2)} em 3 meses`}.`,
  );
  ipComponentes(s, PR);
  ipValidacao(s, PR.validacao, {pesos_iguais: "Pesos iguais"});
  ipEntenda(s, "pressao", PR);
  explica(
    s,
    "positivo indica núcleos, serviços, difusão, commodities, câmbio e expectativas pressionando mais que a média. Os componentes medidos contra a meta mudam de nível quando a meta muda.",
    "é o tipo de leitura que orienta o Copom. Pressão alta e subindo costuma vir com Selic esperada mais alta e inflação implícita maior.",
  );
}

// Simulador de pesos.
function ipPesos({est}) {
  // ---------------------------------------------------------- 7. simulador

  const s = secao(
    "Simulador de pesos (experimental)",
    "Mude os pesos dos componentes e veja como o índice mudaria. Peso zero tira o componente. É uma configuração experimental: não é salva e não altera os índices oficiais da página.",
  );
  ipSimulador(s, est);
  ipNota(s, "simulador");
  explica(
    s,
    "se o índice com os seus pesos fica parecido com o oficial, a conclusão não depende da escolha dos pesos. Se muda de sinal, a leitura do momento é frágil.",
    "pesos são uma escolha do analista. Mostrar o efeito deles é parte de um indicador transparente.",
  );
}

// Versões, validação, fórmulas e referências.
function ipVersoes({CF}) {
  // ---------------------------------------------------------- 8. versões, fórmulas, referências

  const s = secao(
    "Versões, validação, fórmulas e referências",
    `Registro das versões dos modelos, do que não foi implementado e por quê, e das fórmulas. ${CF.codigo || ""}`,
  );
  if ((CF.historico_versoes || []).length)
    tabela(
      s,
      ["Indicador", "Versão", "Data", "Mudança"],
      CF.historico_versoes.map((v) => [v.indicador, v.versao, fd(v.data), v.mudanca]),
    );
  const PB = IPV.publicados || {};
  if (PB.linhas)
    s.appendChild(
      el("p", {
        class: "nota",
        text: `Valores publicados guardados desde ${fd(PB.desde)}: ${PB.linhas} registros, ${PB.revisoes} revisões de valores já publicados.`,
      }),
    );
  if ((CF.nao_implementados || []).length) {
    s.appendChild(el("p", {}, el("b", {text: "Avaliados e não implementados nesta etapa"})));
    tabela(
      s,
      ["Indicador", "Motivo"],
      CF.nao_implementados.map((n) => [n.nome, n.motivo]),
    );
  }
  if ((CF.formulas || []).length) {
    s.appendChild(el("p", {}, el("b", {text: "Fórmulas"})));
    s.appendChild(el("ul", {}, ...CF.formulas.map((f) => el("li", {}, el("code", {text: f})))));
  }
  if ((CF.limitacoes || []).length) {
    s.appendChild(el("p", {}, el("b", {text: "Limitações"})));
    s.appendChild(el("ul", {}, ...CF.limitacoes.map((t) => el("li", {text: t}))));
  }
  if ((CF.referencias || []).length) {
    s.appendChild(el("p", {}, el("b", {text: "Referências"})));
    s.appendChild(
      el(
        "ul",
        {},
        ...CF.referencias.map((r) => {
          const m = /^(.*?)\s*(https:\/\/\S+)$/.exec(r);
          return el("li", {}, m ? m[1] + " " : r, m ? el("a", {href: m[2], target: "_blank", rel: "noopener", text: m[2]}) : null);
        }),
      ),
    );
  }
  recolherSecao(s, "Ver versões, validação, fórmulas e referências");
}
