# Registro de alterações

Formato: data, etapa, o que mudou. Mais recente no topo.

## 01/01/2027: dados dos Feds regionais e swaps em reais

- **Global Macro** ganhou seis seções: pesquisa do Fed de Nova York com o mercado, juro do Fed com o efeito da comunicação e do balanço, estimativa da inflação do mês, inflação esperada pelas famílias, atividade semana a semana e Treasuries na carteira dos dealers.
- **Juros** ganhou os swaps em reais registrados nos EUA comparados com o DI da B3, prazo a prazo. O repositório só guarda um ano; o histórico passa a crescer aqui.
- **Exterior:** o gráfico do VIX ganhou o VIX de três meses (FRED). O SKEW ficou de fora: os termos da Cboe não permitem guardar nem publicar.
- Coleta diária em `scripts/coleta/openbb_eua.py`, sem chave, por acréscimo. Método em METODOLOGIA.md.

## 01/01/2027: P/L do Ibovespa sem a carteira do dia e SGS na virada do ano

- **P/L do Ibovespa.** Antes: quando a B3 recusava a carteira teórica do dia (403 desde a noite de 31/12/2026), o P/L inteiro parava. **Depois:** usa a última carteira guardada, se for da mesma vigência e de até 3 pregões antes; as divisões por peso de cada papel ficam ausentes e a página diz de que dia é a carteira. Detalhes em METODOLOGIA.md. Nenhum dia se perdeu: 31/12 e 01/01 não tiveram pregão, e o fechamento de 30/12 já estava calculado.
- A carteira nova do Ibovespa entra em 11/01/2027: desde 2027 a B3 usa a segunda segunda-feira de janeiro, maio e setembro.
- **SGS.** Antes: em 01/01, as linhas de dólar e o swap cambial pediam ao BCB só o dia 01/01/2027, intervalo vazio que volta erro, e o SGS acusava falha. **Depois:** enquanto o ano novo não tem dado, o pedido começa no ano anterior.

## 01/01/2027: reserva para os índices da B3

- Quando a B3 recusa a consulta do histórico dos índices (403, desde a noite de 31/12/2026), os dias que faltam vêm do boletim diário de índices, arquivo aberto da própria B3. No boletim de 29/12/2026, os 16 fechamentos são iguais aos já guardados.
- Com acesso recusado, a coleta para de pedir em vez de repetir a consulta.

## 31/12/2026: balanços da CVM na virada do ano

- A coleta dos balanços (DFP) pedia o exercício novo já em 1º de janeiro, quando quase nenhuma empresa entregou, e acusava erro. Agora segue com o exercício anterior até 90% das empresas entregarem.
- O exercício novo é somado ao arquivo, e os anteriores continuam guardados. A página usa o mais recente de cada empresa.

## 31/12/2026: menos páginas e nenhum gráfico repetido

- O menu passou de 34 para 26 itens. Viraram parte de outra página: curvas de crédito (em Crédito privado), curva ANBIMA (em Curva e ferramentas), comunicação do Fed (em Global Macro), índices globais (em Gráficos) e laboratórios, casos, conceitos e progresso (em Academia). Os endereços antigos continuam abrindo.
- Doze páginas ganharam partes no topo, listadas em `scripts/tela/codigo/405_partes_das_paginas.js`. Seção nova sem parte faz o teste de fumaça falhar.
- Saíram os gráficos repetidos: Regra de Taylor, Focus e atividade em Juros e inflação; juro neutro e desancoragem em Política monetária; juros dos EUA, crédito, balanço do Fed e commodities em Exterior; TGA em Global Macro; Focus, dívida e leilões repetidos no Fiscal; comparação em Índices globais. O que só existia neles foi para o gráfico que ficou.
- Mudaram de página: comparação entre países, moedas e risco geopolítico (para Exterior); emprego e recessão dos EUA (para Global Macro); PIB, nowcast, hiato de crédito e recessão do Brasil (para Inflação, atividade e emprego).
- **Todo dado coletado tem uso.** Conferidos os arquivos e as séries, uma a uma. O que era guardado e não aparecia entrou no site: investimento de estados e municípios, investimento e BPC na despesa federal, receita total e repasses, óleo combustível, S&P 500 na B3 (IVVB11), chance de recessão pelo crédito nos EUA, PIB trimestral, inflação média e resultado nominal por país e as posições de todos os grupos do COT. Cobre, soja e minério do FMI e a dívida americana do FRED passaram a conferir as outras fontes na auditoria mensal. `testes/test_dados_em_uso.py` falha se entrar série sem uso.
- Nenhum arquivo de dados foi apagado. Cada página leva só as séries que a tela mostra, por isso Brasil, Atividade e Exterior ficaram mais leves.

## 31/12/2026: relações entre os dados, cada uma na página do seu assunto

- **Dólar: o que veio do exterior e o que veio do Brasil** (Atividade e setor externo, depois do câmbio real). A mesma conta para o **Ibovespa**, em Fluxo, Ibovespa e fundos.
- **O que costuma vir antes**: 20 relações testadas, também as que falharam. Inflação em Juros e inflação; atividade e crédito em Atividade e setor externo; EUA em Global Macro.
- **Quando a bolsa cai, o que protege?** em Posicionamento. **Bolsa e juros: caem juntos?** em Gráficos.
- Saiu a aba própria, que ficou no ar por algumas horas; o link antigo leva ao Resumo.
- **Correção no Posicionamento.** Antes: "Regimes de crescimento e inflação" repetia nas sete abas, porque uma limpeza do estilo tirou a regra que o limitava. **Depois:** só em Visão e cenários e em Sugestão de alocação.
- Arquivos: `scripts/contas/relacoes.py`, `scripts/tela/codigo/191_relacoes_entre_dados.js` e `testes/test_relacoes.py`.

## 31/12/2026: laboratórios, contas estatísticas e abas de Juros divididos

- **Laboratórios da Academia e Quant Lab.** Antes: dois objetos de 1.514 e 918 linhas. **Depois:** um índice curto (nome do laboratório → função) e as funções em arquivos por tema: títulos, economia, crédito e empresas, carteira; correlação, séries, carteira e risco.
- **Contas estatísticas do Quant Lab.** Antes: um arquivo de 1.220 linhas. **Depois:** `scripts/tela/nucleo_estatistico/`, um arquivo por tema (básica, distribuições, regressão, risco...). Continuam testadas contra NumPy, SciPy e statsmodels.
- **Análises macro.** Antes: um arquivo de 973 linhas. **Depois:** `scripts/tela/analises/`, um por página.
- **Abas.** DI1, NTN-B, ETTJ, Índices, Indicadores próprios, Resumo e Índices globais: uma função por seção.
- **Posicionamento, Gráficos da Bolsa e a história da Selic.** O conteúdo de cada aba ou quadro saiu da função da página e foi para um arquivo próprio.
- **Correção na aba Gráficos.** Antes: trocar de "lado a lado" para um gráfico só, com os quadros ainda carregando, podia deixar a frase dos quadros embaixo do gráfico. **Depois:** o pedido antigo é descartado.
- Conferido: telas iguais, depois de cada clique e com o mouse nos gráficos, nos 20 laboratórios e nas 21 ferramentas do Quant Lab.

## 31/12/2026: gráfico de linhas em etapas

- Antes: uma função de 558 linhas desenhava todo gráfico de linha do site. **Depois:** `scripts/tela/codigo/011_grafico_de_linhas.js`, com 20 funções curtas em quatro etapas (o que entra, medidas e eixos, desenho, leitura com o mouse) e a explicação de cada opção no começo. A função principal tem 64 linhas.
- Conferido: as 34 telas iguais, depois de cada clique e com o mouse em quatro pontos de cada gráfico, no computador e no celular.

## 30/12/2026: programas grandes divididos

- **Gerador.** Antes: `gerar_painel.py` com 1.234 linhas, que calculava, montava e gravava. **Depois:** 180 linhas que dizem o que cada página leva; as contas foram para `scripts/contas/`, os blocos para `scripts/pagina/blocos.py` e a gravação para `scripts/pagina/gravacao.py`. A proteção contra falha, repetida 40 vezes, virou uma só (`@bloco`, em `comum.py`).
- **Tela.** Antes: 14 funções de 540 a 2.634 linhas, uma por página. **Depois:** uma função por seção, com o nome do que mostra, e cada página lista as suas em ordem.
- **Mapa.** Com uma função por seção, ele deixou de listar arquivos que a seção não usa.
- **Conferência.** Dados das páginas iguais campo a campo, e telas iguais também depois de clicar em cada botão e filtro. `testes/test_pastas.py` barra função longa nova.
- As 51 Releases antigas da B3 saíram, depois de conferido que os 1.595 arquivos estão idênticos em `negocios-b3-2026`.

## 30/12/2026: código em pastas por função

- Antes: 66 programas numa pasta só, com nomes de coleta, conta e montagem misturados. **Depois:** `scripts/coleta/`, `scripts/contas/`, `scripts/pagina/`, `scripts/tela/` e `scripts/uma_vez/`; na raiz ficam só os comandos.
- `COMO_AUDITAR.md` diz onde entra cada coisa nova, e um teste barra conta que busque dado na internet. Nenhuma conta mudou: as páginas saem iguais às de antes.

## 30/12/2026: os dados só crescem

- **Trava.** Antes: se uma fonte devolvesse só parte de um histórico, a coleta podia trocar o arquivo por um menor (aconteceu quatro vezes em dezembro e foi corrigido caso a caso). **Depois:** `scripts/trava_dados.py` compara cada arquivo com a versão guardada e devolve as linhas que sumiram, com aviso.
- **Negócios da B3 num lugar só.** Antes: uma Release por produto e pregão (51), cada uma com dezenas de arquivos. **Depois:** uma por ano, `negocios-b3-AAAA`, com um arquivo por produto e pregão. Se um dia falhar, a rodada seguinte busca de novo enquanto a B3 ainda tiver.
- **OCDE.** O indicador antecedente voltou a ter os meses anteriores a 1995 (EUA desde 1955, G20 desde 1961): 920 linhas recuperadas.

## 30/12/2026: auditoria mensal dos dados

- Antes: a comparação de tudo com as fontes só rodava quando alguém pedia. **Depois:** roda todo dia 3 e abre uma issue se um valor guardado for diferente da fonte. Atraso normal, revisão da fonte e mês ainda em curso não geram aviso. Os anos antigos sorteados mudam a cada mês.
- Rodada de 30/12: 265 séries conferidas, com 3 diferenças, nenhuma por erro nosso (mês em curso e revisões da fonte).

## 30/12/2026: limpeza permanente

- **Ramos.** Antes: 121 ramos antigos acumulados. **Depois:** o workflow `limpeza.yml` apaga cada ramo assim que ele é juntado à `main`, e confere todo domingo. Só apaga o que já está na `main`; o resto vira aviso.
- **Sobras.** `testes/test_nada_sobrando.py` barra função, script ou configuração que ninguém usa.
- Saíram três funções sem uso e os documentos de etapas passadas (diagnóstico, roteiro e auditoria de dezembro), que continuam no histórico do Git.

## 30/12/2026: auditoria em três passos

- **Mapa.** Antes: quatro tabelas para cruzar, com os blocos de dados inteiros. **Depois:** uma linha por seção da tela, com link para a função que calcula e para cada arquivo usado. `python scripts/mapa_auditoria.py "título"` mostra o caminho no terminal, até a fonte. Um teste roda contas de verdade e confere que nenhum arquivo lido ficou fora do mapa.
- **Guia.** `documentacao/COMO_AUDITAR.md` mais curto: três passos para conferir um número.
- **Código da tela legível.** Antes: mais de 2.600 linhas com mais de 160 letras. **Depois:** formatação padrão (Prettier), um comando por linha. O programa é o mesmo: comparado sem espaços, é idêntico ao anterior.
- **Commits sem assinatura de IA**, com a regra em `CLAUDE.md` e `.claude/settings.json`.

## 30/12/2026: a tela dividida por página

- **Arquivos.** Antes: a tela inteira num arquivo de 12.900 linhas (`scripts/painel_modelo.html`). **Depois:** `scripts/tela/`, com 18 arquivos de estilo e 46 de código, um por página ou assunto. `scripts/modelo_tela.py` junta tudo na ordem do número do nome, e o resultado é igual, letra por letra, ao arquivo antigo.
- **Mapa.** `documentacao/MAPA.md` passa a dizer em qual arquivo está cada seção.

## 30/12/2026: código mais fácil de auditar

- **Guia e mapa.** Antes: para achar a origem de um número era preciso ler o código. **Depois:** `documentacao/COMO_AUDITAR.md` explica o caminho e `documentacao/MAPA.md` liga cada seção da tela à função que desenha, ao script que calcula, ao arquivo e à fonte. O mapa é gerado do código (`scripts/mapa_auditoria.py`), e um teste avisa quando fica velho.
- **Explicações.** Antes: cerca de 250 funções grandes sem dizer o que faziam. **Depois:** toda função de 12 linhas ou mais começa dizendo a fonte, o que devolve e a unidade; um teste cobra isso das novas.
- **Falhas que passavam caladas.** Antes: em 20 pontos um erro era engolido e o dado sumia sem aviso. **Depois:** cada um deixa um aviso no log.
- **Sobras.** Saíram funções, constantes e regras de estilo que ninguém usava (conferido em computador e celular, nas 34 visões). Os números e o visual do site são os mesmos.

## 30/12/2026: site mais leve, geração mais rápida e gráficos revistos

- **Peso das páginas.** Antes: cada página trazia de novo o mesmo estilo, código e catálogo (cerca de 1,9 MB). **Depois:** ficam em `docs/vendor/` (`estilo.css`, `site.js`, `catalogo.js`), baixados uma vez; cada página traz só os seus dados. O modelo continua num arquivo só.
- **Geração.** Antes: cerca de 4 minutos e meio. **Depois:** perto de 3. As curvas de NTN-B de dias passados ficam guardadas em `dados/anbima/curva_real_ajustes.csv` (a coleta grava; se a ANBIMA corrige uma taxa, a curva daquele dia é refeita), o índice da busca abre cada página uma vez só e quatro contas deixaram de refazer o mesmo filtro. Os números não mudaram.
- **Reação do mercado às decisões do Copom.** Antes: linhas ligando reuniões. **Depois:** barras por reunião; no celular, as últimas 24.
- **Tom da comunicação do Copom.** O gráfico começa em julho de 2016. Antes disso os comunicados tinham poucas linhas e o índice pulava de um extremo ao outro.
- **Selic meta, efetiva e CDI.** Saiu o gráfico com as três linhas, que se sobrepunham; fica a diferença entre a efetiva e a meta. O histórico da meta está no calendário do Copom.
- **Fluxo da indústria de fundos.** Saíram as linhas de captação, que repetiam as barras; fica o patrimônio por classe. O patrimônio do mês passa a ser a mediana dos últimos 5 dias completos: em junho de 2025 a soma da CVM saltou 6% por dois dias e aparecia como um pico.
- **Posicionamento e Política no celular.** As abas vêm antes do texto de abertura, que aparece só na primeira aba.
- **Tabelas.** Cabeçalho comprido quebra em linhas quando falta espaço. No celular, colunas de apoio (fonte, setor, unidade, data) vão para depois dos números.
- **Ao vivo.** Quando a B3 não responde, os quadros de DI, DAP e dólar futuro dizem isso em vez de ficar em branco.

## 30/12/2026: variação do DI e do DAP depois do fechamento

- **Antes:** no próprio dia, depois do fechamento e antes da coleta da noite, a variação comparava o último negócio com o ajuste do mesmo dia, que a B3 já mandava no lugar do anterior. Em 29/12 o DI jan/28 aparecia em +1 ponto-base contra 13,42%, quando o ajuste anterior era 13,47% (queda de cerca de 4). **Depois:** quando a coleta tem o pregão anterior, vale o ajuste dela, e o texto diz a data.

## 29/12/2026: revisão geral de contas, código e telas

- **P/L do Ibovespa.** Antes: a atualização do cadastro em 26/12 apagou a composição da unit da Klabin (5 ações), e ela saiu da conta em dois dias. **Depois:** a composição voltou, 23/12 e 28/12 foram refeitos (em 28/12, P/L de 9,46 para 9,50 e prêmio de 3,18 para 3,14 p.p.) e, quando a B3 não traz os proventos que permitem a conta, vale a última composição guardada. Um teste acusa papel do índice sem composição.
- **Aversão ao risco.** Antes: a semana em curso saía com a data da sexta seguinte (01/01/2027). **Depois:** leva a data do último dado.
- **Ao vivo.** Antes: depois do fechamento o número do dia ainda dizia "agora"; sem resposta da B3, dólar, DI e juro real ficavam em "–" no Resumo, a variação dos contratos levava 5 minutos para voltar e o gráfico dizia ao mesmo tempo "não há negócios" e "a B3 não respondeu". **Depois:** a partir das 18h35 vale a data do pregão; o Resumo abre com o último ajuste coletado e diz quando a B3 não informa a data do pregão; a data do pregão é pedida de novo a cada minuto; fica só o aviso certo.
- **Tabelas no celular.** Antes: em cerca de 35 tabelas o nome da primeira coluna ocupava a tela e escondia os números. **Depois:** o nome comprido quebra em linhas e ocupa 40% da largura. A inflação mensal abre no último mês divulgado, com as projeções à direita.
- **Posicionamento.** Antes: o bloco de regimes se repetia nas sete abas. **Depois:** aparece em Visão e cenários e em Sugestão de alocação.
- **Modo noturno.** A quinta cor dos gráficos era quase igual à primeira (dois azuis claros); agora é um azul mais escuro.
- **Assistente de pesquisa.** Todas as linhas de uma coluna usam as mesmas casas decimais.
- **Falhas.** Sete blocos que sumiam só com uma linha no log (painel global, crédito privado, últimas notícias, extras, expectativas do Focus e reação ao Copom) agora geram aviso no resumo da rodada no GitHub. A publicação não muda. O teste de contratos negociados da B3 usa amostra fixa: ele quebrou quando o DAP de jun/27 teve o primeiro negócio.

## 29/12/2026: RTK retirado das sessões do Claude Code

- A pedido do dono do repositório, porque a economia na conta não ficou provada. Saíram `.claude/hooks/instalar-rtk.sh`, os dois ganchos de `.claude/settings.json` (as permissões ficaram iguais) e a seção "Saída de comandos (RTK)" do `CLAUDE.md`. As regras de código mínimo (Ponytail) continuam. Site, dados e workflows não mudam.

## 29/12/2026: Mercado agora diz de quando é cada número

- **Faixa do alto.** Antes: parte era cotação de agora e parte vinha da última coleta, sem aviso. **Depois:** todo item mostra "agora", a data do fechamento ("fech. 28/12"), o mês nos indicadores mensais, "em 29/12" no que já vale no próprio dia (Selic) ou, nos contratos fora do pregão, "últ. negócio 28/12". Quando o dólar vem do futuro da B3, o nome vira "Dólar futuro"; antes da resposta da B3 é "Dólar PTAX"; o juro real ao vivo diz "DAP" e o vencimento.
- **DI, DAP e dólar futuro.** Antes: a variação fora do pregão não dizia contra o quê. **Depois:** um texto diz a data do último negócio e do ajuste usado na conta, que não mudou.
- **Ações do Ibovespa.** Antes: ao voltar para a aba, a tabela ficava em "–". **Depois:** o que já foi buscado aparece na hora, com aviso de "Buscando" para o resto. A tabela passa a ocupar a largura do quadro.
- **Celular.** O seletor de data ganhou nome para leitor de tela.
- **Limite.** O logo do TradingView sobre o primeiro rótulo do gráfico fica dentro do quadro deles; a página não consegue movê-lo.

## 28/12/2026: faixa do alto diz quando o número é de fechamento

- **Antes:** se a B3 não respondia, Ibovespa, dólar, DI e juro real mostravam o último fechamento sem aviso, ao lado de preços ao vivo. **Depois:** a data aparece ao lado do número ("fech. 23/12", "ajuste 23/12") e dá lugar à variação quando a cotação ao vivo chega. Contrato sem negócio no dia mostra "ajuste anterior".

## 28/12/2026: coleta que se recupera sozinha e bibliotecas no próprio site

- **Relatório da dívida (RMD).** Antes: a página do Tesouro Transparente passou a mostrar "Falha na integração THOT/3PRO", sem o anexo, e a coleta fiscal ficava vermelha todo dia. Depois: enquanto o próximo relatório está no prazo, vira aviso e os dados guardados continuam valendo; passado o prazo (7 dias além do fim do mês de publicação), volta a ser falha. Um anexo mais antigo que o guardado não sobrescreve os dados. A correção da página é do Tesouro.
- **Nova tentativa.** Antes: uma fonte que falhava só era pedida de novo na próxima rodada, e uma falha classificada como aviso esperava o dia útil seguinte. Depois: o que falhou é tentado de novo no fim da própria coleta (se houver folga de tempo), e o relógio roda a coleta mais uma vez uma hora depois.
- **D3 e Lucide.** Antes: vinham do cdn.jsdelivr.net e a página ficava em branco se ele falhasse. Depois: ficam em `scripts/vendor/` e são publicados com o site. O workflow "Atualizar bibliotecas do site" roda aos domingos, confere o hash do npm, espera 14 dias de vida da versão, testa o site e só então publica. Lucide passou de 0.469.0 para 1.91.0; D3 segue em 7.9.2.
- **Limites.** Fonte fora do ar, bloqueio, chave vencida e mudança de formato não se corrigem sozinhos. O D3 não muda de versão principal sem revisão. As fontes de texto (Google Fonts) continuam externas; se falharem, a página abre com a fonte do aparelho.

## 26/12/2026: rolagem direta, movimento fora do normal e janelas que nascem do clique

- **Rolagem.** Antes: no computador a página continuava deslizando depois que a roda do mouse parava. Depois: rola como o navegador, sem suavização (saiu a biblioteca Lenis).
- **Números do dia.** Antes: um movimento grande tinha a mesma aparência de um pequeno. Depois: um selo neutro "Fora do normal" mostra a variação do dia quando ela é de pelo menos 2 vezes a oscilação típica.
- **Menu e painel lateral.** Antes: apareciam secos. Depois: crescem em 160 ms a partir de onde a pessoa clicou; sem animação com "reduzir movimento".

## 25/12/2026: inflação e atividade dos países em dia

- **Mapa da inflação no mundo, meta e juro real.** Antes: quase todos os países paravam em outubro, porque a API do BIS saiu do ar em 23/12 e a coleta falhava todo dia. Depois: os dados vêm dos arquivos completos que o próprio BIS publica, e 20 dos 22 países mostram novembro. O mesmo leitor atende juros básicos, câmbio, crédito, hiato e balanços dos bancos centrais.
- **Sem esperar o BIS.** Antes: só os EUA eram completados por outra fonte. Depois: Brasil (Banco Central), Zona do Euro (Eurostat) e os demais (OCDE) também entram assim que saem. A Austrália passa a usar a série mensal; o BIS repetia o número do trimestre.
- **Arredondamento.** Antes: o mesmo número podia aparecer como 3,6 no mapa e 3,7 na tabela (Zona do Euro). Depois: iguais.
- **Produção industrial na comparação entre economias.** Antes: o Chile parava em 2023, o México não aparecia e o Brasil ficava um mês atrás. Depois: os três em dia.
- **FIDC.** Antes: a série começava em 2019, porque os arquivos anteriores não têm uma das colunas de atraso e eram recusados. Depois: começa em 2013, com aviso de que até outubro de 2019 o atraso cobre só parte dos créditos. Janeiro de 2026 segue sem dado, porque o arquivo da CVM está sem as tabelas; a página agora diz isso. A nota também explica que um só fundo de créditos vencidos responde pelo salto do atraso em 2019 e pela queda em 2024.

## 25/12/2026: sem citações de livros

Antes: fichas de indicadores, Quant Lab, dois estudos de caso e algumas aulas citavam títulos de livros. Depois: saem só as citações; explicações, fórmulas, artigos e fontes oficiais continuam iguais.

## 25/12/2026: ajustes da verificação completa

- **Links de aulas no celular.** Antes: em Entenda o momento, Assistente de pesquisa e Comunicação dos bancos centrais, títulos longos saíam da tela e ficavam cortados. Depois: quebram a linha.
- **"Nesta página" em Posicionamento.** Antes: a lista lateral mostrava sempre as seções da primeira aba. Depois: acompanha a aba aberta.
- **Variação do DI, do DAP e do dólar futuro ao vivo.** Antes: com a bolsa fechada e sem a data do pregão, a comparação usava o ajuste do próprio dia, e o sinal podia sair trocado (+3 em vez de −1 ponto-base). Depois: a variação só aparece quando a data é conhecida.
- **Laboratórios da Academia.** Saíram as indicações de livros; ficaram as fontes oficiais e os artigos.

## 25/12/2026: assunto das notícias de Política sai da manchete

- **Antes:** o assunto vinha também do resumo do feed, e notícia sem relação aparecia marcada (a indicação de um ministro do STF saía em "Previdência", e "banco de talentos" em "Crédito"). **Depois:** só a manchete conta, com palavras novas para fiscal, tributos e BRB.
- **Filtro por assunto:** antes, só alcançava as 400 manchetes mais recentes, cerca de dois dias. Depois: mostra as 60 mais recentes do filtro escolhido, e o texto da página diz isso (falava em três semanas).
- **Notícias fiscais:** "saldo" deixou de contar como LDO.

## 24/12/2026: revisão completa do site, dado por dado

**Dados e cálculos**

- **Calendário econômico:** a Nasdaq manda a variação no mês e a de 12 meses com o mesmo nome. Antes: o consenso de uma ficava ao lado do resultado da outra (PIB do Reino Unido em 22/12: consenso 1,9 e resultado 0,6). Depois: vale uma linha inteira por divulgação. O índice de surpresas usa esses dados. Divulgação remarcada aparece uma vez só, e o PCE e o IPCA dizem se são do mês, do trimestre ou de 12 meses.
- **Carteira dos fundos (CVM):** antes, os fundos de participações entravam só no fim dos trimestres e a fatia de ações subia e descia por isso. Depois: ficam fora, e o histórico foi recoletado.
- **Ibovespa contra emergentes e o mundo:** antes, o Ibovespa contava dividendos e os outros dois não. Depois: os três contam.
- **Faixa do alto, sem cotação ao vivo:** antes, "DI jan/28" mostrava o DI de 2 anos, e "Juro real (DAP)" mostrava a NTN-B de 10 anos. Depois: o contrato certo e o nome certo.
- **Movimento dos vértices do DI:** "Principais" passa a mostrar os contratos de janeiro, os mais negociados.
- **Duration das NTN-B:** deixou de ficar vazia no dia mais novo.
- **Data do dia:** crédito privado e indicadores próprios usam a data de Brasília.

**Academia**

- **Gráficos de cerca de 50 aulas e de 2 casos:** antes, séries de tamanhos muito diferentes dividiam o mesmo eixo e uma delas virava uma reta no zero (dólar e Ibovespa, por exemplo). Depois: cada unidade tem o seu gráfico, com o mesmo período, ou as linhas começam em 100.
- **CDI contra Selic (aula de pós-fixados):** antes, comparava o índice acumulado do CDI com a taxa Selic. Depois: compara as duas taxas.
- **Textos que não batiam com o gráfico:** estresse de 2023, juro neutro dos EUA, taxas reais acima de 7%, VIX de 2008 e de 2020 e datas de início das séries.
- **"Como ler" de 13 simuladores:** deixou de citar controles que o simulador não tem.
- **Contas e regras corrigidas** nas aulas de carbono, lei fundamental, resultado e pós-fixados.

**Rótulos:** decimais com vírgula, "–null" na página ao vivo, linha da meta do Fed, intervalo da meta de inflação, singular e plural nos quadros e nomes de setores.

## 24/12/2026: gráfico vazio na aula de sinais

Antes: a aula de construir e testar um sinal usava uma série de texto (regime da economia), e o gráfico saía vazio, com "NaN" no rótulo. Depois: usa o indicador antecedente do Brasil. Um teste impede séries de texto nos gráficos das aulas.

## 24/12/2026: trilhas da Academia viram cursos (5º lote)

Antes: 279 aulas em 20 trilhas; as cinco trilhas de base tinham poucas aulas, não havia trilha sobre ASG, nem aulas de contabilidade de custos e de análise gráfica. Depois, 313 aulas em 21 trilhas:

- **Política monetária (11 aulas), Política fiscal (10), Fundamentos (9), Métodos quantitativos (9) e Gestão de investimentos (7):** ampliadas e divididas em módulos.
- **ASG e investimento sustentável (trilha nova):** 14 aulas (materialidade, clima, carbono, natureza, pessoas, governança, notas, valuation, evidência, títulos rotulados, engajamento, regras e um caso completo).
- **Contabilidade:** módulo novo de custos e gestão, com 4 aulas (controles internos, custos e ponto de equilíbrio, custeio por atividades e decisões, orçamento e custo-padrão).
- **Análise de ações:** aula de análise gráfica, com o que a evidência sustenta.
- **Tópicos acrescentados em aulas prontas:** armadilha da liquidez, curva de Laffer, custos da inflação, conselho da moeda, curva de Beveridge, elasticidade cruzada, agente e principal, incidência de impostos, Chebyshev, contagens e regressão quantílica, numerário, rho, cópula, swap de variância, duration por vértice, LIG, CCB, linhas do mercado, padrões de desempenho e análise vertical e horizontal.

## 24/12/2026: trilhas da Academia viram cursos (4º lote)

Antes: macro internacional e gestão de carteiras tinham 6 aulas cada, e não havia trilha sobre investimentos alternativos. Depois, com 20 aulas novas:

- **Macro internacional:** 11 aulas (vantagem comparativa, tarifas e acordos, leitura de cotações, o que move o câmbio e geopolítica).
- **Gestão de carteiras e risco:** 13 aulas (ETFs, lei fundamental da gestão ativa, execução de ordens, economia e preços de ativos, comportamento do investidor, otimização e ética).
- **Investimentos alternativos (trilha nova):** 8 aulas (estrutura e taxas dos fundos fechados, imóveis, fundos imobiliários, infraestrutura e terras, matérias-primas, capital privado, fundos multimercado e ativos digitais).

## 24/12/2026: trilhas da Academia viram cursos (3º lote)

Antes: ações, derivativos, renda fixa, títulos públicos e crédito tinham de 5 a 9 aulas cada. Depois, com 40 aulas novas:

- **Análise de ações:** 12 aulas em módulos (mercado, índices, eventos societários, eficiência, qualidade do negócio, governança, tese e regras de compra e venda).
- **Derivativos:** 21 aulas (hedge, termo, limites de preço, estratégias, árvore binomial, processos de preço, volatilidade, métodos numéricos, exóticas, modelos de juros, risco de contraparte, commodities e casos de perda).
- **Renda fixa:** 16 aulas (mercado, amortização, retorno e reinvestimento, pós-fixados, impostos, medidas de spread, imunização, VaR e opções embutidas).
- **Títulos públicos:** 8 aulas (NTN-B a fundo, dívida externa e cupom cambial, teorias da curva).
- **Crédito:** 15 aulas (modelos de default, escores, recuperação, risco de carteira, infraestrutura e carteiras de empréstimos).

Os textos de CRI, CRA e letras já trazem o imposto de 5% para títulos emitidos a partir de 1º de janeiro de 2027.

## 24/12/2026: trilhas da Academia viram cursos (2º lote)

Antes: microeconomia, contabilidade, finanças corporativas e valuation tinham de 5 a 7 aulas cada. Depois:

- **Microeconomia:** 19 aulas em 4 módulos (preferências, custos, estruturas de mercado, equilíbrio geral, externalidades, jogos, leilões, informação assimétrica e economia comportamental).
- **Contabilidade:** 18 aulas em 5 módulos (escrituração, estoques, imobilizado, arrendamento, tributos, consolidação, instrumentos financeiros, bancos e seguradoras, projeções e sinais de fraude).
- **Finanças corporativas:** 17 aulas em 4 módulos (projetos, custo de capital, emissões, conversíveis, tesouraria, gestão de risco, projetos no exterior, reestruturações e recuperação judicial).
- **Valuation:** 18 aulas em 5 módulos (prêmio de risco no Brasil, dividendos, ponte até a ação, EVA, múltiplos por setor, empresas jovens, maduras, bancos, cíclicas, intangíveis, fechadas e cenários).

As aulas deixaram de trazer o bloco de referências e as indicações de leitura. Leis e normas continuam citadas no texto; casos de empresas e gráficos continuam com fonte. Os botões de aula lida e de próxima aula ficam no fim dos exercícios.

## 24/12/2026: página travada quando as debêntures saem antes das NTN-B

Antes: em véspera de feriado a ANBIMA publicou as debêntures do dia horas antes das NTN-B. Sem a taxa de referência, o gráfico de spreads em IPCA ficava vazio, o teste de fumaça reprovava e a página inteira deixava de ser atualizada. Depois: o painel de crédito só usa um dia quando as NTN-B dele também existem; até lá mostra o dia anterior.

## 24/12/2026: trilhas da Academia viram cursos (1º lote)

Antes: cada trilha era uma lista de 5 a 9 aulas. Depois: cada trilha passa a ser um curso dividido em módulos, na ordem de estudo. Neste lote entram 55 aulas novas:

- **Macroeconomia:** de 6 para 25 aulas (contas dos setores, moeda, longo prazo, mercado de trabalho, consumo, investimento, economia aberta, crises cambiais, regras de política, escolas de pensamento, inflação brasileira e grandes crises).
- **Econometria:** de 6 para 32 aulas (regressão múltipla, variáveis instrumentais, painel, avaliação de políticas, logit, GMM, séries temporais, GARCH, VAR, cointegração, aprendizado de máquina e projeto empírico).
- **Estatística:** de 5 para 15 aulas (amostras, associação, distribuições, intervalos, testes, análise de variância e métodos não paramétricos).

Na página, cada módulo abre e fecha; com uma trilha só na tela, todos abrem.

## 24/12/2026: conferência de todas as contas

Todas as contas do site foram refeitas a partir dos dados brutos, com código separado do site: curvas, taxas a termo, duration, Selic implícita, índices próprios, inflação, fiscal, crédito, bolsa, exterior, índices globais, modelos (curva de Phillips, prêmio de prazo, nowcasts), calculadoras, laboratórios e os 185 exercícios numéricos da Academia. Quase tudo bateu. O que estava errado:

- **Juro real por país (Exterior).** Antes: juro menos inflação. O Brasil aparecia com 8,9% numa página e 8,5% em outra. Depois: (1 + juro) ÷ (1 + inflação) − 1, como no resto do site.
- **Variação em 3 meses dos índices próprios.** Antes: comparava o mês em curso, em que faltam componentes, com um mês completo. O estresse fiscal parecia subir e na verdade caía. Depois: só entram os componentes que existem nos dois meses.
- **Ancoragem das expectativas.** Antes: quando 1º de janeiro cai numa sexta, a troca de ano entrava como mudança de expectativa (2016 e 2021; aconteceria de novo em janeiro de 2027). Depois: vale o ano da pesquisa.
- **Consumo de energia contra um ano antes.** Antes: três meses incompletos na fonte deslocavam a comparação entre 2014 e 2016 (até 8 p.p.). Depois: compara sempre com o mesmo mês.
- **Laboratório de diversificação.** Antes: o peso da carteira de menor risco vinha arredondado de 5 em 5, e correlação negativa deixava a tabela sem número. Depois: peso exato e aviso de quando a correlação é impossível.

## 24/12/2026: outros tipos de gráfico onde a linha não ajudava

Antes: várias seções tinham de quatro a dez linhas quase iguais, ou usavam linha para números que somam um total ou que trocam de sinal todo mês.

Depois:

- **Comparar curvas** (NTN-B, curva ANBIMA e Treasuries): duas curvas e, embaixo, colunas com a diferença de cada prazo em pontos-base.
- **Composição da dívida e apostas do Copom:** área empilhada até 100%.
- **O que faz a dívida subir:** colunas empilhadas com as quatro partes e uma linha com o total.
- **Captação dos fundos de crédito, PIB contra o trimestre anterior, surpresas de inflação e vendas nos leilões:** colunas.
- **Termômetros de recessão:** uma faixa por sinal, mês a mês, em vez de uma linha que só contava os acesos.
- **DI e DAP no dia:** com mais de seis contratos marcados, mapa de hora por contrato.
- **Núcleos do IPCA:** faixa do menor ao maior com a média. O botão "Cada núcleo" mostra as sete linhas.
- **Comparação entre países:** um país em destaque, que você escolhe, e os outros em cinza com o nome na ponta.

Também: a página Exterior passa a usar o preço mais novo dos futuros de Fed Funds, como o Resumo (uma dizia 86% e a outra 84%), e a soma das chances de alta do Copom não perde mais um décimo no arredondamento.

## 24/12/2026: gráficos mais fáceis de ler, com um código de cores só

Antes: a alta de juros aparecia em quatro cores diferentes conforme a página; LFT, NTN-B e prefixado trocavam de cor entre as abas; alguns gráficos não tinham legenda; no celular faltava o último valor das linhas; títulos com poucos meses para vencer achatavam a curva inteira; e botões de 5 e 10 anos apareciam em séries de um mês.

Depois:

- **Cor da variação.** Taxas e spreads: azul = subiu, laranja = caiu, em tabelas, mapas e barras. Verde e vermelho ficam para retorno e para a decisão de juros (corte e alta).
- **Cor do título.** LFT e pós-fixados, NTN-B e IPCA+, prefixados e câmbio têm a mesma cor em todas as páginas (`corTitulo`). Nos cenários, a linha do gráfico usa a cor do cartão.
- **Legenda e etiquetas.** Todo gráfico com mais de uma linha tem legenda. Barra é quadrado e ponto solto é círculo. O último valor aparece no celular (até três linhas) e em gráficos de até nove linhas.
- **Curvas reais.** Prazos de menos de um ano e meio saem do gráfico das NTN-B, do DAP e da curva ANBIMA: a taxa deles reflete a inflação já contratada. As tabelas continuam completas.
- **Períodos.** Só aparecem os botões que o histórico cobre, com o mesmo desenho em todas as abas. O eixo mostra "jan/26" no lugar de "01/01/26".
- **Marcos.** Só há linha de evento quando o nome cabe; os demais aparecem ao passar o mouse. Gráficos dos EUA mostram eventos do exterior, não do Brasil.
- **Mapas de calor.** Abrem nos dias mais recentes. No modo noturno, as altas de 0,25 a 1,00 têm tons bem separados.
- **Outros.** Barras não cobrem mais os números do eixo; o relógio de regimes tem os números na borda e a data de início do rastro; o botão "Seções", no celular, aparece só ao rolar para cima.

## 24/12/2026: correção de números e site só de análise macroeconômica

Revisão de todas as páginas, abas e botões.

Antes e depois, por erro:

- **Fed.** A página Posicionamento dizia que o mercado via 22 pontos-base de alta "até julho"; o certo era perto de 62. A coleta de 24/12 trouxe só 10 dos 15 contratos de Fed Funds, e a conta parava em janeiro. Agora uma coleta sem todos os contratos das próximas reuniões é ignorada (vale a última completa, por até 10 dias), a coleta tenta cada contrato três vezes, e a frase só aparece quando a reunião de julho está na conta.
- **DI, DAP e dólar futuro com a bolsa fechada.** A variação comparava o último negócio com o ajuste de dois dias antes. Agora compara com o ajuste anterior ao pregão mostrado, e os rótulos dizem a data ("Último pregão, 23/12") em vez de "hoje".
- **"No ano" e "No mês" nos gráficos de retorno acumulado.** Partiam do primeiro pregão do período e deixavam o retorno dele de fora (80/20: 7,34% no gráfico e 7,95% na tabela). Agora partem do último valor anterior ao período, como as tabelas.
- **Núcleos do IPCA.** A página Brasil usava a média de quatro (4,40%) e a Economia real, a de sete (4,20%). As duas usam os sete.
- **PIB do Focus.** 1,6949% virava 1,70% na página Fiscal, por dois arredondamentos. Agora 1,69%, como na página Brasil.
- **Núcleo do PCE no calendário.** O dado do mês, o de 12 meses e o do trimestre anualizado tinham o mesmo nome. Agora o nome diz qual é.
- **Movimentos da curva.** Quando os juros curtos caem e os longos sobem (ou o contrário), o texto diz "torção", e não mais "queda" ou "alta".
- **CFTC.** Uma posição vendida, mas menor que o normal, aparecia como "muito comprada". Agora: "bem menos vendida que o normal".
- **Yield do IRF-M.** No primeiro dia útil de vários trimestres há uma queda de 1 a 5 pontos que dura um dia, quando vence uma LTN. O gráfico deixa esses dias vazios; o arquivo não muda.
- **Regimes.** As páginas Posicionamento e Indicadores próprios usam os mesmos quatro nomes (Recuperação, Aquecimento, Estagflação e Desaceleração) e explicam por que podem discordar: usam dados diferentes.
- **Índices globais.** Um ETF com um dia a menos de dado começava os prazos em outra data que os demais.
- **Textos.** "rendeu −0,02 p.p. abaixo do CDI", "captação líquida de R$ −14,7 bi", "+0 bps", "1 anos", datas "2012-03", hífen no lugar do sinal de menos e milhares sem ponto. A frase do Copom soma as chances de alta e de corte, em vez de citar só a segunda maior.

O site passa a tratar só de economia e mercado: saíram os textos, tabelas, aulas e termos de outros assuntos, e o filtro de notícias foi ampliado.

Testes novos em `testes/test_revisao_2412.py` e `testes/test_juros_prob.py`.

## 23/12/2026: conferência dos rótulos de todos os gráficos

Antes: no mesmo gráfico, a etiqueta do último valor saía em formatos diferentes ("US$ 66,8 bi" ao lado de "−54"), e duas linhas perto do topo podiam trocar a ordem das etiquetas. Séries mensais curtas (FIDC, captação dos fundos) mostravam dias no eixo ("06/09, 13/09"). Os contratos futuros dos EUA apareciam como "−81,465k". O botão "No mês" deixava vazios os gráficos de dado mensal. No celular, os diagramas de transmissão encolhiam até a letra sumir, e os meses da sazonalidade do IPCA e os regimes do Quant Lab ficavam grudados.

Depois: as etiquetas de um gráfico usam todas o mesmo formato e seguem a ordem das linhas. Série mensal mostra "abr/26" embaixo de cada mês. Milhares aparecem como "−81,5 mil". "No mês" some quando o dado é mensal, e "No ano", quando é anual. No celular, os diagramas correm para o lado, e os nomes que se encostariam são alternados ou ficam em duas alturas. Zero não leva mais sinal. O texto do histórico das expectativas diz onde está o número de respondentes. Nenhum dado ou cálculo mudou.

## 23/12/2026: trajetória da Selic com os valores num quadro

Antes: em "Explorar trajetória", os valores do DI e do termo de cada ano ficavam ao lado dos pontos e se sobrepunham, porque as duas curvas andam quase juntas.

Depois: as linhas ficam só com os pontos, e os valores vão num quadro no mesmo gráfico, com uma coluna por dezembro e uma linha para DI do vértice, termo do ano e Focus. No celular, o quadro mostra um ano sim, outro não; a tabela do Resumo continua com todos. Os três números à esquerda não quebram mais de linha.

## 23/12/2026: eixo dos gráficos se ajusta quando a legenda esconde linhas

Antes: nos gráficos que partem sempre do zero (ex.: spread das debêntures), esconder uma linha pela legenda não mudava o eixo, e a que ficava aparecia achatada.

Depois: com alguma linha escondida, o eixo usa a faixa das que ficaram, em todos os gráficos de linha do site. Com todas visíveis, nada muda. O zero continua quando a série cruza o zero ou fica perto dele, e em colunas e áreas. Se a faixa estreita repetiria o rótulo do eixo ("10 · 10 · 11"), entram as casas decimais que faltam.

Teste: `test_montar_inflacao_plausivel` aceita o mês em que só o IPCA-15 saiu.

## 23/12/2026: Mercado agora com o mesmo desenho em todas as abas

Antes: Bolsa EUA, Dólar à vista, Moedas, Índices do mundo, Commodities e Cripto usavam o quadro completo do TradingView (área azul, grade, volume). A variação ao lado do preço era a do último minuto, não a do dia.

Depois: o gráfico do dia dessas abas segue o da Bolsa Brasil: linha na cor da marca, sem grade nem volume, preço grande em cima e eixo à esquerda. A variação passou a ser a do dia, igual à da tabela.

Como: quadro `symbol-overview` do TradingView (função `avDiaTV`). Os dados continuam vindo dele, porque a B3 só cobre o Brasil. Limites: o selo do TradingView fica no gráfico e não há linha tracejada do fechamento anterior.

## 23/12/2026: Índices globais com as duas contas da proteção para o real

Antes: a linha protegida usava só CDI − juro dos EUA, que rendeu mais que a conta com o custo de mercado.

Depois: US Aggregate e Global Aggregate protegidos aparecem nas duas contas (CDI − juro dos EUA e custo da B3). A frase-resumo considera a do custo da B3. O índice 80/20 não mudou.

## 23/12/2026: prazos nos gráficos da página Mercado agora

Antes: os gráficos da página ao vivo mostravam só o pregão do dia, sem como saber se a queda de hoje contraria ou continua a dos últimos dias.

Depois: botões de prazo (1 dia, 5 dias, 1, 3 e 6 meses, 1 e 5 anos) em todos os gráficos de ativo: ações, Ibovespa, EUA, DI, DAP, dólar, moedas, índices, commodities e cripto. A variação ao lado do preço acompanha o prazo, e o prazo escolhido vale para a próxima aba.

Como: TradingView nos prazos acima de 1 dia; DI, DAP e dólar futuro usam os ajustes diários da B3 já guardados no repositório, com a cotação de agora na ponta. Detalhes em `METODOLOGIA.md`. Os gráficos do painel lateral em 1 mês passam a mostrar dia e mês no eixo (antes repetiam o mesmo mês). As tabelas, os mapas de calor e as maiores altas e baixas continuam só com a variação do dia.

Correção: o teste da inflação falhava entre a saída do IPCA-15 e a do IPCA, porque lia o mês que ainda não tem IPCA.

## 23/12/2026: página Mercado agora – ao vivo

Antes: as cotações ao vivo apareciam só como números soltos no Resumo (Ibovespa, dólar, DI e DAP), sem lugar para ver várias ações nem o gráfico do dia.

Depois: nova página em Mercados (`aovivo.html`), abaixo de "Fluxo, Ibovespa e fundos", com onze abas que só carregam quando abertas: Bolsa Brasil (76 ações do Ibovespa, com o dia de cada uma), Bolsa EUA, DI, DAP, Dólar, Moedas, Índices do mundo, Mapa de calor, Maiores altas e baixas, Commodities e Cripto.

Como: B3 (cotação e negócios do dia), AwesomeAPI (dólar à vista) e quadros do TradingView, todos buscados pelo navegador de quem abre; nada é gravado no repositório. Limites: fora do Brasil os índices e as commodities são contratos (CFDs) que acompanham o ativo; minério de ferro não tem cotação ao vivo gratuita; o S&P 500 oficial e o VIX oficial não são liberados nos quadros.

Correção no mesmo dia: a tabela de dólar futuro listava as opções que a B3 manda junto com os contratos (e, se o futuro estivesse sem preço, o dólar reserva do site podia pegar o preço de uma opção); agora só entram futuros. A aba Dólar passou a usar a mesma leitura da AwesomeAPI do topo, um pedido por minuto em vez de dois. Essa correção, publicada, tirou por alguns minutos a ordem de vencimento dos contratos de DI, DAP e dólar (tabelas e curva); foi consertada em seguida, com teste.

## 23/12/2026: ajustes no Resumo e nos gráficos

Antes: a Selic mostrava três anos de uma taxa a termo da ANBIMA; cada número do quadro abria um só histórico; Política e Posicionamento ficavam em blocos recolhidos no pé do resumo; os extremos olhavam 10 anos; as legendas sobre os gráficos seguiam a ordem das séries.

Depois:

- Selic até dez/30, com o DI do vértice (F28 a F31) e a taxa a termo de cada ano, da curva da B3, ao lado do Focus, também em tabela.
- Números do dia com setas: DI de janeiro, DAP por ano, NTN-B por prazo constante e por vencimento, contratos de dólar futuro e Treasuries de 3 meses a 30 anos (`scripts/numeros_vertices.py`).
- Dólar futuro por contrato passa a ser coletado (`dados/b3/ajustes_dol.csv`, desde 16/11/2021).
- Resumo do dia com os botões Resumo do dia, Posicionamento e Política; os níveis de leitura ficam dentro do primeiro.
- Extremos históricos em 5 ou 10 anos, abrindo em 5.
- Dois eventos novos em "Eventos que mais pesam" (juros altos no mundo e investimento em inteligência artificial), fixos: se a rotina diária os tirar, a página mostra a cópia de `config/eventos_fixos.json`.
- Explicação dos núcleos EX0, EX3, MS e DP ao passar o mouse ou tocar.
- Legendas sobre os gráficos do maior para o menor valor, a cada ponto.

## 23/12/2026: crédito privado com spread médio, incentivadas, FIDC, captação e carteira dos fundos

Antes: a aba Crédito privado mostrava medianas do mercado todo, sem separar as incentivadas, sem índices lado a lado e sem dados de FIDC ou dos fundos.

Depois:

- Spread médio em DI+ e nas incentivadas, o diferencial entre os dois e a variação de fim de mês.
- Tabela dos índices IDA e a linha das incentivadas no prêmio de 12 meses sobre o IMA-B.
- FIDC (patrimônio, direitos creditórios, atraso e setor), captação dos fundos de crédito e de infraestrutura e participação de crédito e ações no patrimônio dos fundos, com três coletores novos (`fidc.py`, `fluxo_credito.py`, `fundos_carteira.py`) na coleta completa. Os blocos aparecem quando a primeira coleta gravar os dados; o histórico se completa em alguns dias.
- Correção: papel sem preço na carteira do IDA (taxa e duration zero) deixou de ser lido como taxa zero.

## 23/12/2026: página Índices globais

Antes: os ETFs de ações e renda fixa globais só apareciam soltos na aba Gráficos e na página Exterior, sem explicar o que cada índice é.

Depois:

- Nova página no menu Mercados, `indicesglobais.html`: ranking por prazo, tabela por prazo e ano a ano, gráfico de comparação, em R$ e US$, e guia do que cada índice tem e das diferenças.
- Coleta ganha VT, VWRA (FTSE All-World) e BNDX; eles aparecem na página e na aba Gráficos depois da primeira coleta completa.
- Duas fichas novas no catálogo (índices de ações e de renda fixa).

## 23/12/2026: alerta de falha só quando o dado não chega

Antes: qualquer fonte fora numa rodada intermediária mandava o e-mail de falha, mesmo que o dado chegasse horas depois, e o motivo só aparecia no log. Uma rodada que esperava na fila trabalhava com os dados de antes da anterior. Um pedido lento à B3 derrubava a coleta exterior inteira.

Depois:

- A coleta diária só fica vermelha se o dado não chegar até a completa das 21h30, ou se a falha já vier de um dia anterior. Antes disso vira aviso e o `vigia_coletas.py` tenta de novo uma hora depois (`dados/pendencias_coleta.json`).
- A coleta exterior fica vermelha na segunda falha seguida de download (`data/pendencia_coleta.json`); a falha de validação continua vermelha na hora. A B3 ganha 4 tentativas.
- Cada falha mostra o motivo no resumo e nas anotações da rodada.
- As coletas partem da ponta do branch no momento em que começam.
- O relógio das coletas repete a leitura da API do GitHub antes de desistir.

## 23/12/2026: correções nos pacotes de dados abertos

Antes: a tabela das projeções do Fed ficava sem os futuros de 2027 quando a coleta do dia ainda não tinha os contratos longos; a página de dados mostraria as projeções como se fossem dados de 2029; e o eixo do risco geopolítico do Brasil repetia rótulos.

Depois:

- Projeções do Fed: os futuros são do último dia que tem o contrato de dezembro do ano seguinte.
- `dados/macro/fed_sep.csv`: `ref` é o ano projetado (ou a reunião, no longo prazo) e `data` é o dia da publicação.
- Risco geopolítico do Brasil: eixo com duas casas e nota dizendo que o gráfico do Brasil é mensal.

## 22/12/2026: o mesmo tom em todos os textos do dia

Antes: só a leitura do dia tinha voz de newsletter. "Em 30 segundos" era uma lista de percentuais, "Análise completa" trazia uma manchete por região, e as aberturas de Política e de Posicionamento eram um bloco só, cheio de números.

Depois:

- Resumo do dia: abaixo da leitura, os botões "Política" e "Posicionamento" abrem o texto ali mesmo e, no fim, levam à aba. O quadro de política que ficava mais abaixo na página saiu, porque o texto subiu para o botão. Os dois também entram no índice "Nesta edição".
- "Em 30 segundos" em até 115 palavras, e "Análise completa" com uma pequena história por região (`titulo` e `leitura` em `focos`; sem eles, a página mostra a manchete, como antes).
- Aberturas de Política e de Posicionamento em parágrafos. Diagnóstico, ideias, projetos, cenários e probabilidades não mudaram.
- As próximas datas de Política voltam a aparecer do dia 20 em diante: a comparação usava o dia antes do ano.
- Regras de tom no `_estilo` de `config/cenario.json` e no `_comentario` dos outros dois arquivos; `resumo_diario.py conferir` confere tamanhos, números, travessão, primeira pessoa e conselho de compra ou venda em todos.

## 22/12/2026: seis pacotes de dados abertos

Antes: o site não mostrava as projeções do Fed, o peso da dívida das famílias, as expectativas do Focus para preços por grupo, emprego e contas externas, outras medidas de núcleo dos EUA, o swap cambial do BC nem um índice de risco geopolítico.

Depois:

- **Exterior, Global Macro**: projeções do Fed (SEP) contra os futuros de Fed funds; inflação subjacente (CPI mediano, preços rígidos, PCE de média aparada) e custo do emprego; risco geopolítico (índice GPR).
- **Brasil, Política monetária**: dívida e renda das famílias e juros do crédito livre; swap cambial e linhas de dólar com recompra; Focus de IPCA por grupo, desocupação, conta corrente, balança e investimento direto.
- Cinco fichas novas no catálogo e a ficha do Focus ampliada.

Como: códigos novos nas listas SGS e FRED de `macro.py`; `coleta_extra.py` (Focus, SEP e GPR); `extra_painel.py` (quadros). As fontes sem chave foram testadas de fato no GitHub Actions em 22/12; as do FRED entram na primeira coleta. Ficaram fora: o cronograma de vencimentos do swap (o endereço aberto do BC deixou de entregar o arquivo).

## 22/12/2026: aviso de leilões parados em 10 dias

- Leilões de Treasuries: a página avisa que a base do Tesouro parou depois de 10 dias sem resultado, e não mais de 30. Há leilão toda semana; o maior intervalo desde 2000 é de 8 dias.

## 22/12/2026: segunda leva das correções da revisão

Continuação da primeira leva, com os achados que ficaram para depois.

- Calendário econômico: a Nasdaq guarda sob a data D o que saiu em D−1. A coleta pede o dia seguinte, e o histórico foi corrigido em um dia. As divulgações de sexta, como o payroll, não vinham e foram buscadas desde 2023, junto com as de sábado (8.774 eventos a mais; nenhuma sexta ficou vazia). A Nasdaq às vezes responde vazio para um dia que tem dados, e por isso o dia útil vazio é pedido de novo. A hora também estava errada em uma hora durante o horário de verão dos EUA (o IPCA aparecia às 8h).
- Calendário da semana: a divulgação do IBGE que já veio da Nasdaq não aparece duas vezes.
- Índice de surpresas: só com pelo menos 4 divulgações em 30 dias. Onde faltam, a linha se interrompe em vez de ligar os dois lados. Consenso de outra base na inflação ao consumidor não vira surpresa. A reunião do Fed de outubro de 2027, sem decisão de juros, saiu da agenda.
- Indicador antecedente da OCDE: na tarde de 22/12 a OCDE devolveu só parte dos meses, e a coleta gravava por cima. Saíram 239 meses dos EUA. O histórico voltou, e agora o que já está guardado fica.
- Leilões do Tesouro americano: a base antiga parou em 15/10/2026, e o Tesouro publicou outra no lugar (Treasury Securities Auctions Data, atualizada). A nova traz os 78 resultados que faltavam e os 5 já anunciados, por isso a leitura dos comunicados em PDF, da entrada "dados que faltavam no site", saiu do código. Os leilões que os PDFs trouxeram têm os mesmos valores na base nova. Prazos em português ("19 anos e 11 meses").
- Coletas: pregão de 16/12 recuperado; falhas que passavam em silêncio agora contam como falha, inclusive o dia que a Nasdaq devolve vazio; quando uma tarefa passa do limite de 12 minutos, as séries do Banco Central e do FRED que já tinham vindo são gravadas; página de erro com código 200 é pedida de novo; DI1 e DAP do último pregão guardado são sempre baixados outra vez, também depois de feriado. Testes das contas centrais com valores calculados à mão.
- Política: três trechos suprimidos pela Câmara, corte de 20% nos benefícios tributários e data do PL 4.632 na comissão. A página avisa quando uma proposta andou depois de o texto ser escrito, também quando o voto é na outra Casa.
- Telas: eixos sem ano repetido e meses em português; nas séries anuais, o ano fica embaixo do ponto (o pico de 2020 aparecia sob "2021"); projeção da "Dívida pública no mundo" pontilhada; nove cores para os grupos do IPCA; a busca avisa quando o índice não carrega; na impressão, a tabela mais larga que a folha quebra o texto das células e, se ainda não couber, sai em folha deitada.
- Quant Lab: o backtest só começa quando o caixa tem dado (antes, o CDI anterior a 2008 valia 0%) e usa as datas do ativo; no estresse, choques diários não somem quando há série mensal, e a conta mensal vai do fim de mês mais próximo do começo ao mais próximo do fim do episódio; no VaR de taxas, a perda é a alta da taxa; Cornish-Fisher só aparece quando vale; 12 meses contados pela data; tutoriais iguais ao que a ferramenta faz; o Ibovespa não é mais descrito como sem dividendos.
- Academia: núcleo do IPCA em 12 meses no gráfico da aula de inflação (série nova `nucleo_ms12`); lastro de FIDC conferido pelo gestor na compra (Resolução CVM 175); casos Light e Banco Master atualizados; laboratório de títulos com prazo quebrado; laboratório de diversificação só fala em ganho quando ele existe; números de reservas, primário e dívida conferidos com as séries.
- Assistente: ativos por regime comparados com o CDI dos mesmos meses.
- Fiscal: a base do simulador segue o Focus ano a ano (antes, um custo único acertava 2035 e ficava 4 pontos abaixo do Focus em 2029), com o primário de cada ano até 2035 (antes parava em 2030). O primário "que estabiliza" passa a ser o que traz a dívida de volta ao nível de hoje no fim do horizonte.
- Fundos: patrimônio só de dia completo; nos dois dias mais recentes faltavam fundos grandes, e a soma caía 5%.
- Exterior: inflação do Brasil na comparação entre países pelo IPCA do mês, e não pelo dado do BIS, que chega semanas depois; preço do ACWI na mesma data da variação.
- Juros: no comparador de prefixado, pós-fixado e IPCA+, o empate usa a mesma taxa na frase e na tabela.
- Posicionamento: textos que falam de 2027 usam o número de 2027 também depois da virada do ano; a visão sobre prefixados não contradiz mais a ordem das ideias.
- `resumo_diario.py`: `mudancas` e `focos` em formato errado não derrubam a página inicial.
- Entenda e glossário: nove núcleos do IPCA; Fed funds efetivo é mediana; contagens de aulas e laboratórios que envelheciam saíram.
- Fica de fora: prazo de atualização por série no catálogo e a suíte completa de testes dentro da coleta.

## 22/12/2026: botão “Entenda” no Monitor de mercado

- O painel do gráfico ganhou, logo abaixo do número, o botão “Entenda este indicador” com o que o indicador mede e o que o nível de agora quer dizer, calculado a cada geração. A explicação completa (ficha), que ficava no rodapé do painel, abre por dentro dele.
- Eixo do gráfico do painel sem rótulos repetidos; NFCI, VIX e dólar global com as casas do número do topo.
- Variação que arredonda para zero aparece sem sinal de menos.

## 22/12/2026: dados que faltavam no site

- Leitura dos comunicados, depois da primeira coleta: entraram 22 leilões (30/11 a 21/12) sem a fatia por comprador. A leitura do quadro ficou tolerante aos pontos de preenchimento; dia já completo não é relido e número de comunicado inexistente encerra o dia, para o período desde 16/10 se completar em poucas rodadas. O gráfico de emissões omite o mês com mais de 7 dias sem leilão registrado.
- Leilões de Treasuries: a base Auctions Query (Fiscal Data) não traz resultado desde 15/10/2026. A coleta passa a ler os comunicados de resultado em PDF do próprio Tesouro, no Fiscal Data, para os dias que a base não traz; só entra o comunicado cujo bid-to-cover fecha com a conta que ele mostra, e a fatia por comprador fica vazia quando o quadro não fecha.
- Mapa da inflação e mapa da atividade: na última coluna, o país sem o mês de referência mostra o último dado dele, em cinza e com o mês escrito. A "Leitura da data" diz o mês de quem está em outro mês (antes dizia "até out/26" e citava os EUA com o número de set/26).
- Inflação dos EUA: os meses que o BIS ainda não traz vêm do CPI sem ajuste sazonal (FRED `CPIAUCNS`, série nova). Out/2026 não tem conta de 12 meses porque out/2025 não foi divulgado.
- TGA: as linhas antigas passam a ter o mesmo nome das novas (a série parecia duas, uma parada em 21/10). Valores iguais.
- P/L do Ibovespa: quando a B3 responde com uma página no lugar da carteira (falha da manhã de 22/12), a coleta tenta de novo.
- Câmbio real (BCB 11752): sem mudança; a API do BC entregou dados até set/26 na coleta de 22/12.

## 22/12/2026: consertos da primeira leva

Uma conferência independente do que foi publicado às 11h04 achou três defeitos no ar e um na rotina do resumo.

- Sugestão de alocação: em telas de 900 px ou mais, a frase "Fica neutro porque os dois sinais se anulam" era impressa em cima do argumento em três classes. Agora fica acima dele.
- Leilões: a regra da oferta conjunta vale só para LFT e NTN-B. LTN e NTN-F tinham ofertas iguais, mas separadas, e a regra dobrava a colocação nas semanas de demanda fraca (NTN-F em outubro de 2015: 100% na página, 38% certo).
- Proventos: `dados/b3/proventos.csv` refeito com a regra que já estava no código. Dividendo em 12 meses da CPFE3 de 17,6% para 8,8%. O do índice vai de 4,7% para 5,0%, porque entram também os proventos com data de 21/12, como os da Petrobras.
- `resumo_diario.py conferir`: não barra mais "Minha Casa, Minha Vida", "Meu INSS" nem "o mercado espera que o Banco Central compre dólares"; barra "vale a pena comprar", "hora de vender" e "acho que"; o número do dia é comparado inteiro, com o sinal.
- As tabelas dos comunicados do Copom se corrigem na próxima coleta completa, que baixa os textos de novo.

## 22/12/2026: correções da tentativa de falsear o site

Revisão pedida em 21/12/2026: refazer as contas por outro caminho e conferir com a fonte original, tentando provar que cada número está errado. Os números abaixo são de 21 e 22/12/2026, antes e depois.

- Fundos (CVM): entram as subclasses e os fundos encerrados. Captação de 2026 e patrimônio mudam (ver `dados/macro/cvm_fluxo_fundos.csv`, refeito inteiro).
- Bolsa: lucro do Banco do Brasil em 12 meses de R$ 13,7 bi para R$ 11,0 bi (P/L do papel de 6,2 para 7,7 em 21/12); proventos com pagamento remarcado contam uma vez; preço por papel usa a carteira do pregão seguinte; P/L do índice de 9,48 para 9,54 em 21/12. Na virada do ano, os cartões do estrangeiro seguem no último período com dado; P/L e prêmio acompanham a data escolhida.
- Séries mensais do Banco Central baixadas inteiras a cada coleta (o BCB revisa o passado).
- Política monetária: juro neutro de cada época na regra de Taylor; surpresas do IPCA contra a pesquisa da véspera; tabelas dos comunicados do Copom sem números colados.
- Indicadores próprios: a validação usa só o que já tinha saído. A frase do índice de condições financeiras passa a dizer que ele não melhorou a previsão (razão de 0,998 para 1,005).
- Termômetro de recessão do Brasil: desemprego contra o mesmo trimestre do ano anterior.
- Fiscal: comparação de 3 meses pelo mês do dado; leque e simulador partem do último ano com dado; simulador com o custo que leva ao número do Focus; oferta de leilões conjuntos (até jun/2023) contada uma vez.
- Crédito: 88,6% do estoque com setor (antes, 53,8%), por uma tabela de apelidos com CNPJ; incentivadas até fev/2026, quando a CVM parou de preencher o campo; simulador com o número de emissores (perda no ano ruim de 9% da carteira com 20 emissores); prêmio do IDA-IPCA de 12 meses com a data certa (−7,8 p.p.); AAA e AA do retorno esperado com o spread composto.
- Exterior: juro de 10 anos do Brasil era a TJLP (9,3%); agora é a prefixada da ANBIMA (14,1%). Commodities com o mesmo mês do ano anterior (soja de +25,7% para +13,9%). CFTC em uma semana, e não em dois dias. Leilões de Treasuries avisam quando a base está parada. Juro básico de EUA, Zona do Euro e Brasil pela última decisão. O quadro do primário por país não some em janeiro.
- Posicionamento: Treasury com hedge desconta 1,33 p.p. de custo na B3 (média de 11,8% para 10,5%, abaixo do CDI); distância entre mercado e Focus de 2,6 para 1,8 p.p., no mesmo período; regimes com 3 meses de atraso e ranking só nos meses em comum; quando preço e cenário se anulam, a página diz.
- Textos de 22/12 (resumo e análise) corrigidos: Ibovespa e dólar no ano e em 12 meses trocados, desemprego de 5,1%, decisão provisória do Supremo sobre a reforma tributária, queda recente da curva de juros e déficit do Focus. Saiu a nota sobre a autoria do texto.
- `resumo_diario.py conferir` também barra formato errado, número do dia diferente do da página, data inválida ou fora de ordem, primeira pessoa e conselho de compra, e avisa sobre número do Focus que não está nas últimas pesquisas. Parte da edição em formato errado é ignorada, sem derrubar a página inicial. `pagina.yml` roda a conferência só como aviso.
- Aba Gráficos: nas commodities, aviso de que a troca de contrato futuro pode aparecer como salto de preço. Tabela de papéis do Ibovespa: explica o DY de 0,0%.
- Manchete com `</script>` não quebra mais a página.
- Testes novos em `testes/test_revisao_2212.py`.
- Fica de fora: feriado de 20/11 antes de 2024 no calendário de dias úteis (efeito mínimo).

## 22/12/2026: limite de tempo por tarefa na coleta

- Em 22/12/2026 a coleta das 3h54 bateu no limite de 75 minutos da rodada com uma tarefa ainda aberta: gravou o que já tinha coletado, mas não fez as tarefas seguintes nem publicou a página. O registro da rodada se perdeu; pelo que foi gravado, a tarefa mais provável é a de Política, que consulta a API da Câmara proposta por proposta. O orçamento de 45 minutos do `scripts/macro.py` só era conferido entre uma tarefa e outra.
- Agora cada tarefa tem até 12 minutos (a mais lenta, a de Política, leva de 2 a 8). Passado esse tempo, a próxima consulta à internet interrompe a tarefa, que conta como falha do dia; o arquivo anterior fica valendo e as outras tarefas seguem. A carga completa (`macro.py historico`) não tem esse limite.
- Teste novo em `testes/test_coleta_falhas.py`.

## 22/12/2026: resumo do dia no formato de newsletter de colunista

Pedido de 21/12/2026: o resumo com o jeito de uma newsletter de colunista, enviada como referência de tom e estrutura (nada dela foi copiado).

- Página: carta de abertura (cumprimento, tese do dia, o que mais vem na edição e "Boa leitura"), a história, índice "Nesta edição" ao lado, notas curtas com título próprio e "Fique atento", com as datas à frente. Saem o intertítulo por parágrafo, "O que andou" e a pergunta única.
- Escrita (`config/cenario.json`, `_estilo`): voz de quem entende e conta a um amigo, com ponto de vista sobre os fatos, sem conselho de investimento, torcida política, primeira pessoa ou bastidor inventado.
- `edicao.notas` (3 a 5) e `edicao.atento` (2 a 5) entram no lugar de `intertitulos`, `retomada` e `pergunta`. `resumo_diario.py conferir` cobra o formato novo e compara a edição inteira com as anteriores, não só a história; `pauta` mostra o que venceu do "Fique atento".
- A edição de 21/12 foi reescrita no formato novo. Um fato foi acrescentado: Felipe Salto foi o primeiro diretor-executivo da IFI (site do Senado).

## 21/12/2026: gráficos lado a lado, retorno mês a mês, resumo em newsletter e leilões por volta

Pedido de 21/12/2026: sugestões de melhoria já montadas para ver, e o resumo do dia mais humano, como uma newsletter.

- Gráficos de mercado: "Lado a lado" mostra o grupo inteiro em quadros pequenos no período e na moeda escolhidos; "Meus" junta os ativos guardados no navegador; "Retorno mês a mês" traz a tabela por ano e mês do ativo aberto; "Quem andou junto" traz a correlação semanal de 12 meses com dez representantes, em cada moeda.
- Resumo do dia: cumprimento pela hora de quem lê, abertura em conversa (`edicao.abertura`), um intertítulo por parágrafo (`edicao.intertitulos`), o que andou em lista corrida e "Fique de olho". `resumo_diario.py conferir` cobra os campos novos e barra abertura e intertítulo repetidos. Edições antigas, sem esses campos, continuam aparecendo.
- Juro neutro: o sinal do CDI na sugestão de alocação passa a usar os 5% do Banco Central, como a regra de Taylor e a página Fiscal; antes usava os 6,1% da IFI, que continua ao lado para comparar. Em 21/12/2026 a sugestão não muda (juro real de 7,8%). A tabela de estimativas cita a ata do Copom como fonte dos 5%.
- Leilões do Tesouro: a colocação passa a ser só a da primeira volta, e a segunda ganha coluna. Antes a conta juntava as duas sobre a oferta da primeira e passava de 100%. Muda o histórico mensal de colocação; financeiro e taxas não mudam.
- Testes novos: correlação semanal, retorno mensal contra o pandas, juro neutro do CDI, voltas do leilão e formato da newsletter; o teste de fumaça confere as três vistas novas dos gráficos.

## 21/12/2026: estilo do resumo do dia de volta

- A publicação da aba Gráficos apagou por engano 17 linhas de CSS do resumo do dia e do gráfico rápido da faixa (`.rn-*`, `.ini-resumo`, `.qh-g`, `.qh-ir`): as abas "Leitura do dia", "Em 30 segundos" e "Análise completa" viraram botões soltos. As linhas voltaram iguais, e o teste de fumaça agora falha se as abas perderem o estilo.

## 21/12/2026: projeções da IFI, publicação depois dos testes e páginas mais leves

Pedido de 21/12/2026: fazer o que tinha ficado na lista do que faltava.

- Projeções da IFI: a planilha que o site lê não é atualizada desde 18/12/2025. O coletor (`fiscal_divida.ifi`) passou a ler também a tabela "Médio prazo" do Relatório de Acompanhamento Fiscal, que sai em junho e dezembro. Entraram as revisões de 06/2026 e 12/2026 (`dados/fiscal/ifi_projecoes.csv`). Em "Expectativas fiscais", o primário de 2026 passou de −0,72% para −0,47% do PIB e a dívida bruta de 2028, de 90,1% para 89,4%.
- Publicação: `pagina.yml` só publica se os testes e o teste de fumaça passarem. `coleta-diaria.yml` faz o teste de fumaça antes de publicar; se ele falhar, os dados são gravados e o site fica na versão anterior. A conferência dos dados coletados (`test_integridade_dados.py`) continua em `testes.yml` e não segura a publicação.
- Páginas mais leves: os dados embutidos vão em formato menor (`scripts/compacta.py`) e voltam iguais ao abrir. Exterior passou de 9,8 para 5,7 MB, Brasil de 8,5 para 5,1, Juros de 8,0 para 6,2 e Atividade de 6,1 para 3,5.
- Testes novos: `testes/test_compacta.py` e a leitura do RAF em `testes/test_fiscal_divida.py`.

## 21/12/2026: gráficos de mercado (índices, moedas e commodities)

Pedido de 21/12/2026: ver o gráfico de um índice específico, como o S&P 500, que o site não tinha.

- Aba nova "Gráficos: índices, moedas e commodities" na página Bolsa (`bolsa.html#graficos`), com 67 ativos em nove grupos. Um gráfico grande com todos os fechamentos, de 1 mês a todo o histórico, em moeda original, R$ ou US$, com médias de 50 e 200 dias e comparação com quantos ativos quiser (todos partem de zero). Embaixo, a tabela de desempenho por prazo, que ordena por coluna e abre o gráfico no clique.
- Coleta nova: 16 índices de ações da B3 (`scripts/indices_b3.py`, fonte oficial, desde 2000) e 29 cotações do Yahoo (`global_dados.GRAFICOS` e câmbios): Dow Jones, Nasdaq Composite, Russell 2000, Stoxx 600, CAC, IBEX, Kospi, Taiwan, Índia, Austrália, Canadá, México, EWZ, DXY, WTI, prata, cobre, soja e milho, entre outras.
- O histórico de cada ativo fica em `docs/mercados/` e só é baixado quando a pessoa abre o gráfico; a página Bolsa cresceu 41 kB.
- A faixa de cotações, o monitor e os Números do dia levam ao gráfico completo de Ibovespa, dólar, S&P 500, VIX, Brent, ouro e dólar global. A busca do site acha cada ativo pelo nome.
- Corrigido: a coleta da noite gravava uma cotação do câmbio do dia seguinte, que o Yahoo já abre às 19h (`global_dados.sem_pregao_aberto`).
- Corrigido em todas as páginas: ao imprimir com a página rolada, o cabeçalho fixo cobria parte do conteúdo.
- `seletorVertices` aceita outra cor inicial, outro nome no botão e os atalhos dentro da lista. Testes novos: `testes/test_graficos_mercado.py` e a aba nova no teste de fumaça.

## 21/12/2026: relógio das coletas, monitor de mercado, faixa de cotações e resumo do dia

Pedido de 21/12/2026: resolver o atraso das coletas, deixar o monitor útil e bonito, abrir o gráfico ao clicar na faixa e tirar a repetição do resumo diário.

- Coletas: `relogio.yml` e `scripts/vigia_coletas.py` conferem o que já devia ter rodado no dia e disparam só o que faltou (a rodada que falhou é tentada mais uma vez). `coleta-diaria.yml` ganhou a escolha da rodada no disparo manual (`modo`) e o tipo da rodada no nome. Para andar de 20 em 20 minutos, o dono do repositório precisa ligar a espera do ambiente `relogio` uma vez (passo a passo no README). Os horários antigos continuam como reserva.
- Monitor de mercado: o mapa de calor virou quadros por grupo, com um período só (dia, semana, mês ou ano) e uma frase com o que mais saiu do normal. A lista tem todas as variações, a posição no histórico e ordenação pelo maior movimento. Clicar em qualquer indicador abre o gráfico ao lado no computador e no painel lateral em telas menores; as setas do teclado passam de um para o outro. Série sem mudança deixou de aparecer em laranja.
- Corrigido: salvar a personalização na aba Monitor escondia os blocos Curvas, Extremos e Monitores do Resumo.
- Faixa de cotações: cada item abre o gráfico do indicador em qualquer página, com mouse, toque ou teclado. O painel do histórico (`qdMontar`) é o mesmo dos Números do dia e mostra também a posição no histórico.
- Resumo do dia: a seção abre pela "Leitura do dia", com título, número do dia com gráfico, o que andou desde a última edição e a pergunta em aberto (bloco `edicao` de `config/cenario.json`; sem ele, a página mostra o texto corrido de antes). `scripts/resumo_diario.py` dá a pauta e confere a edição contra as cinco anteriores: formato, aberturas, assuntos gastos, frases repetidas, excesso de números e indicador do número do dia. As edições ficam em `dados/cenario/edicoes.json`, com as de 08 a 18/12 recuperadas do histórico do repositório.
- As instruções de escrita (`_estilo` e `_comentario`) não vão mais para o HTML da página.
- Testes novos: `testes/test_vigia_coletas.py` e `testes/test_resumo_diario.py`.

## 21/12/2026: revisão completa (cálculos e layout)

Pedido de 21/12/2026: rever tudo, da arquitetura aos cálculos, e melhorar o design.

**Cálculos corrigidos**

- Variação em 12 meses: `comum.var_meses` compara com o mesmo mês do ano anterior pelo calendário, não com "12 linhas atrás". Como o dado de outubro de 2025 dos EUA não existe, a conta antiga comparava com o mês errado de nov/2025 a out/2026: em set/2026, o CPI passou de 4,02% para 3,72% e o núcleo, de 2,79% para 2,57%. O dado de nov/2026 (3,73% e 2,93%) já estava certo; out/2026 fica sem valor, porque não há base.
- Prefixado de 10 anos: a ANBIMA deixou de publicar esse ponto em 11/12, e o site repetia o de 10/12. `macro_painel.completar_ettj` refaz o ponto com os parâmetros da curva do mesmo dia. Em 18/12, a taxa passou de 14,67% para 14,15% e a inflação implícita, que também estava parada em 10/12, de 6,77% para 6,34%.
- Opções de Copom: reunião com menos de 90% de preço somado não é mais ajustada para 100% (março de 2027 mostrava 100% de manutenção com uma opção só). Datas de 2027 pelo calendário oficial (`config/copom_calendario.json`). O gráfico da decisão não mistura mais bps e %.
- Índice 80/20: a coleta corrige os últimos 30 dias quando a fonte manda dado atrasado, e guarda o valor antigo em `data/revisoes.csv`. Corrigidos os dias 01 a 08/12.
- Fundos de ações: o mês em andamento não conta mais como mês cheio (captação em 12 meses de −9,1 para −6,7 bilhões, igual à página Atividade).
- Mercados globais: antes das 18h15 a coleta não grava o preço do meio do pregão como fechamento (`global_dados.sem_pregao_aberto`).
- Superávit primário que estabiliza a dívida, segundo a IFI: 2,7% do PIB (RAF 119, dezembro), não 2,1% (RAF 117); a leitura automática não reconhecia a redação nova do relatório. Hiato do Banco Central atualizado com o Relatório de Política Monetária de dezembro.
- Virada do ano: retorno esperado, chance de corte em março e alta acumulada do Fed não quebram em janeiro.
- Calendário: consenso em outra base não aparece, nomes traduzidos e fim do "−0,0". Conta do Tesouro no Fed descrita como média semanal. "Dólar global" deixou de aparecer como atrasado (o dado é semanal).
- Testes novos: `testes/test_revisao_2112.py` (12). METODOLOGIA.md atualizada.

**Layout (`scripts/painel_modelo.html`, sem renomear classes nem ids)**

- Cabeçalho de seção igual em todas as páginas: título, uma frase, controles juntos numa linha e o texto de método recolhido em "Como é calculado". O Resumo ficou 18% mais curto no computador e 26% no celular; as outras páginas encolheram até 9%. Política e Posicionamento cresceram no computador (22% e 18%), porque o texto passou a ter linhas mais curtas.
- Cartões de números em quadro único com divisórias, abas internas com traço, números alinhados pela vírgula, eixo sem casas decimais sobrando e sem "−0".
- Posicionamento e Política em formato de texto editorial: primeira frase em destaque, linhas de até 72 caracteres e coluna lateral para o que mudou. Ideias e diagnósticos em linhas separadas, no lugar de caixas.
- Período e atalhos antes da legenda nos gráficos; leitura do dado antes do gráfico; tabelas com texto longo cabem na tela; botões e campos com 44 px no toque.
- `scripts/analises_macro.js`: barras e linhas com a cor antiga, que sumiam no modo noturno, usam a paleta atual. Textos das páginas sem nomes de arquivos internos (os rodapés de fontes continuam com eles).
- Links da Academia e do glossário com a cor do site. Juros no mundo com o mês de cada dado.

**Ficou de fora**: projeções da IFI por ano (só há a versão de 12/2025 em `dados/fiscal/ifi_projecoes.csv`), juro neutro com horizontes diferentes entre páginas e os pontos de infraestrutura (agendamento do GitHub, publicação sem esperar os testes).

## 21/12/2026: coleta do FRED destravada

- Causa: desde a noite de 18/12 o FRED responde HTTP 403 ao CSV do gráfico (`fredgraph.csv`) quando o pedido vem dos servidores do GitHub. A primeira série (DGS10) falhava e a etapa Externo inteira caía sem gravar nada; por isso as séries pararam em 16/12 e o índice amplo do dólar em 11/12.
- `scripts/comum.py`: nova `fred_serie`, usada por `macro.py`, `coletar.py`, `coletar_analises.py` e `auditoria.py`. Com o segredo `FRED_API_KEY` (chave gratuita do FRED) a coleta usa a API oficial; sem ele, o CSV de antes. A chave nunca aparece nas mensagens de erro.
- `scripts/macro.py`, etapa Externo: uma série com falha fica de fora e as outras são gravadas; depois de 3 falhas seguidas a etapa para, para não gastar a rodada em novas tentativas. A etapa continua contando como falha do dia, com a lista das séries que faltaram.
- Workflows da coleta diária, do índice 80/20 e da auditoria passam o segredo `FRED_API_KEY` para os scripts. Teste novo: `testes/test_coleta_fred.py`.

## 20/12/2026: Números do dia mostra a idade de cada dado

- `scripts/painel_modelo.html`, bloco Números do dia da Visão geral: cada linha ganhou, à direita da data, uma régua dos últimos 10 dias (o ponto marca o dia do dado, a linha vai até hoje, faixas claras nos fins de semana). Fica tracejada e em âmbar quando o dado está atrasado ou parado, ou quando uma série diária ficou mais de 1 dia útil para trás (o cálculo ignora feriados). Dado com mais de 10 dias vira uma seta para a esquerda. A régua tem dica com a idade em dias.
- O texto "atrasado" passa a usar a cor de alerta (contraste 5,3:1 no claro e 10,2:1 no noturno), não só o ponto. Uma legenda curta no pé do bloco explica a régua.
- Ideia da régua tirada do teste da skill Anti-Algorithm e cor de alerta no estilo da skill Impeccable (pedido de 20/12/2026). A regra de cores não muda: alta e queda só têm cor no Ibovespa. Classes e ids existentes ficaram iguais.

## 20/12/2026: skill de design Impeccable (sempre ligada)

- `.claude/skills/impeccable/`: cópia da skill Impeccable 4.13.16 (licença Apache 2.0, com `LICENSE` e `NOTICE.md`), que entra sozinha em todo trabalho de design no site (a pedido do usuário, ligada desde já). No teste do bloco Números do dia, foi a que melhor seguiu as regras de cor do site.
- `CLAUDE.md`: seção "Skill de design sempre ligada (Impeccable)", com as regras do site valendo acima da skill. Site, dados e workflows não mudam.

## 20/12/2026: skill "conselho de visões" (sempre ligada)

- `.claude/skills/conselho-de-visoes/SKILL.md`: texto próprio, inspirado no LLM Council de Karpathy, para pôr à prova uma visão de alocação com cinco conselheiros (cenário, preço, risco, advogado do contra, execução), revisão cruzada anônima e síntese de um presidente. Entra sozinha sempre que se forma ou revisa uma visão para o relatório macro (a pedido do usuário, ligada desde já).
- `CLAUDE.md`: seção "Conselho de visões (sempre ligado)". Site, dados e workflows não mudam.

## 19/12/2026: revisão de código

- Coleta do índice 80/20 (`scripts/coletar.py`): o FRED passou a recusar a coleta (HTTP 403) desde a noite de 18/12. Se o FRED falhar, o SOFR vem da API do Fed de Nova York, que publica a taxa (mesmo número; a coluna `fonte` registra "NY Fed SOFR"), e o Fed Funds fica como está, porque o índice só o usa antes de 03/04/2018. Antes, uma falha do FRED parava a coleta inteira do índice.
- `scripts/gerar_painel.py`: falha ao montar a página Política e o resumo da política entra na lista de falhas da rodada (antes só ia para o log e a coleta saía "ok").
- Testes novos: `test_indice_8020.py` (contas à mão de rebalanceamento e hedge), `test_juros_prob.py` (divisão entre múltiplos de 25 pontos e resumo do Copom) e `test_coletar_exterior.py` (leitura da API do Fed de Nova York, sem internet). O teste de datas passa a conferir também os arquivos com coluna `mes` ou `trimestre` (17 arquivos a mais).
- Catálogo (`config/catalogo/series.json`): `defasagem_dias` no Focus (11 dias: sai às segundas) e nas duas séries trimestrais do BIS (300 dias: o BIS publica cada trimestre com cerca de 5 meses de atraso); elas apareciam como atrasadas sem estar.
- `requirements*.txt`: pandas abaixo da versão 4, que vai mudar leituras usadas aqui. `scripts/credito_privado.py`: preenchimento compatível com o pandas novo.

## 19/12/2026: RTK nas sessões do Claude Code na nuvem

- `.claude/hooks/instalar-rtk.sh`: no início de cada sessão na nuvem, baixa o RTK 0.49.0 da página oficial de versões, confere o SHA-256 e instala; o RTK passa a resumir a saída de comandos como `git status` e `pytest`. Se falhar, a sessão segue sem ele e mostra "AVISO RTK" com o motivo.
- `.claude/settings.json`: ganhou os ganchos de início de sessão e de comandos do terminal; as permissões que já existiam ficaram iguais. `CLAUDE.md`: seção "Saída de comandos (RTK)". Site, dados e workflows não mudam.

## 19/12/2026: regras de código mínimo (Ponytail) para agentes

- `CLAUDE.md`: nova seção "Código mínimo", adaptada do Ponytail (licença MIT): antes de escrever código, usar o que já existe, a biblioteca padrão ou uma dependência já listada, e só então o mínimo que funciona; nunca cortar validação, tratamento de erro, regra de ausências, segurança, acessibilidade, testes, documentação nem a entrada neste registro. Site, dados e workflows não mudam.

## 18/12/2026 – contraste de cores em tabelas e barras

- Varredura de contraste em 25 páginas, no claro e no noturno.
- Barras de probabilidade (Copom e Fed): a cor do número segue o fundo (`textoSobre`), em vez de branco fixo sobre verde e vermelho claros.
- "Comparação entre economias": texto escuro no claro em todas as células; no noturno, azul mais fechado para o número claro ficar legível.
- Monitor e mapa de calor: intensidade máxima da cor caiu de 0,9 para 0,6 (e a legenda acompanha), para o número não sumir nas células mais fortes.

## 18/12/2026: correções da revisão visual

- Apresentar e Glossário não somem mais na Visão geral (aba Monitor) nem ao trocar de aba dentro de Brasil: ao refazer o índice lateral, os botões saíam da página e não voltavam.
- O mapa de calor do mercado (Monitor) abre com 6 linhas e o botão "Ver mais". Tabelas só recolhem quando sobram pelo menos 2 linhas escondidas (antes, uma tabela de 7 linhas recolhia para esconder 1).
- Comunicados e atas do Fed: a leitura corrige caracteres quebrados (texto UTF-8 lido como Latin-1) e tira restos de HTML (horário de divulgação, "Share", "-->"). O arquivo `dados/macro/fomc_textos.json` não muda; a coleta passa a decodificar a página em UTF-8 e a tirar comentários de HTML.
- Setas das tabelas ordenáveis passam a ser só visuais (não aparecem mais como texto solto ao lado de seções recolhidas para leitores de tela e na leitura da página).
- ICF-BR, variante por componentes principais, versão 1.1: sinal ancorado no juro real ex-ante e cargas divididas pela soma dos valores absolutos. A versão 1.0 dividia por uma soma que ficou perto de zero e levou a série a cerca de −120 no início de 2023. A legenda passa a explicar a faixa azul-clara (onde ficam 80% dos índices com pesos sorteados).
- Academia: a nota de fonte dos gráficos não repete mais "(fonte não oficial)" quando a fonte já diz isso, nem termina em ponto duplo ("Desde 2015..").
- Números do dia (página inicial): o painel de histórico passa a usar datas reais e um histórico maior (todos os dados do último ano e pouco, um ponto por semana até 5 anos e um por mês antes), em `docs/numeros_historico.json`, buscado só quando o painel abre. Todos os períodos funcionam (1M a Máx., YTD desde o último dado do ano anterior), com datas no eixo e na dica. O quadro de variações chamava de "12 meses" a variação no ano; o rótulo passa a ser "No ano".
- Gráficos com histórico curto (menos de 2 anos) ficam só com o botão Período ótimo, ligado; desligado, mostram todo o histórico guardado. Saem as datas De/até e os atalhos de 5 e 10 anos, que ali não acrescentavam nada. Vale para "Copom: como as apostas mudaram ao longo do tempo" (opções de Copom da B3, pouca liquidez e histórico curto) e para qualquer outro gráfico com a mesma barra de período e menos de 2 anos de dados.
- Calendário econômico: sem surpresa quando o consenso parece estar em outra base que o resultado (variação no mês contra variação em 12 meses), o que gerava números como −4,0 p.p. na inflação do Reino Unido. O RPI britânico passa a contar como inflação.

## 18/12/2026: tabelas, seletores, menu e gráficos (lista de melhorias do dia)

- Saem as tabelas que repetiam um gráfico: probabilidades do Copom nas opções da B3, últimas decisões do Copom e decisões do FOMC.
- Toda tabela com mais de 6 linhas abre com 6 e o botão "Ver mais", inclusive o calendário da semana e os mapas de calor.
- Menu principal: Estratégia passa a ser a segunda aba, depois de Visão geral.
- Índice lateral: a lista de seções rola por dentro e acompanha a seção atual, e os botões Apresentar e Glossário ficam sempre à vista no fim do índice.
- Vértices e séries com muitos itens (DI1, DAP, NTN-B, IMA/IDA, países, medidas de inflação) passam a ser escolhidos numa lista de múltipla escolha; os atalhos continuam e só os escolhidos aparecem ao lado, com a cor de cada linha.
- Histórico de decisões do Copom ganha a barra de período (De/até, atalhos e período ótimo).
- "Política monetária e os investimentos" vira um painel: escolhe-se o movimento e o efeito aparece em cartões por classe de ativo, com as condições e o aviso de que são relações típicas.
- O monitor do Copom fica só em Política monetária, que passa a mostrar também o resumo por tema do último comunicado e da última ata; Comunicação dos bancos centrais fica com o Fed e o método do índice de tom.
- Câmbio real efetivo: botão "Base 100 no início" ao lado de Período ótimo e leitura do período escolhido nos dois modos.
- Sazonalidade do IPCA vira gráfico (média de 10 anos em colunas, ano anterior e ano atual em linhas) com leitura do último mês; a tabela sai.
- Fontes, referências e registros de versão abrem recolhidos: indicadores próprios, catálogo das fontes fiscais, referências da política monetária, fontes da aba Política e séries do Quant Lab (as demais já estavam recolhidas).

## 18/12/2026: trilhas da Academia com resumo e conteúdo completo

- As 114 aulas das 19 trilhas ganharam um resumo novo à vista e um bloco recolhido "Ler o conteúdo completo" (de 5 a 8 seções, entre cerca de 1.000 e 1.600 palavras por aula), com explicação em texto corrido, exemplos com o Brasil, como ler o dado no site, limitações e novas referências bibliográficas no fim de cada aula. Níveis, exercícios, fórmulas, gráficos e o controle de aulas lidas não mudam.
- O texto completo fica em `config/academia/aulas/*.json` (campo `completo`, lista de `{titulo, paragrafos}`). `academia.para_site` tira esse campo da página e põe só o tempo de leitura (`completo_min`); `gerar_painel.py` grava `docs/academia_completo.json`, que a página busca só quando a pessoa abre o bloco, para a Academia não ficar mais pesada.
- `academia.validar` confere a estrutura do campo; novos testes exigem conteúdo completo em toda aula, e o teste de fumaça confere que o bloco aparece na aula.

## 18/12/2026: agentes auxiliares em modelo leve para o Claude Code

- `.claude/agents/`: `Explore` (haiku, busca e leitura; substitui o padrão), `conferente-dados` (haiku, checagens de CSV e JSON, catálogo, vintage e logs), `testador` (sonnet, pytest e geração do site) e `redator-docs` (haiku, changelog e textos de documentação). Só leem ou escrevem documentação.
- `CLAUDE.md`: nova seção dizendo quando delegar a cada agente e o que fica no modelo principal. Site, dados e workflows não mudam.

## 18/12/2026: eventos por região, núcleos com nome, spreads sem estressados e muro de vencimentos

- Marcos de eventos nos gráficos: cada evento diz se aparece nos gráficos do Brasil, do exterior ou nos dois (`MARCOS_TODOS`). Exterior e bancos centrais deixam de mostrar eventos só do Brasil (Joesley Day, Copom, eleições, impeachment, grau de investimento) e ganham os seus (BCE "o que for preciso", Fed volta a subir, Brexit, eleições nos EUA, Fed começa a cortar, quebra do SVB). Eventos só dos EUA saem dos gráficos do Brasil; os globais (Lehman, pandemia, guerra na Ucrânia, tarifas) ficam nos dois.
- Rótulos dos eventos em até 3 faixas, à direita ou à esquerda da linha, para não sumirem; eleições com o ano; o nome do evento também aparece no quadro do mouse. O gráfico de metas acumuladas não mostra eventos.
- Núcleos do IPCA com o nome ao lado do código (MS, MA, DP, EX0 a EX3), conforme o boxe do Banco Central de jun/2018.
- Relógio de investimento: nota explicando que o último ponto é o mês mais recente com IBC-Br publicado.
- Spreads de debêntures: opção "Sem os estressados" (spread acima da cerca de Tukey do indexador: 3º quartil + 1,5 × distância entre quartis), com gráfico, mediana e tabela recalculados.
- Muro de vencimentos do IDA no componente de barras empilhadas: o quadro do mouse mostra o total do ano e cada indexador.

## 18/12/2026: teste de datas aceita a vigência das taxas do BCE

- `zona_euro_bce.csv` traz a taxa de depósito do BCE na data em que passa a valer (decisão de 17/12, vigência em 23/12). O teste de integridade barrava datas mais de 3 dias à frente e deixava o workflow "Testes" vermelho desde a coleta de 17/12; esse arquivo agora tem folga de 10 dias. Site e dados não mudam.

## 17/12/2026: comparar com qualquer data nas curvas de juros e traço no quadro do mouse

- "Comparar com" (data anterior, 1 semana, 1 mês, 3 meses, 1 ano antes ou qualquer data publicada) também nas curvas de DI1 (comparação entre pregões e quanto cada vencimento andou), na curva de NTN-B e na comparação entre datas da curva ANBIMA. A comparação fixa que já existia (1, 5 e 20 pregões; dia anterior e 5 dias) continua como primeira opção. O seletor virou um componente único (`compararCom`), usado também no spread de crédito.
- Quadro que aparece ao passar o mouse nos gráficos de linha: cada série tem a amostra do traço (cheio, tracejado ou pontilhado) antes do nome, e o marcador das linhas tracejadas é vazado. Linhas da mesma cor agora se distinguem no quadro.

## 17/12/2026: leituras da manhã sem pedido de permissão

- Novo `scripts/leituras_textos.py` e workflow `leituras-textos.yml` (dias úteis, 5h20): baixam o texto das publicações oficiais de `dados/cenario/leituras.csv` (Copom/BCB pelo feed, Fed, BCE, BIS e Ipea) e gravam `textos.json` no ramo `leituras`, fora do site e do ramo principal. Jornais e Blog do IBRE ficam só com título, link e trecho.
- `.claude/settings.json` libera WebSearch e WebFetch para as tarefas da manhã não pedirem permissão a cada página.
- `CLAUDE.md` explica a ordem: primeiro o arquivo do ramo `leituras`, depois a internet para o que faltar.

## 17/12/2026: revisão de gráficos, cartões, tabelas e menus

- Varredura automática de todas as páginas e sub-abas em 1280, 800 e 375 px, no tema claro e no noturno: cartões, tabelas, menus suspensos e seletores sem nada cortado ou fora da caixa.
- Gráficos de linha (`linhas`) e de barras empilhadas (`barrasEmpilhadas`): a margem agora se ajusta quando um rótulo de eixo longo (−1.000,0, R$ 100.000, "10 anos", datas no celular) passava da borda do gráfico.
- Relógio de investimento (Posicionamento): o rótulo do mês atual não encosta mais nos números dos eixos no celular e segue as cores do modo noturno.

## 17/12/2026: ajustes de layout (lista "Melhorias Site" de 17/12)

- Seletores que passavam da caixa (filtro de fontes do catálogo, arquivo do explorador de dados e outros com nomes longos) agora ficam dentro do cartão em qualquer largura.
- Emissões primárias de crédito privado: o gráfico aparecia em branco porque as datas mensais (AAAA-MM) não eram lidas (corrigido no leitor de séries `erSer`). Agora é de barras empilhadas por mês, um pedaço por instrumento, com períodos de 3, 5 e 10 anos ou tudo; a soma em 12 meses continua como opção, também em barras.
- Menus do topo: colunas alinhadas pelo alto, cada uma com a largura do próprio texto; no tablet os nomes quebram linha em vez de se sobrepor.
- "Números do dia": dólar à vista, DI e juro real (DAP) passam a abrir com gráfico, usando a série de fechamento mais próxima, dita no título (PTAX, DI de 2 anos com prazo constante e juro real da NTN-B de 10 anos).
- Spread de crédito por prazo: seletor "Comparar com" (data anterior, 1 semana, 1 mês, 3 meses, 1 ano antes ou qualquer data publicada).
- Números grandes dos cartões diminuem um pouco quando o cartão é estreito (a data da próxima reunião do Copom não sai mais do quadro).
- Resumo: o tema "Mercados" do resto do mundo deixa de falar das bolsas americanas. Bolsas dos EUA e Ibovespa ganharam um tema "Bolsa" nas próprias regiões; a regra está no `_comentario` de `config/cenario.json` para a rotina diária seguir.

## 16/12/2026: tabelas longas recolhidas

- Tabelas com mais de 6 linhas abrem mostrando só as 6 primeiras, com o botão "Ver mais" logo abaixo (e "Ver menos" para recolher). A ordenação por coluna continua valendo; na impressão e na tela cheia aparecem todas as linhas. Nenhum dado muda.

## 16/12/2026: página inicial em uma coluna

- "Resumo do dia" e "Últimas notícias" ficam embaixo do quadro "Números do dia", na largura toda, em vez de ao lado. O resumo não tem mais rolagem interna.
- A notícia principal mostra a foto ao lado do título; as demais aparecem em duas colunas em telas largas. As curvas de juros vêm depois das notícias.

## 16/12/2026: acabamento do quadro "Números do dia" e do resumo

- Cada linha do quadro agora mostra o nome, o número com o minigráfico ao lado e, abaixo, a variação e a situação do dado. Os minigráficos não ficam mais por cima dos números e os nomes não são cortados.
- As abas do "Resumo do dia" quebram linha em vez de rolar de lado, e o texto ficou um pouco menor na coluna estreita.

## 16/12/2026: modo noturno com a nova paleta, legendas que escondem séries e variação por vencimento do DI1

- Modo noturno com a paleta escolhida (fundo #0B1220, superfícies #111C2E e #172438, cabeçalho #080F1B, bordas #26364D, textos #E8EEF6 e #A0AEC0, destaques #60A5FA e #2DD4BF, estados #34D399, #FB7185 e #FBBF24). A escolha salva continua valendo; sem escolha, a página segue o modo do sistema desde o primeiro carregamento, sem piscar.
- Gráficos de linha: clicar num nome da legenda esconde ou mostra a série (pelo menos uma fica à mostra). O menu de cada seção ganhou "Como ler e metodologia".
- Juros futuros (DI1): nova seção "Quanto cada vencimento andou (bps)", com barras e tabela ordenável contra 1, 5 ou 20 pregões. Entram só contratos com 20 negócios ou mais nas duas datas, sem interpolar. A tabela sai em CSV e a seção abre em tela cheia pelo menu.

## 16/12/2026: página inicial no estilo institucional

- Números do dia viram um quadro em três colunas (Agora, Brasil, Mundo): valor em destaque, variação, período, minigráfico só quando há histórico guardado, data e situação do dado (ao vivo, atrasado, fechamento ou periódico). Clicar abre um painel lateral com 1M, 3M, 6M e 1A; YTD, 3A, 5A e Máx. ficam desativados e apontam para o gráfico completo da página. Dólar à vista, DI e juro real não têm histórico guardado e mostram só o valor.
- Variações de juros e inflação seguem em p.p.; só o Ibovespa ganha cor de alta ou queda.
- Resumo do dia em três níveis: Em 30 segundos (o que mudou), Resumo executivo (a carta) e Análise completa (manchete de cada região com atalho para os temas e as fontes, e os riscos com link).
- Últimas notícias em lista de 7 itens com hora, tema, fonte e link; filtro pelos temas presentes; foto só na primeira; sem rotação automática.
- Curvas de juros em grade 2x2, com a taxa de hoje, a de um mês antes e a diferença em bps só nos prazos calculados, sem interpolar.
- A abertura da Selic fica como estava.

## 16/12/2026: gráficos e acabamento apontado pelo verificador de design (etapa 4 da evolução visual)

- Paleta das séries: azul-marinho e verde-petróleo primeiro, seguidos de âmbar, violeta, azul-claro, magenta, verde e oliva. As oito cores têm contraste mínimo de 3:1 com o fundo e diferença CIEDE2000 mínima de 5 entre si na visão normal e nas simulações de deuteranopia, protanopia e tritanopia (a paleta anterior chegava a 1,7 no modo escuro). Vermelho fica fora: no site ele quer dizer queda. O modo escuro tem as mesmas famílias, mais claras.
- Gráficos de linha (função `linhas`, usada por quase todos): grade horizontal suave, eixo vertical sem linha, mira tracejada com a data no eixo de baixo e o valor sob o ponteiro no eixo da esquerda, e etiqueta com o último valor de cada linha no eixo direito (séries no tempo, até seis linhas, empurradas para não se sobreporem).
- Seletores de período e demais grupos de opção viram um controle único, com o período escolhido em azul-marinho.
- Correção: gráficos sem título próprio de dica davam erro ao passar o mouse; agora mostram a data.
- Acabamento apontado pelo verificador do Hallmark: 331 espaçamentos levados à escala de 4, 8, 12, 16, 24, 32 e 48 px; 76 cores soltas passadas para 22 variáveis novas; 10 rótulos em caixa alta voltam para caixa normal; larguras com `100vw` trocadas por `100%`; títulos com quebra equilibrada; números grandes com algarismos de largura fixa; estado de clique nos botões.
- Nada muda em dados, cálculos, coleta ou automações.

## 16/12/2026: sistema visual, cabeçalho com seis menus e abertura da Selic (etapa 3 da evolução visual)

- Sistema visual em variáveis CSS: paleta azul-marinho e verde-petróleo (`--primary`, `--accent`, `--background`, `--surface`, `--positive`, `--negative`, `--warning` e as demais), com os papéis antigos apontando para ela. O alerta usa `#9A5E07` em vez de `#A86608` para passar no contraste AA sobre o fundo claro.
- Tipografia Inter (sai a Source Serif 4): título da página 28 px, seção 20 px, gráfico 16 px, texto analítico 16 px, indicadores 30 px, tabelas 14 px, notas 12,5 px; algarismos de largura fixa em valores, indicadores e tabelas. Escala de espaços 4, 8, 12, 16, 24, 32 e 48 px.
- Cartões e blocos com fundo branco, borda de 1 px, canto de 10 px (pedido explícito de 16/12/2026), sombra quase imperceptível e transições de 160 ms; foco visível em verde-petróleo.
- Cabeçalho azul-marinho em duas linhas: marca com símbolo próprio, slogan, data de referência, horário da atualização, busca e modo noturno; abaixo, seis menus (Visão geral, Mercados, Macroeconomia, Estratégia, Research e Dados) com painéis, navegação por teclado e menu recolhível no celular. As 31 visões e os endereços atuais continuam iguais; o mapa de calor fica dentro do Monitor de mercado. Teste novo confere que o menu cobre todas as visões.
- Título da página saiu do cabeçalho e abre o conteúdo. A faixa de cotações segue logo abaixo do menu.
- Resumo: a abertura da Selic virou um cartão de 360 px com o valor atual, a leitura do momento e o gráfico do histórico com Focus, curva de juros, área de projeção e linha de hoje (entrada de até 1,5 segundo). A animação completa abre em tela cheia pelo botão "Explorar trajetória"; a rolagem da página não é mais presa. O componente aceita outros temas macro no futuro.
- Nenhum dado, projeção, cálculo, coletor ou workflow mudou.

## 16/12/2026: fundação da identidade visual (etapa 2 da evolução visual)

- Todas as cores, fontes, cantos e sombras do `painel_modelo.html` saem de variáveis no `:root` (cerca de 30 papéis: fundo, superfície, linha, texto, marca, alta, queda, alerta, informação, violeta e a banda do topo). O modo noturno troca as variáveis num bloco só, em `html[data-tema=escuro]`; das 303 regras escuras antigas, sobraram as que mudam de papel no escuro, a revisar na etapa 3.
- Cores fixas no CSS caíram de 689 para 94 (62 delas são as próprias variáveis; o resto é a animação da Selic, que tem fundo escuro próprio). Os nomes antigos (`--azul-900`, `--cinza-600` etc.) continuam como apelidos.
- Títulos `h1` e `h2` em Source Serif 4; números de tabelas e cartões com algarismos de largura fixa. Fundo da página branco, textos de destaque em tinta escura (antes azul), cantos de 4 e 6 px, sem sombra em cartões e blocos (só painéis flutuantes têm sombra leve).
- Teste de contraste passou a conferir os pares de texto e fundo das variáveis nos dois modos (AA, 4,5:1).
- Nenhum dado, cálculo, coletor, workflow, nome de classe ou id mudou. Gráficos (paleta das séries) ficam para a etapa 4.

## 16/12/2026: diretrizes da evolução visual

- `CLAUDE.md` ganhou a seção "Evolução visual: diretrizes permanentes" (referências, objetivo, regras e como aplicar). `AGENTS.md` aponta para ela e `.ux-profile.md` troca a referência visual (antes Stripe).
- Só documentação: nenhuma página, dado, coletor ou workflow foi alterado.

## 16/12/2026: Academia com mais quatro cursos

- Trilhas novas: títulos públicos e curva de juros (5 aulas), finanças corporativas (5), gestão de carteiras e risco (6) e análise de ações (5). Total de 114 aulas em 19 trilhas.
- Laboratório de VPL e TIR. Glossário com mais 18 termos.

## 16/12/2026: Academia com cursos de crédito, derivativos, valuation, contabilidade, micro, macro, estatística e econometria

- 8 trilhas novas com 49 aulas (93 no total): crédito privado e estruturado (mercado, análise de emissor, perda esperada e rating, debêntures e garantias, FIDC, securitização, crédito bancário e FGC, bonds e high yield, contabilidade forense e monitoramento), derivativos, valuation, contabilidade e análise de balanços, microeconomia, macroeconomia, estatística e econometria. Cada aula tem exercícios que se corrigem sozinhos e a seção "Como analisar de verdade" (roteiro e sinais de alerta).
- 8 laboratórios novos: estresse de emissor, perda esperada, cascata de FIDC, opções (Black-Scholes e gregas), fluxo de caixa descontado, DuPont, oferta e demanda e distribuição normal.
- 13 estudos de caso de crédito que deram errado (Americanas, OGX, Oi, Odebrecht, Light, Cruzeiro do Sul, Banco Master, Enron, Evergrande, Wirecard, Greensill, Credit Suisse e SVB), com os casos agrupados por tema.
- Botão "Ouvir a aula" (leitura em voz alta pelo navegador). Glossário ganhou 59 termos ligados às aulas.
- Testes: respostas numéricas das aulas novas conferidas de forma independente e roteiro de análise obrigatório nas trilhas novas.

## 15/12/2026: terceira lista "Melhorias Site"

- Listas longas de explicação (como cada linha é calculada, como cada sinal de preço é lido, fontes, limitações e referências, glossário da Academia) ficam recolhidas atrás de um botão (`recolhe()` em `painel_modelo.html`).
- Calendário da semana abre com 3 dias (o último dia útil antes de hoje, hoje e o seguinte) e um botão para ver a janela inteira.
- Política: saiu o quadro "Nos últimos dias". Posicionamento: saiu a tabela "Números de hoje" (os números estão na faixa de cotações e no Resumo).
- Gráficos: `linhas()` aceita séries em colunas (`tipo: "colunas"`, agrupadas lado a lado) e em área (`tipo: "area"`), misturadas com linhas. Em colunas: payroll, saldo do Caged (com média de 3 meses em linha), difusão do IPCA (com a média em linha), fluxo cambial no mês (comercial e financeiro em colunas, total em linha), saldo comercial em 12 meses e receitas extraordinárias no primário. Em área: massa de rendimento real e dívida bruta. Roscas com a última posição da dívida federal por indexador e por detentor (`rosca()`).
- Corrigido: o "porquê" de cada classe na Sugestão de alocação mostrava os números entre chaves sem preencher (`gerar_painel.alocacao_segura` agora preenche como o resto da análise).

## 15/12/2026: segunda lista "Melhorias Site"

- Faixa de cotações passa a ficar presa abaixo das abas em todas as páginas (mesmos números do Resumo, com atualização ao vivo de B3 e dólar).
- "Entenda esta página": os nomes das seções levam até o gráfico na página.
- Resumo: quadro "Política: o que importa para o mercado" em texto corrido (`resumo_mercado` em `config/analise_politica.json`) com as próximas datas; saíram as listas de votações, pauta e notícias. Novo carrossel "Últimas notícias" logo abaixo de "Números do dia" (troca a cada 6 s, pausa, setas e teclado), com títulos, fotos e links dos veículos (g1, Valor, FGV IBRE e Investidor Institucional), coletados a cada hora por `scripts/ultimas_noticias.py` e `.github/workflows/noticias.yml` no branch `noticias`; enquanto o branch não existe, usa as notícias da coleta diária sem foto.
- Política: pontos da leitura geral com sinal para economia, bolsa e juros e câmbio (bom, ruim ou neutro; ícone e texto, não só cor). Abas "Pauta e votações" e "Atuação dos parlamentares" saíram (os dados continuam sendo coletados).
- Macro Academy recebe o Quant Lab (`academia.html#quantlab`), o assistente de pesquisa e a nova visão "Entenda o momento" (conceito da semana, indicador em destaque e guia de impacto, vindos do Research). "Comunicação dos bancos centrais" vai para a página Brasil. Páginas Research, Institucional e Sobre saíram; links antigos redirecionam (`scripts/institucional.py`, `config/institucional.json` e `config/regulatorio.json` removidos).
- Redundâncias: "Mundo agora" saiu do Resumo (repetia a faixa de cotações) e a tabela "Decisões do Copom" saiu da página Brasil (está na Política monetária).
- Teste de fumaça confere a faixa em todas as páginas, o carrossel no Resumo e as novas visões da Academia.

## 15/12/2026: melhorias pedidas na lista "Melhorias Site" (22 itens)

- Resumo: barra de cotações em movimento contínuo (pausa ao passar o mouse; parada para quem pede menos movimento), só "Dólar" no lugar de Dólar e PTAX e mais números (DI de 5 e 10 anos, Selic, CDI, IPCA, inflação implícita, Focus, S&P 500, VIX, Fed Funds, Treasury, dólar global, Brent, minério, ouro e high yield). Texto do dia em formato de carta (data por extenso, abertura e parágrafos). Novo quadro "Política: o que está em jogo" com a manchete, votações dos últimos 7 dias, pauta dos próximos dias e notícias com efeito na economia. As probabilidades do Copom pelas opções da B3 passaram da página Brasil para "Próximas decisões de juros", com explicação.
- Monitor de mercado e mapa de calor ganharam aba própria ("Monitor de mercado e mapa de calor", `index.html#monitor`). "O que mudou? Sinais dos números" e "Entenda o cenário" saíram do Resumo.
- Navegação: setas das abas voltam a funcionar em qualquer tela, roda do mouse e arrasto rolam as abas. Glossário e Apresentar ficam abaixo de "Nesta página" (no celular, dentro de "Seções"). "Sair da apresentação" só aparece no modo apresentação.
- Entenda: todo gráfico e tabela tem o botão, que agora explica aquele gráfico (o que mostra, como ler, por que importa e o que diz hoje); cada página tem um "Entenda esta página" com a visão geral e a lista das seções.
- Política: análise revista até 15/12 (`config/analise_politica.json`) e bloco automático "Nos últimos dias", que se atualiza com a coleta mesmo quando o texto não muda.
- Brasil: Agenda e Copom pelas opções saíram (estão no Resumo). Agregados monetários voltam a aparecer: histórico do SGS desde 2001 em `dados/macro/bcb_sgs.csv`.
- Juros: na comparação entre pregões, os mesmos contratos nas quatro datas (entra quem teve 500 negócios em alguma delas; some o ponto com menos de 20 negócios), o que traz de volta o DI1F34. "Curva DI1 ao longo do tempo" ganhou o modo "Hora a hora num pregão" (escolhe a data e reproduz a curva a cada 5 minutos desde a abertura, nos pregões com dados intradiários). Tabelas de DI1, NTN-B e DAP abrem com as colunas e os contratos essenciais, com botões para mostrar tudo. Tabelas Vértices (ETTJ) e "Fim de ano: Selic implícita" saíram.
- Data do Focus nas legendas e subtítulos (premissas, Selic no fim do ano e inflação mensal).
- Posicionamento: nova aba "Sugestão de alocação" por classe (`scripts/alocacao_sugerida.py`, `config/alocacao.json`, `testes/test_alocacao_sugerida.py`), juntando sinal de preço e visão do cenário (ver METODOLOGIA.md).
- Bolsa: "Fluxo de fundos por classe" saiu dos próximos indicadores (já está na página Atividade).
- Teste de fumaça: o monitor e o mapa são conferidos em `index.html#monitor`; o Resumo confere a carta do dia e o quadro de política.

## 15/12/2026, etapa 16: Auditoria completa

- Revisão em seis frentes (dados, economia e finanças, educação, visual, técnica e entrega), registrada em `documentacao/AUDITORIA.md` com severidade, evidência, arquivos, correção e teste de cada achado: 0 críticos, 1 alto (pendente), 8 médios (corrigidos) e 8 baixos (5 corrigidos).
- Juro neutro pela NTN-B volta a acompanhar os dados novos: a duration que a coleta diária da ANBIMA não traz é calculada pela mesma função do site.
- Controle de atraso do catálogo passa a ler frequências com texto entre parênteses (Focus e carga de energia entram no controle), lê datas trimestrais em formato ISO e aceita defasagem própria por série (Treasury TIC, cerca de 110 dias).
- Curva futura atual usa a data mais recente com pelo menos 4 vencimentos (num dia de coleta parcial, o Brent aparecia com 3).
- Contraste dos textos verdes e cinza sobe para o mínimo do WCAG AA, com cor própria no modo escuro.
- Coleta do índice 80/20 instala só o que usa (`requirements-8020.txt`); ações da rotina de auditoria com versão fixa.
- 18 textos de fichas reescritos, limitação do filtro HP documentada na Regra de Taylor, um termo do glossário corrigido e proteção contra dívida líquida exagerada quando falta o caixa.
- Coletor do Fed classificado como operacional depois da primeira coleta no GitHub Actions.
- `testes/test_auditoria.py` (8 testes). A plataforma não está declarada validada: a conferência visual em navegador não pôde ser feita.

## 15/12/2026: nome da base importada

- O histórico importado de planilha (IDA, IDA LIQ e NTN-B antes de 26/11/2026) passa a se chamar "histórico importado": arquivos `dados/anbima/importados/ida_retornos_historico_importado.csv` e `ntnb_historico_importado.csv`, coluna `fonte` com "Histórico importado" e "Histórico importado (retorno diário)". Valores sem nenhuma mudança. O nome anterior foi tirado também do histórico do git, a pedido do dono.

## 15/12/2026, etapa 12: Research

- Nova página Research (`research.html`) com três abas no grupo "Research" do menu: briefing macro do dia, comunicação dos bancos centrais (`#bancoscentrais`) e assistente de pesquisa (`#assistente`).
- Briefing diário automático por regras, sem IA: 11 áreas (Brasil, EUA, Europa, China, política monetária, fiscal, renda fixa, câmbio, commodities, crédito e liquidez global), cada uma com fatos das séries do site (valor, data, fonte, variação, z-score e percentil), por que importa, mercados afetados, manchetes oficiais do dia e agenda da semana. Cada frase tem rótulo: fato, contexto, hipótese, manchete, evento ou nota do editor; a página mostra data e hora de referência e avisa que o texto é automático.
- "Entenda o impacto" com 11 temas disparados por limites fixos, cada um com cadeia de transmissão, evidências, duas interpretações alternativas, aulas e caso da Academia; quando nada dispara, um tema de estudo marcado como tal. Também conceito econômico da semana, indicador em destaque e explicação dos próximos eventos monetários e fiscais.
- Histórico: cada briefing fica em `dados/research/briefings/` e nunca é sobrescrito (mudança no mesmo dia vira nova versão); a página abre briefings antigos sob demanda. Revisão humana por `config/research_revisao.json` (notas do editor e temas escondidos, sem apagar o publicado).
- Monitor dos bancos centrais: tom do Copom (183 comunicados) e do Fed por dicionário, média móvel, comparação com o documento anterior e mudanças por assunto (inflação, atividade, política, riscos, orientação futura).
- Novo coletor `scripts/fomc_textos.py`: comunicados e atas do FOMC no site do Fed, só acrescenta, recusa páginas curtas ou de erro. Roda na coleta diária; a seção do Fed fica vazia até a primeira coleta.
- Assistente com 4 consultas calculadas: NTN-Bs nos ciclos de corte da Selic, revisões fiscais contra DI longo (regressão com Newey-West), divergência de juros Brasil e EUA, e ativos por regime macro; cada uma com fontes, método, período, cálculo, limitações e CSV. Busca leva aos estudos do Quant Lab.
- `documentacao/IA_RESEARCH.md`: avaliação de IA (modelo local, API pelo Actions ou servidor próprio) com custos, limitações e infraestrutura. Nada de IA foi implementado.
- 3 fichas no catálogo, 4 termos no glossário, `testes/test_research.py` (31 testes) e três abas novas no teste de fumaça.
- Nenhuma dependência paga. O briefing descreve dados e regras; não é recomendação de investimento.

## 15/12/2026, etapa 14: Macro Academy

- Nova página Academia (`academia.html`) com quatro abas: trilhas e aulas, laboratórios, estudos de caso e progresso, no grupo "Macro Academy" do menu.
- 44 aulas em 7 trilhas (Fundamentos, Política monetária, Política fiscal, Renda fixa, Macro internacional, Gestão de investimentos e Métodos quantitativos) e 3 níveis, com estrutura fixa: objetivo, explicação, conceitos, fórmulas (classificadas como definição, identidade, convenção, modelo ou relação empírica), exemplo numérico, gráfico com dados públicos, aplicação prática, limitações, 2 exercícios, referências e links para as páginas do site.
- 11 laboratórios interativos: juros compostos, juros reais, inflação acumulada, preço e taxa, duration e convexidade, inflação implícita, regra de Taylor, dívida pública, diversificação, fronteira eficiente com dados reais e transmissão da política monetária.
- 5 estudos de caso: 2008, 2013, 2014 a 2016, 2020 e 2021 a 2023, com linha do tempo, expectativa da época contra o realizado, o que se soube depois e lições.
- Exercícios com explicação de cada alternativa e respostas numéricas com tolerância; progresso, acertos e conceitos para revisar guardados só no navegador, com opção de baixar ou apagar.
- 13 séries novas na base do Quant Lab (IPCA serviços e monitorados, IGP-M, PIB, primário e nominal, dívida líquida, transações correntes, balança, reservas, prêmio de prazo e juro esperado ACM e juro neutro HLW), todas de arquivos já coletados.
- 18 termos novos no glossário, que agora liga cada termo às aulas que o usam; 3 fichas novas no catálogo.
- Novos arquivos: `config/academia/academia.json`, `config/academia/aulas/*.json` (7 trilhas), `scripts/academia.py`, `testes/test_academia.py`; a Academia entra no teste de fumaça (quatro abas e duas aulas, com resposta a um exercício).
- Nenhuma fonte nova e nenhuma dependência paga. Exemplos de carteira e macroalocação são hipotéticos e não são recomendação.

## 15/12/2026, etapa 11: Quant Lab

- Nova aba "Quant Lab – estudos estatísticos e de risco" na página Dados (`dados.html#quantlab`), com 5 blocos: o laboratório, estudos prontos, cuidados com estatística em investimentos, séries disponíveis e referências.
- 21 ferramentas que rodam no navegador, sem código: correlação (simples, móvel, matriz e defasada), regressão (simples, multifatorial e móvel, com Newey-West), distribuição, volatilidade, estacionariedade (ADF e KPSS), PCA, cointegração (Engle e Granger), backtest, estudo de eventos (Copom e Fed), Monte Carlo, cenários, estresse em 10 crises, VaR e ES com teste de Kupiec, drawdown, fronteira eficiente com limites, decomposição por fatores e desempenho por regime.
- Escolha de séries, período, frequência, transformação, variáveis, defasagens e parâmetros; gráficos, tabelas, leitura automática e avisos de contexto (amostra pequena, série em nível, fonte não oficial, expectativa, janelas sobrepostas, R² alto com Durbin-Watson baixo, multicolinearidade).
- 10 estudos prontos: Treasuries × juros brasileiros, câmbio × inflação, revisões fiscais × juros longos, ativos em ciclos monetários, NTN-Bs em regimes macro, decomposição da curva DI, liquidez global × emergentes, reação dos juros às altas do Copom, carteira em crises e fronteira eficiente.
- Cada ferramenta tem tutorial com definição, fórmula, exemplo numérico, aplicação, hipóteses, interpretação, limitações e erros comuns; 8 temas de cuidado (correlação e causalidade, regressão espúria, significância e relevância, sobreajuste, viés de antecipação, viés de sobrevivência, escolha do período e limites da otimização) e 20 referências.
- Exportação de resultados (CSV) e da configuração (JSON), link do estudo e dados usados só quando todas as fontes permitem redistribuição.
- Novos arquivos: `scripts/quantlab_nucleo.js`, `scripts/quantlab.py`, `config/quantlab.json`, `config/quantlab_mackinnon.json`, `testes/test_quantlab.py` (43 testes contra NumPy, SciPy e statsmodels) e `testes/fumaca/quantlab_todas.js` (roda cada ferramenta e estudo com a base real). 2 fichas no catálogo e 20 termos no glossário.
- Nenhuma fonte nova e nenhuma dependência paga. Resultados descrevem o passado e não são recomendação de investimento.

## 15/12/2026, etapa 10: indicadores próprios

- Nova aba "Indicadores próprios – condições financeiras, fiscal, surpresas e regimes" na página Brasil (`brasil.html#indicadores`), com 9 blocos, "Entenda" em cada indicador e 8 conceitos explicados (z-score, percentil, normalização, correlação, PCA, validação fora da amostra, viés de antecipação e sensibilidade).
- Seis indicadores, versão 1.0, todos em desvios-padrão e padronizados só com o passado: condições financeiras do Brasil (ICF-BR, 7 componentes, desde 2004), estresse fiscal (6 componentes, desde 2013), surpresas de inflação, atividade, emprego e fiscal, regimes macroeconômicos de Brasil, EUA, China, Alemanha e Japão, aversão ao risco semanal (desde 2002) e pressão inflacionária (6 componentes, desde 2002).
- Para cada índice: componentes, contribuições, faixa de 1.000 pesos sorteados, percentil e validação fora da amostra contra um modelo de referência, com o teste de Clark e West. Resultado honesto: o ICF-BR melhora pouco a previsão do IBC-Br; o fiscal e a pressão inflacionária não superam a referência e a página diz isso.
- Regimes: matriz de transição, duração média e retorno anualizado das classes de ativos brasileiras em cada regime, com 2 meses de defasagem para não usar informação futura.
- Simulador de pesos experimental no navegador.
- Os valores publicados ficam registrados em `dados/indicadores/publicados.csv` (só acrescenta), e as versões dos modelos em `config/indicadores_proprios.json`.
- Novos arquivos: `scripts/indicadores_proprios.py`, `config/indicadores_proprios.json`, `testes/test_indicadores_proprios.py` (24 testes). A montagem dos retornos mensais saiu de `regimes()` para a função `retornos_mensais()` em `scripts/analises_macro.py`, sem mudar o resultado. Seis fichas novas, 18 termos no glossário e o arquivo de valores publicados no catálogo de séries. A aba entra no teste de fumaça, com o uso do simulador.
- Ficam de fora, com o motivo na página: modelo probit de recessão, desancoragem, liquidez e divergência entre expectativas e mercado (os três últimos já existem em outras abas). A comparação com índices de condições financeiras do Banco Central fica pendente porque não há série pública.

## 15/12/2026, coleta diária: mais tempo e log em tempo real

- As duas rodadas da coleta diária de 14/12/2026 pararam antes do fim: a de 20h44 com erro de download de um contrato da B3 e a de 23h11 no limite de 40 minutos, depois das fontes novas das etapas 05 a 09. Os dados coletados até a interrupção foram gravados, mas as tarefas do fim da lista ficaram para a rodada seguinte.
- O limite da coleta passa para 75 minutos (o repositório é público, sem custo), o log sai em tempo real e cada tarefa do `scripts/macro.py` mostra quanto tempo levou.
- O passo das análises macro roda mesmo quando uma base da B3 falha no passo anterior.

## 15/12/2026, etapa 09: crédito privado

- Nova aba "Crédito privado – spreads, emissões e vencimentos" na página Juros (`juros.html#creditoprivado`), com 11 blocos, "Entenda" nos blocos com ficha e 10 temas educativos.
- Spreads no secundário: as cerca de 1.250 debêntures da ANBIMA do dia, com o spread das debêntures em IPCA sobre a NTN-B de referência que a própria ANBIMA indica e a sobretaxa das DI+, gráfico de dispersão por duration com a mediana por faixa, percentis 25 e 75 e tabelas por indexador e faixa de prazo.
- Histórico: medianas diárias desde o início da coleta (26/11/2026, base curta) e, para o histórico longo, o retorno do IDA-IPCA menos o do IMA-B em 12 meses desde 2010, com percentil.
- Emissões primárias: ofertas de debêntures, CRI, CRA e notas comerciais registradas na CVM desde 2005, por mês e em 12 meses, com a fatia de incentivadas, de títulos sustentáveis, por público-alvo e os maiores emissores do ano.
- Estoque e concentração: carteira do IDA-GERAL por indexador, muro de vencimentos por ano, maiores emissores, índice HHI e setores pelo cadastro da CVM.
- Monitor de refinanciamento (vencimentos em 24 meses por semestre) e de papéis negociados abaixo de 90% do PU par, apresentados como monitores e não como alertas de default.
- Indicadores financeiros dos emissores do IDA que são companhias abertas não financeiras (DFP consolidada da CVM): dívida líquida sobre patrimônio e sobre EBIT e cobertura de juros, com as medianas.
- Exterior: OAS ICE BofA por rating, grau de investimento por prazo, emergentes, Moody's Baa e Aaa desde 1986 e a pesquisa do Fed com bancos (SLOOS), com percentis.
- Ciclo do crédito no Brasil: inadimplência das empresas, Selic, IBC-Br e prêmio do IDA-DI sobre o CDI, com correlações.
- Simulador educacional de perda esperada (PD × LGD × EAD), com spread de equilíbrio e perdas da carteira pelo modelo de Vasicek; todos os números são hipotéticos e escolhidos pelo leitor.
- Novo coletor `scripts/credito_privado.py` (tarefa "Crédito privado" da coleta diária): arquivo diário de debêntures da ANBIMA em `dados/credito/debentures_anbima/AAAA/` (o site só guarda os últimos dias, então o histórico se forma pela coleta), ofertas da CVM, setores do cadastro e indicadores das DFP. 17 séries novas do FRED entram em `dados/macro/externo_fred.csv`.
- Novos arquivos: `scripts/credito_privado_painel.py`, `config/credito_privado.json`, `testes/test_credito_privado.py` (20 testes). Cinco fichas novas e 10 termos no glossário; os 3 arquivos novos da CVM estão no catálogo de séries. A aba entra no teste de fumaça, com o uso do simulador. Suíte completa: 775 testes passam, 42 pulados.
- A base antiga de ofertas da CVM tem uma linha por série e às vezes repete a mesma série quando muda outro campo, como o último comunicado. O arquivo guarda série, emissão e vencimento, e a série repetida conta uma vez (20 linhas, todas da base antiga).
- Ficam de fora, com o motivo na página: SND (debentures.com.br, só páginas HTML), CRI e CRA no secundário da B3, recuperações judiciais da Serasa e ratings por emissor (sem base aberta com licença). Por isso não há curva de crédito por rating no Brasil; a curva por prazo e risco só aparece para os EUA.

## 15/12/2026, etapa 08: liquidez global, fluxos e commodities

- Nova aba "Liquidez global – bancos centrais, condições financeiras, fluxos e commodities" na página Exterior (`exterior.html#liquidez`), com 13 blocos, "Entenda" em cada um e 11 temas educativos.
- Fed: proxy de liquidez líquida (ativos − TGA − reverse repo), documentada como proxy, reservas bancárias, Treasuries e MBS na carteira e ritmo do balanço em 4 semanas.
- Bancos centrais pelo mundo: ativos de Fed, BCE, Banco do Japão, Banco do Povo da China, Banco da Inglaterra e Banco Nacional Suíço somados em dólar e a câmbio fixo de dezembro de 2019 (para separar o efeito do câmbio), tabela com variação em dólar e em moeda local e % do PIB, BCE e BoJ em moeda local e M2 dos EUA.
- Condições financeiras globais: dólar amplo, VIX, spreads high yield e grau de investimento, juro real de 10 anos, NFCI, prêmio de prazo, índices de estresse do Fed de St. Louis e do OFR (por componente e região) e pressão nas cadeias globais, cada um com percentil histórico.
- Fluxos para o Brasil: investimento direto, em carteira e em ações em 12 meses, fluxo cambial financeiro, reservas e saldo de estrangeiros na B3.
- Posicionamento da CFTC em 14 contratos (petróleo, gás, ouro, cobre, grãos, café, Treasuries, índice do dólar, real e S&P 500): posição líquida, % da posição em aberto, percentis de 3 e 10 anos e índice COT.
- Commodities: 13 preços do Banco Mundial com percentil de 10 anos, estoques de petróleo e gás da EIA contra a faixa de 5 anos, curvas futuras de WTI, Brent e gás com contango ou backwardation, oferta e demanda do USDA para soja, milho, trigo e café com a participação do Brasil, e correlações com o câmbio e o IPCA de alimentos.
- Diagrama interativo da transmissão de choques externos aos ativos brasileiros (14 quadros, 21 ligações com sinal e condição).
- Novo coletor `scripts/liquidez.py` (tarefa "Liquidez global" da coleta diária) grava 9 arquivos em `dados/liquidez/`: BIS, OFR, CFTC, EIA, USDA, Banco Mundial, balanço de pagamentos do Banco Central e curvas futuras do Yahoo. 10 séries novas do FRED entram em `dados/macro/externo_fred.csv` pela coleta que já existia, com o histórico completo.
- Os futuros da EIA param em abril de 2024 (a EIA deixou de publicar); o arquivo fica marcado como série encerrada. As curvas atuais vêm do Yahoo, fonte não oficial e com exportação bloqueada, coletadas desde 14/12/2026 e sem emenda com a EIA.
- Novos arquivos: `scripts/liquidez_painel.py`, `config/liquidez.json`, `testes/test_liquidez.py` (15 testes). Dez fichas novas e 20 termos no glossário; os 9 arquivos novos estão no catálogo de séries. A aba entra no teste de fumaça, com o clique no diagrama. Suíte completa: 732 testes passam, 40 pulados.
- Ficam de fora, com o motivo na página: MOVE, agregados monetários chineses, posições em derivativos da B3 por tipo de investidor, CONAB e preços da ANP.

## 15/12/2026, etapa 07: Global Macro

- Nova aba "Global Macro – EUA, fiscal americano e comparações" na página Exterior (`exterior.html#global`), com 13 blocos, "Entenda" nos blocos que têm ficha e 12 temas educativos.
- EUA detalhado, sem repetir o que a página Exterior já tinha (CPI e núcleo em 12 meses, desemprego, payroll, pedidos de seguro-desemprego, spreads, condições financeiras, prêmio de prazo ACM, balanço do Fed e probabilidades do Fed): histórico das mudanças da meta do Fed desde 1982, Fed funds efetiva contra SOFR, curva nominal, TIPS e inflação implícita de 5, 10 e 30 anos e a de 5 anos daqui a 5, CPI contra PCE em 12 meses e no ritmo de 3 meses anualizado, JOLTS, pedidos de demissão e salários, consumo real, produção, utilização da capacidade, crédito e o caixa do Tesouro no Fed (TGA).
- Fiscal americano: dívida total e em poder do público em US$ e em % do PIB, receitas, despesas e déficit em 12 meses, juros da dívida em % das receitas e do PIB, taxa média por tipo de título, últimos leilões de cupom com bid-to-cover, indiretos e dealers contra a média dos 6 leilões anteriores do mesmo prazo, emissões mensais por tipo, maiores detentores estrangeiros (TIC) e a fatia da dívida com estrangeiros.
- Comparação entre 10 economias (EUA, Zona do Euro, China, Japão, Reino Unido, Brasil, México, Chile, Colômbia e Índia): mapa de 13 indicadores com a data e a fonte de cada célula, colorido pela posição do país na coluna e não por bom ou ruim; gráficos por indicador; moedas contra o dólar, câmbio real efetivo, juro real ex-post e crédito privado em % do PIB.
- Novo coletor `scripts/global_macro.py` (tarefa "Global Macro" da coleta diária) grava 12 arquivos em `dados/global/`: Tesouro americano (Fiscal Data e TIC), OCDE, Eurostat, BIS, FMI e Banco Mundial. 17 séries novas do FRED entram em `dados/macro/externo_fred.csv` pela coleta que já existia, com o histórico completo na primeira coleta.
- Novos arquivos: `scripts/global_painel.py`, `config/global_macro.json`, `testes/test_global_macro.py` (11 testes). Doze fichas novas e 11 termos no glossário; os 12 arquivos novos estão no catálogo de séries. A aba entra no teste de fumaça.
- Correção na coleta diária: depois da última reunião do Copom do ano, o Focus deixa de publicar a Selic do ano corrente e o cálculo de retorno esperado quebrava a geração da página. Agora usa a Selic meta em vigor nesse caso e o último ano publicado de cada indicador do Focus (`testes/test_retorno_esperado.py`).
- Ficam de fora, com o motivo na página: vintages do ALFRED, Banco do Japão e Banco da Inglaterra direto, estatísticas oficiais chinesas (o site do NBS recusou os servidores do GitHub), PMIs (pagos ou com restrição de redistribuição) e a diferença para a taxa when-issued nos leilões (o Tesouro não publica). China não tem produção industrial nem desemprego mensal na OCDE; essas células ficam vazias.

## 14/12/2026, complemento da etapa 06: confiança e combustíveis

- Com a autorização do dono do projeto para republicar, a aba "Economia real" ganha a confiança do empresário industrial (ICEI, CNI, geral, condições atuais e expectativas), a intenção de consumo das famílias (ICF, CNC), a confiança do empresário do comércio (ICEC, CNC) e a confiança da construção (FGV IBRE), pelo Ipeadata.
- O índice do SGS 4393 é o de confiança do consumidor da Fecomercio SP; a página agora diz isso.
- Nova seção "Confiança de famílias e empresas": tabela com valor, variação no mês, linha neutra de cada fonte e distância da média desde 2013, e gráfico das cinco séries padronizadas.
- Nova seção "Vendas de combustíveis (ANP)": diesel, ciclo Otto, gasolina C, etanol hidratado, GLP e querosene de aviação, com a variação de 3 meses contra um ano antes. O antigo bloco de confiança e crédito virou "Concessões de crédito com ajuste sazonal".
- O coletor `scripts/economia_real.py` grava `dados/economia/confianca.csv` (2010–nov/2026) e `dados/economia/anp_vendas.csv` (1990–out/2026), com registro de revisões, pela coleta diária. Ambos estão no catálogo de séries.
- Duas fichas novas (confiança e combustíveis), quatro termos no glossário (ICEI, ICF, ICEC, desvio-padrão), sete testes novos em `testes/test_economia_real.py` (29 no total) e as três seções no teste de fumaça.
- Ficam de fora: serviços subjacentes (o BC não publica a série), Caged direto do Ministério do Trabalho (o mesmo saldo já vem do SGS) e confiança do consumidor, indústria, comércio e serviços da FGV (portal com cadastro).

## 14/12/2026, etapa 06: inflação, atividade e mercado de trabalho

- Nova aba "Economia real – inflação, atividade e trabalho" na página Atividade (`atividade.html#economia`), com 17 blocos e "Entenda" nos blocos que têm ficha.
- Últimas divulgações (IPCA, núcleos, IPCA-15, INPC, IGP-M, PIB, IBC-Br, PIM, PMC, PMS, desocupação e Caged), cada uma com leitura automática por regras, posição no histórico, possíveis implicações para a política monetária e limitações.
- Inflação: 12 meses de IPCA, IPCA-15, INPC, IGP-M, IPP e média dos núcleos com a banda da meta; média de 3 meses dessazonalizada e anualizada; os sete núcleos do BC; serviços, industriais, alimentação no domicílio, monitorados e livres; contribuição de cada grupo para o IPCA do mês (variação × peso); difusão; sazonalidade de cada mês.
- Atividade: PIB por componente da demanda e da oferta (t/t−1 com ajuste e interanual), IBC-Br, PIM, PMC (restrita e ampliada) e PMS em base comum, carga de energia do ONS (mês corrente marcado como parcial), exportações e importações do Comex Stat, confiança do consumidor e concessões de crédito dessazonalizadas.
- Trabalho: desocupação, subutilização, participação, informalidade, rendimento e massa de rendimento real da PNAD Contínua e saldo do Novo Caged (série do SGS).
- Nowcasts simples e transparentes: IPCA do mês (sazonal, ponte com o IPCA-15, Focus da véspera) e PIB do trimestre (AR(1), pontes com o IBC-Br e com PIM, PMC e PMS, fator comum, U-MIDAS). Erro fora da amostra de cada modelo, só com dados anteriores a cada previsão. Cada nowcast fica guardado em `dados/economia/nowcasts.csv` quando muda. O DFM foi avaliado e adiado (motivo na página).
- "Entenda: inflação, atividade e trabalho" com os 11 temas pedidos, cada um com exemplo, mais fontes (integradas e pendentes, com o motivo), limitações e referências.
- Novo coletor `scripts/economia_real.py`, chamado pela coleta diária: IPCA por grupo, IPP, PIB trimestral, PMC ampliada e PNAD no SIDRA, carga do ONS, Comex Stat e SGS 4393, 24439, 24440 e 24441. Quando a fonte revisa um valor já gravado, o valor anterior vai para `dados/economia/revisoes.csv`. Dez arquivos novos em `dados/economia/`, registrados no catálogo de séries.
- Novos arquivos: `scripts/economia_painel.py`, `config/economia_real.json`, `testes/test_economia_real.py` (22 testes). Cinco fichas novas, duas fichas antigas ligadas à aba e 16 termos no glossário. A aba entra no teste de fumaça.
- Nenhum dado histórico foi apagado; as séries que já existiam (SGS, IBGE de atividade, Focus) são lidas, não copiadas.

## 14/12/2026, etapa 05: política fiscal e dívida pública

- Nova aba "Fiscal – dívida, leilões e expectativas" na página Fiscal (`fiscal.html#divida`), com 11 blocos e "Entenda" em cada um.
- Três medidas da dívida lado a lado (DBGG e DLSP do BCB, DPF do Tesouro), com o quadro do que cada uma inclui.
- Gestão da dívida a partir do anexo do Relatório Mensal da Dívida: custo médio do estoque e das emissões contra a Selic, custo por título, prazo médio, parcela que vence em 12 meses, composição por indexador, detentores (inclusive não-residentes), cronograma de vencimentos, emissões e resgates, taxa de rolagem em 12 meses, reserva de liquidez e fatores de variação do estoque.
- Monitor de leilões: ofertado contra aceito, colocação, taxa média e de corte, diferença em bps para a taxa indicativa do secundário no mesmo dia (menos LFT) e resumo mensal por grupo de título.
- Expectativas fiscais em uma tabela que diz a abrangência de cada linha: Focus, Prisma Fiscal, IFI, FMI e a meta do governo, mais o gráfico das revisões do Prisma e da IFI.
- Gastos tributários (renúncias) do Demonstrativo da Receita Federal.
- Simulador da dívida bruta refeito no lugar do antigo: conta nominal com juros, inflação, crescimento, primário por ano e ajuste estoque-fluxo, choque de juros sobre a parcela flutuante, cenários otimista, base, adverso e personalizado, horizonte de 5 a 30 anos, tabela de sensibilidade e decomposição ano a ano. A página não marca nenhum nível de dívida como limite.
- "Entenda as estatísticas fiscais" com 10 temas e um exemplo numérico em cada, mais o catálogo das fontes fiscais (integradas e avaliadas, com o motivo das que ficaram de fora).
- Novo coletor `scripts/fiscal_divida.py`, chamado pela coleta diária: anexo do RMD, emissões e resgates e fatores de variação do Tesouro Transparente, projeções da IFI, Prisma Fiscal e gastos tributários. Sete arquivos novos em `dados/fiscal/`, registrados no catálogo de séries.
- Novos arquivos: `scripts/politica_fiscal.py`, `config/politica_fiscal.json`, `testes/test_fiscal_divida.py` (18 testes). Cinco fichas novas no catálogo e dez termos no glossário. A aba e o simulador entram no teste de fumaça.
- O Prisma Fiscal passa a datar cada envio pelo nome da aba: a planilha oficial repete o mês anterior na célula "Mês de envio" de três abas (Ago2024, Out2024 e Nov2024).
- Nenhum dado histórico foi apagado. A tabela de leilões e o fiscal que já existiam continuam iguais.

## 14/12/2026, etapa 04: política monetária brasileira

- Nova aba "Política monetária – Copom, Focus e transmissão" na página Brasil (`brasil.html#monetaria`), com 20 blocos e "Entenda" em cada um.
- Indicadores: Selic meta, Selic efetiva e CDI (com a diferença em bps), juro real ex-ante contra o juro neutro implícito no Focus e as estimativas de referência, liquidez (base monetária, compulsórios e operações compromissadas nos agregados), crédito (estoque, concessões em 12 meses, taxa média, spread e inadimplência de pessoas e empresas).
- Monitor de expectativas: mediana, média, mínimo, máximo, desvio-padrão e respondentes do Focus para IPCA, Selic, PIB e câmbio, revisões em 1, 4 e 13 semanas, histórico desde 2015, horizonte móvel de 12 meses, desancoragem contra a meta e Focus por reunião do Copom contra a Selic implícita na curva de DI.
- Monitor do Copom: calendário e histórico de decisões desde 2000, ciclos de alta e de corte, tom dos comunicados e das atas por contagem de palavras (regra e lista de palavras na página), comparação frase a frase entre textos seguidos, decisão contra o que a curva precificava na véspera e reação dos vértices de 1, 2 e 5 anos.
- Modelos: regra de Taylor interativa (juro neutro, peso da inflação e hiato ajustáveis), diagrama interativo da transmissão (canais, sinal e condições) e estudo descritivo do que aconteceu com crédito, atividade, inflação e câmbio depois dos ciclos passados.
- "Política monetária e os investimentos" (efeitos em renda fixa, bolsa, crédito e câmbio, com condições e limites) e "Entenda a política monetária" com 10 temas.
- Novo coletor `scripts/monetario.py`, chamado pela coleta diária: SGS 1178, 1788, 17633, 1839, 20631, 20714 e 20783 (`dados/macro/monetario_sgs.csv`), estatísticas completas do Focus anual e por reunião (`focus_estatisticas.csv`, `focus_selic_estatisticas.csv`) e textos dos comunicados e atas do Copom (`copom_textos.json`). Arquivos registrados no catálogo de séries.
- Novos arquivos: `scripts/politica_monetaria.py`, `config/politica_monetaria.json`, `testes/test_politica_monetaria.py`. Oito fichas novas no catálogo e seis termos no glossário. A aba entra no teste de fumaça, que confere a regra de Taylor e o diagrama.
- Nenhum dado histórico foi apagado. As decisões antigas sem Selic no `copom.csv` são completadas na leitura com a meta do SGS 432, sem alterar o arquivo.

## 14/12/2026, etapa 03: renda fixa e curvas de juros

- Nova aba "Curva e ferramentas de renda fixa" na página Juros (`juros.html#curva`), com 19 blocos e "Entenda" em cada um.
- Curva prefixada (DI1): taxa de ajuste oficial da B3 e último negócio separados, curvas Nelson-Siegel e Svensson ajustadas a cada dia, vértices constantes (3 meses a 10 anos) por interpolação flat-forward, taxas a termo, fatores de desconto, PU, DV01, contratos em aberto, volume (do último resumo diário disponível, com a data) e aviso de baixa liquidez.
- Movimentos da curva por janela em bps, com classificação (bull/bear steepening e flattening, paralelo), inclinações, borboleta, percentil e z-score em 10 anos, volatilidade por vértice e componentes principais (nível, inclinação, curvatura).
- Selic implícita por reunião do Copom, com o calendário oficial de 2027 (`config/copom_calendario.json`), dias úteis, diferença CDI–Selic e um controle de prêmio que a pessoa ajusta. Comparação com o Focus por reunião e no fim de cada ano, e revisões semanais. A página diz que não é previsão nem probabilidade.
- Curva real a partir das NTN-B (ajuste de Svensson pelos preços), vértices reais, taxas a termo reais, valor relativo por título, inflação implícita contra o Focus no mesmo prazo, conferência com a ETTJ da ANBIMA e juro real de 10 anos no Brasil e nos EUA.
- Ferramentas: calculadora de LTN, NTN-F e NTN-B (preço, duration, convexidade, DV01, gráfico preço contra taxa com animação), carry e roll-down, choques paralelos, de inclinação e de borboleta (exato contra duration) e comparação prefixado, pós e IPCA+ com os pontos de equilíbrio.
- "Entenda a renda fixa": 10 temas com exemplo numérico (`config/renda_fixa.json`). Cinco fichas novas no catálogo (estrutura a termo, movimentos da curva, Selic implícita, duration e convexidade, carry e roll-down) e quatro fichas antigas ligadas à aba nova.
- Novos arquivos: `scripts/renda_fixa.py`, `config/renda_fixa.json`, `config/copom_calendario.json`, `testes/test_renda_fixa.py` (29 testes independentes dos cálculos). A aba entra no teste de fumaça, que confere se a calculadora e o prêmio da Selic reagem.
- A base histórica de DI futuro e de NTN-B não foi alterada. A aba só lê os arquivos já coletados; nenhum coletor ou horário de coleta mudou.

## 14/12/2026, etapa 02: visão geral do mercado (página inicial)

- Novo bloco na página inicial, logo depois de "O mundo agora": monitor de mercado com 30 indicadores em quatro grupos (juros no Brasil, mercados e commodities, juros e risco nos EUA, crédito e condições financeiras). Cada linha traz último valor, data, variação no dia, semana, mês e ano (só as que a frequência da série permite), percentil em 10 anos e gráfico de 12 meses, com botão para a ficha do indicador.
- Mapa de calor das variações, colorido pelo tamanho do movimento em desvios-padrão da própria série.
- "O que mudou? Sinais dos números": movimentos fora do comum, revisões do Focus, inclinação das curvas, divulgações recentes com explicação expansível, próximos eventos e mudanças de cenário. Cada bloco mostra a regra usada; nenhuma frase atribui causa.
- Curvas de juros hoje e há um mês (nominal e real no Brasil, inflação implícita e Treasuries), indicadores em extremos históricos, monitores (Focus, radar, fiscal, condições globais, agenda) e "Entenda o cenário".
- Personalização local: a pessoa escolhe indicadores e blocos; a escolha fica só no navegador.
- Novos arquivos: `config/visao_geral.json` (indicadores, fontes, regras e textos) e `scripts/visao_geral.py` (cálculos). Oito fichas novas no catálogo (CDI, Ibovespa, S&P 500, dólar global, commodities, Fed Funds, Treasuries, VIX).
- Novos testes: `testes/test_visao_geral.py` (17) e a visão geral no teste de fumaça.
- Nenhum coletor, dado histórico ou workflow de coleta foi alterado. A visão usa só arquivos já coletados.

## 14/12/2026, etapa 15: infraestrutura e catálogo de dados

- `config/catalogo/series.json`: um registro por arquivo de dados (85), com fonte, coletor, tipo (realizado, expectativa, estimativa, preço de mercado, histórico importado), unidade, frequência, se a fonte revisa e se a exportação está liberada. Fontes com redistribuição restrita (B3, ANBIMA, Yahoo, FRED, Nasdaq, J.P. Morgan, FGV, notícias) não oferecem download.
- `scripts/catalogo_series.py`: calcula a situação de cada arquivo sem alterá-lo.
- Nova página Dados (`dados.html`): qualidade dos dados, catálogo pesquisável e explorador que baixa o CSV só quando pedido.
- `scripts/vintage.py`: versão de um arquivo numa data, a partir do histórico do Git.
- Fundos CVM: o dia ainda incompleto na fonte não entra mais como captação perto de zero.
- Teste de fumaça das 11 páginas no workflow de testes (`testes/fumaca/`), mais os testes `test_catalogo_series.py` e `test_cvm_fluxos.py`.
- Nenhum dado histórico foi apagado ou reescrito; horários e workflows de coleta não mudaram.

## 14/12/2026, etapa 01: redesign e camada educacional

- Nome mantido: Dados de Mercado, com o slogan "Mais do que acompanhar o mercado. Entender o mercado." Favicon novo.
- Fontes: Inter no texto e IBM Plex Mono em números, código e fórmulas.
- Catálogo central em `config/catalogo/`: `indicadores.json` (17 fichas, cada uma com as 18 perguntas do padrão educacional em três níveis, fonte, unidade, frequência, data-base, condições de uso e data de revisão) e `glossario.json` (45 termos; antes o glossário ficava dentro do HTML).
- Botão "Entenda" nas seções que têm ficha e item "Entenda este indicador" no menu de cada seção, abrindo um painel lateral com seletor de nível (Essencial, Analista, Avançado) salvo no navegador.
- Botão "Glossário" no topo; os termos sublinhados nos textos abrem o glossário no termo.
- Exportação do gráfico em SVG, além de PNG e CSV.
- Modo apresentação: uma seção por vez, setas para navegar, Esc para sair.
- Nova página "Sobre a plataforma" (`sobre.html`), com propósito, pilares, fontes, limitações, aviso de que não é recomendação de investimento e a cobertura educacional (seções com e sem ficha).
- `scripts/catalogo.py` carrega o catálogo e calcula a cobertura; `gerar_painel.py` injeta o catálogo em todas as páginas.
- Novo teste `testes/test_catalogo.py`. O workflow da página passa a republicar quando o catálogo muda.
- Nenhum coletor, dado histórico ou workflow de coleta foi alterado.

## 14/12/2026, etapa 00: diagnóstico e arquitetura

- Ponto de volta: branch `backup-pre-plataforma-2026-12-14` (commit 6cc05c8).
- Novo `AGENTS.md` com instruções permanentes, regra fixa de cada etapa, padrão educacional e critérios obrigatórios de aceitação. `CLAUDE.md` passa a apontar para ele.
- Nova pasta `documentacao/` com diagnóstico, arquitetura, fontes e condições de uso, roadmap e este registro.
- Nova pasta `testes/` com os primeiros testes automáticos de integridade dos dados (pytest).
- Novo workflow `testes.yml` que roda os testes em pull requests e pushes na main.
- Nenhuma página, coletor, dado ou workflow de coleta foi alterado.
