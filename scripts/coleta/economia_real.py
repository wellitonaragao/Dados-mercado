"""Coleta da etapa 06 (economia real): inflação por grupos, atividade, mercado de trabalho e nowcasts.

Fontes, todas públicas e gratuitas, testadas pela rede em 14/12/2026 (testes/sondas da etapa 06):
- IBGE, SIDRA: IPCA por grupo com variação e peso (tabelas 1419 e 7060), IPP da indústria geral (6904),
  PIB trimestral dessazonalizado e interanual por componente (5932), comércio varejista ampliado (8881),
  PNAD Contínua: subutilização composta (6438), participação (6461), informalidade (8529) e massa real (6392).
- Banco Central, SGS: índice de confiança do consumidor da Fecomercio SP (4393; conferido em 14/12/2026 contra a série
  FCESP12_IIC12 do Ipeadata, valores idênticos) e concessões de crédito dessazonalizadas (24439 total, 24440 pessoas
  jurídicas, 24441 pessoas físicas). Nomes conferidos no portal de dados abertos do BC.
- Ipeadata (API OData pública): confiança do empresário industrial (ICEI, CNI), intenção de consumo das famílias (ICF)
  e confiança do empresário do comércio (ICEC), ambos da CNC, e confiança da construção (FGV IBRE). Republicação
  autorizada pelo dono do site em 14/12/2026, com crédito a cada instituição; o arquivo não fica liberado para exportação.
- ANP, dados abertos: vendas mensais de combustíveis pelas distribuidoras, por estado e produto (m³), somadas para o Brasil.
- ONS, dados abertos: carga de energia diária por subsistema (CARGA_ENERGIA_{ano}.csv), somada para o SIN.
- MDIC, Comex Stat (API pública): exportações e importações mensais de bens, valor FOB em US$.

O que já existe em dados/macro (IPCA, núcleos, difusão, IBC-Br, PIM, PMC, PMS, desocupação, Caged, Focus) não é
coletado de novo: o módulo scripts/contas/economia_painel.py lê esses arquivos.

Cada fonte grava seu CSV em dados/economia/. Uma fonte com problema não apaga o arquivo antigo nem derruba as outras.
Nenhum dado ausente vira zero: o mês ou trimestre fica fora do arquivo. Revisões ficam no histórico do git.
Ao fim, os nowcasts do mês e do trimestre correntes são acrescentados a dados/economia/nowcasts.csv (só quando mudam).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import io
import re
import time
from datetime import date

import pandas as pd
import requests

from comum import hoje_brasilia  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
PASTA = RAIZ / "dados" / "economia"
CAB = {"User-Agent": "Mozilla/5.0 (dados-mercado; +https://github.com/wellitonaragao/Dados-mercado)"}
SIDRA = "https://apisidra.ibge.gov.br/values"

# IPCA, classificação 315: índice geral e os nove grupos (códigos conferidos na tabela 7060)
GRUPOS_IPCA = {7169: "Índice geral", 7170: "Alimentação e bebidas", 7445: "Habitação", 7486: "Artigos de residência",
               7558: "Vestuário", 7625: "Transportes", 7660: "Saúde e cuidados pessoais", 7712: "Despesas pessoais",
               7766: "Educação", 7786: "Comunicação"}
# PIB, classificação 11255 (tabela 5932)
COMPONENTES_PIB = {90707: "PIB", 93404: "Consumo das famílias", 93405: "Consumo do governo", 93406: "Investimento (FBCF)",
                   93407: "Exportações", 93408: "Importações", 90687: "Agropecuária", 90691: "Indústria", 90696: "Serviços"}
SGS_EXTRA = {4393: "Índice de Confiança do Consumidor – Fecomercio SP", 24439: "Concessões de crédito dessazonalizadas – total (R$ milhões)",
             24440: "Concessões de crédito dessazonalizadas – pessoas jurídicas (R$ milhões)",
             24441: "Concessões de crédito dessazonalizadas – pessoas físicas (R$ milhões)"}


# ---------------------------------------------------------------- utilidades
def _get(url: str, tentativas: int = 4, json_ok: bool = False, timeout=(20, 180), **kw) -> requests.Response:
    """GET com novas tentativas. Com json_ok, só aceita resposta que seja JSON (o BCB às vezes responde 200 com página de erro)."""
    motivo = "sem resposta"
    for i in range(tentativas):
        try:
            r = requests.get(url, headers=CAB, timeout=timeout, **kw)
            if r.status_code == 200:
                if not json_ok:
                    return r
                try:
                    r.json()
                    return r
                except ValueError:
                    motivo = f"resposta não é JSON ({r.headers.get('Content-Type', '?')})"
            else:
                motivo = f"HTTP {r.status_code}"
                if r.status_code == 404:
                    break
        except requests.RequestException as e:
            motivo = type(e).__name__
        time.sleep(6 * (i + 1))
    raise RuntimeError(f"falha ao acessar {url} ({motivo})")


def ler_sidra(js: list[dict]) -> pd.DataFrame:
    """Converte a resposta da API do SIDRA em colunas periodo, variavel, categoria, categoria_nome e valor.

    A posição das dimensões (D1C, D2C...) muda de tabela para tabela; a primeira linha da resposta diz o que é cada uma.
    Valores que o IBGE marca como ausentes ("-", "...", "X") viram NaN e são descartados por quem chama.
    """
    if not js or len(js) < 2:
        return pd.DataFrame(columns=["periodo", "variavel", "categoria", "categoria_nome", "valor"])
    cab = js[0]
    per = var = cat = None
    for k, v in cab.items():
        if not k.endswith("C") or not k.startswith("D"):
            continue
        if v.startswith(("Mês", "Trimestre")):
            per = k
        elif v.startswith("Variável"):
            var = k
        elif not v.startswith(("Brasil", "Nível", "Unidade")):
            cat = k
    df = pd.DataFrame(js[1:])
    return pd.DataFrame({"periodo": df[per].astype(str), "variavel": df[var].astype(str) if var else "",
                         "categoria": df[cat].astype(str) if cat else "", "categoria_nome": df[cat[:-1] + "N"] if cat else "",
                         "valor": pd.to_numeric(df["V"], errors="coerce")})


def data_mensal(p: str) -> str:
    return f"{p[:4]}-{p[4:6]}-01"


def data_trimestral(p: str) -> str:
    """Código de trimestre do SIDRA (AAAA0T) → primeiro dia do último mês do trimestre."""
    return f"{p[:4]}-{int(p[4:]) * 3:02d}-01"


def _sidra(caminho: str) -> pd.DataFrame:
    return ler_sidra(_get(f"{SIDRA}/{caminho}").json())


def revisoes(nome: str, antigo: pd.DataFrame, novo: pd.DataFrame, chaves: list[str], hoje: str) -> pd.DataFrame:
    """Linhas já gravadas cujo valor a fonte mudou: uma linha por chave e coluna, com o valor antigo e o novo."""
    if antigo.empty or novo.empty:
        return pd.DataFrame()
    cols = [c for c in novo.columns if c not in chaves and c in antigo.columns]
    a = antigo.astype({c: str for c in chaves}).set_index(chaves)
    n = novo.astype({c: str for c in chaves}).set_index(chaves)
    comuns = a.index.intersection(n.index)
    linhas = []
    for c in cols:
        va = pd.to_numeric(a.loc[comuns, c], errors="coerce")
        vn = pd.to_numeric(n.loc[comuns, c], errors="coerce")
        dif = (va - vn).abs() > 1e-9
        for k in comuns[dif.values]:
            k = k if isinstance(k, tuple) else (k,)
            linhas.append({"data_coleta": hoje, "arquivo": nome, "chave": "|".join(k), "coluna": c,
                           "valor_anterior": va.loc[k if len(k) > 1 else k[0]], "valor_novo": vn.loc[k if len(k) > 1 else k[0]]})
    return pd.DataFrame(linhas)


def _gravar(nome: str, df: pd.DataFrame, chaves: list[str], registrar: bool = True) -> None:
    """Grava trocando as linhas com as mesmas chaves; linhas antigas que a fonte não mandou de novo ficam.

    Quando a fonte revisa um valor já gravado, o valor anterior vai para dados/economia/revisoes.csv antes de ser trocado,
    para que as versões antigas não se percam (PIB, PNAD e séries dessazonalizadas são revisados com frequência)."""
    caminho = PASTA / nome
    PASTA.mkdir(parents=True, exist_ok=True)
    df = df.dropna(subset=[c for c in df.columns if c in ("valor",)])
    if caminho.exists():
        antigo = pd.read_csv(caminho, dtype=str)
        rev = revisoes(nome, antigo, df, chaves, hoje_brasilia().isoformat()) if registrar else pd.DataFrame()
        if not rev.empty:
            arq_rev = PASTA / "revisoes.csv"
            rev.to_csv(arq_rev, mode="a", header=not arq_rev.exists(), index=False)
            print(f"  {nome}: {len(rev)} valores revisados pela fonte (ver dados/economia/revisoes.csv)")
        novas = set(map(tuple, df[chaves].astype(str).values))
        antigo = antigo[[tuple(x) not in novas for x in antigo[chaves].values]]
        df = pd.concat([antigo, df.astype({c: str for c in chaves})], ignore_index=True)
    df = df.drop_duplicates(chaves, keep="last").sort_values(chaves)
    df.to_csv(caminho, index=False)


# ---------------------------------------------------------------- inflação
def ipca_grupos() -> None:
    """IPCA por grupo (variação e peso) do IBGE em ipca_grupos.csv; duas tabelas do SIDRA cobrem 2012-2019 e desde 2020."""
    cats = ",".join(map(str, GRUPOS_IPCA))
    partes = []
    for tabela in (1419, 7060):  # 1419: jan/2012 a dez/2019; 7060: desde jan/2020 (mesma estrutura de grupos)
        try:
            partes.append(_sidra(f"t/{tabela}/n1/all/v/63,66/p/all/c315/{cats}"))
        except Exception as e:  # noqa: BLE001
            print(f"  aviso: IPCA por grupo, tabela {tabela}: {e}")
    if not partes:
        raise RuntimeError("nenhuma tabela do IPCA por grupo respondeu")
    df = pd.concat(partes).dropna(subset=["valor"])
    df = df[df.categoria.astype(int).isin(GRUPOS_IPCA)]
    largo = df.pivot_table(index=["periodo", "categoria"], columns="variavel", values="valor", aggfunc="last").reset_index()
    out = pd.DataFrame({"data": largo.periodo.map(data_mensal), "grupo": largo.categoria.astype(int).map(GRUPOS_IPCA),
                        "variacao_mes": largo.get("63"), "peso": largo.get("66")})
    out = out.dropna(subset=["variacao_mes"])
    _gravar("ipca_grupos.csv", out, ["data", "grupo"])
    print(f"  IPCA por grupo: {out.data.nunique()} meses")


def ipp() -> None:
    df = _sidra("t/6904/n1/all/v/1396,1394/p/all/c543/33586").dropna(subset=["valor"])
    largo = df.pivot_table(index="periodo", columns="variavel", values="valor", aggfunc="last").reset_index()
    out = pd.DataFrame({"data": largo.periodo.map(data_mensal), "variacao_mes": largo.get("1396"), "variacao_12m": largo.get("1394")})
    _gravar("ipp.csv", out.dropna(subset=["variacao_mes"]), ["data"])
    print(f"  IPP: {len(out)} meses")


# ---------------------------------------------------------------- atividade
def pib_componentes() -> None:
    cats = ",".join(map(str, COMPONENTES_PIB))
    df = _sidra(f"t/5932/n1/all/v/6564,6561/p/all/c11255/{cats}").dropna(subset=["valor"])
    largo = df.pivot_table(index=["periodo", "categoria"], columns="variavel", values="valor", aggfunc="last").reset_index()
    out = pd.DataFrame({"data": largo.periodo.map(data_trimestral), "trimestre": largo.periodo,
                        "componente": largo.categoria.astype(int).map(COMPONENTES_PIB),
                        "var_tri_sa": largo.get("6564"), "var_interanual": largo.get("6561")})
    _gravar("pib_trimestral.csv", out, ["data", "componente"])
    print(f"  PIB trimestral: {out.trimestre.nunique()} trimestres")


def _ons_ano(ano: int) -> pd.DataFrame:
    r = _get(f"https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/carga_energia_di/CARGA_ENERGIA_{ano}.csv")
    df = pd.read_csv(io.StringIO(r.content.decode("utf-8", "replace")), sep=";")
    return df


def carga_mensal(df: pd.DataFrame) -> pd.DataFrame:
    """Carga diária por subsistema → carga média mensal do SIN (MWmed) e número de dias com os quatro subsistemas."""
    df = df.copy()
    df["dia"] = pd.to_datetime(df.din_instante).dt.strftime("%Y-%m-%d")
    df["val"] = pd.to_numeric(df.val_cargaenergiamwmed, errors="coerce")
    dia = df.dropna(subset=["val"]).groupby("dia").agg(n=("id_subsistema", "nunique"), carga=("val", "sum")).reset_index()
    dia = dia[dia.n == 4]  # só dias com os quatro subsistemas; um dia incompleto não entra na média
    dia["data"] = dia.dia.str[:7] + "-01"
    return dia.groupby("data").agg(carga_mwmed=("carga", "mean"), dias=("dia", "count")).reset_index()


def energia() -> None:
    """Carga média de energia do SIN (ONS, MW médios) por mês em energia_carga.csv; depois da 1ª vez, só relê os anos recentes."""
    caminho = PASTA / "energia_carga.csv"
    hoje = hoje_brasilia()
    anos = range(2000, hoje.year + 1) if not caminho.exists() else sorted({hoje.year, (hoje.replace(day=1) - pd.Timedelta(days=1)).year})
    partes = []
    for a in anos:
        try:
            partes.append(carga_mensal(_ons_ano(a)))
        except Exception as e:  # noqa: BLE001
            print(f"  aviso: ONS {a}: {e}")
    if not partes:
        raise RuntimeError("ONS sem resposta")
    out = pd.concat(partes)
    out["carga_mwmed"] = out.carga_mwmed.round(1)
    _gravar("energia_carga.csv", out, ["data"], registrar=False)  # o mês corrente cresce dia a dia; não é revisão
    print(f"  Carga de energia (ONS): {len(out)} meses atualizados")


def _comex(fluxo: str, ano: int) -> pd.DataFrame:
    """Exportação ou importação mensal de um ano (US$ FOB) no Comex Stat do MDIC. Erro depois de 4 tentativas."""
    for i in range(4):
        try:
            r = requests.post("https://api-comexstat.mdic.gov.br/general", headers={**CAB, "Content-Type": "application/json"}, timeout=120,
                              json={"flow": fluxo, "monthDetail": True, "period": {"from": f"{ano}-01", "to": f"{ano}-12"}, "metrics": ["metricFOB"]})
            if r.status_code == 200:
                lista = r.json()["data"]["list"]
                return pd.DataFrame({"data": [f"{x['year']}-{int(x['monthNumber']):02d}-01" for x in lista],
                                     "fluxo": fluxo, "fob_usd": [float(x["metricFOB"]) for x in lista]})
        except (requests.RequestException, KeyError, ValueError):
            pass
        time.sleep(10 * (i + 1))
    raise RuntimeError(f"Comex Stat sem resposta ({fluxo} {ano})")


def comercio_exterior() -> None:
    caminho = PASTA / "comex.csv"
    hoje = hoje_brasilia()
    anos = range(1997, hoje.year + 1) if not caminho.exists() else range(hoje.year - 1, hoje.year + 1)
    partes = [_comex(f, a) for a in anos for f in ("export", "import")]
    out = pd.concat(partes)
    _gravar("comex.csv", out, ["data", "fluxo"])
    print(f"  Comex Stat: {out.data.nunique()} meses atualizados")


def sgs_extra() -> None:
    """Séries curtas do SGS baixadas inteiras a cada coleta (as dessazonalizadas são revisadas por inteiro)."""
    partes = []
    for cod, nome in SGS_EXTRA.items():
        try:
            dados = []
            for ini in range(1990, date.today().year + 1, 10):  # o BCB limita cada consulta a 10 anos
                fim = min(date.today(), date(ini + 9, 12, 31))
                try:
                    dados += _get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{cod}/dados?formato=json"
                                  f"&dataInicial=01/01/{ini}&dataFinal={fim:%d/%m/%Y}", tentativas=3, json_ok=True).json()
                except RuntimeError as e:  # janela antes do início da série responde erro; segue para a próxima
                    if "HTTP 404" not in str(e):
                        print(f"  SGS {cod} {ini}-{fim.year}: {e}")
        except Exception as e:  # noqa: BLE001
            print(f"  aviso: SGS {cod}: {e}")
            continue
        df = pd.DataFrame(dados)
        if df.empty:
            continue
        partes.append(pd.DataFrame({"codigo": cod, "serie": nome, "data": pd.to_datetime(df.data, format="%d/%m/%Y").dt.strftime("%Y-%m-%d"),
                                    "valor": pd.to_numeric(df.valor, errors="coerce")}))
    if not partes:
        raise RuntimeError("SGS sem resposta")
    out = pd.concat(partes).dropna(subset=["valor"])
    _gravar("sgs_extra.csv", out, ["codigo", "data"])
    print(f"  SGS (confiança e concessões): {len(out)} linhas")


# ---------------------------------------------------------------- confiança (Ipeadata) e combustíveis (ANP)
IPEA = "http://www.ipeadata.gov.br/api/odata4/"
# códigos conferidos na lista de metadados do Ipeadata em 14/12/2026 (sondagem testes/sondas da etapa 06, pacote confiança)
CONFIANCA = {"CNI12_ICEIGER12": ("icei", "ICEI – confiança do empresário industrial, geral", "CNI"),
             "CNI12_ICEICA12": ("icei_atual", "ICEI – condições atuais", "CNI"),
             "CNI12_ICEIEXP12": ("icei_expectativas", "ICEI – expectativas", "CNI"),
             "CNC12_ICFAJ12": ("icf", "ICF – intenção de consumo das famílias, com ajuste sazonal", "CNC"),
             "CNC12_ICECAJ12": ("icec", "ICEC – confiança do empresário do comércio, com ajuste sazonal", "CNC"),
             "FGV12_ICSTCA12": ("icst", "Confiança da construção, com ajuste sazonal", "FGV IBRE")}


def confianca() -> None:
    """Quando o Ipeadata não aceita conexão, desiste dos demais índices na mesma coleta (antes, cada índice esperava
    até 12 minutos e a coleta inteira estourava o limite de 75 minutos). O arquivo guardado fica como está."""
    partes = []
    for cod, (chave, nome, fonte) in CONFIANCA.items():
        try:
            v = _get(f"{IPEA}ValoresSerie(SERCODIGO='{cod}')", tentativas=2, json_ok=True, timeout=(15, 120)).json().get("value", [])
        except Exception as e:  # noqa: BLE001
            print(f"  aviso: Ipeadata {cod}: {e}")
            if "Timeout" in str(e) or "ConnectionError" in str(e):
                print("  aviso: Ipeadata sem conexão; os demais índices de confiança ficam para a próxima coleta")
                break
            continue
        d = pd.DataFrame(v)
        if d.empty:
            continue
        partes.append(pd.DataFrame({"indicador": chave, "serie": nome, "fonte": fonte, "codigo_ipeadata": cod,
                                    "data": d.VALDATA.str[:7] + "-01", "valor": pd.to_numeric(d.VALVALOR, errors="coerce").round(2)}))
        time.sleep(1)
    if not partes:
        raise RuntimeError("Ipeadata sem resposta")
    out = pd.concat(partes).dropna(subset=["valor"])
    _gravar("confianca.csv", out, ["indicador", "data"])
    print(f"  Confiança (Ipeadata): {out.indicador.nunique()} índices, até {out.data.max()[:7]}")


ANP_PAGINA = "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/vendas-de-derivados-de-petroleo-e-biocombustiveis"
ANP_ARQUIVO = ("https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/vdpb/vendas-derivados-petroleo-e-etanol/"
               "vendas-combustiveis-m3-1990-2025.csv")
MESES_ANP = {m: i for i, m in enumerate(["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"], 1)}
PRODUTOS_ANP = {"ÓLEO DIESEL": "diesel", "GASOLINA C": "gasolina_c", "ETANOL HIDRATADO": "etanol_hidratado", "GLP": "glp",
                "QUEROSENE DE AVIAÇÃO": "qav", "ÓLEO COMBUSTÍVEL": "oleo_combustivel"}


def anp_brasil(txt: str) -> pd.DataFrame:
    """Arquivo da ANP (ANO;MÊS;GRANDE REGIÃO;UNIDADE DA FEDERAÇÃO;PRODUTO;VENDAS, decimal com vírgula) → total do Brasil por mês e produto.

    Um mês só entra se trouxer as 27 unidades da federação para o produto: um mês parcial somaria menos e pareceria queda."""
    d = pd.read_csv(io.StringIO(txt), sep=";", dtype=str)
    d.columns = [c.strip().upper() for c in d.columns]
    d["vendas"] = pd.to_numeric(d.VENDAS.str.replace(".", "", regex=False).str.replace(",", ".", regex=False), errors="coerce")
    d["produto"] = d.PRODUTO.str.strip().map(PRODUTOS_ANP)
    d["data"] = d.ANO.str.strip() + "-" + d["MÊS"].str.strip().map(MESES_ANP).map("{:02d}".format) + "-01"
    d = d.dropna(subset=["produto", "vendas"])
    g = d.groupby(["data", "produto"]).agg(vendas_m3=("vendas", "sum"), ufs=("UNIDADE DA FEDERAÇÃO", "nunique")).reset_index()
    g = g[g.ufs == 27]
    return g[["data", "produto", "vendas_m3"]].assign(vendas_m3=lambda x: x.vendas_m3.round(1))


def anp() -> None:
    """Vendas de combustíveis no Brasil (m³ por mês e produto) da ANP em anp_vendas.csv; procura o link atual na página."""
    url = ANP_ARQUIVO
    try:  # o nome do arquivo muda quando a ANP fecha um ano; procura o link atual na página
        achados = re.findall(r'href="([^"]*vendas-derivados-petroleo-e-etanol/vendas-combustiveis-m3-[^"]+\.csv)"', _get(ANP_PAGINA).text)
        if achados:
            url = sorted(set(achados))[-1]
    except Exception as e:  # noqa: BLE001
        print(f"  aviso: página da ANP: {e}; usando o endereço conhecido")
    out = anp_brasil(_get(url).content.decode("utf-8-sig"))
    if out.empty:
        raise RuntimeError("arquivo da ANP sem linhas reconhecidas")
    _gravar("anp_vendas.csv", out.rename(columns={"vendas_m3": "valor"}), ["data", "produto"])
    print(f"  ANP: vendas de {out.produto.nunique()} combustíveis até {out.data.max()[:7]}")


# ---------------------------------------------------------------- trabalho
def pnad() -> None:
    """Subutilização, massa de renda, participação e informalidade da PNAD Contínua (IBGE) em pnad.csv."""
    linhas = []
    # subutilização composta = (desocupados + subocupados por insuficiência de horas + força de trabalho potencial) ÷ força ampliada
    df = _sidra("t/6438/n1/all/v/1641/p/all/c604/40286,40287").dropna(subset=["valor"])
    lg = df.pivot_table(index="periodo", columns="categoria", values="valor", aggfunc="last").dropna()
    for p, r in lg.iterrows():
        linhas.append({"data": data_mensal(p), "indicador": "subutilizacao", "frequencia": "trimestre móvel", "valor": round(100 * r["40286"] / r["40287"], 2)})
    for nome, cam, freq in (("massa_real", "t/6392/n1/all/v/6293/p/all", "trimestre móvel"),
                            ("participacao", "t/6461/n1/all/v/4096/p/all", "trimestral"),
                            ("informalidade", "t/8529/n1/all/v/12466/p/all", "trimestral")):
        try:
            d = _sidra(cam).dropna(subset=["valor"])
        except Exception as e:  # noqa: BLE001
            print(f"  aviso: PNAD {nome}: {e}")
            continue
        conv = data_mensal if freq == "trimestre móvel" else data_trimestral
        linhas += [{"data": conv(p), "indicador": nome, "frequencia": freq, "valor": v} for p, v in zip(d.periodo, d.valor)]
    out = pd.DataFrame(linhas)
    _gravar("pnad.csv", out, ["data", "indicador"])
    print(f"  PNAD: {len(out)} linhas")


def varejo_ampliado() -> None:
    d = _sidra("t/8881/n1/all/v/7170/p/all/c11046/56736").dropna(subset=["valor"])
    out = pd.DataFrame({"data": d.periodo.map(data_mensal), "indice_sa": d.valor})
    _gravar("varejo_ampliado.csv", out, ["data"])
    print(f"  Varejo ampliado: {len(out)} meses")


# ---------------------------------------------------------------- nowcasts guardados
def guardar_nowcasts() -> None:
    import economia_painel
    economia_painel.guardar_nowcasts(hoje_brasilia())


def atualizar() -> int:
    """Coleta todas as fontes da página Economia real; a que falhar mantém o arquivo antigo. Devolve o número de erros."""
    PASTA.mkdir(parents=True, exist_ok=True)
    erros = 0
    for nome, f in (("IPCA por grupo (IBGE)", ipca_grupos), ("IPP (IBGE)", ipp), ("PIB trimestral (IBGE)", pib_componentes),
                    ("Varejo ampliado (IBGE)", varejo_ampliado), ("PNAD Contínua (IBGE)", pnad), ("Carga de energia (ONS)", energia),
                    ("Comércio exterior (Comex Stat)", comercio_exterior), ("Confiança e concessões (SGS)", sgs_extra),
                    ("Confiança de empresas e famílias (Ipeadata)", confianca), ("Vendas de combustíveis (ANP)", anp),
                    ("Nowcasts", guardar_nowcasts)):
        try:
            f()
        except Exception as e:  # o arquivo antigo continua valendo
            erros += 1
            print(f"  ERRO {nome}: {e}")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar() else 0)
