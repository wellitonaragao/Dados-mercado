// ============================================================ depois de cada desenho da página
function enfeitar() {
  if (CHEIO && !conteudo.querySelector(".bloco.cheio")) {
    CHEIO = null;
    document.documentElement.classList.remove("tem-cheio");
  }
  if (CELULAR()) conteudo.querySelectorAll(".atalhos .grupo").forEach((g) => centrar(g, g.querySelector('[aria-pressed="true"]')));
  ferramentasSecoes();
  botoesEntenda();
  tabelasOrdenaveis();
  posicionarFerramentas();
  if (MENU && !MENU.isConnected) {
    document.removeEventListener("pointerdown", foraMenu, true);
    document.removeEventListener("keydown", teclaMenu, true);
    MENU = null;
  }
}

try {
  faixaGlobal();
} catch (e) {
  /* sem faixa, segue */
}
/*__ANALISES__*/
montarDatas();
render();
Busca.chegada();
// chegada por um atalho para uma seção (?sec=<id>), por exemplo o termômetro de recessão
try {
  const sec = new URLSearchParams(location.search).get("sec"),
    alvo =
      sec && (document.getElementById(sec) || [...conteudo.querySelectorAll("h2, h3")].find((h) => h.textContent.trim().startsWith(sec)));
  abrirParteDe(alvo);
  if (alvo) setTimeout(() => alvo.scrollIntoView({block: "start"}), 60);
} catch (e) {
  /* segue */
}
let largura = window.innerWidth;
window.addEventListener("resize", () => {
  if (IMPRIMINDO) return;
  if (Math.abs(window.innerWidth - largura) > 30) {
    largura = window.innerWidth;
    render();
  }
});
