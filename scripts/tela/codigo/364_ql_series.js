// ---------------- Quant Lab: comportamento de uma série e fatores

function qlDistribuicao(e, out) {
  const d = qlDados([e.s1], e);
  out.avisos.push(...d.avisos);
  const x = d.cols[0],
    v = QL.limpar(x);
  if (v.length < 10) {
    out.leitura = "Poucos dados.";
    return d;
  }
  const ult = v[v.length - 1],
    mu = QL.media(v),
    sd = QL.desvio(v),
    jb = QL.jarqueBera(v) || {};
  out.graficos.push({
    tipo: "hist",
    titulo: `Distribuição de ${qlNome(e.s1)} (${qlUnid(e.s1, d.tipos[e.s1])})`,
    x: v,
    marcas: [[ult, "último"]],
  });
  const q = [0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99];
  qlEstatTab(
    out,
    "Estatísticas",
    ["Medida", "Valor"],
    [
      ["Observações", fInt(v.length)],
      ["Média", qlN(mu, 3)],
      ["Desvio-padrão", qlN(sd, 3)],
      ["Assimetria", qlN(QL.assimetria(v), 2)],
      ["Curtose em excesso", qlN(QL.curtoseExcesso(v), 2)],
      ["Jarque-Bera (valor-p)", qlP(jb.p)],
      ...q.map((p) => [`Percentil ${p * 100}`, qlN(QL.quantil(v, p), 3)]),
      ["Último valor", `${qlN(ult, 3)} (percentil ${qlN(QL.percentilDe(v, ult), 0)}, z = ${qlN((ult - mu) / sd, 2)})`],
    ],
  );
  const k = QL.curtoseExcesso(v);
  out.leitura = `A curva contínua é a distribuição normal com a mesma média e desvio-padrão. Curtose em excesso de ${qlN(k, 1)}${k > 1 ? ": caudas mais pesadas que a normal, ou seja, movimentos extremos foram mais frequentes do que a normal prevê" : ""}. O último valor está no percentil ${qlN(QL.percentilDe(v, ult), 0)} da amostra.`;
  return d;
}

function qlVolatilidade(e, out) {
  const d = qlDados([e.s1], e);
  out.avisos.push(...d.avisos);
  const r = d.cols[0],
    j = Math.max(10, +e.janela || 63);
  const vm = QL.volMovel(r, j, d.pa),
    ew = QL.volEwma(r, 0.94, d.pa),
    tot = QL.volatilidade(r, d.pa);
  out.graficos.push({
    tipo: "tempo",
    titulo: "Volatilidade anualizada",
    datas: d.datas,
    series: [
      {nome: `Móvel de ${j} períodos`, v: vm},
      {nome: "EWMA (λ = 0,94)", v: ew},
    ],
  });
  const vv = QL.limpar(vm),
    ult = vv[vv.length - 1];
  qlEstatTab(
    out,
    "Volatilidade anualizada",
    ["Medida", "Valor"],
    [
      ["Período todo", qlN(tot, 2)],
      ["Janela móvel mais recente", qlN(ult, 2)],
      ["EWMA mais recente", qlN(QL.limpar(ew).slice(-1)[0], 2)],
      ["Percentil da volatilidade atual", qlN(QL.percentilDe(vv, ult), 0)],
      ["Unidade", `${qlUnid(e.s1, d.tipos[e.s1])} ao ano`],
    ],
  );
  out.leitura =
    ult != null
      ? `A volatilidade recente (${qlN(ult, 1)}) está no percentil ${qlN(QL.percentilDe(vv, ult), 0)} do histórico da janela móvel. Volatilidade passada ajuda a dimensionar risco, mas muda de regime sem aviso.`
      : "";
  return d;
}

function qlEstacionariedade(e, out) {
  const dn = qlDados([e.s1], {...e, forcar: "nivel"}),
    d = qlDados([e.s1], e);
  out.avisos.push(...d.avisos);
  const lin = [];
  [
    [dn, "Nível"],
    [d, `Transformação escolhida (${QL_TR_NOME()[d.tipos[e.s1]] || d.tipos[e.s1]})`],
  ].forEach(([dd, rot]) => {
    const v = dd.cols[0],
      a = QL.adf(v, {reg: "c"}),
      at = QL.adf(v, {reg: "ct"}),
      k = QL.kpss(v, {reg: "c"});
    lin.push([
      rot,
      a ? `${qlN(a.estatistica, 2)} (p = ${qlP(a.p)})` : "–",
      at ? `${qlN(at.estatistica, 2)} (p = ${qlP(at.p)})` : "–",
      k ? `${qlN(k.estatistica, 3)} (p ${typeof k.p === "string" ? k.p : "≈ " + qlP(k.p)})` : "–",
    ]);
    dd._a = a;
    dd._k = k;
  });
  qlEstatTab(
    out,
    "Testes de raiz unitária e de estacionariedade",
    ["Série", "ADF com constante", "ADF com tendência", "KPSS com constante"],
    lin,
  );
  out.graficos.push({tipo: "tempo", titulo: `${qlNome(e.s1)} em nível`, datas: dn.datas, series: [{nome: qlNome(e.s1), v: dn.cols[0]}]});
  const a = dn._a,
    k = dn._k,
    raiz = a && a.p > 0.05,
    naoEst = k && (typeof k.p === "string" ? k.p.startsWith("<") : k.p < 0.05);
  out.leitura = a
    ? `Em nível, o ADF ${raiz ? "não rejeita" : "rejeita"} a raiz unitária (p = ${qlP(a.p)}) e o KPSS ${naoEst ? "rejeita" : "não rejeita"} a estacionariedade. ${raiz && naoEst ? "Os dois apontam série não estacionária em nível: use variações em regressões e correlações." : !raiz && !naoEst ? "Os dois apontam série estacionária em nível." : "Os testes discordam, o que é comum em amostras curtas ou séries persistentes."}`
    : "Poucos dados para os testes.";
  return d;
}

function qlCointegracao(e, out) {
  const ids = [e.y, ...e.xs],
    d = qlDados(ids, {...e, forcar: "nivel"});
  out.avisos.push(...d.avisos);
  const r = QL.engleGranger(d.cols[0], d.cols.slice(1));
  if (!r) {
    out.leitura = "Poucos dados para o teste.";
    return d;
  }
  qlEstatTab(
    out,
    "Teste de Engle e Granger",
    ["Medida", "Valor"],
    [
      ["Estatística", qlN(r.estatistica, 3)],
      ["Valor-p (MacKinnon)", qlP(r.p)],
      ["Valores críticos 1%, 5% e 10%", (r.criticos || []).map((c) => qlN(c, 2)).join("; ")],
      ["Defasagens no ADF dos resíduos", String(r.defasagens)],
      ["Observações", fInt(r.n)],
      [
        "Relação de longo prazo",
        `${qlNome(e.y)} = ${qlN(r.coef[0], 3)} ${e.xs.map((id, i) => `${r.coef[i + 1] >= 0 ? "+" : "−"} ${qlN(Math.abs(r.coef[i + 1]), 3)} × ${qlNome(id)}`).join(" ")}`,
      ],
    ],
  );
  qlEstatTab(
    out,
    "Cada série em nível (ADF com constante)",
    ["Série", "Estatística", "Valor-p"],
    ids.map((id, j) => {
      const a = QL.adf(d.cols[j]);
      return [qlNome(id), qlN(a && a.estatistica, 2), qlP(a && a.p)];
    }),
  );
  const res = new Array(d.datas.length).fill(null);
  r.linhas.forEach((t, i) => {
    res[t] = r.residuos[i];
  });
  out.graficos.push({
    tipo: "tempo",
    titulo: "Desvio da relação de longo prazo (resíduo)",
    datas: d.datas,
    series: [{nome: "Resíduo", v: res}],
    zero: "sempre",
  });
  out.leitura =
    r.p < 0.05
      ? `Há evidência de cointegração (p = ${qlP(r.p)}): o resíduo tende a voltar para zero, e as séries andaram juntas no longo prazo no período escolhido.`
      : `Sem evidência de cointegração a 5% (p = ${qlP(r.p)}). Uma regressão em nível entre essas séries pode ser espúria.`;
  return d;
}

function qlPca(e, out) {
  const d = qlDados(e.series, e);
  out.avisos.push(...d.avisos);
  const r = QL.pca(d.cols);
  if (!r) {
    out.leitura = "Poucas datas com todas as séries.";
    return d;
  }
  const k = Math.min(3, e.series.length);
  let ac = 0;
  qlEstatTab(
    out,
    "Variância explicada",
    ["Componente", "Variância explicada", "Acumulada"],
    r.explicada.map((v, i) => [`CP${i + 1}`, qlN(v, 1) + "%", qlN((ac += v), 1) + "%"]),
  );
  qlEstatTab(
    out,
    "Cargas (peso de cada série no componente)",
    ["Série", ...d3.range(k).map((i) => `CP${i + 1}`)],
    e.series.map((id, j) => [qlNome(id), ...d3.range(k).map((i) => qlN(r.cargas[i][j], 3))]),
  );
  out.graficos.push({
    tipo: "cargas",
    titulo: "Cargas dos componentes por série",
    nomes: e.series.map(qlNome),
    cargas: r.cargas.slice(0, k),
  });
  out.leitura = `O primeiro componente explica ${qlN(r.explicada[0], 0)}% da variação conjunta${k > 1 ? ` e os dois primeiros, ${qlN(r.explicada[0] + r.explicada[1], 0)}%` : ""}. Em curvas de juros, cargas de mesmo sinal costumam ser lidas como nível e sinais opostos entre prazos curtos e longos, como inclinação; os nomes são interpretação. Observações usadas: ${fInt(r.n)}.`;
  return d;
}

function qlFatores(e, out) {
  const o2 = {tabelas: [], graficos: [], avisos: []};
  const d = qlRegressao(e, o2, {semGrafico: true});
  out.avisos.push(...o2.avisos);
  out.tabelas.push(...o2.tabelas);
  const r = o2._reg;
  if (!r) {
    out.leitura = o2.leitura;
    return d;
  }
  const y = r.linhas.map((t) => d.cols[0][t]),
    vy = QL.variancia(y);
  const contrib = e.xs.map(
    (id, i) =>
      ((r.coef[i + 1] *
        QL.covariancia(
          r.linhas.map((t) => d.cols[i + 1][t]),
          y,
        )) /
        vy) *
      100,
  );
  out.graficos.push({
    tipo: "barras",
    titulo: "Parte da variância explicada por fator (%)",
    itens: [
      ...e.xs.map((id, i) => ({rot: qlNome(id), v: contrib[i], cor: contrib[i] >= 0 ? COR[0] : COR[5], txt: qlN(contrib[i], 1) + "%"})),
      {rot: "Não explicado", v: (1 - r.r2) * 100, cor: "#AEBDCB", txt: qlN((1 - r.r2) * 100, 1) + "%"},
    ],
  });
  qlEstatTab(
    out,
    "Decomposição da variância",
    ["Fator", "Beta", "Contribuição"],
    [
      ...e.xs.map((id, i) => [qlNome(id), qlN(r.coef[i + 1], 3), qlN(contrib[i], 1) + "%"]),
      ["Não explicado pelos fatores", "", qlN((1 - r.r2) * 100, 1) + "%"],
    ],
  );
  out.leitura = `Os fatores escolhidos acompanham ${qlN(r.r2 * 100, 0)}% da variância de ${qlNome(e.y)}. A contribuição de cada fator é beta × covariância com a série ÷ variância da série; quando os fatores são correlacionados entre si, a divisão entre eles é imprecisa e pode até ter sinal negativo.`;
  return d;
}

function qlRegimes(e, out) {
  const reg = e.regime || "ciclo_selic";
  if (!qlS(reg)) {
    out.leitura = "A série de regimes não está disponível nesta geração do site.";
    return null;
  }
  const d = qlDados([...e.series, reg], {...e, freq: "M", forcar: null, tr: Object.fromEntries(e.series.map((id) => [id, "var"]))});
  out.avisos.push(...d.avisos);
  const rc = d.cols[d.cols.length - 1],
    cats = [...new Set(rc.filter((v) => v != null))].sort();
  const lin = [];
  e.series.forEach((id, j) =>
    cats.forEach((c) => {
      const a = [],
        b = [];
      d.cols[j].forEach((v, t) => {
        if (v == null || rc[t] == null) return;
        (rc[t] === c ? a : b).push(v);
      });
      if (a.length < 2) {
        lin.push([qlNome(id), c, fInt(a.length), "–", "–", "–", "–"]);
        return;
      }
      const ma = QL.media(a),
        mb = QL.media(b),
        va = QL.variancia(a),
        vb = QL.variancia(b),
        se = Math.sqrt(va / a.length + (b.length > 1 ? vb / b.length : 0));
      const gl = se
        ? (va / a.length + vb / b.length) ** 2 /
          ((va / a.length) ** 2 / (a.length - 1) + (b.length > 1 ? (vb / b.length) ** 2 / (b.length - 1) : 0))
        : null;
      const t = se ? (ma - mb) / se : null,
        p = t == null || !gl ? null : 2 * (1 - QL.tCdf(Math.abs(t), gl));
      lin.push([
        qlNome(id),
        c,
        fInt(a.length),
        qlN((Math.pow(1 + ma / 100, 12) - 1) * 100, 1) + "%",
        qlN(Math.sqrt(va * 12), 1) + "%",
        qlN((a.filter((x) => x > 0).length / a.length) * 100, 0) + "%",
        qlP(p),
      ]);
    }),
  );
  qlEstatTab(
    out,
    `Desempenho mensal por regime (${qlNome(reg)})`,
    [
      "Ativo",
      "Regime",
      "Meses",
      "Retorno médio anualizado",
      "Volatilidade anual",
      "Meses positivos",
      "Valor-p (diferente dos outros meses)",
    ],
    lin,
  );
  out.graficos.push({
    tipo: "colunasGrupo",
    titulo: "Retorno médio anualizado por regime (%)",
    cats,
    series: e.series.map((id, j) => ({
      nome: qlNome(id),
      v: cats.map((c) => {
        const a = d.cols[j].filter((v, t) => v != null && rc[t] === c);
        return a.length ? (Math.pow(1 + QL.media(a) / 100, 12) - 1) * 100 : null;
      }),
    })),
  });
  out.leitura = `Cada mês recebe o regime indicado por ${qlNome(reg)} naquele mês. O valor-p compara a média do regime com a dos outros meses (teste t de Welch); com poucos ciclos completos, diferenças grandes podem ser acaso.${e.series.some((id) => QL_SEM_PROVENTO.has(id)) ? " Bolsas e ETFs de fora entram pelo preço, sem dividendos." : ""}`;
  return d;
}
