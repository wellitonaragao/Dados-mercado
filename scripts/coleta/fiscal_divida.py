"""Coleta da etapa 05 (política fiscal): gestão da dívida, expectativas fiscais e renúncias.

Fontes, todas públicas e gratuitas, testadas em 14/12/2026:
- Tesouro Nacional, Relatório Mensal da Dívida (RMD), anexo em planilha: composição da DPF por indexador (2.4),
  detentores da DPMFi (2.7), títulos a vencer em 12 meses (3.3), cronograma de vencimentos (3.4), prazo médio (3.7),
  custo médio do estoque em 12 meses (4.2), custo médio das emissões em oferta pública em 12 meses (4.3) e reserva
  de liquidez (6.1). O endereço do anexo muda todo mês; é lido da página do RMD no Tesouro Transparente.
- Tesouro Transparente (CKAN): emissões e resgates da DPF (anexo 1.1) e fatores de variação da DPF (anexo 2.9).
- IFI (Senado): projeções do cenário base (planilha "projecoes-ifi"), guardadas por data de atualização.
- Ministério da Fazenda, Prisma Fiscal: estatísticas das previsões anuais (mediana, média, desvio, mínimo e máximo)
  de cada mês de envio desde o início da pesquisa.
- Receita Federal, Demonstrativo dos Gastos Tributários: total das renúncias em R$, % do PIB e % da arrecadação,
  das bases efetivas (série) e da previsão do PLOA.

Cada fonte grava seu CSV em dados/fiscal/. Uma fonte com problema não apaga o arquivo antigo nem derruba as outras.
Revisões ficam no histórico do git (scripts/contas/vintage.py); IFI e Prisma guardam também a data de cada versão no CSV.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import re
import time
import zipfile
from datetime import date, datetime

import pandas as pd
import requests

from comum import gravar_csv, hoje_brasilia  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "fiscal"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
CKAN = "https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id="
RMD_PAGINA = "https://www.tesourotransparente.gov.br/publicacoes/relatorio-mensal-da-divida-rmd/{ano}/{mes}"
IFI_URL = "https://www12.senado.leg.br/ifi/dados/arquivos/projecoes-ifi"
PRISMA_URL = ("https://www.gov.br/fazenda/pt-br/central-de-conteudo/publicacoes/relatorios-do-prisma-fiscal/"
              "estatisticas-das-previsoes-consolidadas-e-serie-historica/Estatisticas-das-previsoes-consolidadas.xlsx/@@download/file")
DGT_BASE = "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/relatorios/renuncia/"

MESES = {"jan": 1, "fev": 2, "mar": 3, "abr": 4, "mai": 5, "jun": 6, "jul": 7, "ago": 8, "set": 9, "out": 10, "nov": 11, "dez": 12}


# ---------------------------------------------------------------- utilidades
def _get(url: str, tentativas: int = 4, leitura: int = 180) -> requests.Response:
    """Baixa uma URL com 4 tentativas (o Tesouro é lento: leitura de até 3 minutos). Erro se não vier."""
    for i in range(tentativas):
        try:
            r = requests.get(url, headers=CAB, timeout=(20, leitura))
            if r.status_code == 200:
                return r
            if r.status_code == 404:
                break
        except requests.RequestException:
            pass
        time.sleep(8 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url}")


def _rotulo(v) -> str:
    """Texto da célula sem espaços extras e sem a chamada de nota de rodapé no fim (ex.: 'Previdência 3')."""
    if not isinstance(v, str):
        return ""
    return re.sub(r"\s*\d+\s*$", "", re.sub(r"\s+", " ", v).strip())


def mes_rotulo(v) -> str | None:
    """'Out/26' ou 'Out/2026' -> '2026-10-01'. Datas viram o primeiro dia do mês. Outros valores -> None."""
    if isinstance(v, (datetime, pd.Timestamp, date)):
        return f"{v.year:04d}-{v.month:02d}-01"
    if not isinstance(v, str):
        return None
    m = re.fullmatch(r"\s*([A-Za-zÇç]{3})[a-zç]*\s*/\s*(\d{2}|\d{4})\s*", v)
    if not m or m.group(1).lower() not in MESES:
        return None
    a = int(m.group(2))
    a = a + 2000 if a < 100 else a
    return f"{a:04d}-{MESES[m.group(1).lower()]:02d}-01"


def _num(v) -> float | None:
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)) and pd.notna(v):
        return float(v)
    return None


# ---------------------------------------------------------------- RMD: parsers (testados em testes/test_fiscal_divida.py)
def tabela_pares(df: pd.DataFrame, tabela: str, unidade: str) -> pd.DataFrame:
    """Anexos em pares valor/participação por coluna (2.4, 2.7, 3.3): 'Mês' na primeira coluna do cabeçalho."""
    h = next(i for i in range(min(15, len(df))) if _rotulo(df.iat[i, 0]) == "Mês")
    nomes = {c: _rotulo(df.iat[h, c]) for c in range(1, df.shape[1]) if _rotulo(df.iat[h, c])}
    linhas = []
    for i in range(h + 1, len(df)):
        d = mes_rotulo(df.iat[i, 0])
        if not d:
            continue
        for c, nome in nomes.items():
            if nome.lower().startswith("total"):
                continue
            v, p = _num(df.iat[i, c]), _num(df.iat[i, c + 1]) if c + 1 < df.shape[1] else None
            if v is not None:
                linhas.append((tabela, d, nome, v, unidade))
            if p is not None:
                linhas.append((tabela, d, f"{nome} (%)", p * 100, "%"))
    return pd.DataFrame(linhas, columns=["tabela", "data", "serie", "valor", "unidade"])


def tabela_linhas(df: pd.DataFrame, tabela: str, series: list[str], unidade: str) -> pd.DataFrame:
    """Anexos com um mês por coluna e uma série por linha (3.7, 4.2, 4.3).

    No 4.3, a partir de jan/2021 cada mês ocupa três colunas (taxa média, variação do indexador e CME);
    usa o CME, que é o custo médio comparável ao da série anterior.
    """
    colunas = {}
    for c in range(1, df.shape[1]):
        for r in range(2, min(9, len(df))):
            d = mes_rotulo(df.iat[r, c])
            if d:
                sub = _rotulo(df.iat[r + 1, c]).lower() if r + 1 < len(df) else ""
                colunas[d] = c + 2 if sub.startswith("taxa m") else c
                break
    linhas, vistos = [], set()
    for i in range(len(df)):
        nome = _rotulo(df.iat[i, 0])
        if nome not in series or nome in vistos:
            continue
        vistos.add(nome)
        for d, c in colunas.items():
            v = _num(df.iat[i, c]) if c < df.shape[1] else None
            if v is not None:
                linhas.append((tabela, d, nome, v, unidade))
    return pd.DataFrame(linhas, columns=["tabela", "data", "serie", "valor", "unidade"])


def tabela_reserva(df: pd.DataFrame) -> pd.DataFrame:
    """Anexo 6.1: reserva de liquidez (R$ bi), valor prudencial de 3 meses de vencimentos (R$ bi) e índice (meses)."""
    nomes = [("Reserva de liquidez", "R$ bilhões"), ("Valor prudencial (3 meses de vencimentos)", "R$ bilhões"),
             ("Índice de liquidez", "meses")]
    linhas = []
    for i in range(len(df)):
        d = mes_rotulo(df.iat[i, 0])
        if not d:
            continue
        for k, (nome, u) in enumerate(nomes, start=1):
            v = _num(df.iat[i, k])
            if v is not None:
                linhas.append(("6.1", d, nome, v, u))
    return pd.DataFrame(linhas, columns=["tabela", "data", "serie", "valor", "unidade"])


def cronograma(df: pd.DataFrame) -> pd.DataFrame:
    """Anexo 3.4: vencimentos da DPMFi por mês e título (R$ milhões), na data-base do relatório."""
    base = None
    for i in range(min(8, len(df))):
        for c in range(df.shape[1]):
            m = re.search(r"(\d{2})/(\d{2})/(\d{4})", str(df.iat[i, c]))
            if m and "fechamento" in str(df.iat[i, c]).lower():
                base = f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    # a linha de cabeçalho é a que traz as colunas por título (o título do anexo também tem a palavra "vencimentos")
    h = next(i for i in range(min(15, len(df))) if "TOTAL" in [_rotulo(df.iat[i, c]).upper() for c in range(df.shape[1])])
    mapa = {"LTN / NTN-F": "ltn_ntnf", "LFT": "lft", "NTN-B": "ntnb", "NTN-C": "ntnc", "Demais": "demais", "TOTAL": "total"}
    cols = {mapa[_rotulo(df.iat[h, c])]: c for c in range(1, df.shape[1]) if _rotulo(df.iat[h, c]) in mapa}
    linhas = []
    for i in range(h + 1, len(df)):
        d = mes_rotulo(df.iat[i, 0])
        if d:
            linhas.append({"data_base": base, "vencimento": d, **{k: _num(df.iat[i, c]) or 0.0 for k, c in cols.items()}})
    if not base:
        raise ValueError("data-base do cronograma não encontrada no anexo 3.4")
    if len(cols) < 6:
        raise ValueError(f"colunas do cronograma não reconhecidas no anexo 3.4: {sorted(cols)}")
    return pd.DataFrame(linhas)


SERIES_PRAZO = ["DPF", "DPMFi", "LFT", "LTN", "NTN-B", "NTN-F", "DPFe"]
SERIES_CUSTO_EMISSAO = ["DPMFi", "LTN", "NTN-F", "NTN-B", "LFT"]


def ler_anexo_rmd(conteudo: bytes) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Recebe o zip (ou o xlsx) do anexo do RMD e devolve (séries mensais em formato longo, cronograma)."""
    if conteudo[:2] == b"PK" and not _e_xlsx(conteudo):
        with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
            nome = next(n for n in z.namelist() if n.lower().endswith(".xlsx") and "anexo" in n.lower())
            conteudo = z.read(nome)
    x = pd.ExcelFile(io.BytesIO(conteudo))
    ler = lambda s: pd.read_excel(x, sheet_name=s, header=None)  # noqa: E731
    partes = [
        tabela_pares(ler("2.4"), "2.4", "R$ bilhões"),
        tabela_pares(ler("2.7"), "2.7", "R$ bilhões"),
        tabela_pares(ler("3.3"), "3.3", "R$ bilhões"),
        tabela_linhas(ler("3.7"), "3.7", SERIES_PRAZO, "anos"),
        tabela_linhas(ler("4.2"), "4.2", SERIES_PRAZO, "% a.a."),
        tabela_linhas(ler("4.3"), "4.3", SERIES_CUSTO_EMISSAO, "% a.a."),
        tabela_reserva(ler("6.1")),
    ]
    return pd.concat(partes, ignore_index=True), cronograma(ler("3.4"))


def _e_xlsx(b: bytes) -> bool:
    try:
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            return "[Content_Types].xml" in z.namelist()
    except zipfile.BadZipFile:
        return False


class AnexoIndisponivel(RuntimeError):
    """O Tesouro não entregou um anexo novo (página com erro, sem o link ou fora do ar); não é erro de leitura da planilha."""


def rmd_atrasado(ultimo_mes: str, hoje: date) -> bool:
    """O RMD de um mês sai no fim do mês seguinte: o próximo só conta como atraso 7 dias depois desse prazo."""
    return hoje >= (pd.Timestamp(ultimo_mes) + pd.DateOffset(months=3, days=7)).date()


def _anexo_rmd_url() -> tuple[str, bytes]:
    """Procura o anexo do RMD mais recente nas páginas dos últimos meses."""
    hoje, erro_do_tesouro = hoje_brasilia(), False
    for k in range(0, 5):
        a, m = hoje.year, hoje.month - k
        while m <= 0:
            a, m = a - 1, m + 12
        try:
            pag = _get(RMD_PAGINA.format(ano=a, mes=m), tentativas=2, leitura=60).text
        except RuntimeError:
            continue
        erro_do_tesouro = erro_do_tesouro or "Falha na integração" in pag
        for link in dict.fromkeys(re.findall(r"https://thot-arquivos\.tesouro\.gov\.br/publicacao-anexo/\d+", pag)):
            try:
                b = _get(link, tentativas=2).content
            except RuntimeError:
                continue
            if b[:2] != b"PK":
                continue
            if _e_xlsx(b):
                return link, b
            with zipfile.ZipFile(io.BytesIO(b)) as z:
                if any(n.lower().endswith(".xlsx") and "anexo" in n.lower() for n in z.namelist()):
                    return link, b
    motivo = " (a página do Tesouro mostra 'Falha na integração THOT/3PRO')" if erro_do_tesouro else ""
    raise AnexoIndisponivel("anexo do RMD não encontrado nas páginas dos últimos 5 meses" + motivo)


def rmd() -> None:
    """Séries do anexo do Relatório Mensal da Dívida e cronograma de vencimentos. Nunca troca o que está guardado por um relatório mais antigo."""
    arq = PASTA / "rmd_divida.csv"
    guardado = pd.read_csv(arq).data.max() if arq.exists() else None
    try:
        url, b = _anexo_rmd_url()
        series, crono = ler_anexo_rmd(b)
        if series.empty or crono.empty:
            raise RuntimeError("anexo do RMD sem dados reconhecíveis")
        if guardado and series.data.max() < guardado:  # não trocar o que já temos por um relatório anterior
            raise AnexoIndisponivel(f"só há anexo até {series.data.max()[:7]}, e já temos {guardado[:7]}")
    except AnexoIndisponivel as e:
        if not guardado or rmd_atrasado(guardado, hoje_brasilia()):
            raise
        print(f"::warning title=RMD do Tesouro indisponível::{e}. Os dados até {guardado[:7]} continuam valendo; "
              "o próximo relatório ainda está dentro do prazo.")
        return
    crono["anexo"] = url.rsplit("/", 1)[-1]
    # séries: o anexo traz o histórico inteiro, já com eventuais revisões; o git guarda a versão anterior
    series.sort_values(["tabela", "serie", "data"]).to_csv(arq, index=False)
    gravar_csv(PASTA / "rmd_cronograma.csv", crono, ["data_base", "vencimento"], ["data_base", "vencimento"])
    print(f"  RMD: {series.tabela.nunique()} anexos, {len(series)} pontos, até {series.data.max()}; "
          f"cronograma de {crono.data_base.iat[0]} (anexo {crono.anexo.iat[0]})")


# ---------------------------------------------------------------- Emissões e resgates; fatores de variação
EMISSOES = [  # (seção, rótulo, coluna) na ordem do anexo 1.1
    ("", "EMISSÕES", "emissoes"), ("EMISSÕES", "I - DPMFi", "emissoes_dpmfi"), ("EMISSÕES", "Oferta Pública", "oferta_publica"),
    ("EMISSÕES", "Tesouro Direto", "tesouro_direto_emissoes"), ("EMISSÕES", "II - DPFe", "emissoes_dpfe"),
    ("", "RESGATES", "resgates"), ("RESGATES", "III - DPMFi", "resgates_dpmfi"), ("RESGATES", "Vencimentos", "vencimentos"),
    ("RESGATES", "Compras", "compras"), ("RESGATES", "Tesouro Direto", "tesouro_direto_resgates"), ("RESGATES", "IV - DPFe", "resgates_dpfe"),
    ("", "EMISSÃO LÍQUIDA", "emissao_liquida"), ("EMISSÃO LÍQUIDA", "DPMFi (I - III)", "emissao_liquida_dpmfi"),
]
FATORES = [("Estoque anterior", "estoque_anterior"), ("Estoque mês em análise", "estoque"), ("Variação Nominal", "variacao"),
           ("I.1 - Emissão/Resgate Líquido", "emissao_resgate_liquido"), ("I.2 - Juros Apropriados", "juros_apropriados"),
           ("II - Operações do mercado com o Banco Central", "operacoes_bc")]


def _colunas_mes(df: pd.DataFrame) -> dict[str, int]:
    for r in range(min(12, len(df))):
        cols = {mes_rotulo(df.iat[r, c]): c for c in range(1, df.shape[1]) if mes_rotulo(df.iat[r, c])}
        if len(cols) > 3:
            return cols
    raise ValueError("linha de meses não encontrada")


def ler_emissoes(df: pd.DataFrame) -> pd.DataFrame:
    """Anexo 1.1 (R$ milhões). Colunas anuais são ignoradas; só os meses entram."""
    cols, linhas, secao, achadas = _colunas_mes(df), {}, "", set()
    for i in range(len(df)):
        nome = _rotulo(df.iat[i, 0])
        if nome in ("EMISSÕES", "RESGATES", "EMISSÃO LÍQUIDA"):
            secao = nome
        for sec, rot, chave in EMISSOES:
            if chave in achadas:
                continue
            if nome == rot and (sec == "" and nome == secao or sec == secao):
                linhas[chave] = i
                achadas.add(chave)
                break
    out = pd.DataFrame({"data": list(cols)})
    for chave, i in linhas.items():
        out[chave] = [_num(df.iat[i, c]) for c in cols.values()]
    return out


def ler_fatores(df: pd.DataFrame) -> pd.DataFrame:
    """Anexo 2.9 (R$ milhões)."""
    cols, linhas = _colunas_mes(df), {}
    for i in range(len(df)):
        nome = _rotulo(df.iat[i, 0])
        for rot, chave in FATORES:
            if chave not in linhas and nome.startswith(rot):
                linhas[chave] = i
    out = pd.DataFrame({"data": list(cols)})
    for chave, i in linhas.items():
        out[chave] = [_num(df.iat[i, c]) for c in cols.values()]
    return out


def _xlsx_ckan(pacote: str) -> bytes:
    rs = _get(CKAN + pacote).json()["result"]["resources"]
    url = next(r["url"] for r in rs if str(r.get("format", "")).upper() in ("XLSX", "XLS"))
    return _get(url).content


def emissoes_fatores() -> None:
    e = ler_emissoes(pd.read_excel(io.BytesIO(_xlsx_ckan("emissoes-e-resgates-divida-publica-federal")), sheet_name=0, header=None))
    f = ler_fatores(pd.read_excel(io.BytesIO(_xlsx_ckan("fatores-de-variacao-da-divida-publica-federal")), sheet_name=0, header=None))
    for nome, df, min_cols in (("emissoes_resgates.csv", e, 10), ("fatores_variacao.csv", f, 5)):
        if df.shape[1] < min_cols or len(df) < 24:
            raise RuntimeError(f"{nome}: planilha com formato inesperado ({df.shape})")
        df.sort_values("data").to_csv(PASTA / nome, index=False)
    print(f"  Emissões e resgates: {e.data.min()} a {e.data.max()}; fatores de variação até {f.data.max()}")


# ---------------------------------------------------------------- IFI
def ler_ifi(df: pd.DataFrame) -> pd.DataFrame:
    """Aba 'Projeções' da planilha da IFI: cenário base por ano, com a data da última atualização."""
    vint = None
    for i in range(min(5, len(df))):
        for c in range(min(4, df.shape[1])):
            m = re.search(r"atualiza[çc][ãa]o:\s*([A-Za-zç]{3})[a-zç]*/(\d{4})", str(df.iat[i, c]))
            if m:
                vint = mes_rotulo(f"{m.group(1)}/{m.group(2)}")
    if not vint:
        raise ValueError("data de atualização da IFI não encontrada")
    h = next(i for i in range(len(df)) if sum(isinstance(_num(v), float) and 2000 < _num(v) < 2100 for v in df.iloc[i]) >= 5)
    anos = {int(_num(df.iat[h, c])): c for c in range(df.shape[1]) if _num(df.iat[h, c]) and 2000 < _num(df.iat[h, c]) < 2100}
    linhas = []
    for i in range(h + 1, len(df)):
        nome = next((re.sub(r"\s+", " ", str(v)).strip() for v in df.iloc[i, :3] if isinstance(v, str) and v.strip()), "")
        if not nome:
            continue
        for a, c in anos.items():
            v = _num(df.iat[i, c])
            if v is not None:
                linhas.append((vint, nome, a, v))
    return pd.DataFrame(linhas, columns=["atualizacao", "variavel", "ano", "valor"])


# início do rótulo na tabela "Médio prazo" do RAF: nome da mesma variável na planilha da IFI
RAF_NOMES = {
    "PIB – crescimento real": "PIB – crescimento real (% a.a.)", "PIB – nominal": "PIB – nominal (R$ bilhões)", "IPCA – acum": "IPCA – acum. (% no ano)",
    "Taxa de câmbio": "Taxa de câmbio - fim de período (R$/US$)", "Ocupação": "Ocupação - crescimento (%)", "Massa salarial": "Massa salarial - crescimento (%)",
    "Selic": "Selic – fim de período (% a.a.)", "Juros reais": "Juros reais ex-ante (% a.a.)",
    "Resultado Primário do Setor Público": "Resultado Primário do Setor Público Consolidado (% do PIB)", "dos quais Governo Central": "dos quais Governo Central",
    "Juros Nominais Líquidos": "Juros Nominais Líquidos (% do PIB)", "Resultado Nominal": "Resultado Nominal (% do PIB)",
    "Dívida Bruta do Governo Geral": "Dívida Bruta do Governo Geral (% do PIB)"}


def ler_raf(texto: str, mes: str) -> pd.DataFrame:
    """Tabela "Médio prazo" do fim do RAF (cenário base por ano). Ela sai nas revisões de junho e dezembro; nos outros meses, vazio."""
    t = re.sub(r"\s+", " ", texto)
    m = re.search(r"MÉDIO PRAZO Projeções((?: 20\d\d){5,})", t)
    if not m:
        return pd.DataFrame(columns=["atualizacao", "variavel", "ano", "valor"])
    anos, corpo, linhas = [int(a) for a in m.group(1).split()], t[m.end():], []
    for rotulo, nome in RAF_NOMES.items():
        v = re.search(re.escape(rotulo) + r"[^0-9]*?((?:[−-]?\d[\d.]*(?:,\d+)?(?: |$)){%d})" % len(anos), corpo)
        if not v:
            raise RuntimeError(f"RAF de {mes[:7]}: linha '{rotulo}' não encontrada na tabela de médio prazo")
        linhas += [(mes, nome, a, float(x.replace(".", "").replace(",", ".").replace("−", "-"))) for a, x in zip(anos, v.group(1).split())]
    return pd.DataFrame(linhas, columns=["atualizacao", "variavel", "ano", "valor"])


def _ifi_raf(url: str, mes: str) -> pd.DataFrame:
    import pypdf
    return ler_raf(" ".join(p.extract_text() or "" for p in pypdf.PdfReader(io.BytesIO(_get(url).content)).pages[-10:]), mes)


def ifi() -> None:
    """A planilha da IFI pode ficar meses sem atualização (a de 12/2025 ainda era a última em 12/2026); o RAF mais novo completa."""
    df = ler_ifi(pd.read_excel(io.BytesIO(_get(IFI_URL).content), sheet_name="Projeções", header=None))
    if df.empty:
        raise RuntimeError("planilha da IFI sem projeções")
    c = PASTA / "ifi_projecoes.csv"
    gravar_csv(c, df, ["atualizacao", "variavel", "ano"], ["atualizacao", "variavel", "ano"])
    raf = pd.read_csv(PASTA / "ifi.csv").iloc[-1]  # lista dos relatórios, mantida por fiscal.ifi
    if raf.mes > pd.read_csv(c).atualizacao.max():
        novo = _ifi_raf(raf.url, raf.mes)
        if len(novo):
            gravar_csv(c, novo, ["atualizacao", "variavel", "ano"], ["atualizacao", "variavel", "ano"])
    df = pd.read_csv(c)
    df = df[df.atualizacao == df.atualizacao.max()]
    print(f"  IFI: projeções atualizadas em {df.atualizacao.iat[0]}, {df.variavel.nunique()} variáveis, {df.ano.min()}–{df.ano.max()}")


# ---------------------------------------------------------------- Prisma Fiscal
def ler_prisma_aba(df: pd.DataFrame, aba: str | None = None) -> pd.DataFrame:
    """Uma aba mensal do Prisma Fiscal: só o bloco 'Previsões Anuais'.

    O mês de envio vem do nome da aba (Jul2024). A célula "Mês de envio" da planilha oficial repete o mês anterior em
    algumas abas (Ago2024 diz julho; Out2024 e Nov2024 dizem setembro), o que misturaria dois envios na mesma data.
    """
    envio = mes_rotulo(f"{aba[:3]}/{aba[3:]}") if aba else None
    if envio is None:
        envio = next((mes_rotulo(df.iat[i, 1]) for i in range(min(20, len(df))) if _rotulo(df.iat[i, 0]).startswith("Mês de envio")), None)
    ini = next((i for i in range(len(df)) if _rotulo(df.iat[i, 0]) == "Previsões Anuais"), None)
    if envio is None or ini is None:
        return pd.DataFrame(columns=["envio", "variavel", "estatistica", "ano", "valor"])
    h = next(i for i in range(ini, ini + 4) if _rotulo(df.iat[i, 0]) == "Variável")
    anos = {int(_num(df.iat[h, c])): c for c in range(2, df.shape[1]) if _num(df.iat[h, c])}
    linhas, var = [], None
    for i in range(h + 1, len(df)):
        rot = df.iat[i, 0]
        if isinstance(rot, str) and rot.strip():
            if rot.strip().startswith("Previsões"):
                break
            var = re.sub(r"\s+", " ", rot).strip()
        est = _rotulo(df.iat[i, 1])
        if not var or not est:
            continue
        for a, c in anos.items():
            v = _num(df.iat[i, c])
            if v is not None:
                linhas.append((envio, var, est, a, v))
    return pd.DataFrame(linhas, columns=["envio", "variavel", "estatistica", "ano", "valor"])


def ler_prisma(conteudo: bytes) -> pd.DataFrame:
    x = pd.ExcelFile(io.BytesIO(conteudo))
    abas = [s for s in x.sheet_names if re.fullmatch(r"[A-Za-z][a-z]{2}\d{4}", s)]
    partes = [ler_prisma_aba(pd.read_excel(x, sheet_name=s, header=None), s) for s in abas]
    df = pd.concat([p for p in partes if not p.empty], ignore_index=True)
    chave = ["envio", "variavel", "estatistica", "ano"]
    if df.duplicated(chave).any():  # duas abas para o mesmo mês: não escolher uma em silêncio
        raise RuntimeError(f"Prisma Fiscal com envios repetidos: {sorted(df[df.duplicated(chave)].envio.unique())[:5]}")
    return df


def prisma() -> None:
    df = ler_prisma(_get(PRISMA_URL).content)
    if df.empty or df.envio.nunique() < 12:
        raise RuntimeError("planilha do Prisma Fiscal com formato inesperado")
    gravar_csv(PASTA / "prisma_fiscal.csv", df, ["envio", "variavel", "estatistica", "ano"], ["envio", "variavel", "estatistica", "ano"])
    print(f"  Prisma Fiscal: {df.envio.nunique()} meses de envio, de {df.envio.min()} a {df.envio.max()}")


# ---------------------------------------------------------------- Gastos tributários (Receita Federal)
def ler_dgt_serie(conteudo: bytes, relatorio: str) -> pd.DataFrame:
    """Quadro com a série das bases efetivas (linhas TOTAL, Receita Administrada, PIB, GT / PIB e GT / Arrecadação)."""
    x = pd.ExcelFile(io.BytesIO(conteudo))
    for s in x.sheet_names:
        df = pd.read_excel(x, sheet_name=s, header=None)
        rot = [_rotulo(v) for v in df.iloc[:, 0]]
        if "GT / PIB" not in rot:
            continue
        h = next(i for i in range(len(df)) if sum(bool(_num(v)) and 2000 < _num(v) < 2100 for v in df.iloc[i]) >= 3)
        anos = {int(_num(df.iat[h, c])): c for c in range(1, df.shape[1]) if _num(df.iat[h, c]) and 2000 < _num(df.iat[h, c]) < 2100}
        proj = next((c for c in range(df.shape[1]) if "PROJE" in str(df.iat[h - 1, c]).upper()), 10 ** 6)
        linha = lambda nome: rot.index(nome)  # noqa: E731
        i_tot = max(i for i, r in enumerate(rot) if r == "TOTAL")
        i_rec = next(i for i, r in enumerate(rot) if r.startswith("Receita Administrada"))
        out = []
        for a, c in anos.items():
            out.append({"relatorio": relatorio, "ano": a, "tipo": "projeção" if c >= proj else "efetivo",
                        "gasto_rs_bi": _num(df.iat[i_tot, c]) / 1e9, "arrecadacao_rs_bi": _num(df.iat[i_rec, c]) / 1e9,
                        "pib_rs_bi": _num(df.iat[linha("PIB"), c]) / 1e9, "gt_pib_pct": _num(df.iat[linha("GT / PIB"), c]) * 100,
                        "gt_arrecadacao_pct": _num(df.iat[linha("GT / Arrecadação"), c]) * 100})
        return pd.DataFrame(out)
    raise ValueError("quadro com GT / PIB não encontrado")


def ler_dgt_ploa(conteudo: bytes, relatorio: str, ano: int) -> pd.DataFrame:
    """Quadro VI do PLOA: total dos gastos tributários, % do PIB e % da arrecadação."""
    x = pd.ExcelFile(io.BytesIO(conteudo))
    for s in x.sheet_names:
        df = pd.read_excel(x, sheet_name=s, header=None)
        rot = [_rotulo(v) for v in df.iloc[:, 0]]
        if "TOTAL" in rot and any(r.startswith("ARRECADA") for r in rot) and "PIB" in rot and "CONSOLIDAÇÃO POR TIPO DE TRIBUTO" in " ".join(rot):
            t, a, p = rot.index("TOTAL"), next(i for i, r in enumerate(rot) if r.startswith("ARRECADA")), rot.index("PIB")
            return pd.DataFrame([{"relatorio": relatorio, "ano": ano, "tipo": "previsão PLOA", "gasto_rs_bi": _num(df.iat[t, 1]) / 1e9,
                                  "arrecadacao_rs_bi": _num(df.iat[a, 1]) / 1e9, "pib_rs_bi": _num(df.iat[p, 1]) / 1e9,
                                  "gt_pib_pct": _num(df.iat[t, 2]), "gt_arrecadacao_pct": _num(df.iat[t, 3])}])
    raise ValueError("quadro VI do PLOA não encontrado")


def _links_dgt(pasta: str, padrao: str) -> list[tuple[tuple, str]]:
    pag = _get(DGT_BASE + pasta, tentativas=2).text
    achados = {}
    for href in re.findall(r'href="([^"]+)"', pag):
        m = re.search(padrao, href)
        if m:
            achados[tuple(int(g) for g in m.groups())] = re.sub(r"/(view|@@download/file)$", "", href) + "/@@download/file"
    return sorted(achados.items(), reverse=True)


def gastos_tributarios() -> None:
    """Renúncias de receita (Receita Federal): bases efetivas e previsão da proposta de orçamento, por relatório ainda não lido."""
    arq = PASTA / "gastos_tributarios.csv"
    feitos = set(pd.read_csv(arq).relatorio) if arq.exists() else set()
    novos = []
    try:
        ploas = _links_dgt("gastos-tributarios-ploa", r"dgt-previsao-ploa-(\d{4})-quadros\.xlsx")
    except RuntimeError:
        ploas = []
    ploas = ploas or [((2026,), DGT_BASE + "gastos-tributarios-ploa/dgt-previsao-ploa-2026-quadros.xlsx/@@download/file")]
    for (ano,), url in ploas[:3]:
        if f"PLOA {ano}" not in feitos:
            novos.append(ler_dgt_ploa(_get(url).content, f"PLOA {ano}", ano))
    try:
        bases = _links_dgt("gastos-tributarios-bases-efetivas", r"dgt-bases-efetivas-(\d{4})-serie-(\d{4})-a-(\d{4})-quadros\.xlsx")
    except RuntimeError:
        bases = []
    bases = bases or [((2023, 2021, 2026), DGT_BASE + "gastos-tributarios-bases-efetivas/dgt-bases-efetivas-2023-serie-2021-a-2026-quadros.xlsx/@@download/file")]
    (base, _, _), url = bases[0]
    if f"Bases efetivas {base}" not in feitos:
        novos.append(ler_dgt_serie(_get(url).content, f"Bases efetivas {base}"))
    if novos:
        gravar_csv(arq, pd.concat(novos, ignore_index=True), ["relatorio", "ano"], ["relatorio", "ano"])
    print(f"  Gastos tributários: {len(novos)} relatório(s) novo(s); já guardados: {len(feitos)}")


# ---------------------------------------------------------------- execução
def atualizar() -> int:
    PASTA.mkdir(parents=True, exist_ok=True)
    erros = 0
    for nome, f in (("RMD (anexo)", rmd), ("Emissões, resgates e fatores da DPF", emissoes_fatores), ("IFI projeções", ifi),
                    ("Prisma Fiscal", prisma), ("Gastos tributários", gastos_tributarios)):
        try:
            f()
        except Exception as e:  # o arquivo antigo continua valendo
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
