// ---------------- página Juros: crédito privado – spreads, emissões, estoque, vencimentos e exterior (etapa 09; dados de scripts/contas/credito_privado_painel.py)
const CPV = D.cp || {};
const cpNota = (s, k) => {
  const t = ((CPV.cfg || {}).notas || {})[k];
  if (t) s.appendChild(el("p", {class: "nota", text: t}));
};
const cpBi = (v, k = 1) => (v == null ? "–" : `R$ ${erN(v, k)} bi`);
const cpPerc = (v) => (v == null ? "–" : L.format(".0f")(v));
// Dispersão própria: cada ponto é uma debênture; o título do círculo traz código, emissor, duration e spread (leitor de tela e passar o mouse).
function cpDispersao(g, pts, cfg) {
  if (!pts.length) return vazio(g, "Sem debêntures com taxa e referência nesta data.");
  g.replaceChildren();
  const H = 340,
    m = {t: 10, r: 16, b: 40, l: 56},
    W = Math.max(300, g.clientWidth);
  const svg = d3.select(g).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", cfg.aria);
  const ys = pts.map((p) => p[1]).sort(d3.ascending),
    lo = d3.quantile(ys, 0.01),
    hi = d3.quantile(ys, 0.98);
  const x = d3.scaleLinear([0, Math.min(15, d3.max(pts, (p) => p[0]) || 1)], [m.l, W - m.r]).nice();
  const y = d3.scaleLinear([Math.min(0, lo), hi], [H - m.b, m.t]).nice();
  svg
    .append("g")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(
      d3
        .axisBottom(x)
        .ticks(W < 600 ? 5 : 10)
        .tickFormat((v) => erN(v, 0))
        .tickSizeOuter(0),
    );
  svg
    .append("text")
    .attr("x", W - m.r)
    .attr("y", H - 6)
    .attr("text-anchor", "end")
    .attr("font-size", 12)
    .attr("fill", "currentColor")
    .text("duration (anos)");
  svg
    .append("g")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(6)
        .tickFormat(fEixo(y.ticks(6), cfg.fy))
        .tickSizeOuter(0),
    );
  if (y.domain()[0] < 0)
    svg
      .append("line")
      .attr("x1", m.l)
      .attr("x2", W - m.r)
      .attr("y1", y(0))
      .attr("y2", y(0))
      .attr("stroke", "#8FA1B2");
  const dentro = pts.filter((p) => p[1] >= y.domain()[0] && p[1] <= y.domain()[1] && p[0] <= x.domain()[1]);
  svg
    .append("g")
    .selectAll("circle")
    .data(dentro)
    .join("circle")
    .attr("cx", (p) => x(p[0]))
    .attr("cy", (p) => y(p[1]))
    .attr("r", 3)
    .attr("fill", cfg.cor)
    .attr("fill-opacity", 0.45)
    .attr("stroke", cfg.cor)
    .attr("stroke-width", 0.6)
    .append("title")
    .text((p) => `${p[2]} – ${p[3]}: duration ${erN(p[0], 1)} anos, ${cfg.fTip(p[1])}`);
  if ((cfg.mediana || []).length)
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", "#103B60")
      .attr("stroke-width", 2.5)
      .attr(
        "d",
        d3.line(
          (p) => x(p[0]),
          (p) => y(p[1]),
        )(cfg.mediana.filter((p) => p[1] != null)),
      );
  const fora = pts.length - dentro.length;
  if (fora)
    g.appendChild(
      el("p", {
        class: "nota",
        text: `${fora} papéis com spread fora da escala (abaixo do percentil 1 ou acima do 98) ou duration acima de ${erN(x.domain()[1], 0)} anos não aparecem no gráfico, mas entram na tabela.`,
      }),
    );
}
// Simulador de perda esperada: PD, EAD e LGD hipotéticos; perdas da carteira pelo modelo de um fator (Vasicek), com aproximação normal da inversa.
function cpNormInv(p) {
  // Acklam
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924],
    b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857],
    c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878],
    d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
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
function cpNormCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x)),
    y =
      0.3989422804014327 *
      Math.exp((-x * x) / 2) *
      t *
      (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - y : y;
}
// fração de emissores em default que só é superada com probabilidade 1 − q: dado o fator comum, cada um dos n emissores quebra com
// probabilidade p(z), e o número de quebras é binomial; a mistura é integrada em z de −8 a 8 (modelo de um fator de Vasicek)
function cpDefaults(pd, rho, n, qs) {
  const pk = new Float64Array(n + 1),
    a = cpNormInv(pd),
    h = 0.05;
  for (let z = -8; z <= 8.0001; z += h) {
    const p = Math.min(1 - 1e-12, Math.max(1e-12, cpNormCdf((a + Math.sqrt(rho) * z) / Math.sqrt(1 - rho)))),
      w = 0.3989422804014327 * Math.exp((-z * z) / 2) * h,
      r = Math.log(p / (1 - p));
    let l = n * Math.log(1 - p);
    pk[0] += w * Math.exp(l);
    for (let k = 1; k <= n; k++) {
      l += Math.log((n - k + 1) / k) + r;
      pk[k] += w * Math.exp(l);
    }
  }
  return qs.map((q) => {
    let s = 0;
    for (let k = 0; k <= n; k++) {
      s += pk[k];
      if (s >= q) return k;
    }
    return n;
  });
}
function cpSimulador(s, est) {
  const v = est.sim || (est.sim = {ead: 10, pd: 2, lgd: 60, rho: 15, n: 20});
  const box = el("div", {class: "sim-campos"}),
    res = el("div", {"aria-live": "polite"});
  const campo = (k, rot, min, max, passo, suf) => {
    const inp = el("input", {
      type: "number",
      min: String(min),
      max: String(max),
      step: String(passo),
      value: String(v[k]),
      id: "cp-sim-" + k,
    });
    inp.addEventListener("input", () => {
      const n = parseFloat(inp.value);
      if (isFinite(n)) {
        v[k] = Math.min(max, Math.max(min, n));
        calc();
      }
    });
    return el(
      "div",
      {class: "campo-sim"},
      el("label", {for: "cp-sim-" + k, text: rot}),
      el("div", {class: "cs-ctl"}, inp, el("span", {text: suf})),
    );
  };
  box.append(
    campo("ead", "Exposição (EAD)", 0.01, 1e6, 0.5, "R$ milhões"),
    campo("pd", "Probabilidade de default em 1 ano (PD)", 0.01, 99, 0.1, "%"),
    campo("lgd", "Perda em caso de default (LGD)", 0, 100, 1, "%"),
    campo("n", "Número de emissores iguais na carteira", 1, 500, 1, ""),
    campo("rho", "Correlação entre os emissores (ρ)", 0, 90, 1, "%"),
  );
  s.append(box, res);
  const calc = () => {
    const pd = v.pd / 100,
      lgd = v.lgd / 100,
      rho = Math.max(0.0001, v.rho / 100),
      el_ = pd * lgd * v.ead,
      n = Math.round(v.n);
    const sp = pd * lgd * 10000,
      spAprox = -Math.log(1 - pd * lgd) * 10000;
    const linhasT = [
      ["Perda esperada em 1 ano (PD × LGD × EAD)", `R$ ${erN(el_ * 1000, 1)} mil (${erN(pd * lgd * 100, 2)}% da exposição)`],
      ["Spread que só cobre a perda esperada", `${erN(sp, 0)} bps ao ano (aprox. contínua: ${erN(spAprox, 0)} bps)`],
    ];
    if (n > 1) {
      const exp = v.ead * n,
        ks = cpDefaults(pd, rho, n, [0.95, 0.99, 0.999]),
        p = (i) => `${erN((ks[i] / n) * lgd * 100, 1)}% da carteira (${ks[i]} de ${n} emissores em default)`;
      linhasT.push(
        ["Carteira (exposição total)", `R$ ${erN(exp, 1)} milhões em ${n} emissores`],
        ["Perda da carteira num ano ruim (1 em 20)", p(0)],
        ["Perda da carteira num ano muito ruim (1 em 100)", p(1)],
        ["Perda da carteira no pior ano em 1.000", p(2)],
      );
    }
    res.replaceChildren();
    tabela(res, ["Resultado", "Valor"], linhasT);
    res.appendChild(
      el("p", {
        class: "nota",
        text:
          n > 1
            ? `Com ${n} emissores, a média da perda continua ${erN(pd * lgd * 100, 2)}% ao ano; o que muda com a correlação é o tamanho do ano ruim. Teste ρ = 0 e ρ = 40% para ver a diferença. A conta considera o número de emissores escolhido, todos do mesmo tamanho: com poucos nomes, um só default já pesa, e aumentar o número deles reduz o ano ruim.`
            : "Aumente o número de emissores para ver a perda da carteira em anos ruins.",
      }),
    );
  };
  calc();
}

// O que mais de uma seção desta aba usa.
function cpComum(d) {
  const est = ESTADO.cp || (ESTADO.cp = {});
  const SC = CPV.secundario || {},
    HI = CPV.historico || {},
    EX = CPV.excesso_ipca || {},
    OF = CPV.ofertas || {},
    ES = CPV.estoque || {},
    EM = CPV.emissores || {},
    XT = CPV.exterior || {},
    CI = CPV.ciclo || {},
    CF = CPV.cfg || {};
  if (!SC.data && !ES.data && !OF.mensal) {
    const s0 = secao("Crédito privado", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados de crédito privado nesta versão da página.");
    return null;
  }
  const tb = (g) => (SC.tabela || []).find((r) => r.grupo === g) || {};
  const ip = tb("IPCA: todas"),
    di = tb("DI+: todas"),
    hy = (XT.oas || {}).BAMLH0A0HYM2;
  cartoes([
    {
      rot: SC.data ? `Spread mediano, debêntures IPCA – ${fd(SC.data)}` : "Spread mediano, debêntures IPCA",
      val: ip.mediana != null ? `${erN(ip.mediana, 0)} bps` : "–",
      var: ip.n ? `sobre a NTN-B de referência; ${ip.n} papéis (ANBIMA)` : "",
      serie: [],
    },
    {
      rot: SC.data ? `Spread mediano, debêntures DI+ – ${fd(SC.data)}` : "Spread mediano, debêntures DI+",
      val: di.mediana != null ? `DI + ${erN(di.mediana, 2)}%` : "–",
      var: di.n ? `${di.n} papéis (ANBIMA)` : "",
      serie: [],
    },
    {
      rot: OF.ultima_data ? `Emissões em 12 meses – até ${fd(OF.ultima_data)}` : "Emissões em 12 meses",
      val: OF.total_12m != null ? cpBi(OF.total_12m) : "–",
      var: "debêntures, CRI, CRA e notas comerciais (CVM)",
      serie: erSer(OF.soma_12m, "Debêntures")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: hy ? `High yield EUA – ${fd(hy.data)}` : "High yield EUA",
      val: hy ? `${erN(hy.valor, 2)} p.p.` : "–",
      var: hy ? `OAS ICE BofA; percentil ${cpPerc(hy.percentil)} desde ${mesAno(hy.desde)}` : "",
      serie: (hy ? hy.serie : []).slice(-260).map((p) => p[1]),
    },
  ]);

  // ---------------------------------------------------------- spread médio, diferencial e índices (pedido de 23/12/2026)
  const IS = CPV.indice_spread || {},
    ID = CPV.indices_ida || {};
  return {est, SC, HI, EX, OF, ES, EM, XT, CI, CF, ip, IS, ID};
}

function visaoCreditoPrivado(d) {
  const comum = cpComum(d);
  if (!comum) return;
  cpIndiceSpread(comum);
  cpIndicesIda(comum);
  cpSpreads(comum);
  cpHistorico(comum);
  cpEmissoes(comum);
  cpNosFundos(comum);
  cpCaptacao(comum);
  cpFidc(comum);
  cpEstoque(comum);
  cpRefinanciamento(comum);
  cpEmissores(comum);
  cpEua(comum);
  cpCiclo(comum);
  cpSimulacao(comum);
  cpEntenda(comum);
  cpFontes(comum);
}
