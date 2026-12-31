// Teste de fumaça: abre cada página de docs/ num navegador simulado (jsdom), com o D3 e o Lucide
// que o site publica em docs/vendor/, e falha se aparecer erro de JavaScript ou ícone que não desenhou. Também abre uma ficha "Entenda", o glossário e o
// explorador de dados. Limite: o jsdom não desenha nem mede SVG (getTotalLength, getBBox), então esses erros são ignorados
// e a aparência não é conferida; isso continua exigindo um navegador de verdade.
const fs = require("fs"), path = require("path"), {JSDOM, VirtualConsole} = require("jsdom");
const IGNORAR = /getTotalLength|getPointAtLength|getBBox|getComputedTextLength|Not implemented/;
const COM_FICHA = new Set(["juros.html", "brasil.html", "fiscal.html", "exterior.html"]);
const pasta = process.argv[2] || "../../docs";

function abrir(arquivo, hash) {
  return new Promise((ok) => {
    // os mesmos arquivos que o site publica (vendor/, ao lado da página); o modo --pagina não tem a pasta nos argumentos
    const LIBS = Object.fromEntries(["d3.min.js", "lucide.min.js", "catalogo.js", "site.js"].map((n) => [n, fs.readFileSync(path.join(path.dirname(arquivo), "vendor", n), "utf8")]));
    let html = fs.readFileSync(arquivo, "utf8").replace(/<script[^>]*src="[^"]*\/([^/"?]+)[^"]*"[^>]*><\/script>/g, (m, n) => LIBS[n] ? `<script>${LIBS[n]}</script>` : "")
      .replace(/<link rel="stylesheet" href="vendor[^>]*>/, () => `<style>${fs.readFileSync(path.join(path.dirname(arquivo), "vendor", "estilo.css"), "utf8")}</style>`);
    const erros = [], vc = new VirtualConsole();
    vc.on("jsdomError", (e) => { const t = String((e && e.message) || e); if (!IGNORAR.test(t)) erros.push(t.slice(0, 300)); });
    const dom = new JSDOM(html, {runScripts: "dangerously", pretendToBeVisual: true, url: "https://exemplo.test/" + path.basename(arquivo) + (hash ? (hash.startsWith("?") ? hash : "#" + hash) : ""), virtualConsole: vc,
      beforeParse(w) {
        w.matchMedia = () => ({matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}});
        w.ResizeObserver = class { observe() {} disconnect() {} }; w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
        w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
        w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
        w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
        const ql = path.join(path.dirname(arquivo), "quantlab.json");  // base do Quant Lab (etapa 11), carregada sob demanda
        const doSite = (u) => { const m = /^mercados\/\w+\.json$/.test(u) && path.join(path.dirname(arquivo), u); return m && fs.existsSync(m) ? m : null; };  // histórico da aba Gráficos
        const b3 = (u) => {  // Mercado agora (23/12/2026): respostas da B3 no formato real, com valores de exemplo só para o teste
          const sim = u.split("/").pop(), Msg = {dtTm: "2026-01-06 11:00:00"};
          if (u.includes("instrumentQuotation")) return {Msg, Trad: [{scty: {SctyQtn: {curPrc: 10, prcFlcn: 1.5, minPric: 9.8, maxPric: 10.1}}}]};
          if (u.includes("DailyFluctuationHistory")) return {TradgFlr: {date: "2026-01-06", scty: {lstQtn: [{closPric: 10, dtTm: "10:00:00"}, {closPric: 10.2, dtTm: "11:00:00"}]}}};
          const ct = (symb, a) => ({symb, asset: {AsstSummry: {mtrtyCode: "20" + a + "-01-04", tradQty: 5, opnCtrcts: 9}}, SctyQtn: {curPrc: 13.6, prvsDayAdjstmntPric: 13.5}});
          return {Msg, Scty: [ct(sim + "F28C005600", 28), ...[30, 28, 29].map((a) => ct(sim + "F" + a, a))]};  // a B3 manda opções junto dos futuros, fora de ordem
        };
        w.fetch = async (u) => (String(u).startsWith("https://cotacao.b3.com.br/") ? {ok: true, json: async () => b3(String(u))}
          : String(u).includes("quantlab.json") && fs.existsSync(ql) ? {ok: true, json: async () => JSON.parse(fs.readFileSync(ql, "utf8"))}
          : doSite(u) ? {ok: true, json: async () => JSON.parse(fs.readFileSync(doSite(u), "utf8"))}
          : {ok: true, json: async () => [], text: async () => "data,valor\n2026-01-02,1.5\n2026-01-05,\n2026-01-06,1.7\n"});
      }});
    setTimeout(() => {
      const consulta = hash && hash.startsWith("?") ? hash.split("#")[0] : ""; if (consulta) hash = hash.split("#")[1] || "";  // ?aula=... (etapa 14)
      const d = dom.window.document, r = {pagina: path.basename(arquivo) + consulta + (hash ? "#" + hash : ""), secoes: d.querySelectorAll("section.bloco").length, entenda: d.querySelectorAll("button.entenda").length, erros, ticker: d.querySelectorAll(".ticker .it").length, noticias: !!d.getElementById("ultimas-noticias")};
      // página dividida em partes: toda seção tem de estar na lista de 405_partes_das_paginas.js
      r.semParte = dom.window.eval(`(() => { const ts = (PARTES[paginaDaAba(base)] || []).filter((x) => x[1] === base && x[2]).flatMap((x) => x[2]);
        return ts.length ? [...conteudo.children].map(tituloDaSecao).filter((t) => t && !ts.some((c) => t.startsWith(c))) : []; })()`);
      if ((d.getElementById("conteudo") || d.body).textContent.includes("[object ")) erros.push("texto \"[object …]\" na página: elemento passado como texto");
      if (r.pagina === "aovivo.html") {  // Mercado agora – ao vivo: cada aba abre sem erro e mostra o que promete
        const abrir = (k) => d.querySelector(`.av-abas button[data-v=${k}]`).click(), q = (s) => d.querySelectorAll(s).length, av = {abas: q(".av-abas button")};
        ["eua", "di", "dap", "dolar", "moedas", "mundo", "calor", "destaques", "commodities", "cripto", "brasil"].forEach((k) => { abrir(k); av[k] = q(".av-corpo .av-quadro") + q(".av-corpo .av-tab tbody tr") + q(".av-corpo select option"); });
        r.av = av;
        abrir("commodities"); d.querySelector(".av-corpo .qh-per button[data-v='5D']").click();  // o prazo refaz o quadro e vale para a próxima aba
        const quadro = () => decodeURIComponent(d.querySelector(".av-corpo .av-grafico .av-quadro")?.src || "");
        if (!quadro().includes("BCOUSD|5D")) erros.push("Mercado agora: o prazo de 5 dias não chegou ao gráfico");
        abrir("eua"); if (!quadro().includes("AAPL|5D")) erros.push("Mercado agora: o prazo escolhido não passou para a outra aba");
        d.querySelector(".av-corpo .qh-per button[data-v='1D']").click();
        abrir("di"); const ordem = [...d.querySelectorAll(".av-corpo .av-tab tbody tr td:first-child")].map((x) => x.textContent).join();
        if (ordem !== "DI1F28,DI1F29,DI1F30") erros.push("Mercado agora: contratos fora da ordem de vencimento: " + ordem);
        if (!d.querySelector(".av-corpo").textContent.includes("último negócio de 06/01")) erros.push("Mercado agora: DI sem a nota do que é comparado");
        abrir("dolar"); if (/F28C005600/.test(d.querySelector(".av-corpo").textContent)) erros.push("Mercado agora: opção listada como contrato futuro"); abrir("brasil");
        // faixa do alto (29/12/2026): todo item diz de quando é, e o dólar que vem do futuro diz que é futuro
        const itens = [...d.querySelector(".ticker-grupo").children].map((x) => x.textContent);
        const semData = [...d.querySelector(".ticker-grupo").children].filter((x) => !/^(–|undefined|null)?$/.test(x.querySelector("b").textContent) && !x.querySelector("small.q").textContent).map((x) => x.textContent);
        if (semData.length) erros.push("Faixa: item sem data nem \"agora\": " + semData.join(" | "));
        if (!itens.some((t) => t.startsWith("Dólar futuro")) || !itens.some((t) => t.startsWith("Ibovespa") && t.endsWith("fech. 06/01"))) erros.push("Faixa: dólar futuro ou data do pregão sem aviso: " + itens.slice(0, 2).join(" | "));
        if ([...d.querySelectorAll(".av-corpo .av-tab tbody td")].some((x) => x.textContent === "…")) erros.push("Mercado agora: ações continuam buscando depois da resposta");
        if (av.abas !== 11 || Object.values(av).some((n) => !n)) erros.push("Mercado agora: aba vazia " + JSON.stringify(av));
      }
      const semIcone = [...new Set([...d.querySelectorAll("i[data-lucide]")].map((x) => x.getAttribute("data-lucide")))];
      if (semIcone.length) erros.push("ícone que não desenhou: " + semIcone.join(", "));
      const b = d.querySelector("button.entenda");
      if (b) { b.click(); r.ficha = d.getElementById("painel-ed").open && d.querySelectorAll("#ed-corpo h3").length > 0; }
      if (r.pagina === "index.html" || r.pagina === "index.html#monitor") {  // visão geral do mercado (etapa 02); monitor e mapa em aba própria desde 15/12/2026
        r.vg = {linhas: d.querySelectorAll("table.vg-tab tbody tr").length, mapa: d.querySelectorAll(".vg-mapa-l:not(.cab)").length,
          mudou: d.querySelectorAll(".vg-mudou").length, curvas: d.querySelectorAll(".vg-curva svg").length, entenda: d.querySelectorAll(".vg-ent").length,
          carta: !!d.querySelector("article.carta"), abas: dom.window.getComputedStyle(d.querySelector(".rn-abas") || d.body).display, politica: !!d.getElementById("politica-resumo")};
        const bi = d.querySelector(".vg-info"); if (bi) { bi.click(); r.vg.ficha = d.getElementById("painel-ed").open && d.querySelectorAll("#ed-corpo h3").length > 0; d.getElementById("painel-ed").close(); }
        const nf = d.querySelector('button.mm-nm[data-id="nfci"]');  // "Entenda" no painel do gráfico (22/12/2026)
        if (nf) { nf.click(); r.vg.entendaPainel = d.querySelector("#ed-corpo details.qh-ent")?.textContent || ""; d.getElementById("painel-ed").close(); }
        const cb = d.querySelector(".vg-pers-in input[data-id]"), salvar = [...d.querySelectorAll(".vg-pers-in button")].find((x) => x.textContent === "Salvar");
        if (cb && salvar) { cb.checked = !cb.checked; salvar.click(); try { r.vg.pref = JSON.parse(dom.window.localStorage.getItem("visao_geral") || "{}"); } catch (e) { r.vg.pref = null; } }
      }
      if (hash === "graficos") {  // gráficos de mercado (21/12/2026): o gráfico, a comparação e a tabela
        const sec = d.getElementById("graficos-de-mercado"), n = d.querySelectorAll("tr[data-busca]").length;
        r.gr = {ativos: n, nome: sec?.querySelector(".gr-topo h3")?.textContent, grafico: !!sec?.querySelector(".grafico svg path"), frase: sec?.querySelector(".mm-frase")?.textContent || "",
          meses: d.querySelectorAll(".gr-meses tbody tr").length, juntos: d.querySelectorAll(".gr-co > div").length};
        sec?.querySelector(".gr-cab button[data-v=varios]")?.click(); r.gr.lado = d.querySelectorAll(".gr-grade .gr-mini").length;
      }
      if (hash === "indicesglobais") {  // índices globais (23/12/2026): ranking, tabelas, gráfico e guia
        r.ig = {ranking: d.querySelectorAll(".ig-rank > div").length, linhas: d.querySelectorAll(".ig-tab tbody tr:not(.vg-grupo)").length, guia: d.querySelectorAll(".ig-guia h4").length,
          grafico: !!d.querySelector("section.bloco .grafico svg path")};
        const usd = d.querySelector('.qh-per[aria-label="Moeda"] button[data-v=usd]'); if (usd) { const n = r.ig.ranking; usd.click(); r.ig.usd = d.querySelectorAll(".ig-rank > div").length; r.ig.semHedge = r.ig.usd < n; }
      }
      if (hash === "curva") {  // curva e ferramentas de renda fixa (etapa 03)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
        const tem = (t) => tits.some((x) => x.startsWith(t));
        r.rf = {curva: tem("Curva prefixada (DI1)"), selic: tem("Selic implícita na curva"), real: tem("Curva real (NTN-B)"), implicita: tem("Inflação implícita"),
          calc: tem("Calculadora de títulos"), carry: tem("Carry e roll-down"), choques: tem("Choques na curva"), comparacao: tem("Prefixado, pós-fixado"),
          entenda: d.querySelectorAll("section.bloco details.explica summary").length, graficos: d.querySelectorAll("section.bloco .grafico svg").length};
        const taxa = d.getElementById("rf-taxa");
        if (taxa) { const sec = taxa.closest("section"), t0 = [...sec.querySelectorAll(".leitura")].map((x) => x.textContent).join("|");
          taxa.value = "20"; taxa.dispatchEvent(new dom.window.Event("input")); r.rf.calcMudou = [...sec.querySelectorAll(".leitura")].map((x) => x.textContent).join("|") !== t0; }
        const pr = d.getElementById("rf-premio");
        if (pr) { const tb = pr.closest("section").querySelector("table tbody tr td:nth-child(4)"), t0 = tb && tb.textContent; pr.value = "30"; pr.dispatchEvent(new dom.window.Event("input"));
          const tb2 = pr.closest("section").querySelector("table tbody tr td:nth-child(4)"); r.rf.premioMudou = !!tb2 && tb2.textContent !== t0; }
      }
      if (["academia", "laboratorios", "casos", "progresso"].includes(hash) || (!hash && path.basename(arquivo) === "academia.html")) {  // Macro Academy (etapa 14)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent), tem = (t) => tits.some((x) => x.startsWith(t));
        r.ac = {tits: tits.length, aula: !!consulta, aulas: d.querySelectorAll(".ac-aulas li").length, graficos: d.querySelectorAll("section.bloco svg").length,
          exercicios: d.querySelectorAll(".ac-ex").length, labs: tem("Laboratório:") || tem("Laboratórios"), casos: tem("Estudos de caso"), progresso: tem("Seu progresso na Academia"),
          formulas: tem("Fórmulas"), glossario: tem("Glossário da Academia"), completo: !!d.querySelector(".ac-completo-bloco")};
        if (consulta) {  // responde um exercício e confere que o progresso foi guardado
          const b = d.querySelector(".ac-ex .ac-op"); r.ac.op = !!b; if (b) b.click();
          try { r.ac.salvo = !!dom.window.localStorage.getItem("academia_v1"); } catch (e) { r.ac.salvo = false; }
        }
      }
      if (["conceitos", "assistente", "bancoscentrais"].includes(hash)) {  // partes do antigo Research (Academia e Brasil desde 15/12/2026)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent), tem = (t) => tits.some((x) => x.startsWith(t));
        r.rs = {conceito: tem("Conceito da semana"), mudou: tem("O que mudou"), entenda: tem("Entenda o impacto"), panorama: tem("Panorama por área"),
          eventos: tem("Eventos monetários e fiscais"), regras: tem("Regras e limitações do briefing"), fatos: d.querySelectorAll(".rs-fato").length,
          selos: d.querySelectorAll(".rs-selo").length, bc: tem("Comunicação do Fed: como ler"), fed: tem("Fed (FOMC): tom do comunicado"),
          metodo: tem("Índice de tom: método e limitações"), assistente: tem("Assistente de pesquisa"), consultas: d.querySelectorAll(".rs-consulta").length,
          tabelas: d.querySelectorAll("section.bloco table").length, graficos: d.querySelectorAll("section.bloco svg").length};
      }
      if (hash === "quantlab") {  // Quant Lab (etapa 11)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent), tem = (t) => tits.some((x) => x.startsWith(t));
        const sel = [...d.querySelectorAll("select")].find((x) => x.getAttribute("aria-label") === "Ferramenta");
        r.ql = {lab: tem("Quant Lab – estudos"), estudos: tem("Estudos prontos do Quant Lab"), cuidados: tem("Cuidados com estatística"), series: tem("Séries disponíveis no Quant Lab"),
          refs: tem("Referências do Quant Lab"), ferramentas: sel ? sel.options.length : 0, cartoes: d.querySelectorAll(".ql-estudo").length, temas: d.querySelectorAll("section.bloco details.explica summary").length,
          leitura: !!d.querySelector(".ql-res .leitura"), graficos: d.querySelectorAll(".ql-res svg").length, tutorial: !!d.querySelector(".ql-tut"), aviso: !!d.querySelector(".q-aviso")};
        if (sel) { const res = d.querySelector(".ql-res"), t0 = res.textContent; sel.value = "var"; sel.dispatchEvent(new dom.window.Event("change")); r.ql.mudou = res.textContent !== t0 && !!res.querySelector("table"); }
      }
      if (hash === "indicadores") {  // indicadores próprios (etapa 10)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
        const tem = (t) => tits.some((x) => x.startsWith(t));
        r.ip = {comoler: tem("Como ler os indicadores próprios"), icf: tem("Índice de condições financeiras"), fiscal: tem("Índice de estresse fiscal"), surpresas: tem("Índices de surpresas"),
          regimes: tem("Regimes macroeconômicos"), aversao: tem("Índice de aversão ao risco"), pressao: tem("Índice de pressão inflacionária"), simulador: tem("Simulador de pesos"),
          versoes: tem("Versões, validação"), entenda: d.querySelectorAll("section.bloco details.explica summary").length, graficos: d.querySelectorAll("section.bloco .grafico svg").length};
        const inp = d.querySelector('[id^="ip-sim-"]');
        if (inp) { const sec = inp.closest("section"), t0 = sec.querySelector('[aria-live]').textContent;
          inp.value = "5"; inp.dispatchEvent(new dom.window.Event("input")); r.ip.simMudou = sec.querySelector('[aria-live]').textContent !== t0; }
      }
      if (hash === "monetaria") {  // política monetária (etapa 04)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
        const tem = (t) => tits.some((x) => x.startsWith(t));
        r.pm = {painel: tem("Política monetária hoje"), expect: tem("Monitor de expectativas"), copom: tem("Calendário e histórico de decisões do Copom"),
          ciclos: tem("Ciclos de alta e de corte"), tom: tem("Tom da comunicação"), com: tem("Comunicados do Copom"), reacao: tem("Reação do mercado"), taylor: tem("Regra de Taylor: a Selic"),
          transm: tem("Mecanismos de transmissão"), estudo: tem("Ciclos passados"), entenda: d.querySelectorAll("section.bloco details.explica summary").length, graficos: d.querySelectorAll("section.bloco .grafico svg").length,
          diff: d.querySelectorAll(".pm-diff p").length};
        const nt = d.getElementById("pm-neutro");
        if (nt) { const sec = nt.closest("section"), t0 = [...sec.querySelectorAll(".leitura")].map((x) => x.textContent).join("|");
          nt.value = "8"; nt.dispatchEvent(new dom.window.Event("input")); r.pm.taylorMudou = [...sec.querySelectorAll(".leitura")].map((x) => x.textContent).join("|") !== t0; }
        const no = d.querySelectorAll(".pm-no")[2];
        if (no) { const i0 = d.querySelector(".pm-diag-info").textContent; no.dispatchEvent(new dom.window.MouseEvent("click", {bubbles: true})); r.pm.diagMudou = d.querySelector(".pm-diag-info").textContent !== i0; }
      }
      if (hash === "divida") {  // dívida, leilões e expectativas (etapa 05)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
        const tem = (t) => tits.some((x) => x.startsWith(t));
        r.pf = {medidas: tem("Três medidas da dívida"), custo: tem("Custo da dívida"), prazo: tem("Prazo médio"), comp: tem("Composição por indexador"), crono: tem("Cronograma de vencimentos"),
          rolagem: tem("Emissões, resgates"), leiloes: tem("Monitor de leilões"), expect: tem("Expectativas fiscais"), renuncias: tem("Gastos tributários"), entenda: tem("Entenda as estatísticas fiscais"),
          fontes: tem("Catálogo das fontes fiscais"), explica: d.querySelectorAll("section.bloco details.explica summary").length, graficos: d.querySelectorAll("section.bloco .grafico svg").length};
      }
      if (hash === "economia") {  // inflação, atividade, trabalho e nowcasts (etapa 06)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
        const tem = (t) => tits.some((x) => x.startsWith(t));
        r.er = {divulg: tem("Últimas divulgações"), doze: tem("Inflação em 12 meses"), saar: tem("Ritmo recente"), nucleos: tem("Sete dos nove núcleos"), cat: tem("Serviços, bens industriais"),
          contrib: tem("Contribuição de cada grupo"), dif: tem("Difusão"), saz: tem("Sazonalidade do IPCA"), pib: tem("PIB por componente"), mensais: tem("Indicadores mensais"),
          energia: tem("Energia e comércio exterior"), conf: tem("Confiança de famílias e empresas"), credito: tem("Concessões de crédito com ajuste sazonal"), anp: tem("Vendas de combustíveis (ANP)"), trab: tem("Mercado de trabalho"), renda: tem("Renda e emprego formal"), nowcast: tem("Nowcasts"),
          entenda: tem("Entenda: inflação"), fontes: tem("Fontes, limitações"), temas: d.querySelectorAll("section.bloco details.explica summary").length, graficos: d.querySelectorAll("section.bloco .grafico svg").length};
      }
      if (hash === "exterior") {  // comparações entre países (vieram do Global Macro em 31/12/2026)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent), tem = (t) => tits.some((x) => x.startsWith(t));
        r.ex = {comparacao: tem("Comparação entre economias"), moedas: tem("Moedas, câmbio real"), risco: tem("Risco geopolítico"), calor: d.querySelectorAll("table.calor td[title]").length};
      }
      if (hash === "global") {  // Global Macro: EUA detalhado, fiscal americano e comparações (etapa 07)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
        const tem = (t) => tits.some((x) => x.startsWith(t));
        r.gm = {fed: tem("Fed: decisões do FOMC"), curva: tem("Curva americana"), inflacao: tem("Inflação americana"), trabalho: tem("Mercado de trabalho: JOLTS"), atividade: tem("Atividade e crédito"),
          divida: tem("Dívida pública americana"), deficit: tem("Déficit, receitas"), juros: tem("Juros da dívida"), leiloes: tem("Leilões de Treasuries"),
          estrangeiros: tem("Quem tem Treasuries"), entenda: tem("Entenda: economia global"), fontes: tem("Fontes, limitações e referências da economia global"),
          temas: d.querySelectorAll("section.bloco details.explica summary").length, graficos: d.querySelectorAll("section.bloco .grafico svg").length};
      }
      if (hash === "liquidez") {  // liquidez global, condições financeiras, fluxos e commodities (etapa 08)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
        const tem = (t) => tits.some((x) => x.startsWith(t));
        const no = d.querySelectorAll(".pm-diag .pm-no");
        let mudou = false;
        if (no.length > 1) { const info = d.querySelector(".pm-diag-info"), t0 = info.textContent; no[1].dispatchEvent(new dom.window.MouseEvent("click", {bubbles: true})); mudou = info.textContent !== t0; }
        r.lq = {fed: tem("Fed: balanço"), bcs: tem("Bancos centrais pelo mundo"), condicoes: tem("Condições financeiras globais"), fluxos: tem("Fluxos de capital"), cot: tem("Posicionamento em futuros"),
          commodities: tem("Commodities: preços"), estoques: tem("Estoques de petróleo"), curvas: tem("Curvas futuras"), usda: tem("Oferta e demanda mundial"), relacoes: tem("Commodities, câmbio"),
          transmissao: tem("Transmissão de choques"), entenda: tem("Entenda: liquidez global"), fontes: tem("Fontes, limitações e referências da liquidez"),
          nos: no.length, diagrama: mudou, temas: d.querySelectorAll("section.bloco details.explica summary").length, graficos: d.querySelectorAll("section.bloco .grafico svg").length};
      }
      if (hash === "creditoprivado") {  // crédito privado: spreads, emissões, estoque, exterior e simulador (etapa 09)
        const tits = [...d.querySelectorAll("section.bloco h2")].map((h) => h.textContent);
        const tem = (t) => tits.some((x) => x.startsWith(t));
        let simMudou = false;
        const pdc = d.getElementById("cp-sim-pd");
        if (pdc) { const sec = pdc.closest("section"), t0 = sec.querySelector("table").textContent; pdc.value = "5"; pdc.dispatchEvent(new dom.window.Event("input")); simMudou = sec.querySelector("table").textContent !== t0; }
        r.cp = {secundario: tem("Spreads no mercado secundário"), historico: tem("Histórico dos spreads"), ofertas: tem("Emissões primárias"), estoque: tem("Estoque, concentração"),
          monitor: tem("Monitor de refinanciamento"), exterior: tem("Crédito corporativo nos EUA"), ciclo: tem("Ciclo do crédito"), simulador: tem("Simulador educacional de perda esperada"),
          entenda: tem("Entenda: crédito privado"), fontes: tem("Fontes, limitações e referências do crédito privado"), sim: simMudou,
          pontos: d.querySelectorAll("section.bloco .grafico svg circle title").length, temas: d.querySelectorAll("section.bloco details.explica summary").length, graficos: d.querySelectorAll("section.bloco .grafico svg").length};
      }
      if (r.pagina === "fiscal.html") {  // simulador da dívida ampliado (etapa 05)
        const ch = d.getElementById("sim-choque");
        if (ch) { const sec = ch.closest("section"), t0 = sec.querySelector(".leitura").textContent; ch.value = "2"; ch.dispatchEvent(new dom.window.Event("input"));
          r.sim = {mudou: sec.querySelector(".leitura").textContent !== t0, tabelas: sec.querySelectorAll("table").length, pers: !!sec.querySelector('button[aria-pressed="true"]')}; }
      }
      d.getElementById("btn-glossario").click(); r.glossario = d.querySelectorAll("#ed-corpo .gl-lista dt").length;
      const lb = d.querySelector(".link-botao");
      if (lb && r.pagina === "dados.html") { lb.click(); setTimeout(() => { r.explorador = !!d.querySelector(".expl-area svg"); ok(r); }, 500); }
      else { ok(r); }
    }, 1500);
  });
}

// Cada página roda num processo próprio, porque o jsdom não para as animações de uma página fechada.
const {execFileSync} = require("child_process");
if (process.argv[2] === "--pagina") {
  abrir(process.argv[3], process.argv[4]).then((r) => { process.stdout.write(JSON.stringify(r)); process.exit(0); });
} else {
  const paginas = fs.readdirSync(pasta).filter((f) => f.endsWith(".html") && !fs.readFileSync(path.join(pasta, f), "utf8").includes("http-equiv=\"refresh\"")).sort();  // sem os endereços antigos, que só redirecionam
  if (paginas.includes("academia.html")) paginas.push("academia.html#laboratorios", "academia.html#casos", "academia.html#progresso", "academia.html?aula=rf-duration#academia", "academia.html?aula=m-taylor#academia");  // Macro Academy (etapa 14)
  if (paginas.includes("index.html")) paginas.push("index.html#monitor");  // monitor de mercado e mapa de calor (aba própria desde 15/12/2026)
  if (paginas.includes("bolsa.html")) paginas.push("bolsa.html?ativo=sp500#graficos", "bolsa.html#indicesglobais");  // gráficos de mercado (21/12/2026)
  if (paginas.includes("juros.html")) paginas.push("juros.html#curva");  // aba extra da página Juros
  if (paginas.includes("brasil.html")) paginas.push("brasil.html#monetaria");  // aba Política monetária (etapa 04)
  if (paginas.includes("brasil.html")) paginas.push("brasil.html#indicadores");  // aba Indicadores próprios (etapa 10)
  if (paginas.includes("academia.html")) paginas.push("academia.html#quantlab", "academia.html#conceitos", "academia.html#assistente", "academia.html?q=ntn-b#assistente");  // Quant Lab e partes do Research (Academia desde 15/12/2026)
  if (paginas.includes("exterior.html")) paginas.push("exterior.html#bancoscentrais", "exterior.html#exterior");  // comunicação do Fed e comparações entre países (31/12/2026)
  if (paginas.includes("fiscal.html")) paginas.push("fiscal.html#divida");  // aba Dívida, leilões e expectativas (etapa 05)
  if (paginas.includes("atividade.html")) paginas.push("atividade.html#economia");  // aba Economia real (etapa 06)
  if (paginas.includes("exterior.html")) paginas.push("exterior.html#global");  // aba Global Macro (etapa 07)
  if (paginas.includes("exterior.html")) paginas.push("exterior.html#liquidez");  // aba Liquidez global (etapa 08)
  if (paginas.includes("juros.html")) paginas.push("juros.html#creditoprivado");  // aba Crédito privado (etapa 09)
  let falhou = paginas.length === 0;
  for (const p of paginas) {
    let r;
    const [arq0, hash0] = p.split("#"), [arq, q] = arq0.split("?"), hash = q ? "?" + q + "#" + (hash0 || "") : hash0;
    try { r = JSON.parse(execFileSync(process.execPath, [__filename, "--pagina", path.join(pasta, arq), ...(hash ? [hash] : [])], {encoding: "utf8", maxBuffer: 1 << 24, timeout: 120000})); }
    catch (e) { r = {pagina: p, secoes: 0, entenda: 0, glossario: 0, erros: ["a página não terminou de abrir: " + String(e.message).slice(0, 200)]}; }
    const problemas = [...r.erros];
    if (!r.secoes) problemas.push("nenhuma seção desenhada");
    if ((r.semParte || []).length) problemas.push("seção fora das partes da página: " + r.semParte.join("; "));
    if (!r.glossario) problemas.push("glossário vazio");
    if (!(r.ticker >= 5)) problemas.push("faixa de números ausente");  // em todas as páginas desde 15/12/2026
    if (COM_FICHA.has(p) && (!r.entenda || !r.ficha)) problemas.push("sem botão Entenda ou ficha não abriu");
    if (p.endsWith("#graficos")) {
      const v = r.gr || {};
      if (!(v.ativos >= 40)) problemas.push(`gráficos de mercado com ${v.ativos || 0} ativos`);
      if (v.nome !== "S&P 500" || !v.grafico || !/^S&P 500: [+−]\d/.test(v.frase)) problemas.push("gráfico do S&P 500 não abriu pelo link: " + JSON.stringify(v));
      if (!(v.meses >= 10) || !(v.juntos >= 5) || !(v.lado >= 5)) problemas.push("mês a mês, quem andou junto ou lado a lado incompletos: " + JSON.stringify(v));
    }
    if (p === "index.html") {  // Resumo: curvas, carta do dia e quadro de política; "O que mudou?" e "Entenda o cenário" saíram em 15/12/2026
      const v = r.vg || {};
      if (!(v.curvas >= 3)) problemas.push("curvas não desenhadas");
      if (v.mudou) problemas.push(`"O que mudou?" voltou ao Resumo (${v.mudou} blocos)`);
      if (!v.carta) problemas.push("resumo do dia (carta) ausente");
      if (v.abas !== "flex") problemas.push("resumo do dia sem o estilo das abas");
      if (!v.politica) problemas.push("quadro de política ausente no Resumo");
      if (!r.noticias) problemas.push("últimas notícias ausentes no Resumo");
    }
    if (p === "index.html#monitor") {
      const v = r.vg || {};
      if (!(v.linhas >= 15)) problemas.push(`monitor de mercado com ${v.linhas || 0} linhas`);
      if (!(v.mapa >= 15)) problemas.push("mapa de calor vazio");
      if (!v.ficha) problemas.push("ficha do monitor não abriu");
      if (!/O que mede: .+média desde 1971/.test(v.entendaPainel || "")) problemas.push("painel do NFCI sem o Entenda");
      if (!v.pref || !Array.isArray(v.pref.ocultos) || !v.pref.ocultos.length) problemas.push("personalização não foi salva");
    }
    if (p === "juros.html#curva") {
      const v = r.rf || {};
      ["curva", "selic", "real", "implicita", "calc", "carry", "choques", "comparacao"].forEach((k) => { if (!v[k]) problemas.push(`renda fixa: seção ${k} ausente`); });
      if (!(v.entenda >= 15)) problemas.push(`renda fixa: ${v.entenda || 0} explicações`);
      if (!(v.graficos >= 8)) problemas.push(`renda fixa: ${v.graficos || 0} gráficos`);
      if (!v.calcMudou) problemas.push("renda fixa: calculadora não reagiu à taxa");
      if (!v.premioMudou) problemas.push("renda fixa: prêmio não mudou a Selic implícita");
    }
    if (/#(conceitos|assistente|bancoscentrais)$/.test(p)) {  // partes do antigo Research
      const v = r.rs || {}, h = p.split("#")[1];
      if (h === "conceitos") {
        if (!v.entenda) problemas.push("entenda o momento: seção Entenda o impacto ausente");
        if (!v.conceito) problemas.push("entenda o momento: conceito da semana ausente");
        if (!(v.selos >= 3)) problemas.push("entenda o momento: rótulos de fato/hipótese ausentes");
      } else if (h === "bancoscentrais") {
        ["bc", "fed", "metodo"].forEach((k) => { if (!v[k]) problemas.push(`bancos centrais: seção ${k} ausente`); });
        if (!(v.graficos >= 1)) problemas.push("bancos centrais: gráfico do tom ausente");
      } else {
        if (!v.assistente) problemas.push("assistente ausente");
        if (!(v.consultas >= 1)) problemas.push("assistente: nenhuma consulta aberta");
        if (!(v.tabelas >= 1)) problemas.push("assistente: consulta sem tabela");
      }
    }
    if (p.startsWith("academia.html")) {  // Macro Academy (etapa 14)
      const v = r.ac || {}, h = p.split("#")[1];
      if (p.includes("?aula=")) {
        ["formulas", "op", "salvo", "completo"].forEach((k) => { if (!v[k]) problemas.push(`academia: aula sem ${k}`); });
        if (!(v.graficos >= 1)) problemas.push("academia: aula sem gráfico");
      } else if (["quantlab", "conceitos", "assistente"].includes(h)) { /* conferidos acima */
      } else if (h === "academia" || !h) { if (!(v.aulas >= 40)) problemas.push(`academia: ${v.aulas || 0} aulas listadas`); if (!v.glossario) problemas.push("academia: glossário ausente"); }
      else if (h === "laboratorios" && !v.labs) problemas.push("academia: laboratórios ausentes");
      else if (h === "casos" && !v.casos) problemas.push("academia: estudos de caso ausentes");
      else if (h === "progresso" && !v.progresso) problemas.push("academia: progresso ausente");
    }
    if (p === "academia.html#quantlab") {
      const v = r.ql || {};
      ["lab", "estudos", "cuidados", "series", "refs", "leitura", "tutorial", "aviso"].forEach((k) => { if (!v[k]) problemas.push(`quant lab: ${k} ausente`); });
      if (!(v.ferramentas >= 20)) problemas.push(`quant lab: ${v.ferramentas || 0} ferramentas`);
      if (!(v.cartoes >= 7)) problemas.push(`quant lab: ${v.cartoes || 0} estudos prontos`);
      if (!(v.temas >= 8)) problemas.push(`quant lab: ${v.temas || 0} explicações`);
      if (!(v.graficos >= 1)) problemas.push("quant lab: nenhum gráfico");
      if (!v.mudou) problemas.push("quant lab: trocar a ferramenta não mudou o resultado");
    }
    if (p === "brasil.html#indicadores") {
      const v = r.ip || {};
      ["comoler", "icf", "fiscal", "surpresas", "regimes", "aversao", "pressao", "simulador", "versoes"].forEach((k) => { if (!v[k]) problemas.push(`indicadores próprios: seção ${k} ausente`); });
      if (!(v.entenda >= 20)) problemas.push(`indicadores próprios: ${v.entenda || 0} explicações`);
      if (!(v.graficos >= 6)) problemas.push(`indicadores próprios: ${v.graficos || 0} gráficos`);
      if (!v.simMudou) problemas.push("indicadores próprios: simulador não reagiu ao peso");
    }
    if (p === "brasil.html#monetaria") {
      const v = r.pm || {};
      ["painel", "expect", "copom", "ciclos", "tom", "com", "reacao", "taylor", "transm", "estudo"].forEach((k) => { if (!v[k]) problemas.push(`política monetária: seção ${k} ausente`); });
      if (!(v.entenda >= 18)) problemas.push(`política monetária: ${v.entenda || 0} explicações`);
      if (!(v.graficos >= 10)) problemas.push(`política monetária: ${v.graficos || 0} gráficos`);
      if (!(v.diff >= 3)) problemas.push("política monetária: comparação de comunicados vazia");
      if (!v.taylorMudou) problemas.push("política monetária: regra de Taylor não reagiu ao juro neutro");
      if (!v.diagMudou) problemas.push("política monetária: diagrama não reagiu ao clique");
    }
    if (p === "atividade.html#economia") {
      const v = r.er || {};
      ["divulg", "doze", "saar", "nucleos", "cat", "contrib", "dif", "saz", "pib", "mensais", "energia", "conf", "credito", "anp", "trab", "renda", "nowcast", "entenda", "fontes"].forEach((k) => { if (!v[k]) problemas.push(`economia real: seção ${k} ausente`); });
      if (!(v.temas >= 30)) problemas.push(`economia real: ${v.temas || 0} explicações`);
      if (!(v.graficos >= 17)) problemas.push(`economia real: ${v.graficos || 0} gráficos`);
    }
    if (p === "exterior.html#exterior") {
      const v = r.ex || {};
      ["comparacao", "moedas", "risco"].forEach((k) => { if (!v[k]) problemas.push(`exterior: seção ${k} ausente`); });
      if (!(v.calor >= 60)) problemas.push(`exterior: mapa de calor com ${v.calor || 0} células`);
    }
    if (p === "exterior.html#global") {
      const v = r.gm || {};
      ["fed", "curva", "inflacao", "trabalho", "atividade", "divida", "deficit", "juros", "leiloes", "estrangeiros", "entenda", "fontes"].forEach((k) => { if (!v[k]) problemas.push(`global macro: seção ${k} ausente`); });
      if (!(v.temas >= 20)) problemas.push(`global macro: ${v.temas || 0} explicações`);
      if (!(v.graficos >= 15)) problemas.push(`global macro: ${v.graficos || 0} gráficos`);
    }
    if (p === "exterior.html#liquidez") {
      const v = r.lq || {};
      ["fed", "bcs", "condicoes", "fluxos", "cot", "commodities", "estoques", "curvas", "usda", "relacoes", "transmissao", "entenda", "fontes"].forEach((k) => { if (!v[k]) problemas.push(`liquidez global: seção ${k} ausente`); });
      if (!(v.nos >= 10)) problemas.push(`liquidez global: diagrama com ${v.nos || 0} quadros`);
      if (!v.diagrama) problemas.push("liquidez global: diagrama não responde ao clique");
      if (!(v.temas >= 15)) problemas.push(`liquidez global: ${v.temas || 0} explicações`);
      if (!(v.graficos >= 10)) problemas.push(`liquidez global: ${v.graficos || 0} gráficos`);
    }
    if (p === "juros.html#creditoprivado") {
      const v = r.cp || {};
      ["secundario", "historico", "estoque", "monitor", "exterior", "ciclo", "simulador", "entenda", "fontes"].forEach((k) => { if (!v[k]) problemas.push(`crédito privado: seção ${k} ausente`); });
      if (!v.sim) problemas.push("crédito privado: simulador não responde");
      if (!(v.pontos >= 100)) problemas.push(`crédito privado: dispersão com ${v.pontos || 0} debêntures`);
      if (!(v.temas >= 15)) problemas.push(`crédito privado: ${v.temas || 0} explicações`);
      if (!(v.graficos >= 6)) problemas.push(`crédito privado: ${v.graficos || 0} gráficos`);
    }
    if (p === "fiscal.html#divida") {
      const v = r.pf || {};
      ["medidas", "custo", "prazo", "comp", "crono", "rolagem", "leiloes", "expect", "renuncias", "entenda", "fontes"].forEach((k) => { if (!v[k]) problemas.push(`dívida: seção ${k} ausente`); });
      if (!(v.explica >= 19)) problemas.push(`dívida: ${v.explica || 0} explicações`);
      if (!(v.graficos >= 10)) problemas.push(`dívida: ${v.graficos || 0} gráficos`);
    }
    if (p === "fiscal.html") {
      const v = r.sim || {};
      if (!v.mudou) problemas.push("simulador: não reagiu ao choque na Selic");
      if (!(v.tabelas >= 3)) problemas.push(`simulador: ${v.tabelas || 0} tabelas (esperado trajetória, sensibilidade e decomposição)`);
    }
    if (p === "dados.html" && !r.explorador) problemas.push("explorador não desenhou o gráfico");
    console.log(`${problemas.length ? "FALHOU" : "ok"}  ${p}: ${r.secoes} seções, ${r.entenda} botões Entenda${problemas.length ? " | " + problemas.join(" | ") : ""}`);
    if (problemas.length) falhou = true;
  }
  process.exit(falhou ? 1 : 0);
}
