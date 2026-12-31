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
if (AM.atividade) embrulhar("atividade", atividade);
if (AM.juros) embrulhar("di1", juros);
if (AM.fiscal) embrulhar("fiscal", fiscal);
if (AM.exterior) embrulhar("exterior", exterior);
if (AM.posicionamento) embrulhar("posicionamento", posicionamento);
