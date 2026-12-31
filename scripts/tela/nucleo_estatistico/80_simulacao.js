// ---------------- núcleo estatístico: simulação

function semente(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normalAleatoria(rnd) {
  let u = 0;
  while (u === 0) u = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
}
function cholesky(S) {
  const n = S.length,
    L = Array.from({length: n}, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = S[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 0) return null;
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  return L;
}
// Monte Carlo de uma carteira: "bootstrap" sorteia blocos de meses históricos (preserva correlação e caudas);
// "normal" usa médias e covariâncias com retornos normais multivariados. Retornos em %, pesos somam 1.
function monteCarlo(retornos, pesos, {horizonte = 12, n = 5000, metodo = "bootstrap", bloco = 3, seed = 42} = {}) {
  const T = retornos[0].length,
    linhas = [];
  for (let t = 0; t < T; t++) if (retornos.every((c) => ok(c[t]))) linhas.push(t);
  if (linhas.length < 24) return null;
  const rnd = semente(seed),
    k = retornos.length;
  const R = linhas.map((t) => retornos.map((c) => c[t] / 100));
  let L = null,
    mu = null;
  if (metodo === "normal") {
    mu = retornos.map((c) => media(linhas.map((t) => c[t])) / 100);
    const S = retornos.map((a) =>
      retornos.map(
        (b) =>
          covariancia(
            linhas.map((t) => a[t]),
            linhas.map((t) => b[t]),
          ) / 1e4,
      ),
    );
    L = cholesky(S);
    if (!L) return null;
  }
  const finais = [],
    caminhos = Array.from({length: horizonte + 1}, () => []);
  for (let s = 0; s < n; s++) {
    let v = 1;
    caminhos[0].push(1);
    let h = 0;
    while (h < horizonte) {
      if (metodo === "normal") {
        const z = Array.from({length: k}, () => normalAleatoria(rnd));
        const r = mu.map((m, i) => m + L[i].reduce((a, l, j) => a + l * z[j], 0));
        v *= 1 + r.reduce((a, x, i) => a + x * pesos[i], 0);
        h++;
        caminhos[h].push(v);
      } else {
        const ini = Math.floor(rnd() * (R.length - bloco + 1));
        for (let b = 0; b < bloco && h < horizonte; b++) {
          const r = R[ini + b];
          v *= 1 + r.reduce((a, x, i) => a + x * pesos[i], 0);
          h++;
          caminhos[h].push(v);
        }
      }
    }
    finais.push(v);
  }
  const leque = caminhos.map((c) => ({
    p5: quantil(c, 0.05),
    p25: quantil(c, 0.25),
    p50: quantil(c, 0.5),
    p75: quantil(c, 0.75),
    p95: quantil(c, 0.95),
  }));
  return {
    leque,
    finais,
    probPerda: (finais.filter((v) => v < 1).length / n) * 100,
    mediana: quantil(finais, 0.5),
    p5: quantil(finais, 0.05),
    p95: quantil(finais, 0.95),
    amostra: linhas.length,
  };
}
