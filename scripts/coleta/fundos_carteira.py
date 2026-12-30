"""Carteira agregada dos fundos de investimento por tipo de ativo (CVM, CDA: Composição e Diversificação das Aplicações).

Soma, mês a mês, o valor de mercado de todas as posições de todos os fundos por tipo de aplicação e de ativo
(TP_APLIC e TP_ATIVO), mais o patrimônio líquido somado (linha "_PL"). A classificação em crédito corporativo,
crédito bancário e ações é feita na página (scripts/contas/credito_privado_painel.py), então pode ser corrigida sem baixar
de novo. Posições que o fundo ainda mantém em sigilo entram pelo tipo de aplicação (arquivo CONFID).
Fundos de participações (FIP) ficam de fora: a maioria só entrega a carteira no fim do trimestre, e as empresas
fechadas deles apareciam como "ações" só nesses meses.

Arquivos grandes: cada rodada baixa no máximo POR_RODADA meses, do mais novo para o mais antigo, e o histórico
(dezembro de cada ano) se completa em alguns dias. Meses recentes são baixados de novo depois de 30 dias, porque a
CVM recebe entregas atrasadas e libera posições sigilosas.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import zipfile

import pandas as pd

from comum import DADOS, hoje_brasilia
from cvm_fluxos import _baixar

BASE = "https://dados.cvm.gov.br/dados/FI/DOC/CDA/DADOS"
ARQUIVO = DADOS / "credito" / "fundos_carteira_cvm.csv"
COLUNAS = ["mes", "tp_aplic", "tp_ativo", "valor", "coletado_em"]
MESES_RECENTES = 24
ANO_INICIAL = 2006
POR_RODADA = 3
PL_MINIMO = 5e11  # a indústria tinha perto de R$ 1 trilhão em 2006; menos que isso é arquivo incompleto


def meses_desejados(hoje) -> list[str]:
    """Últimos MESES_RECENTES meses fechados e dezembro de cada ano desde ANO_INICIAL, do mais novo ao mais antigo."""
    ultimo = pd.Period(f"{hoje:%Y-%m}", freq="M") - 1
    recentes = {str(ultimo - i) for i in range(MESES_RECENTES)}
    dezembros = {f"{a}-12" for a in range(ANO_INICIAL, hoje.year)}
    return sorted(recentes | dezembros, reverse=True)


def a_baixar(hoje, gravado: pd.DataFrame) -> list[str]:
    feito = dict(zip(gravado.mes, gravado.coletado_em)) if len(gravado) else {}
    limite = str(pd.Period(f"{hoje:%Y-%m}", freq="M") - 6)
    velho = str((pd.Timestamp(hoje) - pd.Timedelta(days=30)).date())
    return [m for m in meses_desejados(hoje) if m not in feito or (m >= limite and feito[m] < velho)][:POR_RODADA]


def somar(z: zipfile.ZipFile, mes: str) -> pd.DataFrame:
    """Soma as posições e o PL do mês em um zip do CDA (mensal ou anual). Falha se faltar coluna esperada."""
    partes = []
    for nome in z.namelist():
        eh_pl = "_PL_" in nome.upper()
        if not (eh_pl or "_BLC_" in nome.upper() or "CONFID" in nome.upper()):
            continue
        valor = "VL_PATRIM_LIQ" if eh_pl else "VL_MERC_POS_FINAL"
        usar = {"DT_COMPTC", "TP_APLIC", "TP_ATIVO", "TP_FUNDO", "TP_FUNDO_CLASSE", valor}
        with z.open(nome) as f:
            for bloco in pd.read_csv(f, sep=";", encoding="latin-1", dtype=str, quoting=3,
                                     usecols=lambda c: c in usar, chunksize=300_000):
                faltam = {"DT_COMPTC", valor} - set(bloco.columns)
                if faltam or (not eh_pl and "TP_APLIC" not in bloco.columns):
                    raise RuntimeError(f"CDA {mes}: {nome} sem as colunas esperadas ({faltam or 'TP_APLIC'})")
                bloco = bloco[bloco.DT_COMPTC.str.startswith(mes, na=False)]
                for c in {"TP_FUNDO", "TP_FUNDO_CLASSE"} & set(bloco.columns):
                    bloco = bloco[~bloco[c].str.contains(r"\bFIP\b", na=False)]
                if bloco.empty:
                    continue
                x = pd.DataFrame({"tp_aplic": "_PL" if eh_pl else bloco.TP_APLIC.fillna("").str.strip(),
                                  "tp_ativo": "" if eh_pl or "TP_ATIVO" not in bloco else bloco.TP_ATIVO.fillna("").str.strip(),
                                  "valor": pd.to_numeric(bloco[valor], errors="coerce")}, index=bloco.index)
                partes.append(x.groupby(["tp_aplic", "tp_ativo"], as_index=False).valor.sum())
    if not partes:
        return pd.DataFrame(columns=["tp_aplic", "tp_ativo", "valor"])
    return pd.concat(partes).groupby(["tp_aplic", "tp_ativo"], as_index=False).valor.sum()


def conferir(t: pd.DataFrame, mes: str) -> None:
    pl = t.loc[t.tp_aplic == "_PL", "valor"].sum()
    if pl < PL_MINIMO or len(t) < 5:
        raise RuntimeError(f"CDA {mes}: parece incompleto (PL somado R$ {pl / 1e9:.0f} bi, {len(t)} linhas)")


def baixar_mes(mes: str, anuais: dict) -> pd.DataFrame:
    """Arquivo mensal; para anos antigos, o anual da pasta HIST. Vazio quando a CVM não tem o mês."""
    conteudo = _baixar(f"{BASE}/cda_fi_{mes.replace('-', '')}.zip")
    if not conteudo:
        ano = mes[:4]
        if ano not in anuais:
            anuais[ano] = _baixar(f"{BASE}/HIST/cda_fi_{ano}.zip")
        conteudo = anuais[ano]
    return somar(zipfile.ZipFile(io.BytesIO(conteudo)), mes) if conteudo else pd.DataFrame()


def atualizar() -> int:
    """Composição das carteiras dos fundos (CDA da CVM) por mês: crédito corporativo, bancário e ações. Devolve o número de erros."""
    hoje = hoje_brasilia()
    gravado = pd.read_csv(ARQUIVO, dtype={"mes": str, "coletado_em": str}, keep_default_na=False) \
        if ARQUIVO.exists() else pd.DataFrame(columns=COLUNAS)
    erros, anuais = 0, {}
    for mes in a_baixar(hoje, gravado):
        try:
            t = baixar_mes(mes, anuais)
            if t.empty:
                print(f"  CDA {mes}: sem arquivo na CVM")
                continue
            conferir(t, mes)
        except Exception as e:  # um mês com problema não derruba os outros
            erros += 1
            print(f"  ERRO CDA {mes}: {e}")
            continue
        t = t.assign(mes=mes, coletado_em=str(hoje))[COLUNAS]
        gravado = t if gravado.empty else pd.concat([gravado[gravado.mes != mes], t])
        ARQUIVO.parent.mkdir(parents=True, exist_ok=True)
        gravado.sort_values(["mes", "tp_aplic", "tp_ativo"]).to_csv(ARQUIVO, index=False)
        print(f"  CDA {mes}: {len(t)} linhas")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
