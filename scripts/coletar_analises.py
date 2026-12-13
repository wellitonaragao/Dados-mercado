"""Coleta as séries de fora usadas nas análises macro (scripts/analises_macro.py).

Cada fonte é independente: se uma falhar, as outras seguem e o arquivo antigo continua valendo.
  dados/macro/focus_dispersao.csv   Focus IPCA anual: média, mediana, desvio-padrão, mínimo e máximo (BCB, Olinda)
  dados/macro/rstar_hlw.csv         juro neutro r* de Holston, Laubach e Williams (Fed de Nova York)
  dados/macro/eua_indicadores.csv   GDPNow (Fed de Atlanta, via FRED), GSCPI (Fed de Nova York),
                                    excess bond premium (Fed) e PCE por oferta e por demanda (Fed de São Francisco)
  dados/macro/bis_hiato_credito.csv hiato de crédito do Brasil publicado pelo BIS
Uso: python scripts/coletar_analises.py
"""
from __future__ import annotations

import io
import re
import sys
import time
import traceback
from pathlib import Path
from urllib.parse import quote, urljoin

import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import DADOS  # noqa: E402

M = DADOS / "macro"
CAB = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
       "Accept": "*/*"}
OK: list[str] = []
FALHAS: list[str] = []


def get(url: str, cab: dict | None = None, **kw) -> requests.Response:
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
    if True:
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
    t = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={cod}", cab={}).text
    df = pd.read_csv(io.StringIO(t))
    df.columns = ["data", "valor"]
    df["valor"] = pd.to_numeric(df.valor, errors="coerce")
    return df.dropna()


def _gscpi() -> pd.DataFrame:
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


SF_PAGINA = "https://www.frbsf.org/research-and-insights/data-and-indicators/supply-and-demand-driven-pce-inflation/"


def _pce_sf() -> list[pd.DataFrame]:
    # endereços publicados na página (vistos em 12/12/2026); a página às vezes chega sem os links para servidores
    conhecidos = ["https://www.frbsf.org/wp-content/uploads/supply-demand-pce-inflation.xlsx",
                  "https://www.frbsf.org/wp-content/uploads/supply-demand-pce-headline-yoy-chart-3.csv"]
    try:
        html = get(SF_PAGINA).text
    except Exception as e:  # noqa: BLE001
        print(f"  SF Fed: página fora do ar ({e})")
        html = ""
    achados = re.findall(r"[\"'(]([^\"'()\s]+?\.(?:xlsx|xls|csv)(?:\?[^\"'()\s]*)?)[\"')]", html, flags=re.I)
    links = list(dict.fromkeys(urljoin(SF_PAGINA, u.replace("\\/", "/")) for u in achados))
    print(f"  SF Fed: {len(html)} bytes, links de dados: {links[:6]}")
    links = [u for u in links if "supply" in u.lower() or "pce" in u.lower()] + conhecidos
    for u in links:
        try:
            conteudo = get(u).content
        except Exception as e:  # noqa: BLE001
            print(f"  SF Fed: {u} falhou ({e})")
            continue
        e_csv = u.lower().split("?")[0].endswith(".csv")
        abas = {"csv": pd.read_csv(io.BytesIO(conteudo), header=None)} if e_csv else pd.read_excel(io.BytesIO(conteudo), sheet_name=None, header=None)
        print(f"  SF Fed: {u.rsplit('/', 1)[-1]}: abas {list(abas)}")
        # índice cheio em 12 meses primeiro (a página do Fed de SF mostra também núcleo e variação mensal anualizada)
        nota = lambda n: (("core" in n.lower() or "núcleo" in n.lower()), not any(k in n.lower() for k in ("yoy", "y/y", "12", "year", "annual")))  # noqa: E731
        for nome, b in sorted(abas.items(), key=lambda kv: nota(str(kv[0]))):
            for i in range(min(20, len(b))):
                linha = [str(x).strip().lower() for x in b.iloc[i].values]
                js = [j for j, x in enumerate(linha) if "supply" in x]
                jd = [j for j, x in enumerate(linha) if "demand" in x]
                if not js or not jd:
                    continue
                ja = [j for j, x in enumerate(linha) if "ambig" in x]
                dados = b.iloc[i + 1:]
                datas = pd.to_datetime(dados.iloc[:, 0], errors="coerce", format="mixed")
                ok = datas.notna()
                if ok.sum() < 12:
                    continue
                # prefere a versão "12 meses" (contribuição para a inflação anual do PCE), quando a planilha tem várias
                pref = lambda js_: next((j for j in js_ if "12" in linha[j] or "y/y" in linha[j] or "year" in linha[j]), js_[0])  # noqa: E731
                out = []
                for cod, jj in (("PCE_OFERTA", js), ("PCE_DEMANDA", jd), ("PCE_AMBIGUO", ja)):
                    if not jj:
                        continue
                    v = pd.to_numeric(dados.iloc[:, pref(jj)], errors="coerce")
                    out.append(pd.DataFrame({"codigo": cod, "data": datas[ok].dt.to_period("M").dt.to_timestamp().dt.strftime("%Y-%m-%d"), "valor": v[ok]}).dropna())
                print(f"  SF Fed: aba {nome}, colunas {[linha[pref(js)], linha[pref(jd)]]}, {ok.sum()} meses até {datas.max():%Y-%m}")
                return out
    raise ValueError("SF Fed: arquivo sem colunas de oferta e demanda")


def eua() -> None:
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
    erro = None
    for u in ("https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CREDIT_GAP/1.0/Q.BR.P.A.C?format=csv",
              "https://stats.bis.org/api/v1/data/WS_CREDIT_GAP/Q.BR.P.A.C?format=csv"):
        try:
            b = pd.read_csv(io.StringIO(get(u).text))
            tcol = next(c for c in b.columns if c.upper() in ("TIME_PERIOD", "TIME PERIOD"))
            vcol = next(c for c in b.columns if c.upper() in ("OBS_VALUE", "OBS VALUE"))
            per = pd.PeriodIndex(b[tcol].astype(str).str.replace("-Q", "Q"), freq="Q")
            df = pd.DataFrame({"data": per.asfreq("M", "end").to_timestamp().strftime("%Y-%m-%d"), "hiato": pd.to_numeric(b[vcol], errors="coerce")}).dropna()
            gravar("bis_hiato_credito.csv", df.sort_values("data"))
            return
        except Exception as e:  # noqa: BLE001
            erro = e
    raise RuntimeError(f"BIS: {erro}")


def main() -> int:
    M.mkdir(parents=True, exist_ok=True)
    etapa("Focus: dispersão do IPCA", focus_dispersao)
    etapa("r* (Holston-Laubach-Williams)", hlw)
    etapa("EUA: GDPNow, GSCPI, EBP, PCE oferta e demanda", eua)
    etapa("BIS: hiato de crédito do Brasil", bis)
    print(f"ok: {len(OK)}; falhas: {FALHAS}")
    return 0  # falha de uma fonte não derruba a coleta: as análises usam o arquivo anterior ou saem sem a série


if __name__ == "__main__":
    sys.exit(main())
