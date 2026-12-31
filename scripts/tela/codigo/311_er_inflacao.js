// ---------------- aba Economia real: inflação

// Últimas divulgações: o que saiu e como ler.
function erDivulgacoes({CF}) {
  // ---------------------------------------------------------- 1. últimas divulgações
  if (!(ER.divulgacoes || []).length) return;
  const s = secao(
    "Últimas divulgações: o que saiu e como ler",
    "Dado mais recente de cada indicador, com leitura automática, posição no histórico, possíveis implicações para a política monetária e limitações. Fontes: IBGE, Banco Central, FGV (IGP-M, via SGS) e Ministério do Trabalho (Novo Caged, via SGS).",
  );
  const LIM = CF.limitacoes_divulgacao || {};
  tabela(
    s,
    ["Indicador", "Referência", "Valor", "12 meses", "Percentil histórico"],
    ER.divulgacoes.map((r) => [
      r.nome,
      mesAno(r.ref),
      `${erN(r.valor, r.unidade.startsWith("%") && r.id !== "pib" && r.id !== "desocupacao" ? 2 : 1)} ${r.unidade}`,
      r.doze == null ? "–" : r.id === "caged" ? erN(r.doze, 0) + " mil" : erPct(r.doze),
      r.percentil == null ? "–" : `${r.percentil}`,
    ]),
  );
  ER.divulgacoes.forEach((r) =>
    s.appendChild(
      el(
        "details",
        {class: "explica"},
        el("summary", {}, el("i", {"data-lucide": "file-text"}), `${r.nome} (${mesAno(r.ref)})`),
        el("p", {}, el("b", {text: "Interpretação: "}), r.interpretacao),
        r.implicacao ? el("p", {}, el("b", {text: "Possíveis implicações monetárias: "}), r.implicacao) : null,
        r.percentil != null
          ? el("p", {}, el("b", {text: "Contexto histórico: "}), `o valor fica no percentil ${r.percentil} do histórico da série.`)
          : null,
        LIM[r.id] ? el("p", {}, el("b", {text: "Limitações: "}), LIM[r.id]) : null,
      ),
    ),
  );
  erNota(s, "divulgacoes");
}

// Inflação em 12 meses por índice e núcleos.
function erInflacao12m({est, IN, meta, nu}) {
  // ---------------------------------------------------------- 2. inflação

  const s = secao(
    "Inflação em 12 meses: IPCA, IPCA-15, INPC, IGP-M, IPP e núcleos",
    "Variações acumuladas em 12 meses, em %, calculadas pelo site a partir das variações mensais (SGS 433, 7478, 188, 189 e núcleos 4466, 11426, 11427, 16121, 16122, 27838, 27839); IPP da indústria geral do IBGE (SIDRA 6904). A faixa sombreada é o intervalo da meta contínua (CMN).",
  );
  const ult = erUlt(erSer(IN.doze, "ipca"));
  erGrafico(
    s,
    est,
    "doze",
    [
      {nome: "IPCA", cor: COR[0], largura: 2.5, pts: erSer(IN.doze, "ipca")},
      {nome: "Média dos núcleos", cor: COR[1], pts: erSer(IN.doze, "nucleos")},
      {nome: "IPCA-15", cor: COR[2], tracejada: true, pts: erSer(IN.doze, "ipca15")},
      {nome: "INPC", cor: COR[3], pts: erSer(IN.doze, "inpc")},
      {nome: "IGP-M", cor: COR[4], pts: erSer(IN.doze, "igpm")},
      {nome: "IPP (indústria)", cor: CINZA, tracejada: true, pts: erSer(IN.doze, "ipp")},
    ],
    {
      aria: "Inflação em 12 meses por índice",
      fTip: (v) => f2(v) + "%",
      zero: true,
      banda: ult
        ? [
            {x: pData("2025-01-01"), lo: meta.piso, hi: meta.teto},
            {x: ult.x, lo: meta.piso, hi: meta.teto},
          ]
        : null,
      rotBanda: "Intervalo da meta",
    },
    "5",
  );
  const ig = erUlt(erSer(IN.doze, "igpm")),
    pp = erUlt(erSer(IN.doze, "ipp"));
  if (ult && nu)
    leitura(
      s,
      `Em ${mesAno(ult.d)}, o IPCA acumulava ${erPct(ult.y)} em 12 meses e a média dos núcleos ${erPct(nu.y)}. ${ult.y > meta.teto ? "A inflação está acima do teto da meta." : ult.y > meta.centro ? "A inflação está acima do centro da meta, dentro do intervalo." : "A inflação está no centro da meta ou abaixo dele."} ${ig ? `O IGP-M, mais ligado a atacado e câmbio, acumulava ${erPct(ig.y)}` : ""}${pp ? ` e o IPP da indústria ${erPct(pp.y)}.` : "."}`,
    );
  explica(
    s,
    "a distância entre o IPCA e a média dos núcleos mostra quanto da inflação vem de itens voláteis. IGP-M e IPP mudam antes e mais forte que o IPCA, porque refletem preços no atacado e ao produtor, que dependem de câmbio e commodities.",
    "a meta é para o IPCA; os núcleos ajudam o Banco Central a separar choques passageiros da tendência, e os preços ao produtor dão pistas do que pode chegar ao consumidor.",
  );
}

// Ritmo recente: média de 3 meses anualizada.
function erRitmo({est, IN, nu}) {
  if (!IN.saar) return;
  const s = secao(
    "Ritmo recente: média de 3 meses dessazonalizada e anualizada",
    "IPCA, média dos sete núcleos e serviços (SGS 10844): soma de 3 meses sem a sazonalidade, levada a 12 meses, em %. Cálculo do site, só com dados passados em cada mês.",
  );
  erGrafico(
    s,
    est,
    "saar",
    [
      {nome: "IPCA", cor: COR[0], largura: 2.5, pts: erSer(IN.saar, "ipca")},
      {nome: "Núcleos (média)", cor: COR[1], pts: erSer(IN.saar, "nucleos")},
      {nome: "Serviços", cor: COR[3], pts: erSer(IN.saar, "servicos")},
    ],
    {aria: "Inflação de 3 meses anualizada e dessazonalizada", fTip: (v) => f1(v) + "%", zero: true},
    "5",
  );
  const a = erUlt(erSer(IN.saar, "ipca")),
    b = erUlt(erSer(IN.saar, "nucleos")),
    c = erUlt(erSer(IN.saar, "servicos"));
  if (a && b)
    leitura(
      s,
      `Nos 3 meses até ${mesAno(a.d)}, sem sazonalidade, o IPCA corria a ${erPct(a.y, 1)} ao ano, os núcleos a ${erPct(b.y, 1)}${c ? ` e serviços a ${erPct(c.y, 1)}` : ""}. ${b.y < (nu ? nu.y : b.y) - 0.3 ? "O ritmo recente dos núcleos está abaixo do acumulado em 12 meses: sinal de desaceleração." : b.y > (nu ? nu.y : b.y) + 0.3 ? "O ritmo recente dos núcleos está acima do acumulado em 12 meses: sinal de aceleração." : "O ritmo recente dos núcleos está perto do acumulado em 12 meses."}`,
    );
  erNota(s, "saar");
  explica(
    s,
    "compare a linha com o acumulado em 12 meses: se o ritmo de 3 meses está abaixo, o acumulado tende a cair nos próximos meses; se está acima, a subir. A medida é volátil, por isso vale olhar a tendência de alguns meses.",
    "o Banco Central acompanha medidas dessazonalizadas e anualizadas para ver mudanças de tendência antes de elas aparecerem no acumulado em 12 meses.",
  );
}

// Núcleos do Banco Central.
function erNucleos({est, IN}) {
  if (!IN.nucleos) return;
  const s = secao(
    "Sete dos nove núcleos do Banco Central",
    "Cada núcleo acumulado em 12 meses, em % (SGS 4466 MS, 11426 MA, 11427 EX0, 16121 EX1, 16122 DP, 27838 EX2, 27839 EX3), e o IPCA cheio.",
  );
  const nomes = ["MS", "MA", "EX0", "EX1", "DP", "EX2", "EX3"];
  est.nucV = est.nucV || "faixa";
  const bxN = el("div"),
    iN = nomes.map((n) => IN.nucleos.colunas.indexOf(n)),
    opN = {aria: "Núcleos de inflação em 12 meses", fTip: (v) => f2(v) + "%"};
  // faixa: do menor ao maior dos sete no mês (só meses com os sete), com a média deles
  const fxN = IN.nucleos.linhas
    .map((l) => ({x: pData(l[0]), vs: iN.map((i) => l[i]).filter((v) => v != null)}))
    .filter((o) => o.vs.length === nomes.length)
    .map((o) => ({x: o.x, lo: d3.min(o.vs), hi: d3.max(o.vs), y: d3.mean(o.vs)}));
  const ipN = {nome: "IPCA", cor: CINZA, tracejada: true, largura: 2, pts: erSer(IN.nucleos, "ipca")};
  const desNuc = () => {
    bxN.replaceChildren();
    if (est.nucV === "faixa")
      erGrafico(
        bxN,
        est,
        "nuc",
        [{nome: "Média dos sete núcleos", cor: COR[0], largura: 2.5, pts: fxN}, ipN],
        {
          ...opN,
          banda: fxN,
          rotBanda: "Do menor ao maior núcleo",
          extraTip: (xv) => {
            const o = fxN.find((z) => +z.x === xv);
            return o ? [["Menor e maior núcleo", `${f2(o.lo)}% e ${f2(o.hi)}%`]] : [];
          },
        },
        "5",
      );
    else
      erGrafico(
        bxN,
        est,
        "nuc",
        [ipN, ...nomes.map((n, i) => ({nome: `${n} (${NUCLEO_NOME[n]})`, cor: COR[i % COR.length], pts: erSer(IN.nucleos, n)}))],
        opN,
        "5",
      );
  };
  s.append(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      grupoOpcoes(
        [
          ["faixa", "Faixa e média"],
          ["cada", "Cada núcleo"],
        ],
        est.nucV,
        (v) => {
          est.nucV = v;
          desNuc();
        },
      ),
    ),
    bxN,
  );
  desNuc();
  const ul = IN.nucleos.linhas[IN.nucleos.linhas.length - 1],
    vals = nomes.map((n) => ul[IN.nucleos.colunas.indexOf(n)]).filter((v) => v != null);
  if (vals.length)
    leitura(
      s,
      `Em ${mesAno(ul[0])}, os núcleos iam de ${erPct(d3.min(vals))} a ${erPct(d3.max(vals))} em 12 meses. Quanto mais próximos entre si, mais clara é a tendência.`,
    );
}

// Serviços, bens, alimentação e monitorados.
function erCategorias({est, IN}) {
  if (!IN.categorias) return;
  const s = secao(
    "Serviços, bens industriais, alimentação, monitorados e livres",
    "Categorias do IPCA acumuladas em 12 meses, em % (SGS 10844 serviços, 27863 bens industriais, 27864 alimentação no domicílio, 4449 monitorados e 11428 livres).",
  );
  const cs = [
    ["servicos", "Serviços"],
    ["industriais", "Bens industriais"],
    ["alimentacao_domicilio", "Alimentação no domicílio"],
    ["monitorados", "Monitorados"],
    ["livres", "Livres"],
  ];
  erGrafico(
    s,
    est,
    "cat",
    cs.map(([k, n], i) => ({nome: n, cor: COR[i], largura: k === "servicos" ? 2.5 : 1.5, pts: erSer(IN.categorias, k)})),
    {aria: "Categorias do IPCA em 12 meses", fTip: (v) => f2(v) + "%", zero: true},
    "5",
  );
  s.appendChild(el("h3", {class: "resumo-tit", text: "Outro corte: durabilidade dos bens e exposição ao câmbio"}));
  erGrafico(
    s,
    est,
    "dura",
    [
      ["10841_12m", "Bens não duráveis"],
      ["10842_12m", "Bens semiduráveis"],
      ["10843_12m", "Bens duráveis"],
      ["4447_12m", "Comercializáveis"],
      ["4448_12m", "Não comercializáveis"],
    ].map(([k, n], i) => ({nome: n, cor: COR[i], tracejada: i > 2, pts: serieSG(k).map((o) => ({x: pData(o.data), y: o.v}))})),
    {aria: "Bens por durabilidade e exposição ao câmbio, em 12 meses", fTip: (v) => f2(v) + "%", zero: true},
    "5",
  );
  const sv = erUlt(erSer(IN.categorias, "servicos")),
    mo = erUlt(erSer(IN.categorias, "monitorados")),
    li = erUlt(erSer(IN.categorias, "livres"));
  if (sv && li)
    leitura(
      s,
      `Em ${mesAno(sv.d)}, serviços acumulavam ${erPct(sv.y)} em 12 meses, os preços livres ${erPct(li.y)}${mo ? ` e os monitorados (energia, combustíveis, planos de saúde, tarifas) ${erPct(mo.y)}` : ""}.`,
    );
  explica(
    s,
    "monitorados são preços definidos por contrato ou órgão público e reagem pouco aos juros; livres reagem à oferta e à demanda. Serviços dependem sobretudo de salários; bens industriais, de câmbio e custos de produção; alimentação, de safra e clima.",
    "o Copom olha com mais atenção serviços e preços livres, porque são os que a política monetária consegue influenciar.",
  );
}

// Contribuição de cada grupo para o IPCA.
function erContribuicoes({IN}) {
  if (!((IN.contribuicoes || {}).linhas && IN.contribuicoes.linhas.length)) return;
  const CT = IN.contribuicoes,
    nomes = CT.colunas.slice(1);
  const s = secao(
    "Contribuição de cada grupo para o IPCA do mês",
    "Variação do grupo × peso ÷ 100, em pontos percentuais, nos últimos 13 meses (IBGE, SIDRA 1419 e 7060). A linha é o IPCA do mês, soma das contribuições.",
  );
  const cores = ["#103B60", "#F0B21B", "#006940", "#AEBDCB", "#C2477A", "#6A4FB8", "#8A6D00", "#702321", "#586D81"].slice(0, nomes.length); // 9 grupos, 9 cores distintas também no modo noturno
  const rows = CT.linhas.map((r) => ({x: r[0], vals: r.slice(1), total: d3.sum(r.slice(1).filter((v) => v != null))}));
  barrasEmpilhadas(areaGrafico(s), {
    rows,
    comps: nomes.map((n, i) => ({nome: n, cor: cores[i]})),
    fx: (x) => mesAno(x),
    fy: (v) => f2(v),
    fTip: (v) => f2(v) + " p.p.",
    fTit: (x) => mesAno(x),
    nomeTotal: "IPCA do mês",
    H: 300,
    aria: "Contribuição dos grupos para o IPCA",
  });
  legenda(
    s,
    nomes.map((n, i) => [n, {cor: cores[i]}]),
  );
  const G = IN.grupos || {};
  if ((G.linhas || []).length) {
    s.appendChild(el("p", {class: "sub", text: `Grupos em ${mesAno(G.data)}`}));
    tabela(
      s,
      ["Grupo", "No mês (%)", "Peso (%)", "Contribuição (p.p.)", "12 meses (%)"],
      G.linhas.map((r) => [r[0], erN(r[1], 2), erN(r[2], 2), erN(r[3], 3), erN(r[4], 2)]),
    );
    const mx = G.linhas.reduce((a, b) => (Math.abs(b[3] || 0) > Math.abs(a[3] || 0) ? b : a), G.linhas[0]);
    leitura(
      s,
      `Em ${mesAno(G.data)}, o grupo que mais pesou no IPCA foi ${mx[0]}: ${erN(mx[3], 2)} p.p., com variação de ${erPct(mx[1])} e peso de ${erPct(mx[2], 1)}.`,
    );
  }
  erNota(s, "contribuicoes");
}

// Difusão: quantos itens subiram.
function erDifusao({est, IN}) {
  if (!IN.difusao) return;
  const s = secao("Difusão: quantos itens subiram", "Porcentagem dos subitens do IPCA com alta no mês (SGS 21379) e média de 3 meses.");
  erGrafico(
    s,
    est,
    "dif",
    [
      {nome: "Difusão no mês", tipo: "colunas", cor: COR[2], pts: erSer(IN.difusao, "difusao")},
      {nome: "Média de 3 meses", cor: COR[0], largura: 2.5, pts: erSer(IN.difusao, "difusao_mm3")},
    ],
    {aria: "Índice de difusão do IPCA", fTip: (v) => f1(v) + "%"},
    "5",
  );
  const df = erUlt(erSer(IN.difusao, "difusao_mm3"));
  if (df)
    leitura(
      s,
      `Na média dos 3 meses até ${mesAno(df.d)}, ${erPct(df.y, 1)} dos subitens subiram de preço a cada mês. Como a difusão tem sazonalidade, compare com o mesmo mês de anos anteriores.`,
    );
}

// Sazonalidade do IPCA.
function erSazonalidade({IN}) {
  if (!IN.sazonalidade) return;
  const SZ = IN.sazonalidade;
  const s = secao(
    "Sazonalidade do IPCA: o que é normal para cada mês",
    `Média do IPCA de cada mês nos 10 anos anteriores, comparada com ${SZ.ano - 1} e ${SZ.ano} (SGS 433), em %.`,
  );
  const fz = (v) => (v == null ? "sem dado" : erN(v, 2) + "%");
  const ul = SZ.linhas.filter((r) => r[3] != null).pop();
  if (ul && ul[1] != null) {
    const dif = ul[3] - ul[1];
    leitura(
      s,
      `Em ${mesAno(`${SZ.ano}-${String(ul[0]).padStart(2, "0")}-01`)}, o IPCA foi de ${fz(ul[3])}, contra média de ${fz(ul[1])} para o mês nos 10 anos anteriores: ${Math.abs(dif) < 0.05 ? "dentro do normal para a época" : dif > 0 ? `${erN(dif, 2)} p.p. acima do normal para a época` : `${erN(-dif, 2)} p.p. abaixo do normal para a época`}.`,
    );
  }
  const gz = areaGrafico(s);
  graficoSazonal(gz, SZ, {
    corMedia: CINZA,
    corAnt: COR[1],
    corAno: COR[0],
    fmt: fz,
    H: 280,
    aria: `IPCA de cada mês: média de 10 anos em colunas, ${SZ.ano - 1} e ${SZ.ano} em linhas`,
  });
  legenda(s, [
    ["Média de 10 anos", {cor: CINZA, tipo: "colunas"}],
    [String(SZ.ano - 1), {cor: COR[1], tracejada: true}],
    [String(SZ.ano), {cor: COR[0]}],
  ]);
  explica(
    s,
    "cada coluna é o IPCA típico daquele mês; as linhas mostram o ano anterior e o ano atual. Ponto acima da coluna = inflação acima do normal para a época; abaixo, abaixo do normal. Um mês só se compara com o mesmo mês de outros anos: 0,5% em janeiro pode ser pouco, e em agosto pode ser muito.",
    "evita ler como aceleração uma alta que é só típica da época do ano.",
  );
}
