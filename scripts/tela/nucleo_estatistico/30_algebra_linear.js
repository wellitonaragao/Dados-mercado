// ---------------- núcleo estatístico: álgebra linear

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
