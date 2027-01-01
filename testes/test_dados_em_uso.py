"""Nada é coletado à toa: todo arquivo e toda série guardada entra em alguma conta, tela ou conferência (pedido de 31/12/2026).

Se este teste falhar, há duas saídas: pôr a série nova numa seção do site ou parar de coletá-la. Apagar o que já foi guardado não é uma delas."""
import re
import subprocess
from pathlib import Path

import pandas as pd
import pytest

RAIZ = Path(__file__).parents[1]
# Quem usa: contas, montagem das páginas, telas, textos e a conferência mensal. A coleta e o catálogo não contam.
USO = "".join(p.read_text(encoding="utf-8") for pasta, tipo in (("scripts/contas", "*.py"), ("scripts/pagina", "*.py"), ("scripts/tela", "**/*.js"), ("scripts", "*.py"), ("config", "*.json"))
              for p in sorted((RAIZ / pasta).glob(tipo)))
# Arquivos que só a própria coleta usa, e para quê
SO_NA_COLETA = {
    "cvm_versoes": "diz se a CVM publicou arquivo novo", "eventos_acoes": "ajusta os proventos do P/L", "lucros_cvm": "lucro do P/L do Ibovespa",
    "fmi_weo": "entra na página por global_dados.py", "relatorias_camara": "conta as relatorias da atuação na Câmara", "falhas_coleta": "avisos da coleta",
    "pendencias_coleta": "vigia das coletas", "ida_retornos_historico_importado": "histórico já juntado ao ida_resumo.csv",
    "ntnb_historico_importado": "histórico já juntado ao titulos_publicos.csv",
}
# (arquivo, coluna que identifica a série)
SERIES = [("dados/macro/externo_fred.csv", "codigo"), ("dados/macro/bcb_sgs.csv", "codigo"), ("dados/economia/sgs_extra.csv", "codigo"), ("dados/macro/monetario_sgs.csv", "codigo"),
          ("dados/global/fmi_global.csv", "indicador"), ("dados/global/paises_indicadores.csv", "indicador"), ("dados/liquidez/cot.csv", "categoria"),
          ("dados/economia/anp_vendas.csv", "produto"), ("dados/fiscal/fgv_series.csv", "serie"), ("dados/fiscal/rtn.csv", "item"), ("dados/liquidez/bp_brasil.csv", "codigo"),
          ("dados/fiscal/fmi_pares.csv", "indicador"), ("dados/economia/pnad.csv", "indicador"),
          ("dados/macro/pesquisa_mercado_fed.csv", "medida")]


def _usada(nome: str) -> bool:
    return re.search(r"(?<![A-Za-z0-9])" + re.escape(nome) + r"(?![A-Za-z0-9])", USO) is not None


def test_todo_arquivo_guardado_e_usado():
    arquivos = subprocess.check_output(["git", "ls-files", "dados", "data"], cwd=RAIZ, text=True).split()
    nomes = set()
    for a in arquivos:
        ano = re.search(r"([^/]+)/\d{4}/", a)  # pastas por ano (barras de 1 minuto, carteiras): vale o nome da pasta
        nomes.add(ano.group(1) if ano else Path(a).parent.name if re.search(r"\d{4}-\d\d-\d\d", a) else Path(a).name.split(".")[0])
    # etf_acwi_fechamento e afins: as contas montam o nome com o código do ETF
    fora = sorted(n for n in nomes if n not in SO_NA_COLETA and not _usada(n) and not _usada(re.sub(r"_(acwi|agg)_", "_{t}_", n)))
    assert not fora, f"arquivos coletados e não usados: {fora}"


@pytest.mark.parametrize(("arquivo", "coluna"), SERIES, ids=lambda x: Path(x).stem)
def test_toda_serie_guardada_e_usada(arquivo, coluna):
    series = pd.read_csv(RAIZ / arquivo, usecols=[coluna], dtype=str)[coluna].dropna().unique()
    fora = sorted(s for s in series if not _usada(s))
    assert not fora, f"{arquivo}: séries coletadas e não usadas: {fora}"


def test_todo_mercado_global_aparece_em_graficos():
    colunas = pd.read_csv(RAIZ / "dados/macro/mercados_globais.csv", nrows=0).columns[1:]
    # moedas usadas só para converter as bolsas para dólar e real
    fora = sorted(c for c in colunas if f'"{c}"' not in USO and f'"{c.removesuffix("=X")}"' not in USO)
    assert not fora, f"ativos coletados e não usados: {fora}"
