/** Documentos da ASP anexados à proposta (cartão CNPJ, contrato social,
 *  certidões…). O Comercial envia o arquivo uma vez (PDF, JPG ou PNG); o
 *  servidor guarda cada página como imagem (storage, propostas/documentos/) e
 *  a lista fica em gp_propostas_config (chave documentos_asp). Em cada
 *  proposta o Comercial marca quais entram, na seção "DOCUMENTOS ASP". */

export interface DocumentoAsp { id: string; nome: string; paginas: string[]; criado_em: string }

export const PASTA_DOCUMENTOS = "propostas/documentos";
export const MAX_DOCUMENTO_BYTES = 20 * 1024 * 1024;
export const MAX_PAGINAS_DOCUMENTO = 30;
export const MAX_DOCUMENTOS = 30;
export const ACEITA_DOCUMENTO = ".pdf,.jpg,.jpeg,.png";
export const MSG_MIGRACAO_DOCUMENTOS = "Os documentos da ASP precisam da migração 20270101100000_asp_propostas_documentos_asp no Supabase. Peça ao administrador para rodá-la.";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const RE_PAGINA_DOCUMENTO = /^doc:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg)$/;
export const idDeDocumento = (v: unknown): v is string => typeof v === "string" && RE_UUID.test(v);

/** Lista gravada na configuração → só entradas bem formadas. */
export function normalizarDocumentos(v: unknown): DocumentoAsp[] {
  if (!Array.isArray(v)) return [];
  const out: DocumentoAsp[] = [];
  for (const x of v as any[]) {
    if (!idDeDocumento(x?.id) || typeof x?.nome !== "string" || !Array.isArray(x?.paginas)) continue;
    const paginas = (x.paginas as unknown[]).filter((p): p is string => typeof p === "string" && RE_PAGINA_DOCUMENTO.test(`doc:${p}`)).slice(0, MAX_PAGINAS_DOCUMENTO);
    if (!paginas.length) continue;
    out.push({ id: x.id, nome: x.nome.slice(0, 120), paginas, criado_em: typeof x.criado_em === "string" ? x.criado_em : "" });
  }
  return out.slice(0, MAX_DOCUMENTOS);
}

/** Nome e tamanho do arquivo enviado. Erro em texto, ou a extensão. */
export function regraDoDocumento(nome: unknown, tamanho: unknown): { erro: string } | { ext: "pdf" | "jpg" | "png"; nome: string } {
  const n = typeof nome === "string" ? nome.replace(/[\\/\u0000-\u001f]/g, "").trim().slice(-200) : "";
  const e = (n.split(".").pop() || "").toLowerCase();
  const ext = e === "jpeg" ? "jpg" : e;
  if (!n || !["pdf", "jpg", "png"].includes(ext)) return { erro: "Envie o documento em PDF, JPG ou PNG." };
  const t = Number(tamanho);
  if (!Number.isFinite(t) || t <= 0) return { erro: "O arquivo está vazio." };
  if (t > MAX_DOCUMENTO_BYTES) return { erro: `Arquivo grande demais (máximo ${MAX_DOCUMENTO_BYTES / 1024 / 1024} MB).` };
  return { ext: ext as "pdf" | "jpg" | "png", nome: n };
}

/** Título do documento a partir do nome do arquivo ("Cartao_CNPJ.pdf" → "Cartao CNPJ"). */
export const tituloDoArquivo = (nome: string) => nome.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "Documento";

/** Converte o arquivo em páginas JPEG (largura máx. 1600 px, fundo branco).
 *  PDF: uma imagem por página (até MAX_PAGINAS_DOCUMENTO). Confere o tipo
 *  pelo conteúdo, não pelo nome. */
export async function paginasDoDocumento(arquivo: Buffer): Promise<{ erro: string } | { paginas: Buffer[]; cortado: boolean }> {
  const sharp = (await import("sharp")).default;
  const jpeg = (b: Buffer) => sharp(b).rotate().resize({ width: 1600, height: 2300, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
  const ehPdf = arquivo.subarray(0, 1024).includes("%PDF-");
  const ehJpg = arquivo[0] === 0xff && arquivo[1] === 0xd8;
  const ehPng = arquivo.length > 8 && arquivo.readUInt32BE(0) === 0x89504e47;
  try {
    if (ehPdf) {
      const { renderizarPaginasPdf } = await import("@/lib/pdfExtract");
      const brutas = await renderizarPaginasPdf(arquivo, 1600, MAX_PAGINAS_DOCUMENTO + 1);
      if (!brutas.length) return { erro: "Não foi possível ler as páginas do PDF." };
      const paginas: Buffer[] = [];
      for (const b of brutas.slice(0, MAX_PAGINAS_DOCUMENTO)) paginas.push(await jpeg(b));
      return { paginas, cortado: brutas.length > MAX_PAGINAS_DOCUMENTO };
    }
    if (ehJpg || ehPng) return { paginas: [await jpeg(arquivo)], cortado: false };
  } catch {
    return { erro: "Não foi possível ler o arquivo. Confira se ele abre normalmente e não tem senha." };
  }
  return { erro: "Envie o documento em PDF, JPG ou PNG." };
}
