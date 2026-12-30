// ============================================================ visão Fiscal (página fiscal.html)
const FI = D.fiscal || {};
const FIS = {
  mensal: tabObj(FI.mensal),
  diario: tabObj(FI.diario),
  indices: tabObj(FI.indices),
  focus: tabObj(FI.focus),
  leiloes: tabObj(FI.leiloes),
  premio: tabObj(FI.premio_ntnb),
  lft: tabObj(FI.lft),
};
const FCFG = FI.cfg || {};
ESTADO.fiscal = {conta: {}, merc: {}, dom: {}, div: {}, leil: {}, idx: {}, focus: {}, sim: {}, dec: {}, prem: {}, qual: {}, selic: {}};
// séries {data, v} a partir das tabelas mensal (mes) e diária (data)
const fM = (c) => FIS.mensal.filter((r) => r[c] != null).map((r) => ({data: r.mes, v: r[c]}));
const fD = (c) => FIS.diario.filter((r) => r[c] != null).map((r) => ({data: r.data, v: r[c]}));
const fFocus = (ind, a) => FIS.focus.filter((r) => r.indicador === ind && r.ano === a).map((r) => ({data: r.data, v: r.mediana}));
const pctRank = (hist, v) => (hist.length ? (hist.filter((x) => x <= v).length / hist.length) * 100 : null);

function visaoFiscal(d) {
  const ano = +d.slice(0, 4),
    EF = ESTADO.fiscal;
  const ult = (rows) => ateData(rows, d);
  // a estatística fiscal de um mês só sai no fim do mês seguinte: numa data passada vale a que já estava publicada (dois meses antes)
  const hojeFis = (FIS.diario[FIS.diario.length - 1] || {data: ""}).data;
  const publicado = (rows, x) =>
    x >= hojeFis ? rows[rows.length - 1] || null : ateData(rows, menosDias(x.slice(0, 7) + "-01", 35).slice(0, 7) + "-01");
  const ultM = (c) => publicado(fM(c), d),
    ultD = (c) => ult(fD(c));
  const umAnoAntes = (rows, r) => (r ? ateData(rows, menosDias(r.data, 365)) : null);
  const fpp = (v) => (v == null ? "–" : L.format("+.1f")(v));
  const fp1 = (v) => (v == null ? "–" : f1(v) + "%");
  const ateMes = (r) => (r ? mesAno(r.data) : "");
  const focusUlt = (ind, a) => ult(fFocus(ind, a));

  // ---------------- cartões
  const cs = [];
  const db = ultM("dbgg"),
    pr = ultM("prim12"),
    pe = ultM("p_estab"),
    r10 = ultD("real10"),
    pm = ultD("premio_real"),
    be = ultD("be10");
  if (db) {
    const a = umAnoAntes(fM("dbgg"), db);
    cs.push({
      rot: `Dívida bruta – ${ateMes(db)}`,
      val: f1(db.v) + "% PIB",
      var: a ? `${fpp(db.v - a.v)} p.p. em 12 meses` : "",
      serie: fM("dbgg")
        .slice(-36)
        .map((o) => o.v),
    });
  }
  if (pr)
    cs.push({
      rot: `Primário 12 meses – ${ateMes(pr)}`,
      val: L.format("+.2f")(pr.v) + "% PIB",
      var: pe ? `para estabilizar: ${L.format("+.1f")(pe.v)}% PIB` : "",
      serie: fM("prim12")
        .slice(-36)
        .map((o) => o.v),
    });
  if (r10)
    cs.push({
      rot: "Juro real NTN-B 10 anos",
      val: f2(r10.v) + "%",
      var: `neutro: ${f1(FCFG.juro_neutro_real || 5)}%`,
      serie: fD("real10")
        .slice(-60)
        .map((o) => o.v),
    });
  if (pm)
    cs.push({
      rot: "Prêmio real Brasil − EUA (10 anos)",
      val: f2(pm.v) + " p.p.",
      var: ultD("premio_real_med5a") ? `média de 5 anos: ${f2(ultD("premio_real_med5a").v)}` : "",
      serie: fD("premio_real")
        .slice(-60)
        .map((o) => o.v),
    });
  if (be)
    cs.push({
      rot: "Inflação implícita 10 anos",
      val: f2(be.v) + "%",
      var: `meta: ${f1(FCFG.meta_inflacao || 3)}%`,
      serie: fD("be10")
        .slice(-60)
        .map((o) => o.v),
    });
  cartoes(cs);

  // ---------------- termômetro
  // regras avaliadas numa data qualquer (para comparar com 3 meses antes e mostrar a direção)
  const sem = (v, verde, amarelo, maiorMelhor = false) =>
    v == null
      ? null
      : maiorMelhor
        ? v >= verde
          ? "verde"
          : v >= amarelo
            ? "amarelo"
            : "vermelho"
        : v <= verde
          ? "verde"
          : v <= amarelo
            ? "amarelo"
            : "vermelho";
  const IFI = FCFG.referencia_ifi || {};
  // dominância: correlação de 3 meses e para onde juro curto e dólar foram nesses 3 meses
  const domEm = (dx) => {
    const c = ateData(fD("corr_di1_dolar"), dx);
    if (!c) return null;
    const hist = fD("corr_di1_dolar")
        .filter((o) => o.data <= dx)
        .map((o) => o.v),
      p = pctRank(hist, c.v);
    const ini = menosDias(c.data, 91),
      a1 = ateData(fD("di1"), ini),
      b1 = ateData(fD("di1"), c.data),
      a2 = ateData(fD("ptax"), ini),
      b2 = ateData(fD("ptax"), c.data);
    const dDI = a1 && b1 ? b1.v - a1.v : null,
      dDol = a2 && b2 ? (b2.v / a2.v - 1) * 100 : null;
    const dir =
      dDI == null || dDol == null
        ? ""
        : dDI > 0 && dDol > 0
          ? "subindo juntos"
          : dDI < 0 && dDol < 0
            ? "caindo juntos"
            : "em direções opostas";
    const cor = p <= 50 ? "verde" : p <= 80 ? "amarelo" : dir === "subindo juntos" ? "vermelho" : "amarelo";
    return {data: c.data, v: c.v, p, dDI, dDol, dir, cor};
  };
  function regrasEm(dx) {
    // indicador mensal: três meses antes do último publicado (e não o que valia 91 dias atrás, que seria só um ou dois meses antes)
    const uM = (c) => {
        const u = ultM(c);
        return dx === d || !u ? u : ateData(fM(c), menosDias(u.data, 80).slice(0, 7) + "-01");
      },
      uD = (c) => ateData(fD(c), dx),
      fU = (ind, a) => ateData(fFocus(ind, a), dx);
    const out = [];
    // num = número comparável no tempo; maiorMelhor = sentido de melhora
    const add = (grupo, nome, r, num, fmt, ref, cor, maiorMelhor, comoLer = "") => {
      if (r) out.push({grupo, nome, data: r.data, num, val: fmt, ref, cor, maiorMelhor, comoLer});
    };
    const gp = uM("gap_prim");
    if (gp)
      add(
        "Fundamentos",
        "Primário contra o que estabiliza a dívida bruta (juros e PIB dos últimos 12 meses)",
        gp,
        gp.v,
        fpp(gp.v) + " p.p. do PIB",
        "verde ≥ 0; amarelo até −1",
        sem(gp.v, 0, -1, true),
        true,
        "Conta conjuntural: usa o juro efetivamente pago e o crescimento do PIB nos últimos 12 meses, por isso dá um número maior que o da IFI, que projeta juros caindo no longo prazo.",
      );
    const pr12 = uM("prim12");
    if (pr12 && IFI.primario_estabiliza != null)
      add(
        "Fundamentos",
        `Primário contra o que a IFI estima para estabilizar (${f1(IFI.primario_estabiliza)}% do PIB)`,
        pr12,
        pr12.v - IFI.primario_estabiliza,
        fpp(pr12.v - IFI.primario_estabiliza) + " p.p. do PIB",
        "verde ≥ 0; amarelo até −1",
        sem(pr12.v - IFI.primario_estabiliza, 0, -1, true),
        true,
        (IFI.fonte ? IFI.fonte + ". " : "") +
          "A IFI faz a conta para a dívida no nível do ano-base do relatório; com a dívida de hoje, maior, a mesma conta pede um pouco mais.",
      );
    const dv = uM("dbgg_var12");
    if (dv)
      add(
        "Fundamentos",
        "Dívida bruta: variação em 12 meses",
        dv,
        dv.v,
        fpp(dv.v) + " p.p. do PIB",
        "verde ≤ 0; amarelo até +2",
        sem(dv.v, 0, 2),
        false,
      );
    const a = +dx.slice(0, 4),
      f0 = fU("Dívida bruta do governo geral", a),
      f3 = fU("Dívida bruta do governo geral", a + 3);
    if (f0 && f3)
      add(
        "Fundamentos",
        `Focus: dívida bruta de ${a} a ${a + 3}`,
        f3,
        f3.v - f0.v,
        `${f1(f0.v)}% → ${f1(f3.v)}% (${fpp(f3.v - f0.v)} p.p.)`,
        "verde ≤ 0; amarelo até +3",
        sem(f3.v - f0.v, 0, 3),
        false,
      );
    const dr = uM("real12_despesa_total");
    if (dr)
      add(
        "Fundamentos",
        "Despesa do governo central: crescimento real em 12 meses",
        dr,
        dr.v,
        fpp(dr.v) + "%",
        "verde ≤ 2,5% (teto do arcabouço); amarelo até 4%",
        sem(dr.v, 2.5, 4),
        false,
      );
    const gm = uM("gap_meta");
    if (gm)
      add(
        "Fundamentos",
        "Primário do governo central contra o piso da meta do ano",
        gm,
        gm.v,
        fpp(gm.v) + " p.p. do PIB",
        "verde ≥ 0; amarelo até −0,5",
        sem(gm.v, 0, -0.5, true),
        true,
        "Sem descontar as deduções que a lei permite (como parte dos precatórios): é uma medida mais exigente que a oficial.",
      );
    const lv = uM("lft_var12");
    if (lv)
      add(
        "Fundamentos",
        "Dívida em LFT (Selic): variação em 12 meses",
        lv,
        lv.v,
        fpp(lv.v) + " p.p.",
        "verde ≤ 0; amarelo até +3",
        sem(lv.v, 0, 3),
        false,
      );
    const vv = uM("vence_var12");
    if (vv)
      add(
        "Fundamentos",
        "Dívida vencendo em 12 meses: variação em 12 meses",
        vv,
        vv.v,
        fpp(vv.v) + " p.p.",
        "verde ≤ 0; amarelo até +2",
        sem(vv.v, 0, 2),
        false,
      );
    const pmx = uD("premio_real"),
      pmd = uD("premio_real_med5a");
    if (pmx && pmd)
      add(
        "Mercado",
        "Prêmio real Brasil − EUA contra a média de 5 anos",
        pmx,
        pmx.v - pmd.v,
        `${f2(pmx.v)} p.p. (${fpp(pmx.v - pmd.v)} contra a média)`,
        "verde ≤ −0,25; amarelo até +0,5",
        sem(pmx.v - pmd.v, -0.25, 0.5),
        false,
      );
    const rn = uD("real10_neutro");
    if (rn)
      add(
        "Mercado",
        "Juro real de 10 anos acima do neutro",
        rn,
        rn.v,
        fpp(rn.v) + " p.p.",
        "verde ≤ 1; amarelo até 2",
        sem(rn.v, 1, 2),
        false,
      );
    const bx = uD("be10"),
      bmd = uD("be10_med5a");
    if (bx && bmd)
      add(
        "Mercado",
        "Inflação implícita de 10 anos contra a média de 5 anos",
        bx,
        bx.v - bmd.v,
        `${f2(bx.v)}% (${fpp(bx.v - bmd.v)} contra a média)`,
        "verde ≤ 0; amarelo até +0,5",
        sem(bx.v - bmd.v, 0, 0.5),
        false,
      );
    const dm = domEm(dx);
    if (dm)
      add(
        "Mercado",
        "O fiscal está mandando no preço? (juro curto × dólar)",
        dm,
        dm.v,
        `correlação ${f2(dm.v)}, acima de ${f1(dm.p)}% do histórico; em 3 meses, ${dm.dir} (DI 1 ano ${fBps(dm.dDI * 100)} bps, dólar ${fPct(dm.dDol)}%)`,
        "verde até a mediana do histórico; amarelo até 80% ou acima disso com juro e dólar caindo; vermelho acima de 80% com os dois subindo",
        dm.cor,
        false,
        "Correlação alta quer dizer que as notícias fiscais estão movendo juro e dólar juntos. Se os dois sobem, o mercado lê juro alto como risco de dívida (dominância fiscal); se os dois caem, é alívio fiscal.",
      );
    const crx = uD("cambio_residuo");
    if (crx)
      add(
        "Mercado",
        "Câmbio contra fundamentos (dólar acima do que o modelo explica)",
        crx,
        crx.v,
        fpp(crx.v) + "%",
        "verde ≤ 0; amarelo até +5%",
        sem(crx.v, 0, 5),
        false,
      );
    return out;
  }
  const regras = regrasEm(d);
  const antes = new Map(regrasEm(menosDias(d, 91)).map((r) => [r.nome.replace(/\d{4}/g, ""), r]));
  regras.forEach((r) => {
    const a = antes.get(r.nome.replace(/\d{4}/g, ""));
    if (!a || a.num == null || r.num == null) {
      r.dir = "–";
      return;
    }
    const delta = (r.num - a.num) * (r.maiorMelhor ? 1 : -1);
    r.dir = Math.abs(delta) < 0.05 ? "→ estável" : delta > 0 ? "↑ melhorando" : "↓ piorando";
  });
  const fdb0 = focusUlt("Dívida bruta do governo geral", ano),
    fdb3 = focusUlt("Dívida bruta do governo geral", ano + 3);
  const co = ultD("corr_di1_dolar");
  const cr = ultD("cambio_residuo");
  if (regras.length) {
    const s = secao(
      "Termômetro fiscal",
      "Cada indicador recebe verde, amarelo ou vermelho por regras fixas (coluna Regra). Fundamentos vêm do Banco Central e do Tesouro (mensais); mercado vem das curvas de juros, do dólar e dos títulos americanos (diários).",
    );
    explica(
      s,
      'verde = no bom caminho; amarelo = atenção; vermelho = em zona de risco. A coluna "Em 3 meses" mostra se o indicador melhorou ou piorou desde 3 meses antes, mesmo que a cor não tenha mudado. Os indicadores de mercado são comparados com o próprio histórico, porque o Brasil sempre paga algum prêmio.',
      "resume numa olhada se as contas públicas estão melhorando e se o mercado está cobrando mais ou menos por isso. É o que pesa nos juros longos e nas NTN-B.",
    );
    const cont = (g) => {
      const x = regras.filter((r) => r.grupo === g);
      return {
        v: x.filter((r) => r.cor === "verde").length,
        a: x.filter((r) => r.cor === "amarelo").length,
        r: x.filter((r) => r.cor === "vermelho").length,
        n: x.length,
      };
    };
    const cf = cont("Fundamentos"),
      cm = cont("Mercado");
    const tom = (c) => (c.r * 2 + c.a >= c.n ? "piorando" : c.v * 2 + c.a >= c.n * 1.5 ? "no bom caminho" : "mistos");
    const tf = tom(cf),
      tm = tom(cm);
    const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
    const contaCores = (c) =>
      [plural(c.v, "verde", "verdes"), plural(c.a, "amarelo", "amarelos"), plural(c.r, "vermelho", "vermelhos")].join(", ");
    leitura(
      s,
      `Fundamentos ${tf} (${contaCores(cf)}); mercado ${tm === "piorando" ? "cobrando mais prêmio" : tm === "no bom caminho" ? "tranquilo" : "dividido"} (${contaCores(cm)}).` +
        (tf === "piorando" && tm !== "piorando"
          ? " Os fundamentos pioram mais do que o mercado cobra: risco de alta nos juros longos se a percepção mudar."
          : tf !== "piorando" && tm === "piorando"
            ? " O mercado cobra mais do que os fundamentos justificam: as NTN-B longas podem estar baratas."
            : "") +
        ` Em relação a 3 meses atrás: ${regras.filter((r) => r.dir.startsWith("↑")).length} melhorando, ${regras.filter((r) => r.dir.startsWith("↓")).length} piorando e ${plural(regras.filter((r) => r.dir.startsWith("→")).length, "estável", "estáveis")}.`,
    );
    const COR_S = {verde: "#137E4B", amarelo: "#E29B03", vermelho: "#B43938"};
    const tb = el("tbody");
    regras.forEach((r) => {
      const bola = el("span", {
        style: `display:inline-block;width:12px;height:12px;border-radius:50%;background:${COR_S[r.cor] || "#AEBDCB"};vertical-align:-1px;margin-right:6px`,
      });
      const txt = "text-align:left;white-space:normal";
      const corDir = r.dir.startsWith("↑") ? "#137E4B" : r.dir.startsWith("↓") ? "#B43938" : "#586D81";
      tb.appendChild(
        el(
          "tr",
          {},
          el("td", {class: "t-bloco"}, bola, r.grupo),
          el("td", {class: "t-ind", text: r.nome + (r.comoLer ? " *" : ""), title: r.comoLer || "", style: txt + ";max-width:330px"}),
          el("td", {class: "t-val", text: r.val, style: txt + ";max-width:260px"}),
          el("td", {class: "t-dir", text: r.dir, style: `color:${corDir};font-weight:600`}),
          el("td", {
            class: "t-data",
            text: r.data.endsWith("-01") && FIS.mensal.some((m) => m.mes === r.data) ? mesAno(r.data) : fd(r.data),
          }),
          el("td", {class: "t-regra", text: r.ref, style: txt + ";max-width:240px"}),
        ),
      );
    });
    s.appendChild(
      el(
        "div",
        {class: "tabela-wrap"},
        el(
          "table",
          {class: "termo"},
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ["Bloco", "Indicador", "Valor", "Em 3 meses", "Dado de", "Regra"].map((c, i) =>
                el("th", [1, 2, 5].includes(i) ? {text: c, style: "text-align:left"} : {text: c}),
              ),
            ),
          ),
          tb,
        ),
      ),
    );
    const notas = regras.filter((r) => r.comoLer);
    if (notas.length) s.appendChild(el("p", {class: "sub nota", text: notas.map((r) => `* ${r.nome}: ${r.comoLer}`).join(" ")}));
  }

  // ---------------- fundamentos × mercado
  if (FIS.indices.length) {
    const s = secao(
      "Fundamentos × mercado (0 a 100)",
      "Cada índice é a média da posição de seus indicadores no próprio histórico desde 2010 (100 = o melhor já visto; 0 = o pior). Fundamentos: primário contra o que estabiliza, variação da dívida bruta, despesa real e peso da LFT. Mercado: prêmio real Brasil − EUA, juro real de 10 anos, inflação implícita de 10 anos, teste de dominância e câmbio contra fundamentos. Valores mensais.",
    );
    explica(
      s,
      "as duas linhas juntas mostram se o mercado está acompanhando os fundamentos. Linha do mercado bem abaixo da de fundamentos = o mercado está mais pessimista do que as contas justificam; o contrário = o mercado está otimista demais.",
      "a diferença entre as duas é onde está a oportunidade ou o risco para a renda fixa longa.",
    );
    const fi = ateData(
        FIS.indices.filter((r) => r.fundamentos != null),
        d.slice(0, 7) + "-01",
        "mes",
      ),
      mi = ateData(
        FIS.indices.filter((r) => r.mercado != null),
        d.slice(0, 7) + "-01",
        "mes",
      );
    if (fi && mi)
      leitura(
        s,
        `Fundamentos em ${f1(fi.fundamentos)} (${mesAno(fi.mes)}) e mercado em ${f1(mi.mercado)} (${mesAno(mi.mes)}), numa escala em que 50 é a mediana do histórico. ` +
          (Math.abs(fi.fundamentos - mi.mercado) < 10
            ? "Os dois andam juntos."
            : mi.mercado < fi.fundamentos
              ? "O mercado está mais pessimista que os fundamentos."
              : "O mercado está mais otimista que os fundamentos."),
      );
    blocoSeries(
      s,
      EF.idx,
      [
        [
          "i",
          "Índices",
          () => [
            {
              nome: "Fundamentos",
              cor: COR[0],
              rows: FIS.indices.filter((r) => r.fundamentos != null).map((r) => ({data: r.mes, v: r.fundamentos})),
            },
            {nome: "Mercado", cor: COR[1], rows: FIS.indices.filter((r) => r.mercado != null).map((r) => ({data: r.mes, v: r.mercado}))},
            {
              nome: "Mediana do histórico",
              cor: CINZA,
              tracejada: true,
              referencia: true,
              rows: FIS.indices.map((r) => ({data: r.mes, v: 50})),
            },
          ],
        ],
      ],
      d,
      {
        preset: "10 anos",
        mensal: true,
        fy: (v) => L.format(".0f")(v),
        fTip: (v) => f1(v),
        H: 280,
        aria: "Índices de fundamentos e mercado",
      },
    );
  }

  // ---------------- a conta fecha?
  if (FIS.mensal.length) {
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

  // ---------------- o que está fazendo a dívida subir
  if (fM("dec_juros").length) {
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

  // ---------------- qualidade do primário
  if (fM("prim_rtn_pib").length) {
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

  // ---------------- expectativas (Focus)
  if (FIS.focus.length) {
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

  // ---------------- Séries longas da FGV IBRE
  const FG = FI.fgv || {};
  if (FG.carga_total || FG.inv_governo_geral || FG.desp_total) {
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

  // ---------------- Brasil e outros emergentes (FMI)
  if ((FI.pares || []).length) {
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

  // ---------------- o mercado acredita?
  if (FIS.diario.length) {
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

  // ---------------- prêmio fiscal dentro da NTN-B
  if (FIS.premio.length) {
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

  // ---------------- dominância fiscal
  if (FIS.diario.length) {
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

  // ---------------- qualidade da dívida e leilões
  if (fM("pct_lft").length) {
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

  // ---------------- notícias
  const ultDia = FIS.diario.length ? FIS.diario[FIS.diario.length - 1].data : d;
  const NT = (FI.noticias || []).filter((n) => d >= ultDia || n.data <= d); // na data mais recente, inclui as notícias de hoje
  {
    const s = secao(
      "Notícias fiscais e a reação do mercado",
      "Manchetes dos feeds públicos da Agência Brasil (Economia), Agência Senado e Agência Câmara (Economia), filtradas por palavras-chave fiscais; o histórico começa em 08/12/2026 e cresce a cada dia. Reação: variação no pregão da notícia (depois das 17h, no pregão seguinte) do DI de 10 anos e da NTN-B de 10 anos, em pontos-base, e do dólar, em %.",
    );
    explica(
      s,
      "a reação no dia ajuda a separar o que é ruído do que o mercado considerou relevante. Atenção: no mesmo dia há outras notícias, então a variação não é causada só por aquela manchete.",
      "notícia que mexe nos juros longos mexe na marcação a mercado dos títulos longos.",
    );
    if (!NT.length) s.appendChild(el("p", {class: "vazio", text: "Sem notícias fiscais guardadas até esta data."}));
    else {
      const tb = el("tbody");
      NT.slice(0, 40).forEach((n) =>
        tb.appendChild(
          el(
            "tr",
            {},
            el("td", {text: fd(n.data)}),
            el("td", {text: n.fonte}),
            el(
              "td",
              {style: "white-space:normal;max-width:520px;text-align:left"},
              el("a", {href: n.link, target: "_blank", rel: "noopener", text: n.titulo}),
            ),
            el("td", {text: n.temas, style: "white-space:normal;text-align:left"}),
            el("td", {text: n.ddi10 == null ? "–" : fBps(n.ddi10)}),
            el("td", {text: n.dreal10 == null ? "–" : fBps(n.dreal10)}),
            el("td", {text: n.dptax == null ? "–" : fPct(n.dptax)}),
          ),
        ),
      );
      s.appendChild(
        el(
          "div",
          {class: "tabela-wrap"},
          el(
            "table",
            {},
            el(
              "thead",
              {},
              el(
                "tr",
                {},
                ["Data", "Fonte", "Manchete", "Tema", "DI 10a (bps)", "NTN-B 10a (bps)", "Dólar (%)"].map((c) => el("th", {text: c})),
              ),
            ),
            tb,
          ),
        ),
      );
    }
  }

  // ---------------- reação a eventos fiscais
  if ((FI.eventos || []).length) {
    const s = secao(
      "Como o mercado reage a eventos fiscais",
      "Variação entre o fechamento do pregão anterior ao evento e o 5º pregão a partir dele: DI de 10 anos e NTN-B de 10 anos em pontos-base, dólar (PTAX) em %. Relatórios bimestrais (dia 22 de mar, mai, jul, set e nov), projeto de LDO (15/04) e de Orçamento (31/08) pelas datas legais, que podem diferir alguns dias da divulgação; os outros eventos são escolhidos à mão. Desde 2016.",
    );
    explica(
      s,
      "a média mostra se, historicamente, aquele tipo de evento costuma trazer alívio (negativo) ou estresse (positivo). Numa janela de uma semana entram outras notícias, então o número de cada evento isolado é só indicativo; a média de vários eventos do mesmo tipo é mais confiável.",
      "ajuda a planejar compras e vendas de títulos em torno das datas fiscais do calendário.",
    );
    const E = FI.eventos.filter((e) => e.ate <= d);
    const tipos = Array.from(
      d3.group(E, (e) =>
        e.evento.startsWith("Relatório bimestral") || e.evento.startsWith("Projeto de") ? e.evento : "Eventos especiais",
      ),
    );
    tabela(
      s,
      [
        "Tipo de evento",
        "Vezes",
        "DI 10a – média (bps)",
        "DI 10a – mediana",
        "Vezes em que o DI subiu",
        "NTN-B 10a – média (bps)",
        "Dólar – média (%)",
      ],
      tipos.map(([t, g]) => [
        t,
        String(g.length),
        fBps(d3.mean(g, (e) => e.ddi10)),
        fBps(d3.median(g, (e) => e.ddi10)),
        `${g.filter((e) => e.ddi10 > 0).length} de ${g.length}`,
        fBps(d3.mean(g, (e) => e.dreal10)),
        fPct(d3.mean(g, (e) => e.dptax)),
      ]),
    );
    const ult = E.slice(-8).reverse();
    s.appendChild(el("p", {class: "resumo-tit", text: "Últimos eventos"}));
    tabela(
      s,
      ["Data", "Evento", "DI 10a (bps)", "NTN-B 10a (bps)", "Dólar (%)"],
      ult.map((e) => [
        fd(e.data),
        e.evento,
        fBps(e.ddi10),
        e.dreal10 == null ? "–" : fBps(e.dreal10),
        e.dptax == null ? "–" : fPct(e.dptax),
      ]),
    );
  }

  // ---------------- agenda fiscal
  {
    const s = secao(
      "Agenda fiscal",
      "Prazos previstos em lei e datas típicas de divulgação. Dia exato do Tesouro e do Banco Central: ver calendários oficiais.",
    );
    const itens = [];
    for (let a = ano; a <= ano + 1; a++) {
      [
        [3, 22, "Relatório de avaliação do 1º bimestre (bloqueios e contingenciamentos)"],
        [5, 22, "Relatório do 2º bimestre"],
        [7, 22, "Relatório do 3º bimestre"],
        [9, 22, "Relatório do 4º bimestre"],
        [11, 22, "Relatório do 5º bimestre"],
        [4, 15, "Projeto de Lei de Diretrizes Orçamentárias (metas fiscais dos próximos anos)"],
        [8, 31, "Projeto de Lei Orçamentária do ano seguinte"],
        [1, 31, "Plano Anual de Financiamento da dívida (data aproximada)"],
      ].forEach(([m, dd, t]) => itens.push({data: `${a}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`, t}));
      for (let m = 1; m <= 12; m++)
        itens.push({
          data: `${a}-${String(m).padStart(2, "0")}-28`,
          t: "Resultado do Tesouro Nacional e, nos primeiros dias do mês seguinte, estatísticas fiscais do Banco Central (data aproximada)",
        });
    }
    const prox = itens
      .filter((i) => i.data > d)
      .sort((x, y) => x.data.localeCompare(y.data))
      .slice(0, 8);
    tabela(
      s,
      ["Data (até)", "Evento"],
      prox.map((i) => [fd(i.data), i.t]),
    );
  }

  // ---------------- simulador da dívida
  {
    const s = secao(
      "Simulador da dívida bruta",
      'Projeção anual da dívida bruta em % do PIB: dívida do ano seguinte = dívida × (1 + custo nominal) ÷ [(1 + PIB real) × (1 + inflação)] − primário + ajuste estoque-fluxo. Base do Focus: dívida bruta mais recente (BCB), crescimento, inflação e primário que o Focus projeta para cada ano e, em cada um, o custo que leva a dívida ao número do Focus. Depois do último ano do Focus, vale a média dos três últimos. Os controles mostram a média de todos; mexer neles desloca o caminho inteiro. Em "Juros de hoje mantidos", o custo é o juro real pago nos últimos 12 meses, bem mais alto, repetido em todos os anos. Os cenários otimista e adverso são hipóteses de sensibilidade, não projeções. Ignora câmbio e operações do Banco Central fora do ajuste estoque-fluxo.',
    );
    explica(
      s,
      "arraste os controles ou escolha um cenário pronto. O número em destaque é o primário que, repetido em todos os anos, deixa a dívida no fim do horizonte igual à de hoje, com o custo, o crescimento e a inflação escolhidos. No meio do caminho ela pode passar desse nível. A tabela de sensibilidade mostra a dívida no fim do horizonte para custos e crescimentos um pouco diferentes, e a decomposição mostra quanto cada parte empurrou a dívida a cada ano.",
      "mostra quanto esforço fiscal falta, em % do PIB, para a dívida parar de subir: a principal pergunta por trás do prêmio dos juros longos. Não existe um nível de dívida que sirva de limite universal; o que pesa é a trajetória, o custo, o prazo e a credibilidade.",
    );
    const E = EF.sim,
      PFS = PF.sim || {},
      CEN = (PF.cfg || {}).cenarios || {};
    const fP = (a) => {
      const r = focusUlt("Resultado primário", a);
      return r ? r.v : null;
    };
    const fG = (a) => {
      const r = focusUlt("PIB Total", a);
      return r ? r.v : null;
    };
    const fI = (a) => {
      const r = focusUlt("IPCA", a);
      return r ? r.v : null;
    };
    // ponto de partida: do segundo semestre em diante, a dívida mais recente vale como a do ano; no primeiro, a de dezembro do ano anterior
    const anoDb = db ? +db.data.slice(0, 4) : ano,
      cheio = !db || +db.data.slice(5, 7) >= 7,
      ano0 = cheio ? anoDb : anoDb - 1;
    const db0 = cheio ? db : ateData(fM("dbgg"), `${ano0}-12-01`);
    const Gde = (o) => (1 + o.g / 100) * (1 + o.pi / 100);
    const realHoje = (ultM("i_real_bruta") || {v: 6}).v;
    // caminho do Focus: anos seguidos com dívida projetada; sem projeção de PIB, inflação ou primário no ano, vale a anterior
    const fD = (a) => {
      const r = focusUlt("Dívida bruta do governo geral", a);
      return r ? r.v : null;
    };
    let nF = 0;
    while (nF < 10 && fD(ano0 + nF + 1) != null) nF++;
    const divFocus = nF > 0,
      noAno = (f, k, pad) => {
        for (let j = k; j > 0; j--) {
          const v = f(ano0 + j);
          if (v != null) return v;
        }
        return pad;
      };
    const FOC = d3.range(1, (nF || 3) + 1).map((k) => ({g: noAno(fG, k, 2), pi: noAno(fI, k, 3.5), p: noAno(fP, k, 0)}));
    const iniciais = () => {
      const o = {d0: db0 ? +db0.v.toFixed(1) : 80, camR: true, camP: true};
      o.g = +d3.mean(FOC, (x) => x.g).toFixed(1);
      o.pi = +d3.mean(FOC, (x) => x.pi).toFixed(1);
      o.p = [0, 1, 2].map((k) => +FOC[Math.min(k, FOC.length - 1)].p.toFixed(2));
      o.pLongo = +(d3.mean(FOC.slice(3), (x) => x.p) ?? o.p[2]).toFixed(2);
      o.sfa = 0;
      // juro real de cada ano: o que leva a dívida de um número do Focus ao seguinte, com o PIB e o primário dele
      FOC.forEach((x, k) => {
        x.r = divFocus ? (((fD(ano0 + k + 1) + x.p) * (1 + x.g / 100)) / (k ? fD(ano0 + k) : o.d0) - 1) * 100 : realHoje;
      });
      o.i = +(((1 + d3.mean(FOC, (x) => x.r) / 100) * (1 + o.pi / 100) - 1) * 100).toFixed(2);
      o.flut = PFS.pct_flutuante != null ? +PFS.pct_flutuante.toFixed(0) : 45;
      o.choque = 0;
      o.h = 10;
      return o;
    };
    const I0 = iniciais();
    const CAMPOS = ["d0", "i", "g", "pi", "p", "pLongo", "sfa", "flut", "choque", "h", "camR", "camP"];
    const copia = (o) => Object.fromEntries(CAMPOS.map((k) => [k, Array.isArray(o[k]) ? o[k].slice() : o[k]]));
    const aplicar = (o) => Object.assign(E, copia(o));
    if (E.ref !== d || E.i == null) {
      E.ref = d;
      aplicar(I0);
      E.cen = "focus";
    }
    const iEf = (o) => o.i + (o.flut / 100) * o.choque; // custo efetivo: choque na Selic repassado à parte flutuante
    // primário que, repetido todo ano, deixa a dívida do fim do horizonte igual à inicial (a dívida final é uma reta no primário)
    const pEstDe = (o) => {
      const fim = (p) => traj({...copia(o), p: [p, p, p], pLongo: p, camP: false}).at(-1).v;
      return (fim(0) - o.d0) / (fim(0) - fim(1));
    };
    const rReal = (o) => ((1 + iEf(o) / 100) / (1 + o.pi / 100) - 1) * 100;
    // hipóteses do ano k: os controles mais o que o Focus se afasta da própria média naquele ano;
    // depois do último ano do Focus, a média dos três últimos (a média de todos traria de volta o juro alto do começo)
    const FIM = Object.fromEntries(["g", "pi", "r", "p"].map((c) => [c, d3.mean(FOC.slice(-3), (x) => x[c])]));
    const noK = (o, k) => {
      const x = (divFocus && (FOC[k - 1] || FIM)) || {g: I0.g, pi: I0.pi, r: rReal(I0), p: k <= 3 ? I0.p[k - 1] : I0.pLongo};
      const g = o.g + x.g - I0.g,
        pi = o.pi + x.pi - I0.pi,
        r = rReal(o) + (o.camR ? x.r - rReal(I0) : 0);
      return {
        g,
        pi,
        i: ((1 + r / 100) * (1 + pi / 100) - 1) * 100,
        p: (k <= 3 ? o.p[k - 1] : o.pLongo) + (o.camP ? x.p - (k <= 3 ? I0.p[k - 1] : I0.pLongo) : 0),
      };
    };
    const deR = (o, r) => +(((1 + r / 100) * (1 + o.pi / 100) - 1) * 100).toFixed(2); // juro real → custo nominal
    const cenDelta = (c) => () => ({
      ...copia(I0),
      g: +(I0.g + (c.pib_real_pp || 0)).toFixed(1),
      i: +(I0.i + (c.custo_pp || 0)).toFixed(1),
      p: I0.p.map((v) => +(v + (c.primario_pp || 0)).toFixed(2)),
      pLongo: +(I0.pLongo + (c.primario_pp || 0)).toFixed(2),
    });
    const controles = [];
    const CENARIOS = [
      ["focus", divFocus ? "Base do Focus" : "Base", () => copia(I0)],
      ...(divFocus ? [["hoje", "Juros de hoje mantidos", () => ({...copia(I0), i: deR(I0, realHoje), camR: false})]] : []),
      ...(CEN.otimista ? [["otimista", CEN.otimista.nome || "Otimista", cenDelta(CEN.otimista)]] : []),
      ...(CEN.adverso ? [["adverso", CEN.adverso.nome || "Adverso", cenDelta(CEN.adverso)]] : []),
      ...(r10 ? [["ntnb", "Juro real da NTN-B 10 anos", () => ({...copia(I0), i: deR(I0, r10.v), camR: false})]] : []),
      ["juro2", "Juro real 2 p.p. maior", () => ({...copia(I0), i: deR(I0, ((1 + I0.i / 100) / (1 + I0.pi / 100) - 1) * 100 + 2)})],
      ...(IFI.primario_estabiliza != null
        ? [
            [
              "ifi",
              `Primário da IFI (${f1(IFI.primario_estabiliza)}%)`,
              () => ({...copia(I0), p: [0, 1, 2].map(() => IFI.primario_estabiliza), pLongo: IFI.primario_estabiliza, camP: false}),
            ],
          ]
        : []),
      [
        "gradual",
        "Ajuste de 0,5 p.p. por ano",
        () => ({...copia(I0), p: [0, 1, 2].map((k) => +(I0.p[0] + 0.5 * k).toFixed(2)), pLongo: +(I0.p[0] + 1.5).toFixed(2), camP: false}),
      ],
      [
        "estavel",
        "Primário que estabiliza",
        () => {
          const pe = +pEstDe(I0).toFixed(2);
          return {...copia(I0), p: [pe, pe, pe], pLongo: pe, camP: false};
        },
      ],
    ];
    const botoesCen = CENARIOS.map(([id, t, f]) => {
      const bt = el("button", {type: "button", class: "opcao", text: t});
      bt.onclick = () => {
        aplicar(f());
        E.cen = id;
        controles.forEach((ler) => ler());
        pintarCen();
        desenhar();
      };
      return [id, bt];
    });
    const btPers = el("button", {
      type: "button",
      class: "opcao",
      text: "Personalizado",
      title: "Ativado quando você mexe em qualquer controle",
    });
    btPers.disabled = true;
    const pintarCen = () => {
      botoesCen.forEach(([id, bt]) => bt.setAttribute("aria-pressed", E.cen === id ? "true" : "false"));
      btPers.setAttribute("aria-pressed", E.cen ? "false" : "true");
    };
    const LIM = {
      d0: [30, 150, 0.1],
      i: [0, 25, 0.1],
      g: [-3, 6, 0.1],
      pi: [0, 12, 0.1],
      p: [-4, 6, 0.1],
      pLongo: [-4, 6, 0.1],
      sfa: [-3, 3, 0.1],
      flut: [0, 100, 1],
      choque: [-5, 5, 0.25],
      h: [5, 30, 1],
    };
    const campo = (rot, k, idx) => {
      const [mi, ma, pa] = LIM[k],
        val = () => (idx == null ? E[k] : E[k][idx]),
        id = `sim-${k}${idx == null ? "" : idx}`;
      const r = el("input", {type: "range", id, min: String(mi), max: String(ma), step: String(pa)});
      const nu = el("input", {
        type: "number",
        min: String(mi),
        max: String(ma),
        step: String(pa),
        inputmode: "decimal",
        "aria-label": rot + ", valor exato",
      });
      const por = (v) => {
        if (idx == null) E[k] = v;
        else E[k][idx] = v;
        E.cen = null;
        pintarCen();
        desenhar();
      };
      r.oninput = () => {
        const v = +r.value;
        nu.value = String(v);
        por(v);
      };
      nu.oninput = () => {
        const v = parseFloat(String(nu.value).replace(",", "."));
        if (!isNaN(v)) {
          r.value = String(v);
          por(v);
        }
      };
      const ler = () => {
        r.value = String(val());
        nu.value = String(val());
      };
      ler();
      controles.push(ler);
      return el("div", {class: "campo-sim"}, el("label", {for: id, text: rot}), el("div", {class: "cs-ctl"}, r, nu));
    };
    s.appendChild(el("div", {class: "sim-cen"}, el("span", {text: "Cenários prontos:"}), ...botoesCen.map(([, bt]) => bt), btPers));
    s.appendChild(
      el(
        "div",
        {class: "sim-campos"},
        campo("Dívida inicial (% do PIB)", "d0"),
        campo("Custo nominal da dívida (média, % a.a.)", "i"),
        campo("PIB real (média, % a.a.)", "g"),
        campo("Inflação, deflator (média, % a.a.)", "pi"),
        campo(`Primário ${ano0 + 1} (% do PIB)`, "p", 0),
        campo(`Primário ${ano0 + 2} (% do PIB)`, "p", 1),
        campo(`Primário ${ano0 + 3} (% do PIB)`, "p", 2),
        campo("Primário depois (média, % do PIB)", "pLongo"),
        campo("Ajuste estoque-fluxo (p.p. do PIB por ano)", "sfa"),
        campo("Dívida atrelada à Selic (%)", "flut"),
        campo("Choque na Selic (p.p.)", "choque"),
        campo("Horizonte (anos)", "h"),
      ),
    );
    s.appendChild(
      el("p", {
        class: "nota",
        text: `Composição: ${PFS.pct_flutuante != null ? `${f1(PFS.pct_flutuante)}% da Dívida Pública Federal estava em taxa flutuante (LFT e afins) no último Relatório Mensal da Dívida` : "sem dado do Relatório Mensal da Dívida nesta versão; valor inicial de 45%"}. O choque na Selic entra só nessa parte do custo, de uma vez (na prática o repasse é gradual, conforme a dívida é refinanciada). A inflação deve ser a do deflator do PIB; o Focus só traz o IPCA, usado aqui como aproximação.`,
      }),
    );
    pintarCen();
    const destaque = el("div", {class: "leitura"}),
      leg = el("div"),
      g = el("div", {class: "grafico"}),
      tw = el("div"),
      ts = el("div"),
      td = el("div");
    s.append(
      destaque,
      leg,
      g,
      tw,
      el("p", {
        class: "sub",
        text: "Sensibilidade: dívida no fim do horizonte (% do PIB) com custo e crescimento diferentes dos escolhidos",
      }),
      ts,
      el("p", {class: "sub", text: "Decomposição ano a ano (pontos percentuais do PIB)"}),
      td,
    );
    const traj = (o) => {
      const pts = [{a: ano0, v: o.d0, dec: null}];
      for (let k = 1; k <= o.h; k++) {
        const dv = pts[k - 1].v,
          x = noK(o, k),
          G = Gde(x);
        const dec = {
          juros: (dv * (x.i / 100)) / G,
          inflacao: (-dv * (x.pi / 100) * (1 + x.g / 100)) / G,
          crescimento: (-dv * (x.g / 100)) / G,
          primario: -x.p,
          ajuste: o.sfa,
        };
        dec.total = dec.juros + dec.inflacao + dec.crescimento + dec.primario + dec.ajuste;
        pts.push({a: ano0 + k, v: dv + dec.total, dec});
      }
      return pts;
    };
    function desenhar() {
      const pts = traj(E),
        base = traj({...copia(I0), h: E.h}),
        pEst = pEstDe(E),
        fim = pts[pts.length - 1];
      const mudou = JSON.stringify(copia(E)) !== JSON.stringify({...copia(I0), h: E.h});
      destaque.replaceChildren(
        el("b", {text: "Resultado: "}),
        `com custo nominal médio de ${f1(iEf(E))}% (juro real equivalente de ${f1(rReal(E))}%), PIB real de ${f1(E.g)}% e inflação de ${f1(E.pi)}%, a dívida vai de ${f1(E.d0)}% para ${f1(fim.v)}% do PIB em ${fim.a}` +
          (mudou ? ` (na base, iria para ${f1(base[base.length - 1].v)}%)` : "") +
          `. Para a dívida voltar em ${fim.a} ao nível de hoje, seria preciso primário de ${L.format("+.2f")(pEst)}% do PIB em todos os anos. Esse número é uma conta com as hipóteses acima, não uma previsão.`,
      );
      const dt = (a) => new Date(Date.UTC(a, 0, 1));
      const ser = [
        {nome: "Dívida bruta simulada", cor: COR[0], largura: 2.5, pts: pts.map((o) => ({x: dt(o.a), y: o.v}))},
        ...(mudou
          ? [{nome: divFocus ? "Base do Focus" : "Base", cor: COR[1], pontilhada: true, pts: base.map((o) => ({x: dt(o.a), y: o.v}))}]
          : []),
        {nome: "Dívida estável", cor: CINZA, tracejada: true, pts: pts.map((o) => ({x: dt(o.a), y: E.d0}))},
      ];
      leg.replaceChildren();
      legenda(
        leg,
        ser.map((x) => [x.nome, x]),
      );
      linhas(g, {
        fx: d3.utcFormat("%Y"),
        nx: () => Math.min(E.h, 10),
        fy: (v) => f1(v),
        fTip: (v) => f1(v) + "% PIB",
        H: 280,
        aria: "Simulação da dívida",
        series: ser,
        tituloTip: (xv) => String(new Date(xv).getUTCFullYear()),
      });
      const passo = E.h > 12 ? Math.ceil(E.h / 10) : 1,
        mostra = pts.filter((o, k) => k % passo === 0 || k === pts.length - 1);
      tw.replaceChildren();
      tabela(tw, ["Ano", ...mostra.map((o) => String(o.a))], [["Dívida (% PIB)", ...mostra.map((o) => f1(o.v))]]);
      const dI = [-2, -1, 0, 1, 2],
        dG = [-1, 0, 1];
      ts.replaceChildren();
      tabela(
        ts,
        ["Custo nominal", ...dG.map((x) => `PIB ${f1(E.g + x)}%`)],
        dI.map((x) => [
          `${f1(iEf(E) + x)}%${x === 0 ? " (escolhido)" : ""}`,
          ...dG.map((y) => {
            const t = traj({...copia(E), i: E.i + x, g: E.g + y});
            return f1(t[t.length - 1].v);
          }),
        ]),
      );
      const linhasDec = pts.slice(1).filter((o, k) => k < 5 || k === pts.length - 2);
      td.replaceChildren();
      tabela(
        td,
        ["Ano", "Juros", "Inflação", "Crescimento real", "Primário", "Ajuste", "Variação"],
        linhasDec.map((o) => [
          String(o.a),
          ...["juros", "inflacao", "crescimento", "primario", "ajuste", "total"].map((k) => sinalVar(L.format("+.2f")(o.dec[k]))),
        ]),
      );
    }
    desenhar();
  }

  // ---------------- comparação com episódios
  {
    const eps = Object.entries(FCFG.episodios || {});
    const s = secao(
      "Comparação com outros momentos",
      "Os mesmos indicadores em episódios de estresse fiscal e na data escolhida. Dados mensais: último mês já publicado na data (o Banco Central divulga cerca de um mês depois); diários: o dia (ou o anterior).",
    );
    explica(
      s,
      "ajuda a calibrar o tamanho do problema: hoje está mais perto de qual episódio?",
      "dá referência histórica para comparar o momento atual.",
    );
    const datas = [...eps, ["Data escolhida", d]];
    const at = (rows, x) => {
      const r = ateData(rows, x);
      return r ? r.v : null;
    };
    const lin = [
      ["Dívida bruta (% PIB)", "dbgg", "m", f1],
      ["Primário 12 meses (% PIB)", "prim12", "m", f2],
      ["Primário que estabiliza (% PIB)", "p_estab", "m", f2],
      ["Juro real NTN-B 10 anos (%)", "real10", "d", f2],
      ["Prêmio real Brasil − EUA (p.p.)", "premio_real", "d", f2],
      ["Implícita 10 anos (%)", "be10", "d", f2],
      ["Dólar (PTAX)", "ptax", "d", f2],
      ["Correlação DI 1 ano × dólar", "corr_di1_dolar", "d", f2],
    ];
    tabela(
      s,
      ["Indicador", ...datas.map(([n, x]) => `${n}`)],
      lin.map(([n, c, t, f]) => [
        n,
        ...datas.map(([, x]) => {
          const v = t === "m" ? (publicado(fM(c), x) || {}).v : at(fD(c), x);
          return v == null ? "–" : f(v);
        }),
      ]),
    );
  }
}
