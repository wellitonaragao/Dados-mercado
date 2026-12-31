// ---------------- análises macro: o que as seções dividem. Os dados vêm de scripts/contas/analises_macro.py

const AM = D.analises;
const EA = ESTADO.analises || (ESTADO.analises = {});
const est = (k) => EA[k] || (EA[k] = {});
const f0 = L.format(",.0f"),
  fSin = (v) => (Math.abs(v) < 0.05 ? "0,0" : L.format("+.1f")(v)),
  fSin2 = L.format("+.2f");
const pct = (v) => (v == null ? "–" : f1(v) + "%");
const serie = (x) => (x && x.d ? x.d.map((dd, i) => ({data: dd, v: x.v[i]})) : []);
const triData = (t) => `${t.slice(0, 4)}-${String(+t.slice(5) * 3).padStart(2, "0")}-01`; // 2026T3 -> 2026-09-01
const fTri = (t) => `${t.slice(5)}º tri/${t.slice(2, 4)}`;
const nota = (s, t) => s.appendChild(el("p", {class: "nota", text: t}));
// coloca as seções novas logo depois da seção cujo título começa com `ancora` (ou no fim, se não houver)
function depois(ancora, secs) {
  const alvo = [...conteudo.querySelectorAll(":scope > section.bloco")]
    .filter((x) => (x.querySelector("h2")?.textContent || "").trim().startsWith(ancora))
    .pop();
  if (alvo) alvo.after(...secs.filter(Boolean));
}
const nova = (titulo, sub) => {
  const s = secao(titulo, sub);
  if (!s.isConnected) conteudo.appendChild(s);
  return s;
};
