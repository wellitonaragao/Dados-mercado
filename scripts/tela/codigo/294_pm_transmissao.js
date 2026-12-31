// ---------------- aba Política monetária: regra de Taylor, transmissão e estudos

// Regra de Taylor, com pesos que o leitor muda.
function pmTaylorInterativa({est}) {
  // ---------------------------------------------------------- 7. Taylor interativa
  const TY = tabObj(MC.taylor),
    PT = (MC.taylor || {}).parametros || {};
  if (!TY.length) return;
  const s15 = secao(
    "Regra de Taylor: a Selic contra o que a regra pede",
    "Escolha o juro neutro, o peso da inflação, o peso do hiato e a fonte do hiato. Selic pela regra = (1 + neutro) × (1 + inflação esperada) − 1 + peso da inflação × (inflação esperada − meta) + peso do hiato × hiato. Inflação esperada = Focus 12 meses; meta = centro do ano; hiato pelo filtro HP do IBC-Br ou o do último Relatório de Política Monetária.",
  );
  if (est.neutro == null) {
    est.neutro = PT.juro_neutro_real || 5;
    est.pinf = PT.peso_inflacao || 0.5;
    est.phi = PT.peso_hiato || 0.5;
  }
  const box = el("div", {class: "sim-campos"});
  box.append(
    campoNum("Juro neutro real (% a.a.)", "pm-neutro", 2, 9, 0.1, est.neutro, (v) => {
      est.neutro = v;
      des15();
    }),
    campoNum("Peso da inflação", "pm-pinf", 0, 2, 0.1, est.pinf, (v) => {
      est.pinf = v;
      des15();
    }),
    campoNum("Peso do hiato", "pm-phi", 0, 2, 0.1, est.phi, (v) => {
      est.phi = v;
      des15();
    }),
  );
  s15.appendChild(box);
  selectEm(
    s15,
    "Hiato",
    [
      ["hp", "Filtro HP do IBC-Br"],
      ["bc", "Banco Central (RPM)"],
    ],
    est.fonteHiato,
    (v) => {
      est.fonteHiato = v;
      des15();
    },
  );
  const lei15 = el("div"),
    leg15 = el("div"),
    g15 = el("div", {class: "grafico"});
  s15.append(lei15, leg15, g15);
  const regra = (r) => {
    const h = est.fonteHiato === "bc" ? r.hiato_bc : r.hiato;
    if (r.focus12 == null || r.meta == null || h == null) return null;
    return ((1 + est.neutro / 100) * (1 + r.focus12 / 100) - 1) * 100 + est.pinf * (r.focus12 - r.meta) + est.phi * h;
  };
  const des15 = () => {
    const ser = [
      {
        nome: "Selic meta",
        cor: COR[0],
        largura: 2.5,
        pts: TY.filter((r) => r.selic != null).map((r) => ({x: pData(r.data), y: r.selic})),
      },
      {
        nome: "Selic pela regra (seus parâmetros)",
        cor: COR[1],
        pts: TY.map((r) => ({x: pData(r.data), y: regra(r)})).filter((p) => p.y != null),
      },
    ];
    leg15.replaceChildren();
    legenda(
      leg15,
      ser.map((o) => [o.nome, o]),
    );
    linhas(g15, {
      fx: d3.utcFormat("%Y"),
      fy: f1,
      fTip: (v) => f2(v) + "%",
      aria: "Regra de Taylor",
      series: ser,
      H: 300,
      ticks: ticksAnos(TY[0].data, TY[TY.length - 1].data),
      tituloTip: (xv) => mesAno(new Date(xv).toISOString().slice(0, 10)),
    });
    const u = TY.filter((r) => regra(r) != null && r.selic != null).pop();
    lei15.replaceChildren(
      u
        ? el(
            "div",
            {class: "leitura"},
            el("b", {text: "Leitura com seus parâmetros: "}),
            `em ${mesAno(u.data)}, a regra dá ${pmPct(regra(u))} contra Selic de ${pmPct(u.selic)} (${pmPP(u.selic - regra(u))}). Inflação esperada ${pmPct(u.focus12)}, meta ${pmPct(u.meta, 2)}, hiato ${est.fonteHiato === "bc" ? "do BC" : "HP"} de ${L.format("+.1f")(est.fonteHiato === "bc" ? u.hiato_bc : u.hiato)}%.`,
          )
        : el("div", {class: "leitura", text: "Sem o hiato escolhido para os meses recentes."}),
    );
  };
  des15();
  s15.appendChild(el("h3", {class: "resumo-tit", text: "Hiato do produto usado na regra (% do potencial)"}));
  const hiatos = [
    {nome: "Filtro HP do IBC-Br", cor: COR[0], pts: TY.filter((r) => r.hiato != null).map((r) => ({x: pData(r.data), y: r.hiato}))},
    {nome: "Banco Central (RPM)", cor: COR[3], pts: TY.filter((r) => r.hiato_bc != null).map((r) => ({x: pData(r.data), y: r.hiato_bc}))},
  ];
  legenda(
    s15,
    hiatos.map((o) => [o.nome, o]),
  );
  pmLinhas(areaGrafico(s15), hiatos, {aria: "Hiato do produto", H: 200, fTip: (v) => f1(v) + "%", zero: true});
  s15.appendChild(
    el("p", {
      class: "nota",
      text: "A regra não é previsão da decisão do Copom: o Banco Central olha um conjunto maior de informações (balanço de riscos, câmbio, fiscal, expectativas de prazo longo) e não segue fórmula. Taylor (1993) propôs a regra para descrever, de forma aproximada, o comportamento do Fed; os pesos de 0,5 são os da proposta original.",
    }),
  );
  explica(
    s15,
    "mexa no neutro e veja quanto a regra se desloca: cada ponto de neutro move a regra em cerca de um ponto. Peso maior na inflação deixa a regra mais dura quando as expectativas estão acima da meta.",
    "testar a sensibilidade evita conclusões fortes com base em um único número. Se a Selic fica acima da regra mesmo com parâmetros conservadores, há espaço para cortes quando as expectativas cederem.",
  );
}

// Mecanismos de transmissão: diagrama interativo.
function pmTransmissao({est}) {
  // ---------------------------------------------------------- 8. transmissão (diagrama)
  const TR = PM.transmissao || {};
  if ((TR.nos || []).length) {
    const s16 = secao(
      "Mecanismos de transmissão: diagrama interativo",
      "Caminhos pelos quais uma mudança da Selic chega à economia e à inflação. Clique (ou use Tab e Enter) em um quadro para ver as ligações que saem dele, com o sentido esperado e as condições em que o efeito vale.",
    );
    const W = 900,
      H = 330,
      cx = el("div", {class: "pm-diag tabela-wrap"}),
      info = el("div", {class: "pm-diag-info", "aria-live": "polite"});
    s16.append(cx, info);
    const svg = d3
      .select(cx)
      .append("svg")
      .attr("viewBox", `0 0 ${W} ${H}`)
      .attr("role", "group")
      .attr("aria-label", "Diagrama de transmissão da política monetária");
    svg
      .append("defs")
      .append("marker")
      .attr("id", "pm-seta")
      .attr("viewBox", "0 0 10 10")
      .attr("refX", 9)
      .attr("refY", 5)
      .attr("markerWidth", 7)
      .attr("markerHeight", 7)
      .attr("orient", "auto")
      .append("path")
      .attr("d", "M0,0L10,5L0,10z")
      .attr("fill", "currentColor");
    const mx = d3.max(TR.nos, (n) => n.x) || 1,
      my = d3.max(TR.nos, (n) => n.y) || 1,
      bw = 160,
      bh = 46;
    const P = new Map(
      TR.nos.map((n) => [
        n.id,
        Object.assign({}, n, {x: (bw / 2 + 8 + (n.x * (W - bw - 16)) / mx) / W, y: (bh / 2 + 8 + (n.y * (H - bh - 16)) / my) / H}),
      ]),
    );
    const quebra = (t) => {
      if (t.length <= 20) return [t];
      const ws = t.split(" ");
      let best = 1,
        dif = 1e9;
      for (let i = 1; i < ws.length; i++) {
        const a = ws.slice(0, i).join(" ").length,
          b = ws.slice(i).join(" ").length;
        if (Math.abs(a - b) < dif) {
          dif = Math.abs(a - b);
          best = i;
        }
      }
      return [ws.slice(0, best).join(" "), ws.slice(best).join(" ")];
    };
    const lig = svg
      .append("g")
      .selectAll("line")
      .data(TR.ligacoes)
      .join("line")
      .attr("class", "pm-lig")
      .attr("x1", (l) => P.get(l.de).x * W)
      .attr("y1", (l) => P.get(l.de).y * H)
      .attr("x2", (l) => {
        const a = P.get(l.de),
          b = P.get(l.para),
          dx = (b.x - a.x) * W,
          dy = (b.y - a.y) * H,
          k = Math.max(Math.abs(dx) / (bw / 2 + 6), Math.abs(dy) / (bh / 2 + 6));
        return b.x * W - dx / k;
      })
      .attr("y2", (l) => {
        const a = P.get(l.de),
          b = P.get(l.para),
          dx = (b.x - a.x) * W,
          dy = (b.y - a.y) * H,
          k = Math.max(Math.abs(dx) / (bw / 2 + 6), Math.abs(dy) / (bh / 2 + 6));
        return b.y * H - dy / k;
      })
      .attr("marker-end", "url(#pm-seta)");
    const nos = svg
      .append("g")
      .selectAll("g")
      .data([...P.values()])
      .join("g")
      .attr("class", "pm-no")
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("aria-label", (n) => n.titulo)
      .attr("transform", (n) => `translate(${n.x * W - bw / 2},${n.y * H - bh / 2})`);
    nos.append("rect").attr("width", bw).attr("height", bh).attr("rx", 8);
    nos
      .append("text")
      .attr("text-anchor", "middle")
      .each(function (n) {
        const ls = quebra(n.titulo),
          t = d3.select(this);
        ls.forEach((x, i) =>
          t
            .append("tspan")
            .attr("x", bw / 2)
            .attr("y", bh / 2 + 4 + (i - (ls.length - 1) / 2) * 14)
            .text(x),
        );
      });
    const escolher = (id) => {
      est.no = id;
      const n = P.get(id),
        sai = TR.ligacoes.filter((l) => l.de === id);
      nos.classed("ativo", (o) => o.id === id);
      lig.classed("ativa", (l) => l.de === id).classed("apagada", (l) => l.de !== id);
      const chega = TR.ligacoes.filter((l) => l.para === id).map((l) => P.get(l.de).titulo);
      info.replaceChildren(
        el("h3", {text: n.titulo}),
        chega.length ? el("p", {class: "nota", text: "Recebe efeito de: " + chega.join(", ") + "."}) : el("span"),
        ...sai.map((l) =>
          el(
            "p",
            {},
            el("b", {
              text: `→ ${P.get(l.para).titulo} (${l.sinal === "+" ? "sobe" : l.sinal === "−" || l.sinal === "-" ? "cai" : l.sinal} numa alta da Selic): `,
            }),
            l.texto,
            l.condicao ? el("span", {class: "nota", text: ` Vale quando: ${l.condicao}`}) : null,
          ),
        ),
        sai.length ? el("span") : el("p", {class: "nota", text: "Este é um ponto de chegada do diagrama."}),
      );
    };
    nos
      .on("click", (ev, n) => escolher(n.id))
      .on("keydown", (ev, n) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          escolher(n.id);
        }
      });
    escolher(P.has(est.no) ? est.no : TR.nos[0].id);
    s16.appendChild(el("p", {class: "sub", text: "Sentido indicado para uma alta da Selic; num corte, os sinais se invertem."}));
    if (TR._sobre) s16.appendChild(el("p", {class: "nota", text: TR._sobre}));
    explica(
      s16,
      "as setas mostram o sentido esperado de cada ligação quando a Selic sobe (o contrário vale para cortes). Os efeitos chegam com defasagens diferentes: câmbio e preços de ativos em dias; crédito em meses; atividade e inflação em trimestres.",
      "entender os canais ajuda a ler por que o mercado reage a uma decisão antes de ela mudar a economia, e por que a inflação demora a responder.",
    );
  }
}

// O que aconteceu nos ciclos anteriores.
function pmEstudoCiclos({est}) {
  // ---------------------------------------------------------- 9. ciclos: estudo de eventos
  const EC = PM.estudo_ciclos || {};
  if (!(EC.ciclos || []).length) return;
  const NV = {
    taxa_credito: "Taxa média do crédito (p.p.)",
    spread: "Spread do crédito (p.p.)",
    concessoes: "Concessões em 12 meses (variação em 12 meses, p.p.)",
    ibc: "IBC-Br (variação em 12 meses, p.p.)",
    ipca12m: "IPCA em 12 meses (p.p.)",
    inadimplencia: "Inadimplência (p.p.)",
    ptax: "Dólar PTAX (variação em 12 meses, p.p.)",
  };
  const s17 = secao(
    "Ciclos passados: o que aconteceu depois",
    `Variação de cada indicador desde o mês anterior ao início de cada ciclo com pelo menos 3 decisões (mês 0 = mês da primeira decisão), de 6 meses antes a ${EC.horizonte[EC.horizonte.length - 1]} meses depois, para ${EC.ciclos.length} ciclos desde 2003. Linhas grossas: média dos ciclos de alta e de corte (só nos meses com pelo menos dois ciclos).`,
  );
  if (!EC.variaveis.includes(est.var)) est.var = EC.variaveis[0];
  selectEm(
    s17,
    "Indicador",
    EC.variaveis.map((k) => [k, NV[k] || k]),
    est.var,
    (v) => {
      est.var = v;
      des17();
    },
  );
  const leg17 = el("div"),
    g17 = el("div", {class: "grafico"});
  s17.append(leg17, g17);
  const des17 = () => {
    const ser = EC.ciclos.map((c) => ({
      nome: `${c.direcao === "alta" ? "Alta" : "Corte"} desde ${mesAno(c.inicio)}`,
      cor: c.direcao === "alta" ? "#D9694A" : "#4A86C8",
      largura: 1,
      pontilhada: true,
      pts: EC.horizonte.map((h, i) => ({x: h, y: c.trilhas[est.var][i]})).filter((p) => p.y != null),
    }));
    ["alta", "corte"].forEach((dd) => {
      const m = ((EC.medias || {})[dd] || {})[est.var];
      if (m)
        ser.push({
          nome: `Média dos ciclos de ${dd}`,
          cor: dd === "alta" ? "#B43938" : "#103B60",
          largura: 3,
          pts: EC.horizonte.map((h, i) => ({x: h, y: m[i]})).filter((p) => p.y != null),
        });
    });
    leg17.replaceChildren();
    legenda(
      leg17,
      ser.filter((o) => o.largura === 3).map((o) => [o.nome, o]),
    );
    linhas(g17, {
      tipoX: "linear",
      fx: L.format("+d"),
      fy: f1,
      fTip: (v) => fPMs(v),
      aria: "Indicadores em torno do início dos ciclos",
      series: ser,
      H: 320,
      zero: "sempre",
      destaque: 0,
      rotX: "Meses desde o início",
      tituloTip: (xv) => `Mês ${xv > 0 ? "+" : ""}${xv} do ciclo`,
    });
  };
  des17();
  s17.appendChild(
    el("p", {
      class: "nota",
      text: "Estudo descritivo: mostra o que aconteceu depois do início dos ciclos, mas não isola o efeito dos juros (no mesmo período agiram choques externos, política fiscal, pandemia). Com poucos ciclos, a média é sensível a cada episódio.",
    }),
  );
  explica(
    s17,
    "escolha um indicador e compare as linhas finas (cada ciclo) com a média. Nos ciclos de alta, a taxa do crédito costuma subir logo; concessões e atividade desaceleram depois de alguns meses; a inflação reage mais tarde.",
    "ajuda a calibrar o tempo dos efeitos da política monetária, tema central para quem decide quando alongar ou encurtar a carteira de renda fixa.",
  );
}

// Política monetária e os investimentos.
function pmImpactos({}) {
  // ---------------------------------------------------------- 10. impactos nos investimentos
  const IM = PM.impactos || {};
  if (!(IM.linhas || []).length) return;
  const s18 = secao(
    "Política monetária e os investimentos",
    "Efeitos esperados de cada movimento da política monetária sobre as classes de ativos, com as condições em que costumam valer e os limites da leitura. Relações qualitativas, apoiadas na literatura e na experiência de mercado; não são previsão nem recomendação.",
  );
  // painel interativo (pedido de 18/12/2026): escolhe o movimento e vê o efeito em cada classe em cartões, sem a tabela larga com rolagem lateral
  const estI = ESTADO.pmImp || (ESTADO.pmImp = {i: "0"});
  if (!IM.linhas[+estI.i]) estI.i = "0";
  if (IM._sobre) s18.appendChild(el("p", {class: "nota pm-aviso", text: IM._sobre}));
  const caixaI = el("div", {class: "pm-imp", "aria-live": "polite"});
  const CLASSES = [
    ["renda_fixa", "Renda fixa", "landmark"],
    ["renda_variavel", "Ações", "line-chart"],
    ["credito", "Crédito privado", "building-2"],
    ["cambio", "Câmbio", "repeat"],
  ];
  const desI = () => {
    const r = IM.linhas[+estI.i];
    caixaI.replaceChildren(
      el("p", {class: "pm-mov"}, el("span", {class: "q", text: "Se acontecer: "}), el("b", {text: r.indicador})),
      el(
        "div",
        {class: "pm-cards"},
        ...CLASSES.map(([k, t, ic]) =>
          el("div", {class: "pm-card"}, el("h4", {}, el("i", {"data-lucide": ic}), t), el("p", {text: r[k] || "–"})),
        ),
      ),
      r.condicoes ? el("p", {class: "pm-cond"}, el("b", {text: "Condições e limites: "}), r.condicoes) : null,
    );
    icones();
  };
  s18.appendChild(
    el(
      "div",
      {class: "atalhos pm-escolha"},
      el("span", {text: "Movimento:"}),
      grupoOpcoes(
        IM.linhas.map((r, k) => [String(k), r.indicador]),
        estI.i,
        (v) => {
          estI.i = v;
          desI();
        },
      ),
    ),
  );
  s18.appendChild(caixaI);
  desI();
  explica(
    s18,
    'escolha um movimento e leia cada cartão como "se acontecer isto, o efeito mais comum nesta classe é aquilo", desde que as condições e limites abaixo dos cartões valham. Os efeitos podem se inverter se o movimento vier junto com piora fiscal ou choque externo.',
    "é a ponte entre o monitor desta aba e a carteira: Selic, expectativas e tom do Copom ajudam a decidir entre pós-fixado, prefixado, IPCA+, bolsa e crédito.",
  );
}

// Entenda a política monetária.
function pmEntenda({}) {
  // ---------------------------------------------------------- 11. educação
  if (!(PM.entenda || []).length) return;
  const sEd = secao("Entenda a política monetária", "Dez conceitos para ler esta aba. Abra cada um para ver a explicação e um exemplo.");
  PM.entenda.forEach((t) =>
    sEd.appendChild(
      el(
        "details",
        {class: "explica"},
        el("summary", {}, el("i", {"data-lucide": "book-open"}), t.titulo),
        el("p", {text: t.texto}),
        t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
      ),
    ),
  );
  if ((PM.referencias || []).length)
    sEd.appendChild(
      recolhe(
        "Ver as referências",
        el(
          "ul",
          {},
          ...PM.referencias.map((r) => {
            const m = /^(.*?)\s*(https:\/\/\S+)$/.exec(r);
            return el("li", {}, m ? m[1] + " " : r, m ? el("a", {href: m[2], target: "_blank", rel: "noopener", text: m[2]}) : null);
          }),
        ),
      ),
    );
}
