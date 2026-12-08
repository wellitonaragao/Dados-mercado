# Índice entidade 80/20 (exterior) – metodologia

Histórico próprio, gravado automaticamente pelo GitHub, para comparar o segmento exterior com um índice de referência simples. Versão A: as ações usam o ETF ACWI no lugar do índice MSCI ACWI oficial, que não tem dado público aberto.

## Composição

| Parte | Peso | O que replica | Fonte | Moeda |
|---|---|---|---|---|
| Ações globais | 80% | MSCI ACWI (ETF ACWI, iShares) | Yahoo Finance (fonte não oficial) | US$, sem conversão e sem hedge |
| Renda fixa EUA | 20% | Bloomberg US Aggregate (ETF AGG, iShares) | Yahoo Finance (fonte não oficial) | US$ com hedge para R$ |

Os dois ETFs entram com **retorno total**: o dividendo é reinvestido na data ex. O retorno total é calculado a partir do fechamento bruto e dos dividendos, que não mudam depois de publicados; o fechamento ajustado do Yahoo é guardado só para conferência, porque o Yahoo o recalcula a cada dividendo. Os ETFs carregam a taxa de administração (ACWI 0,32% a.a.; AGG 0,03% a.a.), então rendem um pouco menos que os índices.

## Fórmulas

Retorno total do ETF no dia *t* (P = fechamento bruto, D = dividendo com data ex em *t*):

    r(t) = (P(t) + D(t)) / P(t−1) − 1

Renda fixa com hedge para reais (o carrego do hedge é a diferença entre o CDI e o juro de um dia dos EUA, usando as taxas do dia útil anterior):

    r_hedge(t) = (1 + r_AGG(t)) × (1 + CDI(t−1)) / (1 + (SOFR(t−1) + custo_hedge) × dc / 360) − 1

- CDI(t−1): taxa do CDI do dia útil anterior, em % ao dia (BCB SGS 12).
- SOFR(t−1): % ao ano, base 360 (FRED). Antes de 03/04/2018, quando o SOFR começou, usa-se o Fed Funds efetivo (FRED DFF). Em feriado americano repete-se a última taxa publicada.
- dc: dias corridos entre os dois dias úteis brasileiros.
- custo_hedge: custo do hedge em % ao ano, para teste de sensibilidade. A série gravada usa 0.

Índice:

- Começa com 80 em ações e 20 em renda fixa (base 100) na primeira data comum, 04/01/2010.
- Cada parte rende o seu retorno diário; entre os rebalanceamentos os pesos andam com o mercado (drift).
- No fechamento do último dia útil brasileiro de cada mês, o total volta a 80/20.

## Calendário

Dias úteis brasileiros, que são as datas da PTAX (BCB SGS 1). Em feriado americano, o preço dos ETFs repete o último fechamento. O índice só é calculado até a última data em que os dois ETFs já fecharam e o CDI e o SOFR do dia anterior já foram publicados, para que nenhum valor gravado precise ser corrigido depois.

## Regras de gravação

- Um arquivo por série em `data/`, com as colunas `data, valor, fonte, data_coleta`.
- Só acréscimo: nenhum valor salvo é alterado. Se uma fonte mudar um dado antigo, a diferença vai para `data/revisoes.csv` (série, data, valor salvo, valor da fonte, data da coleta).
- Rodar mais de uma vez no mesmo dia não duplica linhas.
- Antes de gravar, as linhas novas passam por três testes: data repetida; variação diária acima de 8% no ACWI ou de 3% no AGG; série sem dado novo há mais de 5 dias úteis. Se um teste falhar, nada é gravado e o GitHub abre uma issue com o problema. Um salto verdadeiro (por exemplo, numa crise) é gravado rodando o workflow à mão com a opção "aceitar_saltos".
- Se o Yahoo, o Banco Central ou o FRED falharem, a coleta tenta de novo até 3 vezes, com espera crescente.

## Automação

Workflow `.github/workflows/coleta-exterior.yml`: de segunda a sexta às 7h de Brasília (10h UTC), e também à mão (Actions → Coleta exterior → Run workflow). Roda `scripts/coletar.py` e `scripts/indice_8020.py` e só faz commit se houver linha nova (mensagem "dados: coleta AAAA-MM-DD").

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `data/etf_acwi_fechamento.csv`, `data/etf_agg_fechamento.csv` | Fechamento bruto (US$) |
| `data/etf_acwi_ajustado.csv`, `data/etf_agg_ajustado.csv` | Fechamento ajustado pelo Yahoo, como coletado no dia |
| `data/etf_acwi_dividendos.csv`, `data/etf_agg_dividendos.csv` | Dividendo por cota na data ex (US$) |
| `data/ptax_venda.csv` | PTAX venda (R$/US$) |
| `data/cdi_diario.csv` | CDI (% ao dia) |
| `data/sofr.csv`, `data/fed_funds.csv` | SOFR e Fed Funds efetivo (% ao ano) |
| `data/indice_8020_a.csv` | Índice entidade 80/20, versão A (base 100 em 04/01/2010) |
| `data/revisoes.csv` | Dados que a fonte mudou depois de gravados (aparece quando houver) |

## Comandos

    python scripts/coletar.py                              # coleta e validação
    python scripts/indice_8020.py --estatisticas           # índice e estatísticas
    python scripts/indice_8020.py --custo 0.5 --so-calcular   # sensibilidade ao custo do hedge, sem gravar

## Limitações

- Yahoo Finance não é fonte oficial; os dados batem com o FRED nas conferências feitas, mas podem ter falhas pontuais.
- O ETF ACWI não é o índice MSCI: há diferença de taxa de administração, impostos sobre dividendos e de rastreamento.
- O hedge é teórico (sem custo de operação, margem ou ajuste de cupom cambial); use `--custo` para medir o efeito.
