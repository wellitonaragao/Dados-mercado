"""Grava o site em docs/: o que é comum a todas as páginas (estilo, código, catálogo) e um HTML por página, com os dados dela."""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

from comum import FALHAS_DA_PAGINA, RAIZ, SITE, bloco
from compacta import compactar


def com_analises(modelo: str) -> str:
    """Junta o desenho das análises macro (scripts/tela/avulsos/analises_macro.js) ao modelo, antes do primeiro desenho da página."""
    js = RAIZ / "scripts" / "tela" / "avulsos" / "analises_macro.js"
    marca = "/*__ANALISES__*/"
    if not js.exists() or marca not in modelo:
        FALHAS_DA_PAGINA.append("análises macro: scripts/tela/avulsos/analises_macro.js ausente ou modelo sem o ponto de entrada")
        return modelo
    return modelo.replace(marca, js.read_text(encoding="utf-8"), 1)


@bloco("quant lab (núcleo)", vazio=lambda: "")
def nucleo_quantlab() -> str:
    """Núcleo estatístico do Quant Lab (scripts/tela/avulsos/quantlab_nucleo.js) com as tabelas de MacKinnon, só para a página Academia."""
    js = (RAIZ / "scripts" / "tela" / "avulsos" / "quantlab_nucleo.js").read_text(encoding="utf-8").replace(
        'if (typeof module !== "undefined") module.exports = QL;', "")
    mk = (RAIZ / "config" / "quantlab_mackinnon.json").read_text(encoding="utf-8")
    return js + "\nQL.tabelasMacKinnon(" + mk + ");\n"


def separar(modelo: str, vendor: Path, catalogo: dict) -> str:
    """Tira do modelo o que é igual em todas as páginas (estilo, código e catálogo) e grava em docs/vendor/: o navegador baixa uma
    vez e as outras páginas abrem do cache. O ?v= muda com o conteúdo, para ninguém ficar com a versão antiga. Devolve o modelo da
    página, com os marcadores dos dados e do Quant Lab."""
    def gravar(nome: str, texto: str) -> str:
        (vendor / nome).write_text(texto, encoding="utf-8")
        return f"vendor/{nome}?v={hashlib.sha256(texto.encode()).hexdigest()[:10]}"

    ini, fim = modelo.index("<style>"), modelo.index("</style>")
    css = gravar("estilo.css", modelo[ini + len("<style>"):fim])
    modelo = modelo[:ini] + f'<link rel="stylesheet" href="{css}">\n__ADIANTAR__' + modelo[fim + len("</style>"):]
    leitura = "expandir(/*__DADOS__*/ null)"
    meio = modelo.index(leitura)
    ini, fim = modelo.rindex("<script>", 0, meio), modelo.index("</script>", meio)
    app = gravar("site.js", modelo[ini + len("<script>"):fim].replace(
        leitura, 'Object.assign(expandir(JSON.parse(document.getElementById("dados-da-pagina").textContent)), {catalogo: CATALOGO})', 1).replace("/*__QUANTLAB__*/", ""))
    cat = gravar("catalogo.js", "const CATALOGO = " + json.dumps(catalogo, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c") + ";")
    adiantar = "".join(f'<link rel="preload" as="script" href="{u}">\n' for u in (cat, app))  # baixa junto com os dados, não depois deles
    return (modelo[:ini] + '<script type="application/json" id="dados-da-pagina">/*__DADOS__*/</script>\n'
            + f'<script src="{cat}"></script>\n/*__QUANTLAB__*/<script src="{app}">' + modelo[fim:]).replace("__ADIANTAR__", adiantar, 1)


def gravar(modelo: str, catalogo: dict, paginas: dict[str, dict], comum: dict) -> None:
    """Grava docs/vendor/ e um HTML por página. `comum` são os campos que toda página tem (data da geração e tabelas vazias)."""
    SITE.mkdir(exist_ok=True)
    shutil.copytree(RAIZ / "scripts" / "vendor", SITE / "vendor", dirs_exist_ok=True)  # D3 e Lucide no próprio site
    esqueleto = separar(modelo, SITE / "vendor", catalogo)
    for nome, conteudo in paginas.items():
        dados = {"gerado": comum["gerado"], "pagina": "cenario" if nome == "index" else nome, **comum, **conteudo}
        ql = nucleo_quantlab() if nome == "academia" and (conteudo.get("ql") or conteudo.get("ac")) else ""
        html = esqueleto.replace("/*__QUANTLAB__*/", f"<script>{ql}</script>\n" if ql else "", 1)
        # "<" escapado: uma manchete com "</script>" fecharia o bloco e quebraria a página
        texto = json.dumps(compactar(dados), separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
        saida = SITE / f"{nome}.html"
        saida.write_text(html.replace("/*__DADOS__*/", texto), encoding="utf-8")
        print(f"Página gerada: {saida.relative_to(RAIZ)} ({saida.stat().st_size / 1e6:.1f} MB)")
