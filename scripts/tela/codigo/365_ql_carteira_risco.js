// ---------------- Quant Lab: carteira, risco e simulação

function qlBacktest(e, out) {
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
}

function qlEventos(e, out) {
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
}

function qlMontecarlo(e, out) {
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
}

function qlCenarios(e, out) {
  const o2 = {tabelas: [], graficos: [], avisos: []};
  const d = qlRegressao(e, o2, {semGrafico: true});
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
}

function qlEstresse(e, out) {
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
}

function qlVar(e, out) {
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
}

function qlDrawdown(e, out) {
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
}

function qlFronteira(e, out) {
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
}
