"use client";

/**
 * "Tarefas do dia" (topo do Dashboard Comercial): o relatório diário do
 * Comercial — propostas a vencer, contatos a fazer, relatórios a enviar,
 * próximas ações, questionários, propostas paradas e OS esperando o
 * Comercial. Baixa em PDF. O aviso das 8h (dias úteis) traz a pessoa para cá
 * (#tarefas). Regras em lib/asp/relatorio-comercial.ts.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { TIPOS_ATIVIDADE } from "@/lib/validacao/crm";
import type { Prioridade, RelatorioComercial, Tarefa } from "@/lib/asp/relatorio-comercial";

/** Veio do aviso (#tarefas)? Lido quando o módulo carrega: o Dashboard
 *  reescreve o endereço com os filtros logo depois (o # se perde). */
let pedidoDoAviso = typeof window !== "undefined" && window.location.hash === "#tarefas";

const CHIP: Record<Prioridade, { cls: string; rot: string } | null> = {
  atrasada: { cls: "chip-perigo", rot: "atrasada" }, hoje: { cls: "chip-aviso", rot: "hoje" }, normal: null,
};
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

interface Resposta { relatorio: RelatorioComercial; pessoa: string; comerciais: { id: string; nome: string }[] }

export default function TarefasDoDia() {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState("");
  const [pessoa, setPessoa] = useState("");
  const [carregando, setCarregando] = useState(false);
  /** Confirmação do último "Registrar contato" (a tarefa some da lista). */
  const [feito, setFeito] = useState("");
  useEffect(() => {
    if (!feito) return;
    const x = window.setTimeout(() => setFeito(""), 5000);
    return () => window.clearTimeout(x);
  }, [feito]);

  useEffect(() => { if (window.location.hash === "#tarefas") pedidoDoAviso = true; }, []);

  const carregar = useCallback((quem: string) => {
    setCarregando(true);
    fetch(`/api/relatorio-comercial${quem ? `?pessoa=${encodeURIComponent(quem)}` : ""}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (r.status === 403) { setDados(null); return; }
        if (!r.ok || !j.ok) { setErro(j.erro || "Não foi possível carregar as tarefas do dia."); return; }
        setErro(""); setDados({ relatorio: j.relatorio, pessoa: j.pessoa, comerciais: j.comerciais || [] });
      })
      .catch(() => setErro("Sem conexão — não foi possível carregar as tarefas do dia."))
      .finally(() => setCarregando(false));
  }, []);
  useEffect(() => { carregar(pessoa); }, [carregar, pessoa]);

  useEffect(() => {
    if (!dados || !pedidoDoAviso) return;
    pedidoDoAviso = false;
    requestAnimationFrame(() => document.getElementById("tarefas")?.scrollIntoView({ block: "start" }));
  }, [dados]);

  if (!dados && !erro) return null;
  const rel = dados?.relatorio;
  const pdf = `/api/relatorio-comercial?formato=pdf${pessoa ? `&pessoa=${encodeURIComponent(pessoa)}` : ""}`;

  return (
    <section id="tarefas" className="card" style={{ marginBottom: 16 }} aria-label="Tarefas do dia" aria-busy={carregando}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 17 }}>
          📋 Tarefas do dia{rel ? ` — ${dataBr(rel.hoje)}` : ""}
          {rel && (
            <span style={{ fontWeight: 400, fontSize: 14, marginLeft: 8 }}>
              {rel.total} {rel.total === 1 ? "tarefa" : "tarefas"}
              {rel.atrasadas > 0 && <span className="chip chip-perigo" style={{ marginLeft: 6 }}>{rel.atrasadas} {rel.atrasadas === 1 ? "atrasada" : "atrasadas"}</span>}
            </span>
          )}
        </h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {dados && dados.comerciais.length > 0 && (
            <select aria-label="De quem" value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
              <option value="">Todo o Comercial</option>
              {dados.comerciais.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
          <button type="button" className="btn-sec btn-sm" onClick={() => carregar(pessoa)} disabled={carregando}>Atualizar</button>
          <a className="btn-sec btn-sm" href={pdf} target="_blank" rel="noopener" style={{ textDecoration: "none" }}>Baixar PDF</a>
        </div>
      </div>
      {erro && <p role="alert" style={{ color: "var(--perigo)", margin: "8px 0 0" }}>{erro}</p>}
      {feito && <p role="status" className="chip chip-sucesso" style={{ margin: "8px 0 0" }}>✓ {feito}</p>}
      {rel && rel.total === 0 && <p className="detalhe" style={{ margin: "8px 0 0" }}>Nada pendente hoje. 🎉</p>}
      {rel && rel.secoes.filter((sec) => sec.tarefas.length > 0).map((sec) => (
        <details key={sec.id} open style={{ marginTop: 10 }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            {sec.titulo} ({sec.tarefas.length})
            {sec.tarefas.some((t) => t.prioridade === "atrasada") && <span className="chip chip-perigo" style={{ marginLeft: 6 }}>com atraso</span>}
          </summary>
          <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            {sec.tarefas.map((t) => <ItemTarefa key={t.chave} t={t} todas={rel.todas} hoje={rel.hoje} aoConcluir={() => { setFeito(`Contato registrado: ${t.titulo}.`); carregar(pessoa); }} />)}
          </ul>
        </details>
      ))}
    </section>
  );
}

function ItemTarefa({ t, todas, hoje, aoConcluir }: { t: Tarefa; todas: boolean; hoje: string; aoConcluir: () => void }) {
  const chip = CHIP[t.prioridade];
  const [aberto, setAberto] = useState(false);
  return (
    <li className="item item-col" style={{ alignItems: "stretch", gap: 2 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <Link href={t.link} style={{ fontWeight: 600, fontSize: 13 }}>{t.titulo}</Link>
        <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {chip && <span className={`chip ${chip.cls}`}>{chip.rot}</span>}
          {t.acao && !aberto && (
            <button type="button" className="btn-sec btn-sm" onClick={() => setAberto(true)}>Registrar contato</button>
          )}
        </span>
      </div>
      <span style={{ fontSize: 13 }}>{t.detalhe}</span>
      <span className="detalhe" style={{ margin: 0 }}>
        {[t.cliente, todas ? (t.responsavelNome ? `Resp.: ${t.responsavelNome}` : "Sem responsável") : null].filter(Boolean).join(" · ")}
      </span>
      {t.acao && aberto && <RegistrarContato t={t} hoje={hoje} aoCancelar={() => setAberto(false)} aoConcluir={aoConcluir} />}
    </li>
  );
}

/** Registro rápido: na oportunidade vira atividade do Follow-up (zera a
 *  contagem); no cliente marca o contato de relacionamento de hoje. */
function RegistrarContato({ t, hoje, aoCancelar, aoConcluir }: { t: Tarefa; hoje: string; aoCancelar: () => void; aoConcluir: () => void }) {
  const [tipo, setTipo] = useState("ligacao");
  const [descricao, setDescricao] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const naOportunidade = t.acao?.tipo === "contato-processo";

  async function salvar() {
    if (!t.acao) return;
    if (naOportunidade && !descricao.trim()) { setErro("Descreva o contato."); return; }
    setOcupado(true); setErro("");
    try {
      const r = naOportunidade
        ? await fetch(`/api/processos/${t.acao.id}/atividades`, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo, data: hoje, descricao: descricao.trim() }),
          })
        : await fetch(`/api/orgaos/${t.acao.id}/contato`, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrar: true }),
          });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.erro || "Não foi possível registrar."); return; }
      aoConcluir();
    } finally { setOcupado(false); }
  }

  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 4 }}>
      {naOportunidade && (
        <>
          <select aria-label="Tipo de contato" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {TIPOS_ATIVIDADE.filter((x) => x.valor !== "nota").map((x) => <option key={x.valor} value={x.valor}>{x.icone} {x.rotulo}</option>)}
          </select>
          <input aria-label="O que foi conversado" value={descricao} maxLength={2000} placeholder="O que foi conversado"
            onChange={(e) => setDescricao(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
        </>
      )}
      {!naOportunidade && <span style={{ fontSize: 13 }}>Marcar o contato de hoje com este cliente?</span>}
      <button type="button" className="btn btn-sm" disabled={ocupado} onClick={salvar}>Registrar</button>
      <button type="button" className="btn-sec btn-sm" disabled={ocupado} onClick={aoCancelar}>Cancelar</button>
      {erro && <span role="alert" style={{ color: "var(--perigo)", fontSize: 13, width: "100%" }}>{erro}</span>}
    </div>
  );
}
