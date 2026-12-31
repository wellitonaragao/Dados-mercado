# Como auditar o site

Para quem nunca viu o projeto e quer conferir um número, achar a origem de um erro ou entender uma conta.

```
Fonte pública → coleta (scripts/) → CSV (dados/) → conta (scripts/) → página
```

Todo número da tela sai de um CSV deste repositório. A exceção são as cotações ao vivo, que o navegador busca na hora.

## Conferir um número: 3 passos

1. **Ache a seção.** Abra o [MAPA.md](MAPA.md) e procure (Ctrl+F) o título que está na tela.
2. **Abra a conta e os dados.** A linha tem o link da função que calcula e dos arquivos usados. O começo de cada função diz o que ela faz e a unidade. A fórmula por extenso está no [METODOLOGIA.md](../METODOLOGIA.md).
3. **Compare com a fonte.** A última tabela do mapa diz a fonte, a unidade e quem grava cada arquivo. O endereço da fonte está no [FONTES.md](FONTES.md).

No terminal, um comando mostra tudo de uma vez:

```
$ python scripts/mapa_auditoria.py "juro neutro"

Juro real ex-ante contra o juro neutro
  desenho: scripts/tela/codigo/290_brasil_politica_monetaria.js, função visaoPoliticaMonetaria
  conta:   scripts/contas/politica_monetaria.py: indicadores
  conta:   scripts/contas/politica_monetaria.py: juro_real
  dado:    dados/macro/bcb_sgs.csv | Banco Central (SGS) | ...
```

## Achar onde está o erro

| O que você vê | Onde olhar |
|---|---|
| Número velho | Página Dados do site, que mostra o atraso de cada arquivo; depois, a aba Actions do GitHub |
| Número errado no site e no CSV | O script que grava o arquivo (última tabela do mapa). `git log -p -- dados/arquivo.csv` mostra o dia em que mudou |
| Número errado no site, certo no CSV | A função da coluna "Conta" |
| Gráfico errado, com o número certo | O arquivo da tela, no título de cada tabela do mapa |
| Seção que sumiu ou página que não atualiza | Aba Actions, último "Republicar a página": o aviso diz o bloco e o erro |

Quando algo falha, o programa mantém o último dado bom e deixa um aviso. Uma falha sem aviso é defeito.

## Conferir tudo de uma vez

```bash
pip install -r requirements.txt -r requirements-testes.txt
python -m pytest testes -q      # confere contas, dados e o próprio mapa
python scripts/auditoria.py     # baixa os dados de novo e compara com os guardados (demora)
```

A segunda conferência roda sozinha no GitHub todo dia 3 e abre uma issue se achar diferença. Para rodar na hora: Actions, "Auditoria das séries", Run workflow. O relatório sai para baixar no fim da execução (uns 10 minutos).

## Onde fica cada coisa

| Pasta ou arquivo | O que tem |
|---|---|
| `dados/` e `data/` | Os CSVs, com o histórico no Git |
| `scripts/coleta/` | Busca os dados nas fontes e grava em `dados/`. Só aqui há acesso à internet para dados |
| `scripts/contas/` | Lê `dados/` e calcula o que aparece em cada página. Não busca dados |
| `scripts/pagina/` | Peças que montam o site: modelo da tela, busca, catálogo, compactação, bibliotecas |
| `scripts/tela/` | O que roda no navegador: `estilo/` (cores), `codigo/` (telas e gráficos, um arquivo por página ou assunto), `analises/` (análises macro) e `nucleo_estatistico/` (contas do Quant Lab, testadas contra NumPy, SciPy e statsmodels) |
| `scripts/uma_vez/` | Cargas de histórico que já rodaram. Mostram de onde veio o dado antigo |
| `scripts/*.py` | Os comandos: `rotina.py` (coleta), `gerar_painel.py` (site), `resumo_diario.py` (texto do dia), `auditoria.py` e `mapa_auditoria.py` |
| `config/` | Parâmetros e textos editados à mão |
| `testes/` | Um arquivo por assunto. Todo erro corrigido vira teste |

Convenções: taxas em % ao ano, base 252, salvo aviso; `bps` são pontos-base; datas em `AAAA-MM-DD`; horários de Brasília. Dado que falta fica vazio: não vira zero nem repete o anterior.

## Onde entra uma coisa nova

| Quero | Mexo em |
|---|---|
| Trazer uma série nova | Um programa de `scripts/coleta/` e a ficha em `config/catalogo/series.json` |
| Fazer uma conta nova | O programa da página em `scripts/contas/`, com um teste em `testes/`; se for um bloco novo, uma função em `scripts/pagina/blocos.py` e uma linha em `scripts/gerar_painel.py` |
| Mostrar uma seção nova | Uma função no arquivo do assunto em `scripts/tela/codigo/` e uma linha na função da página (`visao...`), na ordem em que aparece |
| Mudar um texto | `config/` |
| Mudar uma cor | `scripts/tela/estilo/` |

Cada página tem um índice em dois lugares, os dois curtos:

- **O que ela leva:** `montar_paginas`, em `scripts/gerar_painel.py`, diz os blocos de dados de cada página.
- **O que ela mostra:** a função `visao...` lista as seções na ordem da tela. A função que termina em `Comum`, logo acima, tem o que as seções dividem.

Os programas se acham em qualquer pasta (`scripts/caminhos.py`): `import macro_painel` funciona de qualquer um. Um teste barra programa de `contas/` que tente buscar dado na internet.

## Os dados só crescem

- `scripts/coleta/trava_dados.py` roda depois de cada coleta: linha que existia e sumiu volta para o arquivo, com aviso na execução. Valor revisado pela fonte fica com o novo. As exceções (retratos de um momento, como a agenda por vir) estão no começo do programa, com o motivo.
- `scripts/coleta/arquivo_b3.py` guarda todos os negócios de DI1 e DAP na Release `negocios-b3-AAAA`. A B3 só deixa 20 pregões no ar. O programa não apaga nem substitui arquivo guardado.

## Limites do mapa

- Ele é lido do código, sem rodar o site. Pode listar um arquivo a mais, quando uma função atende várias seções. Um teste roda parte das contas e confere que nenhum arquivo lido ficou de fora.
- Os textos escritos (análises, Academia) não vêm de CSV: estão em `config/`.
- O código da tela segue o formatador Prettier (`.prettierrc.json`). Para reformatar: `npx prettier --write "scripts/tela/**/*.{js,css}"`.
