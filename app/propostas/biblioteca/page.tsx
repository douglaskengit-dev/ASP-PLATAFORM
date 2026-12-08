"use client";

/** ASP — Biblioteca de textos da proposta para o cliente (Word/PDF): os
 *  textos que entram em cada seção, escolhidos pelos serviços da proposta,
 *  e a configuração (sigla, número inicial, diretor). Gerência e Admin
 *  editam; o Comercial só consulta. API: /api/propostas/biblioteca. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import TituloPagina from "@/app/components/TituloPagina";
import { MODULOS, ROTULO_SECAO, SECOES_BLOCO, type Assinante, type Bloco, type Elemento, type SecaoBloco } from "@/lib/propostas/envio/tipos";
import { ROTULO_ELEMENTO, TIPOS_ELEMENTO, rotuloBloco, type FotoTela, type TipoElemento } from "@/lib/propostas/envio/biblioteca";
import { comprimirImagem } from "@/lib/pwa/imagem";

interface Info {
  migracao: string | null;
  podeEditar: boolean;
  padrao: boolean;
  blocos: Bloco[];
  config: { sigla: string; diretor: Assinante; numeroInicial: Record<string, number> };
  imagens: FotoTela[];
}

/** Fotos para escolher e o envio de foto nova (usados nos editores). */
const FotosCtx = createContext<{ lista: FotoTela[]; enviar: (f: File) => Promise<string | null>; enviando: boolean }>({ lista: [], enviar: async () => null, enviando: false });
const urlFoto = (src: string) => `/api/propostas/biblioteca?src=${encodeURIComponent(src)}`;

const ANO = new Date().getFullYear();
const col = { display: "flex", flexDirection: "column", gap: 4 } as const;

function novoElemento(t: TipoElemento): Elemento {
  switch (t) {
    case "p": return { t: "p", texto: "" };
    case "sub": return { t: "sub", texto: "" };
    case "lista": return { t: "lista", itens: [""] };
    case "ficha": return { t: "ficha", titulo: "", linhas: [["", ""]] };
    case "valores": return { t: "valores", titulo: "", linhas: [["", ""]] };
    case "tabela": return { t: "tabela", titulo: "", cab: ["", ""], linhas: [["", ""]] };
    case "imagens": return { t: "imagens", itens: [], legenda: "" };
    case "check": return { t: "check", grupos: [{ titulo: "", linhas: [{ texto: "", asp: true, cliente: false }] }] };
    case "termo": return { t: "termo", titulo: "", valor: "" };
  }
}

export default function BibliotecaPage() {
  const [info, setInfo] = useState<Info | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [secao, setSecao] = useState<SecaoBloco | "todas">("todas");
  const [aberto, setAberto] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<Bloco | null>(null);
  const [original, setOriginal] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    const r = await fetch("/api/propostas/biblioteca", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(j.erro || "Falha ao carregar a biblioteca."); return; }
    setInfo(j);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { if (!ok) return; const x = window.setTimeout(() => setOk(null), 5000); return () => window.clearTimeout(x); }, [ok]);

  const visiveis = useMemo(() => (info?.blocos || []).filter((b) => secao === "todas" || b.secao === secao).sort((a, b) =>
    SECOES_BLOCO.indexOf(a.secao) - SECOES_BLOCO.indexOf(b.secao) || a.ordem - b.ordem), [info, secao]);

  async function chamar(metodo: string, url: string, body?: unknown): Promise<any | null> {
    setOcupado(true); setErro(null); setOk(null);
    try {
      const r = await fetch(url, { method: metodo, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.erro || "Falha na operação."); return null; }
      return j;
    } finally { setOcupado(false); }
  }

  /** Reduz a foto no navegador (1600 px, JPEG) e envia. Devolve o src. */
  async function enviarFoto(arquivo: File): Promise<string | null> {
    setEnviando(true); setErro(null);
    try {
      const f = await comprimirImagem(arquivo, 1600, 0.85);
      const fd = new FormData(); fd.append("arquivo", f, f.name);
      const r = await fetch("/api/propostas/biblioteca/fotos", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(`${arquivo.name}: ${j.erro || "falha ao enviar a foto."}`); return null; }
      setInfo((x) => (x ? { ...x, imagens: [{ src: j.src, nome: "Enviada agora", enviada: true }, ...x.imagens] } : x));
      return j.src as string;
    } finally { setEnviando(false); }
  }
  async function apagarFoto(src: string) {
    if (!confirm("Apagar esta foto? Ela sai da galeria; as propostas já enviadas não mudam.")) return;
    const j = await chamar("DELETE", `/api/propostas/biblioteca/fotos?src=${encodeURIComponent(src)}`);
    if (j) { setOk("Foto apagada."); setInfo((x) => (x ? { ...x, imagens: x.imagens.filter((i) => i.src !== src) } : x)); }
  }

  function abrir(b: Bloco) {
    if (rascunho && JSON.stringify(rascunho) !== original && !confirm("Descartar as mudanças do texto aberto?")) return;
    setAberto(b.id); setRascunho(JSON.parse(JSON.stringify(b))); setOriginal(JSON.stringify(b));
  }
  function fechar() { setAberto(null); setRascunho(null); }
  function novo() {
    const s: SecaoBloco = secao === "todas" ? "escopo" : secao;
    const ultimo = Math.max(0, ...(info?.blocos || []).filter((b) => b.secao === s).map((b) => b.ordem));
    if (rascunho && JSON.stringify(rascunho) !== original && !confirm("Descartar as mudanças do texto aberto?")) return;
    setAberto("novo"); setRascunho({ id: "", secao: s, modulos: [], titulo: "", conteudo: [{ t: "p", texto: "" }], ordem: ultimo + 10, ativo: true }); setOriginal("");
  }
  async function salvar() {
    if (!rascunho) return;
    const j = await chamar("PUT", "/api/propostas/biblioteca", { bloco: { ...rascunho, id: rascunho.id || undefined } });
    if (j) { setOk("Texto salvo."); fechar(); await carregar(); }
  }
  async function apagar() {
    if (!rascunho?.id || !confirm("Apagar este texto da biblioteca? Para só tirar das próximas propostas, desmarque \"Ativo\".")) return;
    const j = await chamar("DELETE", `/api/propostas/biblioteca?id=${encodeURIComponent(rascunho.id)}`);
    if (j) { setOk("Texto apagado."); fechar(); await carregar(); }
  }
  async function restaurar() {
    if (!confirm("Restaurar os textos padrão do sistema? Todas as edições da biblioteca serão perdidas (as propostas já enviadas não mudam).")) return;
    const j = await chamar("POST", "/api/propostas/biblioteca", { acao: "restaurar" });
    if (j) { setOk("Textos padrão restaurados."); fechar(); await carregar(); }
  }

  if (!info) return <div className="page-larga">{erro ? <p className="erro-texto">{erro}</p> : <p className="detalhe">Carregando…</p>}</div>;
  const ed = info.podeEditar && !info.migracao;

  return (
    <FotosCtx.Provider value={{ lista: info.imagens, enviar: enviarFoto, enviando }}>
    <div className="page-larga">
      <TituloPagina titulo="Biblioteca de textos da proposta" subtitulo="Textos que entram na proposta para o cliente (Word e PDF), escolhidos pelos serviços de cada proposta." />
      <p className="detalhe"><Link href="/propostas">← Propostas</Link></p>
      {info.migracao && <p className="erro-texto">{info.migracao}</p>}
      {!info.podeEditar && <p className="detalhe">Somente leitura: Gerência e Admin editam a biblioteca.</p>}
      {erro && <p className="erro-texto" role="alert">{erro}</p>}
      {ok && <p className="detalhe" role="status" style={{ color: "var(--sucesso)", fontWeight: 600 }}>{ok}</p>}

      <Galeria fotos={info.imagens} ed={ed} enviar={enviarFoto} enviando={enviando} apagar={apagarFoto} />

      <Configuracao info={info} ed={ed} chamar={chamar} aoSalvar={async () => { setOk("Configuração salva."); await carregar(); }} ocupado={ocupado} />

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <h2 style={{ margin: 0, flex: 1 }}>Textos</h2>
          <label style={col}>
            <span className="detalhe">Seção</span>
            <select value={secao} onChange={(e) => setSecao(e.target.value as any)}>
              <option value="todas">Todas</option>
              {SECOES_BLOCO.map((s) => <option key={s} value={s}>{ROTULO_SECAO[s]}</option>)}
            </select>
          </label>
          {ed && <button type="button" className="btn" disabled={ocupado} onClick={novo}>Novo texto</button>}
          {ed && !info.padrao && <button type="button" className="btn-sec" disabled={ocupado} onClick={restaurar}>Restaurar textos padrão</button>}
        </div>
        <p className="detalhe" style={{ margin: 0 }}>
          {info.padrao ? "Usando os textos padrão do sistema (tirados das propostas 84, 65, 81, 28, 63 e 16/MG/26). A primeira edição copia todos para o banco. " : ""}
          Um texto entra quando a proposta tem algum dos serviços marcados (“Todas as propostas” entra sempre); na proposta, o Comercial ainda pode ligar ou desligar cada um.
          No texto, use **negrito** e os marcadores {"{cliente}"}, {"{local}"} e {"{servicos}"}.
        </p>

        {aberto === "novo" && rascunho && (
          <Editor b={rascunho} set={setRascunho} ed={ed} ocupado={ocupado} salvar={salvar} fechar={fechar} />
        )}

        {visiveis.map((b, i) => {
          const novaSecao = i === 0 || visiveis[i - 1].secao !== b.secao;
          return (
            <div key={b.id}>
              {novaSecao && <h3 style={{ fontSize: 14, margin: "12px 0 6px" }}>{ROTULO_SECAO[b.secao]}</h3>}
              {aberto === b.id && rascunho ? (
                <Editor b={rascunho} set={setRascunho} ed={ed} ocupado={ocupado} salvar={salvar} fechar={fechar} apagar={apagar} />
              ) : (
                <button type="button" onClick={() => abrir(b)} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "baseline", padding: "6px 8px", borderRadius: 6, border: "1px solid var(--borda)", width: "100%", boxSizing: "border-box", opacity: b.ativo ? 1 : 0.55 }}>
                  <span style={{ fontWeight: 600, flex: 1, minWidth: 200 }}>{rotuloBloco(b)}</span>
                  {!b.ativo && <span className="chip chip-neutro">inativo</span>}
                  {b.modulos.length === 0 && <span className="chip chip-aviso">só manual</span>}
                  {b.modulos.map((m) => <span key={m} className="chip chip-info">{(MODULOS as Record<string, string>)[m] || m}</span>)}
                </button>
              )}
            </div>
          );
        })}
        {!visiveis.length && <p className="detalhe">Nenhum texto nesta seção.</p>}
      </div>
    </div>
    </FotosCtx.Provider>
  );
}

/** Galeria: fotos enviadas (com envio de várias e apagar) e as do modelo. */
function Galeria({ fotos, ed, enviar, enviando, apagar }: { fotos: FotoTela[]; ed: boolean; enviar: (f: File) => Promise<string | null>; enviando: boolean; apagar: (src: string) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [verModelo, setVerModelo] = useState(false);
  const enviadas = fotos.filter((f) => f.enviada);
  const mostrar = verModelo ? fotos : enviadas;
  async function escolher(lista: FileList | null) {
    const arquivos = Array.from(lista || []);
    if (entrada.current) entrada.current.value = "";
    for (const f of arquivos) await enviar(f);
  }
  return (
    <details className="card">
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>Fotos ({enviadas.length} enviada{enviadas.length === 1 ? "" : "s"})</summary>
      <p className="detalhe" style={{ margin: "8px 0" }}>
        Fotos para usar nos textos (equipamentos, anexos…). JPEG ou PNG; a foto é reduzida automaticamente antes do envio.
        Para pôr uma foto num texto, abra o texto e use “+ Foto da galeria” ou “+ Enviar foto nova”.
      </p>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        {ed && (
          <>
            <input ref={entrada} type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => escolher(e.target.files)} />
            <button type="button" className="btn" disabled={enviando} onClick={() => entrada.current?.click()}>{enviando ? "Enviando…" : "Enviar fotos"}</button>
          </>
        )}
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
          <input type="checkbox" checked={verModelo} onChange={(e) => setVerModelo(e.target.checked)} /> Mostrar também as fotos que vêm com o sistema
        </label>
      </div>
      {!mostrar.length && <p className="detalhe">Nenhuma foto enviada ainda.</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
        {mostrar.map((f) => (
          <figure key={f.src} style={{ margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urlFoto(f.src)} alt={f.nome} loading="lazy" style={{ width: "100%", aspectRatio: "3 / 2", objectFit: "cover", borderRadius: 4, background: "var(--bg-hover)" }} />
            <figcaption className="detalhe" style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}>
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.nome}</span>
              {ed && f.enviada && <button type="button" className="btn-sec btn-sm" title="Apagar foto" onClick={() => apagar(f.src)}>✕</button>}
            </figcaption>
          </figure>
        ))}
      </div>
    </details>
  );
}

function Configuracao({ info, ed, chamar, aoSalvar, ocupado }: { info: Info; ed: boolean; chamar: (m: string, u: string, b?: unknown) => Promise<any>; aoSalvar: () => Promise<void>; ocupado: boolean }) {
  const [c, setC] = useState(info.config);
  const [mudou, setMudou] = useState(false);
  useEffect(() => { setC(info.config); setMudou(false); }, [info.config]);
  const anos = Array.from(new Set([String(ANO), String(ANO + 1), ...Object.keys(c.numeroInicial || {})])).sort();
  const dir = (k: keyof Assinante, v: string) => { setC({ ...c, diretor: { ...c.diretor, [k]: v } }); setMudou(true); };
  async function salvar() {
    const j = await chamar("POST", "/api/propostas/biblioteca", { acao: "config", config: c });
    if (j) await aoSalvar();
  }
  return (
    <details className="card">
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>Numeração e assinatura do diretor</summary>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginTop: 12 }}>
        <label style={col}>
          <span className="detalhe">Sigla (NN/<b>{c.sigla || "MG"}</b>/AA)</span>
          <input value={c.sigla} disabled={!ed} maxLength={6} onChange={(e) => { setC({ ...c, sigla: e.target.value.toUpperCase() }); setMudou(true); }} />
        </label>
        {anos.map((a) => (
          <label key={a} style={col}>
            <span className="detalhe">Primeiro número de {a}</span>
            <input value={c.numeroInicial?.[a] ?? ""} disabled={!ed} inputMode="numeric" placeholder="1"
              onChange={(e) => { const n = { ...(c.numeroInicial || {}) } as Record<string, any>; if (e.target.value === "") delete n[a]; else n[a] = e.target.value.replace(/\D/g, ""); setC({ ...c, numeroInicial: n }); setMudou(true); }} />
          </label>
        ))}
      </div>
      <p className="detalhe" style={{ margin: "6px 0 0" }}>
        O número é dado na aprovação: o maior do ano + 1, mas nunca abaixo do primeiro número do ano (use para continuar a sequência das propostas feitas fora do sistema).
      </p>
      <h3 style={{ fontSize: 14, margin: "16px 0 6px" }}>Diretor (assina todas as propostas)</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        {(["nome", "cargo", "telefone", "celular"] as const).map((k) => (
          <label key={k} style={col}>
            <span className="detalhe">{{ nome: "Nome", cargo: "Cargo", telefone: "Telefone", celular: "Celular" }[k]}</span>
            <input value={c.diretor[k] || ""} disabled={!ed} maxLength={120} onChange={(e) => dir(k, e.target.value)} />
          </label>
        ))}
      </div>
      {ed && (
        <p style={{ textAlign: "right", margin: "10px 0 0" }}>
          <button type="button" className="btn" disabled={ocupado || !mudou} onClick={salvar}>Salvar configuração</button>
        </p>
      )}
    </details>
  );
}

function Editor({ b, set, ed, ocupado, salvar, fechar, apagar }: {
  b: Bloco; set: (b: Bloco) => void; ed: boolean; ocupado: boolean;
  salvar: () => void; fechar: () => void; apagar?: () => void;
}) {
  const [tipoNovo, setTipoNovo] = useState<TipoElemento>("p");
  const [previa, setPrevia] = useState<{ gerando: boolean; erro: string | null }>({ gerando: false, erro: null });
  /** Abre o PDF do texto como está na tela (sem salvar). A aba é aberta já
   *  no clique, para o navegador não bloquear como pop-up. */
  async function verPrevia() {
    const aba = window.open("", "_blank");
    setPrevia({ gerando: true, erro: null });
    try {
      const r = await fetch("/api/propostas/biblioteca/previa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bloco: b }) });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        aba?.close();
        setPrevia({ gerando: false, erro: j.erro || "Falha ao gerar a prévia." });
        return;
      }
      const url = URL.createObjectURL(await r.blob());
      if (aba) aba.location.href = url; else window.location.assign(url);
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      setPrevia({ gerando: false, erro: null });
    } catch {
      aba?.close();
      setPrevia({ gerando: false, erro: "Falha ao gerar a prévia." });
    }
  }
  const mudar = (p: Partial<Bloco>) => set({ ...b, ...p });
  const mudarEl = (i: number, e: Elemento) => mudar({ conteudo: b.conteudo.map((x, j) => (j === i ? e : x)) });
  const mover = (i: number, d: number) => {
    const c = [...b.conteudo]; const j = i + d;
    if (j < 0 || j >= c.length) return;
    [c[i], c[j]] = [c[j], c[i]]; mudar({ conteudo: c });
  };
  const alternarModulo = (m: string, v: boolean) => mudar({ modulos: v ? [...b.modulos, m] : b.modulos.filter((x) => x !== m) });
  return (
    <div style={{ border: "2px solid var(--destaque, var(--borda))", borderRadius: 8, padding: 12, margin: "4px 0 10px", display: "flex", flexDirection: "column", gap: 10 }}>
    <fieldset disabled={!ed} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        <label style={col}>
          <span className="detalhe">Nome na lista (opcional)</span>
          <input value={b.titulo || ""} maxLength={200} placeholder={rotuloBloco({ ...b, titulo: null })} onChange={(e) => mudar({ titulo: e.target.value })} />
        </label>
        <label style={col}>
          <span className="detalhe">Seção do documento</span>
          <select value={b.secao} onChange={(e) => mudar({ secao: e.target.value as SecaoBloco })}>
            {SECOES_BLOCO.map((s) => <option key={s} value={s}>{ROTULO_SECAO[s]}</option>)}
          </select>
        </label>
        <label style={col}>
          <span className="detalhe">Ordem (menor vem antes)</span>
          <input value={b.ordem} inputMode="numeric" onChange={(e) => mudar({ ordem: Number(e.target.value.replace(/[^\d-]/g, "")) || 0 })} />
        </label>
        <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 18 }}>
          <input type="checkbox" checked={b.ativo} onChange={(e) => mudar({ ativo: e.target.checked })} /> Ativo
        </label>
      </div>
      <div>
        <span className="detalhe">Entra nas propostas com os serviços (nenhum = só quando o Comercial marcar na proposta)</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "2px 12px", marginTop: 4 }}>
          {Object.entries(MODULOS).map(([m, r]) => (
            <label key={m} style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: 13 }}>
              <input type="checkbox" checked={b.modulos.includes(m)} onChange={(e) => alternarModulo(m, e.target.checked)} /> {r}
            </label>
          ))}
        </div>
      </div>

      <h4 style={{ margin: "6px 0 0", fontSize: 13 }}>Conteúdo</h4>
      {b.conteudo.map((e, i) => (
        <div key={i} style={{ border: "1px solid var(--borda)", borderRadius: 6, padding: 8 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
            <span className="detalhe" style={{ flex: 1 }}>{i + 1}. {ROTULO_ELEMENTO[e.t as TipoElemento] || e.t}</span>
            <button type="button" className="btn-sec btn-sm" title="Subir" onClick={() => mover(i, -1)} disabled={i === 0}>↑</button>
            <button type="button" className="btn-sec btn-sm" title="Descer" onClick={() => mover(i, 1)} disabled={i === b.conteudo.length - 1}>↓</button>
            <button type="button" className="btn-sec btn-sm" title="Remover" onClick={() => mudar({ conteudo: b.conteudo.filter((_, j) => j !== i) })}>✕</button>
          </div>
          <EditorElemento e={e} set={(x) => mudarEl(i, x)} />
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <select value={tipoNovo} onChange={(e) => setTipoNovo(e.target.value as TipoElemento)}>
          {TIPOS_ELEMENTO.map((t) => <option key={t} value={t}>{ROTULO_ELEMENTO[t]}</option>)}
        </select>
        <button type="button" className="btn-sec" onClick={() => mudar({ conteudo: [...b.conteudo, novoElemento(tipoNovo)] })}>Adicionar</button>
      </div>
    </fieldset>

      {previa.erro && <p className="erro-texto" role="alert" style={{ margin: 0 }}>Prévia: {previa.erro}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button type="button" className="btn-sec" disabled={previa.gerando} onClick={verPrevia} title="PDF deste texto como está na tela, no formato da proposta">{previa.gerando ? "Gerando…" : "Prévia (PDF)"}</button>
        {apagar && ed && <button type="button" className="btn-sec btn-perigo" disabled={ocupado} onClick={apagar}>Apagar</button>}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn-sec" onClick={fechar}>{ed ? "Cancelar" : "Fechar"}</button>
        {ed && <button type="button" className="btn" disabled={ocupado} onClick={salvar}>{ocupado ? "Salvando…" : "Salvar texto"}</button>}
      </div>
    </div>
  );
}

/** Linhas com N colunas de texto (ficha, valores, tabela). */
function Linhas({ linhas, colunas, set, rotulos }: { linhas: string[][]; colunas: number; set: (l: string[][]) => void; rotulos?: string[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {rotulos && <div style={{ display: "grid", gridTemplateColumns: `repeat(${colunas}, 1fr) 32px`, gap: 4 }}>{rotulos.map((r, i) => <span key={i} className="detalhe">{r}</span>)}</div>}
      {linhas.map((l, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: `repeat(${colunas}, 1fr) 32px`, gap: 4 }}>
          {Array.from({ length: colunas }, (_, c) => (
            <input key={c} value={l[c] || ""} maxLength={600} onChange={(e) => set(linhas.map((x, j) => (j === i ? Array.from({ length: colunas }, (_, k) => (k === c ? e.target.value : x[k] || "")) : x)))} />
          ))}
          <button type="button" className="btn-sec btn-sm" title="Remover linha" onClick={() => set(linhas.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <button type="button" className="btn-sec" style={{ alignSelf: "flex-start" }} onClick={() => set([...linhas, Array(colunas).fill("")])}>+ Linha</button>
    </div>
  );
}

function EditorElemento({ e, set }: { e: Elemento; set: (e: Elemento) => void }) {
  const fotos = useContext(FotosCtx);
  const novaFoto = useRef<HTMLInputElement>(null);
  switch (e.t) {
    case "p":
      return <textarea value={e.texto} rows={Math.min(10, Math.max(3, Math.ceil(e.texto.length / 110)))} maxLength={4000} style={{ width: "100%" }} onChange={(x) => set({ ...e, texto: x.target.value })} />;
    case "sub":
      return <input value={e.texto} maxLength={200} style={{ width: "100%" }} onChange={(x) => set({ ...e, texto: x.target.value })} />;
    case "lista":
      return (
        <label style={col}>
          <span className="detalhe">Um item por linha</span>
          <textarea value={e.itens.join("\n")} rows={Math.min(14, Math.max(3, e.itens.length + 1))} style={{ width: "100%" }} onChange={(x) => set({ ...e, itens: x.target.value.split("\n") })} />
        </label>
      );
    case "ficha":
    case "valores":
      return (
        <div style={col}>
          <input value={e.titulo || ""} placeholder="Título da tabela (opcional)" maxLength={200} onChange={(x) => set({ ...e, titulo: x.target.value })} />
          <Linhas linhas={e.linhas} colunas={2} rotulos={e.t === "ficha" ? ["Rótulo", "Valor"] : ["Descrição", "Valor"]} set={(l) => set({ ...e, linhas: l as [string, string][] })} />
        </div>
      );
    case "tabela":
      return (
        <div style={col}>
          <input value={e.titulo || ""} placeholder="Título da tabela (opcional)" maxLength={200} onChange={(x) => set({ ...e, titulo: x.target.value })} />
          <span className="detalhe">Cabeçalho</span>
          <div style={{ display: "flex", gap: 4 }}>
            {e.cab.map((c, i) => <input key={i} value={c} maxLength={120} style={{ flex: 1, minWidth: 0 }} onChange={(x) => set({ ...e, cab: e.cab.map((y, j) => (j === i ? x.target.value : y)) })} />)}
            <button type="button" className="btn-sec btn-sm" title="Mais uma coluna" disabled={e.cab.length >= 8} onClick={() => set({ ...e, cab: [...e.cab, ""], linhas: e.linhas.map((l) => [...l, ""]) })}>+</button>
            <button type="button" className="btn-sec btn-sm" title="Tirar a última coluna" disabled={e.cab.length <= 1} onClick={() => set({ ...e, cab: e.cab.slice(0, -1), linhas: e.linhas.map((l) => l.slice(0, e.cab.length - 1)) })}>−</button>
          </div>
          <Linhas linhas={e.linhas} colunas={e.cab.length} set={(l) => set({ ...e, linhas: l })} />
        </div>
      );
    case "termo":
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 6 }}>
          <input value={e.titulo} placeholder="Título (ex.: Garantia)" maxLength={200} onChange={(x) => set({ ...e, titulo: x.target.value })} />
          <input value={e.valor} placeholder="Valor" maxLength={1000} onChange={(x) => set({ ...e, valor: x.target.value })} />
        </div>
      );
    case "imagens":
      return (
        <div style={col}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {e.itens.map((im, i) => {
              const conhecida = fotos.lista.some((f) => f.src === im.src);
              return (
                <div key={i} style={{ display: "flex", flexDirection: "column", gap: 4, width: 200 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urlFoto(im.src)} alt={im.legenda || "foto"} style={{ width: 200, height: 130, objectFit: "cover", borderRadius: 4, background: "var(--bg-hover)" }} />
                  <select value={im.src} onChange={(x) => set({ ...e, itens: e.itens.map((y, j) => (j === i ? { ...y, src: x.target.value } : y)) })}>
                    {!conhecida && <option value={im.src}>(foto indisponível)</option>}
                    {fotos.lista.some((f) => f.enviada) && (
                      <optgroup label="Enviadas">{fotos.lista.filter((f) => f.enviada).map((f) => <option key={f.src} value={f.src}>{f.nome}</option>)}</optgroup>
                    )}
                    <optgroup label="Do sistema">{fotos.lista.filter((f) => !f.enviada).map((f) => <option key={f.src} value={f.src}>{f.nome}</option>)}</optgroup>
                  </select>
                  <input value={im.legenda || ""} placeholder="Legenda (opcional)" maxLength={200} onChange={(x) => set({ ...e, itens: e.itens.map((y, j) => (j === i ? { ...y, legenda: x.target.value } : y)) })} />
                  <button type="button" className="btn-sec" onClick={() => set({ ...e, itens: e.itens.filter((_, j) => j !== i) })}>Tirar foto</button>
                </div>
              );
            })}
          </div>
          {e.itens.length < 3 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {fotos.lista.length > 0 && (
                <button type="button" className="btn-sec" onClick={() => set({ ...e, itens: [...e.itens, { src: fotos.lista[0].src }] })}>+ Foto da galeria</button>
              )}
              <input ref={novaFoto} type="file" accept="image/jpeg,image/png" hidden onChange={async (x) => {
                const arq = x.target.files?.[0];
                if (novaFoto.current) novaFoto.current.value = "";
                if (!arq) return;
                const src = await fotos.enviar(arq);
                if (src) set({ ...e, itens: [...e.itens, { src }] });
              }} />
              <button type="button" className="btn-sec" disabled={fotos.enviando} onClick={() => novaFoto.current?.click()}>{fotos.enviando ? "Enviando…" : "+ Enviar foto nova"}</button>
            </div>
          )}
          <input value={e.legenda || ""} placeholder="Legenda embaixo das fotos (opcional)" maxLength={300} onChange={(x) => set({ ...e, legenda: x.target.value })} />
        </div>
      );
    case "check":
      return (
        <div style={col}>
          {e.grupos.map((g, gi) => {
            const setG = (ng: typeof g) => set({ ...e, grupos: e.grupos.map((y, j) => (j === gi ? ng : y)) });
            return (
              <div key={gi} style={{ borderLeft: "3px solid var(--borda)", paddingLeft: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ display: "flex", gap: 4 }}>
                  <input value={g.titulo} placeholder="Grupo (ex.: Segurança)" maxLength={120} style={{ flex: 1, fontWeight: 600 }} onChange={(x) => setG({ ...g, titulo: x.target.value })} />
                  <button type="button" className="btn-sec" onClick={() => set({ ...e, grupos: e.grupos.filter((_, j) => j !== gi) })}>Tirar grupo</button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 50px 60px 32px", gap: 4, alignItems: "center" }}>
                  <span className="detalhe">Atividade</span><span className="detalhe">ASP</span><span className="detalhe">Cliente</span><span />
                  {g.linhas.map((l, li) => {
                    const setL = (nl: typeof l) => setG({ ...g, linhas: g.linhas.map((y, j) => (j === li ? nl : y)) });
                    return [
                      <input key={`t${li}`} value={l.texto} maxLength={400} onChange={(x) => setL({ ...l, texto: x.target.value })} />,
                      <input key={`a${li}`} type="checkbox" checked={l.asp} onChange={(x) => setL({ ...l, asp: x.target.checked })} />,
                      <input key={`c${li}`} type="checkbox" checked={l.cliente} onChange={(x) => setL({ ...l, cliente: x.target.checked })} />,
                      <button key={`r${li}`} type="button" className="btn-sec btn-sm" title="Remover" onClick={() => setG({ ...g, linhas: g.linhas.filter((_, j) => j !== li) })}>✕</button>,
                    ];
                  })}
                </div>
                <button type="button" className="btn-sec" style={{ alignSelf: "flex-start" }} onClick={() => setG({ ...g, linhas: [...g.linhas, { texto: "", asp: true, cliente: false }] })}>+ Atividade</button>
              </div>
            );
          })}
          <button type="button" className="btn-sec" style={{ alignSelf: "flex-start" }} onClick={() => set({ ...e, grupos: [...e.grupos, { titulo: "", linhas: [{ texto: "", asp: true, cliente: false }] }] })}>+ Grupo</button>
        </div>
      );
    default:
      return <p className="detalhe">Este elemento é gerado pelo sistema.</p>;
  }
}
