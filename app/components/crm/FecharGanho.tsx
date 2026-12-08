"use client";

/** Fechar ganho: numa tela só, a oportunidade ganha vira projeto, as OSs são
 * criadas e as datas da Operação ficam agendadas (inspeção e período da
 * execução). Reaproveita as rotas de sempre, nesta ordem:
 *
 *   1. POST /api/projetos       (liga a oportunidade ao projeto)
 *   2. POST /api/inspecoes      (OS com o tanque)          ┐
 *   3. POST /api/agendamentos   (inspeção, com a execução) ├ para cada OS
 *   4. POST /api/agendamentos   (execução, com o período)  ┘
 *   5. POST /api/processos/[id]/resultado  (marca ganha, se ainda não está)
 *
 * Com uma proposta aceita na oportunidade (seção 9.8 da ESPEC-CALCULO-PROPOSTA),
 * já vem uma OS por equipamento × serviço aceito, com o tanque preenchido pelo
 * questionário e as datas encadeadas pelos dias do cálculo. Sem proposta, uma
 * OS digitada à mão, como antes.
 *
 * Cada rota repete as regras dela (código e pedido do projeto, OS e tanque,
 * datas, equipe, conflitos) e avisa a equipe escalada. Se um passo falha, os
 * anteriores ficam feitos e "Tentar de novo" continua de onde parou. */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Modal from "@/app/components/Modal";
import FormularioTanque from "@/app/components/FormularioTanque";
import { erroDoTanque, TANQUE_FORM_VAZIO, type TanqueForm } from "@/lib/asp/tanque";
import { encadearDatas, type OsPlanejada } from "@/lib/propostas/plano-os";
import { formatarMoeda } from "@/lib/extenso";
import { faltasDoCadastro } from "@/lib/validacao";
import type { Oportunidade, Procedimento } from "./tipos";
import RegrasStatus, { podeSeguir, situacaoDaOp } from "./RegrasStatus";
import { conferirMudanca } from "@/lib/processos/regras-status";
import s from "./crm.module.css";

interface UsuarioEquipe { id: string; nome: string; perfil?: string; funcao?: string | null }
type Passo = "projeto" | "os" | "inspecao" | "execucao" | "ganho";
const ROTULO_PASSO: Record<Passo, string> = {
  projeto: "Projeto", os: "OS", inspecao: "Agendamento da inspeção", execucao: "Agendamento da execução", ganho: "Marcar como ganha",
};

interface Plano {
  proposta: { id: string; titulo: string; situacao: string; valor_aceito: number | null };
  oss: OsPlanejada[];
  diasIntegracao: number;
}

/** Uma OS a criar (da proposta ou digitada). */
interface LinhaOs {
  chave: string;
  criar: boolean;
  identificacao: string;
  servico: string;
  titulo: string;
  /** TAG do equipamento (mesma TAG = mesmo tanque). */
  equipamento: string;
  dias: number;
  paralelo: boolean;
  procedimento: string;
  /** Procedimento escolhido nesta linha (não recebe o das outras do mesmo serviço). */
  procManual: boolean;
  tanque: TanqueForm;
  avisosTanque: string[];
  abrirTanque: boolean;
  inicio: string;
  fim: string;
  /** Datas mudadas à mão: o início geral não as recalcula. */
  datasManuais: boolean;
}

interface FeitoOs { osId?: string; inspecao?: boolean; execucao?: boolean }

const dataBr = (d: string) => d.split("-").reverse().join("/");

async function postar(url: string, corpo: unknown): Promise<{ ok: true; j: any } | { ok: false; erro: string }> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, j } : { ok: false, erro: j.erro || `Erro ${r.status}` };
}

const linhaManual = (procedimento: string): LinhaOs => ({
  chave: "manual", criar: true, identificacao: "", servico: "", titulo: "", equipamento: "", dias: 1, paralelo: false,
  procedimento, procManual: false, tanque: { ...TANQUE_FORM_VAZIO }, avisosTanque: [], abrirTanque: true,
  inicio: "", fim: "", datasManuais: false,
});

const linhasDoPlano = (p: Plano, procedimento: string): LinhaOs[] => p.oss.map((o) => ({
  chave: o.itemId, criar: true, identificacao: o.identificacao, servico: o.servico, titulo: o.titulo, equipamento: o.equipamento, dias: o.dias, paralelo: o.paralelo,
  procedimento, procManual: false, tanque: o.tanque, avisosTanque: o.avisos, abrirTanque: !!erroDoTanque(o.tanque),
  inicio: "", fim: "", datasManuais: false,
}));

export default function FecharGanho({ op, procedimentos, hoje, dataInicial, perfil = "", onFechar, onConcluido }: {
  op: Oportunidade; procedimentos: Procedimento[]; hoje: string; dataInicial?: string; perfil?: string;
  onFechar: () => void; onConcluido: (projetoId: string | null) => void;
}) {
  const jaGanha = op.resultado === "ganha";
  const procOp = procedimentos.find((p) => p.id === op.procedimento_id)?.codigo || "";

  // Ganho e projeto
  const [dataGanho, setDataGanho] = useState(jaGanha ? (op.resultado_em || hoje).slice(0, 10) : dataInicial || hoje);
  const [codigo, setCodigo] = useState("");
  const [codigoAuto, setCodigoAuto] = useState("");
  const [pedido, setPedido] = useState("");
  const [endereco, setEndereco] = useState("");
  const [responsavel, setResponsavel] = useState("");
  // OSs: da proposta aceita (plano) ou uma à mão.
  const [plano, setPlano] = useState<Plano | null | undefined>(undefined);
  const [usarPlano, setUsarPlano] = useState(false);
  const [linhas, setLinhas] = useState<LinhaOs[]>([linhaManual(procOp)]);
  const [comInspecao, setComInspecao] = useState(true);
  // Agenda
  const [inspData, setInspData] = useState("");
  const [inspHora, setInspHora] = useState("");
  const [execInicio, setExecInicio] = useState("");
  const [execHora, setExecHora] = useState("");
  const [usuarios, setUsuarios] = useState<UsuarioEquipe[]>([]);
  const [equipe, setEquipe] = useState<string[]>([]);
  // Execução
  const [feitos, setFeitos] = useState<{ projetoId?: string; ganho?: boolean; os: Record<string, FeitoOs> }>(
    op.projeto ? { projetoId: op.projeto.id, os: {} } : { os: {} });
  const [rodando, setRodando] = useState<{ passo: Passo; onde?: string } | null>(null);
  const [erro, setErro] = useState<{ passo: Passo; onde?: string; texto: string } | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [tentou, setTentou] = useState(false);

  useEffect(() => {
    fetch("/api/usuarios").then((r) => (r.ok ? r.json() : { usuarios: [] }))
      .then((d) => setUsuarios((d.usuarios || []).sort((a: UsuarioEquipe, b: UsuarioEquipe) => a.nome.localeCompare(b.nome, "pt-BR"))))
      .catch(() => {});
    fetch(`/api/propostas/aceita?processo=${op.id}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const p: Plano | null = d?.proposta && Array.isArray(d.oss) && d.oss.length ? { proposta: d.proposta, oss: d.oss, diasIntegracao: d.diasIntegracao || 0 } : null;
      setPlano(p);
      if (p) { setUsarPlano(true); setLinhas(linhasDoPlano(p, procOp)); }
    }).catch(() => setPlano(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [op.id]);
  // Cliente em pré-cadastro (sem CNPJ, cidade ou UF) não abre projeto: avisa já na abertura.
  const [preCadastro, setPreCadastro] = useState<string[] | null>(null);
  useEffect(() => {
    if (!op.orgao?.id) return;
    fetch(`/api/orgaos/${op.orgao.id}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const o = d?.orgao;
      setPreCadastro(o?.pre_cadastro ? faltasDoCadastro(o) : null);
    }).catch(() => {});
  }, [op.orgao?.id]);
  // Código sugerido pela data de abertura (= data do ganho); só troca se o campo ainda tem a sugestão.
  useEffect(() => {
    if (feitos.projetoId || !dataGanho) return;
    fetch(`/api/projetos/proximo-codigo?data=${dataGanho}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d?.codigo) return;
      setCodigo((c) => (!c.trim() || c === codigoAuto ? d.codigo : c));
      setCodigoAuto(d.codigo);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataGanho, feitos.projetoId]);

  // Datas da execução: o início geral encadeia as OSs da proposta pelos dias
  // (as mudadas à mão ficam). À mão, a OS única começa no início geral.
  const marcacao = linhas.map((l) => (l.criar ? "1" : "0")).join("");
  useEffect(() => {
    setLinhas((ls) => {
      if (!execInicio) return ls.map((l) => (l.datasManuais || feitos.os[l.chave]?.execucao ? l : { ...l, inicio: "", fim: usarPlano ? "" : l.fim }));
      const datas = usarPlano ? encadearDatas(ls, execInicio, plano?.diasIntegracao || 0, ls.map((l) => l.criar)) : ls.map(() => null);
      return ls.map((l, k) => {
        if (l.datasManuais || feitos.os[l.chave]?.execucao) return l;
        const d = datas[k];
        if (usarPlano) return d ? { ...l, inicio: d.inicio, fim: d.fim } : l;
        return { ...l, inicio: execInicio, fim: l.fim && l.fim >= execInicio ? l.fim : "" };
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [execInicio, usarPlano, marcacao]);

  const equipeSel = useMemo(() => usuarios.filter((u) => equipe.includes(u.id)).map((u) => ({ id: u.id, nome: u.nome })), [usuarios, equipe]);
  const aCriar = linhas.filter((l) => l.criar);
  const pendentes = aCriar.filter((l) => !feitos.os[l.chave]?.execucao || (comInspecao && !feitos.os[l.chave]?.inspecao));
  const nomeOs = (l: LinhaOs, k: number) => (usarPlano ? `OS ${k + 1} (${l.identificacao || "sem identificação"})` : "OS");

  function mudar(k: number, m: Partial<LinhaOs>) { setLinhas((ls) => ls.map((l, i) => (i === k ? { ...l, ...m } : l))); }
  /** Procedimento: vale também para as outras OSs do mesmo serviço ainda não escolhidas à mão. */
  function mudarProcedimento(k: number, v: string) {
    setLinhas((ls) => ls.map((l, i) => {
      if (i === k) return { ...l, procedimento: v, procManual: true };
      if (usarPlano && l.servico && l.servico === ls[k].servico && !l.procManual && !feitos.os[l.chave]?.osId) return { ...l, procedimento: v };
      return l;
    }));
  }
  /** Tanque: a mudança de um campo vale também para as outras OSs do mesmo
   *  equipamento (mesmo tanque) que ainda tinham o valor antigo. */
  function mudarTanque(k: number, t: TanqueForm) {
    setLinhas((ls) => {
      const antes = ls[k].tanque;
      const campos = (Object.keys(t) as (keyof TanqueForm)[]).filter((c) => t[c] !== antes[c]);
      return ls.map((l, i) => {
        if (i === k) return { ...l, tanque: t };
        if (!usarPlano || !l.equipamento || l.equipamento !== ls[k].equipamento || feitos.os[l.chave]?.osId) return l;
        const nt = { ...l.tanque };
        let mudou = false;
        for (const c of campos) if (nt[c] === antes[c]) { (nt as Record<string, string>)[c] = t[c]; mudou = true; }
        return mudou ? { ...l, tanque: nt } : l;
      });
    });
  }
  function trocarModo(plan: boolean) {
    setUsarPlano(plan);
    setLinhas(plan && plano ? linhasDoPlano(plano, procOp) : [linhaManual(procOp)]);
  }

  // Regras de status do ganho (conferidas antes de criar o projeto).
  const [justificativa, setJustificativa] = useState("");
  const regrasGanho = jaGanha ? [] : conferirMudanca(situacaoDaOp(op), { resultado: "ganha" });

  // Conferência local (as rotas conferem de novo).
  const faltas: string[] = [];
  if (!podeSeguir(regrasGanho, perfil, justificativa)) faltas.push("Resolva as regras do ganho indicadas acima (ou justifique).");
  if (!op.orgao?.id) faltas.push("Escolha o cliente da oportunidade (em Dados) antes de abrir o projeto.");
  if (preCadastro && !feitos.projetoId) faltas.push(`O cliente está em pré-cadastro: complete ${preCadastro.join(", ") || "o cadastro"} em Clientes antes de abrir o projeto.`);
  if (!dataGanho || dataGanho > hoje) faltas.push("Data do ganho: informe uma data até hoje.");
  if (!feitos.projetoId) {
    if (!codigo.trim()) faltas.push("Informe o código do projeto.");
    if (!pedido.trim()) faltas.push("Informe o pedido de compra.");
  }
  if (!aCriar.length) faltas.push("Marque ao menos uma OS para criar.");
  linhas.forEach((l, k) => {
    if (!l.criar) return;
    const f = feitos.os[l.chave] || {};
    const nome = nomeOs(l, k);
    if (!f.osId) {
      if (!l.identificacao.trim()) faltas.push(`${nome}: informe a identificação (ex.: Tanque TQ-01).`);
      if (!l.procedimento) faltas.push(`${nome}: escolha o procedimento.`);
      const et = erroDoTanque(l.tanque);
      if (et) faltas.push(`${nome} — tanque: ${et}`);
    }
    if (!f.execucao) {
      if (!l.inicio) faltas.push(usarPlano ? `${nome}: informe o início da execução.` : "Informe o início da execução.");
      else if (l.inicio < hoje) faltas.push(`${usarPlano ? `${nome}: a` : "A"} execução não pode começar no passado.`);
      if (l.fim && l.inicio && l.fim < l.inicio) faltas.push(`${usarPlano ? `${nome}: o` : "O"} fim da execução não pode ser antes do início.`);
      if (comInspecao && inspData && l.inicio && l.inicio < inspData) faltas.push(`${usarPlano ? `${nome}: a` : "A"} execução não pode começar antes da inspeção.`);
    }
  });
  if (comInspecao && aCriar.some((l) => !feitos.os[l.chave]?.inspecao)) {
    if (!inspData) faltas.push("Informe a data da inspeção.");
    else if (inspData < hoje) faltas.push("A inspeção não pode ser no passado.");
  }
  if (pendentes.length && !equipe.length) faltas.push("Escolha ao menos uma pessoa para a equipe.");

  async function passo(p: Passo, onde: string | undefined, fn: () => Promise<{ ok: true; j: any } | { ok: false; erro: string }>) {
    setRodando({ passo: p, onde });
    const r = await fn();
    if ("erro" in r) { setErro({ passo: p, onde, texto: r.erro }); return null; }
    // avisos = { campo: [mensagens] } (ResultadoValidacao).
    const av = r.j?.avisos && typeof r.j.avisos === "object" ? Object.values(r.j.avisos as Record<string, string[]>).flat() : [];
    if (av.length) setAvisos((a) => Array.from(new Set([...a, ...av.map((x) => `${ROTULO_PASSO[p]}${onde ? ` — ${onde}` : ""}: ${x}`)])));
    return r.j;
  }

  async function confirmar() {
    setTentou(true);
    if (faltas.length) return;
    setErro(null); setAvisos([]);
    const f = { ...feitos, os: { ...feitos.os } };
    const salvar = () => setFeitos({ ...f, os: { ...f.os } });
    try {
      // Confere no servidor as regras do ganho (proposta, valor, justificativa)
      // ANTES de criar o projeto e as OSs: se o ganho for recusado, nada é criado.
      if (!jaGanha && !f.ganho && !f.projetoId) {
        const j = await passo("ganho", undefined, () => postar(`/api/processos/${op.id}/resultado`, { resultado: "ganha", data: dataGanho, justificativa, soConferir: true }));
        if (!j) return;
      }
      if (!f.projetoId) {
        const j = await passo("projeto", undefined, () => postar("/api/projetos", {
          clienteId: op.orgao!.id, codigoProjeto: codigo, pedidoCompra: pedido, endereco, responsavelProjeto: responsavel,
          dataAbertura: dataGanho, processoId: op.id, comInspecaoPadrao: comInspecao,
        }));
        if (!j) return;
        f.projetoId = j.projeto.id; salvar();
      }
      for (const [k, l] of linhas.entries()) {
        if (!l.criar) continue;
        const onde = usarPlano ? nomeOs(l, k) : undefined;
        const fo: FeitoOs = { ...(f.os[l.chave] || {}) };
        if (!fo.osId) {
          const j = await passo("os", onde, () => postar("/api/inspecoes", {
            projetoId: f.projetoId, identificacao: l.identificacao, procedimento: l.procedimento, tanque: l.tanque, comInspecao,
          }));
          if (!j) return;
          fo.osId = j.inspecao.id; f.os[l.chave] = { ...fo }; salvar();
        }
        if (comInspecao && !fo.inspecao) {
          const j = await passo("inspecao", onde, () => postar("/api/agendamentos", {
            inspecaoId: fo.osId, tipo: "inspecao", dataVisita: inspData, hora: inspHora, dataExecucao: l.inicio,
            equipe: equipeSel, equipamentos: [], checklist: [],
          }));
          if (!j) return;
          fo.inspecao = true; f.os[l.chave] = { ...fo }; salvar();
        }
        if (!fo.execucao) {
          const j = await passo("execucao", onde, () => postar("/api/agendamentos", {
            inspecaoId: fo.osId, tipo: "execucao", dataVisita: l.inicio, dataFim: l.fim && l.fim !== l.inicio ? l.fim : "", hora: execHora,
            equipe: equipeSel, equipamentos: [], checklist: [],
          }));
          if (!j) return;
          fo.execucao = true; f.os[l.chave] = { ...fo }; salvar();
        }
      }
      if (!jaGanha && !f.ganho) {
        const j = await passo("ganho", undefined, () => postar(`/api/processos/${op.id}/resultado`, { resultado: "ganha", data: dataGanho, justificativa }));
        if (!j) return;
        f.ganho = true; salvar();
      }
      onConcluido(f.projetoId || null);
    } finally {
      setRodando(null);
    }
  }

  const travado = !!rodando;
  const algumaOs = Object.values(feitos.os).some((x) => x.osId);
  const comecou = !!(feitos.projetoId && !op.projeto) || algumaOs;
  const titulo = jaGanha ? "Abrir projeto e agendar a Operação" : "Fechar ganho";
  const procOpcoes = (atual: string) => procedimentos.filter((p) => p.ativo !== false || p.codigo === atual);
  const nAcriar = aCriar.length;

  return (
    <Modal titulo={`${titulo} — ${op.titulo}`} onFechar={() => { if (!travado) (comecou ? onConcluido(feitos.projetoId || null) : onFechar()); }} bloqueado={travado} largo zIndex={120}>
      <div className={s.ficha}>
        <p className={s.fichaSub}>
          {op.orgao?.razao_social || "Sem cliente"} · cria o projeto, {usarPlano ? `${nAcriar} OS${nAcriar === 1 ? "" : "s"}` : "a OS"} e os agendamentos da inspeção e da execução. A equipe escalada é avisada como em qualquer agendamento; equipamentos e checklist a Operação completa na OS.
        </p>
        {preCadastro && !feitos.projetoId && op.orgao?.id && (
          <p role="alert" style={{ margin: "0 0 10px", padding: "8px 12px", borderRadius: 8, background: "var(--pendente-bg)", color: "var(--pendente)" }}>
            <strong>Cliente em pré-cadastro</strong> — falta {preCadastro.join(", ") || "completar o cadastro"}.{" "}
            <Link href={`/orgaos/${op.orgao.id}`}>Complete o cadastro do cliente</Link> antes de abrir o projeto.
          </p>
        )}

        <section className={s.bloco}>
          <h3>Ganho e projeto</h3>
          {feitos.projetoId ? (
            <p className="detalhe">✓ Projeto {op.projeto?.codigo || codigo} {op.projeto ? "já ligado a esta oportunidade" : "criado"}.</p>
          ) : (
            <div className={s.linhaForm}>
              <label className={s.campo}><span>Data do ganho *</span>
                <input type="date" value={dataGanho} max={hoje} disabled={travado || jaGanha} onChange={(e) => setDataGanho(e.target.value)} /></label>
              <label className={s.campo}><span>Código do projeto *</span>
                <input value={codigo} disabled={travado} onChange={(e) => setCodigo(e.target.value)} /></label>
              <label className={s.campo}><span>Pedido de compra *</span>
                <input value={pedido} disabled={travado} onChange={(e) => setPedido(e.target.value)} placeholder="Nº do pedido / contrato" /></label>
              <label className={s.campo}><span>Endereço do serviço</span>
                <input value={endereco} disabled={travado} onChange={(e) => setEndereco(e.target.value)} /></label>
              <label className={s.campo}><span>Responsável do projeto (cliente)</span>
                <input value={responsavel} disabled={travado} onChange={(e) => setResponsavel(e.target.value)} /></label>
            </div>
          )}
        </section>

        <section className={s.bloco}>
          <h3>{usarPlano ? "OSs da proposta aceita" : "OS"}</h3>
          {plano === undefined && <p className="detalhe">Procurando proposta aceita desta oportunidade…</p>}
          {plano && usarPlano && (
            <p className="detalhe" style={{ margin: 0 }}>
              <Link href={`/propostas/${plano.proposta.id}`} target="_blank">{plano.proposta.titulo}</Link>
              {" · "}{plano.proposta.situacao === "aceita_parcial" ? "aceita em parte" : "aceita"}
              {plano.proposta.valor_aceito != null ? ` · R$ ${formatarMoeda(plano.proposta.valor_aceito)}` : ""}
              {" · "}uma OS por equipamento e serviço aceito. O tanque veio do questionário: confira antes de criar (o que mudar num tanque vale para as outras OSs do mesmo equipamento).
              {!algumaOs && <> {" "}<button type="button" style={LINK} disabled={travado} onClick={() => trocarModo(false)}>Criar uma OS à mão</button></>}
            </p>
          )}
          {plano && !usarPlano && !algumaOs && (
            <p className="detalhe" style={{ margin: 0 }}>
              Esta oportunidade tem proposta aceita.{" "}
              <button type="button" style={LINK} disabled={travado} onClick={() => trocarModo(true)}>Usar as OSs da proposta ({plano.oss.length})</button>
            </p>
          )}
          <div className={s.linhaForm}>
            <label className={s.campo} style={{ maxWidth: 320 }}><span>Haverá inspeção?</span>
              <select value={comInspecao ? "sim" : "nao"} disabled={travado || Object.values(feitos.os).some((x) => x.inspecao)} onChange={(e) => setComInspecao(e.target.value === "sim")}>
                <option value="sim">Sim — inspeção antes da execução</option>
                <option value="nao">Não — só a execução</option>
              </select></label>
          </div>

          {linhas.map((l, k) => {
            const fo = feitos.os[l.chave] || {};
            const et = erroDoTanque(l.tanque);
            if (!usarPlano) {
              return fo.osId ? <p key={l.chave} className="detalhe">✓ OS {l.identificacao} criada.</p> : (
                <div key={l.chave} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div className={s.linhaForm}>
                    <label className={s.campo}><span>Identificação *</span>
                      <input value={l.identificacao} disabled={travado} onChange={(e) => mudar(k, { identificacao: e.target.value })} placeholder="Ex.: Tanque TQ-01" /></label>
                    <label className={s.campo}><span>Procedimento *</span>
                      <select value={l.procedimento} disabled={travado} onChange={(e) => mudarProcedimento(k, e.target.value)}>
                        <option value="">— escolha —</option>
                        {procOpcoes(l.procedimento).map((p) => <option key={p.id} value={p.codigo}>{p.codigo} — {p.nome}</option>)}
                      </select></label>
                  </div>
                  <FormularioTanque valor={l.tanque} onChange={(t) => mudar(k, { tanque: t })} desabilitado={travado} />
                </div>
              );
            }
            return (
              <div key={l.chave} style={{ border: "1px solid var(--borda)", borderRadius: 8, padding: 10, display: "flex", flexDirection: "column", gap: 8, opacity: l.criar ? 1 : 0.6 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontWeight: 600, fontSize: 13 }}>
                    <input type="checkbox" checked={l.criar} disabled={travado || !!fo.osId} onChange={(e) => mudar(k, { criar: e.target.checked })} />
                    OS {k + 1}
                  </label>
                  <span className="detalhe">{l.titulo} · {l.dias} dia{l.dias === 1 ? "" : "s"}{l.paralelo ? " · em paralelo" : ""}</span>
                  {fo.osId && <span className={s.selo}>✓ OS criada{fo.execucao ? " e agendada" : ""}</span>}
                  {!fo.osId && l.criar && et && <span className={`${s.selo} ${s.seloAtraso}`}>tanque incompleto</span>}
                </div>
                {l.criar && !fo.osId && (
                  <div className={s.linhaForm}>
                    <label className={s.campo} style={{ flex: 2 }}><span>Identificação *</span>
                      <input value={l.identificacao} disabled={travado} onChange={(e) => mudar(k, { identificacao: e.target.value })} /></label>
                    <label className={s.campo} style={{ flex: 2 }}><span>Procedimento *</span>
                      <select value={l.procedimento} disabled={travado} onChange={(e) => mudarProcedimento(k, e.target.value)}>
                        <option value="">— escolha —</option>
                        {procOpcoes(l.procedimento).map((p) => <option key={p.id} value={p.codigo}>{p.codigo} — {p.nome}</option>)}
                      </select></label>
                  </div>
                )}
                {l.criar && !fo.execucao && (
                  <div className={s.linhaForm}>
                    <label className={s.campo}><span>Execução — início *</span>
                      <input type="date" value={l.inicio} min={inspData || hoje} disabled={travado} onChange={(e) => mudar(k, { inicio: e.target.value, datasManuais: true })} /></label>
                    <label className={s.campo}><span>Execução — fim</span>
                      <input type="date" value={l.fim} min={l.inicio || hoje} disabled={travado} onChange={(e) => mudar(k, { fim: e.target.value, datasManuais: true })} /></label>
                    {l.datasManuais && (
                      <button type="button" style={LINK} disabled={travado} onClick={() => {
                        const d = execInicio ? encadearDatas(linhas, execInicio, plano?.diasIntegracao || 0, linhas.map((x) => x.criar))[k] : null;
                        mudar(k, d ? { inicio: d.inicio, fim: d.fim, datasManuais: false } : { datasManuais: false });
                      }}>Voltar às datas encadeadas</button>
                    )}
                  </div>
                )}
                {l.criar && !fo.osId && (
                  <details open={l.abrirTanque} onToggle={(e) => mudar(k, { abrirTanque: (e.target as HTMLDetailsElement).open })}>
                    <summary style={{ cursor: "pointer", fontSize: 13 }}>
                      Tanque: {l.tanque.formato === "retangular"
                        ? `${l.tanque.comprimento || "?"} × ${l.tanque.largura || "?"} m`
                        : `Ø ${l.tanque.diametro || "?"} m`}, altura {l.tanque.altura || "?"} m, {l.tanque.capacidade || "?"} m³, {l.tanque.material || "material a escolher"}
                    </summary>
                    {l.avisosTanque.length > 0 && (
                      <ul className="detalhe" style={{ margin: "6px 0", paddingLeft: 18 }}>
                        {l.avisosTanque.map((a) => <li key={a}>{a}</li>)}
                      </ul>
                    )}
                    <FormularioTanque valor={l.tanque} onChange={(t) => mudarTanque(k, t)} desabilitado={travado} />
                  </details>
                )}
              </div>
            );
          })}
        </section>

        <section className={s.bloco}>
          <h3>Datas da Operação</h3>
          <div className={s.linhaForm}>
            {comInspecao && (aCriar.length > 0 && aCriar.every((l) => feitos.os[l.chave]?.inspecao)
              ? <p className="detalhe">✓ Inspeção agendada para {dataBr(inspData)}.</p> : (
              <>
                <label className={s.campo}><span>Inspeção *{usarPlano && nAcriar > 1 ? " (todas as OSs)" : ""}</span>
                  <input type="date" value={inspData} min={hoje} disabled={travado} onChange={(e) => setInspData(e.target.value)} /></label>
                <label className={s.campo}><span>Hora</span>
                  <input type="time" value={inspHora} disabled={travado} onChange={(e) => setInspHora(e.target.value)} /></label>
              </>
            ))}
          </div>
          <div className={s.linhaForm}>
            {pendentes.length === 0 && aCriar.length > 0 ? <p className="detalhe">✓ Execução agendada.</p> : (
              <>
                <label className={s.campo}><span>Execução — início *</span>
                  <input type="date" value={execInicio} min={inspData || hoje} disabled={travado} onChange={(e) => setExecInicio(e.target.value)} /></label>
                {!usarPlano && (
                  <label className={s.campo}><span>Execução — fim</span>
                    <input type="date" value={linhas[0]?.fim || ""} min={execInicio || hoje} disabled={travado} onChange={(e) => mudar(0, { fim: e.target.value })} /></label>
                )}
                <label className={s.campo}><span>Hora</span>
                  <input type="time" value={execHora} disabled={travado} onChange={(e) => setExecHora(e.target.value)} /></label>
              </>
            )}
          </div>
          {usarPlano && pendentes.length > 0 && (
            <p className="detalhe" style={{ margin: 0 }}>
              O início encadeia as OSs pelos dias da proposta (dias corridos){plano?.diasIntegracao ? `, depois de ${plano.diasIntegracao} dia(s) de integração` : ""}: uma depois da outra; as em paralelo começam junto com a primeira. Ajuste as datas de cada OS acima, se precisar.
            </p>
          )}
          {pendentes.length > 0 && (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Equipe * <span className="detalhe">(a mesma para a inspeção e a execução{usarPlano ? " de todas as OSs" : ""}; a Operação pode trocar depois)</span></legend>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", maxHeight: 160, overflow: "auto" }}>
                {usuarios.map((u) => (
                  <label key={u.id} style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 13 }}>
                    <input type="checkbox" checked={equipe.includes(u.id)} disabled={travado}
                      onChange={(e) => setEquipe((l) => (e.target.checked ? [...l, u.id] : l.filter((x) => x !== u.id)))} />
                    {u.nome}{u.funcao ? <span className="detalhe"> · {u.funcao}</span> : null}
                  </label>
                ))}
                {!usuarios.length && <span className="detalhe">Carregando usuários…</span>}
              </div>
            </fieldset>
          )}
        </section>

        <RegrasStatus regras={regrasGanho} perfil={perfil} justificativa={justificativa} onJustificativa={setJustificativa} />
        {tentou && faltas.length > 0 && (
          <ul className="val-msg val-erro" role="alert" style={{ margin: 0, paddingLeft: 18 }}>
            {faltas.map((f) => <li key={f}>{f}</li>)}
          </ul>
        )}
        {erro && (
          <p className="val-msg val-erro" role="alert" style={{ margin: 0 }}>
            <strong>{ROTULO_PASSO[erro.passo]}{erro.onde ? ` — ${erro.onde}` : ""}:</strong> {erro.texto}
            {erro.passo !== "projeto" && feitos.projetoId ? " Os passos anteriores já foram feitos — corrija e tente de novo para continuar." : ""}
          </p>
        )}
        {avisos.length > 0 && (
          <ul className="val-msg val-aviso" style={{ margin: 0, paddingLeft: 18 }}>
            {avisos.map((a, i) => <li key={i}>⚠️ {a}</li>)}
          </ul>
        )}

        <div className={s.linhaForm}>
          <button type="button" className="btn-azul" disabled={travado || plano === undefined} onClick={confirmar}>
            {rodando ? `${ROTULO_PASSO[rodando.passo]}${rodando.onde ? ` — ${rodando.onde}` : ""}…`
              : erro ? "Tentar de novo" : jaGanha ? "Criar projeto e agendar" : "Confirmar ganho, criar projeto e agendar"}
          </button>
          <button type="button" className="btn-doc" disabled={travado} onClick={() => (comecou ? onConcluido(feitos.projetoId || null) : onFechar())}>
            {comecou ? "Fechar (terminar depois)" : "Cancelar"}
          </button>
          {feitos.projetoId && !op.projeto && <Link className="detalhe" href={`/projetos/${feitos.projetoId}`}>Ver o projeto</Link>}
        </div>
      </div>
    </Modal>
  );
}

const LINK: React.CSSProperties = { background: "none", border: 0, padding: 0, color: "var(--primaria)", textDecoration: "underline", cursor: "pointer", font: "inherit", fontWeight: 600 };
