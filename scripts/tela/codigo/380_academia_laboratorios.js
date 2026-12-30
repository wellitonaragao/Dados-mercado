// ---------------------------------------------------------------- laboratórios: utilidades
const AC_LAB_EST = {};
function acNum(rot, est, chave, {min = null, max = null, passo = 0.1, unid = ""} = {}, aoMudar) {
  const props = {type: "number", value: est[chave], step: passo, inputmode: "decimal", class: "ql-num"};
  if (min != null) props.min = min;
  if (max != null) props.max = max;
  const inp = el("input", props);
  inp.oninput = () => {
    const v = parseFloat(String(inp.value).replace(",", "."));
    if (isFinite(v) && (min == null || v >= min) && (max == null || v <= max)) {
      est[chave] = v;
      aoMudar();
    }
  };
  return el("label", {class: "controle"}, rot + (unid ? ` (${unid})` : ""), inp);
}
function acLinear(g, series, {rotX, fx, fy, H = 300, zero = false, aria = ""} = {}) {
  series = series.filter((s) => s.pts && s.pts.length);
  linhas(g, {
    series,
    tipoX: "linear",
    fx: fx || ((v) => L.format(",.2~f")(v)),
    fy: fy || ((v) => L.format(",.2~f")(v)),
    aria,
    zero,
    variacao: false,
    marcos: false,
    H,
    rotX,
    tituloTip: (xv) => `${rotX || "x"}: ${(fx || ((v) => L.format(",.2~f")(v)))(xv)}`,
  });
}
function acTitulo({face = 1000, cupom = 10, prazo = 5, taxa = 12, freq = 2}) {
  // Convenção brasileira simplificada: taxa efetiva anual, desconto (1 + y)^(−τ), cupom efetivo anual pago em freq parcelas.
  // Datas de cupom contadas do vencimento para trás: 2,5 anos com cupom anual paga em 0,5, 1,5 e 2,5 (o preço inclui o juro já corrido).
  const y = taxa / 100,
    n = freq > 0 ? Math.max(1, Math.ceil(prazo * freq - 1e-9)) : 1,
    cp = freq > 0 ? face * (Math.pow(1 + cupom / 100, 1 / freq) - 1) : 0;
  let p = 0,
    mac = 0,
    conv = 0;
  for (let t = 1; t <= n; t++) {
    const tau = freq > 0 ? prazo - (n - t) / freq : prazo,
      cf = cp + (t === n ? face : 0),
      df = Math.pow(1 + y, -tau);
    p += cf * df;
    mac += tau * cf * df;
    conv += cf * tau * (tau + 1) * Math.pow(1 + y, -tau - 2);
  }
  return {
    preco: p,
    macaulay: mac / p,
    modificada: mac / p / (1 + y),
    convexidade: conv / p,
    cupomParcela: cp,
    parcelas: n,
    quebrado: cp > 0 && Math.abs(prazo * freq - n) > 1e-9,
  };
}
function acUltimo(id) {
  if (!QLB) return null;
  const x = acSerie(id);
  if (!x) return null;
  for (let i = x.valores.length - 1; i >= 0; i--) if (x.valores[i] != null) return {v: x.valores[i], k: x.datas[i]};
  return null;
}
function acDesenharLab(s, id, embutido) {
  const c = acLabCfg(id),
    f = AC_LABS[id];
  if (!c || !f) {
    s.appendChild(el("p", {class: "nota", text: "Laboratório indisponível."}));
    return;
  }
  if (!embutido) {
    acTexto(s, c.descricao);
  }
  const ctl = el("div", {class: "ql-ctl ac-ctl"}),
    res = el("div", {class: "ql-res ac-res", "aria-live": "polite"});
  s.append(
    el(
      "p",
      {class: "q-aviso nota", role: "note"},
      el("b", {text: {dados: "Dados reais: ", misto: "Simulação com dados: "}[c.natureza] || "Simulação: "}),
      {
        dados: "usa séries públicas da base do site; os resultados descrevem o passado.",
        misto: "os números que você escolhe são hipóteses; os gráficos e os valores iniciais vêm de séries públicas do site.",
      }[c.natureza] || "os números são hipóteses escolhidas por você, não dados nem previsões.",
    ),
    ctl,
    res,
  );
  try {
    f(ctl, res, AC_LAB_EST[id] || (AC_LAB_EST[id] = JSON.parse(JSON.stringify(c.padrao || {}))));
  } catch (err) {
    console.error(err);
    res.replaceChildren(el("p", {class: "vazio", text: "Não foi possível montar o laboratório."}));
  }
  if (!embutido) {
    if (c.como_usar) explica(s, c.como_usar, c.o_que_observar || "");
    s.appendChild(el("p", {class: "nota ac-texto"}, el("b", {text: "Hipóteses: "}), c.hipoteses || ""));
    s.appendChild(
      el(
        "ul",
        {class: "ac-lista"},
        (c.limitacoes || []).map((x) => el("li", {class: "ac-texto", text: x})),
      ),
    );
    if ((c.aulas || []).length)
      s.appendChild(
        el(
          "div",
          {class: "ac-links"},
          el("span", {text: "Aulas: "}),
          c.aulas.filter(acAula).map((x) => acLink(acAula(x).titulo, "academia", {aula: x}, "opcao ac-ir")),
        ),
      );
    if ((c.referencias || []).length)
      s.appendChild(
        el(
          "ul",
          {class: "ac-ref"},
          c.referencias.map((r) => el("li", {text: r})),
        ),
      );
  } else
    s.appendChild(el("p", {class: "nota"}, "Explicação completa, hipóteses e limitações: ", acLink(c.nome, "laboratorios", {lab: id})));
}
function acLeitura(res, txt) {
  res.appendChild(el("div", {class: "leitura"}, el("b", {text: "Leitura: "}), txt));
}
function acGrafArea(res, titulo) {
  if (titulo) res.appendChild(el("h3", {text: titulo}));
  const g = el("div", {class: "grafico"});
  res.appendChild(g);
  return g;
}

// ---------------------------------------------------------------- os laboratórios
const AC_LABS = {
  preco_taxa(ctl, res, e) {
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
  },
  duration_convexidade(ctl, res, e) {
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
  },
  juros_compostos(ctl, res, e) {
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
  },
  juros_reais(ctl, res, e) {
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
  },
  inflacao_acumulada(ctl, res, e) {
    const rodar = () => {
      res.replaceChildren();
      const x = acSerie("ipca_mes");
      if (!x) {
        vazio(res, "IPCA mensal indisponível.");
        return;
      }
      const de = e.de || x.datas[Math.max(0, x.datas.length - 60)],
        ate = e.ate || x.datas[x.datas.length - 1];
      let idx = 100;
      const pts = [],
        meses = [];
      x.datas.forEach((k, i) => {
        if (k < de || k > ate || x.valores[i] == null) return;
        idx *= 1 + x.valores[i] / 100;
        pts.push({x: qlData(k), y: idx});
        meses.push(x.valores[i]);
      });
      if (!meses.length) {
        vazio(res, "Escolha um início anterior ao fim.");
        return;
      }
      const acum = (idx / 100 - 1) * 100,
        anual = (Math.pow(idx / 100, 12 / meses.length) - 1) * 100;
      acLeitura(
        res,
        `De ${fMesAnoT(qlData(de))} a ${fMesAnoT(qlData(ate))} (${meses.length} meses), o IPCA acumulou ${acPct(acum)}, o equivalente a ${acPct(anual)} ao ano. O que custava R$ 100 no começo passou a custar R$ ${acN(idx)}; R$ 100 guardados sem render perderam ${acPct((1 - 100 / idx) * 100)} do poder de compra. Somar as taxas mensais daria ${acPct(d3.sum(meses))}, menos que o acumulado: inflação se compõe.`,
      );
      const mm = (Math.pow(1 + e.mensal / 100, 12) - 1) * 100;
      tabela(
        res,
        ["Conta rápida", "Resultado"],
        [
          [`Taxa mensal constante de ${acPct(e.mensal)} em 12 meses`, acPct(mm)],
          ["Mesma taxa somada 12 vezes (errado)", acPct(e.mensal * 12)],
        ],
      );
      const g = acGrafArea(res, "Quanto custa hoje o que custava R$ 100 no início");
      linhas(g, {
        series: [{nome: "Preço de R$ 100 corrigido pelo IPCA", ...estilo(0), pts}],
        fx: (d) => d3.utcFormat("%Y")(d),
        fy: (v) => "R$ " + L.format(",.0f")(v),
        marcos: false,
        variacao: false,
        H: 260,
        tituloTip: (xv) => fMesAnoT(new Date(xv)),
      });
      res.appendChild(el("p", {class: "nota", text: "Fonte: IPCA mensal (IBGE, via Banco Central, SGS 433)."}));
    };
    const montar = () => {
      const x = acSerie("ipca_mes");
      if (!x) {
        vazio(res, "IPCA mensal indisponível.");
        return;
      }
      const ops = [...x.datas].reverse().map((k) => [k, fMesAnoT(qlData(k))]);
      if (!e.de) e.de = x.datas[Math.max(0, x.datas.length - 60)];
      if (!e.ate) e.ate = x.datas[x.datas.length - 1];
      const mk = (rot, ch) => {
        const sel = el("select", {"aria-label": rot});
        ops.forEach(([v, t]) => sel.add(new Option(t, v)));
        sel.value = e[ch];
        sel.onchange = () => {
          e[ch] = sel.value;
          rodar();
        };
        return el("label", {class: "controle"}, rot, sel);
      };
      ctl.replaceChildren(
        el(
          "div",
          {class: "atalhos"},
          mk("De", "de"),
          mk("Até", "ate"),
          acNum("Taxa mensal da conta rápida", e, "mensal", {min: -5, max: 50, passo: 0.05, unid: "%"}, rodar),
        ),
      );
      rodar();
    };
    res.appendChild(el("p", {class: "nota", text: "Carregando o IPCA…"}));
    qlCarregar()
      .then(montar)
      .catch((err) => vazio(res, "Não foi possível carregar os dados (" + err.message + ")."));
  },
  inflacao_implicita(ctl, res, e) {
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
  },
  taylor(ctl, res, e) {
    const rodar = () => {
      res.replaceChildren();
      const gap = e.inflacao - e.meta,
        i = e.neutro + e.inflacao + e.a * gap + e.b * e.hiato,
        sel = acUltimo("selic");
      const real = ((1 + i / 100) / (1 + e.inflacao / 100) - 1) * 100;
      acLeitura(
        res,
        `Com juro neutro real de ${acPct(e.neutro)}, inflação esperada de ${acPct(e.inflacao)}, meta de ${acPct(e.meta)} e hiato de ${acPct(e.hiato)}, a regra sugere juro nominal de ${acPct(i)} (real de ${acPct(real)}).` +
          (sel
            ? ` A Selic meta em ${fMesAnoT(qlData(sel.k))} era ${acPct(sel.v)}: ${Math.abs(sel.v - i) < 0.25 ? "praticamente igual à regra" : sel.v > i ? "acima da regra, ou seja, mais apertada" : "abaixo da regra, ou seja, mais frouxa"} nessas hipóteses.`
            : ""),
      );
      tabela(
        res,
        ["Componente", "Pontos percentuais"],
        [
          ["Juro neutro real (r*)", acN(e.neutro)],
          ["Inflação esperada", acN(e.inflacao)],
          [`Resposta ao desvio da meta (${acN(e.a, 2)} × ${acN(gap)})`, acN(e.a * gap)],
          [`Resposta ao hiato (${acN(e.b, 2)} × ${acN(e.hiato)})`, acN(e.b * e.hiato)],
          ["Juro nominal sugerido", acN(i)],
        ],
      );
      const g = acGrafArea(res, "Juro sugerido para cada inflação esperada (demais hipóteses fixas)");
      const pts = d3
        .range(Math.max(-2, e.meta - 4), e.meta + 8.01, 0.25)
        .map((p) => ({x: p, y: e.neutro + p + e.a * (p - e.meta) + e.b * e.hiato}));
      const ss = [
        {nome: "Regra de Taylor", ...estilo(0), pts},
        {nome: "Hipótese escolhida", ...estilo(1), soPontos: true, pts: [{x: e.inflacao, y: i}]},
      ];
      acLinear(g, ss, {rotX: "Inflação esperada (%)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => L.format(",.1f")(v) + "%"});
    };
    const montar = () => {
      const f = acUltimo("focus_ipca12");
      if (f && e.inflacao == null) e.inflacao = Math.round(f.v * 100) / 100;
      if (e.inflacao == null) e.inflacao = 4;
      ctl.replaceChildren(
        el(
          "div",
          {class: "atalhos"},
          acNum("Juro neutro real", e, "neutro", {min: -5, max: 20, passo: 0.25, unid: "% a.a."}, rodar),
          acNum("Inflação esperada", e, "inflacao", {min: -5, max: 50, passo: 0.1, unid: "%"}, rodar),
          acNum("Meta de inflação", e, "meta", {min: 0, max: 20, passo: 0.25, unid: "%"}, rodar),
          acNum("Hiato do produto", e, "hiato", {min: -15, max: 15, passo: 0.25, unid: "% do PIB"}, rodar),
        ),
        el(
          "div",
          {class: "atalhos"},
          acNum("Peso da inflação (α)", e, "a", {min: 0, max: 3, passo: 0.1}, rodar),
          acNum("Peso do hiato (β)", e, "b", {min: 0, max: 3, passo: 0.1}, rodar),
        ),
        el("p", {
          class: "nota",
          text: f
            ? `A inflação esperada começa no Focus para os próximos 12 meses (${fMesAnoT(qlData(f.k))}). Juro neutro e hiato não são observados: são hipóteses suas.`
            : "Juro neutro e hiato não são observados: são hipóteses suas.",
        }),
      );
      rodar();
    };
    res.appendChild(el("p", {class: "nota", text: "Carregando a Selic e o Focus…"}));
    qlCarregar()
      .then(montar)
      .catch(() => montar());
  },
  divida(ctl, res, e) {
    const rodar = () => {
      res.replaceChildren();
      const r = e.juro / 100,
        g = e.cresc / 100,
        n = Math.round(e.anos),
        est = (e.d0 * (r - g)) / (1 + g);
      const traj = (s) => {
        let d = e.d0;
        const p = [{x: 0, y: d}];
        for (let t = 1; t <= n; t++) {
          d = (d * (1 + r)) / (1 + g) - s;
          p.push({x: t, y: d});
        }
        return p;
      };
      const p = traj(e.primario),
        fim = p[p.length - 1].y;
      acLeitura(
        res,
        `Com juro real de ${acPct(e.juro)}, crescimento real de ${acPct(e.cresc)} e primário de ${acPct(e.primario)} do PIB, a dívida vai de ${acPct(e.d0, 1)} para ${acPct(fim, 1)} do PIB em ${n} anos. O primário que mantém a dívida estável é ${acPct(est)} do PIB: ${e.primario >= est ? "o primário escolhido basta para estabilizar ou reduzir a dívida" : `faltam ${acN(est - e.primario)} pontos do PIB por ano para estabilizar`}.`,
      );
      const G = acGrafArea(res, "Trajetória da dívida (% do PIB)");
      acLinear(
        G,
        [
          {nome: "Primário escolhido", ...estilo(0), pts: p},
          {nome: "Primário que estabiliza", ...estilo(1), tracejada: true, pts: traj(est)},
          {nome: "1 ponto a menos de primário", ...estilo(5), pontilhada: true, pts: traj(e.primario - 1)},
        ],
        {rotX: "Anos", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.0f")(v) + "%"},
      );
      legenda(res, [
        ["Primário escolhido", estilo(0)],
        ["Primário que estabiliza a dívida", {...estilo(1), tracejada: true}],
        ["1 ponto do PIB a menos de primário por ano", {...estilo(5), pontilhada: true}],
      ]);
    };
    const montar = () => {
      const d = acUltimo("dbgg"),
        pr = acUltimo("primario_br");
      if (e.d0 == null) e.d0 = d ? Math.round(d.v * 10) / 10 : 75;
      if (e.primario == null) e.primario = pr ? Math.round(pr.v * 10) / 10 : 0;
      ctl.replaceChildren(
        el(
          "div",
          {class: "atalhos"},
          acNum("Dívida inicial", e, "d0", {min: 0, max: 300, passo: 1, unid: "% do PIB"}, rodar),
          acNum("Juro real", e, "juro", {min: -10, max: 30, passo: 0.25, unid: "% a.a."}, rodar),
          acNum("Crescimento real do PIB", e, "cresc", {min: -10, max: 15, passo: 0.25, unid: "% a.a."}, rodar),
          acNum("Resultado primário", e, "primario", {min: -15, max: 15, passo: 0.1, unid: "% do PIB"}, rodar),
          acNum("Horizonte", e, "anos", {min: 1, max: 40, passo: 1, unid: "anos"}, rodar),
        ),
        el("p", {
          class: "nota",
          text:
            (d ? `A dívida inicial começa na dívida bruta do governo geral (BCB, ${fMesAnoT(qlData(d.k))}). ` : "") +
            (pr ? `O primário começa no resultado do setor público em 12 meses (BCB, ${fMesAnoT(qlData(pr.k))}). ` : "") +
            "Juro real e crescimento são hipóteses suas; o juro real implícito da dívida não é a Selic.",
        }),
      );
      rodar();
    };
    res.appendChild(el("p", {class: "nota", text: "Carregando a dívida e o primário…"}));
    qlCarregar()
      .then(montar)
      .catch(() => montar());
  },
  diversificacao(ctl, res, e) {
    const rodar = () => {
      res.replaceChildren();
      const s1 = e.vol1 / 100,
        s2 = e.vol2 / 100,
        r = e.rho;
      const pts = d3
        .range(0, 1.0001, 0.05)
        .map((w) => ({
          x: Math.sqrt(w * w * s1 * s1 + (1 - w) * (1 - w) * s2 * s2 + 2 * w * (1 - w) * r * s1 * s2) * 100,
          y: w * e.ret1 + (1 - w) * e.ret2,
          w,
        }));
      const den = s1 * s1 + s2 * s2 - 2 * r * s1 * s2,
        wm = den > 1e-12 ? Math.min(1, Math.max(0, (s2 * s2 - r * s1 * s2) / den)) : 0; // peso exato de A no menor risco
      const minv = {
        x: Math.sqrt(Math.max(0, wm * wm * s1 * s1 + (1 - wm) ** 2 * s2 * s2 + 2 * wm * (1 - wm) * r * s1 * s2)) * 100,
        y: wm * e.ret1 + (1 - wm) * e.ret2,
        w: wm,
      };
      acLeitura(
        res,
        `Com correlação de ${acN(r, 2)}, a carteira de menor risco tem ${acN(minv.w * 100, 0)}% no ativo A e volatilidade de ${acPct(minv.x)}` +
          (minv.x < Math.min(e.vol1, e.vol2) - 0.01
            ? `, abaixo da de cada ativo sozinho (${acPct(e.vol1)} e ${acPct(e.vol2)}): é o ganho da diversificação.`
            : `, igual à do ativo menos arriscado: com esta correlação, misturar os dois não reduz o risco${Math.min(e.vol1, e.vol2) > 0 ? ` (só reduziria com correlação abaixo de ${acN(Math.min(e.vol1, e.vol2) / Math.max(e.vol1, e.vol2), 2)})` : ""}.`),
      );
      const g = acGrafArea(res, "Risco e retorno de cada mistura dos dois ativos");
      acLinear(
        g,
        [
          {nome: "Carteiras (de 0% a 100% em A)", ...estilo(0), pontos: true, pts},
          {nome: "Menor risco", ...estilo(1), soPontos: true, pts: [minv]},
        ],
        {rotX: "Volatilidade (% a.a.)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => L.format(",.1f")(v) + "%"},
      );
      const ns = [1, 2, 5, 10, 20, 50, 100],
        sg = e.vol1 / 100;
      tabela(
        res,
        ["Número de ativos iguais", "Volatilidade da carteira (pesos iguais)"],
        ns.map((n) => {
          const v2 = 1 / n + (1 - 1 / n) * e.rho;
          return [String(n), v2 >= -1e-12 ? acPct(Math.sqrt(Math.max(0, v2)) * sg * 100) : "impossível"];
        }),
      );
      res.appendChild(
        el("p", {
          class: "nota",
          text:
            `Na tabela, todos os ativos têm a volatilidade de A e correlação ${acN(e.rho, 2)} entre si. Com muitos ativos, o risco não cai abaixo de ${acPct(Math.sqrt(Math.max(0, e.rho)) * e.vol1)}: é o risco comum que a diversificação não elimina.` +
            (e.rho < 0
              ? ` Três ou mais ativos não podem ter todos correlação muito negativa entre si (com n ativos, o mínimo é −1 ÷ (n − 1)): aí a tabela diz "impossível".`
              : ""),
        }),
      );
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("Retorno esperado de A", e, "ret1", {min: -50, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
        acNum("Volatilidade de A", e, "vol1", {min: 0, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
        acNum("Retorno esperado de B", e, "ret2", {min: -50, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
        acNum("Volatilidade de B", e, "vol2", {min: 0, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
        acNum("Correlação", e, "rho", {min: -1, max: 1, passo: 0.05}, rodar),
      ),
    );
    rodar();
  },
  fronteira(ctl, res, e) {
    const opcoes = (ACC.laboratorios.find((l) => l.id === "fronteira") || {}).series || [];
    const rodar = () => {
      res.replaceChildren();
      const ids = e.series.filter((id) => qlS(id));
      if (ids.length < 2) {
        vazio(res, "Escolha pelo menos dois ativos.");
        return;
      }
      const d = qlDados(ids, {freq: "M", forcar: "var", de: e.de + "-01", ate: ""});
      const linhasOk = d.datas.map((_, t) => t).filter((t) => ids.every((_, j) => d.cols[j][t] != null));
      if (linhasOk.length < 36) {
        vazio(res, "Menos de 36 meses com todos os ativos: escolha um início mais recente ou outros ativos.");
        return;
      }
      const R = ids.map((_, j) => linhasOk.map((t) => d.cols[j][t] / 100));
      const mu = R.map((c) => QL.media(c) * 12),
        S = R.map((a) => R.map((b) => QL.covariancia(a, b) * 12));
      const rf = ids.includes("cdi") ? mu[ids.indexOf("cdi")] : 0;
      const k = ids.length,
        fr = QL.fronteira(mu, S, {lo: new Array(k).fill(0), hi: new Array(k).fill(e.max / 100), rf, pontos: 25});
      const de = d.datas[linhasOk[0]],
        ate = d.datas[linhasOk[linhasOk.length - 1]];
      acLeitura(
        res,
        `Com retornos mensais de ${fMesAnoT(qlData(de))} a ${fMesAnoT(qlData(ate))} (${linhasOk.length} meses) e no máximo ${e.max}% em cada ativo, a carteira de menor risco teria volatilidade de ${acPct(fr.minimaVariancia.risco * 100)} e retorno médio de ${acPct(fr.minimaVariancia.ret * 100)} ao ano. Isso descreve o passado: médias de retorno mudam muito de uma janela para outra.`,
      );
      const g = acGrafArea(res, "Fronteira eficiente com os dados do período");
      acLinear(
        g,
        [
          {nome: "Fronteira", ...estilo(0), pts: fr.pontos.map((p) => ({x: p.risco * 100, y: p.ret * 100}))},
          ...ids.map((id, j) => ({
            nome: qlNome(id),
            ...estilo(j + 1),
            soPontos: true,
            pts: [{x: Math.sqrt(S[j][j]) * 100, y: mu[j] * 100}],
          })),
        ],
        {rotX: "Volatilidade (% a.a.)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => L.format(",.1f")(v) + "%"},
      );
      legenda(res, [["Fronteira", estilo(0)], ...ids.map((id, j) => [qlNome(id), estilo(j + 1)])]);
      const lin = (p) => ids.map((_, j) => acN(p.w[j] * 100, 0) + "%");
      tabela(
        res,
        ["Carteira", ...ids.map(qlNome), "Retorno", "Volatilidade"],
        [
          ["Menor risco", ...lin(fr.minimaVariancia), acPct(fr.minimaVariancia.ret * 100), acPct(fr.minimaVariancia.risco * 100)],
          ...(fr.maxSharpe
            ? [
                [
                  "Maior índice de Sharpe" + (ids.includes("cdi") ? " (sobre o CDI)" : ""),
                  ...lin(fr.maxSharpe),
                  acPct(fr.maxSharpe.ret * 100),
                  acPct(fr.maxSharpe.risco * 100),
                ],
              ]
            : []),
        ],
      );
      const av = [...new Set(d.avisos)];
      if (av.length)
        res.appendChild(
          el(
            "ul",
            {class: "ql-avisos"},
            av.map((a) => el("li", {text: a})),
          ),
        );
    };
    const montar = () => {
      const caixas = el(
        "div",
        {class: "atalhos ac-ativos"},
        el("span", {text: "Ativos:"}),
        opcoes
          .filter((id) => qlS(id))
          .map((id) => {
            const cb = el("input", {type: "checkbox"});
            cb.checked = e.series.includes(id);
            cb.onchange = () => {
              e.series = cb.checked ? [...e.series, id] : e.series.filter((x) => x !== id);
              rodar();
            };
            return el("label", {class: "controle"}, cb, qlNome(id));
          }),
      );
      const anos = d3.range(2003, +String(QLB.gerado || "2026").slice(0, 4)).map((a) => [String(a), String(a)]);
      const selA = el("select", {"aria-label": "Início"});
      anos.forEach(([v, t]) => selA.add(new Option(t, v)));
      selA.value = e.de.slice(0, 4);
      selA.onchange = () => {
        e.de = selA.value + "-01";
        rodar();
      };
      ctl.replaceChildren(
        caixas,
        el(
          "div",
          {class: "atalhos"},
          el("label", {class: "controle"}, "Início (janeiro de)", selA),
          acNum("Máximo por ativo", e, "max", {min: 20, max: 100, passo: 5, unid: "%"}, rodar),
        ),
      );
      rodar();
    };
    res.appendChild(el("p", {class: "nota", text: "Carregando as séries…"}));
    qlCarregar()
      .then(montar)
      .catch((err) => vazio(res, "Não foi possível carregar os dados (" + err.message + ")."));
  },
  transmissao(ctl, res, e) {
    const VARS = (ACC.laboratorios.find((l) => l.id === "transmissao") || {}).variaveis || [];
    const rodar = () => {
      res.replaceChildren();
      const ciclo = acSerie("ciclo_selic"),
        v = VARS.find((x) => x.id === e.variavel) || VARS[0];
      if (!ciclo || !v) {
        vazio(res, "Séries indisponíveis.");
        return;
      }
      const alvo = e.tipo === "alta" ? "Aperto" : "Afrouxamento";
      const inicios = ciclo.datas.filter((k, i) => ciclo.valores[i] === alvo && (i === 0 || ciclo.valores[i - 1] !== alvo));
      let x = acSerie(v.serie);
      if (!x) {
        vazio(res, "Série indisponível.");
        return;
      }
      x = acTransformar(x, v.tr);
      const m = new Map(x.datas.map((k, i) => [k, x.valores[i]])),
        H = e.horizonte,
        eps = [];
      inicios.forEach((k0) => {
        const b0 = m.get(k0);
        if (b0 == null) return;
        const pts = [];
        for (let h = 0; h <= H; h++) {
          const val = m.get(acMesMais(k0, h));
          if (val != null) pts.push({x: h, y: v.var === "pct" ? (val / b0 - 1) * 100 : val - b0});
        }
        if (pts.length > H / 2) eps.push({k0, pts});
      });
      if (!eps.length) {
        vazio(res, "Sem episódios com dados para esta variável.");
        return;
      }
      const media = d3.range(0, H + 1).map((h) => {
        const vs = eps.map((ep) => (ep.pts.find((p) => p.x === h) || {}).y).filter((y) => y != null);
        return {x: h, y: vs.length >= 2 ? d3.mean(vs) : null, n: vs.length};
      });
      const em = (h) => (media.find((p) => p.x === h) || {}).y;
      const un = v.var === "pct" ? "%" : " p.p.";
      acLeitura(
        res,
        `${eps.length} ${e.tipo === "alta" ? "ciclos de alta" : "ciclos de queda"} da Selic com dados de ${v.nome.toLowerCase()}. Em média, ${v.nome.toLowerCase()} variou ${acN(em(6))}${un} em 6 meses, ${acN(em(12))}${un} em 12 e ${acN(em(Math.min(24, H)))}${un} em ${Math.min(24, H)} meses depois do início do ciclo. Isso é associação, não efeito causal isolado: o Banco Central sobe juros justamente quando a inflação já está subindo.`,
      );
      const g = acGrafArea(res, `${v.nome} depois do início de cada ciclo (mês 0 = início)`);
      const ss = eps.map((ep, i) => ({nome: fMesAnoT(qlData(ep.k0)), cor: "#AEBDCB", largura: 1, pts: ep.pts}));
      ss.push({nome: "Média dos episódios", ...estilo(0), largura: 3, pts: media.filter((p) => p.y != null)});
      acLinear(g, ss, {rotX: "Meses depois do início", fx: (h) => L.format(",.0f")(h), fy: (y) => L.format(",.1f")(y) + un, zero: true});
      legenda(res, [
        ["Cada episódio", {cor: "#AEBDCB"}],
        ["Média dos episódios", estilo(0)],
      ]);
      tabela(
        res,
        ["Início do ciclo", "Mês 6", "Mês 12", `Mês ${Math.min(24, H)}`],
        eps.map((ep) => [
          fMesAnoT(qlData(ep.k0)),
          ...[6, 12, Math.min(24, H)].map((h) => {
            const p = ep.pts.find((q) => q.x === h);
            return p ? acN(p.y) + un : "–";
          }),
        ]),
      );
      res.appendChild(
        el("p", {
          class: "nota",
          text: `Início de ciclo: primeiro mês classificado como ${e.tipo === "alta" ? "aperto" : "afrouxamento"} pelo site, ou seja, com ${e.tipo === "alta" ? "alta" : "queda"} acumulada da Selic meta de 0,25 ponto ou mais nos 6 meses até ali. Por isso o mês 0 já traz parte do primeiro movimento. ${acFonteNota(["selic", v.serie])}.`,
        }),
      );
    };
    const montar = () => {
      const selV = el("select", {"aria-label": "Variável"});
      VARS.filter((x) => qlS(x.serie)).forEach((x) => selV.add(new Option(x.nome, x.id)));
      selV.value = e.variavel;
      selV.onchange = () => {
        e.variavel = selV.value;
        rodar();
      };
      ctl.replaceChildren(
        el(
          "div",
          {class: "atalhos"},
          el("span", {text: "Ciclo:"}),
          grupoOpcoes(
            [
              ["alta", "Alta de juros"],
              ["queda", "Queda de juros"],
            ],
            e.tipo,
            (x) => {
              e.tipo = x;
              rodar();
            },
          ),
        ),
        el(
          "div",
          {class: "atalhos"},
          el("label", {class: "controle"}, "Variável", selV),
          acNum("Horizonte", e, "horizonte", {min: 6, max: 36, passo: 6, unid: "meses"}, rodar),
        ),
      );
      rodar();
    };
    const canais = (ACC.laboratorios.find((l) => l.id === "transmissao") || {}).canais || [];
    if (canais.length) {
      const ul = el(
        "ol",
        {class: "ac-canais"},
        canais.map((c) => el("li", {class: "ac-texto"}, el("b", {text: c.nome + ": "}), c.texto)),
      );
      ctl.before(el("div", {}, el("h3", {text: "Canais de transmissão"}), ul));
    }
    res.appendChild(el("p", {class: "nota", text: "Carregando as séries…"}));
    qlCarregar()
      .then(montar)
      .catch((err) => vazio(res, "Não foi possível carregar os dados (" + err.message + ")."));
  },
  emissor_estresse(ctl, res, e) {
    const rodar = () => {
      res.replaceChildren();
      const div = e.divida + e.extra,
        dl = div - e.caixa,
        alav = e.ebitda > 0 ? dl / e.ebitda : NaN,
        jur = (div * e.custo) / 100,
        cob = jur > 0 ? e.ebitda / jur : NaN;
      const eb2 = e.ebitda * (1 - e.queda / 100),
        jur2 = (div * (e.custo + e.juros)) / 100,
        alav2 = eb2 > 0 ? dl / eb2 : NaN,
        cob2 = jur2 > 0 ? eb2 / jur2 : NaN;
      const folga = e.limite > 0 && e.ebitda > 0 ? (1 - dl / e.limite / e.ebitda) * 100 : NaN,
        rompe = alav2 > e.limite || !(eb2 > 0);
      acLeitura(
        res,
        `Hoje a alavancagem é ${acN(alav)} vezes e a cobertura de juros ${acN(cob)} vezes. ` +
          (e.extra > 0
            ? `Os R$ ${acN(e.extra, 0)} de dívida escondida (como risco sacado) somam ${acN(e.extra / e.ebitda)} vez à alavancagem. `
            : "") +
          `No estresse (EBITDA −${acN(e.queda, 0)}% e juros +${acN(e.juros, 1)} ponto), a alavancagem vai a ${isFinite(alav2) ? acN(alav2) : "infinito"} vezes e a cobertura a ${acN(cob2)} vez. ` +
          (rompe ? `O covenant de ${acN(e.limite, 1)} vezes é rompido.` : `O covenant de ${acN(e.limite, 1)} vezes ainda é cumprido.`) +
          (isFinite(folga) ? ` Com a dívida atual, o EBITDA pode cair até ${acPct(Math.max(folga, 0), 1)} antes de romper o limite.` : ""),
      );
      tabela(
        res,
        ["Indicador", "Hoje", "Estresse"],
        [
          ["EBITDA (R$)", acN(e.ebitda, 0), acN(eb2, 0)],
          ["Dívida bruta, com a escondida (R$)", acN(div, 0), acN(div, 0)],
          ["Dívida líquida (R$)", acN(dl, 0), acN(dl, 0)],
          ["Despesa financeira (R$)", acN(jur, 0), acN(jur2, 0)],
          ["Dívida líquida / EBITDA (vezes)", acN(alav), isFinite(alav2) ? acN(alav2) : "–"],
          ["EBITDA / juros (vezes)", acN(cob), acN(cob2)],
        ],
      );
      const g = acGrafArea(res, "Alavancagem para cada queda do EBITDA");
      const pts = d3
        .range(0, 71, 2.5)
        .map((q) => ({x: q, y: dl / (e.ebitda * (1 - q / 100))}))
        .filter((p) => isFinite(p.y) && p.y < 40);
      acLinear(
        g,
        [
          {nome: "Dívida líquida / EBITDA", ...estilo(0), pts},
          {
            nome: "Limite do covenant",
            ...estilo(5),
            tracejada: true,
            pts: [
              {x: 0, y: e.limite},
              {x: 70, y: e.limite},
            ],
          },
          {nome: "Cenário escolhido", ...estilo(1), soPontos: true, pts: isFinite(alav2) ? [{x: e.queda, y: alav2}] : []},
        ],
        {rotX: "Queda do EBITDA (%)", fx: (v) => L.format(",.0f")(v) + "%", fy: (v) => L.format(",.1f")(v) + "x"},
      );
      legenda(res, [
        ["Dívida líquida / EBITDA", estilo(0)],
        ["Limite do covenant", {...estilo(5), tracejada: true}],
      ]);
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("EBITDA 12 meses", e, "ebitda", {min: 1, passo: 50, unid: "R$"}, rodar),
        acNum("Dívida bruta", e, "divida", {min: 0, passo: 100, unid: "R$"}, rodar),
        acNum("Caixa", e, "caixa", {min: 0, passo: 50, unid: "R$"}, rodar),
        acNum("Dívida escondida (risco sacado etc.)", e, "extra", {min: 0, passo: 100, unid: "R$"}, rodar),
      ),
      el(
        "div",
        {class: "atalhos"},
        acNum("Custo médio da dívida", e, "custo", {min: 0, max: 60, passo: 0.5, unid: "% a.a."}, rodar),
        acNum("Limite do covenant", e, "limite", {min: 0.5, max: 20, passo: 0.25, unid: "vezes"}, rodar),
        acNum("Queda do EBITDA no estresse", e, "queda", {min: 0, max: 95, passo: 5, unid: "%"}, rodar),
        acNum("Alta dos juros no estresse", e, "juros", {min: 0, max: 20, passo: 0.5, unid: "p.p."}, rodar),
      ),
    );
    rodar();
  },
  perda_esperada(ctl, res, e) {
    const rodar = () => {
      res.replaceChildren();
      const pd = e.pd / 100,
        lgd = 1 - e.recuperacao / 100,
        pe = pd * lgd * 100,
        premio = e.spread - pe,
        pdi = lgd > 0 ? e.spread / lgd : NaN;
      const sobrev = Math.pow(1 - pd, e.prazo) * 100;
      acLeitura(
        res,
        `Com PD de ${acPct(e.pd)} ao ano e recuperação de ${acPct(e.recuperacao, 0)}, a perda esperada é ${acPct(pe)} ao ano. O spread de ${acPct(e.spread)} deixa ${acPct(premio)} de prêmio por risco e liquidez. ` +
          `O spread equivale a uma PD implícita de ${acPct(pdi)} ao ano. A chance de chegar ao fim de ${acN(e.prazo, 0)} anos sem default é ${acPct(sobrev, 1)}.` +
          (premio < 0 ? " O spread não cobre nem a perda esperada." : ""),
      );
      tabela(
        res,
        ["Medida", "Valor"],
        [
          ["Perda esperada (% a.a.)", acN(pe)],
          ["Prêmio além da perda (p.p.)", acN(premio)],
          ["PD implícita no spread (% a.a.)", acN(pdi)],
          ["Probabilidade de sobreviver no prazo", acPct(sobrev, 1)],
          ["Perda esperada acumulada no prazo (% do valor)", acN((1 - sobrev / 100) * lgd * 100)],
        ],
      );
      const g = acGrafArea(res, "Probabilidade de não haver default até cada ano");
      const n = Math.max(1, Math.round(e.prazo)),
        pts = d3.range(0, n + 1).map((t) => ({x: t, y: Math.pow(1 - pd, t) * 100})),
        pts2 = d3.range(0, n + 1).map((t) => ({x: t, y: lgd > 0 ? Math.pow(1 - Math.min(pdi / 100, 1), t) * 100 : 100}));
      acLinear(
        g,
        [
          {nome: "Com a PD estimada", ...estilo(0), pts},
          {nome: "Com a PD implícita no spread", ...estilo(1), tracejada: true, pts: pts2},
        ],
        {rotX: "Anos", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.0f")(v) + "%"},
      );
      legenda(res, [
        ["Com a PD estimada", estilo(0)],
        ["Com a PD implícita no spread", {...estilo(1), tracejada: true}],
      ]);
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("Probabilidade de default", e, "pd", {min: 0, max: 100, passo: 0.25, unid: "% a.a."}, rodar),
        acNum("Recuperação", e, "recuperacao", {min: 0, max: 100, passo: 5, unid: "%"}, rodar),
        acNum("Spread do título", e, "spread", {min: 0, max: 50, passo: 0.25, unid: "% a.a."}, rodar),
        acNum("Prazo", e, "prazo", {min: 1, max: 30, passo: 1, unid: "anos"}, rodar),
      ),
    );
    rodar();
  },
  fidc_cascata(ctl, res, e) {
    const corte = (perda, sub, mez) => {
      const j = Math.min(perda, sub),
        m = Math.min(Math.max(perda - sub, 0), mez),
        s = Math.max(perda - sub - mez, 0);
      return [j, m, s];
    };
    const rodar = () => {
      res.replaceChildren();
      const sen = Math.min(e.senior, 100),
        mez = Math.min(e.mezanino, 100 - sen),
        sub = Math.max(100 - sen - mez, 0);
      const bruta = e.inad * (1 - e.recuperacao / 100),
        liq = Math.max(bruta - e.excesso, 0),
        [pj, pm, ps] = corte(liq, sub, mez);
      const pct = (p, t) => (t > 0 ? (p / t) * 100 : 0);
      acLeitura(
        res,
        `Estrutura: sênior ${acN(sen, 0)}%, mezanino ${acN(mez, 0)}% e subordinada ${acN(sub, 0)}%. Inadimplência de ${acPct(e.inad, 1)} com recuperação de ${acPct(e.recuperacao, 0)} dá perda bruta de ${acPct(bruta, 1)}; o excesso de spread absorve ${acPct(Math.min(e.excesso, bruta), 1)} e sobra perda de ${acPct(liq, 1)} da carteira. ` +
          `A subordinada perde ${acPct(pct(pj, sub), 0)} do seu valor, a mezanino ${acPct(pct(pm, mez), 0)} e a sênior ${acPct(pct(ps, sen), 1)}. O sênior aguenta perda líquida de até ${acPct(sub + mez, 0)} da carteira.`,
      );
      tabela(
        res,
        ["Cota", "Tamanho (% do fundo)", "Perda absorvida (p.p. da carteira)", "Perda da cota (% do seu valor)"],
        [
          ["Subordinada (júnior)", acN(sub, 0), acN(pj, 1), acPct(pct(pj, sub), 0)],
          ["Mezanino", acN(mez, 0), acN(pm, 1), acPct(pct(pm, mez), 0)],
          ["Sênior", acN(sen, 0), acN(ps, 1), acPct(pct(ps, sen), 1)],
        ],
      );
      const g = acGrafArea(res, "Perda de cada cota para cada perda líquida da carteira");
      const xs = d3.range(0, 61, 1),
        lin = (k, t) => xs.map((x) => ({x, y: pct(corte(x, sub, mez)[k], t)}));
      acLinear(
        g,
        [
          {nome: "Subordinada", ...estilo(2), pts: lin(0, sub)},
          {nome: "Mezanino", ...estilo(1), pts: lin(1, mez)},
          {nome: "Sênior", ...estilo(0), pts: lin(2, sen)},
          {nome: "Cenário escolhido", ...estilo(5), soPontos: true, pts: [{x: Math.min(liq, 60), y: pct(ps, sen)}]},
        ],
        {rotX: "Perda líquida da carteira (%)", fx: (v) => L.format(",.0f")(v) + "%", fy: (v) => L.format(",.0f")(v) + "%"},
      );
      legenda(res, [
        ["Subordinada", estilo(2)],
        ["Mezanino", estilo(1)],
        ["Sênior", estilo(0)],
      ]);
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("Cota sênior", e, "senior", {min: 0, max: 100, passo: 5, unid: "% do fundo"}, rodar),
        acNum("Cota mezanino", e, "mezanino", {min: 0, max: 100, passo: 5, unid: "% do fundo"}, rodar),
        acNum("Excesso de spread do período", e, "excesso", {min: 0, max: 30, passo: 0.5, unid: "% da carteira"}, rodar),
      ),
      el(
        "div",
        {class: "atalhos"},
        acNum("Inadimplência da carteira", e, "inad", {min: 0, max: 100, passo: 1, unid: "%"}, rodar),
        acNum("Recuperação dos inadimplentes", e, "recuperacao", {min: 0, max: 100, passo: 5, unid: "%"}, rodar),
      ),
      el("p", {class: "nota", text: "A subordinada é o que sobra: 100% menos sênior e mezanino."}),
    );
    rodar();
  },
  opcoes(ctl, res, e) {
    const N = (x) => {
      const t = 1 / (1 + 0.2316419 * Math.abs(x)),
        d = 0.3989422804014327 * Math.exp((-x * x) / 2),
        p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      return x >= 0 ? 1 - p : p;
    };
    const nd = (x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
    const bs = (S, K, s, r, T, call) => {
      if (T <= 0 || s <= 0) {
        const v = call ? Math.max(S - K, 0) : Math.max(K - S, 0);
        return {p: v, d: call ? (S > K ? 1 : 0) : S < K ? -1 : 0, g: 0, v: 0, th: 0};
      }
      const d1 = (Math.log(S / K) + (r + (s * s) / 2) * T) / (s * Math.sqrt(T)),
        d2 = d1 - s * Math.sqrt(T),
        dk = K * Math.exp(-r * T);
      const p = call ? S * N(d1) - dk * N(d2) : dk * N(-d2) - S * N(-d1);
      const th = call ? (-S * nd(d1) * s) / (2 * Math.sqrt(T)) - r * dk * N(d2) : (-S * nd(d1) * s) / (2 * Math.sqrt(T)) + r * dk * N(-d2);
      return {
        p,
        d: call ? N(d1) : N(d1) - 1,
        g: nd(d1) / (S * s * Math.sqrt(T)),
        v: (S * nd(d1) * Math.sqrt(T)) / 100,
        th: th / 365,
        d1,
        d2,
      };
    };
    const rodar = () => {
      res.replaceChildren();
      const call = e.tipo === "call",
        s = e.vol / 100,
        r = e.r / 100,
        o = bs(e.s, e.k, s, r, e.t, call),
        intr = call ? Math.max(e.s - e.k, 0) : Math.max(e.k - e.s, 0);
      acLeitura(
        res,
        `A ${call ? "call" : "put"} vale R$ ${acN(o.p)} por Black-Scholes: R$ ${acN(intr)} de valor intrínseco e R$ ${acN(o.p - intr)} de valor no tempo. Delta de ${acN(o.d, 3)}: para cada R$ 1 de alta do ativo, a opção ${o.d >= 0 ? "ganha" : "perde"} cerca de R$ ${acN(Math.abs(o.d), 2)}. ` +
          `Um ponto a mais de volatilidade vale R$ ${acN(o.v, 3)}, e cada dia que passa custa R$ ${acN(-o.th, 3)}.`,
      );
      tabela(
        res,
        ["Medida", "Valor"],
        [
          ["Preço (R$)", acN(o.p)],
          ["Valor intrínseco (R$)", acN(intr)],
          ["d1 / d2", o.d1 != null ? `${acN(o.d1, 3)} / ${acN(o.d2, 3)}` : "–"],
          ["Delta", acN(o.d, 3)],
          ["Gama", acN(o.g, 4)],
          ["Vega (R$ por 1 ponto de volatilidade)", acN(o.v, 3)],
          ["Teta (R$ por dia)", acN(o.th, 3)],
        ],
      );
      const g = acGrafArea(res, "Valor da opção hoje e resultado no vencimento, para cada preço do ativo");
      const xs = d3.range(Math.max(0.01, e.k * 0.5), e.k * 1.5 + 0.001, e.k / 100);
      acLinear(
        g,
        [
          {nome: "Valor hoje (Black-Scholes)", ...estilo(0), pts: xs.map((x) => ({x, y: bs(x, e.k, s, r, e.t, call).p}))},
          {
            nome: "Resultado no vencimento (sem o prêmio)",
            ...estilo(1),
            tracejada: true,
            pts: xs.map((x) => ({x, y: call ? Math.max(x - e.k, 0) : Math.max(e.k - x, 0)})),
          },
          {nome: "Preço atual", ...estilo(2), soPontos: true, pts: [{x: e.s, y: o.p}]},
        ],
        {rotX: "Preço do ativo (R$)", fx: (v) => L.format(",.0f")(v), fy: (v) => "R$ " + L.format(",.1f")(v)},
      );
      legenda(res, [
        ["Valor hoje (Black-Scholes)", estilo(0)],
        ["Resultado no vencimento", {...estilo(1), tracejada: true}],
      ]);
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Tipo:"}),
        grupoOpcoes(
          [
            ["call", "Call (compra)"],
            ["put", "Put (venda)"],
          ],
          e.tipo,
          (v) => {
            e.tipo = v;
            rodar();
          },
        ),
      ),
      el(
        "div",
        {class: "atalhos"},
        acNum("Preço do ativo", e, "s", {min: 0.01, passo: 1, unid: "R$"}, rodar),
        acNum("Preço de exercício", e, "k", {min: 0.01, passo: 1, unid: "R$"}, rodar),
        acNum("Volatilidade", e, "vol", {min: 0.1, max: 300, passo: 1, unid: "% a.a."}, rodar),
        acNum("Juro (contínuo)", e, "r", {min: -5, max: 50, passo: 0.25, unid: "% a.a."}, rodar),
        acNum("Prazo", e, "t", {min: 0, max: 10, passo: 0.05, unid: "anos"}, rodar),
      ),
    );
    rodar();
  },
  dcf(ctl, res, e) {
    const avaliar = (w, g) => {
      const W = w / 100,
        G = g / 100,
        n = Math.max(1, Math.round(e.anos));
      let vp = 0,
        f = e.fcff;
      const fl = [];
      for (let t = 1; t <= n; t++) {
        if (t > 1) f *= 1 + e.g1 / 100;
        const d = f / Math.pow(1 + W, t);
        vp += d;
        fl.push([t, f, d]);
      }
      const vt = W > G ? (f * (1 + G)) / (W - G) : NaN,
        vpt = vt / Math.pow(1 + W, n);
      return {vp, vt, vpt, ev: vp + vpt, fl};
    };
    const rodar = () => {
      res.replaceChildren();
      const a = avaliar(e.wacc, e.g),
        eq = a.ev - e.divida,
        pa = e.acoes > 0 ? eq / e.acoes : NaN;
      if (!(e.wacc > e.g)) {
        acLeitura(res, "O crescimento perpétuo precisa ser menor que o WACC; caso contrário, a perpetuidade não tem valor finito.");
        return;
      }
      acLeitura(
        res,
        `Valor da firma de R$ ${acN(a.ev, 0)}: R$ ${acN(a.vp, 0)} dos fluxos explícitos e R$ ${acN(a.vpt, 0)} do valor terminal, que responde por ${acPct((a.vpt / a.ev) * 100, 0)} do total. ` +
          `Menos a dívida líquida, o acionista fica com R$ ${acN(eq, 0)}, ou R$ ${acN(pa)} por ação.` +
          (a.vpt / a.ev > 0.75
            ? " Mais de três quartos do valor vêm da perpetuidade: as hipóteses de longo prazo mandam no resultado."
            : ""),
      );
      tabela(
        res,
        ["Ano", "FCFF (R$)", "Valor presente (R$)"],
        a.fl.map(([t, f, d]) => [String(t), acN(f, 1), acN(d, 1)]).concat([["Valor terminal", acN(a.vt, 0), acN(a.vpt, 0)]]),
      );
      res.appendChild(el("h3", {text: "Valor por ação para combinações de WACC (linhas) e crescimento perpétuo (colunas)"}));
      const gs = [-1, -0.5, 0, 0.5, 1].map((x) => e.g + x),
        ws = [-1, -0.5, 0, 0.5, 1].map((x) => e.wacc + x);
      tabela(
        res,
        ["WACC \\ g", ...gs.map((x) => acPct(x, 1))],
        ws.map((w) => [
          acPct(w, 1),
          ...gs.map((g) => {
            const v = avaliar(w, g);
            return w > g ? acN((v.ev - e.divida) / e.acoes) : "–";
          }),
        ]),
      );
      const g = acGrafArea(res, "Valor por ação para cada crescimento perpétuo");
      const pts = d3
        .range(Math.min(0, e.g - 3), e.wacc - 0.49, 0.25)
        .map((x) => {
          const v = avaliar(e.wacc, x);
          return {x, y: (v.ev - e.divida) / e.acoes};
        })
        .filter((p) => isFinite(p.y));
      acLinear(
        g,
        [
          {nome: "Valor por ação", ...estilo(0), pts},
          {nome: "Hipótese escolhida", ...estilo(1), soPontos: true, pts: [{x: e.g, y: pa}]},
        ],
        {rotX: "Crescimento perpétuo (%)", fx: (v) => L.format(",.1f")(v) + "%", fy: (v) => "R$ " + L.format(",.0f")(v)},
      );
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("FCFF do próximo ano", e, "fcff", {passo: 10, unid: "R$"}, rodar),
        acNum("Crescimento na fase explícita", e, "g1", {min: -50, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
        acNum("Anos da fase explícita", e, "anos", {min: 1, max: 30, passo: 1}, rodar),
      ),
      el(
        "div",
        {class: "atalhos"},
        acNum("Crescimento perpétuo", e, "g", {min: -5, max: 30, passo: 0.25, unid: "% a.a."}, rodar),
        acNum("WACC", e, "wacc", {min: 0.5, max: 50, passo: 0.25, unid: "% a.a."}, rodar),
        acNum("Dívida líquida", e, "divida", {passo: 10, unid: "R$"}, rodar),
        acNum("Número de ações", e, "acoes", {min: 1, passo: 1}, rodar),
      ),
    );
    rodar();
  },
  dupont(ctl, res, e) {
    const rodar = () => {
      res.replaceChildren();
      const roa = e.margem * e.giro,
        roe = roa * e.alavancagem,
        pl = 100 / e.alavancagem;
      acLeitura(
        res,
        `Margem de ${acPct(e.margem, 1)} vezes giro de ${acN(e.giro)} dá ROA de ${acPct(roa, 1)}. Com ativo ${acN(e.alavancagem)} vezes o patrimônio, o ROE é ${acPct(roe, 1)}. ` +
          `De cada R$ 100 de ativo, R$ ${acN(pl, 0)} são capital próprio e R$ ${acN(100 - pl, 0)} vêm de terceiros. Uma perda de ${acPct(pl, 0)} do ativo zeraria o patrimônio.`,
      );
      tabela(
        res,
        ["Motor", "Valor", "Contribuição"],
        [
          ["Margem líquida", acPct(e.margem, 1), "Quanto sobra de cada real vendido"],
          ["Giro do ativo", acN(e.giro), "Receita gerada por real de ativo"],
          ["Ativo / PL", acN(e.alavancagem), "Quanto do ativo vem de dívida"],
          ["ROA", acPct(roa, 1), "Margem × giro"],
          ["ROE", acPct(roe, 1), "ROA × alavancagem"],
        ],
      );
      const g = acGrafArea(res, "ROE para cada nível de alavancagem, com a margem e o giro escolhidos");
      acLinear(
        g,
        [
          {nome: "ROE", ...estilo(0), pts: d3.range(1, 10.01, 0.25).map((x) => ({x, y: roa * x}))},
          {nome: "Escolha", ...estilo(1), soPontos: true, pts: [{x: e.alavancagem, y: roe}]},
        ],
        {rotX: "Ativo / patrimônio líquido", fx: (v) => L.format(",.1f")(v) + "x", fy: (v) => L.format(",.0f")(v) + "%"},
      );
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("Margem líquida", e, "margem", {min: -50, max: 80, passo: 0.5, unid: "%"}, rodar),
        acNum("Giro do ativo", e, "giro", {min: 0.05, max: 10, passo: 0.05, unid: "vezes"}, rodar),
        acNum("Ativo / PL", e, "alavancagem", {min: 1, max: 30, passo: 0.25, unid: "vezes"}, rodar),
      ),
    );
    rodar();
  },
  oferta_demanda(ctl, res, e) {
    const eq = (a, b, c, d) => {
      const p = (a - c) / (b + d);
      return {p, q: a - b * p};
    };
    const rodar = () => {
      res.replaceChildren();
      const a1 = e.a + e.choque_d,
        c1 = e.c + e.choque_o,
        o = eq(e.a, e.b, e.c, e.d),
        n = eq(a1, e.b, c1, e.d);
      if (!(e.b + e.d > 0) || n.q < 0 || o.q < 0) {
        acLeitura(res, "Com esses parâmetros não há equilíbrio com quantidade positiva.");
        return;
      }
      const el0 = o.q > 0 ? (-e.b * o.p) / o.q : NaN;
      acLeitura(
        res,
        `Equilíbrio inicial: preço ${acN(o.p)} e quantidade ${acN(o.q)}. Depois dos choques: preço ${acN(n.p)} (${acPct((n.p / o.p - 1) * 100, 1)}) e quantidade ${acN(n.q)} (${acPct((n.q / o.q - 1) * 100, 1)}). A elasticidade-preço da demanda no equilíbrio inicial é ${acN(el0)}.`,
      );
      const g = acGrafArea(res, "Demanda e oferta (preço no eixo vertical)");
      const qmax = Math.max(o.q, n.q) * 1.6 + 1,
        lin = (a, b, sinal) =>
          d3
            .range(0, qmax, qmax / 60)
            .map((q) => ({x: q, y: sinal < 0 ? (a - q) / b : (q - a) / b}))
            .filter((p) => p.y >= 0);
      const ss = [
        {nome: "Demanda", ...estilo(0), pts: lin(e.a, e.b, -1)},
        {nome: "Oferta", ...estilo(1), pts: lin(e.c, e.d, 1)},
      ];
      if (e.choque_d) ss.push({nome: "Demanda depois", ...estilo(0), tracejada: true, pts: lin(a1, e.b, -1)});
      if (e.choque_o) ss.push({nome: "Oferta depois", ...estilo(1), tracejada: true, pts: lin(c1, e.d, 1)});
      ss.push({
        nome: "Equilíbrios",
        ...estilo(2),
        soPontos: true,
        pts: [
          {x: o.q, y: o.p},
          {x: n.q, y: n.p},
        ],
      });
      acLinear(g, ss, {rotX: "Quantidade", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.1f")(v)});
      legenda(res, [
        ["Demanda", estilo(0)],
        ["Oferta", estilo(1)],
        ["Depois do choque", {...estilo(3), tracejada: true}],
      ]);
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("Demanda: intercepto a", e, "a", {min: 1, passo: 5}, rodar),
        acNum("Demanda: sensibilidade ao preço b", e, "b", {min: 0.05, passo: 0.25}, rodar),
        acNum("Oferta: intercepto c", e, "c", {passo: 5}, rodar),
        acNum("Oferta: sensibilidade ao preço d", e, "d", {min: 0.05, passo: 0.25}, rodar),
      ),
      el(
        "div",
        {class: "atalhos"},
        acNum("Choque na demanda", e, "choque_d", {passo: 5, unid: "unidades"}, rodar),
        acNum("Choque na oferta", e, "choque_o", {passo: 5, unid: "unidades"}, rodar),
      ),
    );
    rodar();
  },
  distribuicao_normal(ctl, res, e) {
    const N = (x) => {
      const t = 1 / (1 + 0.2316419 * Math.abs(x)),
        d = 0.3989422804014327 * Math.exp((-x * x) / 2),
        p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      return x >= 0 ? 1 - p : p;
    };
    const zInv = (p) => {
      let lo = -10,
        hi = 10;
      for (let i = 0; i < 80; i++) {
        const m = (lo + hi) / 2;
        if (N(m) < p) lo = m;
        else hi = m;
      }
      return (lo + hi) / 2;
    };
    const rodar = () => {
      res.replaceChildren();
      if (!(e.dp > 0) || !(e.n >= 2)) {
        acLeitura(res, "Use desvio-padrão positivo e amostra de pelo menos 2.");
        return;
      }
      const z = (e.limite - e.media) / e.dp,
        p = N(z) * 100,
        ep = e.dp / Math.sqrt(e.n),
        zc = zInv(0.5 + e.conf / 200);
      acLeitura(
        res,
        `O limite de ${acN(e.limite)} está a ${acN(z)} desvios da média. Pela normal, a chance de ficar abaixo dele é ${acPct(p, 2)}, ou cerca de uma vez a cada ${p > 0 ? acN(100 / p, 0) : "∞"} observações. ` +
          `Com amostra de ${acN(e.n, 0)}, o erro-padrão da média é ${acN(ep)} e o intervalo de ${acN(e.conf, 0)}% vai de ${acN(e.media - zc * ep)} a ${acN(e.media + zc * ep)}.`,
      );
      tabela(
        res,
        ["Medida", "Valor"],
        [
          ["Z do limite", acN(z)],
          ["P(abaixo do limite)", acPct(p, 2)],
          ["Erro-padrão da média", acN(ep, 3)],
          [`Valor crítico (${acN(e.conf, 0)}%)`, acN(zc, 3)],
          ["Intervalo para a média", `${acN(e.media - zc * ep)} a ${acN(e.media + zc * ep)}`],
        ],
      );
      const g = acGrafArea(res, "Densidade da distribuição normal");
      const xs = d3.range(e.media - 4 * e.dp, e.media + 4 * e.dp + 1e-9, e.dp / 25),
        dens = (x) => Math.exp(-0.5 * ((x - e.media) / e.dp) ** 2) / (e.dp * Math.sqrt(2 * Math.PI));
      acLinear(
        g,
        [
          {nome: "Densidade", ...estilo(0), pts: xs.map((x) => ({x, y: dens(x)}))},
          {nome: "Abaixo do limite", ...estilo(1), pts: xs.filter((x) => x <= e.limite).map((x) => ({x, y: dens(x)}))},
          {nome: "Limite", ...estilo(5), soPontos: true, pts: [{x: e.limite, y: dens(e.limite)}]},
        ],
        {rotX: "Valor", fx: (v) => L.format(",.0f")(v), fy: (v) => L.format(",.3f")(v)},
      );
      legenda(res, [
        ["Densidade", estilo(0)],
        ["Região abaixo do limite", estilo(1)],
      ]);
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("Média", e, "media", {passo: 0.5}, rodar),
        acNum("Desvio-padrão", e, "dp", {min: 0.01, passo: 0.5}, rodar),
        acNum("Limite", e, "limite", {passo: 1}, rodar),
      ),
      el(
        "div",
        {class: "atalhos"},
        acNum("Tamanho da amostra", e, "n", {min: 2, passo: 10}, rodar),
        acNum("Confiança do intervalo", e, "conf", {min: 50, max: 99.9, passo: 1, unid: "%"}, rodar),
      ),
    );
    rodar();
  },
  vpl_tir(ctl, res, e) {
    const fluxos = () => {
      const n = Math.max(1, Math.round(e.anos));
      return d3.range(1, n + 1).map((t) => e.fluxo * Math.pow(1 + e.cresc / 100, t - 1));
    };
    const vpl = (r, f) => f.reduce((s, x, i) => s + x / Math.pow(1 + r / 100, i + 1), -e.investimento);
    const tir = (f) => {
      let lo = -99,
        hi = 1000;
      if (vpl(lo, f) * vpl(hi, f) > 0) return NaN;
      for (let i = 0; i < 200; i++) {
        const m = (lo + hi) / 2;
        if (vpl(m, f) > 0) lo = m;
        else hi = m;
      }
      return (lo + hi) / 2;
    };
    const rodar = () => {
      res.replaceChildren();
      const f = fluxos(),
        v = vpl(e.taxa, f),
        t = tir(f);
      let ac = -e.investimento,
        pb = NaN;
      f.forEach((x, i) => {
        if (isNaN(pb) && ac + x >= 0) pb = i + -ac / x;
        ac += x;
      });
      acLeitura(
        res,
        `Com custo de capital de ${acPct(e.taxa, 1)}, o VPL é R$ ${acN(v)}: o projeto ${v >= 0 ? "cria" : "destrói"} valor. ` +
          (isFinite(t)
            ? `A TIR é ${acPct(t)}, ${t >= e.taxa ? "acima" : "abaixo"} do custo de capital. `
            : "Não há TIR para esses fluxos. ") +
          (isFinite(pb)
            ? `O investimento volta em ${acN(pb, 1)} anos (payback simples, sem desconto).`
            : "O investimento não é recuperado no prazo."),
      );
      tabela(
        res,
        ["Ano", "Fluxo (R$)", "Valor presente (R$)"],
        [
          ["0", acN(-e.investimento, 0), acN(-e.investimento, 0)],
          ...f.map((x, i) => [String(i + 1), acN(x, 1), acN(x / Math.pow(1 + e.taxa / 100, i + 1), 1)]),
        ],
      );
      const g = acGrafArea(res, "VPL para cada taxa de desconto");
      const top = Math.max(30, isFinite(t) ? t * 1.6 : 30),
        pts = d3.range(0, top + 0.01, top / 60).map((r) => ({x: r, y: vpl(r, f)}));
      acLinear(
        g,
        [
          {nome: "VPL", ...estilo(0), pts},
          {nome: "Taxa escolhida", ...estilo(1), soPontos: true, pts: [{x: e.taxa, y: v}]},
          {nome: "TIR", ...estilo(2), soPontos: true, pts: isFinite(t) && t >= 0 ? [{x: t, y: 0}] : []},
        ],
        {rotX: "Taxa de desconto (% a.a.)", fx: (x) => L.format(",.0f")(x) + "%", fy: (x) => "R$ " + L.format(",.0f")(x), zero: true},
      );
    };
    ctl.append(
      el(
        "div",
        {class: "atalhos"},
        acNum("Investimento inicial", e, "investimento", {min: 0, passo: 50, unid: "R$"}, rodar),
        acNum("Fluxo do ano 1", e, "fluxo", {passo: 50, unid: "R$"}, rodar),
        acNum("Anos", e, "anos", {min: 1, max: 50, passo: 1}, rodar),
        acNum("Crescimento do fluxo", e, "cresc", {min: -50, max: 100, passo: 1, unid: "% a.a."}, rodar),
        acNum("Custo de capital", e, "taxa", {min: 0, max: 100, passo: 0.5, unid: "% a.a."}, rodar),
      ),
    );
    rodar();
  },
};
function visaoLaboratorios() {
  const id = acParam("lab"),
    c = id && acLabCfg(id);
  const labs = ACC.laboratorios || [];
  if (!labs.length) {
    secao("Laboratórios da Academia", "").appendChild(
      el("p", {class: "nota", text: "Os laboratórios não foram montados nesta geração do site."}),
    );
    return;
  }
  const atual = c ? c : labs[0];
  const s0 = secao(
    "Laboratórios da Academia",
    "Escolha um simulador. Os de juros, títulos e carteiras usam números que você define; os marcados como dados reais usam as séries do site.",
  );
  const sel = el(
    "select",
    {"aria-label": "Laboratório"},
    d3
      .groups(labs, (l) => acTrilha(l.trilha).nome)
      .map(([g, ls]) =>
        el(
          "optgroup",
          {label: g},
          ls.map((l) => el("option", {value: l.id, text: l.nome})),
        ),
      ),
  );
  sel.value = atual.id;
  sel.onchange = () => acIr("laboratorios", {lab: sel.value});
  s0.appendChild(el("div", {class: "atalhos"}, el("label", {class: "controle"}, "Laboratório", sel)));
  const s = secao("Laboratório: " + atual.nome, atual.descricao);
  acDesenharLab(s, atual.id, false);
}
