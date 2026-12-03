"use client";

/** Anexos do questionário (fotos, desenhos, documentos). Usado pelo cliente
 * (/q/[token], api = /api/q/<token>/anexos) e pelo Comercial
 * (/questionarios/[id], api = /api/questionarios/<id>/anexos, com download).
 * Cada arquivo vai direto ao storage por URL assinada; fotos são reduzidas no
 * navegador antes (celular tira 3–8 MB). */
import { useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { comprimirImagem } from "@/lib/pwa/imagem";
import { ACEITA_ANEXO, LIMITE_ARQUIVOS, regraDoArquivo, tamanhoLegivel } from "@/lib/questionarios/anexos-regras";
import s from "./questionario.module.css";

export interface AnexoUi { id: string; nome: string; mime: string; tamanho: number; enviado_pelo_cliente: boolean; criado_em: string }

export default function Anexos({ api, lista, pedidos, podeEditar, download, onMudou }: {
  api: string;
  lista: AnexoUi[];
  pedidos: string[];
  podeEditar: boolean;
  /** Com download (tela interna): link para baixar cada arquivo. */
  download?: boolean;
  onMudou: (lista: AnexoUi[]) => void;
}) {
  const [enviando, setEnviando] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [erros, setErros] = useState<string[]>([]);
  const entrada = useRef<HTMLInputElement>(null);

  async function postar(corpo: Record<string, unknown>) {
    const r = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || "Falha no envio.");
    return d;
  }

  async function enviar(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const falhas: string[] = [];
    let atual = [...lista];
    const supabase = getSupabaseBrowserClient();
    const todos = Array.from(arquivos);
    for (const [n, original] of todos.entries()) {
      if (atual.length >= LIMITE_ARQUIVOS) { falhas.push(`${original.name}: limite de ${LIMITE_ARQUIVOS} arquivos.`); continue; }
      setEnviando(todos.length > 1 ? `${n + 1} de ${todos.length}` : original.name);
      try {
        // Foto: reduz (2400 px, boa para ler placa e detalhe); HEIC que o navegador não lê vai como está.
        const f = original.type.startsWith("image/") && !/heic|heif/i.test(original.type) ? await comprimirImagem(original, 2400, 0.85) : original;
        const regra = regraDoArquivo(f.name, f.size);
        if ("erro" in regra) throw new Error(regra.erro);
        const prep = await postar({ acao: "preparar", nome: f.name, tamanho: f.size });
        const up = await supabase.storage.from("gp-arquivos").uploadToSignedUrl(prep.caminho, prep.token, f, { contentType: regra.mime });
        if (up.error) throw new Error("O envio foi interrompido. Verifique a conexão e tente de novo.");
        const reg = await postar({ acao: "registrar", caminho: prep.caminho, nome: f.name });
        atual = [...atual, reg.anexo];
        onMudou(atual);
      } catch (e: any) {
        falhas.push(`${original.name}: ${e?.message || "falha no envio."}`);
      }
    }
    setEnviando(null);
    setErros(falhas);
    if (entrada.current) entrada.current.value = "";
    if (camera.current) camera.current.value = "";
  }

  async function remover(a: AnexoUi) {
    if (!confirm(`Remover "${a.nome}"?`)) return;
    const r = await fetch(`${api}?id=${a.id}`, { method: "DELETE" });
    if (!r.ok) { setErros([(await r.json().catch(() => ({}))).erro || "Falha ao remover."]); return; }
    onMudou(lista.filter((x) => x.id !== a.id));
  }

  return (
    <section className={s.secao}>
      <h2>Fotos e desenhos</h2>
      <p className={s.secaoDesc}>
        {podeEditar ? "Opcional, mas ajuda muito a ASP a entender o serviço sem visita. " : ""}
        Fotos, PDF, desenho (DWG/DXF), Word ou Excel, até 25 MB cada.
      </p>
      {podeEditar && pedidos.length > 0 && (
        <ul className={s.pedidos}>
          {pedidos.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      {lista.length > 0 && (
        <ul style={{ listStyle: "none", margin: "0 0 10px", padding: 0 }}>
          {lista.map((a) => (
            <li key={a.id} style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderTop: "1px solid var(--borda)", flexWrap: "wrap" }}>
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                {a.mime.startsWith("image/") ? "🖼️" : "📄"}{" "}
                {download ? <a href={`${api}?anexo=${a.id}`}>{a.nome}</a> : a.nome}
                <span className={s.ajuda}> · {tamanhoLegivel(a.tamanho)}{download ? ` · ${a.enviado_pelo_cliente ? "enviado pelo cliente" : "anexado pela ASP"}` : ""}</span>
              </span>
              {podeEditar && <button type="button" className={`${s.botaoTexto} ${s.remover}`} aria-label={`Remover ${a.nome}`} onClick={() => remover(a)}>Remover</button>}
            </li>
          ))}
        </ul>
      )}
      {podeEditar && (
        <>
          <input ref={entrada} type="file" multiple accept={ACEITA_ANEXO} style={{ display: "none" }} onChange={(e) => enviar(e.target.files)} />
          <input ref={camera} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={(e) => enviar(e.target.files)} />
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" className="btn-doc" disabled={!!enviando || lista.length >= LIMITE_ARQUIVOS} onClick={() => camera.current?.click()}>
              📷 Tirar foto
            </button>
            <button type="button" className="btn-doc" disabled={!!enviando || lista.length >= LIMITE_ARQUIVOS} onClick={() => entrada.current?.click()}>
              📎 Escolher arquivos
            </button>
            <span className={s.ajuda} role="status">{enviando ? `Enviando ${enviando}…` : `${lista.length} de ${LIMITE_ARQUIVOS} arquivos`}</span>
          </div>
        </>
      )}
      {!podeEditar && lista.length === 0 && <p className={s.ajuda} style={{ margin: 0 }}>Nenhum arquivo anexado.</p>}
      {erros.length > 0 && (
        <ul className="erro-texto" role="alert" style={{ margin: "10px 0 0", paddingLeft: 18 }}>
          {erros.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
    </section>
  );
}
