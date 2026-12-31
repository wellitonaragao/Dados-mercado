// ---------------- página Resumo: a história da Selic em passos

// A história da Selic em passos: o palco que abre em tela cheia.
function selicNarrativa({S, H, br, ma, cortes, ult, fUlt, mUlt, DI, PASSOS, dlg, montarNarrativa}) {
  const st = el("section", {class: "selic-stage", "aria-labelledby": "sl-tit"});
  st.innerHTML = `<div class="selic-pin"><div class="sl-topo">
        <p class="sl-olho" id="sl-tit">Selic, de ${H[0][0].slice(0, 4)} às apostas para ${fUlt[0].slice(0, 4)}</p>
        <p class="sl-num" aria-hidden="true"><span class="v">${br(H[0][1])}</span><small>%</small></p>
        <p class="sl-quando" aria-hidden="true"></p></div><div class="sl-base">
        <div class="sl-passo" aria-live="polite"><h3></h3><p></p></div>
        <div class="sl-dupla" aria-hidden="true"><div class="foc">Focus<b>–</b></div><div class="mer">Curva: termo do ano<b>–</b></div><div class="dif">Diferença<b>–</b></div></div>
        <div class="sl-barras">${PASSOS.map(() => "<i></i>").join("")}</div></div>
      <svg class="sl-svg" viewBox="0 0 1000 520" role="img" aria-label="Selic mensal desde ${H[0][0].slice(0, 4)} e os caminhos projetados pelo Focus e pela curva de juros até ${fUlt[0].slice(0, 4)}"></svg>
      <div class="sl-dica"><span aria-hidden="true">role para desenhar</span><button type="button" class="sl-pular">Voltar à página</button></div></div>`;
  dlg.append(st);
  const svg = st.querySelector("svg"),
    NS = "http://www.w3.org/2000/svg";
  const a0 = +H[0][0].slice(0, 4),
    a1 = +fUlt[0].slice(0, 4) + 1;
  const tm = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, 1),
    t0 = Date.UTC(a0, 0, 1),
    t1 = Date.UTC(a1, 0, 1);
  const topo = Math.ceil(Math.max(...H.map((h) => h[1]), ...S.mercado.map((m) => m[1]), ...S.focus.map((m) => m[1])) / 5) * 5 + 1;
  const X = (d) => 50 + ((tm(d) - t0) / (t1 - t0)) * 930,
    Y = (v) => 470 - (v / topo) * 440;
  const mk = (tag, at) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    svg.appendChild(e);
    return e;
  };
  for (let a = a0; a < a1; a++) mk("text", {x: X(`${a}-01-01`), y: 500, class: a % 2 ? "" : "par"}).textContent = a;
  for (let v = 0; v < topo; v += 5) mk("text", {x: 40, y: Y(v) + 4, "text-anchor": "end"}).textContent = v + "%";
  mk("line", {x1: 50, x2: 50, y1: 30, y2: 470, stroke: "#15446A"});
  mk("line", {x1: X(ult[0]), x2: X(ult[0]), y1: 40, y2: 470, stroke: "#276EAA", "stroke-dasharray": "3 5"});
  mk("text", {x: X(ult[0]) + 6, y: 52}).textContent = "hoje";
  const caminho = (pts) => pts.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join(" ");
  const degraus = (pts) => pts.flatMap((p, i) => (i ? [[p[0], pts[i - 1][1]], p] : [p])); // a Selic muda por reunião
  const pernas = [0, 1, 2].map((i) => H.slice(cortes[i], cortes[i + 1] + 1));
  mk("path", {
    d: caminho(degraus(H)),
    fill: "none",
    stroke: "#fff",
    "stroke-opacity": 0.08,
    "stroke-width": 1.5,
    "stroke-dasharray": "3 6",
  });
  const legs = pernas.map((p) =>
    mk("path", {
      d: caminho(degraus(p)),
      fill: "none",
      stroke: "#DDEDFF",
      "stroke-width": 2.5,
      "stroke-linejoin": "round",
      pathLength: 1,
      "stroke-dasharray": "1 1",
      "stroke-dashoffset": 1,
    }),
  );
  const faixa = mk("path", {
    d: caminho(S.mercado) + " " + caminho([...S.focus].reverse()).replace("M", "L") + " Z",
    fill: "#DDEDFF",
    "fill-opacity": 0,
    stroke: "none",
  });
  const pf = mk("path", {
    d: caminho(S.focus),
    fill: "none",
    stroke: "#98BFE7",
    "stroke-width": 2.5,
    pathLength: 1,
    "stroke-dasharray": "1 1",
    "stroke-dashoffset": 1,
  });
  const pm = mk("path", {
    d: caminho(S.mercado),
    fill: "none",
    stroke: "#69B186",
    "stroke-width": 3,
    pathLength: 1,
    "stroke-dasharray": "1 1",
    "stroke-dashoffset": 1,
  });
  // rótulos no fim de cada linha, alinhados pela direita: o de cima fica acima da linha e o de baixo, abaixo (no celular não são cortados)
  const mAcima = mUlt[1] >= fUlt[1],
    rot = (txt, x, y, acima, cor) => {
      const t = mk("text", {
        x,
        y: y + (acima ? -12 : 12),
        "text-anchor": "end",
        "dominant-baseline": acima ? "auto" : "hanging",
        opacity: 0,
      });
      t.textContent = txt;
      t.style.fill = cor;
      return t;
    };
  const rotF = rot("Focus", X(fUlt[0]), Y(fUlt[1]), !mAcima, "#98BFE7");
  const rotM = rot("Termo do ano", X(mUlt[0]), Y(mUlt[1]), mAcima, "#69B186");
  // DI do vértice, pontilhado; os valores de cada dezembro vão num quadro abaixo das linhas, uma coluna por ano,
  // porque as duas curvas andam quase juntas e números ao lado dos pontos ficam uns sobre os outros
  // atalho: o quadro fica entre 0% e 6% do eixo; rever se a Selic ou o Focus chegarem perto de 7%
  const gDI = mk("g", {opacity: 0});
  const emG = (tag, at, txt) => {
    const e = mk(tag, at);
    gDI.appendChild(e);
    if (txt) {
      e.textContent = txt;
    }
    return e;
  };
  if (DI.length) {
    emG("path", {d: caminho(DI), fill: "none", stroke: "#fff", "stroke-width": 2, "stroke-dasharray": "2 5", "stroke-linecap": "round"});
    const linhas = [
        ["DI do vértice", S.di, "#fff"],
        ["Termo do ano", S.mercado, "#69B186"],
        ["Focus", S.focus, "#98BFE7"],
      ],
      yq = (i) => 330 + i * 40;
    linhas.forEach(([nome, , cor], i) => {
      emG("text", {x: X(ult[0]) - 14, y: yq(i + 1), "text-anchor": "end"}, nome).style.fill = cor;
    });
    S.di.forEach(([d], k) => {
      const cls = (S.di.length - 1 - k) % 2 ? "par" : ""; // no celular, um ano sim, outro não, sempre com o último
      emG("text", {x: X(d), y: yq(0), "text-anchor": "middle", class: cls}, ma(d).replace("/20", "/"));
      linhas.forEach(([, L, cor], i) => {
        const q = L.find((v) => v[0] === d);
        if (q && i < 2)
          emG("circle", {cx: X(d), cy: Y(q[1]), r: i ? 3.5 : 4.5, fill: i ? cor : "none", stroke: i ? "none" : cor, "stroke-width": 1.5});
        emG("text", {x: X(d), y: yq(i + 1), "text-anchor": "middle", class: cls}, q ? br(q[1]) : "–").style.fill = cor;
      });
    });
  }
  const rider = document.createElementNS(NS, "g");
  rider.innerHTML = '<circle r="12" fill="#69B186" opacity=".25"/><circle r="5" fill="#fff"/>';
  svg.appendChild(rider);
  const num = st.querySelector(".sl-num .v"),
    quando = st.querySelector(".sl-quando"),
    pt = st.querySelector(".sl-passo h3"),
    pb = st.querySelector(".sl-passo p");
  const barras = [...st.querySelectorAll(".sl-barras i")],
    dupla = st.querySelector(".sl-dupla"),
    [bf, bm, bd] = dupla.querySelectorAll("b"),
    dica = st.querySelector(".sl-dica"),
    pin = st.querySelector(".selic-pin");
  const JANELA = [0.04, 0.8];
  const valorEm = (pts, k) => pts[Math.min(pts.length - 1, Math.round(k * (pts.length - 1)))];
  // com "reduzir movimento", o palco abre já desenhado e ocupa uma tela só
  let atual = -1,
    ultimo = -1,
    fora = -1,
    forcado = false;
  if (REDUZIDO) st.classList.add("parado");
  // atalho para quem abre o site todo dia: pula a animação e deixa o gráfico completo
  // enquanto a página desce até os números, o gráfico fica completo; depois volta a seguir a rolagem
  st.querySelector(".sl-pular").onclick = () => dlg.close();
  const render = () => {
    const r = st.getBoundingClientRect(),
      vh = innerHeight;
    if (r.top > vh && !IMPRIMINDO) return;
    // com o topo da página ainda aberto, o palco passa da tela: sobe o conteúdo e a dica nessa mesma medida
    const f = Math.max(0, Math.round(r.top + pin.offsetHeight - vh));
    if (f !== fora) {
      fora = f;
      pin.style.setProperty("--sl-fora", f + "px");
    }
    // o desenho segue a rolagem: desce e desenha, sobe e desfaz (com "reduzir movimento", fica completo)
    const p = REDUZIDO || forcado || IMPRIMINDO || r.bottom < 0 ? 1 : limitar(-r.top / Math.max(1, r.height - vh));
    if (Math.abs(p - ultimo) < 0.00005) return;
    ultimo = p;
    const u = faixaDe(p, ...JANELA) * 4,
      ativo = limitar(Math.floor(u), 0, 3);
    legs.forEach((path, i) => {
      const k = saida3(limitar(u - i));
      path.style.strokeDashoffset = String(1 - k);
      if (i === Math.min(ativo, 2)) {
        const kk = ativo > 2 ? 1 : k,
          q = path.getPointAtLength(path.getTotalLength() * kk);
        rider.setAttribute("transform", `translate(${q.x} ${q.y})`);
        const h = valorEm(pernas[i], kk);
        num.textContent = br(h[1]);
        quando.textContent = ma(h[0]);
      }
    });
    const k4 = saida3(limitar(u - 3));
    pf.style.strokeDashoffset = String(1 - k4);
    pm.style.strokeDashoffset = String(1 - k4);
    // com o quadro de valores, o nome da curva já está na linha dele
    rotF.setAttribute("opacity", k4 > 0.95 ? 1 : 0);
    rotM.setAttribute("opacity", k4 > 0.95 && !DI.length ? 1 : 0);
    gDI.setAttribute("opacity", k4 > 0.95 ? 1 : 0);
    dupla.style.opacity = String(faixaDe(k4, 0.2, 0.8));
    const vf = valorEm(S.focus, k4)[1],
      vm = valorEm(S.mercado, k4)[1];
    bf.textContent = br(vf) + "%";
    bm.textContent = br(vm) + "%";
    bd.textContent = (vm - vf >= 0 ? "+" : "−") + br(Math.abs(vm - vf), 1) + " p.p.";
    faixa.setAttribute("fill-opacity", (0.08 * faixaDe(k4, 0.5, 1)).toFixed(3));
    const od = 1 - faixaDe(p, 0, 0.06);
    dica.style.opacity = String(od);
    dica.style.visibility = od > 0 ? "visible" : "hidden";
    if (ativo !== atual) {
      atual = ativo;
      pt.textContent = PASSOS[ativo].t;
      pb.textContent = PASSOS[ativo].b;
      barras.forEach((b, i) => b.classList.toggle("on", i <= ativo));
    }
  };
  return render;
}
