// Peças comuns aos três protótipos: formatação, tema, menu, busca, minigráficos e gráfico de linhas.
// Cada protótipo desenha o próprio layout e o próprio estilo; aqui ficam só os dados e o comportamento.
(function () {
  const DM = window.DM;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const num = (v, c = 2) => v == null || isNaN(v) ? "–" : v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c});
  const ddmm = (s) => s ? s.slice(8, 10) + "/" + s.slice(5, 7) : "";
  const HOJE = DM.gerado.replace(/^(\d\d)\/(\d\d)\/(\d{4}).*/, "$3-$2-$1");
  const HORA = DM.gerado.slice(11, 16);

  // ------------------------------------------------------------ tema: escolha guardada, senão a do sistema
  const CHAVE = "dm-proto-tema";
  function aplicarTema(t) {
    if (t === "dark" || t === "light") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    document.querySelectorAll("[data-acao=tema]").forEach((b) => b.setAttribute("aria-pressed", String(temaAtual() === "dark")));
    dispatchEvent(new Event("dm-tema"));
  }
  const temaAtual = () => document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  function alternarTema() { const t = temaAtual() === "dark" ? "light" : "dark"; try { localStorage.setItem(CHAVE, t); } catch (e) { /* sem armazenamento */ } aplicarTema(t); }
  addEventListener("message", (e) => { if (e.data && e.data.dmTema) aplicarTema(e.data.dmTema); });

  // ------------------------------------------------------------ indicadores
  const I = (id) => DM.ind[id];
  // período da variação: o da frequência da série
  const PER = {"diária": ["d", "no dia"], "semanal": ["s", "na semana"], "mensal": ["m", "em 1 mês"]};
  function variacao(id) {
    const x = I(id), [k, rot] = PER[x.f] || ["d", "no dia"];
    const txt = x.vt[k], v = x.vn[k];
    const sentido = v == null || v === 0 ? "zero" : v > 0 ? "sobe" : "desce";
    // cor só para bolsas; juros, inflação, dólar e petróleo ficam neutros (alta não é boa nem ruim por si)
    const tom = (id === "ibov" || id === "sp500") && sentido !== "zero" ? sentido : "neutro";
    return {txt: txt && txt !== "–" ? txt.replace(/^-/, "−") : "–", rot, sentido, tom, seta: sentido === "sobe" ? "▲" : sentido === "desce" ? "▼" : ""};
  }
  function situacao(id) {
    const x = I(id);
    if (x.atr) return {txt: "atrasado", cls: "atrasado"};
    if (x.f === "mensal") return {txt: "mensal", cls: "periodico"};
    if (x.f === "semanal") return {txt: "semanal", cls: "periodico"};
    return {txt: "fechamento", cls: "fechamento"};
  }
  const dataRef = (id) => { const d = I(id).d; return I(id).f === "mensal" ? ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][+d.slice(5, 7) - 1] + "/" + d.slice(2, 4) : ddmm(d); };

  // minigráfico: só com o histórico real da série (último ano, até 60 pontos)
  function spark(id, w = 96, h = 28, cls = "sp") {
    const p = I(id).sp; if (!p || p.length < 3) return "";
    const lo = Math.min(...p), hi = Math.max(...p), r = hi - lo || 1;
    const xy = p.map((v, i) => [(i / (p.length - 1)) * (w - 4) + 1, h - 3 - ((v - lo) / r) * (h - 6)]);
    const d = xy.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join("");
    const [lx, ly] = xy[xy.length - 1];
    return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.2"/></svg>`;
  }

  // ------------------------------------------------------------ menu com painéis (teclado: Enter, setas, Esc)
  function menu(alvo, opts = {}) {
    const ativo = opts.ativo ?? 0;
    alvo.innerHTML = DM.menu.map((c, i) => `<li class="mn-cat${i === ativo ? " ativa" : ""}">
      <button type="button" class="mn-bt" aria-expanded="false" aria-controls="mn-${c.id}">${opts.icone ? opts.icone(c) : ""}<span>${esc(c.t)}</span><svg class="mn-seta" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg></button>
      <div class="mn-painel" id="mn-${c.id}" style="--cols:${c.grupos.length}">${c.grupos.map((g) => `<div class="mn-grupo">${g.t ? `<p class="mn-gt">${esc(g.t)}</p>` : ""}<ul>${g.itens.map(([t, u]) => `<li><a href="${esc(u)}">${esc(t)}</a></li>`).join("")}</ul></div>`).join("")}</div></li>`).join("");
    const cats = [...alvo.querySelectorAll(".mn-cat")];
    const fechar = (exceto) => cats.forEach((li) => { if (li !== exceto) { li.classList.remove("aberta"); li.querySelector(".mn-bt").setAttribute("aria-expanded", "false"); } });
    const abrir = (li) => { fechar(li); li.classList.add("aberta"); li.querySelector(".mn-bt").setAttribute("aria-expanded", "true"); };
    let tempo = 0;
    cats.forEach((li, i) => {
      const bt = li.querySelector(".mn-bt"), links = () => [...li.querySelectorAll(".mn-painel a")];
      bt.addEventListener("click", () => li.classList.contains("aberta") ? fechar() : abrir(li));
      li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && opts.hover !== false && matchMedia("(min-width: 900px)").matches) { clearTimeout(tempo); abrir(li); } });
      li.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && matchMedia("(min-width: 900px)").matches) tempo = setTimeout(() => fechar(), 180); });
      bt.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); abrir(li); links()[0]?.focus(); }
        if (e.key === "ArrowRight") { e.preventDefault(); cats[(i + 1) % cats.length].querySelector(".mn-bt").focus(); }
        if (e.key === "ArrowLeft") { e.preventDefault(); cats[(i + cats.length - 1) % cats.length].querySelector(".mn-bt").focus(); }
      });
      li.querySelector(".mn-painel").addEventListener("keydown", (e) => {
        const L = links(), k = L.indexOf(document.activeElement);
        if (e.key === "ArrowDown") { e.preventDefault(); L[(k + 1) % L.length].focus(); }
        if (e.key === "ArrowUp") { e.preventDefault(); k <= 0 ? bt.focus() : L[k - 1].focus(); }
      });
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const a = alvo.querySelector(".mn-cat.aberta"); if (a) { fechar(); a.querySelector(".mn-bt").focus(); } } });
    document.addEventListener("click", (e) => { if (!alvo.contains(e.target)) fechar(); });
  }

  // ------------------------------------------------------------ busca: páginas do site, indicadores e notícias
  const INDICE = [
    ...DM.menu.flatMap((c) => c.grupos.flatMap((g) => g.itens.map(([t, u]) => ({tipo: "Página", t, sub: c.t + (g.t ? ", " + g.t : ""), u})))),
    ...Object.entries(DM.ind).map(([id, x]) => ({tipo: "Indicador", t: x.n, sub: x.v + " em " + dataRef(id), u: x.link, id})),
    ...DM.noticias.map((n) => ({tipo: "Notícia", t: n.t, sub: n.f, u: n.l})),
  ];
  const sem = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function buscar(q, max = 8) {
    const p = sem(q.trim()).split(/\s+/).filter(Boolean); if (!p.length) return [];
    return INDICE.filter((r) => { const a = sem(r.t + " " + r.sub); return p.every((w) => a.includes(w)); }).slice(0, max);
  }

  // ------------------------------------------------------------ notícias e calendário
  const TEMAS = {mercado: "Mercados", politica: "Política", geopolitica: "Geopolítica"};
  const filtrosNoticias = () => [["todas", "Todas"], ...Object.entries(TEMAS).filter(([k]) => DM.noticias.some((n) => n.tema === k))];
  const quando = (q) => { if (!q) return ""; const d = q.slice(0, 10), h = q.slice(11, 16); return d === HOJE ? h : ddmm(d) + " " + h; };
  function agenda(dias = 4) {
    const fut = DM.cal.filter((r) => r[0].slice(0, 10) >= HOJE);
    const datas = [...new Set(fut.map((r) => r[0].slice(0, 10)))].slice(0, dias);
    const SEM = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
    return datas.map((d) => ({d, rot: (d === HOJE ? "Hoje, " : "") + SEM[new Date(d + "T12:00").getDay()] + " " + ddmm(d),
      itens: fut.filter((r) => r[0].startsWith(d)).map(([dh, pais, ev, ant, cons, res]) => ({h: dh.slice(11, 16) === "00:00" ? "–" : dh.slice(11, 16), pais, ev, ant: numBR(ant), cons: numBR(cons), res: numBR(res)}))}));
  }
  const numBR = (s) => s ? String(s).replace(/\./g, "§").replace(/,/g, ".").replace(/§/g, ",") : "";

  // ------------------------------------------------------------ curvas de juros
  const prazo = (p) => p < 1 ? Math.round(p * 12) + "m" : p + "a";
  const CURVAS = [["nominal", "Brasil, juro nominal (DI)"], ["real", "Brasil, juro real (NTN-B)"], ["implicita", "Brasil, inflação implícita"], ["eua", "EUA, Treasuries"]];
  function serieCurva(k) {
    const c = DM.curvas[k];
    return {titulo: CURVAS.find((x) => x[0] === k)[1], data: c.data, dataMes: c.data_mes,
      series: [{nome: "Hoje, " + ddmm(c.data), pts: c.prazos.map((p, i) => [i, c.hoje[i]]), tipo: "atual"},
        {nome: "Um mês antes, " + ddmm(c.data_mes), pts: c.prazos.map((p, i) => [i, c.mes[i]]), tipo: "comp"}],
      xFmt: (i) => prazo(c.prazos[Math.round(i)]) , xTicks: c.prazos.map((p, i) => i)};
  }

  // ------------------------------------------------------------ gráfico de linhas em SVG, desenhado na largura do contêiner
  const NS = "http://www.w3.org/2000/svg";
  function grafico(caixa, cfg) {
    caixa.classList.add("g-caixa");
    caixa.innerHTML = `<svg class="g" role="img" aria-label="${esc(cfg.rotulo || "")}" tabindex="0"></svg><div class="g-tip" hidden></div>`;
    const svg = caixa.querySelector("svg"), tip = caixa.querySelector(".g-tip");
    const yF = cfg.yFmt || ((v) => num(v, 2) + "%");
    let estado = null;
    function desenhar() {
      const W = caixa.clientWidth || 320, H = cfg.h || 200;
      if (W < 40) return;
      const todos = cfg.series.flatMap((s) => s.pts);
      const xs = todos.map((p) => p[0]), ys = todos.map((p) => p[1]).concat(cfg.yExtra || []);
      let lo = Math.min(...ys), hi = Math.max(...ys); const folga = (hi - lo || 1) * 0.12; lo -= folga; hi += folga;
      const passo = niceStep((hi - lo) / 4), t0 = Math.ceil(lo / passo) * passo, ticks = [];
      for (let t = t0; t <= hi + 1e-9; t += passo) ticks.push(+t.toFixed(6));
      const casas = passo < 0.1 ? 2 : passo < 1 ? 1 : 0;
      const ultimo = cfg.series[0].pts[cfg.series[0].pts.length - 1];
      const tagTxt = cfg.ultimo === false ? "" : yF(ultimo[1]);
      const m = {l: 8 + 7.2 * Math.max(...ticks.map((t) => num(t, casas).length)), r: tagTxt ? 12 + 7.2 * tagTxt.length : 12, t: 10, b: 26};
      const x0 = Math.min(...xs), x1 = Math.max(...xs);
      const X = (v) => m.l + ((v - x0) / (x1 - x0 || 1)) * (W - m.l - m.r), Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
      let s = ticks.map((t) => `<line class="g-grade" x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text class="g-ey" x="${m.l - 8}" y="${Y(t) + 4}" text-anchor="end">${num(t, casas)}</text>`).join("");
      // rótulos do eixo x sem sobreposição
      let ult = -1e9; (cfg.xTicks || []).forEach((v) => { const px = X(v), txt = cfg.xFmt(v), wd = txt.length * 7 + 10; if (px - wd / 2 < ult || px < m.l - 2 || px > W - m.r + 2) return; ult = px + wd / 2; s += `<text class="g-ex" x="${px}" y="${H - 8}" text-anchor="middle">${esc(txt)}</text>`; });
      if (cfg.marca) s += `<line class="g-marca" x1="${X(cfg.marca.x)}" x2="${X(cfg.marca.x)}" y1="${m.t}" y2="${H - m.b}"/><text class="g-marca-t" x="${X(cfg.marca.x) + 5}" y="${m.t + 11}">${esc(cfg.marca.rot)}</text>`;
      cfg.series.forEach((se, k) => {
        const d = se.pts.map(([a, b], i) => (i ? "L" : "M") + X(a).toFixed(1) + " " + Y(b).toFixed(1)).join("");
        s += `<path class="g-l g-${se.tipo || "s" + k}" d="${d}"${cfg.animar && k === 0 ? ' pathLength="1"' : ""}/>`;
        if (se.pontos) s += se.pts.map(([a, b]) => `<circle class="g-p g-${se.tipo}" cx="${X(a)}" cy="${Y(b)}" r="2.6"/>`).join("");
      });
      if (tagTxt) { const ty = Y(ultimo[1]); s += `<g class="g-ult"><rect x="${W - m.r + 4}" y="${ty - 9}" width="${m.r - 6}" height="18" rx="3"/><text x="${W - m.r + 4 + (m.r - 6) / 2}" y="${ty + 4}" text-anchor="middle">${esc(tagTxt)}</text></g><circle class="g-fim" cx="${X(ultimo[0])}" cy="${ty}" r="3.4"/>`; }
      s += `<line class="g-mira" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/>`;
      svg.innerHTML = s;
      estado = {X, Y, m, W, H, grade: [...new Set(cfg.series.flatMap((se) => se.pts.map((p) => p[0])))].sort((a, b) => a - b)};
    }
    function mostrar(xv) {
      if (!estado) return;
      const {X, Y, W} = estado;
      const linhas = cfg.series.map((se) => { let best = null, dd = Infinity; se.pts.forEach((p) => { const d = Math.abs(p[0] - xv); if (d < dd) { dd = d; best = p; } }); return dd <= (cfg.tol ?? 0.5) ? [se, best] : null; }).filter(Boolean);
      if (!linhas.length) return esconder();
      const mira = svg.querySelector(".g-mira"); mira.setAttribute("x1", X(xv)); mira.setAttribute("x2", X(xv)); mira.setAttribute("visibility", "visible");
      svg.querySelectorAll(".g-foco").forEach((c) => c.remove());
      linhas.forEach(([se, p]) => { const c = document.createElementNS(NS, "circle"); c.setAttribute("class", "g-foco g-" + (se.tipo || "s")); c.setAttribute("cx", X(p[0])); c.setAttribute("cy", Y(p[1])); c.setAttribute("r", 4); svg.appendChild(c); });
      let dif = "";
      if (cfg.dif && linhas.length === 2) { const v = (linhas[0][1][1] - linhas[1][1][1]) * 100; dif = `<div class="g-tip-dif"><span>Diferença</span><b>${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v))} bps</b></div>`; }
      tip.innerHTML = `<div class="g-tip-t">${esc(cfg.tipTitulo ? cfg.tipTitulo(xv) : cfg.xFmt(xv))}</div>` + linhas.map(([se, p]) => `<div class="g-tip-l"><i class="g-tip-c g-${se.tipo || "s"}"></i><span>${esc(se.nome)}</span><b>${esc(yF(p[1]))}</b></div>`).join("") + dif + (cfg.unidade ? `<div class="g-tip-u">${esc(cfg.unidade)}</div>` : "");
      tip.hidden = false;
      const tw = tip.offsetWidth, px = X(xv);
      tip.style.left = Math.max(0, Math.min(W - tw, px + 14 + tw > W ? px - tw - 14 : px + 14)) + "px";
      tip.style.top = "8px";
      estado.atual = xv;
    }
    function esconder() { tip.hidden = true; svg.querySelector(".g-mira")?.setAttribute("visibility", "hidden"); svg.querySelectorAll(".g-foco").forEach((c) => c.remove()); }
    function xDoPonteiro(e) { const r = svg.getBoundingClientRect(), px = e.clientX - r.left; const {grade, X} = estado; let best = grade[0], dd = Infinity; grade.forEach((g) => { const d = Math.abs(X(g) - px); if (d < dd) { dd = d; best = g; } }); return best; }
    svg.addEventListener("pointermove", (e) => estado && mostrar(xDoPonteiro(e)));
    svg.addEventListener("pointerleave", esconder);
    svg.addEventListener("blur", esconder);
    svg.addEventListener("keydown", (e) => {
      if (!estado || !["ArrowLeft", "ArrowRight"].includes(e.key)) return; e.preventDefault();
      const g = estado.grade; let k = g.indexOf(estado.atual); k = k < 0 ? g.length - 1 : Math.max(0, Math.min(g.length - 1, k + (e.key === "ArrowRight" ? 1 : -1))); mostrar(g[k]);
    });
    const ro = new ResizeObserver(() => { desenhar(); esconder(); }); ro.observe(caixa);
    addEventListener("dm-tema", desenhar);
    desenhar();
    return {redesenhar: (novo) => { Object.assign(cfg, novo); desenhar(); esconder(); }};
  }
  function niceStep(v) { const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }

  // ------------------------------------------------------------ histórico de um indicador (painel ao clicar)
  // A página inicial guarda o último ano em até 60 pontos espaçados por igual; os períodos maiores ficam na ficha do site.
  const PERIODOS = [["1M", 1 / 12], ["3M", 0.25], ["6M", 0.5], ["YTD", null], ["1A", 1], ["3A", 0], ["5A", 0], ["Máx.", 0]];
  function historico(caixa, id, periodo = "1A") {
    const x = I(id), p = x.sp, n = p.length;
    const fr = (PERIODOS.find((q) => q[0] === periodo) || [0, 1])[1];
    const k = Math.max(3, Math.round(n * fr));
    const pts = p.slice(n - k).map((v, i) => [i, v]);
    const ehTaxa = x.t === "taxa";
    const casas = /R\$/.test(x.u) ? 4 : ehTaxa ? 2 : (x.sp[0] > 1000 ? 0 : 2);
    return grafico(caixa, {series: [{nome: x.c, pts, tipo: "atual"}], h: 220, xTicks: [0, pts.length - 1], xFmt: (i) => i === pts.length - 1 ? ddmm(x.d) : periodo === "1A" ? "há 1 ano" : "início",
      tipTitulo: (i) => i === pts.length - 1 ? "Último, " + dataRef(id) : "Ponto " + (i + 1) + " de " + pts.length, yFmt: (v) => (ehTaxa ? num(v, 2) + (x.u.startsWith("p.p.") ? " p.p." : "%") : num(v, casas)), unidade: x.u, rotulo: "Histórico de " + x.n});
  }
  const periodoDisponivel = (rot) => { const q = PERIODOS.find((p) => p[0] === rot); return q && q[1] > 0; };

  window.DMC = {DM, esc, num, ddmm, HOJE, HORA, aplicarTema, alternarTema, temaAtual, CHAVE, I, variacao, situacao, dataRef, spark, menu, buscar,
    TEMAS, filtrosNoticias, quando, agenda, CURVAS, serieCurva, grafico, historico, PERIODOS, periodoDisponivel, prazo};
})();
