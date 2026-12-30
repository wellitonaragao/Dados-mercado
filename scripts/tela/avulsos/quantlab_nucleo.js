// Quant Lab (etapa 11): núcleo estatístico que roda no navegador. Sem dependências: só matemática.
// O mesmo arquivo entra na página (scripts/gerar_painel.py o copia para dentro do modelo) e é testado pelo Node
// em testes/test_quantlab.py contra NumPy, SciPy e valores de referência do statsmodels.
// Convenção: séries são arrays de números ou null (dado ausente); nada é preenchido.
/* eslint-disable no-unused-vars */
const QL = (function () {
  "use strict";
  const ok = (v) => v !== null && v !== undefined && Number.isFinite(v);

  // ------------------------------------------------------------------ estatística básica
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

  // ------------------------------------------------------------------ distribuições
  function normCdf(x) {
    // Abramowitz e Stegun 7.1.26 via erf, erro < 1,5e-7
    const t = 1 / (1 + (0.3275911 * Math.abs(x)) / Math.SQRT2);
    const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp((-x * x) / 2);
    return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
  }
  function normInv(p) {
    // algoritmo de Acklam (erro relativo < 1,2e-9)
    if (p <= 0) return -Infinity;
    if (p >= 1) return Infinity;
    const a = [
      -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
    ];
    const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
    const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
    const pl = 0.02425;
    let q, r;
    if (p < pl) {
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    if (p > 1 - pl) {
      q = Math.sqrt(-2 * Math.log(1 - p));
      return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    q = p - 0.5;
    r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  function lnGama(z) {
    // Lanczos (g = 7, 9 termos)
    const g = 7,
      c = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
        -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
      ];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGama(1 - z);
    z -= 1;
    let x = c[0];
    for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
    const t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  function betaCf(a, b, x) {
    // fração contínua da beta incompleta (Numerical Recipes, betacf)
    const MAXIT = 300,
      EPS = 3e-14,
      FPMIN = 1e-300;
    let qab = a + b,
      qap = a + 1,
      qam = a - 1,
      c = 1,
      d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= MAXIT; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      h *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  function betaInc(a, b, x) {
    // beta incompleta regularizada I_x(a, b)
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lnGama(a + b) - lnGama(a) - lnGama(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (bt * betaCf(a, b, x)) / a : 1 - (bt * betaCf(b, a, 1 - x)) / b;
  }
  function tCdf(t, gl) {
    const x = gl / (gl + t * t),
      p = 0.5 * betaInc(gl / 2, 0.5, x);
    return t >= 0 ? 1 - p : p;
  }
  function fCdf(f, d1, d2) {
    return f <= 0 ? 0 : betaInc(d1 / 2, d2 / 2, (d1 * f) / (d1 * f + d2));
  }
  function gamaInc(a, x) {
    // gama incompleta regularizada inferior P(a, x)
    if (x <= 0) return 0;
    if (x < a + 1) {
      let ap = a,
        s = 1 / a,
        del = s;
      for (let n = 0; n < 500; n++) {
        ap++;
        del *= x / ap;
        s += del;
        if (Math.abs(del) < Math.abs(s) * 1e-15) break;
      }
      return s * Math.exp(-x + a * Math.log(x) - lnGama(a));
    }
    let b = x + 1 - a,
      c = 1e300,
      d = 1 / b,
      h = d;
    for (let i = 1; i < 500; i++) {
      const an = -i * (i - a);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c;
      if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-15) break;
    }
    return 1 - Math.exp(-x + a * Math.log(x) - lnGama(a)) * h;
  }
  function chi2Cdf(x, gl) {
    return gamaInc(gl / 2, x / 2);
  }

  // ------------------------------------------------------------------ álgebra linear
  function transp(A) {
    return A[0].map((_, j) => A.map((r) => r[j]));
  }
  function mult(A, B) {
    const n = A.length,
      m = B[0].length,
      k = B.length,
      C = [];
    for (let i = 0; i < n; i++) {
      const r = new Array(m).fill(0);
      for (let t = 0; t < k; t++) {
        const a = A[i][t];
        if (a) for (let j = 0; j < m; j++) r[j] += a * B[t][j];
      }
      C.push(r);
    }
    return C;
  }
  function inversa(A) {
    // Gauss-Jordan com pivô parcial; null se singular
    const n = A.length,
      M = A.map((r, i) => [...r, ...Array.from({length: n}, (_, j) => (i === j ? 1 : 0))]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      const piv = M[c][c];
      for (let j = 0; j < 2 * n; j++) M[c][j] /= piv;
      for (let r = 0; r < n; r++)
        if (r !== c) {
          const f = M[r][c];
          if (f) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j];
        }
    }
    return M.map((r) => r.slice(n));
  }
  function autoSimetrica(S) {
    // Jacobi cíclico: autovalores (decrescentes) e autovetores (colunas)
    const n = S.length,
      A = S.map((r) => [...r]),
      V = Array.from({length: n}, (_, i) => Array.from({length: n}, (_, j) => (i === j ? 1 : 0)));
    for (let it = 0; it < 100; it++) {
      let off = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2;
      if (off < 1e-22) break;
      for (let p = 0; p < n; p++)
        for (let q = p + 1; q < n; q++) {
          if (Math.abs(A[p][q]) < 1e-300) continue;
          const th = (A[q][q] - A[p][p]) / (2 * A[p][q]),
            t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)),
            c = 1 / Math.sqrt(t * t + 1),
            s = t * c;
          for (let k = 0; k < n; k++) {
            const akp = A[k][p],
              akq = A[k][q];
            A[k][p] = c * akp - s * akq;
            A[k][q] = s * akp + c * akq;
          }
          for (let k = 0; k < n; k++) {
            const apk = A[p][k],
              aqk = A[q][k];
            A[p][k] = c * apk - s * aqk;
            A[q][k] = s * apk + c * aqk;
          }
          for (let k = 0; k < n; k++) {
            const vkp = V[k][p],
              vkq = V[k][q];
            V[k][p] = c * vkp - s * vkq;
            V[k][q] = s * vkp + c * vkq;
          }
        }
    }
    const ord = A.map((r, i) => [r[i], i]).sort((a, b) => b[0] - a[0]);
    return {valores: ord.map((x) => x[0]), vetores: ord.map(([, i]) => V.map((r) => r[i]))};
  }

  // ------------------------------------------------------------------ regressão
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

  // ------------------------------------------------------------------ estacionariedade e cointegração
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

  // ------------------------------------------------------------------ componentes principais
  function pca(colunas, {correl = true} = {}) {
    const n = colunas[0].length,
      ok2 = [];
    for (let i = 0; i < n; i++) if (colunas.every((c) => ok(c[i]))) ok2.push(i);
    const k = colunas.length;
    if (ok2.length <= k) return null;
    const Z = colunas.map((c) => {
      const v = ok2.map((i) => c[i]),
        m = media(v),
        s = correl ? desvio(v) : 1;
      return v.map((a) => (a - m) / (s || 1));
    });
    const S = Z.map((a) => Z.map((b) => a.reduce((s, v, i) => s + v * b[i], 0) / (ok2.length - 1)));
    const {valores, vetores} = autoSimetrica(S),
      tot = valores.reduce((a, b) => a + b, 0);
    const vet = vetores.map((v) => {
      const s = v.reduce((a, b) => a + b, 0) < 0 ? -1 : 1;
      return v.map((x) => x * s);
    });
    const scores = vet.map((v) => ok2.map((_, t) => Z.reduce((a, z, j) => a + z[t] * v[j], 0)));
    return {valores, explicada: valores.map((v) => (v / tot) * 100), cargas: vet, scores, linhas: ok2, n: ok2.length};
  }

  // ------------------------------------------------------------------ risco
  function volatilidade(ret, periodosAno) {
    const s = desvio(ret);
    return s == null ? null : s * Math.sqrt(periodosAno);
  }
  function volMovel(ret, janela, periodosAno) {
    return rolante(ret.length, janela, (a, b) => {
      const w = limpar(ret.slice(a, b));
      return w.length >= janela * 0.8 ? desvio(w) * Math.sqrt(periodosAno) : null;
    });
  }
  function volEwma(ret, lambda = 0.94, periodosAno = 252) {
    // RiskMetrics; começa com a variância das 20 primeiras observações
    const v = limpar(ret);
    const out = [];
    if (v.length < 21) return ret.map(() => null);
    let s2 = variancia(v.slice(0, 20), 0);
    let j = 0;
    for (const r of ret) {
      if (!ok(r)) {
        out.push(null);
        continue;
      }
      if (j >= 20) out.push(Math.sqrt(s2 * periodosAno));
      else out.push(null);
      s2 = lambda * s2 + (1 - lambda) * r * r;
      j++;
    }
    return out;
  }
  function drawdown(nivel) {
    // nível de um índice (riqueza)
    let pico = -Infinity,
      iPico = 0,
      pior = 0,
      iPior = 0,
      iPicoPior = 0;
    const dd = [];
    nivel.forEach((v, i) => {
      if (!ok(v)) {
        dd.push(null);
        return;
      }
      if (v > pico) {
        pico = v;
        iPico = i;
      }
      const d = v / pico - 1;
      dd.push(d * 100);
      if (d < pior) {
        pior = d;
        iPior = i;
        iPicoPior = iPico;
      }
    });
    let iRec = null;
    for (let i = iPior; i < nivel.length; i++)
      if (ok(nivel[i]) && nivel[i] >= nivel[iPicoPior]) {
        iRec = i;
        break;
      }
    return {serie: dd, maximo: pior * 100, iPico: iPicoPior, iFundo: iPior, iRecuperacao: iRec};
  }
  function var_es(ret, {nivel = 0.95, metodo = "historico"} = {}) {
    // retornos em %, perda positiva
    const v = limpar(ret);
    if (v.length < 30) return null;
    const a = 1 - nivel,
      m = media(v),
      s = desvio(v);
    if (metodo === "historico") {
      const q = quantil(v, a),
        cauda = v.filter((x) => x <= q);
      return {var: -q, es: -media(cauda), n: v.length};
    }
    const z = normInv(a);
    if (metodo === "normal")
      return {var: -(m + z * s), es: -(m - (s * Math.exp((-z * z) / 2)) / (Math.sqrt(2 * Math.PI) * a)), n: v.length};
    // Cornish-Fisher: ajusta o quantil normal pela assimetria e curtose em excesso
    const S = assimetria(v),
      K = curtoseExcesso(v);
    const zcf = z + ((z * z - 1) * S) / 6 + ((z ** 3 - 3 * z) * K) / 24 - ((2 * z ** 3 - 5 * z) * S * S) / 36;
    return {var: -(m + zcf * s), es: null, n: v.length, zcf};
  }
  // Cornish-Fisher só vale enquanto o quantil ajustado cresce com z (Maillard, 2012); fora disso o VaR sai pequeno demais ou negativo
  function cornishValido(ret) {
    const v = limpar(ret),
      S = assimetria(v),
      K = curtoseExcesso(v);
    if (!ok(S) || !ok(K)) return false;
    for (let z = -3; z <= 3; z += 0.05) if (1 + (S * z) / 3 + (K * (z * z - 1)) / 8 - (S * S * (6 * z * z - 5)) / 36 <= 0) return false; // ±3 desvios cobre até 99,8%
    return true;
  }
  function kupiec(excessos, n, nivel) {
    // teste de proporção de falhas (POF)
    const p = 1 - nivel,
      x = excessos;
    if (n <= 0) return null;
    const ph = x / n;
    const l0 = (n - x) * Math.log(1 - p) + x * Math.log(p),
      l1 = x > 0 && x < n ? (n - x) * Math.log(1 - ph) + x * Math.log(ph) : 0;
    const LR = -2 * (l0 - l1);
    return {LR, p: 1 - chi2Cdf(LR, 1), esperado: n * p};
  }

  // ------------------------------------------------------------------ simulação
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

  // ------------------------------------------------------------------ otimização (média-variância com limites)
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

  // ------------------------------------------------------------------ backtest e estudo de eventos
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

  // ------------------------------------------------------------------ transformações e frequência
  // com as datas ("AAAA-MM"), as variações em 12 meses comparam com o mesmo mês do ano anterior, e não com 12 observações
  // atrás (3 anos, numa série trimestral), e a variação simples não atravessa buraco maior que o intervalo normal da série
  function transformar(v, tipo, periodosAno = 12, datas = null) {
    const mes = datas && datas.map((k) => +k.slice(0, 4) * 12 + +k.slice(5, 7)),
      pos = mes && new Map(mes.map((m, i) => [m, i]));
    const passos = mes
        ? mes
            .slice(1)
            .map((m, i) => m - mes[i])
            .sort((a, b) => a - b)
        : [],
      normal = passos[passos.length >> 1];
    const ha12 = (i) => (mes ? v[pos.get(mes[i] - 12)] : i >= periodosAno ? v[i - periodosAno] : null);
    const out = new Array(v.length).fill(null);
    for (let i = 0; i < v.length; i++) {
      const a = v[i],
        b = i > 0 && !(mes && mes[i] - mes[i - 1] > normal) ? v[i - 1] : null;
      if (tipo === "nivel") out[i] = ok(a) ? a : null;
      else if (tipo === "dif") out[i] = ok(a) && ok(b) ? a - b : null;
      else if (tipo === "dif_bps") out[i] = ok(a) && ok(b) ? (a - b) * 100 : null;
      else if (tipo === "var") out[i] = ok(a) && ok(b) && b !== 0 ? (a / b - 1) * 100 : null;
      else if (tipo === "log") out[i] = ok(a) && ok(b) && a > 0 && b > 0 ? Math.log(a / b) * 100 : null;
      else if (tipo === "var12") {
        const c = ha12(i);
        out[i] = ok(a) && ok(c) && c !== 0 ? (a / c - 1) * 100 : null;
      } else if (tipo === "dif12") {
        const c = ha12(i);
        out[i] = ok(a) && ok(c) ? a - c : null;
      }
    }
    if (tipo === "z") return zscores(v);
    return out;
  }
  // Datas "AAAA-MM-DD". Para cada período (semana terminando na sexta, ou mês) fica o último valor disponível.
  function chavePeriodo(d, freq) {
    if (freq === "M") return d.slice(0, 7);
    if (freq === "W") {
      const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)),
        dia = new Date(t).getUTCDay(),
        sexta = t + ((5 - dia + 7) % 7) * 864e5;
      return new Date(sexta).toISOString().slice(0, 10);
    }
    return d;
  }
  function reamostrar(datas, valores, freq) {
    if (freq === "D") return {datas: [...datas], valores: [...valores]};
    const m = new Map();
    datas.forEach((d, i) => {
      if (ok(valores[i])) m.set(chavePeriodo(d, freq), valores[i]);
      else if (!m.has(chavePeriodo(d, freq))) m.set(chavePeriodo(d, freq), null);
    });
    const ks = [...m.keys()].sort();
    return {datas: ks, valores: ks.map((k) => m.get(k))};
  }
  function alinhar(lista) {
    // lista de {datas, valores} → eixo comum (união) e matrizes alinhadas
    const todas = [...new Set(lista.flatMap((s) => s.datas))].sort();
    const pos = new Map(todas.map((d, i) => [d, i]));
    const cols = lista.map((s) => {
      const c = new Array(todas.length).fill(null);
      s.datas.forEach((d, i) => {
        c[pos.get(d)] = s.valores[i];
      });
      return c;
    });
    return {datas: todas, cols};
  }

  return {
    ok,
    limpar,
    media,
    variancia,
    desvio,
    covariancia,
    correlacao,
    spearman,
    testeCorrelacao,
    intervaloCorrelacao,
    quantil,
    percentilDe,
    assimetria,
    curtoseExcesso,
    jarqueBera,
    zscores,
    zExpandido,
    histograma,
    normCdf,
    normInv,
    tCdf,
    fCdf,
    chi2Cdf,
    betaInc,
    lnGama,
    transp,
    mult,
    inversa,
    autoSimetrica,
    mqo,
    vif,
    rolante,
    correlacaoMovel,
    betaMovel,
    correlacaoDefasada,
    tabelasMacKinnon,
    mackinnonP,
    mackinnonCrit,
    adf,
    kpss,
    engleGranger,
    pca,
    volatilidade,
    volMovel,
    volEwma,
    drawdown,
    var_es,
    cornishValido,
    kupiec,
    semente,
    monteCarlo,
    cholesky,
    projetarSimplexLimitado,
    otimizarMV,
    minimaVariancia,
    fronteira,
    backtest,
    metricas,
    estudoEventos,
    transformar,
    chavePeriodo,
    reamostrar,
    alinhar,
  };
})();
if (typeof module !== "undefined") module.exports = QL;
