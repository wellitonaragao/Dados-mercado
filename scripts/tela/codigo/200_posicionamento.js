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
    return analiseCenarios({bloco});
  }
  function abaPreco() {
    return analisePreco({bloco});
  }
  // retorno esperado por classe (scripts/contas/retorno_esperado.py): só dados de mercado e Focus, sem premissa manual
  function abaRetorno() {
    return analiseRetorno({bloco});
  }
  // sugestão de alocação (scripts/contas/alocacao_sugerida.py): sinal de preço + visão do cenário, por classe
  function abaAlocacao() {
    return analiseAlocacao({bloco});
  }
  function abaIdeias(r) {
    return analiseIdeias({bloco}, r);
  }
  function abaRiscos() {
    return analiseRiscos({bloco});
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
