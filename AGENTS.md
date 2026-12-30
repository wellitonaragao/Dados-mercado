# Instruções permanentes para agentes de programação

Vale para qualquer agente (Claude Code, Codex, Copilot etc.) que trabalhe neste repositório. `CLAUDE.md` aponta para cá.

## O que é o projeto

**Dados de Mercado**: plataforma estática (GitHub Pages) de inteligência macroeconômica, mercados, renda fixa e educação financeira, feita só com dados públicos e ferramentas gratuitas. Quatro pilares, que toda mudança deve respeitar:

1. **Dados confiáveis**: fonte, unidade, frequência, data-base e última atualização de cada série.
2. **Inteligência analítica**: indicadores e modelos transparentes e reproduzíveis.
3. **Educação econômica**: toda análise relevante explica o que é, o que mede, como é calculada, por que importa, como interpretar, com o que se relaciona e quais são suas limitações.
4. **Aplicação prática em investimentos**: sem apresentar resultado estatístico como recomendação.

## Antes de qualquer etapa

1. Ler, nesta ordem: `AGENTS.md`, `documentacao/ARQUITETURA.md`, `METODOLOGIA.md`, `documentacao/FONTES.md`, `documentacao/CHANGELOG.md`, `README.md` e `.ux-profile.md` (para qualquer mudança visual).
2. Para saber de onde vem uma seção: `python scripts/mapa_auditoria.py "título"` (ou `documentacao/MAPA.md`). Identificar o que já existe. Não reconstruir o que existe.
3. Implementar só o escopo da etapa pedida.
4. Rodar os testes (`python -m pytest testes`) e gerar o site (`python scripts/gerar_painel.py`) antes de abrir o PR.
5. Atualizar a documentação afetada e acrescentar uma entrada no `documentacao/CHANGELOG.md`.
6. Ao concluir, informar: alterações, arquivos criados e modificados, fontes verificadas, testes executados, limitações e pendências.

## Regras que não mudam

- **Dados**: não inventar dados, endpoints ou séries. Não usar dados fictícios em produção. Exemplos hipotéticos só em simuladores e sempre rotulados como hipotéticos.
- **Ausências**: nunca preencher dado ausente com zero, valor anterior ou estimativa sem marcar. Um ponto ausente fica ausente.
- **Histórico**: os dados só crescem (pedido de 30/12/2026). Preservar todos os arquivos de `dados/` e `data/` e a Release `negocios-b3-AAAA`. `scripts/coleta/trava_dados.py` devolve a linha que uma coleta perder. Coletores só acrescentam ou corrigem com registro. Séries sujeitas a revisão guardam a versão (coluna ou arquivo de vintages).
- **Fontes**: priorizar fontes oficiais, gratuitas e automatizáveis. Conferir os termos de uso antes de publicar. Fonte não oficial (ex.: Yahoo) fica marcada como tal.
- **Realizado × expectativa × estimativa × cenário**: sempre identificados separadamente na página.
- **Causalidade**: não afirmar causa sem evidência. Usar "pode", "historicamente", "costuma" com o contexto.
- **Custos**: nenhuma dependência paga, API paga ou serviço com chave sem autorização explícita do dono do repositório.
- **Segredos**: nunca gravar chave, token ou dado privado no repositório (ele é público) nem no HTML.
- **Lugar do código**: coleta em `scripts/coleta/`, conta em `scripts/contas/`, montagem em `scripts/pagina/`, navegador em `scripts/tela/`. Ver "Onde entra uma coisa nova" em `documentacao/COMO_AUDITAR.md`.
- **Tema do site**: só análise macroeconômica e de mercado (pedido de 24/12/2026). Nada sobre fundo de pensão, plano de benefício, meta atuarial ou qualquer entidade, nem em exemplo de aula. O filtro `BLOQUEIO` de `scripts/coleta/ultimas_noticias.py` barra isso nas notícias e acusa nos textos diários.
- **Dados institucionais**: nada de carteiras ou documentos internos de qualquer entidade. Só dados públicos e exemplos hipotéticos.
- **Visual**: seguir as diretrizes permanentes da seção "Evolução visual" do `CLAUDE.md` (valem para qualquer agente); modo claro e escuro sempre; acessibilidade WCAG 2.1 AA; cor nunca é a única forma de transmitir informação; alta de juros ou inflação não é "verde" por padrão.
- **Coleta automática**: não quebrar `.github/workflows/coleta-diaria.yml`, `coleta-exterior.yml` e `pagina.yml`. Depois de mexer em `scripts/`, rodar `gerar_painel.py` localmente e conferir que todas as páginas saem.
- **Destrutivo**: nada de apagar dados, reescrever histórico do git ou reestruturar tudo de uma vez sem aprovação.

## Padrão educacional (vale para todo módulo)

Filosofia: **nenhum dado relevante sem contexto, nenhuma análise sem explicação, nenhum modelo sem metodologia.**

Cada indicador, gráfico, tabela ou modelo relevante tem uma ficha no catálogo central (`config/catalogo/`) que responde, de forma específica ao indicador (nada genérico):

1. O que é. 2. O que mede. 3. Quem divulga. 4. Como é calculado. 5. Frequência. 6. Por que importa. 7. Por que economistas e gestores acompanham. 8. Como interpretar uma alta. 9. Como interpretar uma queda. 10. Comportamento histórico. 11. O que pode influenciá-lo. 12. Com o que analisar junto. 13. Impactos potenciais na economia. 14. Impactos potenciais nos mercados. 15. Aplicações em investimentos. 16. Limitações. 17. Erros comuns de interpretação. 18. Onde aprofundar (referências reais e verificáveis).

Três níveis de profundidade, escolhidos pelo usuário e salvos no navegador: **Essencial** (linguagem acessível, analogias, por que importa), **Analista** (interpretação, relações, transmissão, contexto histórico, aplicações) e **Avançado** (fórmulas, hipóteses, convenções, modelos, referências acadêmicas, limitações estatísticas).

O conteúdo aparece na própria página (ícone de informação, botão "Entenda este indicador", painel lateral, glossário contextual), não só na Academia. Não inventar referências, fórmulas, episódios ou conceitos; texto original, sem copiar material protegido. Cenários hipotéticos sempre rotulados.

## Critérios obrigatórios de aceitação

Nenhum módulo analítico é dado como concluído enquanto qualquer item abaixo estiver pendente:

- [ ] Dados validados (fonte conferida, datas, unidades, ausências tratadas sem preenchimento silencioso).
- [ ] Metodologia documentada (`METODOLOGIA.md` ou `documentacao/`).
- [ ] Explicações educacionais disponíveis na interface, nos três níveis.
- [ ] Relações econômicas contextualizadas, sem causalidade afirmada sem evidência.
- [ ] Limitações explícitas.
- [ ] Exemplos numéricos conferidos (teste automatizado quando houver cálculo).
- [ ] Integração com o glossário e com a Academia funcionando (links de ida e volta).
- [ ] Componentes visuais testados em 375 px e 1280 px, modo claro e escuro.

O PR de cada etapa traz essa lista marcada. A partir da etapa 01, o teste `testes/test_catalogo.py` confere que as fichas do catálogo têm os campos obrigatórios. A partir da etapa 15, todo arquivo novo em `dados/` ou `data/` precisa de registro em `config/catalogo/series.json` (o teste `test_catalogo_series.py` falha sem ele), e o teste de fumaça precisa passar.

## Onde fica cada coisa

| Caminho | Papel |
|---|---|
| `scripts/` | coletores (`rotina.py`, `macro.py`, `anbima.py`, `b3_*.py`...), montadores de página (`*_painel.py`) e o gerador (`gerar_painel.py`) |
| `scripts/tela/` | a tela: `base.html`, `estilo/*.css` e `codigo/*.js`, um arquivo por página ou assunto, juntados na ordem do número por `scripts/pagina/modelo_tela.py` |
| `dados/`, `data/` | base histórica em CSV, gravada pelo GitHub Actions |
| `config/` | parâmetros editáveis à mão (metas, cenário, referências) |
| `config/catalogo/` | catálogo central: `indicadores.json` e `glossario.json` (etapa 01), `series.json` com um registro por arquivo de dados (etapa 15) |
| `scripts/pagina/catalogo_series.py`, `scripts/contas/vintage.py` | situação de cada arquivo de dados e versão de um arquivo numa data |
| `config/visao_geral.json`, `scripts/contas/visao_geral.py` | indicadores, regras e cálculos da visão geral do mercado na página inicial (etapa 02) |
| `config/renda_fixa.json`, `config/copom_calendario.json`, `scripts/contas/renda_fixa.py` | curvas, Selic implícita, curva real, inflação implícita e ferramentas de renda fixa da página Juros (etapa 03) |
| `config/politica_monetaria.json`, `scripts/contas/politica_monetaria.py`, `scripts/coleta/monetario.py` | coleta (SGS monetário e de crédito, Focus completo, textos do Copom) e cálculos da aba de política monetária da página Brasil (etapa 04) |
| `config/politica_fiscal.json`, `scripts/contas/politica_fiscal.py`, `scripts/coleta/fiscal_divida.py` | coleta (anexo do RMD, emissões e resgates, IFI, Prisma Fiscal, gastos tributários) e cálculos da aba de dívida, leilões e expectativas da página Fiscal e do simulador da dívida (etapa 05) |
| `config/economia_real.json`, `scripts/contas/economia_painel.py`, `scripts/coleta/economia_real.py` | coleta (SIDRA, ONS, Comex Stat, SGS extra) e cálculos da aba de inflação, atividade e trabalho da página Atividade, nowcasts e registro de revisões (etapa 06) |
| `testes/fumaca/` | teste de fumaça das páginas geradas (Node + jsdom); roda no workflow de testes |
| `documentacao/` | arquitetura, fontes, roadmap, diagnóstico e changelog |
| `docs/` | saída gerada do site (não versionada; está no `.gitignore`) |
| `testes/` | testes automatizados (pytest) |

## Fluxo de entrega

Branch por etapa (`etapa-NN-nome`), PR com o modelo Antes/Depois, merge na `main` só com testes passando e o site gerado sem erro. O `pagina.yml` republica o site sozinho quando `scripts/` muda na `main`, e só depois de os testes e o teste de fumaça passarem; se falharem, o site fica na versão anterior. A coleta diária também publica, depois só do teste de fumaça: código que não passa nos testes não pode ficar na `main`.
