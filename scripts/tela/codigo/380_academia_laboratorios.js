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

// ---------------- os laboratórios: id em config/ → função que desenha. Cada uma recebe (controles, resultado, escolhas do leitor)
const AC_LABS = {
  preco_taxa: labPrecoTaxa,
  duration_convexidade: labDurationConvexidade,
  juros_compostos: labJurosCompostos,
  juros_reais: labJurosReais,
  inflacao_acumulada: labInflacaoAcumulada,
  inflacao_implicita: labInflacaoImplicita,
  taylor: labTaylor,
  divida: labDivida,
  diversificacao: labDiversificacao,
  fronteira: labFronteira,
  transmissao: labTransmissao,
  emissor_estresse: labEmissorEstresse,
  perda_esperada: labPerdaEsperada,
  fidc_cascata: labFidcCascata,
  opcoes: labOpcoes,
  dcf: labDcf,
  dupont: labDupont,
  oferta_demanda: labOfertaDemanda,
  distribuicao_normal: labDistribuicaoNormal,
  vpl_tir: labVplTir,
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
  s0.appendChild(
    recolhe(
      "Ver todos, com a descrição de cada um",
      el(
        "div",
        {class: "ql-estudos"},
        labs.map((l) =>
          el(
            "div",
            {class: "ql-estudo"},
            el("h3", {text: l.nome}),
            el("p", {text: l.descricao}),
            acLink("Abrir", "laboratorios", {lab: l.id}, "opcao"),
          ),
        ),
      ),
    ),
  );
  const s = secao("Laboratório: " + atual.nome, atual.descricao);
  acDesenharLab(s, atual.id, false);
}
