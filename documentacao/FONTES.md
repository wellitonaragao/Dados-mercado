# Fontes de dados e condições de uso

"Em uso" quer dizer que um coletor do repositório baixa a fonte hoje e a coleta automática termina com sucesso. Condições de uso conferidas nas páginas oficiais em 14/12/2026; onde não houve conferência, está escrito "a verificar".

| Fonte | O que vem | Acesso | Em uso | Condições de uso (resumo) | Risco |
|---|---|---|---|---|---|
| Banco Central (SGS) | Selic, CDI, IPCA e grupos, núcleos, PTAX, crédito, fiscal, reservas, setor externo | API pública `api.bcb.gov.br`, sem chave | Sim (`macro.py`) | Dados abertos do governo federal; citar a fonte | Baixo. Instabilidade ocasional (503 em 14/12/2026) |
| Banco Central (Expectativas, Olinda) | Focus anual, mensal, 12 meses, por reunião, Top 5 | API OData pública, sem chave | Sim | Dados abertos; citar a fonte | Baixo |
| IBGE (SIDRA e calendário) | PIB, PIM, PMC, PMS, calendário de divulgações | API pública, sem chave | Sim | Dados abertos; citar a fonte | Baixo |
| Tesouro Nacional (Tesouro Transparente, CKAN) | RTN, DPF, leilões, Tesouro Direto | API CKAN e arquivos públicos | Sim (`fiscal.py`, `macro.py`) | Dados abertos; citar a fonte | Baixo |
| B3 (arquivos públicos) | Negócios intradiários DI1/DAP, preços de referência (ajustes de DI1, DAP e dólar futuro), opções de Copom, boletim diário, carteira do Ibovespa | Download público, sem chave; guarda só ~20 pregões | Sim | Termos do site: uso exclusivamente pessoal; reprodução, publicação ou redistribuição exige autorização prévia por escrito; índices da B3 não podem ser usados por terceiros sem autorização | **Alto** para redistribuição de dados brutos. Decisão do dono do repositório |
| ANBIMA (consultas públicas) | Títulos públicos, ETTJ, curvas de crédito, IMA, IDA | Download público; guarda só ~5 dias | Sim | Termos de uso: cl. 8.3 permite reproduzir o conteúdo público das telas com crédito e sem alteração; cl. 2.4 proíbe "aplicativos spider ou de mineração de dados"; cl. 8.2 veda uso de bancos de dados sem autorização | **Alto**: a coleta automatizada conflita com a cl. 2.4. Decisão do dono do repositório |
| CVM (dados abertos) | Informe diário de fundos, cadastro, demonstrações | Portal de dados abertos | Sim | Dados abertos; citar a fonte | Baixo |
| FRED (Fed de St. Louis) | Treasuries, TIPS, breakeven, Fed Funds, VIX, dólar amplo, NFCI, Brent EIA, commodities FMI, spreads ICE BofA, CPI, PCE, payroll | Download CSV público; API oficial com chave gratuita (segredo `FRED_API_KEY` no GitHub) quando configurada, porque o CSV recusa os servidores do GitHub desde 18/12/2026 | Sim | Uso pessoal e não comercial; citar fonte original e FRED; séries de terceiros com três rótulos ("Pre-approval required", "Citation required", "Public Domain"); proíbe armazenar ou espelhar conteúdo do FRED e usar para treinar IA | Médio: guardar histórico é "armazenar"; spreads ICE BofA só 3 anos. Preferir a fonte primária (Treasury, BLS, BEA, EIA) quando houver |
| Fed de Nova York | Prêmio de prazo ACM, r* (HLW), GSCPI | Arquivos públicos | Sim | Uso livre com citação | Baixo |
| Federal Reserve (Board) | Calendário do FOMC, excess bond premium | Páginas e arquivos públicos | Sim | Domínio público com citação | Baixo |
| BIS | Juros básicos, hiato de crédito | API SDMX pública | Sim | Termos do BIS: uso permitido com citação | Baixo |
| BCE e Eurostat | Taxa de depósito, curva AAA, HICP | API pública | Sim | Reutilização permitida com citação | Baixo |
| FMI (WEO DataMapper, IFS) | Projeções, reservas, pares fiscais | API pública | Sim | Uso permitido com citação | Baixo |
| OCDE | CLI, atividade | API SDMX pública | Sim | Licença aberta com citação | Baixo |
| Ipeadata | EMBI+ (encerrado em 07/2024) | API pública | Sim | Dado de terceiro (JP Morgan) redistribuído pelo Ipea | Médio |
| FGV IBRE (Observatório fiscal) | Séries longas fiscais | Página pública | Sim | A verificar | Médio |
| Congresso, Agência Brasil | Pauta, votações, notícias | APIs e RSS públicos | Sim | Dados abertos | Baixo |
| Yahoo Finance (via yfinance) | Bolsas globais, ETFs, moedas e commodities | Não oficial, sem contrato | Sim | Termos do Yahoo não permitem redistribuição; biblioteca não oficial | **Alto** e frágil. Manter marcado como "fonte não oficial" |
| Nasdaq (pelo cliente do OpenBB) | Calendário com consenso | Não oficial | Sim | A verificar | Médio |
| ICE (Brent futuro) | Brent futuro | Via Yahoo | Sim | Dado proprietário da ICE | Alto |
| g1, Valor, Investidor Institucional e FGV IBRE (RSS) | Títulos, links e fotos das "Últimas notícias" do Resumo | Feeds RSS públicos, a cada hora no Actions (`ultimas_noticias.py`) | Sim, a partir da primeira rodada de `noticias.yml` | A verificar. O site mostra só título, fonte, horário, foto do próprio veículo (carregada do servidor dele) e link, sem copiar texto | Médio: fotos e títulos são do veículo; se algum pedir, tirar a fonte da lista `FEEDS` |
| B3 (consulta de cotações), AwesomeAPI e TradingView (quadros) | Cotações ao vivo do Resumo, de Juros e da página Mercado agora | Buscados pelo navegador de quem abre; nada é gravado | Sim | B3: mesmos termos da linha da B3. TradingView: quadros gratuitos com a marca e o link deles; termos não relidos nesta mudança. AwesomeAPI: a verificar | Médio: qualquer um pode mudar ou fechar sem aviso; a página diz quando a fonte não responde |

## Renda fixa (etapa 03)

A aba de curva e ferramentas usa só fontes que o repositório já coletava. Conferido em 14/12/2026:

- **B3**: taxa de ajuste (preço de referência) e negócios do DI1 e das NTN-B nos arquivos públicos do site, sem chave. As condições da linha B3 acima valem aqui. O serviço pago de dados da B3 (UP2DATA) não é usado nem pressuposto.
- **Banco Central**: calendário das reuniões do Copom (página do Copom, calendário de 2027 divulgado em 23/06/2026), Selic e CDI no SGS e Focus no Olinda, todos abertos.
- **Tesouro Nacional**: a calculadora segue a metodologia de cálculo dos títulos públicos ofertados no Tesouro Direto (cupom de 10% a.a. da NTN-F e 6% a.a. da NTN-B, pagos semestralmente; base de 252 dias úteis). Simplificação documentada: a calculadora usa anos de 252 dias úteis e não o calendário exato de cupons nem o truncamento oficial.
- **ANBIMA**: a ETTJ pública já coletada serve só para conferir a curva real calculada aqui. A API de dados da ANBIMA (Feed) exige contrato e não é usada nem pressuposta. As condições da linha ANBIMA acima valem aqui.
- **FRED**: juro real de 10 anos dos EUA (TIPS) para a comparação internacional, com as condições da linha FRED acima.

## Política monetária (etapa 04)

Testadas de fato por uma sonda no GitHub Actions em 14/12/2026 (o ambiente local não acessa o BC), todas abertas e sem chave:

- **Banco Central, SGS**: 1178 (Selic efetiva diária, desde 2000), 1788 (base monetária), 17633 (recolhimentos compulsórios), 1839 (operações compromissadas nos agregados monetários), 20631 (concessões de crédito), 20714 (taxa média de juros do crédito) e 20783 (spread médio), mensais. Crédito disponível desde 03/2011. As séries mensais podem ser revisadas; a coleta regrava a janela recente.
- **Banco Central, Expectativas (Olinda)**: `ExpectativasMercadoAnuais` e `ExpectativasMercadoSelic`, com mediana, média, desvio-padrão, mínimo, máximo e número de respondentes.
- **Banco Central, Copom**: comunicados e atas pela API pública do site do BC (`/api/servico/sitebcb/copom/comunicados`, `comunicados_detalhes`, `atas` e `atas_detalhes`). Os textos são documentos públicos do BC; a página mostra trechos e liga para a íntegra.
- A exportação dessas séries fica liberada no catálogo. Uma série do SGS com o estoque das compromissadas do próprio BC não foi confirmada na sonda; por isso a página usa o componente das compromissadas nos agregados monetários (SGS 1839) e diz isso.

## Política fiscal (etapa 05)

Testadas de fato por sondas no GitHub Actions em 14/12/2026 (o ambiente local não acessa os sites do governo), todas abertas, gratuitas e sem chave. Dados públicos do governo federal; condição de uso: citar a fonte.

- **Tesouro Nacional, Relatório Mensal da Dívida**: o anexo em planilha (zip) da página mensal do RMD no Tesouro Transparente. Dele saem custo médio (anexos 4.2 e 4.3), prazo médio (3.7), vencimentos em 12 meses (3.3), composição por indexador (2.4), detentores (2.7), reserva de liquidez e cronograma de vencimentos (3.4). O endereço do anexo muda a cada mês; o coletor procura o mais recente nas páginas do ano e do mês. Os conjuntos de detentores e de custo no CKAN responderam 404 na sonda, por isso o anexo do RMD é a fonte.
- **Tesouro Transparente (CKAN)**: emissões e resgates da DPF (tabela 1.1) e fatores de variação do estoque (tabela 2.9).
- **IFI (Senado)**: planilha de projeções na área de dados da IFI. Ela pode ficar meses sem atualização (em 21/12/2026 a última era de 18/12/2025); por isso o coletor também lê a tabela "Médio prazo" do fim do Relatório de Acompanhamento Fiscal (RAF), que sai em junho e dezembro. No RAF de 12/2025, as 156 projeções batem com a planilha, a menos do arredondamento.
- **Ministério da Fazenda, Prisma Fiscal**: planilha "Estatísticas das previsões consolidadas e série histórica", 133 envios desde 12/2015. O rótulo da dívida bruta mudou ao longo do tempo (a página explica) e três abas trazem o mês de envio errado na célula; o coletor usa o nome da aba.
- **Receita Federal, Demonstrativo dos Gastos Tributários**: planilhas das bases efetivas e do PLOA, localizadas pela página de relatórios de renúncia. São estimativas da Receita, marcadas como tal no catálogo.
- **Avaliadas e não integradas**, com o motivo na página: SICONFI (dados por ente e por demonstrativo, que pedem uma etapa própria), garantias da União (só uma parte dos passivos contingentes), Siga Brasil (consulta interativa sem forma automatizável testada) e resultado estrutural da SPE (sem série em planilha localizada).

## Inflação, atividade e trabalho (etapa 06)

Testadas de fato por sondas no GitHub Actions em 14/12/2026, todas abertas, gratuitas e sem chave. Condição de uso: citar a fonte.

- **IBGE, SIDRA**: IPCA por grupo (tabelas 1419 e 7060, variação e peso), IPP (6904), PIB trimestral por componente (5932), PMC ampliada (8881) e PNAD Contínua (6438, 6392, 6461 e 8529).
- **Banco Central, SGS**: confiança do consumidor (4393) e concessões de crédito dessazonalizadas (24439, 24440 e 24441), além das séries que a coleta já tinha (IPCA, IPCA-15, INPC, IGP-M, núcleos, difusão, categorias, IBC-Br, desocupação, rendimento e Novo Caged). O nome de cada código foi conferido no catálogo de dados abertos do BCB.
- **ONS, dados abertos**: carga de energia diária por subsistema (arquivos anuais em CSV). Só entram dias com os quatro subsistemas.
- **MDIC, Comex Stat**: exportações e importações mensais em US$ FOB pela API pública.
- **Ipeadata (API OData v4)**: ICEI da CNI (geral, condições atuais e expectativas), ICF e ICEC da CNC com ajuste sazonal e confiança da construção da FGV IBRE. Os códigos foram conferidos no catálogo de metadados do Ipeadata. A republicação no site foi autorizada pelo dono do projeto em 14/12/2026; o crédito a cada instituição aparece na tabela, no gráfico e no rodapé, e a exportação desse arquivo fica bloqueada no catálogo de séries.
- **ANP, dados abertos**: vendas de derivados de petróleo e biocombustíveis por estado (CSV anual, decimal com vírgula). O coletor procura o link atual na página da ANP e usa o endereço conhecido se não achar. Dado aberto, citar a fonte.
- **Banco Central, SGS 4393**: o índice é o de confiança do consumidor da Fecomercio SP (valores idênticos à série FCESP12_IIC12 do Ipeadata), e a página agora diz isso.
- **Avaliadas e não integradas**, com o motivo na página: serviços subjacentes (não há série no SGS), Novo Caged direto do Ministério do Trabalho (arquivos grandes por competência; o mesmo saldo vem do SGS) e confiança do consumidor, da indústria, do comércio e de serviços da FGV IBRE (o portal pede cadastro e essas séries não estão no Ipeadata).

## Global Macro (etapa 07)

Testadas de fato por sondas no GitHub Actions em 14 e 15/12/2026, todas abertas, gratuitas e sem chave.

- **U.S. Treasury, Fiscal Data (API)**: Debt to the Penny, Monthly Treasury Statement (tabela 1), Interest Expense on the Public Debt Outstanding, Average Interest Rates on U.S. Treasury Securities e Treasury Securities Auctions Data (resultados e anunciados). Dados do governo americano, de domínio público. Os leilões vêm da base "Treasury Securities Auctions Data (Updated)" (`treasury_securities_auctions_v2`), que o Tesouro criou no lugar da antiga, parada em 15/10/2026 ([aviso](https://fiscaldata.treasury.gov/featured-content/treasury-auctions-data-updates-enhancements/)). Trocada em 22/12/2026, com o histórico conferido leilão a leilão: os 7.898 que estão nas duas têm os mesmos valores. Leilões anunciados com data já passada não aparecem como agenda.
- **U.S. Treasury, TIC**: tabela Major Foreign Holders of Treasury Securities (texto separado por tabulação). Domínio público.
- **OCDE, Data Explorer (SDMX)**: indicadores econômicos principais (juros de 3 meses e 10 anos, produção industrial, desemprego) e PIB trimestral. Licença CC BY 4.0.
- **Eurostat (API de disseminação)**: desemprego mensal da Zona do Euro (une_rt_m, código EA21, composição atual com a Bulgária) e PIB trimestral (namq_10_gdp, EA20). Reutilização permitida com citação.
- **BIS, Data Portal (SDMX)**: juros básicos e inflação (já usados na página), câmbio contra o dólar (WS_XRU), câmbio real efetivo amplo (WS_EER) e crédito total ao setor privado não financeiro (WS_TC). Reutilização permitida com citação.
- **FMI, DataMapper (World Economic Outlook)**: conta corrente, desemprego e indicadores fiscais da Zona do Euro (código EURO). A coluna `versao` guarda a data de cada coleta, porque o WEO muda a cada edição.
- **Banco Mundial, WDI**: reservas totais com ouro (FI.RES.TOTL.CD). Licença CC BY 4.0.
- **FRED**: 17 séries novas (DFII5, DFII30, T5YIE, JTSJOL, JTSHIL, JTSQUR, UNEMPLOY, CES0500000003, PCEC96, INDPRO, TCU, BUSLOANS, TOTALSL, WTREGEN, GDP, GFDEBTN e FDHBFIN), dados de BLS, BEA, Fed e Tesouro. Continuam com exportação bloqueada no catálogo, como todo o arquivo do FRED.
- **Avaliadas e não integradas**, com o motivo na página: ALFRED (vintages pedem etapa própria), BLS e BEA direto (os mesmos dados chegam pelo FRED), Banco do Japão e Banco da Inglaterra direto (juros já vêm do BIS; balanços ficam para a etapa 08), NBS e PBoC (o site do NBS recusou os servidores do GitHub) e PMIs (pagos ou com restrição de redistribuição).

## Liquidez global (etapa 08)

Testadas de fato por sondas no GitHub Actions em 14 e 15/12/2026. Todas gratuitas; só o Yahoo é fonte não oficial.

- **BIS, Data Portal (SDMX)**: ativos totais dos bancos centrais (WS_CBTA), em moeda local, em dólar e em % do PIB, para Fed, BCE, Banco do Japão, Banco do Povo da China, Banco da Inglaterra, Banco Nacional Suíço e Banco Central do Brasil. Reutilização permitida com citação. Publicação com cerca de dois meses de atraso.
- **Office of Financial Research (Tesouro americano)**: OFR Financial Stress Index, diário, com cinco componentes e três regiões. Dados do governo americano.
- **CFTC**: Commitments of Traders, relatórios Disaggregated (commodities) e Traders in Financial Futures (juros, moedas e índices), arquivos anuais e atuais em CSV. Domínio público. Até 11/12/2026, posições de terça divulgadas na sexta; desde 16/12/2026, duas vezes por semana (segunda na quarta e quarta na sexta).
- **EIA**: estoques semanais de petróleo comercial sem a reserva estratégica e de gás natural armazenado (planilhas do site da EIA), domínio público. Os preços futuros de 1 a 4 meses (NYMEX) param em 5/4/2024, quando a EIA deixou de publicá-los; o arquivo fica como série encerrada.
- **Yahoo Finance (fonte não oficial)**: últimos fechamentos de 12 vencimentos dos futuros de WTI (CL), Brent (BZ) e gás natural (NG) na NYMEX, coletados uma vez por dia desde 14/12/2026. Sem autorização de redistribuição: exportação bloqueada no catálogo e a página diz que é fonte não oficial. Não é emendado ao histórico da EIA.
- **USDA, Production, Supply and Distribution**: produção, consumo, exportação e estoque final de soja, milho, trigo e café, mundo e Brasil. Domínio público.
- **Banco Mundial, Commodity Markets (Pink Sheet)**: preços médios mensais de 13 commodities. Licença CC BY 4.0.
- **Banco Central do Brasil, SGS**: investimento direto no país (22885), em carteira (22924) e em ações (22927), fluxo cambial financeiro (13970) e reservas (13621). Dados abertos.
- **FRED**: 10 séries novas (RRPONTSYD, WRESBAL, WSHOTSL, WSHOMCB, ECBASSETSW, JPNASSETS, M2SL, STLFSI4, DCOILWTICO e DHHNGSP), com exportação bloqueada como o resto do arquivo do FRED.
- **Avaliadas e não integradas**, com o motivo na página: índice MOVE de volatilidade de juros (índice da ICE, sem fonte gratuita autorizada para redistribuição), agregados monetários chineses (as séries da China no FRED pararam em 2018 e 2019 e o PBoC não tem API estável; o balanço do PBoC entra pelo BIS), posições em derivativos da B3 por tipo de investidor (sem arquivo público automatizável), CONAB e preços da ANP (ficam para uma etapa seguinte).

## Crédito privado (etapa 09)

Testadas de fato por sondas no GitHub Actions em 15/12/2026. Todas gratuitas e oficiais ou de entidade do mercado.

- **ANBIMA, taxas de debêntures no mercado secundário** (arquivo diário `db{AAMMDD}.txt`): taxa indicativa, intervalo, PU, % do PU par, duration e NTN-B de referência de cerca de 1.250 debêntures. O site só mantém os últimos dias; o histórico se forma pela coleta diária desde 07/12/2026 no arquivo completo. Uso com citação da fonte, exportação bloqueada como as demais séries ANBIMA.
- **ANBIMA, IDA e carteira do IDA-GERAL**: já coletados pelo projeto (`scripts/indices_anbima.py`).
- **CVM, ofertas públicas de distribuição** (`oferta_distribuicao.zip`): instruções 400 e 476 até 2022 e Resolução 160 desde 2023. Dados abertos do governo federal.
- **CVM, cadastro e DFP das companhias abertas**: setor de atividade por CNPJ e demonstrações consolidadas do último exercício. Dados abertos.
- **Banco Central do Brasil, SGS**: inadimplência das empresas (21083), Selic meta (432) e IBC-Br (24364).
- **FRED**: 17 séries novas (OAS ICE BofA por rating, prazo e emergentes, últimos 3 anos na versão gratuita; Moody's DAAA e DBAA; SLOOS), com exportação bloqueada como o resto do arquivo do FRED.
- **Avaliadas e não integradas**, com o motivo na página: SND da ANBIMA (debentures.com.br, só páginas HTML de consulta), CRI e CRA no secundário da B3 (sem arquivo público estável testado), recuperações judiciais da Serasa (empresa privada, sem licença de redistribuição) e ratings por emissor (as agências não publicam base aberta).

Acrescentadas em 23/12/2026 (crédito privado). Os três coletores foram escritos a partir da listagem pública e das colunas usadas em código aberto de terceiros, com testes em exemplos hipotéticos; a primeira conferência contra os arquivos reais é a da primeira coleta, que grava só se o total parecer completo.

- **CVM, informe mensal de FIDC** (`dados.cvm.gov.br/dados/FIDC/DOC/INF_MENSAL/DADOS/`, anuais em `HIST/`): `scripts/fidc.py`.
- **CVM, informe diário e cadastro de fundos**: captação dos fundos de crédito privado e de infraestrutura (`scripts/fluxo_credito.py`).
- **CVM, Composição e Diversificação das Aplicações** (`dados.cvm.gov.br/dados/FI/DOC/CDA/DADOS/`): participação de crédito e ações no patrimônio dos fundos (`scripts/fundos_carteira.py`).
- **Ainda não integradas**: crédito ampliado do Banco Central (códigos do SGS não conferidos), informes de securitizadoras de CRI e CRA (formato não conferido), taxas de CRI e CRA da ANBIMA (redistribuição não conferida).

## Indicadores próprios (etapa 10)

Nenhuma fonte nova: os índices usam arquivos que a coleta diária já grava. Banco Central (SGS e Focus), B3 (DI1), ANBIMA e Tesouro Nacional (NTN-B e RMD), FRED (VIX, Moody's, Treasuries e STLFSI4), OCDE (CLI), Ipeadata (EMBI+, só comparação histórica) e Yahoo Finance (Ibovespa, fonte não oficial, marcada na página). Os índices são cálculos do site, de uso livre com citação das fontes originais. O Banco Central mostra índices de condições financeiras em boxes do Relatório de Inflação, mas não encontrei a série no SGS nem em arquivo aberto; por isso não há comparação direta com o índice oficial.

## Quant Lab (etapa 11)

Nenhuma fonte nova: o laboratório usa as mesmas séries do site, com a fonte de cada uma na tabela "Séries disponíveis no Quant Lab". Séries de fonte não oficial (Yahoo Finance: Ibovespa, S&P 500, ACWI, EEM, TLT e ouro) aparecem marcadas. O botão de baixar os dados usados só funciona quando todas as séries escolhidas vêm de fontes que permitem redistribuição (Banco Central, IBGE e OCDE); para as demais, só resultados e configuração podem ser baixados.

## Research (etapa 12)

Desde 15/12/2026 a página Research não existe (parte educativa na Academia, bancos centrais na página Brasil); as fontes abaixo continuam em uso.


- **Federal Reserve Board (federalreserve.gov), comunicados e atas do FOMC**: páginas `newsevents/pressreleases/monetaryAAAAMMDDa.htm` e `monetarypolicy/fomcminutesAAAAMMDD.htm`, lidas por `scripts/fomc_textos.py` a partir das datas de decisão já guardadas em `config/fomc.json` e dos links das leituras do dia. Conteúdo do governo dos EUA, de domínio público. **Operacional desde 15/12/2026**: a primeira coleta no GitHub Actions trouxe 40 comunicados. O coletor baixa até 40 documentos por rodada, então as atas entram nas rodadas seguintes. O ambiente de desenvolvimento não alcança o site do Fed; a conferência é feita pelas rodadas do Actions.
- Todo o resto do Research usa séries e leituras que o site já coleta (Banco Central, IBGE, Tesouro, FRED, BCE, Yahoo marcado como não oficial etc.); a fonte de cada fato aparece ao lado dele.

## Macro Academy (etapa 14)

Nenhum coletor novo. A base do Quant Lab ganhou 13 séries montadas a partir de arquivos já coletados, para os gráficos das aulas:

- Banco Central (SGS): IPCA serviços (10844) e preços monitorados (4449) e IGP-M (189), acumulados em 12 meses pelo site; resultado primário (5793) e nominal (5727) do setor público em 12 meses, com o sinal trocado para que positivo seja superávit; dívida líquida do setor público (4513); transações correntes (22701) e balança comercial (22707), somadas em 12 meses; reservas internacionais (13621).
- IBGE (SIDRA): PIB, taxa acumulada em 4 trimestres.
- Fed de Nova York: prêmio de prazo e juro curto esperado do Treasury de 10 anos (modelo ACM) e juro neutro dos EUA (modelo Holston-Laubach-Williams).

As referências das aulas são livros, artigos e publicações oficiais citados em cada aula; o texto é original.

## Investimentos institucionais (etapa 13)

Página removida em 15/12/2026; registro mantido como referência.


Nenhum coletor novo. A página usa séries já coletadas: ANBIMA (IMA, IDA e taxas indicativas das NTN-B), Banco Central (CDI, Selic, IPCA, PTAX e Focus), B3 (DI futuro) e Yahoo Finance (Ibovespa e ETFs, marcado como fonte não oficial).

- **Normas** (`config/regulatorio.json`): Coletânea de Normas da Previdência Complementar – Entidades Fechadas, Ministério da Previdência Social/SRPC, edição 2026, texto consolidado das Resoluções CMN nº 4.994/2022 e nº 5.202/2025, CNPC nº 30/2018, Previc nº 23/2023 e da Portaria Previc nº 324/2026 (pontos da ETTJ). Normas públicas. Revisão manual: o ambiente de desenvolvimento não alcança gov.br nem o Diário Oficial, então não há monitoramento automático e nenhum link de norma foi adicionado sem teste.
- **Não integrados**: IHFA (ANBIMA, fonte ainda não testada) e IFMM (índice de banco privado, sem fonte pública e gratuita testada).

## Pacotes de 22/12/2026

Testadas de fato no GitHub Actions em 22/12/2026, abertas, gratuitas e sem chave:

- **Banco Central, SGS**: 29034 (comprometimento de renda), 29037 e 29038 (endividamento), 20740 e 20718 (juros do crédito livre), mensais; 29723 (swap cambial) e 29722 (linhas com recompra), diárias. Licença ODbL (conferida no portal de dados abertos para o 29037). O BC recusa pedidos longos ou seguidos demais das séries 29722 e 29723; a coleta pede um ano por vez e repete o que faltar.
- **Banco Central, Expectativas (Olinda)**: IPCA Serviços, Livres, Administrados e Alimentação no domicílio, Taxa de desocupação, Conta corrente, Balança comercial (só o saldo) e Investimento direto no país, anuais, desde 2021.
- **Índice GPR** (Dario Caldara e Matteo Iacoviello, matteoiacoviello.com/gpr.htm): arquivos diário e mensal em formato Stata. Licença Creative Commons com atribuição.

Pela API do FRED com a chave já configurada (primeira coleta depois da publicação; códigos conferidos nas páginas do FRED): FEDTARMD, FEDTARMDLR, GDPC1MD, UNRATEMD, PCECTPIMD, JCXFEMD (projeções do Fed, com as versões publicadas), MEDCPIM158SFRBCLE, CORESTICKM159SFRBATL, PCETRIM12M159SFRBDAL e ECIWAG. Exportação bloqueada, como o resto do FRED.

Não integrado: cronograma de vencimentos de instrumentos cambiais do BC (o endereço documentado devolve a página do site no lugar do arquivo).

## Fontes pedidas e ainda não integradas

Serão testadas na etapa 15 (infraestrutura) antes de qualquer uso; nada aqui está classificado como operacional.

Brasil: SICONFI, Siga Brasil, CONAB, Ministério do Trabalho (Novo Caged direto).
Internacional: ALFRED (vintages), BLS e BEA direto, Bank of Japan, Bank of England, fontes oficiais chinesas (NBS, PBoC), índice MOVE. EIA, CFTC, USDA e Chicago Fed (NFCI) já foram integrados.

## Regra para novas fontes

1. Testar o endpoint de verdade (resposta, formato, histórico).
2. Ler e registrar as condições de uso (link e data).
3. Classificar: gratuita e automatizável; gratuita com restrições; coleta manual; paga.
4. Paga ou com chave: só com autorização do dono do repositório.
5. Registrar no catálogo de séries com unidade, frequência, data-base e licença.
