# Registro de alterações

Formato: data, etapa, o que mudou. Mais recente no topo.

## 14/12/2026, etapa 00: diagnóstico e arquitetura

- Ponto de volta: branch `backup-pre-plataforma-2026-12-14` (commit 6cc05c8).
- Novo `AGENTS.md` com instruções permanentes, regra fixa de cada etapa, padrão educacional e critérios obrigatórios de aceitação. `CLAUDE.md` passa a apontar para ele.
- Nova pasta `documentacao/` com diagnóstico, arquitetura, fontes e condições de uso, roadmap e este registro.
- Nova pasta `testes/` com os primeiros testes automáticos de integridade dos dados (pytest).
- Novo workflow `testes.yml` que roda os testes em pull requests e pushes na main.
- Nenhuma página, coletor, dado ou workflow de coleta foi alterado.
