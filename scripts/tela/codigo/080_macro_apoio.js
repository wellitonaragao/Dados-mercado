// ============================================================ visão Macro
const MC = D.macro || {};
// juro real neutro que o Banco Central usava nos modelos em cada data (config/referencias.json)
const neutroBC = (data) => {
  const R = MC.referencias || {},
    h = (R.juro_neutro_historico || []).filter((r) => r[0] <= data).pop();
  return h ? h[1] : R.juro_neutro_real;
};
const SG = MC.sgs || {};
const tabObj = (t) => (t && t.colunas && t.colunas.length ? objetos(t) : []);
const MACRO = {
  focus: tabObj(MC.focus && MC.focus.anuais),
  ipca12f: tabObj(MC.focus && MC.focus.ipca12),
  focusReun: tabObj(MC.focus_reunioes),
  copom: tabObj(MC.copom),
  pib: tabObj(MC.pib),
  leiloes: tabObj(MC.leiloes_ntnb),
  caminho: tabObj(MC.selic_caminho),
  selicAnos: tabObj(MC.selic_anos),
  infl12: tabObj(MC.infl_12m),
  inflAnos: tabObj(MC.infl_anos),
  juroReal: tabObj(MC.juro_real),
};
const FOCUS_G = d3.group(
  MACRO.focus,
  (r) => r.indicador,
  (r) => r.ano,
);
const serieSG = (cod, f = (v) => v) => {
  const s = SG[cod];
  return s ? s.d.map((x, i) => ({data: x, v: s.v[i] == null ? null : f(s.v[i])})) : [];
};
const ateData = (rows, d, campo = "data") => {
  let r = null;
  for (const o of rows) {
    if (o[campo] <= d) r = o;
    else break;
  }
  return r;
};
const mesAno = (s) => `${MES[+s.slice(5, 7) - 1]}/${s.slice(2, 4)}`;
const fMesAnoT = (t) => `${MES[t.getUTCMonth()]}/${String(t.getUTCFullYear()).slice(2)}`;
const fPP = L.format("+.2f"),
  f1 = L.format(",.1f");
const fMil = (v) => (Math.abs(v) >= 1000 ? L.format(",.1~f")(v / 1000) + " mil" : L.format(",.0f")(v));
const menosDias = (d, n) => d3.utcFormat("%Y-%m-%d")(d3.utcDay.offset(pData(d), -n));
const META_INF = new Map((MC.meta_inflacao || []).map(([a, c, b]) => [a, {c, b}]));
ESTADO.macro = {focus: {}, infl: {}, inflImp: {}, real: {}, ativ: {}, cambio: {}, selicEvo: {}, leiloes: {}};
const fdcMacro = (xv) => fData(new Date(xv));
const fdMes = (xv) => fMesAnoT(new Date(xv));
// marcas do eixo x em anos inteiros quando o período passa de 2 anos (evita "2025 2025 2025")
const ticksAnos = (de, ate) => {
  const n = ate.slice(0, 4) - de.slice(0, 4);
  if (n < 2) return null;
  const passo = Math.max(1, Math.ceil(n / 8));
  return d3.utcYear.range(d3.utcYear.ceil(pData(de)), d3.utcDay.offset(pData(ate), 1)).filter((t) => t.getUTCFullYear() % passo === 0);
};

// Caixa "Como ler" com explicação simples do gráfico.
function explica(s, comoLer, porQue) {
  s.appendChild(
    el(
      "details",
      {class: "explica"},
      el("summary", {}, el("i", {"data-lucide": "info"}), "Como ler e por que importa"),
      el("b", {text: "Como ler: "}),
      comoLer,
      porQue ? el("br") : null,
      porQue ? el("b", {text: "Por que importa: "}) : null,
      porQue || null,
    ),
  );
}

// Listas longas de explicação (regras, fontes, referências, glossário) ficam recolhidas atrás de um botão.
function recolhe(rotulo, ...filhos) {
  return el(
    "details",
    {class: "recolhe"},
    el("summary", {}, el("i", {"data-lucide": "chevron-down", "aria-hidden": "true"}), rotulo),
    ...filhos,
  );
}
// Seção inteira recolhida (18/12/2026: fontes, referências e registros de versão abrem fechados).
// O título e o subtítulo ficam à vista, para o índice da página e a busca; o resto abre ao clicar.
function recolherSecao(s, rotulo) {
  const filhos = [...s.children].filter((c) => !(c.tagName === "H2" || c.classList.contains("sub")));
  if (!filhos.length) return null;
  const det = recolhe(rotulo, ...filhos);
  s.appendChild(det);
  return det;
}

// Caixa "Leitura da data": frase montada com os números da data escolhida (muda sozinha a cada dia).
function leitura(s, texto) {
  if (texto)
    s.appendChild(el("div", {class: "leitura"}, el("b", {text: "Leitura da data: "}), texto.replace(/\b(p\.p|a\.a|a\.m)\.\./g, "$1.")));
}

// Gráfico de séries no tempo com opções ("Mostrar") e barra de período (atalhos, De/até e Período ótimo).
function blocoSeries(s, est, opcoes, d, cfg) {
  if (!est.op || !opcoes.some((o) => o[0] === est.op)) est.op = opcoes[0][0];
  if (est.preset === undefined) est.preset = cfg.preset || "5 anos";
  let redes = () => {};
  if (opcoes.length > 1)
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Mostrar:"}),
        grupoOpcoes(
          opcoes.map((o) => [o[0], o[1]]),
          est.op,
          (v) => {
            est.op = v;
            redes();
          },
        ),
      ),
    );
  // x.furos: o dia sem dado fica na lista e a linha se interrompe ali
  const doOp = (id) =>
    opcoes
      .find((o) => o[0] === id)[2]()
      .map((x) => ({...x, rows: x.rows.filter((r) => (r.v != null || x.furos) && r.data <= d)}));
  const atual = () => doOp(est.op);
  const primeiro = d3.min(opcoes.flatMap((o) => doOp(o[0]).map((x) => (x.rows.length ? x.rows[0].data : null))).filter(Boolean)) || d;
  const bar = barraPeriodo(
    s,
    est,
    [primeiro],
    d,
    () => redes(),
    () => {
      const ini = atual()
        .filter((x) => !x.referencia)
        .map((x) => (x.rows.length ? x.rows[0].data : null))
        .filter(Boolean);
      return ini.length ? ini.sort().pop() : null;
    },
    cfg.dicaOtimo || "Começa na data em que todas as séries do gráfico têm dados",
    {soOtimo: cfg.soOtimo, ref: cfg.ref},
  );
  // base 100 no início do período (18/12/2026): liga e desliga ao lado de "Período ótimo"; a série de referência usa o mesmo fator
  if (cfg.base100) {
    const b100 = el("button", {
      class: "alternar",
      text: "Base 100 no início",
      title: "Mostra a série com valor 100 no primeiro mês do período escolhido",
    });
    const pintar = () => b100.setAttribute("aria-pressed", est.b100 ? "true" : "false");
    b100.onclick = () => {
      est.b100 = !est.b100;
      pintar();
      redes();
    };
    pintar();
    bar.bOt.after(b100);
  }
  const g = el("div", {class: "grafico"}),
    leg = el("div"),
    lp = el("div");
  s.append(g, leg, lp);
  redes = () => {
    const ser = atual();
    bar.aplicar(ser.map((x) => x.rows));
    let iCor = 0;
    const emBase = !!(cfg.base100 && est.b100);
    const principal = ser.find((x) => !x.referencia),
      rowsP = principal ? principal.rows.filter((r) => r.data >= est.de && r.data <= est.ate) : [];
    const b0P = rowsP.length ? rowsP[0].v : null;
    const series = ser.map((x) => {
      let rows = noPeriodo(x.rows, est, x.acum);
      if (x.acum && rows.length) {
        const b0 = rows[0].v;
        rows = rows.map((r) => ({...r, v: (r.v / b0 - 1) * 100}));
      } // retorno acumulado desde o início do período
      if (emBase && rows.length) {
        const b0 = x.referencia ? b0P : rows[0].v;
        if (b0) rows = rows.map((r) => ({...r, v: (r.v / b0) * 100}));
      }
      if (rows.length > 700) {
        const sem = d3.group(rows, (o) => +d3.utcMonday.floor(pData(o.data)));
        rows = Array.from(sem.values()).map((z) => z[z.length - 1]);
      }
      const cor = x.cor || COR[iCor++ % COR.length];
      return {
        nome: emBase && x.nome100 ? x.nome100 : x.nome,
        cor,
        tipo: x.tipo,
        fora: x.fora,
        tracejada: !!x.tracejada || (!x.cor && iCor > COR.length),
        pontilhada: !!x.pontilhada,
        largura: x.largura || 2,
        pontos: x.pontos,
        soPontos: x.soPontos,
        pts: rows.map((r) => ({x: pData(r.data), y: r.v})),
      };
    });
    const banda = cfg.banda
      ? cfg
          .banda()
          .filter((b) => b.data >= est.de && b.data <= est.ate)
          .map((b) => ({x: pData(b.data), lo: b.lo, hi: b.hi}))
      : null;
    const anos = est.ate.slice(0, 4) - est.de.slice(0, 4),
      so = (opcoes.find((o) => o[0] === est.op) || [])[3] || {}; // 4º item da opção: ajustes só dela
    const nMax = d3.max(series, (z) => z.pts.length) || 1;
    linhas(g, {
      ...so,
      fx: anos >= 2 ? d3.utcFormat("%Y") : cfg.mensal ? fMesAnoT : d3.utcFormat("%d/%m/%y"),
      nx: (W) => Math.min(nMax, W < 600 ? 5 : 8),
      ticks: ticksAnos(est.de, est.ate),
      fy: so.fy || cfg.fy,
      fTip: so.fy || cfg.fTip || cfg.fy,
      H: cfg.H || 320,
      zero: cfg.zero,
      projDe: cfg.projDe,
      banda: banda && banda.length ? banda : null,
      series,
      aria: cfg.aria || "",
      vazio: cfg.vazio || "Sem dados no período escolhido.",
      tituloTip: cfg.mensal ? fdMes : fdcMacro,
    });
    leg.replaceChildren();
    if (series.length > 1 || banda)
      legenda(leg, [
        ...series.filter((z) => z.pts.length).map((z) => [z.nome, z]),
        ...(banda && banda.length ? [[cfg.rotBanda || "Intervalo", {faixa: true}]] : []),
      ]);
    lp.replaceChildren();
    if (cfg.leituraPeriodo && rowsP.length > 1) {
      const t = cfg.leituraPeriodo(rowsP, emBase);
      if (t) leitura(lp, t);
    }
  };
  redes();
  return {redesenhar: () => redes()};
}
