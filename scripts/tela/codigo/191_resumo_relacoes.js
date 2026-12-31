// ---------------- Visão geral: relações entre os dados. As contas estão em scripts/contas/relacoes.py (bloco D.relacoes)
const RL = D.relacoes || {};
const RLE = ESTADO.relacoes || (ESTADO.relacoes = {});
const rlEst = (k) => RLE[k] || (RLE[k] = {});
const rlSinal = (v, casas = 1) => (v == null ? "–" : L.format(`+.${casas}f`)(v));
const rlInt = L.format(",.0f");
const rlLinha = (s) => (s && s.d ? s.d.map((data, i) => ({data, v: s.v[i]})) : []);
const rlMes = (m) => mesAno(m + "-01");
const RL_VEREDITO = {antecipa: "Costuma vir antes", juntas: "Andam juntas, mas não antecipa", nao: "Não se confirmou"};

function visaoRelacoes(d) {
  if (RL.fora && RL.fora.ativos) relacoesForaOuAqui(d);
  if (RL.antes && (RL.antes.linhas || []).length) relacoesAntecedencia();
  if (RL.protege && RL.protege.classes) relacoesProtecao(d);
}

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
function relacoesForaOuAqui(d) {
  const F = RL.fora,
    E = rlEst("fora"),
    s = secao(
      "O que moveu o dólar e a bolsa: o exterior ou o Brasil?",
      "Separa o movimento em duas partes: a que acompanhou moedas parecidas, bolsa e juro dos EUA, petróleo e cobre, e a que sobrou. Médias semanais; a sensibilidade de cada semana é estimada só com os 3 anos anteriores.",
    );
  explica(
    s,
    "a linha tracejada é o que o ativo teria feito se só reagisse ao exterior como nos 3 anos anteriores. A distância entre as duas linhas é o resto: notícias do Brasil mais o que o modelo não capta.",
    "se o real cai junto com as outras moedas, o motivo está lá fora. Se cai sozinho, vale procurar a razão aqui: contas públicas, Selic, política.",
  );
  if (!F.ativos[E.op]) E.op = "dolar";
  const corpo = el("div");
  const desenhar = () => {
    corpo.replaceChildren();
    const a = F.ativos[E.op];
    leitura(corpo, rlFraseFora(a, F));
    const g = areaGrafico(corpo);
    linhas(g, {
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
    corpo.appendChild(el("p", {class: "nota", text: "Variação acumulada nas últimas 104 semanas, em %."}));
    tabela(
      corpo,
      ["Período", "Total (%)", "Exterior (p.p.)", ...Object.values(F.grupos), "Resto (p.p.)", "Resto comum (±)"],
      a.janelas.map((j) => {
        const resto = el("span", {text: rlSinal(j.resto)});
        if (j.fora_do_comum) resto.style.fontWeight = "700";
        return [j.rotulo, rlSinal(j.total), rlSinal(j.fora), ...Object.keys(F.grupos).map((k) => rlSinal(j.partes[k])), resto, f1(j.banda)];
      }),
    );
  };
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      grupoOpcoes(
        ["dolar", "ibov"].map((k) => [k, F.ativos[k].nome]),
        E.op,
        (v) => {
          E.op = v;
          desenhar();
        },
      ),
    ),
  );
  s.appendChild(corpo);
  desenhar();
  const r = (k) => Math.max(0, F.ativos[k].r2);
  s.appendChild(
    el("p", {
      class: "nota",
      text: `O exterior explica só uma parte: ${r("dolar")}% da variação semanal do dólar e ${r("ibov")}% da do Ibovespa. No DI de 5 anos a parte é de ${r("di5")}%, pequena demais para dividir. "Resto comum" é o tamanho típico (um desvio-padrão) do que sobra em períodos iguais; em negrito, o resto que passou disso. Outros estudos usam variáveis diferentes, como diferencial de juros e risco-país, e podem chegar a outra divisão.`,
    }),
  );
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
function relacoesAntecedencia() {
  const A = RL.antes,
    E = rlEst("antes"),
    LN = A.linhas,
    conta = (v) => LN.filter((q) => q.veredito === v).length;
  const s = secao(
    "O que costuma vir antes do quê",
    `${LN.length} relações conhecidas da macroeconomia, testadas com os dados do site. A distância entre os dois indicadores é escolhida na primeira metade do histórico e conferida na segunda, que não participou da escolha. Ficam na tabela também as que falharam.`,
  );
  explica(
    s,
    `"Costuma vir antes" exige duas coisas na segunda metade: correlação de pelo menos ${f1(A.corr_minima)} no sentido que a teoria espera, e erro pelo menos ${A.ganho_minimo}% menor ao prever o indicador ${A.horizonte} meses à frente, comparado a usar só o passado dele. Correlação de 1 é relação perfeita; 0, nenhuma.`,
    "muita relação repetida em relatórios valeu num período e sumiu no outro. Saber quais se mantiveram ajuda a escolher que dado olhar primeiro.",
  );
  const fortes = LN.filter((q) => q.veredito === "antecipa");
  leitura(
    s,
    `Das ${LN.length} relações, ${conta("antecipa")} se mantiveram e ajudam a prever, ${conta("juntas")} só andam juntas e ${conta("nao")} não se confirmaram.${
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
      text: 'Correlação não é causa. "Não se confirmou" não quer dizer que a Selic não afete a atividade: o Banco Central sobe o juro quando a economia está aquecida, e isso esconde o efeito numa comparação simples. A pandemia pesa muito na segunda metade. As séries são as de hoje, já revisadas, e o teste não desconta o atraso de publicação. Com 20 relações testadas, uma ou outra pode passar por acaso.',
    }),
  );
}

// 3. O que protegeu nos piores meses da bolsa.
function relacoesProtecao(d) {
  const P = RL.protege,
    C = P.classes,
    fora = C.filter((c) => c.nome !== "Ibovespa"),
    ult = (x) => x.v[x.v.length - 1];
  const s = secao(
    "Quando a bolsa cai, o que protege?",
    `Retorno médio de cada classe, em reais, nos ${P.n} piores meses do Ibovespa entre ${P.total} meses (${rlMes(P.desde)} a ${rlMes(P.ate)}). Só entram meses em que todas as classes têm dado.`,
  );
  explica(
    s,
    "barra à direita de zero: a classe rendeu nos meses em que a bolsa mais caiu. No gráfico de linhas, acima de zero, bolsa e títulos prefixados sobem e caem juntos; abaixo, um compensa o outro.",
    "uma carteira só diversifica se as partes não caírem ao mesmo tempo. Nos EUA, o título longo costumava subir quando a bolsa caía. No Brasil, a mesma notícia ruim costuma derrubar a bolsa e subir o juro e o dólar.",
  );
  leitura(
    s,
    `Nos piores meses da bolsa, quem mais rendeu foi ${fora[0].nome} (${rlSinal(fora[0].media)}% ao mês em média) e quem menos rendeu, ${fora[fora.length - 1].nome} (${rlSinal(fora[fora.length - 1].media)}%). A correlação de 52 semanas entre Ibovespa e prefixados está em ${f2(ult(P.br))}, maior que em ${P.br_percentil}% do histórico desde ${P.br.d[0].slice(0, 4)}; nos EUA, a da bolsa com os Treasuries está em ${f2(ult(P.eua))}.`,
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
  s.appendChild(el("h3", {class: "resumo-tit", text: "Bolsa e juros: caem juntos?"}));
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
  s.appendChild(
    el("p", {
      class: "nota",
      text: "Correlação das variações semanais em 52 semanas. Nos juros entra a queda da taxa, que é quando o título prefixado se valoriza. Ativos de fora convertidos pela PTAX, sem hedge: boa parte do ganho deles nesses meses vem da alta do dólar, que o hedge tira. Os piores meses são poucos e só se conhecem depois; servem para pensar em risco, não para acertar o momento. Não é recomendação de investimento.",
    }),
  );
}
