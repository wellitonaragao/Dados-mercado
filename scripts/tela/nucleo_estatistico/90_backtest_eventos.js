// ---------------- núcleo estatístico: backtest e estudo de eventos

// Regras simples, com o sinal de t aplicado no retorno de t + 1 (sem olhar o futuro). Retornos em %.
function backtest(ret, caixa, sinal, {custoBps = 0} = {}) {
  const n = ret.length,
    eq = [],
    bh = [];
  let v = 1,
    b = 1,
    trocas = 0,
    ant = 0,
    dentro = 0,
    m = 0;
  for (let t = 0; t < n; t++) {
    const s = t > 0 && ok(sinal[t - 1]) ? sinal[t - 1] : null;
    // sem rendimento do caixa não há teste: contar 0% puniria a regra (o CDI da base começa em 2008)
    if (!ok(ret[t]) || s == null || !ok(caixa[t])) {
      eq.push(null);
      bh.push(m && ok(ret[t]) ? (b *= 1 + ret[t] / 100) : null);
      continue;
    }
    const r = s * ret[t] + (1 - s) * caixa[t],
      giro = Math.abs(s - ant);
    v *= (1 + r / 100) * (1 - (giro * custoBps) / 1e4);
    b *= 1 + ret[t] / 100;
    if (giro > 0) trocas++;
    ant = s;
    dentro += s;
    m++;
    eq.push(v);
    bh.push(b);
  }
  return {estrategia: eq, comprado: bh, trocas, exposicaoMedia: m ? (dentro / m) * 100 : null, periodos: m};
}
function metricas(nivel, periodosAno, rfRet = null) {
  const v = nivel.map((x, i) => [x, i]).filter(([x]) => ok(x));
  if (v.length < 3) return null;
  const r = [];
  for (let i = 1; i < v.length; i++) r.push((v[i][0] / v[i - 1][0] - 1) * 100);
  const anos = (v.length - 1) / periodosAno,
    cagr = (Math.pow(v[v.length - 1][0] / v[0][0], 1 / anos) - 1) * 100;
  const vol = volatilidade(r, periodosAno);
  let sharpe = null;
  if (rfRet) {
    const ex = [];
    for (let i = 1; i < v.length; i++) {
      const c = rfRet[v[i][1]];
      if (ok(c)) ex.push(r[i - 1] - c);
    }
    const s = desvio(ex);
    sharpe = s ? (media(ex) / s) * Math.sqrt(periodosAno) : null;
  }
  return {cagr, vol, sharpe, maxDD: drawdown(v.map((x) => x[0])).maximo, n: r.length};
}
// Estudo de eventos: retorno anormal = retorno − retorno normal (média da janela de estimação ou modelo de mercado).
function estudoEventos(ret, mercado, indices, {antes = 5, depois = 5, estim = 120, folga = 10, modelo = "media"} = {}) {
  const linhas = [];
  for (const e of indices) {
    const ini = e - folga - estim,
      fim = e - folga;
    if (ini < 0 || e + depois >= ret.length) continue;
    const ry = ret.slice(ini, fim);
    let a = media(ry),
      b = 0,
      s;
    if (modelo === "mercado" && mercado) {
      const r = mqo(ry, [mercado.slice(ini, fim)]);
      if (!r) continue;
      a = r.coef[0];
      b = r.coef[1];
      s = r.s;
    } else s = desvio(ry);
    if (!ok(a) || !s) continue;
    const ar = [];
    for (let k = -antes; k <= depois; k++) {
      const t = e + k,
        rm = mercado && ok(mercado[t]) ? mercado[t] : 0;
      ar.push(ok(ret[t]) ? ret[t] - a - b * rm : null);
    }
    let c = 0;
    const car = ar.map((x) => (c += ok(x) ? x : 0));
    linhas.push({indice: e, ar, car, s});
  }
  if (!linhas.length) return null;
  const L = antes + depois + 1,
    medAr = [],
    medCar = [],
    tCar = [];
  for (let j = 0; j < L; j++) {
    medAr.push(media(linhas.map((l) => l.ar[j])));
    const cs = linhas.map((l) => l.car[j]);
    medCar.push(media(cs));
    const sd = desvio(cs);
    tCar.push(sd && linhas.length > 2 ? media(cs) / (sd / Math.sqrt(linhas.length)) : null);
  }
  const tf = tCar[L - 1],
    pf = tf == null ? null : 2 * (1 - tCdf(Math.abs(tf), linhas.length - 1));
  return {eventos: linhas, mediaAR: medAr, mediaCAR: medCar, tCAR: tCar, pFinal: pf, rel: Array.from({length: L}, (_, j) => j - antes)};
}
