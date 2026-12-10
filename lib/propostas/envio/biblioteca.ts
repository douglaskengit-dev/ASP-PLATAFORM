/** Biblioteca de textos da proposta: validação do que a Gerência edita
 *  (blocos e configuração). Funções puras, sem banco. */
import { MODULOS, SECOES_BLOCO, type Assinante, type Bloco, type Elemento, type SecaoBloco } from "./tipos";

/** Perfis que editam a biblioteca e a configuração. */
export const PERFIS_BIBLIOTECA = ["admin", "gerencia"];
export const podeEditarBiblioteca = (perfil: string | null | undefined) => !!perfil && PERFIS_BIBLIOTECA.includes(perfil);

/** Tipos de elemento que a biblioteca aceita (preços são sempre gerados). */
export const TIPOS_ELEMENTO = ["p", "sub", "lista", "ficha", "tabela", "imagens", "check", "valores", "termo"] as const;
export type TipoElemento = (typeof TIPOS_ELEMENTO)[number];
export const ROTULO_ELEMENTO: Record<TipoElemento, string> = {
  p: "Parágrafo", sub: "Subtítulo", lista: "Lista com marcadores", ficha: "Ficha técnica (rótulo / valor)",
  tabela: "Tabela", imagens: "Fotos (até 3 lado a lado)", check: "Check list (ASP / Cliente)",
  valores: "Tabela de valores (descrição / valor)", termo: "Item dos termos (título / valor)",
};

/** Fotos: "modelo:<arquivo>" (as que vêm com o sistema) ou "foto:<uuid>.jpg"
 *  (enviadas pela Gerência, no storage em propostas/biblioteca/). */
export const RE_IMAGEM = /^(modelo:[a-z0-9][a-z0-9-]{0,60}|foto:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png)$/;
export const PASTA_FOTOS = "propostas/biblioteca";
/** Caminho no storage de uma foto enviada ("foto:…"); null para as do modelo. */
export const caminhoFoto = (src: string) => (/^foto:/.test(src) && RE_IMAGEM.test(src) ? `${PASTA_FOTOS}/${src.slice(5)}` : null);
/** Tamanho máximo de uma foto enviada (já reduzida no navegador). */
/** Foto na tela da biblioteca. */
export interface FotoTela { src: string; nome: string; enviada: boolean }
export const MAX_FOTO_BYTES = 4 * 1024 * 1024;
const MAX_ELEMENTOS = 60;

/** Nome do bloco na tela: título, primeiro subtítulo ou começo do texto. */
export function rotuloBloco(b: Pick<Bloco, "id" | "titulo" | "conteudo">): string {
  if (b.titulo) return b.titulo;
  for (const e of b.conteudo) {
    if (e.t === "sub") return e.texto;
    if (e.t === "p") return e.texto.replace(/\*\*/g, "").slice(0, 80);
    if (e.t === "lista" && e.itens[0]) return e.itens[0].slice(0, 80);
    if (e.t === "check" && e.grupos[0]) return `Check list: ${e.grupos.map((g) => g.titulo).join(", ")}`.slice(0, 80);
    if (e.t === "imagens") return `Fotos: ${e.legenda || e.itens.map((i) => i.legenda).filter(Boolean).join(", ") || "sem legenda"}`.slice(0, 80);
    if (e.t === "ficha") return e.titulo || "Ficha técnica";
    if (e.t === "tabela" || e.t === "valores") return e.titulo || "Tabela";
    if (e.t === "termo") return e.titulo;
  }
  return b.id;
}

class ErroBloco extends Error {}
const falha = (msg: string): never => { throw new ErroBloco(msg); };

function txt(v: unknown, max: number, campo: string, obrigatorio = false): string {
  if (v == null || v === "") { if (obrigatorio) falha(`${campo}: preencha o texto.`); return ""; }
  if (typeof v !== "string") falha(`${campo}: texto inválido.`);
  const s = (v as string).replace(/\r/g, "").trim();
  if (s.length > max) falha(`${campo}: até ${max} caracteres.`);
  if (obrigatorio && !s) falha(`${campo}: preencha o texto.`);
  return s;
}
function arr(v: unknown, max: number, campo: string): unknown[] {
  if (!Array.isArray(v)) falha(`${campo}: lista inválida.`);
  if ((v as unknown[]).length > max) falha(`${campo}: no máximo ${max} linhas.`);
  return v as unknown[];
}
const linhas2 = (v: unknown, campo: string): [string, string][] =>
  arr(v, 60, campo).map((l, i) => {
    const [a, b] = arr(l, 2, `${campo}, linha ${i + 1}`);
    return [txt(a, 300, `${campo}, linha ${i + 1}`), txt(b, 600, `${campo}, linha ${i + 1}`)] as [string, string];
  }).filter(([a, b]) => a || b);

/** Valida um elemento vindo da tela (lança ErroBloco com a mensagem). */
export function normalizarElemento(bruto: unknown, pos: number): Elemento {
  const e = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, any>;
  const onde = `Elemento ${pos}`;
  switch (e.t) {
    case "p": return { t: "p", texto: txt(e.texto, 4000, onde, true) };
    case "sub": return { t: "sub", texto: txt(e.texto, 200, onde, true) };
    case "lista": {
      const itens = arr(e.itens, 80, onde).map((x) => txt(x, 1500, onde)).filter(Boolean);
      if (!itens.length) falha(`${onde}: a lista está vazia.`);
      return { t: "lista", itens };
    }
    case "ficha":
    case "valores": {
      const linhas = linhas2(e.linhas, onde);
      if (!linhas.length) falha(`${onde}: preencha ao menos uma linha.`);
      const titulo = txt(e.titulo, 200, onde);
      // Fotos ao lado da ficha: mantidas como vieram (a tela não as edita).
      const fotos = e.t === "ficha" && Array.isArray(e.imagens)
        ? e.imagens.slice(0, 2).filter((x: any) => typeof x?.src === "string" && RE_IMAGEM.test(x.src))
          .map((x: any) => { const l = txt(x.legenda, 200, onde); return { src: x.src as string, ...(l ? { legenda: l } : {}) }; })
        : [];
      return { t: e.t, ...(titulo ? { titulo } : {}), linhas, ...(fotos.length ? { imagens: fotos } : {}) };
    }
    case "tabela": {
      const cab = arr(e.cab, 8, `${onde} (cabeçalho)`).map((x) => txt(x, 120, `${onde} (cabeçalho)`));
      if (!cab.length || cab.every((c) => !c)) falha(`${onde}: preencha o cabeçalho da tabela.`);
      const linhas = arr(e.linhas, 80, onde).map((l) => arr(l, 8, onde).map((x) => txt(x, 600, onde)))
        .filter((l) => l.some(Boolean)).map((l) => cab.map((_, i) => l[i] || ""));
      const titulo = txt(e.titulo, 200, onde);
      return { t: "tabela", ...(titulo ? { titulo } : {}), cab, linhas };
    }
    case "imagens": {
      const itens = arr(e.itens, 3, onde).map((x: any) => {
        const src = typeof x?.src === "string" ? x.src : "";
        if (!RE_IMAGEM.test(src)) falha(`${onde}: escolha uma foto da lista.`);
        const legenda = txt(x?.legenda, 200, onde);
        return { src, ...(legenda ? { legenda } : {}) };
      });
      if (!itens.length) falha(`${onde}: escolha ao menos uma foto.`);
      const legenda = txt(e.legenda, 300, onde);
      return { t: "imagens", itens, ...(legenda ? { legenda } : {}) };
    }
    case "check": {
      const grupos = arr(e.grupos, 20, onde).map((g: any, i) => ({
        titulo: txt(g?.titulo, 120, `${onde}, grupo ${i + 1}`, true),
        linhas: arr(g?.linhas, 60, `${onde}, grupo ${i + 1}`).map((l: any) => ({
          texto: txt(l?.texto, 400, `${onde}, grupo ${i + 1}`), asp: !!l?.asp, cliente: !!l?.cliente,
        })).filter((l) => l.texto),
      })).filter((g) => g.linhas.length);
      if (!grupos.length) falha(`${onde}: o check list está vazio.`);
      return { t: "check", grupos };
    }
    case "termo": return { t: "termo", titulo: txt(e.titulo, 200, onde, true), valor: txt(e.valor, 1000, onde) };
    default: return falha(`${onde}: tipo inválido.`);
  }
}

/** Valida um bloco vindo da tela. Devolve o bloco limpo ou { erro }. */
export function normalizarBloco(bruto: unknown): { bloco: Omit<Bloco, "id"> & { id?: string } } | { erro: string } {
  try {
    const b = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, any>;
    if (!SECOES_BLOCO.includes(b.secao)) falha("Escolha a seção do documento.");
    const modulos = Array.from(new Set(arr(b.modulos ?? [], 30, "Serviços").filter((m): m is string => typeof m === "string" && m in MODULOS)));
    const conteudo = arr(b.conteudo, MAX_ELEMENTOS, "Conteúdo").map((e, i) => normalizarElemento(e, i + 1));
    if (!conteudo.length) falha("O texto está vazio: adicione ao menos um elemento.");
    if (JSON.stringify(conteudo).length > 60000) falha("O texto ficou grande demais; divida em dois blocos.");
    const ordem = Number(b.ordem);
    const id = typeof b.id === "string" && /^[a-z0-9:-]{1,80}$/i.test(b.id) ? b.id : undefined;
    return {
      bloco: {
        ...(id ? { id } : {}), secao: b.secao as SecaoBloco, modulos, titulo: txt(b.titulo, 200, "Nome") || null, conteudo,
        ordem: Number.isFinite(ordem) ? Math.max(-1e6, Math.min(1e6, Math.round(ordem))) : 0, ativo: b.ativo !== false,
      },
    };
  } catch (e) {
    if (e instanceof ErroBloco) return { erro: e.message };
    throw e;
  }
}

export interface ConfigBiblioteca { sigla: string; diretor: Assinante; numeroInicial: Record<string, number> }

/** Valida a configuração (sigla, diretor, número inicial por ano). */
export function normalizarConfig(bruto: unknown): { config: ConfigBiblioteca } | { erro: string } {
  const b = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, any>;
  const sigla = typeof b.sigla === "string" ? b.sigla.trim().toUpperCase() : "";
  if (!/^[A-Z]{1,6}$/.test(sigla)) return { erro: "Sigla: de 1 a 6 letras (ex.: MG)." };
  const d = (b.diretor && typeof b.diretor === "object" ? b.diretor : {}) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 120) : "");
  const diretor: Assinante = { nome: s(d.nome), cargo: s(d.cargo), telefone: s(d.telefone), celular: s(d.celular) };
  if (!diretor.nome) return { erro: "Informe o nome do diretor que assina as propostas." };
  const numeroInicial: Record<string, number> = {};
  for (const [ano, v] of Object.entries((b.numeroInicial && typeof b.numeroInicial === "object" ? b.numeroInicial : {}) as Record<string, unknown>)) {
    if (!/^20\d\d$/.test(ano)) return { erro: `Ano inválido: ${ano}.` };
    if (v === null || v === "") continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 9999) return { erro: `Número inicial de ${ano}: um número inteiro de 1 a 9999.` };
    numeroInicial[ano] = n;
  }
  return { config: { sigla, diretor, numeroInicial } };
}
