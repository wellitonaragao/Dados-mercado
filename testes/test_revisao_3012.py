"""Mudanças de 30/12/2026: código comum fora das páginas, patrimônio dos fundos pela mediana."""
import re
import sys

import pandas as pd
from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import gerar_painel as gp  # noqa: E402
import macro_painel as mp  # noqa: E402


def test_separar_tira_o_comum_da_pagina(tmp_path):
    modelo = (RAIZ / "scripts" / "painel_modelo.html").read_text(encoding="utf-8")
    pagina = gp.separar(modelo, tmp_path, {"a": "</script>"})
    assert len(pagina) < 60_000 and "<style>" not in pagina
    assert pagina.count("/*__DADOS__*/") == 1 and pagina.count("/*__QUANTLAB__*/") == 1
    for nome in ("estilo.css", "catalogo.js", "site.js"):
        assert re.search(rf"vendor/{re.escape(nome)}\?v=[0-9a-f]{{10}}", pagina), nome
    assert "/*__" not in (tmp_path / "site.js").read_text(encoding="utf-8")
    assert "</script>" not in (tmp_path / "catalogo.js").read_text(encoding="utf-8")


def test_patrimonio_dos_fundos_ignora_salto_de_um_dia(monkeypatch):
    dias = pd.bdate_range("2025-06-02", "2025-06-30").strftime("%Y-%m-%d")
    f = pd.DataFrame({"data": dias, "grupo": "Renda fixa", "captacao": 0.0, "resgate": 0.0, "liquida": 0.0, "pl": 4_200_000.0, "fundos": 9000})
    f.loc[f.index[-1], "pl"] = 4_550_000.0
    monkeypatch.setattr(mp, "ler", lambda nome: f)
    t = mp.fluxo_fundos()
    assert dict(zip(t["colunas"], t["linhas"][0]))["pl"] == 4.2
