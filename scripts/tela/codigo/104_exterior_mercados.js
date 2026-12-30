// ---------------- página Exterior: juros, bolsas e inflação no mundo

// Cenário externo: Treasuries, Fed Funds, dólar global, VIX e petróleo.
function exteriorJurosDolar({d, EM}) {
  // ---------------- 8b. Cenário externo
  const EXT = MC.externo || {};
  const serieEX = (cod, f = (v) => v) => {
    const x = EXT[cod];
    return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i] == null ? null : f(x.v[i])})) : [];
  };
  const degrausEX = (cod) => {
    const r = serieEX(cod),
      out = [];
    r.forEach((o, i) => {
      out.push(o);
      if (i + 1 < r.length) out.push({data: menosDias(r[i + 1].data, 1), v: o.v});
    });
    return out;
  };
  const s8b = secao(
    "Cenário externo",
    "Juros americanos, Fed Funds, dólar global, VIX e petróleo Brent. Fonte: FRED (Fed de St. Louis), com dados do Tesouro americano, do Fed, da Cboe e da EIA. O Brent é publicado com cerca de uma semana de atraso.",
  );
  explica(
    s8b,
    'o Treasury de 10 anos é o juro de referência do mundo; o Fed Funds é a "Selic" dos EUA (as linhas cinza tracejadas são os limites da meta do Fed). O dólar global é um índice do dólar contra as principais moedas (substitui o DXY, que não tem fonte pública gratuita). O VIX mede o medo no mercado americano: acima de 30 é estresse. O Brent é a referência do petróleo. O diferencial real compara a NTN-B de cerca de 10 anos com o título americano indexado à inflação (TIPS) do mesmo prazo: é o prêmio que o investidor ganha para ficar no Brasil.',
    "juros americanos subindo, dólar forte e VIX alto costumam tirar dinheiro de emergentes como o Brasil, o que pressiona o câmbio e as NTN-B longas. O petróleo mexe na inflação via combustíveis.",
  );
  blocoSeries(
    s8b,
    EM.externo || (EM.externo = {}),
    [
      [
        "juros",
        "Juros dos EUA",
        () => [
          {nome: "Treasury 10 anos", cor: COR[0], rows: serieEX("DGS10")},
          {nome: "Treasury 2 anos", cor: COR[2], rows: serieEX("DGS2")},
          {nome: "Treasury 10 anos real (TIPS)", cor: COR[1], rows: serieEX("DFII10")},
          {nome: "Fed Funds efetiva", cor: COR[5], rows: serieEX("DFF")},
          {
            nome: "Meta do Fed – limite superior",
            cor: CINZA,
            tracejada: true,
            largura: 1.2,
            referencia: true,
            rows: [...degrausEX("DFEDTAR"), ...degrausEX("DFEDTARU")],
          },
          {nome: "Meta do Fed – limite inferior", cor: CINZA, tracejada: true, largura: 1.2, referencia: true, rows: degrausEX("DFEDTARL")},
        ],
      ],
      [
        "diferencial",
        "Diferencial Brasil – EUA",
        () => [
          {
            nome: "Selic meta − Fed Funds efetiva (p.p.)",
            cor: COR[0],
            rows: (() => {
              const sel = serieSG("432");
              return serieEX("DFF").map((o) => {
                const x = ateData(sel, o.data);
                return {data: o.data, v: x ? x.v - o.v : null};
              });
            })(),
          },
        ],
      ],
      [
        "difreal",
        "Diferencial real Brasil – EUA",
        () => {
          const dr = tabObj(MC.diferencial_real);
          return [
            {nome: "NTN-B ~10 anos − TIPS 10 anos (p.p.)", cor: COR[0], rows: dr.map((r) => ({data: r.data, v: r.dif}))},
            {nome: "NTN-B ~10 anos (taxa ANBIMA)", cor: COR[2], rows: dr.map((r) => ({data: r.data, v: r.tx_indicativa}))},
            {nome: "TIPS 10 anos", cor: COR[1], rows: dr.map((r) => ({data: r.data, v: r.tips}))},
          ];
        },
      ],
      ["dolar", "Dólar global", () => [{nome: "Dólar global – índice amplo do Fed", cor: COR[0], rows: serieEX("DTWEXBGS")}]],
      [
        "vix",
        "VIX",
        () => [
          {nome: "VIX", cor: COR[0], rows: serieEX("VIXCLS")},
          {
            nome: "Nível de estresse (30)",
            cor: CINZA,
            tracejada: true,
            referencia: true,
            rows: serieEX("VIXCLS").map((o) => ({data: o.data, v: 30})),
          },
        ],
      ],
      ["brent", "Brent", () => [{nome: "Brent (US$/barril)", cor: COR[0], rows: serieEX("DCOILBRENTEU")}]],
    ],
    d,
    {preset: "5 anos", fy: (v) => f2(v), fTip: (v) => f2(v), H: 300, zero: false, aria: "Cenário externo"},
  );
}

// Séries dos ativos, juros e inflação do mundo e o cálculo do retorno por período.
function mercadosComum({d, ano, EM, focusAte}) {
  // ---------------- Cenário global: bolsas e benchmarks, juros e inflação no mundo, projeções do FMI

  const GL = MC.global || {},
    AT = GL.ativos || {},
    JB = GL.juros_bc || {},
    EU = GL.euro || {},
    EXG = MC.externo || {};
  const sA = (t, k) => {
    const x = AT[t];
    return x ? x.d.map((dd, i) => ({data: dd, v: x[k][i]})).filter((o) => o.v != null) : [];
  };
  const sCDI = () => {
    const x = GL.cdi;
    return x && x.d ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
  };
  const ateD = (r, x) => r.filter((o) => o.data <= x).pop();
  const fimMesAnt = menosDias(d.slice(0, 8) + "01", 1),
    fimAnoAnt = `${ano - 1}-12-31`,
    ha12 = menosDias(d, 365);
  const retorno = (r, de) => {
    const u = ateD(r, d),
      b = ateD(r, de);
    return u && b && b.data < u.data ? (u.v / b.v - 1) * 100 : null;
  };
  const fR = (v) => (v == null ? "–" : fPct(v) + "%");
  const nomeMoeda = {USD: "US$", EUR: "euro", GBP: "libra", JPY: "iene", HKD: "dólar HK", CNY: "yuan", BRL: "R$"};
  const ordem = Object.keys(AT);
  return {d, ano, EM, focusAte, GL, AT, JB, EU, EXG, sA, sCDI, ateD, fimMesAnt, fimAnoAnt, ha12, retorno, fR, nomeMoeda, ordem};
}

// Bolsas e benchmarks globais, em moeda original e em reais.
function bolsasGlobais({d, EM, AT, sA, sCDI, ateD, fimMesAnt, fimAnoAnt, ha12, retorno, fR, nomeMoeda, ordem}) {
  if (!ordem.length) return;
  const sG = secao(
    "Bolsas e benchmarks globais – em moeda original e em reais",
    "Índices de ações e ETFs que replicam os índices MSCI e Bloomberg Global Aggregate. Fonte: Yahoo Finance (fonte não oficial); câmbio para reais pela PTAX do Banco Central e, para euro, libra, iene, dólar de Hong Kong e yuan, cruzado pelo dólar (Yahoo). ETFs com dividendos reinvestidos (retorno total); S&P 500, Nasdaq, Euro Stoxx, FTSE, Nikkei, Hang Seng e Xangai sem dividendos; DAX e Ibovespa já são de retorno total. Os índices MSCI oficiais não são abertos: os ETFs carregam taxa de administração (0,03% a 0,7% ao ano).",
  );
  explica(
    sG,
    'cada linha mostra o retorno na moeda do próprio ativo e o mesmo retorno convertido para reais. A diferença entre as duas colunas é o efeito do câmbio: com o dólar subindo contra o real, o investimento no exterior rende mais em reais. Global Aggregate com hedge (BNDW) tira o efeito das outras moedas contra o dólar, mas continua exposto ao dólar contra o real; convertido pela PTAX, sobe e desce com o câmbio. A linha "com hedge para R$" troca também o dólar por reais: soma ao retorno em dólar a diferença entre o CDI e o juro americano (SOFR), que é o carrego de quem faz o hedge no Brasil. O sem hedge (AGGG) fica exposto a todas as moedas. Nos gráficos, o retorno é acumulado desde o início do período escolhido.',
    "é uma régua comum para investimentos no exterior. Para quem investe do Brasil, o que conta é o retorno em reais, comparado com o CDI e com a inflação: metade da história é o câmbio.",
  );
  sG.appendChild(
    el(
      "p",
      {class: "nota"},
      "Para ver um índice por vez, com o valor de cada dia, abra os ",
      el("a", {href: "bolsa.html#graficos", text: "gráficos de mercado"}),
      ".",
    ),
  );
  {
    const acwi = sA("ACWI", "usd"),
      acwiR = sA("ACWI", "brl"),
      bw = sA("BNDW", "usd"),
      bwR = sA("BNDW", "brl"),
      pt = serieSG("1"),
      cdi = sCDI();
    const a1 = retorno(acwi, fimAnoAnt),
      a2 = retorno(acwiR, fimAnoAnt),
      b1 = retorno(bw, fimAnoAnt),
      b2 = retorno(bwR, fimAnoAnt),
      da = ateD(acwi, d) ? ateD(acwi, d).data : d,
      c = retorno(
        pt.filter((o) => o.data <= da),
        fimAnoAnt,
      ),
      k = retorno(
        cdi.filter((o) => o.data <= da),
        fimAnoAnt,
      );
    if (a1 != null && a2 != null && c != null)
      leitura(
        sG,
        `No ano até ${fd(ateD(acwi, d).data)}: MSCI ACWI (ETF) ${fR(a1)} em dólar e ${fR(a2)} em reais${b1 != null ? `; Global Aggregate com hedge (BNDW) ${fR(b1)} em dólar e ${fR(b2)} em reais` : ""}. O dólar ${c >= 0 ? "subiu" : "caiu"} ${f2(Math.abs(c))}% contra o real (PTAX)${k != null ? ` e o CDI rendeu ${f2(k)}%` : ""}${k != null ? ` — ações globais em reais ${a2 > k ? "à frente" : "atrás"} do CDI` : ""}.`,
      );
  }
  const grupos = ["Bolsas", "MSCI", "Renda fixa", "Outros"];
  const lin = [];
  grupos.forEach((g) =>
    ordem
      .filter((t) => AT[t].g === g)
      .forEach((t) => {
        const x = AT[t],
          loc = sA(t, "loc"),
          br = sA(t, "brl"),
          u = ateD(loc, d);
        if (!u) return;
        lin.push([
          g === "MSCI" ? "Ações – MSCI" : g === "Bolsas" ? "Ações – índices" : g,
          x.n,
          nomeMoeda[x.m] || x.m,
          fd(u.data),
          fR(retorno(loc, fimMesAnt)),
          fR(retorno(loc, fimAnoAnt)),
          fR(retorno(loc, ha12)),
          fR(retorno(br, fimMesAnt)),
          fR(retorno(br, fimAnoAnt)),
          fR(retorno(br, ha12)),
        ]);
      }),
  );
  {
    const cdi = sCDI();
    if (cdi.length)
      lin.push([
        "Referência",
        "CDI",
        "R$",
        fd(ateD(cdi, d).data),
        "",
        "",
        "",
        fR(retorno(cdi, fimMesAnt)),
        fR(retorno(cdi, fimAnoAnt)),
        fR(retorno(cdi, ha12)),
      ]);
  }
  tabela(
    sG,
    ["Grupo", "Ativo", "Moeda", "Último dado", "No mês", "No ano", "12 meses", "No mês em R$", "No ano em R$", "12 meses em R$"],
    lin,
  );
  const ac = (t, k, nome, extra = {}) => ({nome, acum: true, rows: sA(t, k), ...extra});
  const cdiL = () => ({nome: "CDI", acum: true, cor: CINZA, tracejada: true, rows: sCDI()});
  blocoSeries(
    sG,
    EM.globalMerc || (EM.globalMerc = {}),
    [
      [
        "msci",
        "MSCI em US$ e em R$",
        () => [
          ac("ACWI", "usd", "MSCI ACWI em US$", {cor: COR[0]}),
          ac("ACWI", "brl", "MSCI ACWI em R$", {cor: COR[0], pontilhada: true}),
          ac("EEM", "usd", "MSCI Emergentes em US$", {cor: COR[1]}),
          ac("EEM", "brl", "MSCI Emergentes em R$", {cor: COR[1], pontilhada: true}),
          cdiL(),
        ],
      ],
      [
        "rf",
        "Renda fixa global em US$ e em R$",
        () => [
          ac("BNDW", "usd", "Global Aggregate com hedge para US$", {cor: COR[0]}),
          ac("BNDW", "brl", "Global Aggregate com hedge para US$, convertido em R$", {cor: COR[0], pontilhada: true}),
          ac("BNDW", "brlh", "Global Aggregate com hedge para R$ (+ CDI − SOFR)", {cor: COR[3], largura: 2.5}),
          ac("AGGG.L", "usd", "Global Aggregate sem hedge em US$", {cor: COR[1]}),
          ac("AGGG.L", "brl", "Global Aggregate sem hedge em R$", {cor: COR[1], pontilhada: true}),
          cdiL(),
        ],
      ],
      [
        "bolsas",
        "Bolsas – moeda original",
        () => ["^GSPC", "^STOXX50E", "^FTSE", "^N225", "^HSI", "^BVSP"].map((t) => ac(t, "loc", AT[t] ? AT[t].n : t)),
      ],
      [
        "bolsasR",
        "Bolsas – em R$",
        () => [...["^GSPC", "^STOXX50E", "^FTSE", "^N225", "^HSI", "^BVSP"].map((t) => ac(t, "brl", AT[t] ? AT[t].n : t)), cdiL()],
      ],
    ],
    d,
    {
      preset: "12 meses",
      fy: (v) => L.format("+.0f")(v) + "%",
      fTip: (v) => fPct(v) + "%",
      zero: true,
      H: 320,
      aria: "Bolsas e benchmarks globais",
    },
  );
}

// Juros básicos e inflação no mundo.
function jurosInflacaoMundo({d, EM, JB, EU, EXG, ateD}) {
  // Juros e inflação no mundo
  const jb = (p) => {
    const x = JB[p];
    return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
  };
  const eu = (k) => {
    const x = EU[k];
    return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
  };
  const ex = (c) => {
    const x = EXG[c];
    return x ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : [];
  };
  const degraus = (r) => {
    const out = [];
    r.forEach((o, i) => {
      out.push(o);
      out.push({data: i + 1 < r.length ? menosDias(r[i + 1].data, 1) : d, v: o.v});
    });
    return out;
  };
  const J10 = [
    ["IRLTLT01USM156N", "EUA"],
    ["IRLTLT01DEM156N", "Alemanha"],
    ["IRLTLT01FRM156N", "França"],
    ["IRLTLT01ITM156N", "Itália"],
    ["IRLTLT01ESM156N", "Espanha"],
    ["IRLTLT01GBM156N", "Reino Unido"],
    ["IRLTLT01JPM156N", "Japão"],
  ].filter(([c]) => EXG[c]);
  if (!Object.keys(JB).length) return;
  const sJ = secao(
    "Juros e inflação no mundo",
    "Juros básicos dos bancos centrais (BIS – Banco de Compensações Internacionais, mensal, último dia do mês). Zona do Euro: taxa de depósito e juros de 2 e 10 anos da curva AAA (BCE); inflação HICP (Eurostat). Curva de juros dos EUA (Tesouro americano via FRED)." +
      (J10.length ? " Juros de 10 anos por país: títulos do governo, média do mês (OCDE, via FRED)." : ""),
  );
  explica(
    sJ,
    'a taxa de depósito é a "Selic" do Banco Central Europeu. A curva AAA da Zona do Euro é feita só com títulos dos países de melhor nota (Alemanha, Holanda e outros). A curva dos EUA mostra juros de 3 meses a 30 anos: quando os prazos curtos ficam acima dos longos (curva invertida), o mercado espera corte de juros.',
    "o ciclo de juros lá fora define o diferencial que atrai ou afasta capital do Brasil, e o retorno esperado da renda fixa global. Bancos centrais cortando juros juntos costumam favorecer emergentes.",
  );
  {
    const fu = ateD(ex("DFEDTARU"), d),
      fl = ateD(ex("DFEDTARL"), d),
      df = ateD(eu("dfr"), d),
      hi = ateD(eu("hicp"), d),
      jp = ateD(jb("JP"), d),
      gb = ateD(jb("GB"), d);
    const partes = [];
    if (fu && fl) partes.push(`Fed entre ${f2(fl.v)}% e ${f2(fu.v)}%`);
    // taxa já decidida que ainda vai valer (o BCE publica com a data de vigência); os demais vêm do BIS, com o mês do dado
    const prox = eu("dfr").find((o) => o.data > d),
      noMes = (o) => (o.data.slice(0, 7) < d.slice(0, 7) ? ` em ${mesAno(o.data)}` : "");
    if (df)
      partes.push(
        `BCE em ${f2(df.v)}% no depósito${prox && prox.v !== df.v ? ` (${f2(prox.v)}% a partir de ${fd(prox.data).slice(0, 5)})` : ""}`,
      );
    if (gb) partes.push(`Banco da Inglaterra com ${f2(gb.v)}%${noMes(gb)}`);
    if (jp) partes.push(`Banco do Japão com ${f2(jp.v)}%${noMes(jp)}`);
    const atrasado = [gb, jp].some((o) => o && noMes(o))
      ? " Fora dos EUA e da Zona do Euro, a fonte (BIS) é mensal: decisões tomadas depois do mês indicado ainda não aparecem."
      : "";
    const u10 = J10.map(([c, n]) => [n, ateD(ex(c), d)]).filter((x) => x[1]);
    const t10 = u10.length
      ? ` Juros de 10 anos em ${mesAno(d3.max(u10, (x) => x[1].data))} (média do mês): ${u10.map(([n, o]) => `${n} ${f2(o.v)}%`).join(", ")}.`
      : "";
    if (partes.length)
      leitura(
        sJ,
        partes.join(", ") +
          "." +
          atrasado +
          (hi ? ` Inflação da Zona do Euro em ${f1(hi.v)}% em 12 meses (${mesAno(hi.data)}), contra meta de 2%.` : "") +
          t10,
      );
  }
  {
    const lin = Object.keys(JB)
      .map((p) => {
        const r = jb(p),
          u = ateD(r, d);
        if (!u) return null;
        const a = ateD(r, menosDias(u.data, 360));
        return [JB[p].n, mesAno(u.data), f2(u.v) + "%", a ? f2(a.v) + "%" : "–", a ? L.format("+.2f")(u.v - a.v) : "–", u.v];
      })
      .filter(Boolean)
      .sort((x, y) => y[5] - x[5]);
    tabela(
      sJ,
      ["País", "Mês", "Juro básico", "Há 12 meses", "Variação (p.p.)"],
      lin.map((r) => r.slice(0, 5)),
    );
  }
  const lp = (ps) => ps.filter((p) => JB[p]).map((p) => ({nome: JB[p].n, rows: jb(p)}));
  blocoSeries(
    sJ,
    EM.globalJuros || (EM.globalJuros = {}),
    [
      ["desenv", "Juros – desenvolvidos", () => lp(["US", "XM", "GB", "JP", "CA", "CH"])],
      ["emerg", "Juros – emergentes", () => lp(["BR", "MX", "CL", "CO", "ZA", "CN", "IN"])],
      [
        "euroj",
        "Zona do Euro: juros",
        () => [
          {nome: "BCE – taxa de depósito", cor: COR[0], rows: degraus(eu("dfr"))},
          {nome: "2 anos (curva AAA)", cor: COR[2], rows: eu("aaa_2a")},
          {nome: "10 anos (curva AAA)", cor: COR[1], rows: eu("aaa_10a")},
          {nome: "Treasury 10 anos (EUA)", cor: CINZA, tracejada: true, rows: ex("DGS10")},
        ],
      ],
      [
        "euroi",
        "Zona do Euro: inflação",
        () => [
          {nome: "HICP – 12 meses", cor: COR[0], rows: eu("hicp")},
          {nome: "Núcleo (sem energia, alimentos, álcool e fumo)", cor: COR[1], rows: eu("hicp_nucleo")},
          {
            nome: "Meta do BCE (2%)",
            cor: CINZA,
            tracejada: true,
            referencia: true,
            rows: eu("hicp").map((o) => ({data: o.data, v: 2})),
          },
        ],
      ],
      [
        "curvaUS",
        "Curva dos EUA",
        () =>
          [
            ["DGS3MO", "3 meses"],
            ["DGS2", "2 anos"],
            ["DGS5", "5 anos"],
            ["DGS10", "10 anos"],
            ["DGS30", "30 anos"],
          ].map(([c, n]) => ({nome: "Treasury " + n, rows: ex(c)})),
      ],
      ...(J10.length
        ? [
            ["j10", "Juros de 10 anos", () => J10.map(([c, n], i) => ({nome: n, ...estilo(i), rows: ex(c)}))],
            [
              "j10de",
              "10 anos: diferença para a Alemanha",
              () => {
                const de = new Map(ex("IRLTLT01DEM156N").map((o) => [o.data, o.v]));
                return J10.filter(([c]) => c !== "IRLTLT01DEM156N").map(([c, n], i) => ({
                  nome: n,
                  ...estilo(i),
                  rows: ex(c)
                    .filter((o) => de.has(o.data))
                    .map((o) => ({data: o.data, v: o.v - de.get(o.data)})),
                }));
              },
            ],
          ]
        : []),
    ],
    d,
    {preset: "5 anos", fy: (v) => f1(v), fTip: (v) => f2(v) + "%", zero: true, H: 300, aria: "Juros e inflação no mundo"},
  );
}

// Projeções do FMI.
function projecoesFMI({ano, focusAte, GL}) {
  // Projeções do FMI
  const FM = GL.fmi || {};
  if (!(FM.linhas && FM.linhas.length)) return;
  const sP = secao(
    "Projeções do FMI (World Economic Outlook)",
    `Crescimento do PIB real e inflação no fim do ano (dezembro contra dezembro, comparável ao IPCA do Focus), pela edição mais recente do WEO, publicado em abril e outubro. Fonte: FMI (DataMapper). Edição em uso vista pela primeira vez em ${fd(FM.versao)}${FM.versao_anterior ? `; entre parênteses, a revisão contra a edição anterior (vista em ${fd(FM.versao_anterior)})` : ""}.`,
  );
  explica(
    sP,
    "anos já encerrados são o dado realizado; os seguintes são projeção. O FMI revisa as projeções duas vezes por ano: revisões para cima no PIB mundial e para baixo na inflação são um cenário favorável a ativos de risco.",
    "dá o pano de fundo do cenário global e uma segunda opinião, independente do Focus, para o Brasil.",
  );
  const anos = [ano - 1, ano, ano + 1, ano + 2];
  const val = (ind, p, a) => FM.linhas.find((r) => r[0] === ind && r[1] === p && r[2] === a);
  const cel = (r) => (r ? f1(r[3]) + (r[4] != null && Math.abs(r[3] - r[4]) > 1e-9 ? ` (${L.format("+.1f")(r[3] - r[4])})` : "") : "–");
  {
    const fb = val("PCPIEPCH", "BRA", ano + 1),
      pb = val("NGDP_RPCH", "BRA", ano + 1),
      fI = focusAte("IPCA", ano + 1),
      fP = focusAte("PIB Total", ano + 1);
    if (fb && fI)
      leitura(
        sP,
        `Para o Brasil em ${ano + 1}, o FMI projeta inflação de ${f1(fb[3])}% no fim do ano${pb ? ` e PIB de ${f1(pb[3])}%` : ""}; o Focus espera IPCA de ${f2(fI.mediana)}%${fP ? ` e PIB de ${f2(fP.mediana)}%` : ""}.`,
      );
  }
  tabela(
    sP,
    ["País ou região", ...anos.map((a) => `PIB ${a}`), ...anos.map((a) => `Inflação ${a}`)],
    Object.entries(FM.paises).map(([p, n]) => [
      n,
      ...anos.map((a) => cel(val("NGDP_RPCH", p, a))),
      ...anos.map((a) => cel(val("PCPIEPCH", p, a))),
    ]),
  );
}

// Mercados globais: bolsas, juros e inflação no mundo, projeções do FMI e mapas por país.
function exteriorMercados(dados) {
  const comum = mercadosComum(dados);
  const {d, JB} = comum;
  bolsasGlobais(comum);
  jurosInflacaoMundo(comum);
  projecoesFMI(comum);
  mundoMapas(d, JB);
}
