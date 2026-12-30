// ---------------- página Fiscal: a ordem das seções

// ============================================================ visão Fiscal (página fiscal.html)
const FI = D.fiscal || {};
const FIS = {
  mensal: tabObj(FI.mensal),
  diario: tabObj(FI.diario),
  indices: tabObj(FI.indices),
  focus: tabObj(FI.focus),
  leiloes: tabObj(FI.leiloes),
  premio: tabObj(FI.premio_ntnb),
  lft: tabObj(FI.lft),
};
const FCFG = FI.cfg || {};
ESTADO.fiscal = {conta: {}, merc: {}, dom: {}, div: {}, leil: {}, idx: {}, focus: {}, sim: {}, dec: {}, prem: {}, qual: {}, selic: {}};
// séries {data, v} a partir das tabelas mensal (mes) e diária (data)
const fM = (c) => FIS.mensal.filter((r) => r[c] != null).map((r) => ({data: r.mes, v: r[c]}));
const fD = (c) => FIS.diario.filter((r) => r[c] != null).map((r) => ({data: r.data, v: r[c]}));
const fFocus = (ind, a) => FIS.focus.filter((r) => r.indicador === ind && r.ano === a).map((r) => ({data: r.data, v: r.mediana}));
const pctRank = (hist, v) => (hist.length ? (hist.filter((x) => x <= v).length / hist.length) * 100 : null);
// Datas e funções curtas que mais de uma seção da página Fiscal usa.
function fiscalComum(d) {
  const ano = +d.slice(0, 4),
    EF = ESTADO.fiscal;
  const ult = (rows) => ateData(rows, d);
  // a estatística fiscal de um mês só sai no fim do mês seguinte: numa data passada vale a que já estava publicada (dois meses antes)
  const hojeFis = (FIS.diario[FIS.diario.length - 1] || {data: ""}).data;
  const publicado = (rows, x) =>
    x >= hojeFis ? rows[rows.length - 1] || null : ateData(rows, menosDias(x.slice(0, 7) + "-01", 35).slice(0, 7) + "-01");
  const ultM = (c) => publicado(fM(c), d),
    ultD = (c) => ult(fD(c));
  const umAnoAntes = (rows, r) => (r ? ateData(rows, menosDias(r.data, 365)) : null);
  const fpp = (v) => (v == null ? "–" : L.format("+.1f")(v));
  const fp1 = (v) => (v == null ? "–" : f1(v) + "%");
  const ateMes = (r) => (r ? mesAno(r.data) : "");
  const focusUlt = (ind, a) => ult(fFocus(ind, a));
  const db = ultM("dbgg"),
    pr = ultM("prim12"),
    pe = ultM("p_estab"),
    r10 = ultD("real10"),
    pm = ultD("premio_real"),
    be = ultD("be10");
  const IFI = FCFG.referencia_ifi || {};
  // dominância: correlação de 3 meses e para onde juro curto e dólar foram nesses 3 meses
  const domEm = (dx) => {
    const c = ateData(fD("corr_di1_dolar"), dx);
    if (!c) return null;
    const hist = fD("corr_di1_dolar")
        .filter((o) => o.data <= dx)
        .map((o) => o.v),
      p = pctRank(hist, c.v);
    const ini = menosDias(c.data, 91),
      a1 = ateData(fD("di1"), ini),
      b1 = ateData(fD("di1"), c.data),
      a2 = ateData(fD("ptax"), ini),
      b2 = ateData(fD("ptax"), c.data);
    const dDI = a1 && b1 ? b1.v - a1.v : null,
      dDol = a2 && b2 ? (b2.v / a2.v - 1) * 100 : null;
    const dir =
      dDI == null || dDol == null
        ? ""
        : dDI > 0 && dDol > 0
          ? "subindo juntos"
          : dDI < 0 && dDol < 0
            ? "caindo juntos"
            : "em direções opostas";
    const cor = p <= 50 ? "verde" : p <= 80 ? "amarelo" : dir === "subindo juntos" ? "vermelho" : "amarelo";
    return {data: c.data, v: c.v, p, dDI, dDol, dir, cor};
  };
  const fdb0 = focusUlt("Dívida bruta do governo geral", ano),
    fdb3 = focusUlt("Dívida bruta do governo geral", ano + 3);
  const co = ultD("corr_di1_dolar");
  const cr = ultD("cambio_residuo");
  return {d, ano, EF, publicado, ultM, ultD, umAnoAntes, fpp, ateMes, focusUlt, db, pr, pe, r10, pm, be, IFI, domEm, fdb0, fdb3, co, cr};
}

function visaoFiscal(d) {
  const comum = fiscalComum(d);
  fiscalCartoes(comum);
  fiscalTermometro(comum);
  fiscalFundamentos(comum);
  fiscalConta(comum);
  fiscalDecomposicao(comum);
  fiscalPrimario(comum);
  fiscalFocus(comum);
  fiscalGastos(comum);
  fiscalEmergentes(comum);
  fiscalPremio(comum);
  fiscalPremioNtnb(comum);
  fiscalDominancia(comum);
  fiscalDivida(comum);
  fiscalNoticias(comum);
  fiscalEventos(comum);
  fiscalAgenda(comum);
  fiscalSimulador(comum);
  fiscalEpisodios(comum);
}

// Cartões do alto da página: dívida, primário, juro real, prêmio e inflação implícita.
function fiscalCartoes({ultD, umAnoAntes, fpp, ateMes, db, pr, pe, r10, pm, be}) {
  // ---------------- cartões
  const cs = [];
  if (db) {
    const a = umAnoAntes(fM("dbgg"), db);
    cs.push({
      rot: `Dívida bruta – ${ateMes(db)}`,
      val: f1(db.v) + "% PIB",
      var: a ? `${fpp(db.v - a.v)} p.p. em 12 meses` : "",
      serie: fM("dbgg")
        .slice(-36)
        .map((o) => o.v),
    });
  }
  if (pr)
    cs.push({
      rot: `Primário 12 meses – ${ateMes(pr)}`,
      val: L.format("+.2f")(pr.v) + "% PIB",
      var: pe ? `para estabilizar: ${L.format("+.1f")(pe.v)}% PIB` : "",
      serie: fM("prim12")
        .slice(-36)
        .map((o) => o.v),
    });
  if (r10)
    cs.push({
      rot: "Juro real NTN-B 10 anos",
      val: f2(r10.v) + "%",
      var: `neutro: ${f1(FCFG.juro_neutro_real || 5)}%`,
      serie: fD("real10")
        .slice(-60)
        .map((o) => o.v),
    });
  if (pm)
    cs.push({
      rot: "Prêmio real Brasil − EUA (10 anos)",
      val: f2(pm.v) + " p.p.",
      var: ultD("premio_real_med5a") ? `média de 5 anos: ${f2(ultD("premio_real_med5a").v)}` : "",
      serie: fD("premio_real")
        .slice(-60)
        .map((o) => o.v),
    });
  if (be)
    cs.push({
      rot: "Inflação implícita 10 anos",
      val: f2(be.v) + "%",
      var: `meta: ${f1(FCFG.meta_inflacao || 3)}%`,
      serie: fD("be10")
        .slice(-60)
        .map((o) => o.v),
    });
  cartoes(cs);
}
