"use client";
/** Documentos da ASP (cartão CNPJ, contrato social, certidões…) que entram
 *  no fim da proposta, na seção "DOCUMENTOS ASP". O envio vale para todas as
 *  propostas; em cada uma o Comercial marca quais entram. */
import { useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface DocAsp { id: string; nome: string; paginas: number }
const API = "/api/propostas/documentos-asp";
const MAX_MB = 20;

export default function DocumentosAsp({ lista, marcados, podeEditar, onLista, onMarcados }: {
  lista: DocAsp[];
  marcados: string[];
  /** A proposta ainda aceita mudança no documento. */
  podeEditar: boolean;
  onLista: (l: DocAsp[]) => void;
  onMarcados: (ids: string[]) => void;
}) {
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  async function postar(corpo: Record<string, unknown>) {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || "Falha no envio.");
    return j;
  }

  async function enviar(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setErro(null); setAviso(null);
    const falhas: string[] = [], avisos: string[] = [];
    const supabase = getSupabaseBrowserClient();
    for (const f of Array.from(arquivos)) {
      setEnviando(f.name);
      try {
        if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) throw new Error("envie em PDF, JPG ou PNG.");
        if (f.size > MAX_MB * 1024 * 1024) throw new Error(`arquivo grande demais (máximo ${MAX_MB} MB).`);
        const prep = await postar({ acao: "preparar", nome: f.name, tamanho: f.size });
        const up = await supabase.storage.from("gp-arquivos").uploadToSignedUrl(prep.caminho, prep.token, f, { contentType: f.type || "application/octet-stream" });
        if (up.error) throw new Error("o envio foi interrompido. Verifique a conexão e tente de novo.");
        const reg = await postar({ acao: "registrar", caminho: prep.caminho, nome: f.name });
        onLista(reg.documentos);
        if (reg.aviso) avisos.push(`${f.name}: ${reg.aviso}`);
      } catch (e: any) {
        falhas.push(`${f.name}: ${e?.message || "falha no envio."}`);
      }
    }
    setEnviando(null);
    setErro(falhas.length ? falhas.join(" ") : null);
    setAviso(avisos.length ? avisos.join(" ") : null);
    if (campo.current) campo.current.value = "";
  }

  async function apagar(doc: DocAsp) {
    if (!window.confirm(`Apagar “${doc.nome}”? Ele sai da lista de todas as propostas que ainda não foram enviadas.`)) return;
    setErro(null);
    const r = await fetch(`${API}?id=${doc.id}`, { method: "DELETE" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(j.erro || "Falha ao apagar."); return; }
    onLista(j.documentos);
    if (marcados.includes(doc.id)) onMarcados(marcados.filter((x) => x !== doc.id));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {lista.length === 0
        ? <p className="detalhe" style={{ margin: 0 }}>Nenhum documento enviado ainda. Envie o cartão CNPJ, o contrato social e os demais documentos da ASP: eles ficam guardados para as próximas propostas.</p>
        : lista.map((doc) => (
          <div key={doc.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
            <label style={{ display: "flex", gap: 6, alignItems: "baseline", flex: "1 1 260px" }}>
              <input type="checkbox" checked={marcados.includes(doc.id)} disabled={!podeEditar}
                onChange={(e) => onMarcados(e.target.checked ? [...marcados, doc.id] : marcados.filter((x) => x !== doc.id))} />
              <span>{doc.nome} <span className="detalhe">({doc.paginas} {doc.paginas === 1 ? "página" : "páginas"})</span></span>
            </label>
            <button type="button" className="btn-sec btn-sm" disabled={!!enviando} onClick={() => apagar(doc)}>Apagar</button>
          </div>
        ))}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <input ref={campo} type="file" accept=".pdf,.jpg,.jpeg,.png" multiple disabled={!!enviando} aria-label="Enviar documento da ASP" onChange={(e) => enviar(e.target.files)} />
        {enviando ? <span className="detalhe" role="status">Enviando {enviando}… (PDF grande pode levar até um minuto)</span> : null}
      </div>
      <span className="detalhe">PDF, JPG ou PNG, até {MAX_MB} MB e 30 páginas por arquivo. Os marcados saem no fim da proposta, na seção “Documentos ASP”, uma página do documento por página.</span>
      {aviso ? <p className="detalhe" role="status" style={{ margin: 0 }}>{aviso}</p> : null}
      {erro ? <p className="erro-texto" role="alert" style={{ margin: 0 }}>{erro}</p> : null}
    </div>
  );
}
