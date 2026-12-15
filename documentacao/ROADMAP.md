# Roadmap

Ordem oficial definida pelo dono do repositório em 14/12/2026. Cada etapa segue o mesmo ciclo: ponto de volta, implementação, testes, padrão educacional, conferência da coleta automática, merge e relatório.

Legenda: [x] concluída, [~] em andamento, [ ] a fazer.

## Fundação

- [x] **00. Diagnóstico e arquitetura.** Diagnóstico (`DIAGNOSTICO.md`), arquitetura alvo (`ARQUITETURA.md`), fontes e licenças (`FONTES.md`), instruções permanentes (`AGENTS.md`), auditoria educacional inicial, primeiros testes.
- [x] **01. Redesign e componentes educacionais.** Feito: fontes Inter e IBM Plex Mono, catálogo central (`config/catalogo/`) com fichas em três níveis e glossário, botão "Entenda este indicador" com painel lateral, seletor de nível salvo no navegador, glossário clicável, exportação SVG, modo apresentação, página "Sobre a plataforma" com cobertura educacional, favicon e slogan. Fica para as etapas 02 e 15, junto com os módulos que os usam: navegação lateral recolhível, comparação de séries, cursor compartilhado, transformações (base 100, %, bps) e listas de acompanhamento.
- [x] **15. Infraestrutura e catálogo de dados.** Feito: catálogo das 85 séries (`config/catalogo/series.json`), situação de cada arquivo calculada na geração, página Dados (qualidade, catálogo e explorador sob demanda), vintages pelo Git (`scripts/vintage.py`), teste de fumaça das páginas no CI, correção do dia parcial da CVM. Fica para depois: dados sob demanda dentro de cada seção das páginas antigas (entra com cada módulo, etapas 02 a 09), coletor dos agregados monetários, nova tentativa automática no SGS, requisitos separados por workflow e índice da busca sem Playwright.

## Núcleo da plataforma

- [x] **02. Dashboard executivo (Market Overview).** Feito: monitor de 30 indicadores com variações por frequência e percentil em 10 anos, mapa de calor, "O que mudou?" por regras públicas (`config/visao_geral.json`), curvas hoje contra um mês atrás, extremos, monitores, "Entenda o cenário", explicação das principais divulgações e personalização local. Fica para depois: spreads de crédito privado no Brasil no monitor (a curva de crédito da ANBIMA só tem histórico desde 11/2026; entra na etapa 09) e mudança de cenário a partir do arquivo de cenário mantido à mão (hoje só regras sobre os números).
- [x] **03. Renda fixa e curvas de juros.** Feito: aba "Curva e ferramentas de renda fixa" na página Juros com DI1 (ajuste e último negócio separados), NS e NSS, vértices constantes, termos, fatores de desconto, liquidez, movimentos por janela com classificação, inclinações, borboleta, percentis, volatilidade, PCA, Selic implícita por reunião com o calendário oficial e o Focus, curva real e inflação implícita, calculadora de títulos, carry e roll-down, choques e comparação prefixado, pós e IPCA+, mais 10 temas educativos. Base de DI futuro preservada. Fica para depois: histórico dos vértices reais curtos (a base importada antiga só tem NTN-B longas), comparação intradiária dentro da aba nova (hoje na aba DI1), calendário oficial do Tesouro na calculadora e separação entre expectativa, prêmio e liquidez na inflação implícita, que pede um modelo.
- [x] **04. Política monetária brasileira.** Feito: aba "Política monetária" na página Brasil com Selic meta e efetiva, CDI, juro real ex-ante contra o neutro, liquidez e crédito, monitor do Focus com estatísticas completas, revisões e desancoragem, Focus por reunião contra a curva, histórico e ciclos do Copom desde 2000, tom e comparação de comunicados e atas, decisão contra o precificado, regra de Taylor interativa, diagrama de transmissão, estudo dos ciclos passados e 10 temas educativos. Fica para depois: série própria do estoque de compromissadas do BC (hoje o componente dos agregados), atas anteriores às 24 mais recentes, hiato e juro neutro próprios do Relatório de Política Monetária em série histórica e reação intradiária às decisões.
- [x] **05. Fiscal brasileiro.** Feito: aba "Fiscal – dívida, leilões e expectativas" com DBGG, DLSP e DPF, custo, prazo, vencimentos em 12 meses, indexadores, detentores, cronograma, emissões, rolagem, reserva de liquidez, monitor de leilões contra o secundário, expectativas do Focus, Prisma, IFI, FMI e meta com a abrangência, revisões, gastos tributários, simulador nominal com cenários, sensibilidade e decomposição, e 10 temas educativos. Fica para depois: resultado estrutural (sem série em planilha testada), contingenciamentos por relatório bimestral, passivos contingentes além das garantias, estados e municípios pelo SICONFI e consultas do Siga Brasil.
- [x] **06. Inflação e atividade econômica.** Feito: aba "Economia real" na página Atividade com últimas divulgações e leitura, inflação em 12 meses e no ritmo de 3 meses anualizado, sete núcleos, categorias, contribuições por grupo, difusão, sazonalidade, PIB por componente, IBC-Br, PIM, PMC, PMS, energia, comércio exterior, confiança, concessões, PNAD e Caged, nowcasts do IPCA e do PIB com erro fora da amostra e histórico guardado, revisões guardadas e 11 temas educativos. Fica para depois: serviços subjacentes (o BC não publica a série no SGS), Caged direto do Ministério do Trabalho (hoje via SGS), confiança do consumidor, indústria, comércio e serviços da FGV (portal com cadastro), ajuste sazonal X-13 e DFM com vintages reais. Vendas de combustíveis da ANP e confiança da CNI, CNC e FGV construção entraram em 14/12/2026.

## Expansão internacional

- [x] **07. Global Macro.** Feito: aba "Global Macro" na página Exterior com histórico de decisões do Fed, Fed funds contra SOFR, curva nominal, TIPS e inflação implícita, CPI contra PCE, JOLTS e salários, consumo, produção e crédito, TGA, dívida, déficit, juros, taxa média, leilões e detentores estrangeiros de Treasuries, comparação de 13 indicadores entre 10 economias, moedas, câmbio real, juro real e crédito, e 12 temas educativos. Fica para depois: vintages do ALFRED, estatísticas oficiais chinesas (NBS e PBoC), Banco do Japão e Banco da Inglaterra direto, PMIs (pagos), tail dos leilões (o Tesouro não publica a taxa when-issued) e liquidez do Fed, que é a etapa 08.
- [x] **08. Liquidez, fluxos e commodities.** Feito: aba "Liquidez global" na página Exterior com a proxy de liquidez líquida do Fed (ativos − TGA − reverse repo), reservas, carteira e ritmo do balanço, ativos de seis bancos centrais em dólar, a câmbio fixo e em % do PIB, BCE e BoJ em moeda local, M2, dez indicadores de condições financeiras com percentis, índice de estresse do OFR por componente e região, fluxos para o Brasil, posicionamento da CFTC em 14 contratos, 13 commodities, estoques da EIA, curvas futuras, oferta e demanda do USDA, correlações com câmbio e IPCA de alimentos, diagrama de transmissão e 11 temas educativos. Fica para depois: MOVE (sem fonte gratuita autorizada), agregados monetários chineses, posições em derivativos da B3, CONAB e preços da ANP.
- [ ] **09. Crédito privado.** Debêntures, CRI e CRA, IDA, spreads, IG e HY internacionais, simulador de perda esperada com PDs marcadas como ilustrativas.

## Diferenciação analítica

- [ ] **10. Indicadores proprietários.** Condições financeiras Brasil, estresse fiscal, surpresas, regimes, com validação fora da amostra e versão do modelo.
- [ ] **11. Quant Lab.** Estatística e finanças no navegador ou pré-calculadas no Actions, estudos prontos com avisos de interpretação.
- [ ] **14. Macro Academy.** Trilhas em três níveis, aulas com estrutura fixa, laboratórios, estudos de caso sem viés retrospectivo, quizzes com progresso local.

## Inteligência institucional

- [ ] **12. Research e inteligência artificial.** Briefing diário por regras determinísticas, monitor de comunicação dos bancos centrais; IA e APIs pagas só como avaliação escrita, sem implementação.
- [ ] **13. Investimentos institucionais.** Benchmarks, juro real contra meta atuarial, cenários, monitor regulatório (CMN, PREVIC, CNPC), camada educacional. Nada interno de entidades no repositório público. Macroalocação (otimização, fronteira, restrições) e simuladores de ALM saíram do escopo em 14/12/2026, a pedido do dono.

## Controle de qualidade

- [ ] **16. Auditoria completa.** Achados classificados por severidade com evidência, correções incrementais, testes refeitos, declaração honesta do que não pôde ser testado.

## Decisões pendentes do dono do repositório

1. ~~Identidade e nome.~~ Decidido em 14/12/2026: fica **Dados de Mercado**, com o slogan "Mais do que acompanhar o mercado. Entender o mercado."
2. Redistribuição de dados da B3 e da ANBIMA (ver `FONTES.md`).
3. Manter ou trocar fontes não oficiais (Yahoo).
