// ---------------- núcleo estatístico: estatística básica

const ok = (v) => v !== null && v !== undefined && Number.isFinite(v);
function limpar(x) {
  return x.filter(ok);
}
function media(x) {
  const v = limpar(x);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
function variancia(x, ddof = 1) {
  const v = limpar(x);
  if (v.length <= ddof) return null;
  const m = media(v);
  return v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - ddof);
}
function desvio(x, ddof = 1) {
  const s = variancia(x, ddof);
  return s == null ? null : Math.sqrt(s);
}
function pares(x, y) {
  const a = [],
    b = [];
  for (let i = 0; i < x.length; i++)
    if (ok(x[i]) && ok(y[i])) {
      a.push(x[i]);
      b.push(y[i]);
    }
  return [a, b];
}
function covariancia(x, y) {
  const [a, b] = pares(x, y);
  if (a.length < 2) return null;
  const ma = media(a),
    mb = media(b);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - ma) * (b[i] - mb);
  return s / (a.length - 1);
}
function correlacao(x, y) {
  const [a, b] = pares(x, y);
  if (a.length < 3) return null;
  const ma = media(a),
    mb = media(b);
  let sab = 0,
    saa = 0,
    sbb = 0;
  for (let i = 0; i < a.length; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null;
}
// Correlação de Spearman: Pearson dos postos (empates recebem a média dos postos).
function postos(v) {
  const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(v.length);
  for (let i = 0; i < o.length;) {
    let j = i;
    while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++;
    for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}
function spearman(x, y) {
  const [a, b] = pares(x, y);
  return a.length < 3 ? null : correlacao(postos(a), postos(b));
}
function testeCorrelacao(r, n) {
  // H0: correlação zero; t com n − 2 graus de liberdade
  if (r == null || n < 4 || Math.abs(r) >= 1) return {t: null, p: null};
  const t = r * Math.sqrt((n - 2) / (1 - r * r));
  return {t, p: 2 * (1 - tCdf(Math.abs(t), n - 2))};
}
function intervaloCorrelacao(r, n, conf = 0.95) {
  // transformação de Fisher
  if (r == null || n < 5 || Math.abs(r) >= 1) return [null, null];
  const z = Math.atanh(r),
    se = 1 / Math.sqrt(n - 3),
    q = normInv(1 - (1 - conf) / 2);
  return [Math.tanh(z - q * se), Math.tanh(z + q * se)];
}
function quantil(x, q) {
  // tipo 7 (o mesmo do NumPy e do Excel)
  const v = limpar(x).sort((a, b) => a - b);
  if (!v.length) return null;
  const h = (v.length - 1) * q,
    lo = Math.floor(h),
    hi = Math.ceil(h);
  return v[lo] + (h - lo) * (v[hi] - v[lo]);
}
function percentilDe(x, valor) {
  // % de observações menores + metade das iguais
  const v = limpar(x);
  if (!v.length || !ok(valor)) return null;
  let menor = 0,
    igual = 0;
  for (const a of v) {
    if (a < valor) menor++;
    else if (a === valor) igual++;
  }
  return ((menor + igual / 2) / v.length) * 100;
}
function assimetria(x) {
  // momento amostral g1 (sem correção de viés, igual ao scipy.stats.skew)
  const v = limpar(x),
    n = v.length;
  if (n < 3) return null;
  const m = media(v);
  let m2 = 0,
    m3 = 0;
  for (const a of v) {
    m2 += (a - m) ** 2;
    m3 += (a - m) ** 3;
  }
  m2 /= n;
  m3 /= n;
  return m2 > 0 ? m3 / m2 ** 1.5 : null;
}
function curtoseExcesso(x) {
  // g2 = m4/m2² − 3 (scipy.stats.kurtosis, fisher=True, bias=True)
  const v = limpar(x),
    n = v.length;
  if (n < 4) return null;
  const m = media(v);
  let m2 = 0,
    m4 = 0;
  for (const a of v) {
    m2 += (a - m) ** 2;
    m4 += (a - m) ** 4;
  }
  m2 /= n;
  m4 /= n;
  return m2 > 0 ? m4 / (m2 * m2) - 3 : null;
}
function jarqueBera(x) {
  const n = limpar(x).length,
    s = assimetria(x),
    k = curtoseExcesso(x);
  if (s == null || k == null) return {jb: null, p: null};
  const jb = (n / 6) * (s * s + (k * k) / 4);
  return {jb, p: Math.exp(-jb / 2)}; // qui-quadrado com 2 g.l.
}
function zscores(x, janela = null) {
  if (!janela) {
    const m = media(x),
      s = desvio(x);
    return x.map((v) => (ok(v) && s ? (v - m) / s : null));
  }
  return x.map((v, i) => {
    if (!ok(v) || i + 1 < janela) return null;
    const w = x.slice(i + 1 - janela, i + 1),
      s = desvio(w);
    return s ? (v - media(w)) / s : null;
  });
}
function zExpandido(x, minimo = 36) {
  // usa só o passado até cada data (igual ao dos indicadores próprios)
  const out = [];
  let n = 0,
    m = 0,
    s2 = 0;
  for (const v of x) {
    if (!ok(v)) {
      out.push(null);
      continue;
    }
    n++;
    const d = v - m;
    m += d / n;
    s2 += d * (v - m);
    const s = n > 1 ? Math.sqrt(s2 / (n - 1)) : 0;
    out.push(n >= minimo && s > 0 ? (v - m) / s : null);
  }
  return out;
}
function histograma(x, nb = 30) {
  const v = limpar(x);
  if (v.length < 2) return [];
  const lo = Math.min(...v),
    hi = Math.max(...v),
    w = (hi - lo) / nb || 1;
  const c = new Array(nb).fill(0);
  for (const a of v) c[Math.min(nb - 1, Math.floor((a - lo) / w))]++;
  return c.map((k, i) => ({x0: lo + i * w, x1: lo + (i + 1) * w, n: k, dens: k / (v.length * w)}));
}
