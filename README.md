# Dados de mercado

Base diária de dados públicos de mercado, coletada automaticamente pelo GitHub Actions.

## DI1 (futuro de DI da B3)

Todos os negócios de todos os vencimentos de DI1, a partir de 06/11/2026.

**Página:** `docs/index.html`, publicada pelo GitHub Pages. Mostra, para cada pregão:
- a curva em cinco momentos do dia (abertura, 12h, 14h, 16h e último negócio);
- o movimento intradiário dos vértices escolhidos (padrão: último vencimento de cada ano);
- a curva de fechamento comparada com 1, 5 e 20 pregões antes;
- o histórico diário de um vértice;
- o resumo do pregão por contrato.

### Fonte

Arquivo público `DD-MM-AAAA_NEGOCIOSAVISTA` da B3, um por contrato:
`https://arquivos.b3.com.br/rapinegocios/tickercsv/<CONTRATO>/<AAAA-MM-DD>`.
A B3 mantém só os ~20 pregões mais recentes nesse endereço, por isso a coleta é diária.
Horários em Brasília. Negócios cancelados são excluídos.
O "último" é o último negócio do dia, **não** a taxa de ajuste da B3.

### Arquivos

| Caminho | Conteúdo |
|---|---|
| `dados/di1/resumo_diario.csv` | Uma linha por contrato e pregão: abertura, mínima, máxima, último, variação no dia (bps), preço médio ponderado, negócios e contratos |
| `dados/di1/barras_1min/AAAA/AAAA-MM-DD.csv.gz` | Barras de 1 minuto por contrato: abertura, máxima, mínima, fechamento, contratos e negócios |
| Releases `di1-AAAA-MM-DD` | Arquivos originais da B3 (negócio a negócio), um .zip por contrato |

Taxas em % a.a. O vencimento é o mês do contrato (DI1 vence no 1º dia útil do mês).

### Rotina

`.github/workflows/coleta-di1.yml` roda de segunda a sexta às 19h30 de Brasília, com nova tentativa às 21h30.
Para rodar à mão ou recuperar dias: aba **Actions** → *Coleta diária DI1 (B3)* → **Run workflow**, informando as datas.

Localmente:

```bash
pip install -r requirements.txt
python scripts/coletar.py 2026-12-03              # um pregão
python scripts/coletar.py 2026-11-06 2026-12-03   # intervalo
python scripts/gerar_painel.py                    # refaz docs/index.html
```

### Ler os dados em Python

```python
import pandas as pd
base = "https://raw.githubusercontent.com/wellitonaragao/dados-mercado/main/dados/di1"
resumo = pd.read_csv(f"{base}/resumo_diario.csv")
barras = pd.read_csv(f"{base}/barras_1min/2026/2026-12-03.csv.gz")
```
