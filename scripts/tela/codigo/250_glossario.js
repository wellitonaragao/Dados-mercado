// ============================================================ camada educacional (etapa 01)
// Fichas do catálogo central (config/catalogo/indicadores.json), em três níveis. O nível escolhido fica salvo no navegador.
const CAT = D.catalogo || {fichas: [], glossario: {}};
const FICHAS = Object.fromEntries((CAT.fichas || []).map((f) => [f.id, f]));
const NIVEIS = [
  ["essencial", "Essencial"],
  ["analista", "Analista"],
  ["avancado", "Avançado"],
];
let NIVEL = (() => {
  try {
    const v = localStorage.getItem("nivel");
    return NIVEIS.some(([k]) => k === v) ? v : "essencial";
  } catch (e) {
    return "essencial";
  }
})();
// Ficha de uma seção: o padrão mais longo que bate com o começo do título, entre as fichas desta visão.
function fichaDe(titulo) {
  const t = String(titulo || "").trim();
  let melhor = null,
    tam = 0;
  (CAT.fichas || []).forEach((f) => {
    if (f.visoes && f.visoes.length && !f.visoes.includes(base)) return;
    (f.secoes || []).forEach((p) => {
      if ((t === p || t.startsWith(p)) && p.length > tam) {
        melhor = f;
        tam = p.length;
      }
    });
  });
  return melhor;
}
const PERGUNTAS = {
  essencial: [
    ["o_que_e", "O que é"],
    ["o_que_mede", "O que mede"],
    ["por_que_importa", "Por que importa"],
    ["alta", "Quando sobe"],
    ["queda", "Quando cai"],
  ],
  analista: [
    ["como_calculado", "Como é calculado"],
    ["por_que_acompanham", "Por que economistas e gestores acompanham"],
    ["historico", "Comportamento histórico"],
    ["influencias", "O que pode influenciá-lo"],
    ["analisar_junto", "Com o que analisar junto"],
    ["impactos_economia", "Impactos na economia"],
    ["impactos_mercados", "Impactos nos mercados"],
    ["aplicacoes", "Aplicações em investimentos"],
  ],
  avancado: [
    ["formula", "Fórmula e convenções"],
    ["limitacoes", "Limitações"],
    ["erros_comuns", "Erros comuns de interpretação"],
    ["referencias", "Onde aprofundar"],
  ],
};
const PAINEL = document.getElementById("painel-ed"),
  ED_CORPO = document.getElementById("ed-corpo");
let PAINEL_ORIGEM = null;
