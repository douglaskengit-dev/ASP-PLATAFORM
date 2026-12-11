"use client";
/** Proposta para o cliente (Word e PDF no modelo da ASP): dados do documento
 *  (Att., contato, pagamento, stand-by, assinatura) e os textos da biblioteca
 *  que entram. GET/PUT /api/propostas/[id]/documento/dados. */
import { useCallback, useEffect, useMemo, useState } from "react";
import ChecklistEditor, { type GrupoCheck } from "./ChecklistEditor";
import DocumentosAsp, { type DocAsp } from "./DocumentosAsp";

interface BlocoTela { id: string; secao: string; secaoRotulo: string; rotulo: string; auto: boolean; ligado: boolean }
interface Assinante { nome: string; cargo: string; telefone: string; celular: string }
interface Info {
  migracao: string | null;
  editavel: boolean;
  numero: string | null;
  dados: Record<string, any>;
  diretor: Assinante;
  assinante: Assinante;
  sugestao: Record<string, any>;
  bibliotecaPadrao: boolean;
  blocos: BlocoTela[];
  anexos?: { id: string; nome: string; tamanho: number; doCliente: boolean }[];
  checklistPadrao?: GrupoCheck[];
  documentosAsp?: DocAsp[];
}

const CAMPOS_TEXTO: { k: string; rotulo: string; sug?: string; largo?: boolean }[] = [
  { k: "titulo", rotulo: "Título (capa)", sug: "titulo", largo: true },
  { k: "ref", rotulo: "Referência (carta)", sug: "ref", largo: true },
  { k: "att", rotulo: "Att. (nome do contato)", sug: "att" },
  { k: "attCargo", rotulo: "Cargo do contato", sug: "attCargo" },
  { k: "tel", rotulo: "Telefone do contato", sug: "tel" },
  { k: "email", rotulo: "E-mail do contato", sug: "email" },
  { k: "inicio", rotulo: "Início dos serviços", sug: "inicio" },
  { k: "prazo", rotulo: "Prazo de execução", sug: "prazo" },
  { k: "impostos", rotulo: "Impostos", sug: "impostos" },
  { k: "codigoServico", rotulo: "Código do serviço (LC), ex.: 7.10" },
];

export default function DocumentoCliente({ id, sujo, temDocumento }: { id: string; sujo: boolean; temDocumento: boolean }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [d, setD] = useState<Record<string, any>>({});
  const [mudou, setMudou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [docsAsp, setDocsAsp] = useState<DocAsp[]>([]);

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/propostas/${id}/documento/dados`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(j.erro || "Falha ao carregar os dados do documento."); return; }
    setInfo(j);
    setDocsAsp(j.documentosAsp || []);
    setD({ ...j.dados, assinante: { ...j.assinante, ...(j.dados?.assinante || {}) } });
    setMudou(false);
  }, [id]);
  useEffect(() => { carregar(); }, [carregar]);
  // Dados do documento são salvos à parte da barra da proposta: avisam também
  // ao sair da página com alteração pendente.
  useEffect(() => {
    if (!mudou) return;
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [mudou]);

  const porSecao = useMemo(() => {
    const m = new Map<string, BlocoTela[]>();
    for (const b of info?.blocos || []) { if (!m.has(b.secaoRotulo)) m.set(b.secaoRotulo, []); m.get(b.secaoRotulo)!.push(b); }
    return Array.from(m.entries());
  }, [info]);

  if (!info) return <div className="card">{erro ? <p className="erro-texto" role="alert">{erro}</p> : <p className="detalhe">Carregando o documento…</p>}</div>;
  const ed = info.editavel;
  const s = info.sugestao;
  const mudar = (k: string, v: any) => { setD((x) => ({ ...x, [k]: v })); setMudou(true); setOk(null); };
  const mudarAss = (k: keyof Assinante, v: string) => { setD((x) => ({ ...x, assinante: { ...(x.assinante || {}), [k]: v } })); setMudou(true); setOk(null); };
  const ligado = (b: BlocoTela) => d.blocos?.[b.id] ?? b.auto;
  const alternar = (b: BlocoTela, v: boolean) => {
    const bl = { ...(d.blocos || {}) };
    if (v === b.auto) delete bl[b.id]; else bl[b.id] = v;
    mudar("blocos", bl);
  };

  async function salvar() {
    setOcupado(true); setErro(null); setOk(null);
    try {
      const r = await fetch(`/api/propostas/${id}/documento/dados`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dados: d }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.erro || "Falha ao salvar."); return; }
      setOk("Dados do documento salvos."); await carregar();
    } finally { setOcupado(false); }
  }
  function usarQuestionario() {
    const n = { ...d };
    for (const k of ["att", "attCargo", "tel", "email"]) if (!n[k] && s[k]) n[k] = s[k];
    setD(n); setMudou(true);
  }

  const aviso = sujo || mudou ? " Salve antes de baixar para ver as mudanças." : "";
  const rotuloBaixar = temDocumento ? "enviado" : "";
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <strong>Proposta para o cliente</strong>
        <span className="detalhe">{info.numero ? `Nº ${info.numero}` : "O número (NN/MG/AA) é dado na aprovação."}</span>
        <span style={{ flex: 1 }} />
        <a className="btn-doc" href={`/api/propostas/${id}/documento?formato=docx`}>Baixar Word {rotuloBaixar}</a>
        <a className="btn-doc" href={`/api/propostas/${id}/documento?formato=pdf`}>Baixar PDF {rotuloBaixar}</a>
      </div>
      <p className="detalhe" style={{ margin: 0 }}>
        Modelo das propostas da ASP: capa, carta, introdução, equipamentos, escopo, premissas, check list, preços por item, fornecimentos,
        stand-by e termos. Os textos vêm da biblioteca, escolhidos pelos serviços calculados; não mostra custo nem margem.{aviso}
      </p>
      {info.migracao && <p className="erro-texto" role="alert" style={{ margin: 0 }}>{info.migracao}</p>}
      {erro && <p className="erro-texto" role="alert" style={{ margin: 0 }}>{erro}</p>}
      {ok && <p className="detalhe" role="status" style={{ margin: 0, color: "var(--sucesso)", fontWeight: 600 }}>{ok}</p>}
      {ed && mudou && (
        <p role="status" style={{ margin: 0, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span className="chip chip-aviso">Dados do documento com alterações não salvas</span>
          <button type="button" className="btn btn-sm" disabled={ocupado} onClick={salvar}>{ocupado ? "Salvando…" : "Salvar dados do documento"}</button>
        </p>
      )}

      {!info.migracao && (
        <details>
          <summary style={{ cursor: "pointer" }}>Dados do documento {ed ? "(editar)" : "(somente leitura: proposta enviada)"}</summary>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginTop: 12 }}>
            {CAMPOS_TEXTO.map((c) => (
              <label key={c.k} style={{ display: "flex", flexDirection: "column", gap: 4, gridColumn: c.largo ? "1 / -1" : undefined }}>
                <span className="detalhe">{c.rotulo}</span>
                <input value={d[c.k] || ""} disabled={!ed} maxLength={c.largo ? 400 : 200} placeholder={c.sug ? s[c.sug] || "" : ""} onChange={(e) => mudar(c.k, e.target.value)} />
              </label>
            ))}
            {ed && (s.att || s.email || s.tel) && (
              <p className="detalhe" style={{ gridColumn: "1 / -1", margin: 0 }}>
                Em branco, o campo usa o texto de exemplo (cinza). <button type="button" className="btn-sec btn-sm" onClick={usarQuestionario}>Copiar o contato do questionário</button>
              </p>
            )}
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="detalhe">Condições de pagamento (uma por linha)</span>
              <textarea value={d.pagamento || ""} disabled={!ed} rows={3} maxLength={3000} placeholder={s.pagamento} onChange={(e) => mudar("pagamento", e.target.value)} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="detalhe">Observações dos preços (uma por linha)</span>
              <textarea value={d.observacoes || ""} disabled={!ed} rows={3} maxLength={3000} placeholder="Ex.: Estamos considerando trabalhar aos sábados;" onChange={(e) => mudar("observacoes", e.target.value)} />
            </label>
            {([
              ["standbyEmOperacao", "em operação", 0], ["standbyForaOperacao", "fora de operação", 0],
              ...(s.standbyTitulos ? [["standbyFase2EmOperacao", "em operação", 1], ["standbyFase2ForaOperacao", "fora de operação", 1]] : []),
            ] as [string, string, number][]).map(([k, rot, f]) => (
              <label key={k} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="detalhe">Stand-by {rot} (R$/dia){s.standbyTitulos ? ` · ${s.standbyTitulos[f]}` : ""}</span>
                <input value={d[k] ?? ""} disabled={!ed} inputMode="decimal" placeholder={`Sugestão: ${Number(s[k] || 0).toLocaleString("pt-BR")}`}
                  onChange={(e) => mudar(k, e.target.value === "" ? null : e.target.value.replace(/\./g, "").replace(",", "."))} />
              </label>
            ))}
          </div>

          <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Tabela de preços</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {([
              ["mobDesmobSeparadas", "Mobilização e desmobilização em linhas separadas (metade do preço da mobilização em cada uma)", true],
              ["precoPorM3", "Limpeza em R$/m³ de lodo, com o total consolidado para o volume", !!s.temSedimento],
              ["embutirInspecao", "Inspeção (visual, batimetria) dentro do preço da limpeza do mesmo equipamento", !!s.temInspecaoComLimpeza],
            ] as [string, string, boolean][]).filter(([, , ok]) => ok).map(([k, rot]) => (
              <label key={k} style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: 13 }}>
                <input type="checkbox" checked={d[k] === true} disabled={!ed} onChange={(e) => mudar(k, e.target.checked || null)} />
                <span>{rot}</span>
              </label>
            ))}
            <span className="detalhe">O total da proposta não muda: só a forma de apresentar os preços ao cliente.</span>
          </div>

          <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Seções opcionais</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {([
              ["comCronograma", "Incluir a seção Cronograma e Histograma (etapas com a duração, mão de obra e gráfico de pessoas por etapa, tirados do cálculo)"],
              ["comHistorico", "Incluir a seção Histórico e capacidade da ASP"],
              ["codigoNosTermos", "Mostrar o código do serviço (LC) também nos Termos e condições"],
            ] as [string, string][]).map(([k, rot]) => (
              <label key={k} style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: 13 }}>
                <input type="checkbox" checked={d[k] === true} disabled={!ed} onChange={(e) => mudar(k, e.target.checked || null)} />
                <span>{rot}</span>
              </label>
            ))}
            <span className="detalhe">Vêm desligadas: marque só o que esta proposta deve levar.</span>
          </div>

          <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Medição e faturamento</h3>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 320 }}>
            <span className="detalhe">Período da nota dos termos (dias)</span>
            <input value={d.diasMedicao ?? ""} disabled={!ed} inputMode="numeric" placeholder="Padrão: 30"
              onChange={(e) => mudar("diasMedicao", e.target.value.replace(/\D/g, "") === "" ? null : Number(e.target.value.replace(/\D/g, "")))} />
            <span className="detalhe">A nota sai sempre: “Para projetos com duração superior a {d.diasMedicao || 30} dias, a Contratada realizará a medição e o faturamento dos serviços a cada período de {d.diasMedicao || 30} dias.”</span>
          </label>

          <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Desenho e imagens do cliente</h3>
          {(info.anexos || []).length === 0
            ? <p className="detalhe" style={{ margin: 0 }}>Nenhuma imagem anexada ao questionário. Anexe o desenho do tanque e as fotos em “Fotos e desenhos”, no questionário (JPG, PNG ou WebP; PDF e DWG não entram no documento).</p>
            : <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {(info.anexos || []).map((a) => {
                  const lista: { id: string; legenda?: string }[] = Array.isArray(d.anexos) ? d.anexos : [];
                  const sel = lista.find((x) => x.id === a.id);
                  return (
                    <div key={a.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
                      <label style={{ display: "flex", gap: 6, alignItems: "baseline", minWidth: 260, flex: "1 1 260px" }}>
                        <input type="checkbox" checked={!!sel} disabled={!ed || (!sel && lista.length >= 12)}
                          onChange={(e) => mudar("anexos", e.target.checked ? [...lista, { id: a.id }] : lista.filter((x) => x.id !== a.id))} />
                        <span>{a.nome} <span className="detalhe">({Math.max(1, Math.round(a.tamanho / 1024)).toLocaleString("pt-BR")} KB{a.doCliente ? " · enviado pelo cliente" : ""})</span></span>
                      </label>
                      {sel ? <input value={sel.legenda || ""} disabled={!ed} maxLength={200} placeholder="Legenda (opcional), ex.: Desenho do tanque" style={{ flex: "1 1 240px" }}
                        onChange={(e) => mudar("anexos", lista.map((x) => (x.id === a.id ? { ...x, legenda: e.target.value } : x)))} /> : null}
                    </div>
                  );
                })}
                <span className="detalhe">As imagens marcadas saem no Escopo, depois da tabela do equipamento, duas por linha, na ordem em que foram marcadas.</span>
              </div>}

          <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Check list das atividades</h3>
          <ChecklistEditor valor={Array.isArray(d.checklist) && d.checklist.length ? d.checklist : null} padrao={info.checklistPadrao || []} podeEditar={ed}
            onMudar={(v) => mudar("checklist", v || undefined)} />

          <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Documentos da ASP (anexo)</h3>
          <DocumentosAsp lista={docsAsp} marcados={Array.isArray(d.documentosAsp) ? d.documentosAsp : []} podeEditar={ed}
            onLista={setDocsAsp} onMarcados={(ids) => mudar("documentosAsp", ids)} />

          <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Assinatura</h3>
          <p className="detalhe" style={{ margin: "0 0 6px" }}>
            Assinam o diretor ({info.diretor.nome}) e quem gera a proposta. Os telefones ficam guardados para as próximas propostas.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            {(["nome", "cargo", "telefone", "celular"] as const).map((k) => (
              <label key={k} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="detalhe">{{ nome: "Nome", cargo: "Cargo", telefone: "Telefone", celular: "Celular" }[k]}</span>
                <input value={d.assinante?.[k] || ""} disabled={!ed} maxLength={120} onChange={(e) => mudarAss(k, e.target.value)} />
              </label>
            ))}
          </div>

          <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Textos que entram</h3>
          <p className="detalhe" style={{ margin: "0 0 6px" }}>
            Marcados pelos serviços da proposta (“automático”). Desmarque o que não se aplica ou marque um texto opcional.
            {info.bibliotecaPadrao ? " Usando os textos padrão do sistema." : ""}
          </p>
          {porSecao.map(([secao, bls]) => (
            <fieldset key={secao} style={{ border: "1px solid var(--borda)", borderRadius: 6, padding: "6px 10px", marginBottom: 8 }}>
              <legend className="detalhe">{secao}</legend>
              {bls.map((b) => (
                <label key={b.id} style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: 13, margin: "2px 0" }}>
                  <input type="checkbox" checked={ligado(b)} disabled={!ed} onChange={(e) => alternar(b, e.target.checked)} />
                  <span>{b.rotulo}{b.auto ? <span className="detalhe"> · automático</span> : null}</span>
                </label>
              ))}
            </fieldset>
          ))}

          {ed && (
            <p style={{ textAlign: "right", margin: "10px 0 0" }}>
              <button type="button" className="btn" disabled={ocupado || !mudou} onClick={salvar}>{ocupado ? "Salvando…" : "Salvar dados do documento"}</button>
            </p>
          )}
        </details>
      )}
    </div>
  );
}
