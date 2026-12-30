"""Arquivo permanente dos negócios da B3 (DI1 e DAP), negócio por negócio.

A B3 só deixa no ar os ~20 pregões mais recentes. Este programa guarda cada pregão para sempre, num lugar só:
a Release "negocios-b3-AAAA" do GitHub, com um arquivo por produto e pregão:

    DI1_2026-12-29.zip   os textos originais da B3, um por contrato, sem nenhuma alteração

Roda depois de cada coleta, sempre com pregões de dias anteriores (no próprio dia a B3 ainda publica versões parciais).
Confere os últimos pregões e guarda os que faltarem, com o que acabou de ser baixado
(pasta brutos/) ou buscando de novo na B3. Nunca apaga nem substitui um arquivo já guardado.

Uso: python scripts/coleta/arquivo_b3.py       (precisa do comando gh, com permissão para gravar)
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import caminhos  # noqa: E402,F401  (acha os programas das outras pastas)

import hashlib
import io
import json
import re
import subprocess
import zipfile
from datetime import date

import pandas as pd
import requests

import b3_futuros
from comum import BRUTOS, DADOS, avisar, hoje_brasilia

PREGOES_CONFERIDOS = 25  # um pouco mais do que a B3 guarda
ESPERA = 15              # pregão incompleto e mais novo que isso fica para a próxima rodada: a B3 ainda tem o arquivo


def gh(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["gh", *args], capture_output=True, text=True, encoding="utf-8")


def guardados(release: str) -> dict[str, str]:
    """Arquivos que já estão na Release: {nome: sha256}. Cria a Release se ainda não existir."""
    r = gh("release", "view", release, "--json", "assets")
    if r.returncode:
        if "not found" not in r.stderr.lower():
            raise RuntimeError(f"não consegui ler a Release {release}: {r.stderr.strip()[:200]}")
        ano = release[-4:]
        r = gh("release", "create", release, "--title", f"Negócios da B3 em {ano} (DI1 e DAP)", "--notes",
               "Todos os negócios de DI1 e DAP, um arquivo por produto e pregão, com os textos originais da B3 (um por contrato). "
               "A B3 só deixa no ar os 20 pregões mais recentes: não apagar. Gravado por scripts/coleta/arquivo_b3.py.")
        if r.returncode:
            raise RuntimeError(f"não consegui criar a Release {release}: {r.stderr.strip()[:200]}")
        return {}
    return {a["name"]: (a.get("digest") or "").removeprefix("sha256:") for a in json.loads(r.stdout)["assets"]}


def textos(zips: list[bytes]) -> dict[str, bytes]:
    """Conteúdo dos .zip da B3: {nome do texto: bytes originais}."""
    saida = {}
    for conteudo in zips:
        with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
            saida.update({n: z.read(n) for n in z.namelist() if z.read(n).strip()})
    return saida


def finais(arquivos: dict[str, bytes]) -> dict[str, bytes]:
    """Só o texto definitivo de cada contrato. No dia do pregão a B3 publica versões provisórias, com a hora no fim do nome
    (..._DI1F27_1828.txt); se a definitiva (sem hora) também estiver no arquivo, somar as duas contaria negócios em dobro."""
    return {n: b for n, b in arquivos.items() if re.sub(r"_\d{4}(?=\.txt$)", "", n) == n or re.sub(r"_\d{4}(?=\.txt$)", "", n) not in arquivos}


def incompletos(arquivos: dict[str, bytes], resumo: pd.DataFrame, d: date) -> list[str]:
    """Contratos do resumo diário que não estão nos textos, ou estão com menos negócios do que o resumo contou."""
    partes = [pd.read_csv(io.BytesIO(b), sep=";", dtype=str, encoding="latin-1") for b in finais(arquivos).values()]
    negocios = b3_futuros.limpar(pd.concat(partes, ignore_index=True), d).groupby("contrato").size() if partes else {}
    return sorted(c for c, n in zip(resumo.contrato, resumo.negocios) if negocios.get(c, 0) < n)


def reunir(prod: str, d: date, resumo: pd.DataFrame) -> tuple[dict[str, bytes], list[str]]:
    """Textos do pregão: o que está em brutos/ e, para o que faltar, a B3. Devolve também o que continuou faltando."""
    pasta = BRUTOS / prod.lower() / d.isoformat()
    arquivos = textos([p.read_bytes() for p in sorted(pasta.glob("*.zip"))])
    faltam = incompletos(arquivos, resumo, d)
    if faltam:
        with requests.Session() as s:
            for contrato in faltam:
                try:
                    conteudo = b3_futuros.baixar(s, contrato, d)[1]
                except RuntimeError as e:
                    print(f"  {e}")
                    continue
                if conteudo:
                    arquivos.update(textos([conteudo]))
        faltam = incompletos(arquivos, resumo, d)
    return arquivos, faltam


def empacotar(arquivos: dict[str, bytes], destino: Path) -> str:
    """Grava os textos num .zip e confere, lendo de volta, que cada um ficou idêntico. Devolve o sha256 do .zip."""
    with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for nome in sorted(arquivos):
            z.writestr(zipfile.ZipInfo(nome, (1980, 1, 1, 0, 0, 0)), arquivos[nome], zipfile.ZIP_DEFLATED, 9)
    with zipfile.ZipFile(destino) as z:
        if {n: z.read(n) for n in z.namelist()} != arquivos:
            raise RuntimeError(f"{destino.name} não ficou igual ao original")
    return hashlib.sha256(destino.read_bytes()).hexdigest()


def main() -> None:
    """Guarda cada pregão recente que ainda não está no arquivo permanente; o incompleto espera a próxima rodada enquanto a B3 ainda o tiver."""
    listas: dict[str, dict[str, str]] = {}
    for prod in b3_futuros.PRODUTOS:
        tudo = pd.read_csv(DADOS / prod.lower() / "resumo_diario.csv", dtype={"data": str})
        pregoes = sorted(x for x in tudo.data.unique() if x < hoje_brasilia().isoformat())
        em_disco = {p.name for p in (BRUTOS / prod.lower()).glob("*-*-*")}
        for dia in sorted(set(pregoes[-PREGOES_CONFERIDOS:]) | (em_disco & set(pregoes))):
            release, nome, d = f"negocios-b3-{dia[:4]}", f"{prod}_{dia}.zip", date.fromisoformat(dia)
            if release not in listas:
                listas[release] = guardados(release)
            if nome in listas[release]:
                continue
            arquivos, faltam = reunir(prod, d, tudo[tudo.data == dia])
            if faltam:
                avisar(f"arquivo da B3, {prod} {dia}", RuntimeError(f"incompleto: {', '.join(faltam)}"), "Arquivo da B3 incompleto")
            if not arquivos or (faltam and dia in pregoes[-ESPERA:]):
                continue
            BRUTOS.mkdir(exist_ok=True)
            sha = empacotar(arquivos, BRUTOS / nome)
            r = gh("release", "upload", release, str(BRUTOS / nome))
            if r.returncode:
                avisar(f"arquivo da B3, {nome}", RuntimeError(r.stderr.strip()[:200]), "Arquivo da B3 incompleto")
                continue
            listas[release] = guardados(release)
            if listas[release].get(nome) != sha:
                raise RuntimeError(f"{nome}: o arquivo guardado não confere com o enviado")
            print(f"  guardado: {nome} ({len(arquivos)} contratos)")


if __name__ == "__main__":
    main()
