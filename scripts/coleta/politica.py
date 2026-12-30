"""Coleta para a página Política: Congresso com foco no que mexe com mercado.

Fontes, todas oficiais e abertas:
- Câmara dos Deputados, Dados Abertos (dadosabertos.camara.leg.br): arquivos anuais de votações, votos, objetos de
  votação, proposições e autores; API v2 para a pauta dos eventos, o histórico de exercício e os discursos.
- Senado Federal, Dados Abertos (legis.senado.leg.br/dadosabertos): votações nominais com os votos, agenda do
  Plenário e das comissões, processos por autor, relatorias e discursos.
- Notícias: feeds RSS das agências Câmara, Senado e Brasil e da seção de política de g1, Folha, Estadão, Valor,
  Poder360, JOTA e Correio Braziliense (só título, fonte, data e link).

Regras fixas dos indicadores de atuação (as mesmas para todos, explicadas na página):
- Presença: votações nominais do Plenário em que o parlamentar registrou voto (Sim, Não, Abstenção, Obstrução ou
  presidindo a sessão), sobre as votações nominais realizadas enquanto ele estava em exercício no ano. No Senado,
  ausências justificadas (licença, missão, atividade parlamentar) aparecem à parte.
- Propostas: PL, PLP, PEC e PDL apresentados no ano em que o parlamentar é o primeiro autor.
- Relatorias: propostas em tramitação de que o parlamentar é o relator atual.
- Discursos: pronunciamentos registrados no ano (qualquer fase da sessão).

Saída em dados/politica/: pauta.json, votacoes.csv, propostas.json, atuacao_camara.csv, atuacao_senado.csv,
noticias.csv e resumo.json.
"""
from __future__ import annotations

import io
import json
import re
import sys
import time
import unicodedata
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "politica"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)", "Accept": "application/json"}
BR = timezone(timedelta(hours=-3))

CAMARA = "https://dadosabertos.camara.leg.br/api/v2"
CAMARA_ARQ = "https://dadosabertos.camara.leg.br/arquivos"
SENADO = "https://legis.senado.leg.br/dadosabertos"
ID_PLEN_CAMARA = "180"
LINK_CAMARA = "https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao={}"
LINK_SENADO = "https://www25.senado.leg.br/web/atividade/materias/-/materia/{}"
TIPOS_PROPOSTA = {"PL", "PLP", "PEC", "PDL"}
TIPOS_ANDAMENTO = {"PL", "PLP", "PEC", "MPV", "PLN", "PLV", "PDL"}
DIAS_PAUTA = 13          # pauta: de segunda da semana atual até o domingo da semana seguinte
DIAS_ANDAMENTO = 90      # propostas em andamento: votadas ou pautadas nos últimos 90 dias
MAX_ANDAMENTO = 30
ORGAOS_ANDAMENTO = {"PLEN", "CN", "CAE", "CFT", "CMO", "CFFC"}  # plenários e comissões de economia e orçamento
FEEDS = {
    "Agência Câmara": "https://www.camara.leg.br/noticias/rss/dinamico/POLITICA",
    "Agência Senado": "https://www12.senado.leg.br/noticias/feed/todasnoticias/RSS",
    "Agência Brasil": "https://agenciabrasil.ebc.com.br/rss/politica/feed.xml",
    # imprensa: seções de política de veículos de grande circulação (manchete e link; o texto fica no site de origem)
    "g1": "https://g1.globo.com/rss/g1/politica/",
    "Folha": "https://feeds.folha.uol.com.br/poder/rss091.xml",
    "Estadão": "https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/politica/",
    "Valor": "https://valor.globo.com/rss/valor/politica/",
    "Poder360": "https://www.poder360.com.br/feed/",
    "JOTA": "https://www.jota.info/feed",
    "Correio Braziliense": "https://www.correiobraziliense.com.br/politica/rss.xml",
}
CAB_RSS = {"User-Agent": CAB["User-Agent"], "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8"}
MAX_POR_FEED = 40

# Temas de mercado: a primeira regra que bater define o tema. Texto comparado sem acento e em minúsculas.
TEMAS = [
    ("Fiscal e orçamento", [r"orcament", r"diretrizes orcamentarias", r"\bldo\b", r"\bploa\b", r"credito (extraordinario|suplementar|especial)",
                            r"arcabouco(?! juridico)", r"ajuste fiscal", r"meta fiscal", r"resultado primario", r"despesas? obrigatoria", r"precatori", r"divida publica",
                            r"emendas? parlamentar", r"fundo de participacao", r"divida dos estados", r"\bpropag\b", r"responsabilidade fiscal",
                            r"teto de gastos", r"receita corrente liquida", r"limitacao de empenho", r"contingenciamento",
                            r"lei complementar n\W*o?\s*101\b"]),
    ("Tributos", [r"tribut", r"imposto", r"nao incidencia", r"contribuicao social", r"\bicms\b", r"\bipi\b", r"\biof\b", r"\bcbs\b", r"\bibs\b", r"isencao",
                  r"desoneracao", r"aliquota", r"simples nacional", r"beneficios? fiscai", r"parcelamento de debitos", r"\brefis\b"]),
    ("Previdência", [r"previdencia", r"aposentadori", r"\brgps\b", r"regimes? proprios?", r"beneficio de prestacao continuada",
                     r"\bbpc\b", r"\binss\b"]),
    ("Crédito e sistema financeiro", [r"\bcredito\b(?! (extraordinario|suplementar|especial))", r"operacoes de credito", r"\bbancos?\b(?! de (talentos|dados|sangue|leite|horas))", r"instituic(ao|oes) financeira",
                                      r"\bjuros\b", r"mercado de capitais", r"valores mobiliarios", r"\bcvm\b", r"\bcambio\b", r"\bpix\b",
                                      r"cartao de credito", r"endividamento", r"fundos? de investimento", r"debentur",
                                      r"\blci\b", r"\blca\b", r"\bfgts\b", r"desenrola", r"seguradora", r"mercado de seguros", r"cooperativas? de credito"]),
]
_TEMAS = [(t, re.compile("|".join(ps))) for t, ps in TEMAS]


def _falhou(o_que: str, erro) -> None:
    """Uma consulta entre centenas falhou: o item fica vazio na página, e o log da coleta diz qual foi."""
    print(f"  não lido: {o_que} ({type(erro).__name__}: {str(erro)[:120]})")


def _sem_acento(s: str) -> str:
    return unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()


# Nomes de comissão ("Comissão de Previdência...", "Comissão de Finanças e Tributação") dizem quem deu o parecer, não o assunto
_COMISSAO = re.compile(r"comiss(ao|oes)( especial| mista| temporaria)?( permanente)? (de|do|da|dos|das) [^,.;:()]*")


def tema(*textos: str) -> str:
    t = _COMISSAO.sub(" ", _sem_acento(" ".join(x for x in textos if x)))
    for nome, rx in _TEMAS:
        if rx.search(t):
            return nome
    return ""


# Palavras que só valem em manchete: em ementa de projeto apareceriam por outro motivo
_NOTICIA = [("Fiscal e orçamento", re.compile(r"(?<!incentivos )(?<!beneficios )\bfisca(l|is)\b|\bpldo\b|contas publicas|superavit|\bdeficit|arrecadacao")),
            ("Tributos", re.compile(r"taxacao|incentivos? fiscai")), ("Crédito e sistema financeiro", re.compile(r"\bbrb\b"))]


def tema_noticia(titulo: str) -> str:
    """Tema da manchete. Só o título conta: o resumo do feed marcava "Previdência" na indicação de um ministro do STF."""
    t = _sem_acento(titulo)
    return next((nome for nome, rx in _TEMAS + _NOTICIA if rx.search(t)), "")


def _get(url: str, params: dict | None = None, tentativas: int = 4, timeout: int = 120) -> requests.Response:
    """Baixa uma URL com até 4 tentativas; erro com o último motivo se não vier."""
    ultimo = None
    for i in range(tentativas):
        try:
            r = requests.get(url, params=params, headers=CAB, timeout=timeout)
            if r.status_code == 200:
                return r
            ultimo = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            ultimo = str(e)
        time.sleep(3 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url}: {ultimo}")


def _json(url: str, params: dict | None = None, rapido: bool = False):
    return (_get(url, params, tentativas=2, timeout=30) if rapido else _get(url, params, tentativas=4, timeout=60)).json()


def _csv_camara(nome: str, ano: int) -> pd.DataFrame:
    r = _get(f"{CAMARA_ARQ}/{nome}/csv/{nome}-{ano}.csv", timeout=300)
    return pd.read_csv(io.BytesIO(r.content), sep=";", dtype=str, encoding="utf-8-sig")


def _lista(o):
    if o is None:
        return []
    return o if isinstance(o, list) else [o]


def _segunda(d: date) -> date:
    return d - timedelta(days=d.weekday())


# ================================================================ Câmara
def camara_votacoes(ano: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Votações nominais do Plenário no ano (com o objeto principal) e os votos individuais."""
    vt = _csv_camara("votacoes", ano)
    votos = _csv_camara("votacoesVotos", ano)
    obj = _csv_camara("votacoesObjetos", ano)
    nominais = set(votos.idVotacao)
    vt = vt[(vt.idOrgao == ID_PLEN_CAMARA) & vt.id.isin(nominais)].copy()
    obj = obj[obj.idVotacao.isin(vt.id)].copy()
    obj["_pri"] = (~obj.proposicao_siglaTipo.isin(TIPOS_ANDAMENTO)).astype(int)  # prefere o projeto ao requerimento
    obj = obj.sort_values(["idVotacao", "_pri"]).drop_duplicates("idVotacao")
    vt = vt.merge(obj[["idVotacao", "proposicao_id", "proposicao_siglaTipo", "proposicao_numero", "proposicao_ano", "proposicao_ementa"]],
                  left_on="id", right_on="idVotacao", how="left")
    _principal_camara(vt)
    votos = votos[votos.idVotacao.isin(vt.id)]
    return vt, votos


def _principal_camara(vt: pd.DataFrame) -> None:
    """O id da votação é "{proposição principal}-{sequência}". Quando o arquivo de objetos só traz o requerimento ou o parecer
    (ex.: substitutivo do PL 4.887/2023 aparecia como REQ 3405/2026), usa a proposição principal, se for de um tipo acompanhado."""
    cache: dict[str, dict | None] = {}
    for i, r in vt.iterrows():
        if pd.notna(r.proposicao_siglaTipo) and r.proposicao_siglaTipo in TIPOS_ANDAMENTO:
            continue
        pid = str(r.id).split("-")[0]
        if pid != str(r.proposicao_id) and pid not in cache:
            try:
                cache[pid] = _json(f"{CAMARA}/proposicoes/{pid}", rapido=True)["dados"]
            except Exception as e:  # noqa: BLE001
                _falhou(f"proposição {pid} da Câmara", e)
                cache[pid] = None
        d = cache.get(pid) if pid != str(r.proposicao_id) else None
        if not (d and d.get("siglaTipo") in TIPOS_ANDAMENTO):
            d = _citada_camara(str(r.descricao), cache)  # a votação é do projeto citado na descrição (ex.: subemenda ao PLP 74/2026)
        if d and d.get("siglaTipo") in TIPOS_ANDAMENTO:
            vt.loc[i, ["proposicao_id", "proposicao_siglaTipo", "proposicao_numero", "proposicao_ano", "proposicao_ementa"]] = \
                [str(d["id"]), d["siglaTipo"], str(d["numero"]), str(d["ano"]), d.get("ementa") or ""]


_CITADA = re.compile(r"(projeto de lei complementar|projeto de lei de conversao|projeto de lei|proposta de emenda a constituicao|medida provisoria"
                     r"|projeto de decreto legislativo)\W+(?:n\W*o?\s*)?([\d.]+),? de (\d{4})")
_SIGLA_CITADA = {"projeto de lei complementar": "PLP", "projeto de lei de conversao": "PLV", "projeto de lei": "PL",
                 "proposta de emenda a constituicao": "PEC", "medida provisoria": "MPV", "projeto de decreto legislativo": "PDL"}


def _citada_camara(descricao: str, cache: dict) -> dict | None:
    """Primeira proposição citada na descrição da votação ("Aprovado o Projeto de Lei nº 4.887, de 2023..."), buscada na API."""
    m = _CITADA.search(_sem_acento(descricao))
    if not m:
        return None
    sig, num, ano = _SIGLA_CITADA[m.group(1)], m.group(2).replace(".", ""), m.group(3)
    k = f"{sig} {num}/{ano}"
    if k not in cache:
        try:
            ds = _json(f"{CAMARA}/proposicoes", {"siglaTipo": sig, "numero": num, "ano": ano}, rapido=True)["dados"]
            cache[k] = _json(f"{CAMARA}/proposicoes/{ds[0]['id']}", rapido=True)["dados"] if ds else None
        except Exception as e:  # noqa: BLE001
            _falhou(f"proposição {k} da Câmara", e)
            cache[k] = None
    return cache[k]


def _discursos_camara(dep: str, ini: str, fim: str) -> int:
    """Total de discursos no período: com 1 item por página, o número da última página é o total."""
    d = _json(f"{CAMARA}/deputados/{dep}/discursos", {"dataInicio": ini, "dataFim": fim, "itens": 1}, rapido=True)
    ult = next((l["href"] for l in d.get("links", []) if l["rel"] == "last"), "")
    m = re.search(r"[?&]pagina=(\d+)", ult)
    return int(m.group(1)) if m else len(d["dados"])


def _exercicio_camara(dep: str, ini: date, fim: date) -> list[tuple[str, str]]:
    """Períodos em exercício dentro de [ini, fim], pelo histórico do deputado."""
    hist = sorted(_json(f"{CAMARA}/deputados/{dep}/historico", rapido=True)["dados"], key=lambda x: x["dataHora"] or "")
    periodos, aberto = [], None
    for h in hist:
        s, dt = h.get("situacao"), (h.get("dataHora") or "")[:10]
        if not dt or s is None:
            continue
        if s == "Exercício" and aberto is None:
            aberto = dt
        elif s != "Exercício" and aberto is not None:
            periodos.append((aberto, dt))
            aberto = None
    if aberto is not None:
        periodos.append((aberto, fim.isoformat()))
    return [(max(a, ini.isoformat()), min(b, fim.isoformat())) for a, b in periodos if b >= ini.isoformat() and a <= fim.isoformat()]


def camara_atuacao(ano: int, vt: pd.DataFrame, votos: pd.DataFrame, hoje: date) -> pd.DataFrame:
    """Atuação de cada deputado no ano: presença em votações, proposições, relatorias e discursos, contados só no período de exercício."""
    deps = pd.DataFrame(_json(f"{CAMARA}/deputados", {"itens": 1000, "ordem": "ASC", "ordenarPor": "nome"})["dados"])
    ini, fim = date(ano, 1, 1), hoje
    datas_vot = vt[["id", "data"]]

    def um(dep):
        """Período de exercício e discursos de um deputado; None nos discursos quando a consulta falha."""
        try:
            per = _exercicio_camara(dep, ini, fim)
        except Exception as e:  # noqa: BLE001 - sem o período de exercício, vale o ano todo
            _falhou(f"período de exercício do deputado {dep}", e)
            per = [(ini.isoformat(), fim.isoformat())]
        try:
            disc = _discursos_camara(dep, ini.isoformat(), fim.isoformat())
        except Exception as e:  # noqa: BLE001
            _falhou(f"discursos do deputado {dep}", e)
            disc = None
        return dep, per, disc

    t0 = time.time()
    with ThreadPoolExecutor(6) as ex:
        res = {d: (p, n) for d, p, n in ex.map(um, deps.id.astype(str))}
    print(f"  Câmara: histórico e discursos de {len(res)} deputados em {time.time() - t0:.0f} s", flush=True)
    v = votos.assign(deputado_id=votos.deputado_id.astype(str))
    linhas = []
    for _, r in deps.iterrows():
        dep = str(r.id)
        per, disc = res[dep]
        possiveis = datas_vot[datas_vot.data.apply(lambda d: any(a <= d <= b for a, b in per))]
        meus = v[(v.deputado_id == dep) & v.idVotacao.isin(possiveis.id)]
        linhas.append({"id": dep, "nome": r.nome, "partido": r.siglaPartido, "uf": r.siglaUf,
                       "votacoes": len(possiveis), "votou": meus.idVotacao.nunique(), "discursos": disc,
                       "inicio": per[0][0] if per else ""})
    df = pd.DataFrame(linhas)
    df["presenca"] = (100 * df.votou / df.votacoes.where(df.votacoes > 0)).round(1)

    # propostas de autoria principal no ano
    prop = _csv_camara("proposicoes", ano)
    aut = _csv_camara("proposicoesAutores", ano)
    tipos = prop.set_index("id").siglaTipo
    aut = aut[(aut.ordemAssinatura == "1") & aut.idDeputadoAutor.notna()]
    aut = aut[aut.idProposicao.map(tipos).isin(TIPOS_PROPOSTA)]
    df["propostas"] = df.id.map(aut.groupby("idDeputadoAutor").idProposicao.nunique()).fillna(0).astype(int)
    df["relatorias"] = df.id.map(_relatorias_camara(ano, prop)).fillna(0).astype(int)
    return df


def _relatorias_camara(ano: int, prop_ano: pd.DataFrame) -> pd.Series:
    """Relator atual de propostas da legislatura em tramitação (arquivos de proposições desde o início da legislatura).

    Os arquivos dos anos anteriores mudam pouco; o resultado é refeito uma vez por semana."""
    cache = PASTA / "relatorias_camara.csv"  # guarda a data do cálculo (no GitHub Actions a data do arquivo é a do checkout)
    if cache.exists():
        c = pd.read_csv(cache, dtype={"id": str, "calculado": str})
        if len(c) and "calculado" in c and (date.today() - date.fromisoformat(c.calculado.iloc[0])).days < 7:
            return c.set_index("id").relatorias
    inicio_leg = ano - (ano - 2023) % 4
    partes = [prop_ano] + [_csv_camara("proposicoes", a) for a in range(inicio_leg, ano)]
    p = pd.concat(partes)
    p = p[p.siglaTipo.isin(TIPOS_ANDAMENTO) & p.ultimoStatus_uriRelator.notna()]
    p = p[~p.ultimoStatus_descricaoSituacao.fillna("").str.contains("Arquivad|Transformad|Vetad|Retirad|Prejudicad", regex=True)]
    rel = p.ultimoStatus_uriRelator.str.extract(r"/deputados/(\d+)")[0].value_counts()
    rel.rename_axis("id").rename("relatorias").reset_index().assign(calculado=date.today().isoformat()).to_csv(cache, index=False)
    return rel


def camara_pauta(ini: date, fim: date) -> list[dict]:
    """Itens das sessões deliberativas da Câmara entre as datas, com link para cada proposição."""
    ev = _json(f"{CAMARA}/eventos", {"dataInicio": ini.isoformat(), "dataFim": fim.isoformat(), "itens": 500, "ordem": "ASC", "ordenarPor": "dataHoraInicio"})["dados"]
    ev = [e for e in ev if "Deliberativ" in (e.get("descricaoTipo") or "") and "Não Deliberativ" not in (e.get("descricaoTipo") or "")]
    itens = []

    def pauta(e):
        try:
            return e, _json(f"{CAMARA}/eventos/{e['id']}/pauta")["dados"]
        except Exception as erro:  # noqa: BLE001
            _falhou(f"pauta do evento {e['id']} da Câmara", erro)
            return e, []

    with ThreadPoolExecutor(6) as ex:
        for e, pt in ex.map(pauta, ev):
            org = (e.get("orgaos") or [{}])[0]
            for it in pt:
                p = it.get("proposicaoRelacionada_") or it.get("proposicao_") or {}
                t = tema(p.get("ementa", ""))
                if not t or p.get("siglaTipo") not in TIPOS_ANDAMENTO:
                    continue
                if it.get("proposicaoRelacionada_") and (it.get("proposicao_") or {}).get("siglaTipo") == "REQ":
                    it["regime"] = "Requerimento de urgência" if "urgência" in ((it.get("proposicao_") or {}).get("ementa") or "").lower() else (it.get("regime") or "")
                rel = it.get("relator") or {}
                itens.append({"casa": "Câmara", "data": e["dataHoraInicio"][:10], "hora": e["dataHoraInicio"][11:16],
                              "orgao": org.get("sigla", ""), "orgao_nome": org.get("nome", ""), "situacao": e.get("situacao", ""),
                              "item": f"{p.get('siglaTipo')} {p.get('numero')}/{p.get('ano')}", "id": p.get("id"),
                              "ementa": p.get("ementa", ""), "tema": t, "regime": it.get("regime") or "",
                              "relator": rel.get("nome", "") if isinstance(rel, dict) else "",
                              "link": LINK_CAMARA.format(p.get("id"))})
    return _sem_repetir(itens)


def _sem_repetir(itens: list[dict]) -> list[dict]:
    vistos, out = set(), []
    for x in sorted(itens, key=lambda x: (x["data"], x["hora"])):
        k = (x["casa"], x["data"], x["orgao"], x["item"])
        if k not in vistos:
            vistos.add(k)
            out.append(x)
    return out


def camara_tramitacao(pid: str, n: int = 6) -> list[dict]:
    tr = _json(f"{CAMARA}/proposicoes/{pid}/tramitacoes")["dados"]
    tr = sorted(tr, key=lambda x: (x.get("dataHora") or "", x.get("sequencia") or 0))
    out = []
    for t in tr[-n:]:
        out.append({"data": (t.get("dataHora") or "")[:10], "orgao": t.get("siglaOrgao", ""),
                    "passo": (t.get("descricaoTramitacao") or "").strip(), "situacao": (t.get("descricaoSituacao") or "").strip(),
                    "despacho": re.sub(r"\s+", " ", (t.get("despacho") or "")).strip()[:240]})
    return out


# ================================================================ Senado
PRESENTE_SF = {"Sim", "Não", "Abstenção", "Obstrução", "P-NRV", "Votou", "Presidente (art. 51 RISF)", "PRESIDENTE", "Presidente"}
AUSENTE_SEM_JUST = {"NCom", "AUSENTE", "Ausente"}


def senado_votacoes(ano: int, hoje: date) -> list[dict]:
    """Votações nominais do Senado no ano, sem repetição, lidas em blocos de 60 dias."""
    out, ini = [], date(ano, 1, 1)
    while ini <= hoje:  # em blocos de 60 dias
        fim = min(ini + timedelta(days=59), hoje)
        out += _json(f"{SENADO}/votacao", {"dataInicio": ini.isoformat(), "dataFim": fim.isoformat()})
        ini = fim + timedelta(days=1)
    vistos, unicas = set(), []
    for v in out:
        k = v.get("codigoSessaoVotacao")
        if k not in vistos:
            vistos.add(k)
            unicas.append(v)
    return unicas


def _primeiro_autor(autoria: str, nome: str) -> bool:
    prim = (autoria or "").split(",")[0]
    return _sem_acento(nome) in _sem_acento(prim)


def senado_atuacao(ano: int, vots: list[dict], hoje: date) -> pd.DataFrame:
    """Atuação de cada senador em exercício no ano: presença em votações, proposições, relatorias e discursos."""
    sen = _json(f"{SENADO}/senador/lista/atual")["ListaParlamentarEmExercicio"]["Parlamentares"]["Parlamentar"]
    linhas = {}
    for s in sen:
        i = s["IdentificacaoParlamentar"]
        linhas[int(i["CodigoParlamentar"])] = {"id": int(i["CodigoParlamentar"]), "nome": i["NomeParlamentar"], "partido": i.get("SiglaPartidoParlamentar", ""),
                                               "uf": i.get("UfParlamentar", ""), "votacoes": 0, "votou": 0, "justificadas": 0}
    for v in vots:
        if v.get("votacaoSecreta") == "S" and not v.get("votos"):
            continue
        for x in v.get("votos") or []:
            r = linhas.get(x.get("codigoParlamentar"))
            if r is None:
                continue
            s = x.get("siglaVotoParlamentar") or ""
            r["votacoes"] += 1
            if s in PRESENTE_SF or s.startswith("Presidente"):
                r["votou"] += 1
            elif s not in AUSENTE_SEM_JUST:
                r["justificadas"] += 1
    df = pd.DataFrame(linhas.values())
    df["presenca"] = (100 * df.votou / df.votacoes.where(df.votacoes > 0)).round(1)

    def extras(r):
        """Proposições e relatorias de um senador; None no que a consulta não trouxer."""
        cod, nome = r["id"], r["nome"]
        try:
            ps = _json(f"{SENADO}/processo", {"codigoParlamentarAutor": cod, "ano": ano})
            prop = sum(1 for p in ps if (p.get("identificacao") or "").split(" ")[0] in TIPOS_PROPOSTA and _primeiro_autor(p.get("autoria"), nome))
        except Exception as e:  # noqa: BLE001
            _falhou(f"proposições do senador {cod}", e)
            prop = None
        try:
            rl = _json(f"{SENADO}/processo/relatoria", {"codigoParlamentar": cod, "tramitando": "S"})
            rel = len({x["idProcesso"] for x in rl if not x.get("dataDestituicao") and (x.get("identificacaoProcesso") or "").split(" ")[0] in TIPOS_ANDAMENTO})
        except Exception as e:  # noqa: BLE001
            _falhou(f"relatorias do senador {cod}", e)
            rel = None
        return cod, prop, rel

    with ThreadPoolExecutor(6) as ex:
        res = {c: (p, rl) for c, p, rl in ex.map(extras, df.to_dict("records"))}
    df["propostas"] = df.id.map(lambda c: res[c][0])
    df["relatorias"] = df.id.map(lambda c: res[c][1])
    df["discursos"] = df.id.map(_discursos_senado(ano, hoje)).fillna(0).astype(int)
    return df


def _discursos_senado(ano: int, hoje: date) -> pd.Series:
    """Número de discursos em plenário por código de senador no ano, lido mês a mês."""
    cont: dict[int, int] = {}
    ini = date(ano, 1, 1)
    while ini <= hoje:
        fim = min((ini.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1), hoje)
        d = _json(f"{SENADO}/plenario/lista/discursos/{ini:%Y%m%d}/{fim:%Y%m%d}")
        for s in _lista(((d.get("DiscursosSessao") or {}).get("Sessoes") or {}).get("Sessao")):
            for p in _lista((s.get("Pronunciamentos") or {}).get("Pronunciamento")):
                c = p.get("CodigoParlamentar") or (p.get("Orador") or {}).get("CodigoParlamentar")
                if c:
                    cont[int(c)] = cont.get(int(c), 0) + 1
        ini = fim + timedelta(days=1)
    return pd.Series(cont, dtype=float)


def senado_pauta(ini: date, fim: date) -> list[dict]:
    """Itens do plenário do Senado e do Congresso entre as datas, com link para cada matéria."""
    itens = []
    meses = sorted({ini.replace(day=1), fim.replace(day=1)})
    for m in meses:
        d = _json(f"{SENADO}/plenario/agenda/mes/{max(m, ini):%Y%m%d}")
        for s in _lista(((d.get("AgendaPlenario") or {}).get("Sessoes") or {}).get("Sessao")):
            if not (ini.isoformat() <= s.get("Data", "") <= fim.isoformat()):
                continue
            plen = "Congresso" if s.get("Casa") == "CN" else "Plenário"
            for mt in _lista((s.get("Materias") or {}).get("Materia")):
                ident = mt.get("DescricaoIdentificacaoMateria") or ""
                sig = mt.get("SiglaMateria") or ident.split(" ")[0]
                t = tema(mt.get("Ementa", ""))
                if not t or sig not in TIPOS_ANDAMENTO:
                    continue
                itens.append({"casa": "Senado" if s.get("Casa") != "CN" else "Congresso", "data": s["Data"], "hora": s.get("Hora", ""),
                              "orgao": "PLEN" if plen == "Plenário" else "CN", "orgao_nome": s.get("LocalSessao", ""),
                              "situacao": s.get("SituacaoSessao", ""), "item": ident, "id": mt.get("CodigoMateria"),
                              "ementa": mt.get("Ementa", ""), "tema": t, "regime": "", "relator": _relator_parecer(mt.get("Parecer", "")),
                              "link": LINK_SENADO.format(mt.get("CodigoMateria"))})
    d = _json(f"{SENADO}/comissao/agenda/{ini:%Y%m%d}/{fim:%Y%m%d}")
    for r in _lista(((d.get("AgendaReuniao") or {}).get("reunioes") or {}).get("reuniao")):
        col = r.get("colegiadoCriador") or {}
        dt = (r.get("dataInicio") or "")
        for parte in _lista(r.get("partes")):
            for it in _lista(parte.get("itens")):
                dm = it.get("doma") or {}
                if not dm:
                    continue
                t = tema(dm.get("ementa", ""), dm.get("apelido", ""))
                if not t or (dm.get("sigla") or "") not in TIPOS_ANDAMENTO:
                    continue
                rel = next((x.get("relator", {}).get("parlamentar", {}).get("nomeComCargo", "") for x in _lista(dm.get("relatorias"))), "")
                itens.append({"casa": "Senado" if col.get("siglaCasa") != "CN" else "Congresso", "data": dt[:10], "hora": dt[11:16],
                              "orgao": col.get("sigla", ""), "orgao_nome": col.get("nome", ""), "situacao": r.get("situacao", ""),
                              "item": dm.get("identificacao", ""), "id": dm.get("codigoMateria"), "ementa": dm.get("ementa", ""),
                              "apelido": dm.get("apelido", ""), "tema": t, "regime": "", "relator": rel,
                              "link": LINK_SENADO.format(dm.get("codigoMateria"))})
    return _sem_repetir(itens)


def _relator_parecer(p: str) -> str:
    m = re.search(r"Relator(?:a)?: (Senador(?:a)? [^,.;]+)", p or "")
    return m.group(1).strip() if m else ""


# ================================================================ juntando
def votacoes_tabela(vt: pd.DataFrame, sv: list[dict]) -> pd.DataFrame:
    """Junta as votações da Câmara e do Senado numa tabela só, com tema, placar e link."""
    linhas = []
    for _, r in vt.iterrows():
        ident = f"{r.proposicao_siglaTipo} {r.proposicao_numero}/{r.proposicao_ano}" if pd.notna(r.proposicao_siglaTipo) else ""
        linhas.append({"casa": "Câmara", "data": r.data, "id": r.id, "item": ident, "id_prop": r.proposicao_id if pd.notna(r.proposicao_id) else "",
                       "descricao": r.descricao, "ementa": r.proposicao_ementa if pd.notna(r.proposicao_ementa) else "",
                       "aprovada": {"1": "Sim", "0": "Não"}.get(r.aprovacao, ""), "sim": r.votosSim, "nao": r.votosNao,
                       "tema": tema(r.proposicao_ementa if pd.notna(r.proposicao_ementa) else "", r.descricao),
                       "link": LINK_CAMARA.format(r.proposicao_id) if pd.notna(r.proposicao_id) else ""})
    for v in sv:
        votos = v.get("votos") or []
        sim = sum(1 for x in votos if x.get("siglaVotoParlamentar") == "Sim") if votos else v.get("totalVotosSim")
        nao = sum(1 for x in votos if x.get("siglaVotoParlamentar") == "Não") if votos else v.get("totalVotosNao")
        linhas.append({"casa": "Senado", "data": v.get("dataSessao"), "id": v.get("codigoSessaoVotacao"), "item": v.get("identificacao", ""),
                       "id_prop": v.get("codigoMateria"), "descricao": v.get("descricaoVotacao", ""), "ementa": v.get("ementa", ""),
                       "aprovada": {"A": "Sim", "R": "Não"}.get(v.get("resultadoVotacao"), ""), "sim": sim, "nao": nao,
                       "tema": tema(v.get("ementa", ""), v.get("descricaoVotacao", "")),
                       "link": LINK_SENADO.format(v.get("codigoMateria"))})
    return pd.DataFrame(linhas).sort_values(["data", "casa"])


def propostas_andamento(vot: pd.DataFrame, pauta: list[dict], hoje: date) -> list[dict]:
    """Propostas de mercado votadas no Plenário ou pautadas nos últimos 90 dias, mais as fixadas em config/politica.json."""
    corte = (hoje - timedelta(days=DIAS_ANDAMENTO)).isoformat()
    cand: dict[tuple, dict] = {}
    for _, r in vot[(vot.data >= corte) & (vot.tema != "")].iterrows():
        if r["item"] and r["item"].split(" ")[0] in TIPOS_ANDAMENTO:
            k = (r.casa, str(r.id_prop))
            c = cand.setdefault(k, {"casa": r.casa, "id": str(r.id_prop), "item": r["item"], "ementa": r.ementa, "tema": r.tema, "link": r.link, "eventos": []})
            c["eventos"].append({"data": r.data, "passo": f"Votação no Plenário: {r.descricao}"[:300], "resultado": r.aprovada})
    for p in pauta:
        org = p.get("orgao") or ""
        decisivo = org in ORGAOS_ANDAMENTO or org.startswith(("CMMPV", "PEC", "PLP"))
        if decisivo and p["tema"] and p["item"].split(" ")[0] in TIPOS_ANDAMENTO and p.get("id"):
            casa = "Câmara" if p["casa"] == "Câmara" else "Senado"
            k = (casa, str(p["id"]))
            c = cand.setdefault(k, {"casa": casa, "id": str(p["id"]), "item": p["item"], "ementa": p["ementa"], "tema": p["tema"], "link": p["link"], "eventos": []})
            c["pautada"] = {"data": p["data"], "orgao": p["orgao"], "orgao_nome": p.get("orgao_nome", "")}
            if p.get("apelido"):
                c["apelido"] = p["apelido"]
    cfg = RAIZ / "config" / "politica.json"
    fixas = json.loads(cfg.read_text(encoding="utf-8")).get("propostas_fixas", []) if cfg.exists() else []
    for f in fixas:
        k = (f["casa"], str(f["id"]))
        cand.setdefault(k, {"casa": f["casa"], "id": str(f["id"]), "item": f.get("item", ""), "ementa": f.get("ementa", ""), "tema": f.get("tema", ""),
                            "link": (LINK_CAMARA if f["casa"] == "Câmara" else LINK_SENADO).format(f["id"]), "eventos": [], "fixa": True})
    por_item: dict[str, dict] = {}
    for c in cand.values():  # a mesma proposta nas duas Casas: fica a entrada com o andamento mais recente
        k = re.sub(r"\s*\(.*", "", c["item"]).strip()
        u = max([e["data"] for e in c["eventos"]] + [c.get("pautada", {}).get("data", "")])
        if k not in por_item or u > max([e["data"] for e in por_item[k]["eventos"]] + [por_item[k].get("pautada", {}).get("data", "")]):
            por_item[k] = c
    cand = {(c["casa"], c["id"]): c for c in por_item.values()}
    ultima = lambda c: max([e["data"] for e in c["eventos"]] + [c.get("pautada", {}).get("data", "")])  # noqa: E731
    lista = sorted(cand.values(), key=ultima, reverse=True)
    lista = sorted(lista, key=lambda c: not c.get("fixa"))[:MAX_ANDAMENTO]  # fixadas primeiro; depois as mais recentes
    for c in lista:
        try:
            if c["casa"] == "Câmara":
                tr = camara_tramitacao(c["id"])
                c["passos"] = tr
                c["situacao"] = next((t["situacao"] for t in reversed(tr) if t["situacao"]), "")
            else:
                c["passos"], c["situacao"] = _senado_passos(c["id"])
        except Exception as e:  # noqa: BLE001
            c["passos"], c["situacao"] = [], ""
            print(f"  aviso: tramitação de {c['item']}: {e}")
    return lista


def _senado_passos(cod: str, n: int = 6) -> tuple[list[dict], str]:
    """Últimos n passos de uma matéria no Senado e a situação atual."""
    ps = _json(f"{SENADO}/processo", {"codigoMateria": cod})
    if not ps:
        return [], ""
    p = ps[0]
    det = _json(f"{SENADO}/processo/{p['id']}")
    inf = []
    for a in _lista(det.get("autuacoes")):
        for i in _lista(a.get("informesLegislativos")):
            inf.append({"data": (i.get("data") or "")[:10], "orgao": (i.get("colegiado") or {}).get("sigla", "") if isinstance(i.get("colegiado"), dict) else i.get("siglaColegiado", ""),
                        "passo": re.sub(r"\s+", " ", i.get("descricao") or i.get("texto") or "").strip()[:240], "situacao": "", "despacho": ""})
    inf = sorted(inf, key=lambda x: x["data"])[-n:]
    return inf, p.get("situacaoAtual", "") or ""


def noticias() -> pd.DataFrame:
    """Manchetes de política dos feeds, sem repetição e com o tema de cada uma. Avisa os feeds que falharam."""
    linhas, erros = [], []
    for fonte, url in FEEDS.items():
        try:
            r = requests.get(url, headers=CAB_RSS, timeout=60)
            r.raise_for_status()
            raiz = ET.fromstring(r.content)
        except Exception as e:  # noqa: BLE001
            erros.append(f"{fonte}: {str(e)[:80]}")
            continue
        A = "{http://www.w3.org/2005/Atom}"
        itens = list(raiz.iter("item")) or list(raiz.iter(A + "entry"))  # RSS ou Atom
        for it in itens[:MAX_POR_FEED]:
            tit = re.sub(r"\s+", " ", it.findtext("title") or it.findtext(A + "title") or "").strip()
            link = (it.findtext("link") or "").strip() or ((it.find(A + "link") is not None and it.find(A + "link").get("href")) or "")
            link = re.sub(r"^https?://redir\.folha\.com\.br/\S*?\*(https?://)", r"\1", link)  # Folha: tira o redirecionamento
            try:
                dt = parsedate_to_datetime(it.findtext("pubDate")).astimezone(BR)
            except Exception:  # noqa: BLE001
                try:
                    dt = datetime.fromisoformat((it.findtext(A + "updated") or it.findtext(A + "published") or "").replace("Z", "+00:00")).astimezone(BR)
                except (ValueError, TypeError) as e:  # notícia sem data legível: entra com a hora da leitura
                    _falhou(f"data da notícia de {fonte}", e)
                    dt = datetime.now(BR)
            if not tit or not re.match(r"https?://", link):  # só links web (nada de javascript: ou data: vindo do feed)
                continue
            linhas.append({"data": dt.strftime("%Y-%m-%d"), "hora": dt.strftime("%H:%M"), "fonte": fonte, "titulo": tit, "link": link,
                           "tema": tema_noticia(tit)})
    c = PASTA / "noticias.csv"
    novo = pd.DataFrame(linhas, columns=["data", "hora", "fonte", "titulo", "link", "tema"])
    if c.exists():
        novo = pd.concat([pd.read_csv(c, dtype=str).fillna(""), novo])
    novo = novo.drop_duplicates("link", keep="first").sort_values(["data", "hora"])
    novo = novo[novo.data >= (date.today() - timedelta(days=60)).isoformat()]
    novo.to_csv(c, index=False)
    print(f"  Notícias de política: {len(linhas)} lidas, {len(novo)} guardadas" + (f"; falhas: {erros}" if erros else ""))
    return novo


def atualizar(hoje: date | None = None) -> int:
    """Rotina da página Política: votações, atuação (uma vez por dia), pauta, propostas e notícias. A parte que falhar mantém o que já havia."""
    PASTA.mkdir(parents=True, exist_ok=True)
    hoje = hoje or datetime.now(BR).date()
    ano = hoje.year if hoje.month > 1 or hoje.day > 15 else hoje.year - 1   # começo de janeiro: ainda vale o ano anterior
    ini_p = _segunda(hoje)
    fim_p = ini_p + timedelta(days=DIAS_PAUTA)
    anterior = json.loads((PASTA / "resumo.json").read_text(encoding="utf-8")) if (PASTA / "resumo.json").exists() else {}
    erros, resumo = 0, {**anterior, "atualizado": datetime.now(BR).strftime("%Y-%m-%d %H:%M"), "ano": ano}
    # a atuação (centenas de consultas por parlamentar) roda uma vez por dia; a segunda coleta da noite só refaz pauta e votações
    atuacao_hoje = anterior.get("atuacao_em") == hoje.isoformat() and (PASTA / "atuacao_camara.csv").exists()

    def passo(nome, f):
        nonlocal erros
        try:
            return f()
        except Exception as e:  # noqa: BLE001
            erros += 1
            print(f"  ERRO {nome}: {e}")
            return None

    cv = passo("Câmara: votações", lambda: camara_votacoes(ano))
    sv = passo("Senado: votações", lambda: senado_votacoes(ano, hoje))
    pauta = (passo("Câmara: pauta", lambda: camara_pauta(ini_p, fim_p)) or []) + (passo("Senado: pauta", lambda: senado_pauta(ini_p, fim_p)) or [])
    pauta = sorted(pauta, key=lambda x: (x["data"], x["hora"], x["casa"]))
    if pauta or not (PASTA / "pauta.json").exists():
        (PASTA / "pauta.json").write_text(json.dumps({"inicio": ini_p.isoformat(), "fim": fim_p.isoformat(), "itens": pauta}, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"  Pauta {ini_p}–{fim_p}: {len(pauta)} itens")
    vot = None
    if cv is not None and sv is not None:
        vot = votacoes_tabela(cv[0], sv)
        vot.to_csv(PASTA / "votacoes.csv", index=False)
        resumo["votacoes_camara"], resumo["votacoes_senado"] = int(len(cv[0])), int(len(sv))
        print(f"  Votações nominais no Plenário em {ano}: Câmara {len(cv[0])}, Senado {len(sv)}")
    if vot is not None:
        pa = passo("Propostas em andamento", lambda: propostas_andamento(vot, pauta, hoje))
        if pa is not None:
            (PASTA / "propostas.json").write_text(json.dumps(pa, ensure_ascii=False, indent=0, default=str), encoding="utf-8")
            print(f"  Propostas em andamento: {len(pa)}")
    if cv is not None and not atuacao_hoje:
        ac = passo("Câmara: atuação", lambda: camara_atuacao(ano, cv[0], cv[1], hoje))
        if ac is not None:
            ac.to_csv(PASTA / "atuacao_camara.csv", index=False)
            print(f"  Atuação na Câmara: {len(ac)} deputados em exercício")
    if sv is not None and not atuacao_hoje:
        asf = passo("Senado: atuação", lambda: senado_atuacao(ano, sv, hoje))
        if asf is not None:
            asf.to_csv(PASTA / "atuacao_senado.csv", index=False)
            print(f"  Atuação no Senado: {len(asf)} senadores em exercício")
            resumo["atuacao_em"] = hoje.isoformat()
    passo("Notícias", noticias)
    (PASTA / "resumo.json").write_text(json.dumps(resumo, ensure_ascii=False), encoding="utf-8")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
