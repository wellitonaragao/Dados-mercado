# Mapa do site: da tela até a fonte

Gerado por `python scripts/mapa_auditoria.py` a partir do código. Não edite à mão: um teste avisa quando fica velho. O passo a passo de uso está em [COMO_AUDITAR.md](COMO_AUDITAR.md).

## 1. Visões do menu

O nome da visão é o que aparece no endereço depois do `#`. O arquivo está em `scripts/tela/codigo/`.

| Visão | Página | Título | Função que desenha | Arquivo |
|---|---|---|---|---|
| `bancoscentrais` | brasil.html | Brasil – comunicação dos bancos centrais | `visaoBancosCentrais` | `400_bancos_centrais_e_conceitos.js` |
| `assistente` | academia.html | Macro Academy – assistente de pesquisa | `visaoAssistente` | `400_bancos_centrais_e_conceitos.js` |
| `conceitos` | academia.html | Macro Academy – entenda o momento | `visaoConceitos` | `400_bancos_centrais_e_conceitos.js` |
| `academia` | academia.html | Macro Academy – trilhas e aulas | `visaoAcademia` | `370_academia.js` |
| `laboratorios` | academia.html | Macro Academy – laboratórios | `visaoLaboratorios` | `380_academia_laboratorios.js` |
| `casos` | academia.html | Macro Academy – estudos de caso | `visaoCasos` | `390_academia_casos_e_progresso.js` |
| `progresso` | academia.html | Macro Academy – seu progresso | `visaoProgresso` | `390_academia_casos_e_progresso.js` |
| `dados` | dados.html | Dados – qualidade, catálogo e explorador | `visaoDados` | `270_dados.js` |
| `quantlab` | academia.html | Macro Academy – Quant Lab: estudos estatísticos e de risco | `visaoQuantLab` | `360_quant_lab.js` |
| `monitor` | index.html | Monitor de mercado e mapa de calor | `visaoGeral` | `180_resumo_monitor.js` |
| `cenario` | index.html | Cenário – Brasil, EUA, China e resto do mundo | `visaoCenario` | `190_resumo_cenario.js` |
| `posicionamento` | posicionamento.html | Posicionamento – cenário e ideias de investimento | `visaoPosicionamento` | `200_posicionamento.js` |
| `di1` | juros.html | Juros futuros – DI1 (B3) | `visaoDI1` | `030_juros_di1.js` |
| `ntnb` | juros.html | Juro real – NTN-B (ANBIMA) e DAP (B3) | `visaoNTNB` | `040_juros_ntnb.js` |
| `ettj` | juros.html | Curva de juros ANBIMA (ETTJ) | `visaoETTJ` | `050_juros_ettj.js` |
| `curva` | juros.html | Curva e ferramentas de renda fixa | `visaoCurvaRF` | `280_juros_curva.js` |
| `credito` | juros.html | Curvas de crédito – ANBIMA | `visaoCredito` | `060_juros_credito.js` |
| `creditoprivado` | juros.html | Crédito privado – spreads, emissões, estoque e vencimentos | `visaoCreditoPrivado` | `340_juros_credito_privado.js` |
| `brasil` | brasil.html | Brasil – juros e inflação | `visaoMacro` | `100_brasil_atividade_exterior.js` |
| `indicadores` | brasil.html | Indicadores próprios – condições financeiras, estresse fiscal, surpresas e regimes | `visaoIndicadores` | `350_brasil_indicadores.js` |
| `monetaria` | brasil.html | Política monetária – Copom, Focus e transmissão | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` |
| `atividade` | atividade.html | Brasil – atividade e setor externo | `visaoMacro` | `100_brasil_atividade_exterior.js` |
| `economia` | atividade.html | Economia real – inflação, atividade e trabalho | `visaoEconomia` | `310_atividade_economia_real.js` |
| `global` | exterior.html | Global Macro – EUA, fiscal americano e comparações | `visaoGlobal` | `320_exterior_global.js` |
| `liquidez` | exterior.html | Liquidez global – bancos centrais, condições financeiras, fluxos e commodities | `visaoLiquidez` | `330_exterior_liquidez.js` |
| `exterior` | exterior.html | Exterior – mercados e economia global | `visaoMacro` | `100_brasil_atividade_exterior.js` |
| `politica` | politica.html | Política – o que está em jogo e o efeito na economia | `visaoPoliticaAnalise` | `210_politica.js` |
| `graficos` | bolsa.html | Gráficos de mercado – bolsas, moedas e commodities | `visaoGraficos` | `220_bolsa_graficos.js` |
| `bolsa` | bolsa.html | Bolsa – fluxo, Ibovespa e fundos de ações | `visaoBolsa` | `240_bolsa.js` |
| `aovivo` | aovivo.html | Mercado agora – ao vivo | `visaoAoVivo` | `260_ao_vivo.js` |
| `indicesglobais` | indicesglobais.html | Índices globais – ações e renda fixa do mundo | `visaoIndicesGlobais` | `230_indices_globais.js` |
| `divida` | fiscal.html | Fiscal – dívida, leilões e expectativas | `visaoPoliticaFiscal` | `300_fiscal_divida.js` |
| `fiscal` | fiscal.html | Fiscal – o Brasil está no bom caminho? | `visaoFiscal` | `110_fiscal.js` |
| `indices` | juros.html | Índices ANBIMA – IMA e IDA | `visaoIndices` | `070_juros_indices_anbima.js` |

## 2. Seções da tela

Procure pelo título que aparece na tela. "…" marca um trecho que muda com os dados. O bloco de dados leva à tabela 3.

| Seção | Função que desenha | Arquivo | Blocos de dados |
|---|---|---|---|
| Curva de DI ao vivo e o ajuste anterior | `diAoVivo` | `030_juros_di1.js` | `credito`, `dap`, `di1`, `ettj`, `ettj12`, `fiscal`, `ida`, `ida_rating`, `ima`, `ima_carteira`, `ntnb` |
| Curva do dia em cinco momentos | `visaoDI1` | `030_juros_di1.js` | `di1` |
| Movimento dos vértices | `visaoDI1` | `030_juros_di1.js` | `di1` |
| Curva de fechamento: comparação entre pregões | `visaoDI1` | `030_juros_di1.js` | `di1` |
| Quanto cada vencimento andou (bps) | `visaoDI1` | `030_juros_di1.js` | `di1` |
| Curva DI1 ao longo do tempo | `visaoDI1` | `030_juros_di1.js` | `di1` |
| Variação diária por vértice (bps) | `visaoDI1` | `030_juros_di1.js` | `di1` |
| Histórico de um vértice | `visaoDI1` | `030_juros_di1.js` | `di1` |
| Resumo do pregão por contrato | `visaoDI1` | `030_juros_di1.js` | `di1` |
| Curva de NTN-B: taxa indicativa ANBIMA | `visaoNTNB` | `040_juros_ntnb.js` | `dap`, `ntnb` |
| Curva de NTN-B ao longo do tempo | `visaoNTNB` | `040_juros_ntnb.js` | `dap`, `ntnb` |
| Movimento do DAP (cupom de IPCA) | `visaoNTNB` | `040_juros_ntnb.js` | `dap`, `ntnb` |
| Variação diária da taxa indicativa (bps) | `visaoNTNB` | `040_juros_ntnb.js` | `dap`, `ntnb` |
| Histórico das NTN-B | `visaoNTNB` | `040_juros_ntnb.js` | `dap`, `ntnb` |
| NTN-B – taxas ANBIMA | `visaoNTNB` | `040_juros_ntnb.js` | `dap`, `ntnb` |
| DAP – resumo do pregão | `visaoNTNB` | `040_juros_ntnb.js` | `dap`, `ntnb` |
| Curvas de fechamento… | `visaoETTJ` | `050_juros_ettj.js` | `ettj`, `ettj12` |
| Curva ANBIMA ao longo do tempo | `visaoETTJ` | `050_juros_ettj.js` | `ettj`, `ettj12` |
| Curva das 12h | `visaoETTJ` | `050_juros_ettj.js` | `ettj`, `ettj12` |
| Comparação entre datas | `visaoETTJ` | `050_juros_ettj.js` | `ettj`, `ettj12` |
| Variação diária por vértice (bps) | `visaoETTJ` | `050_juros_ettj.js` | `ettj`, `ettj12` |
| Taxa de fechamento por vértice (% a.a.) | `visaoETTJ` | `050_juros_ettj.js` | `ettj`, `ettj12` |
| Spread de crédito por prazo | `visaoCredito` | `060_juros_credito.js` | `credito`, `ida_cdi` |
| Histórico do spread | `visaoCredito` | `060_juros_credito.js` | `credito`, `ida_cdi` |
| Prêmio que o crédito entregou: IDA-DI menos CDI em 12 meses | `visaoCredito` | `060_juros_credito.js` | `credito`, `ida_cdi` |
| Tabela | `visaoCredito` | `060_juros_credito.js` | `credito`, `ida_cdi` |
| Desempenho acumulado | `visaoIndices` | `070_juros_indices_anbima.js` | `ida`, `ima` |
| Yield, duration, PMR e convexidade | `visaoIndices` | `070_juros_indices_anbima.js` | `ida`, `ima` |
| Retorno diário (%) | `visaoIndices` | `070_juros_indices_anbima.js` | `ida`, `ima` |
| IMA – quadro resumo… | `visaoIndices` | `070_juros_indices_anbima.js` | `ida`, `ima` |
| IDA e IDA LIQ – quadro resumo… | `visaoIndices` | `070_juros_indices_anbima.js` | `ida`, `ima` |
| IDA por rating… | `visaoIndices` | `070_juros_indices_anbima.js` | `ida`, `ima` |
| Carteira teórica do IMA… | `visaoIndices` | `070_juros_indices_anbima.js` | `ida`, `ima` |
| Mapa da inflação no mundo | `mundoMapas` | `090_exterior_paises.js` | `juros_prob`, `macro` |
| Mapa da atividade no mundo | `mundoMapas` | `090_exterior_paises.js` | `juros_prob`, `macro` |
| Meta de inflação e juro real no mundo | `mundoMapas` | `090_exterior_paises.js` | `juros_prob`, `macro` |
| Bancos centrais contra a regra de Taylor | `mundoMapas` | `090_exterior_paises.js` | `juros_prob`, `macro` |
| Dívida pública no mundo | `mundoMapas` | `090_exterior_paises.js` | `juros_prob`, `macro` |
| Primário que estabiliza a dívida, por país | `mundoMapas` | `090_exterior_paises.js` | `juros_prob`, `macro` |
| Crescimento dos EUA por componente | `mundoEUA` | `090_exterior_paises.js` | `macro` |
| Curva dos Treasuries: hoje contra o fim do ano passado | `mundoEUA` | `090_exterior_paises.js` | `macro` |
| PIB por componente – Brasil | `pibBrasil` | `090_exterior_paises.js` | `macro` |
| Câmbio real efetivo | `cambioReal` | `090_exterior_paises.js` | `credito`, `dap`, `di1`, `ettj`, `ettj12`, `ida`, `ida_rating`, `ima`, `ima_carteira`, `macro`, `ntnb` |
| Agenda – próximas divulgações | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Selic: Copom, Focus e curva de juros | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Selic no fim do ano – curva DI × Focus ao longo do tempo | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Curva de juros: inclinação e taxas a termo | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Surpresas de inflação | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Expectativas de mercado – Focus | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Inflação | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Inflação mensal (%) | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Inflação implícita × Focus | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Juro real – ex-ante e ex-post | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Regra de Taylor | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Condições financeiras no Brasil | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Atividade, emprego e crédito | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Câmbio e reservas | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Cenário externo | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Bolsas e benchmarks globais – em moeda original e em reais | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Juros e inflação no mundo | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Projeções do FMI (World Economic Outlook) | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Risco e condições financeiras | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Commodities | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Fluxo cambial e setor externo | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Fluxo da indústria de fundos (CVM) | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Economia americana | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Fed: probabilidades de corte, manutenção ou alta | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Surpresas econômicas – dados acima ou abaixo do esperado | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Índice 80/20 – referência para investimentos no exterior | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Leilões de NTN-B do Tesouro | `visaoMacro` | `100_brasil_atividade_exterior.js` | `calendario`, `juros_prob`, `macro` |
| Termômetro fiscal | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Fundamentos × mercado (0 a 100) | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| A conta fecha? Dívida, primário e juros | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| O que está fazendo a dívida subir | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Qualidade do primário do governo central | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| O que o mercado projeta (Focus) | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Para onde vai e de onde vem o dinheiro: séries longas da FGV IBRE | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Brasil e outros emergentes (FMI) | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| O mercado acredita? Prêmio nos juros e no câmbio | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Quanto do juro da NTN-B é prêmio fiscal | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| O fiscal está mandando no preço? Teste de dominância | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Qualidade da dívida e leilões do Tesouro | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Notícias fiscais e a reação do mercado | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Como o mercado reage a eventos fiscais | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Agenda fiscal | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Simulador da dívida bruta | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Comparação com outros momentos | `visaoFiscal` | `110_fiscal.js` | `fiscal`, `pf` |
| Mapa de calor do mercado | `visaoGeral` | `180_resumo_monitor.js` | `visao` |
| Monitor de mercado | `visaoGeral` | `180_resumo_monitor.js` | `visao` |
| O que mudou? Sinais dos números | `visaoGeral` | `180_resumo_monitor.js` | `visao` |
| Curvas de juros: hoje e há um mês | `visaoGeral` | `180_resumo_monitor.js` | `visao` |
| Indicadores em extremos históricos | `visaoGeral` | `180_resumo_monitor.js` | `visao` |
| Monitores | `visaoGeral` | `180_resumo_monitor.js` | `visao` |
| Entenda o cenário | `visaoGeral` | `180_resumo_monitor.js` | `visao` |
| Pauta do Congresso – o que mexe com mercado | `visaoPolitica` | `210_politica.js` | `politica` |
| Votações nominais no Plenário | `visaoPolitica` | `210_politica.js` | `politica` |
| Andamento das propostas que importam | `visaoPolitica` | `210_politica.js` | `politica` |
| Atuação dos parlamentares em exercício | `visaoPolitica` | `210_politica.js` | `politica` |
| Notícias de política | `visaoPolitica` | `210_politica.js` | `politica` |
| Para acompanhar | `visaoPolitica` | `210_politica.js` | `politica` |
| Gráficos de mercado | `visaoGraficos` | `220_bolsa_graficos.js` | `bolsa` |
| Gráficos de mercado | `visaoGraficos` | `220_bolsa_graficos.js` | `bolsa` |
| Retorno mês a mês | `visaoGraficos` | `220_bolsa_graficos.js` | `bolsa` |
| Quem andou junto | `visaoGraficos` | `220_bolsa_graficos.js` | `bolsa` |
| Desempenho de todos os ativos | `visaoGraficos` | `220_bolsa_graficos.js` | `bolsa` |
| O que está indo melhor e pior | `visaoIndicesGlobais` | `230_indices_globais.js` | `ig` |
| O que está indo melhor e pior | `visaoIndicesGlobais` | `230_indices_globais.js` | `ig` |
| Retornos por prazo | `visaoIndicesGlobais` | `230_indices_globais.js` | `ig` |
| Ano a ano | `visaoIndicesGlobais` | `230_indices_globais.js` | `ig` |
| Comparar no tempo | `visaoIndicesGlobais` | `230_indices_globais.js` | `ig` |
| O que é cada índice | `visaoIndicesGlobais` | `230_indices_globais.js` | `ig` |
| Principais diferenças entre os índices | `visaoIndicesGlobais` | `230_indices_globais.js` | `ig` |
| Fluxo na bolsa por tipo de investidor | `visaoBolsa` | `240_bolsa.js` | `bolsa` |
| Quem compra e quem vende – saldo por mês | `visaoBolsa` | `240_bolsa.js` | `bolsa` |
| Ibovespa e fluxo estrangeiro | `visaoBolsa` | `240_bolsa.js` | `bolsa` |
| Ibovespa em reais e em dólar, contra emergentes e o mundo | `visaoBolsa` | `240_bolsa.js` | `bolsa` |
| Preço/lucro, dividendos e prêmio de risco do Ibovespa | `visaoBolsa` | `240_bolsa.js` | `bolsa` |
| Fundos de ações – captação líquida por mês | `visaoBolsa` | `240_bolsa.js` | `bolsa` |
| Próximos indicadores desta aba | `visaoBolsa` | `240_bolsa.js` | `bolsa` |
| Agregados monetários – M1, M2 e M4 | `visaoAgregados` | `240_bolsa.js` | `agregados` |
| Todos agora | `avAtivos` | `260_ao_vivo.js` | cotações buscadas pelo navegador |
| Bolsa brasileira | `avBrasil` | `260_ao_vivo.js` | `vivo` |
| Ações do Ibovespa | `avBrasil` | `260_ao_vivo.js` | `vivo` |
| Maiores altas e baixas do Ibovespa | `avDestaques` | `260_ao_vivo.js` | `vivo` |
| Destaques das bolsas dos EUA | `avDestaques` | `260_ao_vivo.js` | `vivo` |
| Curva dos contratos | `avJuros` | `260_ao_vivo.js` | cotações buscadas pelo navegador |
| Contratos | `avJuros` | `260_ao_vivo.js` | cotações buscadas pelo navegador |
| Dólar agora | `avDolar` | `260_ao_vivo.js` | cotações buscadas pelo navegador |
| Dólar futuro | `avDolar` | `260_ao_vivo.js` | cotações buscadas pelo navegador |
| Mapa de calor | `avCalor` | `260_ao_vivo.js` | cotações buscadas pelo navegador |
| Tabela cruzada | `visaoAoVivo` | `260_ao_vivo.js` | `catalogo`, `visao`, `vivo` |
| Dados | `visaoDados` | `270_dados.js` | `dados` |
| Qualidade dos dados | `visaoDados` | `270_dados.js` | `dados` |
| Catálogo das séries | `visaoDados` | `270_dados.js` | `dados` |
| Explorador de dados | `visaoDados` | `270_dados.js` | `dados` |
| Curva e ferramentas de renda fixa | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Curva prefixada (DI1): ajuste, último negócio e modelos – … | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Contratos de DI1: taxas, liquidez e sensibilidade – … | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Vértices, taxas a termo e fatores de desconto | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Movimentos da curva por janela (bps) | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Inclinações e borboleta da curva de DI | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Nível e volatilidade por vértice | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Componentes principais da curva: nível, inclinação e curvatura | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Selic implícita na curva de DI por reunião do Copom – … | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Revisões da Selic implícita: … | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Curva real (NTN-B): títulos e valor relativo – … | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Vértices reais, taxas a termo reais e histórico | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Inflação implícita: curva, Focus e prêmio | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Juro real no Brasil e nos EUA (10 anos) | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Calculadora de títulos públicos | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Carry e roll-down na curva de DI | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Choques na curva: paralelo, inclinação e borboleta | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Prefixado, pós-fixado ou IPCA+: comparação | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Entenda a renda fixa | `visaoCurvaRF` | `280_juros_curva.js` | `rf` |
| Famílias: dívida, parcela da renda e juros do crédito livre | `pmFamilias` | `290_brasil_politica_monetaria.js` | `pm` |
| Swap cambial e linhas de dólar do Banco Central | `pmSwap` | `290_brasil_politica_monetaria.js` | `pm` |
| Focus: preços por grupo, desocupação e contas externas | `pmFocusGrupos` | `290_brasil_politica_monetaria.js` | `pm` |
| Política monetária | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Política monetária hoje: Selic meta, efetiva e CDI | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Juro real ex-ante contra o juro neutro | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Liquidez: base monetária, compulsórios e compromissadas | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Crédito: estoque, concessões, taxas, spread e inadimplência | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Monitor de expectativas (Focus): estatísticas e revisões | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Histórico das expectativas: mediana, média e dispersão | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Desancoragem: expectativas contra a meta | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Focus por reunião do Copom contra a curva de juros | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Calendário e histórico de decisões do Copom | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Ciclos de alta e de corte da Selic | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Tom da comunicação do Copom | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Comunicados do Copom: o que mudou | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Atas do Copom: o que mudou | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Reação do mercado às decisões do Copom | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Regra de Taylor interativa | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Mecanismos de transmissão: diagrama interativo | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Ciclos passados: o que aconteceu depois | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Política monetária e os investimentos | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Entenda a política monetária | `visaoPoliticaMonetaria` | `290_brasil_politica_monetaria.js` | `macro`, `pm`, `rs` |
| Dívida, leilões e expectativas | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Três medidas da dívida: bruta, líquida e federal | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Custo da dívida: estoque, emissões novas e Selic | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Prazo médio e dívida que vence em 12 meses | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Composição por indexador e quem tem a dívida | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Cronograma de vencimentos | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Emissões, resgates, rolagem e reserva de liquidez | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Monitor de leilões do Tesouro | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Expectativas fiscais: Focus, Prisma Fiscal, IFI, FMI e meta do governo | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Gastos tributários (renúncias de receita) | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Entenda as estatísticas fiscais | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Catálogo das fontes fiscais | `visaoPoliticaFiscal` | `300_fiscal_divida.js` | `fiscal`, `pf` |
| Inflação, atividade e trabalho | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Últimas divulgações: o que saiu e como ler | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Inflação em 12 meses: IPCA, IPCA-15, INPC, IGP-M, IPP e núcleos | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Ritmo recente: média de 3 meses dessazonalizada e anualizada | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Sete dos nove núcleos do Banco Central | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Serviços, bens industriais, alimentação, monitorados e livres | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Contribuição de cada grupo para o IPCA do mês | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Difusão: quantos itens subiram | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Sazonalidade do IPCA: o que é normal para cada mês | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| PIB por componente: contra o trimestre anterior e contra o mesmo trimestre do ano anterior | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Indicadores mensais de atividade: IBC-Br, indústria, varejo e serviços | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Energia e comércio exterior | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Confiança de famílias e empresas | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Concessões de crédito com ajuste sazonal | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Vendas de combustíveis (ANP) | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Mercado de trabalho: desocupação, subutilização, participação e informalidade | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Renda e emprego formal | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Nowcasts: IPCA do mês e PIB do trimestre ainda não divulgados | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Entenda: inflação, atividade e trabalho | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Fontes, limitações e referências | `visaoEconomia` | `310_atividade_economia_real.js` | `er` |
| Projeções do Fed contra o mercado | `gmProjecoesFed` | `320_exterior_global.js` | `gm` |
| Inflação subjacente e salários nos EUA | `gmNucleos` | `320_exterior_global.js` | `gm` |
| Risco geopolítico (índice GPR) | `gmRiscoGeopolitico` | `320_exterior_global.js` | `gm` |
| Global Macro | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Fed: decisões do FOMC, Fed funds e SOFR | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Curva americana: Treasuries, TIPS e inflação implícita | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Inflação americana: CPI contra PCE | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Mercado de trabalho: JOLTS, pedidos de demissão e salários | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Atividade e crédito: consumo, produção e empréstimos | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Caixa do Tesouro no Fed (TGA) | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Dívida pública americana | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Déficit, receitas e despesas em 12 meses | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Juros da dívida e taxa média | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Leilões de Treasuries: demanda e emissões | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Quem tem Treasuries fora dos EUA | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Comparação entre economias | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Moedas, câmbio real, juro real e crédito | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Entenda: economia global e transmissão ao Brasil | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Fontes, limitações e referências da economia global | `visaoGlobal` | `320_exterior_global.js` | `gm` |
| Liquidez global | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Fed: balanço, TGA, reverse repo e liquidez líquida | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Bancos centrais pelo mundo: balanços somados, em moeda local e em % do PIB | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Condições financeiras globais | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Fluxos de capital para o Brasil | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Posicionamento em futuros nos EUA (CFTC) | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Commodities: preços e posição no histórico | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Estoques de petróleo e gás nos EUA contra os 5 anos anteriores | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Curvas futuras: contango ou backwardation | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Oferta e demanda mundial de grãos e café (USDA) | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Commodities, câmbio e inflação de alimentos: correlações | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Transmissão de choques externos aos ativos brasileiros | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Entenda: liquidez global, fluxos e commodities | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Fontes, limitações e referências da liquidez global | `visaoLiquidez` | `330_exterior_liquidez.js` | `lq` |
| Crédito privado | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Debêntures em DI+ e incentivadas: spread médio e diferencial | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Índices de debêntures para acompanhar (IDA ANBIMA) | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Spreads no mercado secundário de debêntures | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Histórico dos spreads e prêmio do crédito sobre o título público | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Emissões primárias: debêntures, CRI, CRA e notas comerciais | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Crédito privado e ações na carteira dos fundos | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Captação dos fundos de crédito privado e de infraestrutura | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| FIDC: tamanho, atraso e setor dos direitos creditórios | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Estoque, concentração e vencimentos das debêntures do IDA | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Monitor de refinanciamento e de papéis negociados com desconto | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Indicadores financeiros dos emissores do IDA | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Crédito corporativo nos EUA e em emergentes | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Ciclo do crédito no Brasil: inadimplência, juros, atividade e prêmio | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Simulador educacional de perda esperada | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Entenda: crédito privado | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Fontes, limitações e referências do crédito privado | `visaoCreditoPrivado` | `340_juros_credito_privado.js` | `cp` |
| Indicadores próprios | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Como ler os indicadores próprios | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Índice de condições financeiras do Brasil (ICF-BR) | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Índice de estresse fiscal | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Índices de surpresas econômicas | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Regimes macroeconômicos por país | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Índice de aversão ao risco | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Índice de pressão inflacionária | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Simulador de pesos (experimental) | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Versões, validação, fórmulas e referências | `visaoIndicadores` | `350_brasil_indicadores.js` | `ip` |
| Quant Lab – estudos estatísticos e de risco | `visaoQuantLab` | `360_quant_lab.js` | `ql` |
| Estudos prontos do Quant Lab | `visaoQuantLab` | `360_quant_lab.js` | `ql` |
| Cuidados com estatística em investimentos | `visaoQuantLab` | `360_quant_lab.js` | `ql` |
| Séries disponíveis no Quant Lab | `visaoQuantLab` | `360_quant_lab.js` | `ql` |
| Referências do Quant Lab | `visaoQuantLab` | `360_quant_lab.js` | `ql` |
| Fórmulas –  | `acDesenharAula` | `370_academia.js` | `ac` |
| Exemplo numérico –  | `acDesenharAula` | `370_academia.js` | `ac` |
| Laboratório:  | `acDesenharAula` | `370_academia.js` | `ac` |
| Na prática –  | `acDesenharAula` | `370_academia.js` | `ac` |
| Limitações –  | `acDesenharAula` | `370_academia.js` | `ac` |
| Como analisar de verdade –  | `acDesenharAula` | `370_academia.js` | `ac` |
| Exercícios –  | `acDesenharAula` | `370_academia.js` | `ac` |
| Macro Academy | `visaoAcademia` | `370_academia.js` | `ac`, `catalogo` |
| Macro Academy – aprenda economia e investimentos com os dados do site | `visaoAcademia` | `370_academia.js` | `ac`, `catalogo` |
| Laboratórios interativos da Academia | `visaoAcademia` | `370_academia.js` | `ac`, `catalogo` |
| Estudos de caso históricos | `visaoAcademia` | `370_academia.js` | `ac`, `catalogo` |
| Glossário da Academia | `visaoAcademia` | `370_academia.js` | `ac`, `catalogo` |
| Laboratórios da Academia | `visaoLaboratorios` | `380_academia_laboratorios.js` | `ac` |
| Laboratórios da Academia | `visaoLaboratorios` | `380_academia_laboratorios.js` | `ac` |
| Laboratório:  | `visaoLaboratorios` | `380_academia_laboratorios.js` | `ac` |
| Estudos de caso | `visaoCasos` | `390_academia_casos_e_progresso.js` | `ac` |
| Estudos de caso históricos | `visaoCasos` | `390_academia_casos_e_progresso.js` | `ac` |
| Linha do tempo –  | `visaoCasos` | `390_academia_casos_e_progresso.js` | `ac` |
| O que se esperava –  | `visaoCasos` | `390_academia_casos_e_progresso.js` | `ac` |
| O que se soube depois –  | `visaoCasos` | `390_academia_casos_e_progresso.js` | `ac` |
| Lições para análise e investimentos –  | `visaoCasos` | `390_academia_casos_e_progresso.js` | `ac` |
| Referências –  | `visaoCasos` | `390_academia_casos_e_progresso.js` | `ac` |
| Seu progresso na Academia | `visaoProgresso` | `390_academia_casos_e_progresso.js` | `ac` |
| Conceitos para revisar | `visaoProgresso` | `390_academia_casos_e_progresso.js` | `ac` |
| Guardar ou apagar o progresso | `visaoProgresso` | `390_academia_casos_e_progresso.js` | `ac` |
| Entenda o impacto | `visaoConceitos` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Entenda o impacto | `visaoConceitos` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Conceito da semana e indicador em destaque | `visaoConceitos` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Comunicação dos bancos centrais | `visaoBancosCentrais` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Comunicação dos bancos centrais | `visaoBancosCentrais` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Fed (FOMC): tom do comunicado e o que mudou | `visaoBancosCentrais` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Fed (FOMC): atas | `visaoBancosCentrais` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Índice de tom: método e limitações | `visaoBancosCentrais` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Assistente de pesquisa | `visaoAssistente` | `400_bancos_centrais_e_conceitos.js` | `rs` |
| Assistente de pesquisa | `visaoAssistente` | `400_bancos_centrais_e_conceitos.js` | `rs` |

## 3. Blocos de dados de cada página

O bloco é a chave dentro de `dados-da-pagina`, no HTML da página. A função do gerador está em `scripts/gerar_painel.py` e o cálculo, no script da última coluna.

| Página | Bloco | Função do gerador | Script do cálculo |
|---|---|---|---|
| academia | `ac` | `academia_segura` | `academia.py` |
| academia | `ql` | `quantlab_segura` | `quantlab.py` |
| academia | `rs` | `research_segura` | `research.py` |
| aovivo | `vivo` | `vivo_seguro` | `bolsa_painel.py` |
| atividade | `analises` | `analises_seguro` | `analises_macro.py` |
| atividade | `er` | `economia_segura` | `economia_painel.py` |
| atividade | `macro` | `macro_seguro, mundo_seguro` | `macro_painel.py`, `mundo_painel.py` |
| bolsa | `bolsa` | `bolsa_seguro` | `bolsa_painel.py`, `graficos_mercado.py` |
| brasil | `agregados` | `agregados_seguro` | `bolsa_painel.py` |
| brasil | `analises` | `analises_seguro` | `analises_macro.py` |
| brasil | `calendario` | `calendario_seguro` | `calendario_painel.py` |
| brasil | `ip` | `indicadores_proprios_segura` | `indicadores_proprios.py` |
| brasil | `macro` | `macro_seguro` | `macro_painel.py` |
| brasil | `pm` | `politica_monetaria_segura` | `politica_monetaria.py` |
| brasil | `rs` | `research_segura` | `research.py` |
| dados | `dados` | `dados_seguro` | `catalogo_series.py` |
| exterior | `analises` | `analises_seguro` | `analises_macro.py` |
| exterior | `calendario` | `calendario_seguro` | `calendario_painel.py` |
| exterior | `gm` | `global_segura` | `global_painel.py` |
| exterior | `juros_prob` | `juros_prob_seguro` | `juros_prob.py` |
| exterior | `lq` | `liquidez_segura` | `liquidez_painel.py` |
| exterior | `macro` | `macro_seguro, indice8020, mundo_seguro` | `macro_painel.py`, `mundo_painel.py` |
| fiscal | `analises` | `analises_seguro` | `analises_macro.py` |
| fiscal | `fiscal` | `fiscal_seguro` | `fiscal_painel.py` |
| fiscal | `pf` | `politica_fiscal_segura` | `politica_fiscal.py` |
| index | `calendario` | `agenda_proxima` | `gerar_painel.py` |
| index | `cenario` | `cenario` | `resumo_diario.py` |
| index | `juros_prob` | `juros_prob_seguro` | `juros_prob.py` |
| index | `noticias` | `noticias_seguras` | `gerar_painel.py` |
| index | `pol_recente` | `politica_recente` | `gerar_painel.py` |
| index | `selic_traj` | `selic_traj_segura` | `mundo_painel.py` |
| index | `visao` | `visao_segura` | `numeros_vertices.py`, `visao_geral.py` |
| indicesglobais | `ig` | `indices_globais_seguro` | `indices_globais.py` |
| juros | `analises` | `analises_seguro` | `analises_macro.py` |
| juros | `cp` | `credito_privado_segura` | `credito_privado_painel.py` |
| juros | `credito` | `tabela` | `gerar_painel.py` |
| juros | `dap` | `futuro` | `gerar_painel.py` |
| juros | `di1` | `futuro` | `gerar_painel.py` |
| juros | `ettj` | `tabela` | `gerar_painel.py` |
| juros | `ettj12` | `tabela` | `gerar_painel.py` |
| juros | `ida` | `ima_compacto` | `gerar_painel.py` |
| juros | `ida_cdi` | `ida_menos_cdi` | `gerar_painel.py` |
| juros | `ida_rating` | `tabela` | `gerar_painel.py` |
| juros | `ima` | `ima_compacto` | `gerar_painel.py` |
| juros | `ima_carteira` | `carteiras_ima` | `gerar_painel.py` |
| juros | `ntnb` | `ntnb` | `macro_painel.py` |
| juros | `rf` | `renda_fixa_segura` | `renda_fixa.py` |
| politica | `pol_recente` | `politica_recente` | `gerar_painel.py` |
| politica | `politica` | `politica_seguro, analise_politica_segura` | `analise_numeros.py`, `politica_painel.py` |
| posicionamento | `alocacao` | `alocacao_segura` | `alocacao_sugerida.py`, `analise_numeros.py` |
| posicionamento | `analise` | `analise_segura` | `analise_numeros.py` |
| posicionamento | `analises` | `analises_seguro` | `analises_macro.py` |
| posicionamento | `posicionamento` | `posicionamento` | `indice_8020.py` |
| posicionamento | `prob_hist` | `prob_hist` | `cenario_prob.py` |
| posicionamento | `retorno_esperado` | `retorno_seguro` | `retorno_esperado.py` |

### Arquivos que cada script cita

Inclui o que ele lê e o que ele grava.

| Script | Arquivos |
|---|---|
| `analise_numeros.py` | `dados/anbima/curvas_credito.csv`, `dados/anbima/ettj.csv`, `dados/anbima/ida_resumo.csv`, `dados/anbima/ima_resumo.csv`, `dados/b3/pl_ibovespa.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/oecd_atividade.csv`, `dados/macro/premio_prazo_acm.csv` |
| `analises_macro.py` | `dados/anbima/ida_resumo.csv`, `dados/anbima/ima_resumo.csv`, `dados/anbima/titulos_publicos.csv`, `dados/b3/ajustes.csv`, `dados/macro/atividade_ibge.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/bis_hiato_credito.csv`, `dados/macro/eua_indicadores.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_dispersao.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/pib_componentes_br.csv`, `dados/macro/rstar_hlw.csv`, `data/indice_8020_a.csv` |
| `anbima.py` | `dados/anbima/curvas_credito.csv`, `dados/anbima/ettj.csv`, `dados/anbima/ettj_12h.csv`, `dados/anbima/ettj_parametros.csv`, `dados/anbima/titulos_publicos.csv` |
| `auditoria.py` | `dados/anbima/curvas_credito.csv`, `dados/anbima/ettj.csv`, `dados/anbima/ettj_12h.csv`, `dados/anbima/ettj_parametros.csv`, `dados/anbima/ida_rating.csv`, `dados/anbima/ida_resumo.csv`, `dados/anbima/ima_resumo.csv`, `dados/anbima/titulos_publicos.csv`, `dados/b3/ajustes.csv`, `dados/b3/pl_ibovespa.csv`, `dados/dap/resumo_diario.csv`, `dados/di1/resumo_diario.csv`, `dados/fiscal/dpf.csv`, `dados/fiscal/rtn.csv`, `dados/liquidez/bancos_centrais.csv`, `dados/macro/atividade_ibge.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/calendario.csv`, `dados/macro/copom.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/focus_mensais.csv`, `dados/macro/focus_selic_reunioes.csv`, `dados/macro/focus_top5.csv`, `dados/macro/focus_top5_selic_reunioes.csv`, `dados/macro/inflacao_paises.csv`, `dados/macro/juros_bancos_centrais.csv`, `dados/macro/leiloes_tesouro.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/mercados_globais_dividendos.csv`, `dados/macro/oecd_atividade.csv`, `dados/macro/pib_componentes_br.csv`, `dados/macro/pib_ibge.csv`, `dados/macro/premio_prazo_acm.csv`, `dados/macro/reservas_fmi.csv`, `dados/macro/zona_euro_bce.csv` |
| `b3_ajustes.py` | `dados/b3/ajustes.csv`, `dados/b3/ajustes_dol.csv`, `dados/b3/opcoes_copom.csv`, `dados/macro/copom.csv` |
| `b3_futuros.py` | `dados/dap/resumo_diario.csv`, `dados/di1/resumo_diario.csv` |
| `b3_participacao.py` | `dados/b3/participacao_investidores.csv` |
| `bolsa_painel.py` | `dados/b3/ajustes.csv`, `dados/b3/ajustes_dol.csv`, `dados/b3/ibov_carteira.csv`, `dados/b3/ibov_empresas.csv`, `dados/b3/participacao_investidores.csv`, `dados/b3/pl_empresas.csv`, `dados/b3/pl_ibovespa.csv`, `dados/b3/pl_proventos_mes.csv`, `dados/macro/agregados_monetarios.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/cvm_fluxo_fundos.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/mercados_globais_dividendos.csv`, `data/ptax_venda.csv` |
| `bolsa_pl.py` | `dados/anbima/ettj.csv`, `dados/b3/eventos_acoes.csv`, `dados/b3/ibov_carteira.csv`, `dados/b3/ibov_empresas.csv`, `dados/b3/lucros_cvm.csv`, `dados/b3/pl_empresas.csv`, `dados/b3/pl_ibovespa.csv`, `dados/b3/pl_proventos_mes.csv`, `dados/b3/proventos.csv`, `dados/macro/mercados_globais.csv` |
| `calendario.py` | `dados/cenario/calendario_economico.csv`, `dados/macro/fed_funds_futuros.csv`, `dados/macro/oecd_cli.csv` |
| `calendario_painel.py` | `dados/cenario/calendario_economico.csv`, `dados/macro/oecd_cli.csv` |
| `cenario_prob.py` | `dados/cenario/probabilidades.csv` |
| `coleta_extra.py` | `dados/global/gpr_diario.csv`, `dados/global/gpr_mensal.csv`, `dados/macro/fed_sep.csv`, `dados/macro/focus_extra.csv` |
| `coletar.py` | `dados/economia/revisoes.csv`, `data/revisoes.csv` |
| `coletar_analises.py` | `dados/macro/bis_hiato_credito.csv`, `dados/macro/eua_indicadores.csv`, `dados/macro/focus_dispersao.csv`, `dados/macro/rstar_hlw.csv` |
| `comum.py` | `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/inflacao_ocde.csv`, `dados/macro/inflacao_paises.csv`, `dados/macro/zona_euro_bce.csv` |
| `credito_privado.py` | `dados/credito/emissores_cvm.csv`, `dados/credito/ofertas_cvm.csv`, `dados/credito/setores_cvm.csv` |
| `credito_privado_painel.py` | `dados/anbima/ida_resumo.csv`, `dados/anbima/ima_resumo.csv`, `dados/anbima/titulos_publicos.csv`, `dados/credito/emissores_cvm.csv`, `dados/credito/fidc_cvm.csv`, `dados/credito/fluxo_fundos_credito_cvm.csv`, `dados/credito/fundos_carteira_cvm.csv`, `dados/credito/ofertas_cvm.csv`, `dados/credito/setores_cvm.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `data/cdi_diario.csv` |
| `cvm_fluxos.py` | `dados/macro/cvm_fluxo_fundos.csv` |
| `economia_painel.py` | `dados/economia/anp_vendas.csv`, `dados/economia/comex.csv`, `dados/economia/confianca.csv`, `dados/economia/energia_carga.csv`, `dados/economia/ipca_grupos.csv`, `dados/economia/ipp.csv`, `dados/economia/nowcasts.csv`, `dados/economia/pib_trimestral.csv`, `dados/economia/pnad.csv`, `dados/economia/sgs_extra.csv`, `dados/economia/varejo_ampliado.csv`, `dados/macro/atividade_ibge.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/focus_mensais.csv` |
| `economia_real.py` | `dados/economia/anp_vendas.csv`, `dados/economia/comex.csv`, `dados/economia/confianca.csv`, `dados/economia/energia_carga.csv`, `dados/economia/ipca_grupos.csv`, `dados/economia/ipp.csv`, `dados/economia/nowcasts.csv`, `dados/economia/pib_trimestral.csv`, `dados/economia/pnad.csv`, `dados/economia/revisoes.csv`, `dados/economia/sgs_extra.csv`, `dados/economia/varejo_ampliado.csv`, `data/revisoes.csv` |
| `extra_painel.py` | `dados/global/gpr_diario.csv`, `dados/global/gpr_mensal.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/fed_funds_futuros.csv`, `dados/macro/fed_sep.csv`, `dados/macro/focus_extra.csv` |
| `fidc.py` | `dados/credito/fidc_cvm.csv` |
| `fiscal.py` | `dados/fiscal/dpf.csv`, `dados/fiscal/fgv_series.csv`, `dados/fiscal/fmi_pares.csv`, `dados/fiscal/ifi.csv`, `dados/fiscal/lft_tesouro_direto.csv`, `dados/fiscal/noticias.csv`, `dados/fiscal/rmd_divida.csv`, `dados/fiscal/rtn.csv`, `dados/politica/noticias.csv` |
| `fiscal_divida.py` | `dados/fiscal/emissoes_resgates.csv`, `dados/fiscal/fatores_variacao.csv`, `dados/fiscal/gastos_tributarios.csv`, `dados/fiscal/ifi.csv`, `dados/fiscal/ifi_projecoes.csv`, `dados/fiscal/prisma_fiscal.csv`, `dados/fiscal/rmd_cronograma.csv`, `dados/fiscal/rmd_divida.csv` |
| `fiscal_painel.py` | `dados/fiscal/dpf.csv`, `dados/fiscal/fgv_series.csv`, `dados/fiscal/fmi_pares.csv`, `dados/fiscal/ifi.csv`, `dados/fiscal/lft_tesouro_direto.csv`, `dados/fiscal/noticias.csv`, `dados/fiscal/rmd_divida.csv`, `dados/fiscal/rtn.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/leiloes_tesouro.csv`, `dados/politica/noticias.csv` |
| `fluxo_credito.py` | `dados/credito/fluxo_fundos_credito_cvm.csv` |
| `fomc_textos.py` | `dados/cenario/leituras.csv` |
| `fundos_carteira.py` | `dados/credito/fundos_carteira_cvm.csv` |
| `gerar_painel.py` | `dados/anbima/curvas_credito.csv`, `dados/anbima/ettj.csv`, `dados/anbima/ettj_12h.csv`, `dados/anbima/ida_rating.csv`, `dados/anbima/ida_resumo.csv`, `dados/anbima/ima_resumo.csv`, `dados/anbima/titulos_publicos.csv`, `dados/b3/ajustes.csv`, `dados/b3/ajustes_dol.csv`, `dados/cenario/leituras.csv`, `dados/cenario/probabilidades.csv`, `dados/dap/resumo_diario.csv`, `dados/di1/resumo_diario.csv`, `dados/fiscal/noticias.csv`, `dados/indicadores/publicados.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/copom.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_mensais.csv`, `dados/macro/focus_selic_reunioes.csv`, `dados/macro/mercados_globais.csv`, `dados/politica/noticias.csv`, `data/cdi_diario.csv`, `data/cupom_limpo_30d.csv`, `data/indice_8020_a.csv` |
| `global_dados.py` | `dados/liquidez/bancos_centrais.csv`, `dados/macro/fmi_weo.csv`, `dados/macro/juros_bancos_centrais.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/mercados_globais_dividendos.csv`, `dados/macro/zona_euro_bce.csv` |
| `global_macro.py` | `dados/fiscal/fmi_pares.csv`, `dados/global/bis_cambio.csv`, `dados/global/bis_cambio_real.csv`, `dados/global/bis_credito_privado.csv`, `dados/global/bm_reservas.csv`, `dados/global/fmi_global.csv`, `dados/global/paises_indicadores.csv`, `dados/global/tesouro_divida.csv`, `dados/global/tesouro_juros.csv`, `dados/global/tesouro_leiloes.csv`, `dados/global/tesouro_leiloes_anunciados.csv`, `dados/global/tesouro_mts.csv`, `dados/global/tesouro_taxa_media.csv`, `dados/global/tic_detentores.csv`, `dados/liquidez/bancos_centrais.csv`, `dados/macro/externo_fred.csv`, `dados/macro/inflacao_paises.csv`, `dados/macro/juros_bancos_centrais.csv` |
| `global_painel.py` | `dados/anbima/ettj.csv`, `dados/fiscal/fmi_pares.csv`, `dados/global/bis_cambio.csv`, `dados/global/bis_cambio_real.csv`, `dados/global/bis_credito_privado.csv`, `dados/global/bm_reservas.csv`, `dados/global/fmi_global.csv`, `dados/global/paises_indicadores.csv`, `dados/global/tesouro_divida.csv`, `dados/global/tesouro_juros.csv`, `dados/global/tesouro_leiloes.csv`, `dados/global/tesouro_leiloes_anunciados.csv`, `dados/global/tesouro_mts.csv`, `dados/global/tesouro_taxa_media.csv`, `dados/global/tic_detentores.csv`, `dados/liquidez/bancos_centrais.csv`, `dados/macro/atividade_ibge.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/inflacao_paises.csv`, `dados/macro/juros_bancos_centrais.csv`, `dados/macro/zona_euro_bce.csv`, `data/sofr.csv` |
| `graficos_mercado.py` | `dados/b3/indices.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/mercados_globais_dividendos.csv` |
| `importar_ida_historico.py` | `dados/anbima/ida_resumo.csv`, `dados/anbima/importados/ida_retornos_historico_importado.csv` |
| `importar_ntnb_historico.py` | `dados/anbima/importados/ntnb_historico_importado.csv`, `dados/anbima/titulos_publicos.csv` |
| `indicadores_proprios.py` | `dados/anbima/titulos_publicos.csv`, `dados/b3/ajustes.csv`, `dados/fiscal/rmd_divida.csv`, `dados/indicadores/publicados.csv`, `dados/macro/atividade_ibge.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/monetario_sgs.csv`, `dados/macro/oecd_cli.csv` |
| `indice_8020.py` | `dados/economia/revisoes.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/mercados_globais_dividendos.csv`, `data/indice_8020_a.csv`, `data/revisoes.csv` |
| `indices_anbima.py` | `dados/anbima/ida_rating.csv`, `dados/anbima/ida_resumo.csv`, `dados/anbima/ima_resumo.csv` |
| `indices_b3.py` | `dados/b3/indices.csv` |
| `indices_globais.py` | `dados/macro/mercados_globais.csv` |
| `juros_prob.py` | `dados/macro/externo_fred.csv`, `dados/macro/fed_funds_futuros.csv` |
| `leituras.py` | `dados/cenario/leituras.csv` |
| `leituras_textos.py` | `dados/cenario/leituras.csv` |
| `liquidez.py` | `dados/liquidez/bancos_centrais.csv`, `dados/liquidez/bp_brasil.csv`, `dados/liquidez/commodities_bm.csv`, `dados/liquidez/cot.csv`, `dados/liquidez/curvas_futuros.csv`, `dados/liquidez/eia_estoques.csv`, `dados/liquidez/eia_futuros.csv`, `dados/liquidez/ofr_estresse.csv`, `dados/liquidez/usda_oferta_demanda.csv` |
| `liquidez_painel.py` | `dados/b3/participacao_investidores.csv`, `dados/liquidez/bancos_centrais.csv`, `dados/liquidez/bp_brasil.csv`, `dados/liquidez/commodities_bm.csv`, `dados/liquidez/cot.csv`, `dados/liquidez/curvas_futuros.csv`, `dados/liquidez/eia_estoques.csv`, `dados/liquidez/eia_futuros.csv`, `dados/liquidez/ofr_estresse.csv`, `dados/liquidez/usda_oferta_demanda.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/eua_indicadores.csv`, `dados/macro/externo_fred.csv`, `dados/macro/premio_prazo_acm.csv` |
| `macro.py` | `dados/macro/atividade_ibge.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/calendario.csv`, `dados/macro/copom.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/focus_mensais.csv`, `dados/macro/focus_selic_reunioes.csv`, `dados/macro/focus_top5.csv`, `dados/macro/focus_top5_selic_reunioes.csv`, `dados/macro/leiloes_tesouro.csv`, `dados/macro/pib_ibge.csv`, `dados/macro/premio_prazo_acm.csv`, `dados/macro/projecoes_anbima.csv` |
| `macro_painel.py` | `dados/anbima/ettj.csv`, `dados/anbima/ettj_parametros.csv`, `dados/anbima/titulos_publicos.csv`, `dados/b3/ajustes.csv`, `dados/b3/opcoes_copom.csv`, `dados/macro/atividade_ibge.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/calendario.csv`, `dados/macro/copom.csv`, `dados/macro/cvm_fluxo_fundos.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/focus_mensais.csv`, `dados/macro/focus_selic_reunioes.csv`, `dados/macro/focus_top5.csv`, `dados/macro/focus_top5_selic_reunioes.csv`, `dados/macro/leiloes_tesouro.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/oecd_cli.csv`, `dados/macro/pib_ibge.csv`, `dados/macro/premio_prazo_acm.csv`, `dados/macro/projecoes_anbima.csv` |
| `monetario.py` | `dados/macro/bcb_sgs.csv`, `dados/macro/focus_estatisticas.csv`, `dados/macro/focus_selic_estatisticas.csv`, `dados/macro/monetario_sgs.csv` |
| `mundo.py` | `dados/macro/inflacao_ocde.csv`, `dados/macro/inflacao_paises.csv`, `dados/macro/oecd_atividade.csv`, `dados/macro/pib_componentes_br.csv`, `dados/macro/reservas_fmi.csv` |
| `mundo_painel.py` | `dados/b3/ajustes.csv`, `dados/fiscal/fmi_pares.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/oecd_atividade.csv`, `dados/macro/pib_componentes_br.csv`, `dados/macro/reservas_fmi.csv` |
| `numeros_vertices.py` | `dados/anbima/titulos_publicos.csv`, `dados/b3/ajustes.csv`, `dados/b3/ajustes_dol.csv`, `dados/macro/externo_fred.csv` |
| `politica.py` | `dados/fiscal/noticias.csv`, `dados/politica/atuacao_camara.csv`, `dados/politica/atuacao_senado.csv`, `dados/politica/noticias.csv`, `dados/politica/relatorias_camara.csv`, `dados/politica/votacoes.csv` |
| `politica_fiscal.py` | `dados/anbima/titulos_publicos.csv`, `dados/fiscal/emissoes_resgates.csv`, `dados/fiscal/fatores_variacao.csv`, `dados/fiscal/fmi_pares.csv`, `dados/fiscal/gastos_tributarios.csv`, `dados/fiscal/ifi_projecoes.csv`, `dados/fiscal/prisma_fiscal.csv`, `dados/fiscal/rmd_cronograma.csv`, `dados/fiscal/rmd_divida.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/leiloes_tesouro.csv` |
| `politica_monetaria.py` | `dados/macro/bcb_sgs.csv`, `dados/macro/copom.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_estatisticas.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/focus_selic_estatisticas.csv`, `dados/macro/monetario_sgs.csv` |
| `politica_painel.py` | `dados/fiscal/noticias.csv`, `dados/politica/atuacao_camara.csv`, `dados/politica/atuacao_senado.csv`, `dados/politica/noticias.csv`, `dados/politica/votacoes.csv` |
| `quantlab.py` | `dados/anbima/ida_resumo.csv`, `dados/anbima/ima_resumo.csv`, `dados/anbima/titulos_publicos.csv`, `dados/b3/ajustes.csv`, `dados/indicadores/publicados.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/copom.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/mercados_globais.csv`, `dados/macro/oecd_cli.csv`, `dados/macro/pib_ibge.csv`, `dados/macro/premio_prazo_acm.csv`, `dados/macro/rstar_hlw.csv`, `data/cdi_diario.csv`, `data/indice_8020_a.csv` |
| `renda_fixa.py` | `dados/anbima/curva_real_ajustes.csv`, `dados/anbima/ettj.csv`, `dados/anbima/titulos_publicos.csv`, `dados/b3/ajustes.csv`, `dados/dap/resumo_diario.csv`, `dados/di1/resumo_diario.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/copom.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/focus_selic_reunioes.csv` |
| `research.py` | `dados/cenario/calendario_economico.csv`, `dados/cenario/leituras.csv`, `dados/macro/copom.csv`, `dados/macro/focus_selic_reunioes.csv` |
| `resumo_diario.py` | `dados/macro/focus_anuais.csv` |
| `retorno_esperado.py` | `dados/anbima/curvas_credito.csv`, `dados/anbima/ettj_parametros.csv`, `dados/anbima/ida_resumo.csv`, `dados/anbima/ima_resumo.csv`, `dados/b3/pl_ibovespa.csv`, `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `data/cupom_limpo_30d.csv`, `data/sofr.csv` |
| `vintage.py` | `dados/macro/pib_ibge.csv` |
| `visao_geral.py` | `dados/macro/bcb_sgs.csv`, `dados/macro/externo_fred.csv`, `dados/macro/focus_anuais.csv`, `dados/macro/focus_inflacao_12m.csv`, `dados/macro/mercados_globais.csv` |

## 4. Arquivos de dados

Situação de cada um (em dia, atrasado) na página Dados do site.

| Arquivo | O que é | Quem grava | Fonte | Unidade |
|---|---|---|---|---|
| `dados/anbima/curva_real_ajustes.csv` | Curva de juro real ajustada às NTN-B (parâmetros guardados por data) | `scripts/renda_fixa.py` | Cálculo do site a partir de dados da ANBIMA | parâmetros do modelo de Svensson (betas em %, tau em anos) e erro em bps |
| `dados/anbima/curvas_credito.csv` | Curvas de crédito ANBIMA (spread por rating e prazo) | `scripts/anbima.py` | ANBIMA | % a.a. (spread sobre a curva de títulos públicos) |
| `dados/anbima/ettj.csv` | ETTJ ANBIMA: curvas real, nominal e implícita | `scripts/anbima.py` | ANBIMA | % a.a. base 252 |
| `dados/anbima/ettj_12h.csv` | ETTJ ANBIMA das 12h | `scripts/anbima.py` | ANBIMA | % a.a. base 252 |
| `dados/anbima/ettj_parametros.csv` | Parâmetros Svensson da ETTJ ANBIMA | `scripts/anbima.py` | ANBIMA | parâmetros do modelo de Svensson (betas em fração decimal, lambdas em anos) |
| `dados/anbima/ida_rating.csv` | IDA por rating: participação e valor de mercado | `scripts/indices_anbima.py` | ANBIMA | % e R$ milhões |
| `dados/anbima/ida_resumo.csv` | IDA (índices de debêntures ANBIMA) | `scripts/indices_anbima.py` | ANBIMA | número-índice e variação % |
| `dados/anbima/ima_resumo.csv` | IMA (índices de títulos públicos ANBIMA) | `scripts/indices_anbima.py` | ANBIMA | número-índice, variação %, yield % a.a., duration em dias úteis |
| `dados/anbima/importados/ida_retornos_historico_importado.csv` | Histórico importado do IDA | `scripts/importar_ida_historico.py` | ANBIMA, histórico importado de planilha | retorno % ao dia |
| `dados/anbima/importados/ntnb_historico_importado.csv` | Histórico importado das NTN-B | `scripts/importar_ntnb_historico.py` | ANBIMA, histórico importado de planilha | PU em R$, taxa % a.a., duration em anos |
| `dados/anbima/titulos_publicos.csv` | Títulos públicos: taxas indicativas ANBIMA | `scripts/anbima.py` | ANBIMA | % a.a. e PU em R$ |
| `dados/b3/ajustes.csv` | Ajustes diários dos futuros de juros (DI1, DAP e outros) | `scripts/b3_ajustes.py` | B3 | PU em pontos e taxa % a.a. |
| `dados/b3/ajustes_dol.csv` | Ajustes diários dos futuros de dólar (DOL), por contrato | `scripts/b3_ajustes.py` | B3 | R$ por US$ 1.000 |
| `dados/b3/eventos_acoes.csv` | Eventos societários (desdobramentos e grupamentos) | `scripts/bolsa_pl.py` | B3 | fator |
| `dados/b3/ibov_carteira.csv` | Carteira teórica do Ibovespa | `scripts/bolsa_pl.py` | B3 | participação % e quantidade teórica |
| `dados/b3/ibov_empresas.csv` | Cadastro das empresas do Ibovespa | `scripts/bolsa_pl.py` | B3 e CVM | texto |
| `dados/b3/indices.csv` | Índices de ações da B3 (fechamento diário) | `scripts/indices_b3.py` | B3 | pontos (retorno total) |
| `dados/b3/lucros_cvm.csv` | Lucro em 12 meses das empresas do Ibovespa | `scripts/bolsa_pl.py` | CVM (demonstrações) | R$ |
| `dados/b3/opcoes_copom.csv` | Opções de Copom: preços e volumes | `scripts/b3_ajustes.py` | B3 | preço em pontos, volume em R$ |
| `dados/b3/participacao_investidores.csv` | Fluxo por tipo de investidor na bolsa | `scripts/b3_participacao.py` | B3 | R$ milhões (saldo) |
| `dados/b3/pl_empresas.csv` | Preço/lucro por empresa do Ibovespa | `scripts/bolsa_pl.py` | Calculado sobre B3 e CVM | múltiplo (vezes) |
| `dados/b3/pl_ibovespa.csv` | Preço/lucro do Ibovespa | `scripts/bolsa_pl.py` | Calculado sobre B3 e CVM | múltiplo (vezes) |
| `dados/b3/pl_proventos_mes.csv` | Dividend yield mensal do Ibovespa | `scripts/bolsa_pl.py` | Calculado sobre B3 | % ao mês |
| `dados/b3/proventos.csv` | Proventos das empresas do Ibovespa | `scripts/bolsa_pl.py` | B3 | R$ por ação |
| `dados/cenario/calendario_economico.csv` | Calendário econômico com consenso | `scripts/calendario.py` | Nasdaq, pelo cliente do OpenBB (não oficial) | unidade de cada indicador |
| `dados/cenario/leituras.csv` | Leituras e trechos de análises publicadas | `scripts/leituras.py` | Diversas (textos de terceiros) | texto |
| `dados/cenario/probabilidades.csv` | Probabilidades dos cenários do comitê | `scripts/cenario_prob.py` | Dono do repositório (config/cenario.json) | % de probabilidade |
| `dados/credito/emissores_cvm.csv` | Contas selecionadas das demonstrações financeiras padronizadas (DFP consolidada) de companhias abertas não financeiras | `scripts/credito_privado.py` | CVM (DFP, dados abertos) | R$ (caixa, aplicações, empréstimos, patrimônio líquido, receita, EBIT e despesas financeiras) |
| `dados/credito/fidc_cvm.csv` | FIDC: patrimônio, direitos creditórios, vencidos e não pagos e setor do lastro, somados | `scripts/fidc.py` | CVM (dados abertos) | R$ e número de fundos |
| `dados/credito/fluxo_fundos_credito_cvm.csv` | Captação, resgate e patrimônio dos fundos de crédito privado e de infraestrutura incentivada | `scripts/fluxo_credito.py` | CVM (dados abertos) | R$ milhões |
| `dados/credito/fundos_carteira_cvm.csv` | Carteira agregada dos fundos de investimento por tipo de aplicação e de ativo, e patrimônio líquido somado | `scripts/fundos_carteira.py` | CVM (Composição e Diversificação das Aplicações, CDA, dados abertos) | R$ (valor de mercado somado) |
| `dados/credito/ofertas_cvm.csv` | Ofertas públicas de debêntures, CRI, CRA e notas comerciais e promissórias (primárias e mistas) | `scripts/credito_privado.py` | CVM (dados abertos, ofertas públicas de distribuição: Instruções 400 e 476 e Resolução 160) | R$ (valor total da oferta) |
| `dados/credito/setores_cvm.csv` | Setor de atividade das companhias abertas, por CNPJ | `scripts/credito_privado.py` | CVM (cadastro de companhias abertas) | texto (setor declarado) |
| `dados/dap/resumo_diario.csv` | DAP: resumo diário do pregão | `scripts/b3_futuros.py` | B3 | taxa % a.a. e contratos |
| `dados/di1/resumo_diario.csv` | DI1: resumo diário do pregão | `scripts/b3_futuros.py` | B3 | taxa % a.a. e contratos |
| `dados/economia/anp_vendas.csv` | Vendas de combustíveis pelas distribuidoras, total do Brasil por produto | `scripts/economia_real.py` | ANP, dados abertos de vendas de derivados de petróleo e biocombustíveis (soma dos 27 estados feita pelo site) | m³ |
| `dados/economia/comex.csv` | Exportações e importações de bens (valor FOB) | `scripts/economia_real.py` | MDIC (Comex Stat) | US$ |
| `dados/economia/confianca.csv` | Confiança de empresas e famílias: ICEI (CNI), ICF e ICEC (CNC) e construção (FGV IBRE) | `scripts/economia_real.py` | Ipeadata (séries CNI12_ICEIGER12, CNI12_ICEICA12, CNI12_ICEIEXP12, CNC12_ICFAJ12, CNC12_ICECAJ12 e FGV12_ICSTCA12); dados das próprias instituições, republicados com crédito por decisão do dono do site em 14/12/2026 | índice (escala de cada instituição) |
| `dados/economia/energia_carga.csv` | Carga de energia do SIN, média mensal | `scripts/economia_real.py` | ONS (dados abertos) | MW médio |
| `dados/economia/ipca_grupos.csv` | IPCA por grupo: variação no mês e peso | `scripts/economia_real.py` | IBGE (SIDRA, tabelas 1419 e 7060) | % no mês e peso em % |
| `dados/economia/ipp.csv` | IPP (preços ao produtor, indústrias extrativas e de transformação) | `scripts/economia_real.py` | IBGE (SIDRA, tabela 6904) | % no mês e em 12 meses |
| `dados/economia/nowcasts.csv` | Nowcasts do IPCA do mês e do PIB do trimestre, guardados a cada mudança | `scripts/economia_painel.py` | Cálculo próprio com dados do IBGE e do Banco Central | % no mês (IPCA) e % no trimestre (PIB) |
| `dados/economia/pib_trimestral.csv` | PIB trimestral por componente da demanda e da oferta | `scripts/economia_real.py` | IBGE (SIDRA, tabela 5932) | % contra o trimestre anterior (com ajuste) e contra o mesmo trimestre do ano anterior |
| `dados/economia/pnad.csv` | PNAD Contínua: subutilização, massa de rendimento real, participação e informalidade | `scripts/economia_real.py` | IBGE (SIDRA, tabelas 6438, 6392, 6461 e 8529) | % e R$ milhões, conforme o indicador |
| `dados/economia/revisoes.csv` | Valores da economia real revisados pelas fontes (valor anterior e novo) | `scripts/economia_real.py` | Cálculo próprio a partir das coletas | conforme o arquivo de origem |
| `dados/economia/sgs_extra.csv` | Confiança do consumidor (Fecomercio SP) e concessões de crédito dessazonalizadas | `scripts/economia_real.py` | Banco Central (SGS 4393: confiança do consumidor da Fecomercio SP; SGS 24439, 24440 e 24441: concessões) | índice e R$ milhões |
| `dados/economia/varejo_ampliado.csv` | PMC: volume do varejo ampliado, com ajuste sazonal | `scripts/economia_real.py` | IBGE (SIDRA, tabela 8881) | índice (2022 = 100) |
| `dados/fiscal/dpf.csv` | Dívida Pública Federal: estoque e composição | `scripts/fiscal.py` | Tesouro Nacional | R$ bilhões, anos e % do estoque |
| `dados/fiscal/emissoes_resgates.csv` | Emissões e resgates da Dívida Pública Federal | `scripts/fiscal_divida.py` | Tesouro Nacional (Tesouro Transparente) | R$ milhões |
| `dados/fiscal/fatores_variacao.csv` | Fatores de variação da Dívida Pública Federal (estoque, emissão líquida, juros apropriados) | `scripts/fiscal_divida.py` | Tesouro Nacional (Tesouro Transparente) | R$ milhões |
| `dados/fiscal/fgv_series.csv` | Séries fiscais longas do Observatório de Política Fiscal | `scripts/fiscal.py` | FGV IBRE | % do PIB |
| `dados/fiscal/fmi_pares.csv` | Indicadores fiscais de países pares | `scripts/fiscal.py` | FMI (WEO e Fiscal Monitor) | % do PIB |
| `dados/fiscal/gastos_tributarios.csv` | Gastos tributários: bases efetivas e previsão da PLOA | `scripts/fiscal_divida.py` | Receita Federal | R$ bilhões, % do PIB e % da arrecadação |
| `dados/fiscal/ifi.csv` | Relatórios de Acompanhamento Fiscal da IFI | `scripts/fiscal.py` | Instituição Fiscal Independente (Senado) | % do PIB e texto |
| `dados/fiscal/ifi_projecoes.csv` | Projeções da IFI (cenário base), guardadas por data de atualização | `scripts/fiscal_divida.py` | Instituição Fiscal Independente (Senado) | % do PIB e % a.a., conforme a variável |
| `dados/fiscal/lft_tesouro_direto.csv` | Taxas da LFT no Tesouro Direto | `scripts/fiscal.py` | Tesouro Nacional | % a.a. (prêmio sobre a Selic) |
| `dados/fiscal/noticias.csv` | Notícias fiscais | `scripts/fiscal.py` | Agência Brasil e outras (RSS) | texto |
| `dados/fiscal/prisma_fiscal.csv` | Prisma Fiscal: estatísticas das previsões anuais por mês de envio | `scripts/fiscal_divida.py` | Ministério da Fazenda | R$ milhões, % do PIB e % a.a., conforme a variável |
| `dados/fiscal/rmd_cronograma.csv` | Cronograma de vencimentos da DPMFi por título (anexo 3.4 do RMD), guardado por data-base | `scripts/fiscal_divida.py` | Tesouro Nacional | R$ milhões |
| `dados/fiscal/rmd_divida.csv` | Relatório Mensal da Dívida: composição por indexador, detentores, vencimento em 12 meses, prazo médio, custo médio do estoque e das emissões e reserva de liquidez (anexos 2.4, 2.7, 3.3, 3.7, 4.2, 4.3 e 6.1) | `scripts/fiscal_divida.py` | Tesouro Nacional | R$ bilhões e % (2.4, 2.7, 3.3); anos (3.7); % a.a. (4.2, 4.3); R$ bilhões e meses (6.1) |
| `dados/fiscal/rtn.csv` | Resultado do Tesouro Nacional (RTN) | `scripts/fiscal.py` | Tesouro Nacional | R$ milhões correntes |
| `dados/global/bis_cambio.csv` | Câmbio contra o dólar, médias mensais, 10 economias | `scripts/global_macro.py` | BIS (Data Portal, WS_XRU) | unidades da moeda local por dólar |
| `dados/global/bis_cambio_real.csv` | Câmbio real efetivo amplo, 10 economias | `scripts/global_macro.py` | BIS (Data Portal, WS_EER) | índice, 2020 = 100 |
| `dados/global/bis_credito_privado.csv` | Crédito total ao setor privado não financeiro, % do PIB | `scripts/global_macro.py` | BIS (Data Portal, WS_TC) | % do PIB |
| `dados/global/bm_reservas.csv` | Reservas internacionais totais, inclusive ouro | `scripts/global_macro.py` | Banco Mundial (WDI, FI.RES.TOTL.CD) | US$ bilhões |
| `dados/global/fmi_global.csv` | Conta corrente, desemprego e fiscal da Zona do Euro, FMI | `scripts/global_macro.py` | FMI (World Economic Outlook, DataMapper) | % do PIB e % |
| `dados/global/gpr_diario.csv` | Índice de risco geopolítico (GPR), diário | `scripts/coleta_extra.py` | Caldara e Iacoviello (matteoiacoviello.com/gpr.htm), CC BY | índice (1985-2019 = 100) |
| `dados/global/gpr_mensal.csv` | Índice de risco geopolítico (GPR), mensal, mundo e países | `scripts/coleta_extra.py` | Caldara e Iacoviello (matteoiacoviello.com/gpr.htm), CC BY | índice (1985-2019 = 100); países: % das notícias |
| `dados/global/paises_indicadores.csv` | Juros de 3 meses e 10 anos, produção industrial, desemprego e PIB por país | `scripts/global_macro.py` | OCDE (KEI e QNA) e Eurostat (une_rt_m e namq_10_gdp) | % ao ano, % e % de variação |
| `dados/global/tesouro_divida.csv` | Dívida pública americana: total e em poder do público | `scripts/global_macro.py` | U.S. Treasury (Debt to the Penny, Fiscal Data) | US$ |
| `dados/global/tesouro_juros.csv` | Despesa de juros da dívida americana por categoria | `scripts/global_macro.py` | U.S. Treasury (Interest Expense, Fiscal Data) | US$ |
| `dados/global/tesouro_leiloes.csv` | Resultados dos leilões de títulos do Tesouro americano | `scripts/global_macro.py` | U.S. Treasury (Treasury Securities Auctions Data, Fiscal Data) | US$ bilhões, %, razão |
| `dados/global/tesouro_leiloes_anunciados.csv` | Leilões de títulos do Tesouro americano já anunciados, sem resultado | `scripts/global_macro.py` | U.S. Treasury (Treasury Securities Auctions Data, Fiscal Data) | US$ bilhões |
| `dados/global/tesouro_mts.csv` | Receitas, despesas e déficit do governo federal americano | `scripts/global_macro.py` | U.S. Treasury (Monthly Treasury Statement, Fiscal Data) | US$ bilhões no mês |
| `dados/global/tesouro_taxa_media.csv` | Taxa média da dívida americana por tipo de título | `scripts/global_macro.py` | U.S. Treasury (Average Interest Rates, Fiscal Data) | % ao ano |
| `dados/global/tic_detentores.csv` | Maiores detentores estrangeiros de Treasuries | `scripts/global_macro.py` | U.S. Treasury (TIC, Major Foreign Holders) | US$ bilhões |
| `dados/indicadores/publicados.csv` | Registro dos valores publicados dos indicadores próprios (versão e data de cálculo) | `scripts/indicadores_proprios.py` | Cálculo do site | desvios-padrão |
| `dados/liquidez/bancos_centrais.csv` | Ativos totais de bancos centrais (moeda local, dólar e % do PIB) | `scripts/liquidez.py` | BIS (Central bank total assets, WS_CBTA) | bilhões de US$, bilhões em moeda local e % do PIB |
| `dados/liquidez/bp_brasil.csv` | Investimento direto e em carteira no Brasil (balanço de pagamentos) | `scripts/liquidez.py` | Banco Central do Brasil (SGS 22885, 22924 e 22927) | US$ milhões |
| `dados/liquidez/commodities_bm.csv` | Preços médios mensais de 13 commodities | `scripts/liquidez.py` | Banco Mundial (Commodity Markets, Pink Sheet) | US$ por unidade física |
| `dados/liquidez/cot.csv` | Commitments of Traders: posições por categoria em 14 contratos futuros | `scripts/liquidez.py` | CFTC (relatórios Disaggregated e Traders in Financial Futures) | contratos |
| `dados/liquidez/curvas_futuros.csv` | Curvas futuras de WTI, Brent e gás natural (12 vencimentos) | `scripts/liquidez.py` | Yahoo Finance (contratos NYMEX; fonte não oficial) | US$ por barril e por MMBtu |
| `dados/liquidez/eia_estoques.csv` | Estoques semanais de petróleo comercial e gás natural nos EUA | `scripts/liquidez.py` | EIA (Weekly Petroleum Status Report e Weekly Natural Gas Storage Report) | mil barris e bilhões de pés cúbicos |
| `dados/liquidez/eia_futuros.csv` | Preços dos contratos futuros de 1 a 4 meses de WTI e gás natural (encerrada em 2024) | `scripts/liquidez.py` | EIA (NYMEX futures prices) | US$ por barril e por MMBtu |
| `dados/liquidez/ofr_estresse.csv` | Índice de estresse financeiro do OFR, por componente e região | `scripts/liquidez.py` | Office of Financial Research (Tesouro americano) | desvios em relação à média (zero = média) |
| `dados/liquidez/usda_oferta_demanda.csv` | Oferta e demanda mundial e do Brasil: soja, milho, trigo e café | `scripts/liquidez.py` | USDA (Production, Supply and Distribution) | mil toneladas e mil sacas de 60 kg |
| `dados/macro/agregados_monetarios.csv` | Agregados monetários M1, M2 e M4 (prévia salva uma vez; a série atualizada vem da coleta diária do SGS 27791, 27810 e 27815, em dados/macro/bcb_sgs.csv) | `None` | Banco Central (SGS) | R$ bilhões |
| `dados/macro/atividade_ibge.csv` | PIM, PMC e PMS com ajuste sazonal | `scripts/macro.py` | IBGE (SIDRA) | número-índice com ajuste sazonal (base de cada pesquisa) |
| `dados/macro/bcb_sgs.csv` | Séries do SGS do Banco Central (Selic, CDI, IPCA, PTAX, crédito, fiscal e outras) | `scripts/macro.py` | Banco Central (SGS) | varia por série (ver colunas codigo e serie) |
| `dados/macro/bis_hiato_credito.csv` | Hiato de crédito do Brasil | `scripts/coletar_analises.py` | BIS | p.p. do PIB |
| `dados/macro/calendario.csv` | Datas de divulgação de indicadores | `scripts/macro.py` | IBGE e Banco Central | data |
| `dados/macro/copom.csv` | Decisões do Copom | `scripts/macro.py` | Banco Central | % a.a. |
| `dados/macro/cvm_fluxo_fundos.csv` | Captação líquida dos fundos por classe | `scripts/cvm_fluxos.py` | CVM (informe diário) | R$ milhões |
| `dados/macro/embi_ipeadata.csv` | EMBI+ Brasil (série encerrada em 07/2024) | `scripts/macro.py` | JP Morgan, via Ipeadata | pontos-base |
| `dados/macro/eua_indicadores.csv` | Indicadores dos EUA para as análises macro | `scripts/coletar_analises.py` | FRED (Fed de St. Louis) | varia por série (ver coluna codigo) |
| `dados/macro/externo_fred.csv` | Séries internacionais do FRED (Treasuries, Fed Funds, VIX, dólar, spreads, commodities) | `scripts/macro.py` | FRED (Fed de St. Louis) e fontes originais citadas lá | varia por série (ver colunas codigo e serie) |
| `dados/macro/fed_funds_futuros.csv` | Futuros de Fed Funds (preço por mês) | `scripts/calendario.py` | CBOT, via Yahoo (não oficial) | preço (100 menos a taxa) |
| `dados/macro/fed_sep.csv` | Projeções do Fed (Summary of Economic Projections), com as versões publicadas | `scripts/coleta_extra.py` | FRED (Fed de St. Louis), com dados do Federal Reserve | % ao ano ou %, conforme a variável |
| `dados/macro/fmi_weo.csv` | Projeções do World Economic Outlook | `scripts/global_dados.py` | FMI | % e % do PIB |
| `dados/macro/focus_anuais.csv` | Focus: expectativas anuais | `scripts/macro.py` | Banco Central (Expectativas) | unidade de cada indicador (% ou R$/US$) |
| `dados/macro/focus_dispersao.csv` | Focus: dispersão das expectativas | `scripts/coletar_analises.py` | Banco Central (Expectativas) | % e desvio-padrão em p.p. |
| `dados/macro/focus_estatisticas.csv` | Focus: estatísticas das expectativas anuais (mediana, média, desvio, mínimo, máximo e respondentes) de IPCA, Selic, PIB e câmbio | `scripts/monetario.py` | Banco Central (Expectativas) | unidade de cada indicador (% ou R$/US$); respondentes em número de instituições |
| `dados/macro/focus_extra.csv` | Focus: IPCA por grupo, desocupação e contas externas (anual) | `scripts/coleta_extra.py` | Banco Central (Expectativas) | % ou US$ bilhões, conforme o indicador |
| `dados/macro/focus_inflacao_12m.csv` | Focus: inflação esperada para 12 meses | `scripts/macro.py` | Banco Central (Expectativas) | % |
| `dados/macro/focus_mensais.csv` | Focus: expectativas mensais | `scripts/macro.py` | Banco Central (Expectativas) | % ao mês |
| `dados/macro/focus_selic_estatisticas.csv` | Focus: estatísticas da Selic esperada por reunião do Copom | `scripts/monetario.py` | Banco Central (Expectativas) | % a.a.; respondentes em número de instituições |
| `dados/macro/focus_selic_reunioes.csv` | Focus: Selic esperada por reunião do Copom | `scripts/macro.py` | Banco Central (Expectativas) | % a.a. |
| `dados/macro/focus_top5.csv` | Focus Top 5: expectativas anuais | `scripts/macro.py` | Banco Central (Expectativas) | unidade de cada indicador |
| `dados/macro/focus_top5_selic_reunioes.csv` | Focus Top 5: Selic por reunião | `scripts/macro.py` | Banco Central (Expectativas) | % a.a. |
| `dados/macro/inflacao_ocde.csv` | Inflação em 12 meses por país (meses que o BIS ainda não traz) | `scripts/mundo.py` | OCDE (índices de preços ao consumidor) | % em 12 meses |
| `dados/macro/inflacao_paises.csv` | Inflação em 12 meses por país | `scripts/mundo.py` | BIS (WS_LONG_CPI) | % em 12 meses |
| `dados/macro/juros_bancos_centrais.csv` | Juros básicos dos bancos centrais | `scripts/global_dados.py` | BIS | % a.a. |
| `dados/macro/leiloes_tesouro.csv` | Leilões de títulos públicos | `scripts/macro.py` | Tesouro Nacional | taxa % a.a., quantidade e R$ |
| `dados/macro/mercados_globais.csv` | Preços de bolsas, ETFs, moedas e commodities | `scripts/global_dados.py` | Yahoo Finance (não oficial) | preço na moeda de cada ativo (ver ticker) |
| `dados/macro/mercados_globais_dividendos.csv` | Dividendos dos ETFs globais | `scripts/global_dados.py` | Yahoo Finance (não oficial) | US$ por cota |
| `dados/macro/monetario_sgs.csv` | Política monetária: Selic efetiva, base monetária, compulsórios, compromissadas nos agregados, concessões, taxa média e spread do crédito (SGS 1178, 1788, 17633, 1839, 20631, 20714, 20783) | `scripts/monetario.py` | Banco Central (SGS) | % a.a. (taxas); R$ mil (base, compulsórios, compromissadas); R$ milhões (concessões) |
| `dados/macro/oecd_atividade.csv` | Indicadores de atividade e confiança por país | `scripts/mundo.py` | OCDE | varia por indicador (ver coluna indicador) |
| `dados/macro/oecd_cli.csv` | Indicador antecedente composto (CLI) por país | `scripts/calendario.py` | OCDE | número-índice (amplitude ajustada, 100 = tendência) |
| `dados/macro/pib_componentes_br.csv` | PIB do Brasil por componente | `scripts/mundo.py` | IBGE (SIDRA) | R$ milhões a preços de 1995 |
| `dados/macro/pib_ibge.csv` | PIB do Brasil: crescimento em 4 trimestres | `scripts/macro.py` | IBGE (SIDRA) | % em 4 trimestres |
| `dados/macro/premio_prazo_acm.csv` | Prêmio de prazo ACM do Treasury de 10 anos | `scripts/macro.py` | Fed de Nova York | % a.a. |
| `dados/macro/projecoes_anbima.csv` | Projeções de inflação do Comitê Macroeconômico ANBIMA | `scripts/macro.py` | ANBIMA | % ao mês |
| `dados/macro/reservas_fmi.csv` | Reservas internacionais do Brasil por moeda e ouro | `scripts/mundo.py` | FMI (IRFCL) | US$ (ouro também em onças) |
| `dados/macro/rstar_hlw.csv` | Juro neutro (r*) e hiato pelo modelo Holston-Laubach-Williams | `scripts/coletar_analises.py` | Fed de Nova York | % a.a. e % do PIB potencial |
| `dados/macro/zona_euro_bce.csv` | Séries da zona do euro (depósito, curva AAA, HICP) | `scripts/global_dados.py` | BCE e Eurostat | varia por série (ver coluna serie) |
| `dados/politica/atuacao_camara.csv` | Atuação dos deputados em votações | `scripts/politica.py` | Câmara dos Deputados | contagem |
| `dados/politica/atuacao_senado.csv` | Atuação dos senadores em votações | `scripts/politica.py` | Senado Federal | contagem |
| `dados/politica/noticias.csv` | Notícias do Congresso | `scripts/politica.py` | Agência Brasil, Agência Câmara e Agência Senado (RSS) | texto |
| `dados/politica/relatorias_camara.csv` | Relatorias por deputado | `scripts/politica.py` | Câmara dos Deputados | contagem |
| `dados/politica/votacoes.csv` | Votações no plenário | `scripts/politica.py` | Câmara dos Deputados e Senado Federal | texto e votos |
| `data/cdi_diario.csv` | CDI diário | `scripts/coletar.py` | Banco Central (SGS 12) | % ao dia |
| `data/cupom_limpo_30d.csv` | Cupom cambial limpo de 30 dias | `scripts/coletar.py` | B3 (TaxaSwap) | % a.a. linear 360 |
| `data/etf_acwi_ajustado.csv` | ETF ACWI: preço ajustado | `scripts/coletar.py` | Yahoo Finance (não oficial) | US$ |
| `data/etf_acwi_dividendos.csv` | ETF ACWI: dividendos | `scripts/coletar.py` | Yahoo Finance (não oficial) | US$ por cota |
| `data/etf_acwi_fechamento.csv` | ETF ACWI: fechamento | `scripts/coletar.py` | Yahoo Finance (não oficial) | US$ |
| `data/etf_agg_ajustado.csv` | ETF AGG: preço ajustado | `scripts/coletar.py` | Yahoo Finance (não oficial) | US$ |
| `data/etf_agg_dividendos.csv` | ETF AGG: dividendos | `scripts/coletar.py` | Yahoo Finance (não oficial) | US$ por cota |
| `data/etf_agg_fechamento.csv` | ETF AGG: fechamento | `scripts/coletar.py` | Yahoo Finance (não oficial) | US$ |
| `data/fed_funds.csv` | Fed Funds efetivo (DFF) | `scripts/coletar.py` | FRED (Fed de St. Louis) | % a.a. |
| `data/indice_8020_a.csv` | Índice exterior 80/20 em reais | `scripts/indice_8020.py` | Calculado sobre Yahoo, B3, BCB e FRED | número-índice |
| `data/pre_30d.csv` | Taxa pré de 30 dias (DI × pré) | `scripts/coletar.py` | B3 (TaxaSwap) | % a.a. base 252 |
| `data/ptax_venda.csv` | PTAX de venda | `scripts/coletar.py` | Banco Central | R$ por US$ |
| `data/revisoes.csv` | Registro de revisões das séries do índice 80/20 | `scripts/coletar.py` | Calculado (comparação entre o valor guardado e o da fonte) | unidade de cada série |
| `data/sofr.csv` | SOFR | `scripts/coletar.py` | FRED (Fed de Nova York) | % a.a. |
