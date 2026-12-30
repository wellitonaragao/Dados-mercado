"""Trava dos dados: o histórico só cresce. Roda depois de cada coleta e antes de gravar no repositório.

Compara cada CSV que a coleta mudou com a versão que já estava guardada. Linha que existia e sumiu volta para o arquivo,
com aviso na execução. Valor revisado pela fonte continua valendo o novo: a trava só cuida de linha que desaparece.

Uso: python scripts/coleta/trava_dados.py        confere e devolve as linhas que sumiram
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import subprocess
from datetime import timedelta

import pandas as pd

from comum import RAIZ, avisar, hoje_brasilia

# Arquivos que são o retrato de um momento: trocar o conteúdo é o certo. As versões antigas ficam no histórico do Git.
RETRATOS = {
    "dados/b3/pl_proventos_mes.csv": "últimos 12 meses do dividend yield; o histórico dos proventos está em proventos.csv",
    "dados/credito/ofertas_cvm.csv": "registro atual da CVM; oferta cancelada e registrada de novo contaria em dobro",
    "dados/b3/ibov_empresas.csv": "carteira do Ibovespa em vigor",
    "dados/global/tesouro_leiloes_anunciados.csv": "leilões por vir; depois de feitos, ficam em tesouro_leiloes.csv",
    "dados/macro/calendario.csv": "agenda por vir; o que já saiu fica em cenario/calendario_economico.csv",
    "dados/politica/atuacao_camara.csv": "situação atual dos deputados",
    "dados/politica/atuacao_senado.csv": "situação atual dos senadores",
    "dados/politica/relatorias_camara.csv": "situação atual das relatorias",
}

# Arquivos em que as primeiras colunas não bastam para reconhecer a linha (o valor revisado pareceria linha nova).
CHAVES = {
    "dados/b3/proventos.csv": ["isin", "data_com", "tipo"],
    "dados/macro/leiloes_tesouro.csv": ["data", "titulo", "tipo", "volta", "vencimento"],
    "dados/politica/noticias.csv": ["link"],
}
# Arquivos em que a própria coleta tira o dia que chegou pela metade: nos últimos dias, linha a menos é normal.
PROVISORIOS = {"dados/macro/mercados_globais.csv", "dados/macro/cvm_fluxo_fundos.csv"}
DIAS_PROVISORIOS = 7
DESCRICOES = {"serie", "nome"}


def chave(antigo: pd.DataFrame, novo: pd.DataFrame) -> list[str]:
    """Colunas que identificam uma linha: as primeiras do arquivo que, juntas, não se repetem em nenhuma das duas versões."""
    comuns = [c for c in antigo.columns if c in novo.columns and c != "coletado_em"]
    for colunas in ([c for c in comuns if c not in DESCRICOES], comuns):  # nome de série pode ser reescrito: só entra se fizer falta
        for n in range(1, len(colunas) + 1):
            if not antigo.duplicated(colunas[:n]).any() and not novo.duplicated(colunas[:n]).any():
                return colunas[:n]
    return comuns


def devolver(antigo: pd.DataFrame, novo: pd.DataFrame, k: list[str] | None = None, desde: str = "") -> tuple[pd.DataFrame, pd.DataFrame]:
    """Devolve (arquivo completo, linhas que tinham sumido). Tudo em texto, para não mudar a escrita de nenhum número.
    k: colunas que identificam a linha; desde: a partir desta data (coluna "data"), linha a menos é aceita."""
    k = k or chave(antigo, novo)
    presentes = set(novo[k].itertuples(index=False, name=None))
    sumiu = antigo[[linha not in presentes for linha in antigo[k].itertuples(index=False, name=None)]]
    if desde:
        sumiu = sumiu[sumiu["data"] < desde]
    if sumiu.empty:
        return novo, sumiu
    return pd.concat([novo, sumiu], ignore_index=True).sort_values(k, kind="stable"), sumiu


def ler(texto: str) -> pd.DataFrame:
    return pd.read_csv(io.StringIO(texto), dtype=str, keep_default_na=False)


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", check=True).stdout


def main() -> None:
    """Confere os arquivos que a coleta mudou e devolve as linhas (ou o arquivo inteiro) que sumiram."""
    limite = (hoje_brasilia() - timedelta(days=DIAS_PROVISORIOS)).isoformat()
    for nome in git("diff", "HEAD", "--name-only", "--", "dados", "data").split("\n"):
        if not nome.endswith((".csv", ".csv.gz")):
            continue
        arquivo = RAIZ / nome
        if not arquivo.exists() or not arquivo.stat().st_size:
            git("checkout", "HEAD", "--", nome)
            avisar(nome, RuntimeError("a coleta apagou o arquivo; voltou a versão anterior"), "Dado que a coleta perdeu")
            continue
        if nome in RETRATOS or nome.endswith(".gz"):
            continue
        antigo, novo = ler(git("show", f"HEAD:{nome}")), ler(arquivo.read_text(encoding="utf-8"))
        completo, sumiu = devolver(antigo, novo, CHAVES.get(nome), limite if nome in PROVISORIOS else "")
        if len(sumiu):
            completo.to_csv(arquivo, index=False)
            avisar(nome, RuntimeError(f"a coleta perdeu {len(sumiu)} linhas, que foram devolvidas; a primeira é {', '.join(sumiu.iloc[0].tolist()[:4])}"), "Dado que a coleta perdeu")


if __name__ == "__main__":
    main()
