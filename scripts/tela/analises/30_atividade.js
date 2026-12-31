// ---------------- análises macro: Atividade

// Dados da página Atividade e a lista das seções criadas (out).
function atividadeComum(d) {
  const A = AM.atividade || {},
    out = [];
  return {d, A, out};
}

// Entram na aba Inflação, atividade e emprego.
function economia(d) {
  const comum = atividadeComum(d);
  const {out} = comum;
  nowcastPib(comum);
  hiatoDeCredito(comum);
  out.push(
    relacoesAntecedencia(
      "atividade",
      "da atividade e do crédito",
      '"Não se confirmou" não quer dizer que a Selic não afete a atividade: o Banco Central sobe o juro quando a economia está aquecida, e isso esconde o efeito numa comparação simples.',
    ),
  );
}

// Entra na aba Câmbio, fluxos e setor externo.
function cambio() {
  depois("Câmbio real efetivo", [relacoesForaOuAqui("dolar")]);
}

// Nowcast do PIB.
function nowcastPib({d, A, out}) {
  const W = A.nowcast || {};
  if (!W.tri) return;
  const a = W.atual;
  const s = nova(
    `Nowcast do PIB: ${fTri(a.tri)}`,
    `Estimativa do crescimento do PIB do trimestre sobre o mesmo trimestre do ano anterior, antes do IBGE. Fator comum de 6 indicadores mensais (IBC-Br, indústria, varejo, serviços, emprego formal e crédito real, variação em 12 meses) por componentes principais e filtro de Kalman, que lida com os meses que ainda não saíram (Giannone, Reichlin e Small, 2008). Ponte: regressão do PIB contra a média trimestral do fator, desde ${fTri(W.inicio)} (R² ${f2(W.r2)}, sem os trimestres da pandemia).`,
  );
  explica(
    s,
    "a linha é o que os indicadores do mês dizem sobre o PIB; os pontos são o PIB que o IBGE já divulgou. No trimestre corrente, quanto menos meses publicados, mais o número pode mudar; a leitura abaixo dá a faixa de erro típica.",
    "antecipa em semanas a surpresa do PIB, que move a curva de juros e as projeções do Focus. Atividade mais fraca que o esperado abre espaço para cortes de juros.",
  );
  leitura(
    s,
    `O nowcast para ${fTri(a.tri)} é ${pct(a.prev)} sobre o mesmo trimestre de ${+a.tri.slice(0, 4) - 1} (faixa de ${pct(a.prev - a.erro)} a ${pct(a.prev + a.erro)}), com ${a.meses} de 3 meses publicados. No trimestre anterior (${fTri(a.tri_ant)}), o PIB cresceu ${pct(a.pib_ant)}.`,
  );
  const rows = W.tri.map((t, i) => ({t, data: triData(t), pib: W.pib[i], prev: W.prev[i]}));
  blocoSeries(
    s,
    est("nowcast"),
    [
      [
        "n",
        "PIB × nowcast",
        () => [
          {nome: "PIB (IBGE)", cor: COR[0], pontos: true, rows: rows.map((r) => ({data: r.data, v: r.pib}))},
          {nome: "Nowcast (fator dos indicadores)", cor: COR[1], rows: rows.map((r) => ({data: r.data, v: r.prev}))},
        ],
      ],
    ],
    d,
    {preset: "10 anos", mensal: true, fy: f1, fTip: (v) => f2(v) + "%", zero: true, H: 280, aria: "Nowcast do PIB"},
  );
  tabela(
    s,
    ["Indicador", "Último mês", "Contra um ano antes, com ajuste sazonal", "Contra a média (desvios-padrão)"],
    W.indicadores.map((r) => [r.nome, mesAno(r.mes + "-01"), r.yoy == null ? "–" : fSin(r.yoy) + "%", r.z == null ? "–" : fSin2(r.z)]),
  );
  nota(
    s,
    "PIB sem ajuste sazonal (IBGE, tabela 6612), comparado ao mesmo trimestre do ano anterior. Faixa: 1,64 erro-padrão do ajuste (cerca de 90%).",
  );
  out.push(s);
}

// Hiato e impulso de crédito.
function hiatoDeCredito({d, A, out}) {
  const C = A.credito || {};
  if (!C.hiato) return;
  const u = C.ult;
  const s = nova(
    "Hiato de crédito e impulso de crédito",
    "Hiato de crédito (padrão do BIS e de Basileia III para o colchão contracíclico): crédito total ÷ PIB de 12 meses menos sua tendência de longo prazo, por filtro HP unilateral (lambda 400 mil, trimestral; só usa o passado de cada data). Impulso de crédito: quanto o crédito novo em 12 meses mudou em relação aos 12 meses anteriores, em % do PIB." +
      (C.bis ? " Linha do BIS: estimativa oficial publicada pelo Banco de Compensações Internacionais." : ""),
  );
  explica(
    s,
    "hiato acima de 2 p.p. é o sinal que Basileia usa para acender o alerta de crédito excessivo (risco de crise bancária à frente); muito negativo = crédito encolhendo em relação à economia. A teoria espera que o impulso venha antes da atividade: crédito novo acelerando puxa consumo e investimento. A seção seguinte testa se isso aparece nos dados daqui.",
    "crédito acelerando sustenta lucros de bancos e varejo e o spread de crédito privado; crédito travando antecede inadimplência maior e é sinal para encurtar o risco em debêntures.",
  );
  leitura(
    s,
    `Em ${mesAno(u.data)}, o crédito era ${pct(u.razao)} do PIB e o hiato estava em ${fSin(u.hiato)} p.p. (${u.hiato > 2 ? "acima do alerta de Basileia" : u.hiato > -2 ? "perto da tendência" : "crédito abaixo da tendência"}). O impulso de crédito em ${mesAno(u.data_imp)} foi de ${fSin2(u.impulso)} p.p. do PIB: o crédito novo está ${u.impulso > 0 ? "acelerando" : "desacelerando"}.${C.bis && C.bis.v && C.bis.v.length ? ` O BIS, que soma todo o crédito ao setor privado (inclusive dívida externa e títulos), calcula ${fSin(C.bis.v[C.bis.v.length - 1])} p.p. em ${mesAno(C.bis.d[C.bis.d.length - 1])}, com uma medida de crédito mais ampla que a do site.` : ""}`,
  );
  blocoSeries(
    s,
    est("credito"),
    [
      [
        "h",
        "Hiato de crédito (p.p. do PIB)",
        () => [
          {nome: "Hiato (cálculo do site)", cor: COR[0], rows: serie(C.hiato)},
          ...(C.bis ? [{nome: "Hiato (BIS)", cor: COR[1], tracejada: true, rows: serie(C.bis)}] : []),
        ],
      ],
      [
        "r",
        "Crédito ÷ PIB e tendência",
        () => [
          {nome: "Crédito ÷ PIB (%)", cor: COR[0], rows: serie(C.razao)},
          {nome: "Tendência (HP unilateral)", cor: COR[1], tracejada: true, rows: serie(C.tendencia)},
        ],
      ],
      ["i", "Impulso de crédito", () => [{nome: "Impulso de crédito (p.p. do PIB)", cor: COR[0], rows: serie(C.impulso)}]],
    ],
    d,
    {preset: "Tudo", mensal: true, fy: f1, fTip: (v) => f2(v), zero: true, H: 280, aria: "Hiato de crédito"},
  );
  out.push(s);
}
