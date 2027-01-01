# Dados de mercado

Base diária de dados públicos de mercado, coletada automaticamente pelo GitHub Actions.

**Página:** https://wellitonaragao.github.io/Dados-mercado/ (seletor de base no canto superior).

**Quer conferir um número ou achar um erro?** Comece por [documentacao/COMO_AUDITAR.md](documentacao/COMO_AUDITAR.md). O caminho de cada seção da tela até a fonte está em [documentacao/MAPA.md](documentacao/MAPA.md).

| Base | Fonte | Desde | Na página |
|---|---|---|---|
| DI1 – juros futuros | B3, negócios intradiários | 06/11/2026 | curva em 5 momentos, movimento intradiário, comparação entre pregões, histórico, resumo |
| DAP – cupom de IPCA | B3, negócios intradiários | 06/11/2026 | junto da NTN-B: movimento intradiário e comparação com a taxa indicativa |
| NTN-B (e demais títulos públicos) | ANBIMA, mercado secundário (NTN-B antes de 26/11/2026: histórico importado) | NTN-B desde 2009; demais títulos desde 26/11/2026 | curva com intervalo indicativo, histórico de várias NTN-B (taxa, PU, duration), mapa de calor, tabela |
| ETTJ de fechamento | ANBIMA | 26/11/2026 | curvas real, nominal e implícita; comparação entre datas; vértices |
| ETTJ das 12h | ANBIMA | 26/11/2026 | curva das 12h × fechamento anterior |
| Curvas de crédito | ANBIMA (AAA, AA, A) | 26/11/2026 | spread por prazo e histórico |
| IMA (IRF-M, IMA-B, IMA-S, IMA-Geral e subíndices) | ANBIMA, quadro resumo | 2001 | desempenho acumulado, yield, duration, retorno diário, quadro resumo |
| Carteiras teóricas do IMA | ANBIMA | 26/11/2026 | composição título a título |
| IDA e IDA LIQ | ANBIMA, quadro resumo (antes de 26/11/2026: retornos importados de planilha) | 2009 (IDA-IPCA Infra/ex-Infra 2015, IDA LIQ 2018) | desempenho, retorno diário, quadro resumo |
| IDA por rating e carteira diária do IDA | ANBIMA | 26/11/2026 | participação por rating (a carteira fica só nos arquivos) |
| Macro: Selic, CDI, IPCA, IPCA-15, INPC, IGP-M, núcleos, IBC-Br, dívida, primário, PTAX, reservas | Banco Central (SGS) | 2000 | aba Macro: inflação × meta, atividade e contas públicas, câmbio |
| Focus (anual, Top 5, IPCA 12 meses, Selic por reunião) | Banco Central (API Olinda) | 2015 (IPCA 12 meses: 2001; Top 5 da Selic: 2022) | expectativas e quadro das últimas 4 semanas |
| Decisões do Copom | Banco Central | 2000 | tabela de decisões |
| PIB (acumulado em 4 trimestres) | IBGE (SIDRA 5932) | 1996 | atividade |
| Leilões de títulos públicos | Tesouro Nacional | 2000 | leilões de NTN-B com a taxa ANBIMA do dia |
| Taxas de ajuste do DI1 e DAP, contratos em aberto | B3 (preços de referência, arquivo SPRD, desde 16/11/2021); antes, página de ajustes da B3 capturada em github.com/zanyev/web_screaping_b3 (só PU, 99,8% idêntico ao oficial no período comum) | 02/01/2015 | Selic implícita na curva DI × Focus |
| IPCA serviços, livres, monitorados, comercializáveis; desemprego (PNAD); crédito e inadimplência | Banco Central (SGS) | 2000 | inflação por grupo, mercado de trabalho e crédito |
| Focus mensal (IPCA e IGP-M) | Banco Central (API Olinda) | 2020 | projeção nas colunas com * da inflação mensal |
| Cenário externo: Treasury 2 e 10 anos, TIPS 10 anos, Fed Funds e meta do Fed, dólar global (índice amplo do Fed), VIX, Brent | FRED (Fed de St. Louis) | 1990 (TIPS: 2003; dólar global: 2006) | aba Macro: cenário externo e diferencial Brasil – EUA |
| Opções digitais de Copom (preço ≈ probabilidade de cada decisão) | B3 (arquivo SPRD) | 16/11/2021 | probabilidades do Copom |
| IPCA industriais, alimentação no domicílio e difusão; IC-Br; fluxo cambial (diário); balança e transações correntes; Novo Caged; rendimento real; primário do governo federal | Banco Central (SGS) | 1991 a 2008, conforme a série | inflação, commodities, setor externo e atividade |
| Produção industrial, varejo e serviços (com ajuste sazonal) | IBGE (SIDRA 8888, 8880 e 5906) | 2002 a 2011, conforme a pesquisa | atividade mensal |
| Spreads de crédito (high yield, grau de investimento, emergentes, América Latina), NFCI, inflação implícita e curva dos EUA, balanço do Fed, minério, cobre, soja, CPI, payroll, desemprego e seguro-desemprego dos EUA | FRED | 1990 ou o início de cada série | risco, commodities e economia americana |
| Bolsas globais (S&P 500, Nasdaq, Euro Stoxx, DAX, FTSE, Nikkei, Hang Seng, Xangai, Ibovespa), MSCI ACWI, World e Emergentes (ETFs), Global Aggregate com e sem hedge, US Aggregate, Treasuries, TIPS, dívida emergente, high yield (ETFs), ouro, IVVB11 | Yahoo Finance (fonte não oficial); câmbio pela PTAX | 2000 ou o início de cada ativo | aba Macro: bolsas e benchmarks globais em moeda original e em reais, contra o CDI |
| Juros básicos de 17 bancos centrais | BIS | 2000 | aba Macro: juros no mundo |
| Zona do Euro: taxa de depósito do BCE, juros de 2 e 10 anos (curva AAA) e inflação HICP cheia e núcleo | BCE e Eurostat | 1999 (curva: 2004; HICP: 1997) | aba Macro: juros e inflação no mundo |
| Projeções do FMI (PIB e inflação no fim do ano) para mundo, avançados, emergentes, EUA, Zona do Euro, China, Japão, Brasil, México e Índia | FMI – World Economic Outlook (DataMapper) | 2015; cada nova edição fica guardada | aba Macro: projeções do FMI × Focus |
| Prêmio de prazo do Treasury 10 anos (modelo ACM) | Fed de Nova York | 1961 | risco e condições financeiras |
| EMBI+ Brasil | JP Morgan via Ipeadata | 1994 (encerrada em 07/2024) | só o arquivo de dados; fora do site desde 12/2026 |
| Calendário de divulgações | IBGE (API de calendário), Federal Reserve, Copom (estimado) | próximos 150 dias | agenda |
| Captação líquida e patrimônio dos fundos por classe (sem fundos de cotas) | CVM (informe diário e cadastro RCVM 175) | 2021 | fluxo da indústria de fundos |
| Cruzamentos (calculados na página) | DI1, ETTJ, Focus, SGS, IMA | – | Selic implícita na curva DI × Focus, inflação implícita × Focus, juro real ex-ante e ex-post |

A B3 guarda só os ~20 pregões mais recentes e a ANBIMA só os ~5 dias mais recentes nessas consultas (a exceção é o quadro resumo do IMA, que tem série histórica pública). Por isso a coleta é diária: um dia que a rotina perder pode não ter como ser recuperado depois.

## Páginas do site

| Arquivo | Página | Conteúdo |
|---|---|---|
| `index.html` | Cenário (página principal) | Resumo escrito do cenário em quatro blocos (Brasil, EUA, China e resto do mundo: juros, inflação, política monetária, fiscal e dólar), números-chave, riscos e lista de publicações dos últimos 30 dias (recolhida). |
| `posicionamento.html` | Posicionamento | Análise do cenário e ideias de investimento (`config/analise.json`); opcionalmente, teses com indicadores e limites em `config/posicionamento.json` |
| `politica.html` | Política (terceira aba) | Resumos do que está em evidência no Senado, na Câmara, no Congresso, na Presidência e no Judiciário, opinião sobre as propostas em tramitação (impacto em contas públicas, juros, câmbio, inflação, bolsa, crédito e atividade) e, em abas, pauta, votações, andamento, atuação dos parlamentares e notícias; texto em `config/analise_politica.json` |
| `juros.html` | Juros e títulos | DI1; juro real (NTN-B e DAP); curva e ferramentas, com a curva ANBIMA; crédito privado, com o spread por rating; índices ANBIMA (IMA e IDA) |
| `brasil.html` | Brasil – juros e inflação | Inflação e expectativas; Selic, juro real e neutro; política monetária (Copom, Focus, crédito, regra de Taylor); indicadores próprios |
| `atividade.html` | Brasil – atividade | Inflação, atividade e emprego (índices, núcleos, PIB, renda, crédito e previsões); câmbio, reservas, fluxo cambial e fluxo de fundos (CVM) |
| `fiscal.html` | Fiscal | ver abaixo; os leilões do Tesouro ficam na aba Dívida |
| `exterior.html` | Exterior | Comparação entre países, bolsas e benchmarks em R$ e índice 80/20 com o custo do hedge; Global Macro (Estados Unidos: Fed, inflação, emprego e dívida); liquidez global e commodities |
| `bolsa.html` | Bolsa | Aba Gráficos (`#graficos`): histórico diário de bolsas, moedas, commodities e renda fixa global, com comparação, moeda e tabela de desempenho; `bolsa.html?ativo=sp500#graficos` abre direto num ativo. A parte Índices globais (`#indicesglobais`) compara MSCI ACWI, World, FTSE All-World e renda fixa global. Aba Fluxo, Ibovespa e fundos: quem compra e vende na B3, P/L e fundos de ações |
| `aovivo.html` | Mercado agora – ao vivo | Cotações buscadas pelo navegador: ações do Ibovespa e dos EUA com gráfico de 1 dia a 5 anos, DI, DAP, dólar, moedas, índices, mapas de calor, maiores altas e baixas, commodities e cripto |

Todas saem do mesmo modelo (`scripts/tela/`, um arquivo por página ou assunto), cada uma só com os dados que usa. O seletor "Página" troca de arquivo; as páginas longas são divididas em partes, listadas em `scripts/tela/codigo/405_partes_das_paginas.js`; links antigos como `indicesglobais.html`, `index.html#macro` ou `index.html#di1` levam para a página nova.

### Resumo do cenário e teses

- `dados/cenario/leituras.csv`: publicações da FGV IBRE (Blog do IBRE), Copom, Fed, Fed de Nova York (Liberty Street), BCE e BIS, coletadas todo dia (`scripts/coleta/leituras.py`).
- `config/cenario.json`: resumo atualizado em dias úteis por uma tarefa agendada, com link da fonte em cada ponto. Ao ser enviado ao GitHub, dispara `pagina.yml`, que refaz a página na hora.
- `config/posicionamento.json`: teses, indicadores e limites; editar direto no GitHub (também dispara `pagina.yml`). Chaves automáticas e regras de cor em [METODOLOGIA.md](METODOLOGIA.md).
- `config/analise_politica.json`: resumos por esfera, opinião sobre as propostas, cenários e agenda da página Política; editar direto no GitHub e mudar `atualizado_em` (também dispara `pagina.yml`).

## Arquivos

| Caminho | Conteúdo |
|---|---|
| `dados/di1/resumo_diario.csv`, `dados/dap/resumo_diario.csv` | Uma linha por contrato e pregão: abertura, mínima, máxima, último, variação no dia (bps), preço médio ponderado, negócios e contratos |
| `dados/di1/barras_1min/AAAA/AAAA-MM-DD.csv.gz`, `dados/dap/barras_1min/...` | Barras de 1 minuto por contrato |
| `dados/anbima/titulos_publicos.csv` | Taxas de compra, venda e indicativa, PU, desvio e intervalos indicativos de todos os títulos públicos. Coluna `fonte`: `ANBIMA` (coleta diária) ou `Histórico importado` (histórico das NTN-B importado, com PU, taxa indicativa e duration) |
| `dados/anbima/importados/ntnb_historico_importado.csv` | PU, taxa indicativa e duration das NTN-B como vieram da planilha importada |
| `dados/anbima/ettj.csv` | ETTJ de fechamento por dias úteis: real (IPCA), nominal (pré) e inflação implícita |
| `dados/anbima/ettj_parametros.csv` | Parâmetros de Svensson da ETTJ |
| `dados/anbima/ettj_12h.csv` | ETTJ intradiária das 12h (pré e IPCA) e o fechamento do dia anterior |
| `dados/anbima/curvas_credito.csv` | Spread de crédito (% a.a.) por prazo em anos e rating |
| `dados/anbima/ima_resumo.csv` | Quadro resumo diário de cada IMA: número-índice, variações, peso, duration, carteira a mercado, negócios, PMR, convexidade, yield e redemption yield |
| `dados/anbima/ima_carteira/AAAA/AAAA-MM-DD.csv.gz` | Carteira teórica de cada IMA, título a título |
| `dados/anbima/ida_resumo.csv` | Quadro resumo diário do IDA e do IDA LIQ. A coluna `fonte` diz de onde veio a linha: `ANBIMA` (coleta diária, desde 26/11/2026) ou `Histórico importado (retorno diário)` (histórico importado: número-índice reconstruído de trás para frente a partir do da ANBIMA, sem duration, peso e valor de mercado) |
| `dados/anbima/importados/ida_retornos_historico_importado.csv` | Retornos diários do IDA e do IDA LIQ como vieram da planilha importada |
| `dados/anbima/ida_rating.csv` | Participação de cada rating em cada IDA |
| `dados/anbima/ida_carteira/AAAA/AAAA-MM-DD.csv.gz` | Carteira diária do IDA-GERAL, debênture a debênture (taxa, PU, peso, duration) |
| `dados/macro/bcb_sgs.csv` | Séries do SGS do Banco Central (código, nome, data, valor) |
| `dados/macro/focus_*.csv` | Focus: anual (mediana, média e respondentes), Top 5 anual, inflação dos 12 meses seguintes, Selic por reunião e Top 5 da Selic por reunião (tipo C = curto, L = longo prazo) |
| `dados/b3/ajustes.csv` | Taxa e PU de ajuste, contratos em aberto, negócios e preços do DI1 e do DAP por pregão |
| `config/referencias.json` | Referências dos gráficos (juro real neutro) |
| `dados/b3/pl_ibovespa.csv`, `pl_empresas.csv`, `pl_proventos_mes.csv` | P/L, lucro/preço, dividend yield e prêmio de risco do Ibovespa (série diária e detalhe por papel); insumos em `ibov_carteira.csv`, `ibov_empresas.csv`, `proventos.csv`, `eventos_acoes.csv` e `lucros_cvm.csv` (ver METODOLOGIA.md) |
| `dados/b3/opcoes_copom.csv` | Opções de Copom: reunião, variação da Selic (bps), último preço, preço médio, contratos em aberto e negócios |
| `dados/macro/atividade_ibge.csv`, `embi_ipeadata.csv`, `premio_prazo_acm.csv`, `calendario.csv` | Atividade do IBGE, EMBI+, prêmio de prazo ACM e agenda de divulgações |
| `dados/macro/cvm_fluxo_fundos.csv` | Fundos por dia e classe: captação, resgate, líquida e PL (R$ milhões) |
| `dados/macro/focus_mensais.csv` | Focus: projeções mensais de IPCA e IGP-M (mediana e média) |
| `dados/macro/externo_fred.csv` | Séries do FRED (código, nome, data, valor) |
| `dados/b3/indices.csv` | Fechamento diário de 16 índices de ações da B3 (uma coluna por código; retorno total), para a aba Gráficos |
| `dados/macro/mercados_globais.csv` | Fechamento diário dos índices, ETFs, câmbios e commodities do Yahoo (uma coluna por ticker; sem ajuste de dividendos) |
| `dados/macro/mercados_globais_dividendos.csv` | Dividendos dos ETFs na data ex (para o retorno total) |
| `dados/macro/juros_bancos_centrais.csv` | Juro básico mensal por país (BIS) |
| `dados/macro/zona_euro_bce.csv` | Taxa de depósito do BCE, curva AAA 2 e 10 anos e inflação HICP |
| `dados/macro/fmi_weo.csv` | Projeções do FMI por indicador, país e ano; `versao` = data em que a edição foi vista pela primeira vez |
| `dados/macro/copom.csv` | Reuniões do Copom: número, data, decisão e Selic (do título do comunicado) |
| `dados/macro/pib_ibge.csv` | PIB, taxa acumulada em 4 trimestres |
| `dados/macro/leiloes_tesouro.csv` | Resultado de todos os leilões de títulos públicos desde 2000 (taxas em % a.a.) |
| `dados/macro/eua_feds.csv`, `pesquisa_mercado_fed.csv`, `swaps_brl.csv` | Feds regionais, pesquisa do Fed de Nova York com o mercado e swaps em reais (`scripts/coleta/openbb_eua.py`) |
| `dados/macro/focus_dispersao.csv`, `rstar_hlw.csv`, `eua_indicadores.csv`, `bis_hiato_credito.csv` | Insumos das análises macro (ver METODOLOGIA.md, "Análises macro"): dispersão do Focus de IPCA, r* do Fed de Nova York, GDPNow, GSCPI, excess bond premium, PCE por oferta e demanda e hiato de crédito do BIS. Coletados por `scripts/coleta/coletar_analises.py` |
| `config/juro_neutro.json` | Estimativas publicadas do juro real neutro do Brasil (nome, valor, data e fonte), mostradas na análise do juro neutro. Atualizar à mão quando sair estimativa nova |
| Release `negocios-b3-AAAA` | Todos os negócios de DI1 e DAP, um arquivo por produto e pregão (`DI1_2026-12-29.zip`), com os textos originais da B3. Gravado por `scripts/coleta/arquivo_b3.py`; não apagar: a B3 só guarda 20 pregões |

Taxas em % a.a. DI1 vence no 1º dia útil do mês; DAP no dia 15. Horários em Brasília. Negócios cancelados são excluídos.
O "último" dos futuros é o último negócio do dia, **não** a taxa de ajuste da B3.

## Página Fiscal (`fiscal.html`)

"O Brasil está no bom caminho?" em uma página própria (link no seletor "Base" da página principal):

- **Termômetro**: 12 indicadores com verde, amarelo ou vermelho por regras fixas, separados em fundamentos (a conta fecha?) e mercado (o mercado acredita?).
- **Fundamentos × mercado**: dois índices de 0 a 100 pela posição de cada indicador no histórico desde 2010.
- **A conta fecha?**: dívida bruta e líquida, primário de 12 meses contra o primário que estabiliza a dívida [(i − g) ÷ (1 + g) × dívida], juro implícito, crescimento real da despesa e da receita do governo central, meta do ano.
- **Focus fiscal**: primário, nominal, dívida bruta e líquida projetados.
- **Mercado**: juro real de 10 anos Brasil × TIPS (prêmio), inflação implícita de 10 anos, inclinação do DI, câmbio contra fundamentos (resíduo de regressão móvel), teste de dominância fiscal (correlação DI 1 ano × dólar).
- **Qualidade da dívida e leilões**: composição da DPF por indexador; prazo médio e vencimentos em 12 meses pelos números oficiais do RMD (anexos 3.7, 3.3 e 2.4), desde 2005; vendas do Tesouro por tipo e aceite.
- **Notícias fiscais** (Agência Brasil, Senado e Câmara) com a variação do DI, da NTN-B e do dólar no pregão; agenda fiscal; simulador da dívida; comparação com 2015, 2020 e dez/2024.

| Arquivo | Conteúdo |
|---|---|
| `dados/fiscal/rtn.csv` | Resultado do Tesouro Nacional, mensal, valores correntes e constantes (IPCA) |
| `dados/fiscal/dpf.csv` | Dívida Pública Federal em mercado: total, prazo médio até o vencimento (aproximado), % vencendo em 12 meses e composição. Até set/2026 calculado título a título; desde out/2026, total e composição do anexo 2.4 do RMD, com prazo e vencimentos vazios (o site mostra os números oficiais do RMD em rmd_divida.csv) |
| `dados/fiscal/noticias.csv` | Manchetes fiscais guardadas a cada dia (título, fonte, data, link, tema) |
| `dados/fiscal/fgv_series.csv` | FGV IBRE (Observatório de Política Fiscal): carga tributária, investimento público e despesa primária federal, anual, % do PIB |
| `config/fiscal.json` | Metas de primário do governo central, banda, limites do arcabouço e episódios de comparação |

Séries do BCB usadas (SGS): 13762 e 13761 (dívida bruta), 4513 e 4478 (dívida líquida), 5793 e 5727 (NFSP primário e nominal em 12 meses), 5783 (primário do governo federal), 4382 (PIB em 12 meses). Focus: resultado primário, nominal, dívida bruta e líquida.

## Índice 80/20 (exterior)

Histórico próprio, só acréscimo, em `data/`: ETFs ACWI e AGG, PTAX, CDI, SOFR, Fed Funds, cupom cambial e taxa pré de 30 dias da B3 (desde 2008) e o índice 80/20 (80% ACWI em US$ + 20% AGG com hedge para R$), com histórico desde 03/2008 e base 100 em 04/01/2010. Coleta às 7h nos dias úteis pelo workflow `coleta-exterior.yml`. Fórmulas e regras em [METODOLOGIA.md](METODOLOGIA.md).

## Rotina

`.github/workflows/coleta-diaria.yml` roda de segunda a sexta em rodadas marcadas perto da publicação de cada fonte (horários de Brasília; o GitHub costuma começar de 40 min a 1h40 depois): 8h (Focus e séries do BCB), 11h10 (ETTJ das 12h da ANBIMA), 18h10 e 18h50 (ajustes da B3, taxas indicativas e ETTJ da ANBIMA) e a rodada completa às 19h30, com nova tentativa às 21h30.
**Quando chega o e-mail de falha:** só quando o dado não chegou. Antes da última rodada do dia (a completa das 21h30), uma fonte fora vira aviso e a coleta é tentada de novo; na exterior, o alerta vem na segunda tentativa. Falha que já vem de um dia anterior e erro na geração da página continuam vermelhos na hora. O que falhou e o motivo ficam no alto da página da rodada (aba Actions), sem precisar abrir o log.

Como o GitHub às vezes atrasa horas ou pula uma rodada, `.github/workflows/relogio.yml` confere o que faltou no dia (`scripts/coleta/vigia_coletas.py`) e dispara. Ele precisa de um ajuste feito uma vez pelo dono do repositório: **Settings** → **Environments** → **New environment** → nome `relogio` → **Wait timer** → `20` minutos → **Save protection rules**. A espera é do próprio GitHub, não ocupa máquina e não tem custo em repositório público. Sem esse ajuste, a conferência só acontece quando algum outro evento do repositório roda.
Em cada execução, coleta o dia e completa os dias úteis dos últimos 10 dias que ainda faltarem.
Para rodar à mão ou recuperar um intervalo: aba **Actions** → *Coleta diária de dados de mercado* → **Run workflow**.

Localmente:

```bash
pip install -r requirements.txt
python scripts/rotina.py                                # hoje + dias faltantes
python scripts/rotina.py 2026-11-26 2026-12-03          # intervalo, todas as bases
python scripts/rotina.py 2026-12-03 2026-12-03 di1 dap  # só algumas bases
python scripts/gerar_painel.py                          # refaz as páginas em docs/
python scripts/uma_vez/importar_ida_historico.py planilha.xlsx  # reimporta o histórico do IDA (exportação em planilha)
python scripts/uma_vez/importar_ntnb_historico.py planilha.xlsx # reimporta o histórico das NTN-B (exportação em planilha)
```

Bases aceitas: `di1`, `dap`, `ajustes_b3`, `titulos_publicos`, `ettj`, `ettj_12h`, `curvas_credito`, `ima_resumo`, `ima_carteira`, `ida_resumo`, `ida_rating`, `ida_carteira`, `macro`.
A base `macro` atualiza as últimas semanas do Banco Central, Focus, Copom, IBGE e Tesouro em toda execução; `python scripts/coleta/macro.py historico` baixa tudo de novo.

### Publicação da página

A página é publicada pelo próprio workflow (Settings → Pages → Source = **GitHub Actions**) e não é gravada no repositório,
para o histórico do git não crescer a cada dia. Enquanto o Source estiver em "Deploy from a branch", o workflow continua
gravando `docs/index.html` como antes; ele detecta sozinho qual dos dois modos está ativo.

## Ler os dados em Python

```python
import pandas as pd
base = "https://raw.githubusercontent.com/wellitonaragao/Dados-mercado/main/dados"
di1 = pd.read_csv(f"{base}/di1/resumo_diario.csv")
ntnb = pd.read_csv(f"{base}/anbima/titulos_publicos.csv").query("titulo == 'NTN-B'")
ettj = pd.read_csv(f"{base}/anbima/ettj.csv")
credito = pd.read_csv(f"{base}/anbima/curvas_credito.csv")
ima = pd.read_csv(f"{base}/anbima/ima_resumo.csv")
```
