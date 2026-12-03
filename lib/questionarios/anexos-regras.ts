/** Regras dos anexos dos questionários (puro: usado no navegador e na API). */

export const LIMITE_ARQUIVOS = 30;
export const LIMITE_BYTES = 25 * 1024 * 1024;

/** Tipos aceitos: fotos, PDF, desenhos (DWG/DXF), Word e Excel. Nada executável nem compactado. */
export const TIPOS_ANEXO: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif",
  pdf: "application/pdf",
  dwg: "application/acad", dxf: "application/dxf",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const ACEITA_ANEXO = Object.keys(TIPOS_ANEXO).map((e) => `.${e}`).join(",");

export const extensaoDe = (nome: string) => (nome.split(".").pop() || "").toLowerCase();

/** Confere nome e tamanho. Devolve o erro, ou a extensão, o tipo e o nome limpo. */
export function regraDoArquivo(nome: unknown, tamanho: unknown): { erro: string } | { ext: string; mime: string; nome: string } {
  const n = typeof nome === "string" ? nome.replace(/[\\/\u0000-\u001f]/g, "").trim().slice(-200) : "";
  if (!n) return { erro: "Arquivo sem nome." };
  const ext = extensaoDe(n);
  const mime = TIPOS_ANEXO[ext];
  if (!mime) return { erro: `Tipo de arquivo não aceito (.${ext || "?"}). Envie fotos, PDF, desenho (DWG/DXF), Word ou Excel.` };
  const t = Number(tamanho);
  if (!Number.isFinite(t) || t <= 0) return { erro: "O arquivo está vazio." };
  if (t > LIMITE_BYTES) return { erro: `Arquivo grande demais (máximo ${LIMITE_BYTES / 1024 / 1024} MB).` };
  return { ext, mime, nome: n };
}

export const tamanhoLegivel = (b: number) =>
  b >= 1024 * 1024 ? `${(b / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
