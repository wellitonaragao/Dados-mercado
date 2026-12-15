# Auditoria completa (etapa 16)

Data: 15/12/2026. Revisão do repositório e do site depois das etapas 00 a 15, em seis frentes: dados, economia e finanças, educação, visual, técnica e entrega. Cada achado tem severidade (crítico, alto, médio, baixo), evidência, arquivos, correção e teste.

**A plataforma não está declarada validada.** A conferência visual em navegador (larguras de 375 e 1280 px, modos claro e escuro, sobreposições) não pôde ser feita, porque o ambiente de desenvolvimento não tem navegador. Veja "O que não pôde ser testado".

## Resumo

| Severidade | Encontrados | Corrigidos | Pendentes |
|---|---|---|---|
| Crítico | 0 | 0 | 0 |
| Alto | 1 | 0 | 1 |
| Médio | 8 | 8 | 0 |
| Baixo | 8 | 5 | 3 |

## Achados corrigidos

### 1. Juro neutro pela NTN-B parado em novembro (médio)
- **Evidência:** `juro_neutro()` descartava as NTN-B sem `duration_anos`. A coleta diária da ANBIMA não traz duration desde 04/12/2026, então o último mês da estimativa ficava em novembro.
- **Arquivo:** `scripts/analises_macro.py`.
- **Correção:** a duration que falta é calculada com `macro_painel.duration_ntnb` (a mesma função das outras páginas), a partir da data, do vencimento e da taxa indicativa.
- **Teste:** `test_auditoria.py::test_juro_neutro_ntnb_no_ultimo_mes` (o mês da estimativa é o último mês com NTN-B) e `test_duration_ntnb_bate_anbima` (a função bate com a duration da ANBIMA nas datas em que ela existe, diferença menor que 0,001 ano).

### 2. Focus e carga de energia fora do controle de atraso (médio)
- **Evidência:** o catálogo de séries diz a frequência em texto livre ("semanal (sexta), com publicação diária"). Um texto com vírgula não batia com nenhuma tolerância, e as 5 séries do Focus e a carga de energia ficavam como "sem prazo", sem aviso de atraso.
- **Arquivo:** `scripts/catalogo_series.py`.
- **Correção:** nova função `tolerancia()`, que ignora o trecho entre parênteses e só desiste quando a frequência é mista ("mensal e trimestral").
- **Teste:** `test_tolerancia_frequencias` e `test_focus_entra_no_controle`.

### 3. Crédito privado do BIS marcado como atrasado sem estar (médio)
- **Evidência:** a leitura de datas tratava qualquer coluna de período como AAAATT; datas ISO viravam 2025-01-01.
- **Arquivo:** `scripts/catalogo_series.py`.
- **Correção:** a conversão AAAATT só vale quando todos os valores têm 6 dígitos.
- **Teste:** `test_trimestre_iso_e_aaaatt`.

### 4. Descrição do filtro HP na Regra de Taylor (médio)
- **Evidência:** o hiato do produto pelo filtro HP usa a série inteira (filtro bilateral). O último ponto muda quando chegam dados novos, e a ficha não dizia isso.
- **Arquivos:** `config/catalogo/indicadores.json` (limitações no nível avançado) e `METODOLOGIA.md`.
- **Correção:** a limitação está escrita. O hiato pela RPM, que é a opção padrão, não tem esse problema.

### 5. Contraste de textos verdes e cinza (médio, acessibilidade)
- **Evidência:** o verde #137E4B sobre o fundo #D9F3E3 tinha contraste de 4,35:1, abaixo do mínimo de 4,5:1 (WCAG AA). O cinza #8FA1B2 dos valores ausentes tinha 2,66:1.
- **Arquivo:** `scripts/painel_modelo.html`.
- **Correção:** verde #117345 (5,02:1), com versão própria no modo escuro (#7FD1A0); o cinza passa a usar a variável `--cinza-600`.
- **Teste:** `test_contraste_modelo`.

### 6. Coleta do índice 80/20 instalava pacotes pesados sem uso (médio)
- **Evidência:** `coleta-exterior.yml` instalava o `requirements.txt` inteiro (OpenBB, Playwright), mas `coletar.py` e `indice_8020.py` só usam numpy, pandas, requests e yfinance. Já estava listado no diagnóstico da etapa 00.
- **Arquivos:** `requirements-8020.txt` (novo) e `.github/workflows/coleta-exterior.yml`.
- **Teste:** instalação num ambiente limpo com o arquivo novo, sem erro.

### 7. Textos curtos ou genéricos nas fichas (baixo)
- 18 campos reescritos, com fórmula, fonte e leitura explícitas: DAP, ETTJ, Fed Funds, IBC-Br, salários do JOLTS, atividade dos EUA, TGA, déficit e juros da dívida dos EUA, leilões do Treasury, juro real das moedas e curvas futuras. A fórmula das curvas futuras (4º contra 1º contrato) foi conferida no código.

### 8. Termo errado no glossário (baixo)
- "Juro real" tinha erro de concordância. Corrigido.

### 9. Dívida líquida exagerada quando falta o caixa (baixo)
- `scripts/credito_privado_painel.py`: se caixa e aplicações estão ausentes, a dívida líquida fica ausente em vez de igual à dívida bruta. Nenhum caso hoje; a correção é preventiva.

### 10. Ações de terceiros sem versão fixa na auditoria (baixo)
- `.github/workflows/auditoria.yml`: `checkout` e `setup-python` passam a usar o mesmo hash fixo das outras rotinas.

### 11. Treasury TIC marcado como atrasado (baixo)
- O Tesouro americano publica os detentores de títulos com cerca de 2,5 meses de defasagem. O catálogo ganhou `defasagem_dias: 110` para essa série, e a regra de atraso usa o maior entre a tolerância da frequência e essa defasagem.
- **Teste:** `test_defasagem_tic`.

### 12. Curva do Brent com 3 vencimentos num dia de coleta parcial (médio)
- **Evidência:** na coleta de 15/12/2026 às 07h14, o Yahoo trouxe o preço do dia de só 3 contratos de Brent; os outros 10 ainda tinham a data de 14/12. A página mostrava a curva de 15/12 com 3 pontos e sem inclinação. O teste `test_curvas_atuais_marcam_a_fonte_e_nao_emendam_eia` falhou com esses dados.
- **Arquivo:** `scripts/liquidez_painel.py`.
- **Correção:** a curva atual é a da data mais recente com pelo menos 4 vencimentos, com a data dela na página. Nada é preenchido: a curva parcial continua guardada e é trocada pela completa na coleta seguinte.
- **Teste:** o teste acima volta a passar com os dados de hoje.

### 13. Coleta diária parando no limite de 75 minutos (médio, corrigido no PR 30)
- Duas das quatro rodadas anteriores foram interrompidas no passo de B3 e ANBIMA, porque o Ipeadata fora do ar travava a coleta. O PR 30 pôs prazo nessa fonte; a rodada de 15/12 às 09h39 (UTC) terminou o passo em 30 minutos.

## Pendências

### A. Peso das páginas (alto)
- `exterior.html` tem 9,7 MB (2,3 MB comprimido), `brasil.html` 8,3 MB e `juros.html` 7,6 MB, porque os dados vão embutidos na página. Números com 6 ou mais casas decimais ocupam 0,4 a 0,7 MB por página.
- **Proposta:** carregar os dados de cada seção sob demanda e arredondar as casas decimais na geração. É uma mudança grande no gerador, fora do escopo de correções incrementais.

### B. Ação de upload sem versão fixa (baixo)
- `actions/upload-artifact@v4` continua pela etiqueta, porque o ambiente não conseguiu consultar o hash.

### C. Dívida pública federal atrasada na fonte (baixo)
- A série `dpf` aparece como atrasada porque o Tesouro não publicou o mês. Não é erro do site.

### D. Estilo misto no glossário (baixo, cosmético)
- Algumas definições começam com artigo e outras não.

## O que foi conferido e está certo

- Duration da NTN-B calculada no site bate com a da ANBIMA até a 4ª casa.
- Convexidade e choques da calculadora de renda fixa conferidos à mão.
- Inflação implícita usa a razão de Fisher, não a diferença simples.
- Nenhuma senha, chave ou dado privado no repositório (busca por padrões de credenciais).
- Todas as rotinas do GitHub Actions têm prazo e permissões mínimas; scripts de CDN têm verificação de integridade (SRI).
- Os usos de preenchimento de lacunas (`fillna`, `ffill`) foram revistos: composições renormalizadas, contagens zero e alinhamento de calendário. Nenhum preenche dado ausente com valor inventado.
- Glossário sem termos repetidos; cores do modo escuro com contraste suficiente.
- Quant Lab e Academia já têm testes com exemplos numéricos de referência.
- Coletor do Fed: a primeira coleta no GitHub Actions (15/12/2026) trouxe os comunicados do FOMC; o coletor baixa até 40 documentos por rodada, então as atas entram nas rodadas seguintes.

## O que não pôde ser testado

- **Visual:** sem navegador no ambiente, não houve captura de tela em 375 e 1280 px nem conferência de sobreposição no modo escuro. O teste de fumaça executa os scripts de todas as abas e compara contas com o Python, mas não vê a página.
- **Fontes do governo brasileiro e do Fed:** o ambiente de desenvolvimento não alcança bcb.gov.br, gov.br nem federalreserve.gov. Esses coletores foram conferidos pelas rodadas no GitHub Actions.

## Testes

- `testes/test_auditoria.py`: 8 testes novos.
- Bateria completa em 15/12/2026: 1.081 testes passaram e 43 foram pulados (dependem de arquivos que só a coleta grava).
- Teste de fumaça sobre o site gerado: 35 abas sem erro; Quant Lab: 21 ferramentas e 10 estudos sem erro.
