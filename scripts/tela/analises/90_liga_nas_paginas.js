// ---------------- análises macro: liga nas páginas

const embrulhar = (chave, f) => {
  const v = VISOES[chave];
  if (!v) return;
  const orig = v.desenhar;
  v.desenhar = (d) => {
    orig(d);
    const p = PARTE;
    PARTE = null;
    try {
      f(d);
    } catch (e) {
      console.error("análises macro:", e);
    }
    PARTE = p;
  };
};
if (AM.brasil) embrulhar("brasil", brasil);
if (AM.atividade) {
  embrulhar("economia", economia);
  embrulhar("atividade", cambio);
}
if (AM.juros) embrulhar("di1", juros);
if ((AM.juros || {}).swaps) embrulhar("curva", swapsEmReais);
if (AM.fiscal) embrulhar("fiscal", fiscal);
if (AM.exterior) embrulhar("global", exterior);
if ((AM.exterior || {}).feds) embrulhar("global", feds);
if (AM.posicionamento) embrulhar("posicionamento", posicionamento);
