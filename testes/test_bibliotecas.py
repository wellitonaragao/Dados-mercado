"""D3 e Lucide no próprio site (scripts/bibliotecas.py)."""
import base64
import hashlib
import io
import json
import re
import shutil
import sys
import tarfile
from datetime import datetime, timezone

import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
import bibliotecas as bib  # noqa: E402

AGORA = datetime(2026, 12, 28, tzinfo=timezone.utc)


def _meta(**versoes):
    return {"versions": {v.replace("_", ".")[1:]: {} for v in versoes}, "time": {v.replace("_", ".")[1:]: d + "T00:00:00.000Z" for v, d in versoes.items()}}


def test_escolhe_a_mais_nova_com_idade_minima():
    meta = _meta(v1_2_0="2026-01-01", v1_10_0="2026-12-01", v1_11_0="2026-12-20", v2_0_0="2026-11-01")
    assert bib.escolher(meta, "1.2.0", False, AGORA) == "1.10.0"  # 1.11 saiu há 8 dias; 2.0 muda a versão principal
    assert bib.escolher(meta, "1.2.0", True, AGORA) == "2.0.0"
    assert bib.escolher(meta, "2.0.0", True, AGORA) == "2.0.0"  # nunca volta


def test_pacote_que_nao_confere_com_o_hash_e_recusado(monkeypatch):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as t:
        for nome, texto in (("package/dist/x.js", b"ok"), ("package/LICENSE", b"ISC")):
            info = tarfile.TarInfo(nome)
            info.size = len(texto)
            t.addfile(info, io.BytesIO(texto))
    pacote = buf.getvalue()
    monkeypatch.setattr(bib.requests, "get", lambda url, **k: type("R", (), {"content": pacote, "raise_for_status": lambda self: None})())
    meta = {"versions": {"1.0.0": {"dist": {"tarball": "u", "integrity": "sha512-" + base64.b64encode(hashlib.sha512(pacote).digest()).decode()}}}}
    assert bib.baixar(meta, "1.0.0", "dist/x.js") == (b"ok", b"ISC")
    meta["versions"]["1.0.0"]["dist"]["integrity"] = "sha512-outro"
    with pytest.raises(RuntimeError, match="não confere"):
        bib.baixar(meta, "1.0.0", "dist/x.js")


def test_arquivos_guardados_sao_os_das_versoes_anotadas():
    conf = json.loads(bib.VERSOES.read_text(encoding="utf-8"))
    for nome, c in conf.items():
        cabeca = (bib.VENDOR / f"{nome}.min.js").read_text(encoding="utf-8")[:400]
        assert re.search(rf"v{re.escape(c['versao'])}\b", cabeca), nome
        assert (bib.VENDOR / f"{nome}.LICENSE").stat().st_size > 0


def test_modelo_carrega_as_bibliotecas_do_proprio_site():
    modelo = (RAIZ / "scripts" / "painel_modelo.html").read_text(encoding="utf-8")
    assert re.findall(r'<script src="([^"]+)"', modelo) == ["vendor/d3.min.js", "vendor/lucide.min.js"]


@pytest.mark.skipif(not shutil.which("node"), reason="sem Node")
def test_versao_sem_um_icone_usado_e_barrada(tmp_path):
    antiga = tmp_path / "antiga.js"
    antiga.write_text("exports.icons = {Info: 1, NuncaUsado: 1};")
    assert bib.icones_perdidos(antiga, b"exports.icons = {Info: 1};") == set()
    assert bib.icones_perdidos(antiga, b"exports.icons = {};") == {"Info"}
