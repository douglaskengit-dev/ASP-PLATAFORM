"use client";

/** Ficha da oportunidade no Follow-up (CRM): situação (etapa, ganha,
 * perdida — a ganha abre o projeto), próxima ação, atividades, versões da
 * proposta, dados e histórico. */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Modal from "@/app/components/Modal";
import Propostas from "./Propostas";
import CampoTitulo from "./CampoTitulo";
import FecharGanho from "./FecharGanho";
import RegrasStatus, { podeSeguir, situacaoDaOp } from "./RegrasStatus";
import { conferirMudanca, erroDasRegras } from "@/lib/processos/regras-status";
import Termometro from "./Termometro";
import {
  historicoTemperatura, infoTemperatura, MOTIVOS_PERDA, probabilidadePropria, rotuloEscolhaTemperatura, rotuloPct, TAM_OBS_TEMPERATURA, ORIGENS, rotuloMotivoPerda, rotuloOrigem, situacaoProximaAcao, temperaturaAutomatica, temperaturaDe,
  TEMPERATURAS, TIPOS_ATIVIDADE, valorPonderado,
} from "@/lib/validacao/crm";
import type { EtapaFluxo } from "@/lib/processos/etapas";
import { dataBr, moeda, valorParaCampo, type Oportunidade, type Orgao, type Procedimento, type Usuario } from "./tipos";
import s from "./crm.module.css";

interface Atividade { id: string; tipo: string; descricao: string; data: string; autor: string | null; minha: boolean }
interface Contato { id: string; nome_completo: string; cargo?: string; telefone?: string | null; email?: string }

async function enviar(url: string, metodo: string, corpo?: unknown): Promise<string | null> {
  const r = await fetch(url, {
    method: metodo,
    headers: corpo ? { "Content-Type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (r.ok) return null;
  return (await r.json().catch(() => ({}))).erro || `Erro ${r.status}`;
}

export default function OportunidadeModal({ op, etapas, orgaos, usuarios, procedimentos, hoje, perfil = "", onFechar, onMudou }: {
  op: Oportunidade; etapas: EtapaFluxo[]; orgaos: Orgao[]; usuarios: Usuario[]; procedimentos: Procedimento[]; hoje: string; perfil?: string;
  onFechar: () => void; onMudou: () => Promise<void> | void;
}) {
  /** Resultado da última ação: fica fixo no rodapé da ficha, visível mesmo
   *  com a ficha rolada (no celular, o topo some da tela). */
  const [status, setStatus] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** "Dados da oportunidade" com edição não salva (fechar pede confirmação). */
  const [dadosSujos, setDadosSujos] = useState(false);
  useEffect(() => {
    if (status?.tipo !== "ok") return;
    const t = setTimeout(() => setStatus(null), 5000);
    return () => clearTimeout(t);
  }, [status]);
  /** Formulário "Fechar ganho" aberto (data do ganho escolhida na ficha). */
  const [ganho, setGanho] = useState<{ data?: string } | null>(null);
  const responsavel = usuarios.find((u) => u.id === op.responsavel_id)?.nome;

  async function acao(fn: () => Promise<string | null>, ok = "Alteração salva.") {
    setStatus(null); setOcupado(true);
    try {
      const e = await fn();
      if (e) setStatus({ tipo: "erro", texto: e });
      else { await onMudou(); setStatus({ tipo: "ok", texto: ok }); }
      return !e;
    } catch {
      setStatus({ tipo: "erro", texto: "Não foi possível falar com o servidor. Confira a conexão e tente de novo." });
      return false;
    } finally { setOcupado(false); }
  }

  return (
    <Modal titulo={op.titulo} onFechar={onFechar} alterado={dadosSujos && !ganho} largo>
      <div className={s.ficha}>
        <p className={s.fichaSub}>
          {op.orgao?.razao_social || "Sem cliente"} · aberta em {dataBr(op.data.slice(0, 10))}
          {responsavel ? ` · responsável: ${responsavel}` : ""}
          {op.valor != null ? <> · <strong>{moeda(op.valor, true)}</strong></> : null}
        </p>
        {!op.migrado && (
          <p className={s.aviso} role="status">
            O Follow-up novo precisa da migração do CRM no Supabase. Até ela rodar, os dados novos da oportunidade não salvam.
          </p>
        )}

        <Situacao op={op} etapas={etapas} hoje={hoje} perfil={perfil} ocupado={ocupado} acao={acao} onFecharGanho={(d) => setGanho({ data: d })} />
        <ProximaAcao op={op} hoje={hoje} ocupado={ocupado} acao={acao} />
        <FrequenciaContato op={op} ocupado={ocupado} acao={acao} />
        <Atividades op={op} hoje={hoje} />
        {/* key: ao ganhar/perder, a versão atual muda de situação no servidor. */}
        <Propostas key={op.resultado || "aberta"} processoId={op.id} hoje={hoje} aberta={(op.resultado || "aberta") === "aberta"} onValorMudou={onMudou} />
        <Dados op={op} orgaos={orgaos} usuarios={usuarios} procedimentos={procedimentos} ocupado={ocupado} acao={acao} onSujo={setDadosSujos} />
        <Historico op={op} etapas={etapas} usuarios={usuarios} />
        {ganho && (
          <FecharGanho op={op} procedimentos={procedimentos} hoje={hoje} dataInicial={ganho.data} perfil={perfil}
            onFechar={() => setGanho(null)}
            onConcluido={async () => { setGanho(null); await onMudou(); }} />
        )}

        {status && (
          <div className={`${s.statusFicha} ${status.tipo === "ok" ? s.statusOk : s.statusErro}`}
            role={status.tipo === "ok" ? "status" : "alert"}>
            <span>{status.tipo === "ok" ? "✓ " : ""}{status.texto}</span>
            <button type="button" className={s.statusFechar} onClick={() => setStatus(null)} aria-label="Fechar aviso">✕</button>
          </div>
        )}

        <div className={s.rodapeFicha}>
          <button type="button" className="btn-sec btn-perigo" disabled={ocupado}
            onClick={async () => {
              if (!confirm(`Excluir a oportunidade "${op.titulo}"?\n\nOs arquivos dela também serão removidos. Não dá para desfazer.`)) return;
              if (await acao(() => enviar(`/api/processos/${op.id}`, "DELETE"))) onFechar();
            }}>
            Excluir oportunidade
          </button>
        </div>
      </div>
    </Modal>
  );
}

type Acao = (fn: () => Promise<string | null>, ok?: string) => Promise<boolean>;

interface ProjetoCandidato { id: string; codigo: string | null; pedido: string | null; data: string | null; ligadoA: string | null }

/** Ganha antiga cujo projeto já existe: escolhe um projeto do cliente (os
 *  mais próximos da data do ganho primeiro) e liga à oportunidade. */
function LigarProjeto({ op, ocupado, acao }: { op: Oportunidade; ocupado: boolean; acao: Acao }) {
  const [aberto, setAberto] = useState(false);
  const [lista, setLista] = useState<ProjetoCandidato[] | null>(null);
  const [erro, setErro] = useState("");
  const [escolhido, setEscolhido] = useState("");

  async function abrir() {
    setAberto(true); setErro(""); setLista(null);
    const r = await fetch(`/api/processos/${op.id}/projeto`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(j.erro || `Erro ${r.status}`); return; }
    const l: ProjetoCandidato[] = j.projetos || [];
    setLista(l);
    setEscolhido(l.find((p) => !p.ligadoA)?.id || "");
  }

  if (!op.orgao?.id) return null;
  if (!aberto) {
    return (
      <button type="button" className="btn-doc" disabled={ocupado} onClick={abrir}
        title="O projeto desta oportunidade já foi aberto em Projetos: escolha qual é">
        🔗 Ligar a projeto existente
      </button>
    );
  }
  return (
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      {erro ? <span className="detalhe" role="alert">{erro}</span>
        : !lista ? <span className="detalhe">Carregando projetos…</span>
        : !lista.length ? <span className="detalhe">Este cliente não tem projetos.</span>
        : (
          <>
            <select aria-label="Projeto do cliente" value={escolhido} onChange={(e) => setEscolhido(e.target.value)}>
              {lista.map((p) => (
                <option key={p.id} value={p.id} disabled={!!p.ligadoA}>
                  {p.codigo || "Projeto sem código"}{p.data ? ` · aberto em ${dataBr(p.data)}` : ""}{p.pedido ? ` · pedido ${p.pedido}` : ""}{p.ligadoA ? ` (já ligado a "${p.ligadoA}")` : ""}
                </option>
              ))}
            </select>
            <button type="button" className="btn-azul" disabled={ocupado || !escolhido}
              onClick={() => acao(() => enviar(`/api/processos/${op.id}/projeto`, "PUT", { projetoId: escolhido }), "Projeto ligado à oportunidade.")}>
              Ligar
            </button>
          </>
        )}
      <button type="button" className="btn-doc" onClick={() => setAberto(false)}>Cancelar</button>
    </span>
  );
}

function Situacao({ op, etapas, hoje, perfil, ocupado, acao, onFecharGanho }: {
  op: Oportunidade; etapas: EtapaFluxo[]; hoje: string; perfil: string; ocupado: boolean; acao: Acao; onFecharGanho: (data?: string) => void;
}) {
  const [modo, setModo] = useState<"" | "ganha" | "perdida">("");
  const [etapa, setEtapa] = useState(op.etapa);
  const [data, setData] = useState(hoje);
  const [motivo, setMotivo] = useState("");
  const [detalhe, setDetalhe] = useState("");
  const [justificativa, setJustificativa] = useState("");
  useEffect(() => { setEtapa(op.etapa); setModo(""); setJustificativa(""); }, [op.etapa, op.resultado]);
  const fechada = op.resultado !== "aberta";
  // Regras de status (lib/processos/regras-status.ts); o servidor confere de novo.
  const sit = situacaoDaOp(op);
  const regrasEtapa = !fechada && etapa !== op.etapa ? conferirMudanca(sit, { etapa }) : [];
  const regrasModo = modo ? conferirMudanca(sit, { resultado: modo }) : [];
  const regrasReabrir = fechada ? conferirMudanca(sit, { resultado: "aberta" }) : [];
  // Só o bloqueio por perfil desabilita o botão; a justificativa é pedida no clique.
  const erroReabrir = regrasReabrir.length ? erroDasRegras(regrasReabrir, perfil, "justificativa ok") : null;
  function reabrir() {
    let just = "";
    if (regrasReabrir.length) {
      just = window.prompt(`${regrasReabrir.map((r) => r.texto).join("\n")}\n\nJustificativa para liberar (fica no histórico):`) || "";
      if (!just.trim()) return;
    }
    acao(() => enviar(`/api/processos/${op.id}/resultado`, "POST", { resultado: "aberta", justificativa: just }), "Oportunidade reaberta.");
  }

  return (
    <section className={s.bloco}>
      <h3>Situação</h3>
      {fechada ? (
        <div className={s.linhaForm}>
          <span className={`${s.selo} ${op.resultado === "ganha" ? s.seloGanha : s.seloPerdida}`}>
            {op.resultado === "ganha" ? "Ganha" : "Perdida"} em {dataBr(op.resultado_em)}
          </span>
          {op.resultado === "perdida" && (
            <span className="detalhe">Motivo: {rotuloMotivoPerda(op.motivo_perda) || "—"}{op.motivo_perda_detalhe ? ` — ${op.motivo_perda_detalhe}` : ""}</span>
          )}
          {op.resultado === "ganha" && (op.projeto ? (
            <>
              <Link className="btn-dl btn-sec" href={`/projetos/${op.projeto.id}`}>📁 Projeto {op.projeto.codigo || ""}</Link>
              <button type="button" className="btn-doc" disabled={ocupado} onClick={() => onFecharGanho()}
                title="Cria mais uma OS neste projeto, já com as datas da inspeção e da execução">📅 Nova OS e datas</button>
              <button type="button" className="btn-doc" disabled={ocupado} title="Soltar o vínculo com este projeto (o projeto não é apagado)"
                onClick={() => {
                  if (!confirm(`Desligar o projeto ${op.projeto?.codigo || ""} desta oportunidade?\n\nO projeto continua existindo.`)) return;
                  acao(() => enviar(`/api/processos/${op.id}/projeto`, "PUT", { projetoId: null }), "Projeto desligado da oportunidade.");
                }}>
                Desligar
              </button>
            </>
          ) : op.migrado && (
            <>
              <button type="button" className="btn-azul" disabled={ocupado} onClick={() => onFecharGanho()}
                title="Cria o projeto, a OS e os agendamentos da inspeção e da execução">📁 Abrir projeto e agendar</button>
              <LigarProjeto op={op} ocupado={ocupado} acao={acao} />
            </>
          ))}
          <button type="button" className="btn-doc" disabled={ocupado || !!erroReabrir} title={erroReabrir || undefined} onClick={reabrir}>
            Reabrir
          </button>
        </div>
      ) : (
        <>
          <div className={s.linhaForm}>
            <label className={s.campo}>
              <span>Etapa</span>
              <select value={etapa} onChange={(e) => setEtapa(Number(e.target.value))}>
                {etapas.map((e, i) => <option key={i} value={i}>{i + 1}. {e.nome}</option>)}
              </select>
            </label>
            <label className={s.campo}>
              <span>Data</span>
              <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} />
            </label>
            <button type="button" className="btn-azul" disabled={ocupado || etapa === op.etapa || !data || !podeSeguir(regrasEtapa, perfil, justificativa)}
              onClick={() => acao(() => enviar(`/api/processos/${op.id}/etapa`, "POST", { etapa, dataAutenticacao: data, justificativa }), "Etapa atualizada.")}>
              Mover
            </button>
          </div>
          {!modo && <RegrasStatus regras={regrasEtapa} perfil={perfil} justificativa={justificativa} onJustificativa={setJustificativa} />}
          <div className={s.linhaForm}>
            <button type="button" className={`btn-doc ${s.botaoGanha}`} aria-pressed={modo === "ganha"} onClick={() => setModo(modo === "ganha" ? "" : "ganha")}>✓ Ganha</button>
            <button type="button" className={`btn-doc ${s.botaoPerdida}`} aria-pressed={modo === "perdida"} onClick={() => setModo(modo === "perdida" ? "" : "perdida")}>✕ Perdida</button>
          </div>
          {modo && (
            <div className={s.caixaAcao}>
              <div className={s.linhaForm}>
                <label className={s.campo}>
                  <span>Data do {modo === "ganha" ? "fechamento" : "resultado"}</span>
                  <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} />
                </label>
                {modo === "perdida" && (
                  <label className={s.campo}>
                    <span>Motivo da perda *</span>
                    <select value={motivo} onChange={(e) => setMotivo(e.target.value)}>
                      <option value="">— escolha —</option>
                      {MOTIVOS_PERDA.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {modo === "ganha" && <RegrasStatus regras={regrasModo} perfil={perfil} justificativa={justificativa} onJustificativa={setJustificativa} />}
              {modo === "perdida" && (
                <label className={s.campo}>
                  <span>Detalhe {motivo === "outro" ? "*" : "(opcional)"}</span>
                  <input value={detalhe} maxLength={500} onChange={(e) => setDetalhe(e.target.value)} placeholder="Ex.: concorrente cobrou 20% menos" />
                </label>
              )}
              <div className={s.linhaForm}>
                {modo === "ganha" && op.migrado ? (
                  <>
                    <button type="button" className="btn-azul" disabled={ocupado || !data} onClick={() => onFecharGanho(data)}>
                      Fechar ganho: projeto e datas da Operação
                    </button>
                    <button type="button" className="btn-doc" disabled={ocupado || !podeSeguir(regrasModo, perfil, justificativa)}
                      title="Marca como ganha sem criar o projeto agora (dá para abrir depois pela ficha)"
                      onClick={() => acao(() => enviar(`/api/processos/${op.id}/resultado`, "POST", { resultado: modo, data, justificativa }), "Resultado registrado.")}>
                      Só marcar como ganha
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn-azul" disabled={ocupado || !podeSeguir(regrasModo, perfil, justificativa) || (modo === "perdida" && (!motivo || (motivo === "outro" && !detalhe.trim())))}
                    onClick={() => acao(() => enviar(`/api/processos/${op.id}/resultado`, "POST", { resultado: modo, data, motivo, detalhe, justificativa }), "Resultado registrado.")}>
                    Confirmar {modo === "ganha" ? "ganho" : "perda"}
                  </button>
                )}
                <button type="button" className="btn-doc" onClick={() => setModo("")}>Cancelar</button>
              </div>
              {modo === "ganha" && <p className="detalhe" style={{ margin: 0 }}>Fechar o ganho cria o projeto, a OS e os agendamentos da inspeção e da execução, que já entram na agenda da Operação.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ProximaAcao({ op, hoje, ocupado, acao }: { op: Oportunidade; hoje: string; ocupado: boolean; acao: Acao }) {
  const [texto, setTexto] = useState(op.proxima_acao || "");
  const [data, setData] = useState(op.proxima_acao_em || "");
  useEffect(() => { setTexto(op.proxima_acao || ""); setData(op.proxima_acao_em || ""); }, [op.proxima_acao, op.proxima_acao_em]);
  if (op.resultado !== "aberta") return null;
  const sit = situacaoProximaAcao(op, hoje);
  const mudou = texto !== (op.proxima_acao || "") || data !== (op.proxima_acao_em || "");
  return (
    <section className={s.bloco}>
      <h3>
        Próxima ação
        {sit === "atrasada" && <span className={`${s.selo} ${s.seloAtraso}`}>atrasada</span>}
        {sit === "hoje" && <span className={`${s.selo} ${s.seloHoje}`}>hoje</span>}
        {sit === "sem_acao" && <span className={s.selo}>sem próxima ação</span>}
      </h3>
      <div className={s.linhaForm}>
        <label className={s.campo} style={{ flex: 3 }}>
          <span>O que fazer</span>
          <input value={texto} maxLength={200} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: ligar para confirmar a visita técnica" />
        </label>
        <label className={s.campo}>
          <span>Quando</span>
          <input type="date" value={data} min={hoje} onChange={(e) => setData(e.target.value)} />
        </label>
      </div>
      <div className={s.linhaForm}>
        <button type="button" className="btn-azul" disabled={ocupado || !mudou}
          onClick={() => acao(() => enviar(`/api/processos/${op.id}`, "PATCH", { proximaAcao: texto, proximaAcaoEm: data }), "Próxima ação salva.")}>
          Salvar próxima ação
        </button>
        {op.proxima_acao && (
          <button type="button" className="btn-doc" disabled={ocupado} title="Tira a próxima ação; registre o que foi feito em Atividades"
            onClick={() => acao(() => enviar(`/api/processos/${op.id}`, "PATCH", { proximaAcao: "", proximaAcaoEm: "" }), "Próxima ação concluída.")}>
            Concluída
          </button>
        )}
      </div>
      <p className="detalhe" style={{ margin: 0 }}>No dia, o responsável recebe um aviso. Defina sempre a próxima ação: oportunidade sem ela costuma esfriar.</p>
    </section>
  );
}

/** "Entrar em contato a cada N dias": entra nas Tarefas do dia (Dashboard
 *  Comercial) quando passa N dias da última atividade registrada. */
function FrequenciaContato({ op, ocupado, acao }: { op: Oportunidade; ocupado: boolean; acao: Acao }) {
  const atual = op.contato_a_cada_dias == null ? "" : String(op.contato_a_cada_dias);
  const [dias, setDias] = useState(atual);
  useEffect(() => { setDias(atual); }, [atual]);
  if (op.resultado !== "aberta") return null;
  const mudou = dias.trim() !== atual;
  return (
    <section className={s.bloco}>
      <h3>Frequência de contato</h3>
      <div className={s.linhaForm}>
        <label className={s.campo}>
          <span>Entrar em contato a cada (dias)</span>
          <input type="number" min={1} max={365} step={1} inputMode="numeric" value={dias} placeholder="Ex.: 15"
            onChange={(e) => setDias(e.target.value)} />
        </label>
        <button type="button" className="btn-azul" disabled={ocupado || !mudou}
          onClick={() => acao(() => enviar(`/api/processos/${op.id}`, "PATCH", { contatoACadaDias: dias.trim() }), "Frequência de contato salva.")}>
          Salvar frequência
        </button>
        {atual && (
          <button type="button" className="btn-doc" disabled={ocupado}
            onClick={() => acao(() => enviar(`/api/processos/${op.id}`, "PATCH", { contatoACadaDias: "" }), "Frequência de contato removida.")}>
            Tirar
          </button>
        )}
      </div>
      <p className="detalhe" style={{ margin: 0 }}>
        Conta da última atividade registrada. Passado o prazo, a oportunidade entra em “Entrar em contato” nas Tarefas do dia;
        registrar uma atividade zera a contagem.
      </p>
    </section>
  );
}

function Atividades({ op, hoje }: { op: Oportunidade; hoje: string }) {
  const [lista, setLista] = useState<Atividade[] | null>(null);
  const [aviso, setAviso] = useState("");
  const [tipo, setTipo] = useState("ligacao");
  const [data, setData] = useState(hoje);
  const [descricao, setDescricao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/processos/${op.id}/atividades`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(d.erro || "Falha ao carregar as atividades."); setLista([]); return; }
    setLista(d.atividades || []);
    setAviso(d.aviso || "");
  }, [op.id]);
  useEffect(() => { carregar(); }, [carregar]);

  async function registrar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true); setErro("");
    try {
      const err = await enviar(`/api/processos/${op.id}/atividades`, "POST", { tipo, data, descricao });
      if (err) { setErro(err); return; }
      setDescricao("");
      await carregar();
    } finally { setSalvando(false); }
  }

  return (
    <section className={s.bloco}>
      <h3>Atividades {lista && lista.length > 0 && <span className={s.selo}>{lista.length}</span>}</h3>
      {aviso && <p className={s.aviso}>{aviso}</p>}
      <form onSubmit={registrar} className={s.caixaAcao}>
        <div className={s.linhaForm}>
          <label className={s.campo}>
            <span>Tipo</span>
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_ATIVIDADE.map((t) => <option key={t.valor} value={t.valor}>{t.icone} {t.rotulo}</option>)}
            </select>
          </label>
          <label className={s.campo}>
            <span>Data</span>
            <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} />
          </label>
        </div>
        <label className={s.campo}>
          <span>O que aconteceu</span>
          <textarea rows={2} value={descricao} maxLength={2000} onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: falei com o Ivan; pediu a proposta até sexta" />
        </label>
        {erro && <p className={s.erro} role="alert">{erro}</p>}
        <div><button type="submit" className="btn-azul" disabled={salvando || !descricao.trim()}>{salvando ? "Salvando..." : "Registrar atividade"}</button></div>
      </form>
      {lista === null ? <p className="detalhe">Carregando...</p> : lista.length === 0 ? <p className="detalhe">Nenhuma atividade registrada.</p> : (
        <ul className={s.timeline}>
          {lista.map((a) => {
            const t = TIPOS_ATIVIDADE.find((x) => x.valor === a.tipo);
            return (
              <li key={a.id}>
                <span className={s.timelineIcone} aria-hidden="true">{t?.icone || "•"}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className={s.timelineTopo}>
                    <strong>{t?.rotulo || a.tipo}</strong>
                    <span className="detalhe">{dataBr(a.data)}{a.autor ? ` · ${a.autor}` : ""}</span>
                    {a.minha && (
                      <button type="button" className="btn-sec btn-perigo btn-sm" style={{ marginLeft: "auto" }} aria-label="Apagar esta atividade"
                        onClick={async () => {
                          if (!confirm("Apagar esta atividade?")) return;
                          const err = await enviar(`/api/processos/${op.id}/atividades?atividade=${a.id}`, "DELETE");
                          if (err) setErro(err); else carregar();
                        }}>Apagar</button>
                    )}
                  </div>
                  <p className={s.timelineTexto}>{a.descricao}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Dados({ op, orgaos, usuarios, procedimentos, ocupado, acao, onSujo }: {
  op: Oportunidade; orgaos: Orgao[]; usuarios: Usuario[]; procedimentos: Procedimento[]; ocupado: boolean; acao: Acao; onSujo: (v: boolean) => void;
}) {
  // Base do formulário só com os campos dele: recarregar a ficha por outro
  // motivo (próxima ação, atividade, proposta) não apaga o que está sendo
  // digitado aqui.
  const base = useMemo(() => ({
    titulo: op.titulo, procedimentoId: op.procedimento_id || "", orgaoId: op.orgao?.id || "", contatoId: op.contato_id || "", valor: valorParaCampo(op.valor),
    origem: op.origem || "", responsavelId: op.responsavel_id || "", previsaoFechamento: op.previsao_fechamento || "",
    // "pct" = percentual próprio (campo probabilidade).
    temperatura: op.probabilidade != null ? "pct" : op.temperatura || "",
    probabilidade: op.probabilidade != null ? String(op.probabilidade).replace(".", ",") : "",
    observacaoTemperatura: "",
  }), [op.titulo, op.procedimento_id, op.orgao?.id, op.contato_id, op.valor, op.origem, op.responsavel_id, op.previsao_fechamento, op.temperatura, op.probabilidade]);
  const inicial = useCallback(() => base, [base]);
  const [f, setF] = useState(base);
  /** Há edição não salva: enquanto houver, a base nova não sobrescreve o formulário. */
  const [sujo, setSujo] = useState(false);
  const [contatos, setContatos] = useState<Contato[]>([]);
  useEffect(() => { if (!sujo) setF(base); }, [base, sujo]);
  const editar = (fn: (v: typeof base) => typeof base) => { setSujo(true); setF(fn); };
  useEffect(() => {
    if (!f.orgaoId) { setContatos([]); return; }
    let vivo = true;
    fetch(`/api/orgaos/${f.orgaoId}`).then((r) => r.json()).then((d) => { if (vivo) setContatos(d.orgao?.contatos || []); }).catch(() => {});
    return () => { vivo = false; };
  }, [f.orgaoId]);
  const muda = (k: keyof ReturnType<typeof inicial>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    editar((v) => ({ ...v, [k]: e.target.value, ...(k === "orgaoId" ? { contatoId: "" } : {}) }));
  const mudou = JSON.stringify(f) !== JSON.stringify(inicial());
  useEffect(() => { onSujo(sujo && mudou); }, [sujo, mudou, onSujo]);
  const contato = contatos.find((c) => c.id === f.contatoId);
  const auto = temperaturaAutomatica({ etapa: op.etapa, propostaSituacao: op.proposta_situacao });
  // Prévia com o que está no formulário (antes de salvar).
  const pctDigitado = probabilidadePropria(f.probabilidade.replace("%", "").replace(",", ".").trim());
  const temp = temperaturaDe({
    temperatura: f.temperatura === "pct" ? null : f.temperatura || null,
    probabilidade: f.temperatura === "pct" && pctDigitado != null ? pctDigitado * 100 : null,
    etapa: op.etapa, propostaSituacao: op.proposta_situacao,
  });
  const ponderado = valorPonderado(op.valor, temp.pct);
  // Temperatura e probabilidade só vão no corpo quando mudam: antes das
  // migrações 20261123100000/20261124100000 o resto dos dados continua salvando.
  const corpo = () => {
    const ini = inicial();
    const c: Record<string, string> = { ...f };
    delete c.temperatura; delete c.probabilidade;
    if (!f.observacaoTemperatura.trim()) delete c.observacaoTemperatura;
    if (f.temperatura !== ini.temperatura || f.probabilidade !== ini.probabilidade) {
      c.temperatura = f.temperatura === "pct" ? "" : f.temperatura;
      c.probabilidade = f.temperatura === "pct" ? f.probabilidade : "";
    }
    return c;
  };

  return (
    <section className={s.bloco}>
      <h3>Dados da oportunidade</h3>
      <div className={s.gradeForm}>
        <CampoTitulo procedimentos={procedimentos} procedimentoId={f.procedimentoId} titulo={f.titulo}
          onChange={(t) => editar((v) => ({ ...v, ...t }))} />
        <label className={s.campo}>
          <span>Cliente *</span>
          <select value={f.orgaoId} onChange={muda("orgaoId")}>
            <option value="">— escolha —</option>
            {orgaos.map((o) => <option key={o.id} value={o.id}>{o.razao_social}{o.cidade ? ` (${o.cidade}/${o.uf})` : ""}</option>)}
          </select>
        </label>
        <label className={s.campo}>
          <span>Contato</span>
          <select value={f.contatoId} onChange={muda("contatoId")} disabled={!contatos.length}>
            <option value="">{contatos.length ? "— nenhum —" : "cliente sem contatos"}</option>
            {contatos.map((c) => <option key={c.id} value={c.id}>{c.nome_completo}{c.cargo ? ` — ${c.cargo}` : ""}</option>)}
          </select>
          {contato && <small className="detalhe">{[contato.telefone, contato.email].filter(Boolean).join(" · ")}</small>}
        </label>
        <label className={s.campo}><span>Valor (R$)</span><input inputMode="decimal" value={f.valor} onChange={muda("valor")} placeholder="Ex.: 12.500,00" /></label>
        <label className={s.campo}>
          <span>Origem</span>
          <select value={f.origem} onChange={muda("origem")}>
            <option value="">— não informada —</option>
            {ORIGENS.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </select>
        </label>
        <label className={s.campo}>
          <span>Responsável</span>
          <select value={f.responsavelId} onChange={muda("responsavelId")}>
            <option value="">— ninguém —</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </label>
        <label className={s.campo}><span>Previsão de fechamento</span><input type="date" value={f.previsaoFechamento} onChange={muda("previsaoFechamento")} /></label>
        {op.resultado === "aberta" && (
          <label className={s.campo}>
            <span>Temperatura (previsão ponderada)</span>
            <select value={f.temperatura} onChange={muda("temperatura")}>
              <option value="">Automática{auto ? ` (${infoTemperatura(auto).rotulo} · ${Math.round(infoTemperatura(auto).pct * 100)}%)` : " (antes da proposta: fora da previsão)"}</option>
              {TEMPERATURAS.map((t) => <option key={t.valor} value={t.valor}>{t.icone} {t.rotulo} · {Math.round(t.pct * 100)}% ({t.descricao})</option>)}
              <option value="pct">✎ Percentual próprio…</option>
            </select>
            {f.temperatura === "pct" && (
              <input inputMode="decimal" value={f.probabilidade} onChange={muda("probabilidade")} placeholder="Ex.: 70" aria-label="Probabilidade de fechar (%)" />
            )}
            <Termometro pct={temp.pct} />
            <small className="detalhe">
              {f.temperatura === "pct" && pctDigitado == null
                ? "Digite a probabilidade de 0 a 100%."
                : temp.temperatura
                  ? <>{temp.percentualProprio ? <>Faixa {infoTemperatura(temp.temperatura).rotulo}. </> : null}Valor ponderado: <strong>{ponderado != null ? moeda(ponderado) : "sem valor"}</strong>{ponderado != null ? ` (${moeda(op.valor)} × ${rotuloPct(temp.pct!)})` : ""}</>
                  : "Sem temperatura: não entra na previsão ponderada."}
            </small>
          </label>
        )}
        {op.resultado === "aberta" && (
          <label className={s.campo} style={{ gridColumn: "1 / -1" }}>
            <span>Observação da temperatura</span>
            <textarea rows={2} value={f.observacaoTemperatura} maxLength={TAM_OBS_TEMPERATURA}
              onChange={(e) => editar((v) => ({ ...v, observacaoTemperatura: e.target.value }))}
              placeholder="Por que esta temperatura? Ex.: aprovação verbal do diretor; assinatura prevista para a próxima semana" />
            <small className="detalhe">Fica no histórico abaixo, com a data. Dá para registrar só a observação, sem trocar a temperatura.</small>
          </label>
        )}
        {historicoTemperatura(op.historico_etapas).length > 0 && (
          <HistoricoTemperatura op={op} usuarios={usuarios} />
        )}
      </div>
      <div className={s.linhaForm}>
        <button type="button" className="btn-azul" disabled={ocupado || !mudou}
          onClick={async () => {
            if (await acao(() => enviar(`/api/processos/${op.id}`, "PATCH", corpo()), "Dados da oportunidade salvos.")) setSujo(false);
          }}>Salvar dados</button>
        {mudou && <button type="button" className="btn-doc" onClick={() => { setSujo(false); setF(base); }}>Desfazer</button>}
        {!mudou && op.origem && <span className="detalhe">Origem: {rotuloOrigem(op.origem)}</span>}
      </div>
    </section>
  );
}

/** Linha do tempo da temperatura: escolha, anterior e observação, por data. */
function HistoricoTemperatura({ op, usuarios }: { op: Oportunidade; usuarios: Usuario[] }) {
  const eventos = historicoTemperatura(op.historico_etapas);
  const [todos, setTodos] = useState(false);
  const vis = todos ? eventos : eventos.slice(0, 3);
  const quem = (id?: string | null) => usuarios.find((u) => u.id === id)?.nome;
  return (
    <div style={{ gridColumn: "1 / -1" }}>
      <span className="detalhe" style={{ fontWeight: 700 }}>Histórico da temperatura</span>
      <ul className={s.historico}>
        {vis.map((h, i) => (
          <li key={i}>
            <span className="detalhe">{dataBr(h.data)}</span>{" "}
            {h.anterior
              ? <>{rotuloEscolhaTemperatura(h.temperatura, h.probabilidade)} <span className="detalhe">(antes: {rotuloEscolhaTemperatura(h.anterior.temperatura, h.anterior.probabilidade)})</span></>
              : <>Observação <span className="detalhe">({rotuloEscolhaTemperatura(h.temperatura, h.probabilidade)})</span></>}
            {quem(h.alterado_por) ? <span className="detalhe"> · {quem(h.alterado_por)}</span> : null}
            {h.observacao && <div className={s.timelineTexto}>“{h.observacao}”</div>}
          </li>
        ))}
      </ul>
      {eventos.length > 3 && (
        <button type="button" className={s.botaoTexto} onClick={() => setTodos((v) => !v)}>{todos ? "mostrar menos" : `ver todas (${eventos.length})`}</button>
      )}
    </div>
  );
}

function Historico({ op, etapas, usuarios }: { op: Oportunidade; etapas: EtapaFluxo[]; usuarios: Usuario[] }) {
  const eventos = [...(op.historico_etapas || [])].reverse();
  const quem = (id?: string) => usuarios.find((u) => u.id === id)?.nome;
  return (
    <details className={s.bloco}>
      <summary><h3 style={{ display: "inline" }}>Histórico</h3></summary>
      <ul className={s.historico}>
        {eventos.map((h, i) => (
          <li key={i}>
            <span className="detalhe">{dataBr(h.data_autenticacao || h.data || h.alterado_em?.slice(0, 10))}</span>{" "}
            {h.evento === "temperatura"
              ? <>Temperatura: {rotuloEscolhaTemperatura(h.temperatura, h.probabilidade)}{h.observacao ? <span className="detalhe"> — “{h.observacao}”</span> : null}</>
              : h.evento === "resultado"
              ? <>{h.resultado === "ganha" ? "Marcada como ganha" : h.resultado === "perdida" ? `Marcada como perdida${h.motivo ? ` (${rotuloMotivoPerda(h.motivo)})` : ""}` : "Reaberta"}</>
              : <>Etapa: {etapas[h.etapa ?? -1]?.nome || h.nome || "—"}{h.etapa_antiga != null && h.nome ? <span className="detalhe"> (antes: {h.nome})</span> : null}</>}
            {quem(h.alterado_por) ? <span className="detalhe"> · {quem(h.alterado_por)}</span> : null}
            {h.justificativa ? <span className="detalhe"> — justificativa: “{h.justificativa}”</span> : null}
          </li>
        ))}
        <li><span className="detalhe">{dataBr(op.data.slice(0, 10))}</span> Aberta{op.criado_por ? <span className="detalhe"> · {op.criado_por.nome}</span> : null}</li>
      </ul>
    </details>
  );
}
