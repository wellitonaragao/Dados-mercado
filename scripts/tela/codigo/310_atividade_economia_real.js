// ---------------- página Atividade: economia real – inflação, atividade, trabalho e nowcasts (etapa 06; dados de scripts/contas/economia_painel.py)
const ER = D.er || {};
const erSer = (t, c, desde) => {
  if (!t || !t.colunas) return [];
  const i = t.colunas.indexOf(c);
  if (i < 0) return [];
  return t.linhas
    .filter((r) => r[i] != null && (!desde || r[0] >= desde))
    .map((r) => ({x: pData(String(r[0]).length === 7 ? r[0] + "-01" : r[0]), y: r[i], d: r[0]}));
};
const erPar = (pares, desde) =>
  (pares || []).filter((p) => p[1] != null && (!desde || p[0] >= desde)).map(([dd, v]) => ({x: pData(dd), y: v, d: dd}));
const erUlt = (pts) => (pts.length ? pts[pts.length - 1] : null);
const erPct = (v, k = 2) => (v == null ? "–" : L.format(`.${k}f`)(v) + "%");
const erN = (v, k = 1) => (v == null ? "–" : L.format(`,.${k}f`)(v));
// anosHist: anos de dado do gráfico. Só aparecem os prazos menores que o histórico; com um só, não há botão
function erPeriodo(s, est, chave, desenhar, padrao = "10", anosHist = 99) {
  const ops = [
    ["3", "3 anos"],
    ["5", "5 anos"],
    ["10", "10 anos"],
    ["99", "Tudo"],
  ].filter(([v]) => v === "99" || +v < anosHist - 0.1);
  if (!est[chave]) est[chave] = padrao;
  if (!ops.some(([v]) => v === est[chave])) est[chave] = "99";
  if (ops.length > 1)
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Período:"}),
        grupoOpcoes(ops, est[chave], (v) => {
          est[chave] = v;
          desenhar();
        }),
      ),
    );
}
const anosDe = (series) => {
  const xs = series.flatMap((o) => (o.pts.length ? [+o.pts[0].x, +o.pts[o.pts.length - 1].x] : []));
  return xs.length ? (Math.max(...xs) - Math.min(...xs)) / 315576e5 : 0;
};
function erGrafico(s, est, chave, series, opts = {}, padrao = "10") {
  // mais séries que cores na paleta: a que repete a cor sai tracejada
  series = series.map((o, i) =>
    !o.tracejada && !o.tipo && series.slice(0, i).some((p) => p.cor === o.cor && !p.tracejada && !p.tipo) ? {...o, tracejada: true} : o,
  );
  const g = el("div", {class: "grafico"});
  const des = () => {
    const a = +est[chave],
      ps = series.map((o) => ({...o, pts: pfCorte(o.pts, a)})),
      ini = d3.min(
        ps.flatMap((o) => o.pts),
        (p) => +p.x,
      );
    pmLinhas(g, ps, opts.banda ? {...opts, banda: opts.banda.filter((b) => +b.x >= ini)} : opts);
  };
  erPeriodo(s, est, chave, des, padrao, anosDe(series));
  if (series.length > 1)
    legenda(s, [...series.map((o) => [o.nome, o]), ...(opts.banda ? [[opts.rotBanda || "Faixa", {faixa: true}]] : [])]);
  s.appendChild(g);
  des();
}
const erNota = (s, k) => {
  const t = ((ER.cfg || {}).notas || {})[k];
  if (t) s.appendChild(el("p", {class: "nota", text: t}));
};
// Muitos países no mesmo gráfico: um em destaque (Brasil, se houver) e os outros em cinza, com o nome na ponta da linha
const PAIS_CURTO = {
  USA: "EUA",
  EA: "Euro",
  EA20: "Euro",
  XM: "Euro",
  GBR: "R. Unido",
  JPN: "Japão",
  CHN: "China",
  DEU: "Alem.",
  MEX: "México",
  CHL: "Chile",
  COL: "Colôm.",
  IND: "Índia",
  BRA: "Brasil",
};
function graficoPaises(box, est, chave, T, nomes, opts, padrao) {
  const cods = T.colunas.slice(1),
    k = chave + "D";
  if (!cods.includes(est[k])) est[k] = cods.includes("BRA") ? "BRA" : cods[0];
  const dentro = el("div"),
    curto = new Map(cods.map((p) => [nomes[p] || p, PAIS_CURTO[p] || nomes[p] || p]));
  const des = () => {
    dentro.replaceChildren();
    const g = el("div", {class: "grafico"});
    const series = [...cods.filter((p) => p !== est[k]), est[k]].map((p) => ({
      nome: nomes[p] || p,
      cor: p === est[k] ? COR[0] : "#8FA1B2",
      largura: p === est[k] ? 3 : 1.3,
      pts: erSer(T, p),
    }));
    const pinta = () => {
      const a = +est[chave];
      pmLinhas(
        g,
        series.map((o) => ({...o, pts: pfCorte(o.pts, a)})),
        {H: 340, nomeFim: (s) => curto.get(s.nome) || s.nome, ...opts},
      );
    };
    erPeriodo(dentro, est, chave, pinta, padrao, anosDe(series));
    dentro.appendChild(g);
    pinta();
    legenda(
      dentro,
      series
        .slice()
        .reverse()
        .map((o) => [o.nome, o]),
    );
  };
  selectEm(
    box,
    "País em destaque",
    cods.map((p) => [p, nomes[p] || p]),
    est[k],
    (v) => {
      est[k] = v;
      des();
    },
  );
  box.appendChild(dentro);
  des();
}
function visaoEconomia(d) {
  const est = ESTADO.er || (ESTADO.er = {});
  const IN = ER.inflacao || {},
    AT = ER.atividade || {},
    TR = ER.trabalho || {},
    NC = ER.nowcasts || {},
    CF = ER.cfg || {};
  if (!IN.doze) {
    const s0 = secao("Inflação, atividade e trabalho", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados da economia real nesta versão da página.");
    return;
  }
  const meta = IN.meta || {centro: 3, piso: 1.5, teto: 4.5};
  const ip = erUlt(erSer(IN.doze, "ipca")),
    nu = erUlt(erSer(IN.doze, "nucleos")),
    de = erUlt(erPar(TR.desocupacao)),
    pq = erUlt(erPar(AT.pib_serie));
  const ncI = (NC.correntes || {}).ipca,
    ncP = (NC.correntes || {}).pib;
  cartoes([
    {
      rot: `IPCA em 12 meses – ${ip ? mesAno(ip.d) : ""}`,
      val: erPct(ip && ip.y),
      var: `meta de ${erPct(meta.centro, 1)}, intervalo de ${erPct(meta.piso, 1)} a ${erPct(meta.teto, 1)}`,
      serie: erSer(IN.doze, "ipca")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: "Média dos sete núcleos em 12 meses",
      val: erPct(nu && nu.y),
      var: "MS, MA, EX0, EX1, DP, EX2 e EX3 (BC)",
      serie: erSer(IN.doze, "nucleos")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: `Desocupação – trimestre até ${de ? mesAno(de.d) : ""}`,
      val: erPct(de && de.y, 1),
      var: "PNAD Contínua, IBGE",
      serie: erPar(TR.desocupacao)
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: `PIB no trimestre – ${pq ? mesAno(pq.d) : ""}`,
      val: pq ? (pq.y > 0 ? "+" : "") + erPct(pq.y, 1) : "–",
      var:
        ncP && ncP.previsoes.ponte_ibc != null
          ? `nowcast do trimestre seguinte (ponte IBC-Br): ${erPct(ncP.previsoes.ponte_ibc, 1)}`
          : "contra o trimestre anterior, com ajuste",
      serie: erPar(AT.pib_serie)
        .slice(-16)
        .map((p) => p.y),
    },
  ]);

  // ---------------------------------------------------------- 1. últimas divulgações
  if ((ER.divulgacoes || []).length) {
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

  // ---------------------------------------------------------- 2. inflação
  {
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
  if (IN.saar) {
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
  if (IN.nucleos) {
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
  if (IN.categorias) {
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
  if ((IN.contribuicoes || {}).linhas && IN.contribuicoes.linhas.length) {
    const CT = IN.contribuicoes,
      nomes = CT.colunas.slice(1);
    const s = secao(
      "Contribuição de cada grupo para o IPCA do mês",
      "Variação do grupo × peso ÷ 100, em pontos percentuais, nos últimos 13 meses (IBGE, SIDRA 1419 e 7060). A linha é o IPCA do mês, soma das contribuições.",
    );
    const cores = ["#103B60", "#F0B21B", "#006940", "#AEBDCB", "#C2477A", "#6A4FB8", "#8A6D00", "#702321", "#586D81"].slice(
      0,
      nomes.length,
    ); // 9 grupos, 9 cores distintas também no modo noturno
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
  if (IN.difusao) {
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
  if (IN.sazonalidade) {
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

  // ---------------------------------------------------------- 3. atividade
  if (AT.pib) {
    const P = AT.pib,
      ult = P.trimestres.length - 1;
    const s = secao(
      "PIB por componente: contra o trimestre anterior e contra o mesmo trimestre do ano anterior",
      "Variação em volume, em %, das Contas Nacionais Trimestrais do IBGE (SIDRA 5932): com ajuste sazonal contra o trimestre anterior e sem ajuste contra o mesmo trimestre do ano anterior.",
    );
    const tri = (t) => `${+t.slice(5, 7) / 3}º tri/${t.slice(2, 4)}`;
    const ult4 = P.trimestres.slice(-4);
    tabela(
      s,
      ["Componente", ...ult4.map((t) => tri(t) + " (t/t−1)"), `${tri(P.trimestres[ult])} (contra um ano antes)`],
      P.componentes.map(([c, qq, yy]) => [
        c,
        ...qq.slice(-4).map((v) => (v == null ? "–" : erN(v, 1))),
        yy[ult] == null ? "–" : erN(yy[ult], 1),
      ]),
    );
    const pib = P.componentes.find((c) => c[0] === "PIB"),
      fb = P.componentes.find((c) => c[0] === "Investimento (FBCF)"),
      fa = P.componentes.find((c) => c[0] === "Consumo das famílias");
    if (pib)
      leitura(
        s,
        `No ${tri(P.trimestres[ult])}, o PIB variou ${erPct(pib[1][ult], 1)} contra o trimestre anterior e ${erPct(pib[2][ult], 1)} contra o mesmo trimestre de um ano antes${fa ? `; o consumo das famílias, ${erPct(fa[1][ult], 1)}` : ""}${fb ? ` e o investimento, ${erPct(fb[1][ult], 1)}` : ""}.`,
      );
    const g = el("div", {class: "grafico"});
    s.appendChild(el("p", {class: "sub", text: "PIB contra o trimestre anterior, com ajuste (%)"}));
    s.appendChild(g);
    pmLinhas(g, [{nome: "PIB t/t−1", cor: COR[0], tipo: "colunas", pts: erPar(AT.pib_serie, "2010-01-01")}], {
      aria: "PIB contra o trimestre anterior",
      H: 240,
      fTip: (v) => f1(v) + "%",
      zero: true,
    });
    explica(
      s,
      "a comparação contra o trimestre anterior (com ajuste) mostra o ritmo recente; contra o mesmo trimestre do ano anterior (sem ajuste) é mais estável e não depende do ajuste sazonal. Importações entram com sinal negativo no PIB: na tabela aparece a variação delas, não a contribuição.",
      "a composição diz se o crescimento vem de consumo, investimento ou setor externo, e isso muda a leitura para inflação e juros.",
    );
  }
  if (AT.mensais) {
    const s = secao(
      "Indicadores mensais de atividade: IBC-Br, indústria, varejo e serviços",
      "Índices com ajuste sazonal, média de 2019 = 100 (rebase do site): IBC-Br (SGS 24364), PIM, PMC restrito e ampliado e PMS (IBGE, SIDRA 8888, 8880, 8881 e 5906).",
    );
    const cs = [
      ["ibc", "IBC-Br"],
      ["pim", "Indústria (PIM)"],
      ["pmc", "Varejo restrito"],
      ["pmc_ampliado", "Varejo ampliado"],
      ["pms", "Serviços (PMS)"],
    ];
    erGrafico(
      s,
      est,
      "mens",
      cs.map(([k, n], i) => ({nome: n, cor: COR[i], largura: k === "ibc" ? 2.5 : 1.5, pts: erSer(AT.mensais, k)})),
      {aria: "Indicadores mensais de atividade", fTip: (v) => f1(v)},
      "10",
    );
    if ((AT.resumo || {}).linhas)
      tabela(
        s,
        AT.resumo.colunas,
        AT.resumo.linhas.map((r) => [r[0], mesAno(r[1]), ...r.slice(2).map((v) => erN(v, 1))]),
      );
    const ib = (AT.resumo || {linhas: []}).linhas.find((r) => r[0] === "IBC-Br");
    if (ib)
      leitura(
        s,
        `Em ${mesAno(ib[1])}, o IBC-Br variou ${erPct(ib[2], 1)} no mês e ${erPct(ib[3], 1)} nos últimos 3 meses contra os 3 anteriores.`,
      );
    explica(
      s,
      "a variação de um mês é volátil e muda com revisões; a de 3 meses contra os 3 anteriores mostra melhor a tendência. A distância do recorde indica se o setor já recuperou o nível mais alto da série.",
      "são os primeiros sinais do PIB do trimestre e entram nos nowcasts desta página.",
    );
  }
  if (AT.energia || AT.comex) {
    const s = secao(
      "Energia e comércio exterior",
      "Carga de energia do SIN em MW médios (ONS, soma dos subsistemas) e exportações e importações de bens em US$ bilhões (MDIC, Comex Stat).",
    );
    if (AT.energia) {
      s.appendChild(el("p", {class: "sub", text: "Carga de energia: variação contra o mesmo mês do ano anterior (%)"}));
      const g = el("div", {class: "grafico"});
      s.appendChild(g);
      pmLinhas(g, [{nome: "Carga do SIN", cor: COR[0], pts: erSer(AT.energia, "yoy", "2012-01-01")}], {
        aria: "Carga de energia contra um ano antes",
        H: 220,
        fTip: (v) => f1(v) + "%",
        zero: true,
      });
      erNota(s, "energia");
    }
    if (AT.comex) {
      s.appendChild(el("p", {class: "sub", text: "Exportações, importações e saldo em 12 meses (US$ bilhões)"}));
      legenda(s, [
        ["Exportações", {cor: COR[1]}],
        ["Importações", {cor: COR[3]}],
        ["Saldo", {cor: COR[0], tipo: "colunas"}],
      ]);
      const g = el("div", {class: "grafico"});
      s.appendChild(g);
      pmLinhas(
        g,
        [
          {nome: "Exportações", cor: COR[1], pts: erSer(AT.comex, "exp_12m")},
          {nome: "Importações", cor: COR[3], pts: erSer(AT.comex, "imp_12m")},
          {nome: "Saldo", tipo: "colunas", cor: COR[0], pts: erSer(AT.comex, "saldo_12m")},
        ],
        {aria: "Comércio exterior em 12 meses", H: 260, fTip: (v) => f1(v) + " bi", zero: true},
      );
      const cx = erUlt(erSer(AT.comex, "saldo_12m"));
      if (cx) leitura(s, `Nos 12 meses até ${mesAno(cx.d)}, o saldo comercial de bens somou US$ ${erN(cx.y, 1)} bilhões.`);
    }
    explica(
      s,
      "consumo de energia acompanha a produção industrial e o clima; importações sobem com a demanda interna e o câmbio. Os valores do Comex Stat são em dólar e não descontam preços.",
      "ajudam a confirmar o que os indicadores do IBGE mostram e afetam o câmbio.",
    );
  }
  if (AT.confianca_tabela) {
    const s = secao(
      "Confiança de famílias e empresas",
      "Pesquisas de opinião: consumidor da Fecomercio SP (SGS 4393), intenção de consumo das famílias (ICF) e empresário do comércio (ICEC) da CNC, empresário industrial (ICEI) da CNI e construção da FGV IBRE, as quatro últimas pelo Ipeadata. Cada instituição usa sua própria escala.",
    );
    const tb = AT.confianca_tabela;
    tabela(
      s,
      tb.colunas,
      tb.linhas.map((r) => [
        r[0],
        r[1],
        mesAno(r[2]),
        erN(r[3], 1),
        r[4] == null ? "–" : (r[4] > 0 ? "+" : "") + erN(r[4], 1),
        r[5] == null ? "não definida" : String(r[5]),
        r[6] == null ? "–" : (r[6] > 0 ? "+" : "") + erN(r[6], 2),
      ]),
    );
    const nomes = {
      fecomercio: "Consumidor (Fecomercio SP)",
      icf: "Famílias (ICF, CNC)",
      icei: "Indústria (ICEI, CNI)",
      icec: "Comércio (ICEC, CNC)",
      icst: "Construção (FGV)",
    };
    const z = AT.confianca_z;
    if (z) {
      s.appendChild(el("p", {class: "sub", text: "Distância da média desde 2013, em desvios-padrão (0 = média do período)"}));
      erGrafico(
        s,
        est,
        "confz",
        z.colunas
          .slice(1)
          .map((k, i) => ({nome: nomes[k] || k, cor: COR[i % COR.length], largura: k === "icei" ? 2.5 : 1.6, pts: erSer(z, k)})),
        {aria: "Confiança padronizada", fTip: (v) => (v > 0 ? "+" : "") + f2(v) + " dp", zero: true},
        "99",
      );
    }
    const ab = tb.linhas.filter((r) => r[6] != null && r[6] < -0.5).map((r) => r[0]),
      ac = tb.linhas.filter((r) => r[6] != null && r[6] > 0.5).map((r) => r[0]);
    leitura(
      s,
      (ab.length ? `Abaixo da média do período em mais de meio desvio: ${ab.join("; ")}. ` : "") +
        (ac.length ? `Acima em mais de meio desvio: ${ac.join("; ")}. ` : "") +
        (!ab.length && !ac.length ? "Todos os índices estão a menos de meio desvio da média desde 2013." : ""),
    );
    explica(
      s,
      "cada índice vem de uma pesquisa com perguntas sobre a situação atual e as expectativas. A linha neutra é a que a própria fonte define (50 no ICEI, 100 no ICF e no ICEC); para comparar escalas diferentes, o gráfico mostra quantos desvios-padrão cada índice está da sua média desde 2013.",
      "confiança costuma mudar antes do consumo, da produção e do investimento, mas é opinião: às vezes cai sem que a atividade acompanhe.",
    );
    erNota(s, "confianca");
  }
  if (AT.concessoes) {
    const s = secao(
      "Concessões de crédito com ajuste sazonal",
      "Crédito novo concedido no mês, com ajuste sazonal, em R$ bilhões (SGS 24439 total, 24441 pessoas físicas e 24440 pessoas jurídicas).",
    );
    const g = el("div", {class: "grafico"});
    s.appendChild(g);
    pmLinhas(
      g,
      [
        {nome: "Total", cor: COR[0], largura: 2.5, pts: erSer(AT.concessoes, "total")},
        {nome: "Pessoas físicas", cor: COR[1], pts: erSer(AT.concessoes, "pf")},
        {nome: "Pessoas jurídicas", cor: COR[3], pts: erSer(AT.concessoes, "pj")},
      ],
      {aria: "Concessões de crédito", H: 240, fTip: (v) => f1(v) + " bi"},
    );
    explica(
      s,
      "concessões mostram quanto crédito novo entra na economia a cada mês, em valores nominais.",
      "juros altos reduzem as concessões com alguns meses de defasagem: é um dos canais da política monetária.",
    );
  }
  if (AT.combustiveis_yoy) {
    const s = secao(
      "Vendas de combustíveis (ANP)",
      "Vendas das distribuidoras em todo o Brasil, em m³, somadas pelo site a partir dos dados por estado da ANP. Variação dos últimos 3 meses contra os mesmos 3 meses do ano anterior, em %.",
    );
    const nomes = {
      diesel: "Óleo diesel",
      ciclo_otto: "Gasolina C + etanol hidratado",
      gasolina_c: "Gasolina C",
      etanol_hidratado: "Etanol hidratado",
      glp: "GLP (gás de cozinha)",
      qav: "Querosene de aviação",
    };
    const y = AT.combustiveis_yoy,
      cols = y.colunas.slice(1);
    erGrafico(
      s,
      est,
      "anp",
      cols.map((k, i) => ({
        nome: nomes[k] || k,
        cor: COR[i % COR.length],
        largura: k === "diesel" || k === "ciclo_otto" ? 2.5 : 1.4,
        pts: erSer(y, k, "2016-01-01"),
      })),
      {aria: "Vendas de combustíveis, 3 meses contra um ano antes", fTip: (v) => f1(v) + "%", zero: true},
      "10",
    );
    const d = erUlt(erSer(y, "diesel")),
      o = erUlt(erSer(y, "ciclo_otto"));
    if (d)
      leitura(
        s,
        `Nos 3 meses até ${mesAno(d.d)}, as vendas de diesel ficaram ${erPct(d.y, 1)} contra o mesmo período do ano anterior${o ? ` e as de gasolina C mais etanol hidratado, ${erPct(o.y, 1)}` : ""}.`,
      );
    explica(
      s,
      "diesel move caminhões, máquinas agrícolas e ônibus e por isso acompanha a produção e o frete; gasolina e etanol acompanham o uso de carros. Gasolina C e etanol hidratado são somados em volume: um litro de etanol rende menos que um de gasolina, então a soma é só uma aproximação do consumo de combustível dos carros.",
      "sai antes do PIB e de parte das pesquisas do IBGE e confirma ou contradiz o que elas mostram.",
    );
    erNota(s, "anp");
  }

  // ---------------------------------------------------------- 4. trabalho
  {
    const s = secao(
      "Mercado de trabalho: desocupação, subutilização, participação e informalidade",
      "PNAD Contínua do IBGE, em %: desocupação (SGS 24369) e subutilização composta (SIDRA 6438, cálculo do site) por trimestre móvel; participação na força de trabalho (6461) e informalidade (8529) por trimestre civil.",
    );
    erGrafico(
      s,
      est,
      "trab",
      [
        {nome: "Desocupação", cor: COR[0], largura: 2.5, pts: erPar(TR.desocupacao)},
        {nome: "Subutilização composta", cor: COR[1], pts: erPar(TR.subutilizacao)},
        {nome: "Participação", cor: COR[2], pts: erPar(TR.participacao)},
        {nome: "Informalidade", cor: COR[3], pts: erPar(TR.informalidade)},
      ],
      {aria: "Indicadores da PNAD Contínua", fTip: (v) => f1(v) + "%"},
      "99",
    );
    const su = erUlt(erPar(TR.subutilizacao)),
      inf = erUlt(erPar(TR.informalidade));
    if (de)
      leitura(
        s,
        `No trimestre até ${mesAno(de.d)}, a desocupação era ${erPct(de.y, 1)}${su ? ` e a subutilização ${erPct(su.y, 1)}` : ""}${inf ? `; a informalidade estava em ${erPct(inf.y, 1)} no trimestre até ${mesAno(inf.d)}` : ""}.`,
      );
    erNota(s, "pnad_trimestral");
    explica(
      s,
      "desocupação conta quem procurou trabalho e não achou; a subutilização soma quem trabalha menos horas do que gostaria e quem desistiu de procurar. Participação baixa pode deixar a desocupação menor sem que o mercado esteja melhor.",
      "um mercado de trabalho apertado tende a elevar salários e a inflação de serviços, mas a relação depende de produtividade e expectativas (veja o Entenda).",
    );
  }
  if ((TR.rendimento || []).length || (TR.caged_saldo || []).length) {
    const s = secao(
      "Renda e emprego formal",
      "Rendimento médio real habitual em R$ (SGS 24382) e massa de rendimento real em R$ milhões (SIDRA 6392), da PNAD Contínua; saldo de empregos formais do Novo Caged em mil vagas (variação do estoque, SGS 28763).",
    );
    if ((TR.massa_real || []).length) {
      s.appendChild(el("p", {class: "sub", text: "Massa de rendimento real (R$ bilhões por mês)"}));
      const g = el("div", {class: "grafico"});
      s.appendChild(g);
      pmLinhas(g, [{nome: "Massa real", tipo: "area", cor: COR[0], pts: erPar(TR.massa_real).map((p) => ({...p, y: p.y / 1000}))}], {
        aria: "Massa de rendimento real",
        H: 220,
        fTip: (v) => f1(v) + " bi",
      });
    }
    if ((TR.caged_saldo || []).length) {
      s.appendChild(el("p", {class: "sub", text: "Saldo do Novo Caged (mil vagas) e média de 3 meses"}));
      legenda(s, [
        ["Saldo do mês", {cor: COR[2], tipo: "colunas"}],
        ["Média de 3 meses", {cor: COR[0]}],
      ]);
      const g = el("div", {class: "grafico"});
      s.appendChild(g);
      pmLinhas(
        g,
        [
          {nome: "Saldo do mês", tipo: "colunas", cor: COR[2], pts: erPar(TR.caged_saldo).map((p) => ({...p, y: p.y / 1000}))},
          {nome: "Média de 3 meses", cor: COR[0], largura: 2.5, pts: erPar(TR.caged_mm3).map((p) => ({...p, y: p.y / 1000}))},
        ],
        {aria: "Saldo do Novo Caged", H: 240, fTip: (v) => f1(v) + " mil", zero: true},
      );
    }
    const rd = erUlt(erPar(TR.rendimento)),
      cg = erUlt(erPar(TR.caged_mm3));
    if (rd)
      leitura(
        s,
        `O rendimento médio real era R$ ${erN(rd.y, 0)} no trimestre até ${mesAno(rd.d)}${cg ? `; o Novo Caged ${cg.y >= 0 ? "criou" : "fechou"} em média ${erN(Math.abs(cg.y) / 1000, 1)} mil vagas formais por mês nos 3 meses até ${mesAno(cg.d)}` : ""}.`,
      );
    erNota(s, "caged");
    explica(
      s,
      "a massa real soma a renda de todos os ocupados e mostra o poder de compra total das famílias; o Caged mostra só o emprego com carteira.",
      "renda real em alta sustenta o consumo e pode pressionar a inflação de serviços.",
    );
  }

  // ---------------------------------------------------------- 5. nowcasts
  {
    const s = secao(
      "Nowcasts: IPCA do mês e PIB do trimestre ainda não divulgados",
      "Modelos simples e transparentes, estimados pelo site com mínimos quadrados e janela crescente. Validação fora da amostra: cada período é previsto só com o que existia antes dele.",
    );
    const nomeI = {sazonal: "Média sazonal (5 anos)", ponte_ipca15: "Ponte com o IPCA-15", focus: "Mediana do Focus"},
      nomeP = NC.modelos_pib || {};
    if (ncI) {
      s.appendChild(
        el("p", {
          class: "sub",
          text: `IPCA de ${mesAno(ncI.periodo)} (% no mês)${ncI.ipca15_disponivel ? "" : ": o IPCA-15 do mês ainda não saiu"}`,
        }),
      );
      const AV = (NC.ipca_avaliacao || {}).comum || {},
        AT2 = (NC.ipca_avaliacao || {}).todos || {};
      tabela(
        s,
        ["Modelo", "Previsão", "Erro médio absoluto (amostra comum)", "Raiz do erro quadrático (amostra comum)", "Meses avaliados (total)"],
        Object.keys(nomeI).map((k) => [
          nomeI[k],
          ncI.previsoes[k] == null ? "–" : erPct(ncI.previsoes[k]),
          AV[k] ? erN(AV[k].mae, 2) + " p.p." : "–",
          AV[k] ? erN(AV[k].rmse, 2) + " p.p." : "–",
          AT2[k] ? String(AT2[k].n) : "–",
        ]),
      );
      if ((NC.ipca_avaliacao || {}).comum_desde)
        s.appendChild(
          el("p", {
            class: "nota",
            text: `Amostra comum: meses desde ${mesAno(NC.ipca_avaliacao.comum_desde)} em que os três modelos existem.`,
          }),
        );
    }
    if (NC.ipca_historico) {
      const g = el("div", {class: "grafico"});
      s.appendChild(el("p", {class: "sub", text: "IPCA realizado e previsto fora da amostra (% no mês)"}));
      const ser = [
        {nome: "Realizado", cor: COR[0], largura: 2.5, pts: erSer(NC.ipca_historico, "realizado")},
        {nome: "Ponte IPCA-15", cor: COR[1], pts: erSer(NC.ipca_historico, "ponte_ipca15")},
        {nome: "Focus", cor: COR[3], tracejada: true, pts: erSer(NC.ipca_historico, "focus")},
      ];
      legenda(
        s,
        ser.map((o) => [o.nome, o]),
      );
      s.appendChild(g);
      pmLinhas(g, ser, {aria: "IPCA realizado e previsto", H: 240, fTip: (v) => f2(v) + "%", zero: true});
    }
    erNota(s, "nowcast_ipca");
    if (ncP) {
      const obs = ncP.meses_observados || {},
        tri = (t) => `${+t.slice(5, 7) / 3}º trimestre de ${t.slice(0, 4)}`;
      s.appendChild(
        el("p", {
          class: "sub",
          text: `PIB do ${tri(ncP.periodo)} (% contra o trimestre anterior, com ajuste). Meses já divulgados: IBC-Br ${obs.ibc ?? 0}, PIM ${obs.pim ?? 0}, PMC ${obs.pmc ?? 0}, PMS ${obs.pms ?? 0} de 3.`,
        }),
      );
      const AV = (NC.pib_avaliacao || {}).todos || {},
        AS = (NC.pib_avaliacao || {}).sem_2020 || {};
      tabela(
        s,
        ["Modelo", "Previsão", "Raiz do erro quadrático", "Sem 2020", "Trimestres avaliados"],
        Object.keys(nomeP).map((k) => [
          nomeP[k],
          ncP.previsoes[k] == null ? "–" : erPct(ncP.previsoes[k], 1),
          AV[k] ? erN(AV[k].rmse, 2) + " p.p." : "–",
          AS[k] ? erN(AS[k].rmse, 2) + " p.p." : "–",
          AV[k] ? String(AV[k].n) : "–",
        ]),
      );
      const vs = Object.values(ncP.previsoes).filter((v) => v != null);
      if (vs.length)
        leitura(
          s,
          `Os modelos apontam de ${erPct(d3.min(vs), 1)} a ${erPct(d3.max(vs), 1)} para o PIB do ${tri(ncP.periodo)}. ${Math.min(obs.ibc ?? 0, 3) < 3 ? "Como nem todos os meses do trimestre saíram, a incerteza é maior que a dos erros mostrados na tabela, que usam o trimestre completo." : "Os três meses do trimestre já saíram."}`,
        );
    }
    if (NC.pib_historico) {
      const g = el("div", {class: "grafico"});
      s.appendChild(el("p", {class: "sub", text: "PIB realizado e previsto fora da amostra (% t/t−1)"}));
      const ser = [
        {nome: "Realizado", cor: COR[0], largura: 2.5, pts: erSer(NC.pib_historico, "realizado")},
        {nome: "Ponte IBC-Br", cor: COR[1], pts: erSer(NC.pib_historico, "ponte_ibc")},
        {nome: "Fator comum", cor: COR[2], pts: erSer(NC.pib_historico, "fator")},
        {nome: "AR(1)", cor: CINZA, tracejada: true, pts: erSer(NC.pib_historico, "ar1")},
      ];
      legenda(
        s,
        ser.map((o) => [o.nome, o]),
      );
      s.appendChild(g);
      pmLinhas(g, ser, {aria: "PIB realizado e previsto", H: 260, fTip: (v) => f1(v) + "%", zero: true});
    }
    erNota(s, "nowcast_pib");
    erNota(s, "pseudo_tempo_real");
    erNota(s, "dfm");
    if ((NC.guardados || {}).linhas && NC.guardados.linhas.length) {
      s.appendChild(el("p", {class: "sub", text: "Histórico das previsões calculadas pelo site (só as que mudaram; mais recentes)"}));
      tabela(
        s,
        ["Calculado em", "Alvo", "Período", "Modelo", "Previsão (%)"],
        NC.guardados.linhas
          .slice(-15)
          .reverse()
          .map((r) => [fd(r[0]), r[1] === "ipca" ? "IPCA" : "PIB", mesAno(r[2]), nomeI[r[3]] || nomeP[r[3]] || r[3], erN(r[4], 2)]),
      );
    }
    explica(
      s,
      "a raiz do erro quadrático mede o erro típico, pesando mais os erros grandes; o erro médio absoluto, o erro médio em pontos percentuais. Compare os modelos sempre na mesma amostra. Um modelo melhor que o AR(1) e que a média sazonal agrega informação.",
      "o mercado reage à diferença entre o dado divulgado e o esperado; saber o tamanho típico do erro ajuda a não exagerar uma surpresa pequena.",
    );
  }

  // ---------------------------------------------------------- 6. entenda, fontes e limitações
  if ((CF.entenda || []).length) {
    const s = secao("Entenda: inflação, atividade e trabalho", "Conceitos para ler os dados desta aba. Clique em cada tema.");
    CF.entenda.forEach((t) =>
      s.appendChild(
        el(
          "details",
          {class: "explica"},
          el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
          el("p", {text: t.texto}),
          t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
        ),
      ),
    );
  }
  {
    const s = secao("Fontes, limitações e referências", "Situação de cada fonte, o que ainda falta e as referências de método.");
    const rc = recolhe("Ver fontes, limitações e referências");
    s.appendChild(rc);
    if ((CF.fontes || []).length)
      tabela(
        rc,
        ["Fonte", "O que traz", "Situação", "Endereço"],
        CF.fontes.map((f) => [
          f.nome,
          f.conteudo + (f.motivo ? `. ${f.motivo}` : ""),
          f.status,
          el("a", {href: f.url, target: "_blank", rel: "noopener", text: f.url.replace(/^https?:\/\//, "").slice(0, 48)}),
        ]),
      );
    if ((CF.limitacoes || []).length) {
      rc.appendChild(el("p", {}, el("b", {text: "Limitações"})));
      rc.appendChild(el("ul", {}, ...CF.limitacoes.map((t) => el("li", {text: t}))));
    }
    if ((CF.referencias || []).length) {
      rc.appendChild(el("p", {}, el("b", {text: "Referências"})));
      rc.appendChild(el("ul", {}, ...CF.referencias.map((t) => el("li", {text: t}))));
    }
  }
  icones();
}
