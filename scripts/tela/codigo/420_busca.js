// ============================================================ busca no site
// Procura no texto da página aberta (inclusive em blocos fechados) e, pelo índice docs/busca.json gerado com o site, nas outras páginas.
const Busca = (() => {
  const painel = document.getElementById("busca"),
    q = document.getElementById("busca-q"),
    res = document.getElementById("busca-res"),
    btn = document.getElementById("btn-busca"),
    fechar = document.getElementById("busca-fechar");
  let indice = null,
    semIndice = false,
    pedido = null,
    origem = null,
    espera = 0;
  const NOMES = {
    cenario: "Resumo",
    monitor: "Resumo – monitor de mercado",
    quantlab: "Macro Academy – Quant Lab",
    conceitos: "Macro Academy – entenda o momento",
    bancoscentrais: "Brasil – bancos centrais",
    assistente: "Macro Academy – assistente de pesquisa",
    academia: "Macro Academy – trilhas e aulas",
    laboratorios: "Macro Academy – laboratórios",
    casos: "Macro Academy – estudos de caso",
    progresso: "Macro Academy – seu progresso",
    posicionamento: "Posicionamento",
    di1: "Juros – DI1",
    ntnb: "Juros – NTN-B e DAP",
    ettj: "Juros – curva ANBIMA",
    curva: "Juros – curva e ferramentas",
    credito: "Crédito privado – spread por rating",
    creditoprivado: "Juros – crédito privado",
    indices: "Juros – IMA e IDA",
    brasil: "Brasil",
    monetaria: "Brasil – política monetária",
    indicadores: "Brasil – indicadores próprios",
    atividade: "Atividade – câmbio, fluxos e setor externo",
    economia: "Atividade – inflação, atividade e emprego",
    global: "Global Macro – Estados Unidos",
    liquidez: "Liquidez global – bancos centrais, condições financeiras, fluxos e commodities",
    fiscal: "Fiscal",
    divida: "Fiscal – dívida, leilões e expectativas",
    exterior: "Exterior",
    bolsa: "Bolsa",
    graficos: "Bolsa – gráficos de mercado",
    aovivo: "Mercado agora – ao vivo",
    indicesglobais: "Bolsa – índices globais",
    politica: "Política",
  };
  // tira acentos sem mudar o tamanho do texto (para achar a posição do termo no original)
  const norm1 = (c) => {
    const n = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    return n.length === 1 ? n : c.toLowerCase().slice(0, 1) || " ";
  };
  const norm = (t) => Array.from(t || "", norm1).join("");
  const LIGA = new Set([
    "de",
    "da",
    "do",
    "das",
    "dos",
    "e",
    "o",
    "a",
    "os",
    "as",
    "em",
    "no",
    "na",
    "nos",
    "nas",
    "para",
    "por",
    "com",
    "um",
    "uma",
    "que",
    "se",
    "ao",
    "the",
    "of",
  ]);
  const termos = (t) => {
    const ts = norm(t)
        .split(/\s+/)
        .filter((x) => x.length >= 2),
      uteis = ts.filter((x) => !LIGA.has(x));
    return uteis.length ? uteis : ts;
  };
  const temTodos = (txt, ts) => ts.every((x) => txt.includes(x));
  function trecho(txt, ts, n = 150) {
    const N = norm(txt);
    let i = N.indexOf(ts[0]);
    if (i < 0) i = 0;
    const ini = Math.max(0, i - 50),
      fim = Math.min(txt.length, ini + n);
    const pedaco = txt.slice(ini, fim),
      np = N.slice(ini, fim),
      frag = document.createDocumentFragment();
    let pos = 0;
    const marcas = [];
    ts.forEach((x) => {
      let k = np.indexOf(x);
      while (k >= 0) {
        marcas.push([k, k + x.length]);
        k = np.indexOf(x, k + x.length);
      }
    });
    marcas
      .sort((a, b) => a[0] - b[0])
      .forEach(([a, b]) => {
        if (a < pos) return;
        frag.append(pedaco.slice(pos, a), el("mark", {text: pedaco.slice(a, b)}));
        pos = b;
      });
    frag.append(pedaco.slice(pos) + (fim < txt.length ? "…" : ""));
    if (ini > 0) frag.prepend("…");
    return frag;
  }
  // título de um bloco da página
  function tituloDe(u) {
    if (u.matches("details.evento")) return u.querySelector(".ev-tit span")?.textContent || "Evento";
    const sec = u.closest("section.bloco, .kpis"),
      h = sec?.querySelector("h2");
    let t = h
      ? h.firstElementChild && h.firstElementChild.tagName === "SPAN"
        ? h.firstElementChild.textContent
        : h.textContent
      : u.matches(".frase")
        ? "Em resumo"
        : "";
    if (u.matches(".tema")) {
      const nm = u.querySelector(".nome")?.textContent;
      if (nm) t = (t ? t + " – " : "") + nm;
    }
    const ev = u.closest("details.evento");
    if (ev && ev !== u) t = ev.querySelector(".ev-tit span")?.textContent || t;
    return (t || "Sem título").trim();
  }
  const UNID = "details.evento, .tema, .regiao-num > div, li, tr, details.explica, .frase, p, section.bloco, .kpis";
  function naPagina(ts) {
    const vistos = new Map(),
      w = document.createTreeWalker(conteudo, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (n.parentElement.closest("script,style,svg,.ticker") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const u = n.parentElement.closest(UNID);
      if (!u || vistos.has(u)) continue;
      const txt = u.textContent.replace(/\s+/g, " ").trim();
      if (temTodos(norm(txt), ts)) vistos.set(u, txt);
    }
    // um bloco grande que só repete o que já está num item menor não entra
    const lista = [...vistos.keys()].filter((u) => ![...vistos.keys()].some((o) => o !== u && u.contains(o)));
    const porTitulo = {}; // no máximo 2 trechos do mesmo bloco, para a lista não repetir o mesmo título
    return lista
      .map((u) => ({u, t: tituloDe(u), txt: vistos.get(u)}))
      .filter((r) => (porTitulo[r.t] = (porTitulo[r.t] || 0) + 1) <= 2)
      .slice(0, 40);
  }
  function carregarIndice() {
    if (pedido) return pedido;
    // sem o índice, indice fica null e o próximo uso da busca tenta de novo
    pedido = fetch("busca.json", {cache: "no-cache"})
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((j) => {
        indice = Array.isArray(j) ? j : null;
        semIndice = !indice;
        if (semIndice) pedido = null;
      });
    return pedido;
  }
  function item(conteudoItem, acao, href) {
    const b = href ? el("a", {class: "busca-item", href}) : el("button", {type: "button", class: "busca-item"});
    b.append(...conteudoItem);
    if (acao) b.onclick = acao;
    return b;
  }
  function mostrar() {
    const texto = q.value.trim(),
      ts = termos(texto);
    limparMarcas();
    if (!ts.length) {
      res.replaceChildren();
      return;
    }
    const locais = naPagina(ts);
    const outros = (indice || [])
      .filter((x) => !(x.a === arquivoAtual && x.v === base) && temTodos(x.x, ts))
      .sort((a, b) => !!b.l - !!a.l)
      .slice(0, 15); // l: endereço próprio (gráfico de um ativo), vem primeiro
    const blocos = [];
    if (locais.length) {
      blocos.push(el("div", {class: "busca-grupo", text: `Nesta página (${locais.length}${locais.length === 40 ? "+" : ""})`}));
      locais.forEach((r) =>
        blocos.push(
          item([el("span", {class: "bt", text: r.t}), el("span", {class: "bs"}, trecho(r.txt, ts))], () => {
            fecharPainel(false);
            ir(r.u, ts);
          }),
        ),
      );
    }
    if (outros.length) {
      blocos.push(el("div", {class: "busca-grupo", text: "Em outras páginas"}));
      outros.forEach((x) =>
        blocos.push(
          item(
            [
              el("span", {class: "bt"}, x.t, el("span", {class: "bl", text: NOMES[x.v] || x.v})),
              x.s ? el("span", {class: "bs"}, trecho(x.s, ts, 140)) : null,
            ],
            null,
            x.l || `${x.a}?ir=${encodeURIComponent(x.t)}&q=${encodeURIComponent(texto)}#${x.v}`,
          ),
        ),
      );
    }
    if (!blocos.length) {
      const limpar = el("button", {type: "button", text: "Limpar busca"});
      limpar.onclick = () => {
        q.value = "";
        mostrar();
        q.focus();
      };
      blocos.push(
        el(
          "div",
          {class: "busca-vazio"},
          el("b", {text: semIndice ? `Nada nesta página para “${texto}”` : `Nada encontrado para “${texto}”`}),
          el("p", {
            text: semIndice
              ? "As outras páginas não foram consultadas: a lista delas não carregou. Confira a conexão e busque de novo."
              : indice === null
                ? "Ainda carregando o índice das outras páginas. Tente de novo em instantes ou use um termo mais curto."
                : "Tente outra palavra, um termo mais curto ou sem acento.",
          }),
          limpar,
        ),
      );
    }
    if (semIndice && locais.length)
      blocos.push(
        el("p", {class: "sub", style: "margin:8px 12px", text: "Só esta página foi consultada: a lista das outras não carregou."}),
      );
    res.replaceChildren(...blocos);
  }
  function limparMarcas() {
    try {
      CSS.highlights?.delete("busca");
    } catch (e) {
      /* navegador sem suporte */
    }
  }
  function marcar(raiz, ts) {
    if (!window.Highlight || !CSS.highlights) return;
    const faixas = [],
      w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const N = norm(n.data);
      ts.forEach((x) => {
        let k = N.indexOf(x);
        while (k >= 0) {
          const r = new Range();
          r.setStart(n, k);
          r.setEnd(n, k + x.length);
          faixas.push(r);
          k = N.indexOf(x, k + x.length);
        }
      });
    }
    try {
      CSS.highlights.set("busca", new Highlight(...faixas));
    } catch (e) {
      /* segue sem destaque */
    }
  }
  // leva até o bloco: abre o que estiver fechado, rola e destaca
  function ir(u, ts) {
    for (let p = u; p; p = p.parentElement) if (p.tagName === "DETAILS") p.open = true;
    const alvo = u;
    abrirParteDe(alvo);
    const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches,
      topo = topoFixo() + 24;
    scrollTo({top: alvo.getBoundingClientRect().top + scrollY - topo, behavior: reduz ? "auto" : "smooth"});
    document.querySelectorAll(".busca-alvo").forEach((x) => x.classList.remove("busca-alvo"));
    alvo.classList.add("busca-alvo");
    setTimeout(() => alvo.classList.remove("busca-alvo"), 2600);
    marcar(alvo, ts);
  }
  function abrir() {
    if (!painel.hidden) {
      q.focus();
      q.select();
      return;
    }
    origem = document.activeElement;
    painel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    icones();
    q.focus();
    q.select();
    carregarIndice().then(() => {
      if (!painel.hidden && q.value.trim()) mostrar();
    });
    if (q.value.trim()) mostrar();
  }
  function fecharPainel(devolverFoco = true) {
    if (painel.hidden) return;
    painel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (devolverFoco) (origem && origem !== document.body && document.contains(origem) ? origem : btn).focus();
  }
  btn.onclick = () => (painel.hidden ? abrir() : fecharPainel());
  fechar.onclick = () => fecharPainel();
  q.addEventListener("input", () => {
    clearTimeout(espera);
    espera = setTimeout(mostrar, 120);
  });
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "Enter") {
      const p = res.querySelector(".busca-item");
      if (p) {
        e.preventDefault();
        if (e.key === "Enter") p.click();
        else p.focus();
      }
    }
  });
  res.addEventListener("keydown", (e) => {
    const its = [...res.querySelectorAll(".busca-item")],
      i = its.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      (its[i + 1] || its[i]).focus();
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      (i ? its[i - 1] : q).focus();
    }
  });
  document.addEventListener("keydown", (e) => {
    const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !digitando)) {
      e.preventDefault();
      abrir();
    } else if (e.key === "Escape" && !painel.hidden) {
      e.preventDefault();
      fecharPainel();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!painel.hidden && !painel.contains(e.target) && !btn.contains(e.target)) fecharPainel(false);
  });
  // chegada por um resultado de outra página: ?ir=<título do bloco>&q=<termos>
  function chegada() {
    let pr;
    try {
      pr = new URLSearchParams(location.search);
    } catch (e) {
      return;
    }
    const tit = pr.get("ir"),
      ts = termos(pr.get("q") || "");
    if (!tit) return;
    const T = norm(tit).trim();
    const cand =
      [...conteudo.querySelectorAll("details.evento, section.bloco, .kpis")].find((u) => norm(tituloDe(u)).trim() === T) ||
      [...conteudo.querySelectorAll("details.evento, section.bloco, .kpis")].find((u) =>
        norm(tituloDe(u)).trim().startsWith(T.slice(0, 30)),
      );
    if (cand) setTimeout(() => ir(cand, ts.length ? ts : termos(tit)), 350);
    q.value = pr.get("q") || "";
  }
  return {chegada};
})();
selBase.value = base;
selBase.onchange = () => {
  if (ARQUIVO[selBase.value] !== arquivoAtual) {
    location.href = ARQUIVO[selBase.value] + "#" + selBase.value;
    return;
  }
  base = selBase.value;
  try {
    history.replaceState(null, "", "#" + base);
  } catch (e) {
    /* visualizadores que bloqueiam o histórico */
  }
  montarDatas();
  render();
};
selData.onchange = () => {
  dataSel = selData.value;
  render();
};
window.addEventListener("hashchange", () => {
  const b = ALIAS[location.hash.replace("#", "")] || location.hash.replace("#", "");
  if (ARQUIVO[b] && ARQUIVO[b] !== arquivoAtual) {
    location.href = ARQUIVO[b] + "#" + b;
    return;
  }
  if (VISOES[b] && b !== base) {
    base = b;
    selBase.value = b;
    montarDatas();
    render();
  }
});
(function () {
  const b = document.getElementById("btn-tema");
  const pinta = () => {
    const e = ESCURO();
    b.setAttribute("aria-pressed", e ? "true" : "false");
    b.innerHTML = `<i data-lucide="${e ? "sun" : "moon"}"></i><span class="txt">${e ? "Modo claro" : "Modo noturno"}</span>`;
    icones();
  };
  b.onclick = () => {
    const e = !ESCURO();
    if (e) document.documentElement.dataset.tema = "escuro";
    else delete document.documentElement.dataset.tema;
    try {
      localStorage.setItem("tema", e ? "escuro" : "claro");
    } catch (x) {
      /* sem armazenamento */
    }
    COR.splice(0, COR.length, ...(e ? COR_ESCURO : COR_CLARO));
    pinta();
    render();
  };
  pinta();
  // sem escolha salva, acompanha o sistema (modo escuro do celular ou do computador) também com a página aberta
  try {
    const mq = matchMedia("(prefers-color-scheme: dark)"),
      segue = () => {
        let s = null;
        try {
          s = localStorage.getItem("tema");
        } catch (x) {
          /* sem armazenamento */
        }
        if (s || mq.matches === ESCURO()) return;
        if (mq.matches) document.documentElement.dataset.tema = "escuro";
        else delete document.documentElement.dataset.tema;
        COR.splice(0, COR.length, ...(mq.matches ? COR_ESCURO : COR_CLARO));
        pinta();
        render();
      };
    if (mq.addEventListener) mq.addEventListener("change", segue);
  } catch (x) {
    /* navegador antigo */
  }
})();
