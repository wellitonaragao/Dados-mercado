// O que mais de uma seção desta aba usa.
function cenarioComum() {
  const R = CEN.resumo || {},
    N = CEN.numeros || {},
    LT = CEN.leituras || [];
  palcoSelic(D.selic_traj || {}); // abertura da Selic preservada como está (pedido de 16/12/2026)
  // página inicial desde 16/12/2026: quadro de cotações, resumo em três níveis e notícias um embaixo do outro; depois as curvas 2x2
  const g1 = el("div", {class: "ini-grade"});
  conteudo.appendChild(g1);
  numerosDia(N, g1);
  resumoNiveis(R, g1);
  ultimasNoticias(g1);
  const g2 = el("div", {class: "ini-grade", id: "ini-grade-b"});
  conteudo.appendChild(g2);
  visaoGeral();
  return {R, N, LT};
}

function visaoCenario() {
  const comum = cenarioComum();
  cenarioProximaReuniao(comum);
  cenarioRegioes(comum);
  cenarioCalendario(comum);
  cenarioRiscos(comum);
  cenarioLeituras(comum);
}

// Próxima reunião do Fed e do Copom: o que o mercado precifica.
function cenarioProximaReuniao({R}) {
  if ((JP.fed || []).length || (JP.copom || []).length) {
    const sj = el("section", {class: "bloco"});
    conteudo.appendChild(sj);
    sj.appendChild(el("h2", {text: "Próximas decisões de juros: o que o mercado aposta"}));
    sj.appendChild(
      el("p", {
        class: "sub",
        text: "Copom: opções digitais de Copom da B3. Fed: contratos futuros de Fed Funds (CBOT, via Yahoo), pelo método do CME FedWatch. Cores: verde = corte, cinza = manutenção, vermelho = alta.",
      }),
    );
    const fr = [frasePrincipal((JP.copom || [])[0], "Copom"), frasePrincipal((JP.fed || [])[0], "Fed")].filter(Boolean).join(" ");
    if (fr) leitura(sj, fr);
    const cols = el("div", {class: "duas-col"});
    sj.appendChild(cols);
    const a = el("div"),
      b = el("div");
    cols.appendChild(a);
    cols.appendChild(b);
    barrasProb(a, (JP.copom || []).slice(0, 4), "Copom (Selic)");
    barrasProb(b, (JP.fed || []).slice(0, 5), "Fed (Fed Funds)");
    explica(
      sj,
      "cada barra é uma reunião e cada pedaço da barra é uma decisão possível, do tamanho da chance que o mercado atribui a ela (verde = corte, cinza = manutenção, vermelho = alta). À direita, a variação esperada: a média das decisões pesada pelas chances, em pontos-base (25 bps = 0,25 ponto). No Copom, a chance vem do preço das opções digitais da B3, que pagam R$ 1 se a decisão acontecer: uma opção a R$ 0,70 equivale a 70% de chance. No Fed, vem dos contratos futuros de Fed Funds, como no FedWatch da CME.",
      "a Selic e os Fed Funds definem quanto rende o caixa e mexem no preço de prefixados, NTN-B, bolsa e dólar. Quando a chance de uma decisão muda muito em poucos dias, o mercado está reagindo a uma notícia (inflação, fala do banco central, fiscal). Opções pouco negociadas podem ter preço velho: o histórico abaixo mostra como a aposta mudou dia a dia.",
    );
    if (MC.copom_prob) copomOpcoes(sj, HOJE_PAG, false);
  }
  desenharEventos(R);
}

// Cada região: números, texto e notícias.
function cenarioRegioes({R, N, LT}) {
  conteudo.appendChild(
    el(
      "div",
      {class: "leg-setas"},
      "A seta mostra para onde o tema vai; a cor, o efeito na economia e nos mercados:",
      ...[
        ["bom", "verde = bom"],
        ["ruim", "vermelho = ruim"],
        ["atencao", "laranja = atenção"],
        ["", "cinza = neutro"],
      ].map(([c, t]) =>
        el(
          "span",
          {class: "tema leg", style: "display:inline-flex;border:0;gap:6px;align-items:center"},
          el("span", {class: "ic " + c, style: "width:22px;height:22px"}, el("i", {"data-lucide": "trending-up"})),
          t,
        ),
      ),
    ),
  );
  const grade = el("div", {class: "regioes"});
  conteudo.appendChild(grade);
  const SETA = {alta: "↑", baixa: "↓", estavel: "→", misto: "↕"};
  const SINAIS = {
    brasil: (N.brasil || []).find((n) => n.rot === "Sinais de recessão"),
    eua: (N.eua || []).find((n) => n.rot === "Sinais de recessão"),
  };
  REGIOES.forEach(([id, nome]) => {
    const f = (R.focos || []).find((x) => x.id === id) || {};
    const sec = el("section", {class: "bloco regiao", id: "regiao-" + id});
    grade.appendChild(sec);
    const sn = SINAIS[id];
    sec.appendChild(
      el(
        "h2",
        {},
        el("span", {text: nome}),
        sn
          ? el(
              "a",
              {
                class: "pill " + (+sn.val[0] >= 3 ? "amarelo" : "verde"),
                href: id === "eua" ? "exterior.html?sec=termometro-eua#exterior" : "atividade.html?sec=termometro-brasil#atividade",
                title: "Ver todos os sinais do termômetro de recessão",
              },
              `recessão: ${sn.val} sinais`,
              el("i", {"data-lucide": "arrow-up-right"}),
            )
          : null,
      ),
    );
    if (f.manchete) sec.appendChild(el("p", {class: "manchete", text: f.manchete}));
    const nums = (N[id] || []).filter((n) => n.rot !== "Sinais de recessão");
    if (nums.length)
      sec.appendChild(
        el(
          "div",
          {class: "regiao-num"},
          nums.map((n) =>
            el(
              "div",
              {},
              el("span", {class: "rot", text: n.rot}),
              el("strong", {}, ...comUnidade(n.val)),
              el("span", {
                class: "var",
                title: n.fonte ? "Fonte: " + n.fonte : "",
                text: [n.var, dataNumero(n.data)].filter(Boolean).join(" · "),
              }),
            ),
          ),
        ),
      );
    const fontesNum = [...new Set(nums.map((n) => n.fonte).filter(Boolean))];
    if (fontesNum.length) sec.appendChild(el("p", {class: "regiao-fontes", text: "Fontes: " + fontesNum.join(", ")}));
    // cada tema abre com o nome, a direção e a primeira frase; o resto do texto e as fontes aparecem ao clicar (21/12/2026)
    const abertos = () => [...sec.querySelectorAll("details.tema")];
    if ((f.temas || []).length > 1) {
      const b = el("button", {type: "button", class: "link-botao", text: "Abrir todos"});
      b.onclick = () => {
        const abrir = abertos().some((x) => !x.open);
        abertos().forEach((x) => {
          x.open = abrir;
        });
      };
      sec.addEventListener(
        "toggle",
        () => {
          b.textContent = abertos().some((x) => !x.open) ? "Abrir todos" : "Fechar todos";
        },
        true,
      );
      sec.appendChild(el("div", {class: "tema-cab"}, el("span", {text: `${f.temas.length} temas`}), b));
    }
    (f.temas || []).forEach((t) => {
      const av = AVAL[t.avaliacao] ? t.avaliacao : "",
        [ini, resto] = primeiraFrase(String(t.texto || "").trim());
      const ic = el(
        "span",
        {class: "ic " + av, title: [DIRECAO[t.direcao], AVAL[av]].filter(Boolean).join(" – ")},
        el("i", {"data-lucide": ICONE_DIR[t.direcao] || "minus"}),
      );
      sec.appendChild(
        el(
          "details",
          {class: "tema"},
          el(
            "summary",
            {},
            ic,
            el(
              "span",
              {class: "tema-ini"},
              el("span", {class: "nome", text: t.tema}),
              DIRECAO[t.direcao]
                ? el("span", {class: "dir " + av, text: DIRECAO[t.direcao].replace(/^\S+ /, "") + (AVAL[av] ? " – " + AVAL[av] : "")})
                : null,
              el("span", {class: "tema-1a", text: ini}),
            ),
            el("i", {"data-lucide": "chevron-down", class: "seta"}),
          ),
          el(
            "div",
            {class: "tema-mais"},
            resto ? el("p", {text: resto}) : null,
            (t.fontes || []).length
              ? el(
                  "div",
                  {class: "fontes"},
                  "Fontes: ",
                  t.fontes.map((x) => linkExt(x.link, x.nome || x.titulo)),
                )
              : null,
          ),
        ),
      );
    });
    const lr = LT.filter((r) => r[2] === FOCO_LEIT[id]).slice(0, 6);
    if (lr.length)
      sec.appendChild(
        el(
          "details",
          {style: "margin-top:6px"},
          el("summary", {class: "resumo-link", text: `Últimas publicações (${lr.length})`}),
          el(
            "ul",
            {class: "lista-leituras"},
            lr.map((r) => el("li", {}, el("span", {class: "q", text: `${fd(r[0])} · ${r[1]}`}), linkExt(r[4], r[3]))),
          ),
        ),
      );
  });
  conteudo.appendChild(el("div", {style: "height:18px"}));
}

// Calendário econômico da semana.
function cenarioCalendario({}) {
  if (!(CALE.semana || []).length) return;
  const sc = el("section", {class: "bloco", id: "calendario-da-semana"});
  conteudo.appendChild(sc);
  sc.appendChild(el("h2", {text: "Calendário da semana"}));
  sc.appendChild(
    el("p", {
      class: "sub",
      text: `Principais divulgações de EUA, Europa, China, Japão e Brasil: dos últimos 3 dias úteis aos próximos 7 dias. Consenso = mediana das previsões do mercado (no IPCA, a mediana do Focus para o mês). ${FUSO_NOTA} Fontes: ${CALE.fonte}; datas oficiais do IBGE, do Banco Central e do Fed.`,
    }),
  );
  explica(
    sc,
    "compare o resultado com o consenso. A surpresa é resultado menos consenso; verde quando é boa notícia para a economia (atividade mais forte, inflação ou desemprego menores) e vermelho quando é má.",
    "surpresas mexem com juros, dólar e bolsa no mesmo dia; uma sequência delas muda as apostas sobre os próximos passos dos bancos centrais.",
  );
  const est = ESTADO.calsem || (ESTADO.calsem = {f: "Todos"});
  const box = el("div");
  const PAISES_CAL = ["Todos", "EUA", "Zona do Euro", "Alemanha", "China", "Brasil", "Reino Unido", "Japão"].filter(
    (p) => p === "Todos" || CALE.semana.some((r) => r[1] === p),
  );
  // abre com 3 dias (o último dia útil antes de hoje, hoje e o seguinte); "Ver todos os dias" mostra a janela inteira
  const pinta = () => {
    box.replaceChildren();
    const rows = CALE.semana.filter((r) => est.f === "Todos" || r[1] === est.f);
    const dias = [...new Set(rows.map((r) => r[0].slice(0, 10)))].sort();
    let ix = dias.findIndex((d) => d >= HOJE_PAG);
    if (ix < 0) ix = Math.max(0, dias.length - 2);
    const vis = new Set(dias.slice(Math.max(0, ix - 1), Math.max(0, ix - 1) + 3));
    tabelaCalendario(box, est.todos ? rows : rows.filter((r) => vis.has(r[0].slice(0, 10))));
    if (dias.length > vis.size) {
      const bt = el(
        "button",
        {type: "button", class: "opcao", "aria-expanded": est.todos ? "true" : "false"},
        el("i", {"data-lucide": est.todos ? "chevron-up" : "chevron-down", "aria-hidden": "true"}),
        est.todos ? "Mostrar só os dias próximos" : `Ver todos os dias (${dias.length})`,
      );
      bt.onclick = () => {
        est.todos = !est.todos;
        pinta();
        icones();
      };
      box.appendChild(el("div", {class: "atalhos", style: "margin-top:8px"}, bt));
    }
  };
  sc.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      grupoOpcoes(
        PAISES_CAL.map((p) => [p, p]),
        est.f,
        (v) => {
          est.f = v;
          pinta();
        },
      ),
    ),
  );
  sc.appendChild(box);
  pinta();
  if ((CALE.agenda || []).length) {
    sc.appendChild(el("h3", {class: "resumo-tit", text: "Próximas datas oficiais"}));
    sc.appendChild(
      el("p", {
        class: "sub",
        text: "Reuniões do Copom e do Fed e divulgações do IBGE. As datas do Copom marcadas como estimadas seguem o calendário do ano anterior até o Banco Central publicar o novo.",
      }),
    );
    tabela(
      sc,
      ["Data", "Evento", "País"],
      CALE.agenda.map((r) => [fd(r[0]), r[1], r[2]]),
    );
  }
}

// Riscos para acompanhar.
function cenarioRiscos({R}) {
  if (!(R.riscos || []).length) return;
  const sec = el("section", {class: "bloco"});
  conteudo.appendChild(sec);
  if ((R.riscos || []).length) {
    sec.appendChild(el("h2", {text: "Riscos a acompanhar"}));
    sec.appendChild(
      el(
        "ul",
        {},
        R.riscos.map((r) =>
          el(
            "li",
            {style: "margin:4px 0"},
            typeof r === "string" ? r : [r.texto, r.link ? " " : null, r.link ? linkExt(r.link, "(fonte)") : null],
          ),
        ),
      ),
    );
  }
}

// Leituras recentes.
function cenarioLeituras({LT}) {
  if (!LT.length) return;
  const sec = el("section", {class: "bloco"});
  conteudo.appendChild(sec);
  const det = el("details", {});
  sec.appendChild(det);
  det.appendChild(
    el(
      "summary",
      {style: "list-style:none"},
      el("h2", {style: "display:inline", text: `Tudo o que foi publicado nos últimos 30 dias (${LT.length})`}),
      el("span", {class: "sub", style: "margin-left:10px", text: "clique para abrir"}),
    ),
  );
  det.appendChild(
    el("p", {
      class: "sub",
      text: "Lista montada todo dia pelo robô da página: Blog do IBRE (FGV), Carta de Conjuntura do Ipea, atas e comunicados do Copom, Fed (decisões e discursos), Liberty Street Economics (Fed de Nova York), BCE, discursos de bancos centrais reunidos pelo BIS e as manchetes de macro de Valor, Folha, Estadão, InfoMoney e g1.",
    }),
  );
  const est = ESTADO.cen || (ESTADO.cen = {f: "Todos"});
  const box = el("div");
  const desenha = () => {
    box.replaceChildren(
      el(
        "ul",
        {class: "lista-leituras"},
        LT.filter((r) => est.f === "Todos" || r[2] === est.f)
          .slice(0, 60)
          .map((r) => el("li", {}, el("span", {class: "q", text: `${fd(r[0])} · ${r[1]} · ${r[2]}`}), linkExt(r[4], r[3]))),
      ),
    );
  };
  det.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      grupoOpcoes([["Todos", "Todos"], ...Object.values(FOCO_LEIT).map((x) => [x, x])], est.f, (v) => {
        est.f = v;
        desenha();
      }),
    ),
  );
  det.appendChild(box);
  desenha();
}
