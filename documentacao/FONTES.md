# Fontes de dados e condições de uso

"Em uso" quer dizer que um coletor do repositório baixa a fonte hoje e a coleta automática termina com sucesso. Condições de uso conferidas nas páginas oficiais em 14/12/2026; onde não houve conferência, está escrito "a verificar".

| Fonte | O que vem | Acesso | Em uso | Condições de uso (resumo) | Risco |
|---|---|---|---|---|---|
| Banco Central (SGS) | Selic, CDI, IPCA e grupos, núcleos, PTAX, crédito, fiscal, reservas, setor externo | API pública `api.bcb.gov.br`, sem chave | Sim (`macro.py`) | Dados abertos do governo federal; citar a fonte | Baixo. Instabilidade ocasional (503 em 14/12/2026) |
| Banco Central (Expectativas, Olinda) | Focus anual, mensal, 12 meses, por reunião, Top 5 | API OData pública, sem chave | Sim | Dados abertos; citar a fonte | Baixo |
| IBGE (SIDRA e calendário) | PIB, PIM, PMC, PMS, calendário de divulgações | API pública, sem chave | Sim | Dados abertos; citar a fonte | Baixo |
| Tesouro Nacional (Tesouro Transparente, CKAN) | RTN, DPF, leilões, Tesouro Direto | API CKAN e arquivos públicos | Sim (`fiscal.py`, `macro.py`) | Dados abertos; citar a fonte | Baixo |
| B3 (arquivos públicos) | Negócios intradiários DI1/DAP, preços de referência (ajustes), opções de Copom, boletim diário, carteira do Ibovespa | Download público, sem chave; guarda só ~20 pregões | Sim | Termos do site: uso exclusivamente pessoal; reprodução, publicação ou redistribuição exige autorização prévia por escrito; índices da B3 não podem ser usados por terceiros sem autorização | **Alto** para redistribuição de dados brutos. Decisão do dono do repositório |
| ANBIMA (consultas públicas) | Títulos públicos, ETTJ, curvas de crédito, IMA, IDA | Download público; guarda só ~5 dias | Sim | Termos de uso: cl. 8.3 permite reproduzir o conteúdo público das telas com crédito e sem alteração; cl. 2.4 proíbe "aplicativos spider ou de mineração de dados"; cl. 8.2 veda uso de bancos de dados sem autorização | **Alto**: a coleta automatizada conflita com a cl. 2.4. Decisão do dono do repositório |
| CVM (dados abertos) | Informe diário de fundos, cadastro, demonstrações | Portal de dados abertos | Sim | Dados abertos; citar a fonte | Baixo |
| FRED (Fed de St. Louis) | Treasuries, TIPS, breakeven, Fed Funds, VIX, dólar amplo, NFCI, Brent EIA, commodities FMI, spreads ICE BofA, CPI, PCE, payroll | Download CSV público | Sim | Uso pessoal e não comercial; citar fonte original e FRED; séries de terceiros com três rótulos ("Pre-approval required", "Citation required", "Public Domain"); proíbe armazenar ou espelhar conteúdo do FRED e usar para treinar IA | Médio: guardar histórico é "armazenar"; spreads ICE BofA só 3 anos. Preferir a fonte primária (Treasury, BLS, BEA, EIA) quando houver |
| Fed de Nova York | Prêmio de prazo ACM, r* (HLW), GSCPI | Arquivos públicos | Sim | Uso livre com citação | Baixo |
| Federal Reserve (Board) | Calendário do FOMC, excess bond premium | Páginas e arquivos públicos | Sim | Domínio público com citação | Baixo |
| BIS | Juros básicos, hiato de crédito | API SDMX pública | Sim | Termos do BIS: uso permitido com citação | Baixo |
| BCE e Eurostat | Taxa de depósito, curva AAA, HICP | API pública | Sim | Reutilização permitida com citação | Baixo |
| FMI (WEO DataMapper, IFS) | Projeções, reservas, pares fiscais | API pública | Sim | Uso permitido com citação | Baixo |
| OCDE | CLI, atividade | API SDMX pública | Sim | Licença aberta com citação | Baixo |
| Ipeadata | EMBI+ (encerrado em 07/2024) | API pública | Sim | Dado de terceiro (JP Morgan) redistribuído pelo Ipea | Médio |
| FGV IBRE (Observatório fiscal) | Séries longas fiscais | Página pública | Sim | A verificar | Médio |
| Congresso, Agência Brasil | Pauta, votações, notícias | APIs e RSS públicos | Sim | Dados abertos | Baixo |
| Yahoo Finance (via yfinance) | Bolsas globais, ETFs, ouro | Não oficial, sem contrato | Sim | Termos do Yahoo não permitem redistribuição; biblioteca não oficial | **Alto** e frágil. Manter marcado como "fonte não oficial" |
| Nasdaq (via OpenBB) | Calendário com consenso | Não oficial | Sim | A verificar | Médio |
| ICE (Brent futuro) | Brent futuro | Via Yahoo | Sim | Dado proprietário da ICE | Alto |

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

## Fontes pedidas e ainda não integradas

Serão testadas na etapa 15 (infraestrutura) antes de qualquer uso; nada aqui está classificado como operacional.

Brasil: Prisma Fiscal, IFI (parcialmente em `dados/fiscal/ifi.csv`), SICONFI, Siga Brasil, Comex Stat, ANP, ONS, CONAB, Receita Federal, Ministério do Trabalho (Novo Caged direto).
Internacional: ALFRED (vintages), World Bank, U.S. Treasury Fiscal Data, BLS, BEA, EIA, CFTC (COT), USDA, Bank of Japan, Bank of England, Chicago Fed, fontes oficiais chinesas (NBS, PBoC).

## Regra para novas fontes

1. Testar o endpoint de verdade (resposta, formato, histórico).
2. Ler e registrar as condições de uso (link e data).
3. Classificar: gratuita e automatizável; gratuita com restrições; coleta manual; paga.
4. Paga ou com chave: só com autorização do dono do repositório.
5. Registrar no catálogo de séries com unidade, frequência, data-base e licença.
