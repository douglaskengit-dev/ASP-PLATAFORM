"use client";

/** Revisão do questionário de um cliente em pré-cadastro: mostra o que o
 *  cliente respondeu (empresa, CNPJ, cidade/UF, endereço, responsável) ao lado
 *  do cadastro e completa o cadastro com os dados marcados. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { mascaraCnpj } from "@/lib/mascaras";

export interface SugestaoUi { campo: string; rotulo: string; atual: string; novo: string; marcado: boolean; erro?: string }
export interface CartaoCadastroUi {
  faltas: string[];
  campos: SugestaoUi[];
  contato: { nomeCompleto?: string | null; cargo?: string | null; email?: string | null; telefone?: string | null } | null;
  contatoErro?: string;
}

const mostrar = (campo: string, v: string) => (!v ? "—" : campo === "cnpj" ? mascaraCnpj(v) : v);

export default function CompletarCadastro({ orgaoId, questionarioId, cartao, onFeito }: {
  orgaoId: string; questionarioId: string; cartao: CartaoCadastroUi; onFeito: (msg: string) => void;
}) {
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [usarContato, setUsarContato] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    setMarcados(new Set(cartao.campos.filter((c) => c.marcado).map((c) => c.campo)));
    setUsarContato(!!cartao.contato && !cartao.contatoErro);
  }, [cartao]);

  const alternar = (campo: string) => setMarcados((s) => { const n = new Set(s); if (n.has(campo)) n.delete(campo); else n.add(campo); return n; });
  const nada = !cartao.campos.length && !cartao.contato;

  async function completar() {
    setSalvando(true); setErro(null);
    try {
      const r = await fetch(`/api/orgaos/${orgaoId}/completar`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionarioId, campos: Array.from(marcados), contato: usarContato }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha ao atualizar o cadastro."); return; }
      onFeito(d.completo ? "Cadastro do cliente completo." : `Cadastro atualizado. Ainda falta: ${(d.faltas || []).join(", ")} (complete em Clientes).${d.aviso ? ` ${d.aviso}` : ""}`);
    } finally { setSalvando(false); }
  }

  return (
    <div className="card" style={{ padding: "14px 18px", borderLeft: "4px solid var(--primaria)" }}>
      <h2 style={{ margin: "0 0 4px", fontSize: 17 }}>Completar o cadastro do cliente</h2>
      <p className="detalhe" style={{ margin: "0 0 10px" }}>
        O cliente está em pré-cadastro{cartao.faltas.length ? ` (falta: ${cartao.faltas.join(", ")})` : ""}. Marque o que usar do que ele respondeu.
        O CNPJ, a cidade e a UF são exigidos para abrir o projeto no Fechar ganho.
      </p>
      {nada ? (
        <p className="detalhe" style={{ margin: 0 }}>
          O questionário não trouxe dados novos para o cadastro. Complete em <Link href={`/orgaos/${orgaoId}`}>Clientes</Link>.
        </p>
      ) : (
        <>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--borda)" }}>
                  <th style={{ padding: "4px 6px", width: 28 }} /><th style={{ padding: "4px 6px" }}>Dado</th>
                  <th style={{ padding: "4px 6px" }}>No cadastro</th><th style={{ padding: "4px 6px" }}>O cliente respondeu</th>
                </tr>
              </thead>
              <tbody>
                {cartao.campos.map((c) => (
                  <tr key={c.campo} style={{ borderBottom: "1px solid var(--borda)" }}>
                    <td style={{ padding: "6px" }}>
                      <input type="checkbox" aria-label={`Usar ${c.rotulo}`} checked={marcados.has(c.campo)} disabled={!!c.erro} onChange={() => alternar(c.campo)} />
                    </td>
                    <td style={{ padding: "6px", fontWeight: 600 }}>{c.rotulo}</td>
                    <td style={{ padding: "6px" }} className="detalhe">{mostrar(c.campo, c.atual)}</td>
                    <td style={{ padding: "6px" }}>
                      {mostrar(c.campo, c.novo)}
                      {c.erro && <span style={{ display: "block", color: "var(--perigo)", fontSize: 13 }}>{c.erro}</span>}
                    </td>
                  </tr>
                ))}
                {cartao.contato && (
                  <tr>
                    <td style={{ padding: "6px" }}>
                      <input type="checkbox" aria-label="Adicionar o contato" checked={usarContato} disabled={!!cartao.contatoErro} onChange={(e) => setUsarContato(e.target.checked)} />
                    </td>
                    <td style={{ padding: "6px", fontWeight: 600 }}>Novo contato</td>
                    <td style={{ padding: "6px" }} className="detalhe">—</td>
                    <td style={{ padding: "6px" }}>
                      {[cartao.contato.nomeCompleto, cartao.contato.cargo, cartao.contato.email, cartao.contato.telefone].filter(Boolean).join(" · ")}
                      {cartao.contatoErro && <span style={{ display: "block", color: "var(--perigo)", fontSize: 13 }}>{cartao.contatoErro}</span>}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {erro && <p className="erro-texto" role="alert" style={{ margin: "8px 0 0" }}>{erro}</p>}
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
            <button type="button" className="btn-azul" disabled={salvando || (!marcados.size && !usarContato)} onClick={completar}>
              {salvando ? "Salvando…" : "Usar no cadastro"}
            </button>
            <Link href={`/orgaos/${orgaoId}`} className="detalhe">Abrir o cadastro do cliente</Link>
          </div>
        </>
      )}
    </div>
  );
}
