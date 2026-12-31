// ---------------- aba Gráficos: os quadros em volta do gráfico

// Retorno mês a mês do ativo: uma linha por ano.
function grCalendario({E, corpoCal, calendario}, a, m, sd) {
  const A = grMeses(sd),
    todos = A.flatMap((q) => q.m.map((v, i) => ({v, i, a: q.ano}))).filter((q) => q.v != null),
    dp = d3.deviation(todos, (q) => q.v),
    u = sd[sd.length - 1].d;
  if (todos.length < 12) {
    corpoCal.replaceChildren(el("p", {class: "nota", text: "O histórico deste ativo ainda não chega a 12 meses."}));
    return;
  }
  const aberto = (ano, i) => ano === u.getUTCFullYear() && i === u.getUTCMonth() && HOJE_PAG.slice(0, 7) === u.toISOString().slice(0, 7);
  const cel = (v, f, cls = "") =>
    el("td", {
      class: cls,
      style: v == null ? "" : `background:${vgCor(v / f)}`,
      text: v == null ? "" : sinalVar((v > 0 ? "+" : "") + fBR(v, 1)),
    });
  const V = E.anos ? A : A.slice(0, 10),
    tab = el(
      "table",
      {class: "calor gr-meses", "data-compacta": "0"},
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          ["Ano", ...MESC, "No ano"].map((x) => el("th", {scope: "col", text: x})),
        ),
      ),
      el(
        "tbody",
        {},
        V.map((q) =>
          el(
            "tr",
            {},
            el("th", {scope: "row", class: "rot", text: q.ano}),
            q.m.map((v, i) => cel(v, dp, v != null && aberto(q.ano, i) ? "proj" : "")),
            cel(q.t, dp * Math.sqrt(12), "gr-ano"),
          ),
        ),
      ),
    );
  const o = [...todos].sort((q, r) => r.v - q.v),
    quando = (q) => `${grPct(q.v)} em ${MESC[q.i]}/${q.a}`,
    pri = todos.reduce((q, r) => (r.a * 12 + r.i < q.a * 12 + q.i ? r : q));
  const mais =
    A.length > 10
      ? el("button", {type: "button", class: "opcao", text: E.anos ? "Mostrar só 10 anos" : `Mostrar todos os ${A.length} anos`})
      : null;
  if (mais)
    mais.onclick = () => {
      E.anos = !E.anos;
      calendario(a, m, sd);
    };
  corpoCal.replaceChildren(
    el("p", {
      class: "sub",
      text: `${a.n}: variação em % de cada mês, do último fechamento do mês anterior ao último do mês${m === "v" ? "" : m === "brl" ? ", em reais" : ", em dólares"}. Contorno tracejado: o mês ainda não terminou.`,
    }),
    el("div", {class: "tabela-wrap"}, tab),
    ...(mais ? [mais] : []),
    el("p", {
      class: "mm-frase",
      text: `De ${MESC[pri.i]}/${pri.a} para cá, ${fBR(
        d3.mean(todos, (q) => (q.v > 0 ? 100 : 0)),
        0,
      )}% dos meses foram de alta. O melhor foi ${quando(o[0])} e o pior, ${quando(o[o.length - 1])}.`,
    }),
  );
}

// Quem andou junto: correlação com outros ativos.
function grJuntos({E, s, corpoCo, ativo}, a, m) {
  const L = (a[m].co || [])
    .map((v, i) => ({id: GR.refs[i], v}))
    .filter((q) => q.v != null && GR_AT[q.id])
    .sort((q, r) => r.v - q.v);
  if (!L.length) {
    corpoCo.replaceChildren(
      el("p", {class: "nota", text: "O histórico deste ativo ainda é curto para esta conta (mínimo de 40 semanas)."}),
    );
    return;
  }
  const u = L[L.length - 1],
    nome = (q) => GR_AT[q.id].n,
    nu = (v) => sinalVar(fBR(v, 2));
  corpoCo.replaceChildren(
    el("p", {
      class: "sub",
      text: `${a.n}: correlação das variações semanais nos últimos 12 meses${m === "v" ? "" : m === "brl" ? ", tudo em reais" : ", tudo em dólares"}. Clique num ativo para comparar no gráfico.`,
    }),
    el(
      "div",
      {class: "gr-co", role: "list"},
      L.map((q) => {
        const b = el("button", {type: "button", class: "mm-nm", text: nome(q)});
        b.onclick = () => {
          E.sel.add(q.id);
          ativo();
          irParaSecao(s);
        };
        return el(
          "div",
          {role: "listitem"},
          b,
          el("i", {"aria-hidden": "true"}, el("i", {class: q.v < 0 ? "neg" : "", style: `width:${Math.abs(q.v) * 50}%`})),
          el("b", {text: sinalVar((q.v > 0 ? "+" : "") + fBR(q.v, 2))}),
        );
      }),
    ),
    el("p", {
      class: "mm-frase",
      text:
        `${a.n} andou mais junto com ${nome(L[0])} (${nu(L[0].v)})` +
        (u.v < -0.2
          ? ` e mais na direção contrária de ${nome(u)} (${nu(u.v)}).`
          : `. Nenhum destes andou claramente na direção contrária; o mais distante foi ${nome(u)} (${nu(u.v)}).`),
    }),
  );
}

// Tudo o que muda quando muda o ativo ou a moeda.
function grAtivo({ids, grupoDe, E, chip, marcar, topo, moeda, comparar, nums, juntos, quadros, ativo, desenhar, tabela2}) {
  // tudo o que muda quando muda o ativo ou a moeda
  const a = GR_AT[E.id],
    m = grMoeda(a, E.m),
    x = a[m];
  quadros();
  juntos(a, m);
  const tem = grMeus().includes(E.id),
    guardar = el(
      "button",
      {type: "button", class: "alternar gr-guardar", "aria-pressed": String(tem)},
      el("i", {"data-lucide": "star"}),
      tem ? "Guardado em Meus" : "Guardar em Meus",
    );
  guardar.onclick = () => {
    try {
      localStorage.setItem("dm_graficos_meus", JSON.stringify(tem ? grMeus().filter((x) => x !== E.id) : [...grMeus(), E.id]));
    } catch (e) {
      aviso("Este navegador não guarda preferências");
      return;
    }
    ativo();
    topo.querySelector(".gr-guardar").focus();
  };
  topo.replaceChildren(
    el("h3", {text: a.n}),
    el("div", {class: "qh-v", text: grVal(a, m, x.v)}),
    el("b", {class: x.d > 0 ? "sobe" : x.d < 0 ? "desce" : "", text: grPct(x.d, 2) + " no dia"}),
    guardar,
    el("p", {
      class: "nota",
      text: `${a.desc[0].toUpperCase() + a.desc.slice(1)}. Fechamento de ${fd(a.data)}${a.un === "pontos" ? (m === "v" ? ", em pontos" : ", em pontos convertidos para " + (m === "brl" ? "R$" : "US$")) : ""}. Fonte: ${a.fonte}.${grupoDe(E.id) === "Commodities" ? " Na troca de um contrato futuro pelo seguinte, o preço pode saltar sem que o mercado tenha se mexido: isso entra no retorno do mês, na maior queda e na volatilidade." : ""}`,
    }),
  );
  const op = [
    ["v", GR_MOEDAS[a.moeda]],
    ["brl", "R$"],
    ["usd", "US$"],
  ].filter(([k]) => a[k]);
  moeda.replaceChildren(
    ...op.map(([k, r]) =>
      chip(r, k, () => {
        E.m = k;
        ativo();
        tabela2();
      }),
    ),
  );
  moeda.hidden = op.length < 2;
  marcar(moeda, m);
  const semp = (L) => () => new Set(L.filter((id) => GR_AT[id] && id !== E.id));
  comparar.replaceChildren();
  seletorVertices(
    comparar,
    ids.filter((id) => id !== E.id).map((id) => ({id, rotulo: GR_AT[id].n})),
    E,
    [
      ["Ibovespa e S&P 500", semp(["ibovespa", "sp500"])],
      ["Mesmo grupo", semp(GR.grupos.find(([q]) => q === grupoDe(E.id))[1].slice(0, 6))],
      ["Nenhum", semp([])],
    ],
    desenhar,
    {desloc: 1, dentro: true, botao: "Comparar com", vazio: ""},
  );
  const cel = (r, v) => el("div", {role: "listitem"}, el("small", {text: r}), el("b", {text: v}));
  nums.replaceChildren(
    ...GR_COLS.map(([k, r]) => cel(r, grPct(x[k]))),
    cel("Máxima 12 meses", fBR(x.max, grCasas(x.max))),
    cel("Mínima 12 meses", fBR(x.min, grCasas(x.min))),
    ...(x.rec == null ? [] : [cel("Do recorde", x.rec > -0.05 ? "no recorde" : grPct(x.rec))]),
    cel("Volatilidade", x.vol == null ? "–" : fBR(x.vol, 1) + "%"),
  );
  icones();
  desenhar();
}

// Desempenho de todos os ativos.
function grTabela({ids, E, chip, marcar, s, trocar, paineis, abrir, ativo, tm, cab, tab, tabela2}) {
  tm.replaceChildren(
    ...[
      ["v", "Moeda original"],
      ["brl", "Em R$"],
      ["usd", "Em US$"],
    ].map(([k, r]) =>
      chip(r, k, () => {
        E.m = k;
        E.varios ? paineis() : ativo();
        tabela2();
      }),
    ),
  );
  marcar(tm, E.m);
  const COLS = [...GR_COLS, ["rec", "Do recorde"], ["vol", "Volatilidade"]];
  cab.replaceChildren(
    el("th", {scope: "col", text: "Ativo"}),
    el("th", {scope: "col", class: "num gr-ult", text: "Último"}),
    ...COLS.map(([k, r]) => {
      const b = el(
        "button",
        {type: "button", class: "ordena", title: E.ordem === k ? "Voltar aos grupos" : "Ordenar do maior para o menor"},
        el("span", {text: r}),
        el("span", {class: "seta", "aria-hidden": "true"}),
      );
      const th = el("th", {scope: "col", class: "num ordenavel", "data-k": k, "data-r": r}, b);
      if (E.ordem === k) th.setAttribute("aria-sort", "descending");
      b.onclick = () => {
        E.ordem = E.ordem === k ? null : k;
        tabela2();
        cab.querySelector(`th[data-k=${k}] button`).focus();
      };
      return th;
    }),
  );
  const linha = (id) => {
    const a = GR_AT[id],
      m = grMoeda(a, E.m),
      x = a[m],
      nm = el("button", {type: "button", class: "mm-nm", text: a.n, title: a.desc});
    const vai = () => {
      if (E.varios) {
        E.varios = false;
        trocar();
      }
      abrir(id);
      irParaSecao(s);
    };
    const r = el(
      "tr",
      {"data-busca": id},
      el("td", {class: "vg-nome"}, nm),
      el(
        "td",
        {class: "num mm-ult gr-ult", "data-csv": grVal(a, m, x.v)},
        el("b", {text: grVal(a, m, x.v)}),
        el("small", {class: "vg-data", text: fd(a.data).slice(0, 5)}),
      ),
      ...GR_COLS.map(([k, , n]) =>
        el("td", {
          class: "num vg-var",
          "data-k": k,
          style: x[k] == null ? "" : `--vg:${vgCor(grForca(x, k, n, a.data))}`,
          text: grPct(x[k]),
        }),
      ),
      el("td", {class: "num", "data-k": "rec", text: x.rec == null ? "–" : x.rec > -0.05 ? "no recorde" : grPct(x.rec)}),
      el("td", {class: "num", "data-k": "vol", text: x.vol == null ? "–" : fBR(x.vol, 1) + "%"}),
    );
    nm.onclick = (e) => {
      e.stopPropagation();
      vai();
    };
    r.onclick = vai;
    return r;
  };
  [...tab.tBodies].forEach((q) => q.remove());
  const val = (id) => {
    const a = GR_AT[id],
      v = a[grMoeda(a, E.m)][E.ordem];
    return v == null ? -Infinity : v;
  };
  if (E.ordem) tab.append(el("tbody", {}, [...ids].sort((q, r) => val(r) - val(q)).map(linha)));
  else
    GR.grupos.forEach(([nome, L]) =>
      tab.append(el("tbody", {}, el("tr", {class: "vg-grupo"}, el("th", {colspan: 10, scope: "colgroup", text: nome})), L.map(linha))),
    );
}
