"""Catálogo das séries (config/catalogo/series.json): todo arquivo de dados está catalogado, com os campos obrigatórios."""
import json
import sys
from datetime import date

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import catalogo_series  # noqa: E402

CAT = json.loads((RAIZ / "config" / "catalogo" / "series.json").read_text(encoding="utf-8"))["series"]
CAMPOS = ["arquivo", "nome", "fonte", "tipo", "unidade", "frequencia", "revisoes"]
TIPOS = {"realizado", "expectativa", "estimativa", "projeção", "cenário", "calculado", "cadastro", "texto", "calendário",
         "registro", "realizado e projeção", "expectativa e realizado"}


def _arquivos():
    fs = list((RAIZ / "dados").rglob("*.csv")) + list((RAIZ / "data").glob("*.csv"))
    return {str(f.relative_to(RAIZ)) for f in fs if "barras_1min" not in f.parts}


def test_todo_arquivo_esta_no_catalogo():
    faltam = _arquivos() - {s["arquivo"] for s in CAT}
    assert not faltam, f"arquivos sem ficha no catálogo: {sorted(faltam)}"


def test_catalogo_aponta_para_arquivos_que_existem():
    for s in CAT:
        assert (RAIZ / s["arquivo"]).exists(), s["arquivo"]


def test_campos_obrigatorios():
    for s in CAT:
        for c in CAMPOS:
            assert s.get(c), f"{s['arquivo']}: falta {c}"
        assert s["tipo"] in TIPOS, f"{s['arquivo']}: tipo {s['tipo']}"
        assert isinstance(s["exportacao_liberada"], bool)
        if s.get("coletor"):
            assert (RAIZ / s["coletor"]).exists(), f"{s['arquivo']}: coletor {s['coletor']} não existe"


def test_fontes_restritas_nao_liberam_exportacao():
    """B3, ANBIMA, Yahoo e FRED não permitem redistribuição livre (ver documentacao/FONTES.md)."""
    for s in CAT:
        if any(k in s["fonte"] for k in ("B3", "ANBIMA", "Yahoo", "FRED", "Nasdaq", "JP Morgan")):
            assert not s["exportacao_liberada"], s["arquivo"]


def test_situacao_calculada_sem_alterar_dados():
    antes = {f: (RAIZ / f).stat().st_mtime for f in _arquivos()}
    sit = catalogo_series.situacao(date(2026, 12, 14))
    assert len(sit) == len(CAT)
    assert all(x["situacao"] for x in sit)
    assert antes == {f: (RAIZ / f).stat().st_mtime for f in _arquivos()}


def test_previa_fixa_nao_conta_como_sem_coleta():
    """Arquivo salvo uma vez, cuja série viva vem de outro coletor, não aparece como 'sem coleta automática'."""
    sit = {x["arquivo"]: x["situacao"] for x in catalogo_series.situacao()}
    assert sit["dados/macro/agregados_monetarios.csv"] == "histórico importado"
