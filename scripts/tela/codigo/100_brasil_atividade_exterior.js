// ---------------- páginas Brasil, Atividade e Exterior: a ordem das seções. `parte` diz qual das três está aberta; cada seção aparece só nas dela

// Datas, séries e funções curtas que mais de uma seção das páginas Brasil, Atividade e Exterior usa.
function macroComum(d, parte = null) {
  PARTE = parte;
  const ano = +d.slice(0, 4);
  const EM = ESTADO.macro;
  const selic = serieSG("432").filter((o) => o.data <= d);
  const ipca12 = serieSG("13522").filter((o) => o.data <= d),
    ipcaM = serieSG("433").filter((o) => o.data <= d);
  const ptax = serieSG("1").filter((o) => o.data <= d);
  const focusAte = (ind, a, dd = d) => ateData((FOCUS_G.get(ind) || new Map()).get(a) || [], dd);
  const dDI = ateData(MACRO.selicAnos, d),
    dataDI = dDI ? dDI.data : null;
  const selAnos = MACRO.selicAnos.filter((r) => r.data === dataDI);
  const jr = ateData(MACRO.juroReal, d);
  const ult = (a) => (a.length ? a[a.length - 1] : null);
  return {d, ano, EM, selic, ipca12, ipcaM, ptax, focusAte, dataDI, selAnos, jr, ult};
}

function visaoMacro(d, parte = null) {
  const comum = macroComum(d, parte);
  brasilCartoes(comum);
  agendaOficial(comum);
  brasilSelic(comum);
  brasilSelicFimDeAno(comum);
  brasilCurva(comum);
  brasilSurpresas(comum);
  brasilFocus(comum);
  brasilInflacao(comum);
  brasilInflacaoMensal(comum);
  brasilImplicita(comum);
  brasilJuroReal(comum);
  brasilTaylor(comum);
  brasilCondicoes(comum);
  brasilAtividade(comum);
  pibBrasil(d);
  brasilCambio(comum);
  cambioReal(d);
  exteriorJurosDolar(comum);
  exteriorMercados(comum);
  exteriorRisco(comum);
  mundoEUA(d);
  termometrosRecessao(comum);
  fedProbabilidades(comum);
  surpresasMundo(comum);
  exterior8020(comum);
  leiloesNtnb(comum);
}

// Cartões do alto da página Brasil: Selic, IPCA, Focus, juro real, dólar e PIB.
function brasilCartoes({d, ano, selic, ipca12, ipcaM, ptax, focusAte, selAnos, jr, ult}) {
  // ---------------- cartões
  const cs = [];
  const sU = ult(selic);
  if (sU) {
    const mud = selic.filter((o, i) => i === 0 || o.v !== selic[i - 1].v);
    const desde = ult(mud.filter((o) => o.v === sU.v && o.data <= sU.data));
    cs.push({rot: "Selic meta", val: f2(sU.v) + "%", var: desde ? `desde ${fd(desde.data)}` : "", serie: mud.slice(-16).map((o) => o.v)});
  }
  const i12 = ult(ipca12),
    im = ult(ipcaM);
  if (i12)
    cs.push({
      rot: `IPCA 12 meses – ${mesAno(i12.data)}`,
      val: f2(i12.v) + "%",
      var: im ? `no mês: ${fPct(im.v)}%` : "",
      serie: ipca12.slice(-24).map((o) => o.v),
    });
  const fI0 = focusAte("IPCA", ano),
    fI1 = focusAte("IPCA", ano + 1);
  if (fI0)
    cs.push({
      rot: `Focus IPCA ${ano}`,
      val: f2(fI0.mediana) + "%",
      var: fI1 ? `${ano + 1}: ${f2(fI1.mediana)}%` : "",
      serie: ((FOCUS_G.get("IPCA") || new Map()).get(ano) || [])
        .filter((r) => r.data <= d)
        .slice(-20)
        .map((r) => r.mediana),
    });
  const fS1 = focusAte("Selic", ano + 1),
    di1 = selAnos.find((r) => r.ano === ano + 1);
  if (fS1)
    cs.push({
      rot: `Selic fim de ${ano + 1} – Focus`,
      val: f2(fS1.mediana) + "%",
      var: di1 ? `curva DI: ${f2(di1.di)}%` : "",
      serie: ((FOCUS_G.get("Selic") || new Map()).get(ano + 1) || [])
        .filter((r) => r.data <= d)
        .slice(-20)
        .map((r) => r.mediana),
    });
  if (jr)
    cs.push({
      rot: "Juro real ex-ante",
      val: f2(jr.real) + "%",
      var: "Selic ÷ Focus IPCA 12 meses",
      serie: MACRO.juroReal
        .filter((r) => r.data <= d)
        .slice(-52)
        .map((r) => r.real),
    });
  const pU = ult(ptax);
  if (pU) {
    const p12 = ateData(ptax, menosDias(pU.data, 365));
    cs.push({
      rot: "Dólar PTAX (R$)",
      val: f4(pU.v),
      var: p12 ? `12 meses: ${fPct((pU.v / p12.v - 1) * 100)}%` : "",
      serie: ptax.slice(-60).map((o) => o.v),
    });
  }
  const pib = ateData(MACRO.pib, d);
  if (pib)
    cs.push({
      rot: "PIB – 4 trimestres",
      val: fPct(pib.pib_4tri) + "%",
      var: pib.rotulo,
      serie: MACRO.pib
        .filter((r) => r.data <= d)
        .slice(-12)
        .map((r) => r.pib_4tri),
    });
  if (!PARTE || PARTE === "brasil") cartoes(cs);
}

// Agenda: próximas divulgações oficiais (Copom, Fed e IBGE).
function agendaOficial({d}) {
  // ---------------- Agenda

  const CAL = tabObj(MC.calendario)
    .filter((r) => r.data >= d)
    .slice(0, 12);
  if (!CAL.length) return;
  const sA = secao(
    "Agenda – próximas divulgações",
    "Reuniões do Copom e do Fed e divulgações do IBGE e, abaixo, a semana do Brasil (Focus, atas, IGPs, atividade). Fontes: Banco Central, Federal Reserve, calendário do IBGE e Nasdaq.",
  );
  explica(
    sA,
    "os eventos que mais mexem com juros e câmbio nas próximas semanas. As datas do Copom marcadas como estimadas seguem o calendário do ano anterior até o Banco Central publicar o novo.",
  );
  tabela(
    sA,
    ["Data", "Evento", "País"],
    CAL.map((r) => [fd(r.data), r.evento, r.pais]),
  );
  if ((CALE.semana || []).length) {
    sA.appendChild(el("h3", {class: "resumo-tit", text: "Brasil na semana: divulgações e consenso do mercado"}));
    sA.appendChild(el("p", {class: "sub", text: `Últimos 3 dias úteis e próximos 7 dias. ${FUSO_NOTA} Fonte: ${CALE.fonte}.`}));
    tabelaCalendario(sA, CALE.semana);
  }
}
