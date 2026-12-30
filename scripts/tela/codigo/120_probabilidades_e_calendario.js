// ============================================================ navegação

// ---------------- Probabilidades de decisão de juros: barras empilhadas por reunião
const JP = D.juros_prob || {};
const COR_DEC = (bps) =>
  bps <= -75
    ? "#0D4E2C"
    : bps === -50
      ? "#137E4B"
      : bps === -25
        ? "#69B186"
        : bps === 0
          ? "#AEBDCB"
          : bps === 25
            ? "#E27E76"
            : bps === 50
              ? "#B43938"
              : "#702321";
const NOME_DEC = (bps) =>
  bps === 0 ? "manutenção" : (bps > 0 ? "alta" : "corte") + " de " + (Math.abs(bps) / 100).toFixed(2).replace(".", ",");
function nomeReuniao(x) {
  return x.length > 7 ? `${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(2, 4)}` : `${MES[+x.slice(5, 7) - 1]}/${x.slice(2, 4)}`;
}
// Política nos últimos dias (montado na geração a partir da coleta diária): Resumo e aba Em evidência
function polRecente(sec, R, compacto) {
  if (!R || !(R.noticias || R.votacoes || R.pauta)) return;
  const fdd = (x) => (x ? x.slice(8, 10) + "/" + x.slice(5, 7) : "");
  const lista = (tit, itens) => {
    if (!itens.length) return;
    sec.appendChild(el("h3", {class: "resumo-tit", text: tit}));
    sec.appendChild(el("ul", {class: "lista-leituras pol-rec"}, itens));
  };
  lista(
    "Votações dos últimos 7 dias",
    (R.votacoes || []).slice(0, compacto ? 3 : 6).map((v) =>
      el(
        "li",
        {},
        el("span", {class: "q", text: `${fdd(v[1])} · ${v[0]} · `}),
        v[5] ? linkExt(v[5], v[2]) : el("b", {text: v[2]}),
        ": " +
          v[3].replace(/\s*Sim:.*$/, "").replace(/\.$/, "") +
          (/Sim: (\d+); Não: (\d+)/.test(v[3])
            ? ` (${v[3]
                .match(/Sim: (\d+); Não: (\d+)/)
                .slice(1)
                .join(" a ")})`
            : ""),
      ),
    ),
  );
  lista(
    "Na pauta dos próximos dias",
    (R.pauta || [])
      .slice(0, compacto ? 4 : 8)
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map((p) =>
        el(
          "li",
          {},
          el("span", {class: "q", text: `${fdd(p[0])} · ${p[1]} · ${p[4]} · `}),
          p[5] ? linkExt(p[5], p[2]) : el("b", {text: p[2]}),
          p[3] ? ": " + p[3] : "",
        ),
      ),
  );
  lista(
    "Notícias com efeito na economia",
    (R.noticias || [])
      .slice(0, compacto ? 5 : 8)
      .map((n) => el("li", {}, el("span", {class: "q", text: `${fdd(n[0])} · ${n[2]} · ${n[5]} · `}), linkExt(n[4], n[3]))),
  );
}
// Probabilidades do Copom nas opções da B3: tabela por reunião e histórico (no Resumo, desde 15/12/2026)
function copomOpcoes(sP, d, barras = true) {
  {
    const CP = tabObj(MC.copom_prob);
    const datasCP = Array.from(new Set(CP.map((r) => r.data))).sort();
    const dCP = datasCP.filter((x) => x <= d).pop();
    // a tabela "reunião a reunião" saiu em 18/12/2026: as barras logo acima já mostram as mesmas chances; fica o histórico
    sP.appendChild(
      el("h3", {
        class: "resumo-tit",
        text: barras ? "Copom: probabilidades nas opções da B3" : "Copom: como as apostas mudaram ao longo do tempo",
      }),
    );
    sP.appendChild(
      el("p", {
        class: "sub",
        text: "Opções digitais de Copom da B3: cada uma paga se a Selic mudar exatamente aquele valor na reunião. O preço de cada opção (de 0 a 100) é lido como a probabilidade daquela decisão; usamos o último preço negociado nos últimos 10 pregões. Quando os preços cobrem pelo menos 90% das chances, ajustamos para somar 100%; abaixo disso falta preço de alguma decisão, e a parte sem preço aparece como tal.",
      }),
    );
    if (dCP) {
      const linhasP = CP.filter((r) => r.data === dCP);
      const reunioesP = Array.from(new Set(linhasP.map((r) => r.reuniao_mes)))
        .sort()
        .slice(0, 4);
      const nomeReun = (m) => `${MES[+m.slice(5, 7) - 1]}/${m.slice(2, 4)}`;
      const esp = (g) => (d3.sum(g, (r) => r.prob) >= 99 ? d3.sum(g, (r) => r.prob * r.variacao_bps) / 100 : null); // sem todas as decisões não há média
      {
        const r0 = linhasP.filter((r) => r.reuniao_mes === reunioesP[0]);
        const top = d3.greatest(r0, (r) => r.prob);
        if (top && barras)
          leitura(
            sP,
            `Para a reunião de ${nomeReun(reunioesP[0])}, as opções dão ${f1(top.prob)}% de chance de ${top.variacao_bps === 0 ? "manutenção da Selic" : (top.variacao_bps > 0 ? "alta" : "corte") + " de " + Math.abs(top.variacao_bps) + " bps"}; ${esp(r0) == null ? "falta preço recente de outras decisões" : `variação esperada de ${L.format("+.1f")(esp(r0))} bps`}.`,
          );
      }
      if (barras)
        barrasProb(
          sP,
          reunioesP.map((m) => {
            const g = linhasP.filter((r) => r.reuniao_mes === m);
            const pr = {};
            g.forEach((r) => {
              if (r.prob > 0) pr[r.variacao_bps] = r.prob;
            });
            return [dCP, m, esp(g), null, pr];
          }),
          "Probabilidade de cada decisão",
        );
      blocoSeries(
        sP,
        ESTADO.macro.copomProb || (ESTADO.macro.copomProb = {}),
        reunioesP
          .map((m) => [
            m,
            `Reunião de ${nomeReun(m)}`,
            () => {
              const porData = d3.group(
                CP.filter((r) => r.reuniao_mes === m),
                (r) => r.data,
              );
              const soma = (f) =>
                Array.from(porData, ([dd, g]) => ({
                  data: dd,
                  v: d3.sum(
                    g.filter((r) => f(r.variacao_bps)),
                    (r) => r.prob,
                  ),
                })).sort((a, b) => (a.data < b.data ? -1 : 1));
              return [
                ["Corte (%)", "#2F7A45", (v) => v < 0],
                ["Manutenção (%)", "#AEBDCB", (v) => v === 0],
                ["Alta (%)", "#C83745", (v) => v > 0],
              ].map(([nome, cor, f]) => ({nome, cor, tipo: "colunas", rows: soma(f)}));
            },
            {empilha: "area", yDom: [0, 100], marcos: false},
          ])
          .concat([
            [
              "esp",
              "Variação esperada (bps)",
              () =>
                reunioesP
                  .map((m, i) => ({
                    nome: `${nomeReun(m)} (bps)`,
                    cor: COR[i],
                    rows: Array.from(
                      d3.group(
                        CP.filter((r) => r.reuniao_mes === m),
                        (r) => r.data,
                      ),
                      ([dd, g]) => ({data: dd, v: esp(g)}),
                    )
                      .filter((o) => o.v != null)
                      .sort((a, b) => (a.data < b.data ? -1 : 1)),
                  }))
                  .filter((x) => x.rows.length),
            ],
          ]),
        d,
        {
          soOtimo: true,
          dicaOtimo: "Começa no primeiro pregão com preço para a reunião escolhida",
          fy: (v) => f1(v),
          fTip: (v) => f1(v),
          zero: true,
          H: 260,
          aria: "Probabilidades do Copom ao longo do tempo",
        },
      );
    } else sP.appendChild(el("div", {class: "vazio", text: "Sem preços de opções de Copom até esta data."}));
  }
}
function barrasProb(s, linhas, titulo) {
  // linhas: [data, reunião, variação esperada (bps), acumulado (bps), {bps: prob}]
  if (!linhas.length) return;
  if (titulo) s.appendChild(el("h3", {class: "resumo-tit", text: titulo}));
  const box = el("div", {class: "barras-prob"});
  s.appendChild(box);
  const todos = Array.from(new Set(linhas.flatMap((l) => Object.keys(l[4]).map(Number)))).sort((a, b) => a - b);
  let semPreco = false;
  linhas.forEach((l) => {
    const pr = Object.entries(l[4])
      .map(([b, p]) => [+b, +p])
      .filter(([, p]) => p > 0)
      .sort((a, b) => a[0] - b[0]);
    const soma = d3.sum(pr, (x) => x[1]),
      falta = soma < 99 ? 100 - soma : 0,
      tot = falta ? 100 : soma || 100;
    const barra = el("div", {
      class: "bp-barra",
      role: "img",
      "aria-label":
        `${nomeReuniao(l[1])}: ` +
        pr.map(([b, p]) => `${NOME_DEC(b)} ${f1(p)}%`).join(", ") +
        (falta ? `, ${f1(falta)}% sem preço recente` : ""),
    });
    pr.forEach(([b, p]) => {
      const w = (p / tot) * 100;
      barra.appendChild(
        el("span", {
          style: `width:${w}%;background:${COR_DEC(b)};color:${textoSobre(COR_DEC(b))}`,
          title: `${NOME_DEC(b)}: ${f1(p)}%`,
          text: w >= (CELULAR() ? 20 : 13) ? `${Math.round(p)}%` : "",
        }),
      );
    });
    if (falta) {
      semPreco = true;
      barra.appendChild(
        el("span", {
          class: "bp-falta",
          style: `width:${falta}%`,
          title: `Sem preço recente: ${f1(falta)}%`,
          text: falta >= 25 ? "s/ preço" : "",
        }),
      );
    }
    const esp = l[2] == null ? (falta ? "–" : "") : `${L.format("+.0f")(l[2])} bps`;
    box.appendChild(
      el(
        "div",
        {class: "bp-linha"},
        el("span", {class: "bp-nome", text: nomeReuniao(l[1])}),
        barra,
        el("span", {class: "bp-esp", text: esp}),
      ),
    );
  });
  box.appendChild(
    el(
      "div",
      {class: "bp-leg"},
      todos.map((b) => el("span", {}, el("i", {style: `background:${COR_DEC(b)}`}), NOME_DEC(b))),
      semPreco ? el("span", {}, el("i", {class: "bp-falta"}), "sem preço recente") : null,
      el("span", {class: "sub", text: "· à direita: variação esperada"}),
    ),
  );
}
function frasePrincipal(l, quem) {
  if (!l) return "";
  const pr = Object.entries(l[4])
    .map(([b, p]) => [+b, +p])
    .sort((a, b) => b[1] - a[1]);
  const [b, p] = pr[0];
  // as outras chances somadas por direção: citar só a segunda maior escondia, por exemplo, a soma das altas
  const resto = [
    ["manutenção", (v) => v === 0],
    ["corte", (v) => v < 0],
    ["alta", (v) => v > 0],
  ]
    .map(([n, f]) => {
      const g = pr.slice(1).filter((x) => f(x[0]));
      return [Math.sign(b) === (n === "corte" ? -1 : n === "alta" ? 1 : 0) ? `${n} de outro tamanho` : n, d3.sum(g, (x) => x[1])];
    })
    .filter((x) => x[1] >= 0.5)
    .sort((x, y) => y[1] - x[1])
    .map(([n, v]) => `${f1(v)}% de ${n}`);
  return `${quem} em ${nomeReuniao(l[1])}: ${f1(p)}% de chance de ${NOME_DEC(b)}${resto.length ? `, ${resto.join(" e ")}` : ""}.`;
}
// ---------------- Calendário econômico com consenso (Nasdaq via OpenBB)
const CALE = D.calendario || {};
const FUSO_NOTA = "Horários de Brasília.";
// A fonte manda números no formato americano ("0.5%", "28.70M", "-104.50B"); aqui viram "0,5%", "28,70 mi", "-104,50 bi".
const ESCALA_BR = {K: " mil", M: " mi", B: " bi", T: " tri"};
function numBR(v) {
  if (v == null || v === "") return v;
  const m = String(v)
    .trim()
    .match(/^([+-]?)([\d,]*\.?\d+)\s*([KMBT%]?)$/i);
  if (!m || (m[2].includes(",") && !m[2].includes("."))) return v; // vírgula sem ponto: já está no formato brasileiro (ou é ambíguo)
  const num = m[2]
    .replace(/,/g, "\u0000")
    .replace(".", ",")
    .replace(/\u0000/g, ".");
  const suf = m[3] === "%" ? "%" : ESCALA_BR[m[3].toUpperCase()] || "";
  return m[1] + num + suf;
}
function tabelaCalendario(s, linhas, comSurpresa = true) {
  const tb = el("tbody");
  let diaAnt = "";
  linhas.forEach((r) => {
    const [dh, pais, ev, ant, cons, res, sur, av] = r;
    const dia = dh.slice(0, 10),
      hora = dh.slice(11, 16);
    if (dia !== diaAnt) {
      diaAnt = dia;
      tb.appendChild(
        el(
          "tr",
          {class: "dia"},
          el("td", {
            colspan: comSurpresa ? 7 : 6,
            text: `${["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"][pData(dia).getUTCDay()]}, ${dia.slice(8, 10)}/${dia.slice(5, 7)}`,
          }),
        ),
      );
    }
    const cel = [
      hora === "00:00" ? "–" : hora,
      pais,
      ev,
      numBR(ant) || "–",
      numBR(cons) || "–",
      numBR(res) || (dia >= HOJE_PAG ? "a divulgar" : "–"),
    ];
    const tr = el(
      "tr",
      {},
      cel.map((v, i) => el("td", {class: i >= 3 ? "num" : "", text: v})),
    );
    if (comSurpresa)
      tr.appendChild(
        el(
          "td",
          {class: "num"},
          sur ? el("span", {class: "pill " + (av === "bom" ? "verde" : av === "ruim" ? "vermelho" : "neutro"), text: numBR(sur)}) : "–",
        ),
      );
    tb.appendChild(tr);
  });
  const cab = ["Hora", "País", "Divulgação", "Anterior", "Consenso", "Resultado", ...(comSurpresa ? ["Surpresa"] : [])];
  s.appendChild(
    el(
      "div",
      {class: "tabela-wrap"},
      el(
        "table",
        {class: "cal"},
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            cab.map((c, i) => el("th", {class: i >= 3 ? "num" : "", text: c})),
          ),
        ),
        tb,
      ),
    ),
  );
}
