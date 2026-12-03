/** Documento da proposta para o cliente (PDF), gerado no servidor
 * (@react-pdf/renderer, como o relatório da análise de TR). Mostra o preço
 * por item, o total e o total com opcionais, prazo, validade e condições.
 * Nunca mostra custo, margem, impostos ou memória de cálculo (seção 9.6). */
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatarMoeda } from "@/lib/extenso";
import type { ItemCalculado, ResultadoCalculo } from "./calculo";
import { somarDias } from "./fluxo";

const cor = { titulo: "#0f5cad", linha: "#c7cdd6", fraco: "#5b6472", fundo: "#eef2f7", opcional: "#7a5a00" };

const s = StyleSheet.create({
  pagina: { paddingTop: 34, paddingBottom: 48, paddingHorizontal: 40, fontSize: 10, fontFamily: "Helvetica", color: "#111" },
  topo: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 18 },
  logo: { width: 130 },
  marca: { fontSize: 13, fontFamily: "Helvetica-Bold", color: cor.titulo },
  ref: { fontSize: 8.5, color: cor.fraco, textAlign: "right" },
  h1: { fontSize: 17, fontFamily: "Helvetica-Bold", color: cor.titulo, marginBottom: 4 },
  rascunho: { fontSize: 9, fontFamily: "Helvetica-Bold", color: "#b42318", marginBottom: 6 },
  dados: { marginBottom: 14 },
  dado: { flexDirection: "row", marginBottom: 2 },
  rot: { width: 92, color: cor.fraco },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", color: cor.titulo, marginTop: 14, marginBottom: 6 },
  cab: { flexDirection: "row", backgroundColor: cor.fundo, paddingVertical: 4, paddingHorizontal: 6, fontFamily: "Helvetica-Bold", fontSize: 9 },
  linha: { flexDirection: "row", paddingVertical: 5, paddingHorizontal: 6, borderBottomWidth: 0.5, borderBottomColor: cor.linha },
  cItem: { flex: 1, paddingRight: 8 },
  cPrazo: { width: 70, textAlign: "right" },
  cValor: { width: 100, textAlign: "right" },
  nota: { fontSize: 8.5, color: cor.fraco, marginTop: 1 },
  total: { flexDirection: "row", paddingVertical: 6, paddingHorizontal: 6, fontFamily: "Helvetica-Bold", fontSize: 11 },
  totalOpc: { flexDirection: "row", paddingVertical: 3, paddingHorizontal: 6, fontSize: 10 },
  texto: { lineHeight: 1.45, marginBottom: 4 },
  rodape: { position: "absolute", bottom: 20, left: 40, right: 40, fontSize: 7.5, color: cor.fraco, textAlign: "center" },
});

const R$ = (n: number) => `R$ ${formatarMoeda(n)}`;
const dataBr = (iso: string) => iso.split("-").reverse().join("/");

export interface DadosDocumento {
  id: string;
  titulo: string;
  cliente: string | null;
  local: string | null;
  /** AAAA-MM-DD: data do envio (ou de hoje, na pré-visualização). */
  data: string;
  validadeDias: number;
  condicoes: string | null;
  /** Pré-visualização de proposta ainda não aprovada: marca "RASCUNHO". */
  rascunho: boolean;
  resultado: ResultadoCalculo;
  /** Número da revisão (1 = original; acima de 1 aparece "Rev. N"). */
  revisao?: number;
  /** PNG do logotipo (opcional). */
  logo?: Buffer | null;
}

/** Itens que vão para o cliente, principais e opcionais. */
export function itensDoDocumento(r: ResultadoCalculo) {
  // Sem os removidos e sem item de valor zero (ex.: integração que o cliente não pede).
  const vis = r.itens.filter((i) => !i.removido && !(i.tipo !== "servico" && i.preco <= 0));
  return { principais: vis.filter((i) => !i.opcional), opcionais: vis.filter((i) => i.opcional) };
}

function Linha({ i }: { i: ItemCalculado }) {
  return (
    <View style={s.linha} wrap={false}>
      <View style={s.cItem}>
        <Text>{i.titulo}{i.equipamento ? ` — ${i.equipamento}` : ""}</Text>
        {i.nota ? <Text style={s.nota}>{i.nota}</Text> : null}
      </View>
      <Text style={s.cPrazo}>{i.dias > 0 ? `${i.dias.toLocaleString("pt-BR")} dia${i.dias === 1 ? "" : "s"}` : "—"}</Text>
      <Text style={s.cValor}>{R$(i.preco)}</Text>
    </View>
  );
}

function Tabela({ itens }: { itens: ItemCalculado[] }) {
  return (
    <View>
      <View style={s.cab}>
        <Text style={s.cItem}>Serviço</Text><Text style={s.cPrazo}>Prazo</Text><Text style={s.cValor}>Valor</Text>
      </View>
      {itens.map((i) => <Linha key={i.id} i={i} />)}
    </View>
  );
}

export function DocumentoProposta(d: DadosDocumento) {
  const { principais, opcionais } = itensDoDocumento(d.resultado);
  const t = d.resultado.totais;
  const temOpcionais = opcionais.length > 0;
  const ref = `${d.id.slice(0, 8).toUpperCase()}${d.revisao && d.revisao > 1 ? ` Rev. ${d.revisao}` : ""}`;
  return (
    <Document title={`Proposta ${d.titulo}`} author="ASP — Advanced Services Provider">
      <Page size="A4" style={s.pagina}>
        <View style={s.topo}>
          {d.logo ? <Image style={s.logo} src={{ data: d.logo, format: "png" }} /> : <Text style={s.marca}>ASP — Advanced Services Provider</Text>}
          <View>
            <Text style={s.ref}>Proposta comercial</Text>
            <Text style={s.ref}>Ref. {ref} · {dataBr(d.data)}</Text>
          </View>
        </View>
        {d.rascunho && <Text style={s.rascunho}>RASCUNHO — PROPOSTA AINDA NÃO APROVADA, NÃO ENVIAR AO CLIENTE</Text>}
        <Text style={s.h1}>{d.titulo}</Text>
        <View style={s.dados}>
          {d.cliente && <View style={s.dado}><Text style={s.rot}>Cliente</Text><Text>{d.cliente}</Text></View>}
          {d.local && <View style={s.dado}><Text style={s.rot}>Local</Text><Text>{d.local}</Text></View>}
          <View style={s.dado}><Text style={s.rot}>Validade</Text><Text>{d.validadeDias} dias, até {dataBr(somarDias(d.data, d.validadeDias))}</Text></View>
        </View>

        <Text style={s.h2}>Escopo e preço</Text>
        <Tabela itens={principais} />
        <View style={s.total} wrap={false}>
          <Text style={s.cItem}>Total</Text>
          <Text style={s.cPrazo}>{t.prazoDias} dias</Text>
          <Text style={s.cValor}>{R$(t.preco)}</Text>
        </View>

        {temOpcionais && (
          <>
            <Text style={s.h2}>Itens opcionais</Text>
            <Text style={[s.texto, { color: cor.fraco, fontSize: 9 }]}>
              Contratados à parte, se o cliente quiser. Não estão no total acima.
            </Text>
            <Tabela itens={opcionais} />
            <View style={s.totalOpc} wrap={false}>
              <Text style={[s.cItem, { fontFamily: "Helvetica-Bold" }]}>Total com opcionais</Text>
              <Text style={s.cPrazo}>{t.prazoComOpcionais} dias</Text>
              <Text style={[s.cValor, { fontFamily: "Helvetica-Bold" }]}>{R$(t.precoComOpcionais)}</Text>
            </View>
          </>
        )}

        <Text style={s.h2}>Prazo de execução</Text>
        <Text style={s.texto}>
          {t.prazoDias} dias, contando mobilização, integração de segurança e execução dos serviços
          {temOpcionais && t.prazoComOpcionais !== t.prazoDias ? ` (${t.prazoComOpcionais} dias com os opcionais)` : ""}.
        </Text>

        {d.condicoes?.trim() ? (
          <>
            <Text style={s.h2}>Condições</Text>
            {d.condicoes.trim().split(/\n+/).map((p, k) => <Text key={k} style={s.texto}>{p}</Text>)}
          </>
        ) : null}

        <Text style={s.rodape} fixed render={({ pageNumber, totalPages }) => `ASP — Advanced Services Provider · Ref. ${ref} · página ${pageNumber} de ${totalPages}`} />
      </Page>
    </Document>
  );
}

export async function gerarPdfProposta(d: DadosDocumento): Promise<Buffer> {
  return renderToBuffer(<DocumentoProposta {...d} />);
}
