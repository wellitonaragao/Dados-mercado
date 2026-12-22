"""Dados das páginas em formato menor (scripts/compacta.py): a volta no navegador (expandir, em painel_modelo.html) devolve tudo igual."""
import json
import re
import shutil
import subprocess
import sys

import pytest

from conftest import RAIZ

sys.path.insert(0, str(RAIZ / "scripts"))
from compacta import compactar  # noqa: E402

NODE = shutil.which("node")
FUNCAO = re.search(r"^function expandir\(p\) \{.*?^\}", (RAIZ / "scripts" / "painel_modelo.html").read_text(encoding="utf-8"), re.S | re.M).group(0)


def ida_e_volta(d, tmp_path):
    js = FUNCAO + "\nprocess.stdout.write(JSON.stringify(expandir(" + json.dumps(compactar(d), ensure_ascii=False) + ")));"
    (tmp_path / "t.js").write_text(js, encoding="utf-8")
    return json.loads(subprocess.run([NODE, str(tmp_path / "t.js")], capture_output=True, text=True, encoding="utf-8", check=True).stdout)


DATAS = [f"2026-{m:02d}-{x:02d}" for m in (1, 2, 3) for x in (2, 5, 9, 27)]


@pytest.mark.skipif(NODE is None, reason="Node não instalado")
def test_ida_e_volta(tmp_path):
    d = {
        "a": {"d": DATAS, "v": [1.5, None, 0, -2] * 3},
        "b": {"d": list(DATAS), "v": [7] * 12},                            # mesmas datas: guardadas uma vez
        "fora_de_ordem": DATAS[::-1] + ["1999-12-31", "1999-12-31"],      # passo negativo e data repetida
        "invalidas": ["2026-02-30"] * 9, "com_hora": ["2026-01-02 10:00"] * 9, "misto": DATAS + [None],
        "linhas": [[x, "IMA-B" if i % 2 else "IRF-M", 1.25 * i, None, i % 3 == 0] for i, x in enumerate(DATAS * 3)],
        "desiguais": [[1, 2], [3]] * 15, "aninhada": [[1, [2]]] * 25, "sem_data": [[None if i % 5 else "x", i] for i in range(30)],
        "vazios": [[], {}, "", None], "texto": "2026-01-02", "um_e_verdadeiro": [[1, True, 1.0, "1"]] * 20,
    }
    assert ida_e_volta(d, tmp_path) == d
    c = compactar(d)
    assert len(c["§d"]) == len({tuple(DATAS), tuple(d["fora_de_ordem"]), tuple(DATAS * 3)}) and "§c" in c["dados"]["linhas"]


def test_sem_nada_para_compactar():
    assert compactar({"a": 1, "b": [1, 2]}) == {"dados": {"a": 1, "b": [1, 2]}, "§d": []}
