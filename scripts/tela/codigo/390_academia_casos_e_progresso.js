// ---------------------------------------------------------------- estudos de caso
function acGraficoExpectativa(box, x) {
  const area = el("div", {class: "grafico"});
  box.appendChild(area);
  area.appendChild(el("p", {class: "nota", text: "Carregando os dados…"}));
  qlCarregar()
    .then(() => {
      const esp = acSerie(x.esperado),
        real = acSerie(x.realizado);
      if (!esp || !real) {
        vazio(area, "Séries indisponíveis.");
        return;
      }
      const h = x.horizonte || 12,
        pe = [],
        pr = [];
      esp.datas.forEach((k, i) => {
        const k2 = acMesMais(k, h);
        if (esp.valores[i] != null && k2 >= x.desde && k2 <= x.ate) pe.push({x: qlData(k2), y: esp.valores[i]});
      });
      real.datas.forEach((k, i) => {
        if (real.valores[i] != null && k >= x.desde && k <= x.ate) pr.push({x: qlData(k), y: real.valores[i]});
      });
      area.replaceChildren();
      linhas(area, {
        series: [
          {nome: `Esperado ${h} meses antes (${esp.s.nome})`, ...estilo(1), tracejada: true, pts: pe},
          {nome: `Realizado (${real.s.nome})`, ...estilo(0), pts: pr},
        ],
        fx: (d) => d3.utcFormat("%m/%Y")(d),
        fy: (v) => L.format(",.1f")(v) + "%",
        zero: true,
        marcos: false,
        variacao: false,
        H: 280,
        tituloTip: (xv) => fMesAnoT(new Date(xv)),
      });
      legenda(box, [
        [`O que se esperava ${h} meses antes (Focus)`, {...estilo(1), tracejada: true}],
        ["O que aconteceu", estilo(0)],
      ]);
      box.insertBefore(box.lastChild, area);
      box.appendChild(
        el("p", {
          class: "nota",
          text: `Cada ponto da linha tracejada mostra, na data em que a inflação de 12 meses foi apurada, a mediana do Focus registrada ${h} meses antes: era o que o mercado esperava naquela época. ${acFonteNota([x.esperado, x.realizado])}.`,
        }),
      );
    })
    .catch((err) => vazio(area, "Não foi possível carregar os dados (" + err.message + ")."));
}
function acTemas(casos) {
  const m = new Map();
  casos.forEach((x) => {
    const t = x.tema || "Outros";
    if (!m.has(t)) m.set(t, []);
    m.get(t).push(x);
  });
  return m;
}
function acGradeCasos(s, casos) {
  acTemas(casos).forEach((lista, tema) => {
    s.appendChild(el("h3", {class: "ac-tema", text: tema}));
    s.appendChild(
      el(
        "div",
        {class: "ql-estudos"},
        lista.map((x) =>
          el(
            "div",
            {class: "ql-estudo"},
            el("h3", {text: x.titulo}),
            el("p", {text: x.resumo}),
            acLink("Abrir", "casos", {caso: x.id}, "opcao"),
          ),
        ),
      ),
    );
  });
}
function visaoCasos() {
  const casos = ACC.casos || [],
    id = acParam("caso"),
    c = id && acCaso(id);
  if (!casos.length) {
    secao("Estudos de caso", "").appendChild(
      el("p", {class: "nota", text: "Os estudos de caso não foram montados nesta geração do site."}),
    );
    return;
  }
  const s0 = secao("Estudos de caso históricos", "Cada caso separa o que se sabia em cada data do que só ficou claro depois.");
  if (!c) {
    acTexto(s0, ACC.casos_intro || []);
    acGradeCasos(s0, casos);
    return;
  }
  const selC = el("select", {"aria-label": "Escolher outro caso"});
  acTemas(casos).forEach((lista, tema) => {
    const og = el("optgroup", {label: tema});
    lista.forEach((x) => og.appendChild(new Option(x.titulo, x.id)));
    selC.appendChild(og);
  });
  selC.value = c.id;
  selC.onchange = () => acIr("casos", {caso: selC.value});
  s0.appendChild(
    el(
      "div",
      {class: "atalhos ac-casos-nav"},
      el("label", {class: "controle"}, "Outro caso", selC),
      acLink("Todos os casos", "casos", null, "opcao"),
    ),
  );
  const s = secao(c.titulo, c.periodo_texto);
  acTexto(s, c.contexto);
  const st = secao("Linha do tempo – " + c.titulo, "Só o que era público em cada data. Nada aqui usa informação que apareceu depois.");
  tabela(
    st,
    ["Data", "O que aconteceu e o que se sabia"],
    c.linha_do_tempo.map((x) => [x.data_texto, x.evento]),
  );
  if (c.expectativa) {
    const se = secao("O que se esperava – " + c.titulo, c.expectativa.texto);
    acGraficoExpectativa(se, c.expectativa);
  }
  (c.graficos || []).forEach((g) => {
    const sg = secao(g.titulo, g.sub || "Dados públicos da base do site.");
    acGraficoSeries(sg, g);
    if (g.como_ler) explica(sg, g.como_ler, g.por_que || "");
  });
  const sd = secao(
    "O que se soube depois – " + c.titulo,
    "Informações que os agentes não tinham na época. Ajudam a entender o episódio, mas não servem para julgar decisões com o benefício da visão posterior.",
  );
  sd.appendChild(
    el(
      "ul",
      {class: "ac-lista"},
      c.depois.map((x) => el("li", {class: "ac-texto", text: x})),
    ),
  );
  const sl = secao(
    "Lições para análise e investimentos – " + c.titulo,
    "O que o caso ensina, com os limites de tirar regras de um episódio só.",
  );
  sl.appendChild(
    el(
      "ul",
      {class: "ac-lista"},
      c.licoes.map((x) => el("li", {class: "ac-texto", text: x})),
    ),
  );
  if ((c.aulas || []).length)
    sl.appendChild(
      el(
        "div",
        {class: "ac-links"},
        el("span", {text: "Aulas relacionadas: "}),
        c.aulas.filter(acAula).map((x) => acLink(acAula(x).titulo, "academia", {aula: x}, "opcao ac-ir")),
      ),
    );
  if ((c.links || []).length)
    sl.appendChild(
      el(
        "div",
        {class: "ac-links"},
        el("span", {text: "No site: "}),
        c.links.map((l) => acLink(l.rotulo, l.visao, null, "opcao ac-ir")),
      ),
    );
  const sr = secao("Referências – " + c.titulo, "Documentos oficiais e estudos sobre o episódio.");
  sr.appendChild(
    recolhe(
      "Ver as referências",
      el(
        "ul",
        {class: "ac-ref"},
        c.referencias.map((r) => el("li", {text: r})),
      ),
    ),
  );
}
// ---------------------------------------------------------------- progresso e revisão
function visaoProgresso() {
  AC_ST = acLer();
  const s = secao(
    "Seu progresso na Academia",
    "Fica salvo só neste navegador. Em outro aparelho ou navegador, o progresso começa do zero.",
  );
  const linhasT = (ACC.trilhas || []).map((t) => {
    const as = acAulas().filter((a) => a.trilha === t.id);
    const st = as.map(acSituacao);
    const nEx = d3.sum(st, (x) => x.n),
      ok = d3.sum(st, (x) => x.ok),
      feitos = d3.sum(st, (x) => x.feitos);
    return [t.nome, `${st.filter((x) => x.lida).length} de ${as.length}`, `${feitos} de ${nEx}`, nEx ? acPct((ok / nEx) * 100, 0) : "–"];
  });
  tabela(s, ["Trilha", "Aulas lidas", "Exercícios respondidos", "Exercícios certos"], linhasT);
  const sr = secao(
    "Conceitos para revisar",
    "Exercícios em que você mais errou ou cuja última resposta foi errada, do mais difícil para o mais fácil.",
  );
  const difs = Object.entries(AC_ST.resp)
    .map(([k, r]) => {
      const [id, i] = k.split(":");
      const a = acAula(id);
      return a && a.exercicios[+i] ? {a, i: +i, r} : null;
    })
    .filter((x) => x && (x.r.erros > 0 || !x.r.ok))
    .sort((x, y) => y.r.erros - x.r.erros || x.r.ok - y.r.ok);
  if (!difs.length)
    sr.appendChild(
      el("p", {class: "nota", text: "Nenhum erro registrado ainda. Responda os exercícios das aulas para montar sua lista de revisão."}),
    );
  else
    tabela(
      sr,
      ["Aula", "Exercício", "Erros", "Última resposta", ""],
      difs
        .slice(0, 30)
        .map((x) => [
          x.a.titulo,
          x.a.exercicios[x.i].pergunta.slice(0, 90) + (x.a.exercicios[x.i].pergunta.length > 90 ? "…" : ""),
          String(x.r.erros),
          x.r.ok ? "certa" : "errada",
          acLink("Revisar", "academia", {aula: x.a.id}),
        ]),
    );
  const termos = new Map();
  difs.forEach((x) => (x.a.termos || []).forEach((t) => termos.set(t, (termos.get(t) || 0) + x.r.erros)));
  if (termos.size)
    sr.appendChild(
      el(
        "p",
        {class: "ac-texto"},
        el("b", {text: "Termos ligados aos erros: "}),
        [...termos]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map(([t]) => t)
          .join(", ") + ".",
      ),
    );
  const sa = secao("Guardar ou apagar o progresso", "O arquivo baixado tem só as aulas lidas e as respostas dos exercícios.");
  const bBaixar = el("button", {type: "button", class: "opcao", text: "Baixar progresso (JSON)"}),
    bApagar = el("button", {type: "button", class: "opcao", text: "Apagar progresso"});
  bBaixar.onclick = () => {
    baixar(
      "academia-progresso.json",
      new Blob([JSON.stringify({academia: 1, gerado: new Date().toISOString(), ...AC_ST}, null, 2)], {type: "application/json"}),
    );
    aviso("Progresso baixado.");
  };
  let conf = false;
  bApagar.onclick = () => {
    if (!conf) {
      conf = true;
      bApagar.textContent = "Confirmar: apagar tudo";
      return;
    }
    AC_ST = {lidas: {}, resp: {}};
    try {
      localStorage.removeItem(AC_CHAVE);
    } catch (e) {
      /* nada */
    }
    aviso("Progresso apagado.");
    render();
  };
  sa.appendChild(el("div", {class: "atalhos"}, bBaixar, bApagar));
}
