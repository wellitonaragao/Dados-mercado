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
  return d3.range(ano(ult), ano(ks[0]) - 1, -1).map((a) => ({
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
  const bj = relacoesBolsaJuros(HOJE_PAG);

  function trocar() {
    // um gráfico grande ou o grupo inteiro
    marcar(modo, E.varios ? "varios" : "um");
    grade.hidden = !E.varios;
    [lista, topo, medias, comparar, g, leg, nums, cal, co, bj].filter(Boolean).forEach((x) => {
      x.hidden = !!E.varios;
    });
    E.varios ? paineis() : ativo();
  }
  const pedido = {paineis: 0, grafico: 0}; // número do último desenho pedido: o que chegar atrasado é descartado
  function paineis() {
    return grPaineis({doGrupo, E, chip, marcar, s, grupos, grade, semMeus, per, moeda, frase, trocar, pedido, paineis, abrir, tabela2});
  }
  // tabela de retornos por mês do ativo aberto, na moeda escolhida
  function calendario(a, m, sd) {
    return grCalendario({E, corpoCal, calendario}, a, m, sd);
  }
  // correlação semanal de 12 meses com um representante de cada tipo de investimento (calculada em scripts/contas/graficos_mercado.py)
  function juntos(a, m) {
    return grJuntos({E, s, corpoCo, ativo}, a, m);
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
    return grAtivo({ids, grupoDe, E, chip, marcar, topo, moeda, comparar, nums, juntos, quadros, ativo, desenhar, tabela2});
  }
  function desenhar() {
    return grDesenhar({ids, E, marcar, per, medias, g, leg, frase, nums, pedido, calendario});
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
    return grTabela({ids, E, chip, marcar, s, trocar, paineis, abrir, ativo, tm, cab, tab, tabela2});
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
