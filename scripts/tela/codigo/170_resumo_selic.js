// ============================================================ Resumo: a trajetória da Selic se desenha com a rolagem
// 0,04–0,80  quatro etapas, uma em cada fatia (choque, alívio, novo ciclo, dois caminhos); 0,80–1,00 segura o quadro final
let pararPalco = null;
function palcoSelic(S) {
  const H = S.hist || [];
  if (H.length < 24 || (S.focus || []).length < 2 || (S.mercado || []).length < 2) return;
  const br = (v, c = 2) => v.toFixed(c).replace(".", ",");
  const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
    ma = (d) => MES[+d.slice(5, 7) - 1] + "/" + d.slice(0, 4);
  // pontos de virada: o pico do primeiro ciclo e o fundo depois dele
  const ate = H.findIndex((h) => h[0] >= "2024-01-01");
  const max1 = Math.max(...H.slice(0, ate > 0 ? ate : H.length).map((h) => h[1])),
    i1 = H.findIndex((h) => h[1] === max1);
  const min2 = Math.min(...H.slice(i1).map((h) => h[1])),
    i2 = H.findIndex((h, i) => i > i1 && h[1] === min2);
  if (i1 < 1 || i2 <= i1 || i2 >= H.length - 1) return;
  const cortes = [0, i1, i2, H.length - 1];
  const pico3 = Math.max(...H.slice(i2).map((h) => h[1])),
    iP3 = H.findIndex((h, i) => i >= i2 && h[1] === pico3),
    ult = H[H.length - 1];
  const fUlt = S.focus[S.focus.length - 1],
    mUlt = S.mercado[S.mercado.length - 1];
  // DI do contrato (vértice) em cada dez/AA, ao lado da taxa a termo do ano em S.mercado (pedido de 23/12/2026)
  const DI = (S.di || []).length ? [ult, ...S.di] : [];
  const PASSOS = [
    {t: "O choque da inflação", b: `Depois da pandemia, o Copom subiu a Selic de ${br(H[0][1])}% para ${br(max1)}% em ${i1} meses.`},
    {t: "O alívio", b: `Com a inflação cedendo, vieram os cortes: a Selic chegou a ${br(min2)}% em ${ma(H[i2][0])}.`},
    {
      t: "O novo ciclo de alta",
      b: `Expectativas, dólar e fiscal fizeram o juro subir de novo até ${br(pico3)}% em ${ma(H[iP3][0])}. Em ${ma(ult[0])}, está em ${br(ult[1])}%.`,
    },
    {
      t: "Daqui para frente, dois caminhos",
      b:
        `Os economistas do Focus veem a Selic em ${br(fUlt[1])}% no fim de ${fUlt[0].slice(0, 4)}. A curva de juros embute perto de ${br(mUlt[1])}% para o ano de ${mUlt[0].slice(0, 4)}` +
        (mUlt[1] > fUlt[1] + 1
          ? ": bem mais, e parte disso é prêmio pelo risco."
          : mUlt[1] < fUlt[1] - 1
            ? ": o mercado aposta em cortes maiores."
            : ", perto do que os economistas esperam."),
    },
  ];
  // A narrativa animada completa (rolar para desenhar) abre em tela cheia pelo botão "Explorar trajetória";
  // a página em si não prende mais a rolagem.
  const dlg = el("dialog", {class: "selic-dlg", "aria-labelledby": "sl-tit"});
  const fecharDlg = el(
    "button",
    {type: "button", class: "sl-fechar", "aria-label": "Fechar a trajetória da Selic"},
    el("i", {"data-lucide": "x"}),
    el("span", {text: "Fechar"}),
  );
  fecharDlg.onclick = () => dlg.close();
  dlg.append(fecharDlg);
  let narrativa = null;
  const montarNarrativa = () => {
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
  };
  const explorar = (origem) => {
    if (!dlg.isConnected) document.body.append(dlg);
    if (!narrativa) {
      narrativa = montarNarrativa();
      icones();
    }
    dlg.showModal();
    dlg.scrollTop = 0;
    QUADRO.add(narrativa);
    dlg.addEventListener(
      "close",
      () => {
        QUADRO.delete(narrativa);
        origem?.focus({preventScroll: true});
      },
      {once: true},
    );
  };
  const fdia = (d) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "");
  // os três números de cada dezembro em tabela: no celular os rótulos do gráfico não caberiam
  const anos = S.focus.slice(1).map((f) => f[0]),
    emData = (L, d) => L.find((q) => q[0] === d);
  const linhaTab = (rot, cel) =>
    el(
      "tr",
      {},
      el("th", {scope: "row", text: rot}),
      anos.map((d) => el("td", {}, ...cel(d))),
    );
  const tabelaSelic =
    !DI.length || !anos.length
      ? null
      : el(
          "div",
          {class: "dm-tab-area"},
          el(
            "table",
            {class: "dm-tab", "data-compacta": "0", "data-ordem": "0"},
            el(
              "thead",
              {},
              el(
                "tr",
                {},
                el("td"),
                anos.map((d) => el("th", {scope: "col", text: ma(d).replace("/20", "/")})),
              ),
            ),
            el(
              "tbody",
              {},
              linhaTab("Focus, fim do ano", (d) => [emData(S.focus, d) ? br(emData(S.focus, d)[1]) + "%" : "–"]),
              linhaTab("Curva, termo do ano", (d) => [emData(S.mercado, d) ? br(emData(S.mercado, d)[1]) + "%" : "–"]),
              linhaTab("Curva, DI do vértice", (d) => {
                const q = emData(S.di, d);
                return q ? [br(q[1]) + "%", el("small", {text: q[2]})] : ["–"];
              }),
            ),
          ),
          el("p", {
            class: "dm-nota",
            text: "DI do vértice: taxa média de hoje até o começo do ano seguinte (F28 é o contrato de janeiro de 2028). Termo do ano: taxa média só daquele ano, tirada de dois contratos seguidos. As duas embutem prêmio de risco e não são a Selic esperada para o último dia do ano. Fonte: B3 (ajustes) e Banco Central (Focus).",
          }),
        );
  const hero = destaqueMacro({
    tabela: tabelaSelic,
    id: "selic",
    categoria: "Política monetária · Selic",
    valor: br(ult[1]),
    unidade: "%",
    rotulo: "ao ano",
    referencia:
      `Meta de ${ma(ult[0])}` +
      (S.data_focus ? ` · Focus de ${fdia(S.data_focus)}` : "") +
      (S.data_curva ? ` · curva de ${fdia(S.data_curva)}` : ""),
    titulo: PASSOS[3].t,
    texto: PASSOS[3].b,
    botao: "Explorar trajetória",
    explorar,
    aria: `Selic mensal desde ${H[0][0].slice(0, 4)}, hoje em ${br(ult[1])}%, e os caminhos projetados pelo Focus (${br(fUlt[1])}% no fim de ${fUlt[0].slice(0, 4)}) e pela curva de juros (termo de ${mUlt[0].slice(0, 4)}: ${br(mUlt[1])}%)`,
    legenda: [
      ["Histórico", "hist"],
      ["Focus (economistas)", "foc"],
      ["Curva: termo do ano", "mer"],
      ...(DI.length ? [["Curva: DI do vértice", "di"]] : []),
      ["Projeção", "proj"],
    ],
    desenhar: (svg, W, Hh, anima) => graficoSelicDestaque(svg, W, Hh, anima, H, S.focus, S.mercado, br, DI),
  });
  document.getElementById("corpo").before(hero);
  pararPalco = () => {
    if (narrativa) QUADRO.delete(narrativa);
    if (dlg.open) dlg.close();
    dlg.remove();
    hero._parar?.();
    hero.remove();
  };
}
// ============================================================ destaque editorial do Resumo
// Número em destaque à esquerda e gráfico à direita, num cartão azul-marinho. Recebe uma configuração, para que
// outros temas macro (inflação, câmbio, fiscal) possam usar o mesmo componente no futuro.
let DESTAQUE_ANIMOU = false;
function destaqueMacro(cfg) {
  const sec = el("section", {class: "destaque-macro", "aria-labelledby": "dm-tit-" + cfg.id});
  const bt = cfg.explorar
    ? el("button", {type: "button", class: "dm-btn"}, el("span", {text: cfg.botao}), el("i", {"data-lucide": "arrow-right"}))
    : null;
  if (bt) bt.onclick = () => cfg.explorar(bt);
  sec.append(
    el(
      "div",
      {class: "dm-texto"},
      el("p", {class: "dm-cat", text: cfg.categoria}),
      el(
        "p",
        {class: "dm-valor"},
        el("span", {class: "v", text: cfg.valor}),
        el("small", {text: cfg.unidade}),
        el("span", {class: "dm-rot", text: cfg.rotulo}),
      ),
      el("p", {class: "dm-ref", text: cfg.referencia}),
      el("h2", {class: "dm-tit", id: "dm-tit-" + cfg.id, text: cfg.titulo}),
      el("p", {class: "dm-txt", text: cfg.texto}),
      bt,
    ),
  );
  const NS = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "dm-svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", cfg.aria);
  const fig = el(
    "figure",
    {class: "dm-graf"},
    svg,
    el("figcaption", {class: "dm-leg"}, ...cfg.legenda.map(([tx, c]) => el("span", {class: "dm-l " + c, text: tx}))),
  );
  sec.append(fig);
  if (cfg.tabela) {
    sec.classList.add("com-tabela");
    sec.append(cfg.tabela);
  }
  let larg = 0;
  const desenhar = () => {
    const r = svg.getBoundingClientRect(),
      w = Math.round(r.width) || 640,
      h = Math.round(r.height) || 280;
    if (Math.abs(w - larg) < 2 && svg.childNodes.length) return;
    larg = w;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.replaceChildren();
    cfg.desenhar(svg, w, h, !DESTAQUE_ANIMOU && !REDUZIDO && !IMPRIMINDO);
    DESTAQUE_ANIMOU = true;
  };
  const ro = window.ResizeObserver ? new ResizeObserver(() => desenhar()) : null;
  ro?.observe(svg);
  requestAnimationFrame(desenhar);
  sec._parar = () => ro?.disconnect();
  return sec;
}
// Selic: histórico em degraus, Focus e curva de juros tracejados, área de projeção, linha de hoje e o último valor.
function graficoSelicDestaque(svg, W, Hh, anima, H, F, M, br, DI = []) {
  const NS = "http://www.w3.org/2000/svg";
  const mk = (tag, at, pai = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    pai.appendChild(e);
    return e;
  };
  const tm = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +(d.slice(8, 10) || 1));
  const ult = H[H.length - 1],
    fim = [F[F.length - 1][0], M[M.length - 1][0]].sort().pop();
  const t0 = tm(H[0][0]),
    t1 = tm(fim) + 1000 * 86400 * 75;
  const vmax = Math.max(...H.map((h) => h[1]), ...F.map((f) => f[1]), ...M.map((m) => m[1]), ...DI.map((m) => m[1]));
  const topo = Math.ceil(vmax / 5) * 5,
    estreito = W < 520;
  const ml = 34,
    mr = estreito ? 52 : 64,
    mt = 12,
    mb = 22;
  const X = (d) => ml + ((tm(d) - t0) / (t1 - t0)) * (W - ml - mr),
    Y = (v) => mt + (1 - v / topo) * (Hh - mt - mb);
  const xh = X(ult[0]);
  // área de projeção, à direita de hoje
  mk("rect", {x: xh, y: mt, width: Math.max(0, W - mr - xh), height: Hh - mt - mb, class: "dm-proj"});
  mk("text", {x: xh + 8, y: mt + 12, class: "dm-tx-proj"}).textContent = "Projeção";
  for (let v = 0; v <= topo; v += 5) {
    mk("line", {x1: ml, x2: W - mr, y1: Y(v), y2: Y(v), class: v ? "dm-grade" : "dm-eixo"});
    mk("text", {x: ml - 8, y: Y(v) + 4, "text-anchor": "end"}).textContent = v + "%";
  }
  const a0 = +H[0][0].slice(0, 4),
    a1 = +fim.slice(0, 4),
    passo = estreito ? 2 : 1;
  for (let a = a0; a <= a1; a += passo) {
    const x = X(`${a}-01-01`);
    if (x < ml - 1 || x > W - mr) continue;
    mk("text", {x, y: Hh - 6, "text-anchor": "middle"}).textContent = a;
  }
  // linha vertical de hoje
  mk("line", {x1: xh, x2: xh, y1: mt, y2: Hh - mb, class: "dm-hoje"});
  const cam = (pts) => pts.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join(" ");
  const degraus = (pts) => pts.flatMap((p, i) => (i ? [[p[0], pts[i - 1][1]], p] : [p]));
  const lim = Math.min(tm(F.at(-1)[0]), tm(M.at(-1)[0])); // a faixa termina onde a projeção mais curta acaba, sem fechar na diagonal
  const corta = (P) => {
    const i = P.findIndex((p) => tm(p[0]) >= lim);
    if (i < 1 || tm(P[i][0]) === lim) return P.slice(0, i + 1);
    const [a, b] = [P[i - 1], P[i]];
    return [
      ...P.slice(0, i),
      [new Date(lim).toISOString().slice(0, 10), a[1] + ((b[1] - a[1]) * (lim - tm(a[0]))) / (tm(b[0]) - tm(a[0]))],
    ];
  };
  const faixa = mk("path", {d: cam(corta(M)) + " " + cam(corta(F).reverse()).replace("M", "L") + " Z", class: "dm-faixa"});
  const hist = mk("path", {d: cam(degraus(H)), class: "dm-hist", pathLength: 1});
  const foc = mk("path", {d: cam(F), class: "dm-foc"}),
    mer = mk("path", {d: cam(M), class: "dm-mer"});
  // um ponto em cada dezembro: cheio na linha do termo, vazado na do DI do vértice; o nome e o valor aparecem ao passar o mouse
  const gPts = mk("g", {});
  const ponto = (p, cls, nome) => {
    const c = mk("circle", {cx: X(p[0]), cy: Y(p[1]), r: cls === "di" ? 4 : 3, class: "dm-pt " + cls}, gPts);
    mk("title", {}, c).textContent = `${nome} em ${p[0].slice(5, 7) === "12" ? "dez/" + p[0].slice(2, 4) : p[0]}: ${br(p[1])}%`;
  };
  if (DI.length) {
    mk("path", {d: cam(DI), class: "dm-di"}, gPts);
    M.slice(1).forEach((p) => ponto(p, "mer", "Termo do ano"));
    DI.slice(1).forEach((p) => ponto(p, "di", "DI " + p[2]));
  }
  F.slice(1).forEach((p) => ponto(p, "foc", "Focus"));
  // valores no fim das projeções, afastados quando ficam perto demais
  const fU = F[F.length - 1],
    mU = M[M.length - 1];
  let yf = Y(fU[1]),
    ym = Y(mU[1]);
  if (Math.abs(yf - ym) < 14) {
    const c = (yf + ym) / 2,
      s = yf <= ym ? -1 : 1;
    yf = c + s * 7;
    ym = c - s * 7;
  }
  const rf = mk("text", {x: X(fU[0]) + 6, y: yf + 4, class: "dm-fim foc"});
  rf.textContent = br(fU[1]) + "%";
  const rm = mk("text", {x: X(mU[0]) + 6, y: ym + 4, class: "dm-fim mer"});
  rm.textContent = br(mU[1]) + "%";
  // destaque do último valor observado
  const g = mk("g", {class: "dm-ult", transform: `translate(${xh.toFixed(1)} ${Y(ult[1]).toFixed(1)})`});
  mk("circle", {r: 9, class: "halo"}, g);
  mk("circle", {r: 4, class: "ponto"}, g);
  const tag = mk("g", {transform: `translate(-10 ${Y(ult[1]) < mt + 30 ? 14 : -30})`}, g),
    txt = br(ult[1]) + "%";
  const lw = 10 + txt.length * 7.2;
  mk("rect", {x: -lw, y: 0, width: lw, height: 20, rx: 4, class: "dm-tag"}, tag);
  mk("text", {x: -lw / 2, y: 14, "text-anchor": "middle", class: "dm-tag-tx"}, tag).textContent = txt;
  if (!anima) return;
  // entrada suave: o histórico se desenha e as projeções aparecem em seguida, tudo em até 1,5 segundo
  hist.style.strokeDasharray = "1 1";
  hist.style.strokeDashoffset = "1";
  const tardios = [foc, mer, faixa, rf, rm, g, gPts];
  tardios.forEach((e) => {
    e.style.opacity = "0";
  });
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      hist.style.transition = "stroke-dashoffset 1000ms cubic-bezier(.2,0,0,1)";
      hist.style.strokeDashoffset = "0";
      tardios.forEach((e) => {
        e.style.transition = "opacity 450ms ease 950ms";
        e.style.opacity = "";
      });
      setTimeout(() => {
        hist.style.strokeDasharray = "";
        hist.style.strokeDashoffset = "";
      }, 1100);
    }),
  );
}
