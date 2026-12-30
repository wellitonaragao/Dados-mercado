"""Captação dos fundos de crédito privado e de infraestrutura incentivada (CVM, informe diário e cadastro).

O grupo sai do nome da classe: a regra da CVM manda o fundo com crédito privado relevante dizer isso no nome, e os
fundos de debêntures incentivadas se apresentam como "infra" ou "incentivado". Fundos em cotas ficam fora para não
contar o mesmo dinheiro duas vezes. Valores em R$ milhões, um registro por mês e grupo.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import zipfile

import pandas as pd

import cvm_fluxos
from comum import DADOS, hoje_brasilia

ARQUIVO = DADOS / "credito" / "fluxo_fundos_credito_cvm.csv"
COLUNAS = ["mes", "grupo", "captacao", "resgate", "liquida", "pl", "fundos", "ultimo_dia", "coletado_em"]
INFRA, CREDITO = "Infraestrutura (incentivados)", "Crédito privado"
RE_INFRA, RE_CREDITO = r"INCENTIVAD|\bINFRA", r"CR[EÉ]?D?(?:ITO)?\.?\s*PRIV"
INICIO = "2021-01"
POR_RODADA = 6


def grupo_pelo_nome(nome: pd.Series, classe: pd.Series) -> pd.Series:
    n = nome.fillna("").str.upper()
    g = pd.Series("Outros", index=n.index)
    g[n.str.contains(RE_CREDITO)] = CREDITO
    g[n.str.contains(RE_INFRA) & classe.fillna("").ne("Ações")] = INFRA
    return g


def mapa() -> pd.DataFrame:
    """CNPJ da classe -> grupo pelo nome, com a marca de fundo em cotas (mesma regra do fluxo geral)."""
    z = zipfile.ZipFile(io.BytesIO(cvm_fluxos._baixar(f"{cvm_fluxos.BASE}/CAD/DADOS/registro_fundo_classe.zip")))
    c = pd.read_csv(z.open("registro_classe.csv"), sep=";", encoding="latin1", dtype=str)
    return pd.DataFrame({"cnpj": cvm_fluxos._cnpj(c.CNPJ_Classe),
                         "grupo": grupo_pelo_nome(c.Denominacao_Social, c.Classificacao),
                         "fic": c.Classe_Cotas.fillna("N").str.upper().str.startswith("S")}).drop_duplicates("cnpj")


def mensal(diario: pd.DataFrame, mes: str) -> pd.DataFrame:
    """Soma os fluxos do mês; PL e número de fundos são os do último dia."""
    d = diario[diario.grupo.isin([INFRA, CREDITO]) & diario.data.str.startswith(mes)].sort_values("data")
    # os últimos dias chegam aos poucos: fica fora o fim do mês com menos de 95% dos fundos do grupo, senão o PL cai sozinho
    cheio = d.fundos >= 0.95 * d.groupby("grupo").fundos.transform("max")
    ultimo = d[cheio].groupby("grupo").data.max()
    d = d[d.data <= d.grupo.map(ultimo)]
    if d.empty:
        return pd.DataFrame(columns=COLUNAS[:-1])
    g = d.groupby("grupo")
    out = g[["captacao", "resgate", "liquida"]].sum().round(1)
    out[["pl", "fundos", "ultimo_dia"]] = g[["pl", "fundos", "data"]].last().values
    return out.reset_index().assign(mes=mes)[COLUNAS[:-1]]


def a_baixar(hoje, gravado: pd.DataFrame) -> list[str]:
    atual = pd.Period(f"{hoje:%Y-%m}", freq="M")
    feito = set(gravado.mes)
    meses = [str(m) for m in pd.period_range(INICIO, atual, freq="M")[::-1]]
    # o mês em curso e o anterior são sempre refeitos (a CVM completa o informe aos poucos)
    return [m for m in meses if m >= str(atual - 1) or m not in feito][:POR_RODADA]


def atualizar() -> int:
    """Captação e patrimônio dos fundos de crédito privado e de infraestrutura por mês, a partir do informe diário da CVM. Devolve o número de
    erros."""
    hoje = hoje_brasilia()
    gravado = pd.read_csv(ARQUIVO, dtype={"mes": str}) if ARQUIVO.exists() else pd.DataFrame(columns=COLUNAS)
    m, erros = mapa(), 0
    for mes in a_baixar(hoje, gravado):
        try:
            diario = cvm_fluxos.mes(mes.replace("-", ""), m)
            if diario.empty:
                continue
            t = mensal(cvm_fluxos.sem_dias_parciais(diario), mes)
            if t.empty:
                raise RuntimeError("nenhum fundo de crédito reconhecido pelo nome")
        except Exception as e:
            erros += 1
            print(f"  ERRO fluxo de crédito {mes}: {e}")
            continue
        t = t.assign(coletado_em=str(hoje))[COLUNAS]
        gravado = t if gravado.empty else pd.concat([gravado[gravado.mes != mes], t])
        ARQUIVO.parent.mkdir(parents=True, exist_ok=True)
        gravado.sort_values(["mes", "grupo"]).to_csv(ARQUIVO, index=False)
        print(f"  Fluxo de fundos de crédito {mes}: ok")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
