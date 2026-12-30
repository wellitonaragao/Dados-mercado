// ============================================================ Posicionamento (teses com limites)
const POS = D.posicionamento || {};
function corIndicador(i) {
  if (i.valor == null) return "neutro";
  const v = +i.valor;
  if (i.sentido === "menor") return v <= i.verde ? "verde" : v <= i.amarelo ? "amarelo" : "vermelho";
  return v >= i.verde ? "verde" : v >= i.amarelo ? "amarelo" : "vermelho";
}
const COR_SEM = {verde: "#137E4B", amarelo: "#A94A00", vermelho: "#B43938", neutro: "#AEBDCB"};
function situacaoTese(t) {
  if (t.situacao_manual) return t.situacao_manual;
  const c = t.indicadores.map(corIndicador),
    v = c.filter((x) => x === "vermelho").length,
    a = c.filter((x) => x === "amarelo").length;
  return v >= 2 ? "Revisar" : v === 1 || a ? "Atenção" : "Sustentada";
}
const PILL_SIT = {Sustentada: "verde", Atenção: "amarelo", Revisar: "vermelho"};
// ============================================================ análise do cenário e ideias (config/analise.json)
const AN = D.analise || {};
const COR_VISAO = {Favorável: "verde", Neutra: "azul", Cautela: "amarelo"};
const SINAL = {bom: ["verde", "Bom"], ruim: ["vermelho", "Ruim"], atencao: ["amarelo", "Atenção"], neutro: ["azul", "Neutro"]};
// Tabela de texto: colunas alinhadas à esquerda; em tela estreita cada linha vira um bloco com o nome da coluna.
function tabelaTexto(s, cab, linhas) {
  const tb = el("tbody");
  linhas.forEach((r) =>
    tb.appendChild(
      el(
        "tr",
        {},
        r.map((v, i) => {
          const td = el("td", {"data-rot": cab[i]});
          td.append(v instanceof Node ? v : String(v));
          return td;
        }),
      ),
    ),
  );
  s.appendChild(
    el(
      "div",
      {class: "tabela-wrap"},
      el(
        "table",
        {class: "texto"},
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            cab.map((c) => el("th", {text: c})),
          ),
        ),
        tb,
      ),
    ),
  );
}
// Idade de um texto escrito à mão, em dias úteis até a data da página: cinza até 3, laranja até 7, vermelho depois.
function seloIdade(dataTexto) {
  const g = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(D.gerado || ""); // D.gerado vem como dd/mm/aaaa hh:mm
  if (!dataTexto || !g) return null;
  const ref = new Date(`${g[3]}-${g[2]}-${g[1]}T12:00:00`),
    t = new Date(dataTexto.slice(0, 10) + "T12:00:00");
  let n = 0;
  for (t.setDate(t.getDate() + 1); t <= ref; t.setDate(t.getDate() + 1)) if (t.getDay() !== 0 && t.getDay() !== 6) n++;
  const cls = n <= 3 ? "neutro" : n <= 7 ? "amarelo" : "vermelho";
  return el("span", {
    class: "pill " + cls,
    title:
      "Dias úteis desde que o texto foi escrito. Cinza até 3, laranja até 7, vermelho depois: os números do texto se atualizam sozinhos, a análise não.",
    text: n === 0 ? "texto de hoje" : `texto de ${n} dia${n > 1 ? "s" : ""} út${n > 1 ? "eis" : "il"} atrás`,
  });
}
// Texto de abertura do Posicionamento e da Política: a 1ª frase em destaque, o resto em parágrafos de duas a quatro frases (o texto vem
// num bloco só) e, ao lado, o que mudou e o aviso. Nada é cortado nem reescrito.
function textoAnalise(t, lado, aviso) {
  let [lead, resto] = primeiraFrase(String(t || "").trim()),
    par = "";
  const ps = [];
  if (/\n\s*\n/.test(resto)) {
    ps.push(...resto.split(/\n\s*\n/).filter(Boolean));
    resto = "";
  } // texto já dividido por quem escreveu
  while (resto) {
    const [f, r] = primeiraFrase(resto);
    par = par ? par + " " + f : f;
    resto = r;
    if (par.length > 300 || !resto) {
      ps.push(par);
      par = "";
    }
  }
  const av = aviso ? el("p", {class: "aviso-an"}, el("b", {text: "Atenção: "}), aviso) : null;
  return el(
    "div",
    {class: "an-grade"},
    el(
      "div",
      {class: "sintese"},
      el("p", {class: "lead", text: lead}),
      ps.map((x) => el("p", {text: x})),
    ),
    lado || av ? el("aside", {class: "an-lado"}, lado, av) : null,
  );
}
// No celular o texto de abertura ocupa várias telas: as abas vêm antes dele, e ele aparece só na primeira aba.
function abasPrimeiro(barra, topo) {
  if (CELULAR()) conteudo.insertBefore(barra, topo);
}
function visaoAnalise() {
  const est = ESTADO.analise || (ESTADO.analise = {aba: "cenarios"});
  const topo = el("section", {class: "bloco"});
  conteudo.appendChild(topo);
  topo.appendChild(
    el(
      "div",
      {class: "meta-analise"},
      ...((AN.cenarios || [])[0]
        ? [el("span", {class: "pill azul cheio", text: `Cenário-base · ${AN.cenarios[0].prob}%`}), el("b", {text: AN.cenarios[0].titulo})]
        : []),
      el("span", {text: `Texto de ${fd(AN.atualizado_em)} · números de ${D.gerado.slice(0, 10)}`}),
      seloIdade(AN.atualizado_em),
    ),
  );
  topo.appendChild(
    textoAnalise(
      AN.sintese,
      (AN.mudancas || []).length
        ? el(
            "div",
            {class: "mudancas-an"},
            el("h3", {text: `O que mudou em ${fd(AN.atualizado_em)}`}),
            el(
              "ul",
              {},
              AN.mudancas.map((m) => el("li", {text: m})),
            ),
          )
        : null,
      AN.aviso,
    ),
  );
  const ABAS_AN = [
    ["cenarios", "Visão e cenários"],
    ["preco", "O que o mercado precifica"],
    ...((D.retorno_esperado || {}).classes ? [["retorno", "Retorno esperado"]] : []),
    ...((D.alocacao || {}).linhas ? [["alocacao", "Sugestão de alocação"]] : []),
    ["brasil", "Ideias no Brasil"],
    ["mundo", "Ideias no mundo"],
    ["riscos", "Riscos e agenda"],
  ];
  const barra = el("div", {class: "subabas", role: "tablist", "aria-label": "Partes da análise"});
  const corpo = el("div");
  conteudo.append(barra, corpo);
  abasPrimeiro(barra, topo);
  const botoes = ABAS_AN.map(([k, t]) => {
    const b = el("button", {role: "tab", text: t});
    b.onclick = () => {
      est.aba = k;
      mostrar();
    };
    barra.appendChild(b);
    return [k, b];
  });
  const mostrar = () => {
    botoes.forEach(([k, b]) => {
      b.setAttribute("aria-pressed", k === est.aba ? "true" : "false");
      b.setAttribute("aria-selected", k === est.aba ? "true" : "false");
    });
    corpo.replaceChildren();
    conteudo.dataset.aba = est.aba;
    topo.hidden = CELULAR() && est.aba !== ABAS_AN[0][0];
    ({
      cenarios: abaCenarios,
      preco: abaPreco,
      retorno: abaRetorno,
      alocacao: abaAlocacao,
      brasil: () => abaIdeias("Brasil"),
      mundo: () => abaIdeias("Mundo"),
      riscos: abaRiscos,
    })[est.aba]();
    arrumarSecoes();
    icones();
    if (INDICE.secs.length) montarIndice(1); // "Nesta página" acompanha a aba aberta
  };
  const bloco = (titulo, sub) => {
    const s = el("section", {class: "bloco"}, el("h2", {text: titulo}), sub ? el("p", {class: "sub", text: sub}) : null);
    corpo.appendChild(s);
    return s;
  };
  function abaCenarios() {
    const O = AN.opiniao;
    if (O) {
      const so = bloco(O.titulo, O.resumo);
      (O.pontos || []).forEach((x) => so.appendChild(el("div", {class: "diag"}, el("h3", {text: x.titulo}), el("p", {text: x.texto}))));
    }
    const s = bloco(
      "Três cenários para os próximos 12 meses",
      "Probabilidades subjetivas, para discussão. Em cada cenário, o que tende a ganhar.",
    );
    const grade = el("div", {class: "cenarios-grade"});
    s.appendChild(grade);
    (AN.cenarios || []).forEach((c) =>
      grade.appendChild(
        el(
          "div",
          {class: "cenario-card"},
          el("div", {class: "cab"}, el("span", {class: `pill ${c.cor} cheio`, text: c.nome}), el("b", {class: "prob", text: c.prob + "%"})),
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
          el("p", {class: "ganha"}, el("b", {text: "O que ganha: "}), c.ganha),
        ),
      ),
    );
    // histórico das probabilidades (dados/cenario/probabilidades.csv, gravado pela coleta)
    const PH = D.prob_hist || {};
    if ((PH.d || []).length) {
      const CORC = {azul: COR[0], verde: COR[6], vermelho: "#C83745"},
        corDe = (n) => CORC[((AN.cenarios || []).find((c) => c.nome === n) || {}).cor] || CINZA;
      s.appendChild(el("h3", {class: "resumo-tit", text: `Como as probabilidades mudaram desde ${fd(PH.d[0])}`}));
      if (PH.d.length >= 10)
        blocoSeries(
          s,
          ESTADO.probHist || (ESTADO.probHist = {}),
          [
            [
              "p",
              "Probabilidades",
              () =>
                PH.cenarios.map(([n, v]) => ({
                  nome: n,
                  cor: corDe(n),
                  largura: 2.5,
                  pontos: true,
                  rows: PH.d.map((x, i) => ({data: x, v: v[i]})),
                })),
            ],
          ],
          PH.d[PH.d.length - 1],
          {
            preset: "Tudo",
            fy: (v) => L.format(".0f")(v) + "%",
            fTip: (v) => L.format(".0f")(v) + "%",
            zero: true,
            H: 220,
            aria: "Probabilidades dos cenários ao longo do tempo",
          },
        );
      // a tabela mostra só os dias em que alguma probabilidade mudou: a maioria das linhas repetia a anterior
      const muda = PH.d.map((x, i) => i).filter((i) => !i || PH.cenarios.some(([, v]) => v[i] !== v[i - 1]));
      tabela(
        s,
        ["Mudou em", ...PH.cenarios.map(([n]) => n)],
        muda
          .map((i) => [fd(PH.d[i]), ...PH.cenarios.map(([, v]) => (v[i] == null ? "–" : L.format(".0f")(v[i]) + "%"))])
          .reverse()
          .slice(0, 12),
      );
      s.appendChild(
        el("p", {
          class: "nota",
          text: `A tabela traz só os dias em que alguma probabilidade mudou; a análise é revista todo dia útil. Histórico guardado desde ${fd(PH.d[0])}.`,
        }),
      );
    }
    ["Brasil", "Mundo"].forEach((r) => {
      const sd = bloco(`Diagnóstico – ${r}`);
      (AN.diagnostico || {})[r].forEach((x) => {
        const [cor, rot] = SINAL[x.sinal] || SINAL.neutro;
        sd.appendChild(
          el(
            "div",
            {class: "diag"},
            el("div", {class: "diag-cab"}, el("h3", {text: x.tema}), el("span", {class: `pill ${cor}`, text: rot})),
            el("p", {text: x.texto}),
          ),
        );
      });
    });
  }
  function abaPreco() {
    const s = bloco(
      "O que o mercado já precifica",
      "Comparação entre o preço dos ativos e o que economistas e bancos centrais esperam. Onde a distância é grande está a oportunidade ou o risco.",
    );
    tabelaTexto(
      s,
      ["Tema", "O mercado precifica", "Consenso", "Leitura"],
      (AN.precificacao || []).map((p) => [el("b", {text: p.tema}), p.mercado, p.consenso, p.leitura]),
    );
    // "Números de hoje" saiu (lista de 15/12): os mesmos números estão na faixa de cotações e no Resumo
  }
  // retorno esperado por classe (scripts/contas/retorno_esperado.py): só dados de mercado e Focus, sem premissa manual
  function abaRetorno() {
    const RE = D.retorno_esperado,
      er = ESTADO.retorno || (ESTADO.retorno = {hip: "carrego", vis: "nominal"});
    const anos = RE.anos,
      rep = new Set(RE.anos_repetidos || []);
    const s = bloco(
      "Retorno esperado por classe – próximos 5 anos",
      "Tabela montada só com preços de mercado e com o Focus. Atualiza sozinha todo dia. Não é recomendação: mostra o que os preços e o consenso de hoje implicam.",
    );
    explica(
      s,
      'cada linha é o retorno de um ano civil, em % ao ano. A hipótese muda só os títulos: em "taxas de hoje", cada índice rende todo ano a taxa que paga hoje; em "curva a termo", as taxas andam como a curva de juros prevê e todo título do mesmo indexador rende a taxa a termo do ano, qualquer que seja o prazo. CDI, crédito e ações não mudam com a hipótese.',
      'a diferença entre as duas hipóteses é o ganho ou a perda de preço que a curva já embute. Em "real" e "prêmio sobre o CDI" dá para comparar com a inflação e com o custo de oportunidade do caixa.',
    );
    const caixa = el("div");
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Taxas dos títulos:"}),
        grupoOpcoes(
          [
            ["carrego", "Ficam como hoje"],
            ["termo", "Seguem a curva a termo"],
          ],
          er.hip,
          (v) => {
            er.hip = v;
            pinta();
          },
        ),
      ),
    );
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Mostrar:"}),
        grupoOpcoes(
          [
            ["nominal", "Nominal"],
            ["real", "Real (acima do IPCA)"],
            ["premio", "Prêmio sobre o CDI"],
          ],
          er.vis,
          (v) => {
            er.vis = v;
            pinta();
          },
        ),
      ),
    );
    s.appendChild(caixa);
    const geo = (v) =>
      (Math.pow(
        v.reduce((p, x) => p * (1 + x / 100), 1),
        1 / v.length,
      ) -
        1) *
      100;
    const conv = (v) =>
      er.vis === "real"
        ? v.map((x, i) => ((1 + x / 100) / (1 + RE.ipca[i] / 100) - 1) * 100)
        : er.vis === "premio"
          ? v.map((x, i) => x - RE.cdi[i])
          : v;
    const media = (v) => (er.vis === "premio" ? geo(v.map((x, i) => x + RE.cdi[i])) - geo(RE.cdi) : geo(v)); // prêmio: média do retorno menos média do CDI
    const fv = (x) => (x == null ? "–" : er.vis === "premio" ? L.format("+.1f")(x) + " p.p." : L.format(".1f")(x) + "%");
    const pinta = () => {
      caixa.replaceChildren();
      const linhas = RE.classes.map((c) => {
        const v = conv(c[er.hip]);
        return {c, v, m: media(v)};
      });
      tabela(
        caixa,
        ["Classe", ...anos.map((a) => (rep.has(a) ? a + "*" : String(a))), "Média 5 anos"],
        linhas.map(({c, v, m}) => [
          el("span", {}, el("b", {text: c.classe}), el("span", {class: "mut", style: "display:block;font-size:12px", text: c.grupo})),
          ...v.map(fv),
          el("b", {text: fv(m)}),
        ]),
      );
      caixa.appendChild(el("h3", {class: "resumo-tit", text: "Média dos 5 anos por classe"}));
      const ord = [...linhas].sort((a, b) => b.m - a.m);
      barrasDesvio(
        caixa,
        ord.map(({c, m}) => ({
          rot: c.curto,
          v: m,
          cor: m >= 0 ? COR[0] : COR[5],
          txt: fv(m),
          titulo: `${c.classe}: ${fv(m)} (média geométrica de ${anos[0]} a ${anos[anos.length - 1]})`,
        })),
        {
          ml: 118,
          mr: 70,
          fx: (x) => (x === 0 ? "0" : L.format(er.vis === "premio" ? "+.0f" : ".0f")(x)),
          aria: "Retorno médio esperado em 5 anos, por classe",
        },
      );
    };
    pinta();
    const notas = [];
    if (rep.size)
      notas.push(
        `* ${[...rep].join(", ")} repete ${(RE.repetidos || []).join(" e ")} do Focus de ${RE.ultimo_focus}, porque a pesquisa ainda não publica esse ano.`,
      );
    const B = RE.bolsa;
    if (B)
      notas.push(
        `Ações: lucro/preço de ${f1(B.ey)}% (P/L de ${f1(B.pl)} vezes${B.pl_sem_commodities ? `; sem commodities, ${f1(B.pl_sem_commodities)} vezes, o que daria ${f1(100 / B.pl_sem_commodities)}% real` : ""}). O lucro de commodities é cíclico, e o P/L próprio da página ainda tem pouco histórico.`,
      );
    notas.push(
      `Média 5 anos: média geométrica. Prêmio sobre o CDI em pontos percentuais. Datas dos dados: Focus de ${fd(RE.datas.focus)}, ETTJ e IMA de ${fd(RE.datas.ettj)}, curvas de crédito de ${fd(RE.datas.credito)}${RE.datas.eua ? `, Treasuries de ${fd(RE.datas.eua)}` : ""}.`,
    );
    notas.forEach((n) => s.appendChild(el("p", {class: "nota", text: n})));
    const m = bloco(
      "Premissas de mercado e do Focus",
      `O que entra na tabela acima. Selic, IPCA e dólar do Focus de ${fd(RE.datas.focus)}; taxas a termo da curva de juros da ANBIMA de ${fd(RE.datas.ettj)}.`,
    );
    tabela(
      m,
      ["Indicador", ...anos.map((a) => (rep.has(a) ? a + "*" : String(a))), "Fonte"],
      RE.macro.map((x) => [
        x.nome,
        ...x.v.map((v) => (v == null ? "–" : x.nome.startsWith("Dólar") ? L.format(".2f")(v) : L.format(".2f")(v) + "%")),
        /focus/i.test(x.fonte || "") ? `${x.fonte} de ${fd(RE.datas.focus)}` : x.fonte,
      ]),
    );
    m.appendChild(
      el("p", {
        class: "nota",
        text: `Dólar no fim de ${anos[0] - 1} pelo Focus: R$ ${L.format(".2f")(RE.cambio_inicio)}. Inflação implícita = taxa pré a termo ÷ juro real a termo. Spread de crédito no prazo médio do IDA-DI (${f1(RE.prazo_credito)} anos): AAA ${L.format(".2f")(RE.spreads.aaa)} p.p. e AA ${L.format(".2f")(RE.spreads.aa)} p.p. sobre o CDI.`,
      }),
    );
    const c = bloco("Como cada linha é calculada");
    c.appendChild(
      recolhe(
        "Ver o cálculo de cada classe",
        el(
          "ul",
          {class: "fontes-lista"},
          RE.classes.map((x) => el("li", {}, el("b", {text: x.classe + ": "}), x.metodo + (x.nota ? " " + x.nota : ""))),
        ),
      ),
    );
    c.appendChild(
      el("p", {
        class: "nota",
        text: "Ficaram de fora por falta de dado público diário: multimercado, imobiliário (FII), participações (FIP) e ações no exterior. Entram quando houver uma fonte confiável.",
      }),
    );
  }
  // sugestão de alocação (scripts/contas/alocacao_sugerida.py): sinal de preço + visão do cenário, por classe
  function abaAlocacao() {
    const A = D.alocacao,
      LS = A.linhas;
    const POS = {
      2: ["azul cheio", "arrow-up", "Acima"],
      1: ["azul", "arrow-up-right", "Levemente acima"],
      0: ["neutro", "minus", "Neutro"],
      [-1]: ["amarelo", "arrow-down-right", "Levemente abaixo"],
      [-2]: ["amarelo cheio", "arrow-down", "Abaixo"],
    };
    const pillPos = (n) => {
      if (n == null) return el("span", {class: "pill neutro apagado", text: "Sem sugestão"});
      const [c, ic, t] = POS[n];
      return el("span", {class: "pill " + c + " pos-aloc"}, el("i", {"data-lucide": ic, "aria-hidden": "true"}), t);
    };
    const contra = (x) => x.sinal * ({Favorável: 1, Cautela: -1}[x.visao] || 0) < 0,
      pos0 = (x) => (x.sugestao || "neutro").toLowerCase();
    const sinalTxt = (x) => (x.sinal == null ? "–" : x.sinal > 0 ? "a favor" : x.sinal < 0 ? "contra" : "neutro");
    const s = bloco(
      "Sugestão de alocação por classe",
      `Onde ficar acima, neutro ou abaixo do peso normal de cada classe, juntando o que os preços de hoje mostram e o que o cenário da análise de ${fd(A.analise_em)} espera. Não é recomendação: é uma leitura para discussão, relativa a uma carteira neutra.`,
    );
    explica(
      s,
      "cada classe recebe dois sinais. O sinal de preço compara um número do dia com dois limites (por exemplo, a inflação implícita de 3 anos contra o IPCA que o Focus espera: se o prefixado embute muito mais inflação do que o consenso, ele ganha da NTN-B do mesmo prazo). A visão do cenário vem das ideias de investimento da análise (favorável, neutra ou cautela). Somados, dão a sugestão: os dois a favor = acima; um a favor e outro neutro = levemente acima; um a favor e outro contra = neutro.",
      "mostra onde o preço e o cenário concordam (sinal mais forte) e onde brigam (fica neutro). Pares como prefixado × NTN-B do mesmo prazo são relativos: um fica acima quando o outro fica abaixo.",
    );
    const cont = d3.rollup(
      LS,
      (v) => v.length,
      (x) => (x.nota == null ? "s" : x.nota > 0 ? "a" : x.nota < 0 ? "b" : "n"),
    );
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        [
          ["a", "azul", "acima"],
          ["n", "neutro", "neutras"],
          ["b", "amarelo", "abaixo"],
        ].map(([k, c, t]) => el("span", {class: `pill ${c}`, text: `${cont.get(k) || 0} ${t}`})),
      ),
    );
    tabelaTexto(
      s,
      ["Classe", "Sugestão", "Sinal dos preços", "Visão do cenário"],
      LS.map((x) => [
        el("span", {}, el("b", {text: x.classe}), el("span", {class: "mut", style: "display:block;font-size:12px", text: x.grupo})),
        pillPos(x.nota),
        x.sinal == null
          ? el("span", {class: "mut", text: "sem sinal de preço"})
          : el(
              "span",
              {},
              el("b", {text: sinalTxt(x)}),
              el("span", {class: "mut", style: "display:block;font-size:12px", text: x.numero + (x.data ? ` · ${fd(x.data)}` : "")}),
            ),
        x.visao
          ? el(
              "span",
              {},
              el("b", {text: x.visao}),
              el("span", {
                class: "mut",
                style: "display:block;font-size:12px",
                text: x.ideia + (x.conviccao ? ` · convicção ${x.conviccao.toLowerCase()}` : ""),
              }),
            )
          : el("span", {class: "mut", text: "sem visão na análise"}),
      ]),
    );
    const c = bloco(
      "Como cada sinal de preço é lido",
      `Limites revisados em ${fd(A.atualizado_em)}. São regras de bolso do site, editáveis.`,
    );
    c.appendChild(
      recolhe(
        "Ver a regra de cada classe",
        el(
          "ul",
          {class: "fontes-lista"},
          LS.map((x) => el("li", {}, el("b", {text: x.classe + ": "}), x.regra)),
        ),
      ),
    );
    const p = bloco(
      "Por que o cenário pensa assim",
      "O argumento da análise para cada classe que tem visão (texto completo em Ideias no Brasil e Ideias no mundo). Quando o texto ordena as ideias, ele também pesa risco e convicção, que não entram na soma do quadro acima; por isso as duas leituras podem não coincidir.",
    );
    LS.filter((x) => x.porque).forEach((x) =>
      p.appendChild(
        el(
          "div",
          {class: "diag"},
          el("div", {class: "diag-cab"}, el("h3", {text: x.classe}), pillPos(x.nota)),
          contra(x)
            ? el("p", {
                class: "mut",
                text: `Fica ${pos0(x)} porque os dois sinais se anulam: o preço está ${sinalTxt(x)} e a visão do cenário é ${x.visao.toLowerCase()}.`,
              })
            : null,
          el("p", {text: x.porque}),
        ),
      ),
    );
  }
  function abaIdeias(r) {
    const L0 = (AN.ideias || {})[r] || [];
    const s = bloco(
      `Ideias de investimento – ${r}`,
      "Favorável = o cenário ajuda; Neutra = sem vantagem clara; Cautela = o risco não está bem pago. Convicção: quanto o cenário depende de poucas hipóteses.",
    );
    const cont = d3.rollup(
      L0,
      (v) => v.length,
      (x) => x.visao,
    );
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        ["Favorável", "Neutra", "Cautela"].map((v) =>
          el("span", {
            class: `pill ${COR_VISAO[v]}`,
            text: `${cont.get(v) || 0} ${(cont.get(v) || 0) === 1 ? v.toLowerCase() : v === "Favorável" ? "favoráveis" : v.toLowerCase() + "s"}`,
          }),
        ),
      ),
    );
    L0.forEach((x) =>
      s.appendChild(
        el(
          "article",
          {class: "ideia"},
          el(
            "div",
            {class: "ideia-cab"},
            el("h3", {text: x.classe}),
            el(
              "span",
              {class: "ideia-tags"},
              el("span", {class: `pill ${COR_VISAO[x.visao] || "azul"} cheio`, text: x.visao}),
              el("span", {class: "conv", text: "Convicção " + (x.conviccao || "–").toLowerCase()}),
            ),
          ),
          el("p", {}, el("b", {text: "Por quê: "}), x.porque),
          el("p", {}, el("b", {text: "Riscos: "}), x.riscos),
          el("p", {class: "muda"}, el("b", {text: "O que mudaria a visão: "}), x.muda),
        ),
      ),
    );
  }
  function abaRiscos() {
    const s = bloco("Onde esta análise pode errar", "Perguntas que todo cenário precisa responder antes de virar decisão.");
    (AN.segundo_nivel || []).forEach((x) =>
      s.appendChild(el("div", {class: "diag"}, el("h3", {text: x.pergunta}), el("p", {text: x.texto}))),
    );
    const a = bloco("O que acompanhar");
    tabelaTexto(
      a,
      ["Data", "Evento", "Por que importa"],
      (AN.agenda || []).map((x) => [x.data ? fd(x.data) : "Sem data", x.evento, x.por_que]),
    );
    const f = bloco("Fontes");
    const ul = el("ul", {class: "fontes-lista"});
    (AN.fontes || []).forEach((x) => ul.appendChild(el("li", {}, x.link ? linkExt(x.link, x.nome) : x.nome)));
    f.appendChild(recolhe("Ver as fontes", ul));
  }
  mostrar();
}

function visaoPosicionamento() {
  if (AN.sintese) return visaoAnalise();
  const T = POS.teses || [];
  const topo = el("section", {class: "bloco"});
  conteudo.appendChild(topo);
  const sits = T.map(situacaoTese);
  topo.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Cenário-base:"}),
      [
        ["Otimista", "verde"],
        ["Base", "azul"],
        ["Pessimista", "vermelho"],
      ].map(([c, cor]) =>
        el("span", {
          class: `pill ${cor}${c === POS.cenario_base ? " cheio" : " apagado"}`,
          text: c,
          title: c === POS.cenario_base ? "cenário-base atual" : "",
        }),
      ),
      el("span", {
        style: "margin-left:auto;color:var(--texto-2);font-size:13px",
        text: `${T.length} teses: ${["Sustentada", "Atenção", "Revisar"].map((k) => `${sits.filter((x) => x === k).length} ${k.toLowerCase()}`).join(", ")}`,
      }),
    ),
  );
  explica(
    topo,
    "cada tese tem indicadores com limites. A cor diz se o indicador sustenta a tese, e não se o mercado está bom: numa tese de cautela, a dívida subindo aparece em verde porque reforça a cautela. Ponto cinza = dado manual ainda não preenchido.",
    "transforma cada tese em algo que se confere todo dia: quando um indicador cruza o limite, vale rever a tese.",
  );
  if (POS.aviso) topo.appendChild(el("div", {class: "leitura"}, el("b", {text: "Atenção: "}), POS.aviso));
  T.forEach((t, k) => {
    const sec = el("section", {class: "bloco"});
    conteudo.appendChild(sec);
    sec.appendChild(
      el(
        "div",
        {style: "display:flex;justify-content:space-between;gap:8px;align-items:flex-start"},
        el(
          "div",
          {},
          el("h2", {style: "margin-bottom:2px", text: t.titulo}),
          el("p", {class: "sub", text: `${t.planos || ""}${t.revisada_em ? " · revisada em " + fd(t.revisada_em) : ""}`}),
        ),
        el("span", {class: "pill " + PILL_SIT[sits[k]], text: sits[k]}),
      ),
    );
    t.indicadores.forEach((i) => {
      const c = corIndicador(i);
      const val =
        i.valor == null
          ? i.texto || "sem dado"
          : i.unidade === "p.p." || i.unidade === "p.p. do PIB"
            ? L.format("+.2f")(i.valor) + " " + i.unidade
            : i.unidade === "%"
              ? L.format("+.1f")(i.valor) + "%"
              : f2(i.valor) + (i.unidade ? " " + i.unidade : "");
      sec.appendChild(
        el(
          "div",
          {class: "gt"},
          el("span", {class: "dot", style: `background:${COR_SEM[c]}`}),
          el(
            "span",
            {},
            i.nome,
            i.manual ? el("span", {class: "pill neutro", style: "margin-left:6px;padding:0 6px", text: "manual"}) : null,
            el("span", {
              class: "mut",
              text: i.regra + (i.data && !i.manual ? ` · dado de ${fd(i.data.length === 7 ? i.data + "-01" : i.data)}` : ""),
            }),
          ),
          el("span", {class: "val", text: val}),
        ),
      );
    });
    sec.appendChild(
      el(
        "details",
        {style: "margin-top:6px;font-size:14px"},
        el("summary", {text: "Texto da tese"}),
        el("p", {style: "margin:6px 0;line-height:1.6", text: t.texto}),
        t.derruba ? el("p", {style: "margin:0;line-height:1.6"}, el("b", {text: "Derruba a tese: "}), t.derruba) : null,
      ),
    );
  });
  const leg = el("div", {class: "atalhos", style: "font-size:13px;color:var(--texto-2)"});
  [
    ["verde", "sustenta a tese"],
    ["amarelo", "atenção"],
    ["vermelho", "contra a tese"],
    ["neutro", "dado manual"],
  ].forEach(([c, t]) =>
    leg.appendChild(
      el(
        "span",
        {},
        el("span", {style: `display:inline-block;width:10px;height:10px;border-radius:50%;background:${COR_SEM[c]};margin-right:5px`}),
        t,
      ),
    ),
  );
  conteudo.appendChild(leg);
}
