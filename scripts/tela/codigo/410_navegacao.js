const VISOES = {
  bancoscentrais: {
    titulo: "Brasil – comunicação dos bancos centrais",
    datas: () => [HOJE_PAG],
    desenhar: visaoBancosCentrais,
    cobertura: () =>
      `${(((RS.bc || {}).copom || {}).tom || []).length} comunicados do Copom · ${(((RS.bc || {}).fed || {}).tom || []).length} comunicados do Fed · página gerada em ${D.gerado}`,
    rodape:
      "Textos oficiais do Banco Central do Brasil e do Federal Reserve, guardados sem alteração. Índice de tom experimental, feito por contagem de palavras de listas públicas.",
  },
  assistente: {
    titulo: "Macro Academy – assistente de pesquisa",
    datas: () => [HOJE_PAG],
    desenhar: visaoAssistente,
    cobertura: () =>
      `${((RS.assistente || {}).consultas || []).length} consultas prontas · ${((RS.assistente || {}).estudos || []).length} estudos do Quant Lab · página gerada em ${D.gerado}`,
    rodape:
      "Consultas calculadas por regras fixas sobre as séries do site, com fontes, metodologia e limitações. A busca escolhe a consulta mais parecida; não há IA interpretando a pergunta.",
  },
  conceitos: {
    titulo: "Macro Academy – entenda o momento",
    datas: () => [HOJE_PAG],
    desenhar: visaoConceitos,
    cobertura: () =>
      `${((n) => n + (n === 1 ? " tema" : " temas"))(((RS.briefing || {}).entenda || []).length)} · referência ${(RS.briefing || {}).data ? fd(RS.briefing.data) : "–"} · página gerada em ${D.gerado}`,
    rodape:
      "Temas ligados a gatilhos fixos nas séries do site (config/research.json); mecanismos e cadeias de transmissão revisados no projeto; hipóteses marcadas como tais. Material educativo: não é recomendação de investimento.",
  },
  academia: {
    titulo: "Macro Academy – trilhas e aulas",
    datas: () => [HOJE_PAG],
    desenhar: visaoAcademia,
    cobertura: () =>
      `${acAulas().length} aulas em ${(ACC.trilhas || []).length} trilhas · ${(ACC.laboratorios || []).length} laboratórios · ${(ACC.casos || []).length} estudos de caso · página gerada em ${D.gerado}`,
    rodape:
      "Conteúdo original do projeto (config/academia/). Os gráficos usam as séries públicas do site (docs/quantlab.json), com a fonte de cada uma. Material educativo: não é recomendação de investimento.",
  },
  laboratorios: {
    titulo: "Macro Academy – laboratórios",
    datas: () => [HOJE_PAG],
    desenhar: visaoLaboratorios,
    cobertura: () => `contas feitas no navegador · página gerada em ${D.gerado}`,
    rodape:
      "Simuladores com hipóteses escolhidas por você e, quando indicado, com séries públicas do site. Resultados ilustram conceitos e não são previsão nem recomendação.",
  },
  casos: {
    titulo: "Macro Academy – estudos de caso",
    datas: () => [HOJE_PAG],
    desenhar: visaoCasos,
    cobertura: () => `${(ACC.casos || []).length} episódios · página gerada em ${D.gerado}`,
    rodape:
      "Linhas do tempo montadas a partir de comunicados oficiais (Banco Central, Copom, Federal Reserve, IBGE, Tesouro) e de fatos públicos de cada data. O que só se soube depois fica numa seção separada.",
  },
  progresso: {
    titulo: "Macro Academy – seu progresso",
    datas: () => [HOJE_PAG],
    desenhar: visaoProgresso,
    cobertura: () => "progresso guardado só neste navegador",
    rodape: "Sem login e sem envio para servidor: aulas lidas e respostas ficam no armazenamento local do navegador (localStorage).",
  },
  dados: {
    titulo: "Dados – qualidade, catálogo e explorador",
    datas: () => [HOJE_PAG],
    desenhar: visaoDados,
    cobertura: () => `situação calculada em ${D.gerado}`,
    rodape:
      "Catálogo em config/catalogo/series.json. Os arquivos ficam no repositório público do projeto; cada um segue as condições de uso da sua fonte.",
  },
  quantlab: {
    titulo: "Macro Academy – Quant Lab: estudos estatísticos e de risco",
    datas: () => [HOJE_PAG],
    desenhar: visaoQuantLab,
    cobertura: () => `séries do laboratório geradas em ${D.gerado}`,
    rodape:
      "Contas feitas no navegador com as séries do site (docs/quantlab.json). Métodos conferidos contra NumPy, SciPy e statsmodels. Resultados descrevem o passado e não são recomendação de investimento.",
  },
  monitor: {
    titulo: "Monitor de mercado e mapa de calor",
    datas: () => [HOJE_PAG],
    desenhar: () => visaoGeral("monitor"),
    cobertura: () => `números de ${/^\d{4}-/.test(VG.gerado || "") ? fd(VG.gerado) : VG.gerado || D.gerado}`,
    rodape: "Números da coleta diária (BCB, B3, ANBIMA, FRED, Yahoo Finance e outras fontes citadas em cada indicador).",
  },
  relacoes: {
    titulo: "Relações entre os dados",
    datas: () => [HOJE_PAG],
    desenhar: visaoRelacoes,
    cobertura: () =>
      [RL.fora && RL.fora.data ? `mercado até ${fd(RL.fora.data)}` : null, `página gerada em ${D.gerado}`].filter(Boolean).join(" · "),
    rodape:
      "Fontes: Banco Central (SGS), IBGE, B3, ANBIMA, CNI, FRED (Fed de St. Louis) e Yahoo Finance (fonte não oficial). Contas em scripts/contas/relacoes.py; método em METODOLOGIA.md. Resultados descrevem o passado e não são recomendação de investimento.",
  },
  cenario: {
    titulo: "Cenário – Brasil, EUA, China e resto do mundo",
    datas: () => [HOJE_PAG],
    desenhar: visaoCenario,
    cobertura: () =>
      [
        CEN.resumo && CEN.resumo.atualizado_em ? `resumo escrito em ${fd(CEN.resumo.atualizado_em)}` : null,
        `${(CEN.leituras || []).length} publicações nos últimos 30 dias`,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · "),
    rodape:
      "Fontes do resumo: FGV IBRE (Blog do IBRE e Observatório de Política Fiscal), Banco Central do Brasil, Federal Reserve e Fed de Nova York, BCE, BIS, IFI, Tesouro Nacional e outras citadas em cada ponto. Números: BCB, IBGE, ANBIMA, FRED, BCE, Eurostat, FMI e Yahoo Finance (fonte não oficial). O texto é atualizado em dias úteis; os números, todo dia pela coleta.",
  },
  posicionamento: {
    titulo: AN.sintese ? "Posicionamento – cenário e ideias de investimento" : "Posicionamento – teses acompanhadas",
    datas: () => [HOJE_PAG],
    desenhar: visaoPosicionamento,
    cobertura: () =>
      AN.sintese
        ? `análise de ${fd(AN.atualizado_em)} · números de ${D.gerado}`
        : [POS.atualizado_em ? `teses revisadas em ${fd(POS.atualizado_em)}` : null, `página gerada em ${D.gerado}`]
            .filter(Boolean)
            .join(" · "),
    rodape: AN.sintese
      ? "Análise: config/analise.json (texto da data indicada; os números entre parênteses e as tabelas são preenchidos todo dia por scripts/contas/analise_numeros.py). Probabilidades dos cenários são subjetivas. Não é recomendação de investimento."
      : "Teses e limites: config/posicionamento.json (edite no GitHub). Valores automáticos calculados com os dados das páginas Fiscal, Exterior e Juros: prêmio fiscal e dólar contra fundamentos como na página Fiscal; custo do hedge = cupom cambial de 30 dias da B3 − SOFR; AGG com hedge contra o CDI no ano pelo cálculo do índice 80/20. Não é recomendação de investimento.",
  },
  di1: {
    titulo: "Juros futuros – DI1 (B3)",
    datas: () => B.di1.datas,
    desenhar: visaoDI1,
    rodape:
      'Fonte: B3, arquivos públicos de negócios intradiários (DD-MM-AAAA_NEGOCIOSAVISTA), horário de Brasília. Negócios cancelados excluídos. O "último" é o último negócio do dia, não a taxa de ajuste. Contratos pouco líquidos repetem o último preço até haver novo negócio.',
  },
  ntnb: {
    titulo: "Juro real – NTN-B (ANBIMA) e DAP (B3)",
    datas: () => Array.from(new Set([...B.ntnb.datas, ...B.dap.datas])).sort(),
    maxDatas: 260,
    desenhar: visaoNTNB,
    rodape:
      "Fontes: ANBIMA, taxas indicativas do mercado secundário de títulos públicos (arquivo diário ms); B3, negócios intradiários do futuro de cupom de IPCA (DAP). A ANBIMA só disponibiliza os últimos dias no site; a coleta começa em 26/11/2026 e o histórico anterior das NTN-B (PU, taxa indicativa e duration, desde 2009) foi importado de planilha.",
  },
  ettj: {
    titulo: "Curva de juros ANBIMA (ETTJ)",
    datas: () => Array.from(new Set([...B.ettj.datas, ...B.ettj12.datas])).sort(),
    desenhar: visaoETTJ,
    rodape:
      "Fonte: ANBIMA, Estrutura a Termo das Taxas de Juros (fechamento) e ETTJ intradiária das 12h. Taxas em % a.a., base 252. A base começa em 26/11/2026.",
  },
  curva: {
    titulo: "Curva e ferramentas de renda fixa",
    datas: () => [RF.gerado_com || HOJE_PAG],
    desenhar: visaoCurvaRF,
    cobertura: () =>
      [
        RF.curva ? `DI1 de ${fd(RF.curva.data)}` : null,
        RF.real && RF.real.data ? `NTN-B de ${fd(RF.real.data)}` : null,
        RF.selic && RF.selic.focus_data ? `Focus de ${fd(RF.selic.focus_data)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · "),
    rodape:
      "Fontes: B3 (taxas de ajuste, contratos em aberto, negócios e último preço do DI1, arquivos públicos), ANBIMA (taxas indicativas das NTN-B e ETTJ, para conferência), Banco Central (Focus, Selic, CDI e calendário do Copom) e FRED (TIPS). Histórico das NTN-B antes de 26/11/2026 importado de planilha. Curvas, modelos e ferramentas calculados em scripts/contas/renda_fixa.py; fórmulas em METODOLOGIA.md. Conteúdo educacional e analítico: não é recomendação de investimento.",
  },
  credito: {
    titulo: "Curvas de crédito – ANBIMA",
    datas: () => B.credito.datas,
    desenhar: visaoCredito,
    rodape:
      "Fonte: ANBIMA, Sistema Curvas de Crédito: spreads zero-cupom sobre a curva soberana, por rating (AAA, AA e A), estimados a partir de debêntures precificadas pela ANBIMA. A base começa em 26/11/2026.",
  },
  creditoprivado: {
    titulo: "Crédito privado – spreads, emissões, estoque e vencimentos",
    datas: () => [CPV.gerado_com || HOJE_PAG],
    desenhar: visaoCreditoPrivado,
    cobertura: () => {
      const S = CPV.secundario || {},
        O = CPV.ofertas || {},
        E = CPV.estoque || {};
      return [
        S.data ? `debêntures ANBIMA de ${fd(S.data)}` : null,
        E.data ? `IDA de ${fd(E.data)}` : null,
        O.ultima_data ? `ofertas CVM até ${fd(O.ultima_data)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: ANBIMA (taxas indicativas de debêntures no mercado secundário, IDA, IMA-B e carteira teórica do IDA-GERAL), CVM (ofertas públicas de distribuição, cadastro de companhias abertas, demonstrações financeiras padronizadas, informe mensal de FIDC, informe diário e composição das carteiras dos fundos), Banco Central – SGS (inadimplência 21083, Selic 432, IBC-Br 24364) e FRED (ICE BofA OAS, Moody's Aaa e Baa, SLOOS). Cálculos em scripts/contas/credito_privado_painel.py; métodos em METODOLOGIA.md. Arquivos da ANBIMA não são redistribuídos pelo site. Conteúdo educacional e analítico: não é recomendação de investimento.",
  },
  brasil: {
    titulo: "Brasil – juros e inflação",
    datas: () => (SG["1"] || SG["432"] || {d: []}).d,
    maxDatas: 260,
    desenhar: (d) => {
      visaoMacro(d, "brasil");
      visaoAgregados(d);
    },
    cobertura: () => {
      const ultI = (SG["433"] || {d: []}).d.slice(-1)[0],
        ultP = (SG["1"] || {d: []}).d.slice(-1)[0],
        ultF = MACRO.focus.length ? d3.max(MACRO.focus, (r) => r.data) : null;
      return [
        ultF ? `Focus até ${fd(ultF)}` : null,
        ultI ? `IPCA até ${mesAno(ultI)}` : null,
        ultP ? `PTAX até ${fd(ultP)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: Banco Central – SGS (Selic, CDI, IPCA, IPCA-15, INPC, IGP-M, núcleos, IBC-Br, dívida, resultado primário, PTAX e reservas), Focus – Relatório de Mercado (API Olinda) e comunicados do Copom; IBGE (PIB, SIDRA 5932); Tesouro Nacional (histórico de leilões); B3 (DI1) e ANBIMA (ETTJ, IMA e taxas indicativas). Cruzamentos calculados na geração da página: Selic implícita = taxa a termo do DI1 + 0,10 p.p.; inflação implícita = pré ÷ real da ETTJ; juro real ex-ante = Selic ÷ Focus IPCA 12 meses. Séries diárias antigas aparecem semanais.",
  },
  indicadores: {
    titulo: "Indicadores próprios – condições financeiras, estresse fiscal, surpresas e regimes",
    datas: () => [IPV.gerado_com || HOJE_PAG],
    desenhar: visaoIndicadores,
    cobertura: () =>
      [
        IPV.icf && IPV.icf.ultimo ? `ICF-BR até ${ipMes(IPV.icf.ultimo.mes)}` : null,
        IPV.aversao && IPV.aversao.ultimo ? `aversão ao risco até ${fd(IPV.aversao.ultimo.data)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · "),
    rodape:
      "Fontes: Banco Central do Brasil – SGS (Selic 432, PTAX 1, IPCA 433, núcleos, difusão 21379, serviços 10844, IC-Br 27574, IBC-Br 24364, desocupação 24369, Caged 28763, NFSP 5793, dívida bruta 13762, spread 20783, concessões 20631) e Focus; B3 (DI1); ANBIMA (NTN-B); Tesouro Nacional (RMD); IBGE (PIM, PMC, PMS); OCDE (CLI); FRED (VIX, Moody's Baa, Treasury, STLFSI4); Yahoo Finance (Ibovespa; fonte não oficial). Cálculos em scripts/contas/indicadores_proprios.py; métodos em METODOLOGIA.md. Índices experimentais do site, não recomendação de investimento.",
  },
  monetaria: {
    titulo: "Política monetária – Copom, Focus e transmissão",
    datas: () => [PM.gerado_com || HOJE_PAG],
    desenhar: visaoPoliticaMonetaria,
    cobertura: () => {
      const EX = PM.expectativas || {},
        IN = (PM.indicadores || {}).ultimos || {};
      return [
        IN.selic_meta ? `Selic até ${fd(IN.selic_meta.data)}` : null,
        EX.data ? `Focus de ${fd(EX.data)}` : null,
        PM.gerado_com ? `última reunião do Copom em ${fd(PM.gerado_com)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: Banco Central do Brasil – SGS (Selic meta 432, Selic efetiva 1178, CDI 4389, base monetária 1788, compulsórios 17633, compromissadas nos agregados 1839, crédito 20539, concessões 20631, taxa média 20714, spread 20783, inadimplência 21082 a 21084, IPCA 13522, IBC-Br 24364, PTAX 1), Focus – Relatório de Mercado com estatísticas (API Olinda), comunicados e atas do Copom (API do site do BCB), calendário oficial do Copom; B3 (taxas de ajuste do DI1). Metas de inflação: Resoluções do CMN e Decreto 12.079/2024. Cálculos em scripts/contas/politica_monetaria.py; métodos em METODOLOGIA.md. Conteúdo educacional e analítico: não é recomendação de investimento.",
  },
  atividade: {
    titulo: "Brasil – atividade e setor externo",
    datas: () => (SG["1"] || SG["432"] || {d: []}).d,
    maxDatas: 260,
    desenhar: (d) => visaoMacro(d, "atividade"),
    cobertura: () => {
      const ultI = (SG["433"] || {d: []}).d.slice(-1)[0],
        ultP = (SG["1"] || {d: []}).d.slice(-1)[0],
        ultF = MACRO.focus.length ? d3.max(MACRO.focus, (r) => r.data) : null;
      return [
        ultF ? `Focus até ${fd(ultF)}` : null,
        ultI ? `IPCA até ${mesAno(ultI)}` : null,
        ultP ? `PTAX até ${fd(ultP)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: Banco Central – SGS (Selic, CDI, IPCA, IPCA-15, INPC, IGP-M, núcleos, IBC-Br, dívida, resultado primário, PTAX e reservas), Focus – Relatório de Mercado (API Olinda) e comunicados do Copom; IBGE (PIB, SIDRA 5932); Tesouro Nacional (histórico de leilões); B3 (DI1) e ANBIMA (ETTJ, IMA e taxas indicativas). Cruzamentos calculados na geração da página: Selic implícita = taxa a termo do DI1 + 0,10 p.p.; inflação implícita = pré ÷ real da ETTJ; juro real ex-ante = Selic ÷ Focus IPCA 12 meses. Séries diárias antigas aparecem semanais.",
  },
  economia: {
    titulo: "Economia real – inflação, atividade e trabalho",
    datas: () => [ER.gerado_com || HOJE_PAG],
    desenhar: visaoEconomia,
    cobertura: () => {
      const IN = ER.inflacao || {},
        ip = IN.doze ? IN.doze.linhas[IN.doze.linhas.length - 1][0] : null,
        P = (ER.atividade || {}).pib,
        de = ((ER.trabalho || {}).desocupacao || []).slice(-1)[0];
      return [
        ip ? `IPCA ou IPCA-15 até ${mesAno(ip)}` : null,
        P ? `PIB até ${mesAno(P.trimestres[P.trimestres.length - 1])}` : null,
        de ? `PNAD até ${mesAno(de[0])}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: IBGE (IPCA por grupo, IPP, Contas Nacionais Trimestrais, PIM, PMC, PMS e PNAD Contínua, via SIDRA), Banco Central do Brasil (SGS: IPCA, IPCA-15, INPC, IGP-M da FGV, núcleos, difusão, categorias, IBC-Br, desocupação, rendimento, estoque do Novo Caged, confiança do consumidor da Fecomercio SP e concessões; Focus), Ipeadata (confiança da CNI, da CNC e da construção da FGV IBRE, republicada com crédito a cada instituição), ANP (vendas de combustíveis), ONS (carga de energia) e MDIC (Comex Stat). Ajuste sazonal da inflação, contribuições, subutilização, saldo do Caged e nowcasts calculados em scripts/contas/economia_painel.py; métodos em METODOLOGIA.md. Conteúdo educacional e analítico: não é recomendação de investimento.",
  },
  global: {
    titulo: "Global Macro – EUA, fiscal americano e comparações",
    datas: () => [GM.gerado_com || HOJE_PAG],
    desenhar: visaoGlobal,
    cobertura: () => {
      const EU = GM.eua || {},
        FI = GM.fiscal || {},
        ci = EU.inflacao_12m ? EU.inflacao_12m.linhas.filter((r) => r[1] != null).slice(-1)[0] : null,
        cu = (EU.curva_ultimos || {}).n10;
      return [
        cu ? `Treasuries até ${fd(cu[0])}` : null,
        ci ? `CPI até ${mesAno(ci[0])}` : null,
        FI.mts_ultimo ? `MTS até ${mesAno(FI.mts_ultimo)}` : null,
        FI.leiloes_ultima_data ? `leilões até ${fd(FI.leiloes_ultima_data)}` : null,
        FI.tic_mes ? `TIC até ${mesAno(FI.tic_mes)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: FRED do Fed de St. Louis (dados de Fed, Fed de Nova York, BLS, BEA e Tesouro), U.S. Treasury (Fiscal Data: Debt to the Penny, Monthly Treasury Statement, Interest Expense, Average Interest Rates e Auctions; TIC), BIS (juros básicos, inflação, crédito e câmbio), OCDE (indicadores econômicos e PIB), Eurostat, FMI (World Economic Outlook), Banco Mundial (reservas) e IBGE (PNAD). Cálculos em scripts/contas/global_painel.py; métodos em METODOLOGIA.md. Conteúdo educacional e analítico: não é recomendação de investimento.",
  },
  liquidez: {
    titulo: "Liquidez global – bancos centrais, condições financeiras, fluxos e commodities",
    datas: () => [LQ.gerado_com || HOJE_PAG],
    desenhar: visaoLiquidez,
    cobertura: () => {
      const FU = (LQ.bancos_centrais || {}).fed_ultimo || {},
        IN = (LQ.bancos_centrais || {}).internacional || {},
        ct = ((LQ.cot || {}).tabela || [])[0],
        cm = ((LQ.commodities || {}).tabela || [])[0];
      return [
        FU.data ? `Fed até ${fd(FU.data)}` : null,
        IN.ultimo_mes ? `BIS até ${mesAno(IN.ultimo_mes)}` : null,
        ct ? `CFTC até ${fd(ct.data)}` : null,
        cm ? `Banco Mundial até ${mesAno(cm.data)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: FRED do Fed de St. Louis (dados do Fed, Fed de Nova York, BCE, Banco do Japão, Fed de Chicago, Cboe, ICE BofA e EIA), BIS (balanços de bancos centrais), Office of Financial Research (índice de estresse), CFTC (Commitments of Traders), EIA (estoques e curvas futuras até 2024), Yahoo Finance (curvas futuras atuais, fonte não oficial), USDA (PSD), Banco Mundial (Pink Sheet), Banco Central do Brasil (SGS) e B3. Cálculos em scripts/contas/liquidez_painel.py; métodos em METODOLOGIA.md. Conteúdo educacional e analítico: não é recomendação de investimento.",
  },
  exterior: {
    titulo: "Exterior – mercados e economia global",
    datas: () => (SG["1"] || SG["432"] || {d: []}).d,
    maxDatas: 260,
    desenhar: (d) => visaoMacro(d, "exterior"),
    cobertura: () => {
      const ultI = (SG["433"] || {d: []}).d.slice(-1)[0],
        ultP = (SG["1"] || {d: []}).d.slice(-1)[0],
        ultF = MACRO.focus.length ? d3.max(MACRO.focus, (r) => r.data) : null;
      return [
        ultF ? `Focus até ${fd(ultF)}` : null,
        ultI ? `IPCA até ${mesAno(ultI)}` : null,
        ultP ? `PTAX até ${fd(ultP)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: Yahoo Finance (índices e ETFs, fonte não oficial), FRED (juros, inflação, emprego, crédito e commodities dos EUA), BIS (juros básicos), BCE e Eurostat (Zona do Euro), FMI (World Economic Outlook) e Banco Central (PTAX, CDI). Índice 80/20: coleta própria diária (metodologia em METODOLOGIA.md). Séries diárias antigas aparecem semanais.",
  },
  politica: {
    titulo: AP.sintese ? "Política – o que está em jogo e o efeito na economia" : "Política – Congresso e o que mexe com mercado",
    datas: () => [HOJE_PAG],
    desenhar: visaoPoliticaAnalise,
    cobertura: () =>
      [
        POL.atualizado ? `dados do Congresso de ${fd(POL.atualizado.slice(0, 10))} ${POL.atualizado.slice(11)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · "),
    rodape:
      "Fontes: Câmara dos Deputados e Senado Federal, Dados Abertos (votações nominais, votos, proposições, autores, relatorias, pauta, agenda e discursos), feeds das agências Câmara, Senado e Brasil, e das seções de política de g1, Folha, Estadão, Valor, Poder360, JOTA e Correio Braziliense (só manchete e link). Temas por palavras-chave na ementa (scripts/coleta/politica.py). Indicadores de atuação com regras fixas e iguais para todos; não são avaliação de mandato." +
      (AP.sintese
        ? " Resumos e opinião: config/analise_politica.json (texto da data indicada; os números entre parênteses e o último registro de cada proposta são atualizados todo dia). Probabilidades subjetivas. Não é recomendação de investimento."
        : ""),
  },
  graficos: {
    titulo: "Gráficos de mercado – bolsas, moedas e commodities",
    datas: () => [HOJE_PAG],
    desenhar: visaoGraficos,
    cobertura: () => {
      const L = Object.values(GR_AT);
      return [L.length ? `${L.length} ativos, dados até ${fd(d3.max(L, (a) => a.data))}` : null, `página gerada em ${D.gerado}`]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: B3 (índices brasileiros, com dividendos reinvestidos), Yahoo Finance (bolsas, ETFs, moedas e commodities; fonte não oficial), Banco Central (PTAX), Cboe e Fed (VIX e dólar contra 26 moedas, via FRED). Só fechamentos, sem cotação ao vivo. Nos ETFs, os dividendos são reinvestidos. Em R$ e US$, o valor é convertido pela PTAX e pelo câmbio do dia. Conteúdo informativo; não é recomendação de investimento.",
  },
  bolsa: {
    titulo: "Bolsa – fluxo, Ibovespa e fundos de ações",
    datas: () => Array.from(new Set([...((BOL.fluxo || {}).d || []), ...((BOL.mercado || {}).d || []).slice(-260)])).sort(),
    maxDatas: 260,
    desenhar: visaoBolsa,
    cobertura: () => {
      const f = (BOL.fluxo || {}).d || [],
        m = (BOL.mercado || {}).d || [];
      return [
        f.length ? `fluxo da B3 até ${fd(f[f.length - 1])}` : null,
        m.length ? `Ibovespa até ${fd(m[m.length - 1])}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: B3 (participação dos investidores no Boletim Diário do Mercado, coletada todo dia; o histórico de dez/2025 a dez/2026 foi carregado uma vez a partir do site Dados de Mercado, que republica a B3, e confere com o boletim nas datas em comum), Yahoo Finance (Ibovespa, EEM e ACWI; fonte não oficial), Banco Central (PTAX) e CVM (informe diário dos fundos). Prévia: não é recomendação de investimento.",
  },
  aovivo: {
    titulo: "Mercado agora – ao vivo",
    datas: () => [HOJE_PAG],
    desenhar: visaoAoVivo,
    cobertura: () => "cotações buscadas pelo seu navegador e atualizadas a cada minuto",
    rodape:
      "Fontes: B3, consulta pública de cotações (ações, Ibovespa, DI, DAP e dólar futuro, com até 15 minutos de atraso); AwesomeAPI (dólar à vista); TradingView (ações e Ibovespa em prazos acima de 1 dia, bolsas de fora, moedas, commodities, criptomoedas e mapas de calor, com o atraso de cada bolsa). Carteira do Ibovespa: B3. As cotações de agora não ficam guardadas no site; o histórico de DI, DAP e dólar futuro é o dos ajustes diários da B3. Conteúdo informativo; não é recomendação de investimento.",
  },
  indicesglobais: {
    titulo: "Índices globais – ações e renda fixa do mundo",
    datas: () => [HOJE_PAG],
    desenhar: visaoIndicesGlobais,
    cobertura: () => {
      const L = IG.linhas || [];
      return [L.length ? `dados até ${fd(d3.max(L, (x) => x.data))}` : null, `página gerada em ${D.gerado}`].filter(Boolean).join(" · ");
    },
    rodape:
      "Fontes: Yahoo Finance (ETFs; fonte não oficial), Banco Central (PTAX e CDI), B3 (curvas do custo de proteção) e FRED (juro dos EUA). Composição dos índices: MSCI, FTSE Russell, Bloomberg e Vanguard, nas datas citadas. Os índices são marcas de quem os calcula. Conteúdo informativo; não é recomendação de investimento.",
  },
  divida: {
    titulo: "Fiscal – dívida, leilões e expectativas",
    datas: () => [PF.gerado_com || HOJE_PAG],
    desenhar: visaoPoliticaFiscal,
    cobertura: () => {
      const G = PF.gestao || {},
        c = G.custo ? G.custo.linhas[G.custo.linhas.length - 1][0] : null,
        EX = PF.expectativas || {};
      return [
        c ? `Relatório Mensal da Dívida até ${mesAno(c)}` : null,
        (PF.leiloes || {}).ultima_data ? `leilões até ${fd(PF.leiloes.ultima_data)}` : null,
        EX.datas && EX.datas.focus ? `Focus de ${fd(EX.datas.focus)}` : null,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: Banco Central do Brasil (SGS 13762, 4513, 4382 e 432; Focus), Tesouro Nacional (Relatório Mensal da Dívida, anexos 2.4, 2.7, 3.3, 3.4, 3.7, 4.2, 4.3 e 6.1; emissões e resgates e fatores de variação da DPF no Tesouro Transparente; histórico de leilões), ANBIMA (taxas indicativas), Ministério da Fazenda (Prisma Fiscal), IFI do Senado (projeções), Receita Federal (Demonstrativo dos Gastos Tributários) e FMI (World Economic Outlook). Metas: LDO. Cálculos em scripts/contas/politica_fiscal.py; métodos em METODOLOGIA.md. Conteúdo educacional e analítico: não é recomendação de investimento.",
  },
  fiscal: {
    titulo: "Fiscal – o Brasil está no bom caminho?",
    datas: () => (FIS.diario.length ? FIS.diario.map((r) => r.data) : FIS.mensal.map((r) => r.mes)),
    maxDatas: 260,
    desenhar: (d) => {
      visaoFiscal(d);
      if (MC.leiloes_ntnb) visaoMacro(d, "fiscal");
    },
    cobertura: () => {
      const m = [...FIS.mensal].reverse().find((r) => r.dbgg != null),
        n = (FI.noticias || []).length;
      return [
        m ? `dados do BCB até ${mesAno(m.mes)}` : null,
        FIS.diario.length ? `mercado até ${fd(FIS.diario[FIS.diario.length - 1].data)}` : null,
        `${n} notícias guardadas`,
        `página gerada em ${D.gerado}`,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    rodape:
      "Fontes: Banco Central (estatísticas fiscais no SGS: dívida bruta e líquida, NFSP primário e nominal, PIB em 12 meses; Focus), Tesouro Nacional (Resultado do Tesouro Nacional e estoque da Dívida Pública Federal no Tesouro Transparente; resultado dos leilões), ANBIMA (NTN-B), B3 (DI1, taxas de ajuste), FRED (TIPS, dólar global, Brent, Fed Funds, spread América Latina), feeds públicos da Agência Brasil, Agência Senado e Agência Câmara. Metas fiscais: LDO 2025 e 2026 e LDO 2027. Os semáforos usam regras fixas descritas na tabela; não são recomendação de investimento.",
  },
  indices: {
    titulo: "Índices ANBIMA – IMA e IDA",
    cobertura: () =>
      `IMA desde ${fd(B.ima.datas[0])} · IDA desde ${B.ida.datas.length ? fd(B.ida.datas[0]) : "–"} · dados até ${fd(B.ima.datas[B.ima.datas.length - 1])} · página gerada em ${D.gerado}`,
    datas: () => Array.from(new Set([...B.ima.datas, ...B.ida.datas])).sort(),
    maxDatas: 260,
    desenhar: visaoIndices,
    rodape:
      "Fonte: ANBIMA. IMA: quadro resumo diário (série histórica pública desde 2001; na página, diário nos últimos 3 anos e semanal antes disso) e carteiras teóricas. IDA e IDA LIQ: quadro resumo, composição por rating e carteira diária a partir de 26/11/2026; antes disso, número-índice reconstruído a partir dos retornos diários exportados de planilha e ancorado no número-índice da ANBIMA (sem duration, peso e valor de mercado).",
  },
};
const selBase = document.getElementById("sel-base"),
  selData = document.getElementById("sel-data");
// Cada grupo fica num arquivo próprio, com só os dados que usa (páginas mais leves).
const ARQUIVO = {
  cenario: "index.html",
  monitor: "index.html",
  relacoes: "index.html",
  posicionamento: "posicionamento.html",
  di1: "juros.html",
  ntnb: "juros.html",
  ettj: "juros.html",
  curva: "juros.html",
  credito: "juros.html",
  creditoprivado: "juros.html",
  indices: "juros.html",
  brasil: "brasil.html",
  monetaria: "brasil.html",
  indicadores: "brasil.html",
  atividade: "atividade.html",
  economia: "atividade.html",
  exterior: "exterior.html",
  global: "exterior.html",
  liquidez: "exterior.html",
  fiscal: "fiscal.html",
  divida: "fiscal.html",
  graficos: "bolsa.html",
  bolsa: "bolsa.html",
  aovivo: "aovivo.html",
  indicesglobais: "indicesglobais.html",
  politica: "politica.html",
  dados: "dados.html",
  academia: "academia.html",
  laboratorios: "academia.html",
  casos: "academia.html",
  progresso: "academia.html",
  conceitos: "academia.html",
  quantlab: "academia.html",
  assistente: "academia.html",
  bancoscentrais: "brasil.html",
};
const ALIAS = {
  macro: "brasil",
  research: "conceitos",
  sobre: "cenario",
  institucional: "cenario",
  cenariosins: "cenario",
  fundamentos: "cenario",
}; // links antigos (Research, Institucional e Sobre saíram em 15/12/2026)
const PAG = D.pagina || "cenario";
const arquivoAtual = PAG === "cenario" ? "index.html" : PAG + ".html";
let base = (location.hash || "").replace("#", "");
base = ALIAS[base] || base;
if (ARQUIVO[base] && ARQUIVO[base] !== arquivoAtual) location.replace(ARQUIVO[base] + location.search + "#" + base); // mantém ?ql= e ?aula=
if (!VISOES[base] || ARQUIVO[base] !== arquivoAtual) base = PAG === "juros" ? "di1" : PAG;
document.querySelectorAll("#sel-base option").forEach((o) => {
  if (!VISOES[o.value]) o.remove();
});
let dataSel = null;

function montarDatas() {
  const ds = VISOES[base].datas();
  const mostrar = VISOES[base].maxDatas ? ds.slice(-VISOES[base].maxDatas) : ds;
  selData.replaceChildren(...[...mostrar].reverse().map((x) => new Option(fd(x), x)));
  if (!ds.includes(dataSel)) dataSel = ds[ds.length - 1];
  selData.value = dataSel;
  if (VISOES[base].cobertura) {
    document.getElementById("cobertura").textContent = VISOES[base].cobertura();
    return;
  }
  document.getElementById("cobertura").textContent = ds.length
    ? `${ds.length} datas gravadas, de ${fd(ds[0])} a ${fd(ds[ds.length - 1])} · página gerada em ${D.gerado}`
    : "Sem dados ainda.";
}
// Ordem das seções do Exterior por tema (o desenho segue a ordem do código; aqui só reorganiza na tela).
const ORDEM_SECOES = {
  exterior: [
    ["Visão geral", ["Cenário externo", "Surpresas econômicas"]],
    [
      "Juros e inflação",
      [
        "Juros e inflação no mundo",
        "Mapa da inflação no mundo",
        "Meta de inflação e juro real no mundo",
        "Bancos centrais contra a regra de Taylor",
      ],
    ],
    [
      "Atividade e dívida",
      ["Mapa da atividade no mundo", "Projeções do FMI", "Dívida pública no mundo", "Primário que estabiliza a dívida"],
    ],
    [
      "Estados Unidos",
      [
        "Economia americana",
        "Crescimento dos EUA por componente",
        "Termômetro de recessão – EUA",
        "Fed: probabilidades",
        "Curva dos Treasuries",
      ],
    ],
    ["Mercados e benchmarks", ["Bolsas e benchmarks", "Índice 80/20", "Risco e condições", "Commodities"]],
  ],
};
function ordenarSecoes() {
  const ordem = ORDEM_SECOES[base];
  if (!ordem) return;
  const secs = [...conteudo.querySelectorAll(":scope > section.bloco")],
    usados = new Set(),
    frag = document.createDocumentFragment();
  if (!secs.length) return;
  const marca = document.createComment("secoes");
  secs[0].before(marca); // lugar das seções, marcado antes de movê-las
  const tit = (x) => (x.querySelector("h2")?.textContent || "").trim();
  ordem.forEach(([grupo, prefixos]) => {
    const doGrupo = prefixos.flatMap((pf) => secs.filter((x) => !usados.has(x) && tit(x).startsWith(pf)).map((x) => (usados.add(x), x)));
    if (!doGrupo.length) return;
    frag.append(el("h2", {class: "grupo-secoes", text: grupo}), ...doGrupo);
  });
  const resto = secs.filter((x) => !usados.has(x));
  marca.replaceWith(frag);
  if (resto.length) conteudo.append(...resto);
}
// Primeira frase de um texto e o resto; não corta em sigla (S.A.), abreviação (Res., art.) nem dentro de parênteses.
function primeiraFrase(t) {
  const re = /[.!?](?=\s+["“(]?[A-ZÀ-Ú0-9])/g;
  let m;
  while ((m = re.exec(t))) {
    const a = t.slice(0, m.index);
    if (
      a.length >= 30 &&
      !/(^|[\s.(])([A-Z]|St|Res|arts?|ex|aprox|vs|n|nº|Dr|Sr|Inc|cf|p\.p|a\.a|a\.m)$/.test(a) &&
      a.split("(").length === a.split(")").length
    )
      return [a + t[m.index], t.slice(m.index + 1).trim()];
  }
  return [t, ""];
}
// Ordem de leitura de cada seção (revisão de 21/12/2026): título, uma frase dizendo o que é, a leitura da data, os controles numa barra
// só, o gráfico e, no pé, o método (resto do subtítulo) e o "Como ler". Vale para cada trecho aberto por um h2 ou h3 da seção.
function arrumarSecoes() {
  // números que chegam prontos da coleta ou do texto: sinal de menos no lugar do hífen e zero sem sinal
  {
    const w = document.createTreeWalker(conteudo, NodeFilter.SHOW_TEXT),
      re = /(^|[\s(;:])-(?=\d)/g,
      zero = /(^|[\s(;:])[+−](?=0(?:,0+)?(?![\d,]))/g;
    for (let n = w.nextNode(); n; n = w.nextNode())
      if (/[-+−]/.test(n.data) && !n.parentElement.closest("a[href^=http], script, style, code, option")) {
        const t = n.data.replace(re, "$1−").replace(zero, "$1");
        if (t !== n.data) n.data = t;
      }
  }
  conteudo.querySelectorAll("section.bloco").forEach((sec) => {
    const trechos = [];
    [...sec.children].forEach((c) => {
      if (/^H[23]$/.test(c.tagName)) trechos.push({tit: c, itens: []});
      else trechos.at(-1)?.itens.push(c);
    });
    trechos.forEach(({tit, itens}, i) => {
      const leit = [],
        ctl = [],
        pe = [];
      let sub = null,
        abre = true;
      itens.forEach((c) => {
        if (c.matches("details.explica") && c.querySelector("summary")?.textContent.trim() === "Como ler e por que importa") {
          pe.push(c);
          return;
        }
        if (!abre) return;
        if (c.matches("p.sub") && !sub && !leit.length && !ctl.length) sub = c;
        else if (c.matches(".leitura")) leit.push(c);
        else if (c.matches(".atalhos, .ms-linha")) ctl.push(c);
        else abre = false;
      });
      const tarde = leit.length ? [] : itens.filter((c) => c.matches("div.leitura"));
      if (tarde.length && tarde[0].textContent.startsWith("Leitura da data")) leit.push(tarde[0]);
      // nas seções de texto (Posicionamento e Política) o subtítulo é o resumo do argumento, não o método: fica inteiro
      if (sub && !sub.children.length && sub.textContent.length > 150 && !itens.some((c) => c.matches(".diag, .ideia"))) {
        const [a, resto] = primeiraFrase(sub.textContent.trim());
        if (resto) {
          sub.textContent = a;
          pe.unshift(el("p", {class: "metodo", text: resto}));
        }
      }
      tit.after(...[sub, ...leit, ctl.length ? el("div", {class: "controles"}, ctl) : null].filter(Boolean));
      if (pe.length) {
        const prox = trechos[i + 1];
        if (prox) prox.tit.before(...pe);
        else sec.append(...pe);
      }
    });
  });
}
// Glossário: na primeira vez que um termo técnico aparece nos textos da página, ganha uma explicação ao passar o mouse (ou tocar).
const GLOSSARIO = (D.catalogo && D.catalogo.glossario) || {};
function glossario() {
  const usados = new Set(),
    chaves = Object.keys(GLOSSARIO).sort((a, b) => b.length - a.length);
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![\\p{L}\\d])(${chaves.map(esc).join("|")})(?![\\p{L}\\d])`, "giu");
  const alvos = conteudo.querySelectorAll(".explica, p.sub, .metodo, .leitura, .nota, .ac-texto, .rs-area, .rs-entenda, .rs-conceito");
  alvos.forEach((raiz) => {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement.closest("abbr,summary,a,b") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nos = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) nos.push(n);
    nos.forEach((n) => {
      re.lastIndex = 0;
      const t = n.data;
      let m,
        pos = 0;
      const frag = document.createDocumentFragment();
      let mudou = false;
      while ((m = re.exec(t))) {
        const k = chaves.find((c) => c.toLowerCase() === m[1].toLowerCase());
        if (!k || usados.has(k)) continue;
        usados.add(k);
        mudou = true;
        frag.append(t.slice(pos, m.index), el("abbr", {class: "termo", title: GLOSSARIO[k], tabindex: "0"}, m[1]));
        pos = m.index + m[1].length;
      }
      if (mudou) {
        frag.append(t.slice(pos));
        n.replaceWith(frag);
      }
    });
  });
}
function render() {
  const v = VISOES[base];
  document.getElementById("titulo").textContent = v.titulo;
  document.getElementById("rodape").textContent = v.rodape;
  document.title = `${v.titulo} – Dados de Mercado`;
  const corpo = document.getElementById("corpo"),
    antes = corpo.classList.contains("com-indice");
  PARTE = null;
  conteudo.replaceChildren();
  pararPalco?.();
  pararPalco = null; // painel da Selic só existe no Resumo
  PARAR_VIVO.splice(0).forEach((f) => f());
  if (dataSel) {
    v.desenhar(dataSel);
    ordenarSecoes();
    arrumarSecoes();
    glossario();
  }
  montarAbas();
  montarIndice();
  // os gráficos medem a largura ao serem desenhados: se o índice lateral apareceu ou sumiu, desenha de novo
  if (dataSel && antes !== corpo.classList.contains("com-indice")) {
    PARTE = null;
    conteudo.replaceChildren();
    pararPalco?.();
    pararPalco = null;
    PARAR_VIVO.splice(0).forEach((f) => f());
    v.desenhar(dataSel);
    ordenarSecoes();
    arrumarSecoes();
    glossario();
    montarIndice();
  }
  enfeitar();
  icones();
}
function icones() {
  try {
    if (window.lucide) lucide.createIcons({attrs: {"aria-hidden": "true"}});
  } catch (e) {
    /* sem ícones, segue */
  }
}
// Abas das páginas e índice lateral das seções
// Os seis menus do topo. Cada visão do site aparece uma vez (um teste confere que nenhuma ficou de fora).
const MENU_TOPO = [
  {
    id: "visao",
    t: "Visão geral",
    ic: "layout-dashboard",
    grupos: [
      {
        itens: [
          ["cenario", "Resumo"],
          ["monitor", "Monitor de mercado e mapa de calor"],
          ["relacoes", "Relações entre os dados"],
        ],
      },
    ],
  },
  {
    id: "estrategia",
    t: "Estratégia",
    ic: "target",
    grupos: [
      {
        itens: [
          ["posicionamento", "Posicionamento"],
          ["politica", "Política"],
        ],
      },
    ],
  },
  {
    id: "mercados",
    t: "Mercados",
    ic: "line-chart",
    grupos: [
      {
        t: "Juros e títulos",
        itens: [
          ["di1", "Juros futuros – DI1"],
          ["ntnb", "Juro real – NTN-B e DAP"],
          ["ettj", "Curva de juros ANBIMA"],
          ["curva", "Curva e ferramentas de renda fixa"],
          ["credito", "Curvas de crédito ANBIMA"],
          ["indices", "Índices ANBIMA – IMA e IDA"],
        ],
      },
      {
        t: "Bolsa e mercados",
        itens: [
          ["graficos", "Gráficos: índices, moedas e commodities"],
          ["bolsa", "Fluxo, Ibovespa e fundos"],
          ["aovivo", "Mercado agora – Ao vivo"],
          ["indicesglobais", "Índices globais"],
        ],
      },
      {t: "Crédito privado", itens: [["creditoprivado", "Spreads, emissões e vencimentos"]]},
    ],
  },
  {
    id: "macro",
    t: "Macroeconomia",
    ic: "globe",
    grupos: [
      {
        t: "Brasil",
        itens: [
          ["brasil", "Juros e inflação"],
          ["monetaria", "Política monetária"],
          ["bancoscentrais", "Comunicação dos bancos centrais"],
          ["indicadores", "Indicadores próprios"],
        ],
      },
      {
        t: "Atividade",
        itens: [
          ["atividade", "Atividade e setor externo"],
          ["economia", "Economia real"],
        ],
      },
      {
        t: "Fiscal",
        itens: [
          ["fiscal", "O Brasil está no bom caminho?"],
          ["divida", "Dívida, leilões e expectativas"],
        ],
      },
      {
        t: "Exterior",
        itens: [
          ["exterior", "Mercados e economia global"],
          ["global", "Global Macro – EUA"],
          ["liquidez", "Liquidez global"],
        ],
      },
    ],
  },
  {
    id: "research",
    t: "Research",
    ic: "graduation-cap",
    grupos: [
      {
        t: "Academia",
        itens: [
          ["academia", "Trilhas e aulas"],
          ["laboratorios", "Laboratórios"],
          ["casos", "Estudos de caso"],
          ["conceitos", "Entenda o momento"],
          ["assistente", "Assistente de pesquisa"],
          ["progresso", "Seu progresso"],
        ],
      },
      {t: "Estudos e publicações", itens: [["quantlab", "Quant Lab – estudos estatísticos e de risco"]]},
    ],
  },
  {id: "dados", t: "Dados", ic: "database", grupos: [{t: "Séries e ferramentas", itens: [["dados", "Qualidade, catálogo e explorador"]]}]},
];
// Altura do que fica preso no alto da tela (abas e, no Resumo, a faixa de números): usada no índice lateral e ao rolar até uma seção.
const CELULAR = () => innerWidth < 768;
function alturaRecolhe() {
  const f = document.querySelector("header.banda .banda-in");
  return f && !CELULAR() ? f.offsetHeight : 0;
}
// tudo que fica preso no alto: no computador a primeira linha recolhe ao rolar; no celular ela fica (é onde está o menu)
function topoFixo() {
  const h = document.querySelector("header.banda"),
    m = h && h.classList.contains("menu-aberto") ? document.querySelector("nav.abas")?.offsetHeight || 0 : 0;
  return (h ? h.offsetHeight - m : 0) - alturaRecolhe() + 12;
}
// Barra que rola para o lado: some suave na borda direita enquanto há mais itens para ver
function marcarMais(b) {
  const dir = b.scrollLeft + b.clientWidth < b.scrollWidth - 4,
    esq = b.scrollLeft > 4 && !b.classList.contains("tabela-wrap");
  b.classList.toggle("rola-mais", dir && !esq);
  b.classList.toggle("rola-antes", esq && !dir);
  b.classList.toggle("rola-ambos", esq && dir);
  if (b.id === "abas") {
    const ss = document.querySelectorAll("nav.abas .nav-seta");
    if (ss.length === 2) {
      ss[0].classList.toggle("on", b.scrollLeft > 4);
      ss[1].classList.toggle("on", dir);
    }
  }
}
// Glossário e Apresentar: abaixo de "Nesta página" no computador; no topo quando a página não tem índice; dentro da lista de seções no celular
// guarda o elemento: quando o índice é refeito, ele sai da página por um instante e getElementById deixa de achá-lo
// (era por isso que os botões sumiam ao trocar de aba dentro da página, como no Monitor e em Brasil)
let FERR_PAG = null;
function posicionarFerramentas() {
  const f = FERR_PAG || (FERR_PAG = document.getElementById("ferr-pag")),
    ind = document.getElementById("indice"),
    corpo = document.getElementById("corpo"),
    dlg = document.getElementById("secoes-dlg");
  if (!f) return;
  const largo = innerWidth > 1100;
  f.classList.remove("no-topo");
  if (largo && corpo.classList.contains("com-indice")) {
    if (f.parentElement !== ind) ind.appendChild(f);
  } else if (largo) {
    const bi = document.querySelector(".pagina-cab");
    f.classList.add("no-topo");
    if (bi && f.parentElement !== bi) bi.appendChild(f);
  } else if (dlg && f.parentElement !== dlg) dlg.appendChild(f);
}
addEventListener("resize", () => posicionarFerramentas(), {passive: true});
// Tabelas largas: marca as que rolam para o lado sempre que a página redesenha ou a tela muda de tamanho
let marcaPend = 0;
function marcarTabelas() {
  if (marcaPend) return;
  marcaPend = requestAnimationFrame(() => {
    marcaPend = 0;
    nomesLargos();
    document.querySelectorAll(".tabela-wrap:not([style*=max-height])").forEach(marcarMais);
    tabelasOrdenaveis();
  });
}
// no celular, primeira coluna com mais de 45% da tela quebra o nome em linhas (o CSS só vale nessa largura);
// em tela larga, só se a tabela não couber e o nome passar de 260 px
function nomesLargos() {
  const cel = CELULAR();
  document.querySelectorAll(".tabela-wrap>table:not(.com-grupos):not(.termo):not(.nome-largo):not(.nome-quebra)").forEach((t) => {
    const l = [...t.tBodies].flatMap((b) => [...b.rows]).find((r) => r.cells.length > 1 && !r.cells[0].hasAttribute("colspan"));
    if (!l) return;
    if (t.tHead && !t.dataset.cab) {
      t.dataset.cab = "1";
      [...t.tHead.rows]
        .flatMap((r) => [...r.cells])
        .forEach((c, i) => {
          const n = c.textContent.trim().length;
          if (i && n > 10) c.classList.add("quebra");
          if (i && n > 30) c.classList.add("longa");
        });
    }
    const w = l.cells[0].offsetWidth,
      x = t.parentElement;
    if (cel ? w > innerWidth * 0.45 : w > 260 && x.scrollWidth > x.clientWidth + 1) t.classList.add(cel ? "nome-largo" : "nome-quebra");
  });
}
new MutationObserver(marcarTabelas).observe(document.documentElement, {childList: true, subtree: true});
addEventListener("resize", marcarTabelas, {passive: true});
function centrar(b, item) {
  if (b && item && b.scrollWidth > b.clientWidth) b.scrollLeft = item.offsetLeft - b.offsetLeft - (b.clientWidth - item.offsetWidth) / 2;
}
addEventListener(
  "scroll",
  (e) => {
    const b = e.target;
    if (b && b.matches && b.matches("#abas, .subabas, .tabela-wrap:not([style*=max-height])")) marcarMais(b);
  },
  {capture: true, passive: true},
);
function ajustarTopo() {
  const raiz = document.documentElement,
    h = document.querySelector("header.banda");
  raiz.style.setProperty("--recolhe", alturaRecolhe() + "px");
  raiz.style.setProperty("--topo-fixo", topoFixo() + "px");
  if (h) raiz.style.setProperty("--altura-abas", topoFixo() - 12 + "px");
  document.querySelectorAll(".subabas").forEach(marcarMais);
}
// "Atualizado em 16/12 às 18:40", a partir da hora em que a página foi gerada
function marcarAtualizado() {
  const g = /^(\d\d)\/(\d\d)\/\d{4}\s+(\d\d:\d\d)/.exec(D.gerado || ""),
    s = document.getElementById("atualizado");
  if (s) s.textContent = g ? `Atualizado em ${g[1]}/${g[2]} às ${g[3]}` : "";
}
// abre a visão pedida sem recarregar quando ela está nesta mesma página
function irPara(v) {
  if (v !== base) {
    base = v;
    selBase.value = v;
    history.replaceState(null, "", (PAG === "academia" ? location.pathname : "") + "#" + v);
    montarDatas();
    render();
  }
  window.scrollTo({top: 0});
}
function fecharMenusTopo(foco) {
  document.querySelectorAll("#abas .cat.aberta").forEach((c) => {
    c.classList.remove("aberta");
    c.firstElementChild.setAttribute("aria-expanded", "false");
    if (foco) c.firstElementChild.focus();
  });
}
function abrirMenuTopo(li) {
  if (li.classList.contains("aberta")) return;
  fecharMenusTopo();
  li.classList.add("aberta");
  li.firstElementChild.setAttribute("aria-expanded", "true");
  const p = li.querySelector(".painel");
  p.style.left = "";
  p.style.right = "";
  p.style.transformOrigin = "top left";
  if (CELULAR()) return;
  p.style.animation = "none";
  // painel largo perto da borda direita: encosta na direita para não sair da tela
  const r = p.getBoundingClientRect();
  if (r.right > innerWidth - 12) {
    p.style.left = "auto";
    p.style.right = "0";
  }
  if (p.getBoundingClientRect().left < 12) {
    p.style.right = "auto";
    p.style.left = 12 - li.getBoundingClientRect().left + "px";
  }
  const b = li.firstElementChild.getBoundingClientRect();
  p.style.transformOrigin = `${Math.round(b.left + b.width / 2 - p.getBoundingClientRect().left)}px 0`;
  p.style.animation = "";
}
function montarAbas() {
  const box = document.getElementById("abas"),
    hdr = document.querySelector("header.banda");
  const catAtiva = MENU_TOPO.findIndex((c) => c.grupos.some((g) => g.itens.some(([v]) => v === base)));
  box.replaceChildren(
    ...MENU_TOPO.map((c, i) => {
      const pid = "menu-" + c.id;
      const bt = el(
        "button",
        {type: "button", "aria-expanded": "false", "aria-controls": pid},
        el("i", {"data-lucide": c.ic}),
        el("span", {text: c.t}),
        el("i", {"data-lucide": "chevron-down", class: "seta"}),
      );
      const painel = el("div", {class: "painel", id: pid});
      painel.style.setProperty("--colunas", c.grupos.length);
      c.grupos.forEach((g) =>
        painel.append(
          el(
            "div",
            {class: "grupo"},
            g.t ? el("p", {class: "grupo-tit", text: g.t}) : null,
            el(
              "ul",
              {},
              ...g.itens.map(([v, t]) => {
                const a = el("a", {href: ARQUIVO[v] + "#" + v, text: t});
                if (v === base) a.setAttribute("aria-current", "page");
                if (ARQUIVO[v] === arquivoAtual)
                  a.onclick = (e) => {
                    e.preventDefault();
                    fecharMenusTopo();
                    hdr.classList.remove("menu-aberto");
                    document.getElementById("btn-menu")?.setAttribute("aria-expanded", "false");
                    irPara(v);
                  };
                return el("li", {}, a);
              }),
            ),
          ),
        ),
      );
      const li = el("li", {class: "cat" + (i === catAtiva ? " ativa" : "")}, bt, painel);
      bt.onclick = () => {
        if (li.classList.contains("aberta")) fecharMenusTopo();
        else abrirMenuTopo(li);
      };
      // no computador, passar o mouse abre; sair fecha com uma pequena folga para chegar ao painel
      let espera = 0;
      li.addEventListener("pointerenter", (e) => {
        if (e.pointerType !== "mouse" || CELULAR()) return;
        clearTimeout(espera);
        espera = setTimeout(() => abrirMenuTopo(li), 90);
      });
      li.addEventListener("pointerleave", (e) => {
        if (e.pointerType !== "mouse" || CELULAR()) return;
        clearTimeout(espera);
        espera = setTimeout(() => {
          if (!li.contains(document.activeElement)) {
            li.classList.remove("aberta");
            bt.setAttribute("aria-expanded", "false");
          }
        }, 180);
      });
      return li;
    }),
  );
  if (!box.dataset.ouvindo) {
    box.dataset.ouvindo = "1";
    addEventListener("resize", ajustarTopo, {passive: true});
    // teclado: setas andam entre os menus e dentro do menu aberto; Esc fecha e devolve o foco
    box.addEventListener("keydown", (e) => {
      const cats = [...box.querySelectorAll(":scope > .cat")],
        li = e.target.closest(".cat");
      if (!li) return;
      const k = cats.indexOf(li),
        noBotao = e.target === li.firstElementChild,
        links = [...li.querySelectorAll(".painel a")],
        j = links.indexOf(e.target);
      if (e.key === "Escape") {
        if (li.classList.contains("aberta")) {
          e.preventDefault();
          fecharMenusTopo(true);
        }
        return;
      }
      if (!CELULAR() && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        const n = cats[(k + (e.key === "ArrowRight" ? 1 : cats.length - 1)) % cats.length];
        const aberto = li.classList.contains("aberta");
        fecharMenusTopo();
        n.firstElementChild.focus();
        if (aberto) abrirMenuTopo(n);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (noBotao) {
          abrirMenuTopo(li);
          links[0]?.focus();
        } else links[Math.min(j + 1, links.length - 1)]?.focus();
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (j > 0) links[j - 1].focus();
        else if (j === 0) li.firstElementChild.focus();
        return;
      }
      if (e.key === "Home" && j >= 0) {
        e.preventDefault();
        links[0].focus();
      } else if (e.key === "End" && j >= 0) {
        e.preventDefault();
        links[links.length - 1].focus();
      }
    });
    box.addEventListener("focusout", (e) => {
      if (!box.contains(e.relatedTarget)) fecharMenusTopo();
    });
    document.addEventListener("pointerdown", (e) => {
      if (!e.target.closest("#abas")) fecharMenusTopo();
      if (!e.target.closest("header.banda") && hdr.classList.contains("menu-aberto")) {
        hdr.classList.remove("menu-aberto");
        document.getElementById("btn-menu").setAttribute("aria-expanded", "false");
      }
    });
    const bm = document.getElementById("btn-menu");
    if (bm)
      bm.onclick = () => {
        const ab = hdr.classList.toggle("menu-aberto");
        bm.setAttribute("aria-expanded", ab ? "true" : "false");
        bm.setAttribute("aria-label", ab ? "Fechar o menu" : "Abrir o menu");
        bm.innerHTML = `<i data-lucide="${ab ? "x" : "menu"}"></i>`;
        icones();
        // no celular, abre já a seção da página em que a pessoa está
        if (ab) {
          const at = box.querySelector(".cat.ativa");
          if (at) abrirMenuTopo(at);
        } else fecharMenusTopo();
      };
    marcarAtualizado();
    // a fonte chega depois e muda a altura do topo: mede de novo quando ele muda de tamanho
    if (window.ResizeObserver) new ResizeObserver(ajustarTopo).observe(hdr);
    document.fonts?.ready.then(ajustarTopo);
  }
  ajustarTopo();
  const opcoes = [...selBase.options].filter((o) => ARQUIVO[o.value] === arquivoAtual);
  document.getElementById("ctl-base").style.display = "none";
  const sub = document.getElementById("subabas");
  sub.style.display = opcoes.length > 1 ? "" : "none";
  // mesmo nome do menu do topo; em Juros, que tem sete abas, um nome curto para caberem numa linha
  const curto = new Map([
    ...MENU_TOPO.flatMap((c) => c.grupos.flatMap((g) => g.itens)),
    ["di1", "Juros futuros"],
    ["ntnb", "Juro real"],
    ["ettj", "Curva ANBIMA"],
    ["curva", "Curva e ferramentas"],
    ["credito", "Crédito ANBIMA"],
    ["indices", "Índices ANBIMA"],
    ["creditoprivado", "Crédito privado"],
  ]);
  sub.replaceChildren(
    ...(opcoes.length > 1
      ? opcoes.map((o) => {
          const b = el("button", {text: curto.get(o.value) || o.textContent});
          b.setAttribute("aria-pressed", o.value === base ? "true" : "false");
          b.onclick = () => {
            if (o.value === base) return;
            base = o.value;
            selBase.value = base;
            history.replaceState(null, "", (PAG === "academia" ? location.pathname : "") + "#" + base);
            montarDatas();
            render();
            window.scrollTo({top: 0});
          };
          return b;
        })
      : []),
  );
  requestAnimationFrame(() => {
    centrar(sub, sub.querySelector('[aria-pressed="true"]'));
    marcarMais(sub);
  });
  [...selBase.querySelectorAll("optgroup")].forEach((g) => {
    g.style.display = [...g.children].some((o) => ARQUIVO[o.value] === arquivoAtual) ? "" : "none";
  });
}
let observador = null;
// mantém o link da seção atual à vista dentro da lista lateral, sem mexer na rolagem da página
function seguirAtual(a) {
  const l = a && a.parentElement;
  if (!l || l.scrollHeight <= l.clientHeight) return;
  const t = a.offsetTop - l.offsetTop;
  if (t < l.scrollTop) l.scrollTop = t - 8;
  else if (t + a.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = t + a.offsetHeight - l.clientHeight + 8;
}
function montarIndice(minimo = 5) {
  const ind = document.getElementById("indice"),
    corpo = document.getElementById("corpo");
  const secs = [...conteudo.querySelectorAll(":scope section.bloco, :scope .regioes > section.bloco")].filter(
    (x) => x.querySelector("h2") && getComputedStyle(x).display !== "none",
  );
  if (observador) observador.disconnect();
  ajustarTopo();
  FERR_PAG = FERR_PAG || document.getElementById("ferr-pag");
  if (secs.length < minimo) {
    corpo.classList.remove("com-indice");
    ind.replaceChildren();
    INDICE = {secs: [], textos: []};
    posicionarFerramentas();
    return;
  }
  corpo.classList.add("com-indice");
  const nomes = secs.map((sec) => {
    const h = sec.querySelector("h2");
    return h.firstElementChild && h.firstElementChild.tagName === "SPAN" ? h.firstElementChild.textContent : h.textContent;
  });
  const curtos = nomes.map((n) => n.replace(/ – .*$|: .*$|\?.*$/, (m) => (m.startsWith("?") ? "?" : "")));
  const links = secs.map((sec, i) => {
    sec.id = sec.id || "sec-" + i;
    const t = curtos.filter((c) => c === curtos[i]).length > 1 ? nomes[i] : curtos[i]; // nome curto repetido: vale o inteiro
    return el("a", {href: "#" + sec.id, text: t.length > 42 ? t.slice(0, 40) + "…" : t});
  });
  links.forEach(
    (a, i) =>
      (a.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
        scrollTo({top: Math.round(secs[i].getBoundingClientRect().top + scrollY - topoFixo()), behavior: reduz ? "auto" : "smooth"});
      }),
  );
  const ferr = FERR_PAG || (FERR_PAG = document.getElementById("ferr-pag"));
  // a lista rola sozinha; Glossário e Apresentar ficam fora dela
  ind.replaceChildren(
    el("div", {class: "tit", text: "Nesta página"}),
    el("nav", {class: "ind-lista", "aria-label": "Seções desta página"}, ...links),
  );
  posicionarFerramentas();
  if (ferr && !ferr.isConnected) document.body.appendChild(ferr);
  INDICE = {secs, textos: links.map((a) => a.textContent)};
  observador = new IntersectionObserver(
    (ent) =>
      ent.forEach((x) => {
        if (x.isIntersecting) {
          const k = secs.indexOf(x.target);
          links.forEach((a, i) => a.classList.toggle("atual", i === k));
          seguirAtual(links[k]);
        }
      }),
    {rootMargin: `-${topoFixo() + 6}px 0px -70% 0px`},
  );
  secs.forEach((x) => observador.observe(x));
}
