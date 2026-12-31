// ============================================================ Mercado agora – ao vivo (pedido de 23/12/2026)
// Tudo é buscado pelo navegador de quem abre a página, e cada aba só carrega quando é aberta. B3 (ações, índice e futuros):
// consulta pública, com até 15 minutos de atraso. Dólar à vista: AwesomeAPI. Bolsas de fora, moedas, commodities, cripto e
// mapas de calor: quadros do TradingView, com o atraso de cada bolsa.
const AV_ABAS = [
  ["brasil", "Bolsa Brasil"],
  ["eua", "Bolsa EUA"],
  ["di", "DI"],
  ["dap", "DAP"],
  ["dolar", "Dólar"],
  ["moedas", "Moedas"],
  ["mundo", "Índices do mundo"],
  ["calor", "Mapa de calor"],
  ["destaques", "Maiores altas e baixas"],
  ["commodities", "Commodities"],
  ["cripto", "Cripto"],
];
const AV_PARAR = []; // desliga relógios e ouvintes da aba que está aberta
const AV_COT = new Map(); // última cotação de cada ação, para as abas Bolsa Brasil e Maiores altas e baixas
const avParar = () => AV_PARAR.splice(0).forEach((f) => f());
function avRelogio(f) {
  f();
  const t = setInterval(() => {
    if (!document.hidden) f();
  }, 60000);
  AV_PARAR.push(() => clearInterval(t));
}
const avJson = (u) =>
  fetch(u, {cache: "no-store"})
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
async function avCotacao(sim) {
  const j = await avJson(B3API + "instrumentQuotation/" + sim),
    s = j && j.Trad && j.Trad[0] && j.Trad[0].scty && j.Trad[0].scty.SctyQtn;
  if (s && s.curPrc != null)
    AV_COT.set(sim, {v: s.curPrc, var: s.prcFlcn ?? null, min: s.minPric ?? null, max: s.maxPric ?? null, hora: j.Msg && j.Msg.dtTm});
  return AV_COT.get(sim) || null;
}
// uma cotação por pedido à B3: no máximo 8 ao mesmo tempo
async function avCotacoes(sims, pintar) {
  const fila = sims.slice();
  await Promise.all(
    Array.from({length: 8}, async () => {
      while (fila.length) {
        const s = fila.shift();
        await avCotacao(s);
        pintar(s);
      }
    }),
  );
}
// negócios do dia, minuto a minuto (o pregão mais recente que a B3 tiver)
async function avDia(sim) {
  const j = await avJson(B3API + "DailyFluctuationHistory/" + sim),
    T = j && j.TradgFlr,
    L = T && T.scty && T.scty.lstQtn;
  if (!L) return null;
  return {
    data: T.date,
    pts: L.filter((q) => q.closPric != null && q.dtTm).map((q) => ({
      m: +q.dtTm.slice(0, 2) * 60 + +q.dtTm.slice(3, 5),
      h: q.dtTm.slice(0, 5),
      v: q.closPric,
    })),
  };
}
const avData = (d) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "");
const avSeta = (v) => (v == null || isNaN(v) ? "–" : sinalPct(v).replace(/^-/, "−")); // a seta de alta e queda entra pelo CSS, para a coluna ordenar como número
const avTom = (v) => (v > 0 ? "av-alta" : v < 0 ? "av-baixa" : "");
// gráfico do dia: hora no eixo, linha tracejada na referência (fechamento ou ajuste anterior)
function avGrafico(g, pts, ref, refNome, fy, dif, aria) {
  g.replaceChildren();
  if (!pts || pts.length < 2) {
    vazio(g, "Ainda não há negócios suficientes para desenhar o dia.");
    return;
  }
  const W = Math.max(260, g.clientWidth || 600),
    H = 260,
    m = {t: 12, r: 12, b: 26};
  const todos = pts.map((p) => p.v).concat(ref != null ? [ref] : []),
    [a, b] = d3.extent(todos),
    f = (b - a) * 0.1 || Math.abs(a) * 0.002 || 1;
  const y = d3.scaleLinear([a - f, b + f], [H - m.b, m.t]).nice(4);
  m.l = 10 + 7 * Math.max(...y.ticks(4).map((v) => fy(v).length));
  const x = d3.scaleLinear(
    d3.extent(pts, (p) => p.m),
    [m.l, W - m.r],
  );
  const svg = d3.select(g).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", aria);
  svg
    .append("g")
    .attr("class", "eixo eixo-y")
    .attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(8).tickFormat(fy))
    .call((e) => e.select(".domain").remove());
  // marcas em horas cheias; logo após a abertura, em quartos de hora ou de 5 em 5 minutos
  const [h0, h1] = x.domain(),
    cabem = Math.max(2, Math.floor((W - m.l) / 80)),
    passo = [5, 15, 30, 60, 120, 180, 240].find((p) => (h1 - h0) / p <= cabem) || 360;
  svg
    .append("g")
    .attr("class", "eixo")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(
      d3
        .axisBottom(x)
        .tickValues(d3.range(Math.ceil(h0 / passo) * passo, h1 + 1, passo))
        .tickSize(0)
        .tickPadding(8)
        .tickFormat((v) => (passo < 60 ? Math.floor(v / 60) + ":" + String(v % 60).padStart(2, "0") : Math.floor(v / 60) + "h")),
    )
    .call((e) => e.select(".domain").remove());
  if (ref != null)
    svg
      .append("line")
      .attr("class", "av-ref")
      .attr("x1", m.l)
      .attr("x2", W - m.r)
      .attr("y1", y(ref))
      .attr("y2", y(ref));
  svg
    .append("path")
    .attr("fill", "none")
    .attr("stroke", COR[0])
    .attr("stroke-width", 1.8)
    .attr("stroke-linejoin", "round")
    .attr(
      "d",
      d3.line(
        (p) => x(p.m),
        (p) => y(p.v),
      )(pts),
    );
  const ult = pts[pts.length - 1];
  svg.append("circle").attr("cx", x(ult.m)).attr("cy", y(ult.v)).attr("r", 3.4).attr("fill", COR[0]);
  const guia = svg
    .append("line")
    .attr("class", "mira")
    .attr("y1", m.t)
    .attr("y2", H - m.b)
    .attr("visibility", "hidden");
  const tip = el("div", {class: "tip"});
  tip.hidden = true;
  g.appendChild(tip);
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
        k = Math.min(
          pts.length - 1,
          d3.bisectCenter(
            pts.map((p) => p.m),
            x.invert(px),
          ),
        ),
        p = pts[k];
      guia.attr("x1", x(p.m)).attr("x2", x(p.m)).attr("visibility", "visible");
      tip.replaceChildren(
        el("div", {class: "th", text: p.h}),
        el("div", {class: "tr"}, el("span", {text: "Valor"}), el("span", {text: fy(p.v)})),
        ref != null ? el("div", {class: "tr"}, el("span", {text: refNome}), el("span", {text: dif(p.v, ref)})) : null,
      );
      tip.hidden = false;
      const w = tip.offsetWidth;
      let left = px + 14;
      if (left + w > W) left = px - w - 14;
      tip.style.left = Math.max(0, left) + "px";
      tip.style.top = Math.max(0, py - 10) + "px";
    })
    .on("pointerleave", () => {
      tip.hidden = true;
      guia.attr("visibility", "hidden");
    });
}
// prazo do gráfico (pedido de 23/12/2026): o escolhido numa aba vale para a próxima que abrir
const AV_PER = [
    ["1D", "1 dia"],
    ["5D", "5 dias"],
    ["1M", "1 mês"],
    ["3M", "3 meses"],
    ["6M", "6 meses"],
    ["1A", "1 ano"],
    ["5A", "5 anos"],
  ],
  AV_PER_NOME = Object.fromEntries(AV_PER);
const avPrazo = (aoMudar) =>
  avEscolha("Prazo do gráfico", AV_PER, ESTADO.vivo.per, (p) => {
    ESTADO.vivo.per = p;
    aoMudar(p);
  });
// histórico até agora: os ajustes guardados e, se o pregão de hoje ainda não está neles, a cotação de agora como último ponto
function avJanela(sd, per, hoje) {
  const s = hoje && hoje.v != null && hoje.d > sd[sd.length - 1].d ? [...sd, hoje] : sd;
  return per === "5D" ? s.slice(-6) : qdJanela(s, per) || s; // 5 dias = 5 pregões contra o ajuste de antes deles; contrato novo mostra tudo o que tem
}
// cartão do gráfico: mostrar(sim, meta) troca o ativo; atualizar() busca de novo. No dia, negócios da B3; nos outros prazos,
// ações e Ibovespa pelo TradingView (meta.tv) e contratos futuros pelos ajustes guardados em mercados/<contrato>.json
function avPainelDia(s) {
  let atual = null,
    pedido = 0,
    per = ESTADO.vivo.per,
    naTela = "";
  const nome = el("h3", {class: "av-nome"}),
    num = el("p", {class: "av-num", "aria-live": "polite"}),
    nota = el("p", {class: "nota"}),
    g = el("div", {class: "grafico"});
  s.append(
    nome,
    avPrazo((p) => {
      per = p;
      limpar();
      atualizar();
    }),
    num,
    g,
    nota,
  );
  const limpar = () => {
    naTela = "";
    num.textContent = "";
    nota.textContent = "";
    vazio(g, "Buscando…");
  };
  const atualizar = async () => {
    if (!atual) return;
    const {sim, meta} = atual,
      n = ++pedido;
    if (per !== "1D" && meta.tv) {
      // o quadro se atualiza sozinho: só refaz quando muda o ativo ou o prazo
      if (naTela === sim + per) return;
      naTela = sim + per;
      avGraficoTV(g, meta.tv, meta.nome, per);
      nota.textContent =
        "Quadro do TradingView, com atraso. A variação é a do prazo escolhido, sem somar dividendos. Se ficar em branco, confira a conexão ou o bloqueador de anúncios.";
      return;
    }
    const [dia, c, h] = await Promise.all([
      avDia(sim),
      meta.cotacao ? meta.cotacao() : avCotacao(sim),
      per === "1D" ? null : grBuscar(sim),
    ]);
    if (n !== pedido || !g.isConnected) return; // a pessoa já escolheu outro ativo ou prazo
    const fy = meta.fy || ((v) => fBR(v, 2)),
      dif = meta.dif || ((v, r) => avSeta((v / r - 1) * 100));
    const numero = (v, ref, quando) => {
      const d = v != null && ref != null ? dif(v, ref) : "";
      num.replaceChildren(
        el("b", {text: v == null ? "–" : fy(v)}),
        d ? el("span", {class: meta.neutro ? "" : avTom(v - ref), text: " " + d + quando}) : "",
      );
    };
    if (per !== "1D") {
      const sd = qdSerieDatada(h);
      if (!sd) {
        num.textContent = "";
        vazio(g, "O histórico deste contrato não está disponível agora.");
        nota.textContent = "";
        return;
      }
      const w = avJanela(sd, per, dia && c ? {d: pData(dia.data), v: c.v} : null),
        ini = w[0].d,
        fim = w[w.length - 1];
      const inteiro = per === "5D" ? w.length === 6 : !!qdJanela(w, per);
      numero(fim.v, w[0].v, inteiro ? " em " + AV_PER_NOME[per] : " desde " + fData(ini));
      if (w.length < 2) vazio(g, "Contrato novo: ainda não há histórico para desenhar.");
      else qdGrafico(g, w, fy, null, `${meta.nome}: ajustes em ${AV_PER_NOME[per]}`);
      nota.textContent = `Ajuste de cada pregão desde ${fData(ini)}${fim.d > sd[sd.length - 1].d ? "; o último ponto é a cotação de agora, com até 15 minutos de atraso" : ""}. ${inteiro ? "" : "O histórico deste contrato não cobre o prazo todo. "}Fonte: B3.`;
      return;
    }
    if (dia && meta.escala)
      dia.pts.forEach((p) => {
        p.v /= meta.escala;
      }); // o dólar futuro vem cotado por US$ 1.000
    const ref = meta.ref ? meta.ref(c) : c && c.var != null ? c.v / (1 + c.var / 100) : null;
    numero(c ? c.v : dia && dia.pts.length ? dia.pts[dia.pts.length - 1].v : null, ref, "");
    if (dia) avGrafico(g, dia.pts, ref, meta.refNome || "Sobre o fechamento anterior", fy, dif, `${meta.nome}: negócios do dia`);
    else vazio(g, "A B3 não respondeu agora. A página tenta de novo em um minuto.");
    nota.textContent = dia
      ? `Pregão de ${avData(dia.data)}. Linha tracejada: ${meta.refLinha || "fechamento anterior"}. B3, com até 15 minutos de atraso.`
      : "";
  };
  vazio(g, "Buscando na B3…");
  return {
    atualizar,
    semResposta: () => {
      if (!atual) vazio(g, "A B3 não respondeu agora. A página tenta de novo em um minuto.");
    },
    mostrar: (sim, meta) => {
      const outro = !atual || atual.sim !== sim;
      atual = {sim, meta};
      nome.textContent = meta.nome;
      if (outro) limpar();
      return atualizar();
    },
  };
}
function avTabela(s, cab, ordena = false) {
  // ordena: cabeçalhos clicáveis, só onde as linhas não são refeitas a cada minuto
  const corpo = el("tbody"),
    t = el(
      "table",
      {class: "av-tab", "data-compacta": "0", ...(ordena ? {} : {"data-ordem": "0"})},
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          cab.map((c) => el("th", {text: c})),
        ),
      ),
      corpo,
    );
  s.appendChild(el("div", {class: "tabela-wrap"}, t));
  return {t, corpo};
}
function avEscolha(rotulo, itens, marcado, aoMudar) {
  const box = el(
    "div",
    {class: "qh-per", role: "group", "aria-label": rotulo},
    itens.map(([v, t]) => {
      const b = el("button", {type: "button", text: t, "data-v": v, "aria-pressed": String(v === marcado)});
      b.onclick = () => {
        box.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        aoMudar(v);
      };
      return b;
    }),
  );
  return box;
}
// ---------------------------------------------------------------- quadros do TradingView
function avQuadro(c, quadro, cfg, altura, titulo) {
  const tema = ESCURO() ? "dark" : "light",
    conf = {...cfg, locale: "br", width: "100%", height: altura, colorTheme: tema};
  const f = el("iframe", {
    class: "av-quadro",
    title: titulo,
    loading: "lazy",
    referrerpolicy: "no-referrer-when-downgrade",
    src: `https://www.tradingview-widget.com/embed-widget/${quadro}/?locale=br#${encodeURIComponent(JSON.stringify(conf))}`,
  });
  f.style.height = altura + "px";
  c.replaceChildren(f);
}
const avNotaTV = (s) =>
  s.appendChild(
    el("p", {
      class: "nota",
      text: "Quadro do TradingView, com o atraso de cada bolsa. Se ficar em branco, confira a conexão ou o bloqueador de anúncios.",
    }),
  );
// gráfico com o mesmo desenho dos gráficos da B3 (avGrafico): linha da marca, sem grade, sem volume, preço em cima e eixo à esquerda.
// A variação que o quadro escreve ao lado do preço é a do prazo escolhido.
const AV_TV = {
  "1D": ["1D", "1d|1"],
  "5D": ["5D", "5d|15"],
  "1M": ["1M", "1m|60"],
  "3M": ["3M", "3m|1D"],
  "6M": ["6M", "6m|1D"],
  "1A": ["12M", "12m|1D"],
  "5A": ["60M", "60m|1W"],
}; // prazo e intervalo entre os pontos
function avGraficoTV(c, sim, nome, per) {
  const cor = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  avQuadro(
    c,
    "symbol-overview",
    {
      symbols: [[nome, sim + "|" + AV_TV[per][0]]],
      chartType: "line",
      lineWidth: 2,
      lineType: 0,
      color: COR[0],
      lineColor: COR[0],
      gridLineColor: "rgba(0,0,0,0)",
      fontColor: cor("--texto-2"),
      widgetFontColor: cor("--texto"),
      backgroundColor: cor("--superficie"),
      fontFamily: "Inter, sans-serif",
      fontSize: "12",
      hideVolume: true,
      hideDateRanges: true,
      hideSymbolLogo: true,
      scalePosition: "left",
      scaleMode: "Normal",
      valuesTracking: "1",
      changeMode: "price-and-percent",
      dateRanges: [AV_TV[per][1]],
    },
    CELULAR() ? 320 : 360,
    `Gráfico de ${nome}, ${AV_PER_NOME[per]}`,
  );
}
// escolher um ativo e o prazo, com a tabela de todos logo abaixo
function avAtivos(c, chave, titulo, sub, grupos, opcoes = {}) {
  const E = ESTADO.vivo,
    todos = grupos.flatMap(([, L]) => L),
    sel = todos.some(([x]) => x === E[chave]) ? E[chave] : todos[0][0];
  const s = secao(titulo, sub);
  c.appendChild(s);
  const g = el("div", {class: "av-grafico"});
  const ver = (sim) => {
    E[chave] = sim;
    avGraficoTV(g, sim, todos.find(([x]) => x === sim)[1], E.per);
  };
  const caixa = el("select", {"aria-label": "Ativo do gráfico"});
  grupos.forEach(([nome, L]) => {
    const og = el("optgroup", {label: nome});
    L.forEach(([sim, t]) => og.appendChild(new Option(t, sim)));
    caixa.appendChild(og);
  });
  caixa.value = sel;
  caixa.onchange = () => ver(caixa.value);
  s.append(
    el(
      "div",
      {class: "controles"},
      el("label", {class: "controle"}, "Gráfico de ", caixa),
      avPrazo(() => ver(caixa.value)),
    ),
    g,
  );
  ver(sel);
  if (!opcoes.semTabela) {
    const t = secao("Todos agora");
    c.appendChild(t);
    const q = el("div");
    t.appendChild(q);
    avQuadro(
      q,
      "market-quotes",
      {
        showSymbolLogo: false,
        symbolsGroups: grupos.map(([nome, L]) => ({name: nome, symbols: L.map(([name, displayName]) => ({name, displayName}))})),
      },
      60 + 36 * (todos.length + grupos.length),
      titulo + ": cotações",
    );
    avNotaTV(t);
  }
}
const avSim = (prefixo, lista) => lista.split(" ").map((x) => [prefixo + ":" + x, x]);
const AV_EUA = [
  ["Tecnologia", [...avSim("NASDAQ", "AAPL MSFT NVDA AMZN GOOGL META TSLA AVGO NFLX AMD INTC ADBE"), ...avSim("NYSE", "ORCL CRM UBER")]],
  ["Finanças", avSim("NYSE", "BRK.B JPM BAC GS MS V MA")],
  ["Saúde", avSim("NYSE", "UNH LLY JNJ PFE MRK")],
  ["Consumo", [...avSim("NASDAQ", "WMT COST PEP"), ...avSim("NYSE", "PG KO HD MCD NKE DIS")]],
  ["Energia e indústria", avSim("NYSE", "XOM CVX CAT BA")],
  [
    "ETFs",
    [
      ["AMEX:SPY", "SPY (S&P 500)"],
      ["NASDAQ:QQQ", "QQQ (Nasdaq 100)"],
      ["AMEX:IWM", "IWM (empresas menores)"],
      ["AMEX:EEM", "EEM (emergentes)"],
      ["NASDAQ:TLT", "TLT (Treasuries longos)"],
      ["AMEX:AGG", "AGG (renda fixa dos EUA)"],
    ],
  ],
];
const AV_MUNDO = [
  [
    "Américas",
    [
      ["BMFBOVESPA:IBOV", "Ibovespa"],
      ["FOREXCOM:SPXUSD", "S&P 500"],
      ["FOREXCOM:NSXUSD", "Nasdaq 100"],
      ["FOREXCOM:DJI", "Dow Jones"],
      ["OANDA:US2000USD", "Russell 2000"],
    ],
  ],
  [
    "Europa",
    [
      ["OANDA:EU50EUR", "Euro Stoxx 50"],
      ["OANDA:DE30EUR", "DAX (Alemanha)"],
      ["OANDA:UK100GBP", "FTSE 100 (Reino Unido)"],
      ["OANDA:FR40EUR", "CAC 40 (França)"],
    ],
  ],
  [
    "Ásia e Oceania",
    [
      ["OANDA:JP225USD", "Nikkei 225 (Japão)"],
      ["OANDA:HK33HKD", "Hang Seng (Hong Kong)"],
      ["OANDA:CN50USD", "China A50"],
      ["OANDA:AU200AUD", "ASX 200 (Austrália)"],
    ],
  ],
  ["Volatilidade", [["CAPITALCOM:VIX", "VIX"]]],
];
const AV_COMM = [
  [
    "Energia",
    [
      ["OANDA:BCOUSD", "Petróleo Brent"],
      ["OANDA:WTICOUSD", "Petróleo WTI"],
      ["OANDA:NATGASUSD", "Gás natural"],
    ],
  ],
  [
    "Metais",
    [
      ["OANDA:XAUUSD", "Ouro"],
      ["OANDA:XAGUSD", "Prata"],
      ["OANDA:XPTUSD", "Platina"],
      ["OANDA:XCUUSD", "Cobre"],
    ],
  ],
  [
    "Agrícolas",
    [
      ["OANDA:SOYBNUSD", "Soja"],
      ["OANDA:CORNUSD", "Milho"],
      ["OANDA:WHEATUSD", "Trigo"],
      ["OANDA:SUGARUSD", "Açúcar"],
      ["CAPITALCOM:COFFEEARABICA", "Café arábica"],
    ],
  ],
];
const AV_CRIPTO = [
  [
    "Em dólar",
    [
      ["BITSTAMP:BTCUSD", "Bitcoin"],
      ["BITSTAMP:ETHUSD", "Ethereum"],
      ["BINANCE:SOLUSDT", "Solana"],
      ["BINANCE:XRPUSDT", "XRP"],
      ["BINANCE:BNBUSDT", "BNB"],
      ["BINANCE:ADAUSDT", "Cardano"],
      ["BINANCE:DOGEUSDT", "Dogecoin"],
    ],
  ],
  [
    "Em real e participação",
    [
      ["BINANCE:BTCBRL", "Bitcoin em reais"],
      ["CRYPTOCAP:BTC.D", "Peso do bitcoin no mercado (%)"],
    ],
  ],
];
const AV_MOEDAS = [
  [
    "Contra o real",
    ["USD Dólar", "EUR Euro", "GBP Libra", "JPY Iene", "CHF Franco suíço", "CNY Iuan", "ARS Peso argentino", "MXN Peso mexicano"].map(
      (x) => ["FX_IDC:" + x.slice(0, 3) + "BRL", x.slice(4)],
    ),
  ],
  [
    "Principais",
    [
      ["FX:EURUSD", "Euro em dólar"],
      ["FX:USDJPY", "Dólar em iene"],
      ["FX:GBPUSD", "Libra em dólar"],
      ["CAPITALCOM:DXY", "Índice do dólar (DXY)"],
    ],
  ],
  [
    "Emergentes, contra o dólar",
    [
      ["FX_IDC:USDMXN", "Peso mexicano"],
      ["FX_IDC:USDZAR", "Rand sul-africano"],
      ["FX_IDC:USDCLP", "Peso chileno"],
      ["FX_IDC:USDCOP", "Peso colombiano"],
      ["FX_IDC:USDTRY", "Lira turca"],
      ["FX_IDC:USDINR", "Rúpia indiana"],
    ],
  ],
];
// ---------------------------------------------------------------- abas com dados da B3
function avBrasil(c) {
  const E = ESTADO.vivo,
    acoes = ((D.vivo || {}).acoes || []).slice(),
    info = new Map(acoes.map((a) => [a[0], a]));
  E.acao = info.has(E.acao) ? E.acao : "IBOV";
  const s = secao(
    "Bolsa brasileira",
    "O Ibovespa e as ações que compõem o índice. Escolha uma na lista ou na tabela para ver o gráfico dela.",
  );
  c.appendChild(s);
  const caixa = el("select", {"aria-label": "Ação do gráfico"}, new Option("Ibovespa", "IBOV"));
  acoes
    .map((a) => a[0])
    .sort()
    .forEach((cod) => caixa.add(new Option(`${cod} – ${info.get(cod)[1]}`, cod)));
  s.appendChild(el("div", {class: "controles"}, el("label", {class: "controle"}, "Gráfico de ", caixa)));
  const painel = avPainelDia(s);
  const ver = (cod) => {
    E.acao = cod;
    caixa.value = cod;
    painel.mostrar(cod, {
      tv: "BMFBOVESPA:" + cod,
      ...(cod === "IBOV" ? {nome: "Ibovespa (pontos)", fy: (v) => fBR(v, 0)} : {nome: `${cod} – ${info.get(cod)[1]} (R$)`}),
    });
  };
  caixa.onchange = () => ver(caixa.value);
  const t = secao(
    "Ações do Ibovespa",
    "Preço, variação no dia e peso de cada ação no índice. Clique no título de uma coluna para ordenar.",
  );
  c.appendChild(t);
  if (!acoes.length) {
    vazio(areaGrafico(t), "A carteira do Ibovespa não foi gerada nesta atualização.");
    ver(E.acao);
    return;
  }
  const busca = el("input", {type: "search", class: "av-busca", placeholder: "Buscar ação ou setor", "aria-label": "Buscar ação ou setor"});
  const mais = el("button", {type: "button", class: "opcao"});
  const situacao = el("p", {class: "nota", role: "status"});
  t.appendChild(el("div", {class: "controles"}, busca, situacao));
  const tab = avTabela(t, ["Ação", "Preço (R$)", "No dia", "Mínima", "Máxima", "Peso no índice", "Setor"], true),
    linhas = new Map();
  tab.t.tHead.rows[0].cells[6].className = "tx";
  acoes.forEach(([cod, nome, setor, part]) => {
    const b = el("button", {type: "button", class: "link-botao", text: cod, title: nome, "aria-label": `Ver o gráfico de ${cod}, ${nome}`});
    b.onclick = () => {
      ver(cod);
      s.scrollIntoView({block: "nearest"});
    };
    const cel = ["…", "…", "…", "…"].map((x) => el("td", {text: x}));
    const tr = el("tr", {}, el("td", {}, b), cel, el("td", {text: fBR(part, 2) + "%"}), el("td", {class: "tx", text: setor}));
    linhas.set(cod, {tr, cel, chave: `${cod} ${nome} ${setor}`.toLowerCase()});
    tab.corpo.appendChild(tr);
  });
  let todas = false;
  const filtrar = () => {
    const q = busca.value.trim().toLowerCase();
    linhas.forEach((l) => {
      l.tr.hidden = !!q && !l.chave.includes(q);
    });
    tab.t.classList.toggle("av-curta", !q && !todas);
    mais.hidden = !!q;
    mais.textContent = todas ? "Ver só 15" : `Ver as ${acoes.length}`;
  };
  busca.oninput = filtrar;
  mais.onclick = () => {
    todas = !todas;
    filtrar();
  };
  t.appendChild(mais);
  filtrar();
  const pintar = (cod) => {
    const l = linhas.get(cod),
      q = AV_COT.get(cod);
    if (!l || !q) return;
    [fBR(q.v), avSeta(q.var), fBR(q.min), fBR(q.max)].forEach((x, i) => {
      l.cel[i].textContent = x;
    });
    l.cel[1].className = avTom(q.var);
  };
  ver(E.acao);
  const codigos = acoes.map((a) => a[0]),
    faltam = () => codigos.filter((cod) => !AV_COT.has(cod));
  codigos.forEach(pintar); // ao voltar para a aba, o que já foi buscado aparece na hora
  avRelogio(() => {
    if (faltam().length) situacao.textContent = "Buscando cotações na B3…";
    avCotacoes(codigos, pintar).then(() => {
      const f = faltam();
      f.forEach((cod) =>
        linhas.get(cod).cel.forEach((x) => {
          x.textContent = "–";
        }),
      );
      situacao.textContent = f.length
        ? `A B3 não respondeu para ${f.length} de ${codigos.length} ações. A página tenta de novo em um minuto.`
        : "";
    });
  });
  const r = setInterval(() => {
    if (!document.hidden) painel.atualizar();
  }, 60000);
  AV_PARAR.push(() => clearInterval(r));
}
function avDestaques(c) {
  const acoes = (D.vivo || {}).acoes || [];
  const s = secao("Maiores altas e baixas do Ibovespa", `Entre as ${acoes.length} ações do índice, no pregão mais recente da B3.`);
  c.appendChild(s);
  const quando = el("p", {class: "nota", text: "Buscando na B3…"}),
    duas = el("div", {class: "av-duas"});
  s.append(duas, quando);
  const lado = (tit) => {
    const box = el("div", {}, el("h3", {text: tit}));
    duas.appendChild(box);
    return avTabela(box, ["Ação", "Preço (R$)", "No dia"]);
  };
  const altas = lado("Maiores altas"),
    baixas = lado("Maiores baixas");
  const pintar = () => {
    const L = acoes
      .map(([cod, nome]) => ({cod, nome, q: AV_COT.get(cod)}))
      .filter((x) => x.q && x.q.var != null)
      .sort((a, b) => b.q.var - a.q.var);
    const linhas = (tab, itens) =>
      tab.corpo.replaceChildren(
        ...itens.map((x) => {
          const b = el("button", {type: "button", class: "link-botao", text: x.cod, title: x.nome});
          b.onclick = () => {
            ESTADO.vivo.acao = x.cod;
            ESTADO.vivo.abrir("brasil");
          };
          return el("tr", {}, el("td", {}, b), el("td", {text: fBR(x.q.v)}), el("td", {class: avTom(x.q.var), text: avSeta(x.q.var)}));
        }),
      );
    linhas(altas, L.filter((x) => x.q.var > 0).slice(0, 10));
    linhas(
      baixas,
      L.filter((x) => x.q.var < 0)
        .reverse()
        .slice(0, 10),
    );
    quando.textContent = L.length
      ? `B3, com até 15 minutos de atraso. ${L.length} de ${acoes.length} ações com cotação.`
      : "A B3 não respondeu agora. A página tenta de novo em um minuto.";
  };
  if (AV_COT.size) pintar();
  avRelogio(() => {
    avCotacoes(
      acoes.map((a) => a[0]),
      () => {},
    ).then(() => {
      if (s.isConnected) pintar();
    });
  });
  const e = secao("Destaques das bolsas dos EUA", "Mais negociadas, maiores altas e maiores baixas.");
  c.appendChild(e);
  const q = el("div");
  e.appendChild(q);
  avQuadro(q, "hotlists", {exchange: "US", dateRange: "1D", showChart: false}, 520, "Destaques dos EUA");
  avNotaTV(e);
}
const avRef = () => (VIVO.d && VIVO.d.ajRef) || "ajuste anterior";
function avNotaAjuste(V) {
  if (!V.sessao) return `Variação sobre o ${V.ajRef}.`;
  const base = `Variação: último negócio de ${V.dia} contra o ${V.ajRef}${V.ajRef === "ajuste anterior" ? "" : ", o pregão anterior"}.`;
  return V.sessao === hojeSP() ? base : `${base} O ajuste de ${V.dia} é outro número, que vira a referência no próximo pregão.`;
}
// DI e DAP: os contratos com as taxas de agora, a curva e o dia do contrato escolhido
function avJuros(c, chave) {
  const E = ESTADO.vivo,
    nome = chave === "di" ? "DI" : "DAP",
    pct = (v) => fBR(v, 2) + "%",
    bps = (v, r) => sinalBps((v - r) * 100).replace(/^-/, "−");
  const s = secao(
    chave === "di" ? "Juros futuros (DI)" : "Juro real (DAP)",
    chave === "di"
      ? "Último negócio de cada contrato de DI, em % ao ano. A variação é em pontos-base (0,01 ponto) sobre o ajuste anterior."
      : "Taxa acima da inflação (IPCA) no último negócio de cada contrato de DAP, em % ao ano. A variação é em pontos-base sobre o ajuste anterior.",
  );
  c.appendChild(s);
  const compara = el("p", {class: "nota"});
  s.appendChild(compara);
  const painel = avPainelDia(s);
  const cur = secao(
    "Curva dos contratos",
    "A linha cheia é o último negócio de cada contrato; a tracejada, o ajuste anterior." + (chave === "dap" ? NOTA_CURTO : ""),
  );
  c.appendChild(cur);
  const g = areaGrafico(cur);
  const tb = secao("Contratos", "Contratos com negócio ou posição em aberto. Contrato sem negócio no dia aparece sem taxa.");
  c.appendChild(tb);
  const tab = avTabela(tb, ["Contrato", "Vencimento", "Taxa agora", "Variação", "Ajuste anterior", "Negócios", "Em aberto"]);
  vazio(g, "Buscando na B3…");
  let L = [];
  const ver = (sim) => {
    E[chave] = sim;
    const x = () => L.find((q) => q.symb === sim);
    painel.mostrar(sim, {
      nome: `${nome} ${x() ? rotVenc(x()).slice(4) : ""} (${sim})`,
      fy: pct,
      dif: bps,
      neutro: true,
      refNome: "Sobre o " + avRef(),
      refLinha: avRef(),
      cotacao: async () => {
        const q = x();
        return q && q.taxa != null ? {v: q.taxa} : null;
      },
      ref: () => x() && x().ajuste,
    });
  };
  const sair = ouvirVivo((V) => {
    if (!s.isConnected) return;
    L = V[chave].filter((q) => q.abertos > 0 || q.neg > 0);
    if (!L.length) {
      vazio(g, "A B3 não respondeu agora. A página tenta de novo em um minuto.");
      painel.semResposta();
      return;
    }
    compara.textContent = avNotaAjuste(V);
    const th = tab.t.tHead.rows[0].cells;
    th[2].textContent = V.sessao && V.hoje ? "Taxa agora" : "Último negócio";
    th[4].textContent = V.ajRef[0].toUpperCase() + V.ajRef.slice(1);
    tab.corpo.replaceChildren(
      ...L.map((q) => {
        const b = el("button", {type: "button", class: "link-botao", text: q.symb, "aria-label": "Ver o gráfico de " + q.symb});
        b.onclick = () => {
          ver(q.symb);
          s.scrollIntoView({block: "nearest"});
        };
        return el(
          "tr",
          {},
          el("td", {}, b),
          el("td", {text: rotVenc(q).slice(4)}),
          el("td", {text: q.taxa == null ? "–" : pct(q.taxa)}),
          el("td", {text: q.taxa == null || q.ajuste == null ? "–" : bps(q.taxa, q.ajuste)}),
          el("td", {text: q.ajuste == null ? "–" : pct(q.ajuste)}),
          el("td", {text: q.neg.toLocaleString("pt-BR")}),
          el("td", {text: q.abertos.toLocaleString("pt-BR")}),
        );
      }),
    );
    avCurva(g, chave === "dap" ? L.filter((q) => +pData(q.venc.slice(0, 10)) >= Date.now() + 1.5 * 315576e5) : L, nome);
    const atual = L.find((q) => q.symb === E[chave]) || (chave === "di" ? diRef(L) : dapRef(L)) || L[0];
    ver(atual.symb);
  });
  AV_PARAR.push(sair);
}
function avCurva(g, L, nome) {
  g.replaceChildren();
  const P = L.map((q) => ({q, t: pData(q.venc.slice(0, 10))})).filter((p) => p.t && (p.q.taxa != null || p.q.ajuste != null));
  if (P.length < 2) {
    vazio(g, "Sem contratos suficientes para desenhar a curva.");
    return;
  }
  const W = Math.max(260, g.clientWidth || 600),
    H = 240,
    m = {t: 12, r: 12, b: 26, l: 52};
  const vals = P.flatMap((p) => [p.q.taxa, p.q.ajuste]).filter((v) => v != null),
    [a, b] = d3.extent(vals),
    f = (b - a) * 0.1 || 0.1;
  const x = d3.scaleUtc(
      d3.extent(P, (p) => p.t),
      [m.l, W - m.r],
    ),
    y = d3.scaleLinear([a - f, b + f], [H - m.b, m.t]).nice(4);
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", `Curva de ${nome}: último negócio e ajuste anterior por vencimento`);
  svg
    .append("g")
    .attr("class", "eixo eixo-y")
    .attr("transform", `translate(${m.l},0)`)
    .call(
      d3
        .axisLeft(y)
        .ticks(4)
        .tickSize(0)
        .tickPadding(8)
        .tickFormat((v) => fBR(v, 1) + "%"),
    )
    .call((e) => e.select(".domain").remove());
  svg
    .append("g")
    .attr("class", "eixo")
    .attr("transform", `translate(0,${H - m.b})`)
    .call(
      d3
        .axisBottom(x)
        .ticks(Math.max(3, Math.floor(W / 110)))
        .tickSize(0)
        .tickPadding(8)
        .tickFormat((d) => d.getUTCFullYear()),
    )
    .call((e) => e.select(".domain").remove());
  const linha = (campo) =>
    d3
      .line()
      .defined((p) => p.q[campo] != null)
      .x((p) => x(p.t))
      .y((p) => y(p.q[campo]));
  svg.append("path").attr("class", "av-ref").attr("fill", "none").attr("d", linha("ajuste")(P));
  const com = P.filter((p) => p.q.taxa != null);
  svg.append("path").attr("fill", "none").attr("stroke", COR[0]).attr("stroke-width", 1.8).attr("d", linha("taxa")(com));
  const pts = svg
    .append("g")
    .selectAll("circle")
    .data(com)
    .join("circle")
    .attr("cx", (p) => x(p.t))
    .attr("cy", (p) => y(p.q.taxa))
    .attr("r", 3)
    .attr("fill", COR[0]);
  pts
    .append("title")
    .text(
      (p) =>
        `${p.q.symb} (${rotVenc(p.q).slice(4)}): ${fBR(p.q.taxa, 2)}% no último negócio${p.q.ajuste == null ? "" : `, ajuste anterior ${fBR(p.q.ajuste, 2)}%`}`,
    );
}
function avDolar(c) {
  const E = ESTADO.vivo,
    rs = (v) => "R$ " + fBR(v, 4);
  const s = secao("Dólar agora", "O dólar à vista e os contratos de dólar futuro da B3, em reais por US$ 1.");
  c.appendChild(s);
  const num = el("p", {class: "av-num", "aria-live": "polite", text: "Buscando…"}),
    nota = el("p", {class: "nota"});
  const g = el("div", {class: "av-grafico"});
  s.append(el("h3", {class: "av-nome", text: "Dólar à vista"}), num, nota, g);
  const verVista = () => avGraficoTV(g, "FX_IDC:USDBRL", "Dólar à vista", E.per);
  g.before(avPrazo(verVista));
  verVista();
  avNotaTV(s);
  const f = secao("Dólar futuro", "Escolha um contrato na tabela para ver o gráfico dele. Os vencimentos longos quase não negociam.");
  c.appendChild(f);
  const compara = el("p", {class: "nota"});
  f.appendChild(compara);
  const painel = avPainelDia(f),
    tab = avTabela(f, ["Contrato", "Vencimento", "Agora (R$/US$)", "No dia", "Negócios", "Em aberto"]);
  let L = [];
  const ver = (sim) => {
    E.dol = sim;
    const x = () => L.find((q) => q.symb === sim),
      por1 = (v) => (v == null ? null : v / 1000);
    painel.mostrar(sim, {
      nome: `Dólar futuro ${x() ? rotVenc(x()).slice(4) : ""} (${sim})`,
      fy: (v) => fBR(v, 4),
      neutro: true,
      refNome: "Sobre o " + avRef(),
      refLinha: avRef(),
      cotacao: async () => {
        const q = x();
        return q && q.taxa != null ? {v: por1(q.taxa)} : null;
      },
      ref: () => x() && por1(x().ajuste),
      escala: 1000,
    });
  };
  const sair = ouvirVivo((V) => {
    if (!f.isConnected) return;
    // à vista: a mesma leitura do topo do site, para não gastar a cota da AwesomeAPI com um segundo pedido
    const u = V.dolar && V.dolar.fonte === "à vista" ? V.dolar : null;
    num.replaceChildren(...(u ? [el("b", {text: rs(u.v)}), el("span", {text: " " + avSeta(u.var)})] : ["–"]));
    nota.textContent = u
      ? `Mínima ${rs(u.min)}, máxima ${rs(u.max)}. AwesomeAPI, ${ddmm(String(u.hora || ""))} às ${String(u.hora || "").slice(11, 16)}.`
      : "A AwesomeAPI, que dá o dólar à vista, não respondeu agora (ela limita o número de consultas), e a faixa do topo mostra o dólar futuro no lugar. O gráfico abaixo continua valendo.";
    L = (V.dol || []).filter((q) => q.abertos > 0 || q.neg > 0);
    if (!L.length) {
      painel.semResposta();
      return;
    }
    compara.textContent = avNotaAjuste(V);
    const th = tab.t.tHead.rows[0].cells;
    th[2].textContent = V.sessao && V.hoje ? "Agora (R$/US$)" : "Último (R$/US$)";
    th[3].textContent = "Sobre o ajuste";
    tab.corpo.replaceChildren(
      ...L.map((q) => {
        const b = el("button", {type: "button", class: "link-botao", text: q.symb, "aria-label": "Ver o gráfico de " + q.symb});
        b.onclick = () => {
          ver(q.symb);
          f.scrollIntoView({block: "nearest"});
        };
        return el(
          "tr",
          {},
          el("td", {}, b),
          el("td", {text: rotVenc(q).slice(4)}),
          el("td", {text: q.taxa == null ? "–" : fBR(q.taxa / 1000, 4)}),
          el("td", {text: q.taxa == null || !q.ajuste ? "–" : avSeta((q.taxa / q.ajuste - 1) * 100)}),
          el("td", {text: q.neg.toLocaleString("pt-BR")}),
          el("td", {text: q.abertos.toLocaleString("pt-BR")}),
        );
      }),
    );
    ver((L.find((q) => q.symb === E.dol) || L.find((q) => q.taxa != null) || L[0]).symb);
  });
  AV_PARAR.push(sair);
}
function avCalor(c) {
  const E = ESTADO.vivo,
    OPC = [
      ["SPX500", "S&P 500"],
      ["NASDAQ100", "Nasdaq 100"],
      ["IBOV", "Ibovespa"],
      ["cripto", "Cripto"],
    ];
  E.calor = E.calor || "SPX500";
  const s = secao(
    "Mapa de calor",
    "Cada quadrado é uma empresa: o tamanho é o valor de mercado e a cor, a variação no dia, sempre escrita junto.",
  );
  c.appendChild(s);
  const g = el("div", {class: "av-grafico"});
  const ver = (k) => {
    E.calor = k;
    const h = CELULAR() ? 480 : 620;
    if (k === "cripto")
      avQuadro(
        g,
        "crypto-coins-heatmap",
        {dataSource: "Crypto", blockSize: "market_cap_calc", blockColor: "24h_close_change|5", hasTopBar: false},
        h,
        "Mapa de calor de cripto",
      );
    else
      avQuadro(
        g,
        "stock-heatmap",
        {dataSource: k, blockSize: "market_cap_basic", blockColor: "change", grouping: "sector", hasTopBar: false},
        h,
        "Mapa de calor de ações",
      );
  };
  s.append(el("div", {class: "controles"}, avEscolha("Mercado do mapa", OPC, E.calor, ver)), g);
  ver(E.calor);
  avNotaTV(s);
}
function visaoAoVivo() {
  const E = ESTADO.vivo || (ESTADO.vivo = {aba: "brasil", per: "1D"});
  const abas = el("div", {class: "subabas av-abas", role: "group", "aria-label": "Mercados ao vivo"}),
    corpo = el("div", {class: "av-corpo"});
  conteudo.append(abas, corpo);
  const FAZ = {
    brasil: avBrasil,
    destaques: avDestaques,
    di: (c) => avJuros(c, "di"),
    dap: (c) => avJuros(c, "dap"),
    dolar: avDolar,
    calor: avCalor,
    eua: (c) => avAtivos(c, "eua", "Bolsas dos EUA", "Ações e ETFs americanos. Escolha um ativo e o prazo do gráfico.", AV_EUA),
    moedas: (c) => {
      const s = secao("Tabela cruzada", "Quanto vale 1 unidade da moeda da linha na moeda da coluna.");
      c.appendChild(s);
      const q = el("div");
      s.appendChild(q);
      avQuadro(
        q,
        "forex-cross-rates",
        {currencies: ["BRL", "USD", "EUR", "GBP", "JPY", "CHF", "CNY", "ARS", "MXN", "CLP"]},
        460,
        "Tabela cruzada de moedas",
      );
      avNotaTV(s);
      avAtivos(c, "moeda", "Moedas", "Escolha um par e o prazo do gráfico.", AV_MOEDAS);
    },
    mundo: (c) =>
      avAtivos(
        c,
        "mundo",
        "Índices do mundo",
        "Fora do Brasil, os índices vêm de contratos (CFDs) que acompanham cada um e negociam quase o dia todo; o nível pode diferir um pouco do índice oficial.",
        AV_MUNDO,
      ),
    commodities: (c) =>
      avAtivos(
        c,
        "comm",
        "Commodities",
        "Preços em dólar, por contratos (CFDs) que acompanham cada produto. Minério de ferro não tem cotação ao vivo gratuita.",
        AV_COMM,
      ),
    cripto: (c) =>
      avAtivos(
        c,
        "cripto",
        "Criptomoedas",
        "Negociam 24 horas por dia, todos os dias; a variação é desde o começo do dia no horário universal.",
        AV_CRIPTO,
      ),
  };
  E.abrir = (k) => {
    avParar();
    E.aba = k;
    corpo.replaceChildren();
    abas.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === k)));
    // secao() põe o bloco no fim da página; cada aba o traz para dentro do próprio corpo
    FAZ[k](corpo);
    enfeitar();
    icones();
    ajustarTopo();
    centrar(abas, abas.querySelector('[aria-pressed="true"]'));
    marcarMais(abas);
  };
  AV_ABAS.forEach(([k, t]) => {
    const b = el("button", {type: "button", text: t, "data-v": k});
    b.onclick = () => {
      if (E.aba !== k) E.abrir(k);
    };
    abas.appendChild(b);
  });
  PARAR_VIVO.push(avParar);
  E.abrir(FAZ[E.aba] ? E.aba : "brasil");
}
// o painel cresce do centro do que foi clicado (quem abriu pode estar fora dele: a origem fica na borda)
function origemPainel(de) {
  const r = de?.getBoundingClientRect?.();
  if (!r || !r.width) {
    PAINEL.style.transformOrigin = "100% 50%";
    return;
  }
  PAINEL.style.transformOrigin = `${Math.round(r.left + r.width / 2 - PAINEL.offsetLeft)}px ${Math.round(r.top + r.height / 2 - PAINEL.offsetTop)}px`;
}
function abrirPainel(rotulo, titulo, origem) {
  document.getElementById("ed-rotulo").textContent = rotulo;
  document.getElementById("ed-tit").textContent = titulo;
  if (!PAINEL.open) {
    PAINEL_ORIGEM = origem || document.activeElement;
    PAINEL.showModal();
    origemPainel(PAINEL_ORIGEM);
  }
  ED_CORPO.scrollTop = 0;
  icones();
}
PAINEL.addEventListener("close", () => {
  if (PAINEL_ORIGEM && PAINEL_ORIGEM.isConnected) PAINEL_ORIGEM.focus({preventScroll: true});
  PAINEL_ORIGEM = null;
});
PAINEL.querySelector(".fechar").onclick = () => PAINEL.close();
PAINEL.addEventListener("click", (e) => {
  if (e.target === PAINEL) PAINEL.close();
}); // clique fora do painel fecha
function seletorNivel(aoMudar) {
  const box = el("div", {class: "niveis", role: "group", "aria-label": "Nível de profundidade"});
  NIVEIS.forEach(([k, t]) => {
    const b = el("button", {type: "button", text: t, "aria-pressed": k === NIVEL ? "true" : "false"});
    b.onclick = () => {
      NIVEL = k;
      try {
        localStorage.setItem("nivel", k);
      } catch (e) {
        /* segue */
      }
      aoMudar();
    };
    box.append(b);
  });
  return box;
}
function abrirFicha(id, origem) {
  const f = FICHAS[id];
  if (!f) return;
  const desenhar = () => {
    const ate = NIVEIS.findIndex(([k]) => k === NIVEL),
      partes = [seletorNivel(desenhar)];
    // cada nível soma ao anterior: o Analista vê também o Essencial, e o Avançado vê tudo
    NIVEIS.slice(0, ate + 1).forEach(([k]) =>
      (PERGUNTAS[k] || []).forEach(([c, t]) => {
        const v = (f[k] || {})[c];
        if (!v || (Array.isArray(v) && !v.length)) return;
        partes.push(el("h3", {text: t}));
        if (Array.isArray(v))
          partes.push(
            el(
              "ul",
              {},
              v.map((r) => el("li", {text: r})),
            ),
          );
        else partes.push(el("p", {class: c === "formula" ? "formula" : "", text: v}));
      }),
    );
    const meta = [
      ["Quem divulga", f.fonte],
      ["Unidade", f.unidade],
      ["Frequência", f.frequencia],
      ["Data-base", f.data_base],
      ["Uso dos dados", f.licenca],
      ["Ficha revista em", f.revisao ? fd(f.revisao) : null],
    ].filter((x) => x[1]);
    partes.push(
      el(
        "dl",
        {class: "ed-meta"},
        meta.flatMap(([a, b]) => [el("dt", {text: a}), el("dd", {text: b})]),
      ),
    );
    const rel = (f.relacionados || []).filter((r) => FICHAS[r]);
    if (rel.length) {
      partes.push(el("h3", {text: "Indicadores relacionados"}));
      partes.push(
        el(
          "div",
          {class: "ed-rel"},
          rel.map((r) => {
            const b = el("button", {type: "button", text: FICHAS[r].nome});
            b.onclick = () => abrirFicha(r);
            return b;
          }),
        ),
      );
    }
    partes.push(el("p", {class: "ed-aviso", text: "Conteúdo informativo e educacional. Não é recomendação de investimento."}));
    ED_CORPO.replaceChildren(...partes);
    const atual = ED_CORPO.querySelector('.niveis [aria-pressed="true"]');
    if (atual && PAINEL.open && document.activeElement?.closest?.(".niveis")) atual.focus();
  };
  desenhar();
  abrirPainel("Entenda este indicador", f.nome, origem);
}
function abrirGlossario(termo, origem) {
  const g = CAT.glossario || {},
    chaves = Object.keys(g).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const q = el("input", {
    type: "search",
    class: "gl-busca",
    placeholder: "Filtrar termos",
    "aria-label": "Filtrar termos do glossário",
    autocomplete: "off",
  });
  const lista = el("dl", {class: "gl-lista"});
  const desenhar = () => {
    const f = q.value.trim().toLowerCase();
    lista.replaceChildren(
      ...chaves
        .filter((k) => !f || k.toLowerCase().includes(f) || g[k].toLowerCase().includes(f))
        .flatMap((k) => {
          const dt = el("dt", {text: k});
          if (termo && k.toLowerCase() === termo.toLowerCase()) dt.classList.add("alvo");
          const aulas = (CAT.academia || {})[k] || []; // aulas da Macro Academy que explicam o termo
          return [
            dt,
            el(
              "dd",
              {},
              g[k],
              ...aulas
                .slice(0, 3)
                .map(([id, tit]) => [
                  " ",
                  el("a", {class: "gl-aula", href: "academia.html?aula=" + encodeURIComponent(id) + "#academia", text: "Aula: " + tit}),
                ]),
            ),
          ];
        }),
    );
  };
  q.oninput = () => {
    termo = null;
    desenhar();
  };
  desenhar();
  ED_CORPO.replaceChildren(
    q,
    lista,
    el("p", {class: "ed-aviso", text: `${chaves.length} termos. Os termos sublinhados nos textos das páginas abrem aqui.`}),
  );
  abrirPainel("Glossário", "Termos usados no site", origem);
  const alvo = lista.querySelector(".alvo");
  if (alvo) alvo.scrollIntoView({block: "center"});
  else q.focus();
}
document.getElementById("btn-glossario").onclick = (e) => abrirGlossario(null, e.currentTarget);
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("abbr.termo");
  if (a) abrirGlossario(a.textContent.trim(), a);
});
document.addEventListener("keydown", (e) => {
  const a = e.target.closest && e.target.closest("abbr.termo");
  if (a && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    abrirGlossario(a.textContent.trim(), a);
  }
});
// Botão "Entenda" em cada gráfico ou tabela: explica aquele gráfico (o que mostra, como ler, por que importa)
// e, quando há ficha do indicador no catálogo, leva até ela. No alto da página, um "Entenda esta página" com a visão geral.
const VISAO_PAGINA = {
  aovivo:
    "Cotações de agora, buscadas pelo seu navegador quando a aba é aberta. Ações, Ibovespa, DI, DAP e dólar futuro vêm da B3, com até 15 minutos de atraso; o dólar à vista, da AwesomeAPI; os quadros de fora, do TradingView, com o atraso de cada bolsa. Um pregão sozinho diz pouco sobre tendência: nos gráficos, troque o prazo (de 1 dia a 5 anos) para ver se o movimento de hoje continua ou contraria o dos últimos dias e meses. Nos contratos de DI, DAP e dólar futuro, os prazos acima de 1 dia usam o ajuste de cada pregão guardado no site.",
  cenario:
    "O Resumo junta, numa leitura só, o que está acontecendo com juros, inflação, atividade, contas públicas e mercados no Brasil, nos EUA, na China e no resto do mundo. Comece pelos números do dia e pelo texto do resumo; depois veja o que o mercado aposta para as próximas decisões de juros, a agenda da semana e os temas de cada região.",
  monitor:
    "O Monitor mostra o último valor de cada indicador acompanhado no site e quanto ele variou no dia, na semana, no mês e no ano. O mapa de calor pinta essas variações: quanto mais forte a cor, mais fora do normal foi o movimento para aquela série.",
  relacoes:
    "As relações cruzam os dados do site para responder três perguntas: se o dólar e a bolsa se mexeram por causa do exterior ou do Brasil, que indicador costuma vir antes de qual, e o que protegeu nos meses em que a bolsa mais caiu. As que falharam no teste também aparecem.",
  posicionamento:
    "O Posicionamento parte do cenário (com probabilidades) e traduz o que ele implica para cada classe de ativo: o que o mercado já precifica, o retorno esperado de cada classe e uma sugestão de inclinação (acima, neutro ou abaixo do neutro). É leitura de cenário, não recomendação individual.",
  di1: "Juros futuros (DI1) da B3: a curva de juros prefixada negociada todo dia, com o histórico de cada vencimento, o movimento intradiário e o que a curva embute para a Selic.",
  ntnb: "Juro real: as taxas das NTN-B (ANBIMA) e dos contratos de DAP (B3), que mostram quanto o mercado cobra acima da inflação em cada prazo.",
  ettj: "Curva de juros ANBIMA (ETTJ): as curvas real, nominal e a inflação implícita em prazos fixos, calculadas pela ANBIMA a partir dos títulos públicos.",
  curva: "Ferramentas de renda fixa: Selic implícita na curva, prêmio de prazo, curva real ajustada e comparações entre títulos.",
  credito: "Curvas de crédito ANBIMA: quanto as debêntures pagam acima do título público, por rating e prazo.",
  creditoprivado: "Crédito privado: spreads, emissões e vencimentos do mercado de dívida corporativa.",
  indices: "Índices ANBIMA (IMA e IDA): o desempenho das carteiras de títulos públicos e de debêntures, com taxa e duração.",
  brasil:
    "Juros e inflação no Brasil: Selic, Copom, Focus, inflação por grupos, juro real, regra de Taylor, condições financeiras e agregados monetários.",
  monetaria: "Política monetária: comunicação do Copom, expectativas do Focus e como os juros chegam à economia.",
  indicadores:
    "Indicadores próprios do site: condições financeiras, fiscal, surpresas econômicas e regimes de mercado, montados com dados públicos.",
  atividade:
    "Atividade e setor externo: PIB, indústria, varejo, serviços, emprego, câmbio, reservas, fluxo cambial e fluxo da indústria de fundos.",
  economia: "Economia real: inflação, atividade e mercado de trabalho em detalhe.",
  fiscal: "Fiscal: resultado primário, dívida pública e sinais de que as contas estão (ou não) no bom caminho.",
  divida: "Dívida pública: composição, leilões do Tesouro e expectativas para a trajetória da dívida.",
  exterior: "Exterior: bolsas, juros e inflação no mundo, bancos centrais, commodities, economia americana e o índice 80/20 em reais.",
  global: "Global Macro: EUA, fiscal americano e comparações entre países.",
  liquidez: "Liquidez global: balanço dos bancos centrais, condições financeiras, fluxos e commodities.",
  graficos:
    "Gráficos de mercado: o histórico diário das principais bolsas do mundo, dos índices da B3, de moedas, commodities e renda fixa global, com comparação e desempenho por prazo.",
  bolsa: "Bolsa: Ibovespa, preço sobre lucro, dividendos, quem compra e vende na B3 e captação dos fundos de ações.",
  indicesglobais:
    "Índices globais: MSCI ACWI, World, FTSE All-World e a renda fixa global, o que cada um tem, no que diferem e o que foi melhor, em reais e em dólares.",
  politica: "Política: o que está em pauta no Congresso, como cada projeto pode afetar a economia e os mercados, e as notícias do dia.",
};
function textoExplica(sec) {
  const d = sec.querySelector(":scope > details.explica");
  if (!d) return {};
  const c = d.cloneNode(true);
  c.querySelector("summary")?.remove();
  const t = c.textContent.replace(/\s+/g, " ").trim(),
    i = t.indexOf("Por que importa:");
  const ler = (i >= 0 ? t.slice(0, i) : t).replace(/^Como ler:\s*/, "").trim(),
    pq = i >= 0 ? t.slice(i + 16).trim() : "";
  const cap = (x) => (x ? x[0].toUpperCase() + x.slice(1) : x);
  return {ler: cap(ler), pq: cap(pq)};
}
function abrirEntendaSecao(sec, f, origem) {
  const tit = tituloSecao(sec) || sec.querySelector(":scope > h2")?.textContent || "",
    partes = [];
  const sub = sec.querySelector(":scope > p.sub"),
    lei = sec.querySelector(":scope > .leitura"),
    ex = textoExplica(sec);
  if (sub) {
    partes.push(el("h3", {text: "O que este gráfico mostra"}));
    partes.push(
      el("p", {
        text: [sub, sec.querySelector(":scope > p.metodo")]
          .filter(Boolean)
          .map((x) => x.textContent.trim())
          .join(" "),
      }),
    );
  }
  if (ex.ler) {
    partes.push(el("h3", {text: "Como ler"}));
    partes.push(el("p", {text: ex.ler}));
  }
  if (ex.pq) {
    partes.push(el("h3", {text: "Por que importa"}));
    partes.push(el("p", {text: ex.pq}));
  }
  if (lei) {
    partes.push(el("h3", {text: "O que ele diz hoje"}));
    partes.push(el("p", {text: lei.textContent.replace(/^Leitura da data:\s*/, "").trim()}));
  }
  if (!partes.length)
    partes.push(
      el("p", {text: "Este bloco ainda não tem uma explicação escrita. Passe o mouse sobre o gráfico para ver os valores de cada ponto."}),
    );
  if (f) {
    const ess = f.essencial || {};
    partes.push(el("h3", {text: "O indicador: " + f.nome}));
    if (ess.o_que_e) partes.push(el("p", {text: ess.o_que_e}));
    const b = el("button", {type: "button", class: "ed-ficha", text: "Ver a ficha completa do indicador (três níveis)"});
    b.onclick = () => abrirFicha(f.id);
    partes.push(b);
  }
  partes.push(el("p", {class: "ed-aviso", text: "Conteúdo informativo e educacional. Não é recomendação de investimento."}));
  ED_CORPO.replaceChildren(...partes);
  abrirPainel("Entenda este gráfico", tit, origem);
}
function abrirEntendaPagina(origem) {
  const secs = [...conteudo.querySelectorAll(":scope section.bloco, :scope .regioes > section.bloco")].filter(
    (x) => x.querySelector(":scope > h2") && x.offsetParent !== null,
  );
  const partes = [
    el("p", {
      text:
        VISAO_PAGINA[base] ||
        "Esta página reúne os gráficos e tabelas abaixo. Cada um tem o seu botão Entenda, que explica o que ele mostra e como ler.",
    }),
  ];
  partes.push(el("h3", {text: `O que aparece nesta página (${secs.length})`}));
  partes.push(
    el(
      "ol",
      {class: "ed-secoes"},
      secs.map((sx) => {
        const t = tituloSecao(sx) || sx.querySelector(":scope > h2").textContent,
          sb = sx.querySelector(":scope > p.sub")?.textContent || "";
        const a = el("a", {href: "#" + (sx.id || ""), text: t});
        a.onclick = (e) => {
          e.preventDefault();
          PAINEL.addEventListener("close", () => irParaSecao(sx), {once: true});
          PAINEL_ORIGEM = null;
          PAINEL.close();
        }; // rola depois que o painel fecha
        return el("li", {}, a, sb ? el("span", {text: " – " + primeiraFrase(sb.trim())[0]}) : null);
      }),
    ),
  );
  partes.push(el("p", {class: "ed-aviso", text: "Conteúdo informativo e educacional. Não é recomendação de investimento."}));
  ED_CORPO.replaceChildren(...partes);
  const nome = (MENU_TOPO.find((c) => c.grupos.some((g) => g.itens.some(([v]) => ARQUIVO[v] === arquivoAtual))) || {t: "Esta página"}).t;
  abrirPainel("Entenda esta página", (VISOES[base] && VISOES[base].titulo) || nome, origem);
}
function botoesEntenda() {
  conteudo.querySelectorAll("section.bloco").forEach((sec) => {
    if (sec.querySelector(":scope > .entenda")) return;
    const h = sec.querySelector(":scope > h2");
    if (!h) return;
    const f = fichaDe(tituloSecao(sec) || h.textContent);
    if (!f && !sec.querySelector("svg:not(.lucide):not([aria-hidden=true]), table, .barras-prob, .vg-mapa, .vg-tab")) return; // só blocos com gráfico ou tabela
    const b = el(
      "button",
      {
        type: "button",
        class: "entenda",
        "aria-haspopup": "dialog",
        "aria-label": "Entenda este gráfico: " + (tituloSecao(sec) || h.textContent),
        title: "Entenda este gráfico",
      },
      el("i", {"data-lucide": "graduation-cap"}),
      el("span", {class: "txt", text: "Entenda"}),
    );
    b.onclick = (e) => {
      e.stopPropagation();
      abrirEntendaSecao(sec, f, b);
    };
    sec.classList.add("com-entenda");
    h.after(b);
  });
  // um botão só por página, ao lado do título; some nas visões sem seções
  let b = document.querySelector(".entenda-pag");
  if (!b) {
    b = el(
      "button",
      {type: "button", class: "entenda-pag", "aria-haspopup": "dialog", title: "O que aparece aqui e como ler"},
      el("i", {"data-lucide": "graduation-cap"}),
      el("span", {text: "Entenda esta página"}),
    );
    b.onclick = () => abrirEntendaPagina(b);
    document.querySelector(".pagina-cab")?.append(b);
  }
  b.hidden = !conteudo.querySelector("section.bloco");
}
// Imagem vetorial (SVG) do gráfico, com título, legenda e fonte
function svgDoGrafico(sec, svg, tit) {
  try {
    const W = +svg.getAttribute("width") || svg.clientWidth,
      H = +svg.getAttribute("height") || svg.clientHeight;
    const cl = svg.cloneNode(true),
      orig = [svg, ...svg.querySelectorAll("*")],
      copia = [cl, ...cl.querySelectorAll("*")];
    orig.forEach((o, i) => {
      const cs = getComputedStyle(o),
        c = copia[i];
      [
        "fill",
        "stroke",
        "stroke-width",
        "stroke-dasharray",
        "opacity",
        "fill-opacity",
        "stroke-opacity",
        "font-size",
        "font-weight",
        "text-anchor",
        "dominant-baseline",
        "visibility",
        "display",
      ].forEach((p) => {
        const v = cs.getPropertyValue(p);
        if (v) c.style.setProperty(p, v);
      });
      c.style.setProperty("font-family", "Inter, Arial, sans-serif");
    });
    const ns = "http://www.w3.org/2000/svg",
      escuro = ESCURO(),
      corT = escuro ? "#E6EEF6" : "#103B60",
      corS = escuro ? "#A9BACB" : "#586D81";
    const itens = [...sec.querySelectorAll(".legenda span")]
      .map((sp) => {
        const i = sp.querySelector("i");
        return {t: sp.textContent.trim(), c: i ? getComputedStyle(i).borderTopColor : corS};
      })
      .filter((x) => x.t);
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = "13px Inter, Arial, sans-serif";
    const linhas = [];
    let lin = [],
      larg = 0;
    itens.forEach((x) => {
      const w = 22 + ctx.measureText(x.t).width + 16;
      if (larg + w > W - 24 && lin.length) {
        linhas.push(lin);
        lin = [];
        larg = 0;
      }
      lin.push({...x, w});
      larg += w;
    });
    if (lin.length) linhas.push(lin);
    const topo = 44 + linhas.length * 20,
      alt = topo + H + 30;
    const raiz = document.createElementNS(ns, "svg"),
      mk = (t, a, txt) => {
        const n = document.createElementNS(ns, t);
        Object.entries(a).forEach(([k, v]) => n.setAttribute(k, v));
        if (txt != null) n.textContent = txt;
        return n;
      };
    raiz.setAttribute("xmlns", ns);
    raiz.setAttribute("width", W);
    raiz.setAttribute("height", alt);
    raiz.setAttribute("viewBox", `0 0 ${W} ${alt}`);
    raiz.setAttribute("font-family", "Inter, Arial, sans-serif");
    raiz.append(
      mk("rect", {width: W, height: alt, fill: escuro ? "#13263A" : "#FFFFFF"}),
      mk("text", {x: 12, y: 26, "font-size": 17, "font-weight": 700, fill: corT}, tit),
    );
    linhas.forEach((l, k) => {
      let x0 = 12;
      const y0 = 50 + k * 20;
      l.forEach((x) => {
        raiz.append(
          mk("line", {x1: x0, y1: y0 - 4, x2: x0 + 16, y2: y0 - 4, stroke: x.c, "stroke-width": 3}),
          mk("text", {x: x0 + 22, y: y0, "font-size": 13, fill: corS}, x.t),
        );
        x0 += x.w;
      });
    });
    cl.setAttribute("x", 0);
    cl.setAttribute("y", topo);
    cl.setAttribute("width", W);
    cl.setAttribute("height", H);
    raiz.append(cl);
    raiz.append(
      mk(
        "text",
        {x: 12, y: topo + H + 20, "font-size": 12, fill: corS},
        "Dados de Mercado" + (dataSel ? " · dados de " + fd(dataSel) : ""),
      ),
    );
    baixar(
      nomeArq(tit) + ".svg",
      new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(raiz)], {
        type: "image/svg+xml;charset=utf-8",
      }),
    );
    aviso("Imagem vetorial baixada");
  } catch (e) {
    aviso("Não deu para gerar a imagem vetorial neste navegador");
  }
}
// Modo apresentação: uma seção por vez na tela; setas ou Page Up/Down navegam; Esc sai.
const BTN_APRES = document.getElementById("btn-apresentar"),
  SAIR_APRES = document.getElementById("sair-apresentacao");
function apresentar(liga) {
  document.documentElement.classList.toggle("apresentacao", liga);
  BTN_APRES.setAttribute("aria-pressed", liga ? "true" : "false");
  SAIR_APRES.hidden = !liga;
  ajustarTopo();
  if (liga) {
    aviso("Apresentação: use as setas para trocar de seção e Esc para sair");
    SAIR_APRES.focus();
  }
}
BTN_APRES.onclick = () => apresentar(!document.documentElement.classList.contains("apresentacao"));
SAIR_APRES.onclick = () => {
  apresentar(false);
  BTN_APRES.focus();
};
document.addEventListener("keydown", (e) => {
  if (
    !document.documentElement.classList.contains("apresentacao") ||
    document.querySelector("dialog[open]") ||
    MENU ||
    /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)
  )
    return;
  if (e.key === "Escape") {
    e.preventDefault();
    apresentar(false);
    BTN_APRES.focus();
    return;
  }
  const prox = ["ArrowRight", "ArrowDown", "PageDown"].includes(e.key),
    ant = ["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key);
  if (!prox && !ant) return;
  const secs = [...conteudo.querySelectorAll("section.bloco")].filter((x) => x.offsetParent);
  if (!secs.length) return;
  e.preventDefault();
  const y = topoFixo() + 4;
  let i = secs.findIndex((x) => x.getBoundingClientRect().top > y + 2);
  if (i < 0) i = secs.length;
  const alvo = prox ? secs[Math.min(i, secs.length - 1)] : secs[Math.max(0, i - 2)];
  const top = Math.round(alvo.getBoundingClientRect().top + scrollY - topoFixo());
  scrollTo({top, behavior: "smooth"});
});
