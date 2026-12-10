/** Relatório interno de cálculo da proposta (PDF), para a Gerência: custo,
 * impostos, comissão, negociação e margem; um quadro por item com equipe,
 * custos linha a linha, memória de cálculo, avisos e ajustes; e a tabela de
 * preços usada. NÃO é o documento do cliente (lib/propostas/documento.tsx). */
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatarMoeda } from "@/lib/extenso";
import { ROTULO_FUNCAO, ROTULO_GRUPO, type Funcao, type ItemCalculado } from "./calculo";
import { itensDaPlanilha, type DadosConsolidado, type DadosPlanilha, type PropostaConsolidada } from "./planilha";

const cor = { titulo: "#0f5cad", linha: "#c7cdd6", fraco: "#5b6472", fundo: "#eef2f7", alerta: "#b42318", aviso: "#7a5a00" };

const s = StyleSheet.create({
  pagina: { paddingTop: 30, paddingBottom: 44, paddingHorizontal: 34, fontSize: 9, fontFamily: "Helvetica", color: "#111" },
  topo: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  logo: { width: 110 },
  marca: { fontSize: 12, fontFamily: "Helvetica-Bold", color: cor.titulo },
  confidencial: { fontSize: 8.5, fontFamily: "Helvetica-Bold", color: cor.alerta, textAlign: "right" },
  h1: { fontSize: 15, fontFamily: "Helvetica-Bold", color: cor.titulo, marginBottom: 4 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", color: cor.titulo, marginTop: 12, marginBottom: 5 },
  h3: { fontSize: 9.5, fontFamily: "Helvetica-Bold", marginBottom: 3 },
  dado: { flexDirection: "row", marginBottom: 1.5 },
  rot: { width: 110, color: cor.fraco },
  cab: { flexDirection: "row", backgroundColor: cor.fundo, paddingVertical: 3, paddingHorizontal: 4, fontFamily: "Helvetica-Bold", fontSize: 8 },
  linha: { flexDirection: "row", paddingVertical: 2.5, paddingHorizontal: 4, borderBottomWidth: 0.5, borderBottomColor: cor.linha },
  forte: { fontFamily: "Helvetica-Bold" },
  item: { marginTop: 10, borderWidth: 0.5, borderColor: cor.linha, borderRadius: 3, padding: 6 },
  memoria: { fontSize: 8, color: "#333", marginBottom: 1 },
  aviso: { fontSize: 8, color: cor.aviso, marginBottom: 1 },
  fraco: { color: cor.fraco },
  rodape: { position: "absolute", bottom: 18, left: 34, right: 34, fontSize: 7, color: cor.fraco, textAlign: "center" },
});

const R$ = (n: number) => `R$ ${formatarMoeda(n)}`;
/** As fontes padrão do PDF (Helvetica) só têm os caracteres do Windows-1252:
 *  troca os símbolos da memória de cálculo que ficariam ilegíveis. */
const WIN1252_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
export function textoPdf(v: string): string {
  return v.replace(/⌈\s*/g, "arred. p/ cima(").replace(/\s*⌉/g, ")").replace(/π/g, "pi").replace(/≈/g, "~").replace(/≥/g, ">=").replace(/≤/g, "<=")
    .replace(/→/g, "->").replace(/−/g, "-").replace(/\u00a0|\u202f/g, " ")
    .replace(/[^\u0000-\u00ff]/g, (c) => (WIN1252_EXTRA.includes(c) ? c : "?"));
}
const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
const qtd = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const nomeItem = (i: ItemCalculado) => `${i.titulo}${i.equipamento ? ` — ${i.equipamento}` : ""}`;
const equipeTexto = (i: ItemCalculado) =>
  (Object.entries(i.equipe) as [Funcao, number][]).filter(([, n]) => n > 0).map(([f, n]) => `${n} ${ROTULO_FUNCAO[f]}`).join(", ") || "—";

function Celulas({ c, w, cab }: { c: (string | number)[]; w: (number | "flex")[]; cab?: boolean }) {
  return (
    <View style={cab ? s.cab : s.linha} wrap={false}>
      {c.map((x, k) => (
        <Text key={k} style={w[k] === "flex" ? { flex: 1, paddingRight: 4 } : { width: w[k] as number, textAlign: k === 0 ? "left" : "right" }}>{x}</Text>
      ))}
    </View>
  );
}

export interface DadosRelatorio extends DadosPlanilha { logo?: Buffer | null }

const tituloRev = (d: DadosPlanilha) => `${d.titulo}${d.revisao > 1 ? ` (Rev. ${d.revisao})` : ""}`;

function Topo({ logo, geradoEm, geradoPor }: { logo?: Buffer | null; geradoEm: string; geradoPor: string | null }) {
  return (
    <View style={s.topo}>
      {logo ? <Image style={s.logo} src={{ data: logo, format: "png" }} /> : <Text style={s.marca}>ASP — Advanced Services Provider</Text>}
      <View>
        <Text style={s.confidencial}>RELATÓRIO INTERNO — NÃO ENVIAR AO CLIENTE</Text>
        <Text style={[s.fraco, { textAlign: "right", fontSize: 8 }]}>Gerado em {geradoEm}{geradoPor ? ` por ${geradoPor}` : ""}</Text>
      </View>
    </View>
  );
}

export function RelatorioInterno(d: DadosRelatorio) {
  return (
    <Document title={`Cálculo interno — ${tituloRev(d)}`} author="ASP — Advanced Services Provider">
      <PaginaProposta {...d} />
    </Document>
  );
}

/** Página (com as quebras) do cálculo de uma proposta. */
function PaginaProposta(d: DadosRelatorio & { prefixo?: string }) {
  const t = d.resultado.totais;
  const itens = itensDaPlanilha(d.resultado);
  const p = d.parametros;
  const titulo = tituloRev(d);
  return (
      <Page size="A4" style={s.pagina}>
        <Topo logo={d.logo} geradoEm={d.geradoEm} geradoPor={d.geradoPor} />
        <Text style={s.h1}>{d.prefixo || ""}Cálculo da proposta — {textoPdf(titulo)}</Text>
        <View style={s.dado}><Text style={s.rot}>Cliente</Text><Text>{d.cliente || "—"}</Text></View>
        <View style={s.dado}><Text style={s.rot}>Local</Text><Text>{d.local || "—"}</Text></View>
        <View style={s.dado}><Text style={s.rot}>Situação</Text><Text>{d.situacao}</Text></View>
        <View style={s.dado}><Text style={s.rot}>Distância da base</Text><Text>{d.distanciaKm == null ? "não informada (estimada)" : `${qtd(d.distanciaKm)} km`}</Text></View>
        {d.resultado.estimado && <Text style={[s.aviso, { marginTop: 3 }]}>Proposta estimada: há dados em branco no questionário (ver avisos dos itens).</Text>}

        <Text style={s.h2}>Composição do preço (sem opcionais)</Text>
        {([
          ["Custo operacional", t.custo, t.preco ? (t.custo / t.preco) * 100 : 0],
          [`Impostos (${pct(p.pct_impostos ?? 0)})`, t.impostos, p.pct_impostos ?? 0],
          [`Comissão (${pct(p.pct_comissao ?? 0)})`, t.comissao, p.pct_comissao ?? 0],
          [`Negociação (${pct(p.pct_negociacao ?? 0)})`, t.negociacao, p.pct_negociacao ?? 0],
          ["Margem", t.margem, t.margemPct],
        ] as [string, number, number][]).map(([r, v, x]) => <Celulas key={r} c={[r, R$(v), pct(x)]} w={["flex", 90, 60]} />)}
        <View style={[s.linha, s.forte]} wrap={false}>
          <Text style={{ flex: 1 }}>Preço</Text><Text style={{ width: 90, textAlign: "right" }}>{R$(t.preco)}</Text><Text style={{ width: 60, textAlign: "right" }}>100%</Text>
        </View>
        <Text style={{ marginTop: 4, color: t.abaixoMinimo ? cor.alerta : cor.fraco }}>
          Margem {pct(t.margemPct)} · mínima {pct(t.margemMinima)}{t.abaixoMinimo ? " — ABAIXO DO MÍNIMO (precisa da Gerência)" : ""} · prazo {t.prazoDias} dias
          {t.precoComOpcionais !== t.preco ? ` · com opcionais: ${R$(t.precoComOpcionais)} (custo ${R$(t.custoComOpcionais)}), ${t.prazoComOpcionais} dias` : ""}
        </Text>

        <Text style={s.h2}>Itens</Text>
        <Celulas cab c={["Item", "Dias", "Custo", "Margem", "Preço"]} w={["flex", 34, 74, 46, 74]} />
        {itens.map((i) => (
          <Celulas key={i.id} w={["flex", 34, 74, 46, 74]}
            c={[textoPdf(`${nomeItem(i)}${i.opcional ? " (opcional)" : ""}${i.paralelo ? " (paralelo)" : ""}${i.estimado ? " (estimado)" : ""}${i.ajustado ? " (ajustado)" : ""}`),
              qtd(i.dias), R$(i.custo), pct(i.margemPct), R$(i.preco)]} />
        ))}
        {d.resultado.avisos.length > 0 && (
          <View style={{ marginTop: 6 }}>{d.resultado.avisos.map((a, k) => <Text key={k} style={s.aviso}>Aviso: {textoPdf(a)}</Text>)}</View>
        )}

        <Text style={s.h2} break>Detalhe por item</Text>
        {itens.map((i, n) => {
          const aj = d.ajustes[i.id];
          return (
            <View key={i.id} style={s.item} wrap>
              <Text style={s.h3}>{n + 1}. {nomeItem(i)}</Text>
              <Text style={[s.fraco, { marginBottom: 3 }]}>
                {qtd(i.dias)} dia(s){i.diasCalculados !== i.dias ? ` (calculados ${qtd(i.diasCalculados)})` : ""} · equipe: {equipeTexto(i)}
                {i.robo ? " · com robô" : ""}{i.opcional ? " · opcional" : ""}{i.paralelo ? " · em paralelo" : ""}
              </Text>
              <Celulas cab c={["Custo", "Qtd", "Unid.", "Unitário", "Total"]} w={["flex", 40, 40, 66, 70]} />
              {i.custos.map((c, k) => (
                <Celulas key={k} c={[textoPdf(`${ROTULO_GRUPO[c.grupo] || c.grupo}: ${c.descricao}`), qtd(c.qtd), c.unidade, R$(c.unitario), R$(c.total)]} w={["flex", 40, 40, 66, 70]} />
              ))}
              <View style={[s.linha, s.forte]} wrap={false}>
                <Text style={{ flex: 1 }}>Custo {R$(i.custo)} · margem {pct(i.margemPct)}</Text>
                <Text style={{ width: 120, textAlign: "right" }}>Preço {R$(i.preco)}</Text>
              </View>
              {i.memoria.length > 0 && <View style={{ marginTop: 4 }}>{i.memoria.map((m, k) => <Text key={k} style={s.memoria}>{textoPdf(m)}</Text>)}</View>}
              {i.avisos.map((a, k) => <Text key={k} style={s.aviso}>Aviso: {textoPdf(a)}</Text>)}
              {i.nota ? <Text style={s.memoria}>Nota: {textoPdf(i.nota)}</Text> : null}
              {aj?.justificativa ? <Text style={[s.memoria, s.forte]}>Ajuste: {textoPdf(aj.justificativa)}</Text> : null}
            </View>
          );
        })}

        <Text style={s.h2} break>Tabela de preços usada no cálculo</Text>
        <Celulas cab c={["Parâmetro", "Valor", "Unidade"]} w={["flex", 80, 70]} />
        {Object.keys(p).sort((a, b) => (d.rotulos[a]?.rotulo || a).localeCompare(d.rotulos[b]?.rotulo || b, "pt-BR")).map((k) => (
          <Celulas key={k} c={[d.rotulos[k]?.rotulo || k, qtd(p[k]), d.rotulos[k]?.unidade || ""]} w={["flex", 80, 70]} />
        ))}

        <Text style={s.rodape} fixed render={({ pageNumber, totalPages }) => `ASP · cálculo interno · ${textoPdf(titulo)} · página ${pageNumber} de ${totalPages}`} />
      </Page>
  );
}

export async function gerarRelatorioInterno(d: DadosRelatorio): Promise<Buffer> {
  return renderToBuffer(<RelatorioInterno {...d} />);
}

/** Relatório de várias propostas: 1ª página com o consolidado (uma linha
 *  por proposta e os totais) e depois o cálculo de cada uma. */
export function RelatorioConsolidado(c: DadosConsolidado & { logo?: Buffer | null }) {
  const W: (number | "flex")[] = [18, "flex", 52, 70, 70, 44, 70, 70];
  const soma = (f: (d: PropostaConsolidada) => number) => c.propostas.reduce((a, d) => a + f(d), 0);
  const preco = soma((d) => d.resultado.totais.preco), margem = soma((d) => d.resultado.totais.margem);
  const aceito = soma((d) => d.valorAceito || 0);
  return (
    <Document title={`Cálculo interno — ${c.titulo}`} author="ASP — Advanced Services Provider">
      <Page size="A4" style={s.pagina}>
        <Topo logo={c.logo} geradoEm={c.geradoEm} geradoPor={c.geradoPor} />
        <Text style={s.h1}>Cálculo das propostas — {textoPdf(c.titulo)}</Text>
        <Text style={[s.fraco, { marginBottom: 8 }]}>{textoPdf(c.filtro)} · {c.propostas.length} proposta(s) · valores sem os opcionais</Text>
        <Celulas cab c={["Nº", "Proposta / cliente", "Situação", "Custo", "Preço", "Margem", "Margem R$", "Aceito"]} w={W} />
        {c.propostas.map((d, k) => {
          const t = d.resultado.totais;
          return (
            <Celulas key={k} w={W} c={[String(k + 1),
              textoPdf(`${tituloRev(d)}${d.cliente ? ` · ${d.cliente}` : ""}${d.enviadaEm ? ` · enviada ${d.enviadaEm}` : ""}`),
              d.situacao, R$(t.custo), R$(t.preco), pct(t.margemPct), R$(t.margem), d.valorAceito == null ? "—" : R$(d.valorAceito)]} />
          );
        })}
        <View style={[s.linha, s.forte]} wrap={false}>
          <Text style={{ width: 18 }} /><Text style={{ flex: 1 }}>Total</Text><Text style={{ width: 52 }} />
          <Text style={{ width: 70, textAlign: "right" }}>{R$(soma((d) => d.resultado.totais.custo))}</Text>
          <Text style={{ width: 70, textAlign: "right" }}>{R$(preco)}</Text>
          <Text style={{ width: 44, textAlign: "right" }}>{pct(preco > 0 ? (margem / preco) * 100 : 0)}</Text>
          <Text style={{ width: 70, textAlign: "right" }}>{R$(margem)}</Text>
          <Text style={{ width: 70, textAlign: "right" }}>{R$(aceito)}</Text>
        </View>
        <Text style={[s.fraco, { marginTop: 6, fontSize: 8 }]}>
          Impostos {R$(soma((d) => d.resultado.totais.impostos))} · comissão {R$(soma((d) => d.resultado.totais.comissao))} · negociação {R$(soma((d) => d.resultado.totais.negociacao))}.
          As revisões substituídas também entram na lista e no total. O cálculo de cada proposta vem nas páginas seguintes, na mesma ordem.
        </Text>
        <Text style={s.rodape} fixed render={({ pageNumber, totalPages }) => `ASP · cálculo interno · ${textoPdf(c.titulo)} · página ${pageNumber} de ${totalPages}`} />
      </Page>
      {c.propostas.map((d, k) => <PaginaProposta key={k} {...d} logo={c.logo} prefixo={`${k + 1}. `} />)}
    </Document>
  );
}

export async function gerarRelatorioConsolidado(c: DadosConsolidado & { logo?: Buffer | null }): Promise<Buffer> {
  return renderToBuffer(<RelatorioConsolidado {...c} />);
}
