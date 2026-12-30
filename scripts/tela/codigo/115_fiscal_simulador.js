// ---------------- página Fiscal: simulador da dívida

// Simulador da dívida bruta.
function fiscalSimulador({d, ano, EF, ultM, focusUlt, db, r10, IFI}) {
  // ---------------- simulador da dívida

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
