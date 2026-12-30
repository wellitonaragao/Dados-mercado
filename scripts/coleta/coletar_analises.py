"""Coleta as séries de fora usadas nas análises macro (scripts/contas/analises_macro.py).

Cada fonte é independente: se uma falhar, as outras seguem e o arquivo antigo continua valendo.
  dados/macro/focus_dispersao.csv   Focus IPCA anual: média, mediana, desvio-padrão, mínimo e máximo (BCB, Olinda)
  dados/macro/rstar_hlw.csv         juro neutro r* de Holston, Laubach e Williams (Fed de Nova York)
  dados/macro/eua_indicadores.csv   GDPNow (Fed de Atlanta, via FRED), GSCPI (Fed de Nova York),
                                    excess bond premium (Fed) e PCE por oferta e por demanda (Fed de São Francisco)
  dados/macro/bis_hiato_credito.csv hiato de crédito do Brasil publicado pelo BIS
Uso: python scripts/coleta/coletar_analises.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import re
import time
import traceback
from urllib.parse import quote, urljoin

import pandas as pd
import requests

from comum import DADOS, bis as ler_base_bis, fred_serie  # noqa: E402

M = DADOS / "macro"
CAB = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
       "Accept": "*/*"}
OK: list[str] = []
FALHAS: list[str] = []


def get(url: str, cab: dict | None = None, **kw) -> requests.Response:
    """Baixa uma URL com 4 tentativas; erro com o último motivo se nenhuma der certo."""
    ult = None
    for t in range(4):
        try:
            r = requests.get(url, headers=CAB if cab is None else cab, timeout=90, **kw)
            if r.status_code == 200 and r.content:
                return r
            ult = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            ult = str(e)
        time.sleep(3 * (t + 1))
    raise RuntimeError(f"{url}: {ult}")


def gravar(nome: str, df: pd.DataFrame, minimo: int = 10) -> None:
    if len(df) < minimo:
        raise ValueError(f"{nome}: só {len(df)} linhas; arquivo antigo mantido")
    df.to_csv(M / nome, index=False)
    print(f"  {nome}: {len(df)} linhas, até {df['data'].max()}")


def etapa(nome: str, f) -> None:
    print(nome)
    try:
        f()
        OK.append(nome)
    except Exception as e:  # noqa: BLE001
        traceback.print_exc()
        FALHAS.append(f"{nome}: {e}")


# ------------------------------------------------------------------ Focus: dispersão das projeções de IPCA
def focus_dispersao() -> None:
    """Média, mediana, desvio e extremos das projeções de IPCA do Focus, por data e ano, em focus_dispersao.csv."""
    base = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais"
    linhas, pular = [], 0
    while True:
        p = {"$filter": "Indicador eq 'IPCA' and baseCalculo eq 0", "$select": "Data,DataReferencia,Media,Mediana,DesvioPadrao,Minimo,Maximo,numeroRespondentes",
             "$format": "json", "$top": "10000", "$skip": str(pular), "$orderby": "Data"}
        q = "&".join(k + "=" + quote(v, safe="',") for k, v in p.items())
        lote = get(base + "?" + q).json().get("value", [])
        linhas += lote
        if len(lote) < 10000:
            break
        pular += 10000
    df = pd.DataFrame(linhas).rename(columns={"Data": "data", "DataReferencia": "ano", "Media": "media", "Mediana": "mediana",
                                              "DesvioPadrao": "desvio", "Minimo": "minimo", "Maximo": "maximo", "numeroRespondentes": "respondentes"})
    df = df[["data", "ano", "mediana", "media", "desvio", "minimo", "maximo", "respondentes"]].sort_values(["data", "ano"])
    gravar("focus_dispersao.csv", df, 1000)


# ------------------------------------------------------------------ r* (HLW)
HLW_PAGINA = "https://www.newyorkfed.org/research/policy/rstar"
HLW_XLSX = "https://www.newyorkfed.org/medialibrary/media/research/economists/williams/data/Holston_Laubach_Williams_current_estimates.xlsx"


def _ler_hlw(conteudo: bytes) -> pd.DataFrame:
    """Fica com a aba que chega à data mais recente (arquivos de tempo real trazem uma aba por safra)."""
    xl = pd.ExcelFile(io.BytesIO(conteudo))
    melhores = []
    for aba in xl.sheet_names:
        try:
            melhores.append(_ler_hlw_aba(xl, aba))
        except ValueError:
            continue
    if not melhores:
        raise ValueError("planilha do HLW sem coluna de r*")
    r = max(melhores, key=lambda df: (df.data.max(), len(df)))
    print(f"  HLW: {len(xl.sheet_names)} abas; usada a que vai até {r.data.max()}")
    return r


def _ler_hlw_aba(xl: pd.ExcelFile, aba: str) -> pd.DataFrame:
    """A planilha traz, por país, colunas de r*, crescimento tendencial g e z; às vezes o hiato do produto.
    Procura a linha de cabeçalho e as colunas pelo nome, sem depender da posição."""
    bruto = pd.read_excel(xl, sheet_name=aba, header=None)
    for i in range(min(15, len(bruto))):
        linha = [str(x).strip().lower() for x in bruto.iloc[i].values]
        if any("rstar" in x or x in ("r*", "r-star") for x in linha):
            pais_linha = [str(x).strip() for x in bruto.iloc[i - 1].values] if i > 0 else [""] * len(linha)
            pais_atual, colunas = "", []
            for j, nome in enumerate(linha):
                if pais_linha[j] and pais_linha[j].lower() != "nan":
                    pais_atual = pais_linha[j]
                colunas.append((pais_atual.lower(), nome))
            dados = bruto.iloc[i + 1:].reset_index(drop=True)
            datas = pd.to_datetime(dados.iloc[:, 0], errors="coerce", format="mixed")
            out = []
            for pais_nome, rotulo in (("united states", "EUA"), ("u.s.", "EUA"), ("us", "EUA"), ("canada", "Canadá"), ("euro area", "Zona do Euro")):
                jr = [j for j, (p, n) in enumerate(colunas) if pais_nome in p and ("rstar" in n or n == "r*")]
                if not jr:
                    continue
                jg = [j for j, (p, n) in enumerate(colunas) if pais_nome in p and "gap" in n]
                df = pd.DataFrame({"data": datas, "pais": rotulo, "rstar": pd.to_numeric(dados.iloc[:, jr[0]], errors="coerce"),
                                   "hiato": pd.to_numeric(dados.iloc[:, jg[0]], errors="coerce") if jg else None})
                out.append(df.dropna(subset=["data", "rstar"]))
            if not out and sum("rstar" in n for n in linha) >= 1:
                j = next(j for j, n in enumerate(linha) if "rstar" in n)
                out.append(pd.DataFrame({"data": datas, "pais": "EUA", "rstar": pd.to_numeric(dados.iloc[:, j], errors="coerce"), "hiato": None}).dropna(subset=["data", "rstar"]))
            if out:
                r = pd.concat(out).drop_duplicates(["data", "pais"])
                r["data"] = r.data.dt.strftime("%Y-%m-%d")
                return r
    raise ValueError("planilha do HLW sem coluna de r*")


def hlw() -> None:
    """Juro neutro dos EUA, Canadá e Zona do Euro (Holston, Laubach e Williams, Fed de NY) em rstar_hlw.csv."""
    urls = [HLW_XLSX]
    try:
        html = get(HLW_PAGINA).text
        achados = [urljoin(HLW_PAGINA, u) for u in re.findall(r'href="([^"]+\.xlsx)"', html) if "laubach" in u.lower() or "hlw" in u.lower()]
        urls = sorted(achados, key=lambda u: "current" not in u.lower()) + urls  # estimativas atuais antes das de tempo real
        print(f"  HLW: arquivos na página: {[u.rsplit('/', 1)[-1] for u in achados]}")
    except Exception as e:  # noqa: BLE001
        print(f"  página do r* fora do ar ({e}); tentando o endereço conhecido")
    erro = None
    for u in urls:
        try:
            gravar("rstar_hlw.csv", _ler_hlw(get(u).content))
            return
        except Exception as e:  # noqa: BLE001
            erro = e
    raise RuntimeError(f"HLW: {erro}")


# ------------------------------------------------------------------ EUA: GDPNow, GSCPI, EBP, PCE oferta/demanda
def _fred(cod: str) -> pd.DataFrame:
    # o FRED recusa User-Agent de navegador vindo de servidores (ver macro.py); vai com o padrão do requests
    return fred_serie(cod, lambda u: get(u, cab={}).text)


def _gscpi() -> pd.DataFrame:
    """Índice de pressão nas cadeias de suprimento do Fed de NY (GSCPI), mensal, em desvios-padrão."""
    u = "https://www.newyorkfed.org/medialibrary/research/interactives/gscpi/downloads/gscpi_data.xlsx"
    xl = pd.ExcelFile(io.BytesIO(get(u).content))
    for aba in xl.sheet_names:
        b = xl.parse(aba, header=None)
        datas = pd.to_datetime(b.iloc[:, 0], errors="coerce", format="mixed")
        vals = pd.to_numeric(b.iloc[:, 1], errors="coerce")
        df = pd.DataFrame({"data": datas, "valor": vals}).dropna()
        if len(df) > 100:
            df["data"] = df.data.dt.to_period("M").dt.to_timestamp().dt.strftime("%Y-%m-%d")
            return df
    raise ValueError("GSCPI: planilha sem série")


def _ebp() -> list[pd.DataFrame]:
    """Excess bond premium, spread GZ e probabilidade de recessão do Federal Reserve, mensais."""
    u = "https://www.federalreserve.gov/econres/notes/feds-notes/ebp_csv.csv"
    b = pd.read_csv(io.StringIO(get(u).text))
    b.columns = [c.strip().lower() for c in b.columns]
    dcol = b.columns[0]
    datas = pd.to_datetime(b[dcol], errors="coerce").dt.strftime("%Y-%m-%d")
    out = []
    for col, cod in (("ebp", "EBP"), ("gz_spread", "GZ_SPREAD"), ("est_prob", "EBP_PROB_RECESSAO")):
        if col in b:
            out.append(pd.DataFrame({"codigo": cod, "data": datas, "valor": pd.to_numeric(b[col], errors="coerce")}).dropna())
    if not out:
        raise ValueError(f"EBP: colunas inesperadas {list(b.columns)}")
    return out


# Fed de SF: https://www.frbsf.org/research-and-insights/data-and-indicators/supply-and-demand-driven-pce-inflation/


def _mes_sf(x) -> pd.Timestamp:
    """Datas do Fed de SF vêm como "2026m10"; aceita também datas comuns."""
    m = re.fullmatch(r"(\d{4})m(\d{1,2})", str(x).strip().lower())
    if m:
        return pd.Timestamp(int(m.group(1)), int(m.group(2)), 1)
    return pd.to_datetime(x, errors="coerce")


def _pce_sf() -> list[pd.DataFrame]:
    """Contribuições de oferta, demanda e ambíguo para o PCE cheio em 12 meses (Shapiro, Fed de São Francisco).
    A planilha completa tem as colunas "Demand-driven Inflation (headline, y/y)" etc.; o CSV do gráfico 3 é o mesmo dado só dos últimos anos."""
    fontes = ["https://www.frbsf.org/wp-content/uploads/supply-demand-pce-inflation.xlsx",
              "https://www.frbsf.org/wp-content/uploads/supply-demand-pce-headline-yoy-chart-3.csv"]
    erro = None
    for u in fontes:
        try:
            conteudo = get(u).content
            b = pd.read_csv(io.BytesIO(conteudo)) if u.endswith(".csv") else pd.read_excel(io.BytesIO(conteudo))
            cols = {str(c).strip().lower(): c for c in b.columns}
            def col(chave):
                cand = [c for k, c in cols.items() if chave in k and ("headline, y/y" in k or "(" not in k)]
                if not cand:
                    raise ValueError(f"sem coluna {chave}: {list(b.columns)}")
                return cand[0]
            datas = b[b.columns[0]].map(_mes_sf)
            out = []
            for cod, chave in (("PCE_OFERTA", "supply"), ("PCE_DEMANDA", "demand"), ("PCE_AMBIGUO", "ambiguous")):
                v = pd.to_numeric(b[col(chave)], errors="coerce")
                df = pd.DataFrame({"codigo": cod, "data": datas, "valor": v}).dropna()
                df["data"] = df.data.dt.strftime("%Y-%m-%d")
                out.append(df)
            if min(len(x) for x in out) < 12:
                raise ValueError("menos de 12 meses")
            print(f"  SF Fed: {u.rsplit('/', 1)[-1]}, {len(out[0])} meses até {out[0].data.max()}")
            return out
        except Exception as e:  # noqa: BLE001
            erro = e
            print(f"  SF Fed: {u.rsplit('/', 1)[-1]} não serviu ({e})")
    raise ValueError(f"SF Fed: {erro}")


def eua() -> None:
    """Junta GDPNow, GSCPI, EBP e o PCE por oferta e demanda em eua_indicadores.csv. Uma fonte com erro não apaga o que já estava guardado."""
    partes, erros = [], []
    for nome, f in (("GDPNOW", lambda: [_fred("GDPNOW").assign(codigo="GDPNOW")]), ("GSCPI", lambda: [_gscpi().assign(codigo="GSCPI")]),
                    ("EBP", _ebp), ("PCE oferta/demanda", _pce_sf)):
        try:
            partes += f()
            print(f"  {nome}: ok")
        except Exception as e:  # noqa: BLE001
            erros.append(f"{nome}: {e}")
            print(f"  {nome}: FALHOU {e}")
    caminho = M / "eua_indicadores.csv"
    if caminho.exists():   # o que falhou hoje fica com a versão anterior
        antigo = pd.read_csv(caminho, dtype={"data": str})
        novos = {p.codigo.iloc[0] for p in partes if len(p)}
        partes.append(antigo[~antigo.codigo.isin(novos)])
    if partes:
        df = pd.concat(partes)[["codigo", "data", "valor"]].sort_values(["codigo", "data"])
        gravar("eua_indicadores.csv", df)
    if erros:
        raise RuntimeError("; ".join(erros))


# ------------------------------------------------------------------ BIS: hiato de crédito do Brasil
def bis() -> None:
    b = ler_base_bis("WS_CREDIT_GAP", "1900", FREQ="Q", BORROWERS_CTY="BR", TC_BORROWERS="P", TC_LENDERS="A", CG_DTYPE="C")
    per = pd.PeriodIndex(b.TIME_PERIOD.str.replace("-Q", "Q"), freq="Q")
    df = pd.DataFrame({"data": per.asfreq("M", "end").to_timestamp().strftime("%Y-%m-%d"), "hiato": b.OBS_VALUE})
    gravar("bis_hiato_credito.csv", df.sort_values("data"))


def main() -> int:
    """Coleta os insumos das análises macro, etapa por etapa. Uma fonte com falha não derruba as outras nem a rotina: a falha sai no log."""
    M.mkdir(parents=True, exist_ok=True)
    etapa("Focus: dispersão do IPCA", focus_dispersao)
    etapa("r* (Holston-Laubach-Williams)", hlw)
    etapa("EUA: GDPNow, GSCPI, EBP, PCE oferta e demanda", eua)
    etapa("BIS: hiato de crédito do Brasil", bis)
    import fomc_textos
    import research
    etapa("FOMC: comunicados e atas do Fed", fomc_textos.main)
    etapa("Research: briefing do dia", research.main)
    print(f"ok: {len(OK)}; falhas: {FALHAS}")
    return 0  # falha de uma fonte não derruba a coleta: as análises usam o arquivo anterior ou saem sem a série


if __name__ == "__main__":
    sys.exit(main())
