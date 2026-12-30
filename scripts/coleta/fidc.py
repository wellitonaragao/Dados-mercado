"""FIDC: patrimônio, direitos creditórios, atrasados e setor do lastro (CVM, informe mensal de FIDC, dados abertos).

Soma todos os fundos que entregaram o informe de cada mês. Arquivo anual em HIST até 2024 e mensal de 2025 em diante.
Meses recentes são baixados de novo depois de 30 dias, porque há entregas atrasadas e retificações.
Até outubro de 2019 o informe não separava os atrasados dos créditos sem retenção de risco (coluna SO_DESDE_2019).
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

BASE = "https://dados.cvm.gov.br/dados/FIDC/DOC/INF_MENSAL/DADOS"
ARQUIVO = DADOS / "credito" / "fidc_cvm.csv"
# tabela do informe -> {nome no arquivo do site: colunas da CVM somadas}
TABELAS = {
    "IV": {"pl": ["TAB_IV_A_VL_PL"]},
    "I": {"direitos": ["TAB_I2A_VL_DIRCRED_RISCO", "TAB_I2B_VL_DIRCRED_SEM_RISCO"],
          "atrasados": ["TAB_I2A3_VL_CRED_INAD", "TAB_I2B3_VL_CRED_INAD"]},
    "II": {"seg_" + k: [c] for k, c in [
        ("industria", "TAB_II_A_VL_INDUST"), ("imobiliario", "TAB_II_B_VL_IMOBIL"), ("comercio", "TAB_II_C_VL_COMERC"),
        ("servicos", "TAB_II_D_VL_SERV"), ("agronegocio", "TAB_II_E_VL_AGRONEG"), ("financeiro", "TAB_II_F_VL_FINANC"),
        ("cartao", "TAB_II_G_VL_CREDITO"), ("factoring", "TAB_II_H_VL_FACTOR"), ("setor_publico", "TAB_II_I_VL_SETOR_PUBLICO"),
        ("judicial", "TAB_II_J_VL_JUDICIAL"), ("marcas", "TAB_II_K_VL_MARCA")]},
}
VALORES = [n for t in TABELAS.values() for n in t]
COLUNAS = ["mes", "n_fundos"] + VALORES + ["coletado_em"]
SO_DESDE_2019 = {"TAB_I2B3_VL_CRED_INAD"}  # a CVM só criou esta coluna no informe de novembro de 2019
TETO = 5e11  # um fundo acima de R$ 500 bilhões é erro de preenchimento (o maior FIDC é uma fração disso)
# declaração mil vezes maior que a do mês antes e a do mês depois (R$ 101,6 bilhões; o fundo tem R$ 30 milhões)
ERROS = {("19.832.159/0001-09", "2016-05")}
ANO_HIST, ANO_MENSAL = 2013, 2025
POR_RODADA = 8


def ler(z: zipfile.ZipFile) -> pd.DataFrame:
    """Soma por mês os fundos de um zip (mensal ou anual). Falha se faltar uma tabela ou coluna esperada."""
    partes = []
    for tabela, grupos in TABELAS.items():
        nomes = [n for n in z.namelist() if f"_tab_{tabela}_" in n]
        if not nomes:
            raise RuntimeError(f"informe de FIDC sem a tabela {tabela}")
        cols = [c for cs in grupos.values() for c in cs]
        usar = {"DT_COMPTC", *cols}
        fundo = {"CNPJ_FUNDO", "CNPJ_FUNDO_CLASSE"}
        d = pd.concat([pd.read_csv(z.open(n), sep=";", encoding="latin-1", dtype=str, quoting=3, usecols=lambda c: c in usar | fundo)
                       for n in nomes], ignore_index=True)
        faltam = usar - set(d.columns)
        if faltam <= SO_DESDE_2019 and d.DT_COMPTC.max() < "2019-11":
            d = d.reindex(columns=[*d.columns, *faltam])
        elif faltam:
            raise RuntimeError(f"informe de FIDC, tabela {tabela}, sem as colunas {sorted(faltam)}")
        v = d[cols].apply(pd.to_numeric, errors="coerce")
        v = v.where(v.abs() <= TETO)
        for cnpj, mes in ERROS:
            v[d.reindex(columns=[*fundo]).eq(cnpj).any(axis=1) & d.DT_COMPTC.str.startswith(mes)] = float("nan")
        t = pd.DataFrame({n: v[cs].sum(axis=1, min_count=1) for n, cs in grupos.items()})
        t["mes"] = d.DT_COMPTC.str[:7]
        g = t.groupby("mes").sum(min_count=1)
        if tabela == "IV":
            g["n_fundos"] = t.groupby("mes").size()
        partes.append(g)
    return pd.concat(partes, axis=1).dropna(subset=["pl"]).reset_index()


def arquivos(hoje, gravado: pd.DataFrame) -> list[str]:
    """Nomes dos arquivos que faltam (ou venceram), do mais novo ao mais antigo, no máximo POR_RODADA."""
    feito = dict(zip(gravado.mes, gravado.coletado_em)) if len(gravado) else {}
    ultimo = pd.Period(f"{hoje:%Y-%m}", freq="M") - 1
    limite, velho = str(ultimo - 5), str((pd.Timestamp(hoje) - pd.Timedelta(days=30)).date())
    out = []
    for m in pd.period_range(f"{ANO_MENSAL}-01", ultimo, freq="M")[::-1]:
        s = str(m)
        if s not in feito or (s >= limite and feito[s] < velho):
            out.append(f"inf_mensal_fidc_{s.replace('-', '')}.zip")
    out += [f"HIST/inf_mensal_fidc_{a}.zip" for a in range(ANO_MENSAL - 1, ANO_HIST - 1, -1) if f"{a}-12" not in feito]
    return out[:POR_RODADA]


def atualizar() -> int:
    """Baixa os informes mensais de FIDC da CVM que faltam ou podem ter mudado e grava patrimônio, carteira e atraso. Devolve o número de erros."""
    hoje = hoje_brasilia()
    gravado = pd.read_csv(ARQUIVO, dtype={"mes": str, "coletado_em": str}) if ARQUIVO.exists() else pd.DataFrame(columns=COLUNAS)
    erros = 0
    for nome in arquivos(hoje, gravado):
        try:
            conteudo = _baixar(f"{BASE}/{nome}")
            if not conteudo:
                print(f"  FIDC {nome}: sem arquivo na CVM")
                continue
            z = zipfile.ZipFile(io.BytesIO(conteudo))
            if not any("_tab_IV_" in n for n in z.namelist()):  # jan/2026 está assim na CVM; o mês fica ausente até ela republicar
                print(f"  FIDC {nome}: a CVM publicou o arquivo sem a tabela do patrimônio")
                continue
            t = ler(z)
            if t.empty or (t.n_fundos < 50).any() or (t.pl <= 1e9).any():
                raise RuntimeError(f"{nome}: parece incompleto")
        except Exception as e:  # um arquivo com problema não derruba os outros
            erros += 1
            print(f"  ERRO FIDC {nome}: {e}")
            continue
        t = t.assign(coletado_em=str(hoje)).reindex(columns=COLUNAS)
        gravado = t if gravado.empty else pd.concat([gravado[~gravado.mes.isin(t.mes)], t])
        ARQUIVO.parent.mkdir(parents=True, exist_ok=True)
        gravado.sort_values("mes").to_csv(ARQUIVO, index=False)
        print(f"  FIDC {nome}: {len(t)} meses")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
