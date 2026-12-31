// ---------------- núcleo estatístico: regressão

// MQO com constante opcional. Erros-padrão clássicos e de Newey-West (HAC, núcleo de Bartlett).
function mqo(y, X, {constante = true, nw = null} = {}) {
  const linhas = [];
  for (let i = 0; i < y.length; i++) if (ok(y[i]) && X.every((c) => ok(c[i]))) linhas.push(i);
  const n = linhas.length,
    k = X.length + (constante ? 1 : 0);
  if (n <= k + 1) return null;
  const M = linhas.map((i) => (constante ? [1] : []).concat(X.map((c) => c[i]))),
    Y = linhas.map((i) => y[i]);
  const Mt = transp(M),
    XtXi = inversa(mult(Mt, M));
  if (!XtXi) return null;
  const b = mult(
    XtXi,
    mult(
      Mt,
      Y.map((v) => [v]),
    ),
  ).map((r) => r[0]);
  const ajust = M.map((r) => r.reduce((a, v, j) => a + v * b[j], 0)),
    e = Y.map((v, i) => v - ajust[i]);
  const sse = e.reduce((a, v) => a + v * v, 0),
    my = media(Y),
    sst = Y.reduce((a, v) => a + (v - my) ** 2, 0);
  const gl = n - k,
    s2 = sse / gl;
  const r2 = constante ? 1 - sse / sst : 1 - sse / Y.reduce((a, v) => a + v * v, 0);
  const r2aj = 1 - ((1 - r2) * (n - (constante ? 1 : 0))) / gl;
  let cov = XtXi.map((r) => r.map((v) => v * s2)),
    tipoEp = "clássico";
  if (nw != null) {
    // S = Σ e²xx' + Σ_l w_l Σ e_t e_{t−l}(x_t x'_{t−l} + x_{t−l} x'_t); cov = (X'X)⁻¹ S (X'X)⁻¹
    const L = nw === "auto" ? Math.floor(4 * Math.pow(n / 100, 2 / 9)) : nw,
      S = Array.from({length: k}, () => new Array(k).fill(0));
    for (let t = 0; t < n; t++) for (let a = 0; a < k; a++) for (let c = 0; c < k; c++) S[a][c] += e[t] * e[t] * M[t][a] * M[t][c];
    for (let l = 1; l <= L; l++) {
      const w = 1 - l / (L + 1);
      for (let t = l; t < n; t++) {
        const f = w * e[t] * e[t - l];
        for (let a = 0; a < k; a++) for (let c = 0; c < k; c++) S[a][c] += f * (M[t][a] * M[t - l][c] + M[t - l][a] * M[t][c]);
      }
    }
    cov = mult(mult(XtXi, S), XtXi);
    tipoEp = `Newey-West com ${L} defasagens`;
  }
  const ep = cov.map((r, i) => Math.sqrt(Math.max(r[i], 0))),
    t = b.map((v, i) => (ep[i] > 0 ? v / ep[i] : null));
  const p = t.map((v) => (v == null ? null : 2 * (1 - tCdf(Math.abs(v), gl))));
  const kx = k - (constante ? 1 : 0),
    F = constante && kx > 0 && r2 < 1 ? r2 / kx / ((1 - r2) / gl) : null;
  let dw = 0;
  for (let i = 1; i < n; i++) dw += (e[i] - e[i - 1]) ** 2;
  dw /= sse || 1;
  const ll = (-n / 2) * (Math.log(2 * Math.PI) + Math.log(sse / n) + 1);
  return {
    coef: b,
    ep,
    t,
    p,
    r2,
    r2aj,
    F,
    pF: F == null ? null : 1 - fCdf(F, kx, gl),
    n,
    k,
    gl,
    residuos: e,
    linhas,
    ajustados: ajust,
    dw,
    s: Math.sqrt(s2),
    ll,
    aic: -2 * ll + 2 * k,
    bic: -2 * ll + Math.log(n) * k,
    tipoEp,
    cov,
  };
}
function vif(X) {
  // fator de inflação da variância de cada regressor
  return X.map((c, j) => {
    const r = mqo(
      c,
      X.filter((_, i) => i !== j),
    );
    return r && X.length > 1 ? 1 / Math.max(1 - r.r2, 1e-12) : 1;
  });
}
function rolante(n, janela, f) {
  const out = new Array(n).fill(null);
  for (let i = janela - 1; i < n; i++) out[i] = f(i + 1 - janela, i + 1);
  return out;
}
function correlacaoMovel(x, y, janela) {
  return rolante(x.length, janela, (a, b) => {
    const [u] = pares(x.slice(a, b), y.slice(a, b));
    return u.length >= Math.max(10, janela * 0.8) ? correlacao(x.slice(a, b), y.slice(a, b)) : null;
  });
}
function betaMovel(y, X, janela) {
  return rolante(y.length, janela, (a, b) => {
    const r = mqo(
      y.slice(a, b),
      X.map((c) => c.slice(a, b)),
    );
    return r && r.n >= Math.max(12, janela * 0.8) ? r : null;
  });
}
function correlacaoDefasada(x, y, maxDef) {
  // corr(x_{t−l}, y_t): l > 0 quer dizer x antes de y
  const out = [];
  for (let l = -maxDef; l <= maxDef; l++) {
    const xs = [],
      ys = [];
    for (let t = 0; t < y.length; t++) {
      const s = t - l;
      if (s >= 0 && s < x.length) {
        xs.push(x[s]);
        ys.push(y[t]);
      }
    }
    const r = correlacao(xs, ys),
      n = pares(xs, ys)[0].length;
    out.push({def: l, r, n, ...testeCorrelacao(r, n)});
  }
  return out;
}
