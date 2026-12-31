// ---------------- gráfico de linhas: o desenho usado em quase todo o site
// linhas(g, cfg) desenha em g. A ordem é sempre a mesma: 1) o que entra; 2) as medidas e os eixos; 3) o desenho; 4) a leitura com o mouse ou o dedo.
// Cada etapa é uma função deste arquivo. As de desenho e de leitura recebem o mesmo pacote, c:
//   g, svg         onde o gráfico está          W, H, m      largura, altura e margens (m.l, m.r, m.t, m.b)
//   cfg            o que a seção pediu          x, y         valor → posição na tela
//   series, xs     séries visíveis e datas      ultimos      etiquetas com o último valor de cada linha
//   marcosAqui     eventos do período           rotMarcos    os nomes que couberam, e onde
//   historico, mensal, temBase                  sim ou não: termina até hoje, é mensal, tem colunas ou áreas
// O que cfg aceita: series [{nome, pts: [{x, y}], cor, tipo, tracejada, pontilhada, pontos, soPontos}], fx e fy (texto dos eixos), fTip (texto
// da dica), tipoX ("linear" ou "time"), zero, banda, empilha, projDe, destaque, marcos, ultimo, nomeFim, yDom, xDom, ticks, nx, H, aria.
function linhas(g, cfg) {
  // 1) o que entra
  const todas = cfg.series.filter((s) => s.pts.length);
  let series = todas.filter((s) => !OCULTAS.has(chaveSerie(g, s.nome)));
  if (!series.length) series = todas;
  if (todas.length > 1)
    ligarLegenda(
      g,
      todas.map((s) => s.nome),
      todas,
    );
  if (!series.length) return vazio(g, cfg.vazio || "Sem dados para esta data.");
  if (cfg.empilha) series = empilharSeries(series, cfg.empilha);

  // 2) as medidas e os eixos
  g.replaceChildren();
  const H = cfg.H || 360,
    m = {t: 10, r: 16 + (cfg._mr || 0), b: 28, l: 56 + (cfg._ml || 0)};
  const W = Math.max(300, g.clientWidth);
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", cfg.aria || "");
  const todos = series.flatMap((s) => s.pts),
    xs = todos.map((p) => p.x);
  const comDatas = cfg.tipoX !== "linear" && xs.some((v) => v instanceof Date);
  const ultimos = etiquetasDoFim(series, cfg, W, H, comDatas);
  if (ultimos.length) m.r = Math.max(m.r, 14 + d3.max(ultimos, (u) => larguraDaEtiqueta(u.t)));
  const x = escalaHorizontal(series, cfg, xs, W, m);
  const temBase = series.some((s) => ["colunas", "area", "pilha"].includes(s.tipo)); // colunas e áreas sempre partem do zero
  const dom = x.domain().map(Number);
  const historico = comDatas && dom[1] <= Date.now() + 40 * 864e5; // eixo de datas que termina até hoje
  const marcosAqui = marcosDoPeriodo(cfg, dom, historico);
  const verMarcos = MARCOS_ON && marcosAqui.length > 0;
  const {rotMarcos, faixas} = verMarcos ? lugarDosMarcos(marcosAqui, x, W) : {rotMarcos: [], faixas: 0};
  if (verMarcos) m.t = 12 + 14 * Math.max(1, faixas);
  const ys = valoresDoEixo(series, cfg, todos, temBase, series.length < todas.length);
  const y = d3.scaleLinear(cfg.yDom || d3.extent(ys.filter((v) => v != null)), [H - m.b, m.t]).nice();
  const {eixoX, mensal} = eixoHorizontal(x, xs, cfg, W, comDatas, dom);
  g._dados = {series, rotX: cfg.rotX || (cfg.tipoX === "linear" ? "Eixo" : "Data"), marcos: marcosAqui.length > 0}; // para baixar a planilha

  // 3) o desenho, de trás para a frente
  const c = {g, svg, cfg, series, xs, W, H, m, x, y, ultimos, marcosAqui, rotMarcos, verMarcos, historico, mensal, temBase};
  desenharEixos(c, eixoX);
  if (cfg.banda && cfg.banda.length) desenharBanda(c);
  if (verMarcos) desenharMarcos(c);
  desenharColunas(c);
  desenharAreas(c);
  desenharTracos(c);
  if (cfg.destaque != null) desenharDestaque(c);
  if (ultimos.length) desenharEtiquetas(c);

  // 4) a leitura
  ligarLeitura(c);

  // rótulos que saíram do desenho (números longos no eixo, último mês na borda): redesenha uma vez com a margem que falta (revisão de 17/12/2026)
  if (!cfg._ajuste) {
    const f = foraDoSvg(svg.node());
    if (f.esq > 1 || f.dir > 1) linhas(g, {...cfg, _ajuste: true, _ml: (cfg._ml || 0) + f.esq, _mr: (cfg._mr || 0) + f.dir});
  }
}

// ---------------- medidas
// altura de um ponto: nas séries empilhadas, o topo da fatia
const topoDoPonto = (p) => p.b ?? p.y;
const larguraDaEtiqueta = (t) => t.length * 6.6 + (t.includes("%") ? 4 : 0); // o % é mais largo que um algarismo
// empilhadas ("area" ou "colunas"): cada ponto guarda onde começa (a) e termina (b); negativos empilham para baixo. Série com "fora" (o total) segue em linha
function empilharSeries(series, empilha) {
  const pos = new Map(),
    neg = new Map();
  return series.map((s) =>
    s.fora
      ? s
      : {
          ...s,
          tipo: empilha === "area" ? "pilha" : "colunas",
          pts: s.pts
            .filter((p) => p.y != null)
            .map((p) => {
              const M = p.y < 0 ? neg : pos,
                a = M.get(+p.x) || 0;
              M.set(+p.x, a + p.y);
              return {...p, a, b: a + p.y};
            }),
        },
  );
}
// último valor de cada linha numa etiqueta no eixo direito (só em séries no tempo e enquanto couberem na altura)
function etiquetasDoFim(series, cfg, W, H, comDatas) {
  const ultimos =
    !comDatas || cfg.ultimo === false || (W < 420 && series.length > 3 && !cfg.nomeFim)
      ? []
      : series
          .filter((s) => s.tipo !== "colunas" && !s.soPontos)
          .map((s) => {
            const vs = s.pts.filter((p) => p.y != null);
            if (!vs.length) return null;
            const p = vs.reduce((a, b) => (+b.x > +a.x ? b : a));
            return {s, p, t: sinalVar((cfg.fTip || cfg.fy)(p.y, p))};
          })
          .filter(Boolean);
  // o mesmo formato em todas as etiquetas do gráfico: o da dica se couber em todas; senão, o do eixo
  if (ultimos.some((u) => !u.t || u.t.length > 13))
    ultimos.forEach((u) => {
      u.t = sinalVar(cfg.fy(u.p.y));
    });
  if (W < 420)
    ultimos.forEach((u) => {
      u.t = sinalVar(cfg.fy(u.p.y));
    }); // no celular, o formato curto do eixo
  if (cfg.nomeFim)
    ultimos.forEach((u) => {
      u.t = cfg.nomeFim(u.s) + (W < 420 ? "" : " " + sinalVar(cfg.fy(u.p.y)));
    }); // muitas linhas cinza: o nome vai na etiqueta
  if (ultimos.length > (cfg.nomeFim ? Math.floor((H - 50) / 18) : Math.min(9, Math.floor((H - 60) / 26)))) ultimos.length = 0;
  return ultimos;
}
// data (ou prazo) → posição, com folga nas pontas: sem ela, a primeira barra cobria os números do eixo e o ponto solto ficava cortado no canto
function escalaHorizontal(series, cfg, xs, W, m) {
  const x = (cfg.tipoX === "linear" ? d3.scaleLinear() : cfg.tipoX === "time" ? d3.scaleTime() : d3.scaleUtc())
    .domain(cfg.xDom || d3.extent(xs))
    .range([m.l, W - m.r]);
  const nCol = new Set(series.filter((s) => s.tipo === "colunas").flatMap((s) => s.pts.map((p) => +p.x))).size;
  if (nCol || series.some((s) => s.soPontos)) {
    const f = nCol ? Math.min(14, (W - m.l - m.r) / nCol / 2) : 7;
    x.range([m.l + f, W - m.r - f]);
  }
  return x;
}
// valores que o eixo vertical precisa mostrar: os pontos, a banda e, quando ajuda, o zero
function valoresDoEixo(series, cfg, todos, temBase, escondeu) {
  const ys = todos.map(topoDoPonto);
  if (series.some((s) => s.soPontos)) {
    const [a, b] = d3.extent(ys.filter((v) => v != null)),
      f = (b - a) * 0.04;
    ys.push(a - f, b + f);
  }
  if (cfg.banda) cfg.banda.forEach((b) => ys.push(b.lo, b.hi));
  // zero no eixo só quando ajuda a leitura: a série cruza o zero ou fica perto dele.
  // Séries longe do zero (DI de 13% a 15%, dívida de 70% a 80% do PIB) usam a faixa dos dados, para a linha não ficar achatada.
  // Com alguma linha escondida pela legenda, o eixo se ajusta às que ficaram, mesmo com zero: "sempre" (pedido de 23/12/2026).
  if (cfg.zero) {
    const [lo, hi] = d3.extent(ys.filter((v) => v != null));
    if (lo != null && zeroNoEixo(lo, hi, cfg.zero, escondeu)) ys.push(0);
  }
  if (temBase) ys.push(0);
  return ys;
}
// eventos dentro do período: só em séries históricas com mais de 60 dias
const marcosDoPeriodo = (cfg, dom, historico) =>
  historico && cfg.marcos !== false && dom[1] - dom[0] > 60 * 864e5
    ? marcosDe(cfg.regiaoMarcos || (VISOES_MUNDO.has(base) ? "mundo" : "br")).filter(([dt]) => +dt >= dom[0] && +dt <= dom[1])
    : [];
// nomes dos marcos em até 3 faixas (pedido de 18/12/2026): um nome que encostaria no anterior desce para a faixa de baixo, em vez de sumir
function lugarDosMarcos(marcosAqui, x, W) {
  const rotMarcos = [];
  // cada faixa guarda os trechos já ocupados; o rótulo tenta à direita da linha e, se não couber, à esquerda
  const faixas = [];
  const livre = (f, a, b) => (faixas[f] || []).every(([c, d]) => b + 10 <= c || a >= d + 10);
  marcosAqui.forEach(([dt, nome]) => {
    const px = x(dt),
      w = nome.length * 6.4;
    const lados = [false, true].map((dir) => ({dir, a: dir ? px - 4 - w : px + 4})).filter((o) => o.a >= 0 && o.a + w <= W - 2);
    for (let f = 0; f < 3; f++) {
      const o = lados.find((l) => livre(f, l.a, l.a + w));
      if (o) {
        (faixas[f] ||= []).push([o.a, o.a + w]);
        rotMarcos.push({px, nome, dir: o.dir, f});
        return;
      }
    }
  });
  return {rotMarcos, faixas: faixas.length};
}
// eixo horizontal: quantas marcas, em que datas e com que texto
function eixoHorizontal(x, xs, cfg, W, comDatas, dom) {
  const nx = cfg.nx ? cfg.nx(W) : W < 600 ? 5 : 10;
  // dado mensal (datado no dia 1º): o eixo mostra "nov/26", nunca "01/11/26"
  const mensal = comDatas && xs.length > 1 && xs.every((t) => t.getUTCDate() === 1),
    fxD = mensal && /^\d\d\/\d\d/.test(cfg.fx(xs[0])) ? fMesAnoT : cfg.fx;
  const eixoX = d3.axisBottom(x).tickFormat(fxD).tickSizeOuter(0);
  // marcas do eixo X só dentro do período desenhado (antes podiam sair à esquerda do gráfico)
  let marcasX = x.ticks(nx);
  // dado diário com marcas só no dia 1º: "jan/26" no lugar de "01/01/26"
  if (comDatas && !mensal && marcasX.length > 1 && marcasX.every((t) => t.getUTCDate() === 1) && /^\d\d\/\d\d\/\d\d$/.test(cfg.fx(xs[0])))
    eixoX.tickFormat(fMesAnoT);
  // série anual, datada em 31/12: a marca do ano fica embaixo do ponto (antes, o pico de 2020 aparecia sob "2021")
  const anuais =
    comDatas && xs.every((t) => t.getUTCMonth() === 11 && t.getUTCDate() === 31) ? [...new Set(xs.map(Number))].sort(d3.ascending) : [];
  if (anuais.length > 1)
    eixoX.tickValues((marcasX = anuais.filter((_, i) => i % Math.ceil(anuais.length / nx) === 0).map((t) => new Date(t))));
  else if (cfg.ticks) {
    const [x0, x1] = x.domain().map(Number);
    eixoX.tickValues((marcasX = cfg.ticks.filter((t) => +t >= x0 && +t <= x1)));
  } else eixoX.ticks(nx);
  // série mais curta que o período escolhido: o ano se repetia em cada marca ("2026" 13 vezes)
  if (comDatas && cfg.tipoX !== "time" && cfg.fx && new Set(marcasX.map((t) => fxD(t))).size < marcasX.length) {
    const meses = [...new Set(xs.map(Number))].sort(d3.ascending).map((t) => new Date(t));
    if (meses.length > 1 && meses.every((t) => t.getUTCDate() === 1)) {
      // dado mensal, datado no dia 1º: marca em cima de cada mês, como "abr/26"
      const passo = Math.ceil(meses.length / nx);
      eixoX.tickFormat(fMesAnoT).tickValues(meses.filter((_, i) => (meses.length - 1 - i) % passo === 0));
    } else eixoX.tickFormat(dom[1] - dom[0] < 200 * 864e5 ? fDataC : fMesAnoT);
  }
  return {eixoX, mensal};
}

// ---------------- desenho
function desenharEixos({svg, cfg, W, H, m, y, temBase}, eixoX) {
  semSobrepor(
    svg
      .append("g")
      .attr("transform", `translate(0,${H - m.b})`)
      .call(eixoX),
  );
  const eixoY = d3
    .axisLeft(y)
    .ticks(6)
    .tickFormat(fEixo(y.ticks(6), cfg.fy))
    .tickSize(0)
    .tickPadding(8);
  svg
    .append("g")
    .attr("class", "grade")
    .attr("aria-hidden", "true")
    .selectAll("line")
    .data(y.ticks(6))
    .join("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", (v) => y(v))
    .attr("y2", (v) => y(v));
  svg
    .append("g")
    .attr("class", "eixo-y")
    .attr("transform", `translate(${m.l},0)`)
    .call(eixoY)
    .call((a) => a.select(".domain").remove());
  if ((cfg.zero || temBase) && y.domain()[0] < 0)
    svg
      .append("line")
      .attr("x1", m.l)
      .attr("x2", W - m.r)
      .attr("y1", y(0))
      .attr("y2", y(0))
      .attr("stroke", "#8FA1B2");
}
// faixa sombreada entre dois valores (mínimo e máximo, meta com tolerância)
function desenharBanda({svg, cfg, x, y}) {
  const b = cfg.banda.slice().sort((a, c) => a.x - c.x);
  svg
    .append("path")
    .attr("fill", "#DDEDFF")
    .attr(
      "d",
      d3
        .area(
          (p) => x(p.x),
          (p) => y(p.lo),
          (p) => y(p.hi),
        )
        .defined((p) => p.lo != null && p.hi != null)(b),
    );
}
function desenharMarcos({svg, rotMarcos, H, m}) {
  const gm = svg.append("g").attr("aria-hidden", "true").attr("class", "marcos");
  rotMarcos.forEach(({px}) => {
    // linha só com nome; evento cujo nome não coube aparece no quadro ao passar o mouse
    gm.append("line")
      .attr("x1", px)
      .attr("x2", px)
      .attr("y1", m.t - 6)
      .attr("y2", H - m.b)
      .style("stroke", "var(--cinza-300, #AEBDCB)")
      .attr("stroke-dasharray", "2 4");
  });
  rotMarcos.forEach(({px, nome, dir, f}) =>
    gm
      .append("text")
      .attr("x", dir ? px - 4 : px + 4)
      .attr("y", 14 + 14 * f)
      .attr("text-anchor", dir ? "end" : "start")
      .attr("font-size", 12)
      .style("fill", "var(--texto-2)")
      .text(nome),
  );
}
// colunas, lado a lado quando há mais de uma série
function desenharColunas({svg, cfg, series, x, y}) {
  const cols = series.filter((s) => s.tipo === "colunas");
  if (cols.length) {
    const xsC = Array.from(new Set(cols.flatMap((s) => s.pts.map((p) => +p.x)))).sort((a, b) => a - b);
    const passoPx = xsC.length > 1 ? d3.min(d3.pairs(xsC, (a, b) => x(new Date(b)) - x(new Date(a))).filter((v) => v > 0)) || 8 : 24;
    const bw = Math.max(1, Math.min(22, (passoPx * 0.78) / (cfg.empilha ? 1 : cols.length))),
      gap = bw < 3 ? 0 : 0.5;
    cols.forEach((s, i) =>
      svg
        .append("g")
        .attr("fill", s.cor)
        .attr("fill-opacity", s.opacidade || 0.85)
        .selectAll("rect")
        .data(s.pts.filter((p) => p.y != null))
        .join("rect")
        .attr("x", (p) => x(p.x) - (bw * (cfg.empilha ? 1 : cols.length)) / 2 + (cfg.empilha ? 0 : i * bw) + gap / 2)
        .attr("width", Math.max(0.8, bw - gap))
        .attr("y", (p) => Math.min(y(topoDoPonto(p)), y(p.a || 0)))
        .attr("height", (p) => Math.max(0.5, Math.abs(y(topoDoPonto(p)) - y(p.a || 0)))),
    );
  }
}
function desenharAreas({svg, series, x, y}) {
  series
    .filter((s) => s.tipo === "pilha")
    .forEach((s) =>
      svg
        .append("path")
        .attr("fill", s.cor)
        .attr("fill-opacity", 0.9)
        .style("stroke", "var(--superficie)")
        .attr("stroke-width", 1)
        .attr(
          "d",
          d3.area(
            (p) => x(p.x),
            (p) => y(p.a),
            (p) => y(p.b),
          )(s.pts.slice().sort((a, b) => a.x - b.x)),
        ),
    );
  series
    .filter((s) => s.tipo === "area")
    .forEach((s) => {
      const pts = s.pts.slice().sort((a, b) => a.x - b.x);
      svg
        .append("path")
        .attr("fill", s.cor)
        .attr("fill-opacity", s.opacidade || 0.18)
        .attr(
          "d",
          d3
            .area(
              (p) => x(p.x),
              y(0),
              (p) => y(p.y),
            )
            .defined((p) => p.y != null)(pts),
        );
    });
}
// as linhas e os pontos; a projeção (depois de cfg.projDe) sai pontilhada
function desenharTracos({svg, cfg, series, x, y}) {
  const linha = d3
    .line(
      (p) => x(p.x),
      (p) => y(p.y),
    )
    .defined((p) => p.y != null);
  series.forEach((s) => {
    if (s.tipo === "colunas" || s.tipo === "pilha") return;
    const pts = s.pts.slice().sort((a, b) => a.x - b.x);
    const traco = (ps, tr) =>
      svg
        .append("path")
        .attr("fill", "none")
        .attr("stroke", s.cor)
        .attr("stroke-width", s.largura || 2)
        .attr("stroke-dasharray", tr)
        .attr("d", linha(ps));
    const tr = s.pontilhada ? "1.5 3" : s.tracejada ? "5 3" : null;
    if (!s.soPontos && cfg.projDe) {
      traco(
        pts.filter((p) => p.x <= cfg.projDe),
        tr,
      );
      traco(
        pts.filter((p) => p.x >= cfg.projDe),
        "1.5 3",
      );
    } // projeção pontilhada
    else if (!s.soPontos) traco(pts, tr);
    if (s.pontos || s.soPontos)
      svg
        .append("g")
        .selectAll("circle")
        .data(pts.filter((p) => p.y != null))
        .join("circle")
        .attr("cx", (p) => x(p.x))
        .attr("cy", (p) => y(p.y))
        .attr("r", s.soPontos ? 4 : 2.5)
        .attr("fill", s.soPontos ? "#fff" : s.cor)
        .attr("stroke", s.cor)
        .attr("stroke-width", s.soPontos ? 2 : 0);
  });
}
// linha vertical num ponto que a seção pediu
function desenharDestaque({svg, cfg, x, H, m}) {
  if (cfg.destaque != null) {
    svg
      .append("line")
      .attr("x1", x(cfg.destaque))
      .attr("x2", x(cfg.destaque))
      .attr("y1", m.t)
      .attr("y2", H - m.b)
      .attr("stroke", "#AEBDCB")
      .attr("stroke-dasharray", "2 3");
  }
}
// etiquetas com o último valor; empurra as que se sobreporiam, mantendo a ordem vertical
function desenharEtiquetas({svg, ultimos, x, y, W, H, m}) {
  const alt = 17;
  afastarEtiquetas(ultimos, y, alt, m.t + alt / 2, H - m.b - alt / 2);
  const gu = svg.append("g").attr("class", "ultimos");
  ultimos.forEach((u) => {
    gu.append("line")
      .attr("class", "ult-guia")
      .attr("x1", x(u.p.x))
      .attr("x2", W - m.r)
      .attr("y1", u.y0)
      .attr("y2", u.y0)
      .attr("stroke", u.s.cor);
    const gx = gu
      .append("g")
      .attr("class", "ult")
      .attr("transform", `translate(${W - m.r + 3},${u.yy})`);
    gx.append("rect")
      .attr("x", 0)
      .attr("y", -alt / 2)
      .attr("width", larguraDaEtiqueta(u.t) + 9)
      .attr("height", alt)
      .attr("rx", 3)
      .attr("fill", u.s.cor);
    gx.append("text")
      .attr("x", 4.5)
      .attr("y", 0)
      .attr("dy", "0.34em")
      .attr("fill", textoSobre((ESCURO() && TROCA_ESCURO[u.s.cor]) || u.s.cor))
      .text(u.t);
  });
}
function afastarEtiquetas(ultimos, y, alt, lo, hi) {
  ultimos.forEach((u) => {
    u.y0 = y(u.p.b == null ? u.p.y : (u.p.a + u.p.b) / 2);
    u.yy = Math.max(lo, Math.min(hi, u.y0));
  });
  ultimos.sort((a, b) => a.y0 - b.y0);
  for (let i = 1; i < ultimos.length; i++) ultimos[i].yy = Math.max(ultimos[i].yy, ultimos[i - 1].yy + alt + 1);
  const exc = ultimos.length ? ultimos[ultimos.length - 1].yy - hi : 0;
  if (exc > 0) {
    ultimos.forEach((u) => {
      u.yy -= exc;
    });
    for (let i = ultimos.length - 2; i >= 0; i--) ultimos[i].yy = Math.min(ultimos[i].yy, ultimos[i + 1].yy - alt - 1);
  }
}

// ---------------- leitura com o mouse ou o dedo
function ligarLeitura(c) {
  const {g, svg, cfg, series, xs, W, H, m, x, y, mensal} = c;
  const xsU = Array.from(new Set(xs.map((v) => +v))).sort((a, b) => a - b);
  const guia = svg
    .append("line")
    .attr("class", "mira")
    .attr("y1", m.t)
    .attr("y2", H - m.b)
    .attr("visibility", "hidden");
  const guiaH = svg
    .append("line")
    .attr("class", "mira")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("visibility", "hidden");
  const rotX = svg.append("g").attr("class", "mira-rot").attr("visibility", "hidden"),
    rotY = svg.append("g").attr("class", "mira-rot").attr("visibility", "hidden");
  const caixaX = rotX.append("rect").attr("height", 18).attr("rx", 3),
    textoX = rotX.append("text").attr("y", 9).attr("dy", "0.34em").attr("text-anchor", "middle");
  const caixaY = rotY.append("rect").attr("height", 18).attr("rx", 3).attr("y", -9),
    textoY = rotY.append("text").attr("dy", "0.34em").attr("text-anchor", "end");
  const dom0 = x.domain().map(Number),
    curto = dom0[1] - dom0[0] < 3 * 864e5;
  const fMiraX =
    cfg.tipoX === "linear"
      ? (v) => String((cfg.fx || String)(v))
      : (v) => (curto ? d3.timeFormat("%H:%M")(new Date(v)) : mensal ? fMesAnoT(new Date(v)) : fData(new Date(v)));
  const fMiraY = (v) => String(cfg.fy(v));
  const marcas = svg.append("g");
  const tip = el("div", {class: "tip"});
  tip.hidden = true;
  g.appendChild(tip);
  const esconder = () => {
    tip.hidden = true;
    [guia, guiaH, rotX, rotY].forEach((n) => n.attr("visibility", "hidden"));
    marcas.selectAll("circle").remove();
  };
  g._esconder = esconder;
  // no celular, arrastar o dedo de lado lê o gráfico; arrastar para cima ou para baixo continua rolando a página
  const quadro = {passoX: d3.median(d3.pairs(xsU, (a2, b2) => b2 - a2)) || 0, fMiraX, iniDe: inicioDasSeries(series)};
  const mover = (ev) => {
    const [px, py] = d3.pointer(ev, g);
    const alvo = +x.invert(px);
    const xv = d3.least(xsU, (v) => Math.abs(v - alvo));
    if (xv === undefined) return;
    guia.attr("x1", x(xv)).attr("x2", x(xv)).attr("visibility", "visible");
    // rótulo da data no eixo de baixo e do valor sob o ponteiro no eixo da esquerda
    const tx = fMiraX(xv),
      wx = tx.length * 6.6 + 12,
      cx = Math.max(m.l + wx / 2, Math.min(W - m.r - wx / 2, x(xv)));
    textoX.text(tx).attr("x", cx);
    caixaX.attr("x", cx - wx / 2).attr("width", wx);
    rotX.attr("transform", `translate(0,${H - m.b + 3})`).attr("visibility", "visible");
    if (py >= m.t && py <= H - m.b && ev.pointerType === "mouse") {
      const ty = fMiraY(y.invert(py)),
        wy = ty.length * 6.6 + 10;
      guiaH.attr("y1", py).attr("y2", py).attr("visibility", "visible");
      textoY.text(ty).attr("x", m.l - 5);
      caixaY.attr("x", m.l - 2 - wy).attr("width", wy);
      rotY.attr("transform", `translate(0,${py})`).attr("visibility", "visible");
    } else {
      guiaH.attr("visibility", "hidden");
      rotY.attr("visibility", "hidden");
    }
    const aqui = pontosPerto(series, xv);
    marcarPontos(marcas, aqui, x, y);
    preencherQuadro(tip, c, xv, aqui, quadro);
    tip.hidden = false;
    posicionarQuadro(tip, ev, px, py, W);
  };
  svg
    .append("rect")
    .attr("x", m.l)
    .attr("y", m.t)
    .attr("width", W - m.l - m.r)
    .attr("height", H - m.t - m.b)
    .attr("fill", "transparent")
    .style("touch-action", "pan-y")
    .on("pointermove", mover)
    .on("pointerdown", (ev) => {
      if (ev.pointerType !== "mouse") mover(ev);
    })
    .on("pointerleave", (ev) => {
      if (ev.pointerType !== "touch") esconder();
    });
}
// primeiro valor de cada série no período, para a variação entre parênteses
const inicioDasSeries = (series) => new Map(series.map((s) => [s, s.pts.filter((p) => p.y != null).sort((a, b) => a.x - b.x)[0]]));
// ponto de cada série mais próximo da data do mouse; séries de frequência diferente (mensal x semanal)
// entram se o ponto estiver a menos de ~meio intervalo da própria série
function pontosPerto(series, xv) {
  return series
    .map((s) => {
      const exato = s.pts.find((p) => +p.x === xv && p.y != null);
      if (exato) return {s, p: exato};
      const vs = s.pts.filter((p) => p.y != null);
      if (vs.length < 2 || (s.soPontos && vs.length < 2)) return {s, p: null};
      const p = d3.least(vs, (q) => Math.abs(+q.x - xv));
      const passo = s._passo || (s._passo = d3.median(d3.pairs(vs, (a2, b2) => +b2.x - +a2.x)) || 0);
      return {s, p: p && Math.abs(+p.x - xv) <= passo * 0.6 ? p : null};
    })
    .filter((o) => o.p && o.p.y != null);
}
function marcarPontos(marcas, aqui, x, y) {
  // linha tracejada ou pontilhada: marcador vazado, para distinguir do ponto da linha cheia da mesma cor
  const vaz = (o) => o.s.tracejada || o.s.pontilhada;
  marcas
    .selectAll("circle")
    .data(aqui)
    .join("circle")
    .attr("r", (o) => (vaz(o) ? 4 : 3.5))
    .attr("cx", (o) => x(o.p.x))
    .attr("cy", (o) => y(topoDoPonto(o.p)))
    .attr("fill", (o) => (vaz(o) ? "var(--superficie)" : o.s.cor))
    .attr("stroke", (o) => (vaz(o) ? o.s.cor : null))
    .attr("stroke-width", (o) => (vaz(o) ? 2 : null));
}
// o quadro da dica: data, valor de cada série com a variação desde o começo do período, extras da seção e evento próximo
function preencherQuadro(tip, {cfg, x, marcosAqui, verMarcos, historico}, xv, aqui, {passoX, fMiraX, iniDe}) {
  const variacao = historico && cfg.variacao !== false,
    fD = cfg.fDelta || cfg.fy;
  tip.replaceChildren(el("div", {class: "th", text: cfg.tituloTip ? cfg.tituloTip(xv, aqui) : fMiraX(xv)}));
  let comVar = null;
  // no quadro, do maior para o menor valor, reordenado a cada ponto (pedido de 23/12/2026)
  [...aqui]
    .sort((a2, b2) => b2.p.y - a2.p.y)
    .forEach((o) => {
      // amostra do traço (cheio, tracejado ou pontilhado) antes do nome, como na legenda: com a mesma cor, só o traço separa as linhas (pedido de 17/12/2026)
      const sw = el("i", {
        class: "amostra" + (o.s.pontilhada ? " pontilhada" : o.s.tracejada ? " tracejada" : ""),
        "aria-hidden": "true",
      });
      sw.style.borderTopColor = o.s.cor;
      const a = el("span", {class: "tip-nome"}, sw, el("span", {text: o.s.nome}));
      a.style.color = o.s.cor;
      const v = el("span", {text: (cfg.fTip || cfg.fy)(o.p.y, o.p)}),
        p0 = variacao ? iniDe.get(o.s) : null;
      // entre parênteses: quanto a série andou desde o começo do período do gráfico
      if (p0 && +p0.x !== +o.p.x) {
        const dv = o.p.y - p0.y;
        v.appendChild(el("small", {class: "dv", text: ` (${dv >= 0 ? "+" : "−"}${fD(Math.abs(dv))})`}));
        comVar = comVar == null ? +p0.x : Math.min(comVar, +p0.x);
      }
      tip.appendChild(el("div", {class: "tr"}, a, v));
    });
  (cfg.extraTip ? cfg.extraTip(xv) : []).forEach(([a, b]) =>
    tip.appendChild(el("div", {class: "tr"}, el("span", {text: a}), el("span", {text: b}))),
  );
  // marco de evento perto da mira: o nome aparece no quadro (útil quando o rótulo não coube no alto)
  if (verMarcos) {
    const ev = marcosAqui.filter(([dt]) => Math.abs(x(dt) - x(new Date(xv))) <= 6).map(([, n]) => n);
    if (ev.length) tip.appendChild(el("div", {class: "ev", text: ev.join(" · ")}));
  }
  if (comVar != null) tip.appendChild(el("div", {class: "nota-tip", text: `Entre parênteses: variação desde ${fData(new Date(comVar))}`}));
  if (verMarcos) {
    const tol = Math.max(3 * 864e5, passoX * 0.6),
      evt = marcosAqui.find(([dt]) => Math.abs(+dt - xv) <= tol);
    if (evt) tip.appendChild(el("div", {class: "tr ev"}, el("span", {text: evt[1]}), el("span", {text: fData(evt[0])})));
  }
}
// ao lado do ponteiro, sem sair do gráfico; no toque, acima do dedo
function posicionarQuadro(tip, ev, px, py, W) {
  const w = tip.offsetWidth,
    ht = tip.offsetHeight;
  let left = px + 14,
    top = Math.max(0, py - 10);
  if (left + w > W) left = px - w - 14;
  if (left < 0) left = 0;
  if (ev.pointerType === "touch") {
    left = Math.max(0, Math.min(W - w, px - w / 2));
    top = py - ht - 36 >= 0 ? py - ht - 36 : py + 36;
  }
  tip.style.left = left + "px";
  tip.style.top = top + "px";
}
