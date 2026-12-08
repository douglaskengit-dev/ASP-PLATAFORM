/** PDF do relatório diário do Comercial ("Tarefas do dia"). */
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { textoPdf } from "@/lib/propostas/relatorio";
import { dataBr, type Prioridade, type RelatorioComercial } from "./relatorio-comercial";

const cor = { titulo: "#0f5cad", linha: "#c7cdd6", fraco: "#5b6472", fundo: "#eef2f7", atrasada: "#b42318", hoje: "#7a5a00" };

const s = StyleSheet.create({
  pagina: { paddingTop: 30, paddingBottom: 44, paddingHorizontal: 34, fontSize: 9, fontFamily: "Helvetica", color: "#111" },
  topo: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  logo: { width: 110 },
  marca: { fontSize: 12, fontFamily: "Helvetica-Bold", color: cor.titulo },
  h1: { fontSize: 15, fontFamily: "Helvetica-Bold", color: cor.titulo, marginBottom: 2 },
  sub: { fontSize: 9, color: cor.fraco, marginBottom: 8 },
  resumo: { flexDirection: "row", flexWrap: "wrap", backgroundColor: cor.fundo, padding: 6, borderRadius: 3, marginBottom: 4 },
  resumoItem: { width: "50%", fontSize: 8.5, lineHeight: 1.4 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", color: cor.titulo, marginTop: 12, marginBottom: 4 },
  tarefa: { flexDirection: "row", paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: cor.linha },
  selo: { width: 52, fontSize: 7, fontFamily: "Helvetica-Bold", paddingTop: 1 },
  corpo: { flex: 1 },
  titulo: { fontSize: 9, fontFamily: "Helvetica-Bold", lineHeight: 1.3 },
  detalhe: { fontSize: 8.5, lineHeight: 1.35, color: "#333" },
  meta: { fontSize: 7.5, color: cor.fraco, marginTop: 1 },
  vazio: { fontSize: 8.5, color: cor.fraco, fontStyle: "italic" },
  rodape: { position: "absolute", bottom: 18, left: 34, right: 34, fontSize: 7, color: cor.fraco, textAlign: "center" },
});

const ROT: Record<Prioridade, string> = { atrasada: "ATRASADA", hoje: "HOJE", normal: "" };
const COR: Record<Prioridade, string> = { atrasada: cor.atrasada, hoje: cor.hoje, normal: cor.fraco };
const t = (v: string) => textoPdf(v);

export interface DadosPdfTarefas { rel: RelatorioComercial; pessoa: string; geradoEm: string; logo?: Buffer | null }

function Doc({ rel, pessoa, geradoEm, logo }: DadosPdfTarefas) {
  return (
    <Document title={`Tarefas do dia — ${dataBr(rel.hoje)}`} author="ASP">
      <Page size="A4" style={s.pagina}>
        <View style={s.topo} fixed>
          {logo ? <Image style={s.logo} src={{ data: logo, format: "png" }} /> : <Text style={s.marca}>ASP — Advanced Services Provider</Text>}
          <Text style={{ fontSize: 8, color: cor.fraco }}>{t(`Gerado em ${geradoEm}`)}</Text>
        </View>
        <Text style={s.h1}>{t(`Tarefas do dia — ${dataBr(rel.hoje)}`)}</Text>
        <Text style={s.sub}>
          {t(`${pessoa}${rel.todas ? " (todas as tarefas do Comercial)" : ""} · ${rel.total} ${rel.total === 1 ? "tarefa" : "tarefas"}`
            + (rel.atrasadas ? ` · ${rel.atrasadas} ${rel.atrasadas === 1 ? "atrasada" : "atrasadas"}` : ""))}
        </Text>
        <View style={s.resumo}>
          {rel.secoes.map((sec) => <Text key={sec.id} style={s.resumoItem}>{t(`${sec.titulo}: ${sec.tarefas.length}`)}</Text>)}
        </View>
        {rel.secoes.map((sec) => (
          <View key={sec.id}>
            <Text style={s.h2} minPresenceAhead={40}>{t(`${sec.titulo} (${sec.tarefas.length})`)}</Text>
            {sec.tarefas.length === 0 ? <Text style={s.vazio}>{t(sec.vazio)}</Text> : sec.tarefas.map((x) => (
              <View key={x.chave} style={s.tarefa} wrap={false}>
                <Text style={[s.selo, { color: COR[x.prioridade] }]}>{ROT[x.prioridade]}</Text>
                <View style={s.corpo}>
                  <Text style={s.titulo}>{t(x.titulo)}</Text>
                  <Text style={s.detalhe}>{t(x.detalhe)}</Text>
                  <Text style={s.meta}>{t([x.cliente, rel.todas ? (x.responsavelNome ? `Resp.: ${x.responsavelNome}` : "Sem responsável") : null].filter(Boolean).join(" · "))}</Text>
                </View>
              </View>
            ))}
          </View>
        ))}
        <Text style={s.rodape} fixed render={({ pageNumber, totalPages }) => `Plataforma ASP — Tarefas do dia — página ${pageNumber} de ${totalPages}`} />
      </Page>
    </Document>
  );
}

export async function gerarPdfTarefas(d: DadosPdfTarefas): Promise<Buffer> {
  return renderToBuffer(<Doc {...d} />);
}
