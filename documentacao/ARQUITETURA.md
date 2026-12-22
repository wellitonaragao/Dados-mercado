# Arquitetura

## Hoje

```
Fontes públicas ──> scripts/*.py (coletores) ──> dados/*.csv, data/*.csv (Git) ──> gerar_painel.py ──> docs/*.html (Pages)
                                                         │
                                                         └── config/*.json (parâmetros e textos editados à mão)
```

- Cada página é um HTML autocontido: o gerador injeta todos os dados da página num objeto JSON dentro do próprio arquivo.
- Todo o visual e a interação estão em `scripts/painel_modelo.html` (CSS + JavaScript + D3). Cada seção nasce da função `secao(titulo, sub)`.
- Os dados de cada página vão dentro do próprio arquivo, em formato menor (`scripts/compacta.py`: datas guardadas uma vez e tabelas por coluna). A função `expandir()` do modelo refaz tudo ao abrir; o resto do código lê `D` como antes.
- Pontos fortes: zero servidor, zero custo, histórico versionado, fácil de auditar.
- Pontos fracos: páginas de até 6,7 MB, modelo único muito grande, nenhuma separação entre dado bruto, tratado e validado, ausência de testes.

## Proposta: camadas, sem servidor e sem custo

A proposta mantém o GitHub Pages e o GitHub Actions e evolui por etapas, sem reestruturação de uma vez.

| Camada | Onde | Formato | O que entra |
|---|---|---|---|
| 1. Coleta | `scripts/coleta/` (hoje `scripts/*.py`) | Python | Um coletor por fonte, com nova tentativa, tempo limite e registro em log |
| 2. Bruto (raw) | Releases do GitHub (já usado para a B3) e `dados/` | Arquivo original ou CSV fiel à fonte | O que a fonte entregou, sem tratamento |
| 3. Tratado (processed) | `dados/` | CSV (versionado) | Datas ISO, unidades padronizadas, uma linha por data e série |
| 4. Validado (validated) | `dados/` + `dados/qualidade/` | CSV + relatório JSON | Passa nos testes de consistência (duplicidade, salto, unidade, atraso). O que falha fica fora da página e aparece na página de qualidade |
| 5. Analítico (analytics) | `dados/analitico/` | Parquet ou JSON pequeno | Indicadores calculados (vértices constantes, NS/NSS, índices próprios), com versão do modelo |
| 6. Educacional | `config/catalogo/` | JSON | Fichas de indicadores, glossário, relações, episódios históricos, trilhas da Academia |
| 7. Visualização | `scripts/painel_modelo.html` → `site/` (componentes) | HTML, CSS, JS | Design system, componentes reutilizáveis, páginas |

### Formato dos dados

- **CSV continua sendo a fonte da verdade no Git**: diffs legíveis, Git comprime bem, qualquer pessoa abre.
- **Parquet** entra só como cache de leitura na geração (mais rápido) e para os arquivos analíticos grandes. Não é versionado se puder ser regenerado.
- **DuckDB** é útil para consultas no gerador e, futuramente, no navegador (DuckDB-WASM) no Data Explorer e no Quant Lab. Avaliar o peso (~10 MB de WASM) antes de adotar; carregar só nessas páginas.
- **Polars** não é necessário agora: o pandas dá conta do volume atual (dezenas de MB).

### Frontend

- **Continua D3**: o site já tem dezenas de gráficos em D3 com dica, tela cheia, exportação e modo escuro. Trocar por ECharts ou Plotly.js seria reescrever tudo sem ganho proporcional. ECharts pode entrar em componentes novos muito específicos (heatmaps grandes) se o D3 ficar pesado.
- **Dados sob demanda**: o gerador passa a gravar `docs/dados/<pagina>/<secao>.json`; a seção pede o arquivo quando entra na tela (`IntersectionObserver`). Enquanto a troca não termina, as seções antigas continuam com os dados embutidos.
- **Componentes**: design system em variáveis CSS (cores, tipografia, espaçamento, raio, sombras) com tema claro e escuro, e componentes JS pequenos (`secao`, `cartao`, `painelLateral`, `seletorNivel`, `glossario`, `exportar`).

### Catálogo central

Um único lugar alimenta painel lateral, glossário, busca, Data Explorer, Academia e página de cobertura educacional:

- `config/catalogo/indicadores.json`: ficha por indicador (as 18 perguntas do padrão educacional, em três níveis, mais fonte, unidade, frequência, data-base, licença e seções do site onde aparece).
- `config/catalogo/glossario.json`: termos curtos com definição e link para a ficha.
- `config/catalogo/series.json`: catálogo técnico das séries, um registro por arquivo de dados (arquivo, nome, fonte, coletor, tipo, unidade, frequência, se a fonte revisa e se a exportação está liberada). Criado na etapa 15. Códigos e endpoints ficam no próprio coletor, que é a referência; o catálogo não os repete para não divergir.
- `config/catalogo/relacoes.json`: mapa de relações macroeconômicas (origem, destino, mecanismo, defasagem, condições, se é bidirecional).
- `config/catalogo/episodios.json`: episódios históricos com datas e fontes.

O gerador valida o catálogo (testes) e injeta só o necessário em cada página.

### Qualidade e testes

- `testes/` com pytest: catálogo (campos obrigatórios), cálculos financeiros (preço, duration, DV01, forward, vértices), validações de dados (duplicidade, datas futuras, ausências), geração do site.
- Workflow de testes em todo PR.
- `dados/qualidade/relatorio.json` gerado na coleta e mostrado na página "Qualidade dos dados".

### O que a etapa 15 entregou

- **Catálogo das séries** (`config/catalogo/series.json`, 85 arquivos) e `scripts/catalogo_series.py`, que lê cada CSV sem alterá-lo e calcula linhas, colunas, células vazias, linhas repetidas, primeira e última data e a situação: em dia, atrasada, sem coleta automática, histórico importado, série encerrada pela fonte, sem prazo definido ou arquivo ausente. A tolerância de atraso depende da frequência (6 dias corridos para diária, 11 semanal, 75 mensal, 200 trimestral...). Arquivos com várias frequências ficam "sem prazo definido" em vez de receber um prazo inventado.
- **Página Dados** (`dados.html`): qualidade dos dados, catálogo pesquisável e explorador. O explorador baixa o CSV do repositório só quando a pessoa pede (carregamento sob demanda), desenha a série, mostra células vazias sem preenchê-las e só oferece download quando a fonte libera a redistribuição.
- **Versões históricas (vintages)**: o Git já guarda cada versão de cada CSV. `scripts/vintage.py ARQUIVO DATA` devolve o arquivo como estava naquela data e `--lista` mostra quando mudou. O histórico do Git começa em 14/12/2026, então versões anteriores não existem; no GitHub Actions é preciso `fetch-depth: 0`. As séries com revisão já registrada pelo coletor continuam em `data/revisoes.csv`.
- **Teste de fumaça** (`testes/fumaca/`): o workflow de testes gera o site e abre cada página num navegador simulado (jsdom) com as mesmas versões de D3, Lucide e Lenis do CDN. Falha se aparecer erro de JavaScript, se uma página não desenhar seções, se o glossário vier vazio, se a ficha "Entenda" não abrir ou se o explorador não desenhar o gráfico. Não confere a aparência; isso ainda pede um navegador de verdade.
- **Teste das fontes**: continua com o `auditoria.yml` (manual), que compara o que está gravado com a fonte. A etapa 15 não criou um segundo teste de fontes.
- **Camadas físicas** (`bruto/`, `validado/`, `analitico/`) não foram criadas: os CSVs continuam onde estão, porque mover arquivos quebraria coletores e endereços usados por terceiros. A validação acontece nos testes e na página Dados.

### O que a etapa 02 entregou

- **Visão geral do mercado** na página inicial. `scripts/visao_geral.py` lê os CSVs já coletados (`bcb_sgs`, `externo_fred`, `mercados_globais`, Focus anual e 12 meses) e as curvas que o site já monta a partir dos ajustes da B3 e da ANBIMA. Calcula variações, percentis e as regras do "O que mudou?" na geração do site; o navegador só desenha.
- **Configuração em JSON** (`config/visao_geral.json`): lista dos indicadores com fonte, unidade, frequência, tipo de variação (bps para taxas, % para preços, pontos para índices de nível), ficha do catálogo e se é expectativa; limiares das regras; textos de "Entenda o cenário" e das divulgações. Mudar uma regra ou incluir um indicador não exige mexer em código.
- **Regras** (todas visíveis na página): movimento fora do comum quando a variação do dia passa de 2 desvios-padrão dos últimos 252 pregões; revisão do Focus quando a mediana muda mais que o limiar em 4 semanas; inclinação relevante quando a diferença entre 10 anos e 1 ano (Brasil) ou 10 e 2 anos (EUA) muda 25 ou 15 bps em um mês; extremo quando o percentil em 10 anos passa de 95 ou fica abaixo de 5 (destaque a partir de 90 e 10); séries com menos de 5 anos de histórico e expectativas ficam fora dos extremos.
- **Variações**: cada janela procura o último dado até a data de referência, com folga (7 dias para dia e semana, 10 para mês, 40 para séries mensais). Sem referência dentro da folga, a célula fica vazia; nunca vira zero nem repete o valor anterior.
- **Personalização** salva no `localStorage` (chave `visao_geral`), sem conta e sem servidor.


- Os workflows de coleta, o horário, os arquivos de `dados/` e `data/` e o endereço do site.
- As funções que hoje alimentam as páginas continuam até serem substituídas uma a uma.

### O que a etapa 03 entregou

- **Módulo de renda fixa** (`scripts/renda_fixa.py`): lê `dados/b3/ajustes.csv` (DI1 e NTN-B), o resumo diário da B3, o Focus, o SGS, o FRED e a ETTJ da ANBIMA já coletados e monta, na geração do site, um único bloco `rf` para a página Juros. Leva cerca de 1 minuto no GitHub Actions; se falhar, a página sai sem a aba e a falha entra na lista de falhas da geração, sem derrubar o resto.
- **Configuração** em `config/renda_fixa.json` (limiares, liquidez mínima, suavização da Selic implícita, choques, horizontes e os 10 temas do "Entenda a renda fixa") e `config/copom_calendario.json` (datas futuras do Copom, com fonte e data da conferência). As reuniões passadas continuam vindo de `dados/macro/copom.csv`.
- **Cálculos no Python, interação no navegador**: curvas, ajustes NS/NSS e Svensson, PCA, Selic implícita e históricos são calculados na geração. Calculadora, carry, choques, comparação e o prêmio da Selic são recalculados no navegador a partir das curvas já prontas, sem baixar mais nada.
- **Nada de dado novo inventado**: onde falta histórico (vértices reais curtos antes de 2022 e 2024), a série começa mais tarde e a página diz por quê.

### O que a etapa 04 entregou

- **Coletor** `scripts/monetario.py`, chamado por `scripts/macro.py atualizar` (coleta diária): SGS monetário e de crédito, estatísticas completas do Focus (anual e por reunião) e textos dos comunicados e atas do Copom pela API pública do site do BC. Regrava só a janela recente; o histórico fica.
- **Módulo** `scripts/politica_monetaria.py`: monta o bloco `pm` da página Brasil a partir dos arquivos coletados e do bloco de renda fixa da etapa 03 (Selic implícita e inflação implícita), sem baixar nada na geração. Se falhar, a página sai sem a aba e a falha entra na lista de falhas da geração.
- **Configuração** em `config/politica_monetaria.json`: regras (janelas de revisão, limiar de desancoragem, vértices da reação, anos do estudo), lista de palavras do tom, nós e ligações do diagrama de transmissão, quadro de impactos nos investimentos, 10 temas e referências. As metas de inflação continuam só em `config/metas_inflacao.json`.
- **Cálculos no Python, interação no navegador**: ciclos, tom, comparação de textos, reação e estudo dos ciclos são calculados na geração. A regra de Taylor e o diagrama reagem no navegador.

### O que a etapa 05 entregou

- **Coletor** `scripts/fiscal_divida.py`, chamado por `scripts/macro.py atualizar` (coleta diária) depois do fiscal antigo: acha o anexo mais recente do Relatório Mensal da Dívida pelas páginas do Tesouro Transparente, lê emissões e resgates e fatores de variação pelo CKAN, e baixa as planilhas da IFI, do Prisma Fiscal e dos gastos tributários. Cada parte falha sozinha e entra na contagem de erros da coleta; uma planilha com formato inesperado levanta erro em vez de gravar dado errado.
- **Módulo** `scripts/politica_fiscal.py`: monta o bloco `pf` da página Fiscal só com arquivos já coletados. Se falhar, a página sai sem a aba e a falha entra na lista de falhas da geração.
- **Configuração** em `config/politica_fiscal.json`: cenários do simulador, quadro dos conceitos, notas de abrangência, 10 temas, catálogo de fontes e referências.
- **Simulador no navegador**: a conta da dívida roda na página com a mesma fórmula do Python (`primario_estabilizador`, `decompor`), conferida pelos testes.

### O que a etapa 06 entregou

- **Coletor** `scripts/economia_real.py`, chamado por `scripts/macro.py atualizar` antes do fluxo da B3: SIDRA (IPCA por grupo, IPP, PIB trimestral, PMC ampliada, PNAD), ONS (carga de energia), Comex Stat (POST na API pública) e SGS (confiança e concessões, em janelas de 10 anos). Cada parte falha sozinha e entra na contagem de erros. A gravação troca as linhas pela chave e manda o valor antigo de qualquer linha revisada para `dados/economia/revisoes.csv`.
- **Módulo** `scripts/economia_painel.py`: monta o bloco `er` da página Atividade com os arquivos já coletados, calcula os nowcasts e a avaliação fora da amostra e guarda os nowcasts correntes em `dados/economia/nowcasts.csv` só quando mudam. Se falhar, a página sai sem a aba e a falha entra na lista de falhas da geração.
- **Configuração** em `config/economia_real.json`: notas, limitações por divulgação, 11 temas, fontes e referências.


### O que a etapa 09 entregou

- **Coletor** `scripts/credito_privado.py`, chamado por `scripts/macro.py atualizar` (tarefa "Crédito privado"): arquivo diário de debêntures da ANBIMA (um `.csv.gz` por dia em `dados/credito/debentures_anbima/AAAA/`, só os dias que faltam), ofertas da CVM, setores do cadastro e indicadores das DFP. Uma fonte com problema mantém o arquivo anterior; um arquivo novo muito menor que o anterior não é gravado.
- **Módulo** `scripts/credito_privado_painel.py`: monta o bloco `cp` da página Juros só com arquivos já coletados (debêntures, IDA, CVM, SGS e FRED). As séries diárias do FRED vão em frequência semanal para a página, com o último ponto na data real. Se falhar, a página sai sem a aba e a falha entra na lista de falhas da geração.
- **Configuração** em `config/credito_privado.json`: notas, 10 temas, fontes com a situação de cada uma, limitações e referências.
- **Simulador no navegador**: perda esperada, spread de equilíbrio e perdas da carteira pelo modelo de Vasicek, com a normal inversa calculada na página.

### O que a etapa 10 entregou

- **Módulo** `scripts/indicadores_proprios.py`: lê só arquivos já coletados (SGS, Focus, B3, ANBIMA, Tesouro, FRED, OCDE e Yahoo) e monta o bloco `ip` da página Brasil. Não há coletor novo. Se falhar, a página sai sem a aba e a falha entra na lista de falhas da geração.
- **Configuração** em `config/indicadores_proprios.json`: componentes com fonte, unidade, transformação, sinal e peso; parâmetros; histórico de versões; o que não foi implementado e por quê; conceitos, "Entenda", fórmulas e referências.
- **Registro**: a geração acrescenta a `dados/indicadores/publicados.csv` os valores novos ou revisados, que a coleta diária seguinte grava no repositório.
- **Simulador no navegador**: refaz o índice com os z-scores publicados e os pesos do leitor, sem salvar nada.
- **Retornos mensais** das classes de ativos passaram a ser montados por `retornos_mensais()` em `scripts/analises_macro.py`, usada pelas análises macro e pelos regimes.

### O que a etapa 11 entregou

- **Núcleo estatístico** `scripts/quantlab_nucleo.js`: funções puras (regressão, testes, PCA, risco, simulação, otimização), embutidas só na página Academia (até 15/12/2026, na página Dados) pelo marcador `/*__QUANTLAB__*/` do modelo. O mesmo arquivo roda no Node para os testes.
- **Base** `docs/quantlab.json`, montada por `scripts/quantlab.py` a partir dos arquivos já coletados (sem coletor novo) e baixada só quando a aba Quant Lab abre. Se a montagem falhar, a página sai sem a aba e a falha entra na lista da geração.
- **Configuração** `config/quantlab.json`: ferramentas, tutoriais, temas de cuidado, estudos prontos, episódios de estresse, avisos e referências; `config/quantlab_mackinnon.json` guarda as tabelas de MacKinnon.
- **Interface** em `scripts/painel_modelo.html` (`visaoQuantLab`), aba "Quant Lab" (desde 15/12/2026 no grupo Macro Academy, `academia.html#quantlab`); a configuração de um estudo pode ir no endereço (`?ql=`), sempre conferida contra a lista de ferramentas e séries conhecidas.

### O que a etapa 12 entregou

- **Coletores** `scripts/fomc_textos.py` (textos do FOMC em `dados/macro/fomc_textos.json`, só acrescenta) e o briefing do dia (`scripts/research.py`, grava `dados/research/briefings/AAAA-MM-DD.json` com versões), os dois chamados por `scripts/coletar_analises.py`, etapa que não derruba a coleta se falhar.
- **Configuração** `config/research.json` (áreas, indicadores, regras, temas, léxico do Fed) e `config/research_revisao.json` (revisão humana).
- **Página** `research.html`, gerada por `scripts/gerar_painel.py` (`research_segura`); os briefings antigos vão para `docs/research/AAAA-MM-DD.json` e são baixados só quando escolhidos no seletor. Interface em `scripts/painel_modelo.html` (funções `rs*`).
- **IA**: nenhuma; avaliação em `documentacao/IA_RESEARCH.md`.
- **Mudança de 15/12/2026**: a página `research.html` saiu. O guia de impacto, o conceito da semana e o indicador em destaque vão para `academia.html#conceitos` (`visaoConceitos`), o assistente para `academia.html#assistente` e o tom dos bancos centrais para `brasil.html#bancoscentrais`. A coleta do briefing continua.

### O que a etapa 13 entregou

> Removida em 15/12/2026 a pedido dos donos do site: a página `institucional.html`, `scripts/institucional.py`, `config/institucional.json`, `config/regulatorio.json` e `testes/test_institucional.py` saíram do repositório (continuam no histórico do git). O registro abaixo fica como referência.

- **Cálculo** `scripts/institucional.py` (`benchmarks`, `janelas`, `metricas`, funções da NTN-B, `taxa_parametro`, `cenario_base`, `retornos_cenario`, `risco_classes`, `piores_12m`, `validar_regulatorio` e `montar`), chamado por `scripts/gerar_painel.py` (`institucional_segura`); se falhar, a página sai sem os dados e a falha entra na lista da geração. Nenhum coletor novo.
- **Configuração** `config/institucional.json` (aviso, meta de exemplo, choques e cenários, regras, temas educativos, exemplo de imunização) e `config/regulatorio.json` (normas, limites, ETTJ e agenda, com data de revisão).
- **Página** `institucional.html`, interface em `scripts/painel_modelo.html` (funções `ins*` e `visao*` das cinco abas), grupo "Institucional" no menu. A meta digitada fica no `localStorage` (chave `ins_meta`).
- **Testes** `testes/test_institucional.py` e as cinco abas no teste de fumaça.
- **Dados institucionais privados.** O repositório e o site são públicos e só podem ter dados públicos e exemplos hipotéticos. Para usar carteiras, passivos ou dados de participantes de uma entidade, a proposta é processar localmente ou num repositório privado: os mesmos scripts (`institucional.py` e o núcleo do Quant Lab) leem um arquivo local fora do repositório (por exemplo, numa pasta listada no `.gitignore` ou num Google Drive da entidade) e geram uma página só para uso interno, sem publicar pelo GitHub Pages. Nada disso foi implementado. Observação: `config/metas_atuariais.json`, anterior a esta etapa, tem metas de planos e precisa ser revisto pelo dono à luz dessa regra; esta etapa não o usa nem o altera.

### O que a etapa 14 entregou

- **Conteúdo** em `config/academia/`: `academia.json` (trilhas, níveis, laboratórios, estudos de caso) e `aulas/<trilha>.json` (uma lista de aulas por trilha). Para mudar uma aula, basta editar o JSON; `python scripts/academia.py` lista os problemas de estrutura. Cada aula tem `introducao` (o resumo à vista) e `completo` (seções `{titulo, paragrafos}` do conteúdo completo, desde 18/12/2026); o completo vai para `docs/academia_completo.json` e a página só o baixa quando a pessoa abre o bloco.
- **Montagem** `scripts/academia.py` (`carregar`, `validar`, `para_site`, `aulas_por_termo`), chamado por `scripts/gerar_painel.py`, que gera `docs/academia.html` com o núcleo do Quant Lab embutido. Se o conteúdo falhar na validação, a página sai sem a Academia e a falha entra na lista da geração.
- **Interface** em `scripts/painel_modelo.html` (funções `ac*` e `AC_LABS`), grupo "Macro Academy" no menu com as abas Academia, Laboratórios, Casos e Progresso. Uma aula abre por `academia.html?aula=<id>#academia`. Os gráficos baixam `docs/quantlab.json` só quando a aba abre.
- **Testes** `testes/test_academia.py` (estrutura, ligações com o site, glossário e respostas numéricas) e as quatro abas e duas aulas no teste de fumaça.
