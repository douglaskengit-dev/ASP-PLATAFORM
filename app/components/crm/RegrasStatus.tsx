"use client";

/** Regras de mudança de status (lib/processos/regras-status.ts) na tela:
 *  lista o que falta e pede a justificativa. Com bloqueio, só Gerência e
 *  Administração veem o campo para liberar. */
import { erroDasRegras, PERFIS_LIBERAM_BLOQUEIO, TAM_MIN_JUSTIFICATIVA, type Regra, type SituacaoOp } from "@/lib/processos/regras-status";
import type { Oportunidade } from "./tipos";
import s from "./crm.module.css";

export const situacaoDaOp = (op: Oportunidade): SituacaoOp => ({
  etapa: op.etapa, resultado: op.resultado || "aberta", valor: op.valor, projetoId: op.projeto_id || op.projeto?.id || null, propostaSituacao: op.proposta_situacao,
});

export const podeSeguir = (regras: Regra[], perfil: string, justificativa: string) => erroDasRegras(regras, perfil, justificativa) === null;

export default function RegrasStatus({ regras, perfil, justificativa, onJustificativa }: {
  regras: Regra[]; perfil: string; justificativa: string; onJustificativa: (v: string) => void;
}) {
  if (!regras.length) return null;
  const bloqueio = regras.some((r) => r.tipo === "bloqueio");
  const libera = !bloqueio || PERFIS_LIBERAM_BLOQUEIO.includes(perfil);
  return (
    <div className={bloqueio ? s.erro : s.aviso} role="alert" style={{ display: "flex", flexDirection: "column", gap: 6, margin: 0 }}>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {regras.map((r) => <li key={r.texto}>{r.tipo === "bloqueio" ? "⛔ " : "⚠️ "}{r.texto}</li>)}
      </ul>
      {libera ? (
        <label className={s.campo} style={{ color: "var(--texto)" }}>
          <span>Justificativa * {bloqueio ? "(liberação da Gerência/Administração)" : ""}</span>
          <textarea rows={2} maxLength={500} value={justificativa} onChange={(e) => onJustificativa(e.target.value)}
            placeholder={`Por que seguir mesmo assim? (mínimo ${TAM_MIN_JUSTIFICATIVA} caracteres; fica no histórico)`} />
        </label>
      ) : (
        <span style={{ fontSize: 12 }}>Resolva o que falta ou peça à Gerência para liberar.</span>
      )}
    </div>
  );
}
