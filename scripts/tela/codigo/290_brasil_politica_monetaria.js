// ---------------- página Brasil, aba Política monetária: a ordem das seções

// ============================================================ visão Política monetária (scripts/contas/politica_monetaria.py, etapa 04)
const PM = D.pm || {};
const fPMs = L.format("+.2f"),
  fPM1 = L.format(",.1f"),
  fPMi = L.format(",.0f");
const pmPct = (v, k = 2) => (v == null ? "–" : L.format(`.${k}f`)(v) + "%");
const pmPP = (v, k = 2) => (v == null ? "–" : L.format(`+.${k}f`)(v) + " p.p.");
const pmBps = (v) => (v == null ? "–" : L.format("+,.0f")(v) + " bps");
const pmSer = (pares) => (pares || []).filter((p) => p[1] != null).map(([dd, v]) => ({x: pData(dd), y: v}));
const pmIso = d3.utcFormat("%Y-%m-%d");
function pmLinhas(g, series, opts = {}) {
  const todos = series.flatMap((s) => s.pts);
  linhas(
    g,
    Object.assign(
      {
        fx: d3.utcFormat("%Y"),
        fy: f1,
        fTip: (v) => f2(v),
        aria: opts.aria || "",
        series,
        H: 300,
        tituloTip: (xv) => fData(new Date(xv)),
        ticks: todos.length ? ticksAnos(pmIso(d3.min(todos, (p) => p.x)), pmIso(d3.max(todos, (p) => p.x))) : null,
      },
      opts,
    ),
  );
}
// Comparação de dois textos: frases novas (sublinhadas), removidas (riscadas) e alteradas (só as palavras trocadas marcadas).
function pmDiff(caixa, cmp) {
  caixa.replaceChildren();
  (cmp.blocos || []).forEach((b) => {
    if (b.tipo === "igual") {
      caixa.appendChild(
        el("p", {class: "pm-igual", text: `(${b.n} ${b.n === 1 ? "frase igual" : "frases iguais"} ao documento anterior)`}),
      );
      return;
    }
    if (b.tipo === "nova") {
      caixa.appendChild(el("p", {}, el("ins", {text: b.texto})));
      return;
    }
    if (b.tipo === "removida") {
      caixa.appendChild(el("p", {}, el("del", {text: b.texto})));
      return;
    }
    const p = el("p");
    b.palavras.forEach(([t, txt], i) => {
      if (i) p.appendChild(document.createTextNode(" "));
      p.appendChild(t === "=" ? document.createTextNode(txt) : el(t === "+" ? "ins" : "del", {text: txt}));
    });
    caixa.appendChild(p);
  });
}
// Crédito das famílias, swap cambial e Focus por grupo (dados de scripts/contas/extra_painel.py).
function pmFamilias(est) {
  const F = (PM.extra || {}).familias;
  if (!F) return;
  const s = secao(
    "Famílias: dívida, parcela da renda e juros do crédito livre",
    "Parcela da renda comprometida com o serviço da dívida (SGS 29034), dívida em relação à renda de 12 meses, com e sem crédito imobiliário (SGS 29037 e 29038), e taxa média do crédito livre para pessoas físicas e empresas (SGS 20740 e 20718). Banco Central, mensal.",
  );
  erGrafico(
    s,
    est,
    "famRenda",
    [
      {nome: "Renda comprometida", cor: COR[0], largura: 2.5, pts: erSer(F, "comprometimento")},
      {nome: "Endividamento", cor: COR[1], pts: erSer(F, "endividamento")},
      {nome: "Endividamento sem imóvel", cor: COR[2], tracejada: true, pts: erSer(F, "sem_imobiliario")},
    ],
    {aria: "Dívida das famílias em relação à renda", fTip: (v) => f2(v) + "%"},
    "10",
  );
  s.appendChild(el("p", {class: "sub", text: "Juros do crédito livre, % ao ano"}));
  erGrafico(
    s,
    est,
    "famJuros",
    [
      {nome: "Pessoas físicas", cor: COR[3], pts: erSer(F, "juros_pf")},
      {nome: "Empresas", cor: COR[4], pts: erSer(F, "juros_pj")},
    ],
    {aria: "Juros do crédito livre", fTip: (v) => f1(v) + "%"},
    "10",
  );
  const c = erSer(F, "comprometimento"),
    u = erUlt(c),
    pf = erUlt(erSer(F, "juros_pf"));
  if (u) {
    const max = Math.max(...c.map((p) => p.y)),
      ano = c.find((p) => p.d === `${+u.d.slice(0, 4) - 1}${u.d.slice(4)}`);
    leitura(
      s,
      `Em ${mesAno(u.d)}, as famílias gastavam ${erPct(u.y)} da renda com dívidas${ano ? `, ${u.y >= ano.y ? "alta" : "queda"} de ${erN(Math.abs(u.y - ano.y), 2)} ponto em 12 meses` : ""}${u.y >= max ? ", o maior valor da série" : `; o maior valor da série é ${erPct(max)}`}.${pf ? ` O crédito livre custava ${erPct(pf.y, 1)} ao ano para pessoas físicas em ${mesAno(pf.d)}.` : ""}`,
    );
  }
  explica(
    s,
    "a parcela comprometida mede o aperto do mês (juros e amortização sobre a renda); o endividamento mede o estoque. O crédito livre é o de taxa negociada entre banco e cliente, onde a Selic chega mais rápido.",
    "renda comprometida alta costuma anteceder mais atraso e menos consumo, o que afeta bancos, varejo e crédito privado.",
  );
}
function pmSwap(est) {
  const W = (PM.extra || {}).swap;
  if (!W) return;
  const s = secao(
    "Swap cambial e linhas de dólar do Banco Central",
    "Valor em aberto dos contratos de swap cambial (SGS 29723) e saldo das linhas de dólar com compromisso de recompra (SGS 29722), em US$ bilhões, diários. O cronograma de vencimentos não entra: o BC não oferece mais um arquivo aberto para ele.",
  );
  erGrafico(
    s,
    est,
    "swap",
    [
      {nome: "Swap cambial", cor: COR[0], largura: 2.5, pts: erSer(W, "swap")},
      {nome: "Linhas com recompra", cor: COR[1], pts: erSer(W, "linhas")},
    ],
    {aria: "Swap cambial e linhas de dólar", fTip: (v) => "US$ " + f1(v) + " bi", zero: true},
    "10",
  );
  const p = erSer(W, "swap"),
    u = erUlt(p),
    l = u && erSer(W, "linhas").find((x) => x.d === u.d);
  if (u) {
    const ref = d3.utcYear.offset(u.x, -1),
      a = p.filter((x) => x.x <= ref).slice(-1)[0];
    leitura(
      s,
      `Em ${fd(u.d)}, o BC tinha US$ ${erN(u.y, 1)} bilhões em swaps cambiais${a ? ` (US$ ${erN(a.y, 1)} bilhões um ano antes)` : ""}${l ? ` e US$ ${erN(l.y, 1)} bilhões em linhas com recompra` : ""}.`,
    );
  }
  explica(
    s,
    "no swap cambial o BC paga a variação do dólar e recebe juros: equivale a vender proteção em dólar sem gastar reservas. Nas linhas com recompra ele entrega dólares e os recebe de volta na data combinada.",
    "o estoque mostra quanta proteção o mercado tem do BC e quanto precisa ser rolado; reduzir o estoque retira proteção e pode pressionar o real.",
  );
}
function pmFocusGrupos(est) {
  const F = (PM.extra || {}).focus;
  if (!F || !(F.tabela || []).length) return;
  const s = secao(
    "Focus: preços por grupo, desocupação e contas externas",
    `Medianas do Focus de ${fd(F.data)} (API Olinda do Banco Central) para o ano corrente e o seguinte, comparadas com ${fd(F.antes)}, quatro semanas antes. Preços e desocupação em %; contas externas em US$ bilhões.`,
  );
  tabela(
    s,
    ["Indicador", "Unidade", "Ano", "Mediana", "4 semanas antes", "Mudança", "Respondentes"],
    F.tabela.map((r) => [
      r.indicador,
      r.unidade,
      String(r.ano),
      erN(r.mediana, 2),
      r.antes == null ? "–" : erN(r.antes, 2),
      r.antes == null ? "–" : fPMs(r.mediana - r.antes),
      r.respondentes == null ? "–" : String(r.respondentes),
    ]),
  );
  const nomes = Object.keys(F.series || {});
  if (nomes.length) {
    if (!nomes.includes(est.grupo)) est.grupo = nomes[0];
    const box = el("div");
    const des = () => {
      box.replaceChildren();
      box.appendChild(el("p", {class: "sub", text: `Mediana para ${F.ano_serie}, semanal (${F.unidades[est.grupo]})`}));
      const g = el("div", {class: "grafico"});
      box.appendChild(g);
      pmLinhas(g, [{nome: est.grupo, cor: COR[0], pts: pmSer(F.series[est.grupo])}], {aria: "Expectativa do Focus: " + est.grupo, H: 260});
    };
    selectEm(
      s,
      "Gráfico",
      nomes.map((n) => [n, n]),
      est.grupo,
      (v) => {
        est.grupo = v;
        des();
      },
    );
    s.appendChild(box);
    des();
  }
  const sv = F.tabela.find((r) => r.indicador === "IPCA Serviços" && r.ano === F.ano_serie);
  if (sv)
    leitura(
      s,
      `O mercado espera IPCA de serviços em ${erPct(sv.mediana)} em ${sv.ano}${sv.antes != null ? (Math.abs(sv.mediana - sv.antes) < 0.05 ? ", praticamente sem mudança em quatro semanas" : `, ${sv.mediana > sv.antes ? "acima" : "abaixo"} dos ${erPct(sv.antes)} de quatro semanas antes`) : ""}.`,
    );
  explica(
    s,
    "o IPCA se divide em preços livres e administrados; serviços são a parte dos livres que mais responde ao aquecimento do mercado de trabalho. Nas contas externas, conta corrente negativa é coberta por investimento e dívida vindos de fora.",
    "serviços são o que o Copom mais observa para saber se a inflação está perdendo força; as contas externas ajudam a avaliar a dependência de capital estrangeiro e o risco para o câmbio.",
  );
}
// Escolhas do leitor e blocos de dados que mais de uma seção da aba usa.
function pmComum(d) {
  const est =
    ESTADO.pm ||
    (ESTADO.pm = {
      ind: "IPCA",
      ano: null,
      com: null,
      ata: null,
      h: "1",
      neutro: null,
      pinf: null,
      phi: null,
      fonteHiato: "hp",
      no: "selic",
      var: "taxa_credito",
      liq: "nivel",
    });
  const IND = PM.indicadores || {},
    JR = PM.juro_real || {},
    EX = PM.expectativas || {},
    CP = PM.copom || {};
  if (!IND.selic_meta) {
    const s0 = secao("Política monetária", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados de política monetária nesta versão da página.");
    return null;
  }
  const U = IND.ultimos || {},
    ultC = (CP.historico || []).slice(-1)[0],
    prox = (CP.futuras || [])[0];
  return {d, est, IND, JR, EX, CP, U, ultC, prox};
}

function visaoPoliticaMonetaria(d) {
  const comum = pmComum(d);
  if (!comum) return;
  const {est} = comum;
  pmCartoes(comum);
  pmHoje(comum);
  pmJuroNeutro(comum);
  pmLiquidez(comum);
  pmCredito(comum);

  pmFamilias(est);
  pmSwap(est);
  pmExpectativas(comum);
  pmCopom(comum);
  pmTaylorInterativa(comum);
  pmTransmissao(comum);
  pmEstudoCiclos(comum);
  pmImpactos(comum);
  pmEntenda(comum);
  icones();
}

// Cartões do alto da aba.
function pmCartoes({IND, JR, U, ultC, prox}) {
  cartoes([
    {
      rot: "Selic meta",
      val: pmPct(U.selic_meta && U.selic_meta.valor),
      var: ultC
        ? `${ultC.var_bps ? (ultC.var_bps > 0 ? "alta" : "corte") + " de " + Math.abs(ultC.var_bps) + " bps" : "mantida"} em ${fd(ultC.data)}`
        : "",
      serie: (IND.selic_meta || []).slice(-104).map((p) => p[1]),
    },
    {
      rot: "Selic efetiva",
      val: pmPct(U.selic_efetiva && U.selic_efetiva.valor),
      var: U.selic_efetiva ? `taxa média das operações compromissadas de 1 dia, ${fd(U.selic_efetiva.data)}` : "",
    },
    {rot: "CDI", val: pmPct(U.cdi && U.cdi.valor), var: U.cdi ? `taxa dos depósitos interbancários, ${fd(U.cdi.data)}` : ""},
    {
      rot: "Juro real ex-ante",
      val: pmPct(JR.ultimo_exante),
      var:
        JR.ultimo_neutro_focus != null
          ? `contra ${pmPct(JR.ultimo_neutro_focus)} de juro real de longo prazo no Focus`
          : "Selic meta ÷ IPCA esperado em 12 meses",
    },
    {
      rot: "Próxima reunião do Copom",
      val: prox ? fd(prox) : "–",
      var: prox ? "calendário oficial do Banco Central" : "calendário não publicado",
    },
  ]);
}
