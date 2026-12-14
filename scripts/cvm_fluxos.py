"""Captação líquida da indústria de fundos por classe (dados abertos da CVM).

Fonte: informe diário (https://dados.cvm.gov.br/dados/FI/DOC/INF_DIARIO/DADOS/inf_diario_fi_AAAAMM.zip) e cadastro de
classes RCVM 175 (registro_fundo_classe.zip). Para não contar o mesmo dinheiro duas vezes, ficam de fora as classes de
cotas (FIC), que só aplicam em outros fundos.

Grava dados/macro/cvm_fluxo_fundos.csv: data, grupo, captacao, resgate, liquida, pl (R$ milhões) e fundos.
Uso: python scripts/cvm_fluxos.py [AAAA-MM inicial]   (sem argumento: mês atual e anterior, para a rotina diária)
"""
from __future__ import annotations

import io
import sys
import time
import zipfile
from datetime import date

import pandas as pd
import requests

from comum import DADOS, hoje_brasilia

BASE = "https://dados.cvm.gov.br/dados/FI"
ARQUIVO = DADOS / "macro" / "cvm_fluxo_fundos.csv"


def _baixar(url: str) -> bytes:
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


def grupos() -> pd.DataFrame:
    """CNPJ da classe (só dígitos) -> grupo. FICs marcadas para sair da soma."""
    z = zipfile.ZipFile(io.BytesIO(_baixar(f"{BASE}/CAD/DADOS/registro_fundo_classe.zip")))
    nome = [n for n in z.namelist() if "classe" in n.lower()][0]
    r = pd.read_csv(z.open(nome), sep=";", encoding="latin1", dtype=str)
    r["cnpj"] = r.CNPJ_Classe.str.replace(r"\D", "", regex=True).str.zfill(14)
    anb = r.Classificacao_Anbima.fillna("")
    cls = r.Classificacao.fillna("")
    g = pd.Series("Outros", index=r.index)
    g[cls == "Renda Fixa"] = "Renda fixa"
    g[cls == "Multimercado"] = "Multimercado"
    g[cls == "Ações"] = "Ações"
    g[cls == "Cambial"] = "Cambial"
    g[anb.str.startswith("Previdência")] = "Previdência"
    g[r.Tipo_Classe.fillna("").str.contains("FIDC")] = "FIDC"
    fic = r.Classe_Cotas.fillna("N").str.upper().str.startswith("S")
    return pd.DataFrame({"cnpj": r.cnpj, "grupo": g, "fic": fic}).drop_duplicates("cnpj")


def mes(aaaamm: str, mapa: pd.DataFrame) -> pd.DataFrame:
    conteudo = _baixar(f"{BASE}/DOC/INF_DIARIO/DADOS/inf_diario_fi_{aaaamm}.zip")
    if not conteudo:
        return pd.DataFrame()
    z = zipfile.ZipFile(io.BytesIO(conteudo))
    df = pd.concat([pd.read_csv(z.open(n), sep=";", encoding="latin1", dtype=str) for n in z.namelist()])
    col = "CNPJ_FUNDO_CLASSE" if "CNPJ_FUNDO_CLASSE" in df else "CNPJ_FUNDO"
    if "ID_SUBCLASSE" in df:  # subclasses repetem a classe
        df = df[df.ID_SUBCLASSE.isna()]
    df["cnpj"] = df[col].str.replace(r"\D", "", regex=True).str.zfill(14)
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
    return sem_dias_parciais(out[["data", "grupo", "captacao", "resgate", "liquida", "pl", "fundos"]])


def sem_dias_parciais(out: pd.DataFrame, fracao: float = 0.5) -> pd.DataFrame:
    """Tira do fim do mês os dias em que poucos fundos já entregaram o informe.

    A CVM publica o dia mais recente aos poucos: no começo só alguns fundos aparecem, e a soma sai perto de zero,
    o que pareceria uma captação nula. Um dia no fim do arquivo com menos da metade dos fundos da mediana do mês
    fica de fora; como o mês é baixado inteiro de novo a cada coleta, o dia volta quando estiver completo.
    """
    if out.empty:
        return out
    por_dia = out.groupby("data").fundos.sum().sort_index()
    corte = por_dia.median() * fracao
    parciais = []
    for dia, n in por_dia[::-1].items():
        if n >= corte:
            break
        parciais.append(dia)
    if parciais:
        print(f"  CVM: {len(parciais)} dia(s) ainda incompleto(s) na fonte, fora até completar: {', '.join(sorted(parciais))}")
    return out[~out.data.isin(parciais)]


def atualizar(inicio: str | None = None) -> None:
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
    novo = pd.concat(partes)
    if ARQUIVO.exists():
        antigo = pd.read_csv(ARQUIVO, dtype={"data": str})
        antigo = antigo[~antigo.data.str[:7].isin(novo.data.str[:7].unique())]  # meses baixados de novo são trocados inteiros
        novo = pd.concat([antigo, novo])
    ARQUIVO.parent.mkdir(parents=True, exist_ok=True)
    novo.sort_values(["data", "grupo"]).to_csv(ARQUIVO, index=False)


if __name__ == "__main__":
    atualizar(sys.argv[1] if len(sys.argv) > 1 else None)
