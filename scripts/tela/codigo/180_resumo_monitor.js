// ============================================================ Visão geral do mercado (etapa 02; dados de scripts/contas/visao_geral.py)
const VG = D.visao || {};
const VG_BLOCOS = [
  ["curvas", "Curvas de juros"],
  ["extremos", "Extremos históricos"],
  ["monitores", "Monitores"],
]; // monitor e mapa de calor ficam na aba Monitor; "O que mudou?" e "Entenda o cenário" saíram (pedido de 15/12/2026)
const VG_JANELAS = [
  ["d", "Dia"],
  ["s", "Semana"],
  ["m", "Mês"],
  ["a", "No ano"],
];
function vgPrefs() {
  let p = {};
  try {
    p = JSON.parse(localStorage.getItem("visao_geral") || "{}") || {};
  } catch (e) {
    p = {};
  }
  return {
    ocultos: Array.isArray(p.ocultos) ? p.ocultos : null,
    blocos: Array.isArray(p.blocos) ? p.blocos : [],
    extras: Array.isArray(p.extras) ? p.extras : [],
  };
}
function vgSalvar(p) {
  try {
    localStorage.setItem("visao_geral", JSON.stringify(p));
  } catch (e) {
    aviso("Este navegador não guarda preferências");
  }
}
// indicador aparece se é padrão e não foi ocultado, ou se não é padrão e foi incluído
function vgVisivel(i, p) {
  return i.padrao ? !(p.ocultos || []).includes(i.id) : p.extras.includes(i.id);
}
function vgCor(z) {
  // azul = alta, laranja = queda; intensidade pelo tamanho do movimento em relação ao normal da série
  if (!z) return "transparent"; // sem dado ou sem mudança
  const a = Math.min(Math.abs(z) / 3, 1) * 0.54 + 0.06; // teto de 0,6: o número fica legível no claro e no noturno
  return z > 0 ? `rgba(39,110,170,${a.toFixed(2)})` : `rgba(201,107,23,${a.toFixed(2)})`;
}
function vgFichaBtn(id, nome) {
  if (!id || !FICHAS[id]) return null;
  const b = el(
    "button",
    {type: "button", class: "vg-info", title: "Entenda este indicador", "aria-label": "Entenda: " + nome},
    el("i", {"data-lucide": "info"}),
  );
  b.onclick = (e) => {
    e.stopPropagation();
    abrirFicha(id, b);
  };
  return b;
}
function vgSpark(v) {
  const serie = (v || []).filter((x) => x != null);
  if (serie.length < 2) return el("span");
  const w = 72,
    h = 22,
    x = d3.scaleLinear([0, serie.length - 1], [1, w - 3]),
    y = d3.scaleLinear(d3.extent(serie), [h - 3, 3]);
  const svg = d3.create("svg").attr("class", "spark").attr("width", w).attr("height", h).attr("aria-hidden", "true");
  svg
    .append("path")
    .attr("fill", "none")
    .attr("stroke", "var(--marca-2)")
    .attr("stroke-width", 1.4)
    .attr(
      "d",
      d3.line(
        (q, i) => x(i),
        (q) => y(q),
      )(serie),
    );
  return svg.node();
}
function vgPct(i) {
  if (i.percentil == null)
    return el("span", {
      class: "vg-na",
      text: "–",
      title: i.expectativa ? "Expectativas não têm percentil histórico" : "Histórico insuficiente",
    });
  const p = i.percentil,
    cls = p >= 90 ? "alto" : p <= 10 ? "baixo" : "";
  return el(
    "span",
    {
      class: "vg-pct " + cls,
      title:
        `Último valor está acima de ${Math.round(p)}% dos valores dos últimos ${String(i.anos_hist).replace(".", ",")} anos` +
        (i.hist_curto ? " (histórico curto)" : ""),
    },
    el("i", {style: `left:${p}%`}),
    el("b", {text: Math.round(p) + (i.hist_curto ? "*" : "")}),
  );
}
// escolha dos indicadores e blocos, guardada no navegador
function vgPersonalizar(P, redesenhar) {
  const pers = el("details", {class: "vg-pers"}, el("summary", {}, el("i", {"data-lucide": "sliders-horizontal"}), "Personalizar"));
  const caixa = el("div", {class: "vg-pers-in"});
  caixa.appendChild(
    el("p", {class: "sub", text: "Escolha os indicadores e os blocos da visão geral. A escolha fica guardada só neste navegador."}),
  );
  (VG.grupos || []).forEach(([g, nome]) => {
    const fs = el("fieldset", {}, el("legend", {text: nome}));
    VG.indicadores
      .filter((i) => i.grupo === g)
      .forEach((i) => {
        const cb = el("input", {type: "checkbox"});
        cb.checked = vgVisivel(i, P);
        cb.dataset.id = i.id;
        fs.appendChild(el("label", {}, cb, " " + i.nome));
      });
    caixa.appendChild(fs);
  });
  const fb = el("fieldset", {}, el("legend", {text: "Blocos"}));
  VG_BLOCOS.forEach(([b, nome]) => {
    const cb = el("input", {type: "checkbox"});
    cb.checked = !P.blocos.includes(b);
    cb.dataset.bloco = b;
    fb.appendChild(el("label", {}, cb, " " + nome));
  });
  caixa.appendChild(fb);
  const ok = el("button", {type: "button", class: "opcao", text: "Salvar"}),
    volta = el("button", {type: "button", class: "opcao", text: "Voltar ao padrão"});
  ok.onclick = () => {
    const np = {ocultos: [], extras: [], blocos: []};
    caixa.querySelectorAll("input[data-id]").forEach((cb) => {
      const i = VG.indicadores.find((x) => x.id === cb.dataset.id);
      if (i.padrao && !cb.checked) np.ocultos.push(i.id);
      if (!i.padrao && cb.checked) np.extras.push(i.id);
    });
    caixa.querySelectorAll("input[data-bloco]").forEach((cb) => {
      if (!cb.checked) np.blocos.push(cb.dataset.bloco);
    });
    vgSalvar(np);
    redesenhar();
  };
  volta.onclick = () => {
    try {
      localStorage.removeItem("visao_geral");
    } catch (e) {
      /* segue */
    }
    redesenhar();
  };
  caixa.appendChild(el("div", {class: "atalhos"}, ok, volta));
  pers.appendChild(caixa);
  return pers;
}

// O que mais de uma seção desta aba usa.
function vgComum(modo = "resumo") {
  if (!VG.indicadores || !VG.indicadores.length) return null;
  const P = vgPrefs(),
    NA_ABA = {monitor: ["monitor", "mapa"], resumo: ["curvas", "extremos", "monitores"]}[modo] || [];
  const mostra = (b) => NA_ABA.includes(b) && !P.blocos.includes(b);
  const INDS = VG.indicadores.filter((i) => vgVisivel(i, P));
  const GRUPO = Object.fromEntries(VG.grupos || []);
  const redesenhar = () => {
    aviso("Preferências salvas neste navegador");
    location.reload();
  };
  return {modo, P, mostra, INDS, redesenhar};
}

function visaoGeral(modo = "resumo") {
  const comum = vgComum(modo);
  if (!comum) return;
  vgMonitor(comum);
  vgMudou(comum);
  vgCurvas(comum);
  vgExtremos(comum);
  vgAtalhos(comum);
  vgEntenda(comum);
}

// Mapa de calor do mercado.
function vgMonitor({modo, P, mostra, INDS, redesenhar}) {
  // ---------- Monitor e mapa de calor (refeitos em 21/12/2026): o período escolhido vale para os dois, e clicar em qualquer
  // indicador abre o gráfico: ao lado no computador, no painel lateral em telas menores.
  if (modo === "monitor") {
    let jan = (() => {
        try {
          return localStorage.getItem("dm_monitor_janela");
        } catch (e) {
          return null;
        }
      })(),
      sel = null,
      porMov = null;
    if (!VG_JANELAS.some(([k]) => k === jan)) jan = "d";
    const V = INDS.filter((i) => !i.sem_dados),
      NO = {d: "no dia", s: "na semana", m: "no mês", a: "no ano"};
    const zAbs = (i, k) => (i.var[k] == null || i.var_z[k] == null ? -1 : Math.abs(i.var_z[k])),
      porZ = (k) => V.filter((i) => zAbs(i, k) > 0).sort((a, b) => zAbs(b, k) - zAbs(a, k));
    const varTxt = (i, k) => (i.var[k] == null ? "–" : sinalVar(i.var_txt[k])),
      vezes = (i, k) => fBR(zAbs(i, k), 1) + "×";
    const tit = el("h3", {"aria-live": "polite"}),
      corpoP = el("div"),
      painel = el("aside", {class: "mm-painel", "aria-label": "Gráfico do indicador escolhido"}, tit, corpoP);
    const aoMudar = []; // o que redesenha quando muda o período ou o indicador
    const ver = (i, origem) => {
      const aoLado = painel.offsetParent && !CHEIO;
      sel = aoLado || origem ? i.id : null;
      aoMudar.forEach((f) => f());
      if (aoLado) {
        tit.textContent = i.nome;
        qdMontar(qdObj(i), corpoP);
        icones();
      } else if (origem) qdHistorico(qdObj(i, "Monitor de mercado"), origem);
    };
    const btInd = (i, cls, ...conteudoBt) => {
      const b = el("button", {type: "button", class: cls, "data-id": i.id}, ...conteudoBt);
      b.onclick = (e) => {
        e.stopPropagation();
        ver(i, b);
      };
      return b;
    };
    const marca = (raiz) =>
      raiz.querySelectorAll("button[data-id]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === sel)));
    // setas para cima e para baixo percorrem a lista trocando o gráfico
    const setas = (raiz, seletor) =>
      raiz.addEventListener("keydown", (e) => {
        const passo = {ArrowDown: 1, ArrowUp: -1}[e.key];
        if (!passo || !e.target.matches(seletor)) return;
        const L = [...raiz.querySelectorAll(seletor)],
          b = L[L.indexOf(e.target) + passo];
        if (!b) return;
        e.preventDefault();
        b.focus();
        if (painel.offsetParent) b.click();
      });
    if (mostra("mapa")) {
      const s = secao(
        "Mapa de calor do mercado",
        "O que subiu e o que caiu, com a cor mais forte onde o movimento foi maior que o normal daquele indicador.",
      );
      const per = el(
        "div",
        {class: "qh-per", role: "group", "aria-label": "Período da variação"},
        VG_JANELAS.map(([k, n]) => {
          const b = el("button", {type: "button", "data-k": k, text: n});
          b.onclick = () => {
            jan = k;
            try {
              localStorage.setItem("dm_monitor_janela", k);
            } catch (e) {
              /* segue */
            }
            aoMudar.forEach((f) => f());
          };
          return b;
        }),
      );
      const frase = el("p", {class: "mm-frase"}),
        grade = el("div", {class: "vg-mapa"});
      s.append(
        per,
        frase,
        grade,
        el(
          "div",
          {class: "vg-escala"},
          el("span", {text: "queda forte"}),
          el("i", {class: "q"}),
          el("span", {text: "normal"}),
          el("i", {class: "a"}),
          el("span", {text: "alta forte"}),
        ),
      );
      aoMudar.push(() => {
        per.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === jan)));
        const M = porZ(jan).slice(0, 4);
        frase.replaceChildren(
          ...(M.length
            ? [
                `Mais fora do normal ${NO[jan]}: `,
                ...M.flatMap((i, k) => [
                  k ? (k === M.length - 1 ? " e " : ", ") : "",
                  btInd(i, "mm-lk", i.curto || i.nome),
                  ` ${varTxt(i, jan)} (${vezes(i, jan)}${k ? "" : " a oscilação típica"})`,
                ]),
                ".",
              ]
            : [`Nenhum indicador mudou ${NO[jan]}.`]),
        );
        grade.replaceChildren(
          ...(VG.grupos || [])
            .map(([g, nome]) => [nome, V.filter((i) => i.grupo === g)])
            .filter(([, L]) => L.length)
            .map(([nome, L]) =>
              el(
                "div",
                {class: "mm-grupo"},
                el("h3", {text: nome}),
                el(
                  "div",
                  {class: "mm-tiles"},
                  L.map((i) => {
                    const na = i.var[jan] == null,
                      b = btInd(
                        i,
                        "vg-mapa-l" + (na ? " vazio" : ""),
                        el("span", {text: i.curto || i.nome}),
                        el("b", {text: na ? "dado " + i.freq : varTxt(i, jan)}),
                      );
                    b.style.setProperty("--vg", na ? "transparent" : vgCor(i.var_z[jan]));
                    b.setAttribute(
                      "aria-label",
                      `${i.nome}: ${na ? "dado " + i.freq + ", sem variação " + NO[jan] : varTxt(i, jan) + " " + NO[jan]}. Último valor ${i.valor_txt}. Ver o gráfico`,
                    );
                    return b;
                  }),
                ),
              ),
            ),
        );
        marca(s);
      });
      explica(
        s,
        "o fundo fica azul quando o indicador subiu e laranja quando caiu; quanto mais forte a cor, maior o movimento em relação ao que a série costuma oscilar no mesmo prazo. A cor não diz se a mudança é boa ou ruim. “2×” quer dizer o dobro da oscilação típica daquele prazo.",
        "mostra de uma vez onde o mercado se mexeu mais do que o comum, sem comparar juros, bolsa e câmbio pelo tamanho bruto da variação.",
      );
    }
    if (mostra("monitor")) {
      const s = secao(
        "Monitor de mercado",
        `Último valor, variações e posição no histórico. Clique num indicador para ver o gráfico. Juros, spreads e expectativas variam em pontos-base (bps; 100 bps = 1 ponto percentual); preços em %; VIX e NFCI em pontos. Só aparecem as variações que fazem sentido para a frequência da série. Percentil: posição do último valor nos últimos ${VG.janela_percentil_anos || 10} anos.`,
      );
      s.id = "monitor-de-mercado";
      s.appendChild(vgPersonalizar(P, redesenhar));
      const cab = el("tr"),
        tab = el("table", {class: "vg-tab", "data-compacta": "0", "data-ordem": "0"}, el("thead", {}, cab));
      const linhas = Object.fromEntries(
        INDS.map((i) => {
          const nomeTd = el(
            "td",
            {class: "vg-nome"},
            i.sem_dados ? el("span", {text: i.curto || i.nome}) : btInd(i, "mm-nm", i.curto || i.nome),
            vgFichaBtn(i.ficha, i.nome),
          );
          if (i.sem_dados) return [i.id, el("tr", {}, nomeTd, el("td", {colspan: 8, class: "vg-na", text: "Sem dados nesta atualização"}))];
          nomeTd.firstChild.title = i.nome;
          const r = el(
            "tr",
            {},
            nomeTd,
            el(
              "td",
              {class: "num mm-ult", "data-csv": i.valor_txt},
              el("b", {text: i.valor_txt}),
              el("small", {
                class: "vg-data" + (i.atrasado ? " atrasado" : ""),
                text: qdRef(i.data, i.freq),
                title:
                  (i.atrasado ? "Dado mais antigo que o esperado para uma série " + i.freq + ". " : "") +
                  "Fonte: " +
                  i.fonte +
                  (i.nota ? ". " + i.nota : ""),
              }),
            ),
            el("td", {class: "mm-dt", text: dataNumero(i.data)}), // só na tabela baixada; na tela a data fica embaixo do valor
            ...VG_JANELAS.map(([k]) =>
              el("td", {class: "num vg-var", "data-k": k, style: i.var[k] == null ? "" : `--vg:${vgCor(i.var_z[k])}`, text: varTxt(i, k)}),
            ),
            el("td", {class: "mm-pct"}, vgPct(i)),
            el("td", {class: "vg-sp"}, vgSpark(i.spark)),
          );
          r.onclick = (e) => {
            if (!e.target.closest("button")) ver(i, nomeTd.firstChild);
          };
          return [i.id, r];
        }),
      );
      const montar = () => {
        // por grupo, ou uma lista só com o maior movimento primeiro
        cab.replaceChildren(
          el("th", {scope: "col", text: "Indicador"}),
          el("th", {scope: "col", class: "num", text: "Último"}),
          el("th", {class: "mm-dt", text: "Data"}),
          ...VG_JANELAS.map(([k, n]) => {
            const b = el(
              "button",
              {
                type: "button",
                class: "ordena",
                title: porMov === k ? "Voltar aos grupos" : `Ordenar pelo maior movimento ${NO[k]}, em relação ao normal de cada série`,
              },
              el("span", {text: n}),
              el("span", {class: "seta", "aria-hidden": "true"}),
            );
            const th = el("th", {scope: "col", class: "num ordenavel", "data-k": k}, b);
            if (porMov === k) th.setAttribute("aria-sort", "descending");
            b.onclick = () => {
              porMov = porMov === k ? null : k;
              montar();
              cab.querySelector(`th[data-k=${k}] button`).focus();
            };
            return th;
          }),
          el("th", {scope: "col", class: "mm-pct", text: "Percentil"}),
          el("th", {scope: "col", class: "vg-sp", text: "12 meses"}),
        );
        [...tab.tBodies].forEach((x) => x.remove());
        if (porMov)
          tab.append(
            el(
              "tbody",
              {},
              [...INDS]
                .sort((a, b) => (b.sem_dados ? -2 : zAbs(b, porMov)) - (a.sem_dados ? -2 : zAbs(a, porMov)))
                .map((i) => linhas[i.id]),
            ),
          );
        else
          (VG.grupos || []).forEach(([g, nome]) => {
            const L = INDS.filter((i) => i.grupo === g);
            if (L.length)
              tab.append(
                el(
                  "tbody",
                  {},
                  el("tr", {class: "vg-grupo"}, el("th", {colspan: 9, scope: "colgroup", text: nome})),
                  L.map((i) => linhas[i.id]),
                ),
              );
          });
      };
      montar();
      s.appendChild(el("div", {class: "tabela-wrap"}, tab));
      setas(tab, ".mm-nm");
      aoMudar.push(() => {
        tab.dataset.jan = jan;
        tab.querySelectorAll("tbody tr").forEach((r) => r.classList.remove("sel"));
        if (linhas[sel]) linhas[sel].classList.add("sel");
        marca(tab);
      });
      s.appendChild(
        el("p", {
          class: "regiao-fontes",
          text:
            "Fontes: " +
            [...new Set(INDS.map((i) => i.fonte))].join("; ") +
            ". * = histórico menor que " +
            (VG.janela_percentil_anos || 10) +
            " anos. Data em laranja = dado mais antigo que o normal para a frequência da série.",
        }),
      );
      explica(
        s,
        "cada linha mostra o último dado disponível e quanto ele mudou. Clique no título Dia, Semana, Mês ou No ano para pôr primeiro o que mais se mexeu em relação ao normal; clique de novo para voltar aos grupos. O fundo das variações segue as cores do mapa. O percentil mostra se o nível atual é alto ou baixo para a própria história do indicador.",
        "é o resumo de onde estão juros, inflação, câmbio, bolsa, commodities e risco em um só lugar; cada nome abre o gráfico e o ícone de informação abre a ficha do indicador.",
      );
    }
    if (V.length && aoMudar.length) {
      conteudo.appendChild(painel);
      ver(porZ(jan)[0] || V[0]);
    }
  }
}

// O que mudou?
function vgMudou({mostra}) {
  // ---------- O que mudou?
  if (!mostra("mudou")) return;
  const M = VG.mudou || {},
    R = VG.regras || {};
  const s = secao(
    "O que mudou? Sinais dos números",
    "Frases montadas automaticamente por regras fixas, só com os dados do site. Elas descrevem o que aconteceu; não dizem por quê.",
  );
  const bloco = (titulo, regra, itens, vazio) => {
    const d = el("div", {class: "vg-mudou"}, el("h3", {class: "resumo-tit", text: titulo}));
    if (itens.length) d.appendChild(el("ul", {}, itens));
    else d.appendChild(el("p", {class: "sub", text: vazio}));
    d.appendChild(el("p", {class: "vg-regra", text: "Regra: " + regra}));
    s.appendChild(d);
  };
  bloco(
    "Maiores movimentos",
    `variação do último pregão com pelo menos ${String(R.movimento_z_minimo).replace(".", ",")} vezes o desvio-padrão das variações diárias dos ${R.movimento_janela_pregoes} pregões anteriores; até ${R.movimento_max} itens, dados com até ${R.movimento_dias_max} dias.`,
    (M.movimentos || []).map((x) => el("li", {text: x.texto})),
    "Nenhum indicador diário teve movimento fora do comum no último pregão.",
  );
  bloco(
    "Revisões de expectativas (Focus)",
    `mudança da mediana do Focus em ${R.focus_semanas} semanas acima de ${Object.entries(R.focus_limiares || {})
      .map(([k, v]) => `${k} ${String(v).replace(".", ",")}`)
      .join(", ")} (pontos percentuais; câmbio em R$), para este ano e o próximo.`,
    (M.expectativas || []).map((x) => el("li", {text: x.texto})),
    "Nenhuma revisão relevante nas últimas semanas.",
  );
  bloco(
    "Inclinação das curvas",
    `diferença entre a taxa longa e a curta, comparada com um mês antes; destaque quando muda pelo menos ${R.inclinacao_bps_br} bps no Brasil ou ${R.inclinacao_bps_eua} bps nos EUA.`,
    (M.inclinacao || []).map((x) =>
      el("li", {class: x.relevante ? "forte" : "", text: x.texto + (x.relevante ? "" : " Mudança dentro do normal.")}),
    ),
    "Sem dados de inclinação.",
  );
  const DIV = VG.divulgacoes || [];
  const entendaDiv = (nome) => {
    const d = DIV.find((x) => x.chaves.some((k) => nome.toLowerCase().includes(k.toLowerCase())));
    if (!d) return null;
    return el(
      "details",
      {class: "vg-div"},
      el("summary", {text: "Entenda: " + d.nome}),
      el(
        "dl",
        {},
        [
          ["O que foi divulgado", d.o_que],
          ["O que mede", d.mede],
          ["Por que o mercado acompanha", d.por_que],
          ["Como ler a surpresa", d.surpresa],
          ["Ativos e canais", d.ativos],
          ["Olhe junto", d.junto],
        ].flatMap(([a, b]) => [el("dt", {text: a}), el("dd", {text: b})]),
      ),
    );
  };
  bloco(
    "Divulgações recentes",
    "resultados publicados nos últimos dias no calendário econômico; surpresa = resultado menos consenso.",
    (M.divulgacoes || []).map((r) =>
      el(
        "li",
        {},
        el("span", {class: "q", text: `${fd(r[0].slice(0, 10))} · ${r[1]} · `}),
        el("b", {text: r[2]}),
        `: ${r[5]}` + (r[4] ? ` (consenso ${r[4]}${r[6] ? "; surpresa " + r[6] : ""})` : ""),
        entendaDiv(r[2]),
      ),
    ),
    "Nenhuma divulgação com resultado nos últimos dias.",
  );
  bloco(
    "Próximos eventos",
    "próximos 7 dias do calendário econômico e das datas oficiais (Copom, Fed, IBGE).",
    (M.proximos || []).map((r) =>
      el(
        "li",
        {},
        el("span", {class: "q", text: `${fd(r[0].slice(0, 10))}${r[0].length > 10 ? " " + r[0].slice(11, 16) : ""} · ${r[1]} · `}),
        r[2],
        r[3] ? ` (consenso ${r[3]})` : "",
        entendaDiv(r[2]),
      ),
    ),
    "Sem eventos nos próximos 7 dias.",
  );
  bloco(
    "Mudanças de cenário",
    `indicador que entrou nos ${100 - R.extremo_alto}% mais altos ou ${R.extremo_baixo}% mais baixos da própria história no último mês, e decisões de juros do Copom e do Fed nos últimos ${R.decisao_juros_dias} dias.`,
    (M.cenario || []).map((x) => el("li", {text: x.texto})),
    "Nenhuma mudança de faixa histórica nem decisão de juros recente.",
  );
  s.appendChild(el("p", {class: "sub", text: "A leitura escrita do cenário, com fontes, fica mais abaixo nesta página."}));
}

// Curvas de juros: hoje e há um tempo.
function vgCurvas({modo, mostra}) {
  // ---------- Curvas (grade 2x2 desde 16/12/2026: dica com a taxa de hoje, a de um mês antes e a diferença em bps; só os prazos calculados, sem interpolar)
  if (mostra("curvas")) {
    const C = VG.curvas || {};
    const s = secao(
      "Curvas de juros: hoje e há um mês",
      "Brasil: DI futuro em prazos fixos (B3), juro real e inflação implícita das NTN-B (ANBIMA), calculados pelo site. EUA: Treasuries (Tesouro dos EUA via FRED).",
    );
    const ig = modo === "resumo" && document.getElementById("ini-grade-b");
    if (ig) ig.prepend(s); // na página inicial, logo depois das notícias
    const grade = el("div", {class: "vg-curvas vg-2x2"});
    s.appendChild(grade);
    const corH = COR[0],
      corM = ESCURO() ? "#7C8DA3" : "#8A9BB0",
      fP = (p) => (p < 1 ? Math.round(p * 12) + " meses" : p === 1 ? "1 ano" : p + " anos");
    [
      ["nominal", "Brasil: juro nominal (DI)"],
      ["real", "Brasil: juro real (NTN-B)"],
      ["implicita", "Brasil: inflação implícita"],
      ["eua", "EUA: Treasuries"],
    ].forEach(([k, tit]) => {
      const c = C[k];
      if (!c || !c.hoje) return;
      const box = el(
        "div",
        {class: "vg-curva grafico"},
        el(
          "h3",
          {class: "resumo-tit"},
          tit,
          c.data_mes ? el("small", {text: `${fd(c.data).slice(0, 5)} contra ${fd(c.data_mes).slice(0, 5)}`}) : null,
        ),
      );
      grade.appendChild(box);
      const W = Math.max(280, Math.min(640, box.clientWidth || 300)),
        H = 190,
        m = {l: 42, r: 12, t: 10, b: 28};
      const pts = (arr) => c.prazos.map((p, j) => [p, arr ? arr[j] : null]).filter((x) => x[1] != null);
      const h = pts(c.hoje),
        mm = pts(c.mes),
        todos = [...h, ...mm].map((x) => x[1]);
      const x = (k === "eua" ? d3.scaleLog() : d3.scaleLinear()).domain(d3.extent(c.prazos)).range([m.l, W - m.r]);
      const ext = d3.extent(todos),
        folga = (ext[1] - ext[0]) * 0.15 || 0.2,
        y = d3.scaleLinear([ext[0] - folga, ext[1] + folga], [H - m.b, m.t]);
      const svg = d3
        .create("svg")
        .attr("viewBox", `0 0 ${W} ${H}`)
        .attr("width", "100%")
        .attr("role", "img")
        .attr("aria-label", `${tit}: hoje e há um mês`);
      svg
        .append("g")
        .attr("class", "grade")
        .selectAll("line")
        .data(y.ticks(4))
        .join("line")
        .attr("x1", m.l)
        .attr("x2", W - m.r)
        .attr("y1", y)
        .attr("y2", y);
      svg
        .append("g")
        .attr("class", "eixo")
        .attr("transform", `translate(0,${H - m.b})`)
        .call(
          d3
            .axisBottom(x)
            .tickValues(c.prazos)
            .tickSizeOuter(0)
            .tickFormat((p) => (p < 1 ? Math.round(p * 12) + "m" : p + "a")),
        );
      svg
        .append("g")
        .attr("class", "eixo")
        .attr("transform", `translate(${m.l},0)`)
        .call(
          d3
            .axisLeft(y)
            .ticks(4)
            .tickSize(0)
            .tickPadding(6)
            .tickFormat((v) => String(v.toFixed(1)).replace(".", ",")),
        )
        .call((e) => e.select(".domain").remove());
      const ln = d3.line(
        (p) => x(p[0]),
        (p) => y(p[1]),
      );
      if (mm.length)
        svg
          .append("path")
          .attr("fill", "none")
          .attr("stroke", corM)
          .attr("stroke-width", 2)
          .attr("stroke-dasharray", "4 3")
          .attr("d", ln(mm));
      svg.append("path").attr("fill", "none").attr("stroke", corH).attr("stroke-width", 2.4).attr("d", ln(h));
      h.forEach((p) =>
        svg
          .append("circle")
          .attr("cx", x(p[0]))
          .attr("cy", y(p[1]))
          .attr("r", 3)
          .attr("fill", corH)
          .append("title")
          .text(`${fP(p[0])}: ${String(p[1].toFixed(2)).replace(".", ",")}%`),
      );
      // dica: o prazo calculado mais perto do ponteiro, com as duas taxas e a diferença
      const guia = svg
        .append("line")
        .attr("class", "mira")
        .attr("y1", m.t)
        .attr("y2", H - m.b)
        .attr("visibility", "hidden");
      const mk = svg.append("g");
      const tip = el("div", {class: "tip"});
      tip.hidden = true;
      const sair = () => {
        tip.hidden = true;
        guia.attr("visibility", "hidden");
        mk.selectAll("*").remove();
      };
      svg
        .append("rect")
        .attr("x", m.l)
        .attr("y", m.t)
        .attr("width", W - m.l - m.r)
        .attr("height", H - m.t - m.b)
        .attr("fill", "transparent")
        .style("touch-action", "pan-y")
        .on("pointermove pointerdown", (ev) => {
          const [sx] = d3.pointer(ev),
            p = d3.least(c.prazos, (q) => Math.abs(x(q) - sx)),
            j = c.prazos.indexOf(p),
            a = c.hoje[j],
            b = c.mes ? c.mes[j] : null;
          if (a == null) return sair();
          guia.attr("x1", x(p)).attr("x2", x(p)).attr("visibility", "visible");
          mk.selectAll("*").remove();
          mk.append("circle").attr("cx", x(p)).attr("cy", y(a)).attr("r", 4).attr("fill", corH);
          if (b != null) mk.append("circle").attr("cx", x(p)).attr("cy", y(b)).attr("r", 3.5).attr("fill", corM);
          const lin = (n, v, cor) => {
            const s1 = el("span", {text: n});
            if (cor) s1.style.color = cor;
            return el("div", {class: "tr"}, s1, el("span", {text: v}));
          };
          const hojeL = lin(`Hoje, ${fd(c.data).slice(0, 5)}`, fBR(a, 2) + "%", corH),
            mesL = b != null ? lin(`Um mês antes, ${fd(c.data_mes).slice(0, 5)}`, fBR(b, 2) + "%", corM) : null;
          tip.replaceChildren(
            el("div", {class: "th", text: "Prazo de " + fP(p)}),
            ...(b != null && b > a ? [mesL, hojeL] : [hojeL, mesL].filter(Boolean)),
            ...(b != null ? [lin("Diferença", sinalBps((a - b) * 100).replace(/^-/, "−"))] : []),
          );
          tip.hidden = false;
          const [px, py] = d3.pointer(ev, box),
            bw = box.clientWidth || W,
            w = tip.offsetWidth;
          let left = px + 14;
          if (left + w > bw) left = px - w - 14;
          tip.style.left = Math.max(0, left) + "px";
          tip.style.top = Math.max(0, py - 12) + "px";
        })
        .on("pointerleave", sair);
      box.appendChild(svg.node());
      box.appendChild(tip);
      box.appendChild(el("p", {class: "sub", text: `Linha cheia: ${fd(c.data)}` + (c.data_mes ? `. Tracejada: ${fd(c.data_mes)}.` : ".")}));
    });
    explica(
      s,
      "cada ponto é a taxa para um prazo. Curva subindo da esquerda para a direita indica juros mais altos nos prazos longos; a distância entre a linha cheia e a tracejada mostra quanto a curva mudou em um mês. Passe o mouse para ver as duas taxas e a diferença em pontos-base (100 bps = 1 ponto percentual).",
      "a forma da curva resume o que o mercado espera para os juros e quanto cobra para emprestar por mais tempo. As curvas completas, com todos os vencimentos, estão na página Juros.",
    );
  }
}

// Indicadores perto dos extremos.
function vgExtremos({mostra}) {
  // ---------- Extremos
  if (!mostra("extremos")) return;
  const R = VG.regras || {};
  // janela de 5 ou 10 anos, abrindo em 5 (pedido de 23/12/2026)
  const POR = {5: VG.extremos_5 || [], 10: VG.extremos || []};
  const s = secao(
    "Indicadores em extremos históricos",
    `Indicadores cujo nível atual está entre os ${100 - R.destaque_alto}% mais altos ou os ${R.destaque_baixo}% mais baixos da janela escolhida. Séries com menos de 5 anos de histórico ficam de fora.`,
  );
  const janelas = el("div", {class: "qh-per", role: "group", "aria-label": "Janela de comparação"}),
    corpoE = el("div", {"aria-live": "polite"});
  const desenhar = (anos) => {
    janelas.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.anos === anos)));
    corpoE.replaceChildren();
    const E = POR[anos];
    if (!E.length) {
      corpoE.appendChild(el("p", {class: "sub", text: `Nenhum indicador está em extremo nos últimos ${anos} anos.`}));
      return;
    }
    tabela(
      corpoE,
      ["Indicador", "Agora", "Mais alto que", "Histórico", "Dado de"],
      E.map((x) => [
        x.nome,
        el("b", {text: x.valor_txt}),
        el(
          "span",
          {class: "ext-pos"},
          el("i", {style: `width:${x.percentil}%`}),
          el("span", {text: `${Math.round(x.percentil)}% ${{mensal: "dos meses", semanal: "das semanas"}[x.freq] || "dos dias"}`}),
        ),
        `${x.anos_hist > anos - 0.2 ? anos : String(x.anos_hist).replace(".", ",")} anos`,
        fd(x.data),
      ]),
    );
    const tb = corpoE.querySelector("table");
    tb.className = "extremos";
    tb.dataset.compacta = "0";
  };
  [5, 10].forEach((n) => {
    const b = el("button", {type: "button", "data-anos": n, text: `${n} anos`});
    b.onclick = () => desenhar(n);
    janelas.appendChild(b);
  });
  s.append(janelas, corpoE);
  desenhar(5);
  explica(
    s,
    "percentil 95 quer dizer que o valor atual só foi superado em 5% dos dias do período. Em 5 anos o retrato é o do ciclo recente; em 10, um nível que parece alto pode já ter sido comum. Um nível extremo não é previsão de reversão: a série pode ficar no extremo por muito tempo.",
    "mostra onde o mercado está esticado em relação à própria história e ajuda a decidir o que acompanhar com mais atenção.",
  );
}

// Monitores: atalhos.
function vgAtalhos({mostra}) {
  // ---------- Monitores (atalhos para os painéis completos)
  if (!(mostra("monitores") && (VG.monitores || []).length)) return;
  const s = secao("Monitores", "Atalhos para os painéis completos, com o número que resume cada tema.");
  s.appendChild(
    el(
      "div",
      {class: "vg-mon"},
      VG.monitores.map((m) =>
        el(
          "a",
          {class: "vg-mon-i", href: m.link},
          el("i", {"data-lucide": m.icone || "arrow-up-right"}),
          el("span", {}, el("b", {text: m.titulo}), el("span", {text: m.texto})),
        ),
      ),
    ),
  );
}

// Entenda o cenário.
function vgEntenda({mostra}) {
  // ---------- Entenda o cenário
  if (!(mostra("entenda") && (VG.entenda || []).length)) return;
  const s = secao(
    "Entenda o cenário",
    "Como inflação, atividade, política monetária, contas públicas, câmbio e preços dos ativos se ligam. Abra cada tema.",
  );
  VG.entenda.forEach((t) => s.appendChild(el("details", {class: "vg-ent"}, el("summary", {text: t.titulo}), el("p", {text: t.texto}))));
  s.appendChild(
    el("p", {
      class: "ed-aviso",
      text: "Relações gerais, que podem não valer em todos os momentos. Conteúdo educacional; não é recomendação de investimento.",
    }),
  );
}
