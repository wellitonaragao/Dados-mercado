// ---------------- Quant Lab: correlação e regressão

function qlCorrelacao(e, out) {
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
}

function qlCorrelacaoMovel(e, out) {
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
}

function qlMatrizCorrelacao(e, out) {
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
}

function qlCorrelacaoDefasada(e, out) {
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
}

function qlRegressao(e, out, extra = {}) {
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
}

function qlRegressaoMovel(e, out) {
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
}
