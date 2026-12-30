"""Captação líquida da indústria de fundos por classe (dados abertos da CVM).

Fonte: informe diário (https://dados.cvm.gov.br/dados/FI/DOC/INF_DIARIO/DADOS/inf_diario_fi_AAAAMM.zip), cadastro de
classes RCVM 175 (registro_fundo_classe.zip) e cadastro histórico (cad_fi_hist.zip). Para não contar o mesmo dinheiro duas
vezes, ficam de fora as classes de cotas (FIC), que só aplicam em outros fundos.

O cadastro de classes só traz as que existem hoje. Os fundos encerrados são classificados pelo cadastro histórico ou, na
falta dele, pelo nome: sem isso, o resgate final de um fundo encerrado some e a entrada no fundo que o recebeu fica.

Grava dados/macro/cvm_fluxo_fundos.csv: data, grupo, captacao, resgate, liquida, pl (R$ milhões) e fundos.
Uso: python scripts/coleta/cvm_fluxos.py [AAAA-MM inicial]   (sem argumento: mês atual e anterior, para a rotina diária)
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import time
import zipfile

import pandas as pd
import requests

from comum import DADOS, hoje_brasilia

BASE = "https://dados.cvm.gov.br/dados/FI"
ARQUIVO = DADOS / "macro" / "cvm_fluxo_fundos.csv"


def _baixar(url: str) -> bytes:
    """Baixa um arquivo da CVM com 4 tentativas. Vazio se não existir (404); erro se não responder."""
    for tentativa in range(4):
        try:
            r = requests.get(url, timeout=300)
            if r.status_code == 200:
                return r.content
            if r.status_code == 404:
                return b""
        except requests.RequestException:
            pass
        time.sleep(5 * (tentativa + 1))
    raise RuntimeError(f"falha ao baixar {url}")


CLASSES = {"Renda Fixa": "Renda fixa", "Referenciado": "Renda fixa", "Curto Prazo": "Renda fixa", "Dívida Externa": "Renda fixa",
           "Multimercado": "Multimercado", "Ações": "Ações", "Cambial": "Cambial"}
NOME_PREV = r"PREV|\bFIFE\b|PGBL|VGBL"
NOMES = [(r"RENDA FIXA|\bRF\b|REFERENCIAD", "Renda fixa"), (r"MULTIM|\bMULT\b", "Multimercado"), (r"A[ÇC][ÕO]ES|\bFIA\b", "Ações"),
         ("CAMBIAL", "Cambial"), (NOME_PREV, "Previdência")]  # vale a última que casar
NOME_FIC = r"EM COTAS|\b(?:FIC|FC|CIC|FICFI)\b"


def _cnpj(s: pd.Series) -> pd.Series:
    return s.str.replace(r"\D", "", regex=True).str.zfill(14)


def grupos() -> pd.DataFrame:
    """CNPJ da classe (só dígitos) -> grupo, incluindo as encerradas. FICs marcadas para sair da soma."""
    z = zipfile.ZipFile(io.BytesIO(_baixar(f"{BASE}/CAD/DADOS/registro_fundo_classe.zip")))
    h = zipfile.ZipFile(io.BytesIO(_baixar(f"{BASE}/CAD/DADOS/cad_fi_hist.zip")))

    def ler(zf, nome):
        return pd.read_csv(zf.open(nome), sep=";", encoding="latin1", dtype=str)
    return montar_grupos(ler(z, "registro_classe.csv"), ler(z, "registro_fundo.csv"), ler(h, "cad_fi_hist_classe.csv"), ler(h, "cad_fi_hist_fic.csv"))


def montar_grupos(classe: pd.DataFrame, fundo: pd.DataFrame, hist: pd.DataFrame, hist_fic: pd.DataFrame) -> pd.DataFrame:
    """Vale a primeira fonte que tiver o CNPJ: cadastro atual, cadastro histórico (última classe registrada) e nome do fundo."""
    atual = pd.DataFrame({"cnpj": _cnpj(classe.CNPJ_Classe), "grupo": classe.Classificacao.map(CLASSES).fillna("Outros"),
                          "fic": classe.Classe_Cotas.fillna("N").str.upper().str.startswith("S")})
    atual.loc[classe.Classificacao_Anbima.fillna("").str.startswith("Previdência"), "grupo"] = "Previdência"
    atual.loc[classe.Tipo_Classe.fillna("").str.contains("FIDC"), "grupo"] = "FIDC"

    nome = fundo.assign(cnpj=_cnpj(fundo.CNPJ_Fundo)).drop_duplicates("cnpj").set_index("cnpj").Denominacao_Social.fillna("").str.upper()
    por_nome = pd.DataFrame({"grupo": "Outros", "fic": nome.str.contains(NOME_FIC)})
    for padrao, g in NOMES:
        por_nome.loc[nome.str.contains(padrao), "grupo"] = g

    cotas = hist_fic.sort_values("DT_INI_ST_COTAS").drop_duplicates("CNPJ_FUNDO", keep="last").set_index("CNPJ_FUNDO").FUNDO_COTAS
    antigo = hist.sort_values("DT_INI_CLASSE").drop_duplicates("CNPJ_FUNDO", keep="last")
    antigo = pd.DataFrame({"cnpj": _cnpj(antigo.CNPJ_FUNDO), "grupo": antigo.CLASSE.map(CLASSES).fillna("Outros"),
                           "fic": antigo.CNPJ_FUNDO.map(cotas).eq("S")})
    antigo.loc[antigo.cnpj.map(nome).fillna("").str.contains(NOME_PREV), "grupo"] = "Previdência"
    return pd.concat([atual, antigo, por_nome.reset_index()]).drop_duplicates("cnpj")


def mes(aaaamm: str, mapa: pd.DataFrame) -> pd.DataFrame:
    """Captação, resgate e patrimônio (R$ milhões) por dia e classe no mês, somando o informe diário e sem os fundos de cotas."""
    conteudo = _baixar(f"{BASE}/DOC/INF_DIARIO/DADOS/inf_diario_fi_{aaaamm}.zip")
    if not conteudo:
        return pd.DataFrame()
    z = zipfile.ZipFile(io.BytesIO(conteudo))
    df = pd.concat([pd.read_csv(z.open(n), sep=";", encoding="latin1", dtype=str) for n in z.namelist()])
    col = "CNPJ_FUNDO_CLASSE" if "CNPJ_FUNDO_CLASSE" in df else "CNPJ_FUNDO"
    # a classe dividida em subclasses só aparece nas linhas das subclasses, então todas as linhas entram na soma
    df["cnpj"] = _cnpj(df[col])
    if "ID_SUBCLASSE" in df:  # se um dia a CVM publicar também o total da classe, vale o total
        total = df.ID_SUBCLASSE.isna()
        df = df[total | ~(df.cnpj + df.DT_COMPTC).isin((df.cnpj + df.DT_COMPTC)[total])]
    for c in ["CAPTC_DIA", "RESG_DIA", "VL_PATRIM_LIQ"]:
        df[c] = pd.to_numeric(df[c], errors="coerce").fillna(0)
    df = df.merge(mapa, on="cnpj", how="left")
    df = df[df.fic != True]  # noqa: E712  (NaN = fundo sem cadastro atual: entra em "Outros")
    df["grupo"] = df.grupo.fillna("Outros")
    out = df.groupby(["DT_COMPTC", "grupo"]).agg(captacao=("CAPTC_DIA", "sum"), resgate=("RESG_DIA", "sum"),
                                                 pl=("VL_PATRIM_LIQ", "sum"), fundos=("cnpj", "nunique")).reset_index()
    out = out.rename(columns={"DT_COMPTC": "data"})
    for c in ["captacao", "resgate", "pl"]:
        out[c] = (out[c] / 1e6).round(3)
    out["liquida"] = (out.captacao - out.resgate).round(3)
    return out[["data", "grupo", "captacao", "resgate", "liquida", "pl", "fundos"]]


def sem_dias_parciais(out: pd.DataFrame, fracao: float = 0.5) -> pd.DataFrame:
    """Tira do fim da série os dias em que poucos fundos já entregaram o informe.

    A CVM publica o dia mais recente aos poucos: no começo só alguns fundos aparecem, e a soma sai perto de zero,
    o que pareceria uma captação nula. Um dia no fim da série com menos da metade dos fundos da mediana dos últimos 30
    fica de fora (só com os dias do próprio mês, o primeiro dia do mês seria comparado com ele mesmo); como o mês é
    baixado inteiro de novo a cada coleta, o dia volta quando estiver completo.
    """
    if out.empty:
        return out
    por_dia = out.groupby("data").fundos.sum().sort_index()
    corte = por_dia.tail(30).median() * fracao
    parciais = []
    for dia, n in por_dia[::-1].items():
        if n >= corte:
            break
        parciais.append(dia)
    if parciais:
        print(f"  CVM: {len(parciais)} dia(s) ainda incompleto(s) na fonte, fora até completar: {', '.join(sorted(parciais))}")
    return out[~out.data.isin(parciais)]


def atualizar(inicio: str | None = None) -> None:
    """Refaz o mês atual e o anterior (ou desde inicio) em cvm_fluxo_fundos.csv, sem os dias que a CVM ainda não completou."""
    hoje = hoje_brasilia()
    if inicio:
        meses = pd.period_range(inicio, f"{hoje:%Y-%m}", freq="M")
    else:
        meses = pd.period_range(pd.Period(f"{hoje:%Y-%m}", freq="M") - 1, f"{hoje:%Y-%m}", freq="M")
    mapa = grupos()
    partes = []
    for m in meses:
        p = mes(m.strftime("%Y%m"), mapa)
        if len(p):
            partes.append(p)
            print(f"  CVM {m}: {p.data.nunique()} dias")
    if not partes:
        return
    novo = sem_dias_parciais(pd.concat(partes))
    if ARQUIVO.exists():
        antigo = pd.read_csv(ARQUIVO, dtype={"data": str})
        antigo = antigo[~antigo.data.str[:7].isin(novo.data.str[:7].unique())]  # meses baixados de novo são trocados inteiros
        novo = pd.concat([antigo, novo])
    ARQUIVO.parent.mkdir(parents=True, exist_ok=True)
    novo.sort_values(["data", "grupo"]).to_csv(ARQUIVO, index=False)


if __name__ == "__main__":
    atualizar(sys.argv[1] if len(sys.argv) > 1 else None)
