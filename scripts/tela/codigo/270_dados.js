// ============================================================ página Dados: qualidade, catálogo e explorador (etapa 15)
// O catálogo vem de config/catalogo/series.json; linhas, datas e situação são calculadas quando o site é gerado.
// O explorador baixa o arquivo escolhido do repositório só quando a pessoa pede (carregamento sob demanda).
const REPO_CRU = "https://raw.githubusercontent.com/wellitonaragao/Dados-mercado/main/";
const REPO_WEB = "https://github.com/wellitonaragao/Dados-mercado/blob/main/";
const SIT_ORDEM = [
  "atrasada",
  "sem coleta automática",
  "arquivo ausente",
  "série encerrada pela fonte",
  "histórico importado",
  "sem prazo definido",
  "em dia",
];
const SIT_TOM = {"em dia": "ok", atrasada: "alerta", "sem coleta automática": "alerta", "arquivo ausente": "alerta"};
const EXPL = {arquivo: null};
function seloSit(sit) {
  return el("span", {class: "q-selo " + (SIT_TOM[sit] || "neutro"), text: sit});
}
function visaoDados() {
  const S = (D.dados && D.dados.series) || [];
  if (!S.length) {
    secao("Dados", "O catálogo não foi carregado nesta geração do site.");
    return;
  }
  // ---- qualidade
  const sq = secao("Qualidade dos dados", `${S.length} arquivos de dados guardados no repositório, conferidos em ${D.gerado}.`);
  const cont = d3.rollup(
    S,
    (v) => v.length,
    (x) => x.situacao,
  );
  sq.append(
    el(
      "div",
      {class: "q-resumo"},
      SIT_ORDEM.filter((k) => cont.get(k)).map((k) => el("div", {class: "q-item"}, el("strong", {text: String(cont.get(k))}), seloSit(k))),
    ),
  );
  const atencao = S.filter((x) => SIT_TOM[x.situacao] === "alerta");
  if (atencao.length)
    tabela(
      sq,
      ["Arquivo", "Situação", "Última data", "Frequência"],
      atencao.map((x) => [x.nome, seloSit(x.situacao), x.ultima ? fd(x.ultima) : "–", x.frequencia]),
    );
  else sq.append(el("p", {text: "Nenhum arquivo atrasado ou sem coleta automática."}));
  const rep = S.filter((x) => x.repetidas > 0);
  if (rep.length)
    sq.append(
      el("p", {
        class: "nota",
        text:
          "Linhas repetidas (iguais em todas as colunas), mantidas como vieram da fonte até a conferência: " +
          rep.map((x) => `${x.arquivo} (${x.repetidas})`).join("; ") +
          ".",
      }),
    );
  explica(
    sq,
    '"Em dia" quer dizer que a última data do arquivo está dentro do prazo normal da frequência (6 dias corridos nas séries diárias, 11 nas semanais, 75 nas mensais, 200 nas trimestrais, que costumam sair com defasagem). "Atrasada" passou desse prazo e vale conferir na fonte. "Sem prazo definido" vale para arquivos de eventos, cadastros e textos, ou com frequências misturadas. Células vazias e linhas repetidas são contadas, nunca preenchidas.',
    "Um número parado pode parecer estável quando na verdade a coleta parou. Mostrar a data e a situação de cada série evita tirar conclusões de dados velhos. Para comparar com a fonte, há a Auditoria das séries no GitHub Actions.",
  );
  // ---- catálogo
  const sc = secao("Catálogo das séries", "Fonte, tipo de dado, unidade, frequência e condições de uso de cada arquivo.");
  const est = {q: "", fonte: "", tipo: ""};
  const fontes = [...new Set(S.map((x) => x.fonte))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    tipos = [...new Set(S.map((x) => x.tipo))].sort();
  const busca = el("input", {
    type: "search",
    placeholder: "Procurar série, fonte ou arquivo",
    "aria-label": "Procurar no catálogo",
    class: "gl-busca",
  });
  const selF = el(
    "select",
    {"aria-label": "Filtrar por fonte"},
    el("option", {value: "", text: "Todas as fontes"}),
    fontes.map((f) => el("option", {value: f, text: f})),
  );
  const selT = el(
    "select",
    {"aria-label": "Filtrar por tipo"},
    el("option", {value: "", text: "Todos os tipos"}),
    tipos.map((f) => el("option", {value: f, text: f})),
  );
  const contagem = el("p", {class: "nota"}),
    caixa = el("div");
  sc.append(el("div", {class: "atalhos cat-filtros"}, busca, selF, selT), contagem, caixa);
  const desenharCat = () => {
    const q = est.q.toLowerCase();
    const xs = S.filter(
      (x) =>
        (!est.fonte || x.fonte === est.fonte) &&
        (!est.tipo || x.tipo === est.tipo) &&
        (!q || [x.nome, x.fonte, x.arquivo].some((t) => t.toLowerCase().includes(q))),
    );
    contagem.textContent = `${xs.length} de ${S.length} arquivos.`;
    const tb = el(
      "tbody",
      {},
      xs.map((x) => {
        const b = el("button", {type: "button", class: "link-botao", text: x.nome, title: "Abrir no explorador"});
        b.onclick = () => abrirExplorador(x.arquivo);
        return el(
          "tr",
          {},
          el("td", {}, b, el("div", {class: "nota mono", text: x.arquivo})),
          el("td", {text: x.fonte}),
          el("td", {text: x.tipo}),
          el("td", {text: x.unidade}),
          el("td", {text: x.frequencia}),
          el("td", {text: x.ultima ? fd(x.ultima) : "–"}),
          el("td", {}, seloSit(x.situacao)),
          el("td", {text: x.exportacao_liberada ? "liberada" : "só consulta"}),
        );
      }),
    );
    caixa.replaceChildren(
      el(
        "div",
        {class: "tabela-wrap"},
        el(
          "table",
          {},
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ["Série", "Fonte", "Tipo", "Unidade", "Frequência", "Última data", "Situação", "Exportação"].map((c) => el("th", {text: c})),
            ),
          ),
          tb,
        ),
      ),
    );
  };
  busca.oninput = () => {
    est.q = busca.value.trim();
    desenharCat();
  };
  selF.onchange = () => {
    est.fonte = selF.value;
    desenharCat();
  };
  selT.onchange = () => {
    est.tipo = selT.value;
    desenharCat();
  };
  desenharCat();
  explica(
    sc,
    '"Tipo" separa dado realizado (o que de fato aconteceu), expectativa (o que o mercado espera, como o Focus), estimativa (resultado de modelo de terceiros, como o juro neutro), projeção, cenário e cálculo do próprio site. "Exportação liberada" só aparece para dados abertos que a fonte permite reutilizar com citação; os demais ficam para consulta, com o arquivo no GitHub.',
    "Saber de onde vem e o que é cada número evita misturar previsão com realizado e respeita as condições de uso de cada fonte.",
  );
  // ---- explorador
  const se = secao(
    "Explorador de dados",
    "Escolha um arquivo para ver as colunas, um gráfico e as últimas linhas. O arquivo é baixado do repositório só quando você pede.",
  );
  const selA = el(
    "select",
    {"aria-label": "Arquivo"},
    S.map((x) =>
      el("option", {value: x.arquivo, text: `${x.nome} (${x.tamanho_kb != null ? x.tamanho_kb.toLocaleString("pt-BR") + " KB" : "?"})`}),
    ),
  );
  const btn = el("button", {type: "button", class: "opcao", text: "Carregar"});
  const area = el("div", {class: "expl-area"});
  se.append(el("div", {class: "atalhos expl-escolha"}, el("label", {class: "controle"}, "Arquivo", selA), btn), area);
  if (EXPL.arquivo) selA.value = EXPL.arquivo;
  btn.onclick = () => carregarArquivo(selA.value, area);
  se._sel = selA;
  se._area = area;
  EXPL.secao = se;
  if (EXPL.arquivo && EXPL.dados && EXPL.dados.arquivo === EXPL.arquivo) mostrarArquivo(area);
  explica(
    se,
    "O gráfico usa a coluna de datas do arquivo e a coluna numérica escolhida. Em arquivos com várias séries juntas (por exemplo, o SGS do Banco Central), escolha a série no segundo seletor. Células vazias aparecem como falhas na linha: nada é preenchido.",
    "Permite olhar qualquer série guardada, mesmo as que não têm gráfico próprio no site, e conferir a data exata de cada valor.",
  );
}
function abrirExplorador(arquivo) {
  EXPL.arquivo = arquivo;
  const se = EXPL.secao;
  if (!se || !se.isConnected) return;
  se._sel.value = arquivo;
  carregarArquivo(arquivo, se._area);
  irParaSecao(se);
}
async function carregarArquivo(arquivo, area) {
  EXPL.arquivo = arquivo;
  area.replaceChildren(el("div", {class: "vazio", role: "status", text: "Baixando o arquivo do repositório…"}));
  try {
    const r = await fetch(REPO_CRU + arquivo, {cache: "no-cache"});
    if (!r.ok) throw new Error("resposta " + r.status);
    EXPL.dados = {arquivo, linhas: d3.csvParse(await r.text())};
    mostrarArquivo(area);
  } catch (e) {
    area.replaceChildren(
      el(
        "div",
        {class: "vazio", role: "alert"},
        "Não deu para baixar o arquivo agora. ",
        el("a", {href: REPO_WEB + arquivo, target: "_blank", rel: "noopener", text: "Abrir no GitHub"}),
      ),
    );
  }
}
function mostrarArquivo(area) {
  const {arquivo, linhas: L0} = EXPL.dados,
    meta = ((D.dados && D.dados.series) || []).find((x) => x.arquivo === arquivo) || {};
  const cols = L0.columns || [],
    cData = ["data", "mes", "data_hora", "data_com", "dt_refer", "trimestre", "ano"].find((c) => cols.includes(c));
  const num = cols.filter(
    (c) =>
      c !== cData &&
      L0.slice(-200).some((r) => r[c] !== "" && isFinite(+r[c])) &&
      L0.slice(-200).every((r) => r[c] === "" || isFinite(+r[c])),
  );
  const cat = cols.filter(
    (c) =>
      c !== cData && !num.includes(c) && new Set(L0.slice(-2000).map((r) => r[c])).size <= 400 && new Set(L0.map((r) => r[c])).size > 1,
  );
  const st = EXPL.est && EXPL.est.arquivo === arquivo ? EXPL.est : (EXPL.est = {arquivo, valor: num[0], cat: cat[0] || "", item: ""});
  const parseD = (v) => {
    const s = String(v);
    if (cData === "trimestre") return pData(`${s.slice(0, 4)}-${String(+s.slice(4, 6) * 3).padStart(2, "0")}-01`);
    if (cData === "ano") return pData(s.slice(0, 4) + "-12-31");
    return pData(s.slice(0, 10));
  };
  const ctl = el("div", {class: "atalhos"}),
    g = el("div", {class: "grafico"}),
    info = el("p", {class: "nota"}),
    ult = el("div");
  const meta1 = el(
    "dl",
    {class: "ed-meta"},
    [
      ["Fonte", meta.fonte],
      ["Unidade", meta.unidade],
      ["Frequência", meta.frequencia],
      ["Tipo", meta.tipo],
      ["Linhas", L0.length.toLocaleString("pt-BR")],
    ]
      .filter((x) => x[1])
      .flatMap(([a, b]) => [el("dt", {text: a}), el("dd", {text: b})]),
  );
  area.replaceChildren(meta1, ctl, g, info, ult);
  const desenhar = () => {
    let rs = L0;
    if (st.cat && st.item) rs = rs.filter((r) => r[st.cat] === st.item);
    if (!cData || !st.valor)
      vazio(
        g,
        cData ? "Este arquivo não tem coluna numérica para o gráfico." : "Este arquivo não tem coluna de datas; veja as linhas abaixo.",
      );
    else {
      const pts = rs
        .map((r) => ({x: parseD(r[cData]), y: r[st.valor] === "" ? null : +r[st.valor]}))
        .filter((p) => p.x && p.y != null)
        .sort((a, b) => a.x - b.x);
      const vazias = rs.filter((r) => r[st.valor] === "").length;
      const anos = pts.length ? (pts[pts.length - 1].x - pts[0].x) / 31536e6 : 0;
      linhas(g, {
        fx: anos > 3 ? d3.utcFormat("%Y") : fMesAnoT,
        fy: (v) => L.format(",.4~f")(v),
        aria: `${meta.nome || arquivo}: ${st.valor}`,
        H: 340,
        marcos: false,
        variacao: false,
        series: [{nome: st.valor + (st.item ? " – " + st.item : ""), ...estilo(0), largura: 1.6, pts}],
        tituloTip: (xv) => fData(new Date(xv)),
        rotX: cData,
      });
      info.textContent =
        `${pts.length.toLocaleString("pt-BR")} pontos no gráfico` +
        (vazias ? `; ${vazias.toLocaleString("pt-BR")} células vazias nesta coluna, deixadas em branco.` : ".");
    }
    const ultimas = rs.slice(-10);
    ult.replaceChildren(el("h3", {text: "Últimas linhas"}));
    tabela(
      ult,
      cols,
      ultimas.map((r) => cols.map((c) => r[c])),
    );
    const acoes = el("div", {class: "atalhos"});
    if (meta.exportacao_liberada) {
      const b = el("button", {type: "button", class: "opcao"}, el("i", {"data-lucide": "download"}), " Baixar o arquivo (CSV)");
      b.onclick = () => {
        baixar(arquivo.split("/").pop(), new Blob([d3.csvFormat(L0, cols)], {type: "text/csv;charset=utf-8"}));
        aviso("Arquivo baixado");
      };
      acoes.append(b);
    } else
      acoes.append(
        el("span", {
          class: "nota",
          text: "A fonte não libera a redistribuição destes dados; o arquivo fica só para consulta aqui e no GitHub.",
        }),
      );
    acoes.append(el("a", {href: REPO_WEB + arquivo, target: "_blank", rel: "noopener", text: "Ver no GitHub"}));
    ult.append(acoes);
    icones();
  };
  const montarCtl = () => {
    ctl.replaceChildren();
    if (num.length) {
      const s = el(
        "select",
        {"aria-label": "Coluna numérica"},
        num.map((c) => el("option", {value: c, text: c})),
      );
      s.value = st.valor;
      s.onchange = () => {
        st.valor = s.value;
        desenhar();
      };
      ctl.append(el("label", {class: "controle"}, "Coluna", s));
    }
    if (cat.length) {
      const s1 = el(
        "select",
        {"aria-label": "Separar por"},
        el("option", {value: "", text: "(todas as linhas)"}),
        cat.map((c) => el("option", {value: c, text: c})),
      );
      s1.value = st.cat;
      ctl.append(el("label", {class: "controle"}, "Separar por", s1));
      if (st.cat) {
        const itens = [...new Set(L0.map((r) => r[st.cat]))].sort((a, b) => a.localeCompare(b, "pt-BR"));
        if (!itens.includes(st.item)) st.item = itens[0];
        const s2 = el(
          "select",
          {"aria-label": "Série"},
          itens.map((c) => el("option", {value: c, text: c})),
        );
        s2.value = st.item;
        s2.onchange = () => {
          st.item = s2.value;
          desenhar();
        };
        ctl.append(el("label", {class: "controle"}, "Série", s2));
      }
      s1.onchange = () => {
        st.cat = s1.value;
        st.item = "";
        montarCtl();
        desenhar();
      };
    }
  };
  montarCtl();
  desenhar();
}
