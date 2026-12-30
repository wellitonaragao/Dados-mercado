// ---------------- página Juros, aba Curva e renda fixa: a ordem das seções

// ============================================================ visão Curva e ferramentas de renda fixa (scripts/contas/renda_fixa.py)
const RF = D.rf || {};
const f1rf = L.format(".1f");
const pct = (v, k = 2) => (v == null ? "–" : L.format(`.${k}f`)(v) + "%");
const nPt = (v, k = 1) => (v == null ? "–" : L.format(`.${k}f`)(v));
// Fator acumulado de uma curva spot (% a.a., base 252) em du dias úteis, interpolação flat-forward (log do fator linear entre os pontos).
function lfCurva(dus, taxas) {
  const lf = dus.map((du, i) => (du / 252) * Math.log(1 + taxas[i] / 100));
  return (du) => {
    if (du <= 0) return 0;
    if (du <= dus[0]) return (du / 252) * Math.log(1 + taxas[0] / 100);
    const n = dus.length - 1;
    if (du >= dus[n]) return (du / 252) * Math.log(1 + taxas[n] / 100);
    const i = d3.bisectRight(dus, du) - 1,
      w = (du - dus[i]) / (dus[i + 1] - dus[i]);
    return lf[i] + w * (lf[i + 1] - lf[i]);
  };
}
const spotDe = (lf) => (du) => (Math.exp((lf(du) * 252) / du) - 1) * 100;
// Título com cupons semestrais (LTN: sem cupom). Prazo em anos inteiros ou meios anos; taxa em % a.a. base 252.
function precoTitulo(tipo, anos, taxa) {
  const y = taxa / 100,
    cup = tipo === "ntnf" ? (Math.sqrt(1.1) - 1) * 100 : tipo === "ntnb" ? (Math.sqrt(1.06) - 1) * 100 : 0;
  const fluxos = [];
  if (cup > 0) {
    for (let t = anos; t > 1e-9; t -= 0.5) fluxos.unshift([t, cup]);
    fluxos[fluxos.length - 1][1] += 100;
  } else fluxos.push([anos, 100]);
  let P = 0,
    Dm = 0,
    Cx = 0;
  fluxos.forEach(([t, c]) => {
    const pv = c / (1 + y) ** t;
    P += pv;
    Dm += t * pv;
    Cx += t * (t + 1) * pv;
  });
  const mac = Dm / P,
    mod = mac / (1 + y),
    conv = Cx / (P * (1 + y) ** 2);
  return {preco: P, mac, mod, conv, dv01: mod * P * 1e-4 * 10, fluxos}; // DV01 em R$ por R$ 1.000 de valor de face
}
function campoNum(rot, id, mi, ma, pa, val, aoMudar) {
  const r = el("input", {type: "range", id, min: String(mi), max: String(ma), step: String(pa)});
  const nu = el("input", {
    type: "number",
    min: String(mi),
    max: String(ma),
    step: String(pa),
    inputmode: "decimal",
    "aria-label": rot + ", valor exato",
  });
  r.value = String(val);
  nu.value = String(val);
  r.oninput = () => {
    nu.value = r.value;
    aoMudar(+r.value);
  };
  nu.oninput = () => {
    const v = parseFloat(String(nu.value).replace(",", "."));
    if (!isNaN(v)) {
      r.value = String(v);
      aoMudar(v);
    }
  };
  return el("div", {class: "campo-sim"}, el("label", {for: id, text: rot}), el("div", {class: "cs-ctl"}, r, nu));
}
function seriesHist(pares) {
  return (pares || []).map(([dd, v]) => ({x: pData(dd), y: v}));
}
// Dados da curva e escolhas do leitor que mais de uma seção da aba usa.
function rfComum() {
  if (!RF.curva) {
    const s = secao(
      "Curva e ferramentas de renda fixa",
      "Os cálculos desta aba não foram gerados nesta atualização. As demais abas de juros seguem normais.",
    );
    vazio(areaGrafico(s), "Sem dados nesta atualização.");
    return null;
  }
  const C = RF.curva,
    M = RF.movimentos || {},
    S = RF.selic || {},
    R = RF.real || {};
  const est = (ESTADO.rf ||= {
    comp: "Pregão anterior",
    modelo: "nss",
    premio: 0,
    suav: "sim",
    hist: "real",
    bond: "ltn",
    anos: 5,
    taxa: null,
    horiz: 12,
    choque: "paralelo",
    tam: 100,
    prazo: 5,
  });
  const v1 = (C.vertices || []).find((v) => v.du === 252),
    v10 = (C.vertices || []).find((v) => v.du === 2520),
    rb5 = (R.vertices || []).find((v) => v.anos === 5);
  const anosDu = (du) => du / 252;
  return {C, M, S, R, est, v1, v10, rb5, anosDu};
}

function visaoCurvaRF() {
  const comum = rfComum();
  if (!comum) return;
  rfCartoes(comum);
  rfCurvaPre(comum);
  rfContratos(comum);
  rfVertices(comum);
  rfMovimentos(comum);
  rfInclinacoes(comum);
  rfVolatilidade(comum);
  rfComponentes(comum);
  rfSelicImplicita(comum);
  rfCurvaReal(comum);
  rfFerramentas(comum);
  rfEntenda(comum);
  icones();
}

// Cartões do alto da aba.
function rfCartoes({M, R, v1, v10, rb5}) {
  cartoes(
    [
      v1 ? {rot: "DI 1 ano (spot)", val: pct(v1.spot, 2), var: "taxa de ajuste, zero-cupom"} : null,
      v10 ? {rot: "DI 10 anos (spot)", val: pct(v10.spot, 2), var: "taxa de ajuste, zero-cupom"} : null,
      (M.inclinacoes || [])[3]
        ? {
            rot: "Inclinação 1–10 anos",
            val: nPt(M.inclinacoes[3].bps) + " bps",
            var: `percentil ${nPt(M.inclinacoes[3].percentil, 0)} em 10 anos`,
          }
        : null,
      rb5
        ? {
            rot: "Juro real 5 anos",
            val: pct(rb5.real, 2),
            var: `percentil ${nPt(rb5.percentil, 0)} desde ${(R.historico.real5[0] || [""])[0].slice(0, 4)}`,
          }
        : null,
      rb5 && rb5.implicita != null
        ? {rot: "Inflação implícita 5 anos", val: pct(rb5.implicita, 2), var: rb5.focus != null ? `Focus: ${pct(rb5.focus, 2)}` : ""}
        : null,
    ].filter(Boolean),
  );
}
