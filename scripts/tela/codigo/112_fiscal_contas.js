// ---------------- página Fiscal: dívida, primário, gastos e projeções

// A conta fecha? Dívida, primário e juros.
function fiscalConta({d, EF, ultM, umAnoAntes, db, pr, pe, IFI}) {
  // ---------------- a conta fecha?
  if (!FIS.mensal.length) return;
  const s = secao(
    "A conta fecha? Dívida, primário e juros",
    "Banco Central (estatísticas fiscais, setor público consolidado e governo federal) e Tesouro Nacional (Resultado do Tesouro, valores constantes pelo IPCA). Primário: positivo = superávit. Acumulados em 12 meses, em % do PIB.",
  );
  explica(
    s,
    'a dívida para de crescer quando o primário cobre a diferença entre os juros pagos sobre ela e o crescimento do PIB nominal. A linha "primário que estabiliza" é esse número: primário abaixo dela = dívida subindo. A conta usa os juros efetivamente pagos nos últimos 12 meses sobre a dívida bruta; a versão com a dívida líquida dá um número maior, porque os ativos do governo (como as reservas) rendem menos que a dívida.',
    "dívida em alta sem fim leva a juros mais altos por mais tempo e, no limite, a inflação (dominância fiscal). É o principal motor do prêmio dos títulos longos.",
  );
  if (pr && pe) {
    const db0 = umAnoAntes(fM("dbgg"), db);
    leitura(
      s,
      `Em ${mesAno(pr.data)}, o setor público teve ${pr.v >= 0 ? "superávit" : "déficit"} primário de ${f2(Math.abs(pr.v))}% do PIB em 12 meses; para estabilizar a dívida bruta seria preciso ${pe.v >= 0 ? "superávit" : "déficit"} de ${f1(Math.abs(pe.v))}% (juro implícito de ${f1(ultM("i_impl_bruta").v)}% contra PIB nominal crescendo ${f1(ateData(fM("g_nom"), pr.data).v)}%)` +
        (ultM("p_estab_dlsp") ? `; pela dívida líquida, ${f1(ultM("p_estab_dlsp").v)}%.` : ".") +
        (IFI.primario_estabiliza != null
          ? ` É uma conta com os juros e o crescimento de agora; a IFI, que projeta juros mais baixos no longo prazo, estima ${f1(IFI.primario_estabiliza)}% do PIB` +
            (IFI.primario_estabiliza_juros_altos != null
              ? ` (${f1(IFI.primario_estabiliza_juros_altos)}% se os juros ficarem mais altos)`
              : "") +
            (IFI.automatico ? ` – número lido do relatório da IFI de ${mesAno(IFI.desde)}.` : ".")
          : "") +
        (db && db0 ? ` A dívida bruta foi de ${f1(db0.v)}% para ${f1(db.v)}% do PIB em 12 meses.` : ""),
    );
  }
  const lim = FCFG.limite_despesa_real || [0.6, 2.5];
  blocoSeries(
    s,
    EF.conta,
    [
      [
        "prim",
        "Primário × o que estabiliza",
        () => [
          {nome: "Primário 12 meses – setor público", cor: COR[0], rows: fM("prim12")},
          {nome: "Primário que estabiliza a dívida bruta (juros e PIB de 12 meses)", cor: COR[1], rows: fM("p_estab")},
          {nome: "… a dívida líquida", cor: COR[1], pontilhada: true, rows: fM("p_estab_dlsp")},
          {nome: "Primário do governo central", cor: COR[2], rows: fM("prim_gc12")},
          {nome: "Meta do governo central (centro)", cor: CINZA, tracejada: true, rows: fM("meta_gc")},
          ...(IFI.primario_estabiliza != null
            ? [
                {
                  nome: `IFI: primário que estabiliza (${f1(IFI.primario_estabiliza)}%)`,
                  cor: COR[7],
                  tracejada: true,
                  referencia: true,
                  rows: fM("prim12")
                    .filter((o, i, a) => i >= a.length - 13)
                    .map((o) => ({data: o.data, v: IFI.primario_estabiliza})),
                },
              ]
            : []),
        ],
      ],
      [
        "divida",
        "Dívida (% PIB)",
        () => [
          {nome: "Dívida bruta do governo geral", tipo: "area", cor: COR[0], rows: fM("dbgg")},
          {nome: "Dívida líquida do setor público", cor: COR[1], rows: fM("dlsp")},
        ],
      ],
      [
        "juros",
        "Juros × crescimento",
        () => [
          {nome: "Juro nominal implícito da dívida bruta", cor: COR[0], rows: fM("i_impl_bruta")},
          {nome: "Crescimento do PIB nominal", cor: COR[1], rows: fM("g_nom")},
          {nome: "Juro real implícito da dívida bruta", cor: COR[2], rows: fM("i_real_bruta")},
          {nome: "Juro nominal implícito da dívida líquida", cor: COR[0], pontilhada: true, rows: fM("i_impl")},
          {nome: "Juros pagos (% PIB)", cor: CINZA, tracejada: true, rows: fM("juros12")},
        ],
      ],
      [
        "desp",
        "Despesa e receita reais",
        () => [
          {nome: "Despesa total – crescimento real 12 meses", cor: COR[0], rows: fM("real12_despesa_total")},
          {nome: "Receita líquida – crescimento real 12 meses", cor: COR[1], rows: fM("real12_receita_liquida")},
          {nome: "Benefícios da Previdência", cor: COR[2], rows: fM("real12_beneficios_previdencia")},
          {
            nome: `Teto do arcabouço (${f1(lim[1])}%)`,
            cor: CINZA,
            tracejada: true,
            referencia: true,
            rows: fM("real12_despesa_total")
              .filter((o) => o.data >= "2024-01-01")
              .map((o) => ({data: o.data, v: lim[1]})),
          },
        ],
      ],
    ],
    d,
    {preset: "10 anos", mensal: true, fy: (v) => f1(v), fTip: (v) => f2(v) + "%", zero: true, H: 300, aria: "Dívida e primário"},
  );
  s.appendChild(
    el("p", {
      class: "sub nota",
      text: "O limite de 0,6% a 2,5% de crescimento real do arcabouço vale para a despesa sujeita ao teto, não para a despesa total; a comparação é aproximada. Meta: LDO de 2025, 2026 e 2027 (a de 2027 foi aprovada pelo Congresso em 17/12/2026).",
    }),
  );
}

// O que está fazendo a dívida subir.
function fiscalDecomposicao({d, EF, ultM, fpp}) {
  // ---------------- o que está fazendo a dívida subir
  if (!fM("dec_juros").length) return;
  const s = secao(
    "O que está fazendo a dívida subir",
    "Variação da dívida bruta em 12 meses, em pontos percentuais do PIB, separada em quatro partes: juros pagos (sobem a dívida), crescimento do PIB nominal (reduz a relação dívida/PIB), primário (déficit sobe, superávit reduz) e o resto (câmbio, ajustes e operações do Banco Central, calculado por diferença). Banco Central.",
  );
  explica(
    s,
    "as quatro partes de cada coluna somam a variação total, que é a linha escura. Uma parte acima de zero empurra a dívida para cima; abaixo de zero, para baixo. Hoje o motor é o juro: mesmo um primário perto de zero não segura a dívida enquanto os juros pagos superarem o efeito do crescimento.",
    "mostra se o problema é o déficit (fiscal) ou o juro (monetário e prêmio de risco). Juro alto por muito tempo alimenta a dívida, que alimenta o prêmio, que mantém o juro alto: é a armadilha que o mercado teme.",
  );
  const dj = ultM("dec_juros"),
    dc = ultM("dec_crescimento"),
    dp = ultM("dec_primario"),
    dr2 = ultM("dec_resto"),
    dt = ultM("dbgg_var12");
  if (dj && dc && dp && dt)
    leitura(
      s,
      `Em 12 meses até ${mesAno(dt.data)}, a dívida bruta variou ${fpp(dt.v)} p.p. do PIB: juros ${fpp(dj.v)}, crescimento do PIB ${fpp(dc.v)}, primário ${fpp(dp.v)} e outros fatores ${fpp(dr2 ? dr2.v : 0)}. ` +
        (dj.v > Math.abs(dc.v) + Math.abs(dp.v) ? "Os juros, sozinhos, explicam mais do que a soma dos outros fatores." : ""),
    );
  blocoSeries(
    s,
    EF.dec,
    [
      [
        "d",
        "Partes da variação",
        () => [
          {nome: "Juros", cor: COR[0], tipo: "colunas", rows: fM("dec_juros")},
          {nome: "Crescimento do PIB", cor: COR[1], tipo: "colunas", rows: fM("dec_crescimento")},
          {nome: "Primário", cor: COR[2], tipo: "colunas", rows: fM("dec_primario")},
          {nome: "Outros (câmbio e ajustes)", cor: COR[5], tipo: "colunas", rows: fM("dec_resto")},
          {nome: "Variação total", cor: "#242F3A", largura: 2.5, fora: true, rows: fM("dbgg_var12")},
        ],
        {empilha: "colunas"},
      ],
    ],
    d,
    {
      preset: "10 anos",
      mensal: true,
      fy: (v) => f1(v),
      fTip: (v) => fpp(v) + " p.p.",
      zero: true,
      H: 300,
      aria: "Decomposição da variação da dívida",
    },
  );
}

// Qualidade do primário do governo central.
function fiscalPrimario({d, EF, ultM}) {
  // ---------------- qualidade do primário
  if (!fM("prim_rtn_pib").length) return;
  const s = secao(
    "Qualidade do primário do governo central",
    "Resultado do Tesouro Nacional, 12 meses, % do PIB. Receitas extraordinárias: concessões e permissões, dividendos e participações de estatais e receitas de exploração de recursos naturais (petróleo e minério), que variam muito de ano a ano. Despesas discricionárias: as que o governo pode cortar (custeio e investimento).",
  );
  explica(
    s,
    'o primário "sem extraordinárias" mostra o resultado que se repete todo ano. Distância grande entre as duas linhas = o resultado depende de receitas que podem não voltar. Discricionárias muito baixas na despesa total = pouco espaço para cortar, e pressão para mudar a regra fiscal.',
    "um primário que só fecha com receita extraordinária não estabiliza a dívida: o mercado desconta isso no prêmio.",
  );
  const pr2 = ultM("prim_rtn_pib"),
    ps = ultM("prim_sem_extra"),
    ex = ultM("extra_pib"),
    dsc = ultM("discr_pct"),
    pv = ultM("prev_pct"),
    pe = ultM("pessoal_pct");
  if (pr2 && ps && ex)
    leitura(
      s,
      `Em 12 meses até ${mesAno(pr2.data)}, o governo central teve ${pr2.v >= 0 ? "superávit" : "déficit"} de ${f2(Math.abs(pr2.v))}% do PIB, com ${f2(ex.v)}% do PIB de receitas extraordinárias. Sem elas, o ${ps.v >= 0 ? "superávit" : "déficit"} seria de ${f2(Math.abs(ps.v))}% do PIB.` +
        (dsc
          ? ` As despesas discricionárias são ${f1(dsc.v)}% da despesa total` +
            (pv && pe ? `; Previdência, ${f1(pv.v)}%, e pessoal, ${f1(pe.v)}%.` : ".")
          : ""),
    );
  blocoSeries(
    s,
    EF.qual,
    [
      [
        "p",
        "Primário com e sem extraordinárias",
        () => [
          {nome: "Primário do governo central", cor: COR[0], rows: fM("prim_rtn_pib")},
          {nome: "Sem receitas extraordinárias", cor: COR[1], rows: fM("prim_sem_extra")},
          {nome: "Receitas extraordinárias", tipo: "colunas", cor: COR[2], rows: fM("extra_pib")},
        ],
      ],
      [
        "d",
        "Discricionárias na despesa (%)",
        () => [{nome: "Despesas discricionárias ÷ despesa total (12 meses)", cor: COR[0], rows: fM("discr_pct")}],
      ],
      [
        "r",
        "Rigidez da despesa (%)",
        () => [
          {nome: "Benefícios da Previdência ÷ despesa total", cor: COR[0], rows: fM("prev_pct")},
          {nome: "Pessoal e encargos ÷ despesa total", cor: COR[1], rows: fM("pessoal_pct")},
          {nome: "Discricionárias ÷ despesa total", cor: COR[2], rows: fM("discr_pct")},
        ],
      ],
    ],
    d,
    {preset: "10 anos", mensal: true, fy: (v) => f1(v), fTip: (v) => f2(v) + "%", zero: true, H: 280, aria: "Qualidade do primário"},
  );
}

// O que o mercado projeta (Focus).
function fiscalFocus({d, ano, EF, focusUlt, fdb0, fdb3}) {
  // ---------------- expectativas (Focus)
  if (!FIS.focus.length) return;
  const s = secao(
    "O que o mercado projeta (Focus)",
    "Mediana do Relatório Focus (Banco Central) para o setor público consolidado, em % do PIB. Primário e nominal: positivo = superávit (convenção do Focus).",
  );
  explica(
    s,
    "compara o que os economistas esperam com as metas do governo. Projeção de dívida subindo ano após ano é o sinal mais claro de que o mercado não vê estabilização.",
    "as expectativas mudam antes dos dados: piora das projeções costuma vir junto com abertura dos juros longos.",
  );
  const anos = [ano, ano + 1, ano + 2, ano + 3];
  const linhaF = (ind, nome) => [
    nome,
    ...anos.map((a) => {
      const r = focusUlt(ind, a);
      return r ? f2(r.v) : "–";
    }),
  ];
  const metas = FCFG.metas_primario_governo_central || {};
  tabela(
    s,
    ["Indicador (% PIB)", ...anos.map(String)],
    [
      linhaF("Resultado primário", "Primário – setor público"),
      ["Meta do governo central (centro)", ...anos.map((a) => (metas[a] != null ? f2(metas[a]) : "–"))],
      linhaF("Resultado nominal", "Nominal (com juros)"),
      linhaF("Dívida bruta do governo geral", "Dívida bruta"),
      linhaF("Dívida líquida do setor público", "Dívida líquida"),
      linhaF("PIB Total", "PIB – crescimento real (%)"),
      linhaF("Selic", "Selic no fim do ano (%)"),
    ],
  );
  const p1 = focusUlt("Resultado primário", ano + 1);
  if (fdb0 && fdb3 && p1)
    leitura(
      s,
      `O Focus projeta dívida bruta de ${f1(fdb0.v)}% do PIB em ${ano} e ${f1(fdb3.v)}% em ${ano + 3}, com primário de ${f2(p1.v)}% em ${ano + 1}` +
        (metas[ano + 1] != null ? ` (meta do governo central: ${f2(metas[ano + 1])}%).` : "."),
    );
  blocoSeries(
    s,
    EF.focus,
    [
      [
        "db",
        "Dívida bruta projetada",
        () => anos.map((a, i) => ({nome: String(a), cor: COR[i], rows: fFocus("Dívida bruta do governo geral", a)})),
      ],
      ["pr", "Primário projetado", () => anos.map((a, i) => ({nome: String(a), cor: COR[i], rows: fFocus("Resultado primário", a)}))],
    ],
    d,
    {preset: "24 meses", fy: (v) => f1(v), fTip: (v) => f2(v) + "%", zero: true, H: 280, aria: "Projeções fiscais do Focus"},
  );
}

// Para onde vai e de onde vem o dinheiro.
function fiscalGastos({d, EF}) {
  // ---------------- Séries longas da FGV IBRE
  const FG = FI.fgv || {};
  if (!(FG.carga_total || FG.inv_governo_geral || FG.desp_total)) return;
  const s = secao(
    "Para onde vai e de onde vem o dinheiro: séries longas da FGV IBRE",
    "Observatório de Política Fiscal da FGV IBRE (séries históricas anuais, % do PIB): carga tributária bruta (MF/RFB e STN), investimento público (contas nacionais do IBGE e balanços) e despesa primária do governo federal (STN). Atualizadas quando a FGV publica a planilha nova, em geral uma vez por ano.",
  );
  explica(
    s,
    "cada ponto é um ano. A carga tributária mostra quanto do PIB o Estado arrecada; a despesa primária federal, quanto o governo federal gasta antes dos juros; o investimento público, quanto vira obra e equipamento.",
    "despesa crescendo mais que a carga e investimento baixo indicam ajuste fiscal feito com corte do que é mais fácil de cortar, o que o mercado lê como frágil.",
  );
  const anual = (k) =>
    FG[k] ? FG[k].anos.map((a, i) => ({data: `${a}-12-31`, v: FG[k].v[i]})).filter((o) => o.data.slice(0, 4) <= d.slice(0, 4)) : [];
  const ul = (k) => {
    const r = anual(k);
    return r[r.length - 1];
  };
  const ct = ul("carga_total"),
    dt = ul("desp_total"),
    ig = ul("inv_governo_geral");
  leitura(
    s,
    [
      ct ? `Carga tributária de ${f1(ct.v)}% do PIB em ${ct.data.slice(0, 4)}` : null,
      dt ? `despesa primária federal de ${f1(dt.v)}% do PIB em ${dt.data.slice(0, 4)}` : null,
      ig ? `investimento do governo geral de ${f2(ig.v)}% do PIB em ${ig.data.slice(0, 4)}` : null,
    ]
      .filter(Boolean)
      .join("; ") + ".",
  );
  blocoSeries(
    s,
    EF.fgv || (EF.fgv = {}),
    [
      [
        "carga",
        "Carga tributária",
        () => [
          {nome: "Total", cor: COR[0], largura: 2.5, rows: anual("carga_total")},
          {nome: "Federal", cor: COR[1], rows: anual("carga_federal")},
          {nome: "Estados", cor: COR[2], rows: anual("carga_estadual")},
          {nome: "Municípios", cor: CINZA, tracejada: true, rows: anual("carga_municipal")},
        ],
      ],
      [
        "despesa",
        "Despesa primária federal",
        () => [
          {nome: "Total", cor: COR[0], largura: 2.5, rows: anual("desp_total")},
          {nome: "Previdência", cor: COR[1], rows: anual("desp_previdencia")},
          {nome: "Custeio e investimento", cor: COR[2], rows: anual("desp_custeio_invest")},
          {nome: "Pessoal", cor: CINZA, tracejada: true, rows: anual("desp_pessoal")},
        ],
      ],
      [
        "invest",
        "Investimento público",
        () => [
          {nome: "Setor público (governo + estatais)", cor: COR[0], largura: 2.5, rows: anual("inv_setor_publico")},
          {nome: "Governo geral", cor: COR[1], rows: anual("inv_governo_geral")},
          {nome: "Governo federal", cor: COR[2], rows: anual("inv_federal")},
          {nome: "Estatais federais", cor: CINZA, tracejada: true, rows: anual("inv_estatais")},
        ],
      ],
    ],
    d,
    {
      preset: "Tudo",
      mensal: true,
      fy: (v) => f1(v),
      fTip: (v) => f2(v) + "% do PIB",
      zero: true,
      H: 280,
      aria: "Séries longas da FGV IBRE",
    },
  );
}

// Brasil e outros emergentes (FMI).
function fiscalEmergentes({ano, fpp}) {
  // ---------------- Brasil e outros emergentes (FMI)
  if (!(FI.pares || []).length) return;
  const s = secao(
    "Brasil e outros emergentes (FMI)",
    "Governo geral, % do PIB, pelo World Economic Outlook e Fiscal Monitor do FMI (edição mais recente). Atenção: o FMI inclui na dívida bruta os títulos do Tesouro na carteira do Banco Central, por isso o número do Brasil fica acima do divulgado pelo Banco Central.",
  );
  explica(
    s,
    "compara o tamanho da dívida e do déficit do Brasil com os de países com que ele disputa o investidor estrangeiro. Dívida alta e subindo com déficit nominal grande = prêmio de risco maior.",
    "explica por que o Brasil paga mais juro real que outros emergentes mesmo com inflação parecida.",
  );
  const PR = FI.pares,
    ano0 = ano;
  const v = (p, i, a) => {
    const r = PR.find((x) => x[1] === p && x[2] === i && x[3] === a);
    return r ? r[4] : null;
  };
  const SO_EXTERIOR = new Set(["JPN", "DEU", "FRA", "ITA", "GBR", "CAN", "ESP", "AUS", "KOR"]); // avançados ficam na página Exterior
  const paises = Array.from(new Set(PR.map((r) => r[1]))).filter((p) => !SO_EXTERIOR.has(p));
  const nomes = Object.fromEntries(PR.map((r) => [r[1], r[0]]));
  const lin = paises
    .map((p) => ({
      p,
      d0: v(p, "divida_bruta", ano0),
      d2: v(p, "divida_bruta", ano0 + 3),
      prim: v(p, "primario", ano0),
      nom: v(p, "nominal", ano0),
    }))
    .filter((x) => x.d0 != null)
    .sort((a, b) => b.d0 - a.d0);
  const br = lin.find((x) => x.p === "BRA"),
    em = lin.find((x) => x.p === "OEMDC");
  if (br)
    leitura(
      s,
      `Para ${ano0}, o FMI estima dívida bruta de ${f1(br.d0)}% do PIB no Brasil` +
        (em ? `, contra ${f1(em.d0)}% na média dos emergentes` : "") +
        (br.d2 != null ? `, chegando a ${f1(br.d2)}% em ${ano0 + 3}` : "") +
        (br.nom != null ? `; déficit nominal de ${f1(Math.abs(br.nom))}% do PIB` : "") +
        ".",
    );
  tabela(
    s,
    ["País", `Dívida bruta ${ano0}`, `Dívida bruta ${ano0 + 3}`, "Variação (p.p.)", `Primário ${ano0}`, `Nominal ${ano0}`],
    lin.map((x) => [
      nomes[x.p],
      f1(x.d0) + "%",
      x.d2 == null ? "–" : f1(x.d2) + "%",
      x.d2 == null ? "–" : fpp(x.d2 - x.d0),
      x.prim == null ? "–" : L.format("+.1f")(x.prim) + "%",
      x.nom == null ? "–" : L.format("+.1f")(x.nom) + "%",
    ]),
  );
}
