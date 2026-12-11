/** Arquivos do modelo da proposta (lidos do disco pelo servidor; incluídos no
 *  pacote da função pela outputFileTracingIncludes do next.config.js). */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const PASTA = () => join(process.cwd(), "lib", "propostas", "modelo");

export async function lerModeloDocx(): Promise<Buffer> {
  return readFile(join(PASTA(), "proposta-base.docx"));
}

export interface ImagemLida { dados: Buffer; formato: "jpg" | "png"; largura: number; altura: number }

const cache = new Map<string, ImagemLida | null>();
/** Imagem usada quando a variante não existe na pasta do modelo. */
const RESERVA: Record<string, string> = { "cscan-circular.jpg": "cscan.jpg" };

/** "modelo:arquivo.jpg" → imagem da pasta do modelo; "foto:<uuid>.jpg" →
 *  foto enviada para a biblioteca (storage). Outra origem ou arquivo
 *  inexistente → null (a imagem é pulada, o documento sai mesmo assim). */
export async function lerImagem(src: string): Promise<ImagemLida | null> {
  if (cache.has(src)) return cache.get(src)!;
  let r: ImagemLida | null = null;
  const m = /^modelo:([a-z0-9][a-z0-9-]*\.(jpg|png))$/i.exec(src);
  if (m) {
    // Variante que ainda não tem arquivo próprio usa a imagem geral (ex.: C-Scan circular).
    for (const nome of [m[1], RESERVA[m[1]]]) {
      if (!nome || r) continue;
      try {
        const dados = await readFile(join(PASTA(), "imagens", nome));
        const t = tamanhoImagem(dados);
        if (t) r = { dados, ...t };
      } catch { r = null; }
    }
  }
  const f = /^foto:([0-9a-f-]{36}\.(jpg|png))$/.exec(src);
  if (f) {
    try {
      // Import tardio: o storage só é usado quando a proposta tem foto enviada.
      const { baixarArquivo } = await import("@/lib/processos/arquivos");
      const dados = await baixarArquivo(`propostas/biblioteca/${f[1]}`);
      const t = tamanhoImagem(dados);
      if (t) r = { dados, ...t };
    } catch {
      return null; // falha de rede não fica no cache: tenta de novo na próxima
    }
  }
  // Página de um documento da ASP (já gravada como JPEG pelo envio).
  const dc = /^doc:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg)$/.exec(src);
  if (dc) {
    try {
      const { baixarArquivo } = await import("@/lib/processos/arquivos");
      const dados = await baixarArquivo(`propostas/documentos/${dc[1]}`);
      const t = tamanhoImagem(dados);
      if (t) r = { dados, ...t };
    } catch {
      return null;
    }
  }
  // Desenho ou foto do questionário: reduzido para caber bem no documento.
  const a = RE_ANEXO.exec(src);
  if (a) {
    try {
      const { baixarArquivo } = await import("@/lib/processos/arquivos");
      const bruto = await baixarArquivo(`questionarios/${a[1]}`);
      let dados: Buffer | null = null;
      try {
        const sharp = (await import("sharp")).default;
        dados = await sharp(bruto).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
      } catch {
        // Sem conversão: usa o arquivo como veio, se for JPEG/PNG de tamanho razoável.
        dados = bruto.length <= 6 * 1024 * 1024 ? bruto : null;
      }
      const t = dados ? tamanhoImagem(dados) : null;
      if (dados && t) r = { dados, ...t };
    } catch {
      return null;
    }
  }
  cache.set(src, r);
  return r;
}

/** "anexo:<id do questionário>/<uuid>.<ext>" (arquivo em questionarios/ no storage). */
export const RE_ANEXO = /^anexo:([0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpg|jpeg|png|webp))$/;
/** Tipos de anexo do questionário que podem entrar no documento. */
export const MIMES_IMAGEM_ANEXO = ["image/jpeg", "image/png", "image/webp"];

/** Largura e altura em pixels (PNG: IHDR; JPEG: primeiro marcador SOF). */
export function tamanhoImagem(b: Buffer): { formato: "jpg" | "png"; largura: number; altura: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { formato: "png", largura: b.readUInt32BE(16), altura: b.readUInt32BE(20) };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marca = b[i + 1];
      const tam = b.readUInt16BE(i + 2);
      if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca))
        return { formato: "jpg", altura: b.readUInt16BE(i + 5), largura: b.readUInt16BE(i + 7) };
      i += 2 + tam;
    }
  }
  return null;
}

/** Confere uma foto enviada para a biblioteca: JPEG ou PNG de verdade (pelo
 *  conteúdo, não pelo nome), dentro dos limites. Erro em texto ou o formato. */
export function conferirFoto(b: Buffer, maxBytes: number): { erro: string } | { formato: "jpg" | "png"; largura: number; altura: number } {
  if (!b.length) return { erro: "Arquivo vazio." };
  if (b.length > maxBytes) return { erro: `Foto grande demais (máx. ${Math.round(maxBytes / 1024 / 1024)} MB).` };
  const t = tamanhoImagem(b);
  if (!t) return { erro: "Envie uma foto em JPEG ou PNG." };
  if (t.largura < 100 || t.altura < 100) return { erro: "Foto pequena demais (mínimo 100 × 100 pixels)." };
  if (t.largura > 8000 || t.altura > 8000) return { erro: "Foto grande demais (máximo 8000 pixels de lado)." };
  return t;
}
