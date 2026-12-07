"use client";

/** ASP — Questionários de serviço: o Comercial cria o questionário (cliente +
 * tipo), envia o link ao cliente e acompanha até a revisão. */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import TituloPagina from "@/app/components/TituloPagina";
import { ROTULO_SITUACAO, TIPOS_QUESTIONARIO, type SituacaoQuestionario } from "@/lib/questionarios/definicoes";
import PreCadastroCliente from "@/app/components/PreCadastroCliente";

interface Item {
  id: string; token: string; tipo: string; titulo: string; situacao: SituacaoQuestionario; cliente: string | null;
  criado_em: string; respondido_em: string | null; revisado_em: string | null; criado_por: string | null;
}
interface Orgao { id: string; razao_social: string; cidade?: string | null; uf?: string | null; pre_cadastro?: boolean }
interface ContatoOpcao { id: string; nome_completo: string; cargo?: string; ativo?: boolean }

const COR: Record<SituacaoQuestionario, string> = { enviado: "var(--texto-suave)", respondido: "var(--pendente)", em_revisao: "var(--primaria)", revisado: "var(--sucesso)" };
const linkDoQuestionario = (token: string) => (typeof window === "undefined" ? `/q/${token}` : `${window.location.origin}/q/${token}`);

export default function QuestionariosPage() {
  const [itens, setItens] = useState<Item[]>([]);
  const [orgaos, setOrgaos] = useState<Orgao[]>([]);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [novo, setNovo] = useState({ orgaoId: "", tipo: "", contatoId: "" });
  const [contatos, setContatos] = useState<ContatoOpcao[]>([]);
  const [criando, setCriando] = useState(false);
  const [criado, setCriado] = useState<{ id: string; token: string; preenchidos: number } | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"" | SituacaoQuestionario>("");
  const [preCadastro, setPreCadastro] = useState(false);
  const [contatoNovo, setContatoNovo] = useState<string | null>(null);
  const [avisoPre, setAvisoPre] = useState<string[]>([]);

  const carregar = useCallback(async () => {
    const r = await fetch("/api/questionarios", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setErro(d.erro || "Falha ao carregar.");
    else { setItens(d.questionarios || []); setAviso(d.aviso || ""); }
    setCarregando(false);
  }, []);
  useEffect(() => {
    carregar();
    fetch("/api/orgaos").then((r) => r.json()).then((d) => setOrgaos((d.orgaos || []).sort((a: Orgao, b: Orgao) => a.razao_social.localeCompare(b.razao_social, "pt-BR")))).catch(() => {});
  }, [carregar]);

  // Contatos do cliente: o escolhido vai como responsável no questionário.
  useEffect(() => {
    setContatos([]);
    if (!novo.orgaoId) return;
    fetch(`/api/orgaos/${novo.orgaoId}`).then((r) => r.json()).then((d) => {
      const ativos: ContatoOpcao[] = (d.orgao?.contatos || []).filter((c: ContatoOpcao) => c.ativo !== false);
      setContatos(ativos);
      setNovo((n) => ({ ...n, contatoId: (contatoNovo && ativos.some((c) => c.id === contatoNovo) ? contatoNovo : ativos[0]?.id) || "nenhum" }));
    }).catch(() => {});
  }, [novo.orgaoId, contatoNovo]);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true); setErro(null); setCriado(null);
    try {
      const r = await fetch("/api/questionarios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(novo) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha ao criar."); return; }
      setCriado({ id: d.id, token: d.token, preenchidos: d.preenchidos || 0 });
      setNovo({ orgaoId: "", tipo: "", contatoId: "" });
      await carregar();
    } finally { setCriando(false); }
  }

  async function copiar(token: string) {
    try { await navigator.clipboard.writeText(linkDoQuestionario(token)); setCopiado(token); setTimeout(() => setCopiado(null), 2000); }
    catch { prompt("Copie o link:", linkDoQuestionario(token)); }
  }

  const visiveis = useMemo(() => itens.filter((i) => !filtro || i.situacao === filtro), [itens, filtro]);
  const contagem = (s: SituacaoQuestionario) => itens.filter((i) => i.situacao === s).length;

  return (
    <div className="page-larga">
      <TituloPagina titulo="Questionários" subtitulo="Levantamento técnico do cliente para a proposta: envie o link, acompanhe a resposta e revise antes de calcular." />
      {aviso && <p className="erro-texto">{aviso}</p>}
      {erro && <p className="erro-texto" role="alert">{erro}</p>}

      <form className="card" onSubmit={criar}>
        <h2 style={{ marginTop: 0 }}>Novo questionário</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label htmlFor="q-cliente" className="detalhe">Cliente</label>
            <select id="q-cliente" value={novo.orgaoId} required onChange={(e) => { setAvisoPre([]); setNovo((n) => ({ ...n, orgaoId: e.target.value })); }}>
              <option value="">— escolha —</option>
              {orgaos.map((o) => <option key={o.id} value={o.id}>{o.razao_social}{o.cidade ? ` (${o.cidade}${o.uf ? `/${o.uf}` : ""})` : ""}{o.pre_cadastro ? " · pré-cadastro" : ""}</option>)}
            </select>
            <button type="button" className="btn-doc" aria-expanded={preCadastro}
              style={{ marginTop: 4, fontWeight: 600 }}
              onClick={() => setPreCadastro((v) => !v)}>
              {preCadastro ? "Fechar o cadastro rápido" : "Cliente novo? Cadastrar possível cliente"}
            </button>
          </div>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="detalhe">Tipo de serviço</span>
            <select value={novo.tipo} required onChange={(e) => setNovo((n) => ({ ...n, tipo: e.target.value }))}>
              <option value="">— escolha —</option>
              {TIPOS_QUESTIONARIO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
            </select>
          </label>
          {novo.orgaoId && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="detalhe">Responsável no cliente (já vai preenchido)</span>
              <select value={novo.contatoId} onChange={(e) => setNovo((n) => ({ ...n, contatoId: e.target.value }))}>
                {contatos.map((c) => <option key={c.id} value={c.id}>{c.nome_completo}{c.cargo ? ` — ${c.cargo}` : ""}</option>)}
                <option value="nenhum">Nenhum (o cliente preenche)</option>
              </select>
            </label>
          )}
          <button type="submit" className="btn-azul" disabled={criando} style={{ alignSelf: "end" }}>{criando ? "Criando…" : "Criar e gerar link"}</button>
        </div>
        {preCadastro && (
          <PreCadastroCliente
            onCancelar={() => setPreCadastro(false)}
            onCriado={(o, contatoId, avisos) => {
              setAvisoPre(avisos);
              setOrgaos((l) => [...l.filter((x) => x.id !== o.id), o].sort((a, b) => a.razao_social.localeCompare(b.razao_social, "pt-BR")));
              setContatoNovo(contatoId);
              setNovo((n) => ({ ...n, orgaoId: o.id }));
              setPreCadastro(false);
            }}
          />
        )}
        {avisoPre.length > 0 && novo.orgaoId && avisoPre.map((a) => <p key={a} className="detalhe" style={{ margin: "8px 0 0", color: "var(--pendente)" }}>Atenção: {a}</p>)}
        {novo.orgaoId && orgaos.find((o) => o.id === novo.orgaoId)?.pre_cadastro && (
          <p className="detalhe" style={{ margin: "10px 0 0" }}>
            Cliente em pré-cadastro: o questionário pede empresa, CNPJ, cidade/UF, endereço e responsável. Na revisão, use “Completar o cadastro” para trazer as respostas para o cadastro. O CNPJ, a cidade e a UF são exigidos só no Fechar ganho.
          </p>
        )}
        {criado && (
          <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: "var(--sucesso-bg)" }}>
            <strong>Link pronto para enviar ao cliente:</strong>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
              <code style={{ wordBreak: "break-all", fontSize: 13 }}>{linkDoQuestionario(criado.token)}</code>
              <button type="button" className="btn-doc" onClick={() => copiar(criado.token)}>{copiado === criado.token ? "✓ Copiado" : "Copiar link"}</button>
            </div>
            <p className="detalhe" style={{ margin: "6px 0 0" }}>
              O cliente responde sem login. Quando ele enviar, você recebe um aviso.
              {criado.preenchidos > 0 && ` ${criado.preenchidos} campo(s) já vão preenchidos com o cadastro (empresa, CNPJ, local e responsável): o cliente só confere.`}
            </p>
          </div>
        )}
      </form>

      <div className="card">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {([["", `Todos (${itens.length})`], ["respondido", `Para revisar (${contagem("respondido")})`], ["em_revisao", `Em revisão (${contagem("em_revisao")})`],
            ["enviado", `Aguardando cliente (${contagem("enviado")})`], ["revisado", `Revisados (${contagem("revisado")})`]] as const).map(([v, r]) => (
            <button key={v} type="button" className={filtro === v ? "btn-azul" : "btn-doc"} onClick={() => setFiltro(v)}>{r}</button>
          ))}
        </div>
        {carregando ? <p className="vazio">Carregando…</p> : visiveis.length === 0 ? <p className="vazio">Nenhum questionário.</p> : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {visiveis.map((q) => (
              <li key={q.id} style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderTop: "1px solid var(--borda)", flexWrap: "wrap" }}>
                <span style={{ minWidth: 0 }}>
                  <Link href={`/questionarios/${q.id}`} style={{ fontWeight: 700 }}>{q.cliente || "Cliente"}</Link>
                  <span className="detalhe" style={{ display: "block" }}>
                    {q.titulo} · criado em {new Date(q.criado_em).toLocaleDateString("pt-BR")}{q.criado_por ? ` por ${q.criado_por}` : ""}
                    {q.respondido_em ? ` · respondido em ${new Date(q.respondido_em).toLocaleDateString("pt-BR")}` : ""}
                  </span>
                </span>
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: COR[q.situacao] }}>{ROTULO_SITUACAO[q.situacao]}</span>
                  {q.situacao === "enviado" && <button type="button" className="btn-doc" onClick={() => copiar(q.token)}>{copiado === q.token ? "✓ Copiado" : "Copiar link"}</button>}
                  <Link className="btn-doc" href={`/questionarios/${q.id}`}>{q.situacao === "respondido" ? "Revisar" : "Abrir"}</Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
