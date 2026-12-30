// ============================================================ Bolsa local (prévia): fluxo por investidor, Ibovespa, fundos de ações
const BOL = D.bolsa || {};
// ============================================================ gráficos de mercado (pedido de 21/12/2026)
// Um gráfico grande por ativo, com período, moeda, médias e comparação, e a tabela de desempenho de todos. A tabela vem pronta de
// scripts/contas/graficos_mercado.py; o histórico diário fica em mercados/<id>.json e só é buscado quando o gráfico do ativo abre.
const GR = BOL.graficos || {},
  GR_AT = Object.assign(Object.create(null), GR.ativos),
  GR_HIST = {};
const GR_PER = {
  "1M": "em 1 mês",
  "3M": "em 3 meses",
  "6M": "em 6 meses",
  YTD: "no ano",
  "1A": "em 12 meses",
  "3A": "em 3 anos",
  "5A": "em 5 anos",
  "10A": "em 10 anos",
  "Máx.": "em todo o histórico",
};
const GR_COLS = [
  ["d", "Dia", 1],
  ["s", "Semana", 5],
  ["m", "Mês", 21],
  ["a", "No ano", 0],
  ["a1", "12 meses", 252],
  ["a5", "5 anos", 1260],
]; // chave, título, pregões
const GR_MOEDAS = {
  BRL: "R$",
  USD: "US$",
  EUR: "Euro",
  GBP: "Libra",
  CHF: "Franco suíço",
  JPY: "Iene",
  HKD: "Dólar de Hong Kong",
  CNY: "Yuan",
  KRW: "Won",
  TWD: "Dólar de Taiwan",
  INR: "Rupia",
  AUD: "Dólar australiano",
  CAD: "Dólar canadense",
  MXN: "Peso mexicano",
};
const GR_LINK = (id) => `bolsa.html?ativo=${id}#graficos`;
function grBuscar(id) {
  return (
    GR_HIST[id] ||
    (GR_HIST[id] = fetch(`mercados/${id}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((h) => {
        if (h && h.t0) return h;
        delete GR_HIST[id];
        return null;
      }))
  ); // falhou: tenta de novo no próximo clique
}
const grMoeda = (a, m) => (a[m] ? m : "v"); // moeda pedida, ou a original quando o ativo não tem conversão (câmbio, VIX) ou já está nela
const grPct = (v, c = 1) => (v == null ? "–" : sinalVar((v > 0 ? "+" : "") + fBR(v, Math.abs(v) >= 1000 ? 0 : c)) + "%");
const grCasas = (v) => (Math.abs(v) >= 10000 ? 0 : Math.abs(v) >= 10 ? 2 : 4);
const grVal = (a, m, v) => {
  const u = a.un === "US$" && m === "brl" ? "R$" : a.un;
  return (/\$/.test(u) ? u + " " : "") + fBR(v, grCasas(v));
};
// quantas vezes o movimento foi maior que o normal do ativo no mesmo prazo (volatilidade de 12 meses), para a cor do fundo
function grForca(x, k, pregoes, data) {
  if (x[k] == null || !x.vol) return 0;
  const n = pregoes || Math.max(5, (((pData(data) - pData(data.slice(0, 4) + "-01-01")) / 864e5) * 252) / 365);
  return x[k] / (x.vol * Math.sqrt(n / 252));
}
// maior queda de um topo até o ponto mais baixo seguinte: {q: em %, de, ate}
function grMaiorQueda(sd) {
  let topo = sd[0],
    pior = {q: 0};
  sd.forEach((p) => {
    if (p.v > topo.v) topo = p;
    const q = (p.v / topo.v - 1) * 100;
    if (q < pior.q) pior = {q, de: topo.d, ate: p.d};
  });
  return pior;
}
// retorno em % desde a data "ini" (parte do último dado até ela)
function grDesde(sd, ini) {
  const k = d3.bisector((q) => +q.d).right(sd, +ini) - 1;
  return k < 0 ? [] : sd.slice(k).map((q, i) => ({x: i ? q.d : ini, y: (q.v / sd[k].v - 1) * 100}));
}
// retorno de cada mês e de cada ano, de fechamento a fechamento; sem o fechamento anterior (começo da série ou mês ausente), fica vazio
function grMeses(sd) {
  const fim = new Map(),
    r = (k, ant) => (fim.has(k) && fim.has(ant) ? (fim.get(k) / fim.get(ant) - 1) * 100 : null);
  sd.forEach((p) => fim.set(p.d.getUTCFullYear() * 12 + p.d.getUTCMonth(), p.v));
  const ks = [...fim.keys()],
    ano = (k) => Math.floor(k / 12),
    ult = ks[ks.length - 1];
  return d3
    .range(ano(ult), ano(ks[0]) - 1, -1)
    .map((a) => ({
      ano: a,
      m: d3.range(12).map((i) => r(a * 12 + i, a * 12 + i - 1)),
      t: r(a === ano(ult) ? ult : a * 12 + 11, a * 12 - 1),
    }));
}
// ativos que a pessoa guardou neste navegador
const grMeus = () => {
  try {
    return JSON.parse(localStorage.getItem("dm_graficos_meus") || "[]").filter((id) => GR_AT[id]);
  } catch (e) {
    return [];
  }
};
function visaoGraficos() {
  const ids = Object.keys(GR_AT),
    MEUS = "Meus",
    doGrupo = (g) => (g === MEUS ? grMeus() : (GR.grupos.find(([x]) => x === g) || GR.grupos[0])[1]),
    grupoDe = (id) => (GR.grupos.find(([, L]) => L.includes(id)) || GR.grupos[0])[0];
  if (!ids.length) {
    vazio(areaGrafico(secao("Gráficos de mercado")), "Os dados dos gráficos não foram gerados nesta atualização.");
    return;
  }
  const guardado = () => {
    try {
      return localStorage.getItem("dm_grafico");
    } catch (e) {
      return null;
    }
  };
  const E =
    ESTADO.graf ||
    (ESTADO.graf = {
      id: [new URLSearchParams(location.search).get("ativo"), guardado()].find((x) => GR_AT[x]) || ids[0],
      p: "1A",
      m: "v",
      medias: false,
      sel: new Set(),
      ordem: null,
    });
  E.g = E.g || grupoDe(E.id);
  const chip = (t, dado, acao) => {
    const b = el("button", {type: "button", text: t, "data-v": dado});
    b.onclick = acao;
    return b;
  };
  const marcar = (raiz, v) => raiz.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));

  const s = secao(
    "Gráficos de mercado",
    "Escolha um índice, uma moeda ou uma commodity para ver o gráfico, com o fechamento de todos os dias.",
  );
  s.id = "graficos-de-mercado";
  const grupos = el(
    "div",
    {class: "qh-per", role: "group", "aria-label": "Grupo de ativos"},
    [MEUS, ...GR.grupos.map(([g]) => g)].map((g) =>
      chip(g, g, () => {
        E.g = g;
        E.varios ? paineis() : quadros();
      }),
    ),
  );
  const modo = el(
    "div",
    {class: "qh-per", role: "group", "aria-label": "Quantos gráficos mostrar"},
    [
      ["um", "Um gráfico"],
      ["varios", "Lado a lado"],
    ].map(([k, r]) =>
      chip(r, k, () => {
        E.varios = k === "varios";
        trocar();
      }),
    ),
  );
  const grade = el("div", {class: "gr-grade"}),
    semMeus = () =>
      el("p", {
        class: "nota",
        text: "Nenhum ativo guardado ainda. Escolha um grupo, abra um gráfico e clique em Guardar em Meus. A lista fica só neste navegador.",
      });
  const lista = el("div", {class: "vg-mapa mm-tiles"}),
    topo = el("div", {class: "gr-topo", "aria-live": "polite"});
  const per = el(
    "div",
    {class: "qh-per", role: "group", "aria-label": "Período do gráfico"},
    Object.keys(GR_PER).map((p) =>
      chip(p, p, () => {
        E.p = p;
        E.varios ? paineis() : desenhar();
      }),
    ),
  );
  const moeda = el("div", {class: "qh-per", role: "group", "aria-label": "Moeda do gráfico"}),
    comparar = el("div", {class: "gr-comparar"});
  const medias = el("button", {type: "button", class: "alternar", text: "Médias de 50 e 200 dias"});
  medias.onclick = () => {
    E.medias = !E.medias;
    desenhar();
  };
  const g = el("div", {class: "grafico"}),
    leg = el("div"),
    frase = el("p", {class: "mm-frase"}),
    nums = el("div", {class: "qh-var gr-nums", role: "list", "aria-label": "Desempenho do ativo"});
  s.append(
    el(
      "div",
      {},
      el("div", {class: "gr-cab"}, grupos, modo),
      lista,
      topo,
      el("div", {class: "controles"}, per, moeda, medias, comparar),
      grade,
      g,
      leg,
      frase,
      nums,
    ),
  );
  const cal = secao("Retorno mês a mês"),
    co = secao("Quem andou junto"),
    corpoCal = el("div"),
    corpoCo = el("div");
  cal.appendChild(corpoCal);
  co.appendChild(corpoCo);

  function trocar() {
    // um gráfico grande ou o grupo inteiro
    marcar(modo, E.varios ? "varios" : "um");
    grade.hidden = !E.varios;
    [lista, topo, medias, comparar, g, leg, nums, cal, co].forEach((x) => {
      x.hidden = !!E.varios;
    });
    E.varios ? paineis() : ativo();
  }
  let vezP = 0;
  function paineis() {
    const n = ++vezP,
      L = doGrupo(E.g);
    marcar(grupos, E.g);
    marcar(per, E.p);
    per.querySelectorAll("button").forEach((b) => {
      b.disabled = false;
      b.title = "";
    });
    moeda.replaceChildren(
      ...[
        ["v", "Moeda original"],
        ["brl", "R$"],
        ["usd", "US$"],
      ].map(([k, r]) =>
        chip(r, k, () => {
          E.m = k;
          paineis();
          tabela2();
        }),
      ),
    );
    moeda.hidden = false;
    marcar(moeda, E.m);
    if (!L.length) {
      grade.replaceChildren(semMeus());
      frase.textContent = "";
      return;
    }
    const R = [],
      cx = L.map((id) => {
        const a = GR_AT[id],
          m = grMoeda(a, E.m),
          ret = el("b"),
          area = el("span", {class: "gr-mini-g"}),
          pe = el("small", {text: "Carregando…"});
        const b = el(
          "button",
          {type: "button", class: "gr-mini", title: a.desc},
          el("span", {class: "gr-mini-n", text: a.n}),
          el("span", {class: "gr-mini-v", text: grVal(a, m, a[m].v)}),
          ret,
          area,
          pe,
        );
        b.onclick = () => {
          E.varios = false;
          E.id = id;
          trocar();
          abrir(id);
          irParaSecao(s);
        };
        return {
          b,
          pronto: grBuscar(id).then((h) => {
            if (n !== vezP || !b.isConnected) return;
            if (!h) {
              pe.textContent = "Histórico indisponível agora";
              return;
            }
            const sd = qdSerieDatada({...h, v: h[m]}).filter((q) => q.v != null),
              j = qdJanela(sd, E.p),
              w = j || sd,
              r = (w[w.length - 1].v / w[0].v - 1) * 100;
            const W = area.clientWidth || 280,
              H = 92,
              x = d3.scaleUtc([w[0].d, w[w.length - 1].d], [1, W - 5]),
              y = d3.scaleLinear(
                d3.extent(w, (q) => q.v),
                [H - 5, 5],
              ),
              u = w[w.length - 1];
            const v = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H).attr("aria-hidden", "true");
            v.append("line").attr("class", "gr-mini-0").attr("x1", 0).attr("x2", W).attr("y1", y(w[0].v)).attr("y2", y(w[0].v));
            v.append("path").attr(
              "d",
              d3.line(
                (q) => x(q.d),
                (q) => y(q.v),
              )(w),
            );
            v.append("circle").attr("cx", x(u.d)).attr("cy", y(u.v)).attr("r", 2.5);
            area.replaceChildren(v.node());
            ret.textContent = grPct(r);
            ret.className = r > 0 ? "sobe" : r < 0 ? "desce" : "";
            pe.textContent = `${j ? "de" : "histórico desde"} ${fData(w[0].d)} a ${fData(u.d)}`;
            b.setAttribute("aria-label", `${a.n}: ${grPct(r)}, ${pe.textContent}. Abrir o gráfico`);
            if (j) R.push([a.n, r]);
          }),
        };
      });
    grade.replaceChildren(...cx.map((q) => q.b));
    Promise.all(cx.map((q) => q.pronto)).then(() => {
      if (n !== vezP) return;
      const o = R.sort((q, r) => r[1] - q[1]),
        P = GR_PER[E.p][0].toUpperCase() + GR_PER[E.p].slice(1);
      frase.textContent =
        (o.length > 1
          ? `${P}, a maior variação foi de ${o[0][0]} (${grPct(o[0][1])}) e a menor, de ${o[o.length - 1][0]} (${grPct(o[o.length - 1][1])}). `
          : "") +
        "Cada quadro tem a própria escala: compare os números, não a altura das linhas. A linha tracejada é o valor no começo do período.";
    });
  }
  // tabela de retornos por mês do ativo aberto, na moeda escolhida
  function calendario(a, m, sd) {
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
  // correlação semanal de 12 meses com um representante de cada tipo de investimento (calculada em scripts/contas/graficos_mercado.py)
  function juntos(a, m) {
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

  function quadros() {
    marcar(grupos, E.g);
    if (!doGrupo(E.g).length) {
      lista.replaceChildren(semMeus());
      return;
    }
    lista.replaceChildren(
      ...doGrupo(E.g).map((id) => {
        const a = GR_AT[id],
          x = a[grMoeda(a, E.m)],
          b = el(
            "button",
            {type: "button", class: "vg-mapa-l", "aria-pressed": String(id === E.id), title: a.desc},
            el("span", {text: a.n}),
            el("b", {text: grPct(x.d, 2)}),
          );
        b.style.setProperty("--vg", vgCor(grForca(x, "d", 1, a.data)));
        b.setAttribute("aria-label", `${a.n}: ${grPct(x.d, 2)} no dia. Ver o gráfico`);
        b.onclick = () => abrir(id);
        return b;
      }),
    );
  }
  function abrir(id) {
    E.id = id;
    if (!doGrupo(E.g).includes(id)) E.g = grupoDe(id);
    E.sel.delete(id);
    try {
      localStorage.setItem("dm_grafico", id);
      history.replaceState(null, "", "?ativo=" + id + "#graficos");
    } catch (e) {
      /* segue */
    }
    ativo();
  }
  function ativo() {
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
  let vez = 0;
  function desenhar() {
    const n = ++vez,
      a = GR_AT[E.id],
      m = grMoeda(a, E.m),
      comp = ids.filter((id) => E.sel.has(id));
    if (!g.childElementCount) g.appendChild(el("p", {class: "nota", text: "Carregando o histórico…"}));
    Promise.all([E.id, ...comp].map(grBuscar)).then((hs) => {
      if (n !== vez || !g.isConnected) return;
      if (!hs[0]) {
        leg.replaceChildren();
        frase.textContent = "";
        vazio(g, "Não foi possível carregar o histórico deste ativo. Confira a conexão e escolha o ativo de novo.");
        return;
      }
      const sds = hs.map((h, i) => h && qdSerieDatada({...h, v: h[grMoeda(GR_AT[[E.id, ...comp][i]], E.m)]}).filter((q) => q.v != null)),
        sd = sds[0];
      calendario(a, m, sd);
      per.querySelectorAll("button").forEach((b) => {
        const ok = !!qdJanela(sd, b.dataset.v);
        b.disabled = !ok;
        b.title = ok ? "" : "O histórico deste ativo não chega ao começo deste período";
      });
      const p = qdJanela(sd, E.p) ? E.p : "Máx.",
        w = qdJanela(sd, p),
        fim = w[w.length - 1];
      marcar(per, p);
      nums.hidden = !!comp.length; // comparando, os números de todos ficam na tabela de baixo
      medias.setAttribute("aria-pressed", String(E.medias));
      medias.disabled = !!comp.length;
      medias.title = comp.length ? "As médias aparecem quando o gráfico mostra um ativo só" : "Média dos últimos 50 e 200 fechamentos";
      const anos = (fim.d - w[0].d) / (365.25 * 864e5),
        cfg = {
          fx:
            anos > 3
              ? d3.utcFormat("%Y")
              : anos > 0.4
                ? (d) => MESC[d.getUTCMonth()] + "/" + String(d.getUTCFullYear()).slice(2)
                : d3.utcFormat("%d/%m"),
          nx: (W) => (W < 600 ? 4 : 9),
          H: CELULAR() ? 300 : 410,
          variacao: false,
          regiaoMarcos: a.moeda === "BRL" || E.id === "dolar" ? "br" : "mundo",
        };
      const onde = m === "v" ? "" : m === "brl" ? ", em reais" : ", em dólares";
      let series;
      if (comp.length) {
        // todos partem de zero na mesma data: o começo do período ou, se algum for mais novo, a data em que ele começa
        const ini = d3.max(sds.filter(Boolean), (q) => (qdJanela(q, p) || q)[0].d),
          atraso = ini - w[0].d > 15 * 864e5;
        series = [E.id, ...comp]
          .map((id, i) => ({nome: GR_AT[id].n, ...estilo(i), largura: i ? 1.6 : 2.2, pts: sds[i] ? grDesde(sds[i], ini) : []}))
          .filter((z) => z.pts.length);
        linhas(g, {
          ...cfg,
          zero: true,
          fy: (v) => grPct(v, 0),
          fTip: (v) => grPct(v),
          series,
          aria: `Retorno de ${series.map((z) => z.nome).join(", ")} desde ${fData(ini)}`,
        });
        const R = series.map((z) => [z.nome, z.pts[z.pts.length - 1].y]).sort((q, r) => r[1] - q[1]);
        frase.textContent = `Desde ${fData(ini)}: ${R.map(([q, r]) => `${q} ${grPct(r)}`).join("; ")}. ${m === "v" && E.m === "v" ? "Cada ativo na sua moeda original." : `Retornos${onde || (E.m === "usd" ? ", em dólares" : ", em reais")}, menos câmbio e VIX, que não se convertem.`}${atraso ? " O começo é a data em que o ativo mais novo passa a ter dados." : ""}`;
      } else {
        const media = (q) => {
          let t = 0;
          return sd
            .map((o, i) => {
              t += o.v - (i >= q ? sd[i - q].v : 0);
              return {x: o.d, y: i >= q - 1 ? t / q : null};
            })
            .filter((o) => o.x >= w[0].d && o.y != null);
        };
        series = [
          {nome: a.n, ...estilo(0), largura: 2, pts: w.map((q) => ({x: q.d, y: q.v}))},
          ...(E.medias
            ? [
                ["Média de 50 dias", 50],
                ["Média de 200 dias", 200],
              ].map(([nome, q], i) => ({nome, ...estilo(i + 1), largura: 1.4, pts: media(q)}))
            : []),
        ];
        const v0 = w[0].v,
          casas = grCasas(fim.v),
          porX = new Map(w.map((q) => [+q.d, q.v]));
        linhas(g, {
          ...cfg,
          fy: (v) => fBR(v, casas),
          fTip: (v) => grVal(a, m, v),
          series,
          aria: `Gráfico de ${a.n}, ${p}`,
          extraTip: (xv) => (porX.has(xv) && xv > +w[0].d ? [["Desde o início", grPct((porX.get(xv) / v0 - 1) * 100)]] : []),
        });
        const r = (fim.v / v0 - 1) * 100,
          q = grMaiorQueda(w);
        frase.textContent =
          `${a.n}: ${grPct(r)} ${GR_PER[p]}${onde}, de ${fData(w[0].d)} a ${fData(fim.d)}.` +
          (q.q < 0 ? ` A maior queda no período foi de ${fBR(-q.q, 1)}%, entre ${fData(q.de)} e ${fData(q.ate)}.` : "");
      }
      leg.replaceChildren();
      if (series.length > 1)
        legenda(
          leg,
          series.map((z) => [z.nome, z]),
        );
    });
  }

  const t = secao(
    "Desempenho de todos os ativos",
    "Variação de cada ativo em seis prazos, pelo mesmo critério do monitor de mercado. Clique num nome para abrir o gráfico.",
  );
  const tm = el("div", {class: "qh-per", role: "group", "aria-label": "Moeda da tabela"}),
    cab = el("tr"),
    tab = el("table", {class: "vg-tab gr-tab", "data-compacta": "0", "data-ordem": "0"}, el("thead", {}, cab));
  t.append(tm, el("div", {class: "tabela-wrap"}, tab));
  function tabela2() {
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
  explica(
    s,
    "Lado a lado mostra o grupo inteiro de uma vez, e Meus junta os ativos que você guardar. Os quadros mostram a variação do último dia; o fundo azul é alta e o laranja é queda, mais forte quando o movimento foi grande para aquele ativo. No gráfico, passe o mouse para ver o valor de cada dia. Ao comparar, todos partem de zero na mesma data e o eixo mostra o retorno em %.",
    "o índice em reais inclui a variação do câmbio, que é o que sente quem investe do Brasil; na moeda original aparece só o movimento do mercado. Compare índices parecidos: os da B3, o DAX e os ETFs somam os dividendos, os outros não.",
  );
  explica(
    cal,
    "cada linha é um ano e cada coluna, um mês. Azul é mês de alta e laranja, de queda, mais forte quando o mês foi fora do comum para este ativo. A última coluna acumula o ano.",
    "mostra se um resultado veio de poucos meses ou foi espalhado, e o tamanho dos meses ruins que já aconteceram. Um mês que costuma ser bom no passado não é garantia de nada.",
  );
  explica(
    co,
    "a correlação vai de −1 a 1. Perto de 1, os dois subiram e caíram nas mesmas semanas; perto de 0, um não teve relação com o outro; negativa, foram para lados opostos. A conta usa a variação de sexta a sexta, para comparar bolsas que fecham em horas diferentes.",
    "juntar ativos que não andam juntos reduz a oscilação da carteira. A relação muda com o tempo e, em crises, quase tudo cai junto. Troque a moeda do gráfico para ver o efeito do câmbio.",
  );
  explica(
    t,
    "a semana compara com 7 dias antes, o mês com a mesma data do mês anterior e o ano com o último fechamento do ano anterior; 12 meses e 5 anos são acumulados. Do recorde: distância até o maior fechamento da série. Volatilidade: oscilação diária dos últimos 252 pregões, em % ao ano. A cor compara o movimento com essa volatilidade. Clique no título de uma coluna para ordenar; clique de novo para voltar aos grupos.",
    "mostra de uma vez quais mercados subiram ou caíram em cada prazo e quanto do movimento, em reais, veio do câmbio.",
  );
  tabela2();
  trocar();
}
