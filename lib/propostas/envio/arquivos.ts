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

/** "modelo:arquivo.jpg" → imagem da pasta do modelo. Outra origem ou arquivo
 *  inexistente → null (a imagem é pulada, o documento sai mesmo assim). */
export async function lerImagem(src: string): Promise<ImagemLida | null> {
  if (cache.has(src)) return cache.get(src)!;
  let r: ImagemLida | null = null;
  const m = /^modelo:([a-z0-9][a-z0-9-]*\.(jpg|png))$/i.exec(src);
  if (m) {
    try {
      const dados = await readFile(join(PASTA(), "imagens", m[1]));
      const t = tamanhoImagem(dados);
      if (t) r = { dados, ...t };
    } catch { r = null; }
  }
  cache.set(src, r);
  return r;
}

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
