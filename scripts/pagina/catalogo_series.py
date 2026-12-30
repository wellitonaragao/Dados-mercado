"""Catálogo das séries guardadas no repositório, com a situação de cada arquivo.

Lê config/catalogo/series.json (fonte, unidade, frequência, tipo e condições de uso, mantidos à mão) e calcula,
a partir dos próprios arquivos: linhas, primeira e última data, células vazias, linhas repetidas e se a série
está em dia para a frequência dela. Não altera nenhum dado. Lacunas não são preenchidas: são contadas.

Uso: python scripts/pagina/catalogo_series.py   (imprime o resumo; o site usa a função situacao())
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
CATALOGO = RAIZ / "config" / "catalogo" / "series.json"
COLUNAS_DATA = ("data", "mes", "trimestre", "data_hora", "data_com", "dt_refer", "auction_date", "ano")
# Quantos dias corridos depois da última data a série ainda conta como em dia, pela frequência.
# Fontes trimestrais costumam publicar com um trimestre ou mais de defasagem; por isso a folga maior.
TOLERANCIA = {"diária": 6, "semanal": 11, "mensal": 75, "trimestral": 200, "quadrimestral": 160, "semestral": 250, "anual": 500}
ENCERRADAS = {"dados/macro/embi_ipeadata.csv", "dados/liquidez/eia_futuros.csv"}  # a fonte deixou de publicar


def _data(col: pd.Series, nome: str) -> pd.Series:
    s = col.astype(str).str.strip()
    if nome == "trimestre" and s.str.fullmatch(r"\d{6}").all():  # AAAATT (IBGE); datas ISO seguem direto
        s = s.str[:4] + "-" + (s.str[4:6].astype(int, errors="ignore").astype(str).str.zfill(2).map(lambda t: f"{int(t) * 3:02d}" if t.isdigit() else "")) + "-01"
    elif nome == "ano":
        s = s.str[:4] + "-12-31"
    return pd.to_datetime(s.str[:10], errors="coerce")


def tolerancia(freq: str) -> int | None:
    """Folga em dias para a frequência do catálogo. O que vem entre parênteses é só explicação
    ("semanal (dados diários, publicados às segundas)" conta como semanal). Arquivos com frequências
    misturadas ("diária, mensal e trimestral, conforme a série") ficam sem prazo: a última data do
    arquivo não diz qual série atrasou."""
    base = freq.split("(")[0].strip()
    if "," in base or " e " in base:
        return None
    return next((v for k, v in TOLERANCIA.items() if base == k or base.startswith(k + " ")), None)


def situacao(hoje: date | None = None) -> list[dict]:
    """Lê cada CSV do catálogo e calcula linhas, falhas, datas e situação (em dia, atrasada, encerrada...). Base da página Dados."""
    hoje = pd.Timestamp(hoje or date.today())
    saida = []
    for s in json.loads(CATALOGO.read_text(encoding="utf-8"))["series"]:
        x = dict(s)
        p = RAIZ / s["arquivo"]
        if not p.exists():
            x.update(situacao="arquivo ausente")
            saida.append(x)
            continue
        df = pd.read_csv(p, dtype=str, keep_default_na=False, na_values=[""])
        col = next((c for c in COLUNAS_DATA if c in df.columns), None)
        x.update(linhas=len(df), colunas=list(df.columns), tamanho_kb=round(p.stat().st_size / 1024),
                 vazias_pct=round(100 * float(df.isna().to_numpy().mean()), 2) if len(df) else 0.0,
                 repetidas=int(df.duplicated().sum()))
        ultima = None
        if col and len(df):
            d = _data(df[col], col).dropna()
            if len(d):
                x.update(primeira=d.min().strftime("%Y-%m-%d"), ultima=d.max().strftime("%Y-%m-%d"))
                ultima = d.max()
        tol = tolerancia(s["frequencia"])
        if tol is not None and s.get("defasagem_dias"):  # fonte que publica com atraso maior que o normal da frequência
            tol = max(tol, int(s["defasagem_dias"]))
        if s["arquivo"] in ENCERRADAS:
            x["situacao"] = "série encerrada pela fonte"
        elif "/importados/" in s["arquivo"] or s.get("historico_fixo"):
            x["situacao"] = "histórico importado"
        elif not s.get("coletor"):
            x["situacao"] = "sem coleta automática"
        elif ultima is None or tol is None or col in ("data_com", "ano"):
            x["situacao"] = "sem prazo definido"
        elif (hoje - ultima).days > tol:
            x["situacao"] = "atrasada"
        else:
            x["situacao"] = "em dia"
        saida.append(x)
    return saida


if __name__ == "__main__":
    s = situacao()
    for k in sorted({x["situacao"] for x in s}):
        print(f"{k}: {sum(x['situacao'] == k for x in s)}")
    for x in s:
        if x["situacao"] in ("atrasada", "sem coleta automática", "arquivo ausente"):
            print(f"  {x['situacao']}: {x['arquivo']} (última data {x.get('ultima', '?')}, {x['frequencia']})")
