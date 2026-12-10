"use client";

/** ASP — Propostas do Comercial: lista e criação a partir de questionários
 * revisados (docs/ESPEC-CALCULO-PROPOSTA.md, seção 9). */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import TituloPagina from "@/app/components/TituloPagina";
import ExportarCalculo from "./ExportarCalculo";
import { formatarMoeda } from "@/lib/extenso";
import { ROTULO_SITUACAO_PROPOSTA, type SituacaoProposta } from "@/lib/propostas/situacao";

interface Item {
  id: string; titulo: string; situacao: SituacaoProposta; local: string | null; cliente: string | null;
  preco_total: number | null; margem_total_pct: number | null; prazo_dias: number | null; estimada: boolean;
  atualizado_em: string; criado_por: string | null; numero_revisao: number;
}
interface Orgao { id: string; razao_social: string; cidade?: string; uf?: string }
interface Q { id: string; titulo: string; situacao: string; revisado_em: string | null }

const CHIP_SITUACAO: Partial<Record<SituacaoProposta, string>> = {
  em_aprovacao: "chip-aviso", aprovada: "chip-info", enviada: "chip-info",
  aceita: "chip-sucesso", aceita_parcial: "chip-sucesso", recusada: "chip-perigo",
};

export default function PropostasPage() {
  const router = useRouter();
  const [itens, setItens] = useState<Item[]>([]);
  const [orgaos, setOrgaos] = useState<Orgao[]>([]);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [orgaoId, setOrgaoId] = useState("");
  const [qs, setQs] = useState<Q[] | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [criando, setCriando] = useState(false);
  const [busca, setBusca] = useState("");
  const [fSituacao, setFSituacao] = useState("");

  const carregar = useCallback(async () => {
    const r = await fetch("/api/propostas", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setErro(d.erro || "Falha ao carregar.");
    else { setItens(d.propostas || []); setAviso(d.aviso || ""); }
    setCarregando(false);
  }, []);
  useEffect(() => {
    carregar();
    // Atalho do questionário revisado: /propostas?cliente=<id> já escolhe o cliente.
    const cliente = new URLSearchParams(window.location.search).get("cliente");
    if (cliente) setOrgaoId(cliente);
    fetch("/api/orgaos").then((r) => r.json()).then((d) => setOrgaos((d.orgaos || []).sort((a: Orgao, b: Orgao) => a.razao_social.localeCompare(b.razao_social, "pt-BR")))).catch(() => {});
  }, [carregar]);

  useEffect(() => {
    setQs(null); setMarcados(new Set());
    if (!orgaoId) return;
    fetch(`/api/questionarios?orgao=${encodeURIComponent(orgaoId)}`, { cache: "no-store" }).then((r) => r.json()).then((d) => {
      const lista: Q[] = d.questionarios || [];
      setQs(lista);
      setMarcados(new Set(lista.filter((q) => q.situacao === "revisado").map((q) => q.id)));
    }).catch(() => setQs([]));
  }, [orgaoId]);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true); setErro(null);
    try {
      const r = await fetch("/api/propostas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgaoId, questionarioIds: Array.from(marcados) }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha ao criar."); return; }
      router.push(`/propostas/${d.id}`);
    } finally { setCriando(false); }
  }

  const filtrados = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return itens.filter((p) => (!fSituacao || p.situacao === fSituacao)
      && (!b || `${p.titulo} ${p.cliente || ""} ${p.local || ""}`.toLowerCase().includes(b)));
  }, [itens, busca, fSituacao]);
  const situacoes = Array.from(new Set(itens.map((p) => p.situacao)));

  const revisados = (qs || []).filter((q) => q.situacao === "revisado");
  const pendentes = (qs || []).filter((q) => q.situacao !== "revisado");

  return (
    <div className="page-larga">
      <TituloPagina titulo="Propostas" subtitulo="Cálculo da proposta a partir dos questionários revisados: dias, custos, preço e margem de cada serviço." />
      <p className="detalhe" style={{ marginTop: 0 }}><Link href="/propostas/biblioteca">Biblioteca de textos da proposta para o cliente</Link> (textos por serviço, numeração e assinatura)</p>
      {aviso && <p className="erro-texto">{aviso}</p>}
      {erro && <p className="erro-texto" role="alert">{erro}</p>}

      <form className="card" onSubmit={criar}>
        <h2 style={{ marginTop: 0 }}>Nova proposta</h2>
        <label style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 480 }}>
          <span className="detalhe">Cliente</span>
          <select value={orgaoId} required onChange={(e) => setOrgaoId(e.target.value)}>
            <option value="">— escolha —</option>
            {orgaos.map((o) => <option key={o.id} value={o.id}>{o.razao_social}{o.cidade ? ` (${o.cidade}/${o.uf})` : ""}</option>)}
          </select>
        </label>
        {orgaoId && qs === null && <p className="vazio">Carregando questionários…</p>}
        {qs && (
          <div style={{ marginTop: 12 }}>
            <span className="detalhe">Questionários do mesmo local que entram na proposta</span>
            {revisados.length === 0 && <p className="detalhe" style={{ color: "var(--pendente)" }}>Nenhum questionário revisado deste cliente. <Link href="/questionarios">Ir para Questionários</Link></p>}
            <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0 }}>
              {revisados.map((q) => (
                <li key={q.id}>
                  <label style={{ display: "flex", gap: 8, alignItems: "center", padding: "4px 0" }}>
                    <input type="checkbox" checked={marcados.has(q.id)} onChange={(e) => setMarcados((m) => {
                      const n = new Set(m); if (e.target.checked) n.add(q.id); else n.delete(q.id); return n;
                    })} />
                    {q.titulo}
                    <span className="detalhe">revisado em {q.revisado_em ? new Date(q.revisado_em).toLocaleDateString("pt-BR") : "—"}</span>
                  </label>
                </li>
              ))}
            </ul>
            {pendentes.length > 0 && <p className="detalhe" style={{ margin: "6px 0 0" }}>{pendentes.length} questionário(s) ainda sem revisão não aparecem aqui.</p>}
            <p className="detalhe" style={{ margin: "6px 0 0" }}>Locais diferentes viram propostas separadas (a mobilização muda).</p>
          </div>
        )}
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
          <button type="submit" className="btn-azul" disabled={criando || !marcados.size}>{criando ? "Calculando…" : "Calcular proposta"}</button>
          {!criando && !marcados.size && <span className="detalhe">{orgaoId ? "Marque ao menos um questionário revisado." : "Escolha o cliente."}</span>}
        </div>
      </form>

      <ExportarCalculo />

      <div className="card">
        {itens.length > 0 && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 8 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "2 1 220px" }}>
              <span className="detalhe">Buscar</span>
              <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Título, cliente ou local" />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 160px" }}>
              <span className="detalhe">Situação</span>
              <select value={fSituacao} onChange={(e) => setFSituacao(e.target.value)}>
                <option value="">Todas</option>
                {situacoes.map((x) => <option key={x} value={x}>{ROTULO_SITUACAO_PROPOSTA[x] || x}</option>)}
              </select>
            </label>
            {(busca || fSituacao) && <button type="button" className="btn-sec" onClick={() => { setBusca(""); setFSituacao(""); }}>Limpar</button>}
          </div>
        )}
        {carregando ? <p className="vazio">Carregando…</p> : itens.length === 0 ? <p className="vazio">Nenhuma proposta ainda. Escolha um cliente acima e marque os questionários revisados para calcular a primeira.</p> : filtrados.length === 0 ? <p className="vazio">Nenhuma proposta com esses filtros.</p> : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {filtrados.map((p) => (
              <li key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderTop: "1px solid var(--borda)", flexWrap: "wrap" }}>
                <span style={{ minWidth: 0 }}>
                  <Link href={`/propostas/${p.id}`} style={{ fontWeight: 700 }}>{p.titulo}</Link>
                  {p.numero_revisao > 1 && <span className="detalhe" style={{ fontWeight: 700, display: "inline" }}> · Rev. {p.numero_revisao}</span>}
                  <span className="detalhe" style={{ display: "block" }}>
                    {p.cliente || "Cliente"}{p.local ? ` · ${p.local}` : ""} · atualizada em {new Date(p.atualizado_em).toLocaleDateString("pt-BR")}{p.criado_por ? ` · ${p.criado_por}` : ""}
                  </span>
                </span>
                <span style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  {p.preco_total != null && <strong>R$ {formatarMoeda(p.preco_total)}</strong>}
                  {p.prazo_dias != null && <span className="detalhe">{Number(p.prazo_dias).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} dias</span>}
                  {p.margem_total_pct != null && <span className="detalhe">margem {p.margem_total_pct.toLocaleString("pt-BR")}%</span>}
                  {p.estimada && <span className="chip chip-pendente">Estimada</span>}
                  <span className={`chip ${CHIP_SITUACAO[p.situacao] || "chip-neutro"}`}>{ROTULO_SITUACAO_PROPOSTA[p.situacao] || p.situacao}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
