// ============================================================ Quant Lab (etapa 11)
// Laboratório de estudos estatísticos e de risco que roda no navegador, sem código. As contas ficam em QL
// (scripts/tela/avulsos/quantlab_nucleo.js, testado contra NumPy, SciPy e statsmodels); a configuração (ferramentas, tutoriais,
// estudos prontos e episódios de estresse) vem de config/quantlab.json; as séries vêm de docs/quantlab.json,
// baixado só quando a aba é aberta. Resultados descrevem o passado: nunca são recomendação de investimento.
const QLC = (D && D.ql) || {};
let QLB = null,
  QLB_PEDIDO = null,
  QLR = null;
const QL_ID_PROPRIOS = new Set(["icf", "estresse_fiscal", "pressao_inflacao", "aversao_risco", "surpresa_atividade", "regime_br"]);
const QL_PADRAO = {
  correlacao: {x: "ust10", y: "di10a", freq: "W"},
  correlacao_movel: {x: "ust10", y: "di10a", freq: "W", janela: 52},
  matriz_correlacao: {series: ["ibov", "imab", "irfm", "ptax", "sp500", "ust10"], freq: "M"},
  correlacao_defasada: {x: "ptax", y: "ipca12", freq: "M", maxdef: 18, tr: {ptax: "var12", ipca12: "nivel"}},
  regressao: {y: "di10a", xs: ["ust10", "ptax"], freq: "W", nw: true},
  regressao_movel: {y: "ibov", xs: ["sp500"], freq: "W", janela: 104},
  distribuicao: {s1: "ibov", freq: "D"},
  volatilidade: {s1: "ibov", freq: "D", janela: 63},
  estacionariedade: {s1: "di10a", freq: "M"},
  pca: {series: ["di1a", "di2a", "di5a", "di10a"], freq: "D"},
  cointegracao: {y: "di10a", xs: ["ust10"], freq: "M"},
  backtest: {s1: "ibov", caixa: "cdi", freq: "M", regra: "mm", janela: 10, custo: 10},
  eventos: {s1: "di2a", evento: "copom_alta", antes: 3, depois: 5, estim: 120},
  montecarlo: {series: ["ibov", "imab", "cdi"], pesos: {ibov: 30, imab: 40, cdi: 30}, horizonte: 12, metodo: "bootstrap"},
  cenarios: {y: "di10a", xs: ["ust10", "ptax"], freq: "M", choques: {ust10: 50, ptax: 5}},
  estresse: {series: ["ibov", "imab", "irfm", "cdi", "indice8020", "ptax"], pesos: {ibov: 20, imab: 30, irfm: 15, cdi: 25, indice8020: 10}},
  var: {s1: "ibov", freq: "D", nivel: 95},
  drawdown: {s1: "ibov", freq: "D"},
  fronteira: {series: ["ibov", "imab", "irfm", "cdi", "indice8020"], freq: "M", min: 0, max: 40},
  fatores: {y: "ibov", xs: ["sp500", "ptax", "di10a"], freq: "M"},
  regimes: {series: ["ibov", "imab", "irfm", "cdi"], regime: "ciclo_selic"},
};
// que controles cada ferramenta usa
const QL_ENTRADAS = {
  correlacao: ["x", "y", "freq", "tr"],
  correlacao_movel: ["x", "y", "freq", "tr", "janela"],
  matriz_correlacao: ["series", "freq", "tr"],
  correlacao_defasada: ["x", "y", "freq", "tr", "maxdef"],
  regressao: ["y", "xs", "freq", "tr", "nw"],
  regressao_movel: ["y", "xs", "freq", "tr", "janela"],
  distribuicao: ["s1", "freq", "tr"],
  volatilidade: ["s1", "freq", "tr", "janela"],
  estacionariedade: ["s1", "freq", "tr"],
  pca: ["series", "freq", "tr"],
  cointegracao: ["y", "xs", "freq"],
  backtest: ["s1", "caixa", "freq", "regra", "janela", "custo"],
  eventos: ["s1", "tr", "evento", "antes", "depois", "estim"],
  montecarlo: ["series", "pesos", "horizonte", "metodo"],
  cenarios: ["y", "xs", "freq", "tr", "choques"],
  estresse: ["series", "pesos"],
  var: ["s1", "freq", "tr", "nivel"],
  drawdown: ["s1", "freq"],
  fronteira: ["series", "freq", "limites"],
  fatores: ["y", "xs", "freq", "tr"],
  regimes: ["series", "regime"],
};
const QL_EST = {f: "correlacao", de: "", ate: "", estudo: null, ...JSON.parse(JSON.stringify(QL_PADRAO.correlacao))};
const qlN = (v, d = 2) => (v == null || !isFinite(v) ? "–" : L.format(`,.${d}f`)(v));
const qlP = (p) => (p == null ? "–" : typeof p === "string" ? p : p < 0.001 ? "< 0,001" : L.format(".3f")(p));
const qlS = (id) => (QLB && QLB.series[id]) || null;
const qlNome = (id) => (qlS(id) || {}).nome || id;
const qlFerr = (id) => (QLC.ferramentas || []).find((f) => f.id === id) || {nome: id, tutorial: {}};
const qlPA = (fr) => (fr === "M" ? 12 : fr === "W" ? 52 : 252);
const qlData = (k) => pData(k.length === 7 ? k + "-01" : k);
const QL_SEM_PROVENTO = new Set(["sp500", "acwi", "eem", "tlt"]); // o Ibovespa já reinveste os proventos; dólar, ouro e petróleo não pagam
const qlFmtK = (k) => (k.length === 7 ? fMesAnoT(qlData(k)) : fd(k));
function qlAuto(id) {
  const s = qlS(id);
  if (!s) return "nivel";
  if (s.natureza === "preco" || s.natureza === "indice") return "log";
  if (s.natureza === "taxa") return /a\.a\./.test(s.unidade) ? "dif_bps" : "dif";
  if (s.natureza === "nivel") return "dif";
  return "nivel";
}
function qlUnid(id, tipo) {
  const s = qlS(id) || {};
  return (
    {log: "%", var: "%", var12: "%", dif_bps: "p.b.", z: "desvios-padrão"}[tipo] ||
    ((tipo === "dif" || tipo === "dif12") && /^%/.test(s.unidade || "") ? "p.p." : s.unidade || "")
  );
}
const QL_TR_NOME = () => Object.fromEntries((QLC.transformacoes || []).map((t) => [t.id, t.nome]));
function qlAvisoCtx(chave, vars) {
  let t = (QLC.avisos_contexto || {})[chave] || chave;
  Object.entries(vars || {}).forEach(([k, v]) => {
    t = t.split("{" + k + "}").join(v);
  });
  return t;
}
// Série pronta para a conta: frequência efetiva, transformação, período e alinhamento entre as séries pedidas.
// Mensais obrigam a frequência mensal (nunca se inventa dado diário). Nada é preenchido: datas sem valor ficam vazias.
function qlDados(ids, {freq = "M", tr = {}, forcar = null, de = QL_EST.de, ate = QL_EST.ate} = {}) {
  const avisos = [];
  const temMensal = ids.some((id) => (qlS(id) || {}).freq === "M");
  const fr = temMensal ? "M" : freq;
  if (temMensal && freq !== "M")
    avisos.push("Há série mensal entre as escolhidas, então tudo foi passado para frequência mensal (último valor de cada mês).");
  const pa = qlPA(fr),
    tipos = {};
  const lista = ids.map((id) => {
    const s = qlS(id),
      eixo = QLB.eixos[s.freq],
      ds = [],
      vs = [];
    s.v.forEach((v, i) => {
      if (v != null) {
        ds.push(eixo[i]);
        vs.push(v);
      }
    });
    let tipo = forcar || (tr[id] && tr[id] !== "auto" ? tr[id] : qlAuto(id));
    if ((tipo === "var12" || tipo === "dif12") && fr !== "M") tipo = qlAuto(id);
    if (s.natureza === "categoria") tipo = "nivel";
    tipos[id] = tipo;
    if (s.natureza === "categoria") return {datas: ds.map((d) => d.slice(0, 7)), valores: vs};
    const r = QL.reamostrar(ds, vs, fr);
    let v2 = tipo === "nivel" || tipo === "z" ? r.valores : QL.transformar(r.valores, tipo, pa, fr === "M" ? r.datas : null);
    const dentro = r.datas.map((k) => (!de || k >= de.slice(0, k.length)) && (!ate || k <= ate.slice(0, k.length)));
    let datas = r.datas.filter((_, i) => dentro[i]);
    v2 = v2.filter((_, i) => dentro[i]);
    if (tipo === "z") v2 = QL.zscores(v2);
    return {datas, valores: v2};
  });
  const al = QL.alinhar(lista);
  ids.forEach((id, j) => {
    const s = qlS(id),
      c = al.cols[j],
      nok = c.filter((v) => v != null).length;
    if (!s.oficial) avisos.push(qlAvisoCtx("fonte_nao_oficial", {serie: s.nome}));
    if (/^Expectativa/.test(s.nota || "")) avisos.push(qlAvisoCtx("expectativa", {serie: s.nome}));
    if (QL_ID_PROPRIOS.has(id)) avisos.push(qlAvisoCtx("indicador_proprio", {serie: s.nome}));
    if (tipos[id] === "var12" || tipos[id] === "dif12") avisos.push(qlAvisoCtx("sobreposicao", {}));
    const falta = c.length ? (1 - nok / c.length) * 100 : 0;
    if (ids.length > 1 && falta > 20) avisos.push(qlAvisoCtx("muitos_ausentes", {serie: s.nome, p: qlN(falta, 0)}));
  });
  return {datas: al.datas, cols: al.cols, fr, pa, tipos, avisos: [...new Set(avisos)]};
}
function qlCarregar() {
  if (QLB) return Promise.resolve(QLB);
  if (!QLB_PEDIDO)
    QLB_PEDIDO = fetch("quantlab.json")
      .then((r) => {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then((j) => {
        if (!j || !j.series || !j.eixos) throw new Error("base vazia");
        QLB = j;
        return j;
      })
      .catch((e) => {
        QLB_PEDIDO = null;
        throw e;
      });
  return QLB_PEDIDO;
}
// ---------------------------------------------------------------- gráficos próprios do laboratório
function qlColunas(g, itens, cfg) {
  g.replaceChildren();
  if (!itens.length) return vazio(g, "Sem resultado para mostrar.");
  const W = Math.max(300, g.clientWidth || 640),
    H = cfg.H || 280,
    m = {t: 12, r: 12, b: 34, l: 52};
  const x = d3
    .scaleBand(
      itens.map((i) => i.rot),
      [m.l, W - m.r],
    )
    .padding(0.15);
  const ys = [0, ...itens.map((i) => i.v)].concat(itens.flatMap((i) => i.lim || []));
  const y = d3.scaleLinear(d3.extent(ys), [H - m.b, m.t]).nice();
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", cfg.aria || "");
  const passo = Math.max(1, Math.ceil(itens.length / (W < 600 ? 8 : 16)));
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(
      d3
        .axisBottom(x)
        .tickValues(itens.map((i) => i.rot).filter((_, k) => k % passo === 0))
        .tickSizeOuter(0),
    );
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickFormat(cfg.fy || ((v) => L.format(",.2~f")(v)))
        .tickSizeOuter(0),
    );
  svg
    .append("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#8FA1B2");
  if (cfg.limites)
    cfg.limites.forEach((l) =>
      svg
        .append("line")
        .attr("x1", m.l)
        .attr("x2", W - m.r)
        .attr("y1", y(l))
        .attr("y2", y(l))
        .attr("stroke", "#AEBDCB")
        .attr("stroke-dasharray", "4 3"),
    );
  svg
    .append("g")
    .selectAll("rect")
    .data(itens)
    .join("rect")
    .attr("x", (i) => x(i.rot))
    .attr("width", x.bandwidth())
    .attr("y", (i) => y(Math.max(0, i.v)))
    .attr("height", (i) => Math.max(1, Math.abs(y(i.v) - y(0))))
    .attr("fill", (i) => i.cor || (i.v >= 0 ? COR[0] : COR[5]))
    .append("title")
    .text((i) => i.titulo || `${i.rot}: ${qlN(i.v, 3)}`);
  if (cfg.rotX)
    svg
      .append("text")
      .attr("x", (m.l + W - m.r) / 2)
      .attr("y", H - 4)
      .attr("text-anchor", "middle")
      .attr("font-size", 12)
      .attr("fill", "#465768")
      .text(cfg.rotX);
}
function qlHistograma(g, x, cfg) {
  g.replaceChildren();
  const h = QL.histograma(x, cfg.bins || 40);
  if (!h.length) return vazio(g, "Poucos dados para o histograma.");
  const W = Math.max(300, g.clientWidth || 640),
    H = 280,
    m = {t: 12, r: 12, b: 34, l: 52};
  const xs = d3.scaleLinear([h[0].x0, h[h.length - 1].x1], [m.l, W - m.r]);
  const mu = QL.media(x),
    sd = QL.desvio(x),
    pdf = (v) => Math.exp(-0.5 * ((v - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
  const topo = Math.max(...h.map((b) => b.dens), sd ? pdf(mu) : 0),
    y = d3.scaleLinear([0, topo], [H - m.b, m.t]).nice();
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", cfg.aria || "");
  semSobrepor(
    svg
      .append("g")
      .attr("transform", `translate(0,${H - m.b})`)
      .call(
        d3
          .axisBottom(xs)
          .ticks(W < 600 ? 5 : 10)
          .tickFormat((v) => L.format(",.2~f")(v))
          .tickSizeOuter(0),
      ),
  );
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(4)
        .tickFormat((v) => L.format(",.2~f")(v))
        .tickSizeOuter(0),
    );
  svg
    .append("g")
    .selectAll("rect")
    .data(h)
    .join("rect")
    .attr("x", (b) => xs(b.x0) + 0.5)
    .attr("width", (b) => Math.max(0.5, xs(b.x1) - xs(b.x0) - 1))
    .attr("y", (b) => y(b.dens))
    .attr("height", (b) => y(0) - y(b.dens))
    .attr("fill", COR[2])
    .append("title")
    .text((b) => `${qlN(b.x0)} a ${qlN(b.x1)}: ${b.n} observações`);
  if (sd) {
    const pts = d3.range(0, 121).map((i) => h[0].x0 + ((h[h.length - 1].x1 - h[0].x0) * i) / 120);
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", COR[1])
      .attr("stroke-width", 2)
      .attr(
        "d",
        d3.line(
          (v) => xs(v),
          (v) => y(pdf(v)),
        )(pts),
      );
  }
  (cfg.marcas || []).forEach(([v, rot]) => {
    if (v == null) return;
    svg
      .append("line")
      .attr("x1", xs(v))
      .attr("x2", xs(v))
      .attr("y1", m.t)
      .attr("y2", H - m.b)
      .attr("stroke", COR[5])
      .attr("stroke-dasharray", "4 3");
    svg
      .append("text")
      .attr("x", xs(v) + 4)
      .attr("y", m.t + 12)
      .attr("font-size", 12)
      .attr("fill", "#465768")
      .text(rot);
  });
}
function qlLinhasTempo(g, datas, series, cfg = {}) {
  const ss = series.map((s, i) => ({
    nome: s.nome,
    ...(s.estilo || estilo(i)),
    largura: s.largura,
    pts: datas.map((k, t) => ({x: qlData(k), y: s.v[t]})).filter((p) => p.y != null),
  }));
  linhas(g, {
    series: ss,
    fx: (d) => d3.utcFormat(datas.length && datas[0].length === 7 ? "%Y" : "%m/%Y")(d),
    fy: cfg.fy || ((v) => L.format(",.2~f")(v)),
    fTip: cfg.fTip,
    aria: cfg.aria || "",
    zero: cfg.zero,
    banda: cfg.banda,
    marcos: false,
    variacao: false,
    H: cfg.H,
    tituloTip: (xv) => (datas.length && datas[0].length === 7 ? fMesAnoT(new Date(xv)) : fData(new Date(xv))),
  });
}
function qlDispersao(g, x, y, cfg) {
  const pts = [];
  x.forEach((v, i) => {
    if (v != null && y[i] != null) pts.push({x: v, y: y[i]});
  });
  const series = [{nome: cfg.nome || "Observações", cor: COR[0], soPontos: true, pts}];
  if (cfg.reta && pts.length > 2) {
    const [a, b] = cfg.reta,
      lo = d3.min(pts, (p) => p.x),
      hi = d3.max(pts, (p) => p.x);
    series.push({
      nome: "Reta da regressão",
      cor: COR[1],
      largura: 2.5,
      pts: [
        {x: lo, y: a + b * lo},
        {x: hi, y: a + b * hi},
      ],
    });
  }
  linhas(g, {
    series,
    tipoX: "linear",
    fx: (v) => L.format(",.3~f")(v),
    fy: (v) => L.format(",.3~f")(v),
    aria: cfg.aria || "",
    variacao: false,
    marcos: false,
    rotX: cfg.rotX,
    tituloTip: (xv) => `${cfg.rotX || "x"}: ${L.format(",.3~f")(xv)}`,
  });
}
function qlCorCel(r) {
  if (r == null) return "transparent";
  const a = Math.min(1, Math.abs(r)) * 0.75;
  return r >= 0 ? `rgba(50,145,164,${a})` : `rgba(217,105,74,${a})`;
}
// ---------------------------------------------------------------- ferramentas: cada uma devolve {graficos, tabelas, leitura, avisos}
function qlEstatTab(saida, titulo, cab, linhasT) {
  saida.tabelas.push({titulo, cab, linhas: linhasT});
}
const QL_FERR = {
  correlacao(e, out) {
    const d = qlDados([e.x, e.y], e);
    out.avisos.push(...d.avisos);
    const [x, y] = d.cols,
      n = QL.limpar(x.map((v, i) => (v != null && y[i] != null ? v : null))).length;
    const r = QL.correlacao(x, y),
      rs = QL.spearman(x, y),
      te = QL.testeCorrelacao(r, n) || {},
      ic = QL.intervaloCorrelacao(r, n) || [];
    const reg = QL.mqo(y, [x]);
    out.graficos.push({
      tipo: "disp",
      titulo: `${qlNome(e.y)} contra ${qlNome(e.x)}`,
      x,
      y,
      reta: reg ? reg.coef : null,
      rotX: `${qlNome(e.x)} (${qlUnid(e.x, d.tipos[e.x])})`,
    });
    qlEstatTab(
      out,
      "Correlação",
      ["Medida", "Valor"],
      [
        ["Correlação de Pearson", qlN(r, 3)],
        ["Intervalo de 95% (Fisher)", ic.length ? `${qlN(ic[0], 3)} a ${qlN(ic[1], 3)}` : "–"],
        ["Valor-p (H0: correlação zero)", qlP(te.p)],
        ["Correlação de Spearman (postos)", qlN(rs, 3)],
        ["Observações", fInt(n)],
        ["Frequência", d.fr],
      ],
    );
    out.leitura =
      r == null
        ? "Sem observações em comum suficientes."
        : `Correlação de ${qlN(r, 2)} entre ${qlNome(e.x)} e ${qlNome(e.y)} em ${fInt(n)} observações: ${Math.abs(r) < 0.3 ? "relação fraca" : Math.abs(r) < 0.7 ? "relação moderada" : "relação forte"}${r < 0 ? ", em sentidos opostos" : ""}. Isso descreve o passado e não indica causa.`;
    return d;
  },
  correlacao_movel(e, out) {
    const d = qlDados([e.x, e.y], e);
    out.avisos.push(...d.avisos);
    const j = Math.max(10, +e.janela || 52),
      c = QL.correlacaoMovel(d.cols[0], d.cols[1], j),
      tot = QL.correlacao(d.cols[0], d.cols[1]);
    out.graficos.push({
      tipo: "tempo",
      titulo: `Correlação móvel de ${j} períodos`,
      datas: d.datas,
      series: [
        {nome: "Correlação móvel", v: c},
        {nome: "Correlação no período todo", v: c.map((v) => (v == null ? null : tot)), estilo: {cor: "#8FA1B2", tracejada: true}},
      ],
      zero: "sempre",
    });
    const v = QL.limpar(c);
    qlEstatTab(
      out,
      "Resumo",
      ["Medida", "Valor"],
      [
        ["Correlação no período todo", qlN(tot, 3)],
        ["Correlação móvel mais recente", qlN(v[v.length - 1], 3)],
        ["Mínima e máxima", v.length ? `${qlN(Math.min(...v), 2)} e ${qlN(Math.max(...v), 2)}` : "–"],
        ["Janela", `${j} períodos (${d.fr})`],
      ],
    );
    out.leitura = v.length
      ? `A correlação variou entre ${qlN(Math.min(...v), 2)} e ${qlN(Math.max(...v), 2)} no período. Quanto maior essa faixa, menos confiável é usar um número único para a relação.`
      : "Poucos dados para a janela escolhida.";
    return d;
  },
  matriz_correlacao(e, out) {
    const d = qlDados(e.series, e);
    out.avisos.push(...d.avisos);
    const M = e.series.map((a, i) => e.series.map((b, j) => (i === j ? 1 : QL.correlacao(d.cols[i], d.cols[j]))));
    out.matriz = {nomes: e.series.map(qlNome), M};
    qlEstatTab(
      out,
      "Matriz de correlação",
      ["Série", ...e.series.map(qlNome)],
      M.map((r, i) => [qlNome(e.series[i]), ...r.map((v) => qlN(v, 2))]),
    );
    let maior = null;
    M.forEach((r, i) =>
      r.forEach((v, j) => {
        if (j > i && v != null && (!maior || Math.abs(v) > Math.abs(maior[0]))) maior = [v, i, j];
      }),
    );
    out.leitura = maior
      ? `O par mais correlacionado é ${qlNome(e.series[maior[1]])} e ${qlNome(e.series[maior[2]])} (${qlN(maior[0], 2)}). Cada número usa só as datas em que as duas séries têm dado.`
      : "";
    return d;
  },
  correlacao_defasada(e, out) {
    const d = qlDados([e.x, e.y], e);
    out.avisos.push(...d.avisos);
    const md = Math.max(1, Math.min(36, +e.maxdef || 12)),
      r = QL.correlacaoDefasada(d.cols[0], d.cols[1], md);
    const melhor = r.filter((o) => o.r != null).reduce((a, o) => (!a || Math.abs(o.r) > Math.abs(a.r) ? o : a), null);
    out.graficos.push({
      tipo: "colunas",
      titulo: "Correlação por defasagem",
      itens: r.map((o) => ({
        rot: String(o.def),
        v: o.r == null ? 0 : o.r,
        cor: melhor && o.def === melhor.def ? COR[1] : null,
        titulo: `defasagem ${o.def}: ${qlN(o.r, 3)} (n = ${o.n})`,
      })),
      rotX: `Defasagem (positiva: ${qlNome(e.x)} vem antes)`,
      limites: r[0] && r[0].n ? [1.96 / Math.sqrt(r[0].n), -1.96 / Math.sqrt(r[0].n)] : null,
    });
    qlEstatTab(
      out,
      "Maiores correlações",
      ["Defasagem", "Correlação", "Valor-p", "Observações"],
      r
        .filter((o) => o.r != null)
        .sort((a, b) => Math.abs(b.r) - Math.abs(a.r))
        .slice(0, 6)
        .map((o) => [String(o.def), qlN(o.r, 3), qlP(o.p), fInt(o.n)]),
    );
    out.leitura = melhor
      ? `A maior correlação (${qlN(melhor.r, 2)}) aparece com defasagem de ${melhor.def} ${d.fr === "M" ? "meses" : "períodos"}${melhor.def > 0 ? `: ${qlNome(e.x)} se moveu antes de ${qlNome(e.y)}` : melhor.def < 0 ? `: ${qlNome(e.y)} se moveu antes` : ", no mesmo período"}. As linhas tracejadas marcam ±1,96/√n, a faixa aproximada de correlações compatíveis com zero.`
      : "";
    return d;
  },
  regressao(e, out, extra = {}) {
    const ids = [e.y, ...e.xs],
      d = qlDados(ids, e);
    out.avisos.push(...d.avisos);
    const y = d.cols[0],
      X = d.cols.slice(1),
      r = QL.mqo(y, X, {nw: e.nw ? "auto" : null});
    if (!r) {
      out.leitura = "Não deu para estimar: poucas observações em comum ou variáveis repetidas.";
      return d;
    }
    const nomes = ["Constante", ...e.xs.map((id) => `${qlNome(id)} (${qlUnid(id, d.tipos[id])})`)],
      tc = r.gl > 0 ? Math.abs(QL.normInv(0.025)) : 1.96;
    qlEstatTab(
      out,
      `Coeficientes – variável dependente: ${qlNome(e.y)} (${qlUnid(e.y, d.tipos[e.y])})`,
      ["Variável", "Coeficiente", "Erro-padrão", "t", "Valor-p", "Intervalo de 95%"],
      r.coef.map((b, i) => [
        nomes[i],
        qlN(b, 4),
        qlN(r.ep[i], 4),
        qlN(r.t[i], 2),
        qlP(r.p[i]),
        `${qlN(b - tc * r.ep[i], 3)} a ${qlN(b + tc * r.ep[i], 3)}`,
      ]),
    );
    const vifs = X.length > 1 ? QL.vif(X.map((c) => r.linhas.map((i) => c[i]))) : [];
    qlEstatTab(
      out,
      "Qualidade do ajuste",
      ["Medida", "Valor"],
      [
        ["Observações", fInt(r.n)],
        ["R²", qlN(r.r2, 3)],
        ["R² ajustado", qlN(r.r2aj, 3)],
        ["Teste F (valor-p)", qlP(r.pF)],
        ["Durbin-Watson", qlN(r.dw, 2)],
        ["Erro-padrão", r.tipoEp],
        ["AIC e BIC", `${qlN(r.aic, 1)} e ${qlN(r.bic, 1)}`],
        ...(vifs.length ? [["Maior VIF", qlN(Math.max(...vifs), 1)]] : []),
      ],
    );
    if (r.r2 > 0.5 && r.dw < 1) out.avisos.push(qlAvisoCtx("r2_alto_dw_baixo", {dw: qlN(r.dw, 2)}));
    if (vifs.length && Math.max(...vifs) > 10) out.avisos.push(qlAvisoCtx("multicolinearidade", {v: qlN(Math.max(...vifs), 1)}));
    ids.forEach((id) => {
      if (d.tipos[id] === "nivel" && ["preco", "indice", "taxa", "nivel"].includes(qlS(id).natureza))
        out.avisos.push(qlAvisoCtx("nivel_nao_estacionario", {serie: qlNome(id)}));
    });
    if (!extra.semGrafico) {
      const aj = new Array(d.datas.length).fill(null);
      r.linhas.forEach((t, i) => {
        aj[t] = r.ajustados[i];
      });
      out.graficos.push({
        tipo: "tempo",
        titulo: "Observado e ajustado pela regressão",
        datas: d.datas,
        series: [
          {nome: `${qlNome(e.y)} observado`, v: y},
          {nome: "Ajustado", v: aj},
        ],
        zero: true,
      });
    }
    const sig = r.coef
      .map((b, i) => [i, b])
      .slice(1)
      .filter(([i]) => r.p[i] != null && r.p[i] < 0.05);
    out.leitura =
      `R² de ${qlN(r.r2, 2)}: as variáveis escolhidas acompanham ${qlN(r.r2 * 100, 0)}% da variação de ${qlNome(e.y)} no período. ` +
      (sig.length
        ? "Com significância a 5%: " +
          sig
            .map(
              ([i, b]) =>
                `cada ${qlUnid(e.xs[i - 1], d.tipos[e.xs[i - 1]]) === "%" ? "1%" : "1 " + qlUnid(e.xs[i - 1], d.tipos[e.xs[i - 1]])} a mais em ${qlNome(e.xs[i - 1])} esteve associado a ${qlN(b, 3)} ${qlUnid(e.y, d.tipos[e.y])} em ${qlNome(e.y)}`,
            )
            .join("; ") +
          "."
        : "Nenhum coeficiente foi significativo a 5%.") +
      " É associação no passado, não causa.";
    out._reg = r;
    return d;
  },
  regressao_movel(e, out) {
    const ids = [e.y, ...e.xs],
      d = qlDados(ids, e);
    out.avisos.push(...d.avisos);
    const j = Math.max(24, +e.janela || 104),
      rs = QL.betaMovel(d.cols[0], d.cols.slice(1), j);
    out.graficos.push({
      tipo: "tempo",
      titulo: `Coeficientes estimados em janelas de ${j} períodos`,
      datas: d.datas,
      zero: true,
      series: e.xs.map((id, k) => ({nome: `Coeficiente de ${qlNome(id)}`, v: rs.map((r) => (r ? r.coef[k + 1] : null))})),
    });
    out.graficos.push({
      tipo: "tempo",
      titulo: "R² em cada janela",
      datas: d.datas,
      series: [{nome: "R²", v: rs.map((r) => (r ? r.r2 : null))}],
      fy: (v) => L.format(".0%")(v),
    });
    const ult = [...rs].reverse().find((r) => r),
      tot = QL.mqo(d.cols[0], d.cols.slice(1));
    qlEstatTab(
      out,
      "Coeficientes: período todo e janela mais recente",
      ["Variável", "Período todo", "Janela mais recente"],
      e.xs.map((id, k) => [qlNome(id), qlN(tot ? tot.coef[k + 1] : null, 3), qlN(ult ? ult.coef[k + 1] : null, 3)]),
    );
    out.leitura =
      ult && tot
        ? `Na janela mais recente, o coeficiente de ${qlNome(e.xs[0])} é ${qlN(ult.coef[1], 2)}, contra ${qlN(tot.coef[1], 2)} no período todo. Mudanças grandes indicam que a relação não é estável.`
        : "Poucos dados para a janela.";
    return d;
  },
  distribuicao(e, out) {
    const d = qlDados([e.s1], e);
    out.avisos.push(...d.avisos);
    const x = d.cols[0],
      v = QL.limpar(x);
    if (v.length < 10) {
      out.leitura = "Poucos dados.";
      return d;
    }
    const ult = v[v.length - 1],
      mu = QL.media(v),
      sd = QL.desvio(v),
      jb = QL.jarqueBera(v) || {};
    out.graficos.push({
      tipo: "hist",
      titulo: `Distribuição de ${qlNome(e.s1)} (${qlUnid(e.s1, d.tipos[e.s1])})`,
      x: v,
      marcas: [[ult, "último"]],
    });
    const q = [0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99];
    qlEstatTab(
      out,
      "Estatísticas",
      ["Medida", "Valor"],
      [
        ["Observações", fInt(v.length)],
        ["Média", qlN(mu, 3)],
        ["Desvio-padrão", qlN(sd, 3)],
        ["Assimetria", qlN(QL.assimetria(v), 2)],
        ["Curtose em excesso", qlN(QL.curtoseExcesso(v), 2)],
        ["Jarque-Bera (valor-p)", qlP(jb.p)],
        ...q.map((p) => [`Percentil ${p * 100}`, qlN(QL.quantil(v, p), 3)]),
        ["Último valor", `${qlN(ult, 3)} (percentil ${qlN(QL.percentilDe(v, ult), 0)}, z = ${qlN((ult - mu) / sd, 2)})`],
      ],
    );
    const k = QL.curtoseExcesso(v);
    out.leitura = `A curva contínua é a distribuição normal com a mesma média e desvio-padrão. Curtose em excesso de ${qlN(k, 1)}${k > 1 ? ": caudas mais pesadas que a normal, ou seja, movimentos extremos foram mais frequentes do que a normal prevê" : ""}. O último valor está no percentil ${qlN(QL.percentilDe(v, ult), 0)} da amostra.`;
    return d;
  },
  volatilidade(e, out) {
    const d = qlDados([e.s1], e);
    out.avisos.push(...d.avisos);
    const r = d.cols[0],
      j = Math.max(10, +e.janela || 63);
    const vm = QL.volMovel(r, j, d.pa),
      ew = QL.volEwma(r, 0.94, d.pa),
      tot = QL.volatilidade(r, d.pa);
    out.graficos.push({
      tipo: "tempo",
      titulo: "Volatilidade anualizada",
      datas: d.datas,
      series: [
        {nome: `Móvel de ${j} períodos`, v: vm},
        {nome: "EWMA (λ = 0,94)", v: ew},
      ],
    });
    const vv = QL.limpar(vm),
      ult = vv[vv.length - 1];
    qlEstatTab(
      out,
      "Volatilidade anualizada",
      ["Medida", "Valor"],
      [
        ["Período todo", qlN(tot, 2)],
        ["Janela móvel mais recente", qlN(ult, 2)],
        ["EWMA mais recente", qlN(QL.limpar(ew).slice(-1)[0], 2)],
        ["Percentil da volatilidade atual", qlN(QL.percentilDe(vv, ult), 0)],
        ["Unidade", `${qlUnid(e.s1, d.tipos[e.s1])} ao ano`],
      ],
    );
    out.leitura =
      ult != null
        ? `A volatilidade recente (${qlN(ult, 1)}) está no percentil ${qlN(QL.percentilDe(vv, ult), 0)} do histórico da janela móvel. Volatilidade passada ajuda a dimensionar risco, mas muda de regime sem aviso.`
        : "";
    return d;
  },
  estacionariedade(e, out) {
    const dn = qlDados([e.s1], {...e, forcar: "nivel"}),
      d = qlDados([e.s1], e);
    out.avisos.push(...d.avisos);
    const lin = [];
    [
      [dn, "Nível"],
      [d, `Transformação escolhida (${QL_TR_NOME()[d.tipos[e.s1]] || d.tipos[e.s1]})`],
    ].forEach(([dd, rot]) => {
      const v = dd.cols[0],
        a = QL.adf(v, {reg: "c"}),
        at = QL.adf(v, {reg: "ct"}),
        k = QL.kpss(v, {reg: "c"});
      lin.push([
        rot,
        a ? `${qlN(a.estatistica, 2)} (p = ${qlP(a.p)})` : "–",
        at ? `${qlN(at.estatistica, 2)} (p = ${qlP(at.p)})` : "–",
        k ? `${qlN(k.estatistica, 3)} (p ${typeof k.p === "string" ? k.p : "≈ " + qlP(k.p)})` : "–",
      ]);
      dd._a = a;
      dd._k = k;
    });
    qlEstatTab(
      out,
      "Testes de raiz unitária e de estacionariedade",
      ["Série", "ADF com constante", "ADF com tendência", "KPSS com constante"],
      lin,
    );
    out.graficos.push({tipo: "tempo", titulo: `${qlNome(e.s1)} em nível`, datas: dn.datas, series: [{nome: qlNome(e.s1), v: dn.cols[0]}]});
    const a = dn._a,
      k = dn._k,
      raiz = a && a.p > 0.05,
      naoEst = k && (typeof k.p === "string" ? k.p.startsWith("<") : k.p < 0.05);
    out.leitura = a
      ? `Em nível, o ADF ${raiz ? "não rejeita" : "rejeita"} a raiz unitária (p = ${qlP(a.p)}) e o KPSS ${naoEst ? "rejeita" : "não rejeita"} a estacionariedade. ${raiz && naoEst ? "Os dois apontam série não estacionária em nível: use variações em regressões e correlações." : !raiz && !naoEst ? "Os dois apontam série estacionária em nível." : "Os testes discordam, o que é comum em amostras curtas ou séries persistentes."}`
      : "Poucos dados para os testes.";
    return d;
  },
  pca(e, out) {
    const d = qlDados(e.series, e);
    out.avisos.push(...d.avisos);
    const r = QL.pca(d.cols);
    if (!r) {
      out.leitura = "Poucas datas com todas as séries.";
      return d;
    }
    const k = Math.min(3, e.series.length);
    let ac = 0;
    qlEstatTab(
      out,
      "Variância explicada",
      ["Componente", "Variância explicada", "Acumulada"],
      r.explicada.map((v, i) => [`CP${i + 1}`, qlN(v, 1) + "%", qlN((ac += v), 1) + "%"]),
    );
    qlEstatTab(
      out,
      "Cargas (peso de cada série no componente)",
      ["Série", ...d3.range(k).map((i) => `CP${i + 1}`)],
      e.series.map((id, j) => [qlNome(id), ...d3.range(k).map((i) => qlN(r.cargas[i][j], 3))]),
    );
    out.graficos.push({
      tipo: "cargas",
      titulo: "Cargas dos componentes por série",
      nomes: e.series.map(qlNome),
      cargas: r.cargas.slice(0, k),
    });
    out.leitura = `O primeiro componente explica ${qlN(r.explicada[0], 0)}% da variação conjunta${k > 1 ? ` e os dois primeiros, ${qlN(r.explicada[0] + r.explicada[1], 0)}%` : ""}. Em curvas de juros, cargas de mesmo sinal costumam ser lidas como nível e sinais opostos entre prazos curtos e longos, como inclinação; os nomes são interpretação. Observações usadas: ${fInt(r.n)}.`;
    return d;
  },
  cointegracao(e, out) {
    const ids = [e.y, ...e.xs],
      d = qlDados(ids, {...e, forcar: "nivel"});
    out.avisos.push(...d.avisos);
    const r = QL.engleGranger(d.cols[0], d.cols.slice(1));
    if (!r) {
      out.leitura = "Poucos dados para o teste.";
      return d;
    }
    qlEstatTab(
      out,
      "Teste de Engle e Granger",
      ["Medida", "Valor"],
      [
        ["Estatística", qlN(r.estatistica, 3)],
        ["Valor-p (MacKinnon)", qlP(r.p)],
        ["Valores críticos 1%, 5% e 10%", (r.criticos || []).map((c) => qlN(c, 2)).join("; ")],
        ["Defasagens no ADF dos resíduos", String(r.defasagens)],
        ["Observações", fInt(r.n)],
        [
          "Relação de longo prazo",
          `${qlNome(e.y)} = ${qlN(r.coef[0], 3)} ${e.xs.map((id, i) => `${r.coef[i + 1] >= 0 ? "+" : "−"} ${qlN(Math.abs(r.coef[i + 1]), 3)} × ${qlNome(id)}`).join(" ")}`,
        ],
      ],
    );
    qlEstatTab(
      out,
      "Cada série em nível (ADF com constante)",
      ["Série", "Estatística", "Valor-p"],
      ids.map((id, j) => {
        const a = QL.adf(d.cols[j]);
        return [qlNome(id), qlN(a && a.estatistica, 2), qlP(a && a.p)];
      }),
    );
    const res = new Array(d.datas.length).fill(null);
    r.linhas.forEach((t, i) => {
      res[t] = r.residuos[i];
    });
    out.graficos.push({
      tipo: "tempo",
      titulo: "Desvio da relação de longo prazo (resíduo)",
      datas: d.datas,
      series: [{nome: "Resíduo", v: res}],
      zero: "sempre",
    });
    out.leitura =
      r.p < 0.05
        ? `Há evidência de cointegração (p = ${qlP(r.p)}): o resíduo tende a voltar para zero, e as séries andaram juntas no longo prazo no período escolhido.`
        : `Sem evidência de cointegração a 5% (p = ${qlP(r.p)}). Uma regressão em nível entre essas séries pode ser espúria.`;
    return d;
  },
  backtest(e, out) {
    const d = qlDados([e.s1, e.caixa], {...e, forcar: "nivel"});
    out.avisos.push(...d.avisos);
    // só as datas do ativo, com o caixa no último valor já publicado: feriado de um lado só virava buraco e zerava o sinal
    let ult = null;
    const cxDia = d.cols[1].map((v) => (ult = v ?? ult)),
      fimC = d.cols[1].findLastIndex((v) => v != null);
    const T = d.datas.map((_, t) => t).filter((t) => d.cols[0][t] != null && t <= fimC);
    d.datas = T.map((t) => d.datas[t]);
    const P = T.map((t) => d.cols[0][t]),
      C = T.map((t) => cxDia[t]),
      ret = QL.transformar(P, "var"),
      cx = QL.transformar(C, "var"),
      n = Math.max(2, +e.janela || 10);
    const sinal = P.map((v, t) => {
      if (v == null || t < n) return null;
      if (e.regra === "momentum") {
        const a = P[t - n];
        return a == null ? null : v / a - 1 > 0 ? 1 : 0;
      }
      const w = P.slice(t - n + 1, t + 1);
      if (w.some((x) => x == null)) return null;
      return v > QL.media(w) ? 1 : 0;
    });
    const bt = QL.backtest(ret, cx, sinal, {custoBps: +e.custo || 0});
    const t0 = bt.estrategia.findIndex((v) => v != null);
    if (t0 < 0) {
      out.leitura = "Sem dados do ativo e do caixa ao mesmo tempo no período escolhido.";
      return d;
    }
    let c = 1;
    const cxN = cx.map((r, t) => (bt.estrategia[t] == null ? null : (c *= 1 + (r || 0) / 100)));
    out.graficos.push({
      tipo: "tempo",
      titulo: "Evolução de R$ 1 aplicado",
      datas: d.datas,
      series: [
        {nome: "Regra", v: bt.estrategia},
        {nome: `${qlNome(e.s1)} comprado o tempo todo`, v: bt.estrategia.map((v, t) => (v == null ? null : bt.comprado[t]))},
        {nome: qlNome(e.caixa), v: cxN},
      ],
    });
    const comp = bt.estrategia.map((v, t) => (v == null ? null : bt.comprado[t])),
      mE = QL.metricas(bt.estrategia, d.pa, cx),
      mB = QL.metricas(comp, d.pa, cx);
    qlEstatTab(
      out,
      "Métricas",
      ["Medida", "Regra", "Comprado o tempo todo"],
      [
        ["Retorno anual composto", qlN(mE && mE.cagr, 2) + "%", qlN(mB && mB.cagr, 2) + "%"],
        ["Volatilidade anual", qlN(mE && mE.vol, 2) + "%", qlN(mB && mB.vol, 2) + "%"],
        ["Índice de Sharpe (sobre o caixa)", qlN(mE && mE.sharpe, 2), qlN(mB && mB.sharpe, 2)],
        ["Maior queda", qlN(mE && mE.maxDD, 1) + "%", qlN(mB && mB.maxDD, 1) + "%"],
        ["Trocas de posição", fInt(bt.trocas), "–"],
        ["Tempo investido", qlN(bt.exposicaoMedia, 0) + "%", "100%"],
      ],
    );
    out.leitura = `Regra: ${e.regra === "momentum" ? `ficar em ${qlNome(e.s1)} quando o retorno dos últimos ${n} períodos foi positivo` : `ficar em ${qlNome(e.s1)} quando o preço está acima da média dos últimos ${n} períodos`}; fora disso, ${qlNome(e.caixa)}. O teste começa em ${qlFmtK(d.datas[t0])}, quando há sinal e rendimento de ${qlNome(e.caixa)}. O sinal de um período só vale no seguinte e cada troca custa ${qlN(+e.custo || 0, 0)} p.b. Testar muitas janelas e escolher a melhor é sobreajuste: o resultado do passado não se repete.`;
    out.avisos.push(
      (QL_SEM_PROVENTO.has(e.s1) ? "O preço não inclui dividendos ou cupons, o que subestima o retorno de ficar comprado. " : "") +
        "Impostos e liquidez não entram.",
    );
    return d;
  },
  eventos(e, out) {
    const ev = e.evento || "copom_alta",
      [orig, tipo] = ev.split("_"),
      lista = ((QLB.eventos || {})[orig] || []).filter((o) =>
        tipo === "alta" ? o.variacao > 0 : tipo === "corte" ? o.variacao < 0 : o.variacao === 0,
      );
    const d = qlDados([e.s1], {...e, freq: "D"});
    out.avisos.push(...d.avisos);
    const ret = d.cols[0];
    const idx = [];
    lista.forEach((o) => {
      const i = d.datas.findIndex((k) => (orig === "copom" ? k > o.data : k >= o.data));
      if (i > 0) idx.push(i);
    });
    const r = QL.estudoEventos(ret, null, [...new Set(idx)], {antes: +e.antes || 3, depois: +e.depois || 5, estim: +e.estim || 120});
    if (!r) {
      out.leitura = "Nenhum evento com dados suficientes no período.";
      return d;
    }
    out.graficos.push({
      tipo: "linear",
      titulo: "Variação anormal acumulada média em torno do evento",
      x: r.rel,
      series: [{nome: "Média dos eventos", v: r.mediaCAR}],
      rotX: "Dias em relação ao evento (0 = primeiro pregão que reage)",
    });
    qlEstatTab(
      out,
      "Por dia em relação ao evento",
      ["Dia", "Anormal médio", "Acumulado médio", "t do acumulado"],
      r.rel.map((k, j) => [String(k), qlN(r.mediaAR[j], 2), qlN(r.mediaCAR[j], 2), qlN(r.tCAR[j], 2)]),
    );
    if (r.eventos.length < 10) out.avisos.push(`Só ${r.eventos.length} eventos: médias muito sensíveis a cada caso.`);
    const fim = r.mediaCAR[r.mediaCAR.length - 1];
    out.leitura = `${r.eventos.length} eventos. No fim da janela, a variação anormal acumulada média foi ${qlN(fim, 2)} ${qlUnid(e.s1, d.tipos[e.s1])} (p = ${qlP(r.pFinal)}). O retorno normal é a média da série nos ${+e.estim || 120} dias até 10 dias antes de cada evento. As decisões não são separadas entre esperadas e surpresas.`;
    return d;
  },
  montecarlo(e, out) {
    const d = qlDados(e.series, {...e, freq: "M", forcar: "var"});
    out.avisos.push(...d.avisos);
    const tot = e.series.reduce((a, id) => a + (+(e.pesos || {})[id] || 0), 0);
    if (!tot) {
      out.leitura = "Defina pesos maiores que zero.";
      return d;
    }
    const w = e.series.map((id) => (+(e.pesos || {})[id] || 0) / tot),
      h = Math.max(1, Math.min(120, +e.horizonte || 12));
    const r = QL.monteCarlo(d.cols, w, {horizonte: h, n: 4000, metodo: e.metodo || "bootstrap", bloco: 3, seed: 42});
    if (!r) {
      out.leitura = "São necessários pelo menos 24 meses com todas as séries.";
      return d;
    }
    out.graficos.push({tipo: "leque", titulo: `Valor de R$ 1 em ${h} meses: faixa de 5% a 95% das simulações`, leque: r.leque});
    qlEstatTab(
      out,
      "Resultado das simulações",
      ["Medida", "Valor"],
      [
        ["Mediana do valor final", "R$ " + qlN(r.mediana, 3)],
        ["Percentil 5 e 95", `R$ ${qlN(r.p5, 3)} e R$ ${qlN(r.p95, 3)}`],
        ["Chance de terminar abaixo de R$ 1", qlN(r.probPerda, 1) + "%"],
        ["Meses de histórico usados", fInt(r.amostra)],
        ["Método", e.metodo === "normal" ? "normal multivariada" : "reamostragem em blocos de 3 meses"],
        ["Simulações", "4.000 (semente fixa)"],
        ["Pesos", e.series.map((id, i) => `${qlNome(id)} ${qlN(w[i] * 100, 0)}%`).join("; ")],
      ],
    );
    out.leitura = `Em metade das simulações a carteira hipotética terminou acima de R$ ${qlN(r.mediana, 2)}. As simulações repetem o comportamento dos meses do período escolhido: se o futuro for diferente do passado, a faixa real será outra.`;
    out.avisos.push("Carteira hipotética, com pesos fixos rebalanceados todo mês; não considera custos nem impostos.");
    return d;
  },
  cenarios(e, out) {
    const o2 = {tabelas: [], graficos: [], avisos: []};
    const d = QL_FERR.regressao(e, o2, {semGrafico: true});
    out.avisos.push(...o2.avisos);
    out.tabelas.push(...o2.tabelas);
    const r = o2._reg;
    if (!r) {
      out.leitura = o2.leitura;
      return d;
    }
    const s = e.xs.map((id) => +((e.choques || {})[id] || 0)),
      ef = s.reduce((a, v, i) => a + v * r.coef[i + 1], 0);
    let vv = 0;
    s.forEach((a, i) =>
      s.forEach((b, j) => {
        vv += a * b * r.cov[i + 1][j + 1];
      }),
    );
    const ep = Math.sqrt(Math.max(vv, 0)),
      epP = Math.sqrt(vv + r.s * r.s);
    const u = qlUnid(e.y, d.tipos[e.y]);
    qlEstatTab(
      out,
      "Cenário",
      ["Choque", "Tamanho", "Efeito estimado"],
      [
        ...e.xs.map((id, i) => [qlNome(id), `${qlN(s[i], 2)} ${qlUnid(id, d.tipos[id])}`, `${qlN(s[i] * r.coef[i + 1], 2)} ${u}`]),
        ["Efeito médio total", "", `${qlN(ef, 2)} ${u} (±${qlN(1.96 * ep, 2)} no intervalo de 95% da média)`],
        ["Faixa para um período isolado", "", `${qlN(ef - 1.96 * epP, 2)} a ${qlN(ef + 1.96 * epP, 2)} ${u}`],
      ],
    );
    out.leitura = `Com os coeficientes estimados, esse cenário esteve associado a uma variação média de ${qlN(ef, 2)} ${u} em ${qlNome(e.y)} por período. A faixa de um período isolado é bem mais larga porque inclui o que a regressão não explica. É um cenário hipotético, não uma previsão.`;
    return d;
  },
  estresse(e, out) {
    const d = qlDados(e.series, {...e, freq: "D", forcar: "nivel", de: "", ate: ""});
    out.avisos.push(...d.avisos);
    const pesos = e.pesos || {},
      comPeso = e.series.filter((id) => +pesos[id] > 0 && ["preco", "indice"].includes(qlS(id).natureza));
    // com série mensal na seleção, começo e fim valem o fim de mês mais próximo; episódio que cai todo no mesmo fim de mês não aparece
    const mensal = d.fr === "M",
      fimMes = (k) => {
        const t = pData(k);
        if (t.getUTCDate() < 16) t.setUTCDate(0);
        return d3.utcFormat("%Y-%m")(t);
      };
    const curto = (ep) => mensal && fimMes(ep.inicio) === fimMes(ep.fim);
    const cruzaZero = d.cols.map((c) => c.some((v) => v != null && v <= 0)); // % não tem sentido em índice que passa por zero: vale a diferença
    const valorEm = (j, k) => {
      let i = d3.bisectRight(d.datas, mensal ? fimMes(k) : k) - 1;
      while (i >= 0 && d.cols[j][i] == null) i--;
      return i >= 0 ? d.cols[j][i] : null;
    };
    const linhasT = (QLC.estresse || [])
      .filter((ep) => !curto(ep))
      .map((ep) => {
        const vals = e.series.map((id, j) => {
          const a = valorEm(j, ep.inicio),
            b = valorEm(j, ep.fim),
            s = qlS(id);
          if (a == null || b == null) return null;
          return s.natureza === "taxa" ? (b - a) * (s.unidade === "pontos-base" ? 1 : 100) : cruzaZero[j] ? b - a : (b / a - 1) * 100;
        });
        const ws = comPeso.map((id) => [e.series.indexOf(id), +pesos[id]]).filter(([j]) => vals[j] != null),
          sw = ws.reduce((a, [, w]) => a + w, 0);
        const cart = sw ? ws.reduce((a, [j, w]) => a + (w / sw) * vals[j], 0) : null;
        // maior queda da carteira dentro do episódio (datas com todos os ativos da carteira)
        let dd = null;
        if (sw) {
          const i0 = d3.bisectLeft(d.datas, mensal ? fimMes(ep.inicio) : ep.inicio),
            i1 = d3.bisectRight(d.datas, mensal ? fimMes(ep.fim) : ep.fim);
          const base = ws.map(([j]) => valorEm(j, ep.inicio));
          const niv = [];
          for (let i = i0; i < i1; i++) {
            if (ws.some(([j]) => d.cols[j][i] == null)) continue;
            niv.push(ws.reduce((a, [j, w], q) => a + ((w / sw) * d.cols[j][i]) / base[q], 0));
          }
          if (niv.length > 1) dd = QL.drawdown([1, ...niv]).maximo;
        }
        return [ep.nome, `${fd(ep.inicio)} a ${fd(ep.fim)}`, ...vals.map((v) => qlN(v, 1)), qlN(cart, 1), qlN(dd, 1)];
      });
    qlEstatTab(
      out,
      "Variação em cada episódio (% para preços e índices; p.b. para taxas" +
        (cruzaZero.some((x, j) => x && qlS(e.series[j]).natureza !== "taxa")
          ? "; diferença em pontos para índices que passam por zero)"
          : ")"),
      ["Episódio", "Período", ...e.series.map(qlNome), "Carteira hipotética", "Maior queda da carteira"],
      linhasT,
    );
    out.leitura = `Pesos da carteira hipotética: ${comPeso.map((id) => `${qlNome(id)} ${qlN(+pesos[id], 0)}%`).join("; ") || "nenhum"}. Taxas aparecem como variação em pontos-base e não entram na carteira. Episódios sem dado de algum ativo usam só os ativos disponíveis.`;
    if (mensal)
      out.avisos.push(
        "Com uma série mensal na seleção, cada episódio vai do fim de mês mais próximo do começo ao mais próximo do fim: os números diferem dos diários, e os episódios curtos saem da tabela.",
      );
    out.avisos.push("Pesos hipotéticos, só para ilustrar. Episódios passados não esgotam as crises possíveis.");
    return d;
  },
  var(e, out) {
    const d = qlDados([e.s1], e);
    out.avisos.push(...d.avisos);
    const taxa = (qlS(e.s1) || {}).natureza === "taxa",
      nv = (+e.nivel || 95) / 100;
    // taxa: quem perde é quem carrega o título, e ele perde quando a taxa sobe; a conta usa a variação com o sinal trocado
    const r = taxa ? d.cols[0].map((x) => (x == null ? null : -x)) : d.cols[0],
      v = QL.limpar(r),
      cfOk = QL.cornishValido(v);
    const ms = ["historico", "normal", "cornish"].map((m) => [m, QL.var_es(v, {nivel: nv, metodo: m})]);
    const nomes = {historico: "Histórico", normal: "Normal (paramétrico)", cornish: "Cornish-Fisher"};
    qlEstatTab(
      out,
      `VaR e ES de um período a ${qlN(nv * 100, 0)}% (${qlUnid(e.s1, d.tipos[e.s1])})`,
      ["Método", "VaR", "ES (perda média além do VaR)"],
      ms.map(([m, x]) => (m === "cornish" && !cfOk ? [nomes[m], "–", "–"] : [nomes[m], qlN(x && x.var, 2), qlN(x && x.es, 2)])),
    );
    if (!cfOk)
      out.avisos.push("Cornish-Fisher não se aplica: a assimetria e a curtose desta série estão fora da faixa em que o ajuste funciona.");
    if (taxa)
      out.avisos.push(
        "Em séries de taxa, a perda é a alta da taxa" +
          (/^(di\d|ntnb|ust|tips)/.test(e.s1) ? ": quem carrega o título perde quando o juro sobe" : "") +
          `. O resultado está em ${qlUnid(e.s1, d.tipos[e.s1])}, não em % do valor.`,
      );
    const w = d.fr === "D" ? 250 : d.fr === "W" ? 104 : 60,
      lim = r.map(() => null);
    let exc = 0,
      nt = 0;
    for (let t = w; t < r.length; t++) {
      const jan = QL.limpar(r.slice(t - w, t));
      if (jan.length < w * 0.8 || r[t] == null) continue;
      lim[t] = QL.quantil(jan, 1 - nv);
      nt++;
      if (r[t] < lim[t]) exc++;
    }
    const k = QL.kupiec(exc, nt, nv);
    qlEstatTab(
      out,
      `Teste fora da amostra (VaR histórico com janela de ${w} períodos)`,
      ["Medida", "Valor"],
      [
        ["Períodos testados", fInt(nt)],
        ["Perdas além do VaR", `${fInt(exc)} (esperado: ${qlN(k && k.esperado, 0)})`],
        ["Kupiec (valor-p)", qlP(k && k.p)],
      ],
    );
    out.graficos.push({
      tipo: "tempo",
      titulo: taxa ? "Variação da taxa e limite do VaR histórico móvel" : "Retornos e limite do VaR histórico móvel",
      datas: d.datas,
      series: [
        {nome: qlNome(e.s1), v: d.cols[0], estilo: {cor: "#AEBDCB"}, largura: 1},
        {nome: taxa ? "VaR móvel" : "−VaR móvel", v: taxa ? lim.map((x) => (x == null ? null : -x)) : lim, estilo: {cor: COR[5]}},
      ],
      zero: true,
    });
    out.leitura = `Em ${qlN((1 - nv) * 100, 0)}% dos períodos a perda passou de ${qlN(ms[0][1] && ms[0][1].var, 2)} (VaR histórico). O teste de Kupiec ${k && k.p < 0.05 ? "rejeita" : "não rejeita"} que o VaR móvel acertou a frequência de perdas. O VaR não diz o tamanho da perda nos piores dias; o ES ajuda nisso.`;
    return d;
  },
  drawdown(e, out) {
    const d = qlDados([e.s1], {...e, forcar: "nivel"});
    out.avisos.push(...d.avisos);
    const P = d.cols[0],
      r = QL.drawdown(P);
    out.graficos.push({
      tipo: "tempo",
      titulo: "Queda em relação ao pico anterior (%)",
      datas: d.datas,
      series: [{nome: "Drawdown", v: r.serie, estilo: {cor: COR[5]}}],
      zero: "sempre",
    });
    const atual = QL.limpar(r.serie).slice(-1)[0];
    qlEstatTab(
      out,
      "Maior queda",
      ["Medida", "Valor"],
      [
        ["Maior queda", qlN(r.maximo, 1) + "%"],
        ["Pico", qlFmtK(d.datas[r.iPico])],
        ["Fundo", qlFmtK(d.datas[r.iFundo])],
        ["Recuperação do pico", r.iRecuperacao != null ? qlFmtK(d.datas[r.iRecuperacao]) : "ainda não recuperou"],
        ["Queda atual", qlN(atual, 1) + "%"],
      ],
    );
    out.leitura = `A maior queda de ${qlNome(e.s1)} no período foi de ${qlN(r.maximo, 1)}%, de ${qlFmtK(d.datas[r.iPico])} a ${qlFmtK(d.datas[r.iFundo])}. ${QL_SEM_PROVENTO.has(e.s1) ? "O preço não inclui dividendos ou cupons: a queda de quem os reinvestiu foi menor." : ""}`;
    return d;
  },
  fronteira(e, out) {
    const d = qlDados(e.series, {...e, freq: "M", forcar: "var"});
    out.avisos.push(...d.avisos);
    const k = e.series.length;
    const lo = (+e.min || 0) / 100,
      hi = (+e.max || 100) / 100;
    if (hi * k < 1 || lo * k > 1) {
      out.leitura = "Limites impossíveis: com esses mínimos e máximos os pesos não somam 100%.";
      return d;
    }
    const rows = d.datas.map((_, t) => t).filter((t) => d.cols.every((c) => c[t] != null));
    if (rows.length < 24) {
      out.leitura = "São necessários pelo menos 24 meses com todas as séries.";
      return d;
    }
    const cols = d.cols.map((c) => rows.map((t) => c[t])),
      mu = cols.map((c) => QL.media(c) * 12),
      S = cols.map((a) => cols.map((b) => QL.covariancia(a, b) * 12));
    const icdi = e.series.indexOf("cdi"),
      rf = icdi >= 0 ? mu[icdi] : 0;
    const f = QL.fronteira(mu, S, {lo: new Array(k).fill(lo), hi: new Array(k).fill(hi), rf, pontos: 30});
    out.graficos.push({
      tipo: "fronteira",
      titulo: "Fronteira eficiente (retorno e volatilidade anuais, %)",
      f,
      ativos: e.series.map((id, i) => ({nome: qlNome(id), ret: mu[i], risco: Math.sqrt(S[i][i])})),
    });
    qlEstatTab(
      out,
      "Carteiras destacadas",
      ["Carteira", "Retorno anual", "Volatilidade", ...e.series.map(qlNome)],
      [
        ["Mínima variância", f.minimaVariancia],
        ["Máximo Sharpe", f.maxSharpe],
      ].map(([n, p]) => [n, qlN(p.ret, 2) + "%", qlN(p.risco, 2) + "%", ...p.w.map((x) => qlN(x * 100, 0) + "%")]),
    );
    out.leitura = `Com ${rows.length} meses e limites de ${qlN(lo * 100, 0)}% a ${qlN(hi * 100, 0)}% por ativo. ${icdi >= 0 ? `A taxa livre de risco do Sharpe é o CDI médio do período (${qlN(rf, 2)}% ao ano).` : "Sem CDI entre as séries, o Sharpe usa taxa livre de risco zero."} Os pesos mudam muito com o período escolhido, porque as médias passadas são estimadas com muito erro.`;
    out.avisos.push("Exercício com dados passados, não é recomendação de alocação. Não considera liquidez nem limites legais.");
    return d;
  },
  fatores(e, out) {
    const o2 = {tabelas: [], graficos: [], avisos: []};
    const d = QL_FERR.regressao(e, o2, {semGrafico: true});
    out.avisos.push(...o2.avisos);
    out.tabelas.push(...o2.tabelas);
    const r = o2._reg;
    if (!r) {
      out.leitura = o2.leitura;
      return d;
    }
    const y = r.linhas.map((t) => d.cols[0][t]),
      vy = QL.variancia(y);
    const contrib = e.xs.map(
      (id, i) =>
        ((r.coef[i + 1] *
          QL.covariancia(
            r.linhas.map((t) => d.cols[i + 1][t]),
            y,
          )) /
          vy) *
        100,
    );
    out.graficos.push({
      tipo: "barras",
      titulo: "Parte da variância explicada por fator (%)",
      itens: [
        ...e.xs.map((id, i) => ({rot: qlNome(id), v: contrib[i], cor: contrib[i] >= 0 ? COR[0] : COR[5], txt: qlN(contrib[i], 1) + "%"})),
        {rot: "Não explicado", v: (1 - r.r2) * 100, cor: "#AEBDCB", txt: qlN((1 - r.r2) * 100, 1) + "%"},
      ],
    });
    qlEstatTab(
      out,
      "Decomposição da variância",
      ["Fator", "Beta", "Contribuição"],
      [
        ...e.xs.map((id, i) => [qlNome(id), qlN(r.coef[i + 1], 3), qlN(contrib[i], 1) + "%"]),
        ["Não explicado pelos fatores", "", qlN((1 - r.r2) * 100, 1) + "%"],
      ],
    );
    out.leitura = `Os fatores escolhidos acompanham ${qlN(r.r2 * 100, 0)}% da variância de ${qlNome(e.y)}. A contribuição de cada fator é beta × covariância com a série ÷ variância da série; quando os fatores são correlacionados entre si, a divisão entre eles é imprecisa e pode até ter sinal negativo.`;
    return d;
  },
  regimes(e, out) {
    const reg = e.regime || "ciclo_selic";
    if (!qlS(reg)) {
      out.leitura = "A série de regimes não está disponível nesta geração do site.";
      return null;
    }
    const d = qlDados([...e.series, reg], {...e, freq: "M", forcar: null, tr: Object.fromEntries(e.series.map((id) => [id, "var"]))});
    out.avisos.push(...d.avisos);
    const rc = d.cols[d.cols.length - 1],
      cats = [...new Set(rc.filter((v) => v != null))].sort();
    const lin = [];
    e.series.forEach((id, j) =>
      cats.forEach((c) => {
        const a = [],
          b = [];
        d.cols[j].forEach((v, t) => {
          if (v == null || rc[t] == null) return;
          (rc[t] === c ? a : b).push(v);
        });
        if (a.length < 2) {
          lin.push([qlNome(id), c, fInt(a.length), "–", "–", "–", "–"]);
          return;
        }
        const ma = QL.media(a),
          mb = QL.media(b),
          va = QL.variancia(a),
          vb = QL.variancia(b),
          se = Math.sqrt(va / a.length + (b.length > 1 ? vb / b.length : 0));
        const gl = se
          ? (va / a.length + vb / b.length) ** 2 /
            ((va / a.length) ** 2 / (a.length - 1) + (b.length > 1 ? (vb / b.length) ** 2 / (b.length - 1) : 0))
          : null;
        const t = se ? (ma - mb) / se : null,
          p = t == null || !gl ? null : 2 * (1 - QL.tCdf(Math.abs(t), gl));
        lin.push([
          qlNome(id),
          c,
          fInt(a.length),
          qlN((Math.pow(1 + ma / 100, 12) - 1) * 100, 1) + "%",
          qlN(Math.sqrt(va * 12), 1) + "%",
          qlN((a.filter((x) => x > 0).length / a.length) * 100, 0) + "%",
          qlP(p),
        ]);
      }),
    );
    qlEstatTab(
      out,
      `Desempenho mensal por regime (${qlNome(reg)})`,
      [
        "Ativo",
        "Regime",
        "Meses",
        "Retorno médio anualizado",
        "Volatilidade anual",
        "Meses positivos",
        "Valor-p (diferente dos outros meses)",
      ],
      lin,
    );
    out.graficos.push({
      tipo: "colunasGrupo",
      titulo: "Retorno médio anualizado por regime (%)",
      cats,
      series: e.series.map((id, j) => ({
        nome: qlNome(id),
        v: cats.map((c) => {
          const a = d.cols[j].filter((v, t) => v != null && rc[t] === c);
          return a.length ? (Math.pow(1 + QL.media(a) / 100, 12) - 1) * 100 : null;
        }),
      })),
    });
    out.leitura = `Cada mês recebe o regime indicado por ${qlNome(reg)} naquele mês. O valor-p compara a média do regime com a dos outros meses (teste t de Welch); com poucos ciclos completos, diferenças grandes podem ser acaso.${e.series.some((id) => QL_SEM_PROVENTO.has(id)) ? " Bolsas e ETFs de fora entram pelo preço, sem dividendos." : ""}`;
    return d;
  },
};
// ---------------------------------------------------------------- desenho dos resultados
function qlColunasGrupo(g, cfg) {
  g.replaceChildren();
  const W = Math.max(300, g.clientWidth || 640),
    H = 280,
    m = {t: 12, r: 12, b: 30, l: 52};
  const aperta = d3.max(cfg.cats, (c) => c.length) * 6.6 > (W - m.l - m.r) / cfg.cats.length;
  if (aperta) m.b += 14; // nomes que se encostariam ficam em duas alturas
  const x0 = d3.scaleBand(cfg.cats, [m.l, W - m.r]).padding(0.2),
    x1 = d3
      .scaleBand(
        cfg.series.map((s) => s.nome),
        [0, x0.bandwidth()],
      )
      .padding(0.08);
  const ys = [0, ...cfg.series.flatMap((s) => s.v.filter((v) => v != null))],
    y = d3.scaleLinear(d3.extent(ys), [H - m.b, m.t]).nice();
  const svg = d3.select(g).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", cfg.titulo);
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x0).tickSizeOuter(0))
    .selectAll(".tick text")
    .attr("dy", (c, i) => (aperta && i % 2 ? "2em" : "0.71em"));
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickFormat((v) => L.format(",.0f")(v))
        .tickSizeOuter(0),
    );
  svg
    .append("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#8FA1B2");
  cfg.series.forEach((s, i) =>
    svg
      .append("g")
      .selectAll("rect")
      .data(cfg.cats.map((c, k) => [c, s.v[k]]).filter(([, v]) => v != null))
      .join("rect")
      .attr("x", ([c]) => x0(c) + x1(s.nome))
      .attr("width", x1.bandwidth())
      .attr("y", ([, v]) => y(Math.max(0, v)))
      .attr("height", ([, v]) => Math.max(1, Math.abs(y(v) - y(0))))
      .attr("fill", COR[i % COR.length])
      .append("title")
      .text(([c, v]) => `${s.nome}, ${c}: ${qlN(v, 1)}%`),
  );
}
function qlDesenharGrafico(box, gr) {
  const s = el("div", {class: "ql-graf"}, el("h3", {text: gr.titulo}));
  box.appendChild(s);
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  if (gr.tipo === "tempo") {
    if (gr.series.length > 1)
      legenda(
        s,
        gr.series.map((x, i) => [x.nome, x.estilo || estilo(i)]),
      );
    s.appendChild(g);
    qlLinhasTempo(g, gr.datas, gr.series, {zero: gr.zero, fy: gr.fy, aria: gr.titulo});
  } else if (gr.tipo === "disp") qlDispersao(g, gr.x, gr.y, {reta: gr.reta, rotX: gr.rotX, aria: gr.titulo});
  else if (gr.tipo === "hist") qlHistograma(g, gr.x, {marcas: gr.marcas, aria: gr.titulo});
  else if (gr.tipo === "colunas") qlColunas(g, gr.itens, {rotX: gr.rotX, limites: gr.limites, aria: gr.titulo});
  else if (gr.tipo === "colunasGrupo") {
    legenda(
      s,
      gr.series.map((x, i) => [x.nome, {cor: COR[i % COR.length]}]),
    );
    s.appendChild(g);
    qlColunasGrupo(g, gr);
  } else if (gr.tipo === "barras") {
    g.remove();
    barrasDesvio(s, gr.itens, {fx: (v) => L.format(",.0f")(v), aria: gr.titulo, ml: 150});
  } else if (gr.tipo === "linear")
    linhas(g, {
      series: gr.series.map((x, i) => ({nome: x.nome, ...estilo(i), pontos: true, pts: gr.x.map((k, j) => ({x: k, y: x.v[j]}))})),
      tipoX: "linear",
      fx: (v) => String(v),
      fy: (v) => L.format(",.2~f")(v),
      zero: "sempre",
      marcos: false,
      variacao: false,
      rotX: gr.rotX,
      aria: gr.titulo,
      tituloTip: (xv) => `Dia ${xv}`,
    });
  else if (gr.tipo === "cargas") {
    legenda(
      s,
      gr.cargas.map((_, i) => [`CP${i + 1}`, estilo(i)]),
    );
    s.appendChild(g);
    linhas(g, {
      series: gr.cargas.map((c, i) => ({nome: `CP${i + 1}`, ...estilo(i), pontos: true, pts: c.map((v, j) => ({x: j, y: v}))})),
      tipoX: "linear",
      ticks: gr.nomes.map((_, j) => j),
      fx: (v) => gr.nomes[Math.round(v)] || "",
      fy: (v) => L.format(",.2~f")(v),
      zero: "sempre",
      marcos: false,
      variacao: false,
      aria: gr.titulo,
      tituloTip: (xv) => gr.nomes[Math.round(xv)] || "",
    });
  } else if (gr.tipo === "leque")
    linhas(g, {
      series: ["p25", "p50", "p75"].map((q, i) => ({
        nome: {p25: "Percentil 25", p50: "Mediana", p75: "Percentil 75"}[q],
        ...(i === 1 ? estilo(0) : {cor: COR[2], tracejada: true}),
        pts: gr.leque.map((o, h) => ({x: h, y: o[q]})),
      })),
      banda: gr.leque.map((o, h) => ({x: h, lo: o.p5, hi: o.p95})),
      tipoX: "linear",
      fx: (v) => String(v),
      fy: (v) => "R$ " + L.format(",.2f")(v),
      marcos: false,
      variacao: false,
      rotX: "Meses",
      aria: gr.titulo,
      tituloTip: (xv) => `Mês ${xv}`,
    });
  else if (gr.tipo === "fronteira") {
    legenda(s, [
      ["Fronteira", estilo(0)],
      ["Ativos", {cor: COR[1]}],
      ["Mínima variância e máximo Sharpe", {cor: COR[3]}],
    ]);
    s.appendChild(g);
    const pr = [
      {nome: "Fronteira", ...estilo(0), pontos: true, pts: gr.f.pontos.map((p) => ({x: p.risco, y: p.ret}))},
      ...gr.ativos.map((a) => ({nome: a.nome, cor: COR[1], soPontos: true, pts: [{x: a.risco, y: a.ret}]})),
      {nome: "Mínima variância", cor: COR[3], soPontos: true, pts: [{x: gr.f.minimaVariancia.risco, y: gr.f.minimaVariancia.ret}]},
      {nome: "Máximo Sharpe", cor: COR[3], soPontos: true, pts: [{x: gr.f.maxSharpe.risco, y: gr.f.maxSharpe.ret}]},
    ];
    linhas(g, {
      series: pr,
      tipoX: "linear",
      fx: (v) => L.format(",.0f")(v) + "%",
      fy: (v) => L.format(",.1f")(v) + "%",
      marcos: false,
      variacao: false,
      rotX: "Volatilidade anual",
      aria: gr.titulo,
      tituloTip: (xv) => `Volatilidade ${qlN(xv, 1)}%`,
    });
  }
}
function qlMatriz(box, mt) {
  const tb = el(
    "tbody",
    {},
    mt.M.map((r, i) =>
      el(
        "tr",
        {},
        el("td", {text: mt.nomes[i]}),
        r.map((v) => {
          const td = el("td", {text: qlN(v, 2), class: "ql-cel"});
          td.style.background = qlCorCel(i === r.indexOf(v) && v === 1 ? null : v);
          return td;
        }),
      ),
    ),
  );
  box.appendChild(
    el(
      "div",
      {class: "tabela-wrap"},
      el(
        "table",
        {class: "ql-matriz"},
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            el("th", {text: ""}),
            mt.nomes.map((n) => el("th", {text: n})),
          ),
        ),
        tb,
      ),
    ),
  );
  box.appendChild(
    el("p", {
      class: "nota",
      text: "Azul: correlação positiva; laranja: negativa. Quanto mais forte a cor, maior a correlação em valor absoluto.",
    }),
  );
}
// ---------------------------------------------------------------- controles
function qlOpcoesSeries(filtro) {
  const grupos = d3.group(
    Object.entries(QLB.series).filter(([, s]) => !filtro || filtro(s)),
    ([, s]) => s.grupo,
  );
  return [...grupos].map(([g, xs]) =>
    el(
      "optgroup",
      {label: g},
      xs.map(([id, s]) => el("option", {value: id, text: `${s.nome}${s.oficial ? "" : " (não oficial)"}`})),
    ),
  );
}
function qlSelSerie(rotulo, valor, aoMudar, filtro) {
  const sel = el("select", {"aria-label": rotulo}, qlOpcoesSeries(filtro));
  sel.value = valor;
  sel.onchange = () => aoMudar(sel.value);
  return el("label", {class: "controle"}, rotulo, sel);
}
function qlMulti(rotulo, ids, aoMudar, filtro, max = 10) {
  const box = el("div", {class: "atalhos ql-multi"}, el("span", {text: rotulo + ":"}));
  ids.forEach((id) => {
    const b = el("button", {type: "button", class: "opcao", "aria-pressed": "true", title: "Tirar " + qlNome(id), text: qlNome(id) + " ×"});
    b.onclick = () => {
      if (ids.length > 1) aoMudar(ids.filter((x) => x !== id));
    };
    box.appendChild(b);
  });
  if (ids.length < max) {
    const sel = el(
      "select",
      {"aria-label": "Adicionar série"},
      el("option", {value: "", text: "+ adicionar série"}),
      qlOpcoesSeries(filtro),
    );
    sel.onchange = () => {
      if (sel.value && !ids.includes(sel.value)) aoMudar([...ids, sel.value]);
    };
    box.appendChild(sel);
  }
  return box;
}
function qlNumero(rotulo, valor, aoMudar, {min = 0, max = 1000, passo = 1} = {}) {
  const inp = el("input", {type: "number", min, max, step: passo, value: valor, "aria-label": rotulo, class: "ql-num"});
  inp.onchange = () => {
    const v = Math.max(min, Math.min(max, +inp.value));
    inp.value = v;
    aoMudar(v);
  };
  return el("label", {class: "controle"}, rotulo, inp);
}
function qlControles(box, rodar) {
  box.replaceChildren();
  const e = QL_EST,
    ent = QL_ENTRADAS[e.f] || [],
    set = (k) => (v) => {
      e[k] = v;
      e.estudo = null;
      qlControles(box, rodar);
      rodar();
    };
  const naoCat = (s) => s.natureza !== "categoria";
  const preco = (s) => s.natureza === "preco" || s.natureza === "indice";
  const linha1 = el("div", {class: "atalhos"});
  if (ent.includes("y"))
    linha1.append(
      qlSelSerie(
        e.f === "cointegracao" || e.f === "regressao" || e.f === "cenarios" || e.f === "fatores" || e.f === "regressao_movel"
          ? "Variável explicada"
          : "Série Y",
        e.y,
        set("y"),
        naoCat,
      ),
    );
  if (ent.includes("x")) linha1.append(qlSelSerie("Série X", e.x, set("x"), naoCat));
  if (ent.includes("s1")) linha1.append(qlSelSerie("Série", e.s1, set("s1"), ["drawdown", "backtest"].includes(e.f) ? preco : naoCat));
  if (ent.includes("caixa")) linha1.append(qlSelSerie("Caixa (fora da posição)", e.caixa, set("caixa"), preco));
  if (ent.includes("regime")) linha1.append(qlSelSerie("Regimes", e.regime, set("regime"), (s) => s.natureza === "categoria"));
  if (linha1.childNodes.length) box.append(linha1);
  if (ent.includes("xs")) box.append(qlMulti("Variáveis explicativas", e.xs, set("xs"), naoCat, 5));
  if (ent.includes("series"))
    box.append(
      qlMulti(
        "Séries",
        e.series,
        set("series"),
        ["montecarlo", "fronteira", "regimes", "estresse"].includes(e.f) ? (s) => naoCat(s) && (e.f === "estresse" || preco(s)) : naoCat,
        10,
      ),
    );
  const linha2 = el("div", {class: "atalhos"});
  if (ent.includes("freq"))
    linha2.append(
      el("span", {text: "Frequência:"}),
      grupoOpcoes(
        [
          ["D", "Diária"],
          ["W", "Semanal"],
          ["M", "Mensal"],
        ],
        e.freq,
        set("freq"),
      ),
    );
  if (ent.includes("janela")) linha2.append(qlNumero("Janela (períodos)", e.janela, set("janela"), {min: 2, max: 520}));
  if (ent.includes("maxdef")) linha2.append(qlNumero("Defasagem máxima", e.maxdef, set("maxdef"), {min: 1, max: 36}));
  if (ent.includes("nivel"))
    linha2.append(
      el("span", {text: "Nível de confiança:"}),
      grupoOpcoes(
        [
          ["95", "95%"],
          ["99", "99%"],
        ],
        String(e.nivel),
        (v) => set("nivel")(+v),
      ),
    );
  if (ent.includes("nw")) {
    const b = el("button", {
      class: "alternar",
      text: "Erro-padrão Newey-West",
      title: "Corrige o erro-padrão para autocorrelação e heterocedasticidade",
    });
    b.setAttribute("aria-pressed", e.nw ? "true" : "false");
    b.onclick = () => set("nw")(!e.nw);
    linha2.append(b);
  }
  if (ent.includes("regra"))
    linha2.append(
      el("span", {text: "Regra:"}),
      grupoOpcoes(
        [
          ["mm", "Acima da média móvel"],
          ["momentum", "Retorno passado positivo"],
        ],
        e.regra,
        set("regra"),
      ),
    );
  if (ent.includes("custo")) linha2.append(qlNumero("Custo por troca (p.b.)", e.custo, set("custo"), {min: 0, max: 200}));
  if (ent.includes("evento")) {
    const sel = el(
      "select",
      {"aria-label": "Evento"},
      [
        ["copom_alta", "Copom: alta da Selic"],
        ["copom_corte", "Copom: corte da Selic"],
        ["copom_manutencao", "Copom: manutenção"],
        ["fed_alta", "Fed: alta dos juros"],
        ["fed_corte", "Fed: corte dos juros"],
      ].map(([v, t]) => el("option", {value: v, text: t})),
    );
    sel.value = e.evento;
    sel.onchange = () => set("evento")(sel.value);
    linha2.append(el("label", {class: "controle"}, "Evento", sel));
  }
  if (ent.includes("antes")) linha2.append(qlNumero("Dias antes", e.antes, set("antes"), {min: 0, max: 20}));
  if (ent.includes("depois")) linha2.append(qlNumero("Dias depois", e.depois, set("depois"), {min: 1, max: 30}));
  if (ent.includes("estim")) linha2.append(qlNumero("Janela de estimação", e.estim, set("estim"), {min: 30, max: 500}));
  if (ent.includes("horizonte")) linha2.append(qlNumero("Horizonte (meses)", e.horizonte, set("horizonte"), {min: 1, max: 120}));
  if (ent.includes("metodo"))
    linha2.append(
      el("span", {text: "Método:"}),
      grupoOpcoes(
        [
          ["bootstrap", "Reamostragem"],
          ["normal", "Normal"],
        ],
        e.metodo,
        set("metodo"),
      ),
    );
  if (ent.includes("limites")) {
    linha2.append(qlNumero("Peso mínimo (%)", e.min, set("min"), {min: 0, max: 50}));
    linha2.append(qlNumero("Peso máximo (%)", e.max, set("max"), {min: 5, max: 100}));
  }
  if (linha2.childNodes.length) box.append(linha2);
  if (ent.includes("pesos") || ent.includes("choques")) {
    const k = ent.includes("pesos") ? "pesos" : "choques",
      lista = k === "pesos" ? e.series : e.xs,
      l3 = el("div", {class: "atalhos"}, el("span", {text: k === "pesos" ? "Pesos (%):" : "Choques:"}));
    e[k] = e[k] || {};
    lista.forEach((id) =>
      l3.append(
        qlNumero(
          k === "pesos" ? qlNome(id) : `${qlNome(id)} (${qlUnid(id, (e.tr || {})[id] && e.tr[id] !== "auto" ? e.tr[id] : qlAuto(id))})`,
          e[k][id] || 0,
          (v) => {
            e[k][id] = v;
            e.estudo = null;
            rodar();
          },
          {min: k === "pesos" ? 0 : -1000, max: 1000, passo: k === "pesos" ? 1 : 0.5},
        ),
      ),
    );
    box.append(l3);
  }
  if (ent.includes("tr")) {
    const ids = [
        ...new Set([e.y, e.x, e.s1, ...(e.xs || []), ...(e.series || [])].filter((id) => qlS(id) && qlS(id).natureza !== "categoria")),
      ],
      l4 = el("div", {class: "atalhos ql-tr"}, el("span", {text: "Transformação:"}));
    e.tr = e.tr || {};
    ids.forEach((id) => {
      const sel = el(
        "select",
        {"aria-label": "Transformação de " + qlNome(id)},
        (QLC.transformacoes || []).map((t) =>
          el("option", {
            value: t.id,
            text:
              t.id === "auto" ? `Automática (${(QLC.transformacoes.find((x) => x.id === qlAuto(id)) || {}).nome || qlAuto(id)})` : t.nome,
          }),
        ),
      );
      sel.value = e.tr[id] || "auto";
      sel.onchange = () => {
        e.tr[id] = sel.value;
        e.estudo = null;
        qlControles(box, rodar);
        rodar();
      };
      l4.append(el("label", {class: "controle"}, qlNome(id), sel));
    });
    box.append(l4);
  }
  const de = el("input", {type: "date", value: e.de || "", "aria-label": "Início do período"}),
    ate = el("input", {type: "date", value: e.ate || "", "aria-label": "Fim do período"});
  de.onchange = () => {
    e.de = de.value;
    e.estudo = null;
    rodar();
  };
  ate.onchange = () => {
    e.ate = ate.value;
    e.estudo = null;
    rodar();
  };
  if (e.f !== "estresse")
    box.append(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Período (vazio = todo o histórico):"}),
        el("label", {class: "controle"}, "De", de),
        el("label", {class: "controle"}, "até", ate),
      ),
    );
}
function qlEscolherFerramenta(id, estudo) {
  const base = JSON.parse(JSON.stringify(QL_PADRAO[id] || {}));
  Object.keys(QL_EST).forEach((k) => delete QL_EST[k]);
  Object.assign(QL_EST, {f: id, de: "", ate: "", tr: {}, estudo: null}, base);
  if (estudo) {
    const p = estudo.parametros || {};
    QL_EST.estudo = estudo.id;
    if (p.y) QL_EST.y = p.y;
    if (p.x) {
      if (Array.isArray(p.x)) QL_EST.xs = p.x;
      else QL_EST.x = p.x;
    }
    if (p.series) QL_EST.series = p.series;
    if (p.serie) QL_EST.s1 = p.serie;
    ["freq", "maxdef", "regime", "antes", "depois", "estim", "evento", "min", "max", "pesos"].forEach((k) => {
      if (p[k] != null) QL_EST[k] = p[k];
    });
    if (p.nw) QL_EST.nw = true;
    if (p.transf) QL_EST.tr = {...p.transf};
  }
}
function qlSanear(obj) {
  // configuração vinda do endereço: só aceita ferramentas e séries conhecidas
  if (!obj || !QL_PADRAO[obj.f]) return false;
  const conhece = (id) => typeof id === "string" && !!qlS(id);
  qlEscolherFerramenta(obj.f);
  ["x", "y", "s1", "caixa", "regime"].forEach((k) => {
    if (conhece(obj[k])) QL_EST[k] = obj[k];
  });
  ["xs", "series"].forEach((k) => {
    if (Array.isArray(obj[k]) && obj[k].length && obj[k].every(conhece)) QL_EST[k] = obj[k].slice(0, 10);
  });
  ["freq"].forEach((k) => {
    if (["D", "W", "M"].includes(obj[k])) QL_EST[k] = obj[k];
  });
  ["janela", "maxdef", "nivel", "custo", "antes", "depois", "estim", "horizonte", "min", "max"].forEach((k) => {
    if (Number.isFinite(+obj[k]) && obj[k] !== "") QL_EST[k] = +obj[k];
  });
  ["regra", "metodo", "evento"].forEach((k) => {
    if (typeof obj[k] === "string" && /^[a-z_]{2,20}$/.test(obj[k])) QL_EST[k] = obj[k];
  });
  if (typeof obj.nw === "boolean") QL_EST.nw = obj.nw;
  ["de", "ate"].forEach((k) => {
    if (typeof obj[k] === "string" && /^(\d{4}-\d{2}-\d{2})?$/.test(obj[k])) QL_EST[k] = obj[k];
  });
  ["tr", "pesos", "choques"].forEach((k) => {
    if (obj[k] && typeof obj[k] === "object")
      QL_EST[k] = Object.fromEntries(
        Object.entries(obj[k])
          .filter(([id, v]) => conhece(id) && (k === "tr" ? /^[a-z_0-9]{1,8}$/.test(v) : Number.isFinite(+v)))
          .map(([id, v]) => [id, k === "tr" ? v : +v]),
      );
  });
  return true;
}
function qlTutorial(box, f) {
  const t = f.tutorial || {},
    rot = [
      ["definicao", "O que mede"],
      ["formula", "Fórmula"],
      ["exemplo", "Exemplo numérico"],
      ["aplicacao", "Aplicação prática"],
      ["hipoteses", "Hipóteses"],
      ["interpretacao", "Como interpretar"],
      ["limitacoes", "Limitações"],
      ["erros_comuns", "Erros comuns"],
    ];
  box.replaceChildren(
    el(
      "details",
      {class: "explica ql-tut"},
      el("summary", {}, el("i", {"data-lucide": "graduation-cap"}), `Tutorial: ${f.nome}`),
      ...rot.filter(([k]) => t[k]).map(([k, r]) => el("p", {}, el("b", {text: r + ": "}), t[k])),
    ),
  );
}
function qlCSV(linhasT) {
  return linhasT
    .map((r) =>
      r
        .map((v) => {
          const s = String(v == null ? "" : v);
          return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(";"),
    )
    .join("\n");
}
function visaoQuantLab() {
  const s = secao(
    "Quant Lab – estudos estatísticos e de risco",
    "Escolha uma ferramenta ou um estudo pronto, as séries, o período e a frequência. As contas rodam no seu navegador.",
  );
  if (!QLC.ferramentas || !QLC.ferramentas.length) {
    s.appendChild(el("p", {class: "nota", text: "O laboratório não foi montado nesta geração do site."}));
    return;
  }
  s.appendChild(el("div", {class: "q-aviso nota", role: "note"}, el("b", {text: "Aviso: "}), QLC.aviso_geral || ""));
  const selF = el(
    "select",
    {"aria-label": "Ferramenta"},
    d3
      .groups(QLC.ferramentas, (f) => f.grupo)
      .map(([g, fs]) =>
        el(
          "optgroup",
          {label: g},
          fs.map((f) => el("option", {value: f.id, text: f.nome})),
        ),
      ),
  );
  const desc = el("p", {class: "nota"}),
    tut = el("div"),
    ctl = el("div", {class: "ql-ctl"}),
    res = el("div", {class: "ql-res", "aria-live": "polite"});
  const bExp = el("button", {type: "button", class: "opcao", text: "Baixar resultados (CSV)"}),
    bCfg = el("button", {type: "button", class: "opcao", text: "Baixar configuração (JSON)"}),
    bDados = el("button", {type: "button", class: "opcao", text: "Baixar dados usados (CSV)"}),
    bLink = el("button", {type: "button", class: "opcao", text: "Copiar link do estudo"});
  const exp = el("div", {class: "atalhos"}, el("span", {text: "Exportar:"}), bExp, bCfg, bDados, bLink),
    notaExp = el("p", {class: "nota"});
  s.append(el("div", {class: "atalhos"}, el("label", {class: "controle"}, "Ferramenta", selF)), desc, tut, ctl, res, exp, notaExp);
  let ultimoD = null;
  const rodar = () => {
    if (!QLB) return;
    const f = qlFerr(QL_EST.f),
      out = {graficos: [], tabelas: [], avisos: [], leitura: ""};
    res.replaceChildren();
    try {
      ultimoD = QL_FERR[QL_EST.f](QL_EST, out);
    } catch (err) {
      console.error(err);
      out.leitura = "Não foi possível calcular com essas escolhas. Tente outro período ou outras séries.";
      ultimoD = null;
    }
    const nObs = ultimoD && ultimoD.cols ? Math.min(...ultimoD.cols.map((c) => c.filter((v) => v != null).length)) : null;
    if (nObs != null && nObs < 30 && !["estresse", "eventos"].includes(QL_EST.f))
      out.avisos.unshift(qlAvisoCtx("amostra_pequena", {n: 30}));
    if (out.leitura) res.appendChild(el("div", {class: "leitura"}, el("b", {text: "Leitura: "}), out.leitura));
    if (out.avisos.length)
      res.appendChild(
        el(
          "ul",
          {class: "ql-avisos"},
          [...new Set(out.avisos)].map((a) => el("li", {text: a})),
        ),
      );
    if (out.matriz) qlMatriz(res, out.matriz);
    out.graficos.forEach((gr) => qlDesenharGrafico(res, gr));
    out.tabelas
      .filter((t) => !(out.matriz && t.titulo === "Matriz de correlação"))
      .forEach((t) => {
        res.appendChild(el("h3", {class: "ql-tab", text: t.titulo}));
        tabela(res, t.cab, t.linhas);
      });
    QLR = {ferramenta: f.nome, tabelas: out.tabelas, leitura: out.leitura};
    const ids = [
      ...new Set([QL_EST.y, QL_EST.x, QL_EST.s1, QL_EST.caixa, ...(QL_EST.xs || []), ...(QL_EST.series || [])].filter((id) => qlS(id))),
    ];
    const livre = ids.every((id) => qlS(id).exportacao);
    bDados.disabled = !livre || !ultimoD;
    notaExp.textContent = livre
      ? "Resultados e configuração podem ser baixados sempre. Os dados usados também, porque todas as fontes escolhidas permitem."
      : "Resultados e configuração podem ser baixados. Os dados usados não, porque estas séries são só para consulta no site (veja o catálogo): " +
        ids
          .filter((id) => !qlS(id).exportacao)
          .map(qlNome)
          .join("; ") +
        ".";
    icones();
  };
  const atualizar = () => {
    selF.value = QL_EST.f;
    const f = qlFerr(QL_EST.f);
    desc.textContent = f.descricao || "";
    qlTutorial(tut, f);
    qlControles(ctl, rodar);
    rodar();
  };
  selF.onchange = () => {
    qlEscolherFerramenta(selF.value);
    atualizar();
  };
  bExp.onclick = () => {
    if (!QLR) return;
    const L2 = [
      ["Quant Lab – " + QLR.ferramenta],
      ["Gerado em", D.gerado],
      ["Leitura", QLR.leitura || ""],
      ["Aviso", QLC.aviso_geral || ""],
      [],
    ];
    QLR.tabelas.forEach((t) => {
      L2.push([t.titulo], t.cab, ...t.linhas.map((r) => r.map((v) => (v instanceof Node ? v.textContent : v))), []);
    });
    baixar(`quantlab-${QL_EST.f}.csv`, new Blob(["﻿" + qlCSV(L2)], {type: "text/csv;charset=utf-8"}));
    aviso("Resultados baixados.");
  };
  bCfg.onclick = () => {
    baixar(
      `quantlab-${QL_EST.f}.json`,
      new Blob([JSON.stringify({quantlab: QLC.versao || "1", base_gerada: QLB && QLB.gerado, ...QL_EST}, null, 2)], {
        type: "application/json",
      }),
    );
    aviso("Configuração baixada.");
  };
  bDados.onclick = () => {
    if (!ultimoD || bDados.disabled) return;
    const ids = QL_EST.series || [QL_EST.y, QL_EST.x, QL_EST.s1, ...(QL_EST.xs || [])].filter(Boolean);
    const nomes = (ultimoD.ids || ids).slice(0, ultimoD.cols.length);
    const L2 = [
      ["data", ...nomes.map((id) => `${id} (${qlUnid(id, ultimoD.tipos[id])})`)],
      ...ultimoD.datas.map((k, t) => [k, ...ultimoD.cols.map((c) => numCSV(c[t]))]),
    ];
    baixar(`quantlab-dados-${QL_EST.f}.csv`, new Blob(["﻿" + qlCSV(L2)], {type: "text/csv;charset=utf-8"}));
    aviso("Dados baixados.");
  };
  bLink.onclick = () => {
    const u = new URL(location.href);
    u.searchParams.set("ql", JSON.stringify(QL_EST));
    u.hash = "quantlab";
    (navigator.clipboard ? navigator.clipboard.writeText(u.toString()) : Promise.reject())
      .then(() => aviso("Link copiado."))
      .catch(() => {
        history.replaceState(null, "", u.toString());
        aviso("Link na barra de endereço.");
      });
  };
  // ---- estudos prontos
  const se = secao(
    "Estudos prontos do Quant Lab",
    "Perguntas comuns de investimento já configuradas. Ao abrir, as escolhas ficam editáveis no laboratório acima.",
  );
  const lista = el("div", {class: "ql-estudos"});
  se.appendChild(lista);
  (QLC.estudos || []).forEach((es) => {
    const b = el("button", {type: "button", class: "opcao", text: "Abrir"});
    b.onclick = () => {
      qlEscolherFerramenta(es.ferramenta, es);
      atualizar();
      s.scrollIntoView({behavior: "smooth", block: "start"});
    };
    lista.appendChild(
      el(
        "div",
        {class: "ql-estudo"},
        el("h3", {text: es.nome}),
        el("p", {text: es.pergunta}),
        el("p", {class: "nota", text: `Ferramenta: ${qlFerr(es.ferramenta).nome}. Cuidados: ${es.cuidados || ""}`}),
        b,
      ),
    );
  });
  // ---- temas
  const st = secao("Cuidados com estatística em investimentos", "Os erros mais comuns ao tirar conclusões de dados históricos.");
  (QLC.temas || []).forEach((t) =>
    st.appendChild(
      el(
        "details",
        {class: "explica"},
        el("summary", {}, el("i", {"data-lucide": "alert-triangle"}), t.titulo),
        el("p", {text: t.texto}),
        t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
      ),
    ),
  );
  // ---- séries e referências
  const ss = secao("Séries disponíveis no Quant Lab", "Fonte, natureza do dado e se a fonte permite baixar os dados.");
  const caixaS = el("div");
  ss.appendChild(caixaS);
  ss.appendChild(el("p", {class: "nota", text: QLC.nota_dados || ""}));
  recolherSecao(ss, "Ver as séries e as fontes");
  const sr = secao("Referências do Quant Lab", "Artigos em que se baseiam os métodos e os avisos.");
  sr.appendChild(
    recolhe(
      "Ver as referências",
      el(
        "ul",
        {class: "ql-ref"},
        (QLC.referencias || []).map((r) => el("li", {text: r})),
      ),
    ),
  );
  explica(
    sr,
    "Os testes de raiz unitária usam as tabelas de MacKinnon como implementadas no statsmodels; as contas do laboratório são conferidas automaticamente contra NumPy, SciPy e statsmodels a cada mudança no código.",
    "Mostrar de onde vem cada método permite conferir as fórmulas e entender as hipóteses por trás dos números.",
  );
  res.appendChild(el("p", {class: "nota", text: "Carregando as séries do laboratório…"}));
  qlCarregar()
    .then(() => {
      const prm = new URLSearchParams(location.search).get("ql");
      let ok2 = false;
      if (prm && QL_EST.estudo == null) {
        try {
          ok2 = qlSanear(JSON.parse(prm));
        } catch (err) {
          ok2 = false;
        }
      }
      if (!ok2 && QL_EST.f === "correlacao" && !QL_EST._ini) {
        const ini = (QLC.estudos || [])[0];
        if (ini) qlEscolherFerramenta(ini.ferramenta, ini);
      }
      QL_EST._ini = true;
      tabela(
        caixaS,
        ["Série", "Grupo", "Fonte", "Natureza", "Unidade", "Desde", "Frequência", "Oficial", "Exportação"],
        Object.entries(QLB.series).map(([id, x]) => [
          x.nome,
          x.grupo,
          x.fonte,
          {preco: "preço", indice: "índice", nivel: "nível", var: "variação"}[x.natureza] || x.natureza,
          x.unidade,
          x.inicio ? (x.inicio.length === 7 ? x.inicio.slice(5) + "/" + x.inicio.slice(0, 4) : fd(x.inicio)) : "–",
          x.freq === "D" ? "diária" : "mensal",
          x.oficial ? "sim" : "não",
          x.exportacao ? "liberada" : "só consulta",
        ]),
      );
      atualizar();
    })
    .catch((err) => {
      res.replaceChildren(
        el("p", {
          class: "vazio",
          text: "Não foi possível carregar as séries do laboratório (" + err.message + "). Tente recarregar a página.",
        }),
      );
    });
}
