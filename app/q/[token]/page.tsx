"use client";

/** Questionário de serviço respondido pelo cliente, sem login (link
 * /q/<token> enviado pelo Comercial). Salva rascunho e envia para a ASP;
 * pode reenviar enquanto a revisão não começou. Uma cópia local evita
 * perder o que foi digitado se a página fechar. */
import { useCallback, useEffect, useRef, useState } from "react";
import Formulario from "@/app/components/questionario/Formulario";
import Anexos, { type AnexoUi } from "@/app/components/questionario/Anexos";
import { QUESTIONARIOS, pendencias, type Respostas, type TipoQuestionario } from "@/lib/questionarios/definicoes";

interface Dados { tipo: TipoQuestionario; cliente: string | null; situacao: string; editavel: boolean; respondido_em: string | null; respostas: Respostas | null; anexos: AnexoUi[] }

const chaveLocal = (t: string) => `asp-questionario-${t}`;

export default function QuestionarioPublico({ params }: { params: { token: string } }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [valores, setValores] = useState<Respostas>({});
  const [anexos, setAnexos] = useState<AnexoUi[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [enviadoAgora, setEnviadoAgora] = useState(false);
  const mudou = useRef(false);

  useEffect(() => {
    fetch(`/api/q/${params.token}`, { cache: "no-store" }).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Não foi possível abrir o questionário."); return; }
      setDados(d);
      setAnexos(d.anexos || []);
      let v: Respostas = d.respostas || {};
      // Rascunho local mais novo que o salvo no servidor (página fechada sem salvar).
      try {
        const local = JSON.parse(window.localStorage.getItem(chaveLocal(params.token)) || "null");
        if (local && d.editavel && local.respostas) v = local.respostas;
      } catch { /* sem armazenamento local */ }
      setValores(v);
    }).catch(() => setErro("Sem conexão. Tente de novo."));
  }, [params.token]);

  const alterar = useCallback((v: Respostas) => {
    setValores(v); mudou.current = true; setMsg(null);
    try { window.localStorage.setItem(chaveLocal(params.token), JSON.stringify({ respostas: v, em: Date.now() })); } catch { /* ignora */ }
  }, [params.token]);

  useEffect(() => {
    const aviso = (e: BeforeUnloadEvent) => { if (mudou.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, []);

  async function salvar(enviar: boolean) {
    if (!dados) return;
    if (enviar) {
      const faltam = pendencias(QUESTIONARIOS[dados.tipo], valores).filter((p) => p.tipo === "falta").length;
      if (faltam && !confirm(`Há ${faltam} informação(ões) importante(s) em branco. Elas ajudam a ASP a preparar a proposta com precisão.\n\nEnviar assim mesmo?`)) return;
    }
    setOcupado(true); setErro(null); setMsg(null);
    try {
      const r = await fetch(`/api/q/${params.token}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ respostas: valores, enviar }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha ao salvar. Tente de novo."); return; }
      mudou.current = false;
      try { window.localStorage.removeItem(chaveLocal(params.token)); } catch { /* ignora */ }
      if (enviar) { setEnviadoAgora(true); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else setMsg("Rascunho salvo. Você pode continuar depois pelo mesmo link.");
    } catch { setErro("Sem conexão. Suas respostas continuam neste aparelho; tente de novo."); }
    finally { setOcupado(false); }
  }

  const def = dados ? QUESTIONARIOS[dados.tipo] : null;

  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: "20px 16px 120px" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
        <img src="/assets/asp-logo.svg" alt="ASP — Advanced Services Provider" style={{ height: 46 }} />
      </header>
      {erro && !dados && <p className="erro-texto" role="alert">{erro}</p>}
      {!dados && !erro && <p className="vazio">Carregando…</p>}
      {dados && def && (
        <>
          <h1 style={{ fontSize: 22, margin: "0 0 4px", color: "var(--primaria)" }}>Questionário de {def.titulo}</h1>
          {dados.cliente && <p className="detalhe" style={{ margin: "0 0 10px" }}>{dados.cliente}</p>}

          {(!dados.editavel || enviadoAgora) ? (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>✓ Questionário recebido</h2>
              <p style={{ margin: 0 }}>
                Obrigado! A equipe da ASP vai analisar as respostas e preparar a proposta.
                {dados.editavel && enviadoAgora && " Se precisar corrigir algo, você ainda pode alterar e enviar de novo por este link enquanto a análise não começar."}
              </p>
              {dados.editavel && enviadoAgora && (
                <button type="button" className="btn-doc" style={{ marginTop: 12 }} onClick={() => setEnviadoAgora(false)}>Ver e alterar as respostas</button>
              )}
            </div>
          ) : (
            <>
              <p className="detalhe" style={{ margin: "0 0 16px" }}>
                Preencha com a maior precisão possível e use as unidades indicadas. Os campos marcados como <strong>importante</strong> são usados
                no cálculo da proposta. Você pode salvar e continuar depois pelo mesmo link. Dúvidas? Fale com a ASP.
              </p>
              {dados.respondido_em && <p className="detalhe" style={{ color: "var(--sucesso)" }}>Já enviado em {new Date(dados.respondido_em).toLocaleString("pt-BR")}. Você pode alterar e enviar de novo.</p>}
              <Formulario def={def} valores={valores} onChange={alterar} />
              <Anexos api={`/api/q/${params.token}/anexos`} lista={anexos} pedidos={def.anexos} podeEditar onMudou={setAnexos} />
              <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 20, background: "var(--bg-card)", borderTop: "1px solid var(--borda)", boxShadow: "0 -4px 16px rgba(0,0,0,.12)" }}>
                <div style={{ maxWidth: 860, margin: "0 auto", padding: "12px 16px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <span className="detalhe" role="status" style={{ marginRight: "auto" }}>{erro ? <span className="erro-texto">{erro}</span> : msg}</span>
                  <button type="button" className="btn-doc" disabled={ocupado} onClick={() => salvar(false)}>Salvar rascunho</button>
                  <button type="button" className="btn-azul" disabled={ocupado} onClick={() => salvar(true)}>{ocupado ? "Enviando…" : "Enviar para a ASP"}</button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
