// ---------------- laboratórios da Academia: carteira, risco e opções

function labDiversificacao(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const s1 = e.vol1 / 100,
      s2 = e.vol2 / 100,
      r = e.rho;
    const pts = d3.range(0, 1.0001, 0.05).map((w) => ({
      x: Math.sqrt(w * w * s1 * s1 + (1 - w) * (1 - w) * s2 * s2 + 2 * w * (1 - w) * r * s1 * s2) * 100,
      y: w * e.ret1 + (1 - w) * e.ret2,
      w,
    }));
    const den = s1 * s1 + s2 * s2 - 2 * r * s1 * s2,
      wm = den > 1e-12 ? Math.min(1, Math.max(0, (s2 * s2 - r * s1 * s2) / den)) : 0; // peso exato de A no menor risco
    const minv = {
      x: Math.sqrt(Math.max(0, wm * wm * s1 * s1 + (1 - wm) ** 2 * s2 * s2 + 2 * wm * (1 - wm) * r * s1 * s2)) * 100,
      y: wm * e.ret1 + (1 - wm) * e.ret2,
      w: wm,
    };
    acLeitura(
      res,
      `Com correlação de ${acN(r, 2)}, a carteira de menor risco tem ${acN(minv.w * 100, 0)}% no ativo A e volatilidade de ${acPct(minv.x)}` +
        (minv.x < Math.min(e.vol1, e.vol2) - 0.01
          ? `, abaixo da de cada ativo sozinho (${acPct(e.vol1)} e ${acPct(e.vol2)}): é o ganho da diversificação.`
          : `, igual à do ativo menos arriscado: com esta correlação, misturar os dois não reduz o risco${Math.min(e.vol1, e.vol2) > 0 ? ` (só reduziria com correlação abaixo de ${acN(Math.min(e.vol1, e.vol2) / Math.max(e.vol1, e.vol2), 2)})` : ""}.`),
    );
    const g = acGrafArea(res, "Risco e retorno de cada mistura dos dois ativos");
    acLinear(
      g,
      [
        {nome: "Carteiras (de 0% a 100% em A)", ...estilo(0), pontos: true, pts},
        {nome: "Menor risco", ...estilo(1), soPontos: true, pts: [minv]},
      ],
      {rotX: "Volatilidade (% a.a.)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => L.format(",.1f")(v) + "%"},
    );
    const ns = [1, 2, 5, 10, 20, 50, 100],
      sg = e.vol1 / 100;
    tabela(
      res,
      ["Número de ativos iguais", "Volatilidade da carteira (pesos iguais)"],
      ns.map((n) => {
        const v2 = 1 / n + (1 - 1 / n) * e.rho;
        return [String(n), v2 >= -1e-12 ? acPct(Math.sqrt(Math.max(0, v2)) * sg * 100) : "impossível"];
      }),
    );
    res.appendChild(
      el("p", {
        class: "nota",
        text:
          `Na tabela, todos os ativos têm a volatilidade de A e correlação ${acN(e.rho, 2)} entre si. Com muitos ativos, o risco não cai abaixo de ${acPct(Math.sqrt(Math.max(0, e.rho)) * e.vol1)}: é o risco comum que a diversificação não elimina.` +
          (e.rho < 0
            ? ` Três ou mais ativos não podem ter todos correlação muito negativa entre si (com n ativos, o mínimo é −1 ÷ (n − 1)): aí a tabela diz "impossível".`
            : ""),
      }),
    );
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Retorno esperado de A", e, "ret1", {min: -50, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
      acNum("Volatilidade de A", e, "vol1", {min: 0, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
      acNum("Retorno esperado de B", e, "ret2", {min: -50, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
      acNum("Volatilidade de B", e, "vol2", {min: 0, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
      acNum("Correlação", e, "rho", {min: -1, max: 1, passo: 0.05}, rodar),
    ),
  );
  rodar();
}

function labFronteira(ctl, res, e) {
  const opcoes = (ACC.laboratorios.find((l) => l.id === "fronteira") || {}).series || [];
  const rodar = () => {
    res.replaceChildren();
    const ids = e.series.filter((id) => qlS(id));
    if (ids.length < 2) {
      vazio(res, "Escolha pelo menos dois ativos.");
      return;
    }
    const d = qlDados(ids, {freq: "M", forcar: "var", de: e.de + "-01", ate: ""});
    const linhasOk = d.datas.map((_, t) => t).filter((t) => ids.every((_, j) => d.cols[j][t] != null));
    if (linhasOk.length < 36) {
      vazio(res, "Menos de 36 meses com todos os ativos: escolha um início mais recente ou outros ativos.");
      return;
    }
    const R = ids.map((_, j) => linhasOk.map((t) => d.cols[j][t] / 100));
    const mu = R.map((c) => QL.media(c) * 12),
      S = R.map((a) => R.map((b) => QL.covariancia(a, b) * 12));
    const rf = ids.includes("cdi") ? mu[ids.indexOf("cdi")] : 0;
    const k = ids.length,
      fr = QL.fronteira(mu, S, {lo: new Array(k).fill(0), hi: new Array(k).fill(e.max / 100), rf, pontos: 25});
    const de = d.datas[linhasOk[0]],
      ate = d.datas[linhasOk[linhasOk.length - 1]];
    acLeitura(
      res,
      `Com retornos mensais de ${fMesAnoT(qlData(de))} a ${fMesAnoT(qlData(ate))} (${linhasOk.length} meses) e no máximo ${e.max}% em cada ativo, a carteira de menor risco teria volatilidade de ${acPct(fr.minimaVariancia.risco * 100)} e retorno médio de ${acPct(fr.minimaVariancia.ret * 100)} ao ano. Isso descreve o passado: médias de retorno mudam muito de uma janela para outra.`,
    );
    const g = acGrafArea(res, "Fronteira eficiente com os dados do período");
    acLinear(
      g,
      [
        {nome: "Fronteira", ...estilo(0), pts: fr.pontos.map((p) => ({x: p.risco * 100, y: p.ret * 100}))},
        ...ids.map((id, j) => ({
          nome: qlNome(id),
          ...estilo(j + 1),
          soPontos: true,
          pts: [{x: Math.sqrt(S[j][j]) * 100, y: mu[j] * 100}],
        })),
      ],
      {rotX: "Volatilidade (% a.a.)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => L.format(",.1f")(v) + "%"},
    );
    legenda(res, [["Fronteira", estilo(0)], ...ids.map((id, j) => [qlNome(id), estilo(j + 1)])]);
    const lin = (p) => ids.map((_, j) => acN(p.w[j] * 100, 0) + "%");
    tabela(
      res,
      ["Carteira", ...ids.map(qlNome), "Retorno", "Volatilidade"],
      [
        ["Menor risco", ...lin(fr.minimaVariancia), acPct(fr.minimaVariancia.ret * 100), acPct(fr.minimaVariancia.risco * 100)],
        ...(fr.maxSharpe
          ? [
              [
                "Maior índice de Sharpe" + (ids.includes("cdi") ? " (sobre o CDI)" : ""),
                ...lin(fr.maxSharpe),
                acPct(fr.maxSharpe.ret * 100),
                acPct(fr.maxSharpe.risco * 100),
              ],
            ]
          : []),
      ],
    );
    const av = [...new Set(d.avisos)];
    if (av.length)
      res.appendChild(
        el(
          "ul",
          {class: "ql-avisos"},
          av.map((a) => el("li", {text: a})),
        ),
      );
  };
  const montar = () => {
    const caixas = el(
      "div",
      {class: "atalhos ac-ativos"},
      el("span", {text: "Ativos:"}),
      opcoes
        .filter((id) => qlS(id))
        .map((id) => {
          const cb = el("input", {type: "checkbox"});
          cb.checked = e.series.includes(id);
          cb.onchange = () => {
            e.series = cb.checked ? [...e.series, id] : e.series.filter((x) => x !== id);
            rodar();
          };
          return el("label", {class: "controle"}, cb, qlNome(id));
        }),
    );
    const anos = d3.range(2003, +String(QLB.gerado || "2026").slice(0, 4)).map((a) => [String(a), String(a)]);
    const selA = el("select", {"aria-label": "Início"});
    anos.forEach(([v, t]) => selA.add(new Option(t, v)));
    selA.value = e.de.slice(0, 4);
    selA.onchange = () => {
      e.de = selA.value + "-01";
      rodar();
    };
    ctl.replaceChildren(
      caixas,
      el(
        "div",
        {class: "atalhos"},
        el("label", {class: "controle"}, "Início (janeiro de)", selA),
        acNum("Máximo por ativo", e, "max", {min: 20, max: 100, passo: 5, unid: "%"}, rodar),
      ),
    );
    rodar();
  };
  res.appendChild(el("p", {class: "nota", text: "Carregando as séries…"}));
  qlCarregar()
    .then(montar)
    .catch((err) => vazio(res, "Não foi possível carregar os dados (" + err.message + ")."));
}

function labOpcoes(ctl, res, e) {
  const N = (x) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(x)),
      d = 0.3989422804014327 * Math.exp((-x * x) / 2),
      p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x >= 0 ? 1 - p : p;
  };
  const nd = (x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
  const bs = (S, K, s, r, T, call) => {
    if (T <= 0 || s <= 0) {
      const v = call ? Math.max(S - K, 0) : Math.max(K - S, 0);
      return {p: v, d: call ? (S > K ? 1 : 0) : S < K ? -1 : 0, g: 0, v: 0, th: 0};
    }
    const d1 = (Math.log(S / K) + (r + (s * s) / 2) * T) / (s * Math.sqrt(T)),
      d2 = d1 - s * Math.sqrt(T),
      dk = K * Math.exp(-r * T);
    const p = call ? S * N(d1) - dk * N(d2) : dk * N(-d2) - S * N(-d1);
    const th = call ? (-S * nd(d1) * s) / (2 * Math.sqrt(T)) - r * dk * N(d2) : (-S * nd(d1) * s) / (2 * Math.sqrt(T)) + r * dk * N(-d2);
    return {
      p,
      d: call ? N(d1) : N(d1) - 1,
      g: nd(d1) / (S * s * Math.sqrt(T)),
      v: (S * nd(d1) * Math.sqrt(T)) / 100,
      th: th / 365,
      d1,
      d2,
    };
  };
  const rodar = () => {
    res.replaceChildren();
    const call = e.tipo === "call",
      s = e.vol / 100,
      r = e.r / 100,
      o = bs(e.s, e.k, s, r, e.t, call),
      intr = call ? Math.max(e.s - e.k, 0) : Math.max(e.k - e.s, 0);
    acLeitura(
      res,
      `A ${call ? "call" : "put"} vale R$ ${acN(o.p)} por Black-Scholes: R$ ${acN(intr)} de valor intrínseco e R$ ${acN(o.p - intr)} de valor no tempo. Delta de ${acN(o.d, 3)}: para cada R$ 1 de alta do ativo, a opção ${o.d >= 0 ? "ganha" : "perde"} cerca de R$ ${acN(Math.abs(o.d), 2)}. ` +
        `Um ponto a mais de volatilidade vale R$ ${acN(o.v, 3)}, e cada dia que passa custa R$ ${acN(-o.th, 3)}.`,
    );
    tabela(
      res,
      ["Medida", "Valor"],
      [
        ["Preço (R$)", acN(o.p)],
        ["Valor intrínseco (R$)", acN(intr)],
        ["d1 / d2", o.d1 != null ? `${acN(o.d1, 3)} / ${acN(o.d2, 3)}` : "–"],
        ["Delta", acN(o.d, 3)],
        ["Gama", acN(o.g, 4)],
        ["Vega (R$ por 1 ponto de volatilidade)", acN(o.v, 3)],
        ["Teta (R$ por dia)", acN(o.th, 3)],
      ],
    );
    const g = acGrafArea(res, "Valor da opção hoje e resultado no vencimento, para cada preço do ativo");
    const xs = d3.range(Math.max(0.01, e.k * 0.5), e.k * 1.5 + 0.001, e.k / 100);
    acLinear(
      g,
      [
        {nome: "Valor hoje (Black-Scholes)", ...estilo(0), pts: xs.map((x) => ({x, y: bs(x, e.k, s, r, e.t, call).p}))},
        {
          nome: "Resultado no vencimento (sem o prêmio)",
          ...estilo(1),
          tracejada: true,
          pts: xs.map((x) => ({x, y: call ? Math.max(x - e.k, 0) : Math.max(e.k - x, 0)})),
        },
        {nome: "Preço atual", ...estilo(2), soPontos: true, pts: [{x: e.s, y: o.p}]},
      ],
      {rotX: "Preço do ativo (R$)", fx: (v) => L.format(",.0f")(v), fy: (v) => "R$ " + L.format(",.1f")(v)},
    );
    legenda(res, [
      ["Valor hoje (Black-Scholes)", estilo(0)],
      ["Resultado no vencimento", {...estilo(1), tracejada: true}],
    ]);
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Tipo:"}),
      grupoOpcoes(
        [
          ["call", "Call (compra)"],
          ["put", "Put (venda)"],
        ],
        e.tipo,
        (v) => {
          e.tipo = v;
          rodar();
        },
      ),
    ),
    el(
      "div",
      {class: "atalhos"},
      acNum("Preço do ativo", e, "s", {min: 0.01, passo: 1, unid: "R$"}, rodar),
      acNum("Preço de exercício", e, "k", {min: 0.01, passo: 1, unid: "R$"}, rodar),
      acNum("Volatilidade", e, "vol", {min: 0.1, max: 300, passo: 1, unid: "% a.a."}, rodar),
      acNum("Juro (contínuo)", e, "r", {min: -5, max: 50, passo: 0.25, unid: "% a.a."}, rodar),
      acNum("Prazo", e, "t", {min: 0, max: 10, passo: 0.05, unid: "anos"}, rodar),
    ),
  );
  rodar();
}

function labDistribuicaoNormal(ctl, res, e) {
  const N = (x) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(x)),
      d = 0.3989422804014327 * Math.exp((-x * x) / 2),
      p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x >= 0 ? 1 - p : p;
  };
  const zInv = (p) => {
    let lo = -10,
      hi = 10;
    for (let i = 0; i < 80; i++) {
      const m = (lo + hi) / 2;
      if (N(m) < p) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const rodar = () => {
    res.replaceChildren();
    if (!(e.dp > 0) || !(e.n >= 2)) {
      acLeitura(res, "Use desvio-padrão positivo e amostra de pelo menos 2.");
      return;
    }
    const z = (e.limite - e.media) / e.dp,
      p = N(z) * 100,
      ep = e.dp / Math.sqrt(e.n),
      zc = zInv(0.5 + e.conf / 200);
    acLeitura(
      res,
      `O limite de ${acN(e.limite)} está a ${acN(z)} desvios da média. Pela normal, a chance de ficar abaixo dele é ${acPct(p, 2)}, ou cerca de uma vez a cada ${p > 0 ? acN(100 / p, 0) : "∞"} observações. ` +
        `Com amostra de ${acN(e.n, 0)}, o erro-padrão da média é ${acN(ep)} e o intervalo de ${acN(e.conf, 0)}% vai de ${acN(e.media - zc * ep)} a ${acN(e.media + zc * ep)}.`,
    );
    tabela(
      res,
      ["Medida", "Valor"],
      [
        ["Z do limite", acN(z)],
        ["P(abaixo do limite)", acPct(p, 2)],
        ["Erro-padrão da média", acN(ep, 3)],
        [`Valor crítico (${acN(e.conf, 0)}%)`, acN(zc, 3)],
        ["Intervalo para a média", `${acN(e.media - zc * ep)} a ${acN(e.media + zc * ep)}`],
      ],
    );
    const g = acGrafArea(res, "Densidade da distribuição normal");
    const xs = d3.range(e.media - 4 * e.dp, e.media + 4 * e.dp + 1e-9, e.dp / 25),
      dens = (x) => Math.exp(-0.5 * ((x - e.media) / e.dp) ** 2) / (e.dp * Math.sqrt(2 * Math.PI));
    acLinear(
      g,
      [
        {nome: "Densidade", ...estilo(0), pts: xs.map((x) => ({x, y: dens(x)}))},
        {nome: "Abaixo do limite", ...estilo(1), pts: xs.filter((x) => x <= e.limite).map((x) => ({x, y: dens(x)}))},
        {nome: "Limite", ...estilo(5), soPontos: true, pts: [{x: e.limite, y: dens(e.limite)}]},
      ],
      {rotX: "Valor", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.3f")(v)},
    );
    legenda(res, [
      ["Densidade", estilo(0)],
      ["Região abaixo do limite", estilo(1)],
    ]);
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Média", e, "media", {passo: 0.5}, rodar),
      acNum("Desvio-padrão", e, "dp", {min: 0.01, passo: 0.5}, rodar),
      acNum("Limite", e, "limite", {passo: 1}, rodar),
    ),
    el(
      "div",
      {class: "atalhos"},
      acNum("Tamanho da amostra", e, "n", {min: 2, passo: 10}, rodar),
      acNum("Confiança do intervalo", e, "conf", {min: 50, max: 99.9, passo: 1, unid: "%"}, rodar),
    ),
  );
  rodar();
}
