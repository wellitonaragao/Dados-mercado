// ============================================================ cotações ao vivo (lidas pelo navegador de quem abre a página; o site continua estático)
// B3: consulta pública de cotações (pode ter até 15 minutos de atraso). Dólar à vista: AwesomeAPI (cache de 1 minuto); se falhar, dólar futuro da B3.
const VIVO = {d: null, ouvintes: new Set(), timer: null, sessao: null, lida: 0};
const hojeSP = () => new Date().toLocaleDateString("sv-SE", {timeZone: "America/Sao_Paulo"}),
  horaSP = () => new Date().toLocaleTimeString("sv-SE", {timeZone: "America/Sao_Paulo"}).slice(0, 5);
// A consulta da B3 repete o último negócio com a hora de agora mesmo com a bolsa fechada, e troca o "ajuste anterior" pelo do próprio
// pregão assim que ele acaba. A data do pregão vem do histórico do dia; o ajuste certo, o do pregão antes dele, vem da coleta (D.pregao).
async function sessaoB3(sim) {
  if (VIVO.sessao !== hojeSP() && sim && Date.now() - VIVO.lida > 3e5) {
    VIVO.lida = Date.now();
    const j = await fetch(B3API + "DailyFluctuationHistory/" + sim, {cache: "no-store"})
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (j && j.TradgFlr && j.TradgFlr.date) VIVO.sessao = j.TradgFlr.date.slice(0, 10);
    else VIVO.lida = 0; // sem resposta: tenta de novo no próximo minuto
  }
  return VIVO.sessao;
}
function ajusteCerto(s, sessao) {
  const P = D.pregao || {},
    g = (P.a || {})[s.symb];
  if (!P.d) return s.ajuste;
  // sem a data do pregão, um "ajuste anterior" igual ao último já coletado pode ser o do próprio pregão: melhor sem variação do que com o sinal trocado
  if (!sessao) return g && Math.abs(s.ajuste - g[0]) <= Math.abs(g[0]) * 2e-4 ? null : s.ajuste;
  if (P.d === sessao) return g ? g[1] : null; // a coleta já tem o pregão mostrado: vale o ajuste do pregão anterior
  if (P.d > sessao) return null;
  if (P.prox === sessao) return g ? g[0] : null; // a coleta tem o pregão anterior: vale o dela, porque depois do fechamento a B3 já manda o do próprio dia
  return sessao === hojeSP() || (g && Math.abs(s.ajuste - g[0]) <= Math.abs(g[0]) * 2e-4) ? s.ajuste : null; // pregão encerrado e ainda sem coleta: sem variação
}
// data do ajuste que entra na variação; nula quando não dá para saber (coleta atrasada em relação ao pregão mostrado)
function dataAjuste(sessao, ref) {
  const P = D.pregao || {},
    g = ref && (P.a || {})[ref.symb];
  if (!P.d || !sessao) return null;
  if (P.d === sessao) return P.d0 || null;
  if (P.prox === sessao) return P.d;
  return P.d < sessao && g && Math.abs(ref.ajuste - g[0]) <= Math.abs(g[0]) * 2e-4 ? P.d : null;
}
const ddmm = (d) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "");
const B3API = "https://cotacao.b3.com.br/mds/api/v1/";
async function lerVivo() {
  const j = (u) =>
    fetch(u, {cache: "no-store"})
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  const [ib, di, dap, dol, usd] = await Promise.all([
    j(B3API + "instrumentQuotation/IBOV"),
    j(B3API + "DerivativeQuotation/DI1"),
    j(B3API + "DerivativeQuotation/DAP"),
    j(B3API + "DerivativeQuotation/DOL"),
    j("https://economia.awesomeapi.com.br/json/last/USD-BRL"),
  ]);
  // só futuros (a B3 manda opções junto), em ordem de vencimento
  const fut = (x) =>
    ((x && x.Scty) || [])
      .map((s) => ({
        symb: s.symb,
        venc: s.asset.AsstSummry.mtrtyCode,
        taxa: s.SctyQtn.curPrc ?? null,
        ajuste: s.SctyQtn.prvsDayAdjstmntPric ?? null,
        neg: s.asset.AsstSummry.tradQty || 0,
        abertos: s.asset.AsstSummry.opnCtrcts || 0,
      }))
      .filter((s) => /^(DI1|DAP|DOL)[FGHJKMNQUVXZ]\d{2}$/.test(s.symb) && s.venc && s.venc < "9999")
      .sort((a, b) => (a.venc < b.venc ? -1 : 1));
  const out = {hora: (ib && ib.Msg && ib.Msg.dtTm) || (di && di.Msg && di.Msg.dtTm) || null, di: fut(di), dap: fut(dap), dol: fut(dol)};
  out.sessao = await sessaoB3((diRef(out.di) || {}).symb);
  out.hoje = horaSP() < "18:35" && (!out.sessao || out.sessao === hojeSP()); // depois do fechamento, o número é do último negócio, não de agora
  out.dia = out.sessao ? out.sessao.slice(8, 10) + "/" + out.sessao.slice(5, 7) : "";
  [out.di, out.dap, out.dol].forEach((L) =>
    L.forEach((s) => {
      s.ajuste = ajusteCerto(s, out.sessao);
    }),
  );
  const aj = ddmm(dataAjuste(out.sessao, diRef(out.di)));
  out.ajRef = aj ? "ajuste de " + aj : "ajuste anterior";
  const t = ib && ib.Trad && ib.Trad[0] && ib.Trad[0].scty.SctyQtn;
  if (t && t.curPrc) out.ibov = {v: t.curPrc, var: t.prcFlcn};
  const u = usd && usd.USDBRL;
  if (u && +u.bid) out.dolar = {v: +u.bid, var: +u.pctChange, fonte: "à vista", hora: u.create_date, min: +u.low, max: +u.high};
  else {
    const f = out.dol.find((s) => s.taxa);
    if (f) out.dolar = {v: f.taxa / 1000, var: f.ajuste ? (f.taxa / f.ajuste - 1) * 100 : null, fonte: "futuro " + f.symb};
  }
  VIVO.d = out;
  VIVO.ouvintes.forEach((f) => f(out));
}
function ouvirVivo(f) {
  VIVO.ouvintes.add(f);
  if (VIVO.d) f(VIVO.d);
  if (!VIVO.timer) {
    lerVivo();
    VIVO.timer = setInterval(() => {
      if (!document.hidden) lerVivo();
    }, 60000);
  }
  return () => VIVO.ouvintes.delete(f);
}
const fBR = (v, c = 2) => (v == null || isNaN(v) ? "–" : v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c}));
const sinalPct = (v) => (v == null || isNaN(v) ? "" : (v > 0 ? "+" : "") + fBR(v, 2) + "%");
const sinalBps = (v) => L.format("+.0f")(v) + " bps";
// contrato de referência: o DI de janeiro daqui a ~1 ano e o DAP mais perto de 2035
const diRef = (L) =>
  L.find((s) => s.symb === "DI1F" + String((new Date().getFullYear() + 2) % 100).padStart(2, "0")) || L.find((s) => s.abertos > 0);
const dapRef = (L) =>
  L.filter((s) => s.ajuste != null).sort((a, b) => Math.abs(+a.venc.slice(0, 4) - 2035) - Math.abs(+b.venc.slice(0, 4) - 2035))[0];
const MESC = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
  rotVenc = (s) => s.symb.slice(0, 3) + " " + MESC[+s.venc.slice(5, 7) - 1] + "/" + s.venc.slice(2, 4);

const PARAR_VIVO = [];
