// ============================================================ índices globais (indicesglobais.html, pedido de 23/12/2026)
// O que cada índice é, no que diferem e o que foi melhor e pior, em R$ e US$. A tabela vem pronta de scripts/contas/indices_globais.py
// (ETFs que seguem os índices); o histórico do gráfico é o mesmo da aba Gráficos (mercados/<id>.json).
const IG = D.ig || {};
const IG_PRAZOS = [
  ["m", "1 mês", "Em 1 mês"],
  ["a", "No ano", "No ano"],
  ["a1", "12 meses", "Em 12 meses"],
  ["a3", "3 anos", "Em 3 anos"],
  ["a5", "5 anos", "Em 5 anos"],
  ["a10", "10 anos", "Em 10 anos"],
];
// o que cada índice é; números e datas como publicados por quem o calcula ou pelo fundo que o segue
const IG_GUIA = [
  [
    "Ações",
    [
      [
        "MSCI ACWI",
        "MSCI · aqui, pelo ETF ACWI",
        "Ações grandes e médias de 23 países desenvolvidos e 24 emergentes: 2.414 empresas, cerca de 85% das ações do mundo que um estrangeiro consegue comprar. Os EUA eram 64,7% do índice em 30/11/2026. É a referência mais usada de “bolsa mundial”.",
        "https://www.msci.com/documents/10199/255599/msci-acwi-net.pdf",
      ],
      [
        "MSCI World",
        "MSCI · aqui, pelo ETF URTH",
        "Só os 23 países desenvolvidos: 1.249 empresas, com 72,9% nos EUA em 30/11/2026. Apesar do nome, não tem China, Índia, Brasil nem Taiwan.",
        "https://www.msci.com/documents/10199/255599/msci-world-index.pdf",
      ],
      [
        "FTSE All-World",
        "FTSE Russell · aqui, pelo ETF VWRA",
        "Ações grandes e médias de desenvolvidos e emergentes: cerca de 4.200 empresas em mais de 45 países. É o equivalente da FTSE ao ACWI.",
        "https://www.lseg.com/en/ftse-russell/indices/ftseall-world",
      ],
      [
        "FTSE Global All Cap",
        "FTSE Russell · aqui, pelo ETF VT",
        "O All-World mais as empresas pequenas: cerca de 10.200 ações em 30/09/2026, com 62,4% nos EUA. É o índice que o VT segue.",
        "https://fund-docs.vanguard.com/F3141.pdf",
      ],
      [
        "MSCI Emergentes",
        "MSCI · aqui, pelo ETF EEM",
        "Ações grandes e médias dos países emergentes da classificação da MSCI, entre eles China, Índia, Taiwan, Coreia do Sul e Brasil. É a fatia que separa o ACWI do World.",
        null,
      ],
    ],
  ],
  [
    "Renda fixa",
    [
      [
        "US Aggregate",
        "Bloomberg · aqui, pelo ETF AGG",
        "A renda fixa de boa qualidade dos EUA, em dólar e com taxa prefixada: títulos do Tesouro, de agências e governos, de empresas e papéis lastreados em hipotecas e outros créditos.",
        "https://www.bloomberg.com/professional/products/indices/quote/LBUSTRUU:IND",
      ],
      [
        "Global Aggregate",
        "Bloomberg · aqui, pelos ETFs BNDW (com hedge) e AGGG (sem hedge)",
        "O mesmo tipo de título no mundo todo, com grau de investimento, em mais de 20 moedas. A carteira do BNDW, que usa a versão ajustada pelo que está em circulação, tinha 50,3% nos EUA em 30/09/2026.",
        "https://fund-docs.vanguard.com/F3061.pdf",
      ],
      [
        "Global Aggregate fora dos EUA",
        "Bloomberg · aqui, pelo ETF BNDX",
        "O Global Aggregate sem os EUA (Europa e Japão são boa parte), com proteção cambial para o dólar.",
        "https://fund-docs.vanguard.com/F3711.pdf",
      ],
      [
        "Outros recortes",
        "Aqui, pelos ETFs TLT, TIP, EMB e HYG",
        "Treasuries com mais de 20 anos (muito sensíveis a juros), Treasuries corrigidos pela inflação, dívida de governos emergentes em dólar e títulos de empresas dos EUA com nota de crédito baixa.",
        null,
      ],
    ],
  ],
];
const IG_DIFERENCAS = [
  [
    "ACWI ou World?",
    "A diferença são os emergentes. O World só tem países ricos; o ACWI junta os emergentes, que pesam perto de um décimo. Quem já tem um fundo de World e compra emergentes à parte chega perto do ACWI.",
  ],
  [
    "ACWI ou FTSE All-World?",
    "Cobrem quase a mesma coisa. A diferença mais visível é a Coreia do Sul: a FTSE a classifica como desenvolvida e a MSCI, como emergente. O All-World também tem mais nomes, porque as duas empresas cortam o que é “médio” em pontos diferentes.",
  ],
  ["VT é o All-World?", "Não. O VT segue o FTSE Global All Cap, que inclui empresas pequenas. O ETF do All-World é outro (VWRA ou VWRD)."],
  [
    "US Aggregate ou Global Aggregate?",
    "O US é só dólar e segue os juros americanos. O Global mistura juros de vários países, e a versão sem hedge soma a variação das outras moedas contra o dólar, que costuma pesar mais no resultado do que os próprios juros.",
  ],
  [
    "Com ou sem hedge?",
    "Hedge é a proteção contra o câmbio. Com hedge para o dólar (BNDW, BNDX), o resultado em dólar depende dos juros (o que os títulos pagam e como o preço reage quando as taxas mudam), sem o efeito das outras moedas; sem hedge (AGGG), sobe e desce também com elas. Nos dois casos, quem converte para real continua exposto ao dólar.",
  ],
  [
    "E em reais?",
    "A coluna em R$ é o resultado em dólar mais a variação do dólar, sem proteção. As linhas “protegido em R$” estimam o que daria travar o dólar, em duas contas. “CDI − juro dos EUA” é a diferença de juros no papel. “Custo da B3” usa o que o mercado de fato cobrava (juro prefixado menos cupom cambial de 30 dias) e costuma render menos; é a mais próxima de um fundo. Nenhuma inclui corretagem nem impostos.",
  ],
];

// O que mais de uma seção desta aba usa.
function igComum() {
  const L = IG.linhas || [];
  if (!L.length) {
    vazio(areaGrafico(secao("O que está indo melhor e pior")), "Os dados dos índices não foram gerados nesta atualização.");
    return null;
  }
  const E = ESTADO.ig || (ESTADO.ig = {m: "brl", p: "a", g: "1A", sel: new Set(["acwi", "world", "emergentes", "rfeua", "rfglobalhedge"])});
  const chips = (rot, op, atual, acao) =>
    el(
      "div",
      {class: "qh-per", role: "group", "aria-label": rot},
      op.map(([k, r]) => {
        const b = el("button", {type: "button", text: r, "data-v": k, "aria-pressed": String(k === atual)});
        b.onclick = () => acao(k);
        return b;
      }),
    );
  const moeda = () =>
    chips(
      "Moeda",
      [
        ["brl", "Em R$"],
        ["usd", "Em US$"],
      ],
      E.m,
      (k) => {
        E.m = k;
        render();
      },
    );
  const emMoeda = E.m === "brl" ? "em reais" : "em dólares";
  const linhasM = L.filter((x) => x[E.m]);
  const nome = (x) => (x.prot ? el("span", {text: x.n}) : el("a", {href: GR_LINK(x.id), text: x.n, title: `${x.desc}. Abrir o gráfico`}));

  // tabelas: por prazo e ano a ano
  const tabelaRet = (s, colunas, valor, escala) => {
    const tb = el("tbody");
    ["Ações", "Renda fixa"].forEach((c) => {
      tb.appendChild(el("tr", {class: "vg-grupo"}, el("th", {colspan: colunas.length + 1, scope: "colgroup", text: c})));
      linhasM
        .filter((x) => x.classe === c)
        .forEach((x) =>
          tb.appendChild(
            el(
              "tr",
              {},
              el("td", {class: "vg-nome"}, nome(x), el("small", {class: "vg-data", text: " " + x.etf})),
              colunas.map(([k]) => {
                const v = valor(x, k);
                return el("td", {class: "num vg-var", style: v == null ? "" : `--vg:${vgCor(v / escala(k))}`, text: grPct(v)});
              }),
            ),
          ),
        );
    });
    s.appendChild(
      el(
        "div",
        {class: "tabela-wrap"},
        el(
          "table",
          {class: "vg-tab ig-tab", "data-compacta": "0", "data-ordem": "0"},
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              el("th", {scope: "col", text: "Índice"}),
              colunas.map(([, t]) => el("th", {scope: "col", class: "num", text: t})),
            ),
          ),
          tb,
        ),
      ),
    );
  };

  const anos = Array.from(new Set(linhasM.flatMap((x) => Object.keys(x[E.m].anos))))
      .sort()
      .reverse(),
    atual = anos[0];
  return {L, E, chips, moeda, emMoeda, linhasM, nome, tabelaRet, anos, atual};
}

function visaoIndicesGlobais() {
  const comum = igComum();
  if (!comum) return;
  igRanking(comum);
  igTabela(comum);
  igAnos(comum);
  igComparar(comum);
  igGuia(comum);
  igDiferencas(comum);
}

// O que está indo melhor e pior.
function igRanking({L, E, chips, moeda, emMoeda, linhasM, nome}) {
  // ranking do prazo escolhido
  const r = secao(
    "O que está indo melhor e pior",
    "Retorno de cada índice no prazo escolhido, do maior para o menor, com dividendos e juros reinvestidos.",
  );
  r.appendChild(
    el(
      "div",
      {class: "controles"},
      moeda(),
      chips(
        "Prazo",
        IG_PRAZOS.map(([k, t]) => [k, t]),
        E.p,
        (k) => {
          E.p = k;
          render();
        },
      ),
    ),
  );
  const ord = linhasM.filter((x) => x[E.m][E.p] != null).sort((a, b) => b[E.m][E.p] - a[E.m][E.p]),
    sem = linhasM.filter((x) => x[E.m][E.p] == null);
  if (ord.length) {
    const max = d3.max(ord, (x) => Math.abs(x[E.m][E.p])) || 1;
    r.appendChild(
      el(
        "div",
        {class: "gr-co ig-rank", role: "list"},
        ord.map((x) => {
          const v = x[E.m][E.p];
          return el(
            "div",
            {role: "listitem"},
            el("span", {}, nome(x), el("small", {class: "vg-data", text: " " + x.classe})),
            el("i", {"aria-hidden": "true"}, el("i", {class: v < 0 ? "neg" : "", style: `width:${(Math.abs(v) / max) * 50}%`})),
            el("b", {text: grPct(v)}),
          );
        }),
      ),
    );
    const rot = IG_PRAZOS.find(([k]) => k === E.p)[2],
      melhor = (c) => {
        const G = ord.filter((x) => x.classe === c && x.prot !== "sofr");
        return G.length > 1
          ? ` Entre ${c === "Ações" ? "as ações" : "as de renda fixa"}: ${G[0].n} (${grPct(G[0][E.m][E.p])}) na frente e ${G[G.length - 1].n} (${grPct(G[G.length - 1][E.m][E.p])}) atrás${ord.some((x) => x.classe === c && x.prot === "sofr") ? ", sem contar as linhas CDI − juro dos EUA, que são uma conta teórica" : ""}.`
          : "";
      };
    const ac = L.find((x) => x.id === "acwi"),
      dolar = ac && ac.usd[E.p] != null && ac.brl[E.p] != null ? ((1 + ac.brl[E.p] / 100) / (1 + ac.usd[E.p] / 100) - 1) * 100 : null;
    r.appendChild(
      el("p", {
        class: "mm-frase",
        text:
          `${rot}, ${emMoeda}.${melhor("Ações")}${melhor("Renda fixa")}` +
          (dolar == null
            ? ""
            : ` No mesmo prazo, o dólar (PTAX) ${dolar >= 0 ? "subiu" : "caiu"} ${fBR(Math.abs(dolar), 1)}% contra o real.`),
      }),
    );
  } else r.appendChild(el("p", {class: "nota", text: "Nenhum índice tem histórico para este prazo."}));
  const datas = d3.extent(linhasM, (x) => x.data);
  r.appendChild(
    el("p", {
      class: "nota",
      text:
        `Fechamentos até ${fd(datas[1])}${datas[0] !== datas[1] ? ` (o mais atrasado, ${fd(datas[0])})` : ""}.` +
        (sem.length ? ` Sem histórico para este prazo: ${sem.map((x) => x.n).join(", ")}.` : ""),
    }),
  );
  explica(
    r,
    "cada barra é o retorno acumulado no prazo; à direita é alta, à esquerda é queda. Os números são do ETF que segue o índice, já com a taxa do fundo, então ficam um pouco abaixo do índice puro. VWRA e AGGG negociam em Londres, que fecha antes de Nova York: em prazos curtos, parte da diferença para os outros vem do horário do fechamento, e não do índice.",
    "mostra qual mercado puxou o resultado e quanto disso veio do câmbio: compare a mesma lista em R$ e em US$. Retorno passado não indica o que vem pela frente.",
  );
}

// Retorno por prazo.
function igTabela({E, moeda, emMoeda, tabelaRet}) {
  const t = secao("Retornos por prazo", `Retorno acumulado, ${emMoeda}. Traço: o ETF ainda não existia no começo do prazo.`);
  t.appendChild(el("div", {class: "controles"}, moeda()));
  tabelaRet(
    t,
    IG_PRAZOS,
    (x, k) => x[E.m][k],
    (k) => ({m: 2, a: 5, a1: 6, a3: 15, a5: 20, a10: 40})[k],
  );
}

// Retorno ano a ano.
function igAnos({E, moeda, emMoeda, tabelaRet, anos, atual}) {
  const a = secao("Ano a ano", `Retorno de cada ano, ${emMoeda}. ${atual} vai até o último fechamento.`);
  a.appendChild(el("div", {class: "controles"}, moeda()));
  tabelaRet(
    a,
    anos.map((x) => [x, x]),
    (x, k) => x[E.m].anos[k] ?? null,
    () => 10,
  );
  explica(
    a,
    "leia cada coluna de cima para baixo para ver quem ganhou e quem perdeu naquele ano. Azul é alta e laranja é queda, mais forte quando o movimento foi grande.",
    "a liderança troca de um ano para o outro. É o argumento mais simples para não escolher um índice só pelo último resultado.",
  );
}

// Comparar índices num gráfico só.
function igComparar({E, chips, moeda, emMoeda, linhasM}) {
  // gráfico de comparação
  const c = secao("Comparar no tempo", `Quanto rendeu cada um desde o começo do período, ${emMoeda}. Escolha os índices.`);
  const comGraf = linhasM;
  const esc = el(
    "div",
    {class: "picks"},
    comGraf.map((x) => {
      const b = el("button", {type: "button", class: "alternar", text: x.n, "aria-pressed": String(E.sel.has(x.id))});
      b.onclick = () => {
        E.sel.has(x.id) ? E.sel.delete(x.id) : E.sel.add(x.id);
        b.setAttribute("aria-pressed", String(E.sel.has(x.id)));
        desenhar();
      };
      return b;
    }),
  );
  const per = el("div");
  c.appendChild(el("div", {class: "controles"}, moeda(), per));
  c.appendChild(esc);
  const g = areaGrafico(c),
    leg = el("div"),
    nota = el("p", {class: "nota"});
  c.append(leg, nota);
  let vez = 0;
  function desenhar() {
    const n = ++vez,
      ids = comGraf.filter((x) => E.sel.has(x.id));
    per.replaceChildren(
      chips(
        "Período do gráfico",
        ["1A", "3A", "5A", "10A", "Máx."].map((p) => [p, p]),
        E.g,
        (p) => {
          E.g = p;
          desenhar();
        },
      ),
    );
    leg.replaceChildren();
    nota.textContent = "";
    if (!ids.length) {
      vazio(g, "Escolha ao menos um índice acima.");
      return;
    }
    if (!g.querySelector("svg")) g.replaceChildren(el("p", {class: "nota", text: "Carregando o histórico…"}));
    Promise.all(ids.map((x) => grBuscar(x.id))).then((hs) => {
      if (n !== vez || !g.isConnected) return;
      const sds = hs.map((h) => h && qdSerieDatada({...h, v: h[E.m] || (E.m === "usd" ? h.v : null)}));
      const vivos = ids.map((x, i) => ({x, sd: sds[i] && sds[i].filter((q) => q.v != null)})).filter((q) => q.sd && q.sd.length > 1);
      if (!vivos.length) {
        vazio(g, "Não foi possível carregar o histórico. Confira a conexão e escolha de novo.");
        return;
      }
      // todos partem de zero na mesma data: o começo do período ou, se algum for mais novo, a data em que ele começa
      const ini = d3.max(vivos, (q) => (qdJanela(q.sd, E.g) || q.sd)[0].d),
        fim = d3.max(vivos, (q) => q.sd[q.sd.length - 1].d);
      const series = vivos.map((q, i) => ({nome: q.x.n, ...estilo(i), largura: 1.8, pts: grDesde(q.sd, ini)})).filter((s) => s.pts.length);
      const anosG = (fim - ini) / (365.25 * 864e5);
      linhas(g, {
        series,
        zero: true,
        variacao: false,
        H: CELULAR() ? 300 : 400,
        fy: (v) => grPct(v, 0),
        fTip: (v) => grPct(v),
        nx: (W) => (W < 600 ? 4 : 9),
        fx: anosG > 3 ? d3.utcFormat("%Y") : (d) => MESC[d.getUTCMonth()] + "/" + String(d.getUTCFullYear()).slice(2),
        aria: `Retorno de ${series.map((s) => s.nome).join(", ")} desde ${fData(ini)}`,
      });
      if (series.length > 1)
        legenda(
          leg,
          series.map((s) => [s.nome, s]),
        );
      nota.textContent =
        `Desde ${fData(ini)}: ` +
        series
          .map((s) => [s.nome, s.pts[s.pts.length - 1].y])
          .sort((p, q) => q[1] - p[1])
          .map(([s, v]) => `${s} ${grPct(v)}`)
          .join("; ") +
        "." +
        (ids.length > vivos.length
          ? ` Sem histórico nesta moeda ou ainda não coletado: ${ids
              .filter((x) => !vivos.some((q) => q.x === x))
              .map((x) => x.n)
              .join(", ")}.`
          : "");
    });
  }
  desenhar();
}

// O que é cada índice.
function igGuia({}) {
  // o que é cada índice e no que diferem
  const q = secao(
    "O que é cada índice",
    "Um índice é uma lista de ativos com uma regra de pesos. Ninguém compra o índice: compra um fundo que o segue.",
  );
  IG_GUIA.forEach(([classe, itens]) =>
    q.appendChild(
      el(
        "div",
        {},
        el("h3", {text: classe}),
        el(
          "div",
          {class: "ig-guia"},
          itens.map(([n, quem, txt, url]) =>
            el(
              "div",
              {},
              el("h4", {text: n}),
              el("small", {class: "nota", text: quem}),
              el("p", {text: txt}),
              url ? el("p", {class: "nota"}, "Fonte: ", linkExt(url, new URL(url).hostname.replace("www.", ""))) : null,
            ),
          ),
        ),
      ),
    ),
  );
}

// Diferenças entre índices parecidos.
function igDiferencas({}) {
  const dif = secao("Principais diferenças entre os índices");
  dif.appendChild(
    el(
      "div",
      {class: "ig-guia"},
      IG_DIFERENCAS.map(([p, txt]) => el("div", {}, el("h4", {text: p}), el("p", {text: txt}))),
    ),
  );
  explica(
    dif,
    "os pesos e o número de empresas mudam a cada revisão dos índices; os daqui têm a data ao lado. Os índices são marcas licenciadas, por isso o site acompanha ETFs, que têm taxa, impostos sobre dividendos e um pequeno erro de acompanhamento.",
    "o nome do índice de referência diz o que a carteira pode ter. Trocar World por ACWI, ou com hedge por sem hedge, muda o risco mais do que parece.",
  );
}
