"use client";

/** ASP — Proposta: cálculo a partir dos questionários revisados, com memória
 * de cálculo e ajustes do Comercial (docs/ESPEC-CALCULO-PROPOSTA.md, 2 a 9).
 * O cálculo roda aqui a cada mudança (mesmo motor do servidor); "Salvar"
 * grava os ajustes e o servidor recalcula. */
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatarMoeda } from "@/lib/extenso";
import { lerNumeroDecimal } from "@/lib/validacao/precificacao";
import { QUESTIONARIOS } from "@/lib/questionarios/definicoes";
import {
  calcularProposta, FRETES, FUNCOES, PREFIXO_MANUAL, ROTULO_FUNCAO, ROTULO_GRUPO, pessoas, valorFrete,
  type AjusteItem, type Ajustes, type ChaveFrete, type Fretes, type Funcao, type GrupoCusto, type ItemCalculado, type LinhaCusto, type Parametros, type Totais,
} from "@/lib/propostas/calculo";
import { ajusteMudaCalculo, LIMITES_SEDIMENTO, validarAjustes } from "@/lib/propostas/ajustes";
import type { QuestionarioDaProposta } from "@/lib/propostas/api";
import DocumentoCliente from "./DocumentoCliente";
import { ROTULO_SITUACAO_PROPOSTA, type SituacaoProposta } from "@/lib/propostas/situacao";
import { acoesPossiveis, aprovaProposta, PEDE_MOTIVO, podeRevisar, resultadoDaResposta, ROTULO_ACAO, VALIDADE_PADRAO, type AcaoProposta } from "@/lib/propostas/fluxo";

interface Proposta {
  id: string; titulo: string; situacao: SituacaoProposta; local: string | null; cliente: string | null;
  distancia_km: number | null; margem_pct: number; parametros: Parametros; questionarios: QuestionarioDaProposta[];
  ajustes: Ajustes; atualizado_em: string; atualizado_por: string | null; processo_id: string | null;
  validade_dias: number | null; condicoes: string | null;
  aprovacao_pedida_em: string | null; aprovacao_pedida_por: string | null; aprovado_em: string | null; aprovado_por: string | null;
  enviada_em: string | null; enviada_por: string | null; tem_documento: boolean;
  itens_aceitos: string[] | null; valor_aceito: number | null; resposta_em: string | null; resposta_por: string | null; resposta_obs: string | null;
  numero_revisao: number; revisao_de: string | null; substituida_por: string | null; tem_revisao: boolean;
}
interface Historico { de: string; para: string; motivo: string | null; por: string | null; em: string; acao?: string | null }

/** Texto da linha do histórico: a ação, quando gravada, diz mais que a situação. */
const ROTULO_HISTORICO: Record<string, string> = {
  devolver: "Devolvida ao Comercial", reabrir: "Voltou para rascunho", desfazer_resposta: "Resposta desfeita",
};
interface Oportunidade { id: string; titulo: string }
interface Alterado { id: string; tipo: keyof typeof QUESTIONARIOS; motivo: string }
interface ParAlterado { chave: string; rotulo: string; unidade: string; antes: number | null; agora: number }

/** Ações que exigem os fretes preenchidos. */
const BLOQUEIA_FRETE: AcaoProposta[] = ["pedir_aprovacao", "aprovar", "enviar"];
const R$ = (n: number) => `R$ ${formatarMoeda(n)}`;
const nDias = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
const campo = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

export default function PropostaPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [p, setP] = useState<Proposta | null>(null);
  const [alterados, setAlterados] = useState<Alterado[]>([]);
  const [parAlterados, setParAlterados] = useState<ParAlterado[]>([]);
  const [titulo, setTitulo] = useState("");
  const [local, setLocal] = useState("");
  const [distancia, setDistancia] = useState("");
  const [margem, setMargem] = useState("");
  const [ajustes, setAjustes] = useState<Ajustes>({});
  const [sujo, setSujo] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [validade, setValidade] = useState("");
  const [condicoes, setCondicoes] = useState("");
  const [historico, setHistorico] = useState<Historico[]>([]);
  const [oportunidades, setOportunidades] = useState<Oportunidade[]>([]);
  const [perfil, setPerfil] = useState<string | null>(null);
  /** Muda a cada carga: refaz os campos de frete com os valores salvos. */
  const [carga, setCarga] = useState(0);

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/propostas/${params.id}`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(d.erro || "Falha ao carregar."); return; }
    const x: Proposta = d.proposta;
    setP(x); setAlterados(d.questionariosAlterados || []); setParAlterados(d.parametrosAlterados || []);
    setTitulo(x.titulo); setLocal(x.local || ""); setDistancia(campo(x.distancia_km)); setMargem(campo(x.margem_pct));
    setAjustes(x.ajustes || {}); setSujo(false); setCarga((c) => c + 1);
    setValidade(String(x.validade_dias ?? VALIDADE_PADRAO)); setCondicoes(x.condicoes || "");
    setHistorico(d.historico || []); setOportunidades(d.oportunidades || []); setPerfil(d.perfil || null);
  }, [params.id]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    if (!ok) return;
    const x = window.setTimeout(() => setOk(null), 5000);
    return () => window.clearTimeout(x);
  }, [ok]);

  useEffect(() => {
    const aviso = (e: BeforeUnloadEvent) => { if (sujo) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  const km = lerNumeroDecimal(distancia);
  const margemNum = lerNumeroDecimal(margem);
  const res = useMemo(() => {
    if (!p) return null;
    return calcularProposta({
      parametros: p.parametros, questionarios: p.questionarios,
      distanciaKm: km == null || Number.isNaN(km) ? null : km,
      margemPct: margemNum == null || Number.isNaN(margemNum) ? p.margem_pct : margemNum, ajustes,
    });
  }, [p, km, margemNum, ajustes]);

  const editavel = p?.situacao === "rascunho";
  const mudar = (id: string, patch: Partial<AjusteItem>) => {
    setAjustes((a) => {
      const novo: AjusteItem = { ...(a[id] || {}), ...patch };
      for (const k of Object.keys(novo) as (keyof AjusteItem)[]) if (novo[k] === undefined || novo[k] === null) delete novo[k];
      // Ao mexer na mobilização, a escolha em vigor fica gravada (o padrão é por fase).
      if (id === "mobilizacao" && res?.podePorFase && novo.fretes?.porFase == null && novo.fretes?.mobilizacoes == null)
        novo.fretes = { ...(novo.fretes || {}), porFase: res.porFase };
      const out = { ...a };
      if (Object.keys(novo).length) out[id] = novo; else delete out[id];
      return out;
    });
    setSujo(true); setOk(null);
  };
  /** Item incluído à mão: cria (já aberto) ou exclui. */
  const incluirManual = () => {
    const id = `${PREFIXO_MANUAL}${Date.now().toString(36)}`;
    setAjustes((a) => ({ ...a, [id]: { manual: { titulo: "Novo item", dias: 1 } } }));
    setAberto(id); setSujo(true); setOk(null);
  };
  const excluirManual = (id: string) => {
    setAjustes((a) => { const out = { ...a }; delete out[id]; return out; });
    setSujo(true); setOk(null);
  };

  /** Frete de uma mobilização (fica no ajuste dela; null = não informado).
   *  "porFase" (só na "mobilizacao"): uma mobilização por fase. */
  const mudarFrete = (itemId: string, k: ChaveFrete | "porFase", n: number | null) => {
    setAjustes((a) => {
      const mob: AjusteItem = { ...(a[itemId] || {}) };
      const f: Fretes = { ...(mob.fretes || {}) };
      if (k === "porFase") { delete f.mobilizacoes; f.porFase = !!n; }
      // Ao mexer na mobilização, a escolha em vigor fica gravada (o padrão é por fase).
      else if (itemId === "mobilizacao" && f.porFase == null && f.mobilizacoes == null && res?.podePorFase) f.porFase = res.porFase;
      else if (n != null) f[k] = n; else delete f[k];
      if (Object.keys(f).length) mob.fretes = f; else delete mob.fretes;
      const out = { ...a };
      if (Object.keys(mob).length) out[itemId] = mob; else delete out[itemId];
      return out;
    });
    setSujo(true); setOk(null);
  };

  async function salvar() {
    if (!p || !res) return;
    setErro(null); setOk(null);
    if (km != null && Number.isNaN(km)) return setErro("Distância inválida.");
    if (margemNum == null || Number.isNaN(margemNum)) return setErro("Informe a margem.");
    const semJust = res.itens.find((i) => ajusteMudaCalculo(ajustes[i.id] || {}) && !ajustes[i.id]?.justificativa?.trim());
    if (semJust) {
      setAberto(semJust.id);
      window.setTimeout(() => document.getElementById(`just-${semJust.id}`)?.focus(), 50);
      return setErro(`Escreva a justificativa do ajuste em "${semJust.titulo}".`);
    }
    const v = validarAjustes(ajustes, new Set(res.itens.map((i) => i.id)));
    if ("erro" in v) return setErro(v.erro);
    setOcupado(true);
    try {
      const r = await fetch(`/api/propostas/${p.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titulo, local, distanciaKm: km, margemPct: margemNum, ajustes: v.ajustes, validadeDias: validade, condicoes, versao: p.atualizado_em }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha ao salvar."); return; }
      setOk("Proposta salva."); await carregar();
    } finally { setOcupado(false); }
  }

  async function acao(corpo: Record<string, unknown>, msg: string) {
    if (sujo && !confirm("Há alterações não salvas que serão perdidas. Continuar?")) return;
    setOcupado(true); setErro(null); setOk(null);
    try {
      const r = await fetch(`/api/propostas/${params.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha."); return; }
      setOk(msg); await carregar();
    } finally { setOcupado(false); }
  }

  async function excluir() {
    if (!confirm(p?.revisao_de ? "Excluir esta revisão? A proposta anterior volta à situação de antes." : "Excluir este rascunho de proposta?")) return;
    setOcupado(true); setErro(null);
    const r = await fetch(`/api/propostas/${params.id}`, { method: "DELETE" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setOcupado(false); setErro(d.erro || "Falha ao excluir."); return; }
    router.push(d.anterior ? `/propostas/${d.anterior}` : "/propostas");
  }

  if (erro && !p) return <div className="page-larga"><p className="erro-texto">{erro}</p></div>;
  if (!p || !res) return <div className="page-larga"><p className="vazio">Carregando…</p></div>;
  const t = res.totais;

  return (
    <div className="page-larga" style={{ paddingBottom: editavel && sujo ? 110 : undefined }}>
      <p style={{ margin: "0 0 6px" }}><Link href="/propostas">← Propostas</Link></p>
      {editavel ? (
        <label style={{ display: "flex", flexDirection: "column", gap: 2, marginBottom: 4 }}>
          <span className="detalhe">Título da proposta</span>
          <input value={titulo} maxLength={200} onChange={(e) => { setTitulo(e.target.value); setSujo(true); }}
            style={{ fontSize: 20, fontWeight: 700, width: "100%" }} />
        </label>
      ) : <h1 style={{ fontSize: 22, margin: "0 0 4px" }}>{p.titulo}</h1>}
      <p className="detalhe" style={{ margin: "0 0 14px" }}>
        <Etiqueta cor={p.situacao === "rascunho" || p.situacao === "substituida" ? "var(--texto-suave)" : "var(--primaria)"}>{ROTULO_SITUACAO_PROPOSTA[p.situacao]}</Etiqueta>{" "}
        {p.numero_revisao > 1 && <><Etiqueta cor="var(--texto-suave)">Rev. {p.numero_revisao}</Etiqueta>{" "}</>}
        {p.cliente || "Cliente"}
        {p.revisao_de && <>{" · "}revisão da <Link href={`/propostas/${p.revisao_de}`}>Rev. {p.numero_revisao - 1}</Link></>}
        {" · "}{p.questionarios.map((q) => QUESTIONARIOS[q.tipo]?.titulo || q.tipo).join(", ")}
        {" · "}atualizada em {new Date(p.atualizado_em).toLocaleString("pt-BR")}{p.atualizado_por ? ` por ${p.atualizado_por}` : ""}
      </p>
      <PainelSituacao p={p} itens={res.itens} perfil={perfil} abaixoMinimo={t.abaixoMinimo} sujo={sujo} oportunidades={oportunidades} fretesPendentes={res.fretesPendentes}
        onFeito={async (m) => { setOk(m); setErro(null); await carregar(); }} onErro={setErro} />
      {/* Resultado da última ação: fixo na tela, perto da barra de salvar
          (no celular, o topo da página fica fora da vista). */}
      {(erro || ok) && (
        <div className={`toast-fixo ${erro ? "erro" : "ok"}`} role={erro ? "alert" : "status"}
          style={editavel && sujo ? { bottom: 110 } : undefined}>
          <span>{erro || `✓ ${ok}`}</span>
          <button type="button" aria-label="Fechar aviso" onClick={() => { setErro(null); setOk(null); }}>✕</button>
        </div>
      )}

      {/* Mudanças desde o cálculo */}
      {editavel && alterados.length > 0 && (
        <div className="card" style={{ padding: "12px 18px", borderLeft: "4px solid var(--pendente)" }}>
          <strong>Respostas alteradas depois do cálculo:</strong>{" "}
          {alterados.map((a) => `${QUESTIONARIOS[a.tipo]?.titulo || a.tipo} (${a.motivo})`).join("; ")}.
          <div style={{ marginTop: 8 }}>
            <button type="button" className="btn-doc" disabled={ocupado || alterados.some((a) => a.motivo !== "revisado de novo")}
              title={alterados.some((a) => a.motivo !== "revisado de novo") ? "Libere a revisão do questionário antes" : undefined}
              onClick={() => acao({ acao: "atualizar_respostas" }, "Respostas atualizadas e proposta recalculada.")}>
              Recalcular com as respostas novas
            </button>
          </div>
        </div>
      )}
      {editavel && parAlterados.length > 0 && (
        <details className="card" style={{ padding: "12px 18px", borderLeft: "4px solid var(--primaria)" }}>
          <summary style={{ cursor: "pointer" }}><strong>A tabela de preços mudou</strong> ({parAlterados.length} valor(es)). A proposta usa os valores do momento do cálculo.</summary>
          <ul style={{ margin: "8px 0", paddingLeft: 18 }}>
            {parAlterados.map((x) => <li key={x.chave}>{x.rotulo}: {x.antes == null ? "—" : x.antes.toLocaleString("pt-BR")} → <strong>{x.agora.toLocaleString("pt-BR")}</strong> {x.unidade}</li>)}
          </ul>
          <button type="button" className="btn-doc" disabled={ocupado} onClick={() => acao({ acao: "atualizar_parametros" }, "Proposta recalculada com a tabela de preços atual.")}>
            Usar a tabela atual
          </button>
        </details>
      )}

      {/* Totais */}
      <div className="card">
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "baseline" }}>
          <div><span className="detalhe">Preço</span><div style={{ fontSize: 26, fontWeight: 800 }}>{R$(t.preco)}</div></div>
          {t.precoComOpcionais !== t.preco && <div><span className="detalhe">Com opcionais</span><div style={{ fontSize: 18, fontWeight: 700 }}>{R$(t.precoComOpcionais)}</div></div>}
          <div><span className="detalhe">Prazo</span><div style={{ fontSize: 18, fontWeight: 700 }}>{nDias(t.prazoDias)} dias{t.prazoComOpcionais !== t.prazoDias ? ` (${nDias(t.prazoComOpcionais)} com opcionais)` : ""}</div></div>
          <div><span className="detalhe">Margem</span><div style={{ fontSize: 18, fontWeight: 700, color: t.margemPct < t.margemMinima - 0.005 ? "var(--perigo)" : "var(--sucesso)" }}>{t.margemPct < t.margemMinima - 0.005 ? "⚠ " : "✓ "}{pct(t.margemPct)}</div></div>
        </div>
        <div style={{ display: "flex", gap: "8px 56px", flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
        <p className="detalhe" style={{ margin: "12px 0 4px", fontWeight: 600 }} id="composicao">Composição do preço</p>
        <table aria-labelledby="composicao" style={{ borderCollapse: "collapse", fontSize: 14 }}>
          <tbody>
            {([["Custo operacional", t.custo], ["Impostos", t.impostos], ["Comissão", t.comissao], ["Negociação", t.negociacao], ["Margem", t.margem]] as [string, number][]).map(([r, v]) => (
              <tr key={r}><td style={{ padding: "2px 16px 2px 0" }}>{r}</td><td style={{ textAlign: "right", padding: "2px 12px" }}>{R$(v)}</td>
                <td className="detalhe" style={{ textAlign: "right" }}>{t.preco ? pct(Math.round((v / t.preco) * 10000) / 100) : "—"}</td></tr>
            ))}
            <tr style={{ borderTop: "1px solid var(--borda)", fontWeight: 700 }}><td style={{ padding: "4px 16px 2px 0" }}>Preço</td><td style={{ textAlign: "right", padding: "4px 12px 2px" }}>{R$(t.preco)}</td><td style={{ textAlign: "right" }}>100%</td></tr>
          </tbody>
        </table>
        </div>
        {t.dias && <QuadroDias t={t} />}
        </div>
        {t.abaixoMinimo && <p role="alert" style={{ color: "var(--perigo)", fontWeight: 600, margin: "10px 0 0" }}>
          ⚠ {t.margemPct < t.margemMinima - 0.005 ? `Margem abaixo de ${pct(t.margemMinima)}` : `Item opcional com margem abaixo de ${pct(t.margemMinima)}`}: a proposta vai precisar de aprovação da Gerência.
        </p>}
        {res.estimado && <p style={{ color: "var(--pendente)", fontWeight: 600, margin: "6px 0 0" }}>⚠ Estimada: há dados em branco no questionário (veja os avisos dos itens).</p>}
        {res.avisos.map((a, i) => <p key={i} className="detalhe" style={{ color: "var(--pendente)", margin: "4px 0 0" }}>⚠ {a}</p>)}
      </div>

      {/* Dados gerais */}
      <div className="card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, alignItems: "end" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="detalhe">Local (cidade/UF)</span>
          <input value={local} disabled={!editavel} maxLength={200} onChange={(e) => { setLocal(e.target.value); setSujo(true); }} />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="detalhe">Distância da base (Itu/SP), km</span>
          <input value={distancia} disabled={!editavel} inputMode="numeric" placeholder="não informada" onChange={(e) => { setDistancia(e.target.value); setSujo(true); }} />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="detalhe">Margem (% do preço; mínimo {pct(t.margemMinima)})</span>
          <input value={margem} disabled={!editavel} inputMode="decimal" onChange={(e) => { setMargem(e.target.value); setSujo(true); }} />
        </label>
      </div>

      {/* Fretes: variam a cada proposta; obrigatórios para aprovar e enviar */}
      {res.itens.some((i) => i.id === "mobilizacao") && (
        <div className="card" style={{ borderLeft: res.fretesPendentes.length ? "4px solid var(--pendente)" : undefined }}>
          <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>Mobilização e fretes desta proposta</h2>
          <p className="detalhe" style={{ margin: "0 0 10px" }}>
            Fretes: valor total em R$ (ida e volta), obrigatório: use 0 quando não houver. Entram no custo da mobilização, com impostos e margem.
            {res.fretesPendentes.length > 0 && <> Sem todos preenchidos, a proposta não vai para aprovação nem para o cliente.</>}
          </p>
          {res.podePorFase && (
            <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "0 0 12px", flexWrap: "wrap" }}>
              <input type="checkbox" disabled={!editavel} checked={res.porFase} onChange={(e) => mudarFrete("mobilizacao", "porFase", e.target.checked ? 1 : null)} />
              <span>Uma mobilização por fase</span>
              <span className="detalhe">(Fase 1: inspeção, com a integração; Fase 2: limpeza. Cada uma com a equipe, os fretes e os dias de viagem da fase.)</span>
            </label>
          )}
          {res.itens.filter((i) => i.tipo === "mobilizacao").map((m) => (
            <div key={m.id} style={{ marginTop: 8 }}>
              {res.porFase && <h3 style={{ fontSize: 14, margin: "4px 0 8px" }}>{m.fase === 2 ? "Fase 2 (limpeza)" : "Fase 1 (inspeção)"}{m.opcional ? " · opcional" : ""}</h3>}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
                {FRETES.map((f) => (
                  <CampoFrete key={`${m.id}-${f.chave}-${carga}`} id={`frete-${m.id}-${f.chave}`} rotulo={f.rotulo} ajuda={f.ajuda} editavel={!!editavel}
                    valor={valorFrete(ajustes[m.id]?.fretes, f.chave)} onMudar={(n) => mudarFrete(m.id, f.chave, n)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Documento para o cliente */}
      <div className="card grade-doc" style={{ display: "grid", gridTemplateColumns: "minmax(120px, 180px) minmax(0, 1fr)", gap: 14, alignItems: "start" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="detalhe">Validade da proposta (dias)</span>
          <input value={validade} disabled={!editavel} inputMode="numeric" onChange={(e) => { setValidade(e.target.value); setSujo(true); }} />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="detalhe">Condições no documento (pagamento, o que o cliente fornece, exclusões…) · opcional</span>
          <textarea value={condicoes} disabled={!editavel} rows={3} maxLength={4000} onChange={(e) => { setCondicoes(e.target.value); setSujo(true); }} />
        </label>
      </div>
      <DocumentoCliente id={p.id} sujo={sujo} temDocumento={p.tem_documento} />

      {/* Exportação do cálculo interno (Gerência e Administração) */}
      {aprovaProposta(perfil) && (
        <div className="card" style={{ padding: "12px 18px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <strong>Cálculo interno</strong>
          <span className="detalhe" style={{ flex: "1 1 260px" }}>Custos, impostos, comissão, negociação e margem de cada item, com a memória de cálculo. Uso interno: não enviar ao cliente.{sujo ? " Salve antes para exportar as mudanças." : ""}</span>
          <a className="btn-doc" href={`/api/propostas/${p.id}/exportar?formato=planilha`}>Planilha (Excel, com fórmulas)</a>
          <a className="btn-doc" href={`/api/propostas/${p.id}/exportar?formato=relatorio`}>Relatório (PDF)</a>
        </div>
      )}

      {/* Itens */}
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--borda)" }}>
              <th style={{ padding: "10px 12px" }}>Item <span className="detalhe" style={{ fontWeight: 400 }}>(abra para ver detalhes e ajustar)</span></th><th>Dias</th><th>Equipe</th><th style={{ textAlign: "right" }}>Custo</th>
              <th style={{ textAlign: "right" }}>Preço</th><th style={{ textAlign: "right", paddingRight: 12 }}>Margem</th>
            </tr>
          </thead>
          <tbody>
            {res.itens.length === 0 && <tr><td colSpan={6} className="vazio" style={{ padding: 16 }}>Nenhum serviço calculado: confira se os questionários têm equipamentos informados.</td></tr>}
            {res.itens.map((i) => (
              <LinhaItem key={i.id} i={i} aceito={p.itens_aceitos ? p.itens_aceitos.includes(i.id) : null} aj={ajustes[i.id] || {}} aberto={aberto === i.id} editavel={!!editavel} margemMinima={t.margemMinima}
                porFase={res.porFase} onExcluir={i.manual ? () => excluirManual(i.id) : undefined}
                onAbrir={() => setAberto(aberto === i.id ? null : i.id)} onMudar={(patch) => mudar(i.id, patch)} />
            ))}
          </tbody>
        </table>
        {editavel && (
          <p style={{ margin: 0, padding: "10px 12px", borderTop: "1px solid var(--borda)" }}>
            <button type="button" className="btn-doc" onClick={incluirManual}>+ Incluir item manual</button>
            <span className="detalhe"> serviço fora do questionário, com título, dias, equipe e custos informados por você</span>
          </p>
        )}
      </div>

      {editavel && (
        <p style={{ marginTop: 24, textAlign: "right" }}><button type="button" className="btn-sec btn-perigo" disabled={ocupado} onClick={excluir}>Excluir rascunho</button></p>
      )}

      {historico.length > 0 && (
        <div className="card">
          <h2 style={{ fontSize: 15, margin: "0 0 8px" }}>Histórico</h2>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {historico.map((h, k) => (
              <li key={k} className="detalhe" style={{ marginBottom: 4 }}>
                {new Date(h.em).toLocaleString("pt-BR")} · {(h.acao && ROTULO_HISTORICO[h.acao]) || ROTULO_SITUACAO_PROPOSTA[h.para as SituacaoProposta] || h.para}
                {h.por ? ` · ${h.por}` : ""}{h.motivo ? <> · <em>{h.motivo}</em></> : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {editavel && sujo && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 20, background: "var(--bg-card)", borderTop: "1px solid var(--borda)", boxShadow: "0 -4px 16px rgba(0,0,0,.12)" }}>
          <div className="page-larga" style={{ padding: "12px 16px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <span className="detalhe" role="status" style={{ marginRight: "auto" }}>
              {erro ? <span className="erro-texto">{erro}</span> : <>Alterações não salvas · preço {R$(t.preco)}</>}
            </span>
            <button type="button" className="btn-doc" disabled={ocupado} onClick={() => { if (confirm("Descartar as alterações não salvas?")) carregar(); }}>Descartar</button>
            <button type="button" className="btn-azul" disabled={ocupado} onClick={salvar}>{ocupado ? "Salvando…" : "Salvar"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function LinhaItem({ i, aceito, aj, aberto, editavel, margemMinima, porFase, onAbrir, onMudar, onExcluir }: {
  i: ItemCalculado; aceito: boolean | null; aj: AjusteItem; aberto: boolean; editavel: boolean; margemMinima: number; porFase: boolean;
  onAbrir: () => void; onMudar: (patch: Partial<AjusteItem>) => void; onExcluir?: () => void;
}) {
  const [editarCustos, setEditarCustos] = useState(false);
  const apagado = i.removido;
  const grupos = Array.from(new Set(i.custos.map((c) => c.grupo))) as GrupoCusto[];
  const precisaJust = !i.manual && ajusteMudaCalculo(aj) && !aj.justificativa?.trim();
  const num = (s: string) => { const n = lerNumeroDecimal(s); return n == null || Number.isNaN(n) ? null : n; };
  // Igual ao calculado: tira o ajuste daquela função (não conta como ajuste).
  const mudarEquipe = (f: Funcao, n: number) => {
    const eq: Partial<Record<Funcao, number>> = { ...(aj.equipe || {}) };
    if (n === i.equipeCalculada[f]) delete eq[f]; else eq[f] = n;
    onMudar({ equipe: Object.keys(eq).length ? eq : null });
  };
  // Linha de custo: igual ao calculado tira a edição daquele campo.
  const mudarLinha = (c: LinhaCusto, k: "qtd" | "unitario", n: number | null) => {
    if (!c.chave) return;
    const calc = c.calculada ?? { qtd: c.qtd, unitario: c.unitario };
    const l = { ...(aj.custos?.[c.chave] || {}) };
    if (n == null || n === calc[k]) delete l[k]; else l[k] = n;
    const cs = { ...(aj.custos || {}) };
    if (Object.keys(l).length) cs[c.chave] = l; else delete cs[c.chave];
    onMudar({ custos: Object.keys(cs).length ? cs : undefined });
  };
  const mudarManual = (patch: Partial<NonNullable<AjusteItem["manual"]>>) => {
    if (aj.manual) onMudar({ manual: { ...aj.manual, ...patch } });
  };
  return (
    <>
      <tr style={{ borderTop: "1px solid var(--borda)", opacity: apagado ? 0.5 : 1, cursor: "pointer" }} onClick={onAbrir}>
        <td style={{ padding: "10px 12px" }}>
          <button type="button" aria-expanded={aberto} aria-controls={`det-${i.id}`} onClick={(e) => { e.stopPropagation(); onAbrir(); }}
            style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", fontWeight: 700, textAlign: "left", textDecoration: apagado ? "line-through" : undefined }}>
            {aberto ? "▾" : "▸"} {i.titulo}
          </button>
          {i.equipamento && <span className="detalhe"> — {i.equipamento}</span>}
          <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
            {i.opcional && <Etiqueta cor="var(--primaria)">opcional</Etiqueta>}
            {i.paralelo && <Etiqueta cor="var(--primaria)">em paralelo</Etiqueta>}
            {i.robo && <Etiqueta cor="var(--texto-suave)">robô</Etiqueta>}
            {i.estimado && <Etiqueta cor="var(--pendente)">estimado</Etiqueta>}
            {i.ajustado && <Etiqueta cor="var(--texto-suave)">ajustado</Etiqueta>}
            {i.manual && <Etiqueta cor="var(--primaria)">manual</Etiqueta>}
            {i.precoInformado && <Etiqueta cor="var(--texto-suave)">preço digitado</Etiqueta>}
            {apagado && <Etiqueta cor="var(--perigo)">removido</Etiqueta>}
            {aceito === true && !apagado && <Etiqueta cor="var(--sucesso)">aceito</Etiqueta>}
            {aceito === false && !apagado && <Etiqueta cor="var(--texto-suave)">não aceito</Etiqueta>}
          </span>
          {i.nota && <span className="detalhe" style={{ display: "block" }}>{i.nota}</span>}
          {i.descricao && <span className="detalhe" style={{ display: "block" }}>{i.descricao}</span>}
          {i.tituloCalculado && <span className="detalhe" style={{ display: "block" }}>Calculado: {i.tituloCalculado}</span>}
        </td>
        <td>{nDias(i.dias)}{i.dias !== i.diasCalculados && <span className="detalhe"> (calc. {nDias(i.diasCalculados)})</span>}{i.diasCusto != null && <span className="detalhe" title="Dias usados no custo, sem arredondar"> (custo {i.diasCusto.toLocaleString("pt-BR", { maximumFractionDigits: 2 })})</span>}</td>
        <td>{pessoas(i.equipe)}</td>
        <td style={{ textAlign: "right" }}>{R$(i.custo)}</td>
        <td style={{ textAlign: "right", fontWeight: 700 }}>{R$(i.preco)}</td>
        <td style={{ textAlign: "right", paddingRight: 12, color: i.margemPct < margemMinima ? "var(--perigo)" : undefined }}>{i.margemPct < margemMinima ? "⚠ " : ""}{pct(i.margemPct)}</td>
      </tr>
      {aberto && (
        <tr id={`det-${i.id}`}>
          <td colSpan={6} style={{ padding: "4px 16px 16px", background: "var(--bg-suave, transparent)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 18 }}>
              <div>
                <h3 style={{ fontSize: 14, margin: "8px 0 4px" }}>Memória de cálculo</h3>
                <ul style={{ margin: 0, paddingLeft: 18 }}>{i.memoria.map((m, k) => <li key={k}>{m}</li>)}</ul>
                <p className="detalhe" style={{ margin: "4px 0 0", fontSize: 12 }}>⌈ ⌉ = arredondado para cima · × 1,15 = folga de segurança de 15% nos dias calculados pela produtividade</p>
                {i.avisos.map((a, k) => <p key={k} className="detalhe" style={{ color: "var(--pendente)", margin: "4px 0 0" }}>⚠ {a}</p>)}
                <h3 style={{ fontSize: 14, margin: "12px 0 4px", display: "flex", gap: 10, alignItems: "center" }}>
                  Custos
                  {editavel && <button type="button" className="btn-doc btn-sm" aria-pressed={editarCustos} onClick={() => setEditarCustos(!editarCustos)}>{editarCustos ? "Concluir edição" : "Editar linhas"}</button>}
                </h3>
                <table style={{ borderCollapse: "collapse", fontSize: 13, width: "100%" }}>
                  <tbody>
                    {grupos.map((g) => (
                      <Fragment key={g}>
                        <tr><td colSpan={3} style={{ fontWeight: 700, paddingTop: 6 }}>{ROTULO_GRUPO[g]}</td></tr>
                        {i.custos.filter((c) => c.grupo === g).map((c, k) => (
                          <tr key={`${g}${k}`}>
                            <td style={{ padding: "1px 8px 1px 0" }}>
                              {c.descricao}
                              {c.calculada && <span className="detalhe" style={{ display: "block", fontSize: 12 }}>editado · calculado {c.calculada.qtd.toLocaleString("pt-BR")} × {R$(c.calculada.unitario)}</span>}
                            </td>
                            {editavel && editarCustos && c.chave ? (
                              <td style={{ whiteSpace: "nowrap", padding: "1px 8px" }}>
                                <input key={`q${c.qtd}`} defaultValue={campo(c.qtd)} inputMode="decimal" aria-label={`Quantidade: ${c.descricao}`} style={{ width: 70 }}
                                  onBlur={(e) => mudarLinha(c, "qtd", num(e.target.value))} /> {c.unidade} ×{" "}
                                <input key={`u${c.unitario}`} defaultValue={campo(c.unitario)} inputMode="decimal" aria-label={`Valor unitário (R$): ${c.descricao}`} style={{ width: 90 }}
                                  onBlur={(e) => mudarLinha(c, "unitario", num(e.target.value))} />
                              </td>
                            ) : (
                              <td className="detalhe" style={{ whiteSpace: "nowrap", padding: "1px 8px" }}>{c.qtd.toLocaleString("pt-BR")} {c.unidade} × {R$(c.unitario)}</td>
                            )}
                            <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{R$(c.total)}</td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              {editavel && (
                <div>
                  <h3 style={{ fontSize: 14, margin: "8px 0 4px" }}>Ajustes</h3>
                  {i.manual && aj.manual ? (
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
                      <label style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 240px" }}>
                        <span className="detalhe">Título do item</span>
                        <input key={`t${aj.manual.titulo}`} defaultValue={aj.manual.titulo} maxLength={200}
                          onBlur={(e) => { const s = e.target.value.trim(); if (s) mudarManual({ titulo: s }); else e.target.value = aj.manual?.titulo || ""; }} />
                      </label>
                      <label style={{ display: "flex", flexDirection: "column", gap: 2, width: 90 }}>
                        <span className="detalhe">Dias</span>
                        <input key={`md${aj.manual.dias}`} defaultValue={campo(aj.manual.dias)} inputMode="decimal"
                          onBlur={(e) => { const n = num(e.target.value); if (n != null && n >= 0) mudarManual({ dias: n }); else e.target.value = campo(aj.manual?.dias); }} />
                      </label>
                      {porFase && (
                        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span className="detalhe">Fase</span>
                          <select value={aj.manual.fase === 2 ? 2 : 1} onChange={(e) => mudarManual({ fase: e.target.value === "2" ? 2 : undefined })}>
                            <option value={1}>Fase 1 (inspeção)</option><option value={2}>Fase 2 (limpeza)</option>
                          </select>
                        </label>
                      )}
                    </div>
                  ) : (
                    <label style={{ display: "flex", flexDirection: "column", gap: 2, marginBottom: 8 }}>
                      <span className="detalhe">Título no documento do cliente</span>
                      <input key={`t${aj.titulo ?? ""}`} defaultValue={aj.titulo || ""} placeholder={i.tituloCalculado || i.titulo} maxLength={200}
                        onBlur={(e) => onMudar({ titulo: e.target.value.trim() || undefined })} />
                    </label>
                  )}
                  <label style={{ display: "flex", flexDirection: "column", gap: 2, marginBottom: 8 }}>
                    <span className="detalhe">Descrição no documento do cliente (opcional)</span>
                    <input key={`ds${aj.descricao ?? ""}`} defaultValue={aj.descricao || ""} placeholder="Ex.: inclui relatório fotográfico" maxLength={500}
                      onBlur={(e) => onMudar({ descricao: e.target.value.trim() || undefined })} />
                  </label>
                  <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 8 }}>
                    {i.tipo === "servico" && <>
                      <Caixa rotulo="Opcional" v={i.opcional} on={(b) => onMudar({ opcional: b })} />
                      <Caixa rotulo="Em paralelo (2ª equipe)" v={i.paralelo} on={(b) => onMudar({ paralelo: b || undefined })} />
                      {i.usaRobo && <Caixa rotulo="Robô" v={i.robo} on={(b) => onMudar({ robo: b })} />}
                      {onExcluir ? <button type="button" className="btn-doc btn-sm btn-perigo" onClick={onExcluir}>Excluir item manual</button>
                        : <Caixa rotulo="Remover" v={i.removido} on={(b) => onMudar({ removido: b || undefined })} />}
                    </>}
                  </div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {!i.manual && <label style={{ display: "flex", flexDirection: "column", gap: 2, width: i.viagem ? 110 : 90 }}>
                      <span className="detalhe">{i.viagem ? "Dias de viagem" : "Dias"}</span>
                      <input key={`d${aj.dias ?? ""}`} defaultValue={campo(aj.dias)} placeholder={String(i.viagem ? i.viagem.diasCalculados : i.diasCalculados)} inputMode="decimal"
                        onBlur={(e) => onMudar({ dias: num(e.target.value) })} />
                    </label>}
                    {i.integracao && (
                      <label style={{ display: "flex", flexDirection: "column", gap: 2, width: 130 }}>
                        <span className="detalhe">Dias de integração</span>
                        <input key={`i${aj.diasIntegracao ?? ""}`} defaultValue={campo(aj.diasIntegracao)} placeholder={String(i.integracao.diasCalculados)} inputMode="decimal"
                          onBlur={(e) => onMudar({ diasIntegracao: num(e.target.value) })} />
                      </label>
                    )}
                    <label style={{ display: "flex", flexDirection: "column", gap: 2, width: 100 }}>
                      <span className="detalhe">Margem %</span>
                      <input key={`m${aj.margem ?? ""}`} defaultValue={campo(aj.margem)} placeholder={aj.preco != null ? "pelo preço" : aj.margemValor != null ? "pela margem em R$" : "da proposta"} inputMode="decimal"
                        disabled={aj.preco != null || aj.margemValor != null} onBlur={(e) => onMudar({ margem: num(e.target.value) })} />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: 2, width: 140 }}>
                      <span className="detalhe">Margem em R$</span>
                      <input key={`mv${aj.margemValor ?? ""}`} defaultValue={campo(aj.margemValor)} placeholder={aj.preco != null ? "pelo preço" : "como na planilha"} inputMode="decimal"
                        disabled={aj.preco != null} onBlur={(e) => { const n = num(e.target.value); onMudar({ margemValor: n != null && n >= 0 ? n : null }); }} />
                      {i.margemValor != null && <span className="detalhe" style={{ fontSize: 12, color: i.margemPct < margemMinima ? "var(--perigo)" : undefined }}>margem resultante {pct(i.margemPct)}</span>}
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: 2, width: 140 }}>
                      <span className="detalhe">Preço final (R$)</span>
                      <input key={`p${aj.preco ?? ""}`} defaultValue={campo(aj.preco)} placeholder={i.precoCalculado != null ? campo(i.precoCalculado) : ""} inputMode="decimal"
                        onBlur={(e) => { const n = num(e.target.value); onMudar({ preco: n != null && n > 0 ? n : null }); }} />
                      {i.precoInformado && <span className="detalhe" style={{ fontSize: 12, color: i.margemPct < margemMinima ? "var(--perigo)" : undefined }}>margem resultante {pct(i.margemPct)}</span>}
                    </label>
                    {i.tipo === "servico" && FUNCOES.map((f) => (
                      <div key={f} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span className="detalhe">{ROTULO_FUNCAO[f]}{i.equipe[f] !== i.equipeCalculada[f] ? ` (calc. ${i.equipeCalculada[f]})` : ""}</span>
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <button type="button" className="btn-doc btn-sm" aria-label={`Menos ${ROTULO_FUNCAO[f]}`} disabled={i.equipe[f] <= 0}
                            onClick={() => mudarEquipe(f, i.equipe[f] - 1)}>−</button>
                          <span style={{ minWidth: 22, textAlign: "center", fontWeight: 700 }} aria-live="polite">{i.equipe[f]}</span>
                          <button type="button" className="btn-doc btn-sm" aria-label={`Mais ${ROTULO_FUNCAO[f]}`} disabled={i.equipe[f] >= 50}
                            onClick={() => mudarEquipe(f, i.equipe[f] + 1)}>+</button>
                        </span>
                      </div>
                    ))}
                  </div>
                  {i.sedimento && <AjusteSedimento i={i} aj={aj} onMudar={onMudar} />}
                  {i.tipo === "servico" && /limpeza/.test(i.servico || "") && (
                    <label style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 8, maxWidth: 220 }}>
                      <span className="detalhe">Montagem de andaime (R$, 0 se não houver)</span>
                      <input key={`an${aj.andaime ?? ""}`} defaultValue={campo(aj.andaime)} placeholder="0" inputMode="decimal"
                        onBlur={(e) => { const n = num(e.target.value); onMudar({ andaime: n != null && n > 0 ? n : null }); }} />
                    </label>
                  )}
                  <Extras extras={aj.extras || []} onMudar={(extras) => onMudar({ extras: extras.length ? extras : undefined })} />
                  <label style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 8 }}>
                    <span className="detalhe" style={{ color: precisaJust ? "var(--perigo)" : undefined }}>Justificativa{precisaJust ? " (obrigatória para dias, integração, equipe, margem, preço, linhas de custo, sedimento e custos extras)" : ""}</span>
                    <input id={`just-${i.id}`} value={aj.justificativa || ""} maxLength={500} aria-invalid={precisaJust || undefined}
                      placeholder="Ex.: altura medida na batimetria; cliente pediu equipe reduzida" onChange={(e) => onMudar({ justificativa: e.target.value || undefined })} />
                  </label>
                  {!i.manual && Object.keys(aj).some((k) => k !== "fretes") && (
                    <button type="button" className="btn-doc" style={{ marginTop: 8 }}
                      onClick={() => onMudar({ dias: null, diasIntegracao: null, margem: null, margemValor: null, equipe: null, extras: undefined, sedimento: undefined, justificativa: undefined, opcional: undefined, paralelo: undefined, robo: undefined, removido: undefined, custos: undefined, preco: null, titulo: undefined, descricao: undefined, andaime: null })}>
                      Voltar ao calculado
                    </button>
                  )}
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/** Dias da proposta para a apresentação ao cliente: operação em destaque,
 *  por fase, e os dias de mobilização e integração (somam o prazo). */
function QuadroDias({ t }: { t: Totais }) {
  const d = t.dias;
  const dias = (n: number) => `${nDias(n)} ${n === 1 ? "dia" : "dias"}`;
  // Principal e, quando difere, o total com os itens opcionais.
  const valor = (n: number, com: number) => (com === n ? dias(n) : n === 0 ? <>{dias(com)} <span className="detalhe">(opcional)</span></> : <>{dias(n)} <span className="detalhe">({nDias(com)} com opcionais)</span></>);
  const nomeFase = { 1: "Fase 1: inspeção", 2: "Fase 2: limpeza" } as const;
  const porMob = d.mobilizacoes.filter((m) => m.fase);
  const fora: [string, number, number, string?][] = [
    ["Mobilização e desmobilização", d.mobilizacao, d.mobilizacaoComOpcionais, porMob.length > 1 ? porMob.map((m) => `Fase ${m.fase}: ${nDias(m.dias)}`).join(" · ") : undefined],
    ...(d.integracao > 0 ? [["Integração de segurança", d.integracao, d.integracao] as [string, number, number]] : []),
  ];
  const cel = { padding: "2px 16px 2px 0" }, val = { textAlign: "right" as const, padding: "2px 0 2px 12px", whiteSpace: "nowrap" as const };
  return (
    <div style={{ marginLeft: "auto", textAlign: "right" }}>
      <p className="detalhe" style={{ margin: "12px 0 4px", fontWeight: 600 }} id="dias-proposta">Dias da proposta</p>
      <div style={{ marginBottom: 6 }}>
        <span className="detalhe">Dias em operação</span>
        <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>{dias(d.operacao)}
          {d.operacaoComOpcionais !== d.operacao && <span className="detalhe" style={{ fontSize: 14, fontWeight: 400 }}> ({nDias(d.operacaoComOpcionais)} com opcionais)</span>}</div>
      </div>
      <table aria-labelledby="dias-proposta" style={{ borderCollapse: "collapse", fontSize: 14, marginLeft: "auto", textAlign: "left" }}>
        <tbody>
          {d.fases.map((f) => <tr key={f.fase}><td style={cel}>{nomeFase[f.fase]}</td><td style={val}>{valor(f.dias, f.comOpcionais)}</td></tr>)}
          {fora.map(([r, v, com, nota]) => (
            <tr key={r} style={r === fora[0][0] && d.fases.length ? { borderTop: "1px solid var(--borda)" } : undefined}>
              <td style={cel}>{r}{nota && <span className="detalhe"> ({nota})</span>}</td><td style={val}>{valor(v, com)}</td></tr>
          ))}
          <tr style={{ borderTop: "1px solid var(--borda)", fontWeight: 700 }}><td style={{ padding: "4px 16px 2px 0" }}>Prazo total</td><td style={{ ...val, padding: "4px 0 2px 12px" }}>{valor(t.prazoDias, t.prazoComOpcionais)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

/** Dados do cálculo de sedimentos do item (área, altura, vazão, margem de dias): vazio =
 *  o que veio do questionário e da tabela de preços. */
function AjusteSedimento({ i, aj, onMudar }: { i: ItemCalculado; aj: AjusteItem; onMudar: (patch: Partial<AjusteItem>) => void }) {
  const s = i.sedimento!;
  const num = (v: string) => { const n = lerNumeroDecimal(v); return n == null || Number.isNaN(n) ? null : n; };
  const mudar = (k: keyof typeof LIMITES_SEDIMENTO, v: number | null) => {
    const novo = { ...(aj.sedimento || {}) };
    if (v == null) delete novo[k]; else novo[k] = v;
    onMudar({ sedimento: Object.keys(novo).length ? novo : undefined });
  };
  const f = (n: number | null, casas = 2) => (n == null ? "em branco" : n.toLocaleString("pt-BR", { maximumFractionDigits: casas }));
  const campos: { k: keyof typeof LIMITES_SEDIMENTO; padrao: string }[] = [
    { k: "area", padrao: s.areaQuestionario == null ? "em branco" : f(s.areaQuestionario) },
    { k: "alturaCm", padrao: s.alturaQuestionario == null ? "em branco" : f(s.alturaQuestionario) },
    { k: "vazao", padrao: f(s.vazaoPadrao) },
    { k: "margem", padrao: f(s.margemPadrao) },
  ];
  return (
    <fieldset style={{ border: "1px solid var(--borda)", borderRadius: 8, padding: "8px 12px", margin: "10px 0 0" }}>
      <legend className="detalhe" style={{ fontWeight: 600, padding: "0 4px" }}>Cálculo de sedimentos</legend>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {campos.map(({ k, padrao }) => (
          <label key={k} style={{ display: "flex", flexDirection: "column", gap: 2, width: 150 }}>
            <span className="detalhe">{LIMITES_SEDIMENTO[k].rotulo}</span>
            <input key={`${k}${aj.sedimento?.[k] ?? ""}`} defaultValue={campo(aj.sedimento?.[k])} placeholder={padrao} inputMode="decimal"
              onBlur={(e) => mudar(k, num(e.target.value))} />
          </label>
        ))}
      </div>
      <p className="detalhe" style={{ margin: "6px 0 0" }}>
        Volume: <strong>{f(s.volume)} m³</strong> ({f(s.area)} m² × {f(s.alturaCm)} cm) · {f(s.vazao)} m³/h × {f(s.horas)} h/dia ·
        bombeamento: <strong>{s.diasBombeamento} dia(s)</strong> ({f(s.diasSemMargem)} dia(s) + margem de {f(s.margem)}%).
        Em branco vale o questionário (área e altura) e a tabela de preços (vazão e margem de dias). Use a altura medida na batimetria e só a área que a ASP vai limpar.
      </p>
    </fieldset>
  );
}

function Etiqueta({ cor, children }: { cor: string; children: React.ReactNode }) {
  return <span style={{ fontSize: 12, fontWeight: 700, color: cor, border: `1px solid ${cor}`, borderRadius: 8, padding: "0 6px", whiteSpace: "nowrap" }}>{children}</span>;
}

function Caixa({ rotulo, v, on }: { rotulo: string; v: boolean; on: (b: boolean) => void }) {
  return <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} />{rotulo}</label>;
}

function Extras({ extras, onMudar }: { extras: { descricao: string; valor: number }[]; onMudar: (e: { descricao: string; valor: number }[]) => void }) {
  const [desc, setDesc] = useState("");
  const [valor, setValor] = useState("");
  const v = lerNumeroDecimal(valor);
  return (
    <div style={{ marginTop: 8 }}>
      <span className="detalhe">Custos extras (ex.: andaime, guindaste)</span>
      {extras.map((x, k) => (
        <div key={k} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{x.descricao}</span><span>{R$(x.valor)}</span>
          <button type="button" className="btn-doc" onClick={() => onMudar(extras.filter((_, j) => j !== k))} aria-label="Remover custo extra">✕</button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
        <input value={desc} placeholder="Descrição" aria-label="Descrição do custo extra" maxLength={200} onChange={(e) => setDesc(e.target.value)} style={{ flex: 1 }} />
        <input value={valor} placeholder="R$" aria-label="Valor do custo extra (R$)" inputMode="decimal" onChange={(e) => setValor(e.target.value)} style={{ width: 110 }} />
        <button type="button" className="btn-doc" disabled={!desc.trim() || v == null || Number.isNaN(v)}
          onClick={() => { onMudar([...extras, { descricao: desc.trim(), valor: v as number }]); setDesc(""); setValor(""); }}>Incluir</button>
      </div>
    </div>
  );
}

/** Campo de um frete: R$ total; vazio = não informado (obrigatório). */
function CampoFrete({ id, rotulo, ajuda, valor, editavel, onMudar }: {
  id: string; rotulo: string; ajuda: string; valor: number | null; editavel: boolean; onMudar: (n: number | null) => void;
}) {
  const [s, setS] = useState(valor == null ? "" : campo(valor));
  const n = lerNumeroDecimal(s);
  const invalido = n != null && (Number.isNaN(n) || n < 0);
  const vazio = !s.trim();
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span className="detalhe">
        {rotulo} (R$){" "}
        {editavel && (vazio || invalido) && <span style={{ color: "var(--perigo)", fontWeight: 600 }}>{invalido ? "· valor inválido" : "· obrigatório"}</span>}
      </span>
      <input id={id} value={s} disabled={!editavel} inputMode="decimal" placeholder="0 se não houver" aria-invalid={editavel && (vazio || invalido) ? true : undefined}
        aria-describedby={`${id}-ajuda`}
        onChange={(e) => {
          setS(e.target.value);
          const v = lerNumeroDecimal(e.target.value);
          onMudar(v == null || Number.isNaN(v) || v < 0 ? null : v);
        }} />
      <span id={`${id}-ajuda`} className="detalhe" style={{ fontSize: 12 }}>{ajuda}</span>
    </label>
  );
}

/** Situação da proposta e as ações possíveis (aprovação e envio). */
function PainelSituacao({ p, itens, perfil, abaixoMinimo, sujo, oportunidades, fretesPendentes, onFeito, onErro }: {
  p: Proposta; itens: ItemCalculado[]; perfil: string | null; abaixoMinimo: boolean; sujo: boolean; oportunidades: Oportunidade[]; fretesPendentes: string[];
  onFeito: (msg: string) => void | Promise<void>; onErro: (e: string | null) => void;
}) {
  const [aberta, setAberta] = useState<AcaoProposta | null>(null);
  const [motivo, setMotivo] = useState("");
  const [dataEnvio, setDataEnvio] = useState(() => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }));
  const [processo, setProcesso] = useState<string>(p.processo_id || (oportunidades[0]?.id ?? "novo"));
  const [ocupado, setOcupado] = useState(false);
  const servicos = itens.filter((i) => i.tipo === "servico" && !i.removido);
  const [aceitos, setAceitos] = useState<Set<string>>(() => new Set(servicos.filter((i) => !i.opcional).map((i) => i.id)));
  const [dataResposta, setDataResposta] = useState(() => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }));
  const router = useRouter();
  const [revisando, setRevisando] = useState(false);
  const [motivoRev, setMotivoRev] = useState("");
  const revisavel = p.tem_revisao && "ok" in podeRevisar(p);
  const previa = resultadoDaResposta(itens, Array.from(aceitos));
  const recusa = aberta === "responder" && previa.situacao === "recusada";
  const acoes = acoesPossiveis({ situacao: p.situacao, perfil, abaixoMinimo });
  const dataBr = (s: string | null) => (s ? new Date(s).toLocaleString("pt-BR") : "");

  async function executar(acao: AcaoProposta) {
    setOcupado(true); onErro(null);
    try {
      const r = await fetch(`/api/propostas/${p.id}/situacao`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao, motivo, versao: p.atualizado_em, envio: acao === "enviar" ? { data: dataEnvio, processoId: processo === "nenhuma" ? null : processo } : undefined,
          resposta: acao === "responder" ? { aceitos: Array.from(aceitos), data: dataResposta } : undefined,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { onErro(d.erro || "Falha."); return; }
      setAberta(null); setMotivo("");
      const msg: Record<AcaoProposta, string> = {
        pedir_aprovacao: "Enviada para a aprovação da Gerência.", aprovar: "Proposta aprovada.", devolver: "Proposta devolvida ao Comercial.",
        reabrir: "A proposta voltou para rascunho.", cancelar: "Proposta cancelada.",
        enviar: d.versao ? `Envio registrado: versão ${d.versao} no Follow-up, com o PDF.` : "Envio registrado.",
        responder: d.situacao === "recusada" ? "Recusa registrada." : `Resposta registrada: ${ROTULO_SITUACAO_PROPOSTA[d.situacao as SituacaoProposta] || d.situacao}, ${R$(d.valorAceito || 0)}.`,
        desfazer_resposta: "Resposta desfeita: a proposta voltou para enviada.",
      };
      await onFeito(d.aviso ? `${msg[acao]} ${d.aviso}` : msg[acao]);
    } finally { setOcupado(false); }
  }

  async function revisar() {
    setOcupado(true); onErro(null);
    try {
      const r = await fetch(`/api/propostas/${p.id}/revisao`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motivo: motivoRev }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { onErro(d.erro || "Falha."); return; }
      router.push(`/propostas/${d.id}`);
    } finally { setOcupado(false); }
  }

  // Texto da situação atual.
  let texto: React.ReactNode = null;
  if (p.situacao === "rascunho") texto = abaixoMinimo
    ? (aprovaProposta(perfil) ? "Margem abaixo do mínimo: como Gerência, você pode aprovar direto." : "Margem abaixo do mínimo: a proposta precisa da aprovação da Gerência.")
    : "Margem no mínimo ou acima: aprove para liberar o envio ao cliente.";
  if (p.situacao === "em_aprovacao") texto = <>Aguardando a Gerência{p.aprovacao_pedida_por ? ` (pedido de ${p.aprovacao_pedida_por} em ${dataBr(p.aprovacao_pedida_em)})` : ""}. A proposta fica só para leitura.</>;
  if (p.situacao === "aprovada") texto = <>Aprovada{p.aprovado_por ? ` por ${p.aprovado_por} em ${dataBr(p.aprovado_em)}` : ""}. Baixe o PDF, envie ao cliente e registre o envio.</>;
  if (p.situacao === "enviada") texto = <>Enviada ao cliente em {p.enviada_em?.split("-").reverse().join("/")}{p.enviada_por ? ` por ${p.enviada_por}` : ""}.{" "}
    {p.processo_id && <Link href={`/followup?processo=${p.processo_id}`}>Ver no Follow-up</Link>}</>;
  if (p.situacao === "aceita" || p.situacao === "aceita_parcial") texto = <>
    {p.situacao === "aceita" ? "Aceita pelo cliente" : "Aceita em parte pelo cliente"}{p.resposta_em ? ` em ${p.resposta_em.split("-").reverse().join("/")}` : ""}:
    {" "}<strong>{R$(p.valor_aceito || 0)}</strong>{p.resposta_obs ? ` · ${p.resposta_obs}` : ""}.{" "}
    {p.processo_id ? <>Para criar o projeto, use <strong>Fechar ganho</strong> na <Link href={`/followup?processo=${p.processo_id}`}>oportunidade do Follow-up</Link>.</> : null}</>;
  if (p.situacao === "recusada") texto = <>Recusada pelo cliente{p.resposta_em ? ` em ${p.resposta_em.split("-").reverse().join("/")}` : ""}{p.resposta_obs ? `: ${p.resposta_obs}` : ""}.</>;
  if (p.situacao === "cancelada") texto = "Proposta cancelada.";
  if (p.situacao === "substituida") texto = <>Substituída{p.substituida_por ? <> pela <Link href={`/propostas/${p.substituida_por}`}>Rev. {p.numero_revisao + 1}</Link></> : ""}. Fica só para consulta.</>;

  const principal: AcaoProposta[] = ["pedir_aprovacao", "aprovar", "enviar", "responder"];
  return (
    <div className="card" style={{ padding: "12px 18px", borderLeft: `4px solid ${p.situacao === "em_aprovacao" ? "var(--pendente)" : p.situacao === "rascunho" ? "var(--borda)" : "var(--primaria)"}` }}>
      <p style={{ margin: 0 }}>{texto}</p>
      {(acoes.length > 0 || revisavel) && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
          {acoes.map((a) => (
            <button key={a} type="button" disabled={ocupado || (sujo && a !== "cancelar") || (BLOQUEIA_FRETE.includes(a) && fretesPendentes.length > 0)}
              className={principal.includes(a) ? "btn-azul" : a === "cancelar" ? "btn-sec btn-perigo" : "btn-doc"}
              aria-expanded={aberta === a} onClick={() => { setAberta(aberta === a ? null : a); setMotivo(""); setRevisando(false); }}>
              {ROTULO_ACAO[a]}
            </button>
          ))}
          {revisavel && (
            <button type="button" className="btn-doc" disabled={ocupado} aria-expanded={revisando}
              onClick={() => { setRevisando(!revisando); setAberta(null); }}>Nova revisão</button>
          )}
          {sujo && <span className="detalhe">Salve as alterações antes.</span>}
          {!sujo && fretesPendentes.length > 0 && acoes.some((a) => BLOQUEIA_FRETE.includes(a)) && (
            <span className="detalhe" style={{ color: "var(--perigo)" }}>Preencha os fretes desta proposta: {fretesPendentes.join(", ")} (0 se não houver).</span>
          )}
        </div>
      )}
      {revisando && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8, maxWidth: 560 }}>
          <p className="detalhe" style={{ margin: 0 }}>
            Cria a Rev. {p.numero_revisao + 1}: um rascunho com os mesmos questionários, distância, margem e ajustes, ligado à mesma oportunidade.
            Esta proposta fica como substituída. Na revisão você ajusta, recalcula, aprova e envia de novo.
          </p>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="detalhe">Motivo da revisão (obrigatório)</span>
            <textarea rows={2} maxLength={900} value={motivoRev} onChange={(e) => setMotivoRev(e.target.value)}
              placeholder="Ex.: valor da limpeza revisado após a batimetria" />
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn-azul" disabled={ocupado || !motivoRev.trim()} onClick={revisar}>{ocupado ? "Aguarde…" : `Criar a Rev. ${p.numero_revisao + 1}`}</button>
            <button type="button" className="btn-doc" disabled={ocupado} onClick={() => setRevisando(false)}>Voltar</button>
          </div>
        </div>
      )}
      {aberta && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8, maxWidth: 560 }}>
          {aberta === "enviar" && (
            <>
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="detalhe">Data do envio ao cliente</span>
                <input type="date" value={dataEnvio} onChange={(e) => setDataEnvio(e.target.value)} style={{ maxWidth: 200 }} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="detalhe">Oportunidade no Follow-up (recebe uma nova versão da proposta com o PDF e o valor)</span>
                <select value={processo} onChange={(e) => setProcesso(e.target.value)}>
                  {oportunidades.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}
                  <option value="novo">Criar uma oportunidade nova</option>
                  <option value="nenhuma">Não registrar no Follow-up</option>
                </select>
              </label>
              <p className="detalhe" style={{ margin: 0 }}>Envie o PDF ao cliente pelo seu e-mail; aqui fica registrado o envio. Depois disso a proposta não muda mais: para outro valor, use Nova revisão.</p>
            </>
          )}
          {aberta === "responder" && (
            <>
              <span className="detalhe">Marque os serviços que o cliente aceitou. Mobilização e integração entram com qualquer serviço aceito; nada marcado = recusada.</span>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                {servicos.map((i) => (
                  <li key={i.id}>
                    <label style={{ display: "flex", gap: 8, alignItems: "center", padding: "4px 0" }}>
                      <input type="checkbox" checked={aceitos.has(i.id)} style={{ width: 18, height: 18 }} aria-label={`${i.titulo}${i.equipamento ? ` — ${i.equipamento}` : ""}`} onChange={(e) => setAceitos((s) => {
                        const n = new Set(s); if (e.target.checked) n.add(i.id); else n.delete(i.id); return n;
                      })} />
                      <span style={{ flex: 1 }}>{i.titulo}{i.equipamento ? ` — ${i.equipamento}` : ""}{i.opcional && <span className="detalhe"> (opcional)</span>}</span>
                      <span>{R$(i.preco)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <button type="button" className="btn-doc btn-sm" onClick={() => setAceitos(new Set(servicos.filter((i) => !i.opcional).map((i) => i.id)))}>Todos os principais</button>
                <button type="button" className="btn-doc btn-sm" onClick={() => setAceitos(new Set())}>Nenhum (recusou)</button>
                <strong role="status">
                  {previa.situacao === "recusada" ? "Recusada" : `${ROTULO_SITUACAO_PROPOSTA[previa.situacao]}: ${R$(previa.valor)}`}
                </strong>
              </div>
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="detalhe">Data da resposta</span>
                <input type="date" value={dataResposta} onChange={(e) => setDataResposta(e.target.value)} style={{ maxWidth: 200 }} />
              </label>
              {previa.situacao !== "recusada" && <p className="detalhe" style={{ margin: 0 }}>O valor aceito passa a ser o valor da oportunidade no Follow-up, e a versão enviada fica como aceita. O preço não é recalculado: para reprecificar, use Nova revisão.</p>}
            </>
          )}
          {aberta !== "enviar" && aberta !== "aprovar" && aberta !== "reabrir" && aberta !== "desfazer_resposta" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="detalhe">{PEDE_MOTIVO.includes(aberta) || recusa ? (recusa ? "Motivo da recusa (obrigatório)" : "Motivo (obrigatório)") : aberta === "responder" ? "Observação do cliente (opcional)" : "Observação para a Gerência (opcional)"}</span>
              <textarea rows={2} maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </label>
          )}
          {aberta === "desfazer_resposta" && <p className="detalhe" style={{ margin: 0 }}>A proposta volta para "enviada" e a versão no Follow-up também.</p>}
          {(aberta === "aprovar" || aberta === "reabrir") && (
            <p className="detalhe" style={{ margin: 0 }}>
              {aberta === "aprovar" ? "Depois de aprovada, a proposta fica só para leitura até ser enviada (ou voltar para rascunho)." : "A aprovação é desfeita: depois de mudar, a proposta precisa ser aprovada de novo."}
            </p>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className={aberta === "cancelar" ? "btn-perigo" : "btn-azul"} disabled={ocupado || ((PEDE_MOTIVO.includes(aberta) || recusa) && !motivo.trim())}
              onClick={() => executar(aberta)}>{ocupado ? "Aguarde…" : `Confirmar: ${ROTULO_ACAO[aberta].toLowerCase()}`}</button>
            <button type="button" className="btn-doc" disabled={ocupado} onClick={() => setAberta(null)}>Voltar</button>
          </div>
        </div>
      )}
    </div>
  );
}
