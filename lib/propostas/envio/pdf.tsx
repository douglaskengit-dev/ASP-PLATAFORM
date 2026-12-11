/** PDF da proposta no mesmo layout do Word (capa, carta, seções numeradas,
 *  cabeçalho com os logotipos e rodapé com o selo e a página). */
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { lerImagem, type ImagemLida } from "./arquivos";
import type { DocumentoProposta, Elemento } from "./tipos";

// Sem hifenização automática (o react-pdf quebra "Ba-timetria").
Font.registerHyphenationCallback((palavra) => [palavra]);

const AZUL = "#DAEEF3";
const CINZA = "#F2F2F2";
// Tabela de preços (como a 55/MG/26): cabeçalho azul, LC e preço em âmbar, total em cinza.
const AZUL_PRECO = "#0066FF", AMBAR = "#FFC000", CINZA_TOTAL = "#D9D9D9", VERMELHO = "#E00000";
const s = StyleSheet.create({
  pagina: { paddingTop: 96, paddingBottom: 70, paddingHorizontal: 42, fontSize: 10, fontFamily: "Helvetica", color: "#000" },
  topo: { position: "absolute", top: 22, left: 30, right: 30, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logoAsp: { width: 125 },
  logoAbendi: { width: 150 },
  rodape: { position: "absolute", bottom: 18, right: 36, flexDirection: "row", alignItems: "flex-end" },
  selo: { width: 58 },
  pag: { fontSize: 8, marginRight: 6, marginBottom: 46 },
  rascunho: { position: "absolute", top: 76, left: 42, right: 42, textAlign: "center", color: "#C00000", fontFamily: "Helvetica-Bold", fontSize: 9 },
  capaTitulo: { marginTop: 120, fontSize: 18, fontFamily: "Helvetica-Bold", textAlign: "center", paddingHorizontal: 20 },
  capaData: { marginTop: 70, fontSize: 18, fontFamily: "Helvetica-Bold", textAlign: "center" },
  capaTab: { marginTop: 80, borderWidth: 0.7, borderColor: "#000", flexDirection: "row" },
  confTit: { marginTop: 90, textAlign: "center", fontFamily: "Helvetica-Bold" },
  confTxt: { textAlign: "center", fontSize: 9.5 },
  p: { textAlign: "justify", marginBottom: 6, fontSize: 10, lineHeight: 1.3 },
  li: { flexDirection: "row", marginBottom: 3, paddingLeft: 14 },
  bullet: { width: 12 },
  liTxt: { flex: 1, textAlign: "justify", fontSize: 10, lineHeight: 1.3 },
  h1: { fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 8 },
  h2: { fontSize: 11.5, fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 6 },
  b: { fontFamily: "Helvetica-Bold" },
  tab: { borderTopWidth: 0.7, borderLeftWidth: 0.7, borderColor: "#000", marginBottom: 10 },
  tr: { flexDirection: "row" },
  td: { borderRightWidth: 0.7, borderBottomWidth: 0.7, borderColor: "#000", paddingVertical: 2.5, paddingHorizontal: 4, fontSize: 9, justifyContent: "center" },
  legenda: { fontSize: 8.5, fontFamily: "Helvetica-Oblique", textAlign: "center", marginTop: 2 },
});

/** Texto com **negrito**. */
function Rico({ t, style, minPresenceAhead }: { t: string; style?: any; minPresenceAhead?: number }) {
  const partes = t.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <Text style={style} minPresenceAhead={minPresenceAhead}>
      {partes.map((p, k) => (/^\*\*[^*]+\*\*$/.test(p) ? <Text key={k} style={s.b}>{p.slice(2, -2)}</Text> : p))}
    </Text>
  );
}

function Celula({ larg, children, fundo, alinhar, negrito, cor }: { larg: number | string; children: any; fundo?: string; alinhar?: "left" | "center" | "right"; negrito?: boolean; cor?: string }) {
  return (
    <View style={[s.td, { width: larg as any, backgroundColor: fundo }]}>
      <Text style={[{ textAlign: alinhar || "left" }, negrito ? s.b : {}, cor ? { color: cor } : {}]}>{children}</Text>
    </View>
  );
}

type Imgs = Map<string, ImagemLida | null>;

/** "**Limpeza:**" ou texto terminado em ":" — fica com o que vem depois. */
const tituloDeLista = (t: string) => /^\*\*[^*]+\*\*:?$/.test(t.trim()) || t.trim().endsWith(":");
/** Elementos de altura limitada: podem ficar presos ao título anterior. */
const curto = (e?: Elemento) => !!e && (e.t === "imagens" || e.t === "ficha" || e.t === "valores" || e.t === "termo"
  || (e.t === "tabela" && e.linhas.length <= 8) || (e.t === "precos" && e.itens.length <= 8));

/** Elementos em sequência; subtítulo + elemento curto não se separam na quebra de página. */
function Elementos({ els, sec, cont, imgs, titulo }: { els: Elemento[]; sec: number; cont: { n: number }; imgs: Imgs; titulo?: any }) {
  const out: any[] = [];
  let i = 0;
  if (titulo) {
    // Título da seção nunca fica sozinho no pé da página: vai junto com o
    // primeiro elemento curto, ou com o parágrafo de abertura (e o elemento
    // curto logo depois dele, como a tabela do stand-by).
    const n = curto(els[0]) ? 1 : els[0]?.t === "p" ? (curto(els[1]) ? 2 : 1) : 0;
    if (n) { out.push(<View key="t" wrap={false}>{titulo}{els.slice(0, n).map((e, k) => <Elem key={k} e={e} sec={sec} cont={cont} imgs={imgs} />)}</View>); i = n; }
    else out.push(<View key="t">{titulo}</View>);
  }
  for (; i < els.length; i++) {
    const e = els[i];
    if ((e.t === "sub" || (e.t === "p" && tituloDeLista(e.texto))) && curto(els[i + 1])) {
      out.push(<View key={i} wrap={false}><Elem e={e} sec={sec} cont={cont} imgs={imgs} /><Elem e={els[i + 1]} sec={sec} cont={cont} imgs={imgs} /></View>);
      i++;
    } else out.push(<Elem key={i} e={e} sec={sec} cont={cont} imgs={imgs} />);
  }
  return <>{out}</>;
}

function Elem({ e, sec, cont, imgs }: { e: Elemento; sec: number; cont: { n: number }; imgs: Imgs }) {
  switch (e.t) {
    case "p": return <Rico t={e.texto} style={e.destaque ? [s.p, s.b, { color: VERMELHO, textAlign: "left" }] : s.p} minPresenceAhead={tituloDeLista(e.texto) ? 40 : undefined} />;
    case "lista":
      return <View style={{ marginBottom: 4 }}>{e.itens.map((i, k) => (
        <View key={k} style={s.li} wrap={false}><Text style={s.bullet}>•</Text><Rico t={i} style={s.liTxt} /></View>
      ))}</View>;
    case "sub": return <Text style={s.h2} minPresenceAhead={70}>{sec}.{++cont.n} {e.texto}</Text>;
    case "termo":
      return <View wrap={false}>
        <Text style={[s.b, { marginTop: 6, marginBottom: 2 }]}>{sec}.{++cont.n} {e.titulo}</Text>
        <View style={s.li}><Text style={s.bullet}>•</Text><Text style={s.liTxt}>{e.valor}</Text></View>
      </View>;
    case "ficha": {
      const fotos = (e.imagens || []).filter((i) => imgs.get(i.src)).slice(0, 2);
      // Linha sem valor = subtítulo dentro da ficha.
      const linhas = e.linhas.map(([a, b], k) => (b
        ? <View key={k} style={{ flexDirection: "row", marginBottom: 1.5 }}>
            <Text style={[s.b, { width: fotos.length ? "42%" : "37%" }]}>{a}{a.endsWith(":") ? "" : ":"}</Text><Text style={{ flex: 1 }}>{b}</Text>
          </View>
        : <Text key={k} style={[s.b, { marginTop: k ? 5 : 0, marginBottom: 2 }]}>{a}</Text>));
      return <View style={{ marginBottom: 8 }} wrap={false}>
        {e.titulo ? <Text style={[s.b, { marginBottom: 2 }]}>{e.titulo}</Text> : null}
        {fotos.length ? <View style={{ flexDirection: "row" }}>
          <View style={{ width: "60%", paddingRight: 8 }}>{linhas}</View>
          {/* Fotos ao lado das características. */}
          <View style={{ width: "40%", alignItems: "center", justifyContent: "center" }}>
            {fotos.map((i, k) => {
              const im = imgs.get(i.src)!;
              // A foto acompanha a altura das características (ficha curta = foto menor).
              const maxA = fotos.length > 1 ? 105 : Math.max(75, Math.min(150, e.linhas.length * 13 + 10));
              let w = 195, h = (w * im.altura) / im.largura;
              if (h > maxA) { h = maxA; w = (h * im.largura) / im.altura; }
              return <View key={k} style={{ alignItems: "center", marginBottom: k < fotos.length - 1 ? 5 : 0 }}>
                <Image src={{ data: im.dados, format: im.formato }} style={{ width: w, height: h }} />
                {i.legenda ? <Text style={s.legenda}>{i.legenda}</Text> : null}
              </View>;
            })}
          </View>
        </View> : linhas}
      </View>;
    }
    case "tabela": {
      const n = e.cab.length;
      const soma = e.larguras?.length === n ? e.larguras.reduce((a, b) => a + b, 0) : 0;
      const larg = (j: number) => (soma ? `${(e.larguras![j] / soma) * 100}%` : `${100 / n}%`);
      return <View style={s.tab}>
        {e.titulo ? <View style={s.tr}><Celula larg="100%" fundo={AZUL} alinhar="center" negrito>{e.titulo}</Celula></View> : null}
        <View style={s.tr}>{e.cab.map((c, k) => <Celula key={k} larg={larg(k)} fundo={AZUL} alinhar="center" negrito>{c}</Celula>)}</View>
        {e.linhas.map((l, k) => <View key={k} style={s.tr} wrap={false}>{l.map((c, j) => <Celula key={j} larg={larg(j)} alinhar="center">{c}</Celula>)}</View>)}
      </View>;
    }
    case "barras": {
      const max = Math.max(1, ...e.itens.map((b) => b.valor));
      const passo = Math.ceil(max / 5), topo = Math.ceil(max / passo) * passo, ALT = 150;
      const niveis = Array.from({ length: topo / passo + 1 }, (_, k) => k * passo);
      return <View wrap={false} style={{ marginTop: 6, marginBottom: 8 }}>
        <Text style={[s.b, { fontSize: 11, marginBottom: 6 }]}>{e.titulo}</Text>
        <View style={{ backgroundColor: "#F7F7F7", padding: 8 }}>
          {e.nota ? <Text style={{ fontSize: 8, color: "#555555", marginBottom: 10 }}>{e.nota}</Text> : null}
          <View style={{ flexDirection: "row" }}>
            <View style={{ width: 18, height: ALT }}>
              {niveis.map((n) => <Text key={n} style={{ position: "absolute", left: 0, bottom: (n / topo) * ALT - 4, fontSize: 7, color: "#666666" }}>{n}</Text>)}
            </View>
            <View style={{ flex: 1, height: ALT }}>
              {niveis.map((n) => <View key={n} style={{ position: "absolute", left: 0, right: 0, bottom: (n / topo) * ALT, borderBottomWidth: 0.5, borderBottomColor: "#D0D0D0", borderBottomStyle: "dashed" }} />)}
              <View style={{ flexDirection: "row", height: ALT, alignItems: "flex-end" }}>
                {e.itens.map((b, k) => <View key={k} style={{ flex: 1, paddingHorizontal: e.itens.length > 6 ? 4 : 12 }}>
                  <View style={{ height: (b.valor / topo) * ALT, backgroundColor: "#5B9EF5", borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                </View>)}
              </View>
            </View>
          </View>
          <View style={{ flexDirection: "row", marginLeft: 18, marginTop: 4 }}>
            {e.itens.map((b, k) => <Text key={k} style={{ flex: 1, fontSize: e.itens.length > 6 ? 6 : 7, color: "#555555", textAlign: "center", paddingHorizontal: 2 }}>{b.rotulo}</Text>)}
          </View>
        </View>
      </View>;
    }
    case "imagens": {
      const itens = e.itens.slice(0, 3).filter((i) => imgs.get(i.src));
      if (!itens.length) return null;
      const n = itens.length;
      const maxL = n === 1 ? 330 : 500 / n - 10;
      const maxA = n === 1 ? 260 : 180;
      return <View wrap={false} style={{ marginBottom: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-around", alignItems: "flex-end" }}>
          {itens.map((i, k) => {
            const im = imgs.get(i.src)!;
            let w = maxL, h = (w * im.altura) / im.largura;
            if (h > maxA) { h = maxA; w = (h * im.largura) / im.altura; }
            return <View key={k} style={{ alignItems: "center", width: `${100 / n}%` }}>
              <Image src={{ data: im.dados, format: im.formato }} style={{ width: w, height: h }} />
              {i.legenda ? <Text style={s.legenda}>{i.legenda}</Text> : null}
            </View>;
          })}
        </View>
        {e.legenda ? <Text style={[s.legenda, { marginTop: 4 }]}>{e.legenda}</Text> : null}
      </View>;
    }
    case "pagina": {
      const im = imgs.get(e.src);
      if (!im) return null;
      let w = 511, h = (w * im.altura) / im.largura;
      if (h > 612) { h = 612; w = (h * im.largura) / im.altura; }
      return <View wrap={false} style={{ alignItems: "center", marginBottom: 6 }}><Image src={{ data: im.dados, format: im.formato }} style={{ width: w, height: h }} /></View>;
    }
    case "check":
      return <View style={s.tab}>
        <View style={s.tr} fixed>
          <Celula larg="74%" fundo={AZUL} alinhar="center" negrito>Item</Celula>
          <Celula larg="26%" fundo={AZUL} alinhar="center" negrito>Responsabilidade</Celula>
        </View>
        {e.grupos.map((g, k) => (
          <View key={k}>
            <View style={s.tr} wrap={false}>
              <Celula larg="74%" fundo={CINZA} negrito>{g.titulo}</Celula>
              <Celula larg="13%" fundo={CINZA} alinhar="center" negrito>ASP</Celula>
              <Celula larg="13%" fundo={CINZA} alinhar="center" negrito>CLIENTE</Celula>
            </View>
            {g.linhas.map((l, j) => (
              <View key={j} style={s.tr} wrap={false}>
                <Celula larg="74%">{l.texto}</Celula>
                <Celula larg="13%" alinhar="center">{l.asp ? "X" : "-"}</Celula>
                <Celula larg="13%" alinhar="center">{l.cliente ? "X" : "-"}</Celula>
              </View>
            ))}
          </View>
        ))}
      </View>;
    case "precos":
      return <View style={s.tab}>
        {e.titulo ? <View style={s.tr}><Celula larg="100%" fundo={AZUL_PRECO} cor="#FFFFFF" alinhar="center" negrito>{e.titulo}</Celula></View> : null}
        <View style={s.tr}>
          <Celula larg="8%" fundo={AZUL_PRECO} cor="#FFFFFF" alinhar="center" negrito>Item</Celula>
          {e.comLc ? <Celula larg="8%" fundo={AZUL_PRECO} cor="#FFFFFF" alinhar="center" negrito>LC</Celula> : null}
          <Celula larg={`${(e.comUnidade ? 53 : 67) - (e.comLc ? 8 : 0)}%`} fundo={AZUL_PRECO} cor="#FFFFFF" alinhar="center" negrito>{e.comUnidade ? "Serviço" : "Descrição"}</Celula>
          {e.comUnidade ? <Celula larg="14%" fundo={AZUL_PRECO} cor="#FFFFFF" alinhar="center" negrito>Unidade de Medida</Celula> : null}
          <Celula larg="25%" fundo={AZUL_PRECO} cor="#FFFFFF" alinhar="center" negrito>{e.comUnidade ? "Preço Unitário por unidade de medida" : "Preço do Item"}</Celula>
        </View>
        {e.itens.map((i, k) => (
          <View key={k} style={s.tr} wrap={false}>
            <Celula larg="8%" alinhar="center">{i.n}</Celula>
            {e.comLc ? <Celula larg="8%" fundo={AMBAR} alinhar="center">{i.lc || ""}</Celula> : null}
            <Celula larg={`${(e.comUnidade ? 53 : 67) - (e.comLc ? 8 : 0)}%`}>{i.descricao}</Celula>
            {e.comUnidade ? <Celula larg="14%" alinhar="center">{i.unidade || ""}</Celula> : null}
            <Celula larg="25%" fundo={AMBAR} alinhar="right">{i.preco}</Celula>
          </View>
        ))}
        {e.total ? <View style={s.tr} wrap={false}>
          <Celula larg="8%" fundo={CINZA_TOTAL}>{""}</Celula>
          <Celula larg="67%" fundo={CINZA_TOTAL} alinhar="right" negrito>{e.rotuloTotal || "Total"}</Celula>
          <Celula larg="25%" fundo={AMBAR} alinhar="right" negrito>{e.total}</Celula>
        </View> : null}
      </View>;
    case "valores":
      return <View wrap={false}>
        {e.titulo ? <Text style={[s.b, { marginTop: 4, marginBottom: 4 }]}>{e.titulo}</Text> : null}
        <View style={s.tab}>
          {e.linhas.map(([a, b], k) => (
            <View key={k} style={s.tr}><Celula larg="70%" negrito>{a}</Celula><Celula larg="30%" alinhar="right" negrito>{b}</Celula></View>
          ))}
        </View>
      </View>;
  }
}

function Moldura({ logos, rascunho }: { logos: Record<string, ImagemLida | null>; rascunho: boolean }) {
  return <>
    <View style={s.topo} fixed>
      {logos.asp ? <Image src={{ data: logos.asp.dados, format: logos.asp.formato }} style={s.logoAsp} /> : <Text style={s.b}>ASP — Advanced Services Provider</Text>}
      {logos.abendi ? <Image src={{ data: logos.abendi.dados, format: logos.abendi.formato }} style={s.logoAbendi} /> : null}
    </View>
    {rascunho ? <Text style={s.rascunho} fixed>RASCUNHO — PROPOSTA AINDA NÃO APROVADA, NÃO ENVIAR AO CLIENTE</Text> : null}
    <View style={s.rodape} fixed>
      <Text style={s.pag} render={({ pageNumber }) => String(pageNumber)} />
      {logos.selo ? <Image src={{ data: logos.selo.dados, format: logos.selo.formato }} style={s.selo} /> : null}
    </View>
  </>;
}

function Pdf({ d, imgs, logos, soSecoes }: { d: DocumentoProposta; imgs: Imgs; logos: Record<string, ImagemLida | null>; soSecoes?: boolean }) {
  const c = d.capa;
  const linhasCapa: [string, string][] = [["Att.:", c.att], ["Tel.:", c.tel], ["E-mail:", c.email]].filter(([, v]) => v) as [string, string][];
  const nAss = d.assinantes.length;
  // Altura reservada no pé da carta para as assinaturas (nome + até 3 linhas).
  const altAss = Math.max(0, ...d.assinantes.map((a) => 1 + [a.cargo, a.telefone, a.celular].filter(Boolean).length)) * 12 + 8;
  return (
    <Document title={c.titulo} author="ASP Serviços Industriais Ltda.">
      {!soSecoes && <>
      <Page size="A4" style={s.pagina}>
        <Moldura logos={logos} rascunho={d.rascunho} />
        <Text style={s.capaTitulo}>{c.titulo}</Text>
        <Text style={s.capaData}>{c.mesAno}</Text>
        <View style={s.capaTab}>
          <View style={{ width: "79%" }}>
            {[["Preparado para:", c.cliente] as [string, string], ...linhasCapa].map(([r, v], k) => (
              <View key={k} style={[s.tr, { borderBottomWidth: k < linhasCapa.length ? 0.7 : 0, borderColor: "#000" }]}>
                <Text style={[s.b, { width: "22%", padding: 6, borderRightWidth: 0.7, borderColor: "#000" }]}>{r}</Text>
                <Text style={[{ flex: 1, padding: 6 }, k === 0 ? s.b : {}]}>{v}</Text>
              </View>
            ))}
          </View>
          <View style={{ width: "21%", borderLeftWidth: 0.7, borderColor: "#000", justifyContent: "center", alignItems: "center", padding: 4 }}>
            <Text style={{ fontSize: 12, textAlign: "center" }}>Proposta</Text>
            <Text style={{ fontSize: 12, textAlign: "center" }}>{c.numero}</Text>
          </View>
        </View>
        <Text style={s.confTit}>NOTA DE CONFIDENCIALIDADE</Text>
        <Text style={s.confTxt}>O conteúdo desta proposta é estritamente confidencial, e não deverá ser repassado a terceiros sem a autorização por escrito da ASP Serviços Industriais Ltda.</Text>
      </Page>

      <Page size="A4" style={[s.pagina, { paddingBottom: 88 + altAss }]}>
        <Moldura logos={logos} rascunho={d.rascunho} />
        <Text style={{ textAlign: "right", marginBottom: 16 }}>{d.carta.cidadeData}</Text>
        <Text>À</Text>
        <Text style={[s.b, { marginBottom: 10 }]}>{d.carta.cliente}</Text>
        {d.carta.att ? <Text style={[s.b, { marginBottom: 10 }]}>Att. {d.carta.att}</Text> : null}
        <Text style={{ marginBottom: 12 }}>{d.carta.saudacao}</Text>
        <Text style={[s.b, { marginBottom: 12, textAlign: "justify" }]}>{d.carta.ref}</Text>
        <Elementos els={d.carta.elementos.slice(0, -1)} sec={0} cont={{ n: 0 }} imgs={imgs} />
        {/* O fecho não fica sozinho numa página: vai junto com o último parágrafo. */}
        <View wrap={false}>
          <Elementos els={d.carta.elementos.slice(-1)} sec={0} cont={{ n: 0 }} imgs={imgs} />
          <Text style={{ marginTop: 12 }}>{d.carta.fecho}</Text>
        </View>
        {/* Assinatura sempre no pé da página em que a carta termina (a página
            reserva esse espaço no paddingBottom). */}
        <View fixed style={{ position: "absolute", left: 42, right: 42, bottom: 88 }}
          render={(pg) => (pg.subPageNumber === (pg as { subPageTotalPages?: number }).subPageTotalPages
            ? <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                {d.assinantes.map((a, k) => {
                  const al = nAss > 1 && k === nAss - 1 ? "right" : "left";
                  return <View key={k} style={{ width: `${100 / nAss}%` }}>
                    <Text style={[s.b, { textAlign: al }]}>{a.nome}</Text>
                    {[a.cargo, a.telefone, a.celular].filter(Boolean).map((v, j) => <Text key={j} style={{ textAlign: al }}>{v}</Text>)}
                  </View>;
                })}
              </View>
            : null)} />
      </Page>
      </>}

      <Page size="A4" style={s.pagina}>
        <Moldura logos={logos} rascunho={d.rascunho} />
        {d.secoes.map((sec, k) => {
          const cont = { n: 0 };
          return <View key={k}>
            <Elementos els={sec.elementos} sec={k + 1} cont={cont} imgs={imgs}
              titulo={<Text style={s.h1} minPresenceAhead={90} break={sec.elementos[0]?.t === "pagina"}>{k + 1}. {sec.titulo}</Text>} />
          </View>;
        })}
      </Page>
    </Document>
  );
}

function fontes(d: DocumentoProposta): string[] {
  const out = new Set<string>();
  const ver = (e: Elemento) => {
    if (e.t === "imagens") e.itens.forEach((i) => out.add(i.src));
    if (e.t === "pagina") out.add(e.src);
    if (e.t === "ficha") (e.imagens || []).forEach((i) => out.add(i.src));
  };
  d.carta.elementos.forEach(ver);
  d.secoes.forEach((x) => x.elementos.forEach(ver));
  return Array.from(out);
}

/** soSecoes: só as seções, sem capa e carta (prévia de um texto da biblioteca). */
export async function gerarPdfEnvio(d: DocumentoProposta, opts: { soSecoes?: boolean } = {}): Promise<Buffer> {
  const imgs: Imgs = new Map();
  for (const src of fontes(d)) imgs.set(src, await lerImagem(src));
  const logos = {
    asp: await lerImagem("modelo:logo-asp.png"),
    abendi: await lerImagem("modelo:logo-abendi.jpg"),
    selo: await lerImagem("modelo:selo-rodape.png"),
  };
  return renderToBuffer(<Pdf d={d} imgs={imgs} logos={logos} soSecoes={opts.soSecoes} />);
}
