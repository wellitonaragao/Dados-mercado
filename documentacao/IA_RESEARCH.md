# Research: regras hoje, inteligência artificial depois (avaliação)

Escrito em 15/12/2026, na etapa 12. **Nada de IA foi implementado.** O briefing diário, o monitor dos bancos centrais e o assistente de pesquisa funcionam só com regras determinísticas, de graça, dentro do GitHub Actions. Este documento existe porque o pedido da etapa foi "avaliar posteriormente modelos locais ou APIs de IA, apresentando custos, limitações e requisitos de infraestrutura antes da implementação".

## O que já funciona sem IA

- **Briefing macro do dia** (`scripts/contas/research.py`, `config/research.json`): 11 áreas, cada uma com fatos tirados das séries do site (valor, data, fonte, variação, z-score do dia e percentil em 10 anos), manchetes das fontes oficiais lidas no dia, agenda da semana e temas "Entenda o impacto" disparados por limites fixos (ex.: dólar sobe 3% em um mês). Cada frase traz um rótulo: fato, contexto, hipótese, manchete, evento ou nota do editor.
- **Histórico**: cada briefing é guardado em `dados/research/briefings/AAAA-MM-DD.json` e nunca é sobrescrito; se o conteúdo mudar no mesmo dia, entra uma nova versão ao lado da anterior.
- **Revisão humana**: `config/research_revisao.json` permite acrescentar uma nota do editor a um dia ou esconder um tema "Entenda" que não se aplique, sem apagar o que foi publicado.
- **Bancos centrais**: tom do comunicado por dicionário de palavras (português para o Copom, inglês para o Fed), comparação trecho a trecho com o documento anterior e contagem das mudanças por assunto.
- **Assistente**: quatro consultas prontas, calculadas com os dados do site e com fontes, método, período, cálculo e limitações, mais busca por palavra-chave nos estudos do Quant Lab.

O que as regras não fazem: escrever um texto corrido, ler o raciocínio de uma ata, responder a perguntas livres ou juntar fatos de áreas diferentes numa explicação. É aí que uma IA poderia entrar.

## Três caminhos, se um dia for decidido usar IA

Os preços abaixo são da tabela pública da Anthropic consultada em 15/12/2026 (dólares por milhão de tokens, entrada e saída) e podem mudar. Outros fornecedores não foram cotados.

| Caminho | Custo estimado | Onde roda | Principais limitações |
|---|---|---|---|
| **1. Modelo local no GitHub Actions** (modelo aberto pequeno, rodando na CPU do runner) | Zero em dinheiro | No runner gratuito, a cada coleta | Runner sem GPU e com 7 GB de memória: só modelos pequenos, lentos (minutos por texto) e com qualidade bem menor em português técnico; aumenta o tempo da coleta diária. |
| **2. API de um fornecedor chamada pelo Actions**, com a chave guardada como segredo do repositório | Ver estimativa abaixo | No Actions, antes de gerar a página | Custo mensal (pequeno), dependência de um serviço externo, texto precisa de conferência; a chave nunca vai para o site nem para o repositório. |
| **3. Servidor próprio** (função serverless) para perguntas livres no site | Custo da API mais hospedagem; risco de uso abusivo | Fora do GitHub Pages | O site hoje é estático e sem servidor; seria preciso controlar acesso e limite de uso para que estranhos não gastem a chave. |

**Estimativa para o caminho 2**, supondo um briefing por coleta, duas coletas por dia, cerca de 15 mil tokens de entrada (os fatos já calculados) e 2 mil de saída por briefing, ou seja, uns 0,9 milhão de tokens de entrada e 0,12 milhão de saída por mês:

- Claude Haiku 5.5 (US$ 0,10 / US$ 0,50): cerca de US$ 0,15 por mês.
- Claude Sonnet 5.5 (US$ 2 / US$ 10): cerca de US$ 3 por mês.
- Claude Opus 5.5 (US$ 4 / US$ 20): cerca de US$ 6 por mês.

São ordens de grandeza; o consumo real depende do tamanho dos textos dos bancos centrais incluídos.

## Regras que valeriam para qualquer caminho

1. A IA só interpreta os fatos que as regras já calcularam e citam; ela não é fonte de dado, número ou data.
2. Todo texto gerado fica marcado como gerado automaticamente, com data e hora de referência, e guardado como as versões de hoje.
3. Nenhuma chave no frontend nem no repositório público: só segredo do GitHub Actions.
4. Um teste compara cada número citado pela IA com os fatos de origem e descarta o texto se houver divergência.
5. Nada é implementado nem contratado sem autorização expressa do dono do repositório, porque traz custo.

## Recomendação

Manter só as regras por enquanto. Se a leitura do briefing por regras se mostrar útil, o passo seguinte de menor risco é o caminho 2 com o modelo mais barato, num ramo de teste, gravando o texto ao lado do briefing por regras para comparar por algumas semanas antes de publicar.
