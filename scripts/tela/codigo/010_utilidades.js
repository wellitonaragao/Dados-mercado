// refaz os dados guardados em formato menor por scripts/pagina/compacta.py
function expandir(p) {
  if (!p || !p["§d"]) return p;
  const dia = new Map(),
    data = (n) => {
      let t = dia.get(n);
      if (!t) dia.set(n, (t = new Date(n * 864e5).toISOString().slice(0, 10)));
      return t;
    };
  const datas = p["§d"].map(([t, passos]) => {
    let n = Date.parse(t) / 864e5;
    return [t, ...passos.map((x) => data((n += x)))];
  });
  const abre = (o) => {
    if (Array.isArray(o)) {
      for (let i = 0; i < o.length; i++) if (o[i] !== null && typeof o[i] === "object") o[i] = abre(o[i]);
      return o;
    }
    if (o["§"] !== undefined) return datas[o["§"]].slice();
    if (o["§v"]) return o["§i"].map((i) => o["§v"][i]);
    if (o["§c"]) {
      const c = o["§c"].map(abre);
      return c[0].map((_, i) => c.map((x) => x[i]));
    }
    for (const k in o) if (o[k] !== null && typeof o[k] === "object") o[k] = abre(o[k]);
    return o;
  };
  return abre(p.dados);
}
const D = expandir(/*__DADOS__*/ null);
/*__QUANTLAB__*/

// ============================================================ utilidades
// Paletas categóricas (ordem fixa): azul-marinho e verde-petróleo da marca primeiro; contraste ≥ 3:1 com o fundo e
// separação CIEDE2000 ≥ 5 entre quaisquer duas cores na visão normal e nas simulações de daltonismo (deuteranopia, protanopia, tritanopia).
// Vermelho fica fora da paleta: no site ele quer dizer queda.
const COR_CLARO = ["#103B60", "#087E83", "#C27C00", "#6A4FB8", "#5B8FD0", "#C2477A", "#2F7A45", "#8A6D00"];
const COR_ESCURO = ["#60A5FA", "#2DD4BF", "#D9A21E", "#8E7AE0", "#3F6FC4", "#E07AA8", "#6CC07A", "#F0C86A"]; // mesmas famílias de cor do claro, mais claras sobre o fundo escuro
const ESCURO = () => document.documentElement.dataset.tema === "escuro";
const COR = (ESCURO() ? COR_ESCURO : COR_CLARO).slice();
// No modo noturno, cores fixas usadas nos gráficos são trocadas pelas equivalentes do tema escuro.
const TROCA_ESCURO = {
  "#103B60": "#60A5FA",
  "#087E83": "#2DD4BF",
  "#C27C00": "#D9A21E",
  "#6A4FB8": "#8E7AE0",
  "#5B8FD0": "#3F6FC4",
  "#C2477A": "#E07AA8",
  "#2F7A45": "#6CC07A",
  "#8A6D00": "#F0C86A",
  "#006940": "#4E9A44",
  "#006070": "#2A9FC9",
  "#3291A4": "#2A9FC9",
  "#98BFE7": "#6C9FD8",
  "#69B186": "#69B186",
  "#586D81": "#9AAEC2",
  "#BAE1C9": "#7FBF95",
  "#F0B21B": "#C38D17",
  "#137E4B": "#4CAF7A",
  "#B43938": "#E06A66",
  "#A94A00": "#E08A3C",
  "#C96B17": "#E08A3C",
  "#E29B03": "#D9A21E",
  "#E3ECF6": "#24384D",
  "#AEBDCB": "#4A5F74",
  "#8FA1B2": "#6B8095",
  "#CCD7E3": "#2E4458",
  "#DDEDFF": "#1E3A57",
  "#F0F8FF": "#182E44",
  "#F1F8FF": "#182E44",
  "#F5F8FB": "#0B1724",
  "#F0F4F8": "#182E44",
  "#EEF4FA": "#182E44",
  "#242F3A": "#DCE6F0",
  "#354350": "#C5D2DF",
  "#465768": "#C5D2DF",
  "#276EAA": "#6FA8E0",
  "#D9F3E3": "#163B2A",
  "#FFE4E1": "#4A1F22",
  "#FFE5D8": "#43290F",
  "#FFF4D6": "#3D3215",
  "#0D4E2C": "#2E8B57",
  "#702321": "#8E2A2A",
  "#E27E76": "#F0A09A",
  "#FFFFFF": "#13263A",
  "#71869A": "#8FA1B2",
  "#117345": "#7FD1A0",
};
const _hex = (c) => {
  if (!c) return null;
  c = c.trim();
  if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + [...c.slice(1)].map((x) => x + x).join("");
  const m = c.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
  if (m) {
    if (m[4] !== undefined && +m[4] < 1) return null;
    c = "#" + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, "0")).join("");
  }
  return /^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : null;
};
// cor de texto legível sobre um fundo colorido: branco ou quase preto, o que der mais contraste
function textoSobre(cor) {
  const c = d3.rgb(cor),
    f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
  const L = 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.0592 ? "#fff" : "#0B1724";
}
function temaEscuroEm(raiz) {
  if (!ESCURO() || !raiz || raiz.nodeType !== 1) return;
  const nos = [raiz, ...raiz.querySelectorAll("*")];
  for (const n of nos) {
    if (n.closest && n.closest("table.calor")) continue;
    const svg = n instanceof SVGElement,
      texto = svg && (n.tagName === "text" || n.tagName === "tspan");
    if (svg)
      ["fill", "stroke"].forEach((a) => {
        const h = _hex(n.getAttribute(a));
        if (!h) return;
        if (h === "#FFFFFF" && (texto || (a === "stroke" && n.tagName !== "circle"))) return;
        const t = TROCA_ESCURO[h];
        if (t) n.setAttribute(a, t);
      });
    if (n.style && n.style.length)
      ["color", "background-color", "border-top-color", "border-left-color", "border-color", "fill", "stroke"].forEach((pr) => {
        const h = _hex(n.style.getPropertyValue(pr));
        if (!h) return;
        if (h === "#FFFFFF" && pr === "color") return;
        const t = TROCA_ESCURO[h];
        if (t) n.style.setProperty(pr, t);
      });
    // texto sobre fundo colorido (barras de probabilidade, etiquetas): recalcula a cor do texto depois de trocar o fundo
    if (n.style && n.style.color && _hex(n.style.backgroundColor) && !n.closest("table.calor"))
      n.style.color = textoSobre(n.style.backgroundColor);
  }
}
new MutationObserver((ms) => {
  if (!ESCURO()) return;
  ms.forEach((m) => m.addedNodes.forEach((n) => temaEscuroEm(n)));
}).observe(document.body, {childList: true, subtree: true});
const CINZA = "#586D81";
// a mesma família de título tem a mesma cor em todo o site: pós-fixado (LFT, DI+), inflação (NTN-B, IPCA+), prefixado (LTN, NTN-F), câmbio
const corTitulo = (n) =>
  /LFT|Flutuante|Selic|DI\+/.test(n)
    ? COR[0]
    : /NTN-B|Preços|IPCA|Inflação/.test(n)
      ? COR[1]
      : /NTN-F$/.test(n) && !/LTN/.test(n)
        ? COR[3]
        : /LTN|Prefixad/.test(n)
          ? COR[2]
          : /Câmbio/.test(n)
            ? COR[5]
            : /NTN-C/.test(n)
              ? COR[4]
              : CINZA;
// movimento de taxa ou spread não é bom nem ruim por si: azul = subiu, laranja = caiu, como no Monitor. Verde e vermelho ficam para retorno e para a decisão de juros
const SOBE = "#276EAA",
  DESCE = "#C96B17";
const L = d3.formatLocale({decimal: ",", thousands: ".", grouping: [3], currency: ["R$ ", ""]});
// zero não tem sinal: "+0,0" e "−0,00" viram "0,0" e "0,00"
{
  const formato = L.format;
  L.format = (esp) => {
    const f = formato(esp);
    return (v) => f(v).replace(/^[+−](?=0[,0]*%?$)/, "");
  };
}
const f2 = L.format(".2f"),
  f3 = L.format(".3f"),
  f4 = L.format(".4f"),
  f6 = L.format(",.6f");
const _fBps = L.format("+.1f"),
  fInt = L.format(",d");
const fBps = (v) => {
  const r = Math.round(v * 10) / 10;
  return _fBps(r === 0 ? 0 : r);
};
const fAnos = (v) => L.format(",.1~f")(v);
const fBpsEixo = (v) => fBps(v).replace(",0", "");
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const pData = d3.utcParse("%Y-%m-%d"),
  fData = d3.utcFormat("%d/%m/%Y"),
  fDataC = d3.utcFormat("%d/%m");
const pHora = d3.timeParse("%H:%M");
const fd = (s) => fData(pData(s)),
  fdc = (s) => fDataC(pData(s));
const rotFut = (c, v) => `${c} (${MES[+v.slice(5, 7) - 1]}/${v.slice(2, 4)})`;
const rotNTNB = (v) => `NTN-B ${MES[+v.slice(5, 7) - 1]}/${v.slice(0, 4)}`;
const LEG_TAXA = "Azul: a taxa subiu. Laranja: a taxa caiu.";
const estilo = (i) => ({cor: COR[i % COR.length], tracejada: i >= COR.length});
const bps = (a, b) => (a == null || b == null ? null : (a - b) * 100);
const fmtBps = (v) => (v == null ? "–" : fBps(v));

function objetos(t) {
  return t.linhas.map((r) => Object.fromEntries(t.colunas.map((k, i) => [k, r[i]])));
}
function datasDe(rows) {
  return Array.from(new Set(rows.map((r) => r.data))).sort();
}
function anteriorEm(lista, d, k = 1) {
  const i = lista.indexOf(d);
  return i - k >= 0 ? lista[i - k] : null;
}
// "Comparar com": data anterior, atalhos para datas redondas (a publicação mais próxima antes de cada uma) e todas as datas.
// padrao = [valor, rótulo] opcional para manter a comparação fixa que o gráfico já tinha (pedido de 17/12/2026)
function compararCom(datas, d, valor, aoMudar, padrao = null) {
  const antes = datas
    .filter((z) => z < d)
    .slice()
    .reverse();
  if (!antes.length) return null;
  const perto = (dias) => {
    const alvo = new Date(pData(d).getTime() - dias * 864e5).toISOString().slice(0, 10);
    return antes.find((z) => z <= alvo);
  };
  const sel = el("select", {"aria-label": "Data para comparar"});
  if (padrao) sel.add(new Option(padrao[1], padrao[0]));
  sel.add(new Option(`Data anterior (${fd(antes[0])})`, antes[0]));
  [
    ["1 semana antes", 7],
    ["1 mês antes", 30],
    ["3 meses antes", 91],
    ["1 ano antes", 365],
  ]
    .map(([t, n]) => [perto(n), t])
    .filter(([z]) => z && z !== antes[0])
    .forEach(([z, t], i, a) => {
      if (a.findIndex((x) => x[0] === z) === i) sel.add(new Option(`${t} (${fd(z)})`, z));
    });
  const og = el("optgroup", {label: "Todas as datas"});
  antes.forEach((z) => og.appendChild(new Option(fd(z), z)));
  sel.appendChild(og);
  sel.value = valor;
  if (sel.value !== valor) sel.value = padrao ? padrao[0] : antes[0];
  sel.onchange = () => aoMudar(sel.value);
  return el("div", {class: "atalhos"}, el("label", {class: "controle"}, "Comparar com", sel));
}
function el(tag, props = {}, ...filhos) {
  const e = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "href" && !/^(https?:\/\/|[#.]|[\w-]+\.html)/i.test(String(v || "").trim()))
      e.setAttribute(k, "#"); // links de fora (RSS) só com http(s)
    else e.setAttribute(k, v);
  });
  filhos.flat().forEach((f) => f != null && e.append(f));
  return e;
}

const conteudo = document.getElementById("conteudo");
// Em qual página fica cada seção da antiga aba Macro (pelo começo do título).
const SECOES_PAGINA = [
  [
    "brasil",
    [
      "Selic",
      "Curva de juros: inclinação",
      "Surpresas de inflação",
      "Expectativas de mercado",
      "Inflação",
      "Juro real",
      "Regra de Taylor",
      "Condições financeiras no Brasil",
      "Agregados monetários",
    ],
  ],
  [
    "atividade",
    [
      "Termômetro de recessão – Brasil",
      "Atividade",
      "PIB por componente",
      "Câmbio e reservas",
      "Câmbio real efetivo",
      "Fluxo cambial",
      "Fluxo da indústria de fundos",
    ],
  ],
  [
    "exterior",
    [
      "Cenário externo",
      "Bolsas e benchmarks",
      "Juros e inflação no mundo",
      "Mapa da inflação no mundo",
      "Mapa da atividade no mundo",
      "Meta de inflação e juro real no mundo",
      "Bancos centrais contra a regra de Taylor",
      "Dívida pública no mundo",
      "Primário que estabiliza a dívida",
      "Projeções do FMI",
      "Risco e condições",
      "Commodities",
      "Economia americana",
      "Crescimento dos EUA por componente",
      "Curva dos Treasuries",
      "Termômetro de recessão – EUA",
      "Fed: probabilidades",
      "Surpresas econômicas",
      "Índice 80/20",
    ],
  ],
  ["fiscal", ["Leilões de NTN-B"]],
];
let PARTE = null; // página da aba Macro sendo desenhada (null = todas)
const daParte = (titulo) => {
  if (!PARTE) return true;
  const g = SECOES_PAGINA.find(([, ts]) => ts.some((t) => titulo.startsWith(t)));
  return g ? g[0] === PARTE : false;
};
// estado das ferramentas de página (tela cheia, índice do celular, impressão)
let CHEIO = null,
  INDICE = {secs: [], textos: []},
  IMPRIMINDO = false;
function secao(titulo, sub) {
  const s = el("section", {class: "bloco"}, el("h2", {text: titulo}), sub ? el("p", {class: "sub", text: sub}) : null);
  s.dataset.cheia = "1"; // pode abrir em tela cheia: a seção já nasce cobrindo a tela e os gráficos medem a largura nova
  if (CHEIO && String(titulo).trim() === CHEIO) {
    s.classList.add("cheio");
  }
  if (IMPRIMINDO && tituloImpresso && String(titulo).trim() === tituloImpresso) s.classList.add("imprimir"); // a seção escolhida continua marcada se a página redesenhar na impressão
  if (daParte(titulo)) conteudo.appendChild(s); // seção de outra página: desenhada fora da tela e descartada
  return s;
}
function areaGrafico(s) {
  const g = el("div", {class: "grafico"});
  s.appendChild(g);
  return g;
}
function legenda(s, itens) {
  const box = el("div", {class: "legenda"});
  itens.forEach(([nome, st]) => {
    const a = el("i", {
      class:
        "amostra" +
        (st.pontilhada ? " pontilhada" : st.tracejada ? " tracejada" : "") +
        (st.faixa ? " faixa-leg" : "") +
        (st.tipo === "colunas" ? " coluna-leg" : st.tipo === "area" ? " area-leg" : st.soPontos ? " ponto-leg" : ""),
    });
    if (!st.faixa) a.style.borderTopColor = st.cor;
    if (st.soPontos) a.style.borderColor = st.cor;
    if (st.tipo === "colunas" || st.tipo === "area") a.style.background = st.cor;
    box.appendChild(el("span", dicaNucleo(nome) ? {title: dicaNucleo(nome)} : {}, a, nome));
  });
  s.appendChild(box);
  return box;
}
function cartoes(itens) {
  // colunas pela quantidade: até 6 numa linha; acima disso, duas linhas (sem cartão sozinho no fim)
  const n = itens.length,
    box = el("section", {class: "cartoes", style: `--col:${n <= 6 ? n : Math.ceil(n / 2)};--col-m:${n <= 4 ? n : n % 4 ? 3 : 4}`});
  itens.forEach((c) => {
    const card = el(
      "div",
      {class: "cartao"},
      el(
        "div",
        {class: "texto"},
        el("div", {class: "rot", text: c.rot}),
        el("div", {class: "val", text: c.val}),
        el("div", {class: "var", text: c.var}),
      ),
    );
    const serie = (c.serie || []).filter((v) => v != null);
    if (serie.length >= 2) {
      const w = 88,
        h = 30,
        x = d3.scaleLinear([0, serie.length - 1], [1, w - 3]),
        y = d3.scaleLinear(d3.extent(serie), [h - 3, 3]);
      const svg = d3.create("svg").attr("class", "spark").attr("width", w).attr("height", h).attr("aria-hidden", "true");
      svg
        .append("path")
        .attr("fill", "none")
        .attr("stroke", "var(--marca-2)")
        .attr("stroke-width", 1.5)
        .attr(
          "d",
          d3.line(
            (v, i) => x(i),
            (v) => y(v),
          )(serie),
        );
      svg
        .append("circle")
        .attr("cx", x(serie.length - 1))
        .attr("cy", y(serie[serie.length - 1]))
        .attr("r", 2.5)
        .attr("fill", "var(--marca)");
      card.appendChild(svg.node());
    }
    box.appendChild(card);
  });
  conteudo.appendChild(box);
}
// no celular, as colunas de apoio vão para o fim: antes dos números, elas ocupavam a tela e era preciso rolar para ver o valor
const COL_APOIO = new Set([
  "Fonte",
  "Setor",
  "Categoria",
  "Unidade",
  "Empresa",
  "Emissor",
  "Indexador",
  "Moeda",
  "Abrangência",
  "Vigência",
  "Data",
  "Até",
  "Último dado",
]);
function tabela(s, cab, linhas) {
  if (CELULAR()) {
    const apoio = (c, k) => (k ? COL_APOIO.has(c) : c === "Grupo" && cab[1] === "Ativo"),
      todas = cab.map((_, k) => k);
    const ordem = [...todas.filter((k) => !apoio(cab[k], k)), ...todas.filter((k) => apoio(cab[k], k))];
    linhas = linhas.map((l) => ordem.map((k) => l[k]));
    cab = ordem.map((k) => cab[k]);
  }
  const tb = el("tbody");
  linhas.forEach((r) =>
    tb.appendChild(
      el(
        "tr",
        {},
        r.map((v) => (v instanceof Node ? el("td", {}, v) : el("td", {text: v}))),
      ),
    ),
  );
  s.appendChild(
    el(
      "div",
      {class: "tabela-wrap"},
      el(
        "table",
        {},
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
// tabela enxuta: abre só com as colunas essenciais (e, se houver filtro, só as linhas com liquidez);
// "Todas as colunas" e "Todos os contratos" mostram o resto sem sair da página
function tabelaEnxuta(s, cab, linhas, o) {
  const est = o.est || {},
    box = el("div");
  const desenha = () => {
    const cols = est.tudo ? cab.map((_, k) => k) : o.base;
    const rows = est.todas || !o.filtro ? linhas : linhas.filter((_, i) => o.filtro(i));
    box.replaceChildren();
    tabela(
      box,
      cols.map((k) => cab[k]),
      rows.map((r) => cols.map((k) => r[k])),
    );
    const ocultas = linhas.length - rows.length;
    if (ocultas > 0)
      box.appendChild(
        el("p", {
          class: "nota",
          text: `${ocultas} ${ocultas === 1 ? "linha fica" : "linhas ficam"} fora: ${o.rotFiltro}. "${o.rotTodas || "Todos os contratos"}" mostra todas.`,
        }),
      );
    tabelasOrdenaveis();
  };
  const bt = (rot, k) => {
    const b = el("button", {type: "button", class: "alternar", text: rot, "aria-pressed": est[k] ? "true" : "false"});
    b.onclick = () => {
      est[k] = !est[k];
      b.setAttribute("aria-pressed", est[k] ? "true" : "false");
      desenha();
    };
    return b;
  };
  s.appendChild(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Mostrar:"}),
      bt("Todas as colunas", "tudo"),
      ...(o.filtro ? [bt(o.rotTodas || "Todos os contratos", "todas")] : []),
    ),
  );
  s.appendChild(box);
  desenha();
}
function grupoOpcoes(opcoes, valor, aoMudar) {
  const box = el("span", {class: "grupo"});
  const botoes = opcoes.map(([v, t]) => {
    const b = el("button", {class: "opcao", text: t});
    b.dataset.v = v;
    return b;
  });
  const pintar = (atual) => botoes.forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === String(atual) ? "true" : "false"));
  botoes.forEach((b) => {
    b.onclick = () => {
      pintar(b.dataset.v);
      aoMudar(b.dataset.v);
    };
    box.appendChild(b);
  });
  pintar(valor);
  return box;
}
function selectEm(s, rotulo, opcoes, valor, aoMudar) {
  if (opcoes.length <= 5) {
    s.appendChild(el("div", {class: "atalhos"}, el("span", {text: rotulo + ":"}), grupoOpcoes(opcoes, valor, aoMudar)));
    return null;
  }
  const sel = el("select");
  opcoes.forEach(([v, t]) => sel.add(new Option(t, v)));
  sel.value = valor;
  sel.onchange = () => aoMudar(sel.value);
  s.appendChild(el("div", {class: "atalhos"}, el("label", {class: "controle"}, rotulo, sel)));
  return sel;
}
function vazio(g, msg) {
  g.replaceChildren(el("div", {class: "vazio", text: msg}));
}

// Faixa estreita com formato de poucas casas repetia o rótulo ("10 · 10 · 11"): entram as casas que separam as marcas ("10,0 · 10,2").
function maisCasas(vals, f) {
  const t = vals.map((v) => String(f(v))),
    re = /[+−-]?\d[\d.]*(,\d+)?/;
  if (new Set(t).size === t.length) return f;
  const lido = (x) => +(re.exec(x) || [NaN])[0].replace("−", "-").replace(/\./g, "").replace(",", ".");
  if (!t.every((x, i) => Math.abs(lido(x) - vals[i]) <= 0.5)) return f; // formato em outra escala (mil, bi): fica como está
  const num = L.format((t.some((x) => /^\+/.test(x)) ? "+" : "") + `,.${d3.precisionFixed(vals[1] - vals[0])}f`);
  return (v) => String(f(v)).replace(re, num(v));
}
// Rótulos do eixo sem casas que não informam nada: "16,00 · 15,00" vira "16 · 15" e "+0,10 · +0,00", "+0,1 · 0".
function fEixo(vals, f) {
  f = maisCasas(vals, f);
  const t = vals.map((v) => String(f(v))),
    dec = t.map((x) => (/,(\d+)(?!.*\d)/.exec(x) || [])[1]);
  const zero = (x) => x.replace(/^[+−-](0(,0+)?)(?![\d,])/, "$1");
  if (!t.length || dec.some((d) => d == null || d.length !== dec[0].length)) return (v) => zero(String(f(v)));
  const k = Math.max(...dec.map((d) => d.replace(/0+$/, "").length));
  const corta = (x) => zero(x.replace(/,(\d+)(?!.*\d)/, (_, d) => (k ? "," + d.slice(0, k) : "")));
  return (v) => corta(String(f(v)));
}
// Gráfico de linhas genérico, com dica ao passar o mouse.
// rótulos do eixo X que encostariam no anterior ficam ocultos (tela estreita, marcas semanais ou anuais)
function semSobrepor(gx) {
  let ult = -Infinity;
  gx.selectAll(".tick").each(function () {
    const tx = this.querySelector("text");
    if (!tx) return;
    const m = /translate\(([-\d.]+)/.exec(this.getAttribute("transform") || ""),
      x = m ? +m[1] : 0;
    const w = (tx.getComputedTextLength && tx.getComputedTextLength()) || (tx.textContent || "").length * 6.2,
      esq = x - w / 2; // sem medida quando o gráfico ainda não está na tela
    if (esq < ult + 6) tx.setAttribute("display", "none");
    else ult = x + w / 2;
  });
  return gx;
}
// Séries escondidas pela legenda (clique no nome), por seção; valem até a página recarregar.
const OCULTAS = new Set();
const chaveSerie = (g, nome) => {
  const s = g.closest && g.closest("section");
  return (location.pathname.split("/").pop() || "") + "|" + ((s && s.querySelector("h2")?.textContent) || "") + "|" + nome;
};
function ligarLegenda(g, nomes, series) {
  // depois de desenhar: os nomes da legenda que são séries deste gráfico viram botões de mostrar e esconder
  setTimeout(() => {
    const sec = g.closest && g.closest("section");
    if (!sec) return;
    // gráfico de mais de uma linha sem legenda na seção: monta uma com os nomes das séries
    if (
      series &&
      series.length <= 10 &&
      !sec.querySelector(".multisel") &&
      ![...sec.querySelectorAll(".legenda")].some((l) => l.textContent.trim())
    ) {
      const box = el("div");
      g.before(box);
      legenda(
        box,
        series.map((s) => [s.nome, s]),
      );
      box.dataset.auto = "1";
    }
    sec.querySelectorAll(".legenda > span").forEach((sp) => {
      const nome = sp.textContent.trim();
      if (!nomes.includes(nome) || sp.dataset.liga) return;
      sp.dataset.liga = "1";
      sp.classList.add("leg-bt");
      sp.setAttribute("role", "button");
      sp.tabIndex = 0;
      const k = chaveSerie(g, nome),
        off = OCULTAS.has(k);
      sp.classList.toggle("off", off);
      sp.setAttribute("aria-pressed", off ? "false" : "true");
      sp.title = (off ? "Mostrar " + nome : "Esconder " + nome) + (dicaNucleo(nome) ? ". " + dicaNucleo(nome) : "");
      const vai = () => {
        const vis = nomes.filter((n) => !OCULTAS.has(chaveSerie(g, n)));
        if (!OCULTAS.has(k) && vis.length <= 1) {
          aviso("O gráfico precisa de pelo menos uma série");
          return;
        }
        OCULTAS.has(k) ? OCULTAS.delete(k) : OCULTAS.add(k);
        render();
      };
      sp.onclick = vai;
      sp.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          vai();
        }
      };
    });
  }, 0);
}
const zeroNoEixo = (lo, hi, zero, escondeu) =>
  (zero === "sempre" && !escondeu) || (lo <= 0.5 * (hi - lo) && (!escondeu || hi >= -0.5 * (hi - lo)));
// Ponta curta da curva real: com menos de um ano e meio, a taxa reflete a inflação já contratada dos próximos meses (2,7% contra 7% no
// resto da curva, em dez/2026) e achatava o gráfico inteiro. Fica fora do desenho e continua nas tabelas. ref: data da curva; sem ela, x em anos.
const NOTA_CURTO =
  " Prazos de menos de um ano e meio ficam fora do gráfico: a taxa real deles reflete a inflação já contratada dos próximos meses e achataria o resto da curva.";
const semCurto = (pts, ref) => {
  const lim = ref ? +pData(ref) + 1.5 * 315576e5 : 1.49;
  return pts.filter((p) => +p.x >= lim);
};
function linhas(g, cfg) {
  const todas = cfg.series.filter((s) => s.pts.length);
  let series = todas.filter((s) => !OCULTAS.has(chaveSerie(g, s.nome)));
  if (!series.length) series = todas;
  if (todas.length > 1)
    ligarLegenda(
      g,
      todas.map((s) => s.nome),
      todas,
    );
  if (!series.length) return vazio(g, cfg.vazio || "Sem dados para esta data.");
  // empilhadas ("area" ou "colunas"): cada ponto guarda onde começa (a) e termina (b); negativos empilham para baixo. Série com "fora" (o total) segue em linha
  if (cfg.empilha) {
    const pos = new Map(),
      neg = new Map();
    series = series.map((s) =>
      s.fora
        ? s
        : {
            ...s,
            tipo: cfg.empilha === "area" ? "pilha" : "colunas",
            pts: s.pts
              .filter((p) => p.y != null)
              .map((p) => {
                const M = p.y < 0 ? neg : pos,
                  a = M.get(+p.x) || 0;
                M.set(+p.x, a + p.y);
                return {...p, a, b: a + p.y};
              }),
          },
    );
  }
  const topo = (p) => p.b ?? p.y;
  g.replaceChildren();
  const H = cfg.H || 360,
    m = {t: 10, r: 16 + (cfg._mr || 0), b: 28, l: 56 + (cfg._ml || 0)};
  const W = Math.max(300, g.clientWidth);
  const svg = d3
    .select(g)
    .append("svg")
    .attr("width", W)
    .attr("height", H)
    .attr("role", "img")
    .attr("aria-label", cfg.aria || "");
  const todos = series.flatMap((s) => s.pts);
  const xs = todos.map((p) => p.x);
  // último valor de cada linha numa etiqueta no eixo direito (só em séries no tempo e enquanto couberem na altura)
  const emDatas = cfg.tipoX !== "linear" && xs.some((v) => v instanceof Date);
  const ultimos =
    !emDatas || cfg.ultimo === false || (W < 420 && series.length > 3 && !cfg.nomeFim)
      ? []
      : series
          .filter((s) => s.tipo !== "colunas" && !s.soPontos)
          .map((s) => {
            const vs = s.pts.filter((p) => p.y != null);
            if (!vs.length) return null;
            const p = vs.reduce((a, b) => (+b.x > +a.x ? b : a));
            return {s, p, t: sinalVar((cfg.fTip || cfg.fy)(p.y, p))};
          })
          .filter(Boolean);
  // o mesmo formato em todas as etiquetas do gráfico: o da dica se couber em todas; senão, o do eixo
  if (ultimos.some((u) => !u.t || u.t.length > 13))
    ultimos.forEach((u) => {
      u.t = sinalVar(cfg.fy(u.p.y));
    });
  if (W < 420)
    ultimos.forEach((u) => {
      u.t = sinalVar(cfg.fy(u.p.y));
    }); // no celular, o formato curto do eixo
  if (cfg.nomeFim)
    ultimos.forEach((u) => {
      u.t = cfg.nomeFim(u.s) + (W < 420 ? "" : " " + sinalVar(cfg.fy(u.p.y)));
    }); // muitas linhas cinza: o nome vai na etiqueta
  if (ultimos.length > (cfg.nomeFim ? Math.floor((H - 50) / 18) : Math.min(9, Math.floor((H - 60) / 26)))) ultimos.length = 0;
  const largEt = (t) => t.length * 6.6 + (t.includes("%") ? 4 : 0); // o % é mais largo que um algarismo
  if (ultimos.length) m.r = Math.max(m.r, 14 + d3.max(ultimos, (u) => largEt(u.t)));
  const x = (cfg.tipoX === "linear" ? d3.scaleLinear() : cfg.tipoX === "time" ? d3.scaleTime() : d3.scaleUtc())
    .domain(cfg.xDom || d3.extent(xs))
    .range([m.l, W - m.r]);
  // folga nas pontas: sem ela, a primeira barra cobria os números do eixo e o ponto solto ficava cortado no canto
  const nCol = new Set(series.filter((s) => s.tipo === "colunas").flatMap((s) => s.pts.map((p) => +p.x))).size;
  if (nCol || series.some((s) => s.soPontos)) {
    const f = nCol ? Math.min(14, (W - m.l - m.r) / nCol / 2) : 7;
    x.range([m.l + f, W - m.r - f]);
  }
  let ys = todos.map(topo);
  if (series.some((s) => s.soPontos)) {
    const [a, b] = d3.extent(ys.filter((v) => v != null)),
      f = (b - a) * 0.04;
    ys.push(a - f, b + f);
  }
  if (cfg.banda) cfg.banda.forEach((b) => ys.push(b.lo, b.hi));
  // zero no eixo só quando ajuda a leitura: a série cruza o zero ou fica perto dele.
  // Séries longe do zero (DI de 13% a 15%, dívida de 70% a 80% do PIB) usam a faixa dos dados, para a linha não ficar achatada.
  // Com alguma linha escondida pela legenda, o eixo se ajusta às que ficaram, mesmo com zero: "sempre" (pedido de 23/12/2026).
  if (cfg.zero) {
    const [lo, hi] = d3.extent(ys.filter((v) => v != null));
    if (lo != null && zeroNoEixo(lo, hi, cfg.zero, series.length < todas.length)) ys.push(0);
  }
  // colunas e áreas sempre partem do zero (a altura da coluna é o valor)
  const temBase = series.some((s) => ["colunas", "area", "pilha"].includes(s.tipo));
  if (temBase) ys.push(0);
  // marcos de eventos e variação no período: só em séries históricas (eixo de datas que termina até hoje)
  const dom = x.domain().map(Number);
  const historico = cfg.tipoX !== "linear" && xs.some((v) => v instanceof Date) && dom[1] <= Date.now() + 40 * 864e5;
  const marcosAqui =
    historico && cfg.marcos !== false && dom[1] - dom[0] > 60 * 864e5
      ? marcosDe(cfg.regiaoMarcos || (VISOES_MUNDO.has(base) ? "mundo" : "br")).filter(([dt]) => +dt >= dom[0] && +dt <= dom[1])
      : [];
  const verMarcos = MARCOS_ON && marcosAqui.length > 0;
  // rótulos dos marcos em até 3 faixas (pedido de 18/12/2026): um rótulo que encostaria no anterior desce para a faixa de baixo, em vez de sumir
  const rotMarcos = [];
  if (verMarcos) {
    // cada faixa guarda os trechos já ocupados; o rótulo tenta à direita da linha e, se não couber, à esquerda
    const faixas = [];
    const livre = (f, a, b) => (faixas[f] || []).every(([c, d]) => b + 10 <= c || a >= d + 10);
    marcosAqui.forEach(([dt, nome]) => {
      const px = x(dt),
        w = nome.length * 6.4;
      const lados = [false, true].map((dir) => ({dir, a: dir ? px - 4 - w : px + 4})).filter((o) => o.a >= 0 && o.a + w <= W - 2);
      for (let f = 0; f < 3; f++) {
        const o = lados.find((l) => livre(f, l.a, l.a + w));
        if (o) {
          (faixas[f] ||= []).push([o.a, o.a + w]);
          rotMarcos.push({px, nome, dir: o.dir, f});
          return;
        }
      }
    });
    const fins = faixas;
    m.t = 12 + 14 * Math.max(1, fins.length);
  }
  g._dados = {series, rotX: cfg.rotX || (cfg.tipoX === "linear" ? "Eixo" : "Data"), marcos: marcosAqui.length > 0};
  const y = d3.scaleLinear(cfg.yDom || d3.extent(ys.filter((v) => v != null)), [H - m.b, m.t]).nice();
  const nx = cfg.nx ? cfg.nx(W) : W < 600 ? 5 : 10;
  // dado mensal (datado no dia 1º): o eixo mostra "nov/26", nunca "01/11/26"
  const mensal = emDatas && xs.length > 1 && xs.every((t) => t.getUTCDate() === 1),
    fxD = mensal && /^\d\d\/\d\d/.test(cfg.fx(xs[0])) ? fMesAnoT : cfg.fx;
  const eixoX = d3.axisBottom(x).tickFormat(fxD).tickSizeOuter(0);
  // marcas do eixo X só dentro do período desenhado (antes podiam sair à esquerda do gráfico)
  let marcasX = x.ticks(nx);
  // dado diário com marcas só no dia 1º: "jan/26" no lugar de "01/01/26"
  if (emDatas && !mensal && marcasX.length > 1 && marcasX.every((t) => t.getUTCDate() === 1) && /^\d\d\/\d\d\/\d\d$/.test(cfg.fx(xs[0])))
    eixoX.tickFormat(fMesAnoT);
  // série anual, datada em 31/12: a marca do ano fica embaixo do ponto (antes, o pico de 2020 aparecia sob "2021")
  const anuais =
    emDatas && xs.every((t) => t.getUTCMonth() === 11 && t.getUTCDate() === 31) ? [...new Set(xs.map(Number))].sort(d3.ascending) : [];
  if (anuais.length > 1)
    eixoX.tickValues((marcasX = anuais.filter((_, i) => i % Math.ceil(anuais.length / nx) === 0).map((t) => new Date(t))));
  else if (cfg.ticks) {
    const [x0, x1] = x.domain().map(Number);
    eixoX.tickValues((marcasX = cfg.ticks.filter((t) => +t >= x0 && +t <= x1)));
  } else eixoX.ticks(nx);
  // série mais curta que o período escolhido: o ano se repetia em cada marca ("2026" 13 vezes)
  if (emDatas && cfg.tipoX !== "time" && cfg.fx && new Set(marcasX.map((t) => fxD(t))).size < marcasX.length) {
    const meses = [...new Set(xs.map(Number))].sort(d3.ascending).map((t) => new Date(t));
    if (meses.length > 1 && meses.every((t) => t.getUTCDate() === 1)) {
      // dado mensal, datado no dia 1º: marca em cima de cada mês, como "abr/26"
      const passo = Math.ceil(meses.length / nx);
      eixoX.tickFormat(fMesAnoT).tickValues(meses.filter((_, i) => (meses.length - 1 - i) % passo === 0));
    } else eixoX.tickFormat(dom[1] - dom[0] < 200 * 864e5 ? fDataC : fMesAnoT);
  }
  semSobrepor(
    svg
      .append("g")
      .attr("transform", `translate(0,${H - m.b})`)
      .call(eixoX),
  );
  const eixoY = d3
    .axisLeft(y)
    .ticks(6)
    .tickFormat(fEixo(y.ticks(6), cfg.fy))
    .tickSize(0)
    .tickPadding(8);
  svg
    .append("g")
    .attr("class", "grade")
    .attr("aria-hidden", "true")
    .selectAll("line")
    .data(y.ticks(6))
    .join("line")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("y1", (v) => y(v))
    .attr("y2", (v) => y(v));
  svg
    .append("g")
    .attr("class", "eixo-y")
    .attr("transform", `translate(${m.l},0)`)
    .call(eixoY)
    .call((a) => a.select(".domain").remove());
  if ((cfg.zero || temBase) && y.domain()[0] < 0)
    svg
      .append("line")
      .attr("x1", m.l)
      .attr("x2", W - m.r)
      .attr("y1", y(0))
      .attr("y2", y(0))
      .attr("stroke", "#8FA1B2");
  if (cfg.banda && cfg.banda.length) {
    const b = cfg.banda.slice().sort((a, c) => a.x - c.x);
    svg
      .append("path")
      .attr("fill", "#DDEDFF")
      .attr(
        "d",
        d3
          .area(
            (p) => x(p.x),
            (p) => y(p.lo),
            (p) => y(p.hi),
          )
          .defined((p) => p.lo != null && p.hi != null)(b),
      );
  }
  if (verMarcos) {
    const gm = svg.append("g").attr("aria-hidden", "true").attr("class", "marcos");
    rotMarcos.forEach(({px}) => {
      // linha só com nome; evento cujo nome não coube aparece no quadro ao passar o mouse
      gm.append("line")
        .attr("x1", px)
        .attr("x2", px)
        .attr("y1", m.t - 6)
        .attr("y2", H - m.b)
        .style("stroke", "var(--cinza-300, #AEBDCB)")
        .attr("stroke-dasharray", "2 4");
    });
    rotMarcos.forEach(({px, nome, dir, f}) =>
      gm
        .append("text")
        .attr("x", dir ? px - 4 : px + 4)
        .attr("y", 14 + 14 * f)
        .attr("text-anchor", dir ? "end" : "start")
        .attr("font-size", 12)
        .style("fill", "var(--texto-2)")
        .text(nome),
    );
  }
  const linha = d3
    .line(
      (p) => x(p.x),
      (p) => y(p.y),
    )
    .defined((p) => p.y != null);
  // colunas (agrupadas lado a lado quando há mais de uma série de colunas) e áreas vêm antes das linhas
  const cols = series.filter((s) => s.tipo === "colunas");
  if (cols.length) {
    const xsC = Array.from(new Set(cols.flatMap((s) => s.pts.map((p) => +p.x)))).sort((a, b) => a - b);
    const passoPx = xsC.length > 1 ? d3.min(d3.pairs(xsC, (a, b) => x(new Date(b)) - x(new Date(a))).filter((v) => v > 0)) || 8 : 24;
    const bw = Math.max(1, Math.min(22, (passoPx * 0.78) / (cfg.empilha ? 1 : cols.length))),
      gap = bw < 3 ? 0 : 0.5;
    cols.forEach((s, i) =>
      svg
        .append("g")
        .attr("fill", s.cor)
        .attr("fill-opacity", s.opacidade || 0.85)
        .selectAll("rect")
        .data(s.pts.filter((p) => p.y != null))
        .join("rect")
        .attr("x", (p) => x(p.x) - (bw * (cfg.empilha ? 1 : cols.length)) / 2 + (cfg.empilha ? 0 : i * bw) + gap / 2)
        .attr("width", Math.max(0.8, bw - gap))
        .attr("y", (p) => Math.min(y(topo(p)), y(p.a || 0)))
        .attr("height", (p) => Math.max(0.5, Math.abs(y(topo(p)) - y(p.a || 0)))),
    );
  }
  series
    .filter((s) => s.tipo === "pilha")
    .forEach((s) =>
      svg
        .append("path")
        .attr("fill", s.cor)
        .attr("fill-opacity", 0.9)
        .style("stroke", "var(--superficie)")
        .attr("stroke-width", 1)
        .attr(
          "d",
          d3.area(
            (p) => x(p.x),
            (p) => y(p.a),
            (p) => y(p.b),
          )(s.pts.slice().sort((a, b) => a.x - b.x)),
        ),
    );
  series
    .filter((s) => s.tipo === "area")
    .forEach((s) => {
      const pts = s.pts.slice().sort((a, b) => a.x - b.x);
      svg
        .append("path")
        .attr("fill", s.cor)
        .attr("fill-opacity", s.opacidade || 0.18)
        .attr(
          "d",
          d3
            .area(
              (p) => x(p.x),
              y(0),
              (p) => y(p.y),
            )
            .defined((p) => p.y != null)(pts),
        );
    });
  series.forEach((s) => {
    if (s.tipo === "colunas" || s.tipo === "pilha") return;
    const pts = s.pts.slice().sort((a, b) => a.x - b.x);
    const traco = (ps, tr) =>
      svg
        .append("path")
        .attr("fill", "none")
        .attr("stroke", s.cor)
        .attr("stroke-width", s.largura || 2)
        .attr("stroke-dasharray", tr)
        .attr("d", linha(ps));
    const tr = s.pontilhada ? "1.5 3" : s.tracejada ? "5 3" : null;
    if (!s.soPontos && cfg.projDe) {
      traco(
        pts.filter((p) => p.x <= cfg.projDe),
        tr,
      );
      traco(
        pts.filter((p) => p.x >= cfg.projDe),
        "1.5 3",
      );
    } // projeção pontilhada
    else if (!s.soPontos) traco(pts, tr);
    if (s.pontos || s.soPontos)
      svg
        .append("g")
        .selectAll("circle")
        .data(pts.filter((p) => p.y != null))
        .join("circle")
        .attr("cx", (p) => x(p.x))
        .attr("cy", (p) => y(p.y))
        .attr("r", s.soPontos ? 4 : 2.5)
        .attr("fill", s.soPontos ? "#fff" : s.cor)
        .attr("stroke", s.cor)
        .attr("stroke-width", s.soPontos ? 2 : 0);
  });
  if (cfg.destaque != null) {
    svg
      .append("line")
      .attr("x1", x(cfg.destaque))
      .attr("x2", x(cfg.destaque))
      .attr("y1", m.t)
      .attr("y2", H - m.b)
      .attr("stroke", "#AEBDCB")
      .attr("stroke-dasharray", "2 3");
  }
  if (ultimos.length) {
    // empurra as etiquetas para não se sobreporem, mantendo a ordem vertical
    const alt = 17,
      lo = m.t + alt / 2,
      hi = H - m.b - alt / 2;
    ultimos.forEach((u) => {
      u.y0 = y(u.p.b == null ? u.p.y : (u.p.a + u.p.b) / 2);
      u.yy = Math.max(lo, Math.min(hi, u.y0));
    });
    ultimos.sort((a, b) => a.y0 - b.y0);
    for (let i = 1; i < ultimos.length; i++) ultimos[i].yy = Math.max(ultimos[i].yy, ultimos[i - 1].yy + alt + 1);
    const exc = ultimos.length ? ultimos[ultimos.length - 1].yy - hi : 0;
    if (exc > 0) {
      ultimos.forEach((u) => {
        u.yy -= exc;
      });
      for (let i = ultimos.length - 2; i >= 0; i--) ultimos[i].yy = Math.min(ultimos[i].yy, ultimos[i + 1].yy - alt - 1);
    }
    const gu = svg.append("g").attr("class", "ultimos");
    ultimos.forEach((u) => {
      gu.append("line")
        .attr("class", "ult-guia")
        .attr("x1", x(u.p.x))
        .attr("x2", W - m.r)
        .attr("y1", u.y0)
        .attr("y2", u.y0)
        .attr("stroke", u.s.cor);
      const gx = gu
        .append("g")
        .attr("class", "ult")
        .attr("transform", `translate(${W - m.r + 3},${u.yy})`);
      gx.append("rect")
        .attr("x", 0)
        .attr("y", -alt / 2)
        .attr("width", largEt(u.t) + 9)
        .attr("height", alt)
        .attr("rx", 3)
        .attr("fill", u.s.cor);
      gx.append("text")
        .attr("x", 4.5)
        .attr("y", 0)
        .attr("dy", "0.34em")
        .attr("fill", textoSobre((ESCURO() && TROCA_ESCURO[u.s.cor]) || u.s.cor))
        .text(u.t);
    });
  }
  // dica
  const xsU = Array.from(new Set(xs.map((v) => +v))).sort((a, b) => a - b);
  const guia = svg
    .append("line")
    .attr("class", "mira")
    .attr("y1", m.t)
    .attr("y2", H - m.b)
    .attr("visibility", "hidden");
  const guiaH = svg
    .append("line")
    .attr("class", "mira")
    .attr("x1", m.l)
    .attr("x2", W - m.r)
    .attr("visibility", "hidden");
  const rotX = svg.append("g").attr("class", "mira-rot").attr("visibility", "hidden"),
    rotY = svg.append("g").attr("class", "mira-rot").attr("visibility", "hidden");
  const caixaX = rotX.append("rect").attr("height", 18).attr("rx", 3),
    textoX = rotX.append("text").attr("y", 9).attr("dy", "0.34em").attr("text-anchor", "middle");
  const caixaY = rotY.append("rect").attr("height", 18).attr("rx", 3).attr("y", -9),
    textoY = rotY.append("text").attr("dy", "0.34em").attr("text-anchor", "end");
  const dom0 = x.domain().map(Number),
    curto = dom0[1] - dom0[0] < 3 * 864e5;
  const fMiraX =
    cfg.tipoX === "linear"
      ? (v) => String((cfg.fx || String)(v))
      : (v) => (curto ? d3.timeFormat("%H:%M")(new Date(v)) : mensal ? fMesAnoT(new Date(v)) : fData(new Date(v)));
  const fMiraY = (v) => String(cfg.fy(v));
  const marcas = svg.append("g");
  const tip = el("div", {class: "tip"});
  tip.hidden = true;
  g.appendChild(tip);
  const passoX = d3.median(d3.pairs(xsU, (a2, b2) => b2 - a2)) || 0;
  const variacao = historico && cfg.variacao !== false,
    fD = cfg.fDelta || cfg.fy;
  const iniDe = new Map(series.map((s) => [s, s.pts.filter((p) => p.y != null).sort((a, b) => a.x - b.x)[0]]));
  const esconder = () => {
    tip.hidden = true;
    [guia, guiaH, rotX, rotY].forEach((n) => n.attr("visibility", "hidden"));
    marcas.selectAll("circle").remove();
  };
  g._esconder = esconder;
  // no celular, arrastar o dedo de lado lê o gráfico; arrastar para cima ou para baixo continua rolando a página
  const mover = (ev) => {
    const [px, py] = d3.pointer(ev, g);
    const alvo = +x.invert(px);
    const xv = d3.least(xsU, (v) => Math.abs(v - alvo));
    if (xv === undefined) return;
    guia.attr("x1", x(xv)).attr("x2", x(xv)).attr("visibility", "visible");
    // rótulo da data no eixo de baixo e do valor sob o ponteiro no eixo da esquerda
    const tx = fMiraX(xv),
      wx = tx.length * 6.6 + 12,
      cx = Math.max(m.l + wx / 2, Math.min(W - m.r - wx / 2, x(xv)));
    textoX.text(tx).attr("x", cx);
    caixaX.attr("x", cx - wx / 2).attr("width", wx);
    rotX.attr("transform", `translate(0,${H - m.b + 3})`).attr("visibility", "visible");
    if (py >= m.t && py <= H - m.b && ev.pointerType === "mouse") {
      const ty = fMiraY(y.invert(py)),
        wy = ty.length * 6.6 + 10;
      guiaH.attr("y1", py).attr("y2", py).attr("visibility", "visible");
      textoY.text(ty).attr("x", m.l - 5);
      caixaY.attr("x", m.l - 2 - wy).attr("width", wy);
      rotY.attr("transform", `translate(0,${py})`).attr("visibility", "visible");
    } else {
      guiaH.attr("visibility", "hidden");
      rotY.attr("visibility", "hidden");
    }
    // ponto de cada série mais próximo da data do mouse; séries de frequência diferente (mensal x semanal)
    // entram se o ponto estiver a menos de ~meio intervalo da própria série
    const aqui = series
      .map((s) => {
        const exato = s.pts.find((p) => +p.x === xv && p.y != null);
        if (exato) return {s, p: exato};
        const vs = s.pts.filter((p) => p.y != null);
        if (vs.length < 2 || (s.soPontos && vs.length < 2)) return {s, p: null};
        const p = d3.least(vs, (q) => Math.abs(+q.x - xv));
        const passo = s._passo || (s._passo = d3.median(d3.pairs(vs, (a2, b2) => +b2.x - +a2.x)) || 0);
        return {s, p: p && Math.abs(+p.x - xv) <= passo * 0.6 ? p : null};
      })
      .filter((o) => o.p && o.p.y != null);
    // linha tracejada ou pontilhada: marcador vazado, para distinguir do ponto da linha cheia da mesma cor
    const vaz = (o) => o.s.tracejada || o.s.pontilhada;
    marcas
      .selectAll("circle")
      .data(aqui)
      .join("circle")
      .attr("r", (o) => (vaz(o) ? 4 : 3.5))
      .attr("cx", (o) => x(o.p.x))
      .attr("cy", (o) => y(topo(o.p)))
      .attr("fill", (o) => (vaz(o) ? "var(--superficie)" : o.s.cor))
      .attr("stroke", (o) => (vaz(o) ? o.s.cor : null))
      .attr("stroke-width", (o) => (vaz(o) ? 2 : null));
    tip.replaceChildren(el("div", {class: "th", text: cfg.tituloTip ? cfg.tituloTip(xv, aqui) : fMiraX(xv)}));
    let comVar = null;
    // no quadro, do maior para o menor valor, reordenado a cada ponto (pedido de 23/12/2026)
    [...aqui]
      .sort((a2, b2) => b2.p.y - a2.p.y)
      .forEach((o) => {
        // amostra do traço (cheio, tracejado ou pontilhado) antes do nome, como na legenda: com a mesma cor, só o traço separa as linhas (pedido de 17/12/2026)
        const sw = el("i", {
          class: "amostra" + (o.s.pontilhada ? " pontilhada" : o.s.tracejada ? " tracejada" : ""),
          "aria-hidden": "true",
        });
        sw.style.borderTopColor = o.s.cor;
        const a = el("span", {class: "tip-nome"}, sw, el("span", {text: o.s.nome}));
        a.style.color = o.s.cor;
        const v = el("span", {text: (cfg.fTip || cfg.fy)(o.p.y, o.p)}),
          p0 = variacao ? iniDe.get(o.s) : null;
        // entre parênteses: quanto a série andou desde o começo do período do gráfico
        if (p0 && +p0.x !== +o.p.x) {
          const dv = o.p.y - p0.y;
          v.appendChild(el("small", {class: "dv", text: ` (${dv >= 0 ? "+" : "−"}${fD(Math.abs(dv))})`}));
          comVar = comVar == null ? +p0.x : Math.min(comVar, +p0.x);
        }
        tip.appendChild(el("div", {class: "tr"}, a, v));
      });
    (cfg.extraTip ? cfg.extraTip(xv) : []).forEach(([a, b]) =>
      tip.appendChild(el("div", {class: "tr"}, el("span", {text: a}), el("span", {text: b}))),
    );
    // marco de evento perto da mira: o nome aparece no quadro (útil quando o rótulo não coube no alto)
    if (verMarcos) {
      const ev = marcosAqui.filter(([dt]) => Math.abs(x(dt) - x(new Date(xv))) <= 6).map(([, n]) => n);
      if (ev.length) tip.appendChild(el("div", {class: "ev", text: ev.join(" · ")}));
    }
    if (comVar != null)
      tip.appendChild(el("div", {class: "nota-tip", text: `Entre parênteses: variação desde ${fData(new Date(comVar))}`}));
    if (verMarcos) {
      const tol = Math.max(3 * 864e5, passoX * 0.6),
        evt = marcosAqui.find(([dt]) => Math.abs(+dt - xv) <= tol);
      if (evt) tip.appendChild(el("div", {class: "tr ev"}, el("span", {text: evt[1]}), el("span", {text: fData(evt[0])})));
    }
    tip.hidden = false;
    const w = tip.offsetWidth,
      ht = tip.offsetHeight;
    let left = px + 14,
      top = Math.max(0, py - 10);
    if (left + w > W) left = px - w - 14;
    if (left < 0) left = 0;
    if (ev.pointerType === "touch") {
      left = Math.max(0, Math.min(W - w, px - w / 2));
      top = py - ht - 36 >= 0 ? py - ht - 36 : py + 36;
    }
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  };
  svg
    .append("rect")
    .attr("x", m.l)
    .attr("y", m.t)
    .attr("width", W - m.l - m.r)
    .attr("height", H - m.t - m.b)
    .attr("fill", "transparent")
    .style("touch-action", "pan-y")
    .on("pointermove", mover)
    .on("pointerdown", (ev) => {
      if (ev.pointerType !== "mouse") mover(ev);
    })
    .on("pointerleave", (ev) => {
      if (ev.pointerType !== "touch") esconder();
    });
  // rótulos que saíram do desenho (números longos no eixo, último mês na borda): redesenha uma vez com a margem que falta (revisão de 17/12/2026)
  if (!cfg._ajuste) {
    const f = foraDoSvg(svg.node());
    if (f.esq > 1 || f.dir > 1) linhas(g, {...cfg, _ajuste: true, _ml: (cfg._ml || 0) + f.esq, _mr: (cfg._mr || 0) + f.dir});
  }
}
// quanto os textos de um SVG passam das bordas esquerda e direita (0 quando o gráfico ainda não está na tela)
function foraDoSvg(svg) {
  const sr = svg.getBoundingClientRect();
  let esq = 0,
    dir = 0;
  if (!sr.width) return {esq, dir};
  svg.querySelectorAll("text").forEach((t) => {
    if (t.getAttribute("display") === "none") return;
    const r = t.getBoundingClientRect();
    if (!r.width) return;
    esq = Math.max(esq, sr.left - r.left);
    dir = Math.max(dir, r.right - sr.right);
  });
  return {esq: esq > 1 ? Math.ceil(esq) + 4 : 0, dir: dir > 1 ? Math.ceil(dir) + 4 : 0};
}

// Botão liga/desliga do "Período ótimo": quando ligado, o início do período acompanha a data
// em que todas as séries marcadas passam a ter dados.
function botaoOtimo(est, aoMudar, dica) {
  const b = el("button", {class: "alternar", text: "Período ótimo", title: dica});
  const pintar = () => b.setAttribute("aria-pressed", est.otimo ? "true" : "false");
  b.onclick = () => {
    est.otimo = !est.otimo;
    if (!est.otimo && est.deAntes) est.de = est.deAntes;
    if (est.otimo) est.deAntes = est.de;
    pintar();
    aoMudar();
  };
  b.desligar = () => {
    est.otimo = false;
    pintar();
  };
  pintar();
  return b;
}

// Barra de período reutilizável: Período ótimo (liga/desliga), atalhos e datas De/até.
// inicioComum() devolve a data em que todas as séries marcadas já têm dados.
// Histórico curto (menos de 2 anos até a data da página, ou soOtimo): fica só o Período ótimo, ligado; desligado, mostra todo
// o histórico. Datas De/até e atalhos de 5 e 10 anos não fazem sentido aí (pedido de 18/12/2026, opções de Copom da B3).
const HIST_CURTO_DIAS = 730;
// linhas do período. Em retorno acumulado, "No ano" e "No mês" partem do último valor antes do período, como nas tabelas:
// sem isso, o retorno do primeiro pregão ficava de fora
function noPeriodo(rows, est, acum) {
  const i = rows.findIndex((r) => r.data >= est.de),
    v = i < 0 ? [] : rows.slice(i).filter((r) => r.data <= est.ate);
  return acum && !est.otimo && i > 0 && v.length && (est.preset === "No ano" || est.preset === "No mês") ? [rows[i - 1], ...v] : v;
}
function barraPeriodo(s, est, datas, d, aoMudar, inicioComum, dica, opc = {}) {
  const primeiro = datas[0] || d;
  const curto = !!opc.soOtimo || (pData(d) - pData(primeiro)) / 864e5 < HIST_CURTO_DIAS;
  if (curto) {
    if (est.otimo === undefined) est.otimo = true;
    est.preset = "Tudo";
  }
  const ref = opc.ref || d,
    menos = (anos) => {
      const t = pData(ref);
      t.setUTCFullYear(t.getUTCFullYear() - anos);
      return d3.utcFormat("%Y-%m-%d")(t);
    };
  const PRESETS = {
    "No mês": () => ref.slice(0, 8) + "01",
    "No ano": () => ref.slice(0, 5) + "01-01",
    "12 meses": () => menos(1),
    "24 meses": () => menos(2),
    "5 anos": () => menos(5),
    "10 anos": () => menos(10),
    Tudo: () => primeiro,
  };
  if (est.preset === undefined) est.preset = "12 meses";
  if (est.dataRef !== d) {
    est.ate = d;
    est.dataRef = d;
    if (!est.de || est.de > d) est.de = menos(1);
  }
  const inDe = el("input", {type: "date", min: primeiro, max: d}),
    inAte = el("input", {type: "date", min: primeiro, max: d});
  const bOt = botaoOtimo(est, aoMudar, dica),
    grupoP = el("span", {class: "grupo"});
  const ctrl = curto
    ? el("div", {class: "atalhos"}, el("span", {text: "Período:"}), bOt)
    : el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Período:"}),
        grupoP,
        el("label", {class: "controle"}, "De", inDe),
        el("label", {class: "controle"}, "até", inAte),
        bOt,
      );
  if (curto) bOt.title = (dica ? dica + ". " : "") + "Histórico curto: desligado, o gráfico mostra todo o histórico guardado.";
  const botoes = curto
    ? []
    : Object.keys(PRESETS).map((t) => {
        const b = el("button", {class: "opcao", text: t});
        b.onclick = () => {
          bOt.desligar();
          est.preset = t;
          aoMudar();
        };
        grupoP.appendChild(b);
        return [b, t];
      });
  inDe.onchange = () => {
    if (inDe.value) {
      bOt.desligar();
      est.preset = null;
      est.de = inDe.value;
      aoMudar();
    }
  };
  inAte.onchange = () => {
    if (inAte.value) {
      est.ate = inAte.value;
      aoMudar();
    }
  };
  s.appendChild(ctrl);
  return {
    ctrl,
    bOt,
    // rows: séries à vista. "No mês" com dado mensal (e "No ano" com dado anual) só mostraria um gráfico vazio, e o botão some
    aplicar(rows) {
      if (rows) {
        const vs = rows.filter((r) => r.length > 1),
          dist = d3.min(vs, (r) => (pData(r[r.length - 1].data) - pData(r[r.length - 2].data)) / 864e5) || 0;
        botoes.forEach(([b, t]) => {
          if (t === "No mês") b.hidden = dist > 25;
          if (t === "No ano") b.hidden = dist > 300;
          if (b.hidden && est.preset === t) est.preset = dist > 300 ? "5 anos" : "12 meses";
        });
      }
      if (curto) {
        est.ate = d;
        if (!est.otimo) est.preset = "Tudo";
      }
      if (est.otimo) {
        const ini = inicioComum();
        if (ini) est.de = ini;
      } else if (est.preset && PRESETS[est.preset]) est.de = PRESETS[est.preset]();
      if (est.de > est.ate) est.de = est.ate;
      if (est.de < primeiro) est.de = primeiro;
      botoes.forEach(([b, t]) => b.setAttribute("aria-pressed", !est.otimo && est.preset === t ? "true" : "false"));
      inDe.value = est.de;
      inAte.value = est.ate;
      inDe.disabled = !!est.otimo;
    },
  };
}

// Seleção de vértices: atalhos, uma lista suspensa com caixas de marcar e, ao lado, só os escolhidos com a cor de cada linha
// (pedido de 18/12/2026: antes todos os itens ficavam à vista como botões, o que deixava a tela bagunçada).
// desloc: primeira cor usada (a aba Gráficos reserva a 0 para o ativo principal); dentro: atalhos no alto da própria lista
function seletorVertices(
  s,
  itens,
  estado,
  atalhos,
  aoMudar,
  {desloc = 0, dentro = false, botao = "Escolher", vazio = "Nada marcado: escolha na lista ou use um atalho."} = {},
) {
  const at = el("div", {class: "atalhos"}, el("span", {text: "Atalhos:"}));
  const botoesAt = atalhos.map(([nome, fn]) => {
    const b = el("button", {class: "opcao", text: nome});
    b.onclick = () => {
      estado.sel = fn();
      desenhar();
      aoMudar();
    };
    at.appendChild(b);
    return [b, fn];
  });
  const resumo = el("span", {class: "ms-resumo"}),
    lista = el("div", {class: "ms-lista", role: "group", "aria-label": "Itens do gráfico"});
  const det = el(
    "details",
    {class: "multisel"},
    el("summary", {}, el("i", {"data-lucide": "list-checks"}), resumo, el("i", {"data-lucide": "chevron-down", class: "ms-seta"})),
    lista,
  );
  det.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && det.open) {
      det.open = false;
      det.querySelector("summary").focus();
    }
  });
  const caixas = itens.map((i) => {
    const cb = el("input", {type: "checkbox"});
    cb.onchange = () => {
      cb.checked ? estado.sel.add(i.id) : estado.sel.delete(i.id);
      desenhar();
      aoMudar();
    };
    lista.appendChild(
      el("label", {class: "ms-item", ...(dicaNucleo(i.rotulo) ? {title: dicaNucleo(i.rotulo)} : {})}, cb, el("span", {text: i.rotulo})),
    );
    return [i, cb];
  });
  const box = el("div", {class: "picks", "aria-live": "polite"});
  if (dentro) lista.prepend(at);
  else s.append(at);
  s.append(el("div", {class: "ms-linha"}, det, box));
  function desenhar() {
    botoesAt.forEach(([b, fn]) => {
      const alvo = fn();
      b.setAttribute("aria-pressed", alvo.size === estado.sel.size && [...alvo].every((x) => estado.sel.has(x)) ? "true" : "false");
    });
    const ordem = itens.filter((i) => estado.sel.has(i.id)).map((i) => i.id);
    resumo.textContent = `${botao} (${ordem.length} de ${itens.length})`;
    caixas.forEach(([i, cb]) => {
      cb.checked = estado.sel.has(i.id);
      cb.parentElement.classList.toggle("on", cb.checked);
    });
    box.replaceChildren(
      ...(ordem.length
        ? itens
            .filter((i) => estado.sel.has(i.id))
            .map((i) => {
              const st = estilo(ordem.indexOf(i.id) + desloc),
                b = el(
                  "button",
                  {
                    type: "button",
                    class: "pick on",
                    title: "Tirar do gráfico" + (dicaNucleo(i.rotulo) ? ". " + dicaNucleo(i.rotulo) : ""),
                    "aria-label": `Tirar ${i.rotulo} do gráfico`,
                  },
                  el("span", {text: i.rotulo}),
                  el("span", {class: "x", "aria-hidden": "true", text: "×"}),
                );
              if (st.tracejada) {
                b.style.border = `2px dashed ${st.cor}`;
                b.style.color = st.cor;
                b.style.background = "var(--superficie)";
              } else {
                b.style.background = st.cor;
                b.style.borderColor = st.cor;
                b.style.color = textoSobre(st.cor);
              }
              b.onclick = () => {
                estado.sel.delete(i.id);
                desenhar();
                aoMudar();
              };
              return b;
            })
        : [el("span", {class: "nota", style: "margin:0", text: vazio})]),
    );
  }
  desenhar();
}
// fecha as listas suspensas de seleção ao tocar fora delas
document.addEventListener(
  "pointerdown",
  (e) =>
    document.querySelectorAll("details.multisel[open]").forEach((x) => {
      if (!x.contains(e.target)) x.open = false;
    }),
  {passive: true},
);
