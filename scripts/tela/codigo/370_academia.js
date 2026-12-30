// ================================================================ Macro Academy (etapa 14)
// Trilhas, aulas, laboratórios e estudos de caso. O conteúdo vem de config/academia/ (conferido em testes/test_academia.py);
// os gráficos com dados usam a base do Quant Lab (docs/quantlab.json), baixada só quando uma aula, laboratório ou caso abre.
// O progresso fica só neste navegador (localStorage), sem login e sem envio para servidor.
const ACC = (D && D.ac) || {};
const AC_CHAVE = "academia_v1";
const AC_NIVEIS = {essencial: "Essencial", analista: "Analista", avancado: "Avançado"};
const AC_TIPO_FORMULA = {
  definicao: "Definição",
  identidade: "Identidade contábil",
  modelo: "Modelo teórico",
  empirica: "Relação empírica",
  convencao: "Convenção de mercado",
};
function acLer() {
  try {
    const j = JSON.parse(localStorage.getItem(AC_CHAVE) || "{}");
    return {lidas: j.lidas || {}, resp: j.resp || {}};
  } catch (e) {
    return {lidas: {}, resp: {}};
  }
}
let AC_ST = acLer();
function acGravar() {
  try {
    localStorage.setItem(AC_CHAVE, JSON.stringify({v: 1, ...AC_ST}));
  } catch (e) {
    /* sem armazenamento: o progresso vale só nesta visita */
  }
}
const acAulas = () => ACC.aulas || [];
const acAula = (id) => acAulas().find((a) => a.id === id) || null;
const acTrilha = (id) => (ACC.trilhas || []).find((t) => t.id === id) || {id, nome: id};
const acLabCfg = (id) => (ACC.laboratorios || []).find((l) => l.id === id) || null;
const acCaso = (id) => (ACC.casos || []).find((c) => c.id === id) || null;
const acParam = (k) => new URLSearchParams(location.search).get(k);
const acN = (v, d = 2) => (v == null || !isFinite(v) ? "–" : L.format(`,.${d}f`)(v));
const acPct = (v, d = 2) => acN(v, d) + "%";
const acChave = (a, i) => a + ":" + i;
function acHref(visao, params) {
  const q = new URLSearchParams(params || {}).toString();
  return (ARQUIVO[visao] || "academia.html") + (q ? "?" + q : "") + "#" + visao;
}
function acIr(visao, params) {
  if (ARQUIVO[visao] !== arquivoAtual) {
    location.href = acHref(visao, params);
    return;
  }
  const u = new URL(location.href);
  ["aula", "lab", "caso"].forEach((k) => u.searchParams.delete(k));
  Object.entries(params || {}).forEach(([k, v]) => u.searchParams.set(k, v));
  u.hash = visao;
  history.pushState(null, "", u.toString());
  if (visao !== base) {
    base = visao;
    selBase.value = visao;
    montarDatas();
  }
  render();
  window.scrollTo({top: 0});
}
function acLink(texto, visao, params, cls) {
  const a = el("a", {href: acHref(visao, params), class: cls || "ac-link", text: texto});
  if (ARQUIVO[visao] === arquivoAtual)
    a.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      acIr(visao, params);
    };
  return a;
}
addEventListener("popstate", () => {
  if (PAG !== "academia") return;
  const b = location.hash.replace("#", "");
  if (!VISOES[b]) return;
  if (b !== base) {
    base = b;
    selBase.value = b;
    montarDatas();
  }
  render();
});
function acSituacao(a) {
  const n = (a.exercicios || []).length;
  let ok = 0,
    feitos = 0;
  (a.exercicios || []).forEach((_, i) => {
    const r = AC_ST.resp[acChave(a.id, i)];
    if (r) {
      feitos++;
      if (r.ok) ok++;
    }
  });
  return {lida: !!AC_ST.lidas[a.id], n, ok, feitos};
}
function acTexto(pai, txt, tag = "p") {
  (Array.isArray(txt) ? txt : [txt]).filter(Boolean).forEach((t) => pai.appendChild(el(tag, {class: "ac-texto", text: t})));
}

// ---------------------------------------------------------------- séries da base (mensais) para os gráficos das aulas e casos
function acSerie(id) {
  const s = qlS(id);
  if (!s) return null;
  const eixo = QLB.eixos[s.freq],
    ds = [],
    vs = [];
  s.v.forEach((v, i) => {
    if (v != null) {
      ds.push(eixo[i]);
      vs.push(v);
    }
  });
  const r = s.freq === "D" ? QL.reamostrar(ds, vs, "M") : {datas: ds.map((d) => d.slice(0, 7)), valores: vs};
  return {s, datas: r.datas, valores: r.valores};
}
const acMesMais = (k, n) => {
  const [a, m] = k.split("-").map(Number),
    t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
function acTransformar(x, tr) {
  if (!tr || tr === "nivel") return x;
  const mapa = new Map(x.datas.map((k, i) => [k, x.valores[i]]));
  const vals = x.datas.map((k, i) => {
    const v0 = mapa.get(acMesMais(k, -12)),
      v = x.valores[i];
    if (v0 == null || v == null) return null;
    return tr === "var12" ? (v0 ? (v / v0 - 1) * 100 : null) : v - v0;
  });
  return {...x, valores: vals};
}
function acFonteNota(ids) {
  // a fonte pode já dizer "fonte não oficial" e a nota pode terminar em ponto: o texto final não repete nenhum dos dois
  const semPonto = (t) =>
    String(t || "")
      .trim()
      .replace(/[.\s]+$/, "");
  const itens = ids
    .map((id) => qlS(id))
    .filter(Boolean)
    .map((s) => {
      const fonte = s.fonte + (s.oficial || /não oficial/i.test(s.fonte) ? "" : " (fonte não oficial)");
      return `${s.nome}: ${fonte}, ${s.nota ? semPonto(s.unidade) + ". " + semPonto(s.nota) : s.unidade}`;
    });
  return itens.length ? "Fonte: " + semPonto(itens.join(" · ")) : "";
}
// Séries que não cabem no mesmo eixo (unidade diferente, ou tamanho mais de 8 vezes maior) vão para painéis separados, com o mesmo período:
// juntas, a menor virava uma reta colada no zero (dólar de R$ 5 ao lado do Ibovespa de 180 mil pontos)
const acUnidade = (u) => (/^(%(?! do PIB)|p\.p\.)/.test(u) ? "%" : u.startsWith("índice (0") ? "índice (0" : u);
function acPaineis(ss) {
  const ps = [];
  ss.forEach((x) => {
    x.max = d3.max(x.pts, (q) => Math.abs(q.y));
    const p = ps.find((q) => q[0].un === x.un && q.every((o) => Math.max(o.max, x.max) <= 8 * Math.min(o.max, x.max)));
    if (p) p.push(x);
    else ps.push([x]);
  });
  return ps;
}
function acGraficoSeries(box, g) {
  const area = el("div"),
    nota = el("p", {class: "nota ac-fonte"});
  box.append(area, nota);
  area.appendChild(el("p", {class: "nota", text: "Carregando os dados…"}));
  qlCarregar()
    .then(() => {
      const ss = [],
        desde = g.desde || "2000-01"; // sem data na aula, começa em 2000: a inflação de 1995 achatava todo o resto
      (g.series || []).forEach((id, i) => {
        const tr = (g.tr || {})[id];
        let x = acSerie(id);
        if (!x) return;
        if (tr === "var12") x = acTransformar(x, tr);
        const pts = [];
        x.datas.forEach((k, t) => {
          if (k >= desde.slice(0, 7) && (!g.ate || k <= g.ate) && x.valores[t] != null) pts.push({x: qlData(k), y: x.valores[t]});
        });
        if (!pts.length) return;
        ss.push({
          id,
          nome:
            (g.nomes || {})[id] || x.s.nome + (tr === "var12" ? " (variação em 12 meses, %)" : tr === "base100" ? " (início = 100)" : ""),
          ...estilo(i),
          pts,
          un: tr === "var12" ? "%" : tr === "base100" ? tr : acUnidade(x.s.unidade),
        });
      });
      if (!ss.length) {
        area.replaceChildren();
        vazio(area, "Esta série não está disponível nesta geração do site.");
        return;
      }
      // base 100 no primeiro mês em que todas as séries comparadas existem
      const b100 = ss.filter((x) => x.un === "base100"),
        ini = d3.max(b100, (x) => x.pts[0].x);
      b100.forEach((x) => {
        x.pts = x.pts.filter((q) => q.x >= ini);
        const v0 = x.pts[0].y;
        x.pts = x.pts.map((q) => ({x: q.x, y: (q.y / v0) * 100}));
      });
      const ps = acPaineis(ss),
        xDom = d3.extent(
          ss.flatMap((x) => x.pts),
          (q) => q.x,
        );
      area.replaceChildren();
      ps.forEach((p) => {
        legenda(
          area,
          p.map((x) => [x.nome, x]),
        );
        const gr = el("div", {class: "grafico"});
        area.appendChild(gr);
        linhas(gr, {
          series: p,
          xDom,
          _mr: ps.length > 1 ? 40 : 0,
          fx: (d) => d3.utcFormat("%Y")(d),
          fy: (v) => L.format(",.2~f")(v),
          aria: (g.titulo || "") + (ps.length > 1 ? ": " + p.map((x) => x.nome).join(", ") : ""),
          zero: true,
          marcos: false,
          variacao: false,
          H: ps.length > 1 ? 200 : 300,
          tituloTip: (xv) => fMesAnoT(new Date(xv)),
        });
      });
      nota.textContent =
        acFonteNota(ss.map((x) => x.id)) +
        ". Valores mensais (último dado de cada mês nas séries diárias)." +
        (ps.length > 1 ? " Séries de unidades ou tamanhos diferentes aparecem em gráficos separados, com o mesmo período." : "");
    })
    .catch((err) => {
      console.error(err);
      area.replaceChildren();
      vazio(area, "Não foi possível carregar os dados (" + err.message + ").");
    });
}

// ---------------------------------------------------------------- exercícios
function acExercicios(box, a) {
  (a.exercicios || []).forEach((ex, i) => {
    const k = acChave(a.id, i),
      fb = el("div", {class: "ac-fb", "aria-live": "polite"});
    const cartao = el("div", {class: "ac-ex"}, el("p", {class: "ac-perg"}, el("b", {text: `Exercício ${i + 1}. `}), ex.pergunta));
    const registrar = (certo) => {
      const r = AC_ST.resp[k] || {tent: 0, erros: 0};
      r.tent++;
      if (!certo) r.erros++;
      r.ok = certo;
      r.em = new Date().toISOString().slice(0, 10);
      AC_ST.resp[k] = r;
      acGravar();
    };
    if (ex.tipo === "multipla") {
      const ops = el("div", {class: "ac-ops", role: "group", "aria-label": "Alternativas"});
      ex.opcoes.forEach((op, j) => {
        const b = el("button", {type: "button", class: "opcao ac-op", text: op});
        b.onclick = () => {
          const certo = j === ex.certa;
          registrar(certo);
          ops.querySelectorAll("button").forEach((x, jj) => {
            x.classList.toggle("certa", jj === ex.certa && certo);
            x.classList.toggle("errada", jj === j && !certo);
            x.setAttribute("aria-pressed", jj === j ? "true" : "false");
          });
          fb.replaceChildren(
            el("p", {class: certo ? "ac-ok" : "ac-erro", text: certo ? "Certo." : "Não é essa."}),
            el("p", {class: "ac-texto", text: (ex.explicacoes || [])[j] || ""}),
          );
          if (!certo)
            fb.appendChild(el("p", {class: "nota", text: "Tente de novo: a explicação acima diz o que está errado nesta alternativa."}));
          else if (ex.explicacao) fb.appendChild(el("p", {class: "ac-texto", text: ex.explicacao}));
        };
        ops.appendChild(b);
      });
      cartao.append(ops, fb);
    } else {
      const inp = el("input", {
        type: "text",
        inputmode: "decimal",
        class: "ac-resp",
        "aria-label": "Sua resposta" + (ex.unidade ? " em " + ex.unidade : ""),
      });
      const b = el("button", {type: "button", class: "opcao", text: "Conferir"}),
        ver = el("button", {type: "button", class: "opcao", text: "Ver solução"});
      const conferir = () => {
        const v = parseFloat(
          String(inp.value)
            .replace(/\s/g, "")
            .replace(/\.(?=\d{3}(\D|$))/g, "")
            .replace(",", "."),
        );
        if (!isFinite(v)) {
          fb.replaceChildren(el("p", {class: "nota", text: "Digite um número (use vírgula ou ponto para decimais)."}));
          return;
        }
        const certo = Math.abs(v - ex.resposta) <= (ex.tolerancia || 0);
        registrar(certo);
        fb.replaceChildren(
          el("p", {
            class: certo ? "ac-ok" : "ac-erro",
            text: certo
              ? `Certo: ${acN(ex.resposta, ex.casas ?? 2)}${ex.unidade ? " " + ex.unidade : ""}.`
              : "Ainda não. " + (ex.dica || "Revise o exemplo numérico da aula."),
          }),
        );
        if (certo) fb.appendChild(el("p", {class: "ac-texto", text: ex.explicacao}));
      };
      b.onclick = conferir;
      inp.onkeydown = (e) => {
        if (e.key === "Enter") conferir();
      };
      ver.onclick = () =>
        fb.replaceChildren(
          el(
            "p",
            {class: "ac-texto"},
            el("b", {text: `Resposta: ${acN(ex.resposta, ex.casas ?? 2)}${ex.unidade ? " " + ex.unidade : ""}. `}),
            ex.explicacao,
          ),
        );
      cartao.append(
        el("div", {class: "atalhos"}, el("label", {class: "controle"}, "Resposta" + (ex.unidade ? ` (${ex.unidade})` : ""), inp), b, ver),
        fb,
      );
    }
    const r = AC_ST.resp[k];
    if (r)
      cartao.appendChild(
        el("p", {
          class: "nota ac-hist",
          text: `Você já respondeu ${r.tent} ${r.tent === 1 ? "vez" : "vezes"}; última resposta ${r.ok ? "certa" : "errada"}.`,
        }),
      );
    box.appendChild(cartao);
  });
}

// ---------------------------------------------------------------- áudio da aula (leitura em voz alta do navegador, sem arquivo nem servidor)
function acOuvir(s, a) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
  try {
    speechSynthesis.cancel();
  } catch (_) {}
  const partes = [
    a.titulo + ".",
    "Objetivo: " + a.objetivo,
    ...(a.introducao || []),
    ...(a.conceitos || []).map((c) => c.termo + ": " + c.def + "."),
    "Na prática.",
    ...(a.aplicacao || []),
    "Limitações.",
    ...(a.limitacoes || []),
  ];
  if (a.analise)
    partes.push("Como analisar de verdade.", ...(a.analise.checklist || []), "Sinais de alerta.", ...(a.analise.alertas || []));
  const frases =
    partes
      .join(" ")
      .replace(/\s+/g, " ")
      .match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  const b = el(
    "button",
    {type: "button", class: "opcao ac-ouvir", "aria-pressed": "false"},
    el("i", {"data-lucide": "volume-2"}),
    el("span", {text: "Ouvir a aula"}),
  );
  const nota = el("span", {class: "nota", text: "Leitura em voz alta pelo próprio navegador (voz em português, quando instalada)."});
  let tocando = false;
  const parar = () => {
    tocando = false;
    try {
      speechSynthesis.cancel();
    } catch (_) {}
    b.setAttribute("aria-pressed", "false");
    b.lastChild.textContent = "Ouvir a aula";
  };
  b.onclick = () => {
    if (tocando) {
      parar();
      return;
    }
    tocando = true;
    b.setAttribute("aria-pressed", "true");
    b.lastChild.textContent = "Parar a leitura";
    const voz =
      (speechSynthesis.getVoices() || []).find((v) => /^pt(-|_)BR/i.test(v.lang)) ||
      (speechSynthesis.getVoices() || []).find((v) => /^pt/i.test(v.lang));
    frases.forEach((f, i) => {
      const u = new SpeechSynthesisUtterance(f.trim());
      u.lang = "pt-BR";
      if (voz) u.voice = voz;
      u.rate = 1;
      if (i === frases.length - 1) u.onend = parar;
      speechSynthesis.speak(u);
    });
  };
  s.appendChild(el("div", {class: "atalhos ac-audio"}, b, nota));
}

// ---------------------------------------------------------------- aula
// Conteúdo completo da aula: texto longo em academia_completo.json, buscado só quando a pessoa abre o bloco (18/12/2026).
let AC_COMPLETO = null;
function acCompleto(s, a) {
  if (!a.completo_min) return;
  const corpo = el("div", {class: "ac-completo"});
  const d = recolhe(`Ler o conteúdo completo · cerca de ${a.completo_min} min`, corpo);
  d.classList.add("ac-completo-bloco");
  const desenhar = (C) => {
    corpo.replaceChildren();
    const secs = C && C[a.id];
    if (!secs) {
      corpo.appendChild(
        el("p", {class: "ac-texto", text: "Não foi possível carregar o conteúdo completo agora. Tente abrir de novo em instantes."}),
      );
      AC_COMPLETO = null;
      return;
    }
    secs.forEach((x) => {
      corpo.appendChild(el("h4", {text: x.titulo}));
      acTexto(corpo, x.paragrafos);
    });
    corpo.appendChild(el("p", {class: "ac-texto ac-completo-fim", text: "Material educativo. Não é recomendação de investimento."}));
  };
  d.addEventListener("toggle", () => {
    if (!d.open || corpo.dataset.ok) return;
    corpo.replaceChildren(el("p", {class: "ac-texto", text: "Carregando o conteúdo completo..."}));
    if (!AC_COMPLETO)
      AC_COMPLETO = fetch("academia_completo.json")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    AC_COMPLETO.then((C) => {
      desenhar(C);
      if (C && C[a.id]) corpo.dataset.ok = "1";
    });
  });
  s.appendChild(d);
}
function acDesenharAula(a) {
  const t = acTrilha(a.trilha),
    lista = acAulas().filter((x) => x.trilha === a.trilha),
    pos = lista.indexOf(a);
  const s = secao(a.titulo, `${t.nome} · nível ${AC_NIVEIS[a.nivel] || a.nivel}`);
  s.classList.add("ac-aula");
  s.appendChild(
    el(
      "nav",
      {class: "ac-trilha-nav", "aria-label": "Navegação da trilha"},
      acLink("Todas as trilhas", "academia"),
      " · ",
      acLink(t.nome, "academia", {trilha: t.id}),
      (() => {
        const m = (t.modulos || []).find((x) => x.aulas.includes(a.id));
        return m ? " · " + m.nome : "";
      })(),
    ),
  );
  s.appendChild(el("div", {class: "ac-objetivo"}, el("b", {text: "Objetivo: "}), a.objetivo));
  acOuvir(s, a);
  if (a.completo_min) s.appendChild(el("h3", {text: "Resumo"}));
  acTexto(s, a.introducao);
  acCompleto(s, a);
  if ((a.conceitos || []).length) {
    s.appendChild(el("h3", {text: "Conceitos"}));
    s.appendChild(
      el(
        "dl",
        {class: "ac-conceitos"},
        a.conceitos.flatMap((c) => [el("dt", {text: c.termo}), el("dd", {class: "ac-texto", text: c.def})]),
      ),
    );
  }
  if ((a.formulas || []).length) {
    const sf = secao(
      "Fórmulas – " + a.titulo,
      "O rótulo diz se é definição, identidade contábil, convenção de mercado, modelo teórico ou relação observada nos dados.",
    );
    a.formulas.forEach((f) =>
      sf.appendChild(
        el(
          "div",
          {class: "ac-formula"},
          el(
            "div",
            {class: "ac-f-top"},
            el("b", {text: f.nome}),
            el("span", {class: "ac-selo ac-" + f.tipo, text: AC_TIPO_FORMULA[f.tipo] || f.tipo}),
          ),
          el("pre", {text: f.expr}),
          f.onde ? el("p", {class: "ac-texto", text: f.onde}) : null,
        ),
      ),
    );
  }
  if (a.exemplo) {
    const se = secao("Exemplo numérico – " + a.titulo, a.exemplo.enunciado);
    se.appendChild(
      el(
        "ol",
        {class: "ac-passos"},
        (a.exemplo.passos || []).map((p) => el("li", {class: "ac-texto", text: p})),
      ),
    );
    if (a.exemplo.resultado) se.appendChild(el("div", {class: "leitura"}, el("b", {text: "Resultado: "}), a.exemplo.resultado));
  }
  if (a.grafico) {
    const g = a.grafico,
      sg = secao(
        (g.titulo || "Gráfico") + (g.tipo === "lab" ? "" : ""),
        g.tipo === "lab" ? "Simulação com valores que você escolhe (hipotéticos)." : "Dados públicos da base do site.",
      );
    if (g.tipo === "lab") acDesenharLab(sg, g.lab, true);
    else acGraficoSeries(sg, g);
    if (g.como_ler) explica(sg, g.como_ler, g.por_que || "");
  }
  (a.laboratorios || [])
    .filter((id) => !(a.grafico && a.grafico.lab === id))
    .forEach((id) => {
      const c = acLabCfg(id);
      if (!c) return;
      const sl = secao("Laboratório: " + c.nome, c.descricao);
      acDesenharLab(sl, id, true);
    });
  const sa = secao("Na prática – " + a.titulo, "Como o conceito aparece nas análises e nas decisões de investimento.");
  acTexto(sa, a.aplicacao);
  if ((a.links || []).length)
    sa.appendChild(
      el(
        "div",
        {class: "ac-links"},
        el("span", {text: "No site: "}),
        a.links.map((l) => acLink(l.rotulo, l.visao, l.params || null, "opcao ac-ir")),
      ),
    );
  const sl = secao("Limitações – " + a.titulo, "O que o conceito não diz e onde costuma levar a erro.");
  sl.appendChild(
    el(
      "ul",
      {class: "ac-lista"},
      (a.limitacoes || []).map((x) => el("li", {class: "ac-texto", text: x})),
    ),
  );
  if (a.analise && ((a.analise.checklist || []).length || (a.analise.alertas || []).length)) {
    const sv = secao(
      "Como analisar de verdade – " + a.titulo,
      "O roteiro que um analista experiente segue e os sinais de alerta que costumam aparecer antes dos problemas.",
    );
    if ((a.analise.checklist || []).length) {
      sv.appendChild(el("h3", {text: "Roteiro de análise"}));
      sv.appendChild(
        el(
          "ol",
          {class: "ac-lista ac-roteiro"},
          a.analise.checklist.map((x) => el("li", {class: "ac-texto", text: x})),
        ),
      );
    }
    if ((a.analise.alertas || []).length) {
      sv.appendChild(el("h3", {text: "Sinais de alerta"}));
      sv.appendChild(
        el(
          "ul",
          {class: "ac-lista ac-alertas"},
          a.analise.alertas.map((x) => el("li", {class: "ac-texto", text: x})),
        ),
      );
    }
  }
  const sx = secao("Exercícios – " + a.titulo, "Respostas e explicações aparecem na hora. O resultado fica salvo só neste navegador.");
  acExercicios(sx, a);
  const bLida = el("button", {
    type: "button",
    class: "opcao",
    text: AC_ST.lidas[a.id] ? "Aula marcada como lida" : "Marcar aula como lida",
  });
  bLida.setAttribute("aria-pressed", AC_ST.lidas[a.id] ? "true" : "false");
  bLida.onclick = () => {
    if (AC_ST.lidas[a.id]) delete AC_ST.lidas[a.id];
    else AC_ST.lidas[a.id] = new Date().toISOString().slice(0, 10);
    acGravar();
    bLida.textContent = AC_ST.lidas[a.id] ? "Aula marcada como lida" : "Marcar aula como lida";
    bLida.setAttribute("aria-pressed", AC_ST.lidas[a.id] ? "true" : "false");
  };
  sx.appendChild(
    el(
      "div",
      {class: "atalhos ac-nav"},
      bLida,
      pos > 0 ? acLink("← " + lista[pos - 1].titulo, "academia", {aula: lista[pos - 1].id}, "opcao") : null,
      pos < lista.length - 1 ? acLink(lista[pos + 1].titulo + " →", "academia", {aula: lista[pos + 1].id}, "opcao") : null,
    ),
  );
}

// Aulas de uma trilha, agrupadas nos módulos do curso (trilhas[].modulos). Com todas as trilhas na tela, cada módulo começa fechado.
function acListaAulas(aulas) {
  return el(
    "ol",
    {class: "ac-aulas"},
    aulas.map((x) => {
      const st = acSituacao(x);
      return el(
        "li",
        {class: st.lida ? "lida" : ""},
        acLink(x.titulo, "academia", {aula: x.id}),
        el("span", {class: "ac-nivel ac-n-" + x.nivel, text: AC_NIVEIS[x.nivel]}),
        st.lida ? el("span", {class: "ac-check", title: "Lida", text: "✓"}) : null,
        st.feitos ? el("small", {class: "nota", text: ` ${st.ok}/${st.n} exercícios certos`}) : null,
      );
    }),
  );
}
function acModulos(t, aulas, aberto) {
  const ms = t.modulos || [];
  if (!ms.length) return acListaAulas(aulas);
  return el(
    "div",
    {class: "ac-modulos"},
    ms.map((m) => {
      const as = aulas.filter((x) => m.aulas.includes(x.id));
      if (!as.length) return null;
      const lidas = as.filter((x) => AC_ST.lidas[x.id]).length;
      const d = recolhe(
        `${m.nome} · ${lidas ? lidas + "/" : ""}${as.length} ${as.length > 1 ? "aulas" : "aula"}${lidas ? " lidas" : ""}`,
        acListaAulas(as),
      );
      d.open = aberto;
      return d;
    }),
  );
}

// ---------------------------------------------------------------- página inicial da Academia
function visaoAcademia() {
  const idAula = acParam("aula"),
    a = idAula && acAula(idAula);
  if (!acAulas().length) {
    secao("Macro Academy", "").appendChild(el("p", {class: "nota", text: "O conteúdo da Academia não foi montado nesta geração do site."}));
    return;
  }
  if (a) {
    acDesenharAula(a);
    return;
  }
  const s = secao("Macro Academy – aprenda economia e investimentos com os dados do site", ACC.subtitulo || "");
  acTexto(s, ACC.introducao || []);
  const tot = acAulas().length,
    lidas = acAulas().filter((x) => AC_ST.lidas[x.id]).length;
  s.appendChild(
    el(
      "div",
      {class: "leitura"},
      el("b", {text: "Seu progresso: "}),
      `${lidas} de ${tot} aulas marcadas como lidas neste navegador. `,
      acLink("Ver progresso e revisão", "progresso"),
    ),
  );
  s.appendChild(el("p", {class: "q-aviso nota", role: "note"}, el("b", {text: "Aviso: "}), ACC.aviso || ""));
  const est = {nivel: "todos", q: "", trilha: acParam("trilha") || "todas"};
  const busca = el("input", {
    type: "search",
    class: "gl-busca",
    placeholder: "Procurar aula ou termo",
    "aria-label": "Procurar aula ou termo",
    autocomplete: "off",
  });
  const selT = el(
    "select",
    {"aria-label": "Trilha"},
    el("option", {value: "todas", text: "Todas as trilhas"}),
    (ACC.trilhas || []).map((t) => el("option", {value: t.id, text: t.nome})),
  );
  selT.value = (ACC.trilhas || []).some((t) => t.id === est.trilha) ? est.trilha : "todas";
  est.trilha = selT.value;
  const caixa = el("div", {class: "ac-trilhas"});
  s.append(
    el(
      "div",
      {class: "atalhos"},
      el("span", {text: "Nível:"}),
      grupoOpcoes([["todos", "Todos"], ...Object.entries(AC_NIVEIS)], "todos", (v) => {
        est.nivel = v;
        pintar();
      }),
    ),
    el("div", {class: "atalhos"}, el("label", {class: "controle"}, "Trilha", selT), busca),
    caixa,
  );
  selT.onchange = () => {
    est.trilha = selT.value;
    pintar();
  };
  busca.oninput = () => {
    est.q = busca.value.trim().toLowerCase();
    pintar();
  };
  function pintar() {
    caixa.replaceChildren();
    caixa.classList.toggle("uma", est.trilha !== "todas");
    (ACC.trilhas || [])
      .filter((t) => est.trilha === "todas" || t.id === est.trilha)
      .forEach((t) => {
        const aulas = acAulas().filter(
          (x) =>
            x.trilha === t.id &&
            (est.nivel === "todos" || x.nivel === est.nivel) &&
            (!est.q || (x.titulo + " " + (x.termos || []).join(" ") + " " + x.objetivo).toLowerCase().includes(est.q)),
        );
        if (!aulas.length) return;
        const todas = acAulas().filter((x) => x.trilha === t.id),
          feitas = todas.filter((x) => AC_ST.lidas[x.id]).length;
        caixa.appendChild(
          el(
            "div",
            {class: "ac-trilha"},
            el("h3", {}, el("i", {"data-lucide": t.icone || "book-open"}), t.nome, el("small", {text: ` ${feitas}/${todas.length} lidas`})),
            el("p", {class: "nota", text: t.descricao}),
            acModulos(t, aulas, est.trilha !== "todas" || est.nivel !== "todos" || !!est.q),
          ),
        );
      });
    if (!caixa.children.length) caixa.appendChild(el("p", {class: "vazio", text: "Nenhuma aula com esses filtros."}));
    icones();
  }
  pintar();
  const sl = secao(
    "Laboratórios interativos da Academia",
    "Simuladores para testar os conceitos mudando os números. Abra um para ver as fórmulas em ação.",
  );
  sl.appendChild(
    el(
      "div",
      {class: "ql-estudos"},
      (ACC.laboratorios || []).map((l) =>
        el(
          "div",
          {class: "ql-estudo"},
          el("h3", {text: l.nome}),
          el("p", {text: l.descricao}),
          acLink("Abrir", "laboratorios", {lab: l.id}, "opcao"),
        ),
      ),
    ),
  );
  const sc = secao("Estudos de caso históricos", "Episódios reais contados com o que se sabia em cada data e com os dados do site.");
  acGradeCasos(sc, ACC.casos || []);
  const sg = secao(
    "Glossário da Academia",
    "Os termos sublinhados nos textos do site abrem o glossário sem sair da página. Aqui, cada termo aponta para a aula que o explica.",
  );
  const gq = el("input", {
    type: "search",
    class: "gl-busca",
    placeholder: "Filtrar termos",
    "aria-label": "Filtrar termos do glossário da Academia",
    autocomplete: "off",
  });
  const gl = el("dl", {class: "gl-lista ac-gl"}),
    mapa = CAT.academia || {};
  const chaves = Object.keys(GLOSSARIO).sort((x, y) => x.localeCompare(y, "pt-BR"));
  const pintarG = () => {
    const f = gq.value.trim().toLowerCase();
    gl.replaceChildren(
      ...chaves
        .filter((k) => (!f || k.toLowerCase().includes(f) || GLOSSARIO[k].toLowerCase().includes(f)) && (f || mapa[k]))
        .slice(0, f ? 200 : 400)
        .flatMap((k) => [
          el("dt", {text: k}),
          el("dd", {}, GLOSSARIO[k], ...(mapa[k] || []).map(([id, tit]) => [" ", acLink("Aula: " + tit, "academia", {aula: id})])),
        ]),
    );
  };
  const gr = recolhe("Ver os termos", gl);
  gq.oninput = () => {
    pintarG();
    if (gq.value.trim()) gr.open = true;
  };
  sg.append(gq, gr);
  pintarG();
}
