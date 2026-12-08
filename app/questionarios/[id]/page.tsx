"use client";

/** ASP — Revisão do questionário pelo Comercial (docs/ESPEC-CALCULO-PROPOSTA.md, seção 10).
 * As respostas do cliente nunca mudam; a revisão é uma cópia corrigida, e
 * cada correção guarda o valor do cliente e o motivo. Só "Revisado" alimenta
 * a proposta. */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Formulario from "@/app/components/questionario/Formulario";
import Anexos, { type AnexoUi } from "@/app/components/questionario/Anexos";
import CompletarCadastro, { type CartaoCadastroUi } from "@/app/components/questionario/CompletarCadastro";
import {
  caminhoInterno, diferencas, pendencias, QUESTIONARIOS, ROTULO_SITUACAO, rotuloDoCaminho, textoDoValor,
  type Respostas, type SituacaoQuestionario, type TipoQuestionario, type Valor,
} from "@/lib/questionarios/definicoes";

interface Q {
  id: string; token: string; tipo: TipoQuestionario; situacao: SituacaoQuestionario; respostas: Respostas; revisao: Respostas | null;
  cliente: string | null; orgao_id: string; criado_em: string; criado_por: string | null; respondido_em: string | null;
  revisado_em: string | null; revisado_por: string | null;
}
interface Correcao { id: number; campo: string; valor_cliente: Valor | null; valor_revisado: Valor | null; motivo: string; em: string; por: string | null }

export default function RevisaoQuestionario({ params }: { params: { id: string } }) {
  const [q, setQ] = useState<Q | null>(null);
  const [corr, setCorr] = useState<Correcao[]>([]);
  const [anexos, setAnexos] = useState<AnexoUi[]>([]);
  const [cadastro, setCadastro] = useState<CartaoCadastroUi | null>(null);
  const [edicao, setEdicao] = useState<Respostas | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/questionarios/${params.id}`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(d.erro || "Falha ao carregar."); return; }
    setQ(d.questionario); setCorr(d.correcoes || []); setAnexos(d.anexos || []); setCadastro(d.cadastro || null); setEdicao(d.questionario.revisao ? { ...d.questionario.revisao } : null); setMotivo("");
  }, [params.id]);
  useEffect(() => { carregar(); }, [carregar]);

  const def = q ? QUESTIONARIOS[q.tipo] : null;
  const base = q ? (q.revisao ?? q.respostas) : {};
  const atuais = edicao ?? base;
  const mudancas = useMemo(() => (def && q?.revisao && edicao ? diferencas(def, q.revisao, edicao) : []), [def, q, edicao]);
  // Só perguntas internas (respondidas pelo Comercial): não é correção do cliente, o motivo é opcional.
  const soInternas = !!def && mudancas.length > 0 && mudancas.every((m) => caminhoInterno(def, m.caminho));
  const pend = useMemo(() => {
    if (!def) return [];
    const p = pendencias(def, atuais);
    if (!anexos.length) p.push({ campo: "anexos", rotulo: "Fotos e desenhos", tipo: "verificar", texto: "Nenhum arquivo anexado." });
    return p;
  }, [def, atuais, anexos]);
  const marcados = useMemo(() => new Set(pend.filter((p) => p.tipo !== "custo").map((p) => p.campo)), [pend]);

  async function acao(corpo: Record<string, unknown>, msg: string) {
    setOcupado(true); setErro(null); setOk(null);
    try {
      const r = await fetch(`/api/questionarios/${params.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha."); return; }
      setOk(msg); await carregar();
    } finally { setOcupado(false); }
  }

  if (erro && !q) return <div className="page-larga"><p className="erro-texto">{erro}</p></div>;
  if (!q || !def) return <div className="page-larga"><p className="vazio">Carregando…</p></div>;

  const emRevisao = q.situacao === "em_revisao";
  const link = typeof window === "undefined" ? `/q/${q.token}` : `${window.location.origin}/q/${q.token}`;

  return (
    <div className="page-larga" style={{ paddingBottom: emRevisao && mudancas.length ? 150 : undefined }}>
      <p style={{ margin: "0 0 6px" }}><Link href="/questionarios">← Questionários</Link></p>
      <h1 style={{ fontSize: 22, margin: "0 0 4px" }}>{q.cliente || "Cliente"} — {def.titulo}</h1>
      <p className="detalhe" style={{ margin: "0 0 14px" }}>
        <strong>{ROTULO_SITUACAO[q.situacao]}</strong>
        {" · "}criado em {new Date(q.criado_em).toLocaleDateString("pt-BR")}{q.criado_por ? ` por ${q.criado_por}` : ""}
        {q.respondido_em ? ` · respondido em ${new Date(q.respondido_em).toLocaleString("pt-BR")}` : ""}
        {q.revisado_em ? ` · revisado em ${new Date(q.revisado_em).toLocaleString("pt-BR")}${q.revisado_por ? ` por ${q.revisado_por}` : ""}` : ""}
      </p>
      {erro && <p className="erro-texto" role="alert">{erro}</p>}
      {ok && <p className="detalhe" role="status" style={{ color: "var(--sucesso)", fontWeight: 600 }}>{ok}</p>}

      {/* Ações por situação */}
      <div className="card" style={{ padding: "14px 18px" }}>
        {q.situacao === "enviado" && (
          <>
            <p style={{ marginTop: 0 }}>Aguardando o cliente responder pelo link:</p>
            <code style={{ wordBreak: "break-all", fontSize: 13 }}>{link}</code>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              <button type="button" className="btn-doc" onClick={() => navigator.clipboard?.writeText(link).then(() => setOk("Link copiado."))}>Copiar link</button>
              <button type="button" className="btn-doc" disabled={ocupado}
                onClick={() => confirm("Preencher internamente? O link do cliente deixa de aceitar respostas.") && acao({ acao: "iniciar" }, "Revisão iniciada: preencha e libere.")}>
                Preencher internamente
              </button>
            </div>
          </>
        )}
        {q.situacao === "respondido" && (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ flex: 1 }}>O cliente enviou as respostas. Ao iniciar a revisão, o link para de aceitar alterações.</span>
            <button type="button" className="btn-azul" disabled={ocupado} onClick={() => acao({ acao: "iniciar" }, "Revisão iniciada.")}>Iniciar revisão</button>
          </div>
        )}
        {emRevisao && (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ flex: 1 }}>Corrija o que for preciso (o valor do cliente fica guardado) e libere para a proposta.</span>
            <button type="button" className="btn-azul" disabled={ocupado || mudancas.length > 0} title={mudancas.length ? "Salve ou desfaça as correções antes" : undefined}
              onClick={() => confirm("Liberar as respostas revisadas para a proposta?") && acao({ acao: "liberar" }, "Questionário revisado e liberado para a proposta.")}>
              ✓ Liberar para a proposta
            </button>
          </div>
        )}
        {q.situacao === "revisado" && (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ flex: 1 }}>Revisado: estas respostas alimentam o cálculo da proposta.</span>
            {q.orgao_id && <Link href={`/propostas?cliente=${q.orgao_id}`} className="btn-azul">Calcular proposta</Link>}
            <button type="button" className="btn-doc" disabled={ocupado}
              onClick={() => confirm("Reabrir a revisão? Propostas calculadas com estas respostas ficarão para recalcular.") && acao({ acao: "reabrir" }, "Revisão reaberta.")}>
              Reabrir revisão
            </button>
          </div>
        )}
      </div>

      {cadastro && (
        <CompletarCadastro orgaoId={q.orgao_id} questionarioId={q.id} cartao={cadastro} onFeito={async (m) => { setErro(null); setOk(m); await carregar(); }} />
      )}

      {/* Pendências (não bloqueiam) */}
      {pend.length > 0 && q.situacao !== "enviado" && (
        <div className="card" style={{ padding: "14px 18px", borderLeft: "4px solid var(--pendente)" }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>Para conferir ({pend.length})</h2>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {pend.map((p, i) => (
              <li key={i} style={{ marginBottom: 4 }}>
                <span style={{ fontWeight: 700, color: p.tipo === "falta" ? "var(--perigo)" : p.tipo === "verificar" ? "var(--pendente)" : "var(--primaria)" }}>
                  {p.tipo === "falta" ? "Falta" : p.tipo === "verificar" ? "Verificar" : "Custo"}
                </span>{" "}
                {p.rotulo}: <span className="detalhe">{p.texto}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {q.situacao !== "enviado" || emRevisao ? (
        <Formulario def={def} valores={atuais} onChange={emRevisao ? setEdicao : undefined} somenteLeitura={!emRevisao}
          original={q.revisao ? q.respostas : null} marcados={emRevisao ? marcados : undefined} />
      ) : null}

      <Anexos api={`/api/questionarios/${q.id}/anexos`} lista={anexos} pedidos={def.anexos} podeEditar={q.situacao !== "revisado"} download onMudou={setAnexos} />

      {corr.length > 0 && (
        <details className="card">
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Correções da revisão ({corr.length})</summary>
          <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0 }}>
            {corr.map((c) => (
              <li key={c.id} style={{ padding: "8px 0", borderTop: "1px solid var(--borda)" }}>
                <strong>{rotuloDoCaminho(def, q.revisao ?? q.respostas, c.campo)}</strong>:{" "}
                {textoDoValor(def, c.campo.split(".")[0], c.valor_cliente ?? undefined)} →{" "}
                <strong>{textoDoValor(def, c.campo.split(".")[0], c.valor_revisado ?? undefined)}</strong>
                <span className="detalhe" style={{ display: "block" }}>“{c.motivo}” · {new Date(c.em).toLocaleString("pt-BR")}{c.por ? ` · ${c.por}` : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {emRevisao && mudancas.length > 0 && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 20, background: "var(--bg-card)", borderTop: "1px solid var(--borda)", boxShadow: "0 -4px 16px rgba(0,0,0,.12)" }}>
          <div className="page-larga" style={{ padding: "12px 16px", display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <label style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="detalhe">{soInternas
                ? `${mudancas.length === 1 ? "Resposta do Comercial" : `${mudancas.length} respostas do Comercial`} — observação (opcional)`
                : `${mudancas.length} ${mudancas.length === 1 ? "correção" : "correções"} — motivo (obrigatório)`}</span>
              <input value={motivo} maxLength={1000} onChange={(e) => setMotivo(e.target.value)} placeholder={soInternas ? "Ex.: visto na visita técnica" : "Ex.: cliente confirmou por telefone; diâmetro estava em mm"} />
            </label>
            <button type="button" className="btn-doc" disabled={ocupado} onClick={() => setEdicao(q.revisao ? { ...q.revisao } : null)}>Desfazer</button>
            <button type="button" className="btn-azul" disabled={ocupado || (!soInternas && !motivo.trim())}
              onClick={() => acao({ acao: "corrigir", revisao: edicao, motivo }, soInternas ? "Respostas salvas." : "Correções salvas.")}>
              {soInternas ? "Salvar respostas" : "Salvar correções"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
