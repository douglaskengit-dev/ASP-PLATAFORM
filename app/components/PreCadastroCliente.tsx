"use client";

/** Pré-cadastro de um possível cliente (só o nome é obrigatório), para criar
 *  o questionário antes de ter CNPJ, cidade e UF. O questionário respondido
 *  completa o cadastro; o cadastro completo é exigido no Fechar ganho. */
import { useState } from "react";
import { UFS_BRASIL } from "@/lib/orgaos/types";

export interface ClientePreCadastrado { id: string; razao_social: string; cidade: string | null; uf: string | null; pre_cadastro: boolean }

const CAMPO = { display: "flex", flexDirection: "column", gap: 4 } as const;

export default function PreCadastroCliente({ onCriado, onCancelar }: {
  onCriado: (o: ClientePreCadastrado, contatoId: string | null, avisos: string[]) => void;
  onCancelar: () => void;
}) {
  const [f, setF] = useState({ razaoSocial: "", cidade: "", uf: "", nome: "", cargo: "", email: "", telefone: "" });
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function salvar() {
    setSalvando(true); setErro(null);
    try {
      const r = await fetch("/api/orgaos/pre-cadastro", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razaoSocial: f.razaoSocial, cidade: f.cidade, uf: f.uf,
          contato: { nomeCompleto: f.nome, cargo: f.cargo, email: f.email, telefone: f.telefone },
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha ao salvar."); return; }
      onCriado(d.orgao, d.contatoId || null, Object.values((d.avisos || {}) as Record<string, string[]>).flat());
    } finally { setSalvando(false); }
  }

  return (
    <div style={{ marginTop: 12, padding: 14, borderRadius: 10, border: "1px dashed var(--borda)" }}>
      <strong>Possível cliente (pré-cadastro)</strong>
      <p className="detalhe" style={{ margin: "4px 0 10px" }}>
        Só o nome é obrigatório. O resto o cliente informa no questionário, e você traz para o cadastro na revisão.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
        <label style={{ ...CAMPO, gridColumn: "1 / -1" }}>
          <span className="detalhe">Nome da empresa *</span>
          <input value={f.razaoSocial} onChange={set("razaoSocial")} maxLength={200} placeholder="Ex.: Indústria Exemplo — Unidade Paulínia" autoFocus />
        </label>
        <label style={CAMPO}><span className="detalhe">Cidade</span><input value={f.cidade} onChange={set("cidade")} maxLength={100} /></label>
        <label style={CAMPO}>
          <span className="detalhe">UF</span>
          <select value={f.uf} onChange={set("uf")}>
            <option value="">—</option>
            {UFS_BRASIL.map((u) => <option key={u.sigla} value={u.sigla}>{u.sigla} — {u.nome}</option>)}
          </select>
        </label>
      </div>
      <p style={{ margin: "12px 0 6px", fontWeight: 600, fontSize: 14 }}>Contato <span className="detalhe" style={{ fontWeight: 400 }}>(opcional: nome e e-mail ou telefone)</span></p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
        <label style={CAMPO}><span className="detalhe">Nome</span><input value={f.nome} onChange={set("nome")} maxLength={150} /></label>
        <label style={CAMPO}><span className="detalhe">Cargo</span><input value={f.cargo} onChange={set("cargo")} maxLength={100} /></label>
        <label style={CAMPO}><span className="detalhe">E-mail</span><input type="email" value={f.email} onChange={set("email")} maxLength={200} /></label>
        <label style={CAMPO}><span className="detalhe">Telefone / WhatsApp</span><input value={f.telefone} onChange={set("telefone")} maxLength={20} /></label>
      </div>
      {erro && <p className="erro-texto" role="alert" style={{ margin: "8px 0 0" }}>{erro}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" className="btn-azul" disabled={salvando || !f.razaoSocial.trim()} onClick={salvar}>{salvando ? "Salvando…" : "Salvar possível cliente"}</button>
        <button type="button" className="btn-doc" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}
