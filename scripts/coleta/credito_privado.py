"""Coleta da etapa 09: crédito privado (debêntures, CRI, CRA e notas comerciais).

Fontes, todas públicas, gratuitas e sem chave, testadas de fato por sondas no GitHub Actions em 15/12/2026:
- ANBIMA, taxas do mercado secundário de debêntures (arquivo diário db{AAMMDD}.txt): taxa indicativa, intervalo,
  PU, % do PU par, duration e NTN-B de referência de cerca de 1.250 debêntures. O site público só mantém os
  últimos dias, então o histórico se forma a partir da coleta diária (um arquivo por dia em
  dados/credito/debentures_anbima/AAAA/). Uso com citação da fonte, como as demais séries ANBIMA do projeto.
- CVM, dados abertos de ofertas públicas de distribuição (oferta_distribuicao.zip): ofertas das instruções
  400 e 476 (até o início de 2023) e da Resolução 160 (a partir de 2023). Dados abertos do governo federal.
- CVM, cadastro de companhias abertas (cad_cia_aberta.csv): setor de atividade declarado por CNPJ.
- CVM, demonstrações financeiras padronizadas (DFP consolidada do último exercício): caixa, aplicações, empréstimos,
  patrimônio líquido, receita, resultado antes do financeiro (EBIT) e despesas financeiras das companhias abertas
  não financeiras. Dados abertos do governo federal.

As séries do FRED da etapa (Moody's Aaa e Baa, spreads ICE BofA e pesquisa SLOOS do Fed) entram em macro.FRED.

Uma fonte com problema mantém o arquivo anterior e não derruba as outras. Dado ausente fica vazio, nunca zero.
"""
from __future__ import annotations

import io
import re
import sys
import time
import unicodedata
import zipfile
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "credito"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}

URL_DEB = "https://www.anbima.com.br/informacoes/merc-sec-debentures/arqs/db{yymmdd}.txt"
URL_OFERTAS = "https://dados.cvm.gov.br/dados/OFERTA/DISTRIB/DADOS/oferta_distribuicao.zip"
URL_CAD = "https://dados.cvm.gov.br/dados/CIA_ABERTA/CAD/DADOS/cad_cia_aberta.csv"
URL_DFP = "https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/DFP/DADOS/dfp_cia_aberta_{ano}.zip"

# Contas padronizadas da DFP consolidada (plano de contas da CVM para empresas não financeiras)
CONTAS_DFP = {
    ("BPA_con", "1.01.01"): "caixa", ("BPA_con", "1.01.02"): "aplicacoes",
    ("BPP_con", "2.01.04"): "emprestimos_cp", ("BPP_con", "2.02.01"): "emprestimos_lp", ("BPP_con", "2.03"): "patrimonio_liquido",
    ("DRE_con", "3.01"): "receita", ("DRE_con", "3.05"): "ebit", ("DRE_con", "3.06.02"): "despesas_financeiras",
}
SETORES_FINANCEIROS = ("Bancos", "Intermediação Financeira", "Seguradoras e Corretoras", "Arrendamento Mercantil",
                       "Securitização de Recebíveis", "Bolsas de Valores", "Crédito Imobiliário")

COL_DEB = ["codigo", "emissor", "vencimento", "remuneracao", "taxa_compra", "taxa_venda", "taxa_indicativa",
           "desvio_padrao", "intervalo_min", "intervalo_max", "pu", "pct_pu_par", "duration_du", "pct_reune",
           "ref_ntnb"]
NUM_DEB = ["taxa_compra", "taxa_venda", "taxa_indicativa", "desvio_padrao", "intervalo_min", "intervalo_max", "pu",
           "pct_pu_par", "duration_du", "pct_reune"]

# Tipos de título de crédito privado nas duas bases da CVM -> nome padronizado
TIPOS_ANTIGOS = {
    "DEBÊNTURES SIMPLES": "Debêntures", "DEBÊNTURES CONVERSÍVEIS": "Debêntures",
    "DEBÊNTURES CONVERSIVEIS": "Debêntures", "DEBÊNTURES": "Debêntures",
    "CERTIFICADOS DE RECEBÍVEIS IMOBILIÁRIOS - CRI": "CRI", "CERTIFICADO DE RECEBÍVEIS IMOBILIÁRIOS": "CRI",
    "CERTIFICADOS DE RECEBÍVEIS DO AGRONEGÓCIO - CRA": "CRA", "CERTIFICADO DE RECEBÍVEIS DO AGRONEGÓCIO": "CRA",
    "NOTAS PROMISSÓRIAS": "Notas comerciais e promissórias", "NOTAS COMERCIAIS": "Notas comerciais e promissórias",
}
TIPOS_160 = {
    "Debêntures": "Debêntures", "Debêntures Conversíveis": "Debêntures",
    "Certificados de Recebíveis Imobiliários": "CRI", "Certificados de Recebíveis do Agronegócio": "CRA",
    "Notas Comerciais": "Notas comerciais e promissórias", "Notas Promissórias": "Notas comerciais e promissórias",
}
STATUS_160_VALIDOS = {"Oferta Encerrada", "Registro Concedido"}  # caducadas, revogadas, suspensas e expiradas saem


def _get(url: str, tentativas: int = 4, aceita_404: bool = False) -> requests.Response | None:
    """Baixa uma URL com 4 tentativas. Com aceita_404, devolve None quando o arquivo não existe; nos outros casos, erro com o motivo."""
    motivo = "sem resposta"
    for i in range(tentativas):
        try:
            r = requests.get(url, headers=CAB, timeout=(20, 180))
            if r.status_code == 200:
                return r
            if r.status_code == 404 and aceita_404:
                return None
            motivo = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            motivo = type(e).__name__
        time.sleep(5 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url[:120]} ({motivo})")


def _num_br(s: pd.Series) -> pd.Series:
    """'1.041,36' -> 1041.36; '--', 'N/D' e vazio -> NaN (nunca zero)."""
    s = s.astype(str).str.strip().replace({"--": "", "N/D": "", "nan": ""})
    return pd.to_numeric(s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False), errors="coerce")


def indexador(remuneracao: str) -> str:
    """Classifica a remuneração de emissão como aparece no arquivo da ANBIMA."""
    r = (remuneracao or "").upper().strip()
    if r.startswith("IPCA"):
        return "IPCA"
    if r.startswith("DI +") or r.startswith("DI+"):
        return "DI+"
    if r.startswith("PREFIXADO"):
        return "Prefixado"
    if r.startswith("IGP"):
        return "IGP-M"
    if re.match(r"^[\d.,]+\s*%?\s*(DO\s+)?(DI)?$", r) or "% DO DI" in r or r.endswith("% DI"):
        return "% do DI"
    return "Outro"


def ler_debentures(texto: str, d: date) -> pd.DataFrame:
    """Lê o arquivo diário da ANBIMA (campos separados por @)."""
    linhas = texto.splitlines()
    i = next((k for k, x in enumerate(linhas) if x.startswith("Código@")), None)
    if i is None:
        return pd.DataFrame(columns=["data"] + COL_DEB)
    reg = []
    for x in linhas[i + 1:]:
        p = x.split("@")
        if len(p) < 13 or not p[0].strip():
            continue
        p = (p + [""] * len(COL_DEB))[:len(COL_DEB)]
        reg.append([c.strip() for c in p])
    df = pd.DataFrame(reg, columns=COL_DEB)
    df["marcas"] = df.emissor.str.findall(r"\(\*+\)").str.join("")
    df["emissor"] = df.emissor.str.replace(r"\s*\(\*+\)", "", regex=True).str.strip()
    df["vencimento"] = pd.to_datetime(df.vencimento, format="%d/%m/%Y", errors="coerce").dt.date.astype(str)
    df["ref_ntnb"] = pd.to_datetime(df.ref_ntnb, format="%d/%m/%Y", errors="coerce").dt.date.astype(str).replace("NaT", "")
    for c in NUM_DEB:
        df[c] = _num_br(df[c])
    df["indexador"] = df.remuneracao.map(indexador)
    df.insert(0, "data", d.isoformat())
    return df[["data", "codigo", "emissor", "marcas", "vencimento", "remuneracao", "indexador"] + NUM_DEB + ["ref_ntnb"]]


def debentures_anbima(hoje: date | None = None, dias: int = 10) -> int:
    """Baixa os arquivos diários dos últimos dias que ainda não estão gravados."""
    hoje = hoje or date.today()
    novos = 0
    for k in range(dias, -1, -1):
        d = hoje - timedelta(days=k)
        if d.weekday() >= 5:
            continue
        destino = PASTA / "debentures_anbima" / str(d.year) / f"{d.isoformat()}.csv.gz"
        if destino.exists():
            continue
        r = _get(URL_DEB.format(yymmdd=d.strftime("%y%m%d")), tentativas=2, aceita_404=True)
        if r is None:
            continue
        df = ler_debentures(r.content.decode("latin-1"), d)
        if len(df) < 300:  # arquivo truncado ou formato novo: não grava
            raise RuntimeError(f"debêntures ANBIMA {d}: só {len(df)} linhas")
        destino.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(destino, index=False, compression={"method": "gzip", "mtime": 0})
        print(f"  Debêntures ANBIMA {d}: {len(df)} papéis")
        novos += 1
    return novos


def _data(s: pd.Series) -> pd.Series:
    return pd.to_datetime(s, errors="coerce", dayfirst=False)


def ofertas_cvm(conteudo: bytes | None = None) -> pd.DataFrame:
    """Ofertas de debêntures, CRI, CRA e notas comerciais/promissórias nas duas bases da CVM."""
    if conteudo is None:
        conteudo = _get(URL_OFERTAS).content
    z = zipfile.ZipFile(io.BytesIO(conteudo))
    ler = lambda n: pd.read_csv(io.BytesIO(z.read(n)), sep=";", encoding="latin-1", low_memory=False)

    a = ler("oferta_distribuicao.csv")
    a = a[a.Tipo_Ativo.str.strip().str.upper().isin(TIPOS_ANTIGOS)].copy()
    a = a[a.Tipo_Oferta.isin(["Primária", "Mista"])].drop_duplicates()  # linha idêntica no arquivo da CVM conta uma vez
    data = _data(a.Data_Registro_Oferta).fillna(_data(a.Data_Inicio_Oferta)).fillna(_data(a.Data_Encerramento_Oferta))
    a = pd.DataFrame({
        "base": "ICVM 400/476", "id": a.Numero_Processo.fillna(a.Numero_Registro_Oferta).astype(str),
        "data": data, "tipo": a.Tipo_Ativo.str.strip().str.upper().map(TIPOS_ANTIGOS),
        "emissor": a.Nome_Emissor.str.strip(), "cnpj": a.CNPJ_Emissor.astype(str).str.replace(r"\D", "", regex=True),
        "rito": a.Rito_Oferta, "publico": "", "incentivado": "", "sustentavel": "",
        "valor": pd.to_numeric(a.Valor_Total, errors="coerce"), "situacao": a.Modalidade_Registro.astype(object).fillna(""),
        # a base antiga tem uma linha por série; séries do mesmo tamanho repetiriam a linha sem esta coluna
        "serie": a.get("Serie", pd.Series("", index=a.index)).fillna("").astype(str).str.strip().str.replace(r"\.0$", "", regex=True),
        "emissao": a.get("Emissao", pd.Series("", index=a.index)).fillna("").astype(str).str.strip().str.replace(r"\.0$", "", regex=True),
        "vencimento": _data(a.get("Data_Vencimento", pd.Series("", index=a.index))).dt.date.astype(str).replace({"NaT": ""}),
    })

    b = ler("oferta_resolucao_160.csv")
    b = b[b.Valor_Mobiliario.isin(TIPOS_160) & b.Status_Requerimento.isin(STATUS_160_VALIDOS)].copy()
    b = b[b.Tipo_Oferta.isin(["PRIMARIA", "MISTA"])]
    b = pd.DataFrame({
        "base": "RCVM 160", "id": b.Numero_Requerimento.astype(str), "data": _data(b.Data_Registro).fillna(_data(b.Data_requerimento)),
        "tipo": b.Valor_Mobiliario.map(TIPOS_160), "emissor": b.Nome_Emissor.str.strip(),
        "cnpj": b.CNPJ_Emissor.astype(str).str.replace(r"\D", "", regex=True), "rito": b.Tipo_requerimento,
        "publico": b.Publico_alvo.fillna(""), "incentivado": b.Titulo_incentivado.fillna(""),
        "sustentavel": b.Titulo_classificado_como_sustentavel.fillna(""),
        "valor": pd.to_numeric(b.Valor_Total_Registrado, errors="coerce"), "situacao": b.Status_Requerimento,
        "serie": "", "emissao": b.get("Emissao", pd.Series("", index=b.index)).fillna("").astype(str).str.replace(r"\.0$", "", regex=True),
        "vencimento": "",
    })
    # A base antiga repete a mesma série (mesma oferta, emissão, série, vencimento e valor) quando muda outro campo,
    # como o último comunicado; somar as duas contaria a série duas vezes.
    a = a.drop_duplicates()
    df = pd.concat([a, b], ignore_index=True)
    df = df[df.data.notna() & (df.data >= "1995-01-01") & (df.data <= pd.Timestamp.today() + pd.Timedelta(days=1))]
    df["data"] = df.data.dt.date.astype(str)
    df["cnpj"] = df.cnpj.replace({"nan": ""})
    return df.sort_values(["data", "base", "id", "emissao", "serie"]).reset_index(drop=True)


def _norm(nome: str) -> str:
    s = unicodedata.normalize("NFKD", str(nome)).encode("ascii", "ignore").decode().upper()
    s = re.sub(r"[^A-Z0-9 ]", " ", s)
    s = re.sub(r"\b(S A|SA|S/A|LTDA|CIA|COMPANHIA|EM RECUPERACAO JUDICIAL)\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def setores_cvm() -> pd.DataFrame:
    r = _get(URL_CAD)
    df = pd.read_csv(io.BytesIO(r.content), sep=";", encoding="latin-1", low_memory=False)
    df = df[["CNPJ_CIA", "DENOM_SOCIAL", "SETOR_ATIV", "SIT"]].dropna(subset=["SETOR_ATIV"])
    df = df.rename(columns={"CNPJ_CIA": "cnpj", "DENOM_SOCIAL": "denominacao", "SETOR_ATIV": "setor", "SIT": "situacao"})
    df["cnpj"] = df.cnpj.astype(str).str.replace(r"\D", "", regex=True)
    df["nome_normalizado"] = df.denominacao.map(_norm)
    # companhias ativas primeiro, para que o casamento por nome prefira o registro vigente
    df = df.sort_values(["situacao", "cnpj"], key=lambda s: s.ne("ATIVO") if s.name == "situacao" else s)
    return df.drop_duplicates("cnpj").reset_index(drop=True)


def emissores_cvm(hoje: date | None = None) -> None:
    """Indicadores financeiros do último exercício completo (DFP consolidada) das companhias abertas não financeiras.
    Só baixa de novo quando há exercício mais recente que o gravado (a DFP é anual). O exercício novo entra quando quase todas as
    empresas já entregaram (em geral, no fim de março) e é somado aos anteriores, que continuam no arquivo."""
    hoje = hoje or date.today()
    destino = PASTA / "emissores_cvm.csv"
    antes = pd.read_csv(destino, dtype=str) if destino.exists() else pd.DataFrame({"ano": []}, dtype=str)
    gravado = int(antes.ano.astype(int).max()) if len(antes) else 0
    minimo = max(200, int(0.9 * (antes.ano == str(gravado)).sum()))
    for ano in (hoje.year - 1, hoje.year - 2):
        if ano <= gravado:
            return
        r = _get(URL_DFP.format(ano=ano), tentativas=2, aceita_404=True)
        if r is None:
            continue
        z = zipfile.ZipFile(io.BytesIO(r.content))
        partes = []
        for parte in ("BPA_con", "BPP_con", "DRE_con"):
            nome = f"dfp_cia_aberta_{parte}_{ano}.csv"
            if nome not in z.namelist():
                raise RuntimeError(f"DFP {ano}: {nome} ausente")
            d = pd.read_csv(z.open(nome), sep=";", encoding="latin1", dtype=str)
            d = d[d.ORDEM_EXERC.str.upper().str.startswith("\u00daLTIMO") | d.ORDEM_EXERC.str.upper().str.startswith("ULTIMO")]
            d["VERSAO"] = d.VERSAO.astype(int)
            d = d[d.VERSAO == d.groupby("CD_CVM").VERSAO.transform("max")]
            d["chave"] = [CONTAS_DFP.get((parte, c)) for c in d.CD_CONTA]
            d = d.dropna(subset=["chave"])
            d["VL"] = pd.to_numeric(d.VL_CONTA, errors="coerce") * np.where(d.ESCALA_MOEDA.str.upper() == "MIL", 1000, 1)
            partes.append(d[["CNPJ_CIA", "DENOM_CIA", "DT_REFER", "chave", "VL"]])
        x = pd.concat(partes).pivot_table(index=["CNPJ_CIA", "DENOM_CIA", "DT_REFER"], columns="chave", values="VL", aggfunc="first").reset_index()
        x = x.rename(columns={"CNPJ_CIA": "cnpj", "DENOM_CIA": "denominacao", "DT_REFER": "data_ref"})
        x["cnpj"] = x.cnpj.astype(str).str.replace(r"\D", "", regex=True)
        x.insert(0, "ano", ano)
        set_ = pd.read_csv(PASTA / "setores_cvm.csv", dtype=str)[["cnpj", "setor"]] if (PASTA / "setores_cvm.csv").exists() else None
        if set_ is not None:
            x = x.merge(set_, on="cnpj", how="left")
            x = x[~x.setor.fillna("").str.startswith(SETORES_FINANCEIROS)]
        if len(x) < minimo:
            print(f"  DFP {ano}: só {len(x)} empresas entregaram (mínimo {minimo}); segue o exercício anterior")
            continue
        _grava(pd.concat([antes, x]), "emissores_cvm.csv", 200)
        return
    if not gravado:
        raise RuntimeError("nenhum exercício com empresas suficientes")


def _grava(df: pd.DataFrame, nome: str, minimo: int) -> None:
    """Grava só se o resultado parecer completo; senão mantém o arquivo anterior."""
    caminho = PASTA / nome
    if len(df) < minimo:
        raise RuntimeError(f"{nome}: só {len(df)} linhas (mínimo {minimo}); arquivo anterior mantido")
    if caminho.exists():
        antes = sum(1 for _ in open(caminho, encoding="utf-8")) - 1
        if len(df) < 0.9 * antes:
            raise RuntimeError(f"{nome}: {len(df)} linhas contra {antes} no arquivo atual; arquivo anterior mantido")
    PASTA.mkdir(parents=True, exist_ok=True)
    df.to_csv(caminho, index=False)
    print(f"  {nome}: {len(df)} linhas")


def atualizar() -> int:
    """Coleta debêntures da ANBIMA, ofertas, setores e balanços da CVM. Uma fonte com erro não derruba as outras; devolve o número de erros."""
    erros = 0
    for nome, f in [("ANBIMA – debêntures no mercado secundário", debentures_anbima),
                    ("CVM – ofertas de crédito privado", lambda: _grava(ofertas_cvm(), "ofertas_cvm.csv", 5000)),
                    ("CVM – setores das companhias", lambda: _grava(setores_cvm(), "setores_cvm.csv", 1000)),
                    ("CVM – demonstrações financeiras (DFP)", emissores_cvm)]:
        try:
            f()
        except Exception as e:  # uma fonte com problema não derruba as outras
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
