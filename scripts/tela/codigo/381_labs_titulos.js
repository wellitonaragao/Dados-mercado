// ---------------- laboratórios da Academia: títulos e juros

function labPrecoTaxa(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const b = acTitulo(e),
      xs = d3.range(Math.max(0.5, e.taxa - 8), e.taxa + 8.01, 0.25);
    const pts = xs.map((y) => ({x: y, y: acTitulo({...e, taxa: y}).preco}));
    const up = acTitulo({...e, taxa: e.taxa + 1}).preco,
      dn = acTitulo({...e, taxa: Math.max(0.01, e.taxa - 1)}).preco;
    acLeitura(
      res,
      `Com taxa de ${acPct(e.taxa)} ao ano, o título vale R$ ${acN(b.preco)}. Se a taxa subir 1 ponto, o preço cai ${acPct((up / b.preco - 1) * -100)}; se cair 1 ponto, sobe ${acPct((dn / b.preco - 1) * 100)}. A queda é menor que a alta: é a convexidade.${b.quebrado ? " O prazo não fecha um número inteiro de cupons, então o preço já inclui o juro corrido desde o último pagamento." : ""}`,
    );
    tabela(
      res,
      ["Medida", "Valor"],
      [
        ["Preço (R$)", acN(b.preco)],
        ["Preço em % do valor de face", acPct((b.preco / e.face) * 100)],
        ["Duration de Macaulay (anos)", acN(b.macaulay)],
        ["Duration modificada", acN(b.modificada)],
        ["Cupom por parcela (R$)", acN(b.cupomParcela)],
        ["Número de fluxos", String(b.parcelas)],
      ],
    );
    const g = acGrafArea(res, "Preço do título para cada taxa");
    acLinear(
      g,
      [
        {nome: "Preço (R$)", ...estilo(0), pts},
        {nome: "Taxa escolhida", ...estilo(1), soPontos: true, pts: [{x: e.taxa, y: b.preco}]},
      ],
      {rotX: "Taxa (% a.a.)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => L.format(",.0f")(v)},
    );
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Valor de face", e, "face", {min: 1, passo: 100, unid: "R$"}, rodar),
      acNum("Cupom", e, "cupom", {min: 0, max: 50, unid: "% a.a."}, rodar),
      acNum("Prazo", e, "prazo", {min: 0.25, max: 50, passo: 0.5, unid: "anos"}, rodar),
      acNum("Taxa de mercado", e, "taxa", {min: 0.01, max: 60, passo: 0.25, unid: "% a.a."}, rodar),
    ),
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Pagamento de cupom:"}),
      grupoOpcoes(
        [
          ["0", "Sem cupom (como LTN)"],
          ["1", "Anual"],
          ["2", "Semestral (como NTN-F)"],
        ],
        String(e.freq),
        (v) => {
          e.freq = +v;
          rodar();
        },
      ),
    ),
  );
  rodar();
}

function labDurationConvexidade(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const b = acTitulo(e),
      chq = d3.range(-e.choque, e.choque + 1, Math.max(5, e.choque / 30));
    const exato = [],
      dur = [],
      dc = [];
    chq.forEach((bp) => {
      const dy = bp / 10000,
        p = acTitulo({...e, taxa: e.taxa + bp / 100}).preco;
      exato.push({x: bp, y: (p / b.preco - 1) * 100});
      dur.push({x: bp, y: -b.modificada * dy * 100});
      dc.push({x: bp, y: (-b.modificada * dy + 0.5 * b.convexidade * dy * dy) * 100});
    });
    const dy = e.choque / 10000,
      real = (acTitulo({...e, taxa: e.taxa + e.choque / 100}).preco / b.preco - 1) * 100;
    acLeitura(
      res,
      `Duration modificada de ${acN(b.modificada)} e convexidade de ${acN(b.convexidade, 1)}. Para alta de ${e.choque} pontos-base: preço varia ${acPct(real)} de fato; a duration sozinha estima ${acPct(-b.modificada * dy * 100)}; com a convexidade, ${acPct((-b.modificada * dy + 0.5 * b.convexidade * dy * dy) * 100)}.`,
    );
    tabela(
      res,
      ["Medida", "Valor"],
      [
        ["Preço (R$)", acN(b.preco)],
        ["Duration de Macaulay (anos)", acN(b.macaulay)],
        ["Duration modificada", acN(b.modificada)],
        ["Convexidade (anos²)", acN(b.convexidade)],
        ["DV01: perda por 1 ponto-base (R$)", acN((b.preco * b.modificada) / 10000, 4)],
      ],
    );
    const g = acGrafArea(res, "Variação do preço para cada choque de taxa");
    acLinear(
      g,
      [
        {nome: "Variação exata", ...estilo(0), pts: exato},
        {nome: "Só duration", ...estilo(1), tracejada: true, pts: dur},
        {nome: "Duration + convexidade", ...estilo(2), pontilhada: true, pts: dc},
      ],
      {rotX: "Choque (pontos-base)", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.1f")(v) + "%", zero: true},
    );
    legenda(res, [
      ["Variação exata", estilo(0)],
      ["Só duration", {...estilo(1), tracejada: true}],
      ["Duration + convexidade", {...estilo(2), pontilhada: true}],
    ]);
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Cupom", e, "cupom", {min: 0, max: 50, unid: "% a.a."}, rodar),
      acNum("Prazo", e, "prazo", {min: 0.25, max: 50, passo: 0.5, unid: "anos"}, rodar),
      acNum("Taxa", e, "taxa", {min: 0.01, max: 60, passo: 0.25, unid: "% a.a."}, rodar),
      acNum("Maior choque", e, "choque", {min: 10, max: 1000, passo: 10, unid: "p.b."}, rodar),
    ),
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Cupom:"}),
      grupoOpcoes(
        [
          ["0", "Sem cupom"],
          ["1", "Anual"],
          ["2", "Semestral"],
        ],
        String(e.freq),
        (v) => {
          e.freq = +v;
          rodar();
        },
      ),
    ),
  );
  rodar();
}

function labJurosCompostos(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const im = Math.pow(1 + e.taxa / 100, 1 / 12) - 1,
      pim = Math.pow(1 + e.inflacao / 100, 1 / 12) - 1,
      n = Math.round(e.anos * 12);
    let v = e.inicial,
      aport = e.inicial,
      simples = e.inicial;
    const pn = [{x: 0, y: v}],
      pr = [{x: 0, y: v}],
      pa = [{x: 0, y: aport}],
      ps = [{x: 0, y: simples}];
    let jurosSimples = 0;
    for (let t = 1; t <= n; t++) {
      v = v * (1 + im) + e.aporte;
      aport += e.aporte;
      jurosSimples += (e.inicial * e.taxa) / 100 / 12 + ((e.aporte * (t - 1) * e.taxa) / 100 / 12) * 0;
      simples = aport + (((e.inicial * e.taxa) / 100) * t) / 12;
      if (t % 3 === 0 || t === n) {
        pn.push({x: t / 12, y: v});
        pr.push({x: t / 12, y: v / Math.pow(1 + pim, t)});
        pa.push({x: t / 12, y: aport});
        ps.push({x: t / 12, y: simples});
      }
    }
    const real = v / Math.pow(1 + pim, n),
      tr = ((1 + e.taxa / 100) / (1 + e.inflacao / 100) - 1) * 100;
    acLeitura(
      res,
      `Depois de ${acN(e.anos, 0)} anos, o saldo seria R$ ${acN(v, 0)}, dos quais R$ ${acN(aport, 0)} foram aportes e R$ ${acN(v - aport, 0)} vieram de juros. Em reais de hoje (descontando ${acPct(e.inflacao, 1)} de inflação ao ano), são R$ ${acN(real, 0)}: o juro real é ${acPct(tr)} ao ano. O dinheiro dobra em cerca de ${e.taxa > 0 ? acN(Math.log(2) / Math.log(1 + e.taxa / 100), 1) : "–"} anos na taxa nominal.`,
    );
    const g = acGrafArea(res, "Saldo acumulado");
    acLinear(
      g,
      [
        {nome: "Saldo nominal", ...estilo(0), pts: pn},
        {nome: "Saldo em reais de hoje", ...estilo(1), pts: pr},
        {nome: "Total aportado", ...estilo(2), tracejada: true, pts: pa},
        {nome: "Juros simples sobre o valor inicial", ...estilo(3), pontilhada: true, pts: ps},
      ],
      {rotX: "Anos", fx: (x) => L.format(",.0f")(x), fy: (x) => "R$ " + L.format(",.0f")(x)},
    );
    legenda(res, [
      ["Saldo nominal", estilo(0)],
      ["Saldo em reais de hoje", estilo(1)],
      ["Total aportado", {...estilo(2), tracejada: true}],
      ["Juros simples sobre o valor inicial (comparação)", {...estilo(3), pontilhada: true}],
    ]);
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Valor inicial", e, "inicial", {min: 0, passo: 100, unid: "R$"}, rodar),
      acNum("Aporte mensal", e, "aporte", {min: 0, passo: 50, unid: "R$"}, rodar),
      acNum("Taxa", e, "taxa", {min: -20, max: 100, passo: 0.25, unid: "% a.a."}, rodar),
      acNum("Prazo", e, "anos", {min: 1, max: 60, passo: 1, unid: "anos"}, rodar),
      acNum("Inflação", e, "inflacao", {min: -10, max: 100, passo: 0.25, unid: "% a.a."}, rodar),
    ),
  );
  rodar();
}

function labJurosReais(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const exato = ((1 + e.nominal / 100) / (1 + e.inflacao / 100) - 1) * 100,
      aprox = e.nominal - e.inflacao;
    acLeitura(
      res,
      `Juro nominal de ${acPct(e.nominal)} com inflação de ${acPct(e.inflacao)} dá juro real de ${acPct(exato)} pela fórmula exata de Fisher; a conta aproximada (subtrair) dá ${acPct(aprox)}, erro de ${acN(Math.abs(aprox - exato), 2)} ponto percentual. Quanto maiores as taxas, maior o erro da aproximação.`,
    );
    const g = acGrafArea(res, "Juro real da Selic: ex-ante (com o Focus) e ex-post (com o IPCA que ocorreu)");
    g.appendChild(el("p", {class: "nota", text: "Carregando os dados…"}));
    qlCarregar()
      .then(() => {
        const sel = acSerie("selic"),
          foc = acSerie("focus_ipca12"),
          ip = acSerie("ipca12");
        if (!sel || !foc || !ip) {
          vazio(g, "Séries indisponíveis.");
          return;
        }
        const mf = new Map(foc.datas.map((k, i) => [k, foc.valores[i]])),
          mi = new Map(ip.datas.map((k, i) => [k, ip.valores[i]]));
        const ante = [],
          post = [];
        sel.datas.forEach((k, i) => {
          const s = sel.valores[i];
          if (s == null || k < "2002-01") return;
          const f = mf.get(k);
          if (f != null) ante.push({x: qlData(k), y: ((1 + s / 100) / (1 + f / 100) - 1) * 100});
          const r = mi.get(acMesMais(k, 12));
          if (r != null) post.push({x: qlData(k), y: ((1 + s / 100) / (1 + r / 100) - 1) * 100});
        });
        g.replaceChildren();
        linhas(g, {
          series: [
            {nome: "Ex-ante: Selic e IPCA esperado (Focus)", ...estilo(0), pts: ante},
            {nome: "Ex-post: Selic e IPCA dos 12 meses seguintes", ...estilo(1), pts: post},
          ],
          fx: (d) => d3.utcFormat("%Y")(d),
          fy: (v) => L.format(",.1f")(v) + "%",
          zero: true,
          marcos: false,
          variacao: false,
          H: 280,
          tituloTip: (xv) => fMesAnoT(new Date(xv)),
        });
        legenda(res, [
          ["Ex-ante: Selic meta e IPCA esperado para 12 meses (Focus)", estilo(0)],
          ["Ex-post: Selic meta e IPCA que de fato ocorreu nos 12 meses seguintes", estilo(1)],
        ]);
        res.appendChild(
          el("p", {
            class: "nota",
            text: "Calculado pelo site com a Selic meta (BCB, SGS 432), o Focus (BCB) e o IPCA em 12 meses (BCB, SGS 13522). A Selic meta é uma taxa de um dia: o juro real de prazo mais longo está nas NTN-B.",
          }),
        );
      })
      .catch((err) => vazio(g, "Não foi possível carregar os dados (" + err.message + ")."));
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Juro nominal", e, "nominal", {min: -10, max: 200, passo: 0.25, unid: "% a.a."}, rodar),
      acNum("Inflação", e, "inflacao", {min: -10, max: 200, passo: 0.25, unid: "% a.a."}, rodar),
    ),
  );
  rodar();
}

function labInflacaoImplicita(ctl, res, e) {
  const rodar = () => {
    res.replaceChildren();
    const bei = ((1 + e.nominal / 100) / (1 + e.real / 100) - 1) * 100;
    acLeitura(
      res,
      `Um prefixado a ${acPct(e.nominal)} e um título indexado ao IPCA a IPCA + ${acPct(e.real)} no mesmo prazo empatam se a inflação média for ${acPct(bei)} ao ano. Inflação acima disso favorece o título indexado; abaixo, o prefixado. Esse número mistura expectativa de inflação com prêmios de risco.`,
    );
    const g = acGrafArea(res, "Inflação implícita de 5 anos no Brasil e de 10 anos nos EUA");
    g.appendChild(el("p", {class: "nota", text: "Carregando os dados…"}));
    qlCarregar()
      .then(() => {
        const di = acSerie("di5a"),
          nb = acSerie("ntnb5"),
          be = acSerie("be10");
        g.replaceChildren();
        const ss = [];
        if (di && nb) {
          const m = new Map(nb.datas.map((k, i) => [k, nb.valores[i]])),
            pts = [];
          di.datas.forEach((k, i) => {
            const r = m.get(k);
            if (r != null && di.valores[i] != null) pts.push({x: qlData(k), y: ((1 + di.valores[i] / 100) / (1 + r / 100) - 1) * 100});
          });
          ss.push({nome: "Brasil 5 anos: DI futuro contra NTN-B (calculado pelo site)", ...estilo(0), pts});
        }
        if (be)
          ss.push({
            nome: "EUA 10 anos: Treasury contra TIPS (FRED)",
            ...estilo(1),
            pts: be.datas.map((k, i) => ({x: qlData(k), y: be.valores[i]})).filter((p) => p.y != null && p.x >= qlData("2018-01")),
          });
        linhas(g, {
          series: ss,
          fx: (d) => d3.utcFormat("%Y")(d),
          fy: (v) => L.format(",.1f")(v) + "%",
          zero: true,
          marcos: false,
          variacao: false,
          H: 280,
          tituloTip: (xv) => fMesAnoT(new Date(xv)),
        });
        legenda(
          res,
          ss.map((x, i) => [x.nome, estilo(i)]),
        );
        res.appendChild(
          el("p", {
            class: "nota",
            text: "Brasil: DI futuro de 5 anos (B3, prazo constante interpolado pelo site) e NTN-B de 5 anos (ANBIMA, interpolada pelo site), desde 2022. O DI é taxa de 252 dias úteis e a NTN-B é taxa real; a diferença de convenções e de risco de crédito é pequena mas existe. EUA: série T10YIE do FRED.",
          }),
        );
      })
      .catch((err) => vazio(g, "Não foi possível carregar os dados (" + err.message + ")."));
  };
  ctl.append(
    el(
      "div",
      {class: "atalhos"},
      acNum("Taxa prefixada", e, "nominal", {min: -5, max: 100, passo: 0.05, unid: "% a.a."}, rodar),
      acNum("Taxa real (IPCA +)", e, "real", {min: -10, max: 50, passo: 0.05, unid: "% a.a."}, rodar),
    ),
  );
  rodar();
}
