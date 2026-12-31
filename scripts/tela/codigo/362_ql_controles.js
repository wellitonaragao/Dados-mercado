// ---------------- Quant Lab: controles, endereço, tutorial e planilha

function qlOpcoesSeries(filtro) {
  const grupos = d3.group(
    Object.entries(QLB.series).filter(([, s]) => !filtro || filtro(s)),
    ([, s]) => s.grupo,
  );
  return [...grupos].map(([g, xs]) =>
    el(
      "optgroup",
      {label: g},
      xs.map(([id, s]) => el("option", {value: id, text: `${s.nome}${s.oficial ? "" : " (não oficial)"}`})),
    ),
  );
}
function qlSelSerie(rotulo, valor, aoMudar, filtro) {
  const sel = el("select", {"aria-label": rotulo}, qlOpcoesSeries(filtro));
  sel.value = valor;
  sel.onchange = () => aoMudar(sel.value);
  return el("label", {class: "controle"}, rotulo, sel);
}
function qlMulti(rotulo, ids, aoMudar, filtro, max = 10) {
  const box = el("div", {class: "atalhos ql-multi"}, el("span", {text: rotulo + ":"}));
  ids.forEach((id) => {
    const b = el("button", {type: "button", class: "opcao", "aria-pressed": "true", title: "Tirar " + qlNome(id), text: qlNome(id) + " ×"});
    b.onclick = () => {
      if (ids.length > 1) aoMudar(ids.filter((x) => x !== id));
    };
    box.appendChild(b);
  });
  if (ids.length < max) {
    const sel = el(
      "select",
      {"aria-label": "Adicionar série"},
      el("option", {value: "", text: "+ adicionar série"}),
      qlOpcoesSeries(filtro),
    );
    sel.onchange = () => {
      if (sel.value && !ids.includes(sel.value)) aoMudar([...ids, sel.value]);
    };
    box.appendChild(sel);
  }
  return box;
}
function qlNumero(rotulo, valor, aoMudar, {min = 0, max = 1000, passo = 1} = {}) {
  const inp = el("input", {type: "number", min, max, step: passo, value: valor, "aria-label": rotulo, class: "ql-num"});
  inp.onchange = () => {
    const v = Math.max(min, Math.min(max, +inp.value));
    inp.value = v;
    aoMudar(v);
  };
  return el("label", {class: "controle"}, rotulo, inp);
}
function qlControles(box, rodar) {
  box.replaceChildren();
  const e = QL_EST,
    ent = QL_ENTRADAS[e.f] || [],
    set = (k) => (v) => {
      e[k] = v;
      e.estudo = null;
      qlControles(box, rodar);
      rodar();
    };
  const naoCat = (s) => s.natureza !== "categoria";
  const preco = (s) => s.natureza === "preco" || s.natureza === "indice";
  const linha1 = el("div", {class: "atalhos"});
  if (ent.includes("y"))
    linha1.append(
      qlSelSerie(
        e.f === "cointegracao" || e.f === "regressao" || e.f === "cenarios" || e.f === "fatores" || e.f === "regressao_movel"
          ? "Variável explicada"
          : "Série Y",
        e.y,
        set("y"),
        naoCat,
      ),
    );
  if (ent.includes("x")) linha1.append(qlSelSerie("Série X", e.x, set("x"), naoCat));
  if (ent.includes("s1")) linha1.append(qlSelSerie("Série", e.s1, set("s1"), ["drawdown", "backtest"].includes(e.f) ? preco : naoCat));
  if (ent.includes("caixa")) linha1.append(qlSelSerie("Caixa (fora da posição)", e.caixa, set("caixa"), preco));
  if (ent.includes("regime")) linha1.append(qlSelSerie("Regimes", e.regime, set("regime"), (s) => s.natureza === "categoria"));
  if (linha1.childNodes.length) box.append(linha1);
  if (ent.includes("xs")) box.append(qlMulti("Variáveis explicativas", e.xs, set("xs"), naoCat, 5));
  if (ent.includes("series"))
    box.append(
      qlMulti(
        "Séries",
        e.series,
        set("series"),
        ["montecarlo", "fronteira", "regimes", "estresse"].includes(e.f) ? (s) => naoCat(s) && (e.f === "estresse" || preco(s)) : naoCat,
        10,
      ),
    );
  const linha2 = el("div", {class: "atalhos"});
  if (ent.includes("freq"))
    linha2.append(
      el("span", {text: "Frequência:"}),
      grupoOpcoes(
        [
          ["D", "Diária"],
          ["W", "Semanal"],
          ["M", "Mensal"],
        ],
        e.freq,
        set("freq"),
      ),
    );
  if (ent.includes("janela")) linha2.append(qlNumero("Janela (períodos)", e.janela, set("janela"), {min: 2, max: 520}));
  if (ent.includes("maxdef")) linha2.append(qlNumero("Defasagem máxima", e.maxdef, set("maxdef"), {min: 1, max: 36}));
  if (ent.includes("nivel"))
    linha2.append(
      el("span", {text: "Nível de confiança:"}),
      grupoOpcoes(
        [
          ["95", "95%"],
          ["99", "99%"],
        ],
        String(e.nivel),
        (v) => set("nivel")(+v),
      ),
    );
  if (ent.includes("nw")) {
    const b = el("button", {
      class: "alternar",
      text: "Erro-padrão Newey-West",
      title: "Corrige o erro-padrão para autocorrelação e heterocedasticidade",
    });
    b.setAttribute("aria-pressed", e.nw ? "true" : "false");
    b.onclick = () => set("nw")(!e.nw);
    linha2.append(b);
  }
  if (ent.includes("regra"))
    linha2.append(
      el("span", {text: "Regra:"}),
      grupoOpcoes(
        [
          ["mm", "Acima da média móvel"],
          ["momentum", "Retorno passado positivo"],
        ],
        e.regra,
        set("regra"),
      ),
    );
  if (ent.includes("custo")) linha2.append(qlNumero("Custo por troca (p.b.)", e.custo, set("custo"), {min: 0, max: 200}));
  if (ent.includes("evento")) {
    const sel = el(
      "select",
      {"aria-label": "Evento"},
      [
        ["copom_alta", "Copom: alta da Selic"],
        ["copom_corte", "Copom: corte da Selic"],
        ["copom_manutencao", "Copom: manutenção"],
        ["fed_alta", "Fed: alta dos juros"],
        ["fed_corte", "Fed: corte dos juros"],
      ].map(([v, t]) => el("option", {value: v, text: t})),
    );
    sel.value = e.evento;
    sel.onchange = () => set("evento")(sel.value);
    linha2.append(el("label", {class: "controle"}, "Evento", sel));
  }
  if (ent.includes("antes")) linha2.append(qlNumero("Dias antes", e.antes, set("antes"), {min: 0, max: 20}));
  if (ent.includes("depois")) linha2.append(qlNumero("Dias depois", e.depois, set("depois"), {min: 1, max: 30}));
  if (ent.includes("estim")) linha2.append(qlNumero("Janela de estimação", e.estim, set("estim"), {min: 30, max: 500}));
  if (ent.includes("horizonte")) linha2.append(qlNumero("Horizonte (meses)", e.horizonte, set("horizonte"), {min: 1, max: 120}));
  if (ent.includes("metodo"))
    linha2.append(
      el("span", {text: "Método:"}),
      grupoOpcoes(
        [
          ["bootstrap", "Reamostragem"],
          ["normal", "Normal"],
        ],
        e.metodo,
        set("metodo"),
      ),
    );
  if (ent.includes("limites")) {
    linha2.append(qlNumero("Peso mínimo (%)", e.min, set("min"), {min: 0, max: 50}));
    linha2.append(qlNumero("Peso máximo (%)", e.max, set("max"), {min: 5, max: 100}));
  }
  if (linha2.childNodes.length) box.append(linha2);
  if (ent.includes("pesos") || ent.includes("choques")) {
    const k = ent.includes("pesos") ? "pesos" : "choques",
      lista = k === "pesos" ? e.series : e.xs,
      l3 = el("div", {class: "atalhos"}, el("span", {text: k === "pesos" ? "Pesos (%):" : "Choques:"}));
    e[k] = e[k] || {};
    lista.forEach((id) =>
      l3.append(
        qlNumero(
          k === "pesos" ? qlNome(id) : `${qlNome(id)} (${qlUnid(id, (e.tr || {})[id] && e.tr[id] !== "auto" ? e.tr[id] : qlAuto(id))})`,
          e[k][id] || 0,
          (v) => {
            e[k][id] = v;
            e.estudo = null;
            rodar();
          },
          {min: k === "pesos" ? 0 : -1000, max: 1000, passo: k === "pesos" ? 1 : 0.5},
        ),
      ),
    );
    box.append(l3);
  }
  if (ent.includes("tr")) {
    const ids = [
        ...new Set([e.y, e.x, e.s1, ...(e.xs || []), ...(e.series || [])].filter((id) => qlS(id) && qlS(id).natureza !== "categoria")),
      ],
      l4 = el("div", {class: "atalhos ql-tr"}, el("span", {text: "Transformação:"}));
    e.tr = e.tr || {};
    ids.forEach((id) => {
      const sel = el(
        "select",
        {"aria-label": "Transformação de " + qlNome(id)},
        (QLC.transformacoes || []).map((t) =>
          el("option", {
            value: t.id,
            text:
              t.id === "auto" ? `Automática (${(QLC.transformacoes.find((x) => x.id === qlAuto(id)) || {}).nome || qlAuto(id)})` : t.nome,
          }),
        ),
      );
      sel.value = e.tr[id] || "auto";
      sel.onchange = () => {
        e.tr[id] = sel.value;
        e.estudo = null;
        qlControles(box, rodar);
        rodar();
      };
      l4.append(el("label", {class: "controle"}, qlNome(id), sel));
    });
    box.append(l4);
  }
  const de = el("input", {type: "date", value: e.de || "", "aria-label": "Início do período"}),
    ate = el("input", {type: "date", value: e.ate || "", "aria-label": "Fim do período"});
  de.onchange = () => {
    e.de = de.value;
    e.estudo = null;
    rodar();
  };
  ate.onchange = () => {
    e.ate = ate.value;
    e.estudo = null;
    rodar();
  };
  if (e.f !== "estresse")
    box.append(
      el(
        "div",
        {class: "atalhos"},
        el("span", {text: "Período (vazio = todo o histórico):"}),
        el("label", {class: "controle"}, "De", de),
        el("label", {class: "controle"}, "até", ate),
      ),
    );
}
function qlEscolherFerramenta(id, estudo) {
  const base = JSON.parse(JSON.stringify(QL_PADRAO[id] || {}));
  Object.keys(QL_EST).forEach((k) => delete QL_EST[k]);
  Object.assign(QL_EST, {f: id, de: "", ate: "", tr: {}, estudo: null}, base);
  if (estudo) {
    const p = estudo.parametros || {};
    QL_EST.estudo = estudo.id;
    if (p.y) QL_EST.y = p.y;
    if (p.x) {
      if (Array.isArray(p.x)) QL_EST.xs = p.x;
      else QL_EST.x = p.x;
    }
    if (p.series) QL_EST.series = p.series;
    if (p.serie) QL_EST.s1 = p.serie;
    ["freq", "maxdef", "regime", "antes", "depois", "estim", "evento", "min", "max", "pesos"].forEach((k) => {
      if (p[k] != null) QL_EST[k] = p[k];
    });
    if (p.nw) QL_EST.nw = true;
    if (p.transf) QL_EST.tr = {...p.transf};
  }
}
function qlSanear(obj) {
  // configuração vinda do endereço: só aceita ferramentas e séries conhecidas
  if (!obj || !QL_PADRAO[obj.f]) return false;
  const conhece = (id) => typeof id === "string" && !!qlS(id);
  qlEscolherFerramenta(obj.f);
  ["x", "y", "s1", "caixa", "regime"].forEach((k) => {
    if (conhece(obj[k])) QL_EST[k] = obj[k];
  });
  ["xs", "series"].forEach((k) => {
    if (Array.isArray(obj[k]) && obj[k].length && obj[k].every(conhece)) QL_EST[k] = obj[k].slice(0, 10);
  });
  ["freq"].forEach((k) => {
    if (["D", "W", "M"].includes(obj[k])) QL_EST[k] = obj[k];
  });
  ["janela", "maxdef", "nivel", "custo", "antes", "depois", "estim", "horizonte", "min", "max"].forEach((k) => {
    if (Number.isFinite(+obj[k]) && obj[k] !== "") QL_EST[k] = +obj[k];
  });
  ["regra", "metodo", "evento"].forEach((k) => {
    if (typeof obj[k] === "string" && /^[a-z_]{2,20}$/.test(obj[k])) QL_EST[k] = obj[k];
  });
  if (typeof obj.nw === "boolean") QL_EST.nw = obj.nw;
  ["de", "ate"].forEach((k) => {
    if (typeof obj[k] === "string" && /^(\d{4}-\d{2}-\d{2})?$/.test(obj[k])) QL_EST[k] = obj[k];
  });
  ["tr", "pesos", "choques"].forEach((k) => {
    if (obj[k] && typeof obj[k] === "object")
      QL_EST[k] = Object.fromEntries(
        Object.entries(obj[k])
          .filter(([id, v]) => conhece(id) && (k === "tr" ? /^[a-z_0-9]{1,8}$/.test(v) : Number.isFinite(+v)))
          .map(([id, v]) => [id, k === "tr" ? v : +v]),
      );
  });
  return true;
}
function qlTutorial(box, f) {
  const t = f.tutorial || {},
    rot = [
      ["definicao", "O que mede"],
      ["formula", "Fórmula"],
      ["exemplo", "Exemplo numérico"],
      ["aplicacao", "Aplicação prática"],
      ["hipoteses", "Hipóteses"],
      ["interpretacao", "Como interpretar"],
      ["limitacoes", "Limitações"],
      ["erros_comuns", "Erros comuns"],
    ];
  box.replaceChildren(
    el(
      "details",
      {class: "explica ql-tut"},
      el("summary", {}, el("i", {"data-lucide": "graduation-cap"}), `Tutorial: ${f.nome}`),
      ...rot.filter(([k]) => t[k]).map(([k, r]) => el("p", {}, el("b", {text: r + ": "}), t[k])),
    ),
  );
}
function qlCSV(linhasT) {
  return linhasT
    .map((r) =>
      r
        .map((v) => {
          const s = String(v == null ? "" : v);
          return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(";"),
    )
    .join("\n");
}
