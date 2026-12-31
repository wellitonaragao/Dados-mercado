// ---------------- relações entre os dados: cada seção entra na página do assunto dela. Contas em scripts/contas/relacoes.py (bloco D.relacoes)
// Quem chama: 30_atividade (dólar, atividade e crédito), 10_brasil (inflação), 320_exterior_global (EUA), 240_bolsa (Ibovespa),
// 220_bolsa_graficos (bolsa e juros) e 60_posicionamento (piores meses da bolsa).
const RL = D.relacoes || {};
const RLE = ESTADO.relacoes || (ESTADO.relacoes = {});
const rlEst = (k) => RLE[k] || (RLE[k] = {});
const rlSinal = (v, casas = 1) => (v == null ? "–" : L.format(`+.${casas}f`)(v));
const rlInt = L.format(",.0f");
const rlLinha = (s) => (s && s.d ? s.d.map((data, i) => ({data, v: s.v[i]})) : []);
const rlMes = (m) => mesAno(m + "-01");
const RL_VEREDITO = {antecipa: "Costuma vir antes", juntas: "Andam juntas, mas não antecipa", nao: "Não se confirmou"};

// 1. Quanto do movimento acompanhou o exterior.
function rlFraseFora(a, F) {
  const j = a.janelas.find((x) => x.rotulo === "13 semanas"),
    nome = a.nome === "Dólar" ? "o dólar" : "o Ibovespa";
  if (Math.abs(j.total) < 1)
    return `Em 13 semanas, ${nome} ficou quase parado (${rlSinal(j.total)}%): o exterior sozinho daria ${rlSinal(j.fora)}%.`;
  const mesmo = Math.sign(j.fora) === Math.sign(j.total);
  return `Em 13 semanas, até ${fd(F.data)}, ${nome} ${j.total > 0 ? "subiu" : "caiu"} ${f1(Math.abs(j.total))}%. ${
    mesmo ? `O exterior explica ${rlSinal(j.fora)} p.p.` : `O exterior apontava para o outro lado (${rlSinal(j.fora)} p.p.)`
  } e ${rlSinal(j.resto)} p.p. ficam sem explicação lá fora. ${
    j.fora_do_comum
      ? "Esse resto é maior que o comum para o período: sugere um motivo daqui, mas não prova."
      : "Esse resto está dentro do que costuma sobrar em qualquer período: não dá para afirmar que veio do Brasil."
  }`;
}
function relacoesForaOuAqui(op) {
  const F = RL.fora || {},
    a = (F.ativos || {})[op];
  if (!a) return null;
  const s = secao(
    `${a.nome}: o que veio do exterior e o que veio do Brasil`,
    `Separa o movimento do ${a.nome === "Dólar" ? "dólar" : "Ibovespa"} em duas partes: a que acompanhou moedas parecidas, bolsa e juro dos EUA, petróleo e cobre, e a que sobrou. Médias semanais; a sensibilidade de cada semana é estimada só com os 3 anos anteriores.`,
  );
  explica(
    s,
    "a linha tracejada é o que o ativo teria feito se só reagisse ao exterior como nos 3 anos anteriores. A distância entre as duas linhas é o resto: notícias do Brasil mais o que o modelo não capta.",
    op === "dolar"
      ? "se o real cai junto com as outras moedas, o motivo está lá fora. Se cai sozinho, vale procurar a razão aqui: contas públicas, Selic, política."
      : "se a bolsa daqui cai junto com as de fora, o motivo é global. Se cai sozinha, vale procurar a razão aqui: juros, contas públicas, política, resultados das empresas.",
  );
  leitura(s, rlFraseFora(a, F));
  linhas(areaGrafico(s), {
    series: [
      {nome: `${a.nome}: o que aconteceu`, cor: COR[0], largura: 2, pts: rlLinha(a.obs).map((r) => ({x: pData(r.data), y: r.v}))},
      {nome: "Só o exterior", cor: COR[1], tracejada: true, largura: 2, pts: rlLinha(a.fora).map((r) => ({x: pData(r.data), y: r.v}))},
    ],
    fx: fMesAnoT,
    nx: (W) => (W < 600 ? 4 : 8),
    fy: rlInt,
    fTip: (v) => rlSinal(v) + "%",
    zero: true,
    H: 300,
    aria: `${a.nome}: variação acumulada em 104 semanas e parte explicada pelo exterior`,
  });
  s.appendChild(el("p", {class: "nota", text: "Variação acumulada nas últimas 104 semanas, em %."}));
  tabela(
    s,
    ["Período", "Total (%)", "Exterior (p.p.)", ...Object.values(F.grupos), "Resto (p.p.)", "Resto comum (±)"],
    a.janelas.map((j) => {
      const resto = el("span", {text: rlSinal(j.resto)});
      if (j.fora_do_comum) resto.style.fontWeight = "700";
      return [j.rotulo, rlSinal(j.total), rlSinal(j.fora), ...Object.keys(F.grupos).map((k) => rlSinal(j.partes[k])), resto, f1(j.banda)];
    }),
  );
  s.appendChild(
    el("p", {
      class: "nota",
      text: `O exterior explica só ${Math.max(0, a.r2)}% da variação semanal. "Resto comum" é o tamanho típico (um desvio-padrão) do que sobra em períodos iguais; em negrito, o resto que passou disso. Outros estudos usam variáveis diferentes, como diferencial de juros e risco-país, e podem chegar a outra divisão.`,
    }),
  );
  return s;
}

// 2. Que indicador costuma vir antes de qual.
function rlGraficoPar(caixa, q) {
  caixa.replaceChildren();
  // cada série em desvios da própria média, para caber num eixo só; a primeira anda para a frente pela defasagem
  const padrao = (rows) => {
    const m = d3.mean(rows, (r) => r.v),
      dp = d3.deviation(rows, (r) => r.v) || 1;
    return rows.map((r) => ({...r, z: (r.v - m) / dp}));
  };
  const X = padrao(rlLinha(q.sx)),
    Y = padrao(rlLinha(q.sy));
  const g = areaGrafico(caixa);
  linhas(g, {
    series: [
      {
        nome: q.defasagem ? `${q.a}, ${q.defasagem} ${q.defasagem === 1 ? "mês" : "meses"} antes` : q.a,
        cor: COR[1],
        tracejada: true,
        largura: 2,
        pts: X.map((r) => ({x: d3.utcMonth.offset(pData(r.data), q.defasagem), y: q.sinal * r.z})),
      },
      {nome: q.b, cor: COR[0], largura: 2, pts: Y.map((r) => ({x: pData(r.data), y: r.z}))},
    ],
    fx: d3.utcFormat("%Y"),
    nx: (W) => (W < 600 ? 5 : 10),
    fy: f1,
    fTip: (v) => rlSinal(v) + " desvios",
    zero: true,
    H: 300,
    aria: `${q.a} e ${q.b}, em desvios da média`,
  });
  caixa.appendChild(
    el("p", {
      class: "nota",
      text: `Em desvios da própria média${q.sinal < 0 ? `; "${q.a}" está de cabeça para baixo, porque a teoria espera efeito contrário` : ""}. Defasagem escolhida até ${rlMes(q.meio)} e conferida depois. ${
        q.veredito === "antecipa"
          ? `Hoje: ${q.b} em ${f1(q.y_atual)}% (${rlMes(q.y_mes)}); a relação aponta ${f1(q.previsto)}% em ${rlMes(q.previsto_mes)}, com erro típico de ${f1(q.erro)} p.p.`
          : ""
      }`,
    }),
  );
}
// "Das 8 relações, 4 se mantiveram e ajudam a prever e 4 não se confirmaram": só o que existe, com o verbo no número certo.
function rlResumo(n, conta) {
  const partes = [
    [conta("antecipa"), "se manteve e ajuda a prever", "se mantiveram e ajudam a prever"],
    [conta("juntas"), "só anda junta, sem antecipar", "só andam juntas, sem antecipar"],
    [conta("nao"), "não se confirmou", "não se confirmaram"],
  ]
    .filter(([q]) => q)
    .map(([q, um, varias]) => `${q} ${q === 1 ? um : varias}`);
  const ultima = partes.pop();
  return `Das ${n} relações, ${partes.length ? partes.join(", ") + " e " : ""}${ultima}.${conta("antecipa") ? "" : " Nenhuma passou no teste de previsão."}`;
}
function relacoesAntecedencia(chave, doQue, ressalva) {
  const A = RL.antes || {},
    E = rlEst("antes-" + chave),
    LN = A.linhas || [],
    conta = (v) => LN.filter((q) => q.veredito === v).length;
  if (!LN.length) return null;
  const s = secao(
    `O que costuma vir antes ${doQue}`,
    `${LN.length} relações conhecidas, testadas com os dados do site. A distância entre os dois indicadores é escolhida na primeira metade do histórico e conferida na segunda, que não participou da escolha. Ficam na tabela também as que falharam.`,
  );
  explica(
    s,
    `"Costuma vir antes" exige duas coisas na segunda metade: correlação de pelo menos ${f1(A.corr_minima)} no sentido que a teoria espera, e erro pelo menos ${A.ganho_minimo}% menor ao prever o indicador ${A.horizonte} meses à frente, comparado a usar só o passado dele. Correlação de 1 é relação perfeita; 0, nenhuma.`,
    "muita relação repetida em relatórios valeu num período e sumiu no outro. Saber quais se mantiveram ajuda a escolher que dado olhar primeiro.",
  );
  const fortes = LN.filter((q) => q.veredito === "antecipa");
  leitura(
    s,
    `${rlResumo(LN.length, conta)}${
      fortes.length
        ? ` A que mais reduziu o erro de previsão: ${((q) => `${q.a} → ${q.b} (erro ${q.ganho}% menor)`)([...fortes].sort((p, q) => q.ganho - p.ganho)[0])}.`
        : ""
    }`,
  );
  if (!LN[E.i]) E.i = 0;
  const caixa = el("div"),
    sel = el("select", {"aria-label": "Relação no gráfico"});
  LN.forEach((q, i) => sel.add(new Option(`${q.a} → ${q.b}`, i)));
  sel.value = E.i;
  sel.onchange = () => {
    E.i = +sel.value;
    rlGraficoPar(caixa, LN[E.i]);
  };
  s.append(el("label", {class: "controle rl-escolha"}, "Ver no gráfico", sel), caixa);
  rlGraficoPar(caixa, LN[E.i]);
  tabela(
    s,
    ["Vem antes", "Vem depois", "Resultado", "Meses antes", "Correlação até a metade", "Correlação depois", "Erro de previsão"],
    LN.map((q) => {
      const v = el("span", {text: RL_VEREDITO[q.veredito]});
      if (q.veredito === "antecipa") v.style.fontWeight = "700";
      return [
        q.a,
        q.b,
        v,
        String(q.defasagem),
        f2(q.r1),
        f2(q.r2),
        q.ganho > 0 ? `${q.ganho}% menor` : q.ganho < 0 ? `${-q.ganho}% maior` : "igual",
      ];
    }),
  );
  s.appendChild(
    el("p", {
      class: "nota",
      text: `Correlação não é causa. ${ressalva} A pandemia pesa muito na segunda metade. As séries são as de hoje, já revisadas, e o teste não desconta o atraso de publicação. O site testa ${A.total} relações ao todo, contando as de outras páginas: uma ou outra pode passar por acaso.`,
    }),
  );
  return s;
}

// 3. O que protegeu nos piores meses da bolsa.
function relacoesPioresMeses() {
  const P = RL.protege || {},
    C = P.classes || [];
  if (!C.length) return null;
  const fora = C.filter((c) => c.nome !== "Ibovespa"),
    pior = fora[fora.length - 1];
  const s = secao(
    "Quando a bolsa cai, o que protege?",
    `Retorno médio de cada classe, em reais, nos ${P.n} piores meses do Ibovespa entre ${P.total} meses (${rlMes(P.desde)} a ${rlMes(P.ate)}). Só entram meses em que todas as classes têm dado.`,
  );
  explica(
    s,
    "barra à direita de zero: a classe rendeu nos meses em que a bolsa mais caiu.",
    "uma carteira só diversifica se as partes não caírem ao mesmo tempo. No Brasil, a mesma notícia ruim costuma derrubar a bolsa e subir o juro e o dólar.",
  );
  leitura(
    s,
    `Nos piores meses da bolsa, quem mais rendeu foi ${fora[0].nome} (${rlSinal(fora[0].media)}% ao mês em média) e quem menos rendeu, ${pior.nome} (${rlSinal(pior.media)}%).`,
  );
  const cel = CELULAR();
  barrasDesvio(
    s,
    C.map((c) => ({
      rot: cel ? c.nome.replace(/ \(.*\)$/, "") : c.nome,
      v: c.media,
      txt: rlSinal(c.media) + "%",
      cor: c.media >= 0 ? COR[0] : COR[3],
      titulo: `${c.nome}: ${rlSinal(c.media)}% em média; subiu em ${c.subiu} dos ${P.n} meses`,
    })),
    {ml: cel ? 170 : 230, fx: (v) => rlInt(v) + "%", aria: "Retorno médio de cada classe nos piores meses do Ibovespa"},
  );
  tabela(
    s,
    ["Classe", "Média nos piores meses", "Média em todos os meses", "Meses em que subiu", "Meses acima do CDI", "Pior desses meses"],
    C.map((c) => [
      c.nome,
      rlSinal(c.media) + "%",
      rlSinal(c.geral) + "%",
      `${c.subiu} de ${P.n}`,
      c.nome === "CDI" ? "–" : `${c.ganhou_cdi} de ${P.n}`,
      rlSinal(c.pior) + "%",
    ]),
  );
  s.appendChild(
    el("p", {
      class: "nota",
      text: "Ativos de fora convertidos pela PTAX, sem hedge: boa parte do ganho deles nesses meses vem da alta do dólar, que o hedge tira. Os piores meses são poucos e só se conhecem depois; servem para pensar em risco, não para acertar o momento. Não é recomendação de investimento.",
    }),
  );
  return s;
}

// 4. Bolsa e juros: caem juntos?
function relacoesBolsaJuros(d) {
  const P = RL.protege || {},
    ult = (x) => x.v[x.v.length - 1];
  if (!(P.br && P.br.v.length && P.eua && P.eua.v.length)) return null;
  const s = secao("Bolsa e juros: caem juntos?", "Correlação das variações semanais em 52 semanas, no Brasil e nos EUA.");
  explica(
    s,
    "acima de zero, bolsa e títulos prefixados sobem e caem juntos; abaixo, um compensa o outro. Nos juros entra a queda da taxa, que é quando o título prefixado se valoriza.",
    "o título longo só protege a carteira de ações quando os dois andam para lados opostos. Nos EUA isso foi comum; no Brasil, é raro.",
  );
  leitura(
    s,
    `A correlação entre Ibovespa e prefixados está em ${f2(ult(P.br))}, maior que em ${P.br_percentil}% do histórico desde ${P.br.d[0].slice(0, 4)}; nos EUA, a da bolsa com os Treasuries está em ${f2(ult(P.eua))}.`,
  );
  blocoSeries(
    s,
    rlEst("protege"),
    [
      [
        "juros",
        "Bolsa e títulos prefixados",
        () => [
          {nome: "Brasil: Ibovespa e DI de 5 anos", cor: COR[0], rows: rlLinha(P.br)},
          {nome: "EUA: S&P 500 e Treasury de 10 anos", cor: COR[1], tracejada: true, rows: rlLinha(P.eua)},
        ],
      ],
      ["dolar", "Ibovespa e dólar", () => [{nome: "Ibovespa e dólar", cor: COR[0], rows: rlLinha(P.dolar)}]],
    ],
    d,
    {preset: "Tudo", fy: f1, fTip: f2, zero: true, H: 280, aria: "Correlação de 52 semanas"},
  );
  return s;
}
