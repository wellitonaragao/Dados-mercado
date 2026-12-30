// ============================================================ curva que anda no tempo: reproduzir passa pelas datas e a curva se redesenha
function curvaAnimada(s, datas, curvaDe, cfg) {
  s._parar?.();
  if (datas.length < 3) {
    s.appendChild(el("p", {class: "sub", text: "Ainda há poucas datas para animar a curva; ela ganha mais dias a cada coleta."}));
    return;
  }
  const est = cfg.est,
    ult = datas[datas.length - 1],
    intra = cfg.intradia;
  // modo "dentro de um pregão": só aparece onde há barras intradiárias (DI1 e DAP, últimos pregões)
  const diasIntra = intra ? intra.datas.filter((z) => z <= ult) : [];
  if (!diasIntra.length && est.modo === "intra") est.modo = "dias";
  const box = el("div", {class: "anim-box"});
  if (diasIntra.length)
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Reproduzir:"}),
        grupoOpcoes(
          [
            ["dias", "Pregão a pregão"],
            ["intra", "Hora a hora num pregão"],
          ],
          est.modo || "dias",
          (v) => {
            est.modo = v;
            montar();
          },
        ),
      ),
    );
  s.appendChild(box);
  let timer = null;
  const parar = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    pintarBotao?.(false);
  };
  let pintarBotao = null;
  s._parar = parar;
  PARAR_VIVO.push(parar);

  // controles comuns: botão, barra e rótulo; passos = quantos quadros; desenha(i) redesenha
  const controles = (g, n, i0, rotulo, desenha, ms) => {
    const bPlay = el("button", {type: "button", class: "play"});
    const faixa = el("input", {type: "range", min: "0", max: String(n - 1), step: "1", value: String(i0), "aria-label": rotulo});
    const rot = el("output", {class: "anim-data"});
    box.appendChild(el("div", {class: "anim-ctl"}, bPlay, faixa, rot));
    box.appendChild(g);
    let i = i0;
    const ir = (k) => {
      i = k;
      faixa.value = String(k);
      const t = desenha(k);
      rot.textContent = t;
      faixa.setAttribute("aria-valuetext", t);
    };
    pintarBotao = (tocando) => {
      if (!bPlay.isConnected) return;
      bPlay.replaceChildren(el("i", {"data-lucide": tocando ? "pause" : "play"}), el("span", {text: tocando ? "Pausar" : "Reproduzir"}));
      icones();
    };
    bPlay.onclick = () => {
      if (timer) return parar();
      if (i >= n - 1) ir(0);
      pintarBotao(true);
      timer = setInterval(() => {
        ir(i + 1);
        if (i >= n - 1) parar();
      }, ms);
    };
    faixa.oninput = () => {
      if (timer) parar();
      ir(+faixa.value);
    };
    pintarBotao(false);
    ir(i0);
  };

  const montarDias = () => {
    if (est.ref !== ult || est.i == null || est.i >= datas.length) {
      est.ref = ult;
      est.i = datas.length - 1;
    }
    const cache = new Map(),
      pts = (d) => {
        if (!cache.has(d))
          cache.set(
            d,
            curvaDe(d).filter((p) => p.y != null),
          );
        return cache.get(d);
      };
    const todas = datas.flatMap(pts);
    if (!todas.length) return;
    const xDom = d3.extent(todas, (p) => p.x),
      yDom = d3.extent(todas, (p) => p.y),
      ini = datas[0];
    legenda(box, [
      ["Curva na data escolhida", {cor: COR[0]}],
      [`Curva em ${fd(ini)}, a primeira data`, {cor: CINZA, tracejada: true}],
    ]);
    const g = el("div", {class: "grafico"});
    controles(
      g,
      datas.length,
      est.i,
      "Data da curva",
      (k) => {
        est.i = k;
        const d = datas[k];
        linhas(g, {
          ...cfg.linhas,
          xDom,
          yDom,
          marcos: false,
          variacao: false,
          series: [
            {nome: `Em ${fd(ini)}`, cor: CINZA, tracejada: true, pts: pts(ini)},
            {nome: `Em ${fdc(d)}`, cor: COR[0], largura: 2.5, pontos: true, pts: pts(d)},
          ],
        });
        return fd(d);
      },
      Math.max(60, Math.min(400, Math.round(9000 / datas.length))),
    );
  };

  const montarIntra = () => {
    if (!diasIntra.includes(est.dia)) est.dia = diasIntra[diasIntra.length - 1];
    const sel = el("select");
    diasIntra
      .slice()
      .reverse()
      .forEach((z) => sel.add(new Option(fd(z), z)));
    sel.value = est.dia;
    sel.onchange = () => {
      parar();
      est.dia = sel.value;
      est.h = 0;
      montar();
    };
    box.appendChild(el("div", {class: "atalhos"}, el("label", {class: "controle"}, "Pregão", sel)));
    const dia = est.dia,
      horas = intra.horas(dia),
      ref = intra.ref(dia);
    const quadros = horas.map((_, k) => intra.curvaHora(dia, k).filter((p) => p.y != null));
    const todas = [...quadros.flat(), ...(ref.pts || [])];
    if (!horas.length || !todas.length) {
      box.appendChild(el("p", {class: "sub", text: "Sem negócios intradiários registrados neste pregão."}));
      return;
    }
    const xDom = d3.extent(todas, (p) => p.x),
      yDom = d3.extent(todas, (p) => p.y);
    legenda(box, [
      ["Curva no horário (último negócio até ali)", {cor: COR[0]}],
      ...(ref.pts?.length ? [[ref.nome, {cor: CINZA, tracejada: true}]] : []),
    ]);
    const g = el("div", {class: "grafico"});
    if (est.h == null || est.h >= horas.length) est.h = horas.length - 1;
    controles(
      g,
      horas.length,
      est.h,
      "Horário do pregão",
      (k) => {
        est.h = k;
        linhas(g, {
          ...cfg.linhas,
          xDom,
          yDom,
          marcos: false,
          variacao: false,
          series: [
            ...(ref.pts?.length ? [{nome: ref.nome, cor: CINZA, tracejada: true, pts: ref.pts}] : []),
            {nome: `Às ${horas[k]}`, cor: COR[0], largura: 2.5, pontos: true, pts: quadros[k]},
          ],
        });
        return `${fdc(dia)} · ${horas[k]}`;
      },
      Math.max(60, Math.min(250, Math.round(12000 / horas.length))),
    );
    box.appendChild(
      el("p", {
        class: "sub",
        text: "Um quadro a cada 5 minutos, a partir da abertura. Antes do primeiro negócio do dia, o contrato fica fora da curva.",
      }),
    );
  };

  const montar = () => {
    parar();
    box.replaceChildren();
    (est.modo === "intra" && diasIntra.length ? montarIntra : montarDias)();
  };
  montar();
}
