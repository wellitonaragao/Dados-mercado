// ---------------- partes das páginas longas: a barra que aparece no topo e mostra um pedaço da página por vez (pedido de 31/12/2026)
// Cada linha é uma parte: [nome, aba que desenha, começo do título de cada seção, na ordem de leitura].
// Sem lista de títulos, a parte é uma aba inteira que deixou de ter lugar próprio no menu (o endereço antigo continua valendo).
// Seção nova: acrescente o começo do título aqui. A que faltar cai na primeira parte, e testes/fumaca/fumaca.js acusa.
const PARTES = {
  brasil: [
    [
      "Inflação e expectativas",
      "brasil",
      [
        "Inflação: IPCA",
        "Inflação mensal",
        "Surpresas de inflação",
        "Ancoragem das expectativas",
        "O que move a inflação",
        "O que costuma vir antes",
        "Inflação implícita",
      ],
    ],
    [
      "Selic e juro real",
      "brasil",
      [
        "Selic: Copom",
        "Selic no fim do ano",
        "Juro real",
        "Juro neutro",
        "Curva de juros",
        "Condições financeiras no Brasil",
        "Agregados monetários",
      ],
    ],
  ],
  monetaria: [
    [
      "Copom",
      "monetaria",
      [
        "Política monetária hoje",
        "Calendário e histórico",
        "Ciclos de alta",
        "Tom da comunicação",
        "Comunicados do Copom",
        "Atas do Copom",
        "Reação do mercado",
      ],
    ],
    [
      "Expectativas do Focus",
      "monetaria",
      ["Monitor de expectativas", "Histórico das expectativas", "Focus: preços por grupo", "Focus por reunião"],
    ],
    ["Crédito e liquidez", "monetaria", ["Crédito: estoque", "Famílias", "Liquidez", "Swap cambial"]],
    [
      "Regra de Taylor e transmissão",
      "monetaria",
      ["Regra de Taylor", "Mecanismos de transmissão", "Ciclos passados", "Política monetária e os investimentos", "Entenda"],
    ],
  ],
  economia: [
    [
      "Inflação",
      "economia",
      [
        "Últimas divulgações",
        "Inflação em 12 meses",
        "Ritmo recente",
        "Sete dos nove núcleos",
        "Serviços, bens industriais",
        "Contribuição de cada grupo",
        "Difusão",
        "Sazonalidade",
      ],
    ],
    [
      "PIB e atividade",
      "economia",
      [
        "PIB por componente:",
        "PIB por componente –",
        "Indicadores mensais",
        "Termômetro de recessão",
        "O que costuma vir antes",
        "Confiança",
        "Energia",
        "Vendas de combustíveis",
      ],
    ],
    ["Emprego e crédito", "economia", ["Mercado de trabalho", "Renda e emprego", "Concessões de crédito", "Hiato de crédito"]],
    ["Previsões do mês", "economia", ["Nowcast do PIB", "Nowcasts"]],
    ["Aprender", "economia", ["Entenda", "Fontes"]],
  ],
  exterior: [
    ["Visão geral", "exterior", ["Cenário externo", "Comparação entre economias", "Surpresas econômicas", "Risco geopolítico"]],
    [
      "Juros, inflação e moedas",
      "exterior",
      [
        "Juros e inflação no mundo",
        "Mapa da inflação",
        "Meta de inflação e juro real",
        "Bancos centrais contra a regra",
        "Moedas, câmbio real",
      ],
    ],
    ["Atividade e dívida", "exterior", ["Mapa da atividade", "Projeções do FMI", "Dívida pública no mundo", "Primário que estabiliza"]],
    ["Mercados", "exterior", ["Bolsas e benchmarks", "Índice 80/20", "Risco e condições"]],
  ],
  global: [
    [
      "Fed e juros",
      "global",
      [
        "Fed: decisões",
        "Fed: probabilidades",
        "Projeções do Fed",
        "Curva americana",
        "Curva dos Treasuries",
        "Juro neutro (r*)",
        "Pesquisa do Fed",
        "Juro do Fed com",
      ],
    ],
    ["Comunicação do Fed", "bancoscentrais"],
    [
      "Inflação",
      "global",
      [
        "Inflação americana",
        "Inflação subjacente",
        "Inflação dos EUA por oferta",
        "Estimativa da inflação",
        "Inflação esperada pelas famílias",
      ],
    ],
    [
      "Atividade e emprego",
      "global",
      [
        "Crescimento dos EUA",
        "Atividade americana",
        "Atividade e crédito",
        "Emprego nos EUA",
        "Mercado de trabalho",
        "Termômetro de recessão",
        "O que costuma vir antes",
      ],
    ],
    [
      "Dívida americana",
      "global",
      ["Dívida pública americana", "Déficit", "Juros da dívida", "Leilões de Treasuries", "Quem tem Treasuries", "Treasuries na carteira"],
    ],
    ["Aprender", "global", ["Entenda", "Fontes"]],
  ],
  liquidez: [
    [
      "Liquidez e fluxos",
      "liquidez",
      [
        "Fed: balanço",
        "Bancos centrais pelo mundo",
        "Condições financeiras globais",
        "Fluxos de capital",
        "Posicionamento em futuros",
        "Transmissão de choques",
      ],
    ],
    [
      "Commodities",
      "liquidez",
      ["Commodities: preços", "Estoques de petróleo", "Curvas futuras", "Oferta e demanda mundial", "Commodities, câmbio"],
    ],
    ["Aprender", "liquidez", ["Entenda", "Fontes"]],
  ],
  fiscal: [
    ["Termômetro", "fiscal", ["Termômetro fiscal", "Fundamentos × mercado"]],
    [
      "As contas",
      "fiscal",
      [
        "A conta fecha?",
        "O que está fazendo a dívida subir",
        "Qualidade do primário",
        "Para onde vai e de onde vem",
        "Brasil e outros emergentes",
      ],
    ],
    [
      "O preço no mercado",
      "fiscal",
      ["O mercado acredita?", "Quanto do juro da NTN-B", "O fiscal está mandando", "Quanto a dívida depende da Selic"],
    ],
    ["Notícias e agenda", "fiscal", ["Notícias fiscais", "Como o mercado reage", "Agenda fiscal", "Comparação com outros momentos"]],
    ["Simuladores", "fiscal", ["Simulador da dívida", "Leque da dívida"]],
  ],
  divida: [
    [
      "Estoque e custo",
      "divida",
      ["Três medidas", "Custo da dívida", "Prazo médio", "Composição por indexador", "Cronograma", "Emissões, resgates"],
    ],
    ["Leilões", "divida", ["Monitor de leilões"]],
    ["Expectativas e renúncias", "divida", ["Expectativas fiscais", "Gastos tributários"]],
    ["Aprender", "divida", ["Entenda", "Catálogo"]],
  ],
  curva: [
    [
      "Curva prefixada",
      "curva",
      [
        "Curva prefixada",
        "Swaps de juros em reais",
        "Contratos de DI1",
        "Vértices, taxas a termo e fatores",
        "Movimentos da curva",
        "Inclinações",
        "Nível e volatilidade",
        "Componentes principais",
      ],
    ],
    ["Selic implícita", "curva", ["Selic implícita", "Revisões da Selic"]],
    ["Juro real e implícita", "curva", ["Curva real", "Vértices reais", "Inflação implícita", "Juro real no Brasil"]],
    ["Curva ANBIMA", "ettj"],
    ["Calculadoras", "curva", ["Calculadora", "Carry", "Choques na curva", "Prefixado, pós-fixado", "Entenda"]],
  ],
  creditoprivado: [
    ["Spreads", "creditoprivado", ["Debêntures em DI+", "Spreads no mercado", "Histórico dos spreads", "Índices de debêntures"]],
    ["Spread por rating", "credito"],
    [
      "Emissões e vencimentos",
      "creditoprivado",
      ["Emissões primárias", "Estoque, concentração", "Monitor de refinanciamento", "Indicadores financeiros"],
    ],
    ["Fundos e FIDC", "creditoprivado", ["Crédito privado e ações", "Captação dos fundos", "FIDC"]],
    ["Ciclo e exterior", "creditoprivado", ["Ciclo do crédito", "Crédito corporativo nos EUA"]],
    ["Aprender", "creditoprivado", ["Simulador educacional", "Entenda", "Fontes"]],
  ],
  graficos: [
    ["Gráficos", "graficos"],
    ["Índices globais", "indicesglobais"],
  ],
  academia: [
    ["Trilhas e aulas", "academia"],
    ["Laboratórios", "laboratorios"],
    ["Estudos de caso", "casos"],
    ["Entenda o momento", "conceitos"],
    ["Seu progresso", "progresso"],
  ],
};
const EPT = ESTADO.partes || (ESTADO.partes = {}); // parte aberta em cada página
// Página do menu a que a aba pertence: ela mesma ou a que a recebeu como parte.
const paginaDaAba = (v) => Object.keys(PARTES).find((p) => p !== v && PARTES[p].some(([, aba]) => aba === v)) || v;
const tituloDaSecao = (x) =>
  ((x.matches("section.bloco") ? x : x.querySelector("section.bloco"))?.querySelector("h2")?.textContent || "").trim();

// Em que parte fica cada bloco da aba aberta. O que não é seção (cartões do topo, avisos) acompanha a primeira parte da aba.
function parteDoBloco(partes, x) {
  const t = tituloDaSecao(x),
    dela = partes.map((p, i) => [i, p]).filter(([, [, aba]]) => aba === base);
  const achou = t && dela.find(([, [, , ts]]) => ts && ts.some((c) => t.startsWith(c)));
  return (achou || dela[0])[0];
}
// Põe as seções na ordem de leitura e monta a barra. Chamada depois de cada desenho da página.
function montarPartes() {
  const partes = PARTES[paginaDaAba(base)];
  if (!partes) return;
  const pagina = paginaDaAba(base),
    ordem = partes.filter(([, aba, ts]) => aba === base && ts).flatMap(([, , ts]) => ts),
    lugar = (x) => {
      const t = tituloDaSecao(x),
        i = ordem.findIndex((c) => t.startsWith(c));
      return i < 0 ? ordem.length : i;
    };
  const blocos = [...conteudo.children];
  if (ordem.length) {
    const secs = blocos.filter(tituloDaSecao);
    conteudo.append(...secs.map((x, i) => [lugar(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2])); // prettier-ignore
  }
  blocos.forEach((x) => (x.dataset.parte = parteDoBloco(partes, x)));
  if (!partes[EPT[pagina]] || partes[EPT[pagina]][1] !== base) EPT[pagina] = partes.findIndex(([, aba]) => aba === base);
  const barra = el(
    "div",
    {class: "subabas partes", role: "group", "aria-label": "Partes desta página"},
    partes.map(([nome, aba], i) => {
      const b = el("button", {type: "button", text: nome, "data-i": i});
      b.onclick = () => {
        EPT[pagina] = i;
        if (aba !== base) irPara(aba);
        else {
          mostrarParte();
          if (scrollY > barra.offsetTop) scrollTo({top: 0});
        }
      };
      return b;
    }),
  );
  conteudo.prepend(barra);
  mostrarParte();
  requestAnimationFrame(() => {
    centrar(barra, barra.querySelector('[aria-pressed="true"]'));
    marcarMais(barra);
  });
}
function mostrarParte() {
  const i = EPT[paginaDaAba(base)];
  conteudo.querySelectorAll(":scope > .partes button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.i === i)));
  [...conteudo.children].forEach((x) => {
    if (x.dataset.parte != null) x.classList.toggle("fora-da-parte", +x.dataset.parte !== i);
  });
  if (INDICE.secs.length) montarIndice(1); // "Nesta página" acompanha a parte aberta
}
// Abre a parte em que está um elemento, para a busca e os atalhos chegarem a ele.
function abrirParteDe(no) {
  const x = no && no.closest("#conteudo > [data-parte]");
  if (!x || !x.classList.contains("fora-da-parte")) return;
  EPT[paginaDaAba(base)] = +x.dataset.parte;
  mostrarParte();
}
