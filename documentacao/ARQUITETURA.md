# Arquitetura

## Hoje

```
Fontes públicas ──> scripts/*.py (coletores) ──> dados/*.csv, data/*.csv (Git) ──> gerar_painel.py ──> docs/*.html (Pages)
                                                         │
                                                         └── config/*.json (parâmetros e textos editados à mão)
```

- Cada página é um HTML autocontido: o gerador injeta todos os dados da página num objeto JSON dentro do próprio arquivo.
- Todo o visual e a interação estão em `scripts/painel_modelo.html` (CSS + JavaScript + D3). Cada seção nasce da função `secao(titulo, sub)`.
- Pontos fortes: zero servidor, zero custo, histórico versionado, fácil de auditar.
- Pontos fracos: páginas de até 6,7 MB, modelo único muito grande, nenhuma separação entre dado bruto, tratado e validado, ausência de testes.

## Proposta: camadas, sem servidor e sem custo

A proposta mantém o GitHub Pages e o GitHub Actions e evolui por etapas, sem reestruturação de uma vez.

| Camada | Onde | Formato | O que entra |
|---|---|---|---|
| 1. Coleta | `scripts/coleta/` (hoje `scripts/*.py`) | Python | Um coletor por fonte, com nova tentativa, tempo limite e registro em log |
| 2. Bruto (raw) | Releases do GitHub (já usado para a B3) e `dados/` | Arquivo original ou CSV fiel à fonte | O que a fonte entregou, sem tratamento |
| 3. Tratado (processed) | `dados/` | CSV (versionado) | Datas ISO, unidades padronizadas, uma linha por data e série |
| 4. Validado (validated) | `dados/` + `dados/qualidade/` | CSV + relatório JSON | Passa nos testes de consistência (duplicidade, salto, unidade, atraso). O que falha fica fora da página e aparece na página de qualidade |
| 5. Analítico (analytics) | `dados/analitico/` | Parquet ou JSON pequeno | Indicadores calculados (vértices constantes, NS/NSS, índices próprios), com versão do modelo |
| 6. Educacional | `config/catalogo/` | JSON | Fichas de indicadores, glossário, relações, episódios históricos, trilhas da Academia |
| 7. Visualização | `scripts/painel_modelo.html` → `site/` (componentes) | HTML, CSS, JS | Design system, componentes reutilizáveis, páginas |

### Formato dos dados

- **CSV continua sendo a fonte da verdade no Git**: diffs legíveis, Git comprime bem, qualquer pessoa abre.
- **Parquet** entra só como cache de leitura na geração (mais rápido) e para os arquivos analíticos grandes. Não é versionado se puder ser regenerado.
- **DuckDB** é útil para consultas no gerador e, futuramente, no navegador (DuckDB-WASM) no Data Explorer e no Quant Lab. Avaliar o peso (~10 MB de WASM) antes de adotar; carregar só nessas páginas.
- **Polars** não é necessário agora: o pandas dá conta do volume atual (dezenas de MB).

### Frontend

- **Continua D3**: o site já tem dezenas de gráficos em D3 com dica, tela cheia, exportação e modo escuro. Trocar por ECharts ou Plotly.js seria reescrever tudo sem ganho proporcional. ECharts pode entrar em componentes novos muito específicos (heatmaps grandes) se o D3 ficar pesado.
- **Dados sob demanda**: o gerador passa a gravar `docs/dados/<pagina>/<secao>.json`; a seção pede o arquivo quando entra na tela (`IntersectionObserver`). Enquanto a troca não termina, as seções antigas continuam com os dados embutidos.
- **Componentes**: design system em variáveis CSS (cores, tipografia, espaçamento, raio, sombras) com tema claro e escuro, e componentes JS pequenos (`secao`, `cartao`, `painelLateral`, `seletorNivel`, `glossario`, `exportar`).

### Catálogo central

Um único lugar alimenta painel lateral, glossário, busca, Data Explorer, Academia e página de cobertura educacional:

- `config/catalogo/indicadores.json`: ficha por indicador (as 18 perguntas do padrão educacional, em três níveis, mais fonte, unidade, frequência, data-base, licença e seções do site onde aparece).
- `config/catalogo/glossario.json`: termos curtos com definição e link para a ficha.
- `config/catalogo/series.json`: catálogo técnico das séries (código oficial, endpoint, unidade, frequência, arquivo, coletor, licença, status).
- `config/catalogo/relacoes.json`: mapa de relações macroeconômicas (origem, destino, mecanismo, defasagem, condições, se é bidirecional).
- `config/catalogo/episodios.json`: episódios históricos com datas e fontes.

O gerador valida o catálogo (testes) e injeta só o necessário em cada página.

### Qualidade e testes

- `testes/` com pytest: catálogo (campos obrigatórios), cálculos financeiros (preço, duration, DV01, forward, vértices), validações de dados (duplicidade, datas futuras, ausências), geração do site.
- Workflow de testes em todo PR.
- `dados/qualidade/relatorio.json` gerado na coleta e mostrado na página "Qualidade dos dados".

### O que não muda

- Os workflows de coleta, o horário, os arquivos de `dados/` e `data/` e o endereço do site.
- As funções que hoje alimentam as páginas continuam até serem substituídas uma a uma.
