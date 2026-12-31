// ---------------- laboratórios da Academia: economia

function labInflacaoAcumulada(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const x = acSerie("ipca_mes");
    if (!x) {
      vazio(res, "IPCA mensal indisponível.");
      return;
    }
    const de = e.de || x.datas[Math.max(0, x.datas.length - 60)],
      ate = e.ate || x.datas[x.datas.length - 1];
    let idx = 100;
    const pts = [],
      meses = [];
    x.datas.forEach((k, i) => {
      if (k < de || k > ate || x.valores[i] == null) return;
      idx *= 1 + x.valores[i] / 100;
      pts.push({x: qlData(k), y: idx});
      meses.push(x.valores[i]);
    });
    if (!meses.length) {
      vazio(res, "Escolha um início anterior ao fim.");
      return;
    }
    const acum = (idx / 100 - 1) * 100,
      anual = (Math.pow(idx / 100, 12 / meses.length) - 1) * 100;
    acLeitura(
      res,
      `De ${fMesAnoT(qlData(de))} a ${fMesAnoT(qlData(ate))} (${meses.length} meses), o IPCA acumulou ${acPct(acum)}, o equivalente a ${acPct(anual)} ao ano. O que custava R$ 100 no começo passou a custar R$ ${acN(idx)}; R$ 100 guardados sem render perderam ${acPct((1 - 100 / idx) * 100)} do poder de compra. Somar as taxas mensais daria ${acPct(d3.sum(meses))}, menos que o acumulado: inflação se compõe.`,
    );
    const mm = (Math.pow(1 + e.mensal / 100, 12) - 1) * 100;
    tabela(
      res,
      ["Conta rápida", "Resultado"],
      [
        [`Taxa mensal constante de ${acPct(e.mensal)} em 12 meses`, acPct(mm)],
        ["Mesma taxa somada 12 vezes (errado)", acPct(e.mensal * 12)],
      ],
    );
    const g = acGrafArea(res, "Quanto custa hoje o que custava R$ 100 no início");
    linhas(g, {
      series: [{nome: "Preço de R$ 100 corrigido pelo IPCA", ...estilo(0), pts}],
      fx: (d) => d3.utcFormat("%Y")(d),
      fy: (v) => "R$ " + L.format(",.0f")(v),
      marcos: false,
      variacao: false,
      H: 260,
      tituloTip: (xv) => fMesAnoT(new Date(xv)),
    });
    res.appendChild(el("p", {class: "nota", text: "Fonte: IPCA mensal (IBGE, via Banco Central, SGS 433)."}));
  };
  const montar = () => {
    const x = acSerie("ipca_mes");
    if (!x) {
      vazio(res, "IPCA mensal indisponível.");
      return;
    }
    const ops = [...x.datas].reverse().map((k) => [k, fMesAnoT(qlData(k))]);
    if (!e.de) e.de = x.datas[Math.max(0, x.datas.length - 60)];
    if (!e.ate) e.ate = x.datas[x.datas.length - 1];
    const mk = (rot, ch) => {
      const sel = el("select", {"aria-label": rot});
      ops.forEach(([v, t]) => sel.add(new Option(t, v)));
      sel.value = e[ch];
      sel.onchange = () => {
        e[ch] = sel.value;
        rodar();
      };
      return el("label", {class: "controle"}, rot, sel);
    };
    ctl.replaceChildren(
      el(
        "div",
        {class: "atalhos"},
        mk("De", "de"),
        mk("Até", "ate"),
        acNum("Taxa mensal da conta rápida", e, "mensal", {min: -5, max: 50, passo: 0.05, unid: "%"}, rodar),
      ),
    );
    rodar();
  };
  res.appendChild(el("p", {class: "nota", text: "Carregando o IPCA…"}));
  qlCarregar()
    .then(montar)
    .catch((err) => vazio(res, "Não foi possível carregar os dados (" + err.message + ")."));
}

function labTaylor(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const gap = e.inflacao - e.meta,
      i = e.neutro + e.inflacao + e.a * gap + e.b * e.hiato,
      sel = acUltimo("selic");
    const real = ((1 + i / 100) / (1 + e.inflacao / 100) - 1) * 100;
    acLeitura(
      res,
      `Com juro neutro real de ${acPct(e.neutro)}, inflação esperada de ${acPct(e.inflacao)}, meta de ${acPct(e.meta)} e hiato de ${acPct(e.hiato)}, a regra sugere juro nominal de ${acPct(i)} (real de ${acPct(real)}).` +
        (sel
          ? ` A Selic meta em ${fMesAnoT(qlData(sel.k))} era ${acPct(sel.v)}: ${Math.abs(sel.v - i) < 0.25 ? "praticamente igual à regra" : sel.v > i ? "acima da regra, ou seja, mais apertada" : "abaixo da regra, ou seja, mais frouxa"} nessas hipóteses.`
          : ""),
    );
    tabela(
      res,
      ["Componente", "Pontos percentuais"],
      [
        ["Juro neutro real (r*)", acN(e.neutro)],
        ["Inflação esperada", acN(e.inflacao)],
        [`Resposta ao desvio da meta (${acN(e.a, 2)} × ${acN(gap)})`, acN(e.a * gap)],
        [`Resposta ao hiato (${acN(e.b, 2)} × ${acN(e.hiato)})`, acN(e.b * e.hiato)],
        ["Juro nominal sugerido", acN(i)],
      ],
    );
    const g = acGrafArea(res, "Juro sugerido para cada inflação esperada (demais hipóteses fixas)");
    const pts = d3
      .range(Math.max(-2, e.meta - 4), e.meta + 8.01, 0.25)
      .map((p) => ({x: p, y: e.neutro + p + e.a * (p - e.meta) + e.b * e.hiato}));
    const ss = [
      {nome: "Regra de Taylor", ...estilo(0), pts},
      {nome: "Hipótese escolhida", ...estilo(1), soPontos: true, pts: [{x: e.inflacao, y: i}]},
    ];
    acLinear(g, ss, {rotX: "Inflação esperada (%)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => L.format(",.1f")(v) + "%"});
  };
  const montar = () => {
    const f = acUltimo("focus_ipca12");
    if (f && e.inflacao == null) e.inflacao = Math.round(f.v * 100) / 100;
    if (e.inflacao == null) e.inflacao = 4;
    ctl.replaceChildren(
      el(
        "div",
        {class: "atalhos"},
        acNum("Juro neutro real", e, "neutro", {min: -5, max: 20, passo: 0.25, unid: "% a.a."}, rodar),
        acNum("Inflação esperada", e, "inflacao", {min: -5, max: 50, passo: 0.1, unid: "%"}, rodar),
        acNum("Meta de inflação", e, "meta", {min: 0, max: 20, passo: 0.25, unid: "%"}, rodar),
        acNum("Hiato do produto", e, "hiato", {min: -15, max: 15, passo: 0.25, unid: "% do PIB"}, rodar),
      ),
      el(
        "div",
        {class: "atalhos"},
        acNum("Peso da inflação (α)", e, "a", {min: 0, max: 3, passo: 0.1}, rodar),
        acNum("Peso do hiato (β)", e, "b", {min: 0, max: 3, passo: 0.1}, rodar),
      ),
      el("p", {
        class: "nota",
        text: f
          ? `A inflação esperada começa no Focus para os próximos 12 meses (${fMesAnoT(qlData(f.k))}). Juro neutro e hiato não são observados: são hipóteses suas.`
          : "Juro neutro e hiato não são observados: são hipóteses suas.",
      }),
    );
    rodar();
  };
  res.appendChild(el("p", {class: "nota", text: "Carregando a Selic e o Focus…"}));
  qlCarregar()
    .then(montar)
    .catch(() => montar());
}

function labDivida(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const r = e.juro / 100,
      g = e.cresc / 100,
      n = Math.round(e.anos),
      est = (e.d0 * (r - g)) / (1 + g);
    const traj = (s) => {
      let d = e.d0;
      const p = [{x: 0, y: d}];
      for (let t = 1; t <= n; t++) {
        d = (d * (1 + r)) / (1 + g) - s;
        p.push({x: t, y: d});
      }
      return p;
    };
    const p = traj(e.primario),
      fim = p[p.length - 1].y;
    acLeitura(
      res,
      `Com juro real de ${acPct(e.juro)}, crescimento real de ${acPct(e.cresc)} e primário de ${acPct(e.primario)} do PIB, a dívida vai de ${acPct(e.d0, 1)} para ${acPct(fim, 1)} do PIB em ${n} anos. O primário que mantém a dívida estável é ${acPct(est)} do PIB: ${e.primario >= est ? "o primário escolhido basta para estabilizar ou reduzir a dívida" : `faltam ${acN(est - e.primario)} pontos do PIB por ano para estabilizar`}.`,
    );
    const G = acGrafArea(res, "Trajetória da dívida (% do PIB)");
    acLinear(
      G,
      [
        {nome: "Primário escolhido", ...estilo(0), pts: p},
        {nome: "Primário que estabiliza", ...estilo(1), tracejada: true, pts: traj(est)},
        {nome: "1 ponto a menos de primário", ...estilo(5), pontilhada: true, pts: traj(e.primario - 1)},
      ],
      {rotX: "Anos", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.0f")(v) + "%"},
    );
    legenda(res, [
      ["Primário escolhido", estilo(0)],
      ["Primário que estabiliza a dívida", {...estilo(1), tracejada: true}],
      ["1 ponto do PIB a menos de primário por ano", {...estilo(5), pontilhada: true}],
    ]);
  };
  const montar = () => {
    const d = acUltimo("dbgg"),
      pr = acUltimo("primario_br");
    if (e.d0 == null) e.d0 = d ? Math.round(d.v * 10) / 10 : 75;
    if (e.primario == null) e.primario = pr ? Math.round(pr.v * 10) / 10 : 0;
    ctl.replaceChildren(
      el(
        "div",
        {class: "atalhos"},
        acNum("Dívida inicial", e, "d0", {min: 0, max: 300, passo: 1, unid: "% do PIB"}, rodar),
        acNum("Juro real", e, "juro", {min: -10, max: 30, passo: 0.25, unid: "% a.a."}, rodar),
        acNum("Crescimento real do PIB", e, "cresc", {min: -10, max: 15, passo: 0.25, unid: "% a.a."}, rodar),
        acNum("Resultado primário", e, "primario", {min: -15, max: 15, passo: 0.1, unid: "% do PIB"}, rodar),
        acNum("Horizonte", e, "anos", {min: 1, max: 40, passo: 1, unid: "anos"}, rodar),
      ),
      el("p", {
        class: "nota",
        text:
          (d ? `A dívida inicial começa na dívida bruta do governo geral (BCB, ${fMesAnoT(qlData(d.k))}). ` : "") +
          (pr ? `O primário começa no resultado do setor público em 12 meses (BCB, ${fMesAnoT(qlData(pr.k))}). ` : "") +
          "Juro real e crescimento são hipóteses suas; o juro real implícito da dívida não é a Selic.",
      }),
    );
    rodar();
  };
  res.appendChild(el("p", {class: "nota", text: "Carregando a dívida e o primário…"}));
  qlCarregar()
    .then(montar)
    .catch(() => montar());
}

function labTransmissao(ctl, res, e) {
  const VARS = (ACC.laboratorios.find((l) => l.id === "transmissao") || {}).variaveis || [];
  const rodar = () => {
    res.replaceChildren();
    const ciclo = acSerie("ciclo_selic"),
      v = VARS.find((x) => x.id === e.variavel) || VARS[0];
    if (!ciclo || !v) {
      vazio(res, "Séries indisponíveis.");
      return;
    }
    const alvo = e.tipo === "alta" ? "Aperto" : "Afrouxamento";
    const inicios = ciclo.datas.filter((k, i) => ciclo.valores[i] === alvo && (i === 0 || ciclo.valores[i - 1] !== alvo));
    let x = acSerie(v.serie);
    if (!x) {
      vazio(res, "Série indisponível.");
      return;
    }
    x = acTransformar(x, v.tr);
    const m = new Map(x.datas.map((k, i) => [k, x.valores[i]])),
      H = e.horizonte,
      eps = [];
    inicios.forEach((k0) => {
      const b0 = m.get(k0);
      if (b0 == null) return;
      const pts = [];
      for (let h = 0; h <= H; h++) {
        const val = m.get(acMesMais(k0, h));
        if (val != null) pts.push({x: h, y: v.var === "pct" ? (val / b0 - 1) * 100 : val - b0});
      }
      if (pts.length > H / 2) eps.push({k0, pts});
    });
    if (!eps.length) {
      vazio(res, "Sem episódios com dados para esta variável.");
      return;
    }
    const media = d3.range(0, H + 1).map((h) => {
      const vs = eps.map((ep) => (ep.pts.find((p) => p.x === h) || {}).y).filter((y) => y != null);
      return {x: h, y: vs.length >= 2 ? d3.mean(vs) : null, n: vs.length};
    });
    const em = (h) => (media.find((p) => p.x === h) || {}).y;
    const un = v.var === "pct" ? "%" : " p.p.";
    acLeitura(
      res,
      `${eps.length} ${e.tipo === "alta" ? "ciclos de alta" : "ciclos de queda"} da Selic com dados de ${v.nome.toLowerCase()}. Em média, ${v.nome.toLowerCase()} variou ${acN(em(6))}${un} em 6 meses, ${acN(em(12))}${un} em 12 e ${acN(em(Math.min(24, H)))}${un} em ${Math.min(24, H)} meses depois do início do ciclo. Isso é associação, não efeito causal isolado: o Banco Central sobe juros justamente quando a inflação já está subindo.`,
    );
    const g = acGrafArea(res, `${v.nome} depois do início de cada ciclo (mês 0 = início)`);
    const ss = eps.map((ep, i) => ({nome: fMesAnoT(qlData(ep.k0)), cor: "#AEBDCB", largura: 1, pts: ep.pts}));
    ss.push({nome: "Média dos episódios", ...estilo(0), largura: 3, pts: media.filter((p) => p.y != null)});
    acLinear(g, ss, {rotX: "Meses depois do início", fx: (h) => L.format(",.0f")(h), fy: (y) => L.format(",.1f")(y) + un, zero: true});
    legenda(res, [
      ["Cada episódio", {cor: "#AEBDCB"}],
      ["Média dos episódios", estilo(0)],
    ]);
    tabela(
      res,
      ["Início do ciclo", "Mês 6", "Mês 12", `Mês ${Math.min(24, H)}`],
      eps.map((ep) => [
        fMesAnoT(qlData(ep.k0)),
        ...[6, 12, Math.min(24, H)].map((h) => {
          const p = ep.pts.find((q) => q.x === h);
          return p ? acN(p.y) + un : "–";
        }),
      ]),
    );
    res.appendChild(
      el("p", {
        class: "nota",
        text: `Início de ciclo: primeiro mês classificado como ${e.tipo === "alta" ? "aperto" : "afrouxamento"} pelo site, ou seja, com ${e.tipo === "alta" ? "alta" : "queda"} acumulada da Selic meta de 0,25 ponto ou mais nos 6 meses até ali. Por isso o mês 0 já traz parte do primeiro movimento. ${acFonteNota(["selic", v.serie])}.`,
      }),
    );
  };
  const montar = () => {
    const selV = el("select", {"aria-label": "Variável"});
    VARS.filter((x) => qlS(x.serie)).forEach((x) => selV.add(new Option(x.nome, x.id)));
    selV.value = e.variavel;
    selV.onchange = () => {
      e.variavel = selV.value;
      rodar();
    };
    ctl.replaceChildren(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Ciclo:"}),
        grupoOpcoes(
          [
            ["alta", "Alta de juros"],
            ["queda", "Queda de juros"],
          ],
          e.tipo,
          (x) => {
            e.tipo = x;
            rodar();
          },
        ),
      ),
      el(
        "div",
        {class: "atalhos"},
        el("label", {class: "controle"}, "Variável", selV),
        acNum("Horizonte", e, "horizonte", {min: 6, max: 36, passo: 6, unid: "meses"}, rodar),
      ),
    );
    rodar();
  };
  const canais = (ACC.laboratorios.find((l) => l.id === "transmissao") || {}).canais || [];
  if (canais.length) {
    const ul = el(
      "ol",
      {class: "ac-canais"},
      canais.map((c) => el("li", {class: "ac-texto"}, el("b", {text: c.nome + ": "}), c.texto)),
    );
    ctl.before(el("div", {}, el("h3", {text: "Canais de transmissão"}), ul));
  }
  res.appendChild(el("p", {class: "nota", text: "Carregando as séries…"}));
  qlCarregar()
    .then(montar)
    .catch((err) => vazio(res, "Não foi possível carregar os dados (" + err.message + ")."));
}

function labOfertaDemanda(ctl, res, e) {
  const eq = (a, b, c, d) => {
    const p = (a - c) / (b + d);
    return {p, q: a - b * p};
  };
  const rodar = () => {
    res.replaceChildren();
    const a1 = e.a + e.choque_d,
      c1 = e.c + e.choque_o,
      o = eq(e.a, e.b, e.c, e.d),
      n = eq(a1, e.b, c1, e.d);
    if (!(e.b + e.d > 0) || n.q < 0 || o.q < 0) {
      acLeitura(res, "Com esses parâmetros não há equilíbrio com quantidade positiva.");
      return;
    }
    const el0 = o.q > 0 ? (-e.b * o.p) / o.q : NaN;
    acLeitura(
      res,
      `Equilíbrio inicial: preço ${acN(o.p)} e quantidade ${acN(o.q)}. Depois dos choques: preço ${acN(n.p)} (${acPct((n.p / o.p - 1) * 100, 1)}) e quantidade ${acN(n.q)} (${acPct((n.q / o.q - 1) * 100, 1)}). A elasticidade-preço da demanda no equilíbrio inicial é ${acN(el0)}.`,
    );
    const g = acGrafArea(res, "Demanda e oferta (preço no eixo vertical)");
    const qmax = Math.max(o.q, n.q) * 1.6 + 1,
      lin = (a, b, sinal) =>
        d3
          .range(0, qmax, qmax / 60)
          .map((q) => ({x: q, y: sinal < 0 ? (a - q) / b : (q - a) / b}))
          .filter((p) => p.y >= 0);
    const ss = [
      {nome: "Demanda", ...estilo(0), pts: lin(e.a, e.b, -1)},
      {nome: "Oferta", ...estilo(1), pts: lin(e.c, e.d, 1)},
    ];
    if (e.choque_d) ss.push({nome: "Demanda depois", ...estilo(0), tracejada: true, pts: lin(a1, e.b, -1)});
    if (e.choque_o) ss.push({nome: "Oferta depois", ...estilo(1), tracejada: true, pts: lin(c1, e.d, 1)});
    ss.push({
      nome: "Equilíbrios",
      ...estilo(2),
      soPontos: true,
      pts: [
        {x: o.q, y: o.p},
        {x: n.q, y: n.p},
      ],
    });
    acLinear(g, ss, {rotX: "Quantidade", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.1f")(v)});
    legenda(res, [
      ["Demanda", estilo(0)],
      ["Oferta", estilo(1)],
      ["Depois do choque", {...estilo(3), tracejada: true}],
    ]);
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Demanda: intercepto a", e, "a", {min: 1, passo: 5}, rodar),
      acNum("Demanda: sensibilidade ao preço b", e, "b", {min: 0.05, passo: 0.25}, rodar),
      acNum("Oferta: intercepto c", e, "c", {passo: 5}, rodar),
      acNum("Oferta: sensibilidade ao preço d", e, "d", {min: 0.05, passo: 0.25}, rodar),
    ),
    el(
      "div",
      {class: "atalhos"},
      acNum("Choque na demanda", e, "choque_d", {passo: 5, unid: "unidades"}, rodar),
      acNum("Choque na oferta", e, "choque_o", {passo: 5, unid: "unidades"}, rodar),
    ),
  );
  rodar();
}
