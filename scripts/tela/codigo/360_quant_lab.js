// ============================================================ Quant Lab (etapa 11)
// Laboratório de estudos estatísticos e de risco que roda no navegador, sem código. As contas ficam em QL
// (scripts/tela/nucleo_estatistico/, testado contra NumPy, SciPy e statsmodels); a configuração (ferramentas, tutoriais,
// estudos prontos e episódios de estresse) vem de config/quantlab.json; as séries vêm de docs/quantlab.json,
// baixado só quando a aba é aberta. Resultados descrevem o passado: nunca são recomendação de investimento.
const QLC = (D && D.ql) || {};
let QLB = null,
  QLB_PEDIDO = null,
  QLR = null;
const QL_ID_PROPRIOS = new Set(["icf", "estresse_fiscal", "pressao_inflacao", "aversao_risco", "surpresa_atividade", "regime_br"]);
const QL_PADRAO = {
  correlacao: {x: "ust10", y: "di10a", freq: "W"},
  correlacao_movel: {x: "ust10", y: "di10a", freq: "W", janela: 52},
  matriz_correlacao: {series: ["ibov", "imab", "irfm", "ptax", "sp500", "ust10"], freq: "M"},
  correlacao_defasada: {x: "ptax", y: "ipca12", freq: "M", maxdef: 18, tr: {ptax: "var12", ipca12: "nivel"}},
  regressao: {y: "di10a", xs: ["ust10", "ptax"], freq: "W", nw: true},
  regressao_movel: {y: "ibov", xs: ["sp500"], freq: "W", janela: 104},
  distribuicao: {s1: "ibov", freq: "D"},
  volatilidade: {s1: "ibov", freq: "D", janela: 63},
  estacionariedade: {s1: "di10a", freq: "M"},
  pca: {series: ["di1a", "di2a", "di5a", "di10a"], freq: "D"},
  cointegracao: {y: "di10a", xs: ["ust10"], freq: "M"},
  backtest: {s1: "ibov", caixa: "cdi", freq: "M", regra: "mm", janela: 10, custo: 10},
  eventos: {s1: "di2a", evento: "copom_alta", antes: 3, depois: 5, estim: 120},
  montecarlo: {series: ["ibov", "imab", "cdi"], pesos: {ibov: 30, imab: 40, cdi: 30}, horizonte: 12, metodo: "bootstrap"},
  cenarios: {y: "di10a", xs: ["ust10", "ptax"], freq: "M", choques: {ust10: 50, ptax: 5}},
  estresse: {series: ["ibov", "imab", "irfm", "cdi", "indice8020", "ptax"], pesos: {ibov: 20, imab: 30, irfm: 15, cdi: 25, indice8020: 10}},
  var: {s1: "ibov", freq: "D", nivel: 95},
  drawdown: {s1: "ibov", freq: "D"},
  fronteira: {series: ["ibov", "imab", "irfm", "cdi", "indice8020"], freq: "M", min: 0, max: 40},
  fatores: {y: "ibov", xs: ["sp500", "ptax", "di10a"], freq: "M"},
  regimes: {series: ["ibov", "imab", "irfm", "cdi"], regime: "ciclo_selic"},
};
// que controles cada ferramenta usa
const QL_ENTRADAS = {
  correlacao: ["x", "y", "freq", "tr"],
  correlacao_movel: ["x", "y", "freq", "tr", "janela"],
  matriz_correlacao: ["series", "freq", "tr"],
  correlacao_defasada: ["x", "y", "freq", "tr", "maxdef"],
  regressao: ["y", "xs", "freq", "tr", "nw"],
  regressao_movel: ["y", "xs", "freq", "tr", "janela"],
  distribuicao: ["s1", "freq", "tr"],
  volatilidade: ["s1", "freq", "tr", "janela"],
  estacionariedade: ["s1", "freq", "tr"],
  pca: ["series", "freq", "tr"],
  cointegracao: ["y", "xs", "freq"],
  backtest: ["s1", "caixa", "freq", "regra", "janela", "custo"],
  eventos: ["s1", "tr", "evento", "antes", "depois", "estim"],
  montecarlo: ["series", "pesos", "horizonte", "metodo"],
  cenarios: ["y", "xs", "freq", "tr", "choques"],
  estresse: ["series", "pesos"],
  var: ["s1", "freq", "tr", "nivel"],
  drawdown: ["s1", "freq"],
  fronteira: ["series", "freq", "limites"],
  fatores: ["y", "xs", "freq", "tr"],
  regimes: ["series", "regime"],
};
const QL_EST = {f: "correlacao", de: "", ate: "", estudo: null, ...JSON.parse(JSON.stringify(QL_PADRAO.correlacao))};
const qlN = (v, d = 2) => (v == null || !isFinite(v) ? "–" : L.format(`,.${d}f`)(v));
const qlP = (p) => (p == null ? "–" : typeof p === "string" ? p : p < 0.001 ? "< 0,001" : L.format(".3f")(p));
const qlS = (id) => (QLB && QLB.series[id]) || null;
const qlNome = (id) => (qlS(id) || {}).nome || id;
const qlFerr = (id) => (QLC.ferramentas || []).find((f) => f.id === id) || {nome: id, tutorial: {}};
const qlPA = (fr) => (fr === "M" ? 12 : fr === "W" ? 52 : 252);
const qlData = (k) => pData(k.length === 7 ? k + "-01" : k);
const QL_SEM_PROVENTO = new Set(["sp500", "acwi", "eem", "tlt"]); // o Ibovespa já reinveste os proventos; dólar, ouro e petróleo não pagam
const qlFmtK = (k) => (k.length === 7 ? fMesAnoT(qlData(k)) : fd(k));
function qlAuto(id) {
  const s = qlS(id);
  if (!s) return "nivel";
  if (s.natureza === "preco" || s.natureza === "indice") return "log";
  if (s.natureza === "taxa") return /a\.a\./.test(s.unidade) ? "dif_bps" : "dif";
  if (s.natureza === "nivel") return "dif";
  return "nivel";
}
function qlUnid(id, tipo) {
  const s = qlS(id) || {};
  return (
    {log: "%", var: "%", var12: "%", dif_bps: "p.b.", z: "desvios-padrão"}[tipo] ||
    ((tipo === "dif" || tipo === "dif12") && /^%/.test(s.unidade || "") ? "p.p." : s.unidade || "")
  );
}
const QL_TR_NOME = () => Object.fromEntries((QLC.transformacoes || []).map((t) => [t.id, t.nome]));
function qlAvisoCtx(chave, vars) {
  let t = (QLC.avisos_contexto || {})[chave] || chave;
  Object.entries(vars || {}).forEach(([k, v]) => {
    t = t.split("{" + k + "}").join(v);
  });
  return t;
}
// Série pronta para a conta: frequência efetiva, transformação, período e alinhamento entre as séries pedidas.
// Mensais obrigam a frequência mensal (nunca se inventa dado diário). Nada é preenchido: datas sem valor ficam vazias.
function qlDados(ids, {freq = "M", tr = {}, forcar = null, de = QL_EST.de, ate = QL_EST.ate} = {}) {
  const avisos = [];
  const temMensal = ids.some((id) => (qlS(id) || {}).freq === "M");
  const fr = temMensal ? "M" : freq;
  if (temMensal && freq !== "M")
    avisos.push("Há série mensal entre as escolhidas, então tudo foi passado para frequência mensal (último valor de cada mês).");
  const pa = qlPA(fr),
    tipos = {};
  const lista = ids.map((id) => {
    const s = qlS(id),
      eixo = QLB.eixos[s.freq],
      ds = [],
      vs = [];
    s.v.forEach((v, i) => {
      if (v != null) {
        ds.push(eixo[i]);
        vs.push(v);
      }
    });
    let tipo = forcar || (tr[id] && tr[id] !== "auto" ? tr[id] : qlAuto(id));
    if ((tipo === "var12" || tipo === "dif12") && fr !== "M") tipo = qlAuto(id);
    if (s.natureza === "categoria") tipo = "nivel";
    tipos[id] = tipo;
    if (s.natureza === "categoria") return {datas: ds.map((d) => d.slice(0, 7)), valores: vs};
    const r = QL.reamostrar(ds, vs, fr);
    let v2 = tipo === "nivel" || tipo === "z" ? r.valores : QL.transformar(r.valores, tipo, pa, fr === "M" ? r.datas : null);
    const dentro = r.datas.map((k) => (!de || k >= de.slice(0, k.length)) && (!ate || k <= ate.slice(0, k.length)));
    let datas = r.datas.filter((_, i) => dentro[i]);
    v2 = v2.filter((_, i) => dentro[i]);
    if (tipo === "z") v2 = QL.zscores(v2);
    return {datas, valores: v2};
  });
  const al = QL.alinhar(lista);
  ids.forEach((id, j) => {
    const s = qlS(id),
      c = al.cols[j],
      nok = c.filter((v) => v != null).length;
    if (!s.oficial) avisos.push(qlAvisoCtx("fonte_nao_oficial", {serie: s.nome}));
    if (/^Expectativa/.test(s.nota || "")) avisos.push(qlAvisoCtx("expectativa", {serie: s.nome}));
    if (QL_ID_PROPRIOS.has(id)) avisos.push(qlAvisoCtx("indicador_proprio", {serie: s.nome}));
    if (tipos[id] === "var12" || tipos[id] === "dif12") avisos.push(qlAvisoCtx("sobreposicao", {}));
    const falta = c.length ? (1 - nok / c.length) * 100 : 0;
    if (ids.length > 1 && falta > 20) avisos.push(qlAvisoCtx("muitos_ausentes", {serie: s.nome, p: qlN(falta, 0)}));
  });
  return {datas: al.datas, cols: al.cols, fr, pa, tipos, avisos: [...new Set(avisos)]};
}
function qlCarregar() {
  if (QLB) return Promise.resolve(QLB);
  if (!QLB_PEDIDO)
    QLB_PEDIDO = fetch("quantlab.json")
      .then((r) => {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then((j) => {
        if (!j || !j.series || !j.eixos) throw new Error("base vazia");
        QLB = j;
        return j;
      })
      .catch((e) => {
        QLB_PEDIDO = null;
        throw e;
      });
  return QLB_PEDIDO;
}
// ---------------- as ferramentas: id em config/ → função. Cada uma recebe (escolhas, saída) e preenche {graficos, tabelas, leitura, avisos}
const QL_FERR = {
  correlacao: qlCorrelacao,
  correlacao_movel: qlCorrelacaoMovel,
  matriz_correlacao: qlMatrizCorrelacao,
  correlacao_defasada: qlCorrelacaoDefasada,
  regressao: qlRegressao,
  regressao_movel: qlRegressaoMovel,
  distribuicao: qlDistribuicao,
  volatilidade: qlVolatilidade,
  estacionariedade: qlEstacionariedade,
  pca: qlPca,
  cointegracao: qlCointegracao,
  backtest: qlBacktest,
  eventos: qlEventos,
  montecarlo: qlMontecarlo,
  cenarios: qlCenarios,
  estresse: qlEstresse,
  var: qlVar,
  drawdown: qlDrawdown,
  fronteira: qlFronteira,
  fatores: qlFatores,
  regimes: qlRegimes,
};

function visaoQuantLab() {
  const s = secao(
    "Quant Lab – estudos estatísticos e de risco",
    "Escolha uma ferramenta ou um estudo pronto, as séries, o período e a frequência. As contas rodam no seu navegador.",
  );
  if (!QLC.ferramentas || !QLC.ferramentas.length) {
    s.appendChild(el("p", {class: "nota", text: "O laboratório não foi montado nesta geração do site."}));
    return;
  }
  s.appendChild(el("div", {class: "q-aviso nota", role: "note"}, el("b", {text: "Aviso: "}), QLC.aviso_geral || ""));
  const selF = el(
    "select",
    {"aria-label": "Ferramenta"},
    d3
      .groups(QLC.ferramentas, (f) => f.grupo)
      .map(([g, fs]) =>
        el(
          "optgroup",
          {label: g},
          fs.map((f) => el("option", {value: f.id, text: f.nome})),
        ),
      ),
  );
  const desc = el("p", {class: "nota"}),
    tut = el("div"),
    ctl = el("div", {class: "ql-ctl"}),
    res = el("div", {class: "ql-res", "aria-live": "polite"});
  const bExp = el("button", {type: "button", class: "opcao", text: "Baixar resultados (CSV)"}),
    bCfg = el("button", {type: "button", class: "opcao", text: "Baixar configuração (JSON)"}),
    bDados = el("button", {type: "button", class: "opcao", text: "Baixar dados usados (CSV)"}),
    bLink = el("button", {type: "button", class: "opcao", text: "Copiar link do estudo"});
  const exp = el("div", {class: "atalhos"}, el("span", {text: "Exportar:"}), bExp, bCfg, bDados, bLink),
    notaExp = el("p", {class: "nota"});
  s.append(el("div", {class: "atalhos"}, el("label", {class: "controle"}, "Ferramenta", selF)), desc, tut, ctl, res, exp, notaExp);
  let ultimoD = null;
  const rodar = () => {
    if (!QLB) return;
    const f = qlFerr(QL_EST.f),
      out = {graficos: [], tabelas: [], avisos: [], leitura: ""};
    res.replaceChildren();
    try {
      ultimoD = QL_FERR[QL_EST.f](QL_EST, out);
    } catch (err) {
      console.error(err);
      out.leitura = "Não foi possível calcular com essas escolhas. Tente outro período ou outras séries.";
      ultimoD = null;
    }
    const nObs = ultimoD && ultimoD.cols ? Math.min(...ultimoD.cols.map((c) => c.filter((v) => v != null).length)) : null;
    if (nObs != null && nObs < 30 && !["estresse", "eventos"].includes(QL_EST.f))
      out.avisos.unshift(qlAvisoCtx("amostra_pequena", {n: 30}));
    if (out.leitura) res.appendChild(el("div", {class: "leitura"}, el("b", {text: "Leitura: "}), out.leitura));
    if (out.avisos.length)
      res.appendChild(
        el(
          "ul",
          {class: "ql-avisos"},
          [...new Set(out.avisos)].map((a) => el("li", {text: a})),
        ),
      );
    if (out.matriz) qlMatriz(res, out.matriz);
    out.graficos.forEach((gr) => qlDesenharGrafico(res, gr));
    out.tabelas
      .filter((t) => !(out.matriz && t.titulo === "Matriz de correlação"))
      .forEach((t) => {
        res.appendChild(el("h3", {class: "ql-tab", text: t.titulo}));
        tabela(res, t.cab, t.linhas);
      });
    QLR = {ferramenta: f.nome, tabelas: out.tabelas, leitura: out.leitura};
    const ids = [
      ...new Set([QL_EST.y, QL_EST.x, QL_EST.s1, QL_EST.caixa, ...(QL_EST.xs || []), ...(QL_EST.series || [])].filter((id) => qlS(id))),
    ];
    const livre = ids.every((id) => qlS(id).exportacao);
    bDados.disabled = !livre || !ultimoD;
    notaExp.textContent = livre
      ? "Resultados e configuração podem ser baixados sempre. Os dados usados também, porque todas as fontes escolhidas permitem."
      : "Resultados e configuração podem ser baixados. Os dados usados não, porque estas séries são só para consulta no site (veja o catálogo): " +
        ids
          .filter((id) => !qlS(id).exportacao)
          .map(qlNome)
          .join("; ") +
        ".";
    icones();
  };
  const atualizar = () => {
    selF.value = QL_EST.f;
    const f = qlFerr(QL_EST.f);
    desc.textContent = f.descricao || "";
    qlTutorial(tut, f);
    qlControles(ctl, rodar);
    rodar();
  };
  selF.onchange = () => {
    qlEscolherFerramenta(selF.value);
    atualizar();
  };
  bExp.onclick = () => {
    if (!QLR) return;
    const L2 = [
      ["Quant Lab – " + QLR.ferramenta],
      ["Gerado em", D.gerado],
      ["Leitura", QLR.leitura || ""],
      ["Aviso", QLC.aviso_geral || ""],
      [],
    ];
    QLR.tabelas.forEach((t) => {
      L2.push([t.titulo], t.cab, ...t.linhas.map((r) => r.map((v) => (v instanceof Node ? v.textContent : v))), []);
    });
    baixar(`quantlab-${QL_EST.f}.csv`, new Blob(["﻿" + qlCSV(L2)], {type: "text/csv;charset=utf-8"}));
    aviso("Resultados baixados.");
  };
  bCfg.onclick = () => {
    baixar(
      `quantlab-${QL_EST.f}.json`,
      new Blob([JSON.stringify({quantlab: QLC.versao || "1", base_gerada: QLB && QLB.gerado, ...QL_EST}, null, 2)], {
        type: "application/json",
      }),
    );
    aviso("Configuração baixada.");
  };
  bDados.onclick = () => {
    if (!ultimoD || bDados.disabled) return;
    const ids = QL_EST.series || [QL_EST.y, QL_EST.x, QL_EST.s1, ...(QL_EST.xs || [])].filter(Boolean);
    const nomes = (ultimoD.ids || ids).slice(0, ultimoD.cols.length);
    const L2 = [
      ["data", ...nomes.map((id) => `${id} (${qlUnid(id, ultimoD.tipos[id])})`)],
      ...ultimoD.datas.map((k, t) => [k, ...ultimoD.cols.map((c) => numCSV(c[t]))]),
    ];
    baixar(`quantlab-dados-${QL_EST.f}.csv`, new Blob(["﻿" + qlCSV(L2)], {type: "text/csv;charset=utf-8"}));
    aviso("Dados baixados.");
  };
  bLink.onclick = () => {
    const u = new URL(location.href);
    u.searchParams.set("ql", JSON.stringify(QL_EST));
    u.hash = "quantlab";
    (navigator.clipboard ? navigator.clipboard.writeText(u.toString()) : Promise.reject())
      .then(() => aviso("Link copiado."))
      .catch(() => {
        history.replaceState(null, "", u.toString());
        aviso("Link na barra de endereço.");
      });
  };
  // ---- estudos prontos
  const se = secao(
    "Estudos prontos do Quant Lab",
    "Perguntas comuns de investimento já configuradas. Ao abrir, as escolhas ficam editáveis no laboratório acima.",
  );
  const lista = el("div", {class: "ql-estudos"});
  se.appendChild(lista);
  (QLC.estudos || []).forEach((es) => {
    const b = el("button", {type: "button", class: "opcao", text: "Abrir"});
    b.onclick = () => {
      qlEscolherFerramenta(es.ferramenta, es);
      atualizar();
      s.scrollIntoView({behavior: "smooth", block: "start"});
    };
    lista.appendChild(
      el(
        "div",
        {class: "ql-estudo"},
        el("h3", {text: es.nome}),
        el("p", {text: es.pergunta}),
        el("p", {class: "nota", text: `Ferramenta: ${qlFerr(es.ferramenta).nome}. Cuidados: ${es.cuidados || ""}`}),
        b,
      ),
    );
  });
  // ---- temas
  const st = secao("Cuidados com estatística em investimentos", "Os erros mais comuns ao tirar conclusões de dados históricos.");
  (QLC.temas || []).forEach((t) =>
    st.appendChild(
      el(
        "details",
        {class: "explica"},
        el("summary", {}, el("i", {"data-lucide": "alert-triangle"}), t.titulo),
        el("p", {text: t.texto}),
        t.exemplo ? el("p", {}, el("b", {text: "Exemplo: "}), t.exemplo) : null,
      ),
    ),
  );
  // ---- séries e referências
  const ss = secao("Séries disponíveis no Quant Lab", "Fonte, natureza do dado e se a fonte permite baixar os dados.");
  const caixaS = el("div");
  ss.appendChild(caixaS);
  ss.appendChild(el("p", {class: "nota", text: QLC.nota_dados || ""}));
  recolherSecao(ss, "Ver as séries e as fontes");
  const sr = secao("Referências do Quant Lab", "Artigos em que se baseiam os métodos e os avisos.");
  sr.appendChild(
    recolhe(
      "Ver as referências",
      el(
        "ul",
        {class: "ql-ref"},
        (QLC.referencias || []).map((r) => el("li", {text: r})),
      ),
    ),
  );
  explica(
    sr,
    "Os testes de raiz unitária usam as tabelas de MacKinnon como implementadas no statsmodels; as contas do laboratório são conferidas automaticamente contra NumPy, SciPy e statsmodels a cada mudança no código.",
    "Mostrar de onde vem cada método permite conferir as fórmulas e entender as hipóteses por trás dos números.",
  );
  res.appendChild(el("p", {class: "nota", text: "Carregando as séries do laboratório…"}));
  qlCarregar()
    .then(() => {
      const prm = new URLSearchParams(location.search).get("ql");
      let ok2 = false;
      if (prm && QL_EST.estudo == null) {
        try {
          ok2 = qlSanear(JSON.parse(prm));
        } catch (err) {
          ok2 = false;
        }
      }
      if (!ok2 && QL_EST.f === "correlacao" && !QL_EST._ini) {
        const ini = (QLC.estudos || [])[0];
        if (ini) qlEscolherFerramenta(ini.ferramenta, ini);
      }
      QL_EST._ini = true;
      tabela(
        caixaS,
        ["Série", "Grupo", "Fonte", "Natureza", "Unidade", "Desde", "Frequência", "Oficial", "Exportação"],
        Object.entries(QLB.series).map(([id, x]) => [
          x.nome,
          x.grupo,
          x.fonte,
          {preco: "preço", indice: "índice", nivel: "nível", var: "variação"}[x.natureza] || x.natureza,
          x.unidade,
          x.inicio ? (x.inicio.length === 7 ? x.inicio.slice(5) + "/" + x.inicio.slice(0, 4) : fd(x.inicio)) : "–",
          x.freq === "D" ? "diária" : "mensal",
          x.oficial ? "sim" : "não",
          x.exportacao ? "liberada" : "só consulta",
        ]),
      );
      atualizar();
    })
    .catch((err) => {
      res.replaceChildren(
        el("p", {
          class: "vazio",
          text: "Não foi possível carregar as séries do laboratório (" + err.message + "). Tente recarregar a página.",
        }),
      );
    });
}
