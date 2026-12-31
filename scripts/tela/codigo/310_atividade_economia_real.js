// ---------------- página Atividade: economia real – inflação, atividade, trabalho e nowcasts (etapa 06; dados de scripts/contas/economia_painel.py)
const ER = D.er || {};
const erSer = (t, c, desde) => {
  if (!t || !t.colunas) return [];
  const i = t.colunas.indexOf(c);
  if (i < 0) return [];
  return t.linhas
    .filter((r) => r[i] != null && (!desde || r[0] >= desde))
    .map((r) => ({x: pData(String(r[0]).length === 7 ? r[0] + "-01" : r[0]), y: r[i], d: r[0]}));
};
const erPar = (pares, desde) =>
  (pares || []).filter((p) => p[1] != null && (!desde || p[0] >= desde)).map(([dd, v]) => ({x: pData(dd), y: v, d: dd}));
const erUlt = (pts) => (pts.length ? pts[pts.length - 1] : null);
const erPct = (v, k = 2) => (v == null ? "–" : L.format(`.${k}f`)(v) + "%");
const erN = (v, k = 1) => (v == null ? "–" : L.format(`,.${k}f`)(v));
// anosHist: anos de dado do gráfico. Só aparecem os prazos menores que o histórico; com um só, não há botão
function erPeriodo(s, est, chave, desenhar, padrao = "10", anosHist = 99) {
  const ops = [
    ["3", "3 anos"],
    ["5", "5 anos"],
    ["10", "10 anos"],
    ["99", "Tudo"],
  ].filter(([v]) => v === "99" || +v < anosHist - 0.1);
  if (!est[chave]) est[chave] = padrao;
  if (!ops.some(([v]) => v === est[chave])) est[chave] = "99";
  if (ops.length > 1)
    s.appendChild(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Período:"}),
        grupoOpcoes(ops, est[chave], (v) => {
          est[chave] = v;
          desenhar();
        }),
      ),
    );
}
const anosDe = (series) => {
  const xs = series.flatMap((o) => (o.pts.length ? [+o.pts[0].x, +o.pts[o.pts.length - 1].x] : []));
  return xs.length ? (Math.max(...xs) - Math.min(...xs)) / 315576e5 : 0;
};
function erGrafico(s, est, chave, series, opts = {}, padrao = "10") {
  // mais séries que cores na paleta: a que repete a cor sai tracejada
  series = series.map((o, i) =>
    !o.tracejada && !o.tipo && series.slice(0, i).some((p) => p.cor === o.cor && !p.tracejada && !p.tipo) ? {...o, tracejada: true} : o,
  );
  const g = el("div", {class: "grafico"});
  const des = () => {
    const a = +est[chave],
      ps = series.map((o) => ({...o, pts: pfCorte(o.pts, a)})),
      ini = d3.min(
        ps.flatMap((o) => o.pts),
        (p) => +p.x,
      );
    pmLinhas(g, ps, opts.banda ? {...opts, banda: opts.banda.filter((b) => +b.x >= ini)} : opts);
  };
  erPeriodo(s, est, chave, des, padrao, anosDe(series));
  if (series.length > 1)
    legenda(s, [...series.map((o) => [o.nome, o]), ...(opts.banda ? [[opts.rotBanda || "Faixa", {faixa: true}]] : [])]);
  s.appendChild(g);
  des();
}
const erNota = (s, k) => {
  const t = ((ER.cfg || {}).notas || {})[k];
  if (t) s.appendChild(el("p", {class: "nota", text: t}));
};
// Muitos países no mesmo gráfico: um em destaque (Brasil, se houver) e os outros em cinza, com o nome na ponta da linha
const PAIS_CURTO = {
  USA: "EUA",
  EA: "Euro",
  EA20: "Euro",
  XM: "Euro",
  GBR: "R. Unido",
  JPN: "Japão",
  CHN: "China",
  DEU: "Alem.",
  MEX: "México",
  CHL: "Chile",
  COL: "Colôm.",
  IND: "Índia",
  BRA: "Brasil",
};
function graficoPaises(box, est, chave, T, nomes, opts, padrao) {
  const cods = T.colunas.slice(1),
    k = chave + "D";
  if (!cods.includes(est[k])) est[k] = cods.includes("BRA") ? "BRA" : cods[0];
  const dentro = el("div"),
    curto = new Map(cods.map((p) => [nomes[p] || p, PAIS_CURTO[p] || nomes[p] || p]));
  const des = () => {
    dentro.replaceChildren();
    const g = el("div", {class: "grafico"});
    const series = [...cods.filter((p) => p !== est[k]), est[k]].map((p) => ({
      nome: nomes[p] || p,
      cor: p === est[k] ? COR[0] : "#8FA1B2",
      largura: p === est[k] ? 3 : 1.3,
      pts: erSer(T, p),
    }));
    const pinta = () => {
      const a = +est[chave];
      pmLinhas(
        g,
        series.map((o) => ({...o, pts: pfCorte(o.pts, a)})),
        {H: 340, nomeFim: (s) => curto.get(s.nome) || s.nome, ...opts},
      );
    };
    erPeriodo(dentro, est, chave, pinta, padrao, anosDe(series));
    dentro.appendChild(g);
    pinta();
    legenda(
      dentro,
      series
        .slice()
        .reverse()
        .map((o) => [o.nome, o]),
    );
  };
  selectEm(
    box,
    "País em destaque",
    cods.map((p) => [p, nomes[p] || p]),
    est[k],
    (v) => {
      est[k] = v;
      des();
    },
  );
  box.appendChild(dentro);
  des();
}

// O que mais de uma seção desta aba usa.
function erComum(d) {
  const est = ESTADO.er || (ESTADO.er = {});
  const IN = ER.inflacao || {},
    AT = ER.atividade || {},
    TR = ER.trabalho || {},
    NC = ER.nowcasts || {},
    CF = ER.cfg || {};
  if (!IN.doze) {
    const s0 = secao("Inflação, atividade e trabalho", "Os dados desta aba ainda não foram gerados.");
    vazio(areaGrafico(s0), "Sem dados da economia real nesta versão da página.");
    return null;
  }
  const meta = IN.meta || {centro: 3, piso: 1.5, teto: 4.5};
  const ip = erUlt(erSer(IN.doze, "ipca")),
    nu = erUlt(erSer(IN.doze, "nucleos")),
    de = erUlt(erPar(TR.desocupacao)),
    pq = erUlt(erPar(AT.pib_serie));
  const ncI = (NC.correntes || {}).ipca,
    ncP = (NC.correntes || {}).pib;
  cartoes([
    {
      rot: `IPCA em 12 meses – ${ip ? mesAno(ip.d) : ""}`,
      val: erPct(ip && ip.y),
      var: `meta de ${erPct(meta.centro, 1)}, intervalo de ${erPct(meta.piso, 1)} a ${erPct(meta.teto, 1)}`,
      serie: erSer(IN.doze, "ipca")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: "Média dos sete núcleos em 12 meses",
      val: erPct(nu && nu.y),
      var: "MS, MA, EX0, EX1, DP, EX2 e EX3 (BC)",
      serie: erSer(IN.doze, "nucleos")
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: `Desocupação – trimestre até ${de ? mesAno(de.d) : ""}`,
      val: erPct(de && de.y, 1),
      var: "PNAD Contínua, IBGE",
      serie: erPar(TR.desocupacao)
        .slice(-36)
        .map((p) => p.y),
    },
    {
      rot: `PIB no trimestre – ${pq ? mesAno(pq.d) : ""}`,
      val: pq ? (pq.y > 0 ? "+" : "") + erPct(pq.y, 1) : "–",
      var:
        ncP && ncP.previsoes.ponte_ibc != null
          ? `nowcast do trimestre seguinte (ponte IBC-Br): ${erPct(ncP.previsoes.ponte_ibc, 1)}`
          : "contra o trimestre anterior, com ajuste",
      serie: erPar(AT.pib_serie)
        .slice(-16)
        .map((p) => p.y),
    },
  ]);
  return {est, IN, AT, TR, NC, CF, meta, nu, de, ncI, ncP};
}

function visaoEconomia(d) {
  const comum = erComum(d);
  if (!comum) return;
  erDivulgacoes(comum);
  erInflacao12m(comum);
  erRitmo(comum);
  erNucleos(comum);
  erCategorias(comum);
  erContribuicoes(comum);
  erDifusao(comum);
  erSazonalidade(comum);
  erPib(comum);
  pibBrasil(d);
  erMensais(comum);
  termometrosRecessao(macroComum(d), "brasil");
  erEnergiaComercio(comum);
  erConfianca(comum);
  erConcessoes(comum);
  erCombustiveis(comum);
  erDesemprego(comum);
  erRendaEmprego(comum);
  erNowcasts(comum);
  erEntenda(comum);
  erFontes(comum);
}
