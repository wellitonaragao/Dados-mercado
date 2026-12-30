// ---------------- página Fiscal: prêmio, dominância e dívida do Tesouro

// O mercado acredita? Prêmio nos juros e no câmbio.
function fiscalPremio({d, EF, ultD, umAnoAntes, fpp, r10, pm, cr}) {
  // ---------------- o mercado acredita?
  if (!FIS.diario.length) return;
  const s = secao(
    "O mercado acredita? Prêmio nos juros e no câmbio",
    "Juro real e inflação implícita de 10 anos: NTN-B (ANBIMA) e DI1 (B3, taxas de ajuste), interpolados no prazo de 10 anos. TIPS de 10 anos: FRED. Câmbio contra fundamentos: regressão semanal de 3 anos do dólar contra o dólar global, o Brent e o diferencial Selic − Fed Funds; o resíduo é a parte do dólar que esses fatores não explicam. LFT: taxa de recompra do Tesouro Direto (desde 2004; fica um pouco acima da taxa do mercado secundário da ANBIMA). Desde 2015; diário nos últimos 3 anos.",
  );
  explica(
    s,
    "o prêmio Brasil − EUA é quanto o investidor exige a mais de juro real para ficar no Brasil. Subindo sem mudança nos juros americanos = mais risco Brasil, quase sempre fiscal. Resíduo do câmbio positivo = dólar mais caro do que os fundamentos externos justificam.",
    "é o preço do risco fiscal: entra direto na taxa das NTN-B longas e na marcação a mercado de quem as carrega.",
  );
  if (pm && r10) {
    const p12 = umAnoAntes(fD("premio_real"), pm);
    const lu = ateData(
      FIS.lft.filter((r) => r.lft_longa != null),
      d,
    );
    leitura(
      s,
      `Juro real de 10 anos em ${f2(r10.v)}% contra ${f2(ultD("tips10").v)}% nos EUA: prêmio de ${f2(pm.v)} p.p.` +
        (p12 ? ` (${fpp(pm.v - p12.v)} em 12 meses)` : "") +
        (cr
          ? `. O dólar está ${f1(Math.abs(cr.v))}% ${cr.v >= 0 ? "acima" : "abaixo"} do que dólar global, petróleo e juros explicariam`
          : "") +
        (lu
          ? `. A LFT mais longa paga Selic + ${f2(lu.lft_longa)}% no Tesouro Direto (${fd(lu.data)})${lu.lft_longa > 0.15 ? ": deságio alto, sinal de fuga do risco fiscal." : "."}`
          : "."),
    );
  }
  blocoSeries(
    s,
    EF.merc,
    [
      [
        "real",
        "Juro real 10 anos: Brasil × EUA",
        () => [
          {nome: "NTN-B 10 anos", cor: COR[0], rows: fD("real10")},
          {nome: "TIPS 10 anos (EUA)", cor: COR[1], rows: fD("tips10")},
          {nome: "Prêmio Brasil − EUA", cor: COR[2], rows: fD("premio_real")},
          {
            nome: "Juro neutro (referência)",
            cor: CINZA,
            tracejada: true,
            referencia: true,
            rows: fD("real10").map((o) => ({data: o.data, v: neutroBC(o.data)})),
          },
        ],
      ],
      [
        "be",
        "Inflação implícita 10 anos",
        () => [
          {nome: "Implícita 10 anos", cor: COR[0], rows: fD("be10")},
          {nome: "Média de 5 anos", cor: COR[1], tracejada: true, rows: fD("be10_med5a")},
          {
            nome: "Meta de inflação",
            cor: CINZA,
            tracejada: true,
            referencia: true,
            rows: fD("be10").map((o) => ({data: o.data, v: FCFG.meta_inflacao || 3})),
          },
        ],
      ],
      ["incl", "Inclinação DI 10 − 2 anos", () => [{nome: "DI 10 anos − DI 2 anos (p.p.)", cor: COR[0], rows: fD("inclinacao")}]],
      ["cambio", "Câmbio contra fundamentos", () => [{nome: "Resíduo do dólar (%)", cor: COR[0], rows: fD("cambio_residuo")}]],
      [
        "latam",
        "Spread de crédito América Latina",
        () => [{nome: "Spread de títulos corporativos da América Latina em US$ (p.p.)", cor: COR[0], rows: fD("spread_latam")}],
      ],
      [
        "lft",
        "Deságio da LFT",
        () => [
          {
            nome: "LFT mais longa – taxa sobre a Selic (% a.a.)",
            cor: COR[0],
            rows: FIS.lft.filter((r) => r.lft_longa != null).map((r) => ({data: r.data, v: r.lft_longa})),
          },
          {
            nome: "Média das LFT",
            cor: COR[1],
            rows: FIS.lft.filter((r) => r.lft_media != null).map((r) => ({data: r.data, v: r.lft_media})),
          },
        ],
      ],
    ],
    d,
    {preset: "5 anos", fy: (v) => f1(v), fTip: (v) => f2(v), zero: true, H: 300, aria: "Prêmio de risco nos juros e no câmbio"},
  );
}

// Quanto do juro da NTN-B é prêmio fiscal.
function fiscalPremioNtnb({d, EF, fpp}) {
  // ---------------- prêmio fiscal dentro da NTN-B
  if (!FIS.premio.length) return;
  const s = secao(
    "Quanto do juro da NTN-B é prêmio fiscal",
    "Juro real esperado: média da Selic real projetada pelo Focus para os 4 anos seguintes ((1 + Selic) ÷ (1 + IPCA) − 1 de cada ano), repetindo o último ano até completar 10 anos. Prêmio = juro real da NTN-B de 10 anos − juro real esperado. Semanal (datas do Focus).",
  );
  explica(
    s,
    "a taxa da NTN-B tem duas partes: o juro real que o mercado espera que o Banco Central pratique e um prêmio para carregar o risco por 10 anos. Em país com dívida alta, esse prêmio é em boa parte fiscal.",
    'mostra quanto da taxa das NTN-B longas é "pagamento por risco fiscal": é a parte que pode sumir (se o fiscal melhorar, com ganho de marcação) ou aumentar (se piorar, com perda de marcação).',
  );
  const P = FIS.premio.filter((r) => r.data <= d),
    u = P[P.length - 1];
  if (u) {
    const a = ateData(P, menosDias(u.data, 365));
    leitura(
      s,
      `Em ${fd(u.data)}, a NTN-B de 10 anos pagava ${f2(u.real10)}% de juro real, contra ${f2(u.real_esperado)}% de Selic real esperada pelo Focus: prêmio de ${f2(u.premio_ntnb)} p.p.` +
        (a ? ` (${fpp(u.premio_ntnb - a.premio_ntnb)} em 12 meses).` : "."),
    );
  }
  blocoSeries(
    s,
    EF.prem,
    [
      [
        "p",
        "Juro real: NTN-B × esperado",
        () => [
          {nome: "NTN-B 10 anos", cor: COR[0], rows: FIS.premio.map((r) => ({data: r.data, v: r.real10}))},
          {nome: "Selic real esperada (Focus)", cor: COR[1], rows: FIS.premio.map((r) => ({data: r.data, v: r.real_esperado}))},
          {nome: "Prêmio", cor: COR[2], rows: FIS.premio.map((r) => ({data: r.data, v: r.premio_ntnb}))},
        ],
      ],
    ],
    d,
    {preset: "5 anos", fy: (v) => f1(v), fTip: (v) => f2(v) + "%", zero: true, H: 300, aria: "Prêmio fiscal na NTN-B"},
  );
}

// Teste de dominância fiscal: juro curto contra o dólar.
function fiscalDominancia({d, EF, domEm, co}) {
  // ---------------- dominância fiscal
  if (!FIS.diario.length) return;
  const s = secao(
    "O fiscal está mandando no preço? Teste de dominância",
    "Correlação de 3 meses (63 pregões) entre a variação diária do DI de 1 ano e a do dólar (e do DI de 10 anos e do dólar). Variações extremas (1% de cada ponta) são aparadas.",
  );
  explica(
    s,
    "em tempos normais, juro curto subindo atrai capital e segura o dólar: correlação baixa ou negativa. Correlação alta quer dizer que as notícias fiscais estão movendo juro e dólar juntos, e a direção é que separa o bom do ruim: os dois subindo = o mercado lê juro alto como risco de dívida (dominância fiscal, como em 2015 e no fim de 2024); os dois caindo = alívio fiscal.",
    "dominância fiscal é o cenário em que a política monetária perde força: juros altos por mais tempo sem resolver câmbio e inflação. Para quem tem renda fixa, significa marcação a mercado negativa nos títulos longos e risco de a inflação corroer o retorno dos prefixados.",
  );
  if (co) {
    const hist = fD("corr_di1_dolar")
      .filter((o) => o.data <= d)
      .map((o) => o.v);
    const dm = domEm(d);
    leitura(
      s,
      `Correlação de ${f2(co.v)} nos últimos 3 meses, maior que ${f1(pctRank(hist, co.v))}% das leituras desde 2015 (mediana: ${f2(d3.median(hist))}).` +
        (dm && dm.dir
          ? ` Nesses 3 meses, juro curto e dólar foram ${dm.dir} (DI 1 ano ${fBps(dm.dDI * 100)} bps, dólar ${fPct(dm.dDol)}%)` +
            (dm.p > 80
              ? dm.dir === "subindo juntos"
                ? ": o fiscal está mandando no preço, contra."
                : dm.dir === "caindo juntos"
                  ? ": o fiscal está mandando no preço, a favor."
                  : "."
              : ".")
          : ""),
    );
  }
  blocoSeries(
    s,
    EF.dom,
    [
      [
        "c",
        "Correlação",
        () => [
          {nome: "DI 1 ano × dólar", cor: COR[0], rows: fD("corr_di1_dolar")},
          {nome: "DI 10 anos × dólar", cor: COR[1], rows: fD("corr_di10_dolar")},
        ],
      ],
    ],
    d,
    {preset: "10 anos", fy: (v) => f1(v), fTip: (v) => f2(v), zero: true, H: 260, aria: "Teste de dominância fiscal"},
  );
}

// Qualidade da dívida e leilões do Tesouro.
function fiscalDivida({d, EF, ultM, umAnoAntes, fpp}) {
  // ---------------- qualidade da dívida e leilões
  if (!fM("pct_lft").length) return;
  const s = secao(
    "Qualidade da dívida e leilões do Tesouro",
    "Estoque da Dívida Pública Federal em mercado (Tesouro Transparente, por título): composição por indexador; prazo médio e parcela que vence em 12 meses pelos números oficiais do Relatório Mensal da Dívida (RMD). Leilões: resultado de todos os leilões de venda do Tesouro.",
  );
  explica(
    s,
    "dívida saudável tem prazo longo, pouco vencimento no curto prazo e menos LFT (que paga a Selic do dia). Quando o mercado exige mais prêmio, o Tesouro reage vendendo mais LFT e títulos curtos, e aceitando menos do que oferece nos leilões.",
    "uma dívida mais curta e mais atrelada à Selic deixa as contas públicas mais sensíveis aos juros, e o Banco Central com menos espaço.",
  );
  if (PF.gestao)
    s.appendChild(
      el("p", {
        class: "nota",
        text: "Os números oficiais do Tesouro (custo médio do estoque e das emissões, prazo médio, detentores, cronograma de vencimentos, reserva de liquidez) e o monitor de cada leilão estão em Fiscal – dívida, leilões e expectativas, no seletor Ver.",
      }),
    );
  const l = ultM("pct_lft"),
    pz = ultM("prazo_medio_anos"),
    vc = ultM("vence_12m_pct"),
    lA = umAnoAntes(fM("pct_lft"), l);
  const lei = ateData(FIS.leiloes, d.slice(0, 7) + "-01", "mes");
  if (l)
    leitura(
      s,
      `Em ${mesAno(l.data)}, ${f1(l.v)}% da dívida federal em mercado estava em LFT` +
        (lA ? ` (${fpp(l.v - lA.v)} p.p. em 12 meses)` : "") +
        (pz ? `, prazo médio de ${f1(pz.v)} anos` : "") +
        (vc ? ` e ${f1(vc.v)}% vencendo em 12 meses` : "") +
        (lei && lei.pct_lft_12m != null ? `. Nos leilões dos últimos 12 meses, ${f1(lei.pct_lft_12m)}% do vendido foi LFT.` : ".") +
        (ultM("custo_selic_lft_bi")
          ? ` Cada 1 p.p. a mais de Selic custa cerca de R$ ${f1(ultM("custo_selic_lft_bi").v)} bilhões por ano (${f2(ultM("custo_selic_lft").v)}% do PIB) só na dívida em LFT; as operações compromissadas do Banco Central, também atreladas à Selic, não estão na conta.`
          : ""),
    );
  const lsr = (k) => FIS.leiloes.filter((r) => r[k] != null).map((r) => ({data: r.mes, v: r[k]}));
  blocoSeries(
    s,
    EF.div,
    [
      [
        "comp",
        "Composição (%)",
        () => [
          {nome: "Selic (LFT)", cor: COR[0], tipo: "colunas", rows: fM("pct_lft")},
          {nome: "Inflação (NTN-B)", cor: COR[1], tipo: "colunas", rows: fM("pct_ntnb")},
          {nome: "Prefixado", cor: COR[2], tipo: "colunas", rows: fM("pct_pre")},
          {nome: "Câmbio", cor: COR[5], tipo: "colunas", rows: fM("pct_cambio")},
        ],
        {empilha: "area", yDom: [0, 100], marcos: false},
      ],
      [
        "prazo",
        "Prazo e vencimentos",
        () => [
          {nome: "Prazo médio (anos, Tesouro)", cor: COR[0], rows: fM("prazo_medio_anos")},
          {nome: "Vence em 12 meses (%)", cor: COR[1], rows: fM("vence_12m_pct")},
        ],
      ],
      [
        "leil",
        "Leilões: vendas por mês (R$ bi)",
        () => [
          {nome: "LFT", cor: COR[0], tipo: "colunas", rows: lsr("lft")},
          {nome: "NTN-B", cor: COR[1], tipo: "colunas", rows: lsr("ntnb")},
          {nome: "Prefixados", cor: COR[2], tipo: "colunas", rows: lsr("pre")},
        ],
        {empilha: "colunas"},
      ],
      [
        "leilp",
        "Leilões: LFT e aceite",
        () => [
          {nome: "LFT no total vendido – 12 meses (%)", cor: COR[0], rows: lsr("pct_lft_12m")},
          {nome: "Aceito ÷ ofertado na 1ª volta (%)", cor: COR[1], rows: lsr("aceite_pct")},
        ],
      ],
      [
        "selic",
        "Custo de 1 p.p. de Selic",
        () => [{nome: "Custo anual de 1 p.p. a mais de Selic na dívida em LFT (% do PIB)", cor: COR[0], rows: fM("custo_selic_lft")}],
      ],
    ],
    d,
    {preset: "5 anos", mensal: true, fy: (v) => f1(v), fTip: (v) => f2(v), H: 280, aria: "Composição da dívida e leilões"},
  );
}
