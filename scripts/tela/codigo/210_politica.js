// ============================================================ Política: Congresso com foco no que mexe com mercado
const POL = D.politica || {};
const AP = POL.analise || {}; // resumos por esfera e opinião sobre os projetos (config/analise_politica.json)
const TEMAS_POL = ["Fiscal e orçamento", "Tributos", "Previdência", "Crédito e sistema financeiro"];
const CLASSE_TEMA = {"Fiscal e orçamento": "azul", Tributos: "amarelo", Previdência: "verde", "Crédito e sistema financeiro": "violeta"};
const pillTema = (t) =>
  t
    ? el("span", {class: "pill " + (CLASSE_TEMA[t] || "neutro"), text: t})
    : el("span", {class: "pill neutro apagado", text: "outros temas"});
const linkProp = (txt, href) => (href ? el("a", {href, target: "_blank", rel: "noopener", text: txt}) : document.createTextNode(txt));
const curto = (s, n = 180) => (!s ? "" : s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);
const DIA_SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const fDiaSem = (s) => `${DIA_SEM[pData(s).getUTCDay()]} ${fd(s).slice(0, 5)}`;
function visaoPolitica(partes) {
  const tem = (k) => !partes || partes.has(k); // sem lista: desenha tudo (página sem o texto de análise)
  const EP =
    ESTADO.politica ||
    (ESTADO.politica = {
      quando: "prox",
      casa: "todas",
      tema: "todos",
      vtema: "mercado",
      atu: "camara",
      ord: "presenca",
      asc: false,
      busca: "",
    });
  const pauta = (POL.pauta || {}).itens || [],
    vot = POL.votacoes || [],
    props = POL.propostas || [];
  const va = POL.votacoes_ano || {};
  if (tem("cartoes"))
    cartoes([
      {
        rot: `Votações nominais na Câmara em ${POL.ano || ""}`,
        val: L.format(",")(va["Câmara"] || 0),
        var: "Plenário · Dados Abertos da Câmara",
        serie: (POL.votacoes_mes || []).map((m) => m[1]),
      },
      {
        rot: `Votações nominais no Senado em ${POL.ano || ""}`,
        val: L.format(",")(va["Senado"] || 0),
        var: "Plenário · Dados Abertos do Senado",
        serie: (POL.votacoes_mes || []).map((m) => m[2]),
      },
      {
        rot: "Itens de mercado na pauta",
        val: String(pauta.length),
        var: (POL.pauta || {}).inicio ? `${fd(POL.pauta.inicio)} a ${fd(POL.pauta.fim)}` : "",
      },
      {rot: "Propostas acompanhadas", val: String(props.length), var: "votadas ou pautadas nos últimos 90 dias"},
    ]);

  // 1. pauta
  if (tem("pauta")) {
    const s = secao(
      "Pauta do Congresso – o que mexe com mercado",
      `Itens nos plenários e nas comissões da Câmara, do Senado e do Congresso, desta semana e da próxima (${(POL.pauta || {}).inicio ? fd(POL.pauta.inicio) + " a " + fd(POL.pauta.fim) : "sem dados"}), filtrados pelos temas fiscal e orçamento, tributos, previdência e crédito. Fontes: Dados Abertos da Câmara e do Senado.`,
    );
    explica(
      s,
      'cada linha é uma proposta na pauta de uma sessão ou reunião. "Situação" é a da sessão (agendada, realizada, cancelada). O tema vem de palavras-chave na ementa, por isso pode haver falso positivo; o link abre a ficha oficial.',
      "a pauta mostra o que pode ser votado nos próximos dias. Projetos de orçamento, tributos e crédito mexem com juros, câmbio e com o risco fiscal precificado na curva.",
    );
    const tb = el("div");
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Período:"}),
        grupoOpcoes(
          [
            ["prox", "De hoje em diante"],
            ["tudo", "As duas semanas"],
          ],
          EP.quando,
          (v) => {
            EP.quando = v;
            pinta();
          },
        ),
      ),
    );
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Casa:"}),
        grupoOpcoes(
          [
            ["todas", "Todas"],
            ["Câmara", "Câmara"],
            ["Senado", "Senado"],
            ["Congresso", "Congresso"],
          ],
          EP.casa,
          (v) => {
            EP.casa = v;
            pinta();
          },
        ),
      ),
    );
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Tema:"}),
        grupoOpcoes([["todos", "Todos"], ...TEMAS_POL.map((t) => [t, t])], EP.tema, (v) => {
          EP.tema = v;
          pinta();
        }),
      ),
    );
    s.appendChild(tb);
    const pinta = () => {
      tb.replaceChildren();
      const its = pauta.filter(
        (x) =>
          (EP.quando === "tudo" || x.data >= HOJE_PAG) &&
          (EP.casa === "todas" || x.casa === EP.casa) &&
          (EP.tema === "todos" || x.tema === EP.tema),
      );
      if (!its.length)
        return tb.appendChild(
          el("div", {
            class: "vazio",
            text:
              EP.quando === "prox"
                ? 'Nenhum item com esse filtro na pauta de hoje em diante. Veja "As duas semanas" para o que já passou.'
                : "Nenhum item com esse filtro na pauta destas duas semanas.",
          }),
        );
      tabelaTexto(
        tb,
        ["Dia", "Onde", "Proposta", "Tema", "Do que trata", "Situação"],
        its.map((x) => [
          `${fDiaSem(x.data)}${x.hora ? " " + x.hora : ""}`,
          `${x.casa} · ${x.orgao}`,
          linkProp(x.item + (x.apelido ? ` (${x.apelido})` : ""), x.link),
          pillTema(x.tema),
          curto(x.ementa) + (x.regime ? ` [${x.regime}]` : "") + (x.relator ? ` Relator: ${x.relator}.` : ""),
          x.situacao || "",
        ]),
      );
    };
    pinta();
  }

  // 2. votações recentes
  if (tem("votacoes") && (vot.length || (POL.votacoes_mes || []).length)) {
    const s = secao(
      "Votações nominais no Plenário",
      "Votações nominais do ano por mês e, abaixo, as dos últimos 45 dias, com o resultado. O filtro vale para o gráfico e para a tabela. Fontes: Dados Abertos da Câmara (arquivos anuais de votações) e do Senado.",
    );
    explica(
      s,
      "votação nominal é a que registra o voto de cada parlamentar; votações simbólicas não entram. Uma mesma proposta pode ter várias votações (texto principal, destaques, turnos de PEC).",
      "o ritmo de votações e o resultado das que tocam fiscal e tributos são o termômetro de quanto o governo consegue aprovar.",
    );
    const meses = POL.votacoes_mes || [];
    const comps = [
      {nome: "Câmara", cor: COR[0]},
      {nome: "Senado", cor: COR[1]},
    ];
    const g = el("div", {class: "grafico", style: "min-height:0"}),
      tb = el("div");
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Mostrar:"}),
        grupoOpcoes(
          [
            ["mercado", "Só temas de mercado"],
            ["todas", "Todas"],
          ],
          EP.vtema,
          (v) => {
            EP.vtema = v;
            pinta();
          },
        ),
      ),
    );
    s.appendChild(g);
    if (meses.length)
      legenda(
        s,
        comps.map((c) => [c.nome, {...c, tipo: "colunas"}]),
      );
    s.appendChild(tb);
    const pinta = () => {
      g.replaceChildren();
      const soMerc = EP.vtema !== "todas" && meses.length && meses[0].length >= 6; // dados antigos sem a contagem por Casa: mostra todas
      if (meses.length)
        barrasEmpilhadas(g, {
          rows: meses.map((m) => ({x: m[0] + "-01", vals: soMerc ? [m[4], m[5]] : [m[1], m[2]], total: null})),
          comps,
          H: 220,
          fx: (m) => mesAno(m),
          fy: (v) => L.format(",.0f")(v),
          fTip: (v) => L.format(",.0f")(v) + (soMerc ? " votações de temas de mercado" : " votações"),
          fTit: (m) => mesAno(m),
          nomeTotal: "Mês",
          aria: soMerc ? "Votações nominais de temas de mercado por mês" : "Votações nominais por mês",
        });
      tb.replaceChildren();
      const vs = vot.filter((v) => EP.vtema === "todas" || v[8]);
      if (!vs.length)
        return tb.appendChild(el("div", {class: "vazio", text: "Nenhuma votação nominal de temas de mercado nos últimos 45 dias."}));
      tabelaTexto(
        tb,
        ["Data", "Casa", "Proposta", "Tema", "O que foi votado", "Resultado"],
        vs
          .slice(0, 80)
          .map((v) => [
            fd(v[1]),
            v[0],
            linkProp(v[2] || "–", v[9]),
            pillTema(v[8]),
            curto(v[3] || v[4], 220),
            (v[5] === "Sim" ? "Aprovada" : v[5] === "Não" ? "Rejeitada" : "–") + (v[6] != null ? ` · ${v[6]} a ${v[7]}` : ""),
          ]),
      );
    };
    pinta();
  }

  // 3. andamento
  if (tem("andamento") && props.length) {
    const s = secao(
      "Andamento das propostas que importam",
      "Propostas de fiscal, tributos, previdência e crédito votadas no Plenário ou pautadas no Plenário e nas comissões de economia e orçamento nos últimos 90 dias. Cada uma mostra a situação atual e os últimos passos da tramitação. Fontes: Dados Abertos da Câmara e do Senado.",
    );
    explica(
      s,
      "clique numa proposta para ver os últimos passos, do mais antigo ao mais recente. A situação é a registrada pela Casa onde a proposta está agora.",
      "o passo seguinte (relator designado, parecer, urgência, votação em plenário, envio à outra Casa, sanção) diz quão perto a proposta está de virar lei.",
    );
    props.forEach((p) => {
      const ult = [...(p.passos || [])].reverse()[0];
      const det = el(
        "details",
        {class: "evento"},
        el(
          "summary",
          {},
          el(
            "span",
            {},
            linkProp(p.item + (p.apelido ? ` (${p.apelido})` : ""), p.link),
            el("span", {style: "font-weight:400;font-size:14px"}, ` · ${p.casa} `),
            pillTema(p.tema),
            el("span", {
              style: "display:block;font-weight:400;font-size:13.5px;color:var(--cinza-600);margin-top:2px",
              text: `${(p.situacao || "situação não informada").replace(/^./, (c) => c.toUpperCase())}${ult ? " · " + fd(ult.data) : ""} – ${curto(p.ementa, 120)}`,
            }),
          ),
        ),
        el("p", {class: "sub", text: curto(p.ementa, 320)}),
        el(
          "p",
          {class: "sub"},
          el("b", {text: "Situação: "}),
          (p.situacao || "não informada").replace(/^./, (c) => c.toUpperCase()) +
            (p.pautada ? ` · na pauta de ${fd(p.pautada.data)} (${p.pautada.orgao})` : "") +
            (ult ? ` · último passo em ${fd(ult.data)}` : ""),
        ),
        el(
          "ul",
          {class: "lista-leituras"},
          (p.passos || []).map((t) =>
            el(
              "li",
              {},
              el("b", {text: `${fd(t.data)} · ${t.orgao || ""} – `}),
              curto(t.passo || t.situacao, 260) + (t.despacho && t.despacho !== t.passo ? ` ${curto(t.despacho, 160)}` : ""),
            ),
          ),
        ),
      );
      s.appendChild(det);
    });
  }

  // 4. atuação parlamentar
  if (tem("atuacao") && (POL.camara || POL.senado)) {
    const s = secao(
      "Atuação dos parlamentares em exercício",
      `Quatro indicadores lado a lado, pelas mesmas regras para todos, de 1º/jan/${POL.ano} até ${fd((POL.atualizado || D.gerado).slice(0, 10))}. Fontes: Dados Abertos da Câmara e do Senado.`,
    );
    explica(
      s,
      "Presença = votações nominais do Plenário com voto registrado (Sim, Não, Abstenção, Obstrução ou presidindo), sobre as realizadas enquanto o parlamentar estava em exercício. Propostas = PL, PLP, PEC e PDL do ano em que é o primeiro autor. Relatorias = propostas em tramitação de que é o relator atual. Discursos = pronunciamentos registrados no ano. No Senado, licenças e missões oficiais aparecem como ausência justificada.",
      "nenhum número sozinho mede trabalho: líderes e presidentes de comissão votam e discursam menos, e relatorias de peso contam o mesmo que as pequenas. Por isso os indicadores ficam separados, sem nota única.",
    );
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Casa:"}),
        grupoOpcoes(
          [
            ["camara", "Câmara"],
            ["senado", "Senado"],
          ].filter(([k]) => POL[k]),
          EP.atu,
          (v) => {
            EP.atu = v;
            pinta();
          },
        ),
      ),
    );
    const gr = el("div", {class: "cenarios-grade", style: "grid-template-columns:repeat(auto-fit,minmax(215px,1fr))"}),
      busca = el("input", {
        type: "search",
        placeholder: "Buscar nome, partido ou UF",
        "aria-label": "Buscar parlamentar",
        value: EP.busca,
        style: "font:inherit;font-size:14px;padding:6px 10px;border:1px solid var(--cinza-300);border-radius:6px;min-width:240px",
      }),
      tb = el("div");
    s.append(gr, el("div", {class: "atalhos", style: "margin-top:14px"}, busca), tb);
    busca.oninput = () => {
      EP.busca = busca.value;
      tabelaAtu();
    };
    const IND = [
      ["presenca", "Presença em votações", (v) => (v == null ? "–" : L.format(".1f")(v) + "%")],
      ["propostas", "Propostas como 1º autor", (v) => v ?? "–"],
      ["relatorias", "Relatorias em andamento", (v) => v ?? "–"],
      ["discursos", "Discursos no ano", (v) => v ?? "–"],
    ];
    let base = [];
    const tabelaAtu = () => {
      tb.replaceChildren();
      const q = _sem(EP.busca);
      const ls = base.filter((r) => !q || _sem(`${r.nome} ${r.partido} ${r.uf}`).includes(q));
      const k = EP.ord,
        sinal = EP.asc ? 1 : -1;
      ls.sort((a, b) =>
        k === "nome"
          ? a.nome.localeCompare(b.nome, "pt") * (EP.asc ? 1 : -1)
          : ((a[k] ?? -1) - (b[k] ?? -1)) * sinal || a.nome.localeCompare(b.nome, "pt"),
      );
      const cab = [
        ["nome", "Parlamentar"],
        ["presenca", "Presença"],
        ["votacoes", "Votações possíveis"],
        ...(EP.atu === "senado" ? [["justificadas", "Ausências justificadas"]] : []),
        ["propostas", "Propostas"],
        ["relatorias", "Relatorias"],
        ["discursos", "Discursos"],
      ];
      const thead = el(
        "tr",
        {},
        cab.map(([c, t]) => {
          const bt = el("button", {
            class: "ordenar",
            style: "border:0;background:none;padding:0;font:inherit;font-weight:600;color:inherit;cursor:pointer",
            text: t + (EP.ord === c ? (EP.asc ? " ▲" : " ▼") : ""),
          });
          bt.onclick = () => {
            if (EP.ord === c) EP.asc = !EP.asc;
            else {
              EP.ord = c;
              EP.asc = c === "nome";
            }
            tabelaAtu();
          };
          const th = el("th", {}, bt);
          th.setAttribute("aria-sort", EP.ord === c ? (EP.asc ? "ascending" : "descending") : "none");
          return th;
        }),
      );
      const corpo = el(
        "tbody",
        {},
        ls.map((r) =>
          el(
            "tr",
            {},
            el("td", {style: "text-align:left"}, `${r.nome} (${r.partido}-${r.uf})`),
            el("td", {text: IND[0][2](r.presenca)}),
            el("td", {text: r.votacoes ?? "–"}),
            ...(EP.atu === "senado" ? [el("td", {text: r.justificadas ?? "–"})] : []),
            el("td", {text: r.propostas ?? "–"}),
            el("td", {text: r.relatorias ?? "–"}),
            el("td", {text: r.discursos ?? "–"}),
          ),
        ),
      );
      tb.appendChild(
        el("div", {class: "tabela-wrap", style: "max-height:520px;overflow:auto"}, el("table", {}, el("thead", {}, thead), corpo)),
      );
      tb.appendChild(el("p", {class: "nota", text: `${ls.length} de ${base.length} parlamentares. Clique no cabeçalho para ordenar.`}));
    };
    const pinta = () => {
      const T = POL[EP.atu];
      if (!T) return;
      base = T.linhas.map((l) => Object.fromEntries(T.cols.map((c, i) => [c, l[i]])));
      gr.replaceChildren();
      const elegiveis = base.filter((r) => (r.votacoes || 0) >= 10); // quem chegou há pouco fica fora dos extremos
      IND.forEach(([k, nome, f]) => {
        const ok = (k === "presenca" ? elegiveis : base).filter((r) => r[k] != null);
        if (!ok.length) return;
        const ord = [...ok].sort((a, b) => b[k] - a[k] || a.nome.localeCompare(b.nome, "pt"));
        const med = d3.median(ok, (r) => r[k]);
        const li = (r) => el("li", {}, `${r.nome} (${r.partido}-${r.uf}) `, el("b", {text: f(r[k])}));
        gr.appendChild(
          el(
            "div",
            {class: "cartao", style: "display:block"},
            el("div", {class: "rot", text: nome}),
            el("div", {class: "var", text: `mediana ${f(med)} · ${ok.length} parlamentares`}),
            el("div", {class: "sub", style: "margin:8px 0 2px;font-weight:600", text: "Maiores"}),
            extremos(ord, k, f, li),
            el("div", {class: "sub", style: "margin:8px 0 2px;font-weight:600", text: "Menores"}),
            extremos([...ord].reverse(), k, f, li),
          ),
        );
      });
      tabelaAtu();
    };
    pinta();
    s.appendChild(
      el("p", {
        class: "nota",
        text: "Presença: entre os extremos só entram parlamentares com pelo menos 10 votações possíveis no ano. Suplentes que assumiram no meio do ano contam só o período em exercício.",
      }),
    );
  }

  // 5. notícias
  if (tem("noticias") && (POL.noticias || []).length) {
    const OFICIAIS = new Set(["Agência Câmara", "Agência Senado", "Agência Brasil"]);
    const fontes = [...new Set(POL.noticias.map((n) => n[2]))];
    const imprensa = fontes.filter((f) => !OFICIAIS.has(f)),
      oficiais = fontes.filter((f) => OFICIAIS.has(f));
    const s = secao(
      "Notícias de política",
      `Manchetes com link para o texto no site de origem. ${imprensa.length ? "Imprensa: " + imprensa.join(", ") + ". " : ""}Fontes oficiais: ${oficiais.join(", ") || "agências da Câmara, do Senado e Brasil"}. A lista mostra as 60 mais recentes de cada filtro. O tema é marcado quando a manchete toca fiscal, tributos, previdência ou crédito.`,
    );
    const lista = el("ul", {class: "lista-leituras"});
    EP.ntema = EP.ntema || "todas";
    EP.nfonte = EP.nfonte || "todas";
    s.append(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Fonte:"}),
        grupoOpcoes(
          [
            ["todas", "Todas"],
            ["imprensa", "Imprensa"],
            ["oficiais", "Oficiais"],
          ].filter(([k]) => k !== "imprensa" || imprensa.length),
          EP.nfonte,
          (v) => {
            EP.nfonte = v;
            pinta();
          },
        ),
      ),
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Tema:"}),
        grupoOpcoes(
          [
            ["todas", "Todos"],
            ["mercado", "Só temas de mercado"],
          ],
          EP.ntema,
          (v) => {
            EP.ntema = v;
            pinta();
          },
        ),
      ),
      lista,
    );
    const pinta = () => {
      const ns = POL.noticias
        .filter((n) => (EP.ntema === "todas" || n[5]) && (EP.nfonte === "todas" || (EP.nfonte === "oficiais") === OFICIAIS.has(n[2])))
        .slice(0, 60);
      lista.replaceChildren(
        ...(ns.length
          ? ns.map((n) =>
              el(
                "li",
                {},
                el("span", {class: "q", text: `${fd(n[0])} ${n[1]} · ${n[2]} `}),
                el("a", {href: n[4], target: "_blank", rel: "noopener", text: n[3]}),
                n[5] ? el("span", {}, " ", pillTema(n[5])) : null,
              ),
            )
          : [el("li", {text: "Nenhuma manchete com esse filtro."})]),
      );
    };
    pinta();
  }

  // 6. leituras e fontes
  if (tem("fontes")) {
    const s = secao(
      "Para acompanhar",
      "Jornalismo especializado em Congresso e governo (links para os sites, sem reprodução de conteúdo) e as fontes oficiais usadas nesta aba.",
    );
    tabelaTexto(
      s,
      ["Fonte", "O que tem"],
      [
        [
          el("a", {href: "https://www.jota.info/", target: "_blank", rel: "noopener", text: "JOTA"}),
          "bastidores do Congresso, do STF e das agências reguladoras; tributário",
        ],
        [
          el("a", {href: "https://www.poder360.com.br/", target: "_blank", rel: "noopener", text: "Poder360"}),
          "cobertura diária de Congresso, Planalto e pesquisas eleitorais",
        ],
        [
          el("a", {href: "https://congressoemfoco.uol.com.br/", target: "_blank", rel: "noopener", text: "Congresso em Foco"}),
          "votações, bancadas e atuação parlamentar",
        ],
        [
          el("a", {href: "https://www.nexojornal.com.br/", target: "_blank", rel: "noopener", text: "Nexo"}),
          "explicadores e dados sobre políticas públicas",
        ],
        [
          el("a", {href: "https://valor.globo.com/politica/", target: "_blank", rel: "noopener", text: "Valor – Política"}),
          "efeito das decisões políticas na economia e nos mercados",
        ],
        [
          el("a", {href: "https://www1.folha.uol.com.br/poder/", target: "_blank", rel: "noopener", text: "Folha – Poder"}),
          "cobertura política geral",
        ],
        [
          el("a", {href: "https://www.estadao.com.br/politica/", target: "_blank", rel: "noopener", text: "Estadão – Política"}),
          "cobertura política geral",
        ],
        [
          el("a", {href: "https://dadosabertos.camara.leg.br/", target: "_blank", rel: "noopener", text: "Dados Abertos da Câmara"}),
          "proposições, votações, presença, discursos e pauta (fonte dos números desta aba)",
        ],
        [
          el("a", {href: "https://legis.senado.leg.br/dadosabertos/", target: "_blank", rel: "noopener", text: "Dados Abertos do Senado"}),
          "matérias, votações, agenda, relatorias e discursos (fonte dos números desta aba)",
        ],
      ],
    );
    s.appendChild(
      el("p", {
        class: "nota",
        text: AP.sintese
          ? "Presidência, ministérios e Judiciário entram nos resumos da aba Em evidência, revistos à mão; ainda não há coleta automática do Diário Oficial."
          : "Ainda não entram: atos e agenda da Presidência e dos ministérios (Diário Oficial e Planalto). Ficam para uma próxima etapa.",
      }),
    );
    recolherSecao(s, "Ver os veículos e as fontes oficiais");
  }
}
// Os 5 primeiros da lista; se mais de 5 empatam no extremo, diz quantos em vez de escolher nomes ao acaso.
function extremos(ord, k, f, li) {
  const v0 = ord[0][k],
    emp = ord.filter((r) => r[k] === v0).length;
  const lst = el("ol", {style: "margin:0;padding-left:20px;font-size:13.5px"});
  if (emp > 5) return el("p", {class: "sub", style: "margin:0", text: `${emp} parlamentares com ${f(v0)}`});
  ord.slice(0, 5).forEach((r) => lst.appendChild(li(r)));
  return lst;
}
const _sem = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Página Política no formato do Posicionamento: texto curto por esfera, opinião sobre as propostas e, em abas, os dados do Congresso.
const IMPACTO = {"+": ["verde", "Ajuda"], "-": ["vermelho", "Pesa"], "±": ["amarelo", "Misto"], 0: ["neutro", "Pouco efeito"]};
const pillImpacto = (v) => {
  const [cor, rot] = IMPACTO[(v || [])[0]] || IMPACTO["0"];
  return cor === "neutro" ? el("span", {class: "sem-efeito", text: "pouco efeito"}) : el("span", {class: "pill " + cor, text: rot});
};
// O texto é escrito uma vez por dia: o que foi a voto depois dele entra como aviso, com a situação oficial
function avisoDepois(alvo, L) {
  if ((L || []).length)
    alvo.appendChild(
      el(
        "p",
        {class: "aviso-an"},
        el("b", {text: "Depois deste texto: "}),
        L.map(
          ([item, casa, data, sit]) =>
            `${item} andou ${casa === "Senado" ? "no" : "na"} ${casa} em ${fd(data).slice(0, 5)}${sit ? ` (situação oficial: ${sit.charAt(0).toLowerCase() + sit.slice(1)})` : ""}`,
        ).join("; ") + ".",
      ),
    );
}
function cartaoProjeto(p, areas) {
  const andou = ((D.pol_recente || {}).depois || []).some((x) => (p.item || "").includes(x[0]));
  const sit = p.id ? (POL.propostas || []).find((x) => String(x.id) === String(p.id)) : null;
  const ult = sit ? [...(sit.passos || [])].reverse()[0] : null;
  const imp = (a) => (p.impacto || {})[a] || ["0", ""];
  const comEfeito = areas.filter((a) => imp(a)[0] !== "0"),
    semEfeito = areas.filter((a) => imp(a)[0] === "0");
  return el(
    "article",
    {class: "ideia projeto"},
    el(
      "div",
      {class: "ideia-cab"},
      el("h3", {}, p.titulo, el("span", {class: "proj-item"}, " · ", p.link ? linkExt(p.link, p.item) : p.item)),
      el(
        "span",
        {class: "ideia-tags"},
        el("span", {
          class: "pill " + (andou ? "amarelo" : "azul"),
          text: andou
            ? "Andou depois do texto"
            : /^(aprovad|sancionad|promulgad)/i.test(p.chance || "")
              ? p.chance
              : /^lei\b/i.test(p.chance || "")
                ? "Já é lei"
                : "Chance de aprovar: " + (p.chance || "–").toLowerCase(),
        }),
      ),
    ),
    el("p", {}, el("b", {text: "Onde está: "}), p.onde_esta, ...(p.prazo ? [el("br"), el("b", {text: "Próximo passo: "}), p.prazo] : [])),
    ult
      ? el(
          "p",
          {class: "ult-passo"},
          el("b", {text: `Último registro ${sit.casa === "Senado" ? "no" : "na"} ${sit.casa} (${fd(ult.data)}): `}),
          curto(ult.passo || ult.situacao, 200),
        )
      : null,
    el("p", {}, el("b", {text: "O que muda: "}), p.o_que_muda),
    el(
      "ul",
      {class: "impactos", "aria-label": "Efeito por área"},
      comEfeito.map((a) =>
        el(
          "li",
          {},
          el("span", {class: "area", text: a}),
          el("span", {}, pillImpacto(imp(a))),
          el("span", {class: "mut", text: imp(a)[1] || ""}),
        ),
      ),
    ),
    semEfeito.length ? el("p", {class: "pouco", text: "Pouco efeito: " + semEfeito.join(", ") + "."}) : null,
    el("p", {}, el("b", {text: "Opinião: "}), p.opiniao),
    p.muda ? el("p", {class: "muda"}, el("b", {text: "O que mudaria a leitura: "}), p.muda) : null,
  );
}
// Selos de efeito de cada ponto da leitura geral: bom, ruim ou neutro para economia, bolsa e mercados (cor + ícone + texto)
const EFEITO = {bom: ["verde", "thumbs-up", "bom"], ruim: ["vermelho", "thumbs-down", "ruim"], neutro: ["neutro", "minus", "neutro"]};
function selosEfeito(e) {
  if (!e) return null;
  const its = [
    ["economia", "Economia"],
    ["bolsa", "Bolsa"],
    ["mercados", "Juros e câmbio"],
  ].filter(([k]) => EFEITO[e[k]]);
  if (!its.length) return null;
  return el(
    "div",
    {class: "selos-efeito", role: "list", "aria-label": "Efeito esperado"},
    its.map(([k, t]) => {
      const [cor, ic, rot] = EFEITO[e[k]];
      return el("span", {class: `pill ${cor} selo-ef`, role: "listitem"}, el("i", {"data-lucide": ic}), `${t}: ${rot}`);
    }),
  );
}
function visaoPoliticaAnalise() {
  if (!AP.sintese) return visaoPolitica();
  const est = ESTADO.politicaAn || (ESTADO.politicaAn = {aba: "evidencia"});
  const topo = el("section", {class: "bloco"});
  conteudo.appendChild(topo);
  topo.appendChild(
    el(
      "div",
      {class: "meta-analise"},
      el("span", {class: "pill azul cheio", text: "Em evidência"}),
      el("b", {class: "manchete-an", text: AP.manchete || ""}),
      el("span", {
        text: `Texto de ${fd(AP.atualizado_em)}${POL.atualizado ? " · dados do Congresso de " + fd(POL.atualizado.slice(0, 10)) : ""}`,
      }),
      seloIdade(AP.atualizado_em),
    ),
  );
  avisoDepois(topo, (D.pol_recente || {}).depois);
  topo.appendChild(textoAnalise(AP.sintese, null, AP.aviso));
  const ABAS_P = [
    ["evidencia", "Em evidência"],
    ["opiniao", "Opinião sobre os projetos"],
    ["noticias", "Notícias e fontes"],
  ]; // Pauta e votações e Atuação saíram (pedido de 15/12/2026)
  if (!ABAS_P.some(([k]) => k === est.aba)) est.aba = "evidencia";
  const barra = el("div", {class: "subabas", role: "tablist", "aria-label": "Partes da página"});
  const corpo = el("div");
  conteudo.append(barra, corpo);
  abasPrimeiro(barra, topo);
  const botoes = ABAS_P.map(([k, t]) => {
    const b = el("button", {role: "tab", text: t});
    b.onclick = () => {
      est.aba = k;
      mostrar();
    };
    barra.appendChild(b);
    return [k, b];
  });
  const bloco = (titulo, sub) => {
    const s = el("section", {class: "bloco"}, el("h2", {text: titulo}), sub ? el("p", {class: "sub", text: sub}) : null);
    corpo.appendChild(s);
    return s;
  };
  // os blocos de dados (pauta, votações, atuação, notícias) são os mesmos da página antiga: desenhados no fim do conteúdo e trazidos para a aba
  const dados = (partes) => {
    const n = conteudo.children.length;
    visaoPolitica(new Set(partes));
    [...conteudo.children].slice(n).forEach((x) => corpo.appendChild(x));
  };
  function abaEvidencia() {
    // "Nos últimos dias" saiu a pedido (lista de 15/12); polRecente segue disponível
    const s = bloco(
      "O que está em evidência",
      "O que mais pesa para a economia no Senado, na Câmara, no Congresso, na Presidência e no Judiciário, em poucas linhas. Os links levam às fontes.",
    );
    (AP.evidencia || []).forEach((x) => {
      const [cor, rot] = SINAL[x.sinal] || SINAL.neutro;
      s.appendChild(
        el(
          "article",
          {class: "ideia"},
          el(
            "div",
            {class: "ideia-cab"},
            el("h3", {text: x.titulo}),
            el(
              "span",
              {class: "ideia-tags"},
              el("span", {class: "pill neutro", text: x.esfera}),
              el("span", {class: `pill ${cor}`, text: "Para o mercado: " + rot.toLowerCase()}),
            ),
          ),
          el("p", {text: x.texto}),
          el("p", {}, el("b", {text: "Por que importa: "}), x.por_que),
          (x.links || []).length
            ? el("p", {class: "fontes-esfera"}, ...x.links.flatMap(([n, h], i) => [i ? " · " : "", linkExt(h, n)]))
            : null,
        ),
      );
    });
    if ((AP.agenda || []).length) {
      const a = bloco("Próximas datas", "O que pode mudar o quadro até a posse do novo Congresso.");
      tabelaTexto(
        a,
        ["Data", "Evento", "Por que importa"],
        AP.agenda.map((x) => [x.data ? fd(x.data) : "Sem data", x.evento, x.por_que]),
      );
    }
  }
  function abaOpiniao() {
    const O = AP.opiniao,
      areas = AP.areas || [],
      P = AP.projetos || [];
    if (O) {
      const so = bloco(O.titulo, O.resumo);
      (O.pontos || []).forEach((x) =>
        so.appendChild(el("div", {class: "diag"}, el("h3", {text: x.titulo}), selosEfeito(x.efeito), el("p", {text: x.texto}))),
      );
    }
    if (P.length) {
      const m = bloco("Impacto de cada proposta", "Efeito esperado se a proposta for aprovada como está hoje, em cada área da economia.");
      explica(
        m,
        "Ajuda = melhora a área: contas públicas mais equilibradas, juros e inflação mais baixos, real mais forte, bolsa e crédito mais fortes, mais atividade e emprego. Pesa = o contrário. Misto = efeitos nos dois sentidos. Pouco efeito = não muda o quadro.",
        "a mesma proposta pode ajudar as contas públicas e pesar sobre o crédito ou a atividade. A tabela mostra onde cada uma bate; o detalhe e a opinião estão logo abaixo.",
      );
      tabelaTexto(
        m,
        ["Proposta", ...areas],
        P.map((p) => [el("b", {text: p.titulo}), ...areas.map((a) => pillImpacto((p.impacto || {})[a]))]),
      );
      m.querySelector("table").classList.add("matriz-impacto");
      const c = bloco(
        "Proposta por proposta",
        "Onde está, a chance de aprovar, o que muda em palavras simples, o efeito em cada área e a opinião. O último registro vem dos Dados Abertos da Câmara e do Senado, atualizados todo dia.",
      );
      P.forEach((p) => c.appendChild(cartaoProjeto(p, areas)));
    }
    if ((AP.cenarios || []).length) {
      const s = bloco(
        "Três caminhos até fevereiro",
        "Probabilidades subjetivas, para discussão. Em cada caminho, o que tende a acontecer com os preços.",
      );
      const grade = el("div", {class: "cenarios-grade"});
      s.appendChild(grade);
      AP.cenarios.forEach((c) =>
        grade.appendChild(
          el(
            "div",
            {class: "cenario-card"},
            el(
              "div",
              {class: "cab"},
              el("span", {class: `pill ${c.cor} cheio`, text: c.nome}),
              el("b", {class: "prob", text: c.prob + "%"}),
            ),
            el(
              "div",
              {class: "barra-prob"},
              (() => {
                const i = el("i");
                i.style.width = c.prob + "%";
                i.className = c.cor;
                return i;
              })(),
            ),
            el("h3", {text: c.titulo}),
            el("p", {text: c.texto}),
            el("p", {class: "ganha"}, el("b", {text: "Nos preços: "}), c.ganha),
          ),
        ),
      );
    }
  }
  function abaNoticias() {
    dados(["noticias"]);
    if ((AP.fontes || []).length) {
      const f = bloco("Fontes dos resumos e da opinião", `Reportagens e páginas oficiais usadas no texto de ${fd(AP.atualizado_em)}.`);
      f.appendChild(
        recolhe(
          "Ver as fontes",
          el(
            "ul",
            {class: "fontes-lista"},
            AP.fontes.map(([n, h]) => el("li", {}, h ? linkExt(h, n) : n)),
          ),
        ),
      );
    }
    dados(["fontes"]);
  }
  const mostrar = () => {
    botoes.forEach(([k, b]) => {
      b.setAttribute("aria-pressed", k === est.aba ? "true" : "false");
      b.setAttribute("aria-selected", k === est.aba ? "true" : "false");
    });
    corpo.replaceChildren();
    topo.hidden = CELULAR() && est.aba !== ABAS_P[0][0];
    ({evidencia: abaEvidencia, opiniao: abaOpiniao, noticias: abaNoticias})[est.aba]();
    arrumarSecoes();
    icones();
    if (INDICE.secs.length) montarIndice(1); // "Nesta página" acompanha a aba aberta
  };
  mostrar();
}
