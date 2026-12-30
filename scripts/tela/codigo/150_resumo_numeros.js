// ============================================================ Resumo: números do dia (quadro com minigráficos e histórico desde 16/12/2026)
// ============================================================ Resumo: números do dia em quadro de cotações (pedido de 16/12/2026)
// Três colunas: Agora (B3 ao vivo), Brasil e Mundo. Cada linha traz o valor, a variação com o período, o minigráfico do último
// ano só quando a série tem histórico guardado na página, e a situação do dado (ao vivo, atraso, fechamento, mensal, atrasado).
// Clicar abre o histórico ao lado. A cor de alta e queda fica só para a bolsa: juros, inflação, câmbio e petróleo ficam neutros.
const NUM_DIA = [
  [
    "Brasil",
    [
      ["brasil", "Selic", "Selic"],
      ["brasil", "IPCA em 12 meses", "IPCA 12 meses"],
      ["brasil", "Dólar (PTAX)", "Dólar PTAX"],
      ["brasil", "Juro real NTN-B 10 anos", "NTN-B 10 anos"],
    ],
  ],
  [
    "Mundo",
    [
      ["eua", "Fed Funds", "Fed Funds"],
      ["eua", "Treasury 10 anos", "Treasury 10 anos"],
      ["mundo", "Petróleo Brent", "Brent"],
      ["eua", "Dólar global", "Dólar global"],
    ],
  ],
];
// série guardada na página para cada linha (visão geral: último ano, até 60 pontos); dólar à vista, DI e DAP não têm, e ficam sem minigráfico
const NUM_IND = {
  Selic: "selic",
  "IPCA 12 meses": "ipca12",
  "Dólar PTAX": "ptax",
  "NTN-B 10 anos": "real10",
  "Fed Funds": "fed_funds",
  "Treasury 10 anos": "ust10",
  Brent: "brent",
  "Dólar global": "dolar_global",
  Ibovespa: "ibov",
};
const qdInd = (id) => [...((D.visao || {}).indicadores || []), ...(D.ticker || [])].find((i) => i.id === id && !i.sem_dados) || null;
// indicador da coleta no formato que o painel do histórico espera
const qdObj = (i, rotulo) => ({
  rotulo,
  nome: i.nome,
  ind: i,
  link: i.link,
  fonte: i.fonte,
  val: () => i.valor_txt,
  vr: () => "",
  sit: () => `${qdSit(i)[0]}, ${qdRef(i.data, i.freq)}`,
  cls: () => qdSit(i)[1],
});
// cotações ao vivo da B3: o gráfico é o da série de fechamento mais próxima, dita no título
const QD_VIVO = {
  ibov: {nome: "Ibovespa", id: "ibov", link: "bolsa.html?ativo=ibovespa#graficos", fonte: "B3"},
  dolar: {
    nome: "Dólar à vista",
    link: "bolsa.html?ativo=dolar#graficos",
    fonte: "AwesomeAPI (à vista) ou B3 (futuro)",
    hist: [
      "ptax",
      "dólar PTAX",
      "A cotação acima é a do mercado agora. O gráfico mostra a PTAX de fechamento do Banco Central, que acompanha o dólar à vista de perto.",
    ],
  },
  di: {
    nome: "DI jan/" + String((new Date().getFullYear() + 2) % 100).padStart(2, "0"),
    link: "juros.html",
    fonte: "B3",
    hist: [
      "di2",
      "DI de 2 anos",
      "A taxa acima é a do contrato no pregão mais recente. O gráfico mostra o DI de 2 anos com prazo constante, calculado pelo site com os ajustes diários da B3, que fica perto desse vencimento.",
    ],
  },
  dap: {
    nome: "Juro real (DAP)",
    link: "juros.html",
    fonte: "B3",
    hist: [
      "real10",
      "juro real da NTN-B de 10 anos",
      "A taxa acima é a do DAP no pregão mais recente. O gráfico mostra o juro real de 10 anos das NTN-B (taxas indicativas da ANBIMA, prazo constante), referência próxima do vencimento mostrado; o DAP só tem histórico guardado desde novembro de 2026.",
    ],
  },
};
const qdVivo = (k) => {
  const v = QD_VIVO[k],
    h = v.hist && qdInd(v.hist[0]);
  return {
    nome: v.nome,
    ind: v.id ? qdInd(v.id) : null,
    vivo: true,
    link: v.link,
    fonte: v.fonte,
    hist: h ? {ind: h, nome: v.hist[1], nota: v.hist[2]} : null,
  };
};
const qdRef = (data, freq) =>
  !data
    ? ""
    : freq === "mensal" || (/-01$/.test(data) && freq !== "diária" && freq !== "semanal")
      ? MESC[+data.slice(5, 7) - 1] + "/" + data.slice(2, 4)
      : data.slice(8, 10) + "/" + data.slice(5, 7);
const qdSit = (i) =>
  !i
    ? ["fechamento", "fech"]
    : i.atrasado
      ? ["atrasado", "atrasado"]
      : i.freq === "mensal"
        ? ["mensal", "periodico"]
        : i.freq === "semanal"
          ? ["semanal", "periodico"]
          : ["fechamento", "fech"];
// "fora do normal": movimento do dia de pelo menos 2 vezes a oscilação típica (var_z, a mesma conta do Monitor); só séries diárias em dia
const qdFora = (i) => {
  const z = i && i.freq === "diária" && !i.atrasado && i.var_z ? i.var_z.d : null;
  return z == null || Math.abs(z) < 2 ? "" : `Fora do normal: ${sinalVar(i.var_txt.d)} no dia (${fBR(Math.abs(z), 1)}×)`;
};
// seta e sinal tirados do próprio texto da variação ("+0,36 p.p. em 12 meses", "-5,5% em 12 meses")
function qdVar(txt) {
  const t = String(txt || "").trim(),
    m = /^([+\-−]?)\s*(\d+(?:[.,]\d+)?)/.exec(t);
  const n = m ? parseFloat(m[2].replace(",", ".")) * (m[1] === "+" ? 1 : m[1] ? -1 : 0) : 0;
  return {txt: t.replace(/^-/, "−"), seta: n > 0 ? "▲" : n < 0 ? "▼" : "", sentido: n > 0 ? "sobe" : n < 0 ? "desce" : ""};
}
function qdSpark(v, w = 84, h = 26) {
  const s = (v || []).filter((x) => x != null);
  if (s.length < 3) return null;
  const x = d3.scaleLinear([0, s.length - 1], [1, w - 4]),
    y = d3.scaleLinear(d3.extent(s), [h - 3, 3]);
  const svg = d3
    .create("svg")
    .attr("class", "qd-sp")
    .attr("width", w)
    .attr("height", h)
    .attr("viewBox", `0 0 ${w} ${h}`)
    .attr("aria-hidden", "true");
  svg.append("path").attr(
    "d",
    d3.line(
      (q, i) => x(i),
      (q) => y(q),
    )(s),
  );
  svg
    .append("circle")
    .attr("cx", x(s.length - 1))
    .attr("cy", y(s[s.length - 1]))
    .attr("r", 2.2);
  return svg.node();
}
// régua da idade: 10 dias até hoje, fim de semana mais claro; "velho" quando a série é diária e está mais de 1 dia útil atrás
// atalho: ignora feriados, que contam como dia útil; melhorar se a régua marcar velho em véspera de feriado
function qdIdade(data, freq, cls) {
  if (!data) return null;
  const dia = 864e5,
    w = 72,
    h = 14,
    n = 10,
    hoje = new Date(new Date().toDateString()),
    d = new Date(data.slice(0, 10) + "T00:00:00");
  if (isNaN(d)) return null;
  const atras = Math.round((hoje - d) / dia),
    x = (k) => 4 + ((w - 8) * k) / (n - 1); // k = 0 (9 dias atrás) a 9 (hoje); margem para o ponto não ser cortado
  let uteis = 0;
  for (let t = new Date(d.getTime() + dia); t < hoje; t = new Date(t.getTime() + dia)) if (t.getDay() % 6) uteis++;
  const velho = cls === "atrasado" || cls === "parado" || ((freq === "diária" || !freq) && uteis > 1);
  const svg = d3
    .create("svg")
    .attr("class", "qd-idade" + (velho ? " velho" : ""))
    .attr("width", w)
    .attr("height", h)
    .attr("viewBox", `0 0 ${w} ${h}`)
    .attr("aria-hidden", "true");
  for (let k = 0; k < n; k++) {
    const t = new Date(hoje.getTime() - (n - 1 - k) * dia);
    if (!(t.getDay() % 6))
      svg
        .append("rect")
        .attr("class", "fds")
        .attr("x", x(k) - 3.5)
        .attr("y", 0)
        .attr("width", 7)
        .attr("height", h);
  }
  svg
    .append("line")
    .attr("class", "base")
    .attr("x1", x(0))
    .attr("x2", x(n - 1))
    .attr("y1", h / 2)
    .attr("y2", h / 2);
  const k = Math.max(0, n - 1 - atras);
  svg
    .append("line")
    .attr("class", "ate")
    .attr("x1", x(k))
    .attr("x2", x(n - 1))
    .attr("y1", h / 2)
    .attr("y2", h / 2);
  if (atras < n)
    svg
      .append("circle")
      .attr("cx", x(k))
      .attr("cy", h / 2)
      .attr("r", 2.6);
  else
    svg
      .append("path")
      .attr("class", "ate")
      .attr("fill", "none")
      .attr("d", `M${x(0) + 4},${h / 2 - 3}L${x(0)},${h / 2}L${x(0) + 4},${h / 2 + 3}`);
  svg
    .append("title")
    .text(atras <= 0 ? "Dado de hoje" : atras < n ? `Dado de ${atras} dia${atras > 1 ? "s" : ""} atrás` : "Dado de mais de 10 dias atrás");
  return svg.node();
}
// formato do eixo e da dica conforme a unidade da série
function qdFmt(i) {
  const u = (i && i.unidade) || "";
  if (/%/.test(u)) return (v) => fBR(v, 2) + "%";
  if (u === "R$") return (v) => "R$ " + fBR(v, 4);
  if (/US\$/.test(u)) return (v) => "US$ " + fBR(v, 2);
  if (u === "pontos") return (v) => fBR(v, Math.abs(v) >= 1000 ? 0 : 2); // VIX com as casas do número do topo
  if (u.startsWith("índice")) return (v) => fBR(v, 2); // NFCI: −0,43, não −0,4
  return (v) => fBR(v, Math.abs(v) >= 1000 ? 0 : 1);
}
// Painel lateral com o histórico. Desde 18/12/2026 o histórico com datas fica em numeros_historico.json (todos os dados do último
// ano e pouco, um por semana até 5 anos e um por mês antes), buscado só quando o painel abre; todos os períodos usam datas reais.
// Sem o arquivo (página aberta do disco, por exemplo), o painel volta à mini-série da página: último ano em até 60 pontos, sem datas.
const QD_PER = [
  ["1M", 1 / 12],
  ["3M", 0.25],
  ["6M", 0.5],
  ["YTD", 0],
  ["1A", 1],
  ["3A", 0],
  ["5A", 0],
  ["Máx.", 0],
];
let QD_HIST = null;
const qdHistArquivo = () =>
  QD_HIST ||
  (QD_HIST = fetch("numeros_historico.json")
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null));
// série com datas: [{d: Date, v}] a partir do formato compacto (data inicial, diferenças em dias, valores)
function qdSerieDatada(h) {
  if (!h || !h.t0 || !(h.v || []).length) return null;
  let t = pData(h.t0).getTime();
  return h.v.map((v, k) => {
    if (k) t += h.dd[k - 1] * 864e5;
    return {d: new Date(t), v};
  });
}
// início de cada período, contado a partir do último dado; o ponto de partida é o último dado até essa data
function qdInicio(p, fim) {
  const t = new Date(fim.getTime()),
    m = (n) => {
      const x = new Date(fim.getTime());
      x.setUTCMonth(x.getUTCMonth() - n);
      return x;
    };
  return (
    {
      "1M": m(1),
      "3M": m(3),
      "6M": m(6),
      YTD: new Date(Date.UTC(t.getUTCFullYear() - 1, 11, 31)),
      "1A": m(12),
      "3A": m(36),
      "5A": m(60),
      "10A": m(120),
    }[p] || null
  );
}
function qdJanela(sd, p) {
  if (p === "Máx.") return sd;
  const ini = qdInicio(p, sd[sd.length - 1].d);
  if (!ini) return null;
  let k = -1;
  for (let j = 0; j < sd.length && sd[j].d <= ini; j++) k = j;
  if (k < 0 || ini - sd[k].d > 45 * 864e5) return null; // o histórico não chega ao começo do período
  const w = sd.slice(k);
  return w.length >= 2 ? w : null;
}
const qdDataTxt = (d, freq) => (freq === "mensal" ? MESC[d.getUTCMonth()] + "/" + String(d.getUTCFullYear()).slice(2) : fData(d));
const QD_PAG = {
  "bolsa.html": "Bolsa",
  "brasil.html": "Brasil",
  "exterior.html": "Exterior",
  "juros.html": "Juros",
  "fiscal.html": "Fiscal",
  "atividade.html": "Atividade",
};
function qdHistorico(o, origem) {
  if (o.vert) {
    qdComSetas(o, origem);
    return;
  }
  qdMontar(o, ED_CORPO, () => abrirPainel(o.rotulo || "Números do dia", o.nome, origem));
}
// Setas do painel (pedido de 23/12/2026): os outros vencimentos ou prazos do mesmo número, cada um com o próprio histórico.
// Os dados ficam em numeros_vertices.json (scripts/contas/numeros_vertices.py), buscado só quando o painel abre; sem o arquivo,
// o painel abre como antes, sem setas.
let QD_VERT = null;
const qdVertArquivo = () =>
  QD_VERT ||
  (QD_VERT = fetch("numeros_vertices.json")
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null));
const QD_VERT_NOTA = {
  di: "Taxa de ajuste do próprio contrato de DI1. O contrato de janeiro de um ano vale como a taxa até dezembro do ano anterior.",
  dap: "Taxa de ajuste do próprio contrato de DAP (juro acima do IPCA). Um vencimento por ano, o de mais contratos em aberto entre os que têm negócios todo dia.",
  ntnb: "Taxa indicativa da ANBIMA. Prazo constante é a taxa calculada entre as duas NTN-B vizinhas daquele prazo; por vencimento é o título em si, cujo prazo encurta com o tempo.",
  dolar:
    "Preço de ajuste do próprio contrato, em reais por dólar. Os vencimentos longos quase não negociam: veja os negócios antes de ler o preço.",
  ust: "Juro dos títulos do Tesouro dos EUA por prazo (FRED).",
};
const QD_VERT_PADRAO = {ntnb: "prazo10", ust: "DGS10"}; // nestes, o padrão é o próprio número do quadro, com a explicação completa
// o contrato ao vivo, quando a B3 já respondeu
function qdVertVivo(chave, v) {
  const c = VIVO.d && (VIVO.d[{di: "di", dap: "dap", dolar: "dol"}[chave]] || []).find((x) => x.symb === v.id);
  if (!c || c.taxa == null) return null;
  return chave === "dolar"
    ? {val: "R$ " + fBR(c.taxa / 1000, 3), vr: c.ajuste ? sinalPct((c.taxa / c.ajuste - 1) * 100) + " sobre o ajuste" : ""}
    : {val: fBR(c.taxa, chave === "di" ? 3 : 2) + "%", vr: c.ajuste != null ? sinalBps((c.taxa - c.ajuste) * 100) + " sobre o ajuste" : ""};
}
function qdVertObj(chave, v, base) {
  const vivo = qdVertVivo(chave, v);
  const nota =
    QD_VERT_NOTA[chave] +
    (v.neg !== undefined
      ? ` Último pregão (${qdRef(v.data)}): ${v.neg == null ? "nenhum negócio" : fBR(v.neg, 0) + (v.neg === 1 ? " negócio" : " negócios")}${v.abertos == null ? "" : ", " + fBR(v.abertos, 0) + " contratos em aberto"}.`
      : "");
  return {
    nome: chave === "ntnb" && v.grupo === "Prazo constante" ? `Juro real NTN-B ${v.rot}` : v.rot,
    rotulo: base.rotulo,
    vivo: !!vivo,
    link: base.link,
    fonte: chave === "ust" ? "Tesouro dos EUA via FRED" : chave === "ntnb" ? "ANBIMA" : "B3",
    ind: {
      id: v.id,
      unidade: v.u,
      freq: "diária",
      data: v.data,
      var_txt: v.var,
      percentil: v.pct,
      anos_hist: v.anos,
      h: v.h,
      spark: ((v.h || {}).v || []).slice(-60),
    },
    nota,
    val: () => (vivo ? vivo.val : v.txt),
    vr: () => (vivo ? vivo.vr : ""),
    sit: () => (vivo ? "15 min de atraso" : "fechamento, " + qdRef(v.data)),
    cls: () => (vivo ? "atraso" : "fech"),
  };
}
function qdComSetas(base, origem) {
  const chave = base.vert,
    sem = {...base, vert: null};
  qdHistorico(sem, origem); // o número clicado aparece na hora; as setas entram quando o arquivo chega
  const marca = ED_CORPO.firstChild;
  qdVertArquivo().then((arq) => {
    const L = (arq && arq[chave]) || [];
    if (!L.length || !PAINEL.open || ED_CORPO.firstChild !== marca) return;
    // lista: no dólar, o primeiro item é o à vista; nos demais, um item por vencimento ou prazo
    const itens = L.map((v) => ({
      v,
      grupo: v.grupo || "",
      obj: () => (v.id === QD_VERT_PADRAO[chave] ? sem : qdVertObj(chave, v, sem)),
      rot: v.id === QD_VERT_PADRAO[chave] && chave === "ust" ? "Treasury 10 anos" : v.rot,
    }));
    if (chave === "dolar") {
      const f = (VIVO.d || {}).dolar; // sem a cotação à vista, o quadro mostra o 1º futuro
      itens.unshift({v: {id: "avista"}, grupo: "", obj: () => sem, rot: f && f.fonte !== "à vista" ? "Dólar " + f.fonte : "À vista"});
    }
    let k = Math.max(
      0,
      itens.findIndex((i) => i.v.id === (QD_VERT_PADRAO[chave] || "")),
    );
    if (chave === "di" || chave === "dap") {
      const ref = (chave === "di" ? diRef : dapRef)((VIVO.d || {})[chave] || []);
      const alvo = ref ? ref.symb : chave === "di" ? "DI1F" + String((new Date().getFullYear() + 2) % 100).padStart(2, "0") : null;
      const j = itens.findIndex((i) => i.v.id === alvo);
      k = j >= 0 ? j : Math.max(0, chave === "dap" ? itens.findIndex((i) => i.v.id.endsWith("35")) : 0);
    }
    const seta = (dir, rotulo) => {
      const b = el(
        "button",
        {type: "button", class: "qh-seta", "aria-label": rotulo},
        el("i", {"data-lucide": dir < 0 ? "chevron-left" : "chevron-right"}),
      );
      b.onclick = () => ir(k + dir, b);
      return b;
    };
    const ant = seta(-1, "Vencimento ou prazo anterior"),
      prox = seta(1, "Próximo vencimento ou prazo");
    const nome = el("b"),
      conta = el("small"),
      grupos = [...new Set(itens.map((i) => i.grupo).filter(Boolean))];
    const abas =
      grupos.length < 2
        ? null
        : el(
            "div",
            {class: "qh-per qh-grupos", role: "group", "aria-label": "Tipo de prazo"},
            grupos.map((g) => {
              const b = el("button", {type: "button", "data-g": g, text: g});
              b.onclick = () => {
                if (itens[k].grupo === g) return;
                const L2 = itens.map((i, n) => [i, n]).filter(([i]) => i.grupo === g);
                ir((L2.find(([i]) => i.v.id === QD_VERT_PADRAO[chave]) || L2[0])[1], b);
              };
              return b;
            }),
          );
    const barra = el(
      "div",
      {class: "qh-nav", role: "group", "aria-label": "Outros vencimentos e prazos"},
      ant,
      el("div", {class: "qh-nav-nome", "aria-live": "polite"}, nome, conta),
      prox,
    );
    const corpo = el("div"),
      cont = el("div", {class: "qh-vert"}, abas, barra, corpo);
    // as setas andam dentro do grupo escolhido e param nas pontas
    const vizinho = (n, dir) => itens[n] && itens[n].grupo === itens[k].grupo;
    const ir = (n, foco) => {
      if (!itens[n]) return;
      k = n;
      const it = itens[k],
        mesmo = itens.filter((i) => i.grupo === it.grupo);
      nome.textContent = it.rot;
      conta.textContent = `${mesmo.indexOf(it) + 1} de ${mesmo.length}`;
      ant.disabled = !vizinho(k - 1);
      prox.disabled = !vizinho(k + 1);
      abas?.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.g === it.grupo)));
      const o = it.obj();
      document.getElementById("ed-tit").textContent = o.nome;
      qdMontar(o, corpo, () => {
        icones();
        if (foco) (foco.disabled ? (ant.disabled ? prox : ant) : foco).focus();
      });
    };
    cont.addEventListener("keydown", (e) => {
      const p = {ArrowLeft: -1, ArrowRight: 1}[e.key];
      if (!p || !e.target.closest(".qh-nav")) return;
      e.preventDefault();
      if (vizinho(k + p)) ir(k + p, e.target);
    });
    ED_CORPO.replaceChildren(cont);
    ir(k);
  });
}
// monta valor, variações, gráfico com períodos e links dentro de "corpo"; "abrir" mostra o corpo antes de medir a largura do gráfico
function qdMontar(o, corpo, abrir) {
  const i = o.ind,
    partes = [];
  partes.push(
    el("div", {class: "qh-topo"}, el("div", {class: "qh-v", text: o.val()}), el("span", {class: "qd-st " + o.cls(), text: o.sit()})),
  );
  if (o.vr()) partes.push(el("p", {class: "qh-vr", text: o.vr()}));
  // "Entenda" junto do número (pedido de 22/12/2026): o que o indicador mede e o que o nível de hoje quer dizer, montado em scripts/contas/visao_geral.py
  const fichaBtn = () => {
    const b = el("button", {type: "button", class: "opcao", text: "Ver a explicação completa"});
    b.onclick = () => abrirFicha(i.ficha, b);
    return el("p", {}, b);
  };
  if (i && i.mede)
    partes.push(
      el(
        "details",
        {class: "explica qh-ent"},
        el("summary", {}, el("i", {"data-lucide": "graduation-cap"}), "Entenda este indicador"),
        el("p", {}, el("b", {text: "O que mede: "}), i.mede),
        el(
          "p",
          {},
          el("b", {text: o.vivo ? `O que quer dizer o fechamento de ${qdRef(i.data, i.freq)}: ` : "O que quer dizer o número de agora: "}),
          (i.leitura || []).join(" "),
        ),
        i.ficha && FICHAS[i.ficha] ? fichaBtn() : null,
      ),
    );
  if (i)
    partes.push(
      el(
        "div",
        {class: "qh-var", role: "list", "aria-label": "Variação por período"},
        [
          ["d", "Dia"],
          ["s", "Semana"],
          ["m", "Mês"],
          ["a", "No ano"],
        ].map(([k, r]) =>
          el("div", {role: "listitem"}, el("small", {text: r}), el("b", {text: String((i.var_txt || {})[k] || "–").replace(/^-/, "−")})),
        ),
      ),
    );
  if (i && i.percentil != null)
    partes.push(
      el(
        "p",
        {class: "qh-pos"},
        "O nível atual é maior que ",
        el("b", {text: Math.round(i.percentil) + "%"}),
        ` dos valores dos últimos ${String(i.anos_hist).replace(".", ",")} anos${i.hist_curto ? ", um histórico curto" : ""}.`,
      ),
    );
  // linhas ao vivo sem série própria (dólar à vista, DI, DAP): o gráfico usa a série de fechamento mais próxima, dita no título (pedido de 17/12/2026)
  const hi = i || (o.hist && o.hist.ind) || null;
  const serie = hi ? (hi.spark || []).filter((x) => x != null) : [];
  const g = el("div", {class: "grafico qh-g"}),
    chips = el("div", {class: "qh-per", role: "group", "aria-label": "Período do gráfico"});
  if (serie.length >= 3) {
    partes.push(
      el("h3", {text: !i && o.hist ? "Histórico de fechamento: " + o.hist.nome : "Histórico" + (o.vivo ? " de fechamento" : "")}),
      chips,
      g,
    );
    if (!i && o.hist) partes.push(el("p", {class: "nota", text: o.hist.nota}));
    partes.push(
      el("p", {
        class: "nota qh-nota-hist",
        text: "Último ano com todos os dados; de 1 a 5 anos atrás, um ponto por semana; antes disso, um por mês. YTD começa no último dado do ano anterior.",
      }),
    );
  } else
    partes.push(
      el("p", {
        class: "nota",
        text: o.vivo
          ? "Cotação do pregão mais recente. O histórico deste contrato fica no gráfico completo."
          : "Esta página não guarda o histórico desta série; o gráfico completo fica na página do indicador.",
      }),
    );
  const pag = (i && i.link) || o.link;
  if (pag)
    partes.push(
      el(
        "p",
        {},
        el("a", {
          class: "qh-ir",
          href: pag + (pag.includes("#") ? "" : "#" + pag.replace(".html", "")),
          text: "Ver o gráfico completo" + (QD_PAG[pag.split(/[?#]/)[0]] ? " na página " + QD_PAG[pag.split(/[?#]/)[0]] : ""),
        }),
      ),
    );
  if (i && !i.mede && i.ficha && FICHAS[i.ficha]) partes.push(fichaBtn());
  if (o.nota) partes.push(el("p", {class: "nota", text: o.nota}));
  if (o.fonte) partes.push(el("p", {class: "nota", text: "Fonte: " + o.fonte + (i && i.nota ? ". " + i.nota : "")}));
  corpo.replaceChildren(...partes);
  abrir?.();
  if (serie.length < 3) return;
  const fy = qdFmt(hi),
    ref = qdRef(hi.data, hi.freq);
  g.replaceChildren(el("p", {class: "nota", text: "Carregando o histórico…"}));
  (hi.h ? Promise.resolve({[hi.id]: hi.h}) : qdHistArquivo()).then((arq) => {
    if (!g.isConnected) return;
    const sd = qdSerieDatada(arq && arq[hi.id]);
    if (sd && sd.length >= 3) {
      // histórico com datas: todos os períodos
      const desenhar = (p) => {
        chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === p)));
        qdGrafico(g, qdJanela(sd, p) || sd, fy, ref, `Histórico de ${o.nome}, ${p}`, hi.freq);
      };
      chips.replaceChildren(
        ...QD_PER.map(([p]) => {
          const b = el("button", {type: "button", "data-p": p, text: p});
          if (!qdJanela(sd, p)) {
            b.disabled = true;
            b.title = "O histórico desta série não chega ao começo deste período";
          } else b.onclick = () => desenhar(p);
          return b;
        }),
      );
      desenhar(qdJanela(sd, "1A") ? "1A" : "Máx.");
      return;
    }
    // sem o arquivo: mini-série da página, só o último ano e sem datas
    const nt = corpo.querySelector(".qh-nota-hist");
    if (nt)
      nt.textContent =
        "Não foi possível carregar o histórico com datas. O gráfico mostra o último ano desta série em até 60 pontos, sem a data de cada um; por isso 1M, 3M e 6M são aproximados.";
    const desenhar = (p) => {
      chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === p)));
      const fr = (QD_PER.find((q) => q[0] === p) || [0, 1])[1],
        k = Math.min(serie.length, Math.max(3, Math.round(serie.length * fr)));
      qdGrafico(g, serie.slice(serie.length - k), fy, ref, `Histórico de ${o.nome}, ${p}`);
    };
    chips.replaceChildren(
      ...QD_PER.map(([p, fr]) => {
        const b = el("button", {type: "button", "data-p": p, text: p});
        if (!fr) {
          b.disabled = true;
          b.title = "Este período fica no gráfico completo da página do indicador";
        } else b.onclick = () => desenhar(p);
        return b;
      }),
    );
    desenhar("1A");
  });
}
// s: lista de valores (sem datas) ou de {d, v} (com datas); com datas, o eixo de baixo e a dica mostram as datas reais
function qdGrafico(g, s0, fy, ref, aria, freq) {
  const datas = s0.length && s0[0] && s0[0].d instanceof Date ? s0.map((q) => q.d) : null,
    s = datas ? s0.map((q) => q.v) : s0;
  g.replaceChildren();
  const W = Math.max(260, g.clientWidth || 440),
    H = 220,
    m = {t: 12, r: 12, b: 26};
  const [a, b] = d3.extent(s),
    f = (b - a) * 0.12 || Math.abs(a) * 0.01 || 1,
    y = d3.scaleLinear([a >= 0 ? Math.max(0, a - f) : a - f, b + f], [H - m.b, m.t]).nice(4);
  if (a >= 0 && y.domain()[0] < 0) y.domain([0, y.domain()[1]]);
  // eixo sem rótulos repetidos: quando o passo é menor que as casas do formato, usa as casas do passo
  const marcas = y.ticks(4),
    fe =
      new Set(marcas.map(fy)).size === marcas.length
        ? fy
        : (v) => fBR(v, d3.precisionFixed(marcas[1] - marcas[0])) + (/%$/.test(fy(1)) ? "%" : "");
  m.l = 8 + 7 * Math.max(...marcas.map((v) => fe(v).length));
  const xi = d3.scaleLinear([0, s.length - 1], [m.l, W - m.r]),
    xt = datas ? d3.scaleUtc(d3.extent(datas), [m.l, W - m.r]) : null;
  const x = (k) => (xt ? xt(datas[k]) : xi(k));
  const perto = (px) => {
    if (!xt) return Math.max(0, Math.min(s.length - 1, Math.round(xi.invert(px))));
    const k = d3.bisectCenter(datas.map(Number), +xt.invert(px));
    return Math.max(0, Math.min(s.length - 1, k));
  };
  const svg = d3.select(g).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", aria);
  svg
    .append("g")
    .attr("class", "grade")
    .selectAll("line")
    .data(y.ticks(4))
    .join("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", y)
    .attr("y2", y);
  svg
    .append("g")
    .attr("class", "eixo")
    .attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(8).tickFormat(fe))
    .call((e) => e.select(".domain").remove());
  if (xt) {
    // eixo de datas: dias até um mês e meio, meses até dois anos e meio, anos em períodos maiores
    const anos = (datas[datas.length - 1] - datas[0]) / (365.25 * 864e5),
      nt = Math.max(3, Math.min(5, Math.floor((W - m.l - m.r) / 90)));
    const ft = (d) =>
      anos < 0.13 ? fDataC(d) : anos > 2.5 ? String(d.getUTCFullYear()) : MESC[d.getUTCMonth()] + "/" + String(d.getUTCFullYear()).slice(2);
    const ticks = anos > 2.5 ? xt.ticks(d3.utcYear.every(Math.max(1, Math.ceil(anos / nt)))) : xt.ticks(nt);
    svg
      .append("g")
      .attr("class", "eixo")
      .attr("transform", `translate(0,${H - m.b})`)
      .call(d3.axisBottom(xt).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat(ft))
      .call((e) => e.select(".domain").remove());
  } else {
    svg
      .append("text")
      .attr("class", "qh-ex")
      .attr("x", m.l)
      .attr("y", H - 8)
      .text("começo do período");
    svg
      .append("text")
      .attr("class", "qh-ex")
      .attr("x", W - m.r)
      .attr("y", H - 8)
      .attr("text-anchor", "end")
      .text(ref ? "último dado, " + ref : "último dado");
  }
  svg
    .append("path")
    .attr("fill", "none")
    .attr("stroke", COR[0])
    .attr("stroke-width", 2)
    .attr("stroke-linejoin", "round")
    .attr(
      "d",
      d3.line(
        (q, k) => x(k),
        (q) => y(q),
      )(s),
    );
  svg
    .append("circle")
    .attr("cx", x(s.length - 1))
    .attr("cy", y(s[s.length - 1]))
    .attr("r", 3.4)
    .attr("fill", COR[0]);
  const guia = svg
      .append("line")
      .attr("class", "mira")
      .attr("y1", m.t)
      .attr("y2", H - m.b)
      .attr("visibility", "hidden"),
    ponto = svg.append("circle").attr("r", 3.6).attr("fill", COR[0]).attr("visibility", "hidden");
  const tip = el("div", {class: "tip"});
  tip.hidden = true;
  g.appendChild(tip);
  const sair = () => {
    tip.hidden = true;
    guia.attr("visibility", "hidden");
    ponto.attr("visibility", "hidden");
  };
  svg
    .append("rect")
    .attr("x", m.l)
    .attr("y", m.t)
    .attr("width", W - m.l - m.r)
    .attr("height", H - m.t - m.b)
    .attr("fill", "transparent")
    .style("touch-action", "pan-y")
    .on("pointermove pointerdown", (ev) => {
      const [px, py] = d3.pointer(ev, g),
        k = perto(px);
      guia.attr("x1", x(k)).attr("x2", x(k)).attr("visibility", "visible");
      ponto.attr("cx", x(k)).attr("cy", y(s[k])).attr("visibility", "visible");
      tip.replaceChildren(
        el("div", {
          class: "th",
          text: datas
            ? qdDataTxt(datas[k], freq) + (k === s.length - 1 ? " (último dado)" : "")
            : k === s.length - 1
              ? ref
                ? "Último dado, " + ref
                : "Último dado"
              : `Ponto ${k + 1} de ${s.length}`,
        }),
        el("div", {class: "tr"}, el("span", {text: "Valor"}), el("span", {text: fy(s[k])})),
        k < s.length - 1
          ? el("div", {class: "tr"}, el("span", {text: "Até o último"}), el("span", {text: qdDif(s[s.length - 1] - s[k], fy)}))
          : null,
      );
      tip.hidden = false;
      const w = tip.offsetWidth;
      let left = px + 14;
      if (left + w > W) left = px - w - 14;
      tip.style.left = Math.max(0, left) + "px";
      tip.style.top = Math.max(0, py - 10) + "px";
    })
    .on("pointerleave", sair);
}
// diferença com sinal: em pontos-base para taxas, na unidade da série para o resto
const qdDif = (d, fy) => (/%$/.test(fy(1)) ? sinalBps(d * 100).replace(/^-/, "−") : (d > 0 ? "+" : d < 0 ? "−" : "") + fy(Math.abs(d)));
function numerosDia(N, alvo = conteudo) {
  const acha = (reg, rot) => (N[reg] || []).find((x) => x.rot.startsWith(rot));
  const hora = el("span", {class: "kpis-hora", text: "Agora: buscando cotações da B3…"});
  const box = el(
    "section",
    {class: "kpis qd", "aria-label": "Números do dia"},
    el("div", {class: "kpis-cab"}, el("h2", {text: "Números do dia"}), hora),
  );
  const quadro = el("div", {class: "qd-quadro"});
  box.appendChild(quadro);
  // uma linha do quadro; os textos mudam quando chega a cotação ao vivo, e o botão abre o histórico
  const linha = (nome, ind, extra = {}) => {
    const r = {
      nm: el("span", {class: "nm", text: nome}),
      vl: el("span", {class: "vl", text: "–"}),
      vr: el("span", {class: "vr", text: " "}),
      st: el("span", {class: "qd-st"}),
    };
    const sp = ind ? qdSpark(ind.spark) : null;
    r.id = el("span", {class: "qd-idade-slot"});
    r.fn = el("span", {class: "qd-fora", hidden: ""});
    r.bt = el("button", {type: "button", class: "qr"}, r.nm, r.vl, sp, r.vr, r.st, r.id, r.fn);
    let rotulo = "";
    const rotular = () => r.bt.setAttribute("aria-label", `${rotulo}${r.fn.textContent ? r.fn.textContent + ". " : ""}Abre o histórico`);
    r.marca = (i) => {
      r.fn.textContent = qdFora(i);
      r.fn.hidden = !r.fn.textContent;
      rotular();
    };
    const o = {
      nome,
      ind,
      vivo: !!extra.vivo,
      vert: extra.vert,
      link: extra.link,
      hist: extra.hist,
      fonte: extra.fonte || (ind && ind.fonte),
      val: () => r.vl.textContent,
      vr: () => r.vr.textContent.trim(),
      sit: () => r.st.textContent,
      cls: () => r.st.className.replace(/^qd-st\s*/, ""),
    };
    r.bt.onclick = () => qdHistorico(o, r.bt);
    r.pinta = (val, vtxt, sit, cls, tom, data, freq) => {
      const reg = qdIdade(data, freq, cls);
      reg ? r.id.replaceChildren(reg) : r.id.replaceChildren();
      const v = qdVar(vtxt);
      r.vl.textContent = val;
      r.vr.replaceChildren(
        v.txt
          ? el("b", {class: tom && v.sentido ? "tom-" + v.sentido : "", text: (v.seta ? v.seta + " " : "") + v.txt})
          : el("b", {text: "–"}),
      );
      r.st.className = "qd-st " + cls;
      r.st.textContent = sit;
      rotulo = `${nome}: ${val}${v.txt ? ", " + v.txt : ""}. ${sit}. `;
      rotular();
    };
    return r;
  };
  const coluna = (tit, sub, linhas) =>
    el(
      "div",
      {class: "qd-col"},
      el("div", {class: "qd-cab"}, el("h3", {text: tit}), sub ? el("small", {text: sub}) : null),
      linhas.map((r) => r.bt),
    );
  // grupo ao vivo (atualiza a cada minuto); o Ibovespa mostra o fechamento guardado até a B3 responder
  const IB = qdInd("ibov");
  const T = Object.fromEntries(
    Object.keys(QD_VIVO).map((k) => {
      const o = qdVivo(k);
      return [k, linha(o.nome, o.ind, {...o, vert: {di: "di", dap: "dap", dolar: "dolar"}[k]})];
    }),
  );
  if (IB) {
    T.ibov.pinta(
      IB.valor_txt.replace(/\s*pontos$/, ""),
      (IB.var_txt || {}).d && IB.var_txt.d !== "–" ? IB.var_txt.d + " no dia" : "",
      "fechamento " + qdRef(IB.data, IB.freq),
      "fech",
      true,
      IB.data,
      IB.freq,
    );
    T.ibov.marca(IB);
  }
  // DI, juro real e dólar abrem com o último ajuste coletado, como o Ibovespa abre com o fechamento
  const P = D.pregao || {},
    guardados = (p) =>
      Object.entries(P.a || {})
        .filter(([s]) => s.startsWith(p))
        .map(([symb, [v, a]]) => ({
          symb,
          venc: `20${symb.slice(4)}-${String("FGHJKMNQUVXZ".indexOf(symb[3]) + 1).padStart(2, "0")}`,
          taxa: null,
          ajuste: v,
          ant: a,
          abertos: 1,
        }))
        .sort((a, b) => (a.venc < b.venc ? -1 : 1));
  ["dolar", "di", "dap"].forEach((k) => {
    const L = guardados({dolar: "DOL", di: "DI1", dap: "DAP"}[k]),
      r = L.length ? (k === "dolar" ? L[0] : (k === "di" ? diRef : dapRef)(L)) : null;
    if (!r) {
      T[k].pinta("–", "", "buscando", "parado");
      return;
    }
    if (k === "dolar") T.dolar.nm.textContent = "Dólar futuro " + r.symb;
    else if (k === "dap") T.dap.nm.textContent = "Juro real, " + rotVenc(r);
    const v = k === "dolar" ? "R$ " + fBR(r.ajuste / 1000, 3) : fBR(r.ajuste, k === "di" ? 3 : 2) + "%";
    T[k].pinta(
      v,
      r.ant == null ? "" : (k === "dolar" ? sinalPct((r.ajuste / r.ant - 1) * 100) : sinalBps((r.ajuste - r.ant) * 100)) + " no dia",
      "ajuste " + ddmm(P.d),
      "fech",
      false,
      P.d,
    );
  });
  const colVivo = coluna("Agora", "B3 e dólar", Object.values(T));
  quadro.appendChild(colVivo);
  const vals = [];
  NUM_DIA.forEach(([g, its]) => {
    const rs = its
      .map(([reg, rot, nome]) => {
        const x = acha(reg, rot);
        if (!x) return null;
        const ind = qdInd(NUM_IND[nome]),
          [sit, cls] = qdSit(ind),
          r = linha(nome, ind, {fonte: x.fonte, vert: {"NTN-B 10 anos": "ntnb", "Treasury 10 anos": "ust"}[nome]});
        r.pinta(x.val, x.var || "", `${sit} ${qdRef(x.data, ind ? ind.freq : "")}`.trim(), cls, false, x.data, ind ? ind.freq : "");
        r.marca(ind);
        vals.push([nome, x.val]);
        return r;
      })
      .filter(Boolean);
    if (rs.length) quadro.appendChild(coluna(g, g === "Brasil" ? "fechamento e últimas divulgações" : "EUA e commodities", rs));
  });
  box.appendChild(
    el("p", {
      class: "qd-legenda",
      text: "À direita de cada data, os últimos 10 dias: o ponto marca o dia do dado e a linha vai até hoje (faixas claras: fim de semana). Tracejada quando um dado diário ficou mais de 1 dia útil para trás. “Fora do normal” aparece quando o movimento do dia, no fechamento, foi de pelo menos 2 vezes a oscilação típica dos últimos 252 pregões; não diz se é bom ou ruim.",
    }),
  );
  try {
    desdeVisita(box, vals);
  } catch (e) {
    /* segue */
  }
  alvo.appendChild(box);
  const sair = ouvirVivo((V) => {
    hora.textContent = !V.hora
      ? "Cotações ao vivo indisponíveis agora; números de fechamento"
      : V.hoje
        ? `Agora: B3 às ${V.hora.slice(11, 16)} (até 15 min de atraso); demais: fechamento`
        : "B3 fechada agora; números do " + (V.dia ? "pregão de " + V.dia : "último pregão");
    const cab = colVivo.querySelector(".qd-cab");
    cab.querySelector("h3").textContent = !V.hora ? "Último fechamento" : V.hoje ? "Agora" : "Último pregão";
    cab.querySelector("small").textContent = !V.hora ? "B3 sem resposta agora" : V.hoje ? "pregão de hoje" : V.dia;
    const hj = V.sessao || (V.hora ? V.hora.slice(0, 10) : ""),
      sit = V.hoje ? "15 min de atraso" : V.dia ? "fechamento " + V.dia : "último pregão",
      cl = V.hoje ? "atraso" : "fech",
      noDia = V.hoje || !V.dia ? " no dia" : " em " + V.dia;
    if (V.ibov) {
      T.ibov.pinta(fBR(V.ibov.v, 0), sinalPct(V.ibov.var) + noDia, sit, cl, true, hj);
      T.ibov.marca(!V.hoje && IB && IB.data === hj ? IB : null);
    } // o selo é sobre o fechamento guardado
    if (V.dolar) {
      const av = V.dolar.fonte === "à vista";
      T.dolar.nm.textContent = av ? "Dólar à vista" : "Dólar " + V.dolar.fonte;
      T.dolar.pinta(
        "R$ " + fBR(V.dolar.v, 3),
        V.dolar.var == null ? "" : sinalPct(V.dolar.var) + (av ? " no dia" : noDia),
        av ? "ao vivo" : sit,
        av ? "ok" : cl,
        false,
        av ? hojeSP() : hj,
      );
    }
    const a = diRef(V.di || []);
    if (a) {
      const x = a.taxa ?? a.ajuste;
      T.di.pinta(
        fBR(x, 3) + "%",
        a.taxa != null && a.ajuste != null ? sinalBps((a.taxa - a.ajuste) * 100) + " sobre o ajuste" : "",
        a.taxa != null ? sit : "sem negócio, ajuste anterior",
        a.taxa != null ? cl : "parado",
        false,
        a.taxa != null ? hj : "",
      );
    }
    const r = dapRef(V.dap || []);
    if (r) {
      const x = r.taxa ?? r.ajuste;
      T.dap.nm.textContent = "Juro real, " + rotVenc(r);
      T.dap.pinta(
        fBR(x, 2) + "%",
        r.taxa != null && r.ajuste != null ? sinalBps((r.taxa - r.ajuste) * 100) + " sobre o ajuste" : "",
        r.taxa != null ? sit : "sem negócio, ajuste anterior",
        r.taxa != null ? cl : "parado",
        false,
        r.taxa != null ? hj : "",
      );
    }
    ["dolar", "di", "dap"].forEach((k) => {
      if (T[k].vl.textContent === "–") T[k].pinta("–", "", "indisponível agora", "parado");
    });
  });
  PARAR_VIVO.push(sair);
}

// Faixa em movimento no alto de todas as páginas (pedido de 15/12/2026): ao vivo (B3) + fechamento dos indicadores.
// Fica dentro do cabeçalho fixo, logo abaixo das abas; o conteúdo vai duplicado para o giro não ter emenda.
function faixaGlobal() {
  const LST = D.ticker && D.ticker.length ? D.ticker : (D.visao && D.visao.indicadores) || [];
  if (!LST.length || document.querySelector(".ticker")) return;
  const IND = Object.fromEntries(LST.map((i) => [i.id, i]));
  const TK = {},
    mk = (k) => (TK[k] = TK[k] || []);
  const seta = (txt) => {
    const v = parseFloat(
      String(txt || "")
        .replace(/[^\d,+-]/g, "")
        .replace(",", "."),
    );
    return isNaN(v) || v === 0 ? "" : v > 0 ? "▲ " : "▼ ";
  };
  // cada item é um botão que abre o gráfico do indicador; no que está ao vivo (B3), o da série de fechamento mais próxima
  const varia = (i) => {
    const dv = i.var_txt && i.var_txt.d;
    return dv && !/^[–-]?$/.test(dv) ? seta(dv) + dv.replace(/^[+-]/, "") : "";
  };
  const indTk = (id, nome) => {
    const i = IND[id];
    return i ? {k: id, ind: i, nome, val: i.valor_txt, d: varia(i), q: fech(i)} : null;
  };
  const aaDI = String((new Date().getFullYear() + 2) % 100).padStart(2, "0"),
    ajDI = ((D.pregao || {}).a || {})["DI1F" + aaDI];
  // até a B3 responder (ou se ela não responder), o número é de fechamento, e a data dele aparece no lugar da variação
  const fech = (i) =>
      !i.data ? "" : i.freq === "mensal" ? qdRef(i.data, "mensal") : (i.data < hojeSP() ? "fech. " : "em ") + ddmm(i.data),
    dAj = (D.pregao || {}).d;
  const ITENS_TK = [
    indTk("ibov", "Ibovespa"),
    IND.ptax ? {...indTk("ptax", "Dólar PTAX"), k: "dolar", val: IND.ptax.valor_txt.replace(/(\d,\d{3})\d$/, "$1")} : null,
    // sem a cotação ao vivo vale o ajuste do próprio contrato; o DI de 2 anos (prazo constante) fica perto de outro vencimento
    IND.di2
      ? {
          k: "di",
          ind: IND.di2,
          nome: "DI jan/" + aaDI,
          val: ajDI ? fBR(ajDI[0], 2) + "%" : "–",
          d: "",
          q: ajDI && dAj ? "ajuste " + ddmm(dAj) : "",
        }
      : null,
    indTk("di5", "DI 5 anos"),
    indTk("di10", "DI 10 anos"),
    IND.real10 ? {...indTk("real10", "Juro real 10 anos"), k: "dap"} : null,
    indTk("selic", "Selic"),
    indTk("cdi", "CDI"),
    indTk("ipca12", "IPCA 12 meses"),
    indTk("be5", "Inflação implícita 5a"),
    indTk("focus_ipca_prox", "Focus IPCA " + (new Date().getFullYear() + 1)),
    indTk("sp500", "S&P 500"),
    indTk("vix", "VIX"),
    indTk("fed_funds", "Fed Funds"),
    indTk("ust10", "Treasury 10a"),
    indTk("dolar_global", "Dólar global"),
    indTk("brent", "Brent"),
    indTk("minerio", "Minério"),
    indTk("ouro", "Ouro"),
    indTk("hy", "High yield EUA"),
  ].filter(Boolean);
  if (!ITENS_TK.length) return;
  const aoVivo = new Set();
  const itemTk = (x) => {
    const n = el("span", {text: x.nome}),
      b = el("b", {text: x.val}),
      d = el("small", {text: x.d}),
      q = el("small", {class: "q", text: x.q});
    const bt = el("button", {type: "button", class: "it", tabindex: "-1", title: "Ver o gráfico"}, n, b, d, q);
    mk(x.k).push({n, b, d, q, bt});
    bt.onclick = () =>
      qdHistorico(
        aoVivo.has(x.k)
          ? {
              ...qdVivo(x.k),
              nome: n.textContent,
              rotulo: "Cotações",
              val: () => b.textContent,
              vr: () => d.textContent,
              sit: () => q.textContent,
              cls: () => (q.textContent === "agora" ? "atraso" : "fech"),
            }
          : qdObj(x.ind, "Cotações"),
        bt,
      );
    return bt;
  };
  const grupos = [
    el("div", {class: "ticker-grupo"}, ITENS_TK.map(itemTk)),
    el("div", {class: "ticker-grupo", "aria-hidden": "true"}, ITENS_TK.map(itemTk)),
  ];
  const trilho = el("div", {class: "ticker-trilho"}, grupos),
    botoes = [...grupos[0].children];
  // teclado: a faixa inteira é uma parada só do Tab; as setas passam de um item ao outro, com a faixa parada
  botoes[0].tabIndex = 0;
  trilho.addEventListener("focusin", (e) => {
    if (!e.target.matches(":focus-visible")) return;
    trilho.classList.add("parado");
    e.target.scrollIntoView({block: "nearest", inline: "center"});
  });
  trilho.addEventListener("focusout", () => {
    trilho.classList.remove("parado");
    trilho.parentElement.scrollLeft = 0;
  });
  trilho.addEventListener("keydown", (e) => {
    const k = botoes.indexOf(e.target),
      p = {ArrowRight: 1, ArrowLeft: -1}[e.key];
    if (k < 0 || !p) return;
    e.preventDefault();
    const b = botoes[(k + p + botoes.length) % botoes.length];
    e.target.tabIndex = -1;
    b.tabIndex = 0;
    b.focus();
  });
  trilho.style.setProperty("--dur", Math.max(40, ITENS_TK.length * 6) + "s");
  const tkSet = (k, v, d, q, nome, dica) =>
    aoVivo.add(k) &&
    (TK[k] || []).forEach((r) => {
      r.b.textContent = v;
      r.d.textContent = d;
      r.q.textContent = q;
      if (nome) r.n.textContent = nome;
      if (dica != null) r.bt.title = (dica ? dica + " " : "") + "Ver o gráfico";
    });
  const tk = el(
    "div",
    {class: "ticker on", role: "group", "aria-label": "Cotações: escolha uma para ver o gráfico; use as setas para percorrer"},
    el("div", {class: "ticker-in"}, trilho),
  );
  const nav = document.querySelector("nav.abas");
  if (!nav) return;
  nav.after(tk);
  const sb = (v) => v.replace(/^\+/, "▲ ").replace(/^[-−]/, "▼ ");
  const pct = (v) => seta(v) + sinalPct(v).replace(/^[+-]/, "");
  ouvirVivo((V) => {
    // "agora" só quando o pregão mostrado é o de hoje; nos contratos fora do dia, o número é o último negócio, não o ajuste
    const hoje = !!V.sessao && V.hoje,
      fechou = !V.sessao ? "último pregão" : hoje ? "agora" : "fech. " + V.dia;
    const negocio = !V.sessao || hoje ? fechou : "últ. negócio " + V.dia,
      dica = `Variação contra o ${V.ajRef}.`;
    if (V.ibov) tkSet("ibov", fBR(V.ibov.v, 0), pct(V.ibov.var), fechou);
    if (V.dolar) {
      const u = V.dolar,
        av = u.fonte === "à vista",
        dia = String(u.hora || "").slice(0, 10);
      tkSet(
        "dolar",
        "R$ " + fBR(u.v, 3),
        pct(u.var),
        !av ? negocio : dia === hojeSP() ? "agora" : "fech. " + ddmm(dia),
        av ? "Dólar à vista" : "Dólar futuro",
        av ? "" : dica,
      );
    }
    const contrato = (k, c, nome) => {
      if (!c) return;
      const x = c.taxa ?? c.ajuste;
      tkSet(
        k,
        fBR(x, 2) + "%",
        c.taxa != null && c.ajuste != null ? sb(sinalBps((c.taxa - c.ajuste) * 100)) : "",
        c.taxa != null ? negocio : V.ajRef,
        nome,
        dica,
      );
    };
    contrato("di", diRef(V.di || []));
    const r = dapRef(V.dap || []);
    contrato("dap", r, r && "Juro real DAP " + rotVenc(r).slice(4));
  });
  ajustarTopo();
}
