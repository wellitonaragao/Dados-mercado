// ============================================================ Resumo: últimas notícias (carrossel; pedido de 15/12/2026)
// O arquivo vem do ramo "noticias" do repositório, gravado de hora em hora pelo Actions (scripts/coleta/ultimas_noticias.py);
// se não abrir, fica a cópia guardada na geração da página. Cada notícia abre no site do veículo.
const NT_TEMA = {mercado: ["azul", "Mercado"], politica: ["violeta", "Política"], geopolitica: ["amarelo", "Geopolítica"]};
function ntURL() {
  const h = location.hostname,
    dono = h.endsWith(".github.io") ? h.split(".")[0] : "wellitonaragao";
  const repo = h.endsWith(".github.io") ? location.pathname.split("/")[1] || "Dados-mercado" : "Dados-mercado";
  return `https://raw.githubusercontent.com/${dono}/${repo}/noticias/ultimas.json?h=${new Date().toISOString().slice(0, 13)}`;
}
function ntQuando(x) {
  if (!x.quando) return "";
  const t = new Date(x.quando),
    agora = new Date(),
    min = Math.round((agora - t) / 60000);
  if (x.so_dia) return t.toLocaleDateString("pt-BR", {day: "2-digit", month: "2-digit"});
  if (min >= 0 && min < 60) return `há ${Math.max(1, min)} min`;
  const hh = t.toLocaleTimeString("pt-BR", {hour: "2-digit", minute: "2-digit"});
  const dia = (d) => d.toLocaleDateString("pt-BR"),
    ontem = new Date(agora - 864e5);
  return dia(t) === dia(agora)
    ? "hoje, " + hh
    : dia(t) === dia(ontem)
      ? "ontem, " + hh
      : t.toLocaleDateString("pt-BR", {day: "2-digit", month: "2-digit"}) + ", " + hh;
}
function ultimasNoticias(alvo = conteudo) {
  const sec = el(
    "section",
    {class: "bloco noticias-car nt-feed", id: "ultimas-noticias"},
    el("h2", {text: "Últimas notícias"}),
    el("p", {
      class: "sub",
      text: "Mercado, política e geopolítica no g1, no Valor, na Investidor Institucional e no Blog do IBRE (FGV). Atualizado de hora em hora; cada notícia abre no site do veículo.",
    }),
  );
  alvo.appendChild(sec);
  // lista compacta (pedido de 16/12/2026): filtros só com os temas que existem no arquivo, foto só na primeira, sem troca automática
  const filtros = el("div", {class: "nt-fl", role: "group", "aria-label": "Filtrar notícias por tema"});
  const lista = el("ul", {class: "nt-lista"}),
    mais = el("button", {type: "button", class: "opcao nt-mais", text: "Mostrar mais notícias"});
  const rodape = el("p", {class: "nota nt-origem"});
  sec.append(filtros, lista, mais, rodape);
  let L = [],
    filtro = "todas",
    qtd = 7;
  const capa = (x) => {
    const im = el("img", {src: x.imagem, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer"});
    im.onerror = () => im.closest(".nt-foto")?.remove();
    return el("div", {class: "nt-foto"}, im);
  };
  function pintar() {
    const temas = Object.keys(NT_TEMA).filter((k) => L.some((x) => x.tema === k));
    if (filtro !== "todas" && !temas.includes(filtro)) filtro = "todas";
    filtros.replaceChildren(
      ...[["todas", "Todas"], ...temas.map((k) => [k, NT_TEMA[k][1]])].map(([k, t]) => {
        const b = el("button", {type: "button", text: t, "aria-pressed": k === filtro ? "true" : "false"});
        b.onclick = () => {
          filtro = k;
          qtd = 7;
          pintar();
        };
        return b;
      }),
    );
    filtros.hidden = temas.length < 2;
    const F = L.filter((x) => filtro === "todas" || x.tema === filtro);
    lista.replaceChildren(
      ...F.slice(0, qtd).map((x, i) => {
        const [cor, rot] = NT_TEMA[x.tema] || ["neutro", "Notícia"];
        return el(
          "li",
          {class: i ? "" : "top"},
          el(
            "a",
            {href: x.link, target: "_blank", rel: "noopener", "aria-label": `${x.titulo} (${x.fonte}, abre o site do veículo)`},
            !i && x.imagem ? capa(x) : null,
            el(
              "div",
              {class: "nt-meta"},
              el("time", {text: ntQuando(x)}),
              el("span", {class: `pill ${cor}`, text: rot}),
              el("span", {text: x.fonte}),
            ),
            el("h3", {text: x.titulo}),
          ),
        );
      }),
    );
    mais.hidden = F.length <= qtd;
  }
  mais.onclick = () => {
    qtd += 6;
    pintar();
    lista.children[qtd - 6]?.querySelector("a")?.focus();
  };
  function usar(N, origem) {
    const novos = ((N && N.itens) || []).filter((x) => x.titulo && /^https?:/.test(x.link || ""));
    if (!novos.length) return false;
    L = novos;
    pintar();
    rodape.textContent =
      (N.atualizado
        ? `Lido em ${new Date(N.atualizado).toLocaleString("pt-BR", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"})}`
        : "Manchetes da coleta diária") +
      (origem === "copia" ? " (cópia guardada na página)" : "") +
      ". Títulos e fotos são dos veículos; o site não resume nem comenta as notícias.";
    return true;
  }
  const falhou = () => {
    if (!L.length) lista.replaceChildren(el("li", {class: "nota", text: "As notícias não abriram agora. Tente de novo mais tarde."}));
  };
  if (!usar(D.noticias, "copia")) lista.replaceChildren(el("li", {class: "nota", text: "Buscando as últimas notícias…"}));
  const buscar = () =>
    fetch(ntURL(), {cache: "no-store"})
      .then((r) => (r.ok ? r.json() : null))
      .then((N) => {
        if (!usar(N, "ramo")) falhou();
      })
      .catch(falhou);
  buscar();
  const rel = setInterval(() => {
    if (!sec.isConnected) {
      clearInterval(rel);
      return;
    }
    if (!document.hidden) buscar();
  }, 30 * 60000);
  PARAR_VIVO.push(() => clearInterval(rel));
}

// ============================================================ Resumo do dia em três níveis (pedido de 16/12/2026)
// Em 30 segundos: os pontos de "O que mudou". Resumo executivo: o texto do dia, como antes. Análise completa: a manchete de cada
// região, que leva aos temas com fontes mais abaixo, e os riscos. Os textos são os mesmos de config/cenario.json, sem cortes nem reescrita.
function resumoNiveis(R, alvo = conteudo) {
  const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"],
    MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const dt = R.atualizado_em ? pData(R.atualizado_em) : null;
  const quando = dt ? `${DIAS[dt.getUTCDay()]}, ${dt.getUTCDate()} de ${MESES[dt.getUTCMonth()]} de ${dt.getUTCFullYear()}` : "";
  const sec = el("section", {class: "bloco ini-resumo", id: "resumo-do-dia"});
  alvo.appendChild(sec);
  sec.appendChild(
    el("div", {class: "rn-cab"}, el("h2", {text: "Resumo do dia"}), quando ? el("span", {class: "rn-data", text: quando}) : null),
  );
  const paras = (R.resumo_geral || "")
    .split(/\n\s*\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  const focos = REGIOES.map(([id, nome]) => [id, nome, (R.focos || []).find((x) => x.id === id) || {}]).filter(
    ([, , f]) => f.manchete || (f.temas || []).length,
  );
  // leitura do dia (21/12/2026): título, abertura, história, número do dia com gráfico, notas curtas e "Fique atento".
  // Sem o bloco "edicao" do mesmo dia, fica o texto corrido de antes.
  const ED = R.edicao && R.edicao.data === R.atualizado_em && R.edicao.titulo ? R.edicao : null;
  const irPara = (s) => {
    const top = Math.round(s.getBoundingClientRect().top + scrollY - topoFixo());
    scrollTo({top, behavior: REDUZIDO ? "auto" : "smooth"});
    s.setAttribute("tabindex", "-1");
    s.focus({preventScroll: true});
  };
  const partes = (t) => (t || "").split(/\n\s*\n/).filter(Boolean);
  const leitura = () => {
    const nm = ED.numero || {},
      ind = nm.indicador && qdInd(nm.indicador),
      diaSem = (d) => {
        const t = pData(d);
        return `${DIAS[t.getUTCDay()]} (${d.slice(8, 10)}/${d.slice(5, 7)})`;
      };
    let num = null;
    if (nm.valor) {
      num = el(
        ind ? "button" : "div",
        {class: "ld-num"},
        el("b", {text: nm.valor}),
        el("span", {text: nm.texto || ""}),
        ind ? qdSpark(ind.spark, 232, 56) : null,
        ind ? el("small", {text: `${ind.nome}, 12 meses. Ver o gráfico`}) : null,
      );
      if (ind) {
        num.type = "button";
        num.onclick = () => qdHistorico(qdObj(ind, "Número do dia"), num);
      }
    }
    // no formato de newsletter (21/12/2026): carta de abertura com o que vem na edição, a história, notas curtas e "Fique atento"
    const h = new Date().getHours(),
      oi = h < 5 || h >= 18 ? "Boa noite," : h < 12 ? "Bom dia," : "Boa tarde,";
    const notas = (ED.notas || []).map((n) =>
      el(
        "div",
        {},
        el("h4", {text: n.titulo}),
        partes(n.texto).map((x) => el("p", {text: x})),
      ),
    );
    const indice = notas.length
      ? el(
          "nav",
          {class: "ld-idx", "aria-label": "Nesta edição"},
          el("h4", {text: "Nesta edição"}),
          el(
            "ul",
            {},
            [
              ...notas.map((n, i) => [ED.notas[i].titulo, () => n]),
              ...MAIS.map((m) => [
                m.nome,
                () => {
                  irTopo(m.id);
                  return m.p;
                },
              ]),
            ].map(([t, alvoDe]) => {
              const b = el("button", {type: "button", text: t});
              b.onclick = () => irPara(alvoDe());
              return el("li", {}, b);
            }),
          ),
        )
      : null;
    return [
      el(
        "article",
        {class: "carta ld"},
        el("h3", {class: "ld-tit", text: ED.titulo}),
        indice || num ? el("div", {class: "ld-lado"}, indice, num) : null,
        el(
          "div",
          {class: "ld-txt"},
          ED.abertura
            ? el(
                "div",
                {class: "ld-abre"},
                el("p", {text: oi}),
                partes(ED.abertura).map((x) => el("p", {text: x})),
                el("p", {text: "Boa leitura."}),
              )
            : null,
          paras.map((x) => el("p", {text: x})),
        ),
      ),
      notas.length ? el("div", {class: "ld-notas"}, notas) : null,
      (ED.atento || []).length
        ? el(
            "div",
            {class: "ld-atento"},
            el("h4", {text: "Fique atento"}),
            el(
              "ul",
              {},
              ED.atento.map((a) => el("li", {}, a.quando ? el("b", {text: diaSem(a.quando) + " "}) : null, a.texto)),
            ),
          )
        : null,
    ].filter(Boolean);
  };
  // três botões no alto do bloco: Resumo do dia, Posicionamento e Política (pedido de 23/12/2026; antes, blocos recolhidos no pé).
  // Os níveis de leitura ficam só dentro de "Resumo do dia".
  const PR = D.pol_recente || {},
    PO = D.pos_recente || {},
    MAIS = [];
  const mais = (id, nome, destaque, corpoM, href) =>
    MAIS.push({
      id,
      nome,
      p: el(
        "div",
        {role: "tabpanel", id, "aria-labelledby": "rn-s-" + id, class: "pol-texto rn-mais", hidden: ""},
        destaque ? el("p", {class: "rn-destaque", text: destaque}) : null,
        corpoM,
        el("a", {class: "rn-aba", href}, `Ir para a aba ${nome}`, el("i", {"data-lucide": "arrow-right"})),
      ),
    });
  const datado = (d) => (d ? el("div", {class: "meta-analise"}, el("span", {text: `Texto de ${fd(d)}`}), seloIdade(d)) : null);
  {
    const txt = (PR.resumo_mercado || []).length ? PR.resumo_mercado : partes(PR.sintese),
      av = el("div");
    avisoDepois(av, PR.depois);
    const prox = (PR.agenda || []).filter((x) => x.data && x.data >= HOJE_PAG).slice(0, 3);
    if (PR.manchete || txt.length)
      mais(
        "politica-resumo",
        "Política",
        PR.manchete,
        [
          datado(PR.texto_em),
          av,
          ...txt.map((x) => el("p", {text: x})),
          prox.length
            ? el(
                "p",
                {class: "pol-datas"},
                el("b", {text: "Próximas datas: "}),
                prox.map((x) => `${fd(x.data).slice(0, 5)}, ${x.evento.charAt(0).toLowerCase() + x.evento.slice(1)}`).join("; ") + ".",
              )
            : null,
        ],
        "politica.html#politica",
      );
  }
  if (PO.sintese) {
    const [ini, resto] = primeiraFrase(PO.sintese.trim());
    mais(
      "posicionamento-resumo",
      "Posicionamento",
      ini,
      [datado(PO.texto_em), ...partes(resto).map((x) => el("p", {text: x}))],
      "posicionamento.html#posicionamento",
    );
  }
  MAIS.sort((a, b) => (b.id === "posicionamento-resumo") - (a.id === "posicionamento-resumo")); // ordem pedida: Posicionamento antes de Política
  const NIV = [
    [
      "r30",
      "Em 30 segundos",
      (R.mudancas || []).length
        ? () => [
            el(
              "ol",
              {class: "rn-30"},
              R.mudancas.map((x) => el("li", {text: x})),
            ),
            el("p", {
              class: "sub",
              text: "Resumo a partir das publicações da FGV IBRE, do Banco Central, do Fed, do BCE, do BIS e de outras fontes citadas em cada ponto, com os números deste site. Não é recomendação de investimento.",
            }),
          ]
        : null,
    ],
    [
      "rex",
      ED ? "Leitura do dia" : "Resumo executivo",
      ED
        ? leitura
        : paras.length
          ? () => {
              const g0 = paras[0],
                i = g0.search(/[.!?]\s/);
              return [
                el(
                  "article",
                  {class: "carta"},
                  el("p", {}, i > 0 ? el("span", {class: "lead", text: g0.slice(0, i + 1)}) : null, i > 0 ? g0.slice(i + 2) : g0),
                  paras.slice(1).map((x) => el("p", {text: x})),
                ),
              ];
            }
          : null,
    ],
    [
      "rco",
      "Análise completa",
      focos.length || (R.riscos || []).length
        ? () => [
            focos.length
              ? el(
                  "div",
                  {class: "rn-reg"},
                  focos.map(([id, nome, f]) => {
                    const b = el("button", {
                      type: "button",
                      class: "rn-ir",
                      text: `Ler os ${(f.temas || []).length} temas de ${nome}, com fontes`,
                    });
                    b.onclick = () => {
                      const s = document.getElementById("regiao-" + id);
                      if (!s) return;
                      s.querySelectorAll("details.tema").forEach((x) => {
                        x.open = true;
                      });
                      irPara(s);
                    };
                    const txt = f.leitura ? partes(f.leitura) : [f.manchete].filter(Boolean);
                    return el(
                      "div",
                      {},
                      el("h3", {text: f.titulo ? `${nome}: ${f.titulo}` : nome}),
                      txt.map((x) => el("p", {text: x})),
                      (f.temas || []).length ? b : null,
                    );
                  }),
                )
              : null,
            (R.riscos || []).length
              ? el(
                  "div",
                  {class: "rn-riscos"},
                  el("h3", {text: "Riscos a acompanhar"}),
                  el(
                    "ul",
                    {},
                    R.riscos.map((r) =>
                      el("li", {}, typeof r === "string" ? r : [r.texto, r.link ? " " : null, r.link ? linkExt(r.link, "(fonte)") : null]),
                    ),
                  ),
                )
              : null,
          ]
        : null,
    ],
  ].filter((n) => n[2]);
  if (ED) NIV.sort((a, b) => (b[0] === "rex") - (a[0] === "rex")); // a leitura abre a seção
  const resumoP = el("div", {id: "rn-resumo"});
  let irTopo = () => {};
  if (MAIS.length) {
    const barra = el("div", {class: "rn-abas rn-topo", role: "tablist", "aria-label": "O que ler"});
    const tops = [{id: "rn-resumo", nome: "Resumo do dia", p: resumoP}, ...MAIS];
    resumoP.setAttribute("role", "tabpanel");
    resumoP.setAttribute("aria-labelledby", "rn-s-rn-resumo");
    irTopo = (id, foco) =>
      tops.forEach((t) => {
        const on = t.id === id;
        t.b.setAttribute("aria-selected", String(on));
        t.b.tabIndex = on ? 0 : -1;
        t.p.hidden = !on;
        if (on && foco) t.b.focus();
      });
    tops.forEach((t) => {
      t.b = el("button", {type: "button", role: "tab", id: "rn-s-" + t.id, "aria-controls": t.id, text: t.nome});
      t.b.onclick = () => irTopo(t.id);
      barra.appendChild(t.b);
    });
    barra.addEventListener("keydown", (e) => {
      const i = tops.findIndex((t) => t.b === e.target),
        p = {ArrowRight: 1, ArrowLeft: -1}[e.key];
      if (i < 0 || !p) return;
      e.preventDefault();
      irTopo(tops[(i + p + tops.length) % tops.length].id, true);
    });
    sec.append(barra, resumoP, ...MAIS.map((m) => m.p));
    irTopo("rn-resumo");
  } else sec.append(resumoP);
  if (!NIV.length) {
    resumoP.appendChild(
      el("p", {
        class: "sub",
        text: "O resumo escrito ainda não foi gerado. Os números e as publicações abaixo já são atualizados todo dia.",
      }),
    );
    return;
  }
  let atual = (() => {
    try {
      return localStorage.getItem("dm_resumo_aba");
    } catch (e) {
      return null;
    }
  })();
  if (!NIV.some((n) => n[0] === atual)) atual = NIV[0][0];
  const lista = el("div", {class: "rn-abas", role: "tablist", "aria-label": "Nível de leitura"}),
    corpo = el("div", {class: "rn-corpo"});
  const abas = NIV.map(([k, t, f]) => {
    const b = el("button", {type: "button", role: "tab", id: "rn-t-" + k, "aria-controls": "rn-p-" + k, text: t});
    const p = el("div", {role: "tabpanel", id: "rn-p-" + k, "aria-labelledby": "rn-t-" + k, class: "rn-p rn-" + k}, f());
    corpo.appendChild(p);
    b.onclick = () => escolher(k, false);
    return [k, b, p];
  });
  function escolher(k, foco) {
    atual = k;
    try {
      localStorage.setItem("dm_resumo_aba", k);
    } catch (e) {
      /* segue */
    }
    abas.forEach(([q, b, p]) => {
      const on = q === k;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      p.hidden = !on;
      if (on && foco) b.focus();
    });
  }
  lista.addEventListener("keydown", (e) => {
    const i = abas.findIndex(([q]) => q === atual),
      n = abas.length;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      escolher(abas[(i + 1) % n][0], true);
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      escolher(abas[(i + n - 1) % n][0], true);
    }
    if (e.key === "Home") {
      e.preventDefault();
      escolher(abas[0][0], true);
    }
    if (e.key === "End") {
      e.preventDefault();
      escolher(abas[n - 1][0], true);
    }
  });
  abas.forEach(([, b]) => lista.appendChild(b));
  resumoP.append(lista, corpo);
  escolher(atual, false);
}
