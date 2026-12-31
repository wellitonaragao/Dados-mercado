// ---------------- núcleo estatístico: componentes principais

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
