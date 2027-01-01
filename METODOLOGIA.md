# Metodologia

## Índice 80/20 (exterior)

Carteira de referência para investimentos no exterior.

- **80% ações globais:** MSCI ACWI pelo ETF ACWI, em dólar, sem conversão para real e sem hedge. Retorno total (dividendos reinvestidos na data ex), calculado a partir do fechamento bruto e dos dividendos coletados.
- **20% renda fixa global:** Bloomberg US Aggregate pelo ETF AGG, com hedge para o real:

  `r_hedge(t) = (1 + r_AGG(t)) × (1 + CDI(t−1)) / (1 + SOFR(t−1) × dc / 360) − 1`

  `dc` = dias corridos entre t−1 e t. Antes de 03/04/2018 o SOFR é trocado pelo Fed Funds efetivo.
- **Rebalanceamento:** volta a 80/20 no fechamento do último dia útil de cada mês. Entre essas datas, os pesos andam com o mercado.
- **Calendário:** dias úteis brasileiros (datas da PTAX). Nos feriados dos EUA, os preços repetem o último fechamento.
- **Base:** 100 em 04/01/2010. Nessa data a carteira também volta a 80/20, como no primeiro dia da série publicada, de modo que tudo de 2010 em diante é idêntico ao que já estava salvo.
- **Correção de dado atrasado:** quando a fonte manda com atraso um preço, dividendo ou taxa, a coleta recalcula e corrige os últimos 30 dias da série; o valor antigo e o novo ficam em `data/revisoes.csv`. Diferença em data mais velha só é registrada, sem mudar a série.
- **Histórico antes da base:** desde 28/03/2008, início do ETF ACWI (`scripts/uma_vez/backfill_8020.py`, rodado uma vez, mesmas fontes e mesma conta). Os níveis antes de 04/01/2010 ficam na mesma escala (a série chega a 100 na data-base). Em 2008–2009 o carrego do hedge usa o Fed Funds efetivo. Com o custo de mercado da B3 (variante abaixo), 2008 (desde 28/03) fica em −27,2% em vez de −27,0%: o cupom cambial chegou a 19 p.p. acima do Fed Funds em 23/10/2008, mas na média do ano ficou 1,9 p.p. acima, e a renda fixa pesa 20%.

### Variante com o custo de mercado do hedge (B3)

O índice oficial usa o carrego teórico (CDI − SOFR). Na prática, quem faz o hedge na B3 recebe a taxa pré e paga o cupom cambial, o juro em dólar dentro do Brasil, que costuma ficar acima do SOFR. A variante, calculada desde 2008 (curvas da B3 de 2008 a 2014 baixadas uma vez por `scripts/uma_vez/backfill_8020.py --b3`; a coleta diária começou em 2015), troca o carrego:

`r_hedge_B3(t) = (1 + r_AGG(t)) × (1 + pré(t−1))^(1/252) / (1 + cupom(t−1) × dc / 360) − 1`

- `pré`: curva PRE (DI × pré) do arquivo TaxaSwap da B3, interpolada em 30 dias corridos, % ao ano base 252.
- `cupom`: cupom cambial limpo da curva DCP do mesmo arquivo, em 30 dias corridos, % ao ano linear base 360. A curva DCP só existe desde abril de 2022; antes, usa a curva DOC (DI × dólar, cupom limpo), que tem o mesmo valor no prazo de 30 dias.
- **Custo extra do hedge** = cupom − SOFR.
- Antes de 2015 o cupom de 30 dias da curva DOC oscila muito de um dia para o outro (74 saltos acima de 3 p.p. de 2008 a 2014, contra 1 depois), sobretudo na virada do mês e na crise de 2008; o efeito no índice é pequeno, porque cada dia pesa 1/360 do carrego anual.

A variante não é gravada como série oficial; é recalculada a cada geração da página.

### Outros desenhos para comparação (60/40 e hedge)

Calculados na geração da página (`variantes()` em `scripts/contas/indice_8020.py`), sem gravar arquivo:

- A – o índice acima (80% ACWI em US$ sem conversão + 20% AGG com hedge para R$);
- B – 80% ACWI convertido em R$ pela PTAX + 20% Global Aggregate (ETF BNDW, desde 09/2018; antes, AGG) com hedge para R$;
- C – 80% ACWI com hedge para R$ + 20% Global Aggregate com hedge para R$;
- A60, B60, C60 – os mesmos desenhos com 60% em ações e 40% em renda fixa.

Hedge para R$ de qualquer série em US$ (`hedge_brl()`): r = (1 + r_US$) × (1 + CDI(t−1)) / (1 + juro EUA(t−1) × dc/360) − 1, o mesmo carrego da parte de renda fixa do índice. Rebalanceamento mensal. Na tabela de bolsas e benchmarks, "Global Aggregate com hedge para R$" usa essa conta sobre o BNDW; "com hedge para US$, convertido em R$" é o BNDW em dólar vezes a PTAX (exposto ao câmbio).

### Armazenamento

Tudo em `data/`, um CSV por série com data, valor, fonte e data da coleta. A coleta só acrescenta: se uma fonte mudar um valor já salvo, a diferença vai para `data/revisoes.csv` e o valor salvo fica como estava. Coleta diária às 11h30 de Brasília (workflow `coleta-exterior.yml`), depois de o SOFR do dia anterior sair.

Fontes: Yahoo Finance (ETFs, fonte não oficial), BCB (PTAX, CDI), FRED (SOFR, Fed Funds), B3 (TaxaSwap). Se o FRED recusar a coleta, o SOFR vem do Fed de Nova York, que o publica (mesmo número; a coluna `fonte` diz de onde veio), e o Fed Funds fica como está, porque o índice só o usa antes de 03/04/2018.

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
| Desemprego subindo | taxa do trimestre da PNAD acima da do mesmo trimestre do ano anterior (a série não tem ajuste sazonal: contra o menor nível do ano, o sinal acendia todo começo de ano) |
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
- **Textos das publicações oficiais** (ramo `leituras`, arquivo `textos.json`, desde 17/12/2026): nos dias úteis às 5h20, `scripts/coleta/leituras_textos.py` (workflow `leituras-textos.yml`) baixa o texto corrido das publicações de Copom/BCB (pelo feed do BCB), Fed, BCE, BIS e Ipea desde a última atualização do resumo, com fonte, link e situação de cada leitura. A tarefa da manhã lê esse arquivo antes de ir à internet. Jornais e Blog do IBRE não têm o texto guardado, só título, link e trecho, porque o texto é dos veículos e o repositório é público. O arquivo não entra no site nem no ramo principal.
  - Fontes: Blog do IBRE (FGV) por categoria; Carta de Conjuntura do Ipea; atas e comunicados do Copom; Fed (decisões e discursos); Liberty Street Economics (Fed de Nova York); BCE; discursos de bancos centrais reunidos pelo BIS, só os de economia e mercados; manchetes de macro (filtradas por palavras-chave) de Valor Econômico, Folha, Estadão, InfoMoney e g1.
- **Resumo escrito** (`config/cenario.json`): uma tarefa agendada, nos dias úteis, lê as publicações novas, as páginas citadas e os números do site e reescreve o arquivo. Desde 21/12/2026 a leitura do dia tem formato de newsletter: carta de abertura, uma história, notas curtas (onde voltam os assuntos que andaram) e "Fique atento", com as datas à frente. Desde 22/12/2026 os outros dois níveis seguem o mesmo tom: "Em 30 segundos" (`mudancas`, até 115 palavras) e "Análise completa" (`titulo` e `leitura` de cada região, com atalho para os temas e as fontes). As medidas são conferidas por `scripts/resumo_diario.py conferir`.
  - Cada ponto tem o link da fonte.
  - O envio do arquivo para o GitHub dispara o workflow `pagina.yml`, que refaz a página na hora.
- **Setas de cada tema:** a seta mostra a direção (subindo, caindo, estável, misto) e a cor mostra se é bom (verde), ruim (vermelho), atenção (laranja) ou neutro (cinza) para a economia e os mercados.
- **Eventos que mais pesam no cenário** (`eventos` no mesmo arquivo): contexto detalhado de guerras e crises que movem a macro mundial; a seção some quando a lista está vazia.
- **Números-chave:** saem dos dados do próprio site.

## Busca

- Botão **Buscar** na barra de abas (atalhos: `/` ou Ctrl+K). Procura no texto da página aberta, inclusive em blocos fechados, como os eventos, e leva até o trecho, abrindo o que estiver fechado.
- Para as outras páginas, usa `docs/busca.json`, montado por `scripts/pagina/indice_busca.py` no fim de `gerar_painel.py`: abre cada página num navegador sem janela (Playwright) e guarda título, trecho e texto de cada bloco. Se o navegador não estiver disponível, o índice é pulado e a busca segue só na página aberta.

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
| `premio_fiscal_ntnb` | prêmio fiscal na NTN-B de 10 anos (página Fiscal) |
| `corr_di1_dolar` | correlação de 3 meses entre DI de 1 ano e dólar |
| `dolar_fundamentos` | resíduo do dólar contra fundamentos, em % |
| `premio_real_vs_media` | prêmio real Brasil − EUA menos a média de 5 anos |
| `divida_12m` | variação da dívida bruta em 12 meses, em p.p. do PIB |
| `custo_hedge` | cupom cambial de 30 dias − SOFR |
| `agg_hedge_vs_cdi_ano` | retorno no ano do AGG com hedge − CDI no ano, em p.p. |

## Calendário econômico e surpresas

- **Fonte:** calendário econômico da Nasdaq, lido pelo cliente da biblioteca aberta OpenBB (`scripts/coleta/calendario.py`). A Nasdaq guarda sob a data D o que sai no dia D−1: a coleta pede o dia seguinte e grava o dia em que o dado saiu. Até 22/12/2026 o site gravava a data da consulta, então tudo aparecia um dia depois, e o que sai na sexta (como o emprego dos EUA) faltava, porque a consulta pulava o sábado.
- **Arquivo:** `dados/cenario/calendario_economico.csv`, com histórico desde 2023. Todo dia a coleta relê 10 dias para trás e 10 para frente.
- **Cobertura:** EUA, Zona do Euro, Alemanha, França, Itália, Reino Unido, Japão, China e Brasil.
- **Horários:** de Brasília. A Nasdaq usa UTC−5 o ano inteiro, sem horário de verão (o IPCA das 9h vem sempre como 07:00).
- **Consenso:** fica o primeiro valor coletado antes da divulgação; o resultado novo completa a linha.
- **Surpresa:** resultado − consenso. Cor da surpresa:
  - atividade acima do esperado = verde;
  - inflação, desemprego ou pedidos de seguro-desemprego acima do esperado = vermelho.
  - Ficam de fora leilões, discursos, balanças, estoques e juros.
  - Sem surpresa quando consenso e resultado vêm em unidades diferentes ou quando o consenso parece ser de outra base (o feed junta na mesma linha a variação no mês e a em 12 meses): em percentual, consenso longe do anterior e do resultado, mais que o dobro da distância entre os dois, e em outra escala (para inflação, um mais que 2,5 vezes o outro; para atividade, a diferença precisa ser bem maior). Vale também quando, na inflação ao consumidor, o consenso tem sinal contrário ao do anterior e do resultado, que andaram juntos. Nesses casos a célula fica com traço em vez de um número sem sentido.
- **Índice de surpresas** (página Exterior):
  - por região (EUA, Zona do Euro, China, Brasil) e por tipo (atividade, inflação);
  - média dos últimos 30 dias de +1 (acima do consenso) ou −1 (abaixo), de −100 a +100, quando há pelo menos 4 divulgações com consenso na janela;
  - inflação da China e do Brasil fica de fora: na mediana são 2 e 3 divulgações em 30 dias, e uma só levaria o índice de 0 a ±100;
  - em atividade, o desemprego entra com sinal trocado.
- **Calendário da semana** (página Resumo) e **agenda do Brasil com consenso** (página Brasil): só as divulgações principais, dos últimos 3 dias úteis aos próximos 7 dias.

## Indicador antecedente da OCDE

- **O que é:** o CLI (composite leading indicator) da OCDE, mensal, lido pela OpenBB e guardado em `dados/macro/oecd_cli.csv`.
- **Países:** EUA, Brasil, China, Alemanha, Japão e G20.
- **Uso nos termômetros de recessão** de EUA e Brasil: o sinal acende quando o CLI está abaixo de 100 e menor que três meses antes.

## Probabilidades das decisões de juros

**Copom.** Vem das opções digitais de Copom da B3. Cada opção paga se a Selic mudar exatamente aquele valor na reunião, então o preço dela é lido como a probabilidade daquela decisão. Usamos o último preço negociado nos últimos 10 pregões. Quando os preços de uma reunião somam pelo menos 90%, eles são ajustados para somar 100%. Abaixo disso falta preço de alguma decisão (comum nas reuniões mais distantes), e cada chance aparece como negociada, sem ajuste: ajustar daria 100% a uma única opção com preço. A variação esperada da Selic só é calculada nas reuniões ajustadas. As datas das reuniões vêm de `config/copom_calendario.json` (calendário oficial do Banco Central).

**Fed.** Usa o mesmo método do CME FedWatch, aplicado aos futuros de 30 dias de Fed Funds da CBOT (Yahoo Finance, fonte não oficial), guardados em `dados/macro/fed_funds_futuros.csv`. Data em que falta o contrato de um dos meses das quatro próximas reuniões, e que a data anterior tinha, não entra na conta: vale a última completa, por até 10 dias.
- O preço de cada contrato é 100 menos a taxa média do mês.
- Num mês com decisão no dia k, de N dias: média do mês = (k × taxa antes + (N − k) × taxa depois) / N.
  - A taxa antes vem do mês anterior sem reunião (ou da reunião anterior).
  - Quando o mês seguinte não tem reunião, a taxa depois vem direto dele.
- A variação esperada em cada reunião é dividida entre os dois múltiplos de 0,25 ponto mais próximos. Exemplo: +10 pontos = 40% de chance de alta de 0,25 e 60% de manutenção.
- O ponto de partida é a taxa efetiva do Fed Funds (DFF, do FRED).
- As datas das decisões ficam em `config/fomc.json` (calendário do Federal Reserve).

**Onde aparece.** Barras por reunião (verde = corte, cinza = manutenção, vermelho = alta) nas páginas Resumo, Brasil (Copom) e Exterior (Fed, com histórico).

## Comparação entre países (página Exterior)

Coleta em `scripts/coleta/mundo.py` (diária, dentro de `macro.py`); montagem em `scripts/contas/mundo_painel.py`.

- **Mapa da inflação no mundo**: inflação ao consumidor em 12 meses do BIS (base WS_LONG_CPI, que reúne os índices oficiais de cada país e sai uma vez por mês, perto do dia 22). Os meses que o BIS ainda não traz vêm da fonte que chega antes: BLS via FRED (EUA), Banco Central (Brasil), Eurostat (Zona do Euro) e OCDE (demais, menos África do Sul e Peru; no Reino Unido, o CPI, e não o CPIH). Na Austrália vale a série mensal da OCDE, porque o BIS repete o número do trimestre. A cor é a distância até a meta do banco central, guardada em `config/metas_inflacao.json` (revisar quando algum país mudar a meta; a Turquia fica sem meta porque as metas dela são provisórias). No modo trimestral, cada coluna é o último mês do trimestre; se o país ainda não publicou esse mês (Austrália e Índia atrasam), usa o mês anterior. A última coluna é o mês mais recente.
- **Mapa da atividade no mundo**: indicador antecedente composto (CLI) e confiança empresarial da OCDE, ajustados em amplitude (100 = tendência ou média de longo prazo). Substituem o PMI, que é pago. A fase do ciclo segue a convenção da OCDE: CLI ≥ 100 e subindo em 3 meses = expansão; ≥ 100 e caindo = desaceleração; < 100 e caindo = contração; < 100 e subindo = recuperação.
- **Meta de inflação e juro real**: inflação do BIS menos o centro da meta. Vermelho = acima do teto do intervalo (ou mais de 0,5 p.p. acima do centro, para quem não tem intervalo); laranja = abaixo do piso; verde = dentro. Juro real = juro básico do banco central (BIS, WS_CBPOL) descontada a inflação dos últimos 12 meses do mesmo mês: (1 + juro) ÷ (1 + inflação) − 1 (juro real ex-post). Alemanha, França, Itália e Espanha usam o juro do BCE e por isso aparecem só como Zona do Euro.
- **Dívida pública no mundo**: dívida bruta do governo geral (% do PIB) do FMI DataMapper (GGXWDG_NGDP), a mesma coleta da tabela de emergentes da página Fiscal (`fiscal.fmi_pares`). Do ano corrente em diante são estimativas e projeções do FMI.
- **Crescimento dos EUA por componente**: contribuições para a variação trimestral anualizada do PIB real (BEA, via FRED: DPCERY2Q224SBEA, A006RY2Q224SBEA, A822RY2Q224SBEA, A019RY2Q224SBEA e A191RL1Q225SBEA). O investimento privado inclui estoques.
- **Curva dos Treasuries**: taxas de 3 meses a 30 anos (FRED, DGS*) na última data, no último dia útil do ano anterior e um ano antes.

## PIB por componente e câmbio real efetivo (página Atividade)

- **PIB por componente – Brasil**: IBGE, tabela 6612 (valores encadeados a preços de 1995). Contribuição do componente = (valor no trimestre − valor no mesmo trimestre do ano anterior) ÷ PIB do mesmo trimestre do ano anterior. Exportações líquidas = contribuição das exportações menos a das importações. "Estoques e outros" é o crescimento do PIB menos a soma dos demais (variação de estoques mais a diferença do encadeamento). O crescimento do PIB calculado assim bate com a taxa oficial contra o mesmo trimestre (tabela 5932).
- **Câmbio real efetivo**: índice do Banco Central (SGS 11752), deflacionado pelo IPCA, base jun/1994 = 100; subindo = real mais fraco. A comparação é com a média desde 2000.
- **Correção (09/12/2026)**: o cartão e a linha "PIB – 4 trimestres" usavam por engano a variação contra o trimestre anterior (SIDRA 5932, variável 6564). Agora usam a taxa acumulada em 4 trimestres (variável 6562).

## Rigidez da despesa (página Fiscal)

Na seção "Qualidade do primário", a opção "Rigidez da despesa" mostra benefícios da Previdência, pessoal e encargos e despesas discricionárias como % da despesa total do governo central, em 12 meses (Resultado do Tesouro Nacional).

## Página Posicionamento: análise do cenário e ideias de investimento

Por enquanto, a aba Posicionamento mostra uma análise do cenário com ideias de investimento no Brasil e no mundo, no lugar das teses com limites (`config/posicionamento.json`, hoje vazio; para voltar a elas, mude `"mostrar"` para `false` em `config/analise.json`).

- O texto fica em `config/analise.json` e vale para a data em `atualizado_em`. Ele é escrito a partir dos números do site, do resumo diário do cenário (notícias) e de relatórios de gestoras e corretoras citados em "Fontes".
- Números entre chaves no texto, como `{di_1a}`, são preenchidos todo dia por `scripts/contas/analise_numeros.py` com o dado mais recente: juros prefixados, reais e inflação implícita (ETTJ da ANBIMA, 1 a 10 anos), taxa a termo de 1 ano daqui a 1 ano = (1 + taxa de 2 anos)² ÷ (1 + taxa de 1 ano) − 1, a distância dela para o CDI médio que o Focus vê no mesmo período (`{gap_selic_c}`: linha reta entre as Selics de fim de ano, menos 0,10 p.p.), Focus (também com o ano na chave, como `{focus_pib_2027}`, para frases que citam um ano), SGS, spreads de crédito ANBIMA, índices IMA e IDA no ano, FRED, prêmio de prazo ACM, OCDE, Yahoo e as probabilidades do Copom (opções da B3) e do Fed (futuros de Fed Funds).
- Vértice prefixado de 10 anos: desde 11/12/2026 a ANBIMA publica a curva nominal só até 9,5 anos, porque não há título prefixado mais longo. O ponto de 10 anos é refeito com os parâmetros de Svensson que ela publica no mesmo dia (`macro_painel.completar_ettj`), os mesmos que reproduzem os outros vértices até a 4ª casa, e a implícita usa o juro real do mesmo dia. Só se faltarem os parâmetros o número usa o dia mais recente que tem o vértice, com essa data na lista de números.
- `{copom_corte_abr}` e `{copom_corte_mar}`: chance de corte da Selic na reunião de abril e na de março, pelas opções da B3. Usam o dia mais recente em que havia preço tanto para corte quanto para manutenção naquela reunião, com essa data na lista de números. Com preço de um só resultado, o ajuste para 100% daria 0% ou 100% sem significado.
- As probabilidades dos cenários são subjetivas. Não é recomendação de investimento.

### Sugestão de alocação por classe

Aba "Sugestão de alocação", montada por `scripts/contas/alocacao_sugerida.py` com os limites de `config/alocacao.json`.

- Cada classe tem um sinal de preço: um número da coleta comparado a dois limites (+1 acima do alto, −1 abaixo do baixo, 0 entre os dois). Regras: juro real da Selic sobre o IPCA esperado menos o juro neutro do Banco Central (CDI; o da IFI aparece ao lado, só para comparar); inflação implícita de 3 anos menos o IPCA médio do Focus nos 3 anos (prefixado curto contra NTN-B curta, um o espelho do outro); inflação implícita de 10 anos menos o IPCA de longo prazo do Focus (prefixado longo contra NTN-B longa); spread AA de 2 anos (crédito); lucro/preço do Ibovespa menos o juro real da NTN-B de 10 anos (ações); CDI menos Fed Funds (dólar sem hedge); Treasury de 5 anos menos Fed Funds menos o custo extra do hedge na B3 (Treasury com hedge), que é a média desde abril de 2018 do cupom cambial de 30 dias acima da SOFR, a mesma usada na aba Retorno esperado. Quando o preço e o cenário apontam para lados opostos, a página diz que os dois se anulam.
- A visão do cenário vem do campo `visao` da ideia correspondente em `config/analise.json` (favorável +1, neutra 0, cautela −1).
- Sugestão = soma dos dois, de −2 (abaixo) a +2 (acima). Com um só sinal, fica no máximo em "levemente". Classes sem dado diário (multimercado, FII) ficam sem sugestão.
- Os limites são regras de bolso do site, editáveis. É direção relativa a uma carteira neutra, não peso de carteira nem recomendação. Testes em `testes/test_alocacao_sugerida.py`.

## Divisão no mapa da inflação

No "Mapa da inflação no mundo", uma linha separa os países avançados (em cima) dos emergentes (embaixo), com o nome do grupo na vertical, à esquerda. No celular, os nomes dos países ficam fixos ao rolar a tabela para o lado.

## Reservas: ouro, euro e composição por moeda (página Atividade)

Na seção "Câmbio e reservas", as opções "Ouro e euro", "Composição (%)" e "Ouro (toneladas)" e a tabela de composição usam o formulário de reservas que o Banco Central envia todo mês ao FMI (IRFCL), baixado pela API do FMI em `scripts/coleta/mundo.py` (`dados/macro/reservas_fmi.csv`):

- total das reservas (IRFCL65), ouro em US$ (IRFCL56) e em onças-troy (IRFCL56V), e composição por moeda da seção IV (dólar, euro, yuan, libra, iene e moedas fora da cesta do DES). DES e posição no FMI completam o total.
- Toneladas = onças-troy ÷ 32.150,7466. A partir de março de 2026 o FMI passou a publicar o volume de ouro 1.000 vezes maior; o painel corrige essa mudança de escala.
- Os percentuais podem diferir um pouco do Relatório de Gestão das Reservas Internacionais (anual), que usa o conceito caixa e considera posições em derivativos.

## Página Resumo: trajetória da Selic, números do dia e faixa fixa

- **Trajetória da Selic que se desenha com a rolagem** (topo do Resumo): Selic meta mensal desde 2021 (SGS 432, último valor de cada mês), Selic do Focus no fim dos quatro próximos anos e o que a curva de DI1 da B3 embute para cada um deles, com as taxas de ajuste do último pregão. **DI do vértice**: a taxa do contrato de janeiro seguinte (F28 para dez/27), média de hoje até lá. **Taxa a termo do ano**: a média só daquele ano, ((1 + DI do fim)^(du₂/252) ÷ (1 + DI do começo)^(du₁/252))^(252/(du₂ − du₁)) − 1, entre o contrato de janeiro do ano e o do ano seguinte; se o contrato do começo já venceu, vale o próprio DI. As duas incluem prêmio de risco e são médias do período, não a Selic do último dia do ano, que é o que o Focus informa. Montada em `scripts/contas/mundo_painel.py` (`selic_trajetoria`). As quatro etapas (choque, alívio, novo ciclo, dois caminhos) são cortadas nos pontos de virada da própria série (o pico do primeiro ciclo e o fundo seguinte), e os textos são montados com os números.
- **Números do dia**: oito indicadores do resumo (`cenario.numeros`), com a variação em 12 meses. Quando o painel sai da tela, uma faixa fina com os mesmos números fica presa no alto.
- **Rolagem**: a do próprio navegador, sem suavização da roda do mouse. Um laço só de `requestAnimationFrame` acompanha a posição (voltar ao topo, botão Seções e a abertura da Selic).
- **Selo "Fora do normal"** (Números do dia): aparece quando o movimento do dia, no fechamento, é de pelo menos 2 vezes a oscilação típica da série (desvio-padrão das variações diárias nos últimos 252 pregões, a mesma conta do Monitor, `var_z` em `scripts/contas/visao_geral.py`). Só para séries diárias em dia; não vale para a cotação ao vivo e não diz se o movimento é bom ou ruim. Limite: em taxas que mudam em degraus (Selic, Fed Funds) o dia de uma decisão sempre aparece, com um múltiplo alto que não mede surpresa.

## Cotações ao vivo (Resumo e Juros)

As cotações ao vivo são lidas pelo navegador de quem abre a página, a cada minuto, direto das fontes públicas; o site continua estático e nada disso passa pelo GitHub.

- **B3** (consulta pública de cotações, `cotacao.b3.com.br/mds/api/v1`, sem chave; pode ter até 15 minutos de atraso): Ibovespa, curva de DI1 (último negócio e taxa de ajuste do pregão anterior) e DAP (o vencimento mais perto de 2035 representa o juro real longo, já que a NTN-B é negociada fora da bolsa e não tem cotação pública ao vivo).
- **Dólar**: à vista pela AwesomeAPI (sem chave, cache de 1 minuto); se ela não responder, o primeiro vencimento do dólar futuro da B3 (preço ÷ 1.000).
- **Mundo agora**: quadro do TradingView (S&P 500 em CFD, Brent, DXY e ouro), com o atraso de cada bolsa de origem.
- Com a bolsa fechada, a B3 troca o ajuste anterior pelo do próprio pregão. A página leva os dois últimos ajustes de cada contrato (`pregao`, em `gerar_painel.py`) e usa o anterior ao pregão mostrado, e os rótulos passam a dizer a data do pregão.
- Selos nos cartões: "ao vivo", "15 min" (pode ter atraso) e "sem negócio" (mostra a taxa de ajuste de ontem).

## Página Mercado agora – ao vivo

Tudo é buscado pelo navegador quando a aba é aberta e repetido a cada minuto; nada é gravado.

- **B3** (`cotacao.b3.com.br/mds/api/v1`, até 15 minutos de atraso): `instrumentQuotation` (preço, variação, mínima e máxima de cada ação da carteira do Ibovespa, `dados/b3/ibov_carteira.csv`), `DailyFluctuationHistory` (negócios do pregão mais recente, minuto a minuto, para o gráfico de 1 dia) e `DerivativeQuotation` (DI1, DAP e dólar futuro). Fechamento anterior = preço ÷ (1 + variação). Em DI e DAP a variação é taxa de agora − taxa de ajuste anterior, em pontos-base; o dólar futuro é o preço ÷ 1.000.
- **Maiores altas e baixas** do Brasil: ordem da variação no dia entre as ações do Ibovespa com cotação (não é o mercado todo).
- **AwesomeAPI**: dólar à vista.
- **TradingView** (quadros incorporados, atraso de cada bolsa): ações e ETFs dos EUA, índices, moedas, commodities, cripto e mapas de calor. O gráfico usa o quadro `symbol-overview` com as cores do site; a variação é a do prazo escolhido. Índices de fora e commodities são CFDs que acompanham o ativo, e o nível pode diferir do oficial.

- **Prazo do gráfico** (1 dia, 5 dias, 1, 3 e 6 meses, 1 e 5 anos), em todas as abas com gráfico de ativo. 1 dia: B3 para ações, Ibovespa e contratos; TradingView para o resto. Prazos maiores: quadro do TradingView (nas ações e no Ibovespa também, sem somar dividendos), exceto DI, DAP e dólar futuro, que usam os ajustes diários guardados (`dados/b3/ajustes.csv` e `ajustes_dol.csv`; `bolsa_painel.historico_futuros` grava um arquivo por contrato não vencido em `docs/mercados/`). Neles, o último ponto é a cotação de agora quando o ajuste do pregão ainda não foi coletado; 5 dias compara com o ajuste de cinco pregões antes, e os demais prazos, com o último ajuste até a data de início. Variação em pontos-base no DI e no DAP e em % no dólar. Pregão sem ajuste fica ausente; contrato mais novo que o prazo mostra tudo o que tem e diz desde quando.

## Página Bolsa

- Fluxo por tipo de investidor: `dados/b3/participacao_investidores.csv` (R$ milhões; saldo compra − venda no mercado à vista). Fonte primária: B3, Boletim Diário do Mercado (participação dos investidores, D-2). O histórico inicial (dez/2025 a dez/2026) foi transcrito da página pública de fluxo do site Dados de Mercado, que republica a B3.
- Coleta diária (`scripts/coleta/b3_participacao.py`, chamada pela rotina do Banco Central em `macro.py`): o boletim de cada dia traz compras e vendas acumuladas no mês até o pregão de dois dias úteis antes ("até o dia dd/mm/aaaa"). O saldo de um pregão é a diferença entre dois acumulados seguidos do mesmo mês; no primeiro pregão do mês, o próprio acumulado. O boletim guarda cerca de 21 dias, então a rotina consulta os últimos 30 dias corridos e só acrescenta datas novas. Nas datas em comum, confere com o histórico gravado e avisa se a diferença passar de R$ 1 milhão.
- Ibovespa em pontos e em US$ (PTAX); MSCI Emergentes e ACWI pelos ETFs EEM e ACWI, em US$, com dividendos reinvestidos (o Ibovespa já é de retorno total).
- Fundos de ações: soma mensal da captação líquida do informe diário da CVM (`dados/macro/cvm_fluxo_fundos.csv`), sem os dias com informe incompleto. A classe dividida em subclasses só aparece nas linhas das subclasses, e todas entram na soma. Os fundos encerrados são classificados pelo cadastro histórico da CVM ou, na falta dele, pelo nome; sem eles, o resgate final sumia e a entrada no fundo que os recebeu ficava. Fundos de cotas ficam fora. O patrimônio do mês é a mediana dos últimos 5 dias completos, porque a soma do informe às vezes salta por um ou dois dias e volta (em 30/06/2025, 6%). Só entram meses fechados; o mês em andamento aparece quando o informe chega ao último dia útil (com tolerância de 2 dias úteis).

### Índices globais (parte da aba Gráficos, `bolsa.html#indicesglobais`)

Calculados por `scripts/contas/indices_globais.py`, sobre as mesmas séries da aba Gráficos. Cada índice é representado por um ETF que o segue, porque os índices são licenciados: ACWI (MSCI ACWI), URTH (MSCI World), VWRA (FTSE All-World, desde 2019), VT (FTSE Global All Cap), EEM (MSCI Emergentes), AGG (US Aggregate), BNDW e AGGG (Global Aggregate com e sem hedge para o dólar), BNDX (Global Aggregate fora dos EUA, com hedge), TLT, TIP, EMB e HYG.

- Retorno total: dividendo ou juro reinvestido na data ex. Em R$, o valor em US$ vezes a PTAX do dia, sem proteção.
- Prazos: 1 mês e no ano como no monitor; 12 meses, 3, 5 e 10 anos acumulados, a partir do último fechamento de até 10 dias antes do começo do prazo. Sem histórico, o número fica ausente.
- Ano a ano: fechamento do fim de um ano contra o do anterior; o ano corrente vai até o último dado.
- Com proteção para o real (AGG e BNDW): duas estimativas lado a lado, sem corretagem nem impostos.
  - CDI − juro dos EUA (conta do índice 80/20): (1 + retorno em US$) × (1 + CDI de t-1) ÷ (1 + juro dos EUA de t-1 × dias ÷ 360) − 1.
  - Custo da B3 (`hedge="misto"` de `indice_8020.hedge_brl`): (1 + retorno em US$) × (1 + pré 30 dias de t-1)^(1/252) ÷ (1 + cupom cambial limpo 30 dias de t-1 × dias ÷ 360) − 1. A série para onde as curvas da B3 param.
- Composição dos índices (número de empresas, peso dos EUA): texto escrito na página, com a data e a fonte ao lado; não se atualiza sozinho.

### Gráficos de mercado (aba Gráficos)

Calculados por `scripts/contas/graficos_mercado.py`, que lê só o que a coleta já guardou e grava `docs/mercados/<ativo>.json` (um por ativo, todos os fechamentos) e a tabela de desempenho da página.

- Fontes: índices da B3 em `dados/b3/indices.csv` (`scripts/coleta/indices_b3.py`, estatísticas históricas da B3, um ano por consulta; ano que volta vazio no meio da série é pedido de novo); dólar pela PTAX (SGS 1, desde julho de 1994); VIX e dólar contra 26 moedas pelo FRED; o resto pelo Yahoo Finance (`dados/macro/mercados_globais.csv`).
- Dividendos: os índices da B3 e o DAX já são de retorno total. Nos ETFs, o dividendo é reinvestido na data ex e a série é ajustada para terminar na cotação de hoje. Nos outros índices não há dividendos.
- Moeda: o valor em US$ usa o câmbio do dia no Yahoo e o valor em R$, a PTAX. Sem câmbio no dia, vale o último de até dez pregões antes; depois disso, o dia fica sem valor. Câmbio do Yahoo que foge mais de 5% dos dois dias vizinhos para o mesmo lado é erro de cotação e sai.
- Prazos: dia, semana (7 dias), mês (mesma data do mês anterior) e ano (último fechamento do ano anterior) como no monitor; 12 meses e 5 anos são acumulados. "Do recorde" compara com o maior fechamento da série guardada e não vale para câmbio e VIX. Volatilidade: desvio-padrão dos retornos diários (log) de 252 pregões × √252.
- Cor: variação do prazo dividida pela volatilidade do ativo levada ao mesmo prazo (raiz do tempo).
- Comparação: todos partem de zero no começo do período ou, se algum ativo for mais novo, na data em que ele passa a ter dados.
- Retorno mês a mês: último fechamento do mês ÷ último do mês anterior − 1, na moeda escolhida, calculado na página (`grMeses`). Sem o mês anterior, a célula fica vazia. O mês em andamento aparece com contorno tracejado. A cor divide o retorno pelo desvio-padrão dos meses do próprio ativo.
- Quem andou junto: correlação das variações de sexta a sexta nas últimas 52 semanas completas (mínimo de 40 em comum) com dez representantes: Ibovespa, S&P 500, Stoxx 600, Xangai, emergentes, Treasuries longos, high yield, dólar, ouro e Brent. Os dois ativos vão na mesma moeda escolhida. Semanal porque as bolsas fecham em horas diferentes.
- Lado a lado: cada quadro tem a própria escala; a linha tracejada é o valor no começo do período. "Meus" fica guardado só no navegador de quem usa.
- Limites: petróleo, metais e grãos são o futuro mais próximo, sem ajuste na troca de contrato; o WTI negativo de 20/04/2020 fica ausente. Soja e milho em US$ por bushel. O CSI 300 ficou fora porque o Yahoo não guarda o histórico.

### P/L, dividend yield e prêmio de risco do Ibovespa

Calculados por `scripts/coleta/bolsa_pl.py` (chamado pela rotina em `macro.py`, depois do Ibovespa e da ETTJ do dia). Não há série pública pronta; a conta segue a ponderação do próprio índice.

- **Carteira**: carteira teórica do dia da B3 (quantidade teórica de cada papel e redutor), guardada em `dados/b3/ibov_carteira.csv`. Valor da carteira = Ibovespa do último fechamento × redutor (= Σ quantidade × preço). O preço de cada papel sai da participação dele na carteira.
- **Lucro**: lucro líquido de 12 meses atribuído aos sócios da controladora, da demonstração consolidada (sem consolidada, a individual), dos dados abertos da CVM. Último ITR acumulado no ano + DFP do ano anterior − mesmo acumulado do ano anterior; se o último documento é a DFP, o lucro do ano. Quando a empresa preenche o "atribuído aos controladores" com zero e só o total, usa total − não controladores. Os arquivos da CVM são relidos quando mudam (data de modificação guardada em `dados/b3/cvm_versoes.json`); resultado em `dados/b3/lucros_cvm.csv`.
- **Ações**: em circulação = total − tesouraria (composição do capital do mesmo formulário). Parte dos formulários informa em milhares; a escala é corrigida comparando com o total de ações do cadastro da B3. Lucro por ação em ordinárias equivalentes: preferencial = 1 ordinária, salvo quando o provento da PN é múltiplo do da ON (razão ≥ 1,5; ex.: Iguatemi, PN = 3 ON). Units: razão arredondada entre o provento da unit e o da ON na mesma data-com (BPAC11 3, KLBN11 5, SANB11 2, TAEE11 3, ENGI11 5, IGTI11 7).
- **P/L** = Σ valor ÷ Σ lucro (quantidade teórica × lucro por ação). Empresas com prejuízo entram com lucro negativo. **Sem extremos** tira os papéis com prejuízo ou P/L acima de 50x (`PL_TETO`), para reduzir o efeito de resultados que não se repetem. **Sem commodities** tira os segmentos da B3 "Exploração, Refino e Distribuição", "Minerais Metálicos", "Siderurgia" e "Papel e Celulose", mantendo as distribuidoras e a holding (VBBR3, UGPA3, CSAN3).
- **Dividend yield** = Σ quantidade × proventos em dinheiro por papel (dividendos, juros sobre capital próprio brutos e rendimentos) com data-com nos últimos 12 meses ÷ valor. Proventos com data-com até a de um desdobramento, grupamento ou bonificação são divididos pelo número de ações novas por ação antiga (`dados/b3/eventos_acoes.csv`). A B3 mostra só cerca de 12 meses de proventos no cadastro; `dados/b3/proventos.csv` acumula a cada coleta.
- **Prêmio de risco** = lucro ÷ preço − juro real da ETTJ da ANBIMA no vértice de 2.520 dias úteis (10 anos), da última data disponível.
- **Sem a carteira do dia na B3** (ela recusa a consulta com 403 desde a noite de 31/12/2026): vale a última carteira guardada. Se ela é a do pregão seguinte ao último fechamento, a conta é a de sempre. Se é de um pregão até o fechamento, só vale na mesma vigência (a carteira nova entra na primeira segunda-feira de janeiro, maio e setembro até 2026 e na segunda segunda-feira a partir de 2027, em 11/01/2027) e com até 3 pregões de atraso (`MAX_DIAS_CARTEIRA`; feriado conta como pregão). Aí P/L, lucro/preço, dividend yield e prêmio usam o último fechamento com as quantidades e o redutor guardados; o que depende do peso de cada papel (sem extremos, sem commodities, mediana e os pesos) fica ausente, e `pl_empresas.csv` continua o da última carteira lida. Na série, `data_carteira` até `data` marca essas linhas, e a página avisa. Limite: o redutor muda com os proventos de cada dia (até 0,32% num dia em dez/2026) e esse ajuste não é refeito. Fora desses limites, o dia fica sem P/L.
- Saídas: `dados/b3/pl_ibovespa.csv` (série diária, desde 10/12/2026), `pl_empresas.csv` (por papel, na data mais recente) e `pl_proventos_mes.csv` (dividend yield aberto pelo mês da data-com).
- Limites: lucro contábil, com efeitos não recorrentes (em dez/2026, o prejuízo de R$ 21 bi da Vale no 4T25 e o lucro de R$ 14 bi da Axia no mesmo trimestre entram nos 12 meses e pesam em sentidos opostos); o histórico antes de dez/2026 exigiria as carteiras e cotações de cada data passada.

## Agregados monetários (página Brasil)

M1, M2 e M4 do Banco Central (SGS 27791, 27810 e 27815; saldo no fim do mês), coletados com as demais séries do SGS e guardados em `dados/macro/bcb_sgs.csv` desde dez/2001 (histórico carregado em 15/12/2026). A página junta essa série com `dados/macro/agregados_monetarios.csv` (R$ bilhões, jan/2017 a out/2026), que só preenche meses que o SGS não tiver.

## Calendário da semana com as datas oficiais

O feed da Nasdaq só traz o IPCA depois de divulgado. As datas oficiais do IBGE, do Copom e do Fed (`dados/macro/calendario.csv` e reuniões do Copom) entram na mesma janela, com o IPCA anterior (SGS 433) e o consenso da mediana do Focus mensal. Se o feed já tiver a mesma divulgação, fica a linha do feed.

## Página Política

Coleta em `scripts/coleta/politica.py` (chamada pela rotina diária em `macro.py`), montagem em `scripts/contas/politica_painel.py`. Só fontes oficiais: Dados Abertos da Câmara (arquivos anuais de votações, votos, objetos, proposições e autores; API v2 para pauta, histórico de exercício e discursos) e do Senado (votações nominais com votos, agenda do Plenário e das comissões, processos por autor, relatorias e discursos). Notícias: feeds RSS das agências Câmara, Senado e Brasil e das seções de política de g1, Folha, Estadão, Valor, Poder360, JOTA e Correio Braziliense (só título, fonte, data e link; até 40 por fonte a cada coleta, guardadas por 60 dias; a página mostra as últimas três semanas, com filtro por fonte, imprensa ou oficiais, e por tema).

- Temas de mercado: palavras-chave na ementa (lista `TEMAS` no script), em quatro grupos: fiscal e orçamento, tributos, previdência, crédito e sistema financeiro. Pode haver falso positivo; a ficha oficial fica no link.
- Pauta: de segunda da semana atual até o domingo da seguinte, só PL, PLP, PEC, MPV, PLN, PLV e PDL com tema de mercado, em plenários e comissões.
- Propostas em andamento: votadas no Plenário ou pautadas no Plenário, no Congresso ou nas comissões de economia e orçamento (CAE, CFT, CMO, CFFC, comissões mistas de MP e especiais de PEC/PLP) nos últimos 90 dias, até 30; a mesma proposta nas duas Casas aparece uma vez. `config/politica.json` aceita `propostas_fixas` (casa, id) para fixar outras.
- Atuação, de 1º de janeiro até a data da coleta, só parlamentares em exercício:
  - Presença: votações nominais do Plenário com voto registrado (Sim, Não, Abstenção, Obstrução ou presidindo; no Senado também "presente sem registrar voto"), sobre as votações realizadas enquanto o parlamentar estava em exercício (Câmara: períodos do histórico do deputado; Senado: votações em que o senador consta da lista). No Senado, licenças, missões e atividade parlamentar contam como ausência justificada, à parte.
  - Propostas: PL, PLP, PEC e PDL do ano com o parlamentar como primeiro autor.
  - Relatorias: propostas em tramitação de que é o relator atual (Câmara: último status das proposições da legislatura, refeito uma vez por semana; Senado: relatorias abertas).
  - Discursos: pronunciamentos registrados no ano, em qualquer fase da sessão.
- Os indicadores ficam separados, sem nota única: líderes e presidentes de comissão votam e discursam menos, e relatorias de peso contam o mesmo que as pequenas. Nos "maiores e menores" de presença só entram parlamentares com pelo menos 10 votações possíveis.
- Ainda não entram, por coleta automática, atos e agenda da Presidência e dos ministérios (Diário Oficial e Planalto); entram nos resumos escritos, abaixo.

### Resumos por esfera e opinião sobre as propostas

A página abre no formato do Posicionamento: um texto de síntese e abas internas. Os textos ficam em `config/analise_politica.json`, escritos à mão com data (`atualizado_em`); a aba de notícias continua automática. As abas de pauta e votações e de atuação dos parlamentares saíram da página em 15/12/2026; os dados continuam sendo coletados.

- Em evidência: um resumo curto por esfera (Senado, Câmara, Congresso, Presidência, Judiciário), com o porquê de importar para a economia, um selo "para o mercado" (bom, atenção, ruim, neutro) e links das fontes. Abaixo, as próximas datas.
- Opinião sobre os projetos: leitura geral (cada ponto com o efeito esperado para economia, bolsa e juros e câmbio: bom, ruim ou neutro, em `opiniao.pontos[].efeito`, mostrado com ícone e texto), tabela de impacto e um cartão por proposta. O impacto é o efeito esperado se a proposta for aprovada como está, em sete áreas: contas públicas, juros, câmbio, inflação, bolsa, crédito e atividade. "Ajuda" = contas mais equilibradas, juros e inflação menores, real mais forte, bolsa e crédito mais fortes, mais atividade; "Pesa" = o contrário; "Misto" = efeitos nos dois sentidos. A avaliação é só econômica, sem juízo partidário.
- Cada cartão mostra o último registro da proposta na Câmara ou no Senado, lido de `dados/politica/propostas.json` pelo `id` (atualizado todo dia); propostas sem `id` (ex.: julgamentos do STF) ficam sem essa linha.
- Três caminhos até a posse do novo Congresso, com probabilidades subjetivas.
- Números entre chaves no texto (Selic, juro de 10 anos, dívida bruta e quanto ela subiu no ano) são preenchidos todo dia por `scripts/contas/analise_numeros.py` (`montar_politica`). Com `"mostrar": false`, a página volta ao formato antigo, só com os dados.
- Resumo do dia: abaixo da leitura, o botão "Política" abre a manchete e o texto de `resumo_mercado` (com os mesmos números entre chaves), as próximas datas a partir do dia da geração e o caminho para esta aba. Sem `resumo_mercado`, usa a síntese. O botão "Posicionamento" faz o mesmo com a `sintese` de `config/analise.json`.

## Condições financeiras no Brasil (página Brasil)

Índice semanal próprio (`macro_painel.condicoes_financeiras`), última observação de cada semana (sexta-feira; a semana em curso leva a data do último dado). Seis componentes, cada um padronizado pela média e pelo desvio-padrão da amostra inteira (desde 2018, quando começa a série de juro real de 10 anos pelo DI e pela NTN-B), com sinal tal que positivo = condições mais apertadas:

- Doméstico: DI de 1 ano (taxa de ajuste da B3, prazo constante), juro real de 10 anos (NTN-B × DI), variação do dólar (PTAX) em 12 meses e queda do Ibovespa em 12 meses.
- Externo: Treasury de 10 anos (FRED) e variação do Brent em 12 meses (FRED).

Índice = média simples dos seis. A contribuição de cada componente é o valor padronizado ÷ 6, de modo que doméstico + externo = índice. Os pesos iguais são uma escolha de simplicidade (não há regressão contra PIB ou crédito); o número é para comparar com a própria história, não com índices de bancos.

## Abertura do IPCA por durabilidade (página Brasil)

Bens não duráveis, semiduráveis e duráveis vêm das séries SGS 10841, 10842 e 10843 (variação mensal; 12 meses calculado no painel). As classificações "alimentos in natura, semielaborados e industrializados" e "serviços subjacentes" são agrupamentos de subitens feitos pelo Banco Central e não têm série pública no SGS, por isso não entram.

## Juros de 10 anos no mundo (página Exterior)

Juro dos títulos de 10 anos do governo de EUA, Alemanha, França, Itália, Espanha, Reino Unido e Japão: média do mês, OCDE (Main Economic Indicators) via FRED, códigos `IRLTLT01xxM156N`. A opção "diferença para a Alemanha" subtrai o juro alemão do mesmo mês. Na primeira coleta de um código novo, o histórico vem desde 1990; depois, só os últimos 60 dias.

## Bancos centrais contra a regra de Taylor (página Exterior)

Regra = juro neutro real + inflação em 12 meses + 0,5 × (inflação − meta) + 0,5 × hiato. Inflação: BIS; meta: `config/metas_inflacao.json`; juro básico: BIS (Zona do Euro = taxa de depósito). Hiato aproximado pelo indicador antecedente da OCDE (CLI − 100): o CLI é ajustado em amplitude para o ciclo do PIB, mas antecipa a virada em alguns meses, então o "hiato" aqui é um pouco à frente do hiato contemporâneo. Zona do Euro: média simples do CLI de Alemanha, França, Itália e Espanha (a OCDE não publica o CLI da área). A fórmula compõe as taxas: (1 + neutro) × (1 + inflação) − 1, mais os dois desvios. O juro neutro real aparece como faixa (`taylor_mundo` em `config/referencias.json`, hoje de 0,5% a 2%; 2% é o da versão original de Taylor, 1993).

## Primário que estabiliza a dívida, por país (página Exterior)

p* = d × (r − g) ÷ (1 + g), com d = dívida bruta do governo geral no ano corrente, r = juro nominal implícito e g = crescimento nominal do PIB, ambos pela média dos 5 anos seguintes projetados pelo FMI (WEO e Fiscal Monitor, via DataMapper). Juro implícito do ano t = (primário − nominal)ₜ ÷ dívidaₜ₋₁ × (1 + gₜ). Crescimento nominal = (1 + PIB real) × (1 + inflação média ao consumidor) − 1, porque o DataMapper não publica o deflator do PIB. Folga = primário projetado (média dos mesmos 5 anos) − p*; positiva = dívida cai. Conceito de dívida do FMI: no Brasil inclui os títulos na carteira do Banco Central.

## Relações entre os dados

Contas em `scripts/contas/relacoes.py`, tela em `scripts/tela/codigo/191_relacoes_entre_dados.js`, testes em `testes/test_relacoes.py`.

- **Exterior ou Brasil.** Regressão móvel de 156 semanas da variação do dólar (PTAX) e do Ibovespa contra: média de seis moedas
  por dólar (México, Coreia, Índia, Canadá, Austrália, Taiwan), S&P 500, Treasury de 10 anos, Brent e cobre. Usa médias semanais, porque a PTAX é do
  meio do dia e as bolsas são do fechamento. Os coeficientes de cada semana vêm só das 156 anteriores. Parte do exterior = coeficientes × variações;
  resto = total − exterior (inclui a constante, os fatores daqui e o erro do modelo). "Resto comum" = desvio-padrão semanal do resto nas últimas
  156 semanas × raiz do número de semanas. Parcela explicada = 1 − soma dos quadrados do resto ÷ soma dos quadrados da variação.
  O DI de 5 anos foi testado e ficou de fora: o exterior explicava 1% da variação semanal. Ideia: decomposições do câmbio publicadas pela FGV IBRE e pelo Banco Central, com outras variáveis.
- **O que vem antes do quê.** 20 relações escolhidas pela teoria, dados mensais desde 2003 (ou do início da série). A defasagem (0 a 24 meses) é a de
  maior correlação, no sentido esperado, na primeira metade; a correlação é recalculada na segunda. Teste de previsão, só na segunda metade e com
  janela crescente: o indicador 6 meses à frente, previsto com o valor atual dele, contra a mesma conta com o outro indicador junto. "Costuma vir
  antes": correlação de pelo menos 0,3 no sentido esperado, defasagem maior que zero e erro (raiz do erro quadrático médio) pelo menos 3% menor.
  "Andam juntas": só a correlação. Limites: séries revisadas, atraso de publicação não descontado, 20 testes ao mesmo tempo, peso da pandemia.
- **O que protege.** Retorno de cada classe, em reais, nos 10% piores meses do Ibovespa em que todas têm dado. ACWI, AGG e ouro convertidos pela
  PTAX do fim do mês, sem hedge. Correlação móvel de 52 semanas entre a variação da bolsa e a queda da taxa (DI de 5 anos; Treasury de 10 anos).

## Análises macro (Brasil, Atividade, Fiscal, Exterior, Juros e Posicionamento)

Cálculos em `scripts/contas/analises_macro.py` (só numpy e pandas, com os dados já gravados), gráficos e textos em `scripts/tela/analises/`
(juntado ao modelo pelo `gerar_painel.py` antes do primeiro desenho) e coleta das fontes de fora em `scripts/coleta/coletar_analises.py`
(passo da coleta diária; se uma fonte falha, fica o arquivo anterior e a página sai sem aquela linha). Cada análise que falha
vai para a lista de falhas da geração e some da página, sem derrubar o resto.

- **Juro neutro em faixa (Brasil).** Quatro medidas mensais do juro real neutro: Focus (Selic esperada para daqui a 4 anos ÷ IPCA
  esperado no mesmo ano), NTN-B (juro real a termo de 5 anos começando em 5, interpolado pela duration; existe só desde 2021,
  quando a base passa a ter NTN-B curtas, e inclui prêmio de prazo), estimativas publicadas (`config/juro_neutro.json`; a da IFI,
  mediana de 25 estimativas, foi lida em reportagem sobre a nota técnica de 04/12/2026) e a hipótese de 5% que o Banco Central usa
  nos modelos (ata da 267ª reunião do Copom, dezembro de 2024; nenhuma ata até a 283ª trouxe outro número). No passado vale a hipótese
  da época, em `juro_neutro_historico`: 3,0% até dez/2021, 3,5%, 4,0% (jun/2022), 4,5% (jun/2023), 4,75% (jun/2024) e 5,0% (dez/2024). É esse número, em
  `config/referencias.json`, que entra na regra de Taylor, na página Fiscal e no sinal do CDI da sugestão de alocação. A faixa vai da menor à maior. A faixa da regra de Taylor refaz a conta com a menor e a maior medida de cada mês.
  Referências: Laubach e Williams (2003), Holston, Laubach e Williams (2017), BCB (box do RPM sobre o juro neutro), IFI.
- **Ancoragem das expectativas (Brasil).** Sensibilidade da expectativa de IPCA de 3 anos à frente à do ano corrente:
  regressão das variações semanais das medianas do Focus em janela móvel de 104 semanas, sem as semanas de virada de ano
  (Gürkaynak, Levin e Swanson, 2010). Distância das expectativas de 1, 2 e 3 anos à meta de cada ano. Dispersão: desvio-padrão
  entre as instituições (Olinda, `focus_dispersao.csv`).
- **Curva de Phillips dos preços livres (Brasil).** Trimestral desde 2004: IPCA livres (SGS 11428) contra inflação do trimestre
  anterior e expectativa do Focus 12 meses (soma dos dois igual a 1), hiato do IBC-Br (filtro HP, lambda 1600, defasado),
  variação do IC-Br (commodities em reais, no trimestre e no anterior) e sazonais centradas. Mínimos quadrados com erros de
  Newey-West (4 defasagens). Contribuições somadas em 4 trimestres. Formato do RPM do BCB. O hiato sai fraco nesta versão
  simples (o BCB usa hiato de modelo semiestrutural).
- **Prêmio de prazo do DI (Juros).** Curva zero mensal do DI1 (taxas de ajuste da B3 no último pregão de cada mês, desde 2015,
  interpolação flat forward em dias úteis, vértices de 1 a 120 meses com 21 dias úteis por mês) e modelo de Adrian, Crump e
  Moench (2013) com 3 componentes principais. Prêmio = taxa ajustada menos a taxa sem risco de prazo. Fatores de Nelson-Siegel
  com lambda fixo (Diebold e Li, 2006). O prêmio dos EUA continua vindo do Fed de Nova York (`premio_prazo_acm.csv`).
- **Nowcast do PIB (Atividade).** Fator comum da variação em 12 meses de IBC-Br, PIM, PMC, PMS (com ajuste), Caged e crédito
  real, desde 2012: componentes principais para as cargas, AR(1) no fator e filtro de Kalman para os meses que faltam
  (Giannone, Reichlin e Small, 2008). Ponte trimestral para o PIB sobre o mesmo trimestre do ano anterior, sem os trimestres de
  2020T2 a 2021T2. Faixa = 1,64 erro-padrão da ponte.
- **Hiato de crédito (Atividade).** Crédito total (SGS 20539) ÷ PIB de 12 meses (SGS 4382), trimestral, menos a tendência por
  HP unilateral com lambda 400 mil (padrão do BIS e de Basileia III, mínimo de 20 trimestres). Impulso de crédito: variação em
  12 meses do fluxo de crédito novo de 12 meses, em % do PIB (Biggs, Mayer e Pick, 2009). Linha do BIS quando disponível.
- **Leque da dívida (Fiscal).** Dívida bruta do governo geral com a equação de dinâmica da dívida. Cenário central do Focus
  (dívida, primário, PIB e IPCA); o juro implícito sai da própria trajetória do Focus. Choques: erros conjuntos de 12 meses do
  juro implícito, do crescimento nominal e do primário desde 2010, com persistência AR(1), 5.000 sorteios (semente fixa).
  Formato da análise estocástica do FMI (Sovereign Risk and Debt Sustainability Framework, 2022). O horizonte vai até o último
  ano com Focus de PIB e IPCA. O ponto de partida é o ano do último dado (a partir de julho) ou o ano anterior fechado.
- **EUA (Exterior).** r* de Holston, Laubach e Williams (Fed de Nova York); juro real do Fed = Fed Funds efetivo − núcleo do PCE
  em 12 meses; regra de Taylor com esse r* e hiato pela lei de Okun (desemprego natural de 4,2%). GDPNow (Fed de Atlanta, via
  FRED), GSCPI (Fed de Nova York), excess bond premium e spread GZ (Gilchrist e Zakrajšek, 2012; atualização do Fed) e
  inflação do PCE por oferta e demanda (Shapiro, Fed de São Francisco).
- **Feds regionais e swaps em reais (Global Macro e Juros).** Coleta em `scripts/coleta/openbb_eua.py`, contas em
  `scripts/contas/feds_painel.py`. Estimativa da inflação: a última do mês guardada, contra o número divulgado; o erro é a média
  absoluta dos últimos 24 meses em 12 meses. Dealers: posição líquida somada por faixa; semana sem uma das parcelas fica sem soma,
  por isso o total começa em 2022. Noticiário: média de quatro semanas do índice diário. Pesquisa do Fed de Nova York: mediana e
  quartis do painel conjunto (dealers e demais participantes). Swaps: taxa mediana dos negócios do dia em cada prazo, contra a curva
  de ajustes do DI1 do mesmo dia no mesmo vencimento, interpolada em dias úteis; diferença acima de 0,5 ponto é tratada como negócio
  fora de preço, sai da comparação e a página diz quantas foram.
- **Regimes de crescimento e inflação (Posicionamento).** Crescimento: IBC-Br (média de 3 meses sobre 1 ano antes) contra 3
  meses atrás. Inflação: média dos 7 núcleos do IPCA em 12 meses contra 3 meses atrás. Quatro quadrantes (relógio de
  investimento, Merrill Lynch 2004). Retornos mensais com o regime de 3 meses antes: o IBC-Br do mês m sai em meados de m+2, então m+3 é o primeiro mês
  inteiro com ele. O IBC-Br é o de hoje, já revisado. A frase que diz a melhor e a pior classe usa só os meses em que todas têm dado. Anualizados,
  e excesso sobre o CDI. Classes: CDI, IMA-B, IMA-B 5, IRF-M, IDA-DI, IDA-IPCA, Ibovespa, dólar (PTAX) e índice 80/20.
  Regimes com menos de 12 meses não entram. Poucos ciclos: é referência, não regra de alocação.

## Curva e ferramentas de renda fixa (página Juros, etapa 03)

Cálculos em `scripts/contas/renda_fixa.py`, testados em `testes/test_renda_fixa.py`. Convenção brasileira: taxas ao ano em base de 252 dias úteis, capitalização composta, `du` contado com os feriados nacionais.

**Fator e taxa.** Em palavras: quanto R$ 1 vira até o vencimento. Fórmula: `fator = (1 + taxa)^(du/252)`. O contrato de DI1 vale R$ 100.000 no vencimento, então `PU = 100.000 / fator`. DV01 é quanto o PU muda quando a taxa sobe 0,01 ponto: `DV01 ≈ PU × (du/252) / (1 + taxa) × 0,0001`.

**Vértices constantes (interpolação flat-forward).** Em palavras: entre dois contratos, supõe-se que o juro de cada dia é o mesmo. Fórmula: o logaritmo do fator varia em linha reta com os dias úteis entre os dois vencimentos; a taxa no vértice sai do fator. Não há extrapolação além do último contrato.

**Taxa a termo.** O juro implícito entre duas datas: `termo = [fator(du2) / fator(du1)]^(252/(du2−du1)) − 1`.

**Nelson-Siegel e Svensson (NSS).** Em palavras: uma curva suave com poucos parâmetros (nível, inclinação e uma ou duas "barrigas"). Fórmula NS: `y(t) = b0 + b1·(1−e^(−t/τ))/(t/τ) + b2·[(1−e^(−t/τ))/(t/τ) − e^(−t/τ)]`; o Svensson soma um segundo termo de curvatura com `τ2`. Os τ são procurados numa grade e os b por mínimos quadrados. O erro médio (em bps) aparece na página. Referências: Nelson e Siegel (1987), Svensson (1994).

**Movimentos e regimes.** Variação em bps de cada vértice por janela. Com o vértice de 1 ano como curto e o de 10 anos como longo: queda nos dois com o curto caindo mais é bull steepening; alta com o longo subindo mais é bear steepening; e assim por diante. Movimentos menores que o limiar (5 bps) contam como estáveis; diferenças pequenas entre curto e longo, como paralelos. É uma descrição do formato, não uma explicação de causa.

**Percentil, z-score, volatilidade e PCA.** Percentil e z-score contra os últimos 10 anos do próprio vértice. Volatilidade: desvio-padrão das variações diárias em bps nos últimos 3 e 12 meses, anualizado por √252. PCA: componentes principais das variações diárias dos vértices nos últimos 3 anos; os três primeiros costumam ser lidos como nível, inclinação e curvatura (Litterman e Scheinkman, 1991).

**Selic implícita.** Em palavras: qual trajetória do CDI, mudando só nas datas do Copom, melhor reproduz as taxas dos contratos de DI1. Fórmula: o CDI é constante entre a vigência de uma decisão (dia útil seguinte à reunião) e a próxima; os níveis saem de mínimos quadrados ponderados pelos contratos em aberto, com uma penalidade de suavização (λ = 10) sobre saltos entre reuniões. Selic = CDI + diferença CDI–Selic observada. O controle de prêmio subtrai `prêmio × anos` para mostrar a trajetória sem um prêmio hipotético. Não é previsão nem probabilidade das decisões.

**Curva real.** Os parâmetros de Svensson são ajustados aos preços das NTN-B (fluxos de cupom de 6% a.a. em base semestral), minimizando o erro de preço ponderado pela duration. Vértices e termos reais saem da curva ajustada. Os parâmetros de cada data ficam guardados em `dados/anbima/curva_real_ajustes.csv` com uma chave das taxas usadas: se a ANBIMA corrigir uma taxa do dia, a curva daquela data é ajustada de novo.

**Inflação implícita.** `(1 + nominal) / (1 + real) − 1` no mesmo prazo. Inclui expectativa, prêmio de risco de inflação e efeitos de liquidez; a página não separa essas partes. O Focus no mesmo prazo usa a mediana de 12 meses no primeiro ano e as medianas anuais depois, proporcionais aos dias de cada ano.

**Duration, convexidade e choques.** Duration de Macaulay = média dos prazos ponderada pelo valor presente dos fluxos; modificada = Macaulay / (1 + taxa). Aproximação de preço: `ΔP/P ≈ −Dmod·Δy + ½·Conv·Δy²`. Os choques comparam esse valor com o preço recalculado exatamente.

**Carry e roll-down.** Retorno em um horizonte se a curva ficar parada: o título "anda" para um prazo menor e é remarcado à taxa daquele prazo. Ponto de equilíbrio: alta de taxa que zera o ganho sobre o CDI no período.

## Visão geral do mercado (página inicial)

O que mede: onde estão os principais preços e taxas, quanto andaram e se o nível é comum ou raro na própria história. Por que importa: num só lugar a pessoa vê o que mexeu e decide onde aprofundar. Como interpretar: variação em bps para taxas, % para preços e pontos para índices de nível (VIX, NFCI); o percentil diz em que parte dos últimos 10 anos o valor está (90 quer dizer acima de 90% das observações). Limitações: percentil alto não é sinal de que vai cair; a série do Brent e do ouro vem de contratos futuros e pode pular na troca de vencimento; os spreads ICE BofA só têm 3 anos no FRED e ficam fora dos extremos; o consenso do calendário vem da fonte e às vezes traz unidade diferente do resultado.

**Botão “Entenda este indicador” no painel do gráfico.** Cada indicador do monitor tem um texto “O que mede” (`config/visao_geral.json`, campo `mede`) e uma leitura do número de agora, montada em `scripts/contas/visao_geral.py` (`leitura`) só com os dados do dia e regras fixas: inflação e expectativas contra a meta e a faixa de `config/metas_inflacao.json`; Selic e CDI com o juro real olhando para trás, (1 + juro) ÷ (1 + IPCA em 12 meses) − 1; DI contra a Selic (até 0,25 ponto, “perto”); Treasury de 2 anos contra o teto do Fed e de 10 anos contra a de 2; VIX dividido por √12 como oscilação esperada em um mês; spreads qualificados só abaixo do percentil 25 ou acima do 75, dizendo quantos anos de histórico há; NFCI pelo sinal (zero é a média desde 1971, segundo o Fed de Chicago) e pelo percentil. Nenhuma leitura é previsão.

- Variações: último dado contra o último dado disponível até a data de referência (dia anterior, 7 dias antes, um mês antes, 31/12 do ano anterior), com folga de 7, 7, 10 e 40 dias. Sem referência dentro da folga, a célula fica vazia.
- Percentil: posição do último valor entre as observações dos últimos 10 anos, empates contando metade; exige 20 observações.
- Movimento fora do comum: variação do dia dividida pelo desvio-padrão das 252 variações anteriores; aparece a partir de 2.
- Mapa de calor: variação da janela dividida pelo desvio-padrão de uma variação de um passo vezes a raiz do número de passos.
- Revisões do Focus: mediana de hoje contra a de 4 semanas antes, para o ano corrente e o seguinte; limiares de 0,10 p.p. (IPCA, PIB), 0,25 p.p. (Selic) e R$ 0,05 (câmbio).
- Extremos históricos: mesma conta de percentil, na janela de 5 (padrão) ou 10 anos, escolhida na própria seção. Ficam fora as expectativas e as séries com menos de 5 anos.
- Tudo está em `config/visao_geral.json` e é calculado por `scripts/contas/visao_geral.py`, testado em `testes/test_visao_geral.py`.

**Setas no painel dos Números do dia.** Cada vencimento ou prazo tem valor, variações e histórico próprios, gerados por `scripts/contas/numeros_vertices.py` em `numeros_vertices.json`, que a página busca só quando o painel abre. DI: contratos de janeiro, com a taxa de ajuste do próprio contrato. DAP: um vencimento por ano, o de mais contratos em aberto entre os que tiveram em média ao menos 10 negócios nos últimos 20 pregões. NTN-B: prazo constante (2 a 30 anos, interpolação linear por dias úteis entre as taxas indicativas da ANBIMA, desde 2015, a mesma conta do número de 10 anos) ou cada título. Dólar: ajuste de cada contrato futuro (`dados/b3/ajustes_dol.csv`, desde 16/11/2021), em reais por dólar, com os negócios do último pregão. Treasuries: 3 meses a 30 anos (FRED, DGS). Contratos longos com poucos negócios têm preço de ajuste calculado pela bolsa e devem ser lidos com cuidado.

## Política monetária (página Brasil, etapa 04)

Cálculos em `scripts/contas/politica_monetaria.py`, testados em `testes/test_politica_monetaria.py`. Regras ajustáveis em `config/politica_monetaria.json`.

**Juro real ex-ante.** Em palavras: o juro da Selic descontada a inflação que o mercado espera para os próximos 12 meses. Fórmula: `(1 + Selic meta) / (1 + IPCA esperado 12 meses no Focus) − 1`. O ex-post usa o IPCA realizado em 12 meses. É uma medida aproximada: o prazo da Selic é de um dia e o da expectativa é de um ano.

**Juro neutro.** Não é observável. A página mostra duas coisas, sem escolher uma: o juro real implícito no Focus de longo prazo (Selic esperada para daqui a 3 anos descontada do IPCA esperado no mesmo ano), que é uma referência de mercado e não uma estimativa de modelo, e as estimativas de referência publicadas listadas em `config/juro_neutro.json`, com a fonte.

**Liquidez e crédito.** Valores nominais. Variação em 12 meses só onde existe o mesmo mês do ano anterior; meses sem par ficam vazios, nunca zero. Concessões somadas em 12 meses para tirar a sazonalidade.

**Revisões e desancoragem do Focus.** Revisão = mediana de hoje menos a mediana de 1, 4 e 13 semanas antes, no mesmo ano-calendário. Desancoragem = mediana do IPCA de 1 e 2 anos à frente menos a meta do ano. O limiar de 0,5 ponto é didático, para destacar o gráfico; não é um critério oficial do BC.

**Focus contra a curva.** A Selic esperada por reunião no Focus é comparada com a Selic implícita nos contratos de DI1 (método da etapa 03). A diferença mistura expectativa e prêmio de risco; a página não separa os dois.

**Ciclos.** Um ciclo de alta começa na primeira alta depois de um corte (ou de nenhum ciclo) e termina antes do primeiro corte; o de corte, ao contrário. Manutenções não encerram o ciclo. As decisões antigas sem Selic no `copom.csv` usam a meta do SGS 432 no primeiro dia depois da reunião (até 10 dias).

**Tom da comunicação.** Em palavras: quantas palavras e expressões de aperto e de afrouxamento aparecem no texto. Fórmula: `tom = (aperto − afrouxamento) / (aperto + afrouxamento)`, de −1 (só afrouxamento) a +1 (só aperto); sem nenhuma palavra da lista, fica vazio. A lista está na configuração e na página. É uma contagem: não entende negação nem contexto. Ideia próxima de Loughran e McDonald (2011), com lista própria em português.

**Comparação de textos.** Os textos são quebrados em frases e comparados com o algoritmo de sequência mais longa em comum (`difflib` do Python). Frases iguais, alteradas (com as palavras tiradas e incluídas marcadas), novas e removidas. A semelhança é a razão de `difflib` entre os dois textos inteiros.

**Decisão contra o precificado.** Precificado = Selic implícita para a reunião na curva de DI1 do próprio dia da reunião (a taxa de ajuste da B3 é fixada à tarde, antes do anúncio à noite), sem suavização, menos a Selic vigente. Surpresa = decisão − precificado, em bps. Reação = variação dos vértices de 1, 2 e 5 anos do dia da decisão para o dia útil seguinte. Descreve o movimento; não isola a decisão de outras notícias do dia.

**Estudo dos ciclos passados.** Para cada ciclo desde 2003 com 3 ou mais decisões, mede-se a variação de taxa e spread do crédito, concessões, IBC-Br, IPCA em 12 meses, inadimplência e câmbio de 6 meses antes a 24 meses depois do início, e a média por direção quando há 2 ou mais ciclos. É um estudo de eventos descritivo: outros fatores mudaram ao mesmo tempo, então não mede efeito causal da Selic.

**Regra de Taylor.** `i = (1 + r*)·(1 + π) − 1 + φπ·(π − π*) + φy·hiato`, com π o IPCA esperado em 12 meses no Focus, π* o centro da meta do ano, e r*, φπ, φy e a fonte do hiato escolhidos pela pessoa (filtro HP sobre o IBC-Br ou o hiato do Relatório de Política Monetária, quando disponível). Na linha histórica, r* é a hipótese do Banco Central em cada época. Os pesos iniciais de 0,5 são os da proposta original. Taylor (1993). Mostra uma referência; o Copom não segue uma regra fixa. O filtro HP usado no hiato é bilateral: cada mês do passado usa também os meses seguintes, e os últimos meses mudam quando chega dado novo (problema de fim de amostra). Por isso a linha histórica da regra não é o que se calcularia em tempo real naquela data; o hiato do Relatório de Política Monetária, em vigor em cada data, não tem esse problema.

## Dívida pública e simulador (página Fiscal, etapa 05)

Cálculos em `scripts/contas/politica_fiscal.py`, testados em `testes/test_fiscal_divida.py`. Textos, cenários e fontes em `config/politica_fiscal.json`.

**Três medidas.** DBGG e DLSP vêm do BCB em % do PIB (SGS 13762 e 4513). A DPF ÷ PIB é cálculo do site: estoque da DPF do Tesouro ÷ PIB acumulado em 12 meses do BCB (SGS 4382), no mesmo mês. As três medem coisas diferentes e não devem ser somadas nem subtraídas.

**Custo, prazo e vencimentos.** Custo médio do estoque e das emissões, prazo médio e composição são os números publicados no anexo do RMD, sem recálculo. Parcela que vence em 12 meses = soma do anexo 3.3 ÷ soma do estoque por indexador no anexo 2.4, cálculo do site. O quadro Qualidade da dívida usa estes mesmos números desde 16/12/2026; as colunas de prazo e vencimentos de `dados/fiscal/dpf.csv` (conta própria título a título, até set/2026) ficam guardadas, mas não aparecem mais no gráfico.

**Rolagem.** Emissões da DPMFi em 12 meses ÷ resgates da DPMFi em 12 meses × 100. Acima de 100%, o Tesouro emitiu mais do que resgatou no período. A reserva de liquidez tem série própria.

**Leilões.** Um leilão = data, título e vencimento. Colocação = quantidade aceita ÷ quantidade ofertada × 100, só da primeira volta. A segunda, em que apenas os dealers compram, à taxa média da primeira, tem oferta própria (até 25% a mais) e coluna à parte; o financeiro soma as duas. Até junho de 2023 a planilha repete a mesma oferta para todos os vencimentos de um leilão conjunto; ela conta uma vez só. Até 21/12/2026 a conta juntava as duas voltas sobre a oferta da primeira, passava de 100% e escondia demanda fraca (NTN-F 2033 de 17/12/2026: 60% na primeira volta aparecia como 85%). Taxa zero publicada sem venda vira vazio. Diferença para o secundário = (taxa de corte − taxa indicativa da ANBIMA do mesmo título no mesmo dia) × 100, em bps; na LFT não se calcula, porque a taxa é ágio ou deságio sobre a Selic. A taxa indicativa é do fim do dia e o leilão é de manhã, então a diferença inclui o movimento do dia.

**Expectativas.** Cada linha mostra a abrangência da própria fonte (setor público consolidado, governo central ou governo geral do FMI) e não é convertida de uma para outra. O Prisma publica primário e nominal do governo central em R$ milhões; a conversão para % do PIB é mediana do resultado ÷ mediana do PIB nominal no mesmo envio, uma aproximação do site. Revisões = valor do envio mais recente menos o de envios anteriores, para o mesmo ano.

**Dinâmica da dívida.** Em palavras: a dívida do ano que vem é a de hoje corrigida pelos juros, dividida pelo crescimento nominal do PIB, menos o superávit primário. Fórmula: `d(t+1) = d(t) × (1 + i) ÷ [(1 + g)(1 + π)] − p + ajuste`, com d em % do PIB, i o custo nominal da dívida, g o crescimento real, π a inflação (deflator aproximado pelo IPCA) e p o primário. Primário que estabiliza: `p* = d × (i − γ) ÷ (1 + γ) + ajuste`, com `1 + γ = (1 + g)(1 + π)`. No simulador da página Fiscal, em que o custo, o crescimento e a inflação mudam a cada ano, o número é o primário que, repetido em todos os anos, deixa a dívida no fim do horizonte igual à inicial; com hipóteses constantes, as duas contas dão o mesmo resultado. A decomposição separa a variação em juros, inflação, crescimento, primário e ajuste, e as partes somam a variação total. É a conta usual da análise de sustentabilidade da dívida (Blanchard, 1990, OECD Working Paper 79; FMI, guia de 2013 para países com acesso a mercado).

**Simulador.** A base do Focus reproduz a dívida bruta que o Focus projeta em cada ano: parte da DBGG mais recente, usa o crescimento, a inflação e o primário do Focus no ano e resolve o juro real que leva a dívida de um número ao seguinte, r = (dívida do ano + primário) × (1 + g) ÷ dívida do ano anterior − 1. Os controles mostram a média do período; mexer neles desloca o caminho inteiro. "Juros de hoje mantidos" e "Juro real da NTN-B" usam um juro real igual em todos os anos. Depois do último ano do Focus, vale a média dos três últimos, para o juro mais alto dos primeiros anos não voltar no fim. O choque de juros incide só sobre a parcela da DPF atrelada à Selic (LFT, do anexo 2.4), como aproximação de quanto do custo muda logo. Os cenários otimista e adverso são hipóteses fixas na configuração (por exemplo, custo 1,5 ponto menor e crescimento 0,5 ponto maior), não previsões nem probabilidades. Mexer em qualquer controle marca o cenário como personalizado. A página não marca nenhum nível de dívida como limite: não existe um número que, sozinho, separe dívida sustentável de insustentável.


## Inflação, atividade e trabalho (página Atividade, etapa 06)

Cálculos em `scripts/contas/economia_painel.py`, coleta em `scripts/coleta/economia_real.py`, testes em `testes/test_economia_real.py`. Textos, notas, limitações e fontes em `config/economia_real.json`.

**Taxas.** Inflação em 12 meses = produto de (1 + variação mensal ÷ 100) nos últimos 12 meses, menos 1. Nunca soma de taxas. A média de 3 meses anualizada = [(1 + m1)(1 + m2)(1 + m3)]^4 − 1, sobre as variações mensais já sem a sazonalidade.

**Ajuste sazonal do site.** Aditivo e feito só com o passado: no mês t, o fator do mês do calendário é a média da série nesse mês nos 8 anos anteriores a t menos a média das doze médias mensais da mesma janela. Pede pelo menos 5 anos e os 12 meses presentes na janela; sem isso, o mês fica vazio. Não é o X-13 do IBGE: serve para ler o ritmo recente sem usar informação do futuro. PIB, IBC-Br, PIM, PMC, PMS e concessões já vêm dessazonalizados pela fonte e não passam por esse ajuste.

**Contribuições.** Contribuição do grupo = variação do grupo no mês × peso do grupo no mês ÷ 100, em pontos percentuais, com os pesos que o IBGE publica (tabelas 1419 até 2019 e 7060 desde 2020). A soma das nove contribuições bate com o índice geral, com diferença de arredondamento (o teste aceita até 0,06 p.p.).

**Difusão, núcleos e categorias.** Números publicados pelo BCB no SGS, sem recálculo. A média dos núcleos é a média simples dos sete.

**Sazonalidade.** Para cada mês do calendário, a média do IPCA nesse mês nos 10 anos que terminam um ano antes do último dado, ao lado do valor do ano anterior e do ano corrente, para comparar o dado mais recente com o que é comum na época.

**Divulgações.** A leitura é feita por regras fixas sobre os números (comparação com o mês ou trimestre anterior, com a média histórica e com a meta, percentil no histórico). As implicações para a política monetária são as relações usuais da literatura, ditas como possibilidade, não como previsão.

**Carga de energia.** Média mensal da carga diária do SIN, somando os quatro subsistemas e só nos dias em que os quatro estão no arquivo do ONS. O mês corrente é parcial; a coluna `dias` diz quantos dias entraram.

**PNAD.** Desocupação, rendimento e massa do SGS e do SIDRA. Subutilização = (desocupados + subocupados por insuficiência de horas + força de trabalho potencial) ÷ força de trabalho ampliada × 100 (tabela 6438). Participação e informalidade são trimestrais (tabelas 6461 e 8529). **Caged:** saldo do mês = variação do estoque de empregos formais do SGS 28763; a média de 3 meses suaviza o ruído.

**Confiança.** Cinco pesquisas: consumidor da Fecomercio SP (SGS 4393; antes a página o chamava só de "confiança do consumidor"), ICF e ICEC da CNC (versões com ajuste sazonal), ICEI da CNI e confiança da construção da FGV IBRE, as quatro últimas pelo Ipeadata. Cada instituição tem sua escala e sua linha neutra (50 no ICEI; 100 no ICF e no ICEC), mostradas na tabela como a fonte publica. Para comparar no mesmo gráfico, cada série é padronizada: (valor − média) ÷ desvio-padrão, com média e desvio de todo o período desde jan/2013, início comum às cinco. Não é previsão nem medida de probabilidade; a média e o desvio mudam um pouco a cada mês novo.

**Combustíveis (ANP).** Vendas das distribuidoras em m³ por estado, mês e produto, somadas pelo site para o Brasil. Um mês só entra se trouxer as 27 unidades da federação para o produto, para um mês parcial não parecer queda. Ciclo Otto = gasolina C + etanol hidratado, soma simples de volumes, sem equivalência energética. A variação compara a soma dos últimos 3 meses com a soma dos mesmos 3 meses do ano anterior, o que tira a sazonalidade sem modelo.

**Nowcast do IPCA.** Três modelos para o mês ainda não divulgado: (1) sazonal, média do mesmo mês nos 5 anos anteriores; (2) ponte com o IPCA-15, regressão do IPCA no IPCA-15 do mesmo mês estimada só com meses anteriores ao alvo, desde 2001, usada quando o IPCA-15 do mês já saiu; (3) Focus, mediana do IPCA do mês na última pesquisa até quatro dias depois do fim do mês, antes da divulgação do IBGE.

**Nowcast do PIB.** Variação do PIB com ajuste contra o trimestre anterior. Os indicadores mensais viram médias trimestrais e variação contra o trimestre anterior; no trimestre corrente, os meses que faltam repetem o último valor de cada índice, e a página diz quantos meses já saíram. Modelos: AR(1) do próprio PIB; ponte com o IBC-Br; ponte com PIM, PMC e PMS; fator comum (primeiro componente principal dos quatro indicadores padronizados com dados até o alvo); U-MIDAS (as três variações mensais do IBC-Br no trimestre como regressores, sem restrição de pesos, Foroni, Marcellino e Schumacher, 2015). Todas as regressões por mínimos quadrados com pelo menos 16 trimestres anteriores ao alvo.

**Avaliação fora da amostra.** Para cada mês desde 2012 (IPCA) e cada trimestre desde 2014 (PIB), cada modelo é reestimado só com dados anteriores ao alvo e a previsão é comparada com o realizado: RMSE, MAE e viés. O IPCA também é comparado na amostra comum aos três modelos, e o PIB também sem 2020. É uma avaliação em pseudo tempo real: usa as séries como estão hoje, já revisadas, então o erro de quem prevê na hora tende a ser um pouco maior. O modelo de fatores dinâmicos (DFM, Giannone, Reichlin e Small, 2008) foi avaliado e adiado, porque só faz sentido com vintages reais e mais séries mensais.

**Versões guardadas.** O nowcast corrente de cada modelo é gravado em `dados/economia/nowcasts.csv` com a data do cálculo sempre que muda. Valores que IBGE, BCB ou MDIC revisam em arquivos já gravados vão para `dados/economia/revisoes.csv` com o valor anterior e o novo; os arquivos antigos do repositório guardam as versões pelo histórico do Git.

## Global Macro (página Exterior, etapa 07)

Cálculos em `scripts/contas/global_painel.py`, coleta em `scripts/coleta/global_macro.py`, testes em `testes/test_global_macro.py`. Textos, notas, fontes e referências em `config/global_macro.json`.

**Fed.** Mudanças da meta pelas séries do FRED que só registram os dias de mudança: alvo único (DFEDTAR) até 15/12/2008 e banda (DFEDTARL e DFEDTARU) depois. A mudança é a variação do ponto médio, em pontos-base. SOFR menos Fed funds efetiva em pontos-base, nos dias com as duas taxas.

**Curva.** Médias mensais das taxas diárias. Inflação implícita de 5 e 10 anos e a termo 5 anos daqui a 5 como publicadas pelo Fed de St. Louis; a de 30 anos é DGS30 − DFII30, diferença simples.

**Inflação.** 12 meses = índice ÷ índice de 12 meses antes − 1. Ritmo de 3 meses anualizado = (índice ÷ índice de 3 meses antes)^4 − 1, sobre índices com ajuste sazonal publicados por BLS e BEA.

**Trabalho e atividade.** Vagas por desempregado = JTSJOL ÷ UNEMPLOY no mesmo mês. Consumo real, produção e crédito em variação de 12 meses.

**Dívida e déficit sobre o PIB.** O denominador é a média do PIB nominal anualizado dos últimos 4 trimestres já encerrados na data (o trimestre só passa a valer depois do seu último dia), sem olhar dados futuros. Receitas, despesas e déficit do Monthly Treasury Statement somados em 12 meses; em cada publicação o site pega a linha do mês de referência do ano fiscal corrente.

**Juros da dívida.** Soma de 12 meses dos juros sobre títulos em poder do público (negociáveis e não negociáveis), dividida pelas receitas de 12 meses e pelo PIB.

**Leilões.** Bid-to-cover = propostas ÷ aceito; indiretos e dealers em % do valor competitivo aceito. Cada leilão é comparado com a média dos 6 leilões anteriores do mesmo título (mínimo de 3), só com dados passados. Reaberturas vão para o prazo de emissão mais próximo entre 2, 3, 5, 7, 10, 20 e 30 anos. Se o último resultado tiver mais de 10 dias (o maior intervalo entre leilões desde 2000 é de 8), a página avisa e não conclui sobre a demanda.

**Mapas entre países.** A última coluna é o mês mais recente da maioria dos países. Quem não tem esse mês mostra o último que publicou, em cinza e com o mês escrito, sem cor. Nos EUA, os meses depois do último do BIS saem do CPI sem ajuste sazonal (FRED CPIAUCNS): índice do mês ÷ índice do mesmo mês um ano antes; sem um dos dois, não há número.

**Estrangeiros.** Tabela 5 do TIC sem agregados. Participação = estoque com estrangeiros (FDHBFIN) ÷ dívida em poder do público no último dia do trimestre.

**Comparação entre economias.** Último valor de cada fonte para cada país, com a data. Juro real ex-post = (1 + juro básico, BIS) ÷ (1 + inflação ao consumidor em 12 meses, a mesma do mapa da inflação) − 1, no mesmo mês. Produção industrial: variação de 12 meses da OCDE; no Chile (desde 2023) e no México, que a OCDE só publica em índice, a conta é índice do mês ÷ índice de um ano antes; no Brasil, a mesma conta com a PIM do IBGE. Moedas: dólares por unidade de moeda local, jan/2020 = 100. A cor de cada célula é a posição do país entre os que têm dado na coluna (0 = menor, 1 = maior), sem juízo de bom ou ruim. Célula sem dado fica vazia; nada é preenchido com outra fonte, zero ou valor anterior. O desemprego do Brasil vem da PNAD Contínua (SGS 24369), que não é harmonizada com a da OCDE.

## Liquidez global (página Exterior, etapa 08)

Cálculos em `scripts/contas/liquidez_painel.py`, coleta em `scripts/coleta/liquidez.py`, testes em `testes/test_liquidez.py`. Textos, notas, diagrama, fontes e referências em `config/liquidez.json`.

**Liquidez líquida do Fed (proxy).** Liquidez líquida = ativos totais (WALCL) − conta do Tesouro no Fed (WTREGEN) − reverse repo overnight (RRPONTSYD), em US$ bilhões, às quartas-feiras. A série WTREGEN é a média da semana encerrada na quarta, não o saldo do dia. O reverse repo é diário: vale o da quarta ou, em feriado, o último dia útil antes dela (até 4 dias), nunca um dia posterior. É uma proxy: não inclui outros passivos do Fed, linhas de swap nem a liquidez criada por bancos e mercados, e a página não a trata como determinante do preço dos ativos. Ritmo do balanço = variação de Treasuries + MBS em 4 semanas.

**Bancos centrais pelo mundo.** Soma dos ativos de Fed, BCE, Banco do Japão, Banco do Povo da China, Banco da Inglaterra e Banco Nacional Suíço em US$ (BIS). Câmbio implícito de cada mês = ativos em moeda local ÷ ativos em US$; soma a câmbio fixo = Σ ativos em moeda local ÷ câmbio implícito de dezembro de 2019. A diferença entre as duas somas é o efeito do câmbio. O Brasil aparece na tabela e fica fora da soma. Variações de 12 meses em dólar e em moeda local.

**Percentis.** Participação dos valores da janela (10 anos; 3 anos para os spreads da ICE BofA, que o FRED só mantém por 3 anos) menores ou iguais ao último valor, × 100. Exige pelo menos 20 observações. Variações de 1 e 12 meses são absolutas (diferença) para taxas e índices e percentuais para preços.

**Fluxos.** Somas móveis de 12 meses das séries mensais do balanço de pagamentos (SGS 22885, 22924 e 22927) e do fluxo cambial financeiro (SGS 13970, sem o mês corrente, que é parcial). Saldo de estrangeiros na B3 somado em 30 dias, 3 meses e 12 meses. As medidas não batem entre si por natureza e a página não as combina.

**Juro de 10 anos do Brasil.** Na comparação entre economias, vem da curva prefixada da ANBIMA. A série da OCDE para o Brasil é a TJLP, e por isso o país fica fora do gráfico histórico desse indicador.

**COT.** Posição líquida = comprados − vendidos da categoria mais especulativa: gestores de recursos (managed money) no relatório desagregado e fundos alavancados no de futuros financeiros. Também em % da posição em aberto. Percentis de 3 e 10 anos e índice COT de 3 anos = (atual − mínimo de 156 semanas) ÷ (máximo − mínimo) × 100. Desde 16/12/2026 a CFTC publica duas vezes por semana: a variação compara com a posição de cerca de 7 dias antes, e os percentis usam a última data de cada semana. Em Treasuries, a posição vendida dos fundos alavancados reflete em boa parte operações de base e a página diz isso.

**Commodities.** Preço médio mensal do Banco Mundial em US$ nominais, variação de 1 e 12 meses pelo calendário (mesmo mês) e percentil de 10 anos. Último preço diário à vista da EIA para Brent, WTI e Henry Hub, ao lado.

**Estoques.** Para cada semana do ano (1 a 52), mínimo, máximo e média dos 5 anos anteriores, comparados com o ano atual e o anterior. Diferença contra a média = estoque ÷ média − 1.

**Curvas futuras.** Inclinação de 4 meses = 4º contrato ÷ 1º − 1; inclinação de 12 meses = contrato do mesmo mês do ano seguinte ÷ 1º − 1. Positiva = contango; negativa = backwardation; entre −0,5% e 0,5%, "quase plana". A curva atual vem do Yahoo (fonte não oficial), com preços de até 7 dias antes do mais recente; o histórico semanal da EIA (2005 a abril de 2024) aparece separado e as duas séries não são emendadas.

**Oferta e demanda (USDA).** Soma dos países publicados para cada atributo e safra; estoque/uso = estoque final ÷ consumo doméstico total × 100; participação do Brasil = Brasil ÷ mundo × 100. As safras recentes são projeções.

**Correlações.** Correlação de Pearson entre variações em 12 meses, mensais, desde 2007: preço em reais (US$ × PTAX média do mês) contra o IPCA de alimentação no domicílio (SGS 27864) no mesmo mês e 3 e 6 meses depois; preço em US$ contra a variação do dólar contra o real. Variações de 12 meses sobrepostas inflam a correlação; a página não a usa para medir repasse nem causalidade.

**Diagrama de transmissão.** Ligações qualitativas, com o sinal num aperto externo e a condição em que valem, documentadas em `config/liquidez.json`. Não é um modelo estimado.

## Crédito privado (página Juros, etapa 09)

Cálculos em `scripts/contas/credito_privado_painel.py`, coleta em `scripts/coleta/credito_privado.py`, testes em `testes/test_credito_privado.py`. Textos, notas, temas, fontes e referências em `config/credito_privado.json`.

**Spread no mercado secundário.** Para cada debênture do arquivo diário da ANBIMA: debêntures em IPCA, spread (bps) = (taxa indicativa − taxa indicativa da NTN-B que a ANBIMA indica como referência do papel, na mesma data) × 100; debêntures DI+, a sobretaxa indicativa ao DI em % a.a. Debêntures em % do DI, prefixadas e IGP-M ficam fora dos spreads. Duration em anos = duration da ANBIMA em dias úteis ÷ 252. Campos "--" e "N/D" ficam vazios, nunca zero. Faixas de duration: até 2, 2 a 4, 4 a 6, 6 a 8 e acima de 8 anos; a tabela mostra percentil 25, mediana e percentil 75. É spread nominal sobre um título de prazo próximo, não spread zero-cupom nem ajustado por opções; as curvas zero-cupom por rating continuam na aba Curvas de crédito ANBIMA.

**Histórico dos spreads.** Mediana diária dos spreads de todas as debêntures da ANBIMA e das que estão na carteira do IDA-GERAL (casadas pelo código), desde o início da coleta. A ANBIMA só mantém os dias mais recentes no site, então o histórico cresce um dia por vez.

**Prêmio do crédito sobre o título público.** Retorno em 12 meses do IDA-IPCA menos o do IMA-B (ANBIMA), com o último número-índice de cada mês, em p.p.; percentil desde 2010. Mistura o spread recebido com ganhos e perdas de preço e com a diferença de duration entre os índices.

**Emissões primárias.** Base de ofertas da CVM: Instruções 400 e 476 (até 2022, tipo de ativo debêntures, CRI, CRA, notas comerciais e promissórias, ofertas primárias ou mistas) e Resolução 160 (desde 2023, mesmos instrumentos, situação "Oferta Encerrada" ou "Registro Concedido"). Data = data de registro (ou início, ou encerramento, nessa ordem). Somas mensais e móveis de 12 meses em R$ bilhões; variação contra os 12 meses anteriores; participação de ofertas classificadas como sustentáveis pelo emissor sobre o valor da Resolução 160 nos últimos 12 meses. Debêntures incentivadas (Lei 12.431): a CVM deixou de preencher o campo em mar/2026, então a participação usa os 12 meses até o último mês com o campo preenchido em pelo menos 90% do valor, e a página diz qual. Maiores emissores agrupados por CNPJ, com o nome mais recente.

**Estoque, concentração e vencimentos.** Carteira teórica do IDA-GERAL no último dia: soma do valor de mercado por indexador, por emissor (nome informado pela ANBIMA) e por ano de vencimento; HHI = Σ (participação de cada emissor em %)², de 0 a 10.000; setor pelo nome normalizado (maiúsculas, sem acento e sem sufixos societários) casado com o cadastro de companhias abertas da CVM; os maiores que a ANBIMA escreve com sigla, nome antigo ou abreviado são casados pelo CNPJ da tabela `apelidos_emissores` (`config/credito_privado.json`), que também liga o emissor à DFP. Monitor de refinanciamento: debêntures do IDA com vencimento final nos próximos 24 meses (amortizações intermediárias não entram). Monitor de desconto: debêntures da ANBIMA com % do PU par abaixo de 90.

**Indicadores dos emissores.** DFP consolidada da CVM do exercício mais recente, versão mais recente, último exercício, valores em R$ (contas em milhares multiplicadas por 1.000). Dívida bruta = empréstimos e financiamentos de curto (2.01.04) e longo prazo (2.02.01); dívida líquida = dívida bruta − caixa (1.01.01) − aplicações financeiras (1.01.02); dívida líquida / PL (2.03), dívida líquida / EBIT (3.05) e cobertura = EBIT ÷ despesas financeiras (3.06.02, em módulo). Razões só com denominador positivo. Setores financeiros ficam fora. Debêntures emitidas por SPEs e companhias fechadas não têm DFP na CVM.

**Exterior.** OAS dos índices ICE BofA (FRED), em p.p. sobre Treasuries, com percentil desde o início da série gratuita (três anos); curva por prazo do grau de investimento com o valor de hoje e o de um ano antes; Moody's: médias mensais de Baa − Aaa e de Baa − Treasury de 10 anos desde 1986; SLOOS: saldo líquido de bancos que apertaram as condições para empresas, trimestral.

**Ciclo no Brasil.** Mensal: inadimplência das empresas (SGS 21083), Selic meta (432, fim do mês), IBC-Br em 12 meses (24364) e prêmio do IDA-DI sobre o CDI em 12 meses. Correlação de Pearson entre os níveis ou as variações em 12 meses indicados em cada linha da tabela; exige 36 meses. Correlação não é causa e muda entre ciclos.

**Spread médio em DI+ e incentivadas.** Debêntures da carteira do IDA-GERAL, dia a dia. DI+: a taxa indicativa. IPCA (tratadas como incentivadas): taxa indicativa menos a da NTN-B de referência, em bps. Em cada grupo, média ponderada pelo valor de mercado, sem os papéis abaixo do percentil 2,5 e acima do 97,5 do spread; grupo com menos de 20 papéis fica vazio. Diferencial (p.p.) = DI+ − IPCA ÷ 100. Variação mensal entre o último dado de um mês e o do mês anterior, em bps. A página informa quanto do valor do IDA-IPCA é IDA-IPCA Infraestrutura, porque o restante não tem o benefício da Lei 12.431. Papel que a ANBIMA deixa de precificar vem na carteira com taxa e duration zero e é tratado como ausente. A composição muda a média.

**Índices de debêntures e prêmio das incentivadas.** Retornos e duration dos índices IDA direto do quadro resumo da ANBIMA. No prêmio em 12 meses sobre o IMA-B há também a linha do IDA-IPCA Infraestrutura, com o mesmo cálculo do IDA-IPCA.

**Carteira dos fundos (CVM, CDA).** `scripts/coleta/fundos_carteira.py` soma, por mês, o valor de mercado por tipo de aplicação e de ativo e o patrimônio líquido dos fundos, sem os fundos de participações (FIP): a maioria deles só entrega a carteira no fim do trimestre, e as empresas fechadas apareciam como ações só nesses meses. Participação = posições da classe ÷ (PL somado − cotas de outros fundos de investimento) × 100; cotas de FIDC, FIP e FII não são descontadas, porque esses fundos não estão no PL somado. Crédito corporativo: debêntures, notas comerciais e promissórias; crédito bancário: CDB, RDB, DPGE, letras financeiras e a categoria de depósitos a prazo (sem letras imobiliárias e do agronegócio); ações: ações (inclusive as cedidas em empréstimo) e certificados de depósito como units; BDR fica fora. Passivos e posições vendidas ficam fora. A classificação está em `classe_ativo` (`scripts/contas/credito_privado_painel.py`).

**Captação dos fundos de crédito.** `scripts/coleta/fluxo_credito.py`: informe diário da CVM, classes que não investem em cotas, agrupadas pelo nome ("crédito privado"; "infra" ou "incentivado", exceto classe de ações). Soma mensal de captação e resgate; PL e número de fundos do último dia. Os dias finais com menos de 95% dos fundos do grupo ficam fora até a CVM completar o informe. Fundo sem cadastro atual não entra.

**FIDC.** `scripts/coleta/fidc.py`: informe mensal da CVM, soma de todos os fundos. PL = TAB_IV_A_VL_PL; direitos creditórios = TAB_I2A_VL_DIRCRED_RISCO + TAB_I2B_VL_DIRCRED_SEM_RISCO; vencidos e não pagos = TAB_I2A3_VL_CRED_INAD + TAB_I2B3_VL_CRED_INAD; setor do lastro = tabela II. Valor acima de R$ 500 bilhões num só fundo é tratado como erro de preenchimento e fica vazio. O mês em que entregaram menos de 90% dos fundos do anterior não aparece. Até outubro de 2019 o informe não tem a coluna TAB_I2B3, e o atraso soma só TAB_I2A3. Janeiro de 2026 está ausente porque o arquivo da CVM veio sem as tabelas I, II e IV. A declaração de um fundo em maio de 2016 (R$ 101,6 bilhões num fundo de R$ 30 milhões) fica de fora por erro de preenchimento.

**Percentis.** Participação dos valores da série menores que o último, mais metade dos iguais, × 100. Exige pelo menos 20 observações.

**Simulador de perda esperada.** Perda esperada = PD × LGD × EAD; spread que só cobre a perda esperada ≈ PD × LGD (em taxa contínua, −ln(1 − PD × LGD)). Perda da carteira no quantil q pelo modelo de um fator de Vasicek com N emissores iguais: dado o fator comum z, cada um quebra com probabilidade p(z) = Φ((Φ⁻¹(PD) + √ρ · z) ÷ √(1 − ρ)) e o número de quebras é binomial(N, p(z)); a distribuição é a média sobre z normal, por integração numérica, e a perda é LGD × quebras ÷ N; Φ⁻¹ pela aproximação de Acklam e Φ pela de Abramowitz e Stegun (26.2.17). Todos os parâmetros são escolhidos pelo usuário; o site não estima PD de nenhuma empresa.

## Indicadores próprios (página Brasil, etapa 10)

Cálculos em `scripts/contas/indicadores_proprios.py` (só numpy e pandas), parâmetros, componentes, versões, textos e referências em `config/indicadores_proprios.json`, testes em `testes/test_indicadores_proprios.py`, valores publicados em `dados/indicadores/publicados.csv`. Aba "Indicadores próprios" em `brasil.html#indicadores`. Versão da biblioteca: 1.0.

**Padronização sem olhar o futuro.** Cada componente vira z-score com a média e o desvio-padrão dos valores até a própria data (janela expandida): z(t) = (x(t) − média(x até t)) ÷ desvio(x até t). Mínimo de 36 meses (156 semanas na aversão ao risco); antes disso o componente fica vazio. O sinal é ajustado para que valor positivo signifique aperto, estresse, surpresa positiva ou pressão, conforme o índice. Assim o valor de uma data não muda quando entram dados posteriores, a não ser que a própria série de origem seja revisada.

**Composição.** Índice = Σ wᵢ zᵢ ÷ Σ wᵢ, somando só os componentes disponíveis no mês, com pesos iguais na versão 1.0. Abaixo do mínimo de componentes do índice (4 no ICF-BR e na pressão inflacionária, 3 no fiscal e na aversão ao risco) o mês fica vazio, nunca zero. A contribuição de cada componente é wᵢ zᵢ ÷ Σ wᵢ e as contribuições somam o índice. O mês em curso usa os dados disponíveis e é marcado como tal. A variação em 3 meses citada nos textos usa só os componentes que existem nos dois meses, porque no mês em curso alguns ainda não saíram.

**Sensibilidade aos pesos.** 1.000 conjuntos de pesos sorteados de uma Dirichlet(1, …, 1) (semente fixa); a faixa mostra os percentis 10 e 90 dos índices resultantes em cada data, e o texto informa quantos sorteios dão o mesmo sinal no último mês completo.

**Componentes principais.** Variante do ICF-BR (versão 1.1, de 18/12/2026): primeiro componente principal da matriz de correlação dos meses completos até cada data (mínimo de 60 meses). O sinal segue o primeiro componente da lista (juro real ex-ante: subir = condições mais apertadas); se a carga dele for quase zero, segue o sinal do mês anterior. As cargas são divididas pela soma dos seus valores absolutos, de modo que a escala não explode quando cargas positivas e negativas se cancelam. Na versão 1.0 o sinal vinha da soma das cargas e a divisão era pela soma simples: com uma soma perto de zero, o índice chegou a cerca de −120 no início de 2023. As cargas no fim de cada ano ficam registradas.

**Validação fora da amostra.** Em cada mês t, regressão por mínimos quadrados estimada só com os pares cujo alvo já estava divulgado em t (alvo de t − h − defasagem de divulgação ou antes), prevendo o alvo de t + h. Referência: constante mais a última variação conhecida do próprio alvo; modelo: referência mais o índice. Saídas: RMSE dos dois, razão modelo ÷ referência (abaixo de 1 = o índice ajudou) e estatística t do teste de Clark e West (2007) com erro-padrão de Newey-West; exige 24 previsões. Alvos: ICF-BR, crescimento do IBC-Br (média de 3 meses sobre um ano antes) 6 meses à frente, defasagem de 2 meses; estresse fiscal, variação da dívida bruta do governo geral (SGS 13762) em 12 meses, defasagem de 2 meses; pressão inflacionária, variação do IPCA em 12 meses nos 6 meses seguintes, defasagem de 1 mês, também contra o passeio aleatório (variação zero). Nesse teste, o componente que só sai depois do mês entra com o atraso de divulgação (`atraso_divulgacao` em `config/indicadores_proprios.json`); o índice da página usa o dado do próprio mês.

**ICF-BR.** Sete componentes mensais: juro real ex-ante ((1 + Selic meta) ÷ (1 + Focus 12 meses) − 1), DI de 2 anos (B3, flat-forward), PTAX em 12 meses, spread médio do crédito (SGS 20783), Ibovespa em 12 meses com sinal trocado e volatilidade realizada de 63 pregões do Ibovespa (Yahoo Finance, fonte não oficial), concessões reais (SGS 20631 deflacionado pelo IPCA) em 12 meses com sinal trocado. Comparação: correlação com o índice semanal de condições financeiras que o site já mostra (média mensal). O Banco Central publica índices de condições financeiras só em boxes do Relatório de Inflação, sem série pública, então a comparação com o índice oficial fica pendente.

**Estresse fiscal.** Revisões de 3 meses da mediana do Focus para dívida líquida, dívida bruta (desde 2018) e primário (sinal trocado) do ano seguinte, sempre com o mesmo ano-alvo; custo médio das emissões da DPMFi em 12 meses (RMD do Tesouro, anexo 4.3) menos a Selic média; juro real da NTN-B de 10 anos; DI de 10 anos menos DI de 1 ano. Não é probabilidade de insolvência ou de default e não define nível sustentável de dívida.

**Surpresas.** Inflação: IPCA divulgado menos a mediana do Focus para o mês (`macro_painel.surpresas`). Atividade (IBC-Br, PIM, PMC e PMS, variação mensal), emprego (diferença anual da desocupação, sinal trocado, e do saldo do Caged) e fiscal (NFSP, SGS 5793, sinal trocado): valor divulgado menos a previsão de um AR(2) reestimado a cada mês só com o passado (mínimo de 36 meses), por falta de consenso público mensal. Cada erro é dividido pelo desvio-padrão dos erros anteriores (mínimo de 24) e cada categoria é a média móvel exponencial com meia-vida de 3 meses das surpresas das suas séries, por mês de referência. Controle de qualidade: correlação entre a surpresa do IPCA contra o modelo e contra o Focus.

**Regimes.** Para Brasil, EUA, China, Alemanha e Japão: atividade = variação em 3 meses do CLI da OCDE; inflação = variação em 3 meses da média móvel de 3 meses da inflação em 12 meses. Quadrantes: Recuperação (atividade ↑, inflação ↓), Aquecimento (↑, ↑), Estagflação (↓, ↑) e Desaceleração (↓, ↓). Variações menores que 0,1 marcam o mês como incerto e não trocam o regime; a troca exige 2 meses seguidos no novo quadrante. Matriz de transição e duração média por regime. Retornos por regime no Brasil (CDI, IMA-B, IRF-M, IMA-B 5, IDA-DI, IDA-IPCA, Ibovespa, dólar e índice 80/20) usam o regime conhecido 2 meses antes, anualizados, com mínimo de 12 meses por célula.

**Aversão ao risco.** Semanal (sexta-feira): VIX, volatilidade de 21 pregões do Ibovespa e da PTAX, Moody's Baa − Treasury de 10 anos. Comparação: correlação com o índice de estresse financeiro do Fed de St. Louis (STLFSI4). Maiores picos com separação mínima entre eles.

**Pressão inflacionária.** Média dos sete núcleos em 3 meses anualizada menos a meta do ano, difusão (média de 3 meses), serviços em 12 meses menos a meta, IC-Br e PTAX em 12 meses, e Focus 12 meses menos a meta do ano seguinte.

**Registro das versões publicadas.** A cada geração da página, os três últimos valores de cada índice são comparados com o último valor registrado para o mesmo indicador, versão e data de referência; só os novos ou alterados (diferença acima de 0,005) entram em `dados/indicadores/publicados.csv`, com a data do cálculo. Nada é apagado.

**Simulador de pesos.** Recalcula no navegador o índice do último mês com os z-scores publicados e os pesos escolhidos pelo leitor. É experimental, não é salvo e não muda os índices oficiais.

**O que não foi implementado.** Modelo probit de recessão (poucos episódios para estimar com segurança; o termômetro de recessão já existe), desancoragem das expectativas (já está na aba Política monetária), liquidez (etapa 08) e divergência entre expectativas e mercado (já está na página Juros, inflação implícita contra o Focus).

## Quant Lab (página Academia, etapa 11)

Contas em `scripts/tela/nucleo_estatistico/` (JavaScript puro, roda no navegador), base de séries montada por `scripts/contas/quantlab.py` em `docs/quantlab.json` (baixada só quando a aba abre), ferramentas, tutoriais, estudos prontos, episódios de estresse e referências em `config/quantlab.json`, tabelas de MacKinnon em `config/quantlab_mackinnon.json` e testes em `testes/test_quantlab.py`, que comparam cada função com NumPy, SciPy e statsmodels (valores de referência em `testes/referencias/quantlab_statsmodels.json`).

**Preparação dos dados.** Cada série é reamostrada para a frequência escolhida pelo último valor válido do período (semana termina na sexta), transformada (nível, logaritmo × 100, variação %, diferença, diferença em pontos-base, variação ou diferença em 12 meses e z-score) e alinhada por data. Nenhum valor ausente é preenchido: cada conta usa só as datas em que todas as séries têm dado. Os 12 meses são contados pela data, não pelo número de observações, e a variação não atravessa meses sem dado. Séries mensais obrigam a frequência mensal. A transformação automática usa logaritmo para preços e índices, diferença em pontos-base para taxas em % a.a. e diferença para os demais níveis.

**Regressão.** Mínimos quadrados ordinários com constante; erro-padrão clássico ou de Newey-West com núcleo de Bartlett e defasagem ⌊4(n/100)^(2/9)⌋; R², R² ajustado, teste F, Durbin-Watson, AIC, BIC e VIF. Regressão móvel reestima em janelas deslizantes. A decomposição da variância por fator usa βⱼ·cov(xⱼ, y) ÷ var(y). Cenários: efeito = Σ βⱼ sⱼ, com erro-padrão √(s′Cs) para a média e √(s′Cs + σ²) para um período isolado.

**Estacionariedade e cointegração.** ADF com constante ou constante e tendência, defasagens escolhidas pelo AIC até 12(n/100)^(1/4), valor-p e valores críticos pelas superfícies de MacKinnon (1994, 2010); KPSS com defasagem automática e valor-p interpolado na tabela de Kwiatkowski et al. (1992); Engle e Granger em dois passos com os valores críticos de MacKinnon para o número de séries.

**PCA.** Autovetores da matriz de correlação (ou covariância) das datas completas, pelo método de Jacobi; o sinal de cada componente é fixado para que a soma das cargas seja positiva.

**Risco.** Volatilidade anualizada por √(períodos no ano), móvel e EWMA com λ = 0,94 (RiskMetrics). VaR e ES de um período pelos métodos histórico, normal e Cornish-Fisher; teste fora da amostra com VaR histórico móvel (250 dias, 104 semanas ou 60 meses) e teste de Kupiec. Em séries de taxa, a perda é a alta da taxa. Cornish-Fisher só aparece quando o quantil ajustado cresce com o quantil normal entre −3 e +3 desvios (Maillard, 2012). Drawdown em relação ao pico anterior.

**Monte Carlo.** Retornos mensais da carteira hipotética com pesos fixos rebalanceados, simulados por reamostragem em blocos de 3 meses (Künsch, 1989) ou normal multivariada com a covariância amostral (Cholesky), 4.000 caminhos com semente fixa.

**Fronteira eficiente.** Média e covariância mensais anualizadas (× 12) das datas completas, otimização de média e variância com limites por ativo e soma 1 por gradiente projetado; a taxa livre de risco do Sharpe é o CDI médio do período quando o CDI está entre as séries.

**Backtest.** Regras de média móvel ou de retorno passado positivo; o sinal de um período só vale no seguinte, o caixa rende o índice escolhido e cada troca custa os pontos-base informados. O teste usa as datas do ativo, com o caixa no último valor disponível, e só começa quando os dois têm dado (o CDI da base começa em 2008). S&P 500, ACWI, EEM e TLT são preços sem dividendos ou cupons; o Ibovespa já reinveste os proventos.

**Estudo de eventos.** Decisões do Copom (desde 11/2016, dia 0 = primeiro pregão depois da reunião) e do Fed (dia 0 = data da decisão). Retorno normal = média da série na janela de estimação, que termina 10 dias antes do evento; variação anormal acumulada média e teste t entre eventos.

**Regimes.** Retornos mensais agrupados pela fase do ciclo da Selic ou pelo regime macro do site no mesmo mês; média anualizada, volatilidade, fração de meses positivos e teste t de Welch contra os demais meses.

**Avisos automáticos.** Amostra com menos de 30 observações, série em nível em regressão, fonte não oficial, expectativa (Focus), indicador próprio do site, janelas sobrepostas (12 meses), mais de 20% de datas sem dado, R² alto com Durbin-Watson baixo e VIF acima de 10.

**Limitações.** Resultados descrevem o passado e não são previsão nem recomendação; amostras curtas têm pouco poder; carteiras hipotéticas sem custos e impostos; o laboratório não guarda estudos no servidor (a configuração pode ser baixada ou copiada como link).

## Entenda o momento e bancos centrais (antiga página Research, etapa 12)

Configuração em `config/research.json`, cálculo em `scripts/contas/research.py`, chamado pela coleta diária (que guarda o briefing) e pela geração da página. Desde 15/12/2026 a página Research não existe: o guia de impacto, o conceito da semana e o indicador em destaque ficam em `academia.html#conceitos`, o assistente em `academia.html#assistente` e o tom dos bancos centrais em `brasil.html#bancoscentrais`. O briefing diário continua sendo calculado e guardado, mas não é mais publicado como lista.

**Briefing.** Para cada indicador de cada área, o fato é o último valor até a data de referência, com fonte, data e frequência. Variações: 1 dia, 1 semana e 1 mês para séries diárias; 1 mês e 12 meses para mensais; última mudança para taxas que mudam por decisão. Z-score do dia: variação diária dividida pelo desvio-padrão das variações dos últimos 252 dias úteis. Percentil: posição do valor atual na série dos últimos 10 anos (só com pelo menos 5 anos de histórico). Uma série é marcada como atrasada quando a última data passa da tolerância da sua frequência; atrasadas não geram destaque nem gatilho. Destaques: |z| ≥ 2 ou percentil ≥ 95 ou ≤ 5.

**Rótulos.** Fato (número da fonte), contexto (comparação calculada), hipótese (mecanismo possível, nunca afirmado como causa), manchete (título de fonte oficial do próprio dia ou do anterior, com link), evento (agenda) e nota do editor (revisão humana).

**Entenda o impacto.** 11 temas com gatilho fixo sobre um fato (ex.: variação em 1 mês acima de um limite). Cada tema traz a cadeia de transmissão, as séries usadas como evidência e pelo menos duas interpretações, todas rotuladas como hipótese. Sem gatilho, aparece um tema de estudo escolhido pela semana do ano, marcado como "não disparado".

**Histórico e revisão.** O briefing é guardado por data; uma nova versão só é gravada se o conteúdo mudar (a hora de geração não conta). O site publica a última versão de cada dia com as notas e os temas escondidos de `config/research_revisao.json`.

**Tom dos bancos centrais.** Pontuação = (termos de aperto − termos de afrouxamento) / total de termos encontrados, com dicionários fixos (Copom em português, Fed em inglês), e média móvel de 3 documentos. A comparação com o documento anterior separa frases novas, retiradas e alteradas e as agrupa por assunto por palavras-chave. Referências: Blinder et al. (2008), Apel e Blix Grimaldi (2012), Loughran e McDonald (2011), Hansen e McMahon (2016). Limitações: dicionário não entende negação nem contexto; uma mudança de palavra pode ser só redação.

**Consultas do assistente.** (1) NTN-Bs em ciclos de corte: retorno do IMA-B, do IMA-B 5+ e do IRF-M contra o CDI entre a primeira e a última decisão de corte de cada ciclo. (2) Revisões fiscais e DI longo: regressão mensal da variação do DI de 10 anos sobre a variação do resultado nominal em 12 meses, sem janeiro, com erro-padrão de Newey e West (1987); a resposta só fala em relação quando |t| ≥ 2. (3) Divergência de juros: meses em que a variação de 3 meses do DI de 10 anos (pelo menos 50 bps) e a do Treasury de 10 anos (pelo menos 25 bps) tiveram sinais opostos; meses seguidos formam um período; mais a correlação móvel de 12 meses das variações mensais. (4) Ativos por regime: retorno anualizado de cada ativo nos regimes do indicador próprio de regimes (etapa 10), contra o CDI dos mesmos meses, porque as classes começam em datas diferentes. Tudo descreve o passado; correlação não é causalidade.

## Últimas notícias (Resumo)

`scripts/coleta/ultimas_noticias.py`, rodado a cada hora por `.github/workflows/noticias.yml`, lê os feeds RSS de g1 (economia, política e mundo), Valor (geral e política) e Investidor Institucional e o blog da FGV IBRE. Fica só o que saiu nas últimas 48 horas; dos feeds de política e mundo entram só títulos com termos de mercado, política econômica ou geopolítica (lista fixa no script). No máximo 7 notícias por tema (mercado, política, geopolítica) e 4 por fonte em cada tema. A foto é a que o próprio feed indica (media, enclosure ou primeira imagem do texto) ou a imagem de compartilhamento (og:image) da página. O resultado vai para `ultimas.json` no branch `noticias`, que não entra no histórico do `main`; a página baixa esse arquivo ao abrir e a cada 30 minutos. Enquanto o branch não existe, a página usa as notícias da coleta diária (g1 e Valor da página Política e leituras do Resumo), sem foto. O site mostra só título, fonte, horário, foto e link: não resume nem comenta as notícias.

## Macro Academy (página Academia, etapa 14)

Conteúdo em `config/academia/academia.json` (trilhas, níveis, laboratórios e estudos de caso) e `config/academia/aulas/<trilha>.json` (aulas), conferido por `scripts/pagina/academia.py` e por `testes/test_academia.py`. A página `academia.html` tem quatro abas: trilhas e aulas (`#academia`), laboratórios (`#laboratorios`), estudos de caso (`#casos`) e progresso (`#progresso`). Desde 24/12/2026 cada trilha pode ter `modulos` (nome e lista de aulas): eles definem a ordem do curso, e o conferidor acusa aula fora de módulo ou repetida.

**Aulas.** 313 aulas em 21 trilhas (Títulos públicos e curva de juros, Finanças corporativas, Gestão de carteiras e risco, Investimentos alternativos, ASG e investimento sustentável, Análise de ações, Fundamentos, Política monetária, Política fiscal, Renda fixa, Macro internacional, Gestão de investimentos, Métodos quantitativos, Crédito privado e estruturado, Derivativos, Valuation, Contabilidade e análise de balanços, Microeconomia, Macroeconomia (teoria), Estatística e Econometria) e 3 níveis (essencial, analista e avançado). O texto, os exemplos e os exercícios são próprios. Todas têm a mesma estrutura: objetivo, explicação, conceitos, fórmulas, exemplo numérico, gráfico, aplicação prática, limitações, exercícios e links para as páginas do site. Cada fórmula diz se é definição, identidade contábil, convenção de mercado, modelo teórico ou relação empírica, para não confundir teoria com evidência.

**Gráficos.** Usam as séries de `docs/quantlab.json`, mensais, pelo último valor válido do mês; as transformações são variação em 12 meses (`var12`) e diferença em 12 meses (`dif`). Nenhum dado ausente é preenchido. A nota de cada gráfico mostra a fonte e se a série é oficial.

**Laboratórios.** 20 simuladores. Os 9 mais recentes: VPL e TIR de um projeto, teste de estresse de um emissor (alavancagem, cobertura e covenant com dívida escondida), perda esperada e spread, cascata de perdas de um FIDC, opções por Black-Scholes com gregas, fluxo de caixa descontado com tabela de sensibilidade, decomposição DuPont, oferta e demanda e distribuição normal com intervalo de confiança. Os 11 originais: juros compostos, juros reais (equação de Fisher), inflação acumulada, preço e taxa de um título, duration e convexidade, inflação implícita, regra de Taylor (Taylor, 1993), dinâmica da dívida pública, diversificação de dois ativos, fronteira eficiente com dados reais (núcleo do Quant Lab) e transmissão da política monetária (séries reais, com o ciclo da Selic). Cada laboratório lista como usar, o que observar, hipóteses e limitações. São modelos simplificados, não previsões.

**Estudos de caso.** 18 casos em três temas. Macroeconomia e mercados: 2008, 2013 (taper tantrum), 2014 a 2016, 2020 e 2021 a 2023. Crédito no Brasil: Americanas, OGX, Oi, Odebrecht, Light, Banco Cruzeiro do Sul e Banco Master. Crédito no mundo: Enron, Evergrande, Wirecard, Greensill, Credit Suisse (AT1) e Silicon Valley Bank. Datas e valores dos casos de crédito foram conferidos em fontes públicas (fatos relevantes, comunicados do Banco Central, do FGC e de reguladores, decisões judiciais e imprensa). Cada caso separa o que se sabia na época (linha do tempo e expectativa do Focus para 12 meses) do que se soube depois, para não usar informação posterior como se estivesse disponível aos agentes.

**Como analisar de verdade e áudio.** As aulas das trilhas novas têm uma seção com o roteiro de análise de um profissional e os sinais de alerta mais comuns. Toda aula tem o botão "Ouvir a aula", que lê o texto em voz alta com a voz do próprio navegador (Web Speech API): não há arquivo de áudio nem envio de dados.

**Exercícios e progresso.** Questões de múltipla escolha com explicação para cada alternativa e questões numéricas com tolerância, dica e solução. As respostas numéricas são conferidas de forma independente em `testes/test_academia.py`. O progresso (aulas lidas, acertos e conceitos a revisar) fica só no navegador (`localStorage`, chave `academia_v1`) e pode ser baixado ou apagado na aba de progresso; nada vai para servidor.

**Glossário.** O glossário do site ganhou 18 termos; cada termo liga para até três aulas que o usam, e os termos dentro das aulas abrem a definição.

**Limitações.** Aulas introdutórias a intermediárias, que não substituem cursos completos; os exemplos de carteira e macroalocação são hipotéticos e não são recomendação; resumos históricos simplificam episódios complexos.
