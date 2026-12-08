"use client";

/** Questionário de serviço respondido pelo cliente, sem login (link
 * /q/<token> enviado pelo Comercial). Salva rascunho e envia para a ASP;
 * pode reenviar enquanto a revisão não começou. Uma cópia local evita
 * perder o que foi digitado se a página fechar. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Formulario, { idDoCampo } from "@/app/components/questionario/Formulario";
import Anexos, { type AnexoUi } from "@/app/components/questionario/Anexos";
import { QUESTIONARIOS, definicaoDoCliente, pendencias, type Pendencia, type Respostas, type TipoQuestionario } from "@/lib/questionarios/definicoes";

interface Dados {
  tipo: TipoQuestionario; cliente: string | null; situacao: string; editavel: boolean; respondido_em: string | null;
  atualizado_em: string | null; respostas: Respostas | null; anexos: AnexoUi[];
}

const LINK: React.CSSProperties = { background: "none", border: 0, color: "var(--primaria)", font: "inherit", fontWeight: 600, cursor: "pointer", textDecoration: "underline" };

const chaveLocal = (t: string) => `asp-questionario-${t}`;

/** Leva a tela até o campo e põe o cursor nele. */
function irPara(caminho: string) {
  const el = document.getElementById(idDoCampo(caminho)) || document.getElementById(idDoCampo(caminho.split(".")[0]));
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const alvo = el.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea");
  window.setTimeout(() => alvo?.focus({ preventScroll: true }), 350);
}

export default function QuestionarioPublico({ params }: { params: { token: string } }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [valores, setValores] = useState<Respostas>({});
  const [anexos, setAnexos] = useState<AnexoUi[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [enviadoAgora, setEnviadoAgora] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [mostrarFaltas, setMostrarFaltas] = useState(false);
  const [preenchidoNoCadastro, setPreenchidoNoCadastro] = useState(false);
  const mudou = useRef(false);

  useEffect(() => {
    fetch(`/api/q/${params.token}`, { cache: "no-store" }).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Não foi possível abrir o questionário."); return; }
      setDados(d);
      setAnexos(d.anexos || []);
      let v: Respostas = d.respostas || {};
      setPreenchidoNoCadastro(!d.respondido_em && Object.keys(v).length > 0);
      // Rascunho local mais novo que o salvo no servidor (página fechada sem salvar).
      try {
        const local = JSON.parse(window.localStorage.getItem(chaveLocal(params.token)) || "null");
        const doServidor = d.atualizado_em ? Date.parse(d.atualizado_em) : 0;
        if (local && d.editavel && local.respostas && Number(local.em) > doServidor) { v = local.respostas; mudou.current = true; }
        else if (local) window.localStorage.removeItem(chaveLocal(params.token));
      } catch { /* sem armazenamento local */ }
      setValores(v);
    }).catch(() => setErro("Sem conexão. Tente de novo."));
  }, [params.token]);

  // Mensagem de "salvo" some sozinha.
  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), 6000);
    return () => window.clearTimeout(t);
  }, [msg]);

  const alterar = useCallback((v: Respostas) => {
    setValores(v); mudou.current = true; setMsg(null);
    try { window.localStorage.setItem(chaveLocal(params.token), JSON.stringify({ respostas: v, em: Date.now() })); } catch { /* ignora */ }
  }, [params.token]);

  useEffect(() => {
    const aviso = (e: BeforeUnloadEvent) => { if (mudou.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, []);

  // Sem as perguntas internas (o Comercial responde na revisão).
  const def = useMemo(() => (dados ? definicaoDoCliente(QUESTIONARIOS[dados.tipo]) : null), [dados]);
  const pend = useMemo(() => (def ? pendencias(def, valores) : []), [def, valores]);
  const faltas = pend.filter((p) => p.tipo === "falta");
  const conferir = pend.filter((p) => p.tipo === "verificar");
  const custos = pend.filter((p) => p.tipo === "custo");
  // "Confira" aparece sempre; "em branco" só depois de tentar enviar (para não assustar no início).
  const avisos = useMemo(() => {
    const a: Record<string, string> = {};
    for (const p of pend) {
      if (p.tipo === "verificar" || (p.tipo === "falta" && mostrarFaltas)) a[p.campo] = p.tipo === "falta" ? "Em branco: usado no preço." : p.texto;
    }
    return a;
  }, [pend, mostrarFaltas]);

  async function salvar(enviar: boolean) {
    if (!dados) return;
    setOcupado(true); setErro(null); setMsg(null);
    try {
      const r = await fetch(`/api/q/${params.token}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ respostas: valores, enviar }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha ao salvar. Tente de novo."); return; }
      mudou.current = false;
      try { window.localStorage.removeItem(chaveLocal(params.token)); } catch { /* ignora */ }
      if (enviar) { setEnviadoAgora(true); setRevisando(false); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else setMsg("Salvo. Você pode fechar e continuar depois pelo mesmo link.");
    } catch { setErro("Sem conexão. Suas respostas continuam neste aparelho; tente de novo."); }
    finally { setOcupado(false); }
  }

  function revisar() {
    setMostrarFaltas(true);
    setRevisando(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function corrigir(p: Pendencia) {
    setRevisando(false);
    window.setTimeout(() => irPara(p.campo), 50);
  }

  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: "20px 16px 140px" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
        <img src="/assets/asp-logo.svg" alt="ASP — Advanced Services Provider" style={{ height: 46 }} />
      </header>
      {erro && !dados && <p className="erro-texto" role="alert">{erro}</p>}
      {!dados && !erro && <p className="vazio">Carregando…</p>}
      {dados && def && (
        <>
          <h1 style={{ fontSize: 22, margin: "0 0 4px", color: "var(--primaria)" }}>Questionário: {def.titulo}</h1>
          {dados.cliente && <p className="detalhe" style={{ margin: "0 0 14px" }}>{dados.cliente}</p>}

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
          ) : revisando ? (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <h2 style={{ margin: 0 }}>Revisar e enviar</h2>
              {faltas.length === 0 && conferir.length === 0
                ? <p style={{ margin: 0, color: "var(--sucesso)", fontWeight: 600 }}>✓ Todas as informações usadas no preço estão preenchidas.</p>
                : <p style={{ margin: 0 }}>Você pode enviar assim mesmo, mas com estes itens a ASP consegue um preço mais preciso e sem precisar ligar para tirar dúvidas:</p>}
              {[{ t: "Em branco", l: faltas }, { t: "Confira", l: conferir }].map((g) => g.l.length > 0 && (
                <div key={g.t}>
                  <strong style={{ fontSize: 14 }}>{g.t} ({g.l.length})</strong>
                  <ul style={{ margin: "6px 0 0", paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 4 }}>
                    {g.l.map((p) => (
                      <li key={p.campo}>
                        <button type="button" style={{ ...LINK, textAlign: "left", padding: "6px 0", minHeight: 36 }} onClick={() => corrigir(p)}>
                          {p.rotulo}{g.t === "Confira" ? ` — ${p.texto}` : ""} ›
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {custos.length > 0 && (
                <div>
                  <strong style={{ fontSize: 14 }}>Com as suas respostas, a proposta vai incluir:</strong>
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{custos.map((p) => <li key={p.campo} className="detalhe">{p.texto}</li>)}</ul>
                </div>
              )}
              <p className="detalhe" style={{ margin: 0 }}>{anexos.length ? `${anexos.length} arquivo(s) anexado(s).` : "Nenhuma foto ou desenho anexado (opcional, mas ajuda muito)."}</p>
              {erro && <p className="erro-texto" role="alert" style={{ margin: 0 }}>{erro}</p>}
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button type="button" className="btn-azul" disabled={ocupado} onClick={() => salvar(true)}>{ocupado ? "Enviando…" : "Enviar para a ASP"}</button>
                <button type="button" className="btn-doc" disabled={ocupado} onClick={() => setRevisando(false)}>Voltar e completar</button>
              </div>
            </div>
          ) : (
            <>
              <div className="card" style={{ marginBottom: 16, fontSize: 14, lineHeight: 1.55 }}>
                <p style={{ margin: "0 0 8px" }}>
                  Com estas respostas a ASP prepara a proposta <strong>sem precisar de visita técnica</strong>. Leva cerca de 10 a 15 minutos.
                </p>
                <p style={{ margin: "0 0 8px" }}>
                  Tenha em mãos as <strong>medidas dos equipamentos</strong> e, se possível, <strong>fotos</strong> deles e do acesso.
                  Os campos com <span style={{ background: "var(--primaria-claro)", color: "var(--primaria)", borderRadius: 999, padding: "1px 7px", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>usado no preço</span> são os mais importantes; o resto ajuda a planejar.
                </p>
                <p style={{ margin: 0 }}>Não sabe uma resposta? Deixe em branco ou escreva em Comentários. Dá para salvar e continuar depois pelo mesmo link.</p>
                {preenchidoNoCadastro && <p style={{ margin: "8px 0 0", color: "var(--primaria)" }}>Já preenchemos alguns dados com o cadastro da sua empresa: só confira.</p>}
              </div>
              {dados.respondido_em && <p className="detalhe" style={{ color: "var(--sucesso)" }}>Já enviado em {new Date(dados.respondido_em).toLocaleString("pt-BR")}. Você pode alterar e enviar de novo.</p>}
              <Formulario def={def} valores={valores} onChange={alterar} avisos={avisos}
                depoisDosEquipamentos={<Anexos api={`/api/q/${params.token}/anexos`} lista={anexos} pedidos={def.anexos} podeEditar onMudou={setAnexos} />} />
              <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 20, background: "var(--bg-card)", borderTop: "1px solid var(--borda)", boxShadow: "0 -4px 16px rgba(0,0,0,.12)" }}>
                <div style={{ maxWidth: 860, margin: "0 auto", padding: "10px 16px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <span className="detalhe" role="status" style={{ marginRight: "auto", minWidth: 0 }}>
                    {erro ? <span className="erro-texto">{erro}</span> : msg || (faltas.length
                      ? <>Faltam <strong>{faltas.length}</strong> informaç{faltas.length > 1 ? "ões" : "ão"} usada{faltas.length > 1 ? "s" : ""} no preço · <button type="button" style={{ ...LINK, padding: 0 }} onClick={() => { setMostrarFaltas(true); irPara(faltas[0].campo); }}>ir para a próxima</button></>
                      : <span style={{ color: "var(--sucesso)" }}>✓ Informações do preço completas</span>)}
                  </span>
                  <span style={{ display: "flex", gap: 8, flex: "1 1 300px", justifyContent: "flex-end" }}>
                    <button type="button" className="btn-doc" style={{ flex: "1 1 0", maxWidth: 230 }} disabled={ocupado} onClick={() => salvar(false)}>{ocupado ? "Salvando…" : "Salvar e continuar depois"}</button>
                    <button type="button" className="btn-azul" style={{ flex: "1 1 0", maxWidth: 190 }} disabled={ocupado} onClick={revisar}>Revisar e enviar</button>
                  </span>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
