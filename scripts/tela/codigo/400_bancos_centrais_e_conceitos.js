// ================================================================ Research (etapa 12)
// Briefing macro diário montado por regras fixas (scripts/contas/research.py, config/research.json), monitor da comunicação do Copom e do Fed
// e assistente de pesquisa com consultas prontas. Os fatos vêm das séries do site com fonte e data,
// hipóteses e manchetes de terceiros aparecem marcadas, e cada briefing fica guardado em dados/research/briefings.
const RS = (D && D.rs) || {};
const RS_ST = {data: null, area: "todas", q: null, cons: null, fed: null, fedAta: null};
const rsRotulo = (tipo) => {
  const t = ((RS.briefing || {}).rotulos || {})[tipo] || "";
  return t.split(":")[0] || tipo;
};
const rsSelo = (tipo) =>
  el("span", {class: "rs-selo rs-" + tipo, title: ((RS.briefing || {}).rotulos || {})[tipo] || "", text: rsRotulo(tipo)});
const rsSemAc = (t) =>
  String(t || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const rsN = (v, d = 1) => (v == null || !isFinite(v) ? "–" : L.format(`,.${d}f`)(v));
function rsAulaLinks(ids) {
  const mapa = {};
  ((D.ac || {}).aulas || []).forEach((a) => {
    mapa[a.id] = a.titulo;
  });
  return (ids || []).map((id) =>
    el("a", {
      class: "rs-aula",
      href: "academia.html?aula=" + encodeURIComponent(id) + "#academia",
      text: "Aula: " + (mapa[id] || rsAulaTitulo(id)),
    }),
  );
}
function rsAulaTitulo(id) {
  // títulos das aulas vêm do glossário ligado à Academia (CAT.academia: termo -> [[id, título]])
  for (const lst of Object.values(CAT.academia || {})) for (const [i, t] of lst) if (i === id) return t;
  return id;
}
function rsLinks(s, links, aulas, caso) {
  const box = el("div", {class: "rs-links"});
  (links || []).forEach(([t, h]) => box.appendChild(el("a", {href: h, text: t})));
  rsAulaLinks(aulas).forEach((a) => box.appendChild(a));
  if (caso) box.appendChild(el("a", {href: "academia.html?caso=" + encodeURIComponent(caso) + "#casos", text: "Estudo de caso: " + caso}));
  if (box.childNodes.length) s.appendChild(box);
}
function rsCadeia(passos) {
  const box = el("ol", {class: "rs-cadeia", "aria-label": "Cadeia de transmissão"});
  passos.forEach((p, i) => {
    box.appendChild(el("li", {}, el("span", {text: p})));
  });
  return box;
}

// Entenda o momento (Academia; saiu do Research em 15/12/2026): temas ligados a gatilhos nas séries, conceito da semana e indicador em destaque
function visaoConceitos() {
  const b = RS.briefing;
  if (!b) {
    secao("Entenda o impacto", "").appendChild(el("p", {class: "nota", text: "Os temas não foram montados nesta geração do site."}));
    return;
  }
  const s2 = secao(
    "Entenda o impacto",
    `Explicações ligadas a gatilhos fixos nas séries do site (por exemplo, dólar com alta de 3% ou mais em um mês), com os números de ${fd(b.data)}. O mecanismo e a cadeia de transmissão vêm de textos revisados do projeto; as interpretações são hipóteses para conferir com as evidências ao lado.`,
  );
  s2.appendChild(
    el(
      "details",
      {class: "explica"},
      el("summary", {}, el("i", {"data-lucide": "tags"}), "Como ler os rótulos"),
      el(
        "ul",
        {class: "rs-legenda"},
        Object.entries(b.rotulos || {}).map(([k, t]) => el("li", {}, rsSelo(k), " ", t.split(":").slice(1).join(":").trim())),
      ),
    ),
  );
  (b.entenda || []).forEach((e) => {
    const c = el("article", {class: "rs-entenda"});
    c.appendChild(el("h3", {text: e.titulo}));
    if (e.disparado) c.appendChild(el("p", {}, el("b", {text: "Gatilho de hoje: "}), rsSelo("fato"), " ", e.gatilho));
    else
      c.appendChild(
        el(
          "p",
          {class: "nota"},
          el("b", {text: "Tema de estudo da semana: "}),
          "nenhum gatilho disparou hoje, então entra um tema em rodízio, com os números atuais das séries ligadas a ele.",
        ),
      );
    c.appendChild(el("p", {}, el("b", {text: "Mecanismo: "}), e.mecanismo));
    c.appendChild(rsCadeia(e.cadeia || []));
    c.appendChild(el("h4", {text: "Leituras possíveis (hipóteses)"}));
    c.appendChild(
      el(
        "ul",
        {class: "rs-lista"},
        (e.interpretacoes || []).map((i) => el("li", {}, rsSelo("hipotese"), " ", el("b", {text: i.titulo + ": "}), i.texto)),
      ),
    );
    if ((e.evidencias || []).length) {
      c.appendChild(el("h4", {text: "Evidências para comparar as hipóteses"}));
      c.appendChild(
        el(
          "ul",
          {class: "rs-lista"},
          e.evidencias.map((x) =>
            el("li", {}, rsSelo("fato"), " ", x.texto, el("span", {class: "rs-fonte", text: " Fonte: " + x.fonte + "."})),
          ),
        ),
      );
    }
    rsLinks(c, e.links, e.aulas, e.caso);
    s2.appendChild(c);
  });
  if (!(b.entenda || []).length) s2.appendChild(el("p", {text: "Sem tema disponível."}));
  explica(
    s2,
    "leia a cadeia da esquerda para a direita: cada passo depende do anterior e pode ser interrompido. Compare as hipóteses com as evidências antes de escolher uma.",
    "o mesmo movimento pode ter causas diferentes, e a causa muda a consequência para os investimentos. Ver as alternativas lado a lado evita a primeira explicação que parece boa.",
  );
  const s5 = secao(
    "Conceito da semana e indicador em destaque",
    "O conceito muda a cada semana, em rodízio pelos termos do glossário que têm aula na Academia. O indicador em destaque é, entre as séries acompanhadas com 5 anos ou mais de histórico, a que está mais longe do meio do próprio histórico.",
  );
  const co = b.conceito;
  if (co)
    s5.appendChild(
      el(
        "div",
        {class: "rs-conceito"},
        el("h3", {text: "Conceito econômico da semana: " + co.termo}),
        el("p", {text: co.definicao}),
        el(
          "div",
          {class: "rs-links"},
          (co.aulas || []).map(([id, t]) =>
            el("a", {class: "rs-aula", href: "academia.html?aula=" + encodeURIComponent(id) + "#academia", text: "Aula: " + t}),
          ),
        ),
      ),
    );
  const di = b.destaque_indicador;
  if (di)
    s5.appendChild(
      el(
        "div",
        {class: "rs-conceito"},
        el("h3", {text: "Indicador em destaque: " + di.fato.nome}),
        el("p", {}, rsSelo("fato"), " ", di.texto),
        el("p", {}, rsSelo("contexto"), " ", di.leitura),
        el("div", {class: "rs-links"}, el("a", {href: di.link, text: "Ver " + di.area_nome + " no site"})),
      ),
    );
  explica(
    s5,
    "o conceito traz a definição do glossário do site e as aulas que o explicam. O percentil do indicador em destaque compara o valor de hoje com os últimos 10 anos da mesma série.",
    "aprender um conceito por semana, ligado aos números do momento, fixa melhor do que ler definições soltas.",
  );
}
function rsResumoCat(s, rs) {
  if (!rs) return;
  const cats = Object.keys(rs.por_categoria || {});
  if (cats.length)
    tabela(
      s,
      ["Tema", "Frases novas", "Frases que saíram", "Frases alteradas"],
      cats.map((c) => [c, rs.por_categoria[c].nova, rs.por_categoria[c].removida, rs.por_categoria[c].alterada]),
    );
}
function rsTom(s, serie, mm, rotulo) {
  const pts = serie.filter((r) => r.pontuacao != null);
  if (!pts.length) return;
  const mmPts = serie.map((r, i) => (mm[i] == null ? null : {x: pData(r.data), y: mm[i]})).filter(Boolean);
  linhas(areaGrafico(s), {
    fx: d3.utcFormat("%Y"),
    fy: f1,
    aria: "Índice de tom " + rotulo,
    H: 240,
    zero: "sempre",
    marcos: false,
    variacao: false,
    fTip: (v) => fPMs(v),
    series: [
      {nome: "Índice de tom", cor: COR[0], pontos: true, pts: pts.map((r) => ({x: pData(r.data), y: r.pontuacao}))},
      {nome: "Média dos últimos 3 documentos", cor: COR[1], pts: mmPts},
    ],
  });
  legenda(s, [
    ["Índice de tom", {cor: COR[0]}],
    ["Média dos últimos 3 documentos", {cor: COR[1]}],
  ]);
}
function visaoBancosCentrais() {
  const BC = RS.bc || {};
  if (!BC.copom && !BC.fed) {
    secao("Comunicação dos bancos centrais", "").appendChild(
      el("p", {class: "nota", text: "O monitor não foi montado nesta geração do site."}),
    );
    return;
  }
  // 18/12/2026: o Copom (tom, comunicados, atas, resumo por tema) fica só em Política monetária; aqui ficam o Fed e o método do índice
  const s0 = secao(
    "Comunicação dos bancos centrais",
    "Monitor do Fed (FOMC): guarda comunicados e atas oficiais, compara cada documento com o anterior frase a frase e classifica as mudanças por tema (inflação, atividade e emprego, sinalização de política, balanço de riscos). O mesmo monitor para o Copom fica em Política monetária.",
  );
  s0.appendChild(
    el(
      "div",
      {class: "rs-links"},
      el("a", {href: "brasil.html#monetaria", text: "Copom: tom, comunicados, atas e reação do mercado em Política monetária"}),
    ),
  );
  s0.appendChild(el("p", {class: "q-aviso nota", role: "note"}, el("b", {text: "Índice experimental. "}), BC.sobre || ""));
  s0.appendChild(
    el(
      "details",
      {class: "explica"},
      el("summary", {}, el("i", {"data-lucide": "list"}), "Palavras que definem cada tema"),
      el(
        "ul",
        {class: "rs-lista"},
        Object.entries((RS.bc || {}).categorias_palavras || {}).map(([k, v]) => el("li", {}, el("b", {text: k + ": "}), v.join(", "))),
      ),
    ),
  );
  const F = BC.fed || {};
  const s3 = secao(
    "Fed (FOMC): tom do comunicado e o que mudou",
    "Comunicados das reuniões do FOMC desde 2021, coletados do site oficial do Federal Reserve. Mesmo método do Copom, com uma lista de palavras em inglês (hawkish = aperto; dovish = afrouxamento).",
  );
  const FC = F.comunicados || [];
  if (!FC.length) {
    vazio(
      areaGrafico(s3),
      "Os textos do Fed entram na base na próxima coleta diária automática (o coletor guarda comunicados e atas dos últimos anos). Até lá, esta seção fica vazia: a página não usa textos de outra fonte.",
    );
  } else {
    rsTom(s3, F.tom || [], F.media_movel || [], "dos comunicados do FOMC");
    if (!RS_ST.fed || !FC.some((c) => c.data === RS_ST.fed)) RS_ST.fed = FC[FC.length - 1].data;
    selectEm(
      s3,
      "Comunicado",
      FC.slice()
        .reverse()
        .map((c) => [c.data, fd(c.data)]),
      RS_ST.fed,
      (v) => {
        RS_ST.fed = v;
        des3();
      },
    );
    const cx = el("div");
    s3.appendChild(cx);
    const des3 = () => {
      const c = FC.find((o) => o.data === RS_ST.fed);
      cx.replaceChildren();
      cx.appendChild(
        el(
          "div",
          {class: "leitura"},
          rsSelo("fato"),
          " ",
          el("b", {text: `Comunicado de ${fd(c.data)}: `}),
          `índice de tom ${c.tom.pontuacao != null ? fPMs(c.tom.pontuacao) : "–"} (${c.tom.n_aperto} termos de aperto, ${c.tom.n_afrouxamento} de afrouxamento)` +
            (c.resumo ? `; semelhança de ${fPMi(c.resumo.semelhanca * 100)}% com o de ${fd(c.anterior)}. ` : ". "),
          c.url ? el("a", {href: c.url, target: "_blank", rel: "noopener", text: "Texto oficial"}) : null,
        ),
      );
      if (c.resumo) {
        rsResumoCat(cx, c.resumo);
        const d = el("div", {class: "pm-diff"});
        cx.appendChild(d);
        pmDiff(d, c.comparacao);
      } else cx.appendChild(el("p", {text: c.texto}));
    };
    des3();
    const LX = F.lexico || BC.lexico_fed || {};
    s3.appendChild(
      el(
        "details",
        {class: "explica"},
        el("summary", {}, el("i", {"data-lucide": "list"}), "Palavras contadas (Fed)"),
        el("p", {}, el("b", {text: "Aperto: "}), (LX.aperto || []).join(", ")),
        el("p", {}, el("b", {text: "Afrouxamento: "}), (LX.afrouxamento || []).join(", ")),
      ),
    );
  }
  explica(
    s3,
    "acima de zero, o texto usa mais vocabulário de aperto. Compare a mudança entre reuniões, não o nível isolado.",
    "a política do Fed move o dólar, os Treasuries e o apetite por risco no mundo todo, inclusive os juros brasileiros.",
  );
  const FA = F.atas || [];
  const s4 = secao(
    "Fed (FOMC): atas",
    "As atas do FOMC saem cerca de três semanas depois de cada reunião. Tom e mudanças por tema em relação à ata anterior.",
  );
  if (!FA.length) vazio(areaGrafico(s4), "As atas do Fed entram na base na próxima coleta diária automática.");
  else
    tabela(
      s4,
      ["Ata da reunião de", "Índice de tom", "Parágrafos", "Trechos que mudaram", "Texto oficial"],
      FA.slice()
        .reverse()
        .map((a) => [
          fd(a.data),
          a.tom.pontuacao != null ? fPMs(a.tom.pontuacao) : "–",
          a.paragrafos,
          a.resumo ? a.resumo.n_mudancas : "–",
          a.url ? el("a", {href: a.url, target: "_blank", rel: "noopener", text: "abrir"}) : "–",
        ]),
    );
  const s5 = secao("Índice de tom: método e limitações", "Por que o índice é experimental.");
  s5.appendChild(
    el(
      "ul",
      {class: "rs-lista"},
      [
        'É uma contagem de palavras e expressões de listas fixas e públicas, sem ler a frase inteira: "não há espaço para cortes" conta como afrouxamento.',
        "Comunicados mudam de tamanho e de estilo com o tempo; trocas de presidente do banco central costumam mudar o vocabulário sem mudar a política.",
        "O índice serve para notar mudanças de linguagem entre documentos seguidos. Ele não prevê a decisão e não substitui a leitura do texto oficial.",
        'A classificação por tema usa palavras-chave e pode pôr a mesma frase em mais de um tema, ou em "outros" quando nenhuma palavra aparece.',
        "Textos do Fed: só os do site oficial federalreserve.gov; na leitura, o site corrige a codificação dos caracteres e tira restos de HTML (data de divulgação, botão de compartilhar), sem mudar o texto do comunicado; nada é preenchido quando a coleta falha.",
      ].map((t) => el("li", {text: t})),
    ),
  );
  rsLinks(s5, [["Política monetária no Brasil", "brasil.html#monetaria"]], ["m-expectativas", "m-bc"], null);
}

function rsCasar(q) {
  const t = rsSemAc(q),
    cons = (RS.assistente || {}).consultas || [];
  const pont = cons
    .map((c) => {
      let p = 0;
      (c.palavras || []).forEach((w) => {
        if (t.includes(rsSemAc(w))) p += 2;
      });
      rsSemAc(c.pergunta)
        .split(/[^a-z0-9-]+/)
        .filter((w) => w.length > 4)
        .forEach((w) => {
          if (t.includes(w)) p += 1;
        });
      return [c, p];
    })
    .filter(([, p]) => p > 0)
    .sort((a, b) => b[1] - a[1]);
  const est = ((RS.assistente || {}).estudos || [])
    .map((e) => {
      let p = 0;
      rsSemAc(e.nome + " " + e.pergunta)
        .split(/[^a-z0-9-]+/)
        .filter((w) => w.length > 4)
        .forEach((w) => {
          if (t.includes(w)) p += 1;
        });
      return [e, p];
    })
    .filter(([, p]) => p > 0)
    .sort((a, b) => b[1] - a[1]);
  return {cons: pont.map(([c]) => c), est: est.map(([e]) => e)};
}
function rsConsulta(s, c) {
  const box = el("article", {class: "rs-consulta"});
  box.appendChild(el("h3", {text: c.pergunta}));
  box.appendChild(el("div", {class: "leitura"}, el("b", {text: "Resposta (" + (c.tipo_resposta || "cálculo") + "): "}), c.resposta));
  const t = c.tabela || {};
  if ((t.linhas || []).length) {
    box.appendChild(el("h4", {text: "Cálculos"}));
    const casas = t.colunas.map((_, j) => {
      const n = t.linhas.map((l) => l[j]).filter((v) => typeof v === "number");
      return n.every(Number.isInteger) ? 0 : d3.max(n, Math.abs) <= 1 ? 2 : 1;
    }); // as mesmas casas na coluna toda
    tabela(
      box,
      t.colunas,
      t.linhas.map((l) => l.map((v, j) => (typeof v === "number" ? rsN(v, casas[j]) : v))),
    );
    const bt = el("button", {class: "opcao", text: "Baixar a tabela (CSV)"});
    bt.onclick = () =>
      baixar(
        nomeArq(c.id) + ".csv",
        new Blob(
          [
            "﻿" +
              [t.colunas, ...t.linhas]
                .map((l) => l.map((v) => (typeof v === "number" ? numCSV(v) : `"${String(v ?? "").replace(/"/g, '""')}"`)).join(";"))
                .join("\n"),
          ],
          {type: "text/csv;charset=utf-8"},
        ),
      );
    box.appendChild(el("div", {class: "atalhos"}, bt));
  }
  if (c.tabela2) {
    box.appendChild(el("h4", {text: c.tabela2.titulo}));
    tabela(
      box,
      c.tabela2.colunas,
      c.tabela2.linhas.map((l) => l.map((v) => (typeof v === "number" ? rsN(v, Number.isInteger(v) ? 0 : 2) : v))),
    );
  }
  if ((c.serie_corr || []).length) {
    box.appendChild(el("h4", {text: "Correlação móvel de 12 meses das variações mensais"}));
    const g = el("div", {class: "grafico"});
    box.appendChild(g);
    setTimeout(
      () =>
        linhas(g, {
          fx: d3.utcFormat("%Y"),
          fy: f1,
          aria: "Correlação móvel de 12 meses entre DI de 10 anos e Treasury de 10 anos",
          H: 220,
          zero: "sempre",
          marcos: false,
          variacao: false,
          series: [
            {nome: "Correlação", cor: COR[0], pts: c.serie_corr.filter((p) => p[1] != null).map(([m, v]) => ({x: pData(m + "-01"), y: v}))},
          ],
        }),
      0,
    );
  }
  box.appendChild(el("p", {}, el("b", {text: "Metodologia: "}), c.metodologia));
  box.appendChild(el("p", {}, el("b", {text: "Período: "}), c.periodo || "–"));
  box.appendChild(el("p", {}, el("b", {text: "Fontes: "}), (c.fontes || []).join("; ") + "."));
  box.append(
    el("p", {}, el("b", {text: "Limitações:"})),
    el(
      "ul",
      {class: "rs-lista"},
      (c.limitacoes || []).map((x) => el("li", {text: x})),
    ),
  );
  rsLinks(box, c.links, c.aulas, null);
  s.appendChild(box);
}
function visaoAssistente() {
  const A = RS.assistente || {};
  if (!(A.consultas || []).length) {
    secao("Assistente de pesquisa", "").appendChild(
      el("p", {class: "nota", text: "As consultas não foram calculadas nesta geração do site."}),
    );
    return;
  }
  const s0 = secao(
    "Assistente de pesquisa",
    "Escreva uma pergunta ou escolha um exemplo. O assistente procura a consulta pronta mais parecida e mostra a resposta com fontes, metodologia, período, cálculos e limitações. Perguntas sem consulta pronta levam aos estudos do Quant Lab, onde você ajusta séries e parâmetros.",
  );
  s0.appendChild(el("p", {class: "q-aviso nota", role: "note"}, el("b", {text: "Como funciona: "}), A.aviso || ""));
  if (RS_ST.q == null) RS_ST.q = new URLSearchParams(location.search).get("q") || "";
  const busca = el("input", {
    type: "search",
    class: "gl-busca rs-busca",
    placeholder: "Ex.: o que aconteceu com as NTN-Bs nos cortes da Selic?",
    "aria-label": "Pergunta",
    autocomplete: "off",
    value: RS_ST.q,
  });
  const exemplos = [["todas", "Todas as consultas"], ...A.consultas.map((c) => [c.id, c.pergunta])];
  const resp = el("div");
  s0.append(
    el("div", {class: "atalhos"}, busca),
    el(
      "div",
      {class: "rs-exemplos"},
      el("span", {text: "Exemplos:"}),
      exemplos.map(([id, t]) => {
        const b = el("button", {class: "opcao", text: t});
        b.onclick = () => {
          RS_ST.cons = id;
          RS_ST.q = id === "todas" ? "" : t;
          busca.value = RS_ST.q;
          pintar();
        };
        return b;
      }),
    ),
    resp,
  );
  let tm = 0;
  busca.oninput = () => {
    clearTimeout(tm);
    tm = setTimeout(() => {
      RS_ST.q = busca.value;
      RS_ST.cons = null;
      pintar();
    }, 250);
  };
  function pintar() {
    resp.replaceChildren();
    const q = RS_ST.q.trim();
    if (RS_ST.cons === "todas" || (!q && !RS_ST.cons)) {
      A.consultas.forEach((c) => rsConsulta(resp, c));
      return;
    }
    const r =
      RS_ST.cons && RS_ST.cons !== "todas" ? {cons: A.consultas.filter((c) => c.id === RS_ST.cons), est: rsCasar(q).est} : rsCasar(q);
    if (r.cons.length) {
      rsConsulta(resp, r.cons[0]);
      if (r.cons.length > 1)
        resp.appendChild(
          el(
            "p",
            {},
            el("b", {text: "Outras consultas parecidas: "}),
            r.cons.slice(1).map((c) => {
              const a = el("button", {class: "opcao", text: c.pergunta});
              a.onclick = () => {
                RS_ST.cons = c.id;
                pintar();
              };
              return a;
            }),
          ),
        );
    } else
      resp.appendChild(
        el(
          "div",
          {class: "leitura"},
          el("b", {text: "Sem consulta pronta para essa pergunta. "}),
          "O assistente não inventa respostas: só mostra cálculos já programados e conferidos. Veja os estudos do Quant Lab abaixo ou escolha um dos exemplos.",
        ),
      );
    const est = r.est.length ? r.est : A.estudos || [];
    resp.append(
      el("h3", {class: "rs-h3", text: r.est.length ? "Estudos do Quant Lab ligados à pergunta" : "Estudos do Quant Lab"}),
      el(
        "ul",
        {class: "rs-lista"},
        est.slice(0, r.est.length ? 4 : 20).map((e) => el("li", {}, el("a", {href: e.link, text: e.nome}), ": " + e.pergunta)),
      ),
    );
  }
  pintar();
  explica(
    s0,
    "cada resposta é um cálculo fixo sobre as séries do site. Leia junto a metodologia e as limitações: períodos curtos e poucos episódios pedem cautela.",
    "perguntas de pesquisa comuns já ficam respondidas com dados atualizados todo dia, com a conta à mostra para quem quiser conferir ou refazer no Quant Lab.",
  );
}
