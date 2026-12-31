// ---------------- núcleo estatístico: estacionariedade e cointegração

// ADF como no statsmodels (adfuller): escolha da defasagem por AIC/BIC na amostra comum e reestimação com a escolhida.
let MK = null;
function tabelasMacKinnon(t) {
  MK = t;
}
function polyval(c, x) {
  return c.reduce((a, v, i) => a + v * x ** i, 0);
}
function mackinnonP(stat, reg = "c", N = 1) {
  if (!MK) return null;
  const mx = MK.tau_max[reg][N - 1],
    mn = MK.tau_min[reg][N - 1],
    st = MK.tau_star[reg][N - 1];
  if (mx != null && stat > mx) return 1;
  if (stat < mn) return 0;
  return normCdf(polyval(stat <= st ? MK.smallp[reg][N - 1] : MK.largep[reg][N - 1], stat));
}
function mackinnonCrit(reg = "c", N = 1, nobs = Infinity) {
  if (!MK) return null;
  const t = MK.crit2010[reg][N - 1];
  return t.map((c) => (nobs === Infinity ? c[0] : c[0] + c[1] / nobs + c[2] / nobs ** 2 + c[3] / nobs ** 3));
}
function adfRegressao(x, lag, reg, inicio) {
  // Δx_t = a + b·t + γ x_{t−1} + Σ φ_j Δx_{t−j}; amostra a partir de t = inicio (índice em Δx)
  const dx = x.slice(1).map((v, i) => v - x[i]),
    y = [],
    cols = [[]];
  for (let j = 0; j < lag; j++) cols.push([]);
  const tend = [];
  for (let t = inicio; t < dx.length; t++) {
    y.push(dx[t]);
    cols[0].push(x[t]);
    for (let j = 1; j <= lag; j++) cols[j].push(dx[t - j]);
    tend.push(t + 1);
  }
  const X = reg === "ct" ? [...cols, tend] : cols;
  return mqo(y, X, {constante: reg !== "n"});
}
function adf(serie, {reg = "c", maxlag = null, autolag = "aic"} = {}) {
  const x = limpar(serie),
    n = x.length;
  if (n < 20) return null;
  const ntr = reg === "n" ? 0 : reg.length;
  let ml = maxlag == null ? Math.min(Math.floor(n / 2) - ntr - 1, Math.ceil(12 * Math.pow(n / 100, 0.25))) : maxlag;
  if (ml < 0) return null;
  let lag = ml;
  if (autolag) {
    let melhor = Infinity;
    const idx = reg === "n" ? 0 : 1;
    for (let l = 0; l <= ml; l++) {
      const r = adfRegressao(x, l, reg, ml);
      if (!r) continue;
      const ic = autolag === "bic" ? r.bic : r.aic;
      if (ic < melhor - 1e-12) {
        melhor = ic;
        lag = l;
      }
    }
  }
  const r = adfRegressao(x, lag, reg, lag);
  if (!r) return null;
  const j = reg === "n" ? 0 : 1,
    stat = r.t[j],
    nobs = r.n;
  return {estatistica: stat, p: mackinnonP(stat, reg, 1), defasagens: lag, nobs, criticos: mackinnonCrit(reg, 1, nobs), gamma: r.coef[j]};
}
// KPSS (Kwiatkowski et al., 1992); H0: estacionária. Defasagens: int(ceil(12·(n/100)^(1/4))) ("legacy" no statsmodels).
function kpss(serie, {reg = "c", lags = null} = {}) {
  const x = limpar(serie),
    n = x.length;
  if (n < 20) return null;
  let e;
  if (reg === "ct") {
    const r = mqo(x, [x.map((_, i) => i + 1)]);
    e = r.residuos;
  } else {
    const m = media(x);
    e = x.map((v) => v - m);
  }
  const L = lags == null ? Math.ceil(12 * Math.pow(n / 100, 0.25)) : lags;
  let s = 0,
    eta = 0;
  for (const v of e) {
    s += v;
    eta += s * s;
  }
  eta /= n * n;
  let s2 = e.reduce((a, v) => a + v * v, 0) / n;
  for (let l = 1; l <= L; l++) {
    let c = 0;
    for (let t = l; t < n; t++) c += e[t] * e[t - l];
    s2 += (2 * (1 - l / (L + 1)) * c) / n;
  }
  const stat = eta / s2,
    crit = reg === "ct" ? [0.216, 0.146, 0.119] : [0.739, 0.463, 0.347]; // 1%, 5%, 10%
  const tab =
    reg === "ct"
      ? [
          [0.216, 0.01],
          [0.176, 0.025],
          [0.146, 0.05],
          [0.119, 0.1],
        ]
      : [
          [0.739, 0.01],
          [0.574, 0.025],
          [0.463, 0.05],
          [0.347, 0.1],
        ];
  let p;
  if (stat >= tab[0][0]) p = "< 0,01";
  else if (stat <= tab[3][0]) p = "> 0,10";
  else {
    for (let i = 0; i < 3; i++)
      if (stat <= tab[i][0] && stat >= tab[i + 1][0]) {
        const f = (stat - tab[i + 1][0]) / (tab[i][0] - tab[i + 1][0]);
        p = tab[i + 1][1] + f * (tab[i][1] - tab[i + 1][1]);
      }
  }
  return {estatistica: stat, p, defasagens: L, nobs: n, criticos: crit};
}
// Engle e Granger em dois passos, como statsmodels.tsa.stattools.coint (trend "c").
function engleGranger(y, X, {autolag = "aic", maxlag = null} = {}) {
  const r = mqo(y, X);
  if (!r) return null;
  const a = adf(r.residuos, {reg: "n", autolag, maxlag});
  if (!a) return null;
  const N = X.length + 1;
  return {
    estatistica: a.estatistica,
    p: mackinnonP(a.estatistica, "c", N),
    criticos: mackinnonCrit("c", N, r.n - 1),
    defasagens: a.defasagens,
    coef: r.coef,
    residuos: r.residuos,
    linhas: r.linhas,
    n: r.n,
  };
}
