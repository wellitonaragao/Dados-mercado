// ---------------- página Fiscal: termômetro e fundamentos contra mercado

// Termômetro fiscal: verde, amarelo ou vermelho por indicador, com regras fixas.

// As regras: valor de cada indicador, cor e comparação com três meses antes.
function termometroComum({d, ultM, fpp, IFI, domEm}) {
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
  return {regras};
}

function fiscalTermometro(dados) {
  const comum = termometroComum(dados);
  termometroDesenho(comum);
}

// O quadro com as cores e o resumo.
function termometroDesenho({regras}) {
  if (!regras.length) return;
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

// Fundamentos contra mercado: dois índices de 0 a 100.
function fiscalFundamentos({d, EF}) {
  // ---------------- fundamentos × mercado
  if (!FIS.indices.length) return;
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
