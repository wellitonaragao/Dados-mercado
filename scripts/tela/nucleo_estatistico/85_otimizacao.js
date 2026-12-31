// ---------------- núcleo estatístico: otimização (média-variância com limites)

function projetarSimplexLimitado(v, lo, hi) {
  // projeta em {Σw = 1, lo ≤ w ≤ hi} por bissecção no deslocamento
  let a = Math.min(...v.map((x, i) => x - hi[i])) - 1,
    b = Math.max(...v.map((x, i) => x - lo[i])) + 1;
  const soma = (s) => v.reduce((t, x, i) => t + Math.min(hi[i], Math.max(lo[i], x - s)), 0);
  for (let it = 0; it < 200; it++) {
    const m = (a + b) / 2;
    if (soma(m) > 1) a = m;
    else b = m;
  }
  const s = (a + b) / 2;
  return v.map((x, i) => Math.min(hi[i], Math.max(lo[i], x - s)));
}
function otimizarMV(mu, S, lambda, lo, hi) {
  // max w'μ − λ/2 w'Σw  (gradiente projetado com passo 1/Lipschitz)
  const k = mu.length;
  let w = projetarSimplexLimitado(new Array(k).fill(1 / k), lo, hi);
  const Lp = Math.max(1e-12, lambda * autoSimetrica(S).valores[0]),
    passo = 1 / Lp;
  for (let it = 0; it < 5000; it++) {
    const g = mu.map((m, i) => m - lambda * S[i].reduce((a, s, j) => a + s * w[j], 0));
    const nw = projetarSimplexLimitado(
      w.map((x, i) => x + passo * g[i]),
      lo,
      hi,
    );
    const d = nw.reduce((a, x, i) => a + Math.abs(x - w[i]), 0);
    w = nw;
    if (d < 1e-10) break;
  }
  return w;
}
function minimaVariancia(S, lo, hi) {
  // min w'Σw
  const k = S.length;
  let w = projetarSimplexLimitado(new Array(k).fill(1 / k), lo, hi),
    passo = 1 / Math.max(1e-12, autoSimetrica(S).valores[0]);
  for (let it = 0; it < 8000; it++) {
    const g = S.map((r) => r.reduce((a, s, j) => a + s * w[j], 0));
    const nw = projetarSimplexLimitado(
      w.map((x, i) => x - passo * g[i]),
      lo,
      hi,
    );
    const d = nw.reduce((a, x, i) => a + Math.abs(x - w[i]), 0);
    w = nw;
    if (d < 1e-11) break;
  }
  return w;
}
function fronteira(mu, S, {lo, hi, rf = 0, pontos = 30} = {}) {
  const k = mu.length;
  lo = lo || new Array(k).fill(0);
  hi = hi || new Array(k).fill(1);
  const risco = (w) =>
    Math.sqrt(
      Math.max(
        0,
        w.reduce((a, x, i) => a + x * S[i].reduce((b, s, j) => b + s * w[j], 0), 0),
      ),
    );
  const ret = (w) => w.reduce((a, x, i) => a + x * mu[i], 0);
  const wmin = minimaVariancia(S, lo, hi),
    sol = [{w: wmin, ret: ret(wmin), risco: risco(wmin)}];
  const escala = Math.max(...S.map((r, i) => r[i])) || 1;
  for (let i = 0; i < pontos; i++) {
    const lam = Math.pow(10, 3 - (4 * i) / (pontos - 1)) / escala;
    const w = otimizarMV(mu, S, lam, lo, hi);
    sol.push({w, ret: ret(w), risco: risco(w), lambda: lam});
  }
  const pts = sol.sort((a, b) => a.risco - b.risco).filter((p, i, a) => i === 0 || p.ret > a[i - 1].ret + 1e-9);
  let melhor = null;
  for (const p of pts) {
    const sh = p.risco > 0 ? (p.ret - rf) / p.risco : -Infinity;
    if (!melhor || sh > melhor.sharpe) melhor = {...p, sharpe: sh};
  }
  return {pontos: pts, minimaVariancia: sol.find((p) => p.w === wmin), maxSharpe: melhor};
}
