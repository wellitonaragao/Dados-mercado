// ---------------- página Fiscal: dívida, leilões, expectativas e guia (etapa 05; dados de scripts/contas/politica_fiscal.py)
const PF = D.pf || {};
const pfCol = (t, c) => {
  if (!t || !t.colunas) return [];
  const i = t.colunas.indexOf(c);
  return i < 0 ? [] : t.linhas.filter((r) => r[i] != null).map((r) => ({x: pData(r[0]), y: r[i], d: r[0]}));
};
const pfUlt = (t, c) => {
  const s = pfCol(t, c);
  return s.length ? s[s.length - 1] : null;
};
const pfPct = (v, k = 1) => (v == null ? "–" : L.format(`.${k}f`)(v) + "%");
const pfBi = (v) => (v == null ? "–" : "R$ " + L.format(",.1f")(v) + " bi");
const pfPeriodo = (s, est, chave, desenhar) => erPeriodo(s, est, chave, desenhar);
const pfCorte = (pts, anos) => {
  if (!pts.length || anos >= 99) return pts;
  const lim = new Date(pts[pts.length - 1].x);
  lim.setUTCFullYear(lim.getUTCFullYear() - anos);
  return pts.filter((p) => p.x >= lim);
};
// Rosca da composição na última data: fatias com a cor da série, separadas por um vão da cor do fundo,
// e a lista ao lado com o nome e o valor de cada parte (a cor nunca é o único sinal).
function rosca(s, itens, cfg = {}) {
  const it = itens.filter((o) => o.v != null && o.v > 0).sort((a, b) => b.v - a.v);
  if (!it.length) return;
  const box = el("div", {class: "rosca"}),
    R = 78,
    r0 = 48,
    tot = d3.sum(it, (o) => o.v);
  const svg = d3
    .create("svg")
    .attr("width", 2 * R + 4)
    .attr("height", 2 * R + 4)
    .attr("role", "img")
    .attr("aria-label", (cfg.aria || "Composição") + ": " + it.map((o) => `${o.nome} ${f1((o.v / tot) * 100)}%`).join("; "));
  const gg = svg.append("g").attr("transform", `translate(${R + 2},${R + 2})`);
  gg.selectAll("path")
    .data(
      d3
        .pie()
        .sort(null)
        .value((o) => o.v)(it),
    )
    .join("path")
    .attr("d", d3.arc().innerRadius(r0).outerRadius(R).padAngle(0.012))
    .attr("fill", (a) => a.data.cor)
    .attr("class", "rosca-fatia");
  if (cfg.centro) {
    gg.append("text").attr("text-anchor", "middle").attr("dy", "-0.2em").attr("class", "rosca-c1").text(cfg.centro[0]);
    gg.append("text").attr("text-anchor", "middle").attr("dy", "1.1em").attr("class", "rosca-c2").text(cfg.centro[1]);
  }
  box.appendChild(svg.node());
  box.appendChild(
    el(
      "ul",
      {class: "rosca-lista"},
      it.map((o) =>
        el(
          "li",
          {},
          el("i", {class: "amostra coluna-leg", style: `background:${o.cor}`}),
          el("span", {text: o.nome}),
          el("b", {text: f1((o.v / tot) * 100) + "%"}),
        ),
      ),
    ),
  );
  s.appendChild(box);
}
function pfGrafico(s, est, chave, series, opts = {}) {
  const g = el("div", {class: "grafico"});
  legenda(
    s,
    series.map((o) => [o.nome, o]),
  );
  const des = () => {
    const a = +est[chave];
    pmLinhas(
      g,
      series.map((o) => ({...o, pts: pfCorte(o.pts, a)})),
      opts,
    );
  };
  pfPeriodo(s, est, chave, des);
  s.appendChild(g);
  des();
}

// O que mais de uma seção desta aba usa.
function pfComum(d) {
  const est = ESTADO.pf || (ESTADO.pf = {});
  const ME = PF.medidas,
    GE = PF.gestao || {},
    LE = PF.leiloes || {},
    EX = PF.expectativas || {},
    CF = PF.cfg || {};
  if (!ME && !GE.custo) {
    const s0 = secao("Dívida, leilões e expectativas", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados da dívida nesta versão da página.");
    return null;
  }
  const dbgg = pfUlt(ME, "dbgg"),
    dlsp = pfUlt(ME, "dlsp"),
    dpf = pfUlt(ME, "dpf"),
    cu = pfUlt(GE.custo, "custo_dpmfi"),
    ce = pfUlt(GE.custo, "custo_emissao"),
    pz = pfUlt(GE.prazo, "prazo_dpf"),
    v12 = pfUlt(GE.vencer12, "pct12");
  cartoes([
    {
      rot: `Dívida bruta (DBGG) – ${dbgg ? mesAno(dbgg.d) : ""}`,
      val: pfPct(dbgg && dbgg.y) + " PIB",
      var: dlsp ? `líquida (DLSP): ${pfPct(dlsp.y)} do PIB` : "",
      serie: pfCol(ME, "dbgg")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: "Dívida Pública Federal ÷ PIB",
      val: pfPct(dpf && dpf.y),
      var: "estoque do Tesouro ÷ PIB de 12 meses (cálculo do site)",
      serie: pfCol(ME, "dpf")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: `Custo médio da dívida em mercado – ${cu ? mesAno(cu.d) : ""}`,
      val: pfPct(cu && cu.y, 2) + " a.a.",
      var: ce ? `emissões dos últimos 12 meses: ${pfPct(ce.y, 2)}` : "",
      serie: pfCol(GE.custo, "custo_dpmfi")
        .slice(-36)
        .map((p) => p.y),
    },
    {rot: "Prazo médio da DPF", val: pz ? L.format(".2f")(pz.y) + " anos" : "–", var: v12 ? `${pfPct(v12.y)} vence em 12 meses` : ""},
  ]);
  return {d, est, ME, GE, LE, EX, CF, dbgg, dlsp, dpf, cu, ce, pz, v12};
}

function visaoPoliticaFiscal(d) {
  const comum = pfComum(d);
  if (!comum) return;
  pfMedidas(comum);
  pfCusto(comum);
  pfPrazo(comum);
  pfComposicao(comum);
  pfCronograma(comum);
  pfReserva(comum);
  pfLeiloes(comum);
  pfExpectativas(comum);
  pfRenuncias(comum);
  pfEntenda(comum);
  pfFontes(comum);
}
