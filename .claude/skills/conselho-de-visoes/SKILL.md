---
name: conselho-de-visoes
description: 'Sempre ligado (pedido do usuário de 20/12/2026): use sem esperar pedido sempre que se formar ou revisar uma visão de alocação para o relatório macro (ex.: prefixados Neutro ou Positivo, exterior Cauteloso), ou uma decisão de alocação com troca real. Também quando o usuário pedir pelo nome ("passe pelo conselho", "/conselho-de-visoes"). Ouve cinco conselheiros independentes, com revisão cruzada anônima e síntese de um presidente. Não use para perguntas de fato, resumos ou textos.'
---

# Conselho de visões

Método inspirado no LLM Council de Andrej Karpathy (vários modelos respondem, revisam uns aos outros às cegas e um presidente sintetiza), adaptado para um comitê de investimentos de fundo de pensão. Texto próprio deste repositório.

## Quando usar

Só quando o usuário pedir. Serve para decisões em que errar custa caro e há argumentos dos dois lados. Para pergunta de fato, a resposta direta é melhor e mais barata.

## Dados

- Use só os dados que o usuário deu e os que estão neste repositório (`dados/`, `data/`, `config/`), sempre com fonte e data.
- Não invente número, probabilidade ou evento. Se faltar um dado que decide, diga qual.
- Nada de carteira, passivo ou documento interno de nenhuma entidade sai deste conselho para o repositório ou o site.

## Os cinco conselheiros

Rode cada um como subagente separado (ferramenta Agent), em paralelo, com a mesma pergunta e os mesmos dados, sem ver a resposta dos outros:

1. **Cenário macro:** o que o ciclo de juros, inflação, atividade e fiscal implicam para a decisão.
2. **Preço e assimetria:** o que já está no preço (curva, Focus, percentis históricos) e se o ganho possível paga o risco.
3. **Passivo e risco:** efeito na aderência ao passivo e na meta atuarial, liquidez, concentração e pior caso.
4. **Advogado do contra:** a melhor tese contra a visão proposta e o que teria de ser verdade para ela estar errada.
5. **Execução e governança:** como implementar em etapas, gatilhos de revisão, limites da política de investimentos e da regulação.

Cada um responde em até 200 palavras: veredito, três argumentos, principal risco e o que o faria mudar de ideia.

## Revisão cruzada

Embaralhe as cinco respostas, rotule de A a E e peça a cada conselheiro (de novo como subagente) para apontar a mais forte, a mais fraca e o que todas deixaram de fora. Ninguém sabe qual é a própria.

## Presidente

Você sintetiza, em português, em até 350 palavras:

- **Veredito** e o grau de convicção.
- **Onde concordam** e **onde divergem**, com o motivo.
- **Pontos cegos** que a revisão achou.
- **Opções**, sempre incluindo uma que junta as compatíveis.
- **Gatilhos**: o que faria voltar atrás, com dado e data a acompanhar.
- **Primeiro passo** concreto.

Feche dizendo que é um exercício sobre dados públicos e não uma recomendação; a decisão é do usuário e do comitê.

Se a sessão não tiver a ferramenta de subagentes, avise no início que os conselheiros rodaram em sequência e que as respostas não são de fato independentes.
