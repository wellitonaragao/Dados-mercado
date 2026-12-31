"""D3 e Lucide guardados no próprio site (scripts/vendor/, copiados para docs/vendor/ por gerar_painel.py).

Uso:
    python scripts/pagina/bibliotecas.py             atualiza para a versão mais nova que já tenha IDADE_MIN_DIAS
    python scripts/pagina/bibliotecas.py --baixar    baixa de novo as versões anotadas em vendor/versoes.json

Os arquivos vêm do registro oficial do npm, conferidos pelo hash que o registro publica. Versão recém-lançada espera
IDADE_MIN_DIAS: um pacote adulterado costuma ser retirado antes disso. O D3 não muda de versão principal sozinho
(muda a API). O Lucide muda, desde que todos os ícones que o site usa continuem existindo. Quem publica é o
workflow bibliotecas.yml, só depois dos testes e do teste de fumaça.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import base64
import hashlib
import io
import json
import re
import subprocess
import tarfile
import tempfile
from datetime import datetime, timedelta, timezone

import requests

import modelo_tela

RAIZ = Path(__file__).resolve().parents[2]
VENDOR = RAIZ / "scripts" / "vendor"
VERSOES = VENDOR / "versoes.json"
REGISTRO = "https://registry.npmjs.org/"
IDADE_MIN_DIAS = 14


def numero(v: str) -> tuple[int, ...]:
    return tuple(int(x) for x in v.split("."))


def escolher(meta: dict, atual: str, nova_principal: bool, agora: datetime) -> str:
    """Versão estável mais nova que já tem a idade mínima; sem nenhuma, fica a atual."""
    limite = agora - timedelta(days=IDADE_MIN_DIAS)
    servem = [v for v, d in meta["versions"].items()
              if re.fullmatch(r"\d+\.\d+\.\d+", v) and not d.get("deprecated") and numero(v) > numero(atual)
              and (nova_principal or numero(v)[0] == numero(atual)[0])
              and datetime.fromisoformat(meta["time"][v].replace("Z", "+00:00")) <= limite]
    return max(servem, key=numero, default=atual)


def baixar(meta: dict, versao: str, arquivo: str) -> tuple[bytes, bytes]:
    """(biblioteca, licença) de dentro do pacote publicado, depois de conferir o hash sha512 do registro."""
    dist = meta["versions"][versao]["dist"]
    r = requests.get(dist["tarball"], timeout=120)
    r.raise_for_status()
    esperado = dist["integrity"].removeprefix("sha512-")
    if base64.b64encode(hashlib.sha512(r.content).digest()).decode() != esperado:
        raise RuntimeError(f"{dist['tarball']}: o conteúdo não confere com o hash do registro")
    with tarfile.open(fileobj=io.BytesIO(r.content), mode="r:gz") as t:
        ler = lambda nome: t.extractfile("package/" + nome).read()  # noqa: E731
        return ler(arquivo), ler("LICENSE")


def icones(biblioteca: Path) -> set[str]:
    """Nomes dos ícones de um lucide.min.js (pede Node, que o executor do GitHub já tem)."""
    r = subprocess.run(["node", "-e", "console.log(JSON.stringify(Object.keys(require(process.argv[1]).icons)))", str(biblioteca.resolve())],
                       capture_output=True, text=True, check=True)
    return set(json.loads(r.stdout))


def nomes_usados() -> set[str]:
    """Nomes que o site pode pedir como ícone, no formato da biblioteca (arrow-up -> ArrowUp): todo texto entre aspas do
    modelo, do JavaScript e das configurações; no Python, só o valor de "icone" (lá, "chrome" é o navegador)."""
    ler = lambda pasta, padrao: "\n".join(p.read_text(encoding="utf-8") for p in (RAIZ / pasta).glob(padrao))  # noqa: E731
    paginas = "\n".join((modelo_tela.montar(), modelo_tela.analises(), modelo_tela.nucleo_estatistico(), ler("config", "**/*.json")))
    achados = set(re.findall(r"""["'`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)["'`]""", paginas))
    achados |= set(re.findall(r'"icone":\s*"([a-z0-9-]+)"', ler("scripts", "**/*.py")))
    return {"".join(x[:1].upper() + x[1:] for x in n.split("-")) for n in achados}


def icones_perdidos(antiga: Path, nova: bytes) -> set[str]:
    with tempfile.TemporaryDirectory() as tmp:
        arq = Path(tmp) / "novo.js"
        arq.write_bytes(nova)
        return (icones(antiga) & nomes_usados()) - icones(arq)


def atualizar(so_baixar: bool = False) -> int:
    """Procura versão nova do D3 e do Lucide e guarda em scripts/vendor; não troca se algum ícone usado no site sumir da versão nova. Devolve o
    número de erros."""
    conf, erros = json.loads(VERSOES.read_text(encoding="utf-8")), 0
    for nome, c in conf.items():
        try:
            r = requests.get(REGISTRO + nome, timeout=120)
            r.raise_for_status()
            meta, atual = r.json(), c["versao"]
            versao = atual if so_baixar else escolher(meta, atual, c["nova_versao_principal"], datetime.now(timezone.utc))
            destino = VENDOR / f"{nome}.min.js"
            if versao == atual and destino.exists() and not so_baixar:
                print(f"{nome}: {atual}, sem versão nova")
                continue
            js, licenca = baixar(meta, versao, c["arquivo"])
            if nome == "lucide" and destino.exists():
                perdidos = icones_perdidos(destino, js)
                if perdidos:
                    raise RuntimeError(f"a {versao} não tem ícones que o site usa: {', '.join(sorted(perdidos))}")
            destino.write_bytes(js)
            (VENDOR / f"{nome}.LICENSE").write_bytes(licenca)
            c["versao"] = versao
            print(f"{nome}: {atual} -> {versao}")
        except Exception as e:  # noqa: BLE001  (a versão guardada continua valendo)
            erros += 1
            print(f"::error title=Biblioteca {nome} não atualizada::{e}")
    VERSOES.write_text("{\n" + ",\n".join(f' "{n}": {json.dumps(c)}' for n, c in conf.items()) + "\n}\n", encoding="utf-8")
    return erros


if __name__ == "__main__":
    sys.exit(1 if atualizar("--baixar" in sys.argv) else 0)
