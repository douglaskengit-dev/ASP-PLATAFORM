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
  calcularProposta, FUNCOES, ROTULO_FUNCAO, ROTULO_GRUPO, pessoas,
  type AjusteItem, type Ajustes, type GrupoCusto, type ItemCalculado, type Parametros,
} from "@/lib/propostas/calculo";
import { ajusteMudaCalculo, validarAjustes } from "@/lib/propostas/ajustes";
import type { QuestionarioDaProposta } from "@/lib/propostas/api";
import { ROTULO_SITUACAO_PROPOSTA, type SituacaoProposta } from "@/lib/propostas/situacao";

interface Proposta {
  id: string; titulo: string; situacao: SituacaoProposta; local: string | null; cliente: string | null;
  distancia_km: number | null; margem_pct: number; parametros: Parametros; questionarios: QuestionarioDaProposta[];
  ajustes: Ajustes; atualizado_em: string; atualizado_por: string | null;
}
interface Alterado { id: string; tipo: keyof typeof QUESTIONARIOS; motivo: string }
interface ParAlterado { chave: string; rotulo: string; unidade: string; antes: number | null; agora: number }

const R$ = (n: number) => `R$ ${formatarMoeda(n)}`;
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

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/propostas/${params.id}`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(d.erro || "Falha ao carregar."); return; }
    const x: Proposta = d.proposta;
    setP(x); setAlterados(d.questionariosAlterados || []); setParAlterados(d.parametrosAlterados || []);
    setTitulo(x.titulo); setLocal(x.local || ""); setDistancia(campo(x.distancia_km)); setMargem(campo(x.margem_pct));
    setAjustes(x.ajustes || {}); setSujo(false);
  }, [params.id]);
  useEffect(() => { carregar(); }, [carregar]);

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
      const out = { ...a };
      if (Object.keys(novo).length) out[id] = novo; else delete out[id];
      return out;
    });
    setSujo(true); setOk(null);
  };

  async function salvar() {
    if (!p || !res) return;
    setErro(null); setOk(null);
    if (km != null && Number.isNaN(km)) return setErro("Distância inválida.");
    if (margemNum == null || Number.isNaN(margemNum)) return setErro("Informe a margem.");
    const v = validarAjustes(ajustes, new Set(res.itens.map((i) => i.id)));
    if ("erro" in v) return setErro(v.erro);
    setOcupado(true);
    try {
      const r = await fetch(`/api/propostas/${p.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titulo, local, distanciaKm: km, margemPct: margemNum, ajustes: v.ajustes }),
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
    if (!confirm("Excluir este rascunho de proposta?")) return;
    const r = await fetch(`/api/propostas/${params.id}`, { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(d.erro || "Falha ao excluir."); return; }
    router.push("/propostas");
  }

  if (erro && !p) return <div className="page-larga"><p className="erro-texto">{erro}</p></div>;
  if (!p || !res) return <div className="page-larga"><p className="vazio">Carregando…</p></div>;
  const t = res.totais;

  return (
    <div className="page-larga" style={{ paddingBottom: editavel && sujo ? 110 : undefined }}>
      <p style={{ margin: "0 0 6px" }}><Link href="/propostas">← Propostas</Link></p>
      {editavel ? (
        <input value={titulo} maxLength={200} onChange={(e) => { setTitulo(e.target.value); setSujo(true); }}
          style={{ fontSize: 20, fontWeight: 700, width: "100%", marginBottom: 4 }} aria-label="Título da proposta" />
      ) : <h1 style={{ fontSize: 22, margin: "0 0 4px" }}>{p.titulo}</h1>}
      <p className="detalhe" style={{ margin: "0 0 14px" }}>
        <strong>{ROTULO_SITUACAO_PROPOSTA[p.situacao]}</strong> · {p.cliente || "Cliente"}
        {" · "}{p.questionarios.map((q) => QUESTIONARIOS[q.tipo]?.titulo || q.tipo).join(", ")}
        {" · "}atualizada em {new Date(p.atualizado_em).toLocaleString("pt-BR")}{p.atualizado_por ? ` por ${p.atualizado_por}` : ""}
      </p>
      {erro && <p className="erro-texto" role="alert">{erro}</p>}
      {ok && <p className="detalhe" role="status" style={{ color: "var(--sucesso)", fontWeight: 600 }}>{ok}</p>}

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

      {/* Dados gerais e totais */}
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

      <div className="card">
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "baseline" }}>
          <div><span className="detalhe">Preço</span><div style={{ fontSize: 26, fontWeight: 800 }}>{R$(t.preco)}</div></div>
          {t.precoComOpcionais !== t.preco && <div><span className="detalhe">Com opcionais</span><div style={{ fontSize: 18, fontWeight: 700 }}>{R$(t.precoComOpcionais)}</div></div>}
          <div><span className="detalhe">Prazo</span><div style={{ fontSize: 18, fontWeight: 700 }}>{t.prazoDias} dias{t.prazoComOpcionais !== t.prazoDias ? ` (${t.prazoComOpcionais} com opcionais)` : ""}</div></div>
          <div><span className="detalhe">Margem</span><div style={{ fontSize: 18, fontWeight: 700, color: t.abaixoMinimo ? "var(--perigo)" : "var(--sucesso)" }}>{pct(t.margemPct)}</div></div>
        </div>
        <table style={{ marginTop: 12, borderCollapse: "collapse", fontSize: 14 }}>
          <tbody>
            {([["Custo operacional", t.custo], ["Impostos", t.impostos], ["Comissão", t.comissao], ["Negociação", t.negociacao], ["Margem", t.margem]] as [string, number][]).map(([r, v]) => (
              <tr key={r}><td style={{ padding: "2px 16px 2px 0" }}>{r}</td><td style={{ textAlign: "right", padding: "2px 12px" }}>{R$(v)}</td>
                <td className="detalhe" style={{ textAlign: "right" }}>{t.preco ? pct(Math.round((v / t.preco) * 10000) / 100) : "—"}</td></tr>
            ))}
          </tbody>
        </table>
        {t.abaixoMinimo && <p style={{ color: "var(--perigo)", fontWeight: 600, margin: "10px 0 0" }}>Margem abaixo de {pct(t.margemMinima)}: a proposta vai precisar de aprovação da Gerência.</p>}
        {res.estimado && <p style={{ color: "var(--pendente)", fontWeight: 600, margin: "6px 0 0" }}>Estimada: há dados em branco no questionário (veja os avisos dos itens).</p>}
        {res.avisos.map((a, i) => <p key={i} className="detalhe" style={{ color: "var(--pendente)", margin: "4px 0 0" }}>⚠ {a}</p>)}
      </div>

      {/* Itens */}
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--borda)" }}>
              <th style={{ padding: "10px 12px" }}>Item</th><th>Dias</th><th>Equipe</th><th style={{ textAlign: "right" }}>Custo</th>
              <th style={{ textAlign: "right" }}>Preço</th><th style={{ textAlign: "right", paddingRight: 12 }}>Margem</th>
            </tr>
          </thead>
          <tbody>
            {res.itens.map((i) => (
              <LinhaItem key={i.id} i={i} aj={ajustes[i.id] || {}} aberto={aberto === i.id} editavel={!!editavel} margemMinima={t.margemMinima}
                onAbrir={() => setAberto(aberto === i.id ? null : i.id)} onMudar={(patch) => mudar(i.id, patch)} />
            ))}
          </tbody>
        </table>
      </div>

      {editavel && (
        <p style={{ marginTop: 8 }}><button type="button" className="btn-doc" onClick={excluir}>Excluir rascunho</button></p>
      )}

      {editavel && sujo && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 20, background: "var(--bg-card)", borderTop: "1px solid var(--borda)", boxShadow: "0 -4px 16px rgba(0,0,0,.12)" }}>
          <div className="page-larga" style={{ padding: "12px 16px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <span className="detalhe" role="status" style={{ marginRight: "auto" }}>
              {erro ? <span className="erro-texto">{erro}</span> : <>Alterações não salvas · preço {R$(t.preco)}</>}
            </span>
            <button type="button" className="btn-doc" disabled={ocupado} onClick={() => carregar()}>Descartar</button>
            <button type="button" className="btn-azul" disabled={ocupado} onClick={salvar}>{ocupado ? "Salvando…" : "Salvar"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function LinhaItem({ i, aj, aberto, editavel, margemMinima, onAbrir, onMudar }: {
  i: ItemCalculado; aj: AjusteItem; aberto: boolean; editavel: boolean; margemMinima: number;
  onAbrir: () => void; onMudar: (patch: Partial<AjusteItem>) => void;
}) {
  const apagado = i.removido;
  const grupos = Array.from(new Set(i.custos.map((c) => c.grupo))) as GrupoCusto[];
  const precisaJust = ajusteMudaCalculo(aj) && !aj.justificativa?.trim();
  const num = (s: string) => { const n = lerNumeroDecimal(s); return n == null || Number.isNaN(n) ? null : n; };
  return (
    <>
      <tr style={{ borderTop: "1px solid var(--borda)", opacity: apagado ? 0.5 : 1, cursor: "pointer" }} onClick={onAbrir}>
        <td style={{ padding: "10px 12px" }}>
          <span style={{ fontWeight: 700, textDecoration: apagado ? "line-through" : undefined }}>{aberto ? "▾" : "▸"} {i.titulo}</span>
          {i.equipamento && <span className="detalhe"> — {i.equipamento}</span>}
          <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
            {i.opcional && <Etiqueta cor="var(--primaria)">opcional</Etiqueta>}
            {i.paralelo && <Etiqueta cor="var(--primaria)">em paralelo</Etiqueta>}
            {i.robo && <Etiqueta cor="var(--texto-suave)">robô</Etiqueta>}
            {i.estimado && <Etiqueta cor="var(--pendente)">estimado</Etiqueta>}
            {i.ajustado && <Etiqueta cor="var(--texto-suave)">ajustado</Etiqueta>}
            {apagado && <Etiqueta cor="var(--perigo)">removido</Etiqueta>}
          </span>
          {i.nota && <span className="detalhe" style={{ display: "block" }}>{i.nota}</span>}
        </td>
        <td>{i.dias}{i.dias !== i.diasCalculados && <span className="detalhe"> (calc. {i.diasCalculados})</span>}</td>
        <td>{pessoas(i.equipe)}</td>
        <td style={{ textAlign: "right" }}>{R$(i.custo)}</td>
        <td style={{ textAlign: "right", fontWeight: 700 }}>{R$(i.preco)}</td>
        <td style={{ textAlign: "right", paddingRight: 12, color: i.margemPct < margemMinima ? "var(--perigo)" : undefined }}>{pct(i.margemPct)}</td>
      </tr>
      {aberto && (
        <tr>
          <td colSpan={6} style={{ padding: "4px 16px 16px", background: "var(--bg-suave, transparent)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
              <div>
                <h3 style={{ fontSize: 14, margin: "8px 0 4px" }}>Memória de cálculo</h3>
                <ul style={{ margin: 0, paddingLeft: 18 }}>{i.memoria.map((m, k) => <li key={k}>{m}</li>)}</ul>
                {i.avisos.map((a, k) => <p key={k} className="detalhe" style={{ color: "var(--pendente)", margin: "4px 0 0" }}>⚠ {a}</p>)}
                <h3 style={{ fontSize: 14, margin: "12px 0 4px" }}>Custos</h3>
                <table style={{ borderCollapse: "collapse", fontSize: 13, width: "100%" }}>
                  <tbody>
                    {grupos.map((g) => (
                      <Fragment key={g}>
                        <tr><td colSpan={3} style={{ fontWeight: 700, paddingTop: 6 }}>{ROTULO_GRUPO[g]}</td></tr>
                        {i.custos.filter((c) => c.grupo === g).map((c, k) => (
                          <tr key={`${g}${k}`}>
                            <td style={{ padding: "1px 8px 1px 0" }}>{c.descricao}</td>
                            <td className="detalhe" style={{ whiteSpace: "nowrap", padding: "1px 8px" }}>{c.qtd.toLocaleString("pt-BR")} {c.unidade} × {R$(c.unitario)}</td>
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
                  <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 8 }}>
                    {i.tipo === "servico" && <>
                      <Caixa rotulo="Opcional" v={i.opcional} on={(b) => onMudar({ opcional: b })} />
                      <Caixa rotulo="Em paralelo (2ª equipe)" v={i.paralelo} on={(b) => onMudar({ paralelo: b || undefined })} />
                      {i.usaRobo && <Caixa rotulo="Robô" v={i.robo} on={(b) => onMudar({ robo: b })} />}
                      <Caixa rotulo="Remover" v={i.removido} on={(b) => onMudar({ removido: b || undefined })} />
                    </>}
                  </div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: 2, width: 90 }}>
                      <span className="detalhe">Dias</span>
                      <input key={`d${aj.dias ?? ""}`} defaultValue={campo(aj.dias)} placeholder={String(i.diasCalculados)} inputMode="decimal"
                        onBlur={(e) => onMudar({ dias: num(e.target.value) })} />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: 2, width: 100 }}>
                      <span className="detalhe">Margem %</span>
                      <input key={`m${aj.margem ?? ""}`} defaultValue={campo(aj.margem)} placeholder="da proposta" inputMode="decimal"
                        onBlur={(e) => onMudar({ margem: num(e.target.value) })} />
                    </label>
                    {i.tipo === "servico" && FUNCOES.map((f) => (
                      <label key={f} style={{ display: "flex", flexDirection: "column", gap: 2, width: 96 }}>
                        <span className="detalhe">{ROTULO_FUNCAO[f]}</span>
                        <input type="number" min={0} max={50} value={i.equipe[f]}
                          onChange={(e) => onMudar({ equipe: { ...(aj.equipe || {}), [f]: Number(e.target.value) || 0 } })} />
                      </label>
                    ))}
                  </div>
                  <Extras extras={aj.extras || []} onMudar={(extras) => onMudar({ extras: extras.length ? extras : undefined })} />
                  <label style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 8 }}>
                    <span className="detalhe" style={{ color: precisaJust ? "var(--perigo)" : undefined }}>Justificativa{precisaJust ? " (obrigatória para dias, equipe, margem e custos extras)" : ""}</span>
                    <input value={aj.justificativa || ""} maxLength={500} onChange={(e) => onMudar({ justificativa: e.target.value || undefined })} />
                  </label>
                  {Object.keys(aj).length > 0 && (
                    <button type="button" className="btn-doc" style={{ marginTop: 8 }}
                      onClick={() => onMudar({ dias: null, margem: null, equipe: null, extras: undefined, justificativa: undefined, opcional: undefined, paralelo: undefined, robo: undefined, removido: undefined })}>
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

function Etiqueta({ cor, children }: { cor: string; children: React.ReactNode }) {
  return <span style={{ fontSize: 11, fontWeight: 700, color: cor, border: `1px solid ${cor}`, borderRadius: 8, padding: "0 6px" }}>{children}</span>;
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
      <span className="detalhe">Custos extras (ex.: andaime, guindaste, frete do robô)</span>
      {extras.map((x, k) => (
        <div key={k} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{x.descricao}</span><span>{R$(x.valor)}</span>
          <button type="button" className="btn-doc" onClick={() => onMudar(extras.filter((_, j) => j !== k))} aria-label="Remover custo extra">✕</button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
        <input value={desc} placeholder="Descrição" maxLength={200} onChange={(e) => setDesc(e.target.value)} style={{ flex: 1 }} />
        <input value={valor} placeholder="R$" inputMode="decimal" onChange={(e) => setValor(e.target.value)} style={{ width: 110 }} />
        <button type="button" className="btn-doc" disabled={!desc.trim() || v == null || Number.isNaN(v)}
          onClick={() => { onMudar([...extras, { descricao: desc.trim(), valor: v as number }]); setDesc(""); setValor(""); }}>Incluir</button>
      </div>
    </div>
  );
}
