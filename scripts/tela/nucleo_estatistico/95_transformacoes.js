// ---------------- núcleo estatístico: transformações e frequência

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
