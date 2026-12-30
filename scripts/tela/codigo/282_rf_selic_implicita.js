// ---------------- aba Curva e renda fixa: Selic implícita

// Selic implícita na curva por reunião do Copom, e as revisões.
function rfSelicImplicita({S, est}) {
  // ---------------------------------------------------------- 4. Selic implícita
  if (!(S.reunioes && S.reunioes.length)) return;
  const s7 = secao(
    `Selic implícita na curva de DI por reunião do Copom – ${fd(S.data)}`,
    `Trajetória da Selic que reproduz as taxas de ajuste dos contratos de DI até ${S.reunioes[S.reunioes.length - 1].reuniao}, usando o calendário oficial do Copom e a regra de que a nova taxa vale a partir do dia útil seguinte à decisão. CDI de hoje: ${pct(S.cdi, 2)}; Selic: ${pct(S.selic, 2)}; diferença Selic − CDI usada: ${f2(S.spread)} ponto.`,
  );
  s7.appendChild(
    el(
      "div",
      {class: "leitura"},
      el("b", {text: "Não é previsão: "}),
      "a curva mistura a expectativa de juros com prêmio de risco e efeitos de liquidez. O resultado não é a probabilidade de cada decisão do Copom, e sim a trajetória que, sem prêmio, justificaria as taxas de hoje. Use o controle de prêmio para ver como a leitura muda.",
    ),
  );
  const box = el("div", {class: "sim-campos"});
  box.append(
    campoNum("Prêmio de risco a descontar (bps por ano de prazo)", "rf-premio", 0, 60, 1, est.premio, (v) => {
      est.premio = v;
      des7();
    }),
  );
  s7.appendChild(box);
  selectEm(
    s7,
    "Trajetória",
    [
      ["sim", "Suavizada (padrão)"],
      ["nao", "Sem suavização"],
    ],
    est.suav,
    (v) => {
      est.suav = v;
      des7();
    },
  );
  const leg7 = el("div"),
    g7 = el("div", {class: "grafico"}),
    tab7 = el("div"),
    lei7 = el("div");
  s7.append(lei7, leg7, g7, tab7);
  const des7 = () => {
    const k = est.suav === "sim" ? "selic" : "selic_sem_suav";
    const aj = (r) => r[k] - (est.premio / 100) * r.anos;
    const hoje = {x: pData(S.data), y: S.selic};
    const ser = [
      {
        nome: est.premio ? `Implícita menos prêmio de ${est.premio} bps/ano` : "Implícita na curva",
        cor: COR[0],
        largura: 2.5,
        pontos: true,
        pts: [hoje, ...S.reunioes.map((r) => ({x: pData(r.vigencia), y: aj(r)}))],
      },
      {
        nome: `Focus (mediana de ${fd(S.focus_data)})`,
        cor: COR[1],
        soPontos: true,
        pts: S.reunioes.filter((r) => r.focus != null).map((r) => ({x: pData(r.vigencia), y: r.focus})),
      },
      {nome: "Selic atual", cor: CINZA, tracejada: true, pts: [hoje, {x: pData(S.reunioes[S.reunioes.length - 1].vigencia), y: S.selic}]},
    ];
    if (est.premio)
      ser.splice(1, 0, {
        nome: "Implícita sem desconto",
        cor: COR[0],
        pontilhada: true,
        pts: [hoje, ...S.reunioes.map((r) => ({x: pData(r.vigencia), y: r[k]}))],
      });
    leg7.replaceChildren();
    legenda(
      leg7,
      ser.map((o) => [o.nome, o]),
    );
    linhas(g7, {
      fx: fMesAnoT,
      fy: f2,
      fTip: (v) => f2(v) + "%",
      aria: "Selic implícita por reunião",
      series: ser,
      marcos: false,
      variacao: false,
      tituloTip: (xv) => {
        const r = S.reunioes.find((o) => +pData(o.vigencia) === xv);
        return r ? `${r.reuniao} – decisão em ${fd(r.data)}` : fData(new Date(xv));
      },
    });
    const ult = S.reunioes[S.reunioes.length - 1];
    lei7.replaceChildren(
      el(
        "div",
        {class: "leitura"},
        el("b", {text: "Leitura da data: "}),
        `a curva embute Selic de ${pct(aj(ult), 2)} depois de ${ult.reuniao}${ult.focus != null ? `, contra ${pct(ult.focus, 2)} na mediana do Focus` : ""}. ${est.premio ? `Descontando ${est.premio} bps de prêmio por ano de prazo, a diferença para o Focus muda para ${ult.focus != null ? fBps((aj(ult) - ult.focus) * 100) + " bps" : "–"}.` : "Diferenças persistentes entre curva e Focus costumam refletir prêmio de risco, e não só opinião diferente sobre o Copom."}`,
      ),
    );
    tab7.replaceChildren();
    tabela(
      tab7,
      ["Reunião", "Decisão", "Vigência", "Selic implícita", "Mudança (bps)", "Sem suavização", "Focus", "Curva − Focus (bps)"],
      S.reunioes.map((r, i) => {
        const a = aj(r),
          ant = i ? aj(S.reunioes[i - 1]) : S.selic;
        return [
          r.reuniao,
          fd(r.data),
          fd(r.vigencia),
          f2(a),
          fmtBps((a - ant) * 100),
          f2(r.selic_sem_suav - (est.premio / 100) * r.anos),
          r.focus != null ? f2(r.focus) : "–",
          r.focus != null ? fmtBps((a - r.focus) * 100) : "–",
        ];
      }),
    );
  };
  des7();
  s7.appendChild(
    el("p", {
      class: "nota",
      text: `Método: a curva de CDI é constante entre as vigências das reuniões; os níveis saem de mínimos quadrados sobre o fator de juros dos ${S.contratos.length} contratos que vencem até dois meses depois da última reunião, com peso maior para os mais negociados (raiz dos contratos em aberto). A versão suavizada penaliza mudanças bruscas entre reuniões vizinhas (λ = ${S.suavizacao}); erro máximo de ${nPt(S.erro_max_bps)} bps contra as taxas de ajuste (${nPt(S.erro_max_bps_sem_suav)} bps sem suavização). Calendário: ${S.calendario_fonte}.`,
    }),
  );
  explica(
    s7,
    "cada ponto é a Selic que valeria depois da reunião. Mudança positiva indica que a curva precifica alta; negativa, corte. Mudanças de poucos bps estão dentro do ruído do método e não devem ser lidas como uma decisão parcial.",
    "comparar a curva com o Focus e com o seu próprio cenário mostra o que já está nos preços. Se o seu cenário de Selic for diferente do que a curva embute, ele vira uma ideia de posição em juros, com os riscos de qualquer posição.",
  );

  // a tabela "Fim de ano: Selic implícita na curva e no Focus" saiu em 15/12/2026 (pedido); a comparação curva × Focus segue no gráfico da Selic

  const rv = S.revisoes || {};
  if (rv.linhas && rv.linhas.length) {
    const s9 = secao(
      `Revisões da Selic implícita: ${rv.alvo}`,
      `Selic implícita após a reunião ${rv.alvo} (decisão em ${fd(rv.alvo_data)}) calculada a cada semana com o mesmo método e calendário, ao lado da mediana do Focus para a mesma reunião, quando disponível.`,
    );
    const ser9 = [
      {nome: "Implícita na curva", cor: COR[0], pts: rv.linhas.map((r) => ({x: pData(r.data), y: r.alvo}))},
      {
        nome: "Focus para a mesma reunião",
        cor: COR[1],
        pts: rv.linhas.filter((r) => r.focus_alvo != null).map((r) => ({x: pData(r.data), y: r.focus_alvo})),
      },
    ];
    legenda(
      s9,
      ser9.map((o) => [o.nome, o]),
    );
    linhas(areaGrafico(s9), {
      fx: fMesAnoT,
      fy: f2,
      fTip: (v) => f2(v) + "%",
      aria: "Revisões da Selic implícita",
      series: ser9,
      tituloTip: (xv) => fData(new Date(xv)),
      extraTip: (xv) => {
        const r = rv.linhas.find((o) => +pData(o.data) === xv);
        return r ? [[`Próxima reunião (${r.prox_reuniao})`, fmtBps(r.prox_var_bps) + " bps"]] : [];
      },
    });
    explica(
      s9,
      "a linha mostra como a expectativa embutida na curva para a mesma reunião mudou ao longo das semanas. Saltos coincidem com dados de inflação, comunicação do Copom ou notícias fiscais.",
      "o histórico de revisões mostra a velocidade com que o mercado muda de ideia e ajuda a separar ruído de mudança de cenário.",
    );
  }
}
