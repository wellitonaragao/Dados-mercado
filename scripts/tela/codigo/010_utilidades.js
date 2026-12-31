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
