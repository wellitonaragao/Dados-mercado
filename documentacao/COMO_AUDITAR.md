# Como auditar o site

Para quem nunca viu o projeto e quer conferir um número, achar a origem de um erro ou entender uma conta.

## Em um minuto

```
Fonte pública → script que coleta → CSV em dados/ → script que calcula → gerar_painel.py → página
```

- Nada é calculado num servidor: tudo o que está na tela vem de um CSV deste repositório, com o histórico no Git. A exceção são as cotações ao vivo, que o navegador busca na hora.
- O caminho de cada seção está no [MAPA.md](MAPA.md), gerado a partir do código.
- A fórmula e as limitações de cada conta estão no [METODOLOGIA.md](../METODOLOGIA.md). O endereço de cada fonte está no [FONTES.md](FONTES.md).

## Conferir um número

1. Copie o título da seção na tela e procure no `MAPA.md`, tabela 2. Ela dá a função que desenha, o arquivo dela e o bloco de dados.
2. Procure o bloco na tabela 3. Ela dá o script que faz a conta e os arquivos que ele usa.
3. Abra o CSV em `dados/`. A tabela 4 diz quem grava, a fonte e a unidade.
4. Compare com a fonte. O botão "CSV" da seção, na tela, baixa os números do gráfico.

**Exemplo: "Juro real ex-ante contra o juro neutro", na página Brasil.**

| Passo | Onde | O que achei |
|---|---|---|
| Seção | tabela 2 | função `visaoPoliticaMonetaria`, em `290_brasil_politica_monetaria.js`, bloco `pm` |
| Conta | tabela 3 | `politica_monetaria.py`, função `juro_real`: (1 + Selic) ÷ (1 + Focus 12 meses) − 1 |
| Arquivos | tabela 3 | `bcb_sgs.csv` (código 432, Selic) e `focus_inflacao_12m.csv` (IPCA) |
| Fonte | tabela 4 | Banco Central, SGS e Focus |

## Achar onde está o erro

| Sintoma | Onde olhar primeiro |
|---|---|
| Número velho | Página Dados do site (situação de cada arquivo); depois, a aba Actions, "Coleta diária" ou "Coleta exterior" |
| Número errado, e o CSV também está errado | Script que coleta (tabela 4). `git log -p -- dados/arquivo.csv` mostra o dia em que mudou |
| Número errado, mas o CSV está certo | Script que calcula (tabela 3) |
| Gráfico errado, mas o dado da página está certo | Função que desenha (tabela 2) |
| Seção sumiu | Avisos do último "Republicar a página" ou da coleta, na aba Actions: "Bloco fora da página" diz o bloco e o erro |
| A página não atualiza | O mesmo lugar: um bloco importante com falha impede a publicação, e o site anterior continua no ar |

Quando algo falha, o programa mantém o último dado bom e deixa um aviso no log. Uma falha não deve passar calada: se achar uma, é defeito.

## Refazer tudo no seu computador

```bash
pip install -r requirements.txt -r requirements-testes.txt
python -m pytest testes -q          # contas, dados e catálogo
python scripts/gerar_painel.py      # refaz as páginas em docs/ (uns 3 minutos)
python scripts/auditoria.py         # baixa tudo de novo das fontes e compara com os arquivos
```

O último comando demora e depende das fontes. No GitHub, ele é o workflow "Auditoria" (manual), e o resultado sai em `auditoria/relatorio.md`.

## Como o código está organizado

| Nome | Papel |
|---|---|
| `rotina.py`, `coletar*.py`, `coleta_extra.py` | Começam as coletas |
| `macro.py`, `liquidez.py`, `politica.py` e outros sem `_painel` | Coletam ou calculam; o começo do arquivo diz qual |
| `*_painel.py` | Leem os CSVs e fazem as contas da página, sem acessar a internet |
| `gerar_painel.py` | Junta os blocos e grava o site |
| `comum.py` | O que todos usam: datas, gravação segura e avisos |
| `tela/` | A tela: `estilo/` (cores e formas) e `codigo/` (gráficos e interação), um arquivo por página ou assunto. O número do nome dá a ordem |
| `modelo_tela.py` | Junta os arquivos de `tela/` |
| `config/` | Parâmetros e textos que se editam à mão |
| `testes/` | Um arquivo por assunto. Todo erro corrigido vira teste |

Convenções: taxas em % ao ano, base 252, salvo aviso; `bps` são pontos-base; datas em `AAAA-MM-DD`; horários de Brasília. Um dado que falta fica vazio: não vira zero nem repete o anterior.

## O que o mapa não mostra

- A tabela 3 lista os arquivos que o script **cita** pelo nome. Os que ele recebe de outro script não aparecem: siga o `import`.
- Uma função que desenha várias seções mostra os mesmos blocos em todas elas.
- Os textos escritos (análises, Academia) não vêm de CSV: estão em `config/`.
- Correções de fontes ficam no próprio Git. O histórico começa em 14/12/2026; antes disso, só há o dado como estava nessa data.
