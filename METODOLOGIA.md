# Metodologia

## Índice 80/20 (exterior)

Carteira de referência do segmento exterior.

- **80% ações globais:** MSCI ACWI pelo ETF ACWI, em dólar, sem conversão para real e sem hedge. Retorno total (dividendos reinvestidos na data ex), calculado a partir do fechamento bruto e dos dividendos coletados.
- **20% renda fixa global:** Bloomberg US Aggregate pelo ETF AGG, com hedge para o real:

  `r_hedge(t) = (1 + r_AGG(t)) × (1 + CDI(t−1)) / (1 + SOFR(t−1) × dc / 360) − 1`

  `dc` = dias corridos entre t−1 e t. Antes de 03/04/2018 o SOFR é trocado pelo Fed Funds efetivo.
- **Rebalanceamento:** volta a 80/20 no fechamento do último dia útil de cada mês. Entre essas datas, os pesos andam com o mercado.
- **Calendário:** dias úteis brasileiros (datas da PTAX). Nos feriados dos EUA, os preços repetem o último fechamento.
- **Base:** 100 em 04/01/2010.

### Variante com o custo de mercado do hedge (B3)

O índice oficial usa o carrego teórico (CDI − SOFR). Na prática, quem faz o hedge na B3 recebe a taxa pré e paga o cupom cambial, o juro em dólar dentro do Brasil, que costuma ficar acima do SOFR. A variante, calculada desde 2015, troca o carrego:

`r_hedge_B3(t) = (1 + r_AGG(t)) × (1 + pré(t−1))^(1/252) / (1 + cupom(t−1) × dc / 360) − 1`

- `pré`: curva PRE (DI × pré) do arquivo TaxaSwap da B3, interpolada em 30 dias corridos, % ao ano base 252.
- `cupom`: cupom cambial limpo da curva DCP do mesmo arquivo, em 30 dias corridos, % ao ano linear base 360. A curva DCP só existe desde abril de 2022; antes, usa a curva DOC (DI × dólar, cupom limpo), que tem o mesmo valor no prazo de 30 dias.
- **Custo extra do hedge** = cupom − SOFR.

A variante não é gravada como série oficial; é recalculada a cada geração da página.

### Armazenamento

Tudo em `data/`, um CSV por série com data, valor, fonte e data da coleta. A coleta só acrescenta: se uma fonte mudar um valor já salvo, a diferença vai para `data/revisoes.csv` e o valor salvo fica como estava. Coleta diária às 7h (workflow `coleta-exterior.yml`).

Fontes: Yahoo Finance (ETFs, fonte não oficial), BCB (PTAX, CDI), FRED (SOFR, Fed Funds), B3 (TaxaSwap).

## Termômetros de recessão

Cada sinal é avaliado no fim de cada mês com o dado disponível. O gráfico conta quantos sinais estavam acesos em cada mês.

**EUA** (FRED):

| Sinal | Regra |
|---|---|
| Curva invertida | média do mês do Treasury 10 anos − 2 anos abaixo de 0 |
| Regra de Sahm (tempo real) | a partir de 0,5 p.p. |
| Pedidos de seguro-desemprego | média de 4 semanas mais de 15% acima de um ano antes |
| Payroll | média de 3 meses das vagas criadas abaixo de 50 mil |
| Spread high yield | acima de 6 p.p. |
| VIX | média do mês acima de 30 |
| Probabilidade de recessão (Chauvet e Piger) | acima de 30% |

**Brasil** (BCB, IBGE, Ministério do Trabalho e B3):

| Sinal | Regra |
|---|---|
| Curva DI invertida | DI de 5 anos − DI de 1 ano abaixo de 0 (média do mês) |
| IBC-Br em queda | média de 3 meses abaixo dos 3 meses anteriores |
| Desemprego subindo | média de 3 meses da PNAD 0,5 p.p. acima do menor nível dos 12 meses anteriores |
| Caged | saldo de 12 meses abaixo da metade do saldo de um ano antes |
| Inadimplência | alta de 0,5 p.p. ou mais em 12 meses |
| Crédito | saldo em 12 meses abaixo do IPCA (queda real) |
| Juro real | CDI de 12 meses descontado o IPCA de 12 meses acima de 7% |

## Projeção da ANBIMA para o IPCA e o IGP-M

Projeção do mês corrente pelo Comitê Macroeconômico da ANBIMA, lida pela biblioteca pyield. Guardada a cada coleta em `dados/macro/projecoes_anbima.csv`, que só acrescenta. Aparece na página Brasil, ao lado da mediana do Focus para o mesmo mês.

## Séries longas da FGV IBRE

Planilhas do Observatório de Política Fiscal da FGV IBRE. A coleta procura a planilha mais recente de cada série e grava `dados/fiscal/fgv_series.csv`:

- carga tributária bruta (% do PIB), total e por esfera;
- investimento público (% do PIB): federal, estados, municípios, governo geral, estatais federais e setor público;
- despesa primária do governo federal (% do PIB), por grupo.

## Página Cenário

- **Lista de publicações** (`dados/cenario/leituras.csv`, só acrescenta): todo dia o robô lê as fontes e grava título, link, data, fonte e um trecho. A região (Brasil, EUA, China, resto do mundo) vem da fonte ou de palavras-chave no título.
  - Fontes: Blog do IBRE (FGV) por categoria; Carta de Conjuntura do Ipea; atas e comunicados do Copom; Fed (decisões e discursos); Liberty Street Economics (Fed de Nova York); BCE; discursos de bancos centrais reunidos pelo BIS, só os de economia e mercados; manchetes de macro (filtradas por palavras-chave) de Valor Econômico, Folha, Estadão, InfoMoney e g1.
- **Resumo escrito** (`config/cenario.json`): uma tarefa agendada, nos dias úteis, lê as publicações novas, as páginas citadas e os números do site e reescreve o arquivo.
  - Cada ponto tem o link da fonte.
  - O envio do arquivo para o GitHub dispara o workflow `pagina.yml`, que refaz a página na hora.
- **Setas de cada tema:** a seta mostra a direção (subindo, caindo, estável, misto) e a cor mostra se é bom (verde), ruim (vermelho), atenção (laranja) ou neutro (cinza) para a economia e os mercados.
- **Eventos que mais pesam no cenário** (`eventos` no mesmo arquivo): contexto detalhado de guerras e crises que movem a macro mundial; a seção some quando a lista está vazia.
- **Números-chave:** saem dos dados do próprio site.

## Página Posicionamento

As teses e os limites ficam em `config/posicionamento.json`, que pode ser editado direto no GitHub.

**Cor de cada indicador**, conforme o campo `sentido`:

- `maior`: verde se o valor for maior ou igual ao limite verde; amarelo se for maior ou igual ao limite amarelo; vermelho nos demais casos.
- `menor`: a mesma regra ao contrário.

**Situação da tese:**

| Situação | Quando |
|---|---|
| Sustentada | nenhum indicador vermelho ou amarelo |
| Atenção | um vermelho ou algum amarelo |
| Revisar | dois ou mais vermelhos |

O campo `situacao_manual` fixa a situação à mão.

**Valores automáticos disponíveis** (campo `auto`):

| Chave | Cálculo |
|---|---|
| `folga_ntnb_bd` | juro real da NTN-B de 10 anos − taxa da meta atuarial do BD |
| `premio_fiscal_ntnb` | prêmio fiscal na NTN-B de 10 anos (página Fiscal) |
| `corr_di1_dolar` | correlação de 3 meses entre DI de 1 ano e dólar |
| `dolar_fundamentos` | resíduo do dólar contra fundamentos, em % |
| `premio_real_vs_media` | prêmio real Brasil − EUA menos a média de 5 anos |
| `divida_12m` | variação da dívida bruta em 12 meses, em p.p. do PIB |
| `custo_hedge` | cupom cambial de 30 dias − SOFR |
| `agg_hedge_vs_cdi_ano` | retorno no ano do AGG com hedge − CDI no ano, em p.p. |

## Calendário econômico e surpresas

- **Fonte:** calendário econômico da Nasdaq, lido pela biblioteca aberta OpenBB (`scripts/calendario.py`).
- **Arquivo:** `dados/cenario/calendario_economico.csv`, com histórico desde 2023. Todo dia a coleta relê 10 dias para trás e 10 para frente.
- **Cobertura:** EUA, Zona do Euro, Alemanha, França, Itália, Reino Unido, Japão, China e Brasil.
- **Horários:** convertidos de Nova York para Brasília.
- **Consenso:** fica o primeiro valor coletado antes da divulgação; o resultado novo completa a linha.
- **Surpresa:** resultado − consenso. Cor da surpresa:
  - atividade acima do esperado = verde;
  - inflação, desemprego ou pedidos de seguro-desemprego acima do esperado = vermelho.
  - Ficam de fora leilões, discursos, balanças, estoques e juros.
- **Índice de surpresas** (página Exterior):
  - por região (EUA, Zona do Euro, China, Brasil) e por tipo (atividade, inflação);
  - média dos últimos 30 dias de +1 (acima do consenso) ou −1 (abaixo), de −100 a +100;
  - em atividade, o desemprego entra com sinal trocado.
- **Calendário da semana** (página Resumo) e **agenda do Brasil com consenso** (página Brasil): só as divulgações principais, dos últimos 3 dias úteis aos próximos 7 dias.

## Indicador antecedente da OCDE

- **O que é:** o CLI (composite leading indicator) da OCDE, mensal, lido pela OpenBB e guardado em `dados/macro/oecd_cli.csv`.
- **Países:** EUA, Brasil, China, Alemanha, Japão e G20.
- **Uso nos termômetros de recessão** de EUA e Brasil: o sinal acende quando o CLI está abaixo de 100 e menor que três meses antes.

## Probabilidades das decisões de juros

**Copom.** Vem das opções digitais de Copom da B3. Cada opção paga se a Selic mudar exatamente aquele valor na reunião, então o preço dela é lido como a probabilidade daquela decisão. Usamos o último preço negociado nos últimos 10 pregões e ajustamos as opções de cada reunião para somarem 100%.

**Fed.** Usa o mesmo método do CME FedWatch, aplicado aos futuros de 30 dias de Fed Funds da CBOT (Yahoo Finance, fonte não oficial), guardados em `dados/macro/fed_funds_futuros.csv`.
- O preço de cada contrato é 100 menos a taxa média do mês.
- Num mês com decisão no dia k, de N dias: média do mês = (k × taxa antes + (N − k) × taxa depois) / N.
  - A taxa antes vem do mês anterior sem reunião (ou da reunião anterior).
  - Quando o mês seguinte não tem reunião, a taxa depois vem direto dele.
- A variação esperada em cada reunião é dividida entre os dois múltiplos de 0,25 ponto mais próximos. Exemplo: +10 pontos = 40% de chance de alta de 0,25 e 60% de manutenção.
- O ponto de partida é a taxa efetiva do Fed Funds (DFF, do FRED).
- As datas das decisões ficam em `config/fomc.json` (calendário do Federal Reserve).

**Onde aparece.** Barras por reunião (verde = corte, cinza = manutenção, vermelho = alta) nas páginas Resumo, Brasil (Copom) e Exterior (Fed, com histórico).
