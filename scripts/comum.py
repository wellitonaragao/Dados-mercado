"""Funções e caminhos usados por todos os coletores."""
from __future__ import annotations

import csv
import io
import json
import os
import re
import time
import traceback
import zipfile
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache, wraps
from pathlib import Path

import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
BRUTOS = RAIZ / "brutos"
SITE = RAIZ / "docs"  # onde as páginas são gravadas


def fred_serie(cod: str, baixar, desde: str | None = None) -> pd.DataFrame:
    """Série do FRED com as colunas data e valor, sem os dias sem cotação. `baixar(url)` devolve o texto da resposta.
    Com a chave gratuita em FRED_API_KEY (segredo do GitHub) usa a API oficial; sem ela, o CSV do gráfico, que o FRED
    recusa aos servidores do GitHub desde a noite de 18/12/2026 (HTTP 403). A chave nunca aparece nas mensagens."""
    chave = os.environ.get("FRED_API_KEY", "").strip()
    if chave:
        url = f"https://api.stlouisfed.org/fred/series/observations?series_id={cod}&file_type=json&api_key={chave}"
        url += f"&observation_start={desde}" if desde else ""
    else:
        url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={cod}" + (f"&cosd={desde}" if desde else "")
    try:
        txt = baixar(url)
    except Exception as e:  # noqa: BLE001
        msg = str(e).replace(chave, "***") if chave else str(e)
        raise RuntimeError(f"FRED {cod}: {msg}") from None
    if chave:
        obs = json.loads(txt)["observations"]
        df = pd.DataFrame({"data": [o["date"] for o in obs], "valor": [o["value"] for o in obs]})
    else:
        df = pd.read_csv(io.StringIO(txt))
        df.columns = ["data", "valor"]
    df["valor"] = pd.to_numeric(df.valor, errors="coerce")  # "." = sem cotação no dia
    return df.dropna().reset_index(drop=True)


def bis(base: str, desde: str, **filtros: str) -> pd.DataFrame:
    """Séries de uma base do BIS no formato da API: uma linha por observação, com as dimensões, TIME_PERIOD e OBS_VALUE.
    `filtros`: códigos aceitos em cada dimensão, separados por "+" (FREQ="M", REF_AREA="US+BR").
    Lê o arquivo completo da base em data.bis.org: a API (stats.bis.org) saiu do ar em 23/12/2026 e parou todos os coletores do BIS."""
    url, motivo = f"https://data.bis.org/static/bulk/{base}_csv_col.zip", ""
    for i in range(4):
        try:
            r = requests.get(url, headers={"User-Agent": "Mozilla/5.0 (dados-mercado)"}, timeout=(20, 180))
            if r.status_code == 200:
                break
            motivo = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            motivo = type(e).__name__
        time.sleep(5 * (i + 1))
    else:
        raise RuntimeError(f"falha ao acessar {url} ({motivo})")
    return ler_bis(r.content, desde, **filtros)


def ler_bis(conteudo: bytes, desde: str, **filtros: str) -> pd.DataFrame:
    """Lê o zip de uma base do BIS e devolve só as séries dos filtros (coluna="A+B") desde a data, uma linha por observação."""
    aceitos = {k: set(v.split("+")) for k, v in filtros.items()}
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z, z.open(z.namelist()[0]) as f:
        linhas = csv.reader(io.TextIOWrapper(f, encoding="utf-8-sig"))  # linha a linha: as bases diárias têm milhares de colunas
        cab = next(linhas)
        if falta := set(aceitos) - set(cab):
            raise RuntimeError(f"BIS: arquivo sem as colunas {sorted(falta)}")
        per = [i for i, c in enumerate(cab) if re.match(r"\d{4}(-|$)", c) and c >= desde]
        dim = [i for i, c in enumerate(cab) if re.fullmatch(r"[A-Z_]+", c)]
        onde = [(cab.index(k), v) for k, v in aceitos.items()]
        obs = [[*(x[i] for i in dim), cab[j], x[j]] for x in linhas if all(x[i] in v for i, v in onde) for j in per if x[j] not in ("", "NaN")]
    if not obs:
        raise RuntimeError(f"BIS: nenhuma série com {filtros}")
    out = pd.DataFrame(obs, columns=[*(cab[i] for i in dim), "TIME_PERIOD", "OBS_VALUE"])
    out["OBS_VALUE"] = pd.to_numeric(out.OBS_VALUE, errors="coerce")
    return out.dropna(subset=["OBS_VALUE"])


def hoje_brasilia() -> date:
    return datetime.now(timezone(timedelta(hours=-3))).date()


SITUACOES = {"alerta": ("error", "ALERTA: o dado não chegou"), "pendente": ("warning", "Sem alerta: a próxima rodada tenta de novo"),
             "aviso": ("warning", "Só aviso: alerta se falhar de novo em outro dia")}


def avisar(onde: str, erro, titulo: str = "Bloco fora da página") -> None:
    """Falha que não derruba a página nem segura a publicação, mas aparece no resumo da rodada no GitHub (não só no log)."""
    print(f"::warning title={titulo}::{onde}: {type(erro).__name__}: {erro}".replace("\n", " "))


FALHAS_DA_PAGINA: list[str] = []  # blocos que não saíram nesta geração; o gerar_painel.py termina com erro se houver algum


def bloco(nome: str, vazio=dict, so_avisa: bool = False):
    """Decorador dos blocos da página: se a conta falhar, o bloco sai vazio, o resto do site continua e a falha fica registrada.
    vazio: função que recebe os mesmos argumentos e devolve o que vai no lugar. so_avisa: a falha não segura a publicação."""
    def decorar(f):
        """Embrulha a função f com a proteção."""
        @wraps(f)
        def protegida(*args, **kw):
            try:
                return f(*args, **kw)
            except Exception as e:  # noqa: BLE001
                traceback.print_exc()
                if so_avisa:
                    avisar(nome, e)
                else:
                    FALHAS_DA_PAGINA.append(f"{nome}: {e}")
                return vazio(*args, **kw) if vazio is not dict else {}
        return protegida
    return decorar


def relatar(falhas: list[tuple[str, str, str]]) -> None:
    """Diz o que falhou e por quê no alto da página da rodada (anotações e resumo do GitHub Actions), sem precisar
    abrir o log. falhas: (situação, item, motivo); a situação é uma chave de SITUACOES."""
    falhas = sorted(falhas, key=lambda f: list(SITUACOES).index(f[0]))
    linhas = ["| Situação | O que falhou | Motivo |", "|---|---|---|"]
    for situacao, item, motivo in falhas:
        nivel, texto = SITUACOES[situacao]
        motivo = re.sub(r"(api_?key=)[^&\s]+", r"\1***", " ".join(str(motivo).split()), flags=re.I)[:600]  # o repositório é público
        print(f"::{nivel} title={texto.split(':')[0]}::{item} – {motivo}".replace("%", "%25"))
        linha_motivo = motivo.replace("|", "/")
        linhas.append(f"| {texto} | {item} | {linha_motivo} |")
    arq = os.environ.get("GITHUB_STEP_SUMMARY")
    if arq and falhas:
        with open(arq, "a", encoding="utf-8") as f:
            f.write("\n".join(["### Falhas da coleta", "", *linhas, ""]) + "\n")


def var_meses(s: pd.Series, n: int = 12) -> pd.Series:
    """Variação (%) sobre n meses antes, pelo calendário, de uma série mensal datada no dia 1º. Contar linhas erraria
    quando falta um mês (o CPI dos EUA de out/2025 nunca saiu): mês sem a base de comparação fica de fora."""
    x = pd.Series(s.values, index=pd.to_datetime(s.index))
    v = (x / x.shift(n, freq="MS").reindex(x.index) - 1) * 100
    v.index = s.index
    return v.dropna()


def inflacao_paises(pasta: Path | None = None) -> pd.DataFrame:
    """Inflação em 12 meses por país. A base é o BIS, que sai uma vez por mês, perto do dia 22; os meses que ele ainda não traz vêm
    da fonte que chega antes: BLS (via FRED, CPIAUCNS) nos EUA, Banco Central no Brasil, Eurostat na Zona do Euro e OCDE nos demais.
    Na Austrália, a OCDE vale em todos os meses que tem: o BIS repete o número do trimestre. O índice dos EUA de out/2025 nunca foi
    divulgado, então out/2026 não tem conta de 12 meses. Os CSVs não mudam; a junção é só na leitura."""
    pasta = pasta or DADOS / "macro"

    def ler(nome: str, filtro: str, data: str, valor: str) -> pd.Series:
        d = pd.read_csv(pasta / nome).query(filtro).dropna(subset=[valor]) if (pasta / nome).exists() else pd.DataFrame(columns=[data, valor])
        return pd.Series(d[valor].values, index=d[data].astype(str), dtype=float)

    if not (pasta / "inflacao_paises.csv").exists():
        return pd.DataFrame(columns=["pais", "mes", "inflacao"])
    b = pd.read_csv(pasta / "inflacao_paises.csv")
    o = pd.read_csv(pasta / "inflacao_ocde.csv") if (pasta / "inflacao_ocde.csv").exists() else b.iloc[:0]
    if "AU" in set(o.pais):
        b = b[(b.pais != "AU") | (b.mes < o[o.pais == "AU"].mes.min())]
    extra = {**{p: g.set_index("mes").inflacao for p, g in o.groupby("pais")},
             "US": var_meses(ler("externo_fred.csv", "codigo == 'CPIAUCNS'", "data", "valor")),
             "BR": ler("bcb_sgs.csv", "codigo == 13522", "data", "valor"),
             "XM": ler("zona_euro_bce.csv", "serie == 'hicp'", "data", "valor")}
    ult = b.groupby("pais").mes.max()
    novos = [pd.DataFrame({"pais": p, "mes": v.index, "inflacao": v.values}).round(3) for p in ult.index if p in extra
             for v in [extra[p][extra[p].index > ult[p]]] if len(v)]
    return pd.concat([b, *novos], ignore_index=True)


@lru_cache(maxsize=None)
def juro_neutro_bc(data: str) -> float:
    """Juro real neutro (% a.a.) que o Banco Central usava nos modelos em `data` (config/referencias.json)."""
    ref = json.loads((RAIZ / "config" / "referencias.json").read_text(encoding="utf-8"))
    return float([v for d, v, _ in ref["juro_neutro_historico"] if d <= data][-1])


def oferta_uma_vez(l: pd.DataFrame) -> pd.DataFrame:
    """Até meados de 2023 o Tesouro oferecia um volume único de LFT ou NTN-B para vários vencimentos, e a planilha dos leilões
    repete esse volume em cada linha. Quando os vencimentos do mesmo leilão têm todos a mesma oferta e, somados, não venderam
    mais que uma, a oferta fica só na primeira linha (zero nas outras), para a colocação não sair pela metade.
    LTN e NTN-F ficam de fora: tinham ofertas iguais, mas separadas (em 28/04/2022 a 2ª volta da NTN-F 2033 foi 25% dos 150 mil dela)."""
    k = ["data", "titulo", "tipo", "volta"]
    g = l.groupby(k, dropna=False)
    conjunta = l.titulo.isin(["LFT", "NTN-B"]) & (l.data < "2023-07-01") & (g.oferta.transform("nunique") == 1) & (g.quantidade_aceita.transform("sum") <= l.oferta * 1.0001)
    return l.assign(oferta=l.oferta.mask(conjunta & l.duplicated(k), 0))


def dias_uteis(ini: date, fim: date) -> list[date]:
    """Dias de segunda a sexta (feriados são detectados pela ausência de dados)."""
    out, d = [], ini
    while d <= fim:
        if d.weekday() < 5:
            out.append(d)
        d += timedelta(days=1)
    return out


def gravar_csv(caminho: Path, novo: pd.DataFrame, chaves: list[str], ordem: list[str]) -> None:
    """Acrescenta `novo` ao CSV, trocando as linhas que tenham os mesmos valores em `chaves`."""
    caminho.parent.mkdir(parents=True, exist_ok=True)
    if caminho.exists():
        antigo = pd.read_csv(caminho, dtype={"data": str})
        valores = set(map(tuple, novo[chaves].astype(str).values))
        manter = [tuple(x) not in valores for x in antigo[chaves].astype(str).values]
        novo = pd.concat([antigo[manter], novo], ignore_index=True)
    novo.sort_values(ordem).to_csv(caminho, index=False)


def datas_no_csv(caminho: Path) -> set[str]:
    if not caminho.exists():
        return set()
    return set(pd.read_csv(caminho, usecols=["data"], dtype={"data": str}).data)
