// ---------------- aba Dívida e leilões: leilões e expectativas

// Monitor de leilões do Tesouro.
function pfLeiloes({est, LE}) {
  // ---------------------------------------------------------- 3. monitor de leilões
  if (!LE.recentes) return;
  const s = secao(
    "Monitor de leilões do Tesouro",
    `Leilões de venda (tradicionais e extraordinários) desde ${fd(LE.recentes.linhas.length ? LE.recentes.linhas[LE.recentes.linhas.length - 1][0] : LE.ultima_data)}, por título e vencimento. Colocação = quantidade vendida ÷ quantidade ofertada na primeira volta, a que mede a demanda. Na segunda, só os dealers compram, à taxa média da primeira, uma oferta própria de até 25% a mais; ela tem coluna à parte. Secundário = taxa indicativa da ANBIMA no mesmo dia; diferença = taxa de corte − secundário, em pontos-base (positiva = o Tesouro pagou acima do mercado). LFT fica sem diferença porque sua taxa é ágio ou deságio sobre a Selic.`,
  );
  const R = LE.recentes,
    ix = (c) => R.colunas.indexOf(c);
  const fT = (v, k = 4) => (v == null ? "–" : L.format(`.${k}f`)(v));
  const TIT = ["Todos", ...new Set(R.linhas.map((r) => r[1]))],
    boxT = el("div");
  if (!TIT.includes(est.leilTit)) est.leilTit = "Todos";
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Título:"}),
      grupoOpcoes(
        TIT.map((t) => [t, t]),
        est.leilTit,
        (t) => {
          est.leilTit = t;
          desT();
        },
      ),
    ),
  );
  s.appendChild(boxT);
  const desT = () => {
    boxT.replaceChildren();
    tabela(
      boxT,
      [
        "Data",
        "Título",
        "Vencimento",
        "Ofertado (mil)",
        "Vendido (mil)",
        "Colocação",
        "2ª volta",
        "Taxa média",
        "Taxa de corte",
        "Secundário",
        "Diferença (bps)",
        "Financeiro (R$ mi)",
      ],
      R.linhas
        .filter((r) => est.leilTit === "Todos" || r[1] === est.leilTit)
        .slice(0, 150)
        .map((r) => [
          fd(r[0]),
          r[1],
          mesAno(r[2]),
          r[ix("oferta")] == null ? "–" : fPMi(r[ix("oferta")] / 1000),
          r[ix("aceita")] == null ? "–" : fPMi(r[ix("aceita")] / 1000),
          r[ix("colocacao")] == null ? "–" : f1(r[ix("colocacao")]) + "%",
          r[ix("colocacao2")] == null ? "–" : f1(r[ix("colocacao2")]) + "%",
          fT(r[ix("taxa_media")]),
          fT(r[ix("taxa_corte")]),
          fT(r[ix("secundario")]),
          r[ix("dif_bps")] == null ? "–" : L.format("+.1f")(r[ix("dif_bps")]),
          r[ix("financeiro")] == null ? "–" : fPMi(r[ix("financeiro")]),
        ]),
    );
  };
  desT();
  if (LE.mensal) {
    const M = LE.mensal;
    s.appendChild(
      el("p", {class: "sub", text: "Histórico mensal por título: colocação (%) e diferença média entre corte e secundário (bps)"}),
    );
    const GR = ["LFT", "NTN-B", "LTN", "NTN-F"].map((t) => [t, corTitulo(t)]);
    est.leil = est.leil || "colocacao";
    const box = el("div"),
      des = () => {
        box.replaceChildren();
        const g = el("div", {class: "grafico"});
        const ser = GR.filter(([t]) => est.leil !== "dif_bps" || t !== "LFT").map(([t, c]) => ({
          nome: t,
          cor: c,
          pts: pfCorte(pfCol(M, `${est.leil}_${t}`), 5),
        }));
        legenda(
          box,
          ser.map((o) => [o.nome, o]),
        );
        box.appendChild(g);
        pmLinhas(g, ser, {
          aria: "Histórico mensal dos leilões",
          H: 260,
          fTip: (v) => (est.leil === "dif_bps" ? L.format("+.1f")(v) + " bps" : est.leil === "financeiro" ? fPMi(v) + " mi" : f1(v) + "%"),
          zero: est.leil === "dif_bps",
        });
      };
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Mostrar:"}),
        grupoOpcoes(
          [
            ["colocacao", "Colocação"],
            ["dif_bps", "Corte − secundário"],
            ["financeiro", "Financeiro (R$ mi)"],
          ],
          est.leil,
          (v) => {
            est.leil = v;
            des();
          },
        ),
      ),
    );
    s.appendChild(box);
    des();
    s.appendChild(
      el("p", {
        class: "nota",
        text: "Últimos 5 anos. A comparação com o secundário só existe para NTN-B desde 2009 e para LTN e NTN-F desde 26/11/2026 (início da coleta diária da ANBIMA neste projeto); antes disso a linha fica vazia.",
      }),
    );
  }
  const ult = R.linhas.filter((r) => r[0] === LE.ultima_data);
  if (ult.length) {
    const fin = d3.sum(ult, (r) => r[ix("financeiro")]),
      cOf = ult.filter((r) => r[ix("oferta")] > 0),
      col = cOf.length ? (d3.sum(cOf, (r) => r[ix("aceita")]) / d3.sum(cOf, (r) => r[ix("oferta")])) * 100 : null,
      dif = d3.mean(
        ult.filter((r) => r[ix("dif_bps")] != null),
        (r) => r[ix("dif_bps")],
      );
    leitura(
      s,
      `No leilão de ${fd(LE.ultima_data)}, o Tesouro vendeu R$ ${fPMi(fin)} milhões${col != null ? `, com ${f1(col)}% da oferta vendida na primeira volta` : ""}${dif != null ? ` e taxa de corte em média ${L.format("+.1f")(dif)} bps contra o secundário` : ""}.`,
    );
  }
  explica(
    s,
    "colocação alta e taxa de corte perto do secundário = demanda firme. Segunda volta cheia costuma indicar que o preço melhorou depois do leilão, porque o dealer compra à taxa que já saiu. Colocação baixa ou corte bem acima do mercado = o Tesouro teve de pagar mais ou vender menos. A comparação com o secundário é aproximada: a taxa indicativa da ANBIMA é do fim do dia, e o leilão acontece no meio dele.",
    "o leilão é o termômetro mais direto de quanto o mercado está disposto a financiar o governo, e a que preço. Sinais de demanda fraca costumam aparecer antes nos leilões do que nos números fiscais.",
  );
}

// Expectativas fiscais: Focus, Prisma, IFI, FMI e meta.
function pfExpectativas({est, EX, CF}) {
  // ---------------------------------------------------------- 4. expectativas comparadas
  if (!EX.linhas) return;
  const s = secao(
    "Expectativas fiscais: Focus, Prisma Fiscal, IFI, FMI e meta do governo",
    `Projeções mais recentes de dívida bruta, resultado primário e resultado nominal, em % do PIB (positivo = superávit). Focus de ${EX.datas && EX.datas.focus ? fd(EX.datas.focus) : "–"} (mediana, BCB); Prisma Fiscal de ${EX.datas && EX.datas.prisma ? mesAno(EX.datas.prisma) : "–"} (mediana, Ministério da Fazenda); IFI de ${EX.datas && EX.datas.ifi ? mesAno(EX.datas.ifi) : "–"} (cenário base, Senado); FMI (World Economic Outlook mais recente); meta do governo central na LDO (centro da meta).`,
  );
  tabela(
    s,
    EX.colunas,
    EX.linhas.map((r) =>
      r.map((v, k) =>
        k < 3 ? (v == null ? "–" : String(v)) : v == null ? "–" : L.format(k > 2 && String(r[0]).startsWith("Dívida") ? ".1f" : "+.2f")(v),
      ),
    ),
  );
  const N = CF.notas || {};
  [N.abrangencia, N.prisma_pct, N.prisma_divida].filter(Boolean).forEach((t) => s.appendChild(el("p", {class: "nota", text: t})));
  const RV = EX.revisoes || {},
    anos = Object.keys(RV);
  if (anos.length) {
    est.revAno = est.revAno && RV[est.revAno] ? est.revAno : anos[0];
    est.revVar = est.revVar || "primario";
    s.appendChild(
      el("p", {class: "sub", text: "Revisões das projeções ao longo do tempo (Focus: último dado de cada mês; Prisma: cada envio)"}),
    );
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      const R = RV[est.revAno] || {},
        v = est.revVar;
      const ser = [
        {nome: "Focus", cor: COR[0], largura: 2.5, pts: pmSer(R[`focus_${v}`])},
        {nome: "Prisma Fiscal", cor: COR[1], pts: pmSer(R[`prisma_${v}`])},
      ];
      legenda(
        box,
        ser.map((o) => [o.nome, o]),
      );
      const g = el("div", {class: "grafico"});
      box.appendChild(g);
      pmLinhas(g, ser, {
        aria: `Revisões das projeções de ${v} para ${est.revAno}`,
        H: 260,
        fTip: (x) => L.format(v === "dbgg" ? ".1f" : "+.2f")(x) + "% PIB",
        zero: v !== "dbgg",
      });
    };
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Ano projetado:"}),
        grupoOpcoes(
          anos.map((a) => [a, a]),
          est.revAno,
          (a) => {
            est.revAno = a;
            des();
          },
        ),
        el("span", {text: " Variável:"}),
        grupoOpcoes(
          [
            ["primario", "Primário"],
            ["dbgg", "Dívida bruta"],
          ],
          est.revVar,
          (x) => {
            est.revVar = x;
            des();
          },
        ),
      ),
    );
    s.appendChild(box);
    des();
  }
  const lin = (f, v) => EX.linhas.find((r) => r[0].startsWith(v) && r[1].startsWith(f));
  const fp = lin("Focus", "Resultado primário"),
    mt = lin("Meta", "Resultado primário");
  if (fp && mt)
    leitura(
      s,
      `Para ${EX.anos[0]}, a mediana do Focus está em ${L.format("+.2f")(fp[3])}% do PIB de primário e a meta do governo central em ${L.format("+.2f")(mt[3])}%. As duas não medem a mesma coisa (setor público consolidado contra governo central), mas a distância mostra quanto o mercado duvida da meta. Para ${EX.anos[1]}: Focus ${fp[4] == null ? "–" : L.format("+.2f")(fp[4])}% e meta ${mt[4] == null ? "–" : L.format("+.2f")(mt[4])}%.`,
    );
  explica(
    s,
    "compare só linhas com a mesma abrangência; a coluna Abrangência diz qual é. Diferença entre a meta e as projeções de mercado = dúvida sobre o cumprimento. As revisões mostram a direção: projeções piorando mês após mês são sinal mais forte que o nível de um mês só.",
    "as expectativas fiscais entram no preço dos juros longos e do câmbio antes de os números saírem; acompanhar as revisões ajuda a antecipar mudanças de prêmio.",
  );
}

// Gastos tributários.
function pfRenuncias({}) {
  // ---------------------------------------------------------- 5. renúncias
  const RN = PF.renuncias;
  if (!(RN && RN.linhas && RN.linhas.length)) return;
  const s = secao(
    "Gastos tributários (renúncias de receita)",
    "Estimativa da Receita Federal do que deixa de ser arrecadado com isenções, reduções e regimes especiais (Demonstrativo dos Gastos Tributários): bases efetivas, com valores realizados e projeções, e a previsão que acompanha o projeto de lei orçamentária (PLOA). São estimativas, não receitas perdidas com certeza: sem o benefício, parte da atividade não existiria.",
  );
  const ix = (c) => RN.colunas.indexOf(c);
  tabela(
    s,
    ["Relatório", "Ano", "Tipo", "R$ bilhões", "% do PIB", "% da arrecadação"],
    RN.linhas.map((r) => [
      r[0],
      String(Math.round(r[1])),
      r[ix("tipo")],
      r[ix("gasto_rs_bi")] == null ? "–" : f1(r[ix("gasto_rs_bi")]),
      r[ix("gt_pib_pct")] == null ? "–" : f2(r[ix("gt_pib_pct")]),
      r[ix("gt_arrecadacao_pct")] == null ? "–" : f1(r[ix("gt_arrecadacao_pct")]),
    ]),
  );
  const ul = RN.linhas[RN.linhas.length - 1];
  leitura(
    s,
    `Na estimativa mais recente (${ul[0]}), os gastos tributários de ${Math.round(ul[1])} somam ${pfBi(ul[ix("gasto_rs_bi")])}, ou ${f2(ul[ix("gt_pib_pct")])}% do PIB.`,
  );
  explica(
    s,
    "cada relatório refaz as estimativas, então compare anos dentro do mesmo relatório. Bases efetivas usam dados realizados; a PLOA é previsão.",
    "renúncia é uma forma de gasto que não aparece na despesa: reduzir benefícios é uma das fontes de receita mais discutidas nos ajustes fiscais.",
  );
}

// Entenda as estatísticas fiscais.
function pfEntenda({d, CF, dbgg, cu}) {
  // ---------------------------------------------------------- 6. educação, fontes e referências
  if (!(CF.entenda || []).length) return;
  const sEd = secao(
    "Entenda as estatísticas fiscais",
    "Dez conceitos para ler as abas fiscais. Abra cada um para ver a explicação e um exemplo numérico. Os exemplos usam números redondos, não projeções.",
  );
  CF.entenda.forEach((t) =>
    sEd.appendChild(
      el(
        "details",
        {class: "explica"},
        el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
        el("p", {text: t.texto}),
        t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
      ),
    ),
  );
  if ((CF.notas || {}).limite) sEd.appendChild(el("p", {class: "nota", text: CF.notas.limite}));
  if (cu || dbgg) {
    // exemplo com os números do dia: decomposição de um ano com a dívida e o custo mais recentes
    const dd = dbgg ? dbgg.y : 80,
      i = cu ? cu.y : 12,
      foc = (ind) => {
        const a = +d.slice(0, 4) + 1,
          r = FIS.focus.filter((x) => x.indicador === ind && x.ano === a && x.data <= d).pop();
        return r ? r.mediana : null;
      },
      gg = foc("PIB Total") ?? 2,
      pp = foc("IPCA") ?? 3.5,
      G = (1 + gg / 100) * (1 + pp / 100),
      pst = (dd * (1 + i / 100 - G)) / G;
    sEd.appendChild(
      el("p", {
        class: "nota",
        text: `Com os números mais recentes (dívida bruta de ${f1(dd)}% do PIB e custo médio da dívida em mercado de ${f2(i)}%) e o crescimento de ${f1(gg)}% e a inflação de ${f1(pp)}% que o Focus espera para ${+d.slice(0, 4) + 1}, o primário que estabiliza a dívida seria de ${f1(pst)}% do PIB. É uma conta ilustrativa: a DBGG inclui dívidas com custo diferente do da DPMFi, e o número muda bastante conforme o juro, o crescimento e a inflação usados (compare com a página Fiscal).`,
      }),
    );
  }
}

// Catálogo das fontes fiscais.
function pfFontes({CF}) {
  if ((CF.fontes || []).length) {
    const s = secao(
      "Catálogo das fontes fiscais",
      "Todas as fontes usadas nas abas fiscais, com o que trazem e a situação no projeto. Fontes avaliadas e não integradas ficam listadas com o motivo.",
    );
    tabela(
      s,
      ["Fonte", "O que traz", "Situação", "Endereço"],
      CF.fontes.map((f) => [
        f.nome,
        f.conteudo + (f.motivo ? `. ${f.motivo}` : ""),
        f.status,
        el("a", {href: f.url, target: "_blank", rel: "noopener", text: f.url.replace(/^https:\/\//, "").slice(0, 48)}),
      ]),
    );
    if ((CF.referencias || []).length)
      s.appendChild(
        el(
          "div",
          {},
          el("p", {}, el("b", {text: "Referências"})),
          el(
            "ul",
            {},
            ...CF.referencias.map((r) => {
              const m = /^(.*?)\s*(https:\/\/\S+)$/.exec(r);
              return el("li", {}, m ? m[1] + " " : r, m ? el("a", {href: m[2], target: "_blank", rel: "noopener", text: m[2]}) : null);
            }),
          ),
        ),
      );
    recolherSecao(s, "Ver as fontes e referências");
  }
  icones();
}
