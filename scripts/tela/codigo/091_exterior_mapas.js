// ---------------- página Exterior: mapas de calor, meta de inflação e juro real, dívida

// Países, metas e o último mês comum que os mapas usam.
function mapasComum(d, JB) {
  const W = MC.mundo || {},
    IN = W.inflacao || {},
    ME = W.metas || {},
    EM = ESTADO.macro,
    ano = +d.slice(0, 4);
  if (!Object.keys(IN).length) return null;
  const paises = [...MUNDO_AV, ...MUNDO_EM].filter((p) => IN[p]);
  const mapas = Object.fromEntries(paises.map((p) => [p, mapaDe(IN[p])]));
  const ultimos = paises.map((p) => ultAte(mapas[p], d)).filter(Boolean);
  if (!ultimos.length) return null;
  const ultMes = mesComum(ultimos.map((u) => u[0]));
  const meta = (p) => (ME[p] && ME[p].centro != null ? ME[p] : null);
  const tol = (mt) => (mt.teto != null ? mt.teto - mt.centro : 0.5);
  return {d, JB, W, IN, EM, ano, paises, mapas, ultMes, meta, tol};
}

// Mapa da inflação no mundo.
function mapaInflacao({d, W, EM, paises, mapas, ultMes, meta, tol}) {
  // 1. mapa de calor da inflação

  const s = secao(
    "Mapa da inflação no mundo",
    `Inflação ao consumidor em 12 meses (%), por país. Fonte: BIS (Banco de Compensações Internacionais), que reúne os dados oficiais de cada país; o mês que o BIS ainda não traz vem do BLS (EUA), do Banco Central (Brasil), do Eurostat (Zona do Euro) ou da OCDE (demais países e Austrália). Cor: distância até a meta do banco central (lista revisada em ${fd(W.metas_data || d)}).`,
  );
  explica(
    s,
    "cada linha é um país e cada coluna um trimestre (ou mês). Vermelho = inflação acima da meta; verde = abaixo; quase branco = perto da meta. A linha separa os países avançados (em cima) dos emergentes (embaixo). A Turquia fica sem cor porque não tem meta comparável. Cada país publica num ritmo: na última coluna, quem não tem o mês do título mostra o último que publicou, em cinza e com o mês escrito. Os EUA não têm a inflação de 12 meses de outubro de 2026 porque o índice de outubro de 2025 não foi divulgado.",
    "mostra se a desinflação é global ou se algum país está descolando. Quando quase todos ficam brancos ou verdes, os bancos centrais têm espaço para cortar juros juntos, o que costuma enfraquecer o dólar e ajudar emergentes.",
  );
  const atual = paises
    .map((p) => {
      const u = ultAte(mapas[p], d),
        mt = meta(p);
      return u && mt ? {p, v: u[1], mes: u[0], gap: u[1] - mt.centro, acima: u[1] > mt.centro + tol(mt)} : null;
    })
    .filter(Boolean);
  const emMes = (x) => (x.mes !== ultMes ? ` em ${mesAno(x.mes)}` : "");
  const foraDoMes = paises
    .map((p) => ({p, u: ultAte(mapas[p], d)}))
    .filter((x) => x.u && x.u[0] !== ultMes)
    .map((x) => `${NOME_PAIS[x.p]} (${mesAno(x.u[0])})`);
  const acima = atual.filter((x) => x.acima),
    br = atual.find((x) => x.p === "BR"),
    us = atual.find((x) => x.p === "US");
  leitura(
    s,
    `No dado mais recente de cada país (a maioria, ${mesAno(ultMes)}), ${acima.length} de ${atual.length} países com meta estão com a inflação acima do intervalo (ou mais de 0,5 p.p. acima do centro)` +
      (acima.length
        ? `: ${acima
            .sort((a, b) => b.gap - a.gap)
            .slice(0, 5)
            .map((x) => `${NOME_PAIS[x.p]} (${f1(x.v)}%${emMes(x)})`)
            .join(", ")}${acima.length > 5 ? " e outros" : ""}`
        : "") +
      "." +
      (us ? ` EUA em ${f1(us.v)}%${emMes(us)}.` : "") +
      (br
        ? ` Brasil em ${f1(br.v)}%${emMes(br)}, ${br.acima ? "acima do teto" : br.gap > 0 ? "dentro do intervalo, acima do centro" : "abaixo do centro"} da meta.`
        : "") +
      (foraDoMes.length ? ` Em outro mês: ${foraDoMes.join(", ")}.` : ""),
  );
  blocoMapa(s, EM.mapaInfl || (EM.mapaInfl = {}), "tri", (box, modo) => {
    const cols = colunasMapa(ultMes, modo);
    mapaCalor(
      box,
      paises.map((p) => {
        const mt = meta(p),
          v = {},
          c = {};
        cols.forEach((col) => {
          const x = valorCol(mapas[p], col, modo);
          v[col] = x;
          c[col] = x == null || !mt ? null : x - mt.centro;
        });
        const outro = ultimoNaColuna(v, c, mapas[p], ultMes, d);
        return {rot: NOME_PAIS[p], sub: mt ? `meta ${f1(mt.centro)}%` : "sem meta", v, cor: c, outro};
      }),
      cols,
      {
        grupos: [
          {rot: "Avançados", n: paises.filter((p) => MUNDO_AV.includes(p)).length},
          {rot: "Emergentes", n: paises.filter((p) => MUNDO_EM.includes(p)).length},
        ],
        fmt: f1,
        fCab: modo === "tri" ? fTri : mesAno,
        fTit: mesAno,
        fimVisivel: true,
        legenda:
          "Vermelho: acima da meta; verde: abaixo. A cor vai mais forte quanto maior a distância. Última coluna: mês mais recente da maioria; célula cinza = último dado do país, de outro mês.",
      },
    );
  });
}

// Mapa da atividade no mundo.
function mapaAtividade({d, W, EM}) {
  // 2. mapa de calor da atividade (OCDE)
  const AT = W.atividade || {};
  if (!(AT.cli || AT.confianca)) return;
  const s = secao(
    "Mapa da atividade no mundo",
    "Indicadores da OCDE, ajustados para que 100 seja a média de longo prazo. Indicador antecedente (CLI): antecipa a virada do ciclo em 6 a 9 meses. Confiança empresarial: pesquisa com empresas da indústria. Substituem o PMI, que é dado pago.",
  );
  explica(
    s,
    "acima de 100, a economia está acima da tendência; abaixo, abaixo dela. Verde = acima de 100; vermelho = abaixo. Mais importante que o nível é a direção: na tabela de fases, CLI acima de 100 e subindo = expansão; acima de 100 e caindo = desaceleração; abaixo de 100 e caindo = contração; abaixo de 100 e subindo = recuperação.",
    "é o termômetro da atividade global que o PMI mostra nos relatórios de bancos. Muitos países passando para desaceleração ao mesmo tempo antecipa queda de commodities e de lucros, e juros menores lá fora.",
  );
  const opcoes = [
    ["cli", "Indicador antecedente (CLI)"],
    ["confianca", "Confiança empresarial"],
  ].filter(([k]) => AT[k]);
  const est = EM.mapaAtiv || (EM.mapaAtiv = {});
  if (!est.ind || !AT[est.ind]) est.ind = opcoes[0][0];
  const fase = (p) => {
    const mp = mapaDe((AT.cli || {})[p]),
      u = ultAte(mp, d);
    if (!u) return null;
    const a = mp.get(mesMais(u[0], -3));
    if (a == null) return null;
    return {
      p,
      v: u[1],
      dv: u[1] - a,
      mes: u[0],
      fase: u[1] >= 100 ? (u[1] >= a ? "Expansão" : "Desaceleração") : u[1] < a ? "Contração" : "Recuperação",
    };
  };
  const fases = [...MUNDO_AV, ...MUNDO_EM, "G20"].map(fase).filter(Boolean);
  if (fases.length) {
    const cont = d3.rollup(
        fases.filter((f) => f.p !== "G20"),
        (v) => v.length,
        (f) => f.fase,
      ),
      g20 = fases.find((f) => f.p === "G20");
    leitura(
      s,
      `Pelo indicador antecedente da OCDE (${mesAno(d3.max(fases, (f) => f.mes))}): ${["Expansão", "Desaceleração", "Contração", "Recuperação"].map((k) => `${cont.get(k) || 0} em ${k.toLowerCase()}`).join(", ")}.` +
        (g20 ? ` O G20 está em ${f1(g20.v)} (${g20.fase.toLowerCase()}).` : "") +
        (() => {
          const b = fases.find((f) => f.p === "BR");
          return b ? ` Brasil: ${b.fase.toLowerCase()} (${f1(b.v)}).` : "";
        })(),
    );
  }
  const caixa = el("div");
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      grupoOpcoes(opcoes, est.ind, (v) => {
        est.ind = v;
        caixa.replaceChildren();
        des();
      }),
    ),
  );
  s.appendChild(caixa);
  const des = () => {
    const X = AT[est.ind],
      ps = [...MUNDO_AV, ...MUNDO_EM, "G20"].filter((p) => X[p]),
      mp = Object.fromEntries(ps.map((p) => [p, mapaDe(X[p])]));
    const meses = ps
      .map((p) => ultAte(mp[p], d))
      .filter(Boolean)
      .map((u) => u[0]);
    if (!meses.length) return;
    const ult = mesComum(meses),
      cols = colunasMapa(ult, "mes");
    mapaCalor(
      caixa,
      ps.map((p) => {
        const v = {},
          c = {};
        cols.forEach((col) => {
          const x = mp[p].get(col);
          v[col] = x ?? null;
          c[col] = x == null ? null : x - 100;
        });
        return {rot: NOME_PAIS[p] || p, v, cor: c, outro: ultimoNaColuna(v, c, mp[p], ult, d)};
      }),
      cols,
      {
        fmt: f1,
        fCab: mesAno,
        fTit: mesAno,
        altaBoa: true,
        fimVisivel: true,
        legenda:
          "Verde: acima de 100 (acima da tendência ou da média); vermelho: abaixo. Países sem a pesquisa ficam de fora; meses ainda não publicados ficam vazios. Na última coluna, célula cinza = último dado do país, de outro mês.",
      },
    );
  };
  des();
  if (fases.length) {
    s.appendChild(el("h3", {class: "resumo-tit", text: "Fase do ciclo pelo indicador antecedente"}));
    tabela(
      s,
      ["País", "CLI", "Variação em 3 meses", "Fase"],
      fases.map((f) => [
        NOME_PAIS[f.p] || f.p,
        f1(f.v),
        L.format("+.1f")(f.dv),
        (() => {
          const sp = el("span", {
            class:
              "pill " +
              (f.fase === "Expansão" ? "verde" : f.fase === "Contração" ? "vermelho" : f.fase === "Recuperação" ? "azul" : "amarelo"),
            text: f.fase,
          });
          return sp;
        })(),
      ]),
    );
  }
}

// Meta de inflação e juro real no mundo.
function metaJuroRealMundo({d, JB, IN, EM, paises, mapas, meta}) {
  // 3. inflação contra a meta e juro real
  {
    const s = secao(
      "Meta de inflação e juro real no mundo",
      'Inflação em 12 meses (mesma do mapa) menos a meta de cada banco central, e juro real = (1 + juro básico do banco central, BIS) ÷ (1 + inflação dos últimos 12 meses) − 1 (juro real "ex-post"; para o Brasil, a página Brasil mostra também o juro real com a inflação esperada).',
    );
    explica(
      s,
      "nas barras, à direita do zero a inflação está acima da meta; à esquerda, abaixo. Vermelho = fora do intervalo de tolerância (ou mais de 0,5 p.p. acima do centro, para quem não tem intervalo); laranja = abaixo do piso; verde = dentro. No gráfico de linhas, juro real alto quer dizer política monetária apertada.",
      "mostra qual banco central ainda tem trabalho a fazer e qual tem folga para cortar. O Brasil costuma ficar no topo do juro real: é o que atrai capital, mas também o custo de rolar a dívida pública.",
    );
    const itens = paises
      .filter((p) => meta(p))
      .map((p) => {
        const u = ultAte(mapas[p], d),
          mt = meta(p);
        if (!u) return null;
        const gap = u[1] - mt.centro;
        const piso = mt.piso ?? mt.centro - 0.5,
          teto = mt.teto ?? mt.centro + 0.5;
        return {
          rot: NOME_PAIS[p],
          v: gap,
          txt: `${L.format("+.1f")(gap)} (${f1(u[1])}%)`,
          cor: u[1] > teto ? "#B43938" : u[1] < piso ? "#A94A00" : "#137E4B", // rótulo = valor da barra; entre parênteses, a inflação
          titulo: `${NOME_PAIS[p]}: inflação de ${f1(u[1])}% em ${mesAno(u[0])} contra meta de ${f1(mt.centro)}%${mt.teto != null ? ` (${f1(mt.piso)}% a ${f1(mt.teto)}%)` : ""}`,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.v - a.v);
    s.appendChild(el("h3", {class: "resumo-tit", text: "Inflação menos a meta (p.p.; entre parênteses, a inflação em 12 meses)"}));
    barrasDesvio(s, itens, {fx: (v) => (v === 0 ? "0" : L.format("+.1~f")(v)), aria: "Inflação menos a meta, por país"});
    // juro real
    const jm = (p) => {
      const x = JB[p];
      return x ? new Map(x.d.map((dd, i) => [dd.slice(0, 7) + "-01", x.v[i]])) : null;
    };
    const PJ = ["US", "XM", "GB", "JP", "CA", "AU", "CH", "KR", "CN", "IN", "BR", "MX", "CL", "CO", "PE", "ZA", "TR"].filter(
      (p) => JB[p] && IN[p],
    );
    const real = (p) => {
      const j = jm(p),
        i = mapas[p];
      return Array.from(i.keys())
        .filter((k) => j.has(k))
        .map((k) => ({data: k, v: ((1 + j.get(k) / 100) / (1 + i.get(k) / 100) - 1) * 100}));
    };
    const tabR = PJ.map((p) => {
      const r = real(p).filter((o) => o.data <= d),
        u = r[r.length - 1];
      if (!u) return null;
      const a = r.find((o) => o.data === mesMais(u.data, -12));
      return {p, u, j: jm(p).get(u.data), i: mapas[p].get(u.data), a};
    })
      .filter(Boolean)
      .sort((a, b) => b.u.v - a.u.v);
    const br = tabR.find((x) => x.p === "BR");
    if (br) {
      const pos = tabR.findIndex((x) => x.p === "BR") + 1,
        em = tabR.filter((x) => MUNDO_EM.includes(x.p) && x.p !== "BR" && x.p !== "TR");
      leitura(
        s,
        `Em ${mesAno(br.u.data)}, o juro real do Brasil (Selic descontado o IPCA de 12 meses) era de ${f1(br.u.v)}%, o ${pos === 1 ? "" : pos + "º "}maior de ${tabR.length} países` +
          (em.length ? `; a mediana dos outros emergentes (sem a Turquia) é de ${f1(d3.median(em, (x) => x.u.v))}%` : "") +
          `. ${itens.filter((x) => x.cor === "#B43938").length} países estão com a inflação acima do intervalo da meta.`,
      );
    }
    s.appendChild(el("h3", {class: "resumo-tit", text: "Juro real (juro básico descontada a inflação de 12 meses, %)"}));
    blocoSeries(
      s,
      EM.juroRealMundo || (EM.juroRealMundo = {}),
      [
        [
          "latam",
          "América Latina",
          () =>
            ["BR", "MX", "CL", "CO", "PE", "US"]
              .filter((p) => PJ.includes(p))
              .map((p, i) => ({nome: NOME_PAIS[p], ...(p === "US" ? {cor: CINZA, tracejada: true} : estilo(i)), rows: real(p)})),
        ],
        [
          "avancados",
          "Avançados",
          () =>
            ["US", "XM", "GB", "JP", "CA", "AU", "CH", "KR"]
              .filter((p) => PJ.includes(p))
              .map((p, i) => ({nome: NOME_PAIS[p], ...estilo(i), rows: real(p)})),
        ],
        [
          "emergentes",
          "Outros emergentes",
          () =>
            ["BR", "CN", "IN", "ZA", "TR"].filter((p) => PJ.includes(p)).map((p, i) => ({nome: NOME_PAIS[p], ...estilo(i), rows: real(p)})),
        ],
      ],
      d,
      {preset: "10 anos", mensal: true, fy: (v) => f1(v) + "%", fTip: (v) => f2(v) + "%", zero: true, H: 300, aria: "Juro real por país"},
    );
    tabela(
      s,
      ["País", "Mês", "Juro básico", "Inflação 12 meses", "Juro real", "Juro real há 12 meses"],
      tabR.map((x) => [NOME_PAIS[x.p], mesAno(x.u.data), f2(x.j) + "%", f1(x.i) + "%", f1(x.u.v) + "%", x.a ? f1(x.a.v) + "%" : "–"]),
    );
  }
}

// Regra de Taylor por país.
function taylorMundo({d, JB, W, EM, mapas, meta}) {
  // 3b. regra de Taylor nos bancos centrais de fora (parâmetros em config/referencias.json, taylor_mundo)

  const TM = (MC.referencias || {}).taylor_mundo || {},
    CLI = (W.atividade || {}).cli || {};
  const rMin = TM.juro_neutro_real_min ?? 0.5,
    rMax = TM.juro_neutro_real_max ?? 2,
    wI = TM.peso_inflacao ?? 0.5,
    wH = TM.peso_hiato ?? 0.5;
  const BANCOS = [
    ["US", "Fed (EUA)", ["US"]],
    ["XM", "BCE (Zona do Euro)", ["DE", "FR", "IT", "ES"]],
    ["GB", "Banco da Inglaterra", ["GB"]],
    ["JP", "Banco do Japão", ["JP"]],
  ];
  const mCli = Object.fromEntries(Object.keys(CLI).map((p) => [p, mapaDe(CLI[p])]));
  const dados = BANCOS.map(([p, nome, cs]) => {
    if (!JB[p] || !mapas[p] || !meta(p) || cs.some((c) => !mCli[c])) return null;
    const juro = JB[p].d.map((dd, i) => ({data: dd.slice(0, 7) + "-01", v: JB[p].v[i]})),
      j = new Map(juro.map((o) => [o.data, o.v])),
      pis = meta(p).centro;
    const rows = Array.from(mapas[p].keys())
      .sort()
      .map((m) => {
        const pi = mapas[p].get(m),
          cl = cs.map((c) => mCli[c].get(m));
        if (pi == null || cl.some((x) => x == null)) return null;
        const hiato = d3.mean(cl) - 100,
          base = pi + wI * (pi - pis) + wH * hiato;
        return {data: m, pi, hiato, lo: rMin + base, hi: rMax + base, juro: j.get(m)};
      })
      .filter(Boolean);
    return rows.length ? {p, nome, pis, rows, juro} : null;
  }).filter(Boolean);
  if (!dados.length) return;
  const s = secao(
    "Bancos centrais contra a regra de Taylor",
    `Juro básico de cada banco central (BIS) contra a regra de Taylor: juro neutro real + inflação em 12 meses (BIS) + ${f1(wI)} × (inflação − meta) + ${f1(wH)} × hiato do produto. O juro neutro real não é observável e muda de país para país, por isso a regra aparece como faixa, com juro neutro de ${f1(rMin)}% a ${f1(rMax)}% (${f1(rMax)}% é o da versão original de Taylor, de 1993). Hiato aproximado pelo indicador antecedente da OCDE (CLI − 100, na escala do ciclo do PIB e alguns meses à frente dele); na Zona do Euro, média simples de Alemanha, França, Itália e Espanha.`,
  );
  explica(
    s,
    'a regra de Taylor é uma conta simples de onde o juro básico "deveria" estar, dados a inflação e o ritmo da economia. Juro abaixo da faixa = banco central mais leve do que a regra pede; acima da faixa = mais duro, com espaço para cortar.',
    "mostra quais bancos centrais têm folga para cortar e quais estão atrasados. Fed abaixo da regra tende a manter juros longos e dólar firmes; juros caindo lá fora ao mesmo tempo ajudam emergentes e a renda fixa brasileira.",
  );
  const pos = (u, longo) =>
    u.juro < u.lo
      ? "abaixo da faixa" + (longo ? " (mais leve)" : "")
      : u.juro > u.hi
        ? "acima da faixa" + (longo ? " (mais duro)" : "")
        : "dentro da faixa";
  const ult = dados.map((x) => ({...x, u: x.rows.filter((r) => r.data <= d && r.juro != null).pop()})).filter((x) => x.u);
  if (ult.length)
    leitura(
      s,
      ult
        .map(
          (x) =>
            `${x.nome}: juro de ${f2(x.u.juro)}% contra ${f1(x.u.lo)}% a ${f1(x.u.hi)}% pela regra em ${mesAno(x.u.data)}, ${pos(x.u, true)}`,
        )
        .join("; ") + ".",
    );
  const ET = EM.taylorMundo || (EM.taylorMundo = {});
  blocoSeries(
    s,
    ET,
    dados.map((x) => [x.p, x.nome, () => [{nome: "Juro básico", cor: COR[0], rows: x.juro}]]),
    d,
    {
      preset: "10 anos",
      mensal: true,
      fy: (v) => f1(v) + "%",
      fTip: (v) => f2(v) + "%",
      zero: true,
      H: 300,
      aria: "Juro básico contra a regra de Taylor",
      banda: () => (dados.find((z) => z.p === ET.op) || dados[0]).rows.map((r) => ({data: r.data, lo: r.lo, hi: r.hi})),
      rotBanda: `Regra de Taylor (juro neutro de ${f1(rMin)}% a ${f1(rMax)}%)`,
    },
  );
  tabela(
    s,
    ["Banco central", "Mês", "Juro básico", "Inflação 12 meses", "Meta", "Hiato (p.p.)", "Regra de Taylor", "Juro contra a regra"],
    ult.map((x) => [
      x.nome,
      mesAno(x.u.data),
      f2(x.u.juro) + "%",
      f1(x.u.pi) + "%",
      f1(x.pis) + "%",
      L.format("+.1f")(x.u.hiato),
      `${f1(x.u.lo)}% a ${f1(x.u.hi)}%`,
      pos(x.u),
    ]),
  );
}

// Dívida pública no mundo.
function dividaMundo({d, W, EM, ano}) {
  // 4. dívida pública
  const DV = W.divida || {};
  if (!Object.keys(DV).length) return;
  const s = secao(
    "Dívida pública no mundo",
    `Dívida bruta do governo geral, % do PIB. Fonte: FMI (World Economic Outlook e Fiscal Monitor, edição mais recente). A partir de ${ano} (trecho pontilhado) os números são estimativas e projeções do FMI; os períodos contam de hoje para trás e mostram também as projeções. O FMI inclui na dívida do Brasil os títulos na carteira do Banco Central, por isso o número fica acima do divulgado pelo BC.`,
  );
  explica(
    s,
    "cada linha é um país. Mais importante que o nível é a direção: dívida subindo ano após ano sem sinal de parar é o que preocupa o mercado. Países ricos aguentam dívida maior porque pagam juros menores e têm moeda forte.",
    "dívida alta e crescente nos EUA e na Europa sustenta juros longos altos no mundo todo; no Brasil, é a principal fonte do prêmio de risco nos juros.",
  );
  const sr = (p) => (DV[p] ? DV[p].d.map((a, i) => ({data: `${a}-12-31`, v: DV[p].v[i]})) : []);
  const v = (p, a) => {
    const x = DV[p];
    if (!x) return null;
    const i = x.d.indexOf(a);
    return i >= 0 ? x.v[i] : null;
  };
  const b0 = v("BRA", ano),
    b3 = v("BRA", ano + 3),
    us0 = v("USA", ano),
    us3 = v("USA", ano + 3),
    em0 = v("OEMDC", ano);
  if (b0 != null)
    leitura(
      s,
      `Para ${ano}, o FMI estima dívida de ${f1(b0)}% do PIB no Brasil` +
        (b3 != null ? ` (${f1(b3)}% em ${ano + 3})` : "") +
        (em0 != null ? `, contra ${f1(em0)}% na média dos emergentes` : "") +
        (us0 != null ? `; nos EUA, ${f1(us0)}%` + (us3 != null ? `, indo a ${f1(us3)}% em ${ano + 3}` : "") : "") +
        ".",
    );
  const fimProj = `${ano + 5}-12-31`;
  // escolha livre de países (o Japão, perto de 200% do PIB, achatava os demais quando entrava sempre)
  const AV = ["USA", "JPN", "ITA", "FRA", "GBR", "CAN", "ESP", "DEU", "AUS", "KOR", "ADVEC"].filter((p) => DV[p]);
  const EMG = ["BRA", "CHN", "IND", "ZAF", "MEX", "COL", "IDN", "CHL", "PER", "TUR", "OEMDC"].filter((p) => DV[p]);
  const PADRAO = ["BRA", "USA", "FRA", "ITA", "GBR", "CHN"].filter((p) => DV[p]);
  const ED = EM.dividaMundo || (EM.dividaMundo = {});
  if (!ED.sel) ED.sel = new Set(PADRAO);
  let gD = null;
  seletorVertices(
    s,
    [...EMG, ...AV].map((p) => ({id: p, rotulo: DV[p].n})),
    ED,
    [
      ["Padrão", () => new Set(PADRAO)],
      ["Avançados", () => new Set(AV)],
      ["Avançados sem o Japão", () => new Set(AV.filter((p) => p !== "JPN"))],
      ["Emergentes", () => new Set(EMG)],
      ["Limpar", () => new Set()],
    ],
    () => gD && gD.redesenhar(),
  );
  gD = blocoSeries(
    s,
    ED,
    [
      [
        "sel",
        "Selecionados",
        () => [...EMG, ...AV].filter((p) => ED.sel.has(p)).map((p, i) => ({nome: DV[p].n, ...estilo(i), rows: sr(p)})),
      ],
    ],
    fimProj,
    {
      preset: "Tudo",
      mensal: true,
      ref: d,
      projDe: pData(`${ano - 1}-12-31`),
      fy: (x) => L.format(".0f")(x) + "%",
      fTip: (x) => f1(x) + "%",
      H: 320,
      aria: "Dívida pública por país",
    },
  );
}

// Primário que estabiliza a dívida, por país.
function estabilizaMundo({W}) {
  // 5. primário que estabiliza a dívida (scripts/contas/mundo_painel.py: primario_estabiliza)
  const PE = W.estabiliza || {};
  if (!(PE.linhas || []).length) return;
  const rows = tabObj(PE),
    [a1, a2] = PE.anos;
  const s = secao(
    "Primário que estabiliza a dívida, por país",
    `Resultado primário (% do PIB) que mantém a dívida bruta estável: dívida de ${PE.ano} × (juro implícito − crescimento nominal) ÷ (1 + crescimento nominal), com juro e crescimento pela média das projeções do FMI de ${a1} a ${a2}. Juro implícito = juros pagos (primário − nominal) sobre a dívida do ano anterior; crescimento nominal = PIB real + inflação ao consumidor (o FMI não publica o deflator do PIB no DataMapper). Folga = primário projetado (média ${a1}–${a2}) menos o que estabiliza. Quando a folga e a dívida projetada apontam em direções diferentes, a diferença vem de operações que mexem na dívida fora do primário (câmbio sobre a dívida externa, emissões para fundos ou bancos públicos). Fonte: FMI (World Economic Outlook e Fiscal Monitor). Conceito de dívida do FMI: no Brasil inclui os títulos na carteira do Banco Central.`,
  );
  explica(
    s,
    "quando o juro pago sobre a dívida é maior que o crescimento da economia, o governo precisa de superávit primário só para a dívida não crescer; quando o crescimento é maior, dá para ter déficit sem a dívida subir. Folga positiva = o primário projetado é melhor que o necessário (dívida cai); negativa = a dívida sobe.",
    "é a conta que o mercado faz para decidir se a dívida de um país é sustentável. Folga negativa grande pede prêmio maior nos juros longos e na moeda; no Brasil, é o que separa o juro real de 10 anos do juro neutro.",
  );
  const br = rows.find((r) => r.pais === "BRA"),
    us = rows.find((r) => r.pais === "USA");
  const txt = (r) =>
    `${r.nome} precisa de primário de ${L.format("+.1f")(r.primario_estabiliza)}% do PIB para estabilizar a dívida e o FMI projeta ${L.format("+.1f")(r.primario_proj)}% (folga de ${L.format("+.1f")(r.folga)} p.p.; dívida de ${f1(r.divida)}% para ${f1(r.divida_fim)}% em ${a2})`;
  if (br)
    leitura(
      s,
      txt(br) +
        ". Juro implícito de " +
        f1(br.juro_implicito) +
        "% contra crescimento nominal de " +
        f1(br.crescimento_nominal) +
        "%." +
        (us ? " " + txt(us) + "." : ""),
    );
  const SO = ["ADVEC", "OEMDC"];
  const itens = rows
    .filter((r) => !SO.includes(r.pais))
    .sort((a, b) => b.folga - a.folga)
    .map((r) => ({
      rot: r.nome,
      v: r.folga,
      txt: L.format("+.1f")(r.folga),
      cor: r.folga >= 0 ? "#137E4B" : "#B43938",
      titulo: `${r.nome}: primário projetado ${L.format("+.1f")(r.primario_proj)}% contra ${L.format("+.1f")(r.primario_estabiliza)}% que estabiliza a dívida`,
    }));
  s.appendChild(
    el("h3", {class: "resumo-tit", text: `Folga: primário projetado menos o que estabiliza a dívida (p.p. do PIB, média ${a1}–${a2})`}),
  );
  barrasDesvio(s, itens, {
    fx: (v) => (v === 0 ? "0" : L.format("+.1~f")(v)),
    aria: "Folga do primário sobre o que estabiliza a dívida, por país",
  });
  tabela(
    s,
    [
      "País",
      `Dívida ${PE.ano}`,
      "Juro implícito",
      "PIB nominal",
      "Primário p/ estabilizar",
      "Primário projetado",
      "Folga (p.p.)",
      `Dívida ${a2}`,
    ],
    [...rows]
      .sort((a, b) => b.folga - a.folga)
      .map((r) => [
        r.nome,
        f1(r.divida) + "%",
        f1(r.juro_implicito) + "%",
        f1(r.crescimento_nominal) + "%",
        L.format("+.1f")(r.primario_estabiliza) + "%",
        L.format("+.1f")(r.primario_proj) + "%",
        L.format("+.1f")(r.folga),
        f1(r.divida_fim) + "%",
      ]),
  );
}

function mundoMapas(d, JB) {
  const comum = mapasComum(d, JB);
  if (!comum) return;
  mapaInflacao(comum);
  mapaAtividade(comum);
  metaJuroRealMundo(comum);
  taylorMundo(comum);
  dividaMundo(comum);
  estabilizaMundo(comum);
}
