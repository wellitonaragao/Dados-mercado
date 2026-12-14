# Diagnóstico inicial (etapa 00)

Data: 14/12/2026. Base analisada: `main` no commit `6cc05c8` (cópia de segurança na branch `backup-pre-plataforma-2026-12-14`).

## 1. O que o projeto é hoje

Site estático no GitHub Pages, gerado por um script Python (`scripts/gerar_painel.py`) a partir de um modelo HTML único (`scripts/painel_modelo.html`, ~5.100 linhas de CSS e JavaScript com D3) e de uma base histórica em CSV versionada no próprio repositório.

| Item | Situação |
|---|---|
| Páginas publicadas | 9: Cenário (`index`), Posicionamento, Política, Juros e títulos, Brasil, Atividade, Fiscal, Exterior, Bolsa |
| Seções (gráficos, tabelas, simuladores) | 104 seções criadas pela função `secao()` do modelo |
| Coletores | 38 scripts em `scripts/` (B3, ANBIMA, BCB SGS e Focus, IBGE SIDRA, Tesouro, FRED, BIS, BCE, FMI, OCDE, CVM, Fed de NY, Ipeadata, Congresso, Yahoo) |
| Base histórica | ~87 MB no checkout; maiores arquivos: `dados/b3/ajustes.csv` (20 MB), `dados/macro/focus_anuais.csv` (11 MB), `dados/macro/externo_fred.csv` (11 MB) |
| Tamanho do repositório no GitHub | ~35 MB (Git comprime bem CSV); 29 Releases com os arquivos brutos da B3 |
| Automação | 4 workflows: coleta diária (19h30 e 21h30), coleta do índice 80/20 (7h), republicação da página a cada push em `scripts/` ou `config/`, auditoria manual |
| Testes automatizados | Até a etapa 00, nenhum. A etapa 00 criou `testes/` (integridade de 85 arquivos CSV e dos JSON de configuração) e o workflow `testes.yml` |
| Documentação | `README.md` (bases, páginas, arquivos), `METODOLOGIA.md` (39 KB de fórmulas e regras), `CLAUDE.md` e `.ux-profile.md` (perfil visual) |

### Funcionalidades que já existem (não reconstruir)

Mapeamento entre os módulos pedidos e o que o site já tem. "Parcial" quer dizer que há base de dados e parte das análises, mas falta o que o módulo pede.

| Módulo pedido | Já existe | Situação |
|---|---|---|
| 02 Dashboard executivo | Página Cenário: resumo escrito, números-chave, "desde a última visita", trajetória da Selic animada, agenda | Parcial: faltam variações D/S/M/A padronizadas, heatmap, percentis extremos e "O que mudou?" por regras |
| 03 Renda fixa | DI1 intradiário e histórico, ajustes B3 desde 2015, NTN-B desde 2009, DAP, ETTJ ANBIMA (com parâmetros Svensson), curvas de crédito, IMA/IDA, Selic implícita × Focus, inclinação e taxas a termo, prêmio fiscal na NTN-B | Parcial: faltam vértices constantes próprios, NS/NSS ajustado pelo site, PCA da curva, classificação bull/bear steepening/flattening, carry/roll-down, DV01, simuladores |
| 04 Política monetária | Selic, Copom (decisões e probabilidades nas opções da B3), Focus (anual, Top 5, 12 meses, por reunião, dispersão), juro real ex-ante e ex-post, Taylor, juro neutro, agregados monetários, condições financeiras | Parcial: faltam comparação textual de comunicados, ciclos monetários organizados, diagrama de transmissão |
| 05 Fiscal | Página Fiscal completa: termômetro, DBGG/DLSP, primário que estabiliza, RTN, DPF, leilões, Focus fiscal, IFI, FMI, simulador da dívida, notícias | Quase completo: faltam cronograma de vencimentos, detentores, Prisma Fiscal, cenários padronizados no simulador |
| 06 Inflação e atividade | IPCA e núcleos, grupos, difusão, surpresas, PIB por componente, IBC-Br, PIM/PMC/PMS, Caged, PNAD, crédito, termômetro de recessão, nowcast (análises macro) | Parcial: faltam contribuições por grupo, sazonalidade, validação fora da amostra dos nowcasts com vintages |
| 07 Global Macro | Juros e inflação no mundo (BIS, BCE), FMI, Treasuries, TIPS, breakeven, prêmio de prazo ACM, economia americana, r* HLW, regra de Taylor por país | Parcial: faltam SOFR na página, PCE na página, fiscal americano (Treasury Fiscal Data), TGA/RRP |
| 08 Liquidez e commodities | Balanço do Fed (WALCL), NFCI, VIX, dólar amplo, Brent (ICE e EIA), minério, cobre, soja, fluxo cambial, fluxo estrangeiro na B3, GSCPI, excess bond premium | Parcial: faltam TGA, RRP, reservas bancárias, proxy de liquidez líquida, CFTC COT, curvas de commodities |
| 09 Crédito privado | Curvas de crédito ANBIMA (AAA/AA/A), IDA por rating, IDA−CDI, spreads ICE BofA (FRED), inadimplência e spread bancário (SGS) | Parcial: faltam emissões (debêntures, CRI, CRA), vencimentos, eventos de crédito |
| 10 Indicadores próprios | Condições financeiras no Brasil, termômetros de recessão, índice fiscal 0–100, surpresas, índice 80/20 | Parcial: faltam validação fora da amostra, versões dos modelos, pesos ajustáveis |
| 11 Quant Lab | Nenhum | Novo |
| 12 Research | Resumo do cenário (texto atualizado por tarefa agendada), leituras de fontes oficiais, análise de posicionamento | Parcial: falta briefing determinístico diário e comparação de comunicados |
| 13 ALM | Meta atuarial × benchmarks, retorno esperado por classe | Parcial: faltam simuladores de imunização e duration gap (só com dados hipotéticos) |
| 14 Academia | Nenhuma área própria; há textos nas análises macro e legendas nas seções | Novo |
| 15 Infraestrutura | Auditoria manual das séries (`auditoria.py`), `falhas_coleta.json`, arquivos brutos da B3 em Releases | Parcial: falta catálogo central de séries, testes, página de qualidade, Data Explorer |
| Exportação | Menu em cada seção: baixar CSV do gráfico e da tabela, imagem PNG, tela cheia, link e impressão | Falta SVG e modo apresentação |
| Modo escuro, busca, índice de seções | Existem | Manter |

## 2. Problemas encontrados

Classificação: **crítico** (pode publicar dado errado ou perder histórico), **alto**, **médio**, **baixo**.

### Dados e coleta

| Nível | Problema | Evidência | Proposta |
|---|---|---|---|
| Alto | Coleta do índice 80/20 falhou hoje por instabilidade do BCB (SGS respondeu 503); a issue nº 11 foi aberta automaticamente | Run `49279357961`, passo "Coletar e validar" | O coletor só acrescenta: a próxima execução recupera o dia. Acrescentar uma nova tentativa automática com espera antes de falhar (etapa 15) |
| Alto | Fontes da B3 e da ANBIMA guardam só ~20 e ~5 dias; um dia perdido pode não voltar | README, seção de bases | Já mitigado pela segunda tentativa às 21h30 e pelo completamento dos últimos 10 dias. Manter e monitorar na página de qualidade |
| Médio | Spreads ICE BofA no FRED só têm 3 anos de histórico (desde 05/12/2023) | `externo_fred.csv`: `BAMLH0A0HYM2` começa em 2023-12-05 | É limitação da licença da ICE no FRED. Percentis de crédito americano precisam deixar claro que a janela é curta |
| Médio | Nenhum teste automatizado; cálculos só conferidos à mão | Não há `testes/` | Etapa 00 cria a estrutura e os primeiros testes; cada etapa acrescenta os seus |
| Médio | `requirements.txt` instala OpenBB e Playwright em todos os workflows, inclusive no do 80/20 que não usa | `coleta-exterior.yml` roda `pip install -r requirements.txt` | Separar requisitos por workflow (etapa 15) para reduzir tempo e superfície de dependências |
| Baixo | Índice da busca nas outras páginas depende do Playwright; sem ele a busca fica só na página aberta | Log do gerador: "Playwright não instalado; pulado" | Gerar o índice da busca a partir do catálogo, sem navegador (etapa 15) |

Achados da etapa 15 (14/12/2026):

| Nível | Problema | Evidência | O que foi feito |
|---|---|---|---|
| Alto | O dia mais recente dos fundos CVM entrava com poucos fundos e captação perto de zero, porque a CVM publica o dia aos poucos | `cvm_fluxo_fundos.csv`, 11/12/2026: 26 fundos contra cerca de 14 mil nos dias anteriores | O coletor deixa de fora os dias do fim do mês com menos da metade dos fundos da mediana; o mês é baixado de novo a cada coleta e o dia volta completo. Feriados no meio do mês continuam |
| Médio | `agregados_monetarios.csv` não tem coletor; foi atualizado à mão | Nenhum script grava o arquivo | Marcado como "sem coleta automática" na página Dados. Criar coletor numa etapa futura (04 ou 08) |
| Baixo | Dívida pública federal (`dados/fiscal/dpf.csv`) com último dado de 01/09/2026 aparece como "atrasada" | Auditoria de 14/12/2026: a fonte também termina em 01/09/2026 | O atraso é da publicação do Tesouro, não da coleta. Nada a corrigir no coletor; a página Dados avisa |
| Baixo | Linhas repetidas conhecidas em `focus_inflacao_12m.csv` e `leiloes_tesouro.csv` | Teste de integridade | Mantidas e listadas na página Dados; nada foi apagado |

Auditoria de 14/12/2026 (workflow `auditoria.yml`, run 49368339349), comparando o que está gravado com a fonte em 201 séries: 133 iguais; 55 com um dia a menos que a fonte (esperado, porque a coleta roda às 19h30 e a auditoria rodou à tarde); 4 com revisões da fonte (dívida bruta e líquida em % do PIB, primário em 12 meses); 5 diferentes por dado do mês corrente ainda em formação, ajuste do Brent do último dia, eventos novos no calendário e um país novo nos juros de bancos centrais; 1 erro passageiro da API do SGS (série 27864). Nenhum dado gravado divergiu da fonte fora desses casos.

### Desempenho

| Nível | Problema | Evidência | Proposta |
|---|---|---|---|
| Alto | Páginas pesadas: os dados vão embutidos no HTML | `exterior.html` 6,7 MB, `juros.html` 6,2 MB, `brasil.html` 5,6 MB (sem compressão; o GitHub Pages serve com gzip, cerca de 4 a 6 vezes menor) | Separar dados do HTML em arquivos JSON por seção, carregados sob demanda quando a seção entra na tela (etapa 15). Manter o HTML atual funcionando até a troca |
| Médio | Linhas repetidas em duas bases históricas | `focus_inflacao_12m.csv` (2 linhas de IPCA, 17/06/2014 e 08/08/2014) e `leiloes_tesouro.csv` (2 linhas de NTN-B, 12/05/2009). O teste de integridade registra as duas como exceção conhecida | Conferir na fonte e remover na etapa 15, sem apagar histórico às cegas |
| Médio | Geração do site leva ~70 s e lê todos os CSV a cada página | Execução local | Cache intermediário em Parquet (etapa 15) |
| Baixo | Três bibliotecas por CDN (D3, Lucide, Lenis) | Cabeçalho do modelo | Manter (com SRI, já presente); Lenis é dispensável |

### Metodologia

| Nível | Problema | Evidência | Proposta |
|---|---|---|---|
| Alto | Fontes com restrição de redistribuição publicadas no site sem aviso de licença padronizado | Termos de uso da B3 (uso pessoal; publicação exige autorização), ANBIMA (cl. 8.3 permite reproduzir conteúdo público das telas com crédito e sem alteração; cl. 2.4 proíbe robôs de mineração), FRED (séries de terceiros com "Copyrighted: Pre-approval required"), Yahoo (fonte não oficial) | Catálogo de fontes com campo de licença e nível de risco (ver `FONTES.md`). Não ampliar a redistribuição de dados brutos dessas fontes. Decisão do dono do repositório sobre o que manter |
| Médio | Calendário econômico com consenso vem da Nasdaq via OpenBB; termos de uso da Nasdaq não conferidos | `scripts/calendario.py` | Registrar como "a verificar"; usar o Focus como consenso para o Brasil |
| Médio | Séries sujeitas a revisão (PIB, IBC-Br, PNAD, Caged, payroll) são sobrescritas sem guardar a versão anterior | `macro.py` atualiza as últimas semanas em toda execução | Guardar vintages quando o valor de uma data já gravada mudar (etapa 15) |
| Médio | Explicações nos gráficos são legendas de uma ou duas frases; não há o padrão educacional completo | Ver seção 3 | Catálogo central e painel lateral (etapas 01 e 15) |
| Baixo | Algumas cores seguem "verde = bom" em indicadores em que a direção depende do contexto | `.tema .ic.bom/.ruim` | Revisar no redesign: cor só onde a direção é inequívoca, sempre com texto ou ícone junto |

### Segurança

- Nenhuma credencial encontrada no repositório (busca por `token`, `key`, `secret`, `senha` nos scripts e workflows). Os workflows usam só o `GITHUB_TOKEN` padrão.
- Ações fixadas por hash de commit, o que é a prática recomendada.
- Repositório público: qualquer dado institucional (carteiras, passivos, participantes) está fora de questão; já registrado no `AGENTS.md`.

## 3. Auditoria educacional inicial

Das 104 seções do site, todas têm título e a grande maioria tem uma legenda curta que diz o que o gráfico mostra (unidade, fonte, filtro de liquidez). Nenhuma tem o padrão educacional completo (o que é, por que importa, como interpretar alta e queda, relações, aplicações, limitações, erros comuns, referências), nem os três níveis de profundidade. As análises macro (juro neutro, ancoragem, Phillips, prêmio do DI etc.) têm parágrafos interpretativos, mas sem estrutura comum.

| Cobertura | Seções |
|---|---|
| Legenda técnica (o que o gráfico mostra) | ~95 de 104 |
| Interpretação econômica em texto | ~15 (análises macro, Fiscal, Posicionamento) |
| Limitações explícitas | ~8 (índice 80/20, Selic implícita, P/L, alguns da Fiscal) |
| Padrão educacional completo, três níveis | 0 |

Lacunas prioritárias, pela audiência e pela frequência de uso: Selic e Copom, Focus, inflação implícita, juro real (NTN-B), curva DI e inclinação, IPCA e núcleos, dívida bruta e primário, câmbio, Treasuries e prêmio de prazo, spreads de crédito.

A solução técnica proposta aproveita o fato de todas as seções nascerem na mesma função `secao(titulo, sub)`: um catálogo central (`config/catalogo/`) associa cada título a uma ficha; a própria função acrescenta o botão "Entenda este indicador" e o painel lateral. Assim a camada educacional chega a todas as páginas sem reescrever cada gráfico.

## 4. Limites do GitHub Pages e do GitHub Actions

Valores da documentação do GitHub em dez/2026; os mais relevantes:

| Limite | Valor | Situação atual | Folga |
|---|---|---|---|
| Tamanho do site publicado (Pages) | 1 GB | ~27 MB | Ampla |
| Banda do Pages | 100 GB/mês (limite flexível) | Páginas de até 6,7 MB × visitas | Confortável para uso pessoal e de equipe; com público grande, o carregamento sob demanda vira necessário |
| Arquivo no Git | 100 MB (bloqueio), 50 MB (aviso) | Maior: 20 MB (`ajustes.csv`) | `ajustes.csv` cresce ~1 MB/ano; dividir por ano antes de 50 MB |
| Repositório | Recomendado abaixo de 1 GB, ideal abaixo de 5 GB | 35 MB comprimido | Ampla; cada coleta diária gera um commit pequeno |
| Minutos do Actions | Ilimitados em repositório público | 3 coletas por dia útil | Sem custo |
| Duração de um job | 6 h | Coleta diária ~10 a 20 min (limite configurado: 40) | Ampla |
| Workflows agendados | Desligados após 60 dias sem atividade no repositório | Os commits diários da coleta contam como atividade | Sem risco enquanto a coleta grava |
| Releases | Arquivos de até 2 GB cada | 29 Releases com zips da B3 | Ampla |

Conclusão: o crescimento da base em CSV cabe com folga por vários anos. O gargalo real é o **peso das páginas**, não o armazenamento. A arquitetura proposta (ver `ARQUITETURA.md`) ataca isso com dados por seção, carregados sob demanda.
