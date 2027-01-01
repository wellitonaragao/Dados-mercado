// ---------------- análises macro: dados dos Feds regionais (Global Macro) e swaps em reais (Juros). Contas: scripts/contas/feds_painel.py

const fim = (x) => (x && x.v.length ? x.v[x.v.length - 1] : null);
const quando = (x) => (x && x.d.length ? x.d[x.d.length - 1] : null);
const sinal2 = (v) => (v == null ? "–" : fSin2(v));

function pesquisaDoMercado(P) {
  const s = nova(
    "Pesquisa do Fed de Nova York com o mercado",
    `O que dealers e gestores esperam, perguntado pelo Fed de Nova York cerca de duas semanas antes de cada reunião. Última: ${fd(P.data)}. A faixa azul vai do 1º ao 3º quartil das respostas.`,
  );
  const ult = P.juro[P.juro.length - 1],
    pico = d3.max(P.juro, (r) => r[2]);
  leitura(
    s,
    `A mediana parte de ${pct2(P.juro[0][2])} na reunião de ${fd(P.juro[0][0])}, chega a ${pct2(pico)} no ponto mais alto e termina ${ult[0].slice(0, 4)} em ${pct2(ult[2])}. No longo prazo, ${pct2(fim(P.tempo.juro_longo))}. Chance de recessão em seis meses: ${f0(fim(P.tempo.recessao_6m))}%.`,
  );
  const caminho = (linhasP, ant, nome, aria) => {
    const c0 = {nome, cor: COR[0], largura: 2.5, pontos: true, pts: linhasP.map((r) => ({x: pData(r[0]), y: r[2]}))};
    const c1 = ant
      ? [{nome: `Pesquisa anterior (${fd(P.anterior)})`, cor: CINZA, tracejada: true, pts: ant.map((r) => ({x: pData(r[0]), y: r[2]}))}]
      : [];
    linhas(areaGrafico(s), {
      series: [c0, ...c1],
      banda: linhasP.filter((r) => r[1] != null && r[3] != null).map((r) => ({x: pData(r[0]), lo: r[1], hi: r[3]})),
      fx: fMesAnoT,
      fy: f1,
      fTip: (v) => f2(v) + "%",
      H: 260,
      aria,
    });
    legenda(
      s,
      [c0, ...c1].map((x) => [x.nome, x]),
    );
  };
  s.appendChild(el("p", {class: "sub", text: "Juro do Fed (meio da faixa) depois de cada reunião e no fim de cada período, % ao ano"}));
  caminho(P.juro, P.juro_ant, "Mediana da última pesquisa", "Caminho esperado do juro do Fed");
  s.appendChild(
    el("p", {class: "sub", text: `Treasury de 10 anos no fim de cada período, % ao ano (pesquisa de ${fd(P.treasury10_data)})`}),
  );
  caminho(P.treasury10, null, "Mediana", "Treasury de 10 anos esperado pelo mercado");
  s.appendChild(el("p", {class: "sub", text: "Como as respostas mudaram de uma pesquisa para outra"}));
  const T = P.tempo;
  blocoSeries(
    s,
    est("pesquisaFed"),
    [
      ["j", "Juro de longo prazo", () => [{nome: "Juro do Fed no longo prazo", cor: COR[0], pontos: true, rows: serie(T.juro_longo)}]],
      ["r", "Recessão em seis meses", () => [{nome: "Chance de recessão (%)", cor: COR[0], pontos: true, rows: serie(T.recessao_6m)}]],
      [
        "i",
        "Inflação de longo prazo",
        () => [
          {nome: "CPI médio nos próximos 5 anos", cor: COR[0], pontos: true, rows: serie(T.cpi_5a)},
          {nome: "CPI médio nos 5 anos seguintes", cor: COR[1], pontos: true, rows: serie(T.cpi_5a5a)},
        ],
      ],
    ],
    P.data,
    {preset: "Tudo", fy: f1, fTip: (v) => f2(v) + "%", H: 240, aria: "Respostas da pesquisa do Fed de Nova York"},
  );
  explica(
    s,
    "é a opinião de quem opera o mercado, sem prêmio de risco. Os futuros misturam a expectativa com o prêmio, por isso os dois podem divergir.",
    "quando a mediana muda entre duas pesquisas, a expectativa mudou de fato. Quando só os futuros se mexem, pode ser apenas prêmio.",
  );
  return s;
}

function juroComComunicacao(F, E, d) {
  const s = nova(
    "Juro do Fed com o efeito da comunicação e do balanço",
    "Proxy funds rate, do Fed de São Francisco: a taxa do Fed que corresponderia às condições financeiras observadas em 12 indicadores, como Treasuries, hipotecas e spreads.",
  );
  const efetivo = new Map(serie(E.fed_funds).map((r) => [r.data.slice(0, 7), r.v])),
    u = fim(F.proxy),
    e = efetivo.get(quando(F.proxy).slice(0, 7));
  leitura(
    s,
    `Em ${mesAno(quando(F.proxy))}, a taxa calculada era ${pct2(u)}${e == null ? "." : `, contra ${pct2(e)} do Fed Funds: as condições estavam ${Math.abs(u - e) < 0.25 ? "em linha com" : u > e ? "mais apertadas do que" : "mais frouxas do que"} o juro básico sozinho.`}`,
  );
  blocoSeries(
    s,
    est("proxyFed"),
    [
      [
        "p",
        "Taxas",
        () => [
          {nome: "Com comunicação e balanço", cor: COR[0], rows: serie(F.proxy)},
          {nome: "Fed Funds efetivo", cor: CINZA, tracejada: true, referencia: true, rows: serie(E.fed_funds)},
        ],
      ],
    ],
    d,
    {
      preset: "10 anos",
      mensal: true,
      fx: fMesAnoT,
      fy: f1,
      fTip: (v) => f2(v) + "%",
      zero: true,
      H: 260,
      aria: "Juro do Fed com o efeito da comunicação e do balanço",
    },
  );
  explica(
    s,
    "linha acima do Fed Funds: promessas de juro alto, venda de títulos ou spreads maiores apertam além do juro básico. Abaixo: o contrário.",
    "mostra o aperto que chega à economia antes de o Fed mexer na taxa. Em 2022, essa linha subiu meses antes do Fed Funds.",
  );
  return s;
}

function inflacaoDoMes(F, d) {
  const I = F.inflacao,
    s = nova(
      "Estimativa da inflação do mês nos EUA",
      "Cálculo diário do Fed de Cleveland para o CPI e o PCE que ainda não saíram, a partir do petróleo, da gasolina e dos últimos índices. O quadro compara com o número divulgado.",
    );
  const novo = I.quadro.filter((r) => r[3] == null),
    cpi = novo.find((r) => r[1] === "CPI"),
    nuc = novo.find((r) => r[1] === "Núcleo do PCE");
  if (cpi && nuc)
    leitura(
      s,
      `Para ${mesAno(cpi[0])}, a estimativa é de ${pct2(cpi[2])} no mês e ${pct2(cpi[4])} em 12 meses no CPI, e de ${pct2(nuc[4])} em 12 meses no núcleo do PCE. Nos últimos 24 meses, a estimativa final do CPI em 12 meses errou ${f2(I.erro_24m.CPI)} ponto, em média.`,
    );
  tabela(
    s,
    ["Mês", "Medida", "Estimado no mês (%)", "Saiu no mês (%)", "Estimado em 12 meses (%)", "Saiu em 12 meses (%)"],
    I.quadro.map(([m, n, ...v]) => [mesAno(m), n, ...v.map((x) => (x == null ? "–" : f2(x)))]),
  );
  const nomes = {CPI: "CPI", NUCLEO_CPI: "Núcleo do CPI", PCE: "PCE", NUCLEO_PCE: "Núcleo do PCE"};
  blocoSeries(
    s,
    est("nowcastEUA"),
    Object.entries(nomes).map(([k, n]) => [
      k,
      n,
      () => [
        {nome: "Divulgado (12 meses)", cor: CINZA, rows: serie(I.series[k].saiu)},
        {nome: "Estimativa (12 meses)", cor: COR[0], tracejada: true, rows: serie(I.series[k].est)},
      ],
    ]),
    d,
    {preset: "24 meses", mensal: true, fy: f1, fTip: (v) => f2(v) + "%", H: 260, aria: "Estimativa da inflação americana do mês"},
  );
  explica(
    s,
    "a estimativa muda todo dia até o índice sair; aqui fica guardada a última de cada mês. Se ela se afasta do consenso do calendário, cresce a chance de surpresa.",
    "surpresa no CPI mexe no mesmo dia com Treasuries, dólar e juros no Brasil.",
  );
  return s;
}

function inflacaoDasFamilias(F, d) {
  const A = F.familias,
    s = nova(
      "Inflação esperada pelas famílias americanas",
      "Mediana da pesquisa mensal do Fed de Nova York com cerca de 1.300 famílias: inflação daqui a um, três e cinco anos.",
    );
  const u1 = fim(A.FAMILIAS_1A),
    u3 = fim(A.FAMILIAS_3A),
    u5 = fim(A.FAMILIAS_5A);
  const antes = A.FAMILIAS_1A.v[A.FAMILIAS_1A.v.length - 13];
  leitura(
    s,
    `Em ${mesAno(quando(A.FAMILIAS_1A))}: ${pct(u1)} em um ano, ${pct(u3)} em três e ${pct(u5)} em cinco. Um ano antes, a expectativa de um ano era ${pct(antes)}.`,
  );
  blocoSeries(
    s,
    est("familiasEUA"),
    [
      [
        "f",
        "Famílias",
        () => [
          {nome: "Um ano", cor: COR[0], rows: serie(A.FAMILIAS_1A)},
          {nome: "Três anos", cor: COR[1], rows: serie(A.FAMILIAS_3A)},
          {nome: "Cinco anos", cor: COR[2], rows: serie(A.FAMILIAS_5A)},
        ],
      ],
    ],
    d,
    {preset: "10 anos", mensal: true, fy: f1, fTip: (v) => f2(v) + "%", H: 260, aria: "Inflação esperada pelas famílias americanas"},
  );
  explica(
    s,
    "o prazo de um ano acompanha gasolina e supermercado. O que preocupa o Fed é a alta nos prazos de três e cinco anos.",
    "expectativa longa subindo é sinal de desancoragem e deixa o Fed com menos espaço para cortar.",
  );
  return s;
}

function atividadeSemanal(F, d) {
  const s = nova(
    "Atividade americana semana a semana",
    "Índice semanal do Fed de Dallas (WEI), feito de dez séries diárias e semanais e posto na escala do PIB em 12 meses, e tom do noticiário econômico do Fed de São Francisco, em média de quatro semanas (zero = média histórica).",
  );
  const w = F.wei.v,
    m13 = d3.mean(w.slice(-13)),
    a13 = d3.mean(w.slice(-26, -13));
  leitura(
    s,
    `Na semana de ${fd(quando(F.wei))}, o índice era compatível com crescimento de ${pct(fim(F.wei))} em 12 meses. A média de 13 semanas é ${pct(m13)}, ${Math.abs(m13 - a13) < 0.1 ? "estável" : m13 > a13 ? "em alta" : "em queda"} ante as 13 anteriores (${pct(a13)}). O noticiário está ${fim(F.noticias) > 0.05 ? "mais positivo do que" : fim(F.noticias) < -0.05 ? "mais negativo do que" : "perto d"}${Math.abs(fim(F.noticias)) > 0.05 ? " a" : "a"} média (${sinal2(fim(F.noticias))}).`,
  );
  blocoSeries(
    s,
    est("atividadeSemana"),
    [
      ["w", "Índice semanal (WEI)", () => [{nome: "WEI (% em 12 meses)", cor: COR[0], rows: serie(F.wei)}]],
      ["n", "Tom do noticiário", () => [{nome: "Tom do noticiário (média de quatro semanas)", cor: COR[0], rows: serie(F.noticias)}]],
    ],
    d,
    {preset: "5 anos", fy: f1, fTip: (v) => f2(v), zero: true, H: 260, aria: "Atividade americana semana a semana"},
  );
  explica(
    s,
    "o PIB sai uma vez por trimestre, com atraso; estes dois saem toda semana. Queda por várias semanas seguidas importa mais do que uma semana ruim.",
    "ajuda a ver uma virada da economia americana antes dos dados mensais. O noticiário é mais rápido e mais ruidoso.",
  );
  return s;
}

function treasuriesDosDealers(F, d) {
  const D0 = F.dealers,
    s = nova(
      "Treasuries na carteira dos dealers",
      "Posição líquida (comprada menos vendida) dos bancos e corretoras que negociam direto com o Fed de Nova York, semanal, em US$ bilhões. TIPS e títulos pós-fixados vão juntos.",
    );
  const t = D0.total.v,
    u = fim(D0.total),
    acima = t.filter((v) => v <= u).length / t.length;
  leitura(
    s,
    `Em ${fd(quando(D0.total))}, os dealers tinham US$ ${f0(u)} bilhões em Treasuries, mais do que em ${f0(acima * 100)}% das semanas desde ${quando({d: [D0.total.d[0]]}).slice(0, 4)}. Um ano antes eram US$ ${f0(t[t.length - 53])} bilhões.`,
  );
  const faixa = (k, nome, cor) => ({nome, cor, rows: serie(D0.faixas[k])});
  blocoSeries(
    s,
    est("dealersEUA"),
    [
      ["t", "Total", () => [{nome: "Total (US$ bilhões)", cor: COR[0], rows: serie(D0.total)}]],
      [
        "c",
        "Até sete anos",
        () => [
          faixa("DEALERS_BILLS", "Bills (até um ano)", COR[0]),
          faixa("DEALERS_ATE_3", "Prefixados até três anos", COR[1]),
          faixa("DEALERS_3_7", "Prefixados de três a sete anos", COR[2]),
        ],
      ],
      [
        "l",
        "Longos, TIPS e pós-fixados",
        () => [
          faixa("DEALERS_7_11", "Prefixados de sete a 11 anos", COR[0]),
          faixa("DEALERS_ACIMA_11", "Prefixados acima de 11 anos", COR[1]),
          faixa("DEALERS_TIPS_FRN", "TIPS e pós-fixados", COR[2]),
        ],
      ],
    ],
    d,
    {preset: "5 anos", fy: f0, fTip: (v) => "US$ " + f1(v) + " bi", zero: true, H: 260, aria: "Treasuries na carteira dos dealers"},
  );
  explica(
    s,
    "o dealer compra no leilão e repassa. Carteira cheia quer dizer que o comprador final não absorveu tudo e que sobra menos balanço para o próximo leilão.",
    "com muito estoque, um leilão fraco faz a taxa longa subir mais, e o movimento chega à parte longa da curva brasileira.",
  );
  nota(s, "O total começa em 2022, quando o Fed de Nova York passou a separar os prazos acima de 11 anos.");
  return s;
}

const pct2 = (v) => (v == null ? "–" : f2(v) + "%");

// Global Macro: cada seção ao lado do seu assunto
function feds(d) {
  const F = AM.exterior.feds,
    E = AM.exterior.eua || {};
  if (F.pesquisa) depois("Projeções do Fed", [pesquisaDoMercado(F.pesquisa)]);
  if (F.proxy && E.fed_funds) depois("Juro neutro (r*)", [juroComComunicacao(F, E, d)]);
  if (F.inflacao) depois("Inflação subjacente", [inflacaoDoMes(F, d), inflacaoDasFamilias(F, d)]);
  if (F.wei) depois("Crescimento dos EUA", [atividadeSemanal(F, d)]);
  if (F.dealers) depois("Quem tem Treasuries", [treasuriesDosDealers(F, d)]);
}

// Juros: swaps em reais registrados nos EUA contra o DI da B3
function swapsEmReais(d) {
  const S = AM.juros.swaps,
    PRAZO = {W: [" semana", " semanas"], M: [" mês", " meses"], Y: [" ano", " anos"]};
  const nomePrazo = (p) => p.replace(/^(\d+)([WMY])$/, (_, n, u) => n + PRAZO[u][+n > 1 ? 1 : 0]);
  const s = nova(
    "Swaps de juros em reais contra o DI da B3",
    "Swaps de prefixado contra CDI negociados fora da bolsa por quem segue as regras dos EUA e registrados no repositório americano (DTCC). Taxa mediana do dia em cada prazo e DI da B3 no mesmo dia e prazo, interpolado.",
  );
  const c5 = S.curva.find((r) => r[0] === "5Y");
  if (c5)
    leitura(
      s,
      `No prazo de cinco anos, o swap de ${fd(c5[1])} saiu a ${pct2(c5[2])}, contra ${pct2(c5[3])} do DI: ${Math.abs(c5[4])} bps ${c5[4] < 0 ? "abaixo" : "acima"}. A mediana desde ${fd(S.desde)} é ${f0(S.mediana["5Y"])} bps, então a diferença está ${Math.abs(c5[4] - S.mediana["5Y"]) <= 8 ? "perto do normal" : c5[4] < S.mediana["5Y"] ? "mais negativa do que o normal" : "menos negativa do que o normal"}.`,
    );
  tabela(
    s,
    ["Prazo", "Último negócio", "Swap (%)", "DI da B3 (%)", "Diferença (bps)", "Negócios", "Volume (R$ milhões)"],
    S.curva.map((r) => [nomePrazo(r[0]), fd(r[1]), f2(r[2]), f2(r[3]), (r[4] > 0 ? "+" : "") + f0(r[4]), f0(r[5]), f0(r[6])]),
  );
  const ser = (ps) => ps.map((p, i) => ({nome: nomePrazo(p), cor: COR[i], pontos: true, rows: serie(S.dif[p])}));
  blocoSeries(
    s,
    est("swapsBRL"),
    [
      ["a", "Dois, cinco e oito anos", () => ser(["2Y", "5Y", "8Y"])],
      ["b", "Três, quatro e seis anos", () => ser(["3Y", "4Y", "6Y"])],
    ],
    d,
    {preset: "12 meses", fy: f0, fTip: (v) => f1(v) + " bps", zero: true, H: 280, aria: "Swap em reais menos DI, em pontos-base"},
  );
  explica(
    s,
    "diferença em torno do normal: os dois mercados dizem a mesma coisa. Mudança rápida: investidor de fora apostando ou se protegendo antes, ou mais, do que o local.",
    "mostra a pressão do estrangeiro sobre o juro brasileiro nos prazos longos.",
  );
  nota(
    s,
    `O swap longo costuma ficar abaixo do DI, em parte por diferenças de contrato, garantia e forma de pagamento: o que informa é a mudança, não o nível. Há poucos negócios por dia, e nem todo prazo negocia. ${S.fora} ${S.fora === 1 ? "taxa" : "taxas"} a mais de ${f1(S.limite)} ponto do DI ${S.fora === 1 ? "ficou" : "ficaram"} fora.`,
  );
  depois("Curva prefixada", [s]);
}
