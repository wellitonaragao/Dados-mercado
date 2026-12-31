// ---------------- análises macro: Exterior: EUA

function exterior(d) {
  const E = (AM.exterior || {}).eua || {},
    out = [];
  if (E.juro_real_fed) {
    const s = nova(
      "Juro neutro (r*) e regra de Taylor do Fed",
      "r*: juro real neutro dos EUA estimado pelo modelo de Holston, Laubach e Williams (Fed de Nova York, trimestral). Juro real do Fed: Fed Funds efetivo menos o núcleo do PCE em 12 meses. Regra de Taylor com o r* do modelo: r* + núcleo do PCE + 0,5 × (núcleo − 2%) + 0,5 × hiato, com hiato pela lei de Okun (2 × (4,2% − desemprego)).",
    );
    explica(
      s,
      "juro real do Fed acima do r* = política restritiva. Fed Funds acima da regra = Fed mais duro do que a regra pede, o que costuma anteceder cortes quando a inflação cede.",
      "o juro americano é a referência do dólar e do custo de capital no mundo: um Fed restritivo por mais tempo pressiona o real, encarece o hedge e reduz o espaço para a Selic cair.",
    );
    const ult = (x) => (x && x.v.length ? x.v[x.v.length - 1] : null),
      uD = (x) => (x && x.d.length ? x.d[x.d.length - 1] : null);
    const rstarRecente = E.rstar && uD(E.rstar) >= "2020-01-01";
    if (rstarRecente)
      leitura(
        s,
        `O r* mais recente (${mesAno(uD(E.rstar))}) é ${pct(ult(E.rstar))}; o juro real do Fed em ${mesAno(uD(E.juro_real_fed))} é ${pct(ult(E.juro_real_fed))}, ${ult(E.juro_real_fed) > ult(E.rstar) ? `${f1(ult(E.juro_real_fed) - ult(E.rstar))} p.p. acima do neutro: política restritiva` : "abaixo do neutro: política estimulativa"}.${E.taylor_hlw ? ` A regra de Taylor com esse r* pede Fed Funds de ${pct(ult(E.taylor_hlw))}, contra ${pct(ult(E.fed_funds))}.` : ""}`,
      );
    else nota(s, "O r* do Fed de Nova York entra na próxima coleta; por enquanto, só o juro real do Fed.");
    blocoSeries(
      s,
      est("rstar"),
      [
        [
          "r",
          "Juro real × r*",
          () => [
            {nome: "Juro real do Fed (Fed Funds − núcleo PCE)", cor: COR[0], rows: serie(E.juro_real_fed)},
            ...(rstarRecente ? [{nome: "r* (Holston-Laubach-Williams)", cor: COR[1], rows: serie(E.rstar)}] : []),
          ],
        ],
        ...(rstarRecente && E.taylor_hlw
          ? [
              [
                "t",
                "Fed Funds × regra",
                () => [
                  {nome: "Fed Funds efetivo", cor: COR[0], rows: serie(E.fed_funds)},
                  {nome: "Regra de Taylor com o r*", cor: COR[1], rows: serie(E.taylor_hlw)},
                ],
              ],
            ]
          : []),
      ],
      d,
      {preset: "10 anos", mensal: true, fy: f1, fTip: (v) => f2(v) + "%", zero: true, H: 280, aria: "Juro neutro dos EUA"},
    );
    out.push(s);
  }
  const temPCE = E.pce_oferta && E.pce_demanda;
  if (temPCE || E.gscpi || E.ebp || E.gdpnow) {
    const s = nova(
      "Inflação dos EUA por oferta e demanda, cadeias de suprimento, crédito e GDPNow",
      "Inflação do PCE em 12 meses dividida entre o que vem de oferta e de demanda (Shapiro, Fed de São Francisco). Pressão nas cadeias globais de suprimento (GSCPI, Fed de Nova York; zero = média, em desvios-padrão). Excess bond premium (Gilchrist e Zakrajšek, Fed): a parte do spread das empresas que não é risco de calote, um termômetro do apetite por risco. GDPNow: estimativa do PIB do trimestre do Fed de Atlanta (% anualizado).",
    );
    explica(
      s,
      "inflação puxada por demanda responde a juros; a de oferta passa sozinha quando o choque some. GSCPI acima de zero = gargalos. Excess bond premium subindo = investidor exigindo mais para emprestar a empresas, sinal que costuma anteceder desaceleração.",
      "ajuda a ler o próximo passo do Fed (demanda forte segura cortes) e o risco de recessão nos EUA, que mexe com bolsa global, dólar e o índice 80/20.",
    );
    const ult = (x) => (x && x.v.length ? x.v[x.v.length - 1] : null),
      uD = (x) => (x && x.d.length ? x.d[x.d.length - 1] : null);
    const partes = [];
    if (temPCE)
      partes.push(
        `No PCE de ${mesAno(uD(E.pce_demanda))}, demanda contribui ${f2(ult(E.pce_demanda))} p.p., oferta ${f2(ult(E.pce_oferta))} p.p.${E.pce_ambiguo ? ` e a parte ambígua ${f2(ult(E.pce_ambiguo))} p.p.` : ""}.`,
      );
    if (E.gscpi) partes.push(`GSCPI em ${f2(ult(E.gscpi))} (${mesAno(uD(E.gscpi))}).`);
    if (E.ebp) partes.push(`Excess bond premium em ${f2(ult(E.ebp))} p.p. (${mesAno(uD(E.ebp))}).`);
    if (E.gdpnow) {
      const dg = uD(E.gdpnow);
      partes.push(
        `GDPNow: PIB de ${pct(ult(E.gdpnow))} anualizado no ${Math.floor((+dg.slice(5, 7) - 1) / 3) + 1}º trimestre de ${dg.slice(0, 4)}.`,
      );
    }
    leitura(s, partes.join(" "));
    blocoSeries(
      s,
      est("euaExtra"),
      [
        ...(temPCE
          ? [
              [
                "pce",
                "PCE: oferta × demanda",
                () => [
                  {nome: "Demanda", cor: COR[0], rows: serie(E.pce_demanda)},
                  {nome: "Oferta", cor: COR[1], rows: serie(E.pce_oferta)},
                  ...(E.pce_ambiguo ? [{nome: "Ambíguo", cor: CINZA, tracejada: true, rows: serie(E.pce_ambiguo)}] : []),
                ],
              ],
            ]
          : []),
        ...(E.gscpi ? [["g", "Cadeias de suprimento (GSCPI)", () => [{nome: "GSCPI", cor: COR[0], rows: serie(E.gscpi)}]]] : []),
        ...(E.ebp
          ? [
              [
                "e",
                "Excess bond premium",
                () => [
                  {nome: "Excess bond premium", cor: COR[0], rows: serie(E.ebp)},
                  ...(E.gz_spread ? [{nome: "Spread GZ (total)", cor: COR[1], tracejada: true, rows: serie(E.gz_spread)}] : []),
                ],
              ],
            ]
          : []),
        ...(E.ebp_prob_recessao
          ? [
              [
                "pr",
                "Chance de recessão pelo crédito (%)",
                () => [
                  {
                    nome: "Chance de recessão em 12 meses, pelo EBP (%)",
                    cor: COR[0],
                    rows: serie(E.ebp_prob_recessao).map((r) => ({data: r.data, v: r.v * 100})),
                  },
                ],
              ],
            ]
          : []),
        ...(E.gdpnow ? [["n", "GDPNow", () => [{nome: "GDPNow (% anualizado)", cor: COR[0], pontos: true, rows: serie(E.gdpnow)}]]] : []),
      ],
      d,
      {preset: "5 anos", mensal: true, fy: f1, fTip: (v) => f2(v), zero: true, H: 280, aria: "Indicadores dos EUA"},
    );
    out.push(s);
  }
}
