# Registro de alterações

Formato: data, etapa, o que mudou. Mais recente no topo.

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
