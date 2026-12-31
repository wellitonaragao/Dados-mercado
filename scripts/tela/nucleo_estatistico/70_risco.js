// ---------------- núcleo estatístico: risco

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
  if (metodo === "normal") return {var: -(m + z * s), es: -(m - (s * Math.exp((-z * z) / 2)) / (Math.sqrt(2 * Math.PI) * a)), n: v.length};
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
