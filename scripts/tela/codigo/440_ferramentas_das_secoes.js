// ============================================================ ferramentas de cada seção

function tituloSecao(sec) {
  const h = sec && sec.querySelector(":scope > h2");
  if (!h) return "";
  return (h.firstElementChild && h.firstElementChild.tagName === "SPAN" ? h.firstElementChild.textContent : h.textContent).trim();
}
function aviso(txt) {
  let t = document.getElementById("aviso-rapido");
  if (!t) {
    t = el("div", {id: "aviso-rapido", role: "status", "aria-live": "polite"});
    document.body.appendChild(t);
  }
  t.textContent = txt;
  t.classList.add("on");
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove("on"), 2400);
}
function baixar(nome, blob) {
  // o href vai direto (el() troca endereços que não são http por "#", por segurança dos links de fora)
  const a = el("a", {download: nome});
  a.href = URL.createObjectURL(blob);
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1500);
}
const nomeArq = (t) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "grafico";
const numCSV = (v) => (v == null || isNaN(v) ? "" : String(+(+v).toFixed(6)).replace(".", ","));
function csvDoGrafico(dd) {
  const xs = new Map();
  dd.series.forEach((s) =>
    s.pts.forEach((p) => {
      if (p.x != null) xs.set(+p.x, p.x);
    }),
  );
  const ord = [...xs.keys()].sort((a, b) => a - b),
    data = ord.length && xs.get(ord[0]) instanceof Date;
  const col = dd.series.map((s) => new Map(s.pts.filter((p) => p.y != null).map((p) => [+p.x, p.y])));
  return [
    [dd.rotX || (data ? "Data" : "Eixo"), ...dd.series.map((s) => s.nome || "Série")],
    ...ord.map((k) => [data ? d3.utcFormat("%Y-%m-%d")(xs.get(k)) : numCSV(xs.get(k)), ...col.map((c) => numCSV(c.get(k)))]),
  ];
}
const csvDaTabela = (t) =>
  [...t.rows].filter((r) => !r.classList.contains("dia")).map((r) => [...r.cells].map((c) => (c.dataset.csv ?? c.textContent).trim()));
// ponto e vírgula e vírgula decimal: abre direto no Excel em português
const paraCSV = (linhas) =>
  "﻿" +
  linhas
    .map((l) =>
      l
        .map((c) => {
          const s = String(c == null ? "" : c);
          return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        })
        .join(";"),
    )
    .join("\r\n");
async function imagemDoGrafico(sec, svg, tit) {
  try {
    const W = +svg.getAttribute("width") || svg.clientWidth,
      H = +svg.getAttribute("height") || svg.clientHeight;
    const cl = svg.cloneNode(true),
      orig = [svg, ...svg.querySelectorAll("*")],
      copia = [cl, ...cl.querySelectorAll("*")];
    orig.forEach((o, i) => {
      const cs = getComputedStyle(o),
        c = copia[i];
      [
        "fill",
        "stroke",
        "stroke-width",
        "stroke-dasharray",
        "stroke-dashoffset",
        "opacity",
        "fill-opacity",
        "stroke-opacity",
        "font-size",
        "font-weight",
        "text-anchor",
        "dominant-baseline",
        "visibility",
        "display",
      ].forEach((p) => {
        const v = cs.getPropertyValue(p);
        if (v) c.style.setProperty(p, v);
      });
      c.style.setProperty("font-family", "Inter, Arial, sans-serif");
    });
    cl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    cl.setAttribute("width", W);
    cl.setAttribute("height", H);
    const esc = Math.max(2, Math.ceil(devicePixelRatio || 1)),
      fonte = "Inter, Arial, sans-serif",
      escuro = ESCURO();
    const fundo = escuro ? "#13263A" : "#FFFFFF",
      corT = escuro ? "#E6EEF6" : "#103B60",
      corS = escuro ? "#A9BACB" : "#586D81";
    const itens = [...sec.querySelectorAll(".legenda span")]
      .map((sp) => {
        const i = sp.querySelector("i");
        return {t: sp.textContent.trim(), c: i ? getComputedStyle(i).borderTopColor : corS};
      })
      .filter((x) => x.t);
    const cv = document.createElement("canvas"),
      ctx = cv.getContext("2d");
    ctx.font = `13px ${fonte}`;
    const linhasLeg = [];
    let lin = [],
      larg = 0;
    itens.forEach((x) => {
      const w = 22 + ctx.measureText(x.t).width + 16;
      if (larg + w > W - 24 && lin.length) {
        linhasLeg.push(lin);
        lin = [];
        larg = 0;
      }
      lin.push({...x, w});
      larg += w;
    });
    if (lin.length) linhasLeg.push(lin);
    const topo = 44 + linhasLeg.length * 20,
      alt = topo + H + 30;
    cv.width = W * esc;
    cv.height = alt * esc;
    ctx.scale(esc, esc);
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, W, alt);
    ctx.fillStyle = corT;
    ctx.font = `700 17px ${fonte}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(tit, 12, 26);
    ctx.font = `13px ${fonte}`;
    linhasLeg.forEach((l, k) => {
      let x0 = 12;
      const y0 = 50 + k * 20;
      l.forEach((x) => {
        ctx.strokeStyle = x.c;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x0, y0 - 4);
        ctx.lineTo(x0 + 16, y0 - 4);
        ctx.stroke();
        ctx.fillStyle = corS;
        ctx.fillText(x.t, x0 + 22, y0);
        x0 += x.w;
      });
    });
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(cl)], {type: "image/svg+xml;charset=utf-8"}));
    const img = new Image();
    await new Promise((ok, erro) => {
      img.onload = ok;
      img.onerror = erro;
      img.src = url;
    });
    ctx.drawImage(img, 0, topo, W, H);
    URL.revokeObjectURL(url);
    ctx.fillStyle = corS;
    ctx.font = `12px ${fonte}`;
    ctx.fillText("Dados de Mercado" + (dataSel ? " · dados de " + fd(dataSel) : ""), 12, topo + H + 20);
    cv.toBlob((b) => {
      if (b) {
        baixar(nomeArq(tit) + ".png", b);
        aviso("Imagem baixada");
      } else aviso("Não deu para gerar a imagem neste navegador");
    }, "image/png");
  } catch (e) {
    aviso("Não deu para gerar a imagem neste navegador");
  }
}
async function copiarLink(tit) {
  const u = new URL(location.href);
  u.search = "";
  u.searchParams.set("sec", tit.split(" – ")[0].split(": ")[0]);
  const url = u.toString();
  try {
    history.replaceState(null, "", url);
  } catch (e) {
    /* segue */
  }
  try {
    await navigator.clipboard.writeText(url);
    aviso("Link da seção copiado");
  } catch (e) {
    aviso("O link da seção está na barra de endereço");
  }
}
function telaCheia(tit) {
  const antes = CHEIO;
  CHEIO = tit;
  document.documentElement.classList.toggle("tem-cheio", !!tit);
  render();
  const sec = [...conteudo.querySelectorAll("section.bloco")].find((s) => tituloSecao(s) === (tit || antes));
  if (tit) {
    if (!sec || !sec.classList.contains("cheio")) {
      CHEIO = null;
      document.documentElement.classList.remove("tem-cheio");
      aviso("Esta seção não abre em tela cheia");
      return;
    }
    sec.scrollTop = 0;
    sec.querySelector(".fechar-cheio")?.focus();
  } else if (sec) {
    const y = Math.round(sec.getBoundingClientRect().top + scrollY - topoFixo());
    scrollTo(0, y);
    sec.querySelector(".ferr")?.focus({preventScroll: true});
  }
}
let MENU = null;
function fecharMenu(foco = true) {
  if (!MENU) return;
  const b = MENU._botao;
  MENU.remove();
  MENU = null;
  document.removeEventListener("pointerdown", foraMenu, true);
  document.removeEventListener("keydown", teclaMenu, true);
  b.setAttribute("aria-expanded", "false");
  if (foco && b.isConnected) b.focus();
}
function foraMenu(e) {
  if (MENU && !MENU.contains(e.target) && !MENU._botao.contains(e.target)) fecharMenu(false);
}
function teclaMenu(e) {
  if (!MENU) return;
  const itens = [...MENU.querySelectorAll("button")],
    i = itens.indexOf(document.activeElement);
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    fecharMenu();
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    itens[(i + 1) % itens.length].focus();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    itens[(i - 1 + itens.length) % itens.length].focus();
  } else if (e.key === "Home") {
    e.preventDefault();
    itens[0].focus();
  } else if (e.key === "End") {
    e.preventDefault();
    itens[itens.length - 1].focus();
  } else if (e.key === "Tab") fecharMenu(false);
}
function abrirMenu(sec, b, tit) {
  if (MENU) {
    const era = MENU._botao;
    fecharMenu(false);
    if (era === b) return;
  }
  const g = [...sec.querySelectorAll(".grafico")].find((x) => x._dados && x.isConnected),
    svg = sec.querySelector(".grafico svg"),
    tab = sec.querySelector(".tabela-wrap table");
  const itens = [];
  if (g)
    itens.push([
      "download",
      "Baixar dados do gráfico (CSV)",
      () => {
        baixar(nomeArq(tit) + ".csv", new Blob([paraCSV(csvDoGrafico(g._dados))], {type: "text/csv;charset=utf-8"}));
        aviso("Dados baixados");
      },
    ]);
  if (tab)
    itens.push([
      "table",
      "Baixar a tabela (CSV)",
      () => {
        baixar(nomeArq(tit) + "-tabela.csv", new Blob([paraCSV(csvDaTabela(tab))], {type: "text/csv;charset=utf-8"}));
        aviso("Tabela baixada");
      },
    ]);
  const ficha = fichaDe(tit);
  if (ficha) itens.push(["graduation-cap", "Entenda este indicador", () => abrirFicha(ficha.id, b)]);
  const como = sec.querySelector("details.explica");
  if (como)
    itens.push([
      "book-open",
      "Como ler e metodologia",
      () => {
        como.open = true;
        como.querySelector("summary")?.focus();
        como.scrollIntoView({block: "nearest"});
      },
    ]);
  if (svg) itens.push(["image", "Baixar imagem do gráfico (PNG)", () => imagemDoGrafico(sec, svg, tit)]);
  if (svg) itens.push(["file-code", "Baixar imagem vetorial (SVG)", () => svgDoGrafico(sec, svg, tit)]);
  if (sec.dataset.cheia && sec.querySelector(".grafico"))
    itens.push(
      sec.classList.contains("cheio")
        ? ["minimize-2", "Sair da tela cheia", () => telaCheia(null)]
        : ["maximize-2", "Ver em tela cheia", () => telaCheia(tit)],
    );
  itens.push(["link", "Copiar link desta seção", () => copiarLink(tit)]);
  if (g && g._dados.marcos)
    itens.push([
      "flag",
      MARCOS_ON ? "Esconder marcos de eventos" : "Mostrar marcos de eventos",
      () => {
        MARCOS_ON = !MARCOS_ON;
        try {
          localStorage.setItem("marcos", MARCOS_ON ? "sim" : "nao");
        } catch (e) {
          /* segue */
        }
        render();
        aviso(MARCOS_ON ? "Marcos de eventos à mostra" : "Marcos de eventos escondidos");
      },
    ]);
  itens.push(null, ["printer", "Imprimir esta seção", () => imprimir(sec)], ["file-text", "Imprimir a aba inteira", () => imprimir(null)]);
  MENU = el(
    "div",
    {class: "menu-ferr", role: "menu", "aria-label": "Opções: " + tit},
    itens.map((x) => {
      if (!x) return el("hr", {role: "separator"});
      const [ic, t, f] = x,
        bt = el("button", {type: "button", role: "menuitem"}, el("i", {"data-lucide": ic}), t);
      bt.onclick = () => {
        fecharMenu(false);
        f();
      };
      return bt;
    }),
  );
  MENU._botao = b;
  sec.appendChild(MENU);
  b.setAttribute("aria-expanded", "true");
  icones();
  document.addEventListener("pointerdown", foraMenu, true);
  document.addEventListener("keydown", teclaMenu, true);
  MENU.querySelector("button")?.focus();
}
function ferramentasSecoes() {
  conteudo.querySelectorAll("section.bloco").forEach((sec) => {
    const h = sec.querySelector(":scope > h2");
    if (!h || sec.querySelector(":scope > .ferr")) return;
    const tit = tituloSecao(sec);
    if (!tit) return;
    const b = el(
      "button",
      {
        type: "button",
        class: "ferr",
        "aria-haspopup": "menu",
        "aria-expanded": "false",
        "aria-label": "Mais opções: " + tit,
        title: "Baixar, tela cheia, link e imprimir",
      },
      el("i", {"data-lucide": "ellipsis"}),
    );
    b.onclick = (e) => {
      e.stopPropagation();
      abrirMenu(sec, b, tit);
    };
    sec.classList.add("com-ferr");
    h.after(b);
    if (sec.classList.contains("cheio")) {
      const f = el(
        "button",
        {type: "button", class: "fechar-cheio", "aria-label": "Sair da tela cheia"},
        el("i", {"data-lucide": "minimize-2"}),
        el("span", {class: "txt", text: "Sair da tela cheia"}),
      );
      f.onclick = () => telaCheia(null);
      h.after(f);
    }
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && CHEIO && !MENU && !document.querySelector("dialog[open]")) telaCheia(null);
});

// ============================================================ índice da página no celular

function irParaSecao(sec) {
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  scrollTo({top: Math.round(sec.getBoundingClientRect().top + scrollY - topoFixo()), behavior: reduz ? "auto" : "smooth"});
  const h = sec.querySelector(":scope > h2");
  if (h) {
    h.setAttribute("tabindex", "-1");
    h.focus({preventScroll: true});
  }
}
(function secoesCelular() {
  const b = document.getElementById("btn-secoes"),
    dlg = document.getElementById("secoes-dlg");
  if (!b || !dlg) return;
  const lista = dlg.querySelector(".lista");
  b.onclick = () => {
    const secs = INDICE.secs.filter((s) => s.isConnected);
    const topo = topoFixo() + 48;
    let atual = 0;
    secs.forEach((s, i) => {
      if (s.getBoundingClientRect().top <= topo) atual = i;
    });
    const grupoDe = new Map();
    let gr = null;
    conteudo.querySelectorAll("h2.grupo-secoes, section.bloco").forEach((x) => {
      if (x.matches("h2.grupo-secoes")) gr = x.textContent;
      else grupoDe.set(x, gr);
    });
    lista.replaceChildren();
    let grAnt = null;
    secs.forEach((s, i) => {
      const g = grupoDe.get(s);
      if (g && g !== grAnt) lista.appendChild(el("div", {class: "grupo-tit", text: g}));
      grAnt = g;
      const a = el("a", {href: "#" + s.id, text: INDICE.textos[INDICE.secs.indexOf(s)] || tituloSecao(s)});
      if (i === atual) {
        a.classList.add("atual");
        a.setAttribute("aria-current", "true");
      }
      a.onclick = (e) => {
        e.preventDefault();
        dlg.close();
        irParaSecao(s);
      };
      lista.appendChild(a);
    });
    dlg.showModal();
    const at = lista.querySelector("a.atual");
    if (at) {
      at.focus();
      at.scrollIntoView({block: "center"});
    }
  };
  dlg.querySelector(".fechar").onclick = () => dlg.close();
  document.getElementById("ferr-pag")?.addEventListener(
    "click",
    () => {
      if (dlg.open) dlg.close();
    },
    true,
  ); // Glossário e Apresentar abrem por cima: a lista fecha antes
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  });
})();

// ============================================================ impressão: aba inteira ou uma seção, em fundo claro
let temaAntesImpressao = null,
  tituloImpresso = null;
function imprimir(sec) {
  document.querySelectorAll(".imprimir").forEach((x) => x.classList.remove("imprimir"));
  tituloImpresso = sec ? tituloSecao(sec) : null;
  if (sec) {
    sec.classList.add("imprimir");
    document.body.classList.add("imprime-uma");
  } else document.body.classList.remove("imprime-uma");
  window.print();
}
addEventListener("beforeprint", () => {
  if (IMPRIMINDO) return;
  IMPRIMINDO = true;
  if (ESCURO()) {
    temaAntesImpressao = "escuro";
    delete document.documentElement.dataset.tema;
    COR.splice(0, COR.length, ...COR_CLARO);
    render();
    if (tituloImpresso)
      [...conteudo.querySelectorAll("section.bloco")].find((s) => tituloSecao(s) === tituloImpresso)?.classList.add("imprimir");
  }
  let info = document.getElementById("info-impressao");
  if (!info) {
    info = el("p", {id: "info-impressao", class: "so-impressao"});
    (document.querySelector("header.banda") || document.querySelector(".pagina"))?.after(info);
  }
  const h = new Date();
  info.textContent = `Dados de ${dataSel ? fd(dataSel) : "–"} · impresso em ${String(h.getDate()).padStart(2, "0")}/${String(h.getMonth() + 1).padStart(2, "0")}/${h.getFullYear()} · ${location.href.split("?")[0]}`;
  document
    .querySelectorAll("#conteudo svg[width][height]:not([viewBox])")
    .forEach((s) => s.setAttribute("viewBox", `0 0 ${s.getAttribute("width")} ${s.getAttribute("height")}`));
  document.querySelectorAll(".selic-stage").forEach((s) => s.classList.add("parado"));
  document.querySelectorAll("#conteudo details.tema:not([open])").forEach((x) => {
    x.open = true;
    x.dataset.impressao = "1";
  });
  QUADRO.forEach((f) => f());
  caberNoPapel();
});
// Tabela mais larga que o papel A4 (perdia as colunas da direita): quebra o texto das células; se ainda não couber,
// o bloco sai em folha deitada; o que sobrar é reduzido. A medida conta as linhas que na tela ficam em "Ver mais".
function caberNoPapel() {
  const EM_PE = 650,
    DEITADA = 978; // largura da folha menos as margens da página e as do bloco, em pixels
  const medir = (t, L) => {
    const w = t.parentElement,
      antes = w.style.cssText;
    w.style.cssText += `;display:block;width:${L}px;max-width:none;overflow:auto`;
    const larg = t.scrollWidth;
    w.style.cssText = antes;
    return larg;
  };
  const cabe = (t, L) => {
    for (let n = t.parentElement.parentElement; n && !n.matches(".bloco"); n = n.parentElement) {
      const c = getComputedStyle(n);
      L -= parseFloat(c.paddingLeft) + parseFloat(c.paddingRight) + n.offsetWidth - n.clientWidth;
    }
    return L;
  };
  const ts = [...document.querySelectorAll("#conteudo .tabela-wrap>table")];
  ts.forEach((t) => {
    t.style.zoom = "";
    t.dataset.papel = "inteira";
  });
  const largas = ts.filter((t) => medir(t, cabe(t, EM_PE)) > cabe(t, EM_PE));
  largas.forEach((t) => {
    t.dataset.papel = "larga";
  });
  largas.forEach((t) => {
    const L = cabe(t, EM_PE);
    if (medir(t, L) * 0.65 > L) t.closest(".bloco")?.classList.add("deitada");
  });
  largas.forEach((t) => {
    const L = cabe(t, t.closest(".deitada") ? DEITADA : EM_PE),
      larg = medir(t, L);
    if (larg > L) t.style.zoom = (L / larg).toFixed(3);
  });
}
addEventListener("afterprint", () => {
  document.querySelectorAll("table[data-papel]").forEach((t) => {
    t.style.zoom = "";
    delete t.dataset.papel;
  });
  document.querySelectorAll(".deitada").forEach((s) => s.classList.remove("deitada"));
  document.querySelectorAll("details.tema[data-impressao]").forEach((x) => {
    x.open = false;
    delete x.dataset.impressao;
  });
  IMPRIMINDO = false;
  tituloImpresso = null;
  document.body.classList.remove("imprime-uma");
  document.querySelectorAll(".imprimir").forEach((x) => x.classList.remove("imprimir"));
  if (temaAntesImpressao) {
    temaAntesImpressao = null;
    document.documentElement.dataset.tema = "escuro";
    COR.splice(0, COR.length, ...COR_ESCURO);
    render();
  } else if (!REDUZIDO) document.querySelectorAll(".selic-stage").forEach((s) => s.classList.remove("parado"));
});

// ============================================================ o que mudou desde a última visita (guardado só neste navegador)
function desdeVisita(box, vals) {
  const chave = "dm_visita",
    agora = {gerado: D.gerado || "", em: new Date().toISOString(), vals: Object.fromEntries(vals)};
  let st = {};
  try {
    st = JSON.parse(localStorage.getItem(chave) || "{}") || {};
  } catch (e) {
    st = {};
  }
  if (!st.atual || st.atual.gerado !== agora.gerado) {
    if (st.atual) st.anterior = st.atual;
    st.atual = agora;
  }
  try {
    localStorage.setItem(chave, JSON.stringify(st));
  } catch (e) {
    return;
  }
  const ant = st.anterior;
  if (!ant || !ant.vals) return;
  const q = new Date(ant.em),
    dois = (n) => String(n).padStart(2, "0");
  const quando = isNaN(q) ? "" : ` de ${dois(q.getDate())}/${dois(q.getMonth() + 1)}, às ${dois(q.getHours())}h${dois(q.getMinutes())}`;
  const mud = vals.map(([n, v]) => [n, ant.vals[n], v]).filter(([, a, v]) => a != null && a !== v);
  const ok = el("button", {type: "button", text: "Marcar como visto"});
  const bloco = el(
    "div",
    {class: "desde-visita"},
    el("div", {class: "dv-cab"}, el("div", {class: "dv-tit"}, el("i", {"data-lucide": "history"}), `Desde a sua visita${quando}`), ok),
    mud.length
      ? el(
          "ul",
          {},
          mud.map(([n, a, v]) => el("li", {}, el("b", {text: n}), `${a} → ${v}`)),
        )
      : el("p", {class: "dv-nada", text: "Os números do dia não mudaram."}),
  );
  ok.onclick = () => {
    try {
      const s2 = JSON.parse(localStorage.getItem(chave) || "{}");
      delete s2.anterior;
      localStorage.setItem(chave, JSON.stringify(s2));
    } catch (e) {
      /* segue */
    }
    bloco.remove();
    aviso("Pronto: na próxima atualização, a comparação recomeça daqui");
  };
  box.appendChild(bloco);
}
