"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Contato, NovoContatoInput, OrgaoComContatos, TipoEnte, UFS_BRASIL, novoContatoVazio } from "@/lib/orgaos/types";
import { mascaraCnpj, mascaraTelefone } from "@/lib/mascaras";
import { progressoFase } from "@/lib/asp/fases";
import {
  CamposRecorrencia, RECORRENCIA_VAZIA, recorrenciaDoForm, SugestoesCidade, useCidadesDaUf, useClientesConflitantes, type FormRecorrencia,
} from "@/app/components/FormularioOrgao";
import { MensagensCampo, ResumoValidacao } from "@/app/components/MensagensCampo";
import AvisoCliente from "@/app/components/AvisoCliente";
import { ETAPAS_FLUXO } from "@/lib/processos/etapas";
import { resumoComercialCliente, situacaoProximaAcao, TIPOS_ATIVIDADE } from "@/lib/validacao/crm";
import {
  cidadeUf, faltasDoCadastro, mesclar, normalizarCidade, normalizarCnpj, normalizarEspacos, novoResultado, ResultadoValidacao, ROTULOS_CLIENTE, ROTULOS_RECORRENCIA,
  ROTULO_STATUS_RECORRENCIA, temErros, validarCliente, validarContato, validarRecorrencia, type ProximoServico,
} from "@/lib/validacao";

interface ProjetoCliente {
  id: string;
  codigo_projeto: string | null;
  pedido_compra: string | null;
  cliente: { id: string } | null;
  inspecoes: { id: string; fase: number; com_inspecao?: boolean }[];
}

/** Oportunidade do Follow-up deste cliente (ficha 360°). */
interface OportunidadeCliente {
  id: string; titulo: string; data: string; etapa: number;
  resultado: "aberta" | "ganha" | "perdida"; resultado_em: string | null; valor: number | null;
  proxima_acao: string | null; proxima_acao_em: string | null; projeto_id: string | null;
}
interface AtividadeCliente { id: string; processo_id: string; processo: string; tipo: string; descricao: string; data: string; autor: string | null }

const moedaBr = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** Chip de cada status do próximo serviço (paleta única de status). */
const CHIP_RECORRENCIA: Record<string, string> = {
  vencido: "chip-perigo", em_breve: "chip-aviso", sem_historico: "chip-neutro", em_andamento: "chip-info", em_dia: "chip-sucesso",
};
const dataBr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");

/** Formulário de contato: novo (sem id) ou edição de um existente. */
type FormContato = NovoContatoInput & { id?: string; versao?: string };


type Msg = { tipo: "ok" | "erro"; texto: string; recarregar?: boolean };

export default function OrgaoDetalhePage() {
  const params = useParams<{ id: string }>();

  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [orgao, setOrgao] = useState<OrgaoComContatos | null>(null);
  const [projetos, setProjetos] = useState<ProjetoCliente[]>([]);
  const [crm, setCrm] = useState(false);
  const [oportunidades, setOportunidades] = useState<OportunidadeCliente[]>([]);
  const [atividades, setAtividades] = useState<AtividadeCliente[]>([]);
  const [podeExcluirContato, setPodeExcluirContato] = useState(false);

  const [editando, setEditando] = useState(false);
  const [tipoEnte, setTipoEnte] = useState<TipoEnte>("Município");
  const [razaoSocial, setRazaoSocial] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [cidade, setCidade] = useState("");
  const [endereco, setEndereco] = useState("");
  const [uf, setUf] = useState("");
  const [recorrencia, setRecorrencia] = useState<FormRecorrencia>({ ...RECORRENCIA_VAZIA });
  /** Próximo serviço (cliente recorrente), calculado pela API. */
  const [proximo, setProximo] = useState<ProximoServico | null>(null);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [mensagemEdicao, setMensagemEdicao] = useState<Msg | null>(null);

  const [contatoForm, setContatoForm] = useState<FormContato | null>(null);
  const [salvandoContato, setSalvandoContato] = useState(false);
  const [mensagemContato, setMensagemContato] = useState<Msg | null>(null);
  /** Mensagem por contato da lista (desativar/excluir/em uso). */
  const [mensagemLinha, setMensagemLinha] = useState<{ id: string; texto: string; emUso?: boolean } | null>(null);

  // Validação (lib/validacao/cliente.ts) — as mesmas regras da API.
  const [tentouEdicao, setTentouEdicao] = useState(false);
  const [servidorEdicao, setServidorEdicao] = useState<ResultadoValidacao>(novoResultado());
  const [tentouContato, setTentouContato] = useState(false);
  const [servidorContato, setServidorContato] = useState<ResultadoValidacao>(novoResultado());
  const conflitantes = useClientesConflitantes(editando ? cnpj : "", editando ? razaoSocial : "", params.id);
  const cidadesUf = useCidadesDaUf(editando ? uf : "", params.id);
  const resultadoEdicao = useMemo(
    () => mesclar(
      validarCliente(
        { razaoSocial, cnpj, cidade, uf, endereco },
        { clientes: conflitantes, excluirId: params.id, cidades: cidadesUf, razaoSocialAtual: orgao?.razao_social }
      ),
      validarRecorrencia(recorrenciaDoForm(recorrencia)),
      servidorEdicao
    ),
    [razaoSocial, cnpj, cidade, uf, endereco, recorrencia, conflitantes, cidadesUf, params.id, orgao?.razao_social, servidorEdicao]
  );
  // Desativados contam para repetidos (a mensagem sugere reativar).
  const existentesContato = useMemo(
    () => (orgao?.contatos || []).map((c) => ({ id: c.id, nome_completo: c.nome_completo, email: c.email, ativo: c.ativo !== false })),
    [orgao]
  );
  const resultadoContato = useMemo(
    () => contatoForm ? mesclar(validarContato(contatoForm, existentesContato), servidorContato) : novoResultado(),
    [contatoForm, existentesContato, servidorContato]
  );

  function preencherEdicao(o: OrgaoComContatos) {
    setTipoEnte(o.tipo_ente);
    setRazaoSocial(o.razao_social);
    setCnpj(mascaraCnpj(o.cnpj || ""));
    setCidade(o.cidade || "");
    setEndereco((o as any).endereco || "");
    setUf(o.uf || "");
    setRecorrencia({
      recorrente: (o as any).recorrente === true,
      periodicidadeMeses: (o as any).periodicidade_meses ? String((o as any).periodicidade_meses) : "",
      avisoAntecedenciaDias: String((o as any).aviso_antecedencia_dias ?? RECORRENCIA_VAZIA.avisoAntecedenciaDias),
    });
  }

  async function carregar() {
    setCarregando(true);
    setErro(null);
    try {
      const resp = await fetch(`/api/orgaos/${params.id}`);
      const dados = await resp.json();
      if (!resp.ok || !dados.ok) throw new Error(dados.erro || "Falha ao carregar o cliente.");
      setOrgao(dados.orgao);
      setProximo(dados.recorrencia || null);
      setCrm(!!dados.crm);
      setOportunidades(dados.processos || []);
      setAtividades(dados.atividades || []);
      preencherEdicao(dados.orgao);
      setPodeExcluirContato(["admin", "comercial", "gerencia"].includes(dados.perfil));

      // Projetos deste cliente (novo fluxo)
      const rp = await fetch("/api/projetos");
      if (rp.ok) {
        const dp = await rp.json();
        setProjetos((dp.projetos || []).filter((p: ProjetoCliente) => p.cliente?.id === params.id));
      }
    } catch (err: any) {
      setErro(err.message || "Erro ao carregar o cliente.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function recarregarTudo() {
    setMensagemEdicao(null);
    setMensagemContato(null);
    setEditando(false);
    setContatoForm(null);
    await carregar();
  }

  async function salvarEdicao() {
    setMensagemEdicao(null);
    setTentouEdicao(true);
    if (temErros(resultadoEdicao)) {
      setMensagemEdicao({ tipo: "erro", texto: "Corrija os campos marcados com ⛔." });
      return;
    }

    setSalvandoEdicao(true);
    try {
      const resp = await fetch(`/api/orgaos/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipoEnte, razaoSocial, cnpj, cidade, uf, endereco, ...recorrenciaDoForm(recorrencia), versao: orgao?.updated_at }),
      });
      const dados = await resp.json();
      if (!resp.ok || !dados.ok) {
        if (dados.conflitoVersao) {
          setMensagemEdicao({ tipo: "erro", texto: `⛔ ${dados.erro}`, recarregar: true });
          return;
        }
        if (dados.erros) setServidorEdicao({ erros: dados.erros, avisos: dados.avisos || {} });
        throw new Error(dados.erro || "Falha ao salvar.");
      }
      setOrgao((prev) => (prev ? { ...prev, ...dados.orgao } : prev));
      preencherEdicao({ ...(orgao as OrgaoComContatos), ...dados.orgao });
      setEditando(false);
      setTentouEdicao(false);
      // O vencimento depende da recorrência: recalcula pela API.
      fetch(`/api/orgaos/${params.id}`).then((r) => (r.ok ? r.json() : null)).then((d) => d && setProximo(d.recorrencia || null)).catch(() => {});
    } catch (err: any) {
      setMensagemEdicao({ tipo: "erro", texto: err.message || "Erro inesperado ao salvar." });
    } finally {
      setSalvandoEdicao(false);
    }
  }

  function abrirEdicaoContato(c: Contato) {
    setMensagemContato(null);
    setMensagemLinha(null);
    setTentouContato(false);
    setServidorContato(novoResultado());
    setContatoForm({ id: c.id, versao: c.updated_at, nomeCompleto: c.nome_completo, cargo: c.cargo, telefone: c.telefone || "", email: c.email });
  }

  async function salvarContato(confirmarRenomeacao = false) {
    if (!contatoForm) return;
    setMensagemContato(null);
    setTentouContato(true);
    if (temErros(resultadoContato)) return;
    setSalvandoContato(true);
    try {
      const editar = !!contatoForm.id;
      const { id, versao, ...campos } = contatoForm;
      const resp = await fetch(editar ? `/api/orgaos/${params.id}/contatos/${id}` : `/api/orgaos/${params.id}/contatos`, {
        method: editar ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editar ? { ...campos, versao, confirmarRenomeacao } : campos),
      });
      const dados = await resp.json();
      if (resp.status === 409 && dados.precisaConfirmar) {
        // Contato responsável de projetos: confirma vendo quantos mudam.
        setSalvandoContato(false);
        if (confirm(`⚠️ ${dados.texto}\n\nSalvar e atualizar o responsável desses projetos?`)) await salvarContato(true);
        return;
      }
      if (!resp.ok || !dados.ok) {
        if (dados.conflitoVersao) {
          setMensagemContato({ tipo: "erro", texto: `⛔ ${dados.erro}`, recarregar: true });
          return;
        }
        if (dados.erros) setServidorContato({ erros: dados.erros, avisos: dados.avisos || {} });
        throw new Error(dados.erro || "Falha ao salvar o contato.");
      }

      const salvo = dados.contato as Contato;
      setOrgao((prev) => (prev ? {
        ...prev,
        contatos: editar ? prev.contatos.map((c) => (c.id === salvo.id ? salvo : c)) : [...prev.contatos, salvo],
      } : prev));
      setContatoForm(null);
      setTentouContato(false);
      const n = dados.renomeacao?.projetos || 0;
      if (n > 0) {
        setMensagemLinha({ id: salvo.id, texto: `✓ Contato salvo — responsável atualizado em ${n} projeto${n === 1 ? "" : "s"}.` });
      }
    } catch (err: any) {
      setMensagemContato({ tipo: "erro", texto: err.message || "Erro inesperado ao salvar o contato." });
    } finally {
      setSalvandoContato(false);
    }
  }

  async function alternarAtivo(c: Contato) {
    const desativar = c.ativo !== false;
    if (desativar && !confirm(`Desativar “${c.nome_completo}”? Ele some das novas escolhas (projetos, entregas, RDOs) e continua aparecendo onde já foi usado. Dá para reativar depois.`)) return;
    setMensagemLinha(null);
    const resp = await fetch(`/api/orgaos/${params.id}/contatos/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: desativar ? "desativar" : "reativar" }),
    });
    const dados = await resp.json().catch(() => ({}));
    if (!resp.ok || !dados.ok) {
      setMensagemLinha({ id: c.id, texto: `⛔ ${dados.erro || "Falha ao alterar o contato."}` });
      return;
    }
    setOrgao((prev) => (prev ? { ...prev, contatos: prev.contatos.map((x) => (x.id === c.id ? dados.contato : x)) } : prev));
  }

  async function excluirContato(c: Contato) {
    if (!confirm(`Excluir “${c.nome_completo}” de vez? Só é possível se ele não for usado em nenhum projeto ou entrega.`)) return;
    setMensagemLinha(null);
    const resp = await fetch(`/api/orgaos/${params.id}/contatos/${c.id}`, { method: "DELETE" });
    const dados = await resp.json().catch(() => ({}));
    if (!resp.ok || !dados.ok) {
      setMensagemLinha({ id: c.id, texto: `⛔ ${dados.erro || "Falha ao excluir o contato."}`, emUso: !!dados.emUso });
      return;
    }
    setOrgao((prev) => (prev ? { ...prev, contatos: prev.contatos.filter((x) => x.id !== c.id) } : prev));
  }

  if (carregando) {
    return (
      <main>
        <div className="page">
          <p>Carregando...</p>
        </div>
      </main>
    );
  }

  if (!orgao) {
    return (
      <main>
        <div className="page">
          <p className="msg erro">{erro || "Cliente não encontrado."}</p>
          <Link href="/orgaos">← voltar aos clientes</Link>
        </div>
      </main>
    );
  }

  const ativos = orgao.contatos.filter((c) => c.ativo !== false).length;
  const desativados = orgao.contatos.length - ativos;

  const botaoRecarregar = (
    <button type="button" className="btn secondary" style={{ marginLeft: 8 }} onClick={recarregarTudo}>Recarregar</button>
  );

  return (
    <main>
      <header className="topo">
        <h1>
          {orgao.razao_social} — {cidadeUf(orgao)}
        </h1>
        <p>Cliente</p>
      </header>

      <div className="page">
        <p style={{ marginBottom: 20 }}>
          <Link href="/orgaos">← voltar aos clientes</Link>
        </p>

        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2>Dados do cliente</h2>
            {(orgao as any).pre_cadastro && (
              <p style={{ flexBasis: "100%", margin: "0 0 4px", padding: "8px 12px", borderRadius: 8, background: "var(--pendente-bg)", color: "var(--pendente)" }}>
                <strong>Pré-cadastro</strong> — falta: {faltasDoCadastro(orgao as any).join(", ")}. Dá para criar questionário e proposta; para abrir o projeto (Fechar ganho), clique em Editar cadastro e complete. O questionário respondido também completa, na revisão.
              </p>
            )}
            <button className="btn secondary" onClick={() => {
              if (editando) { preencherEdicao(orgao); setTentouEdicao(false); setServidorEdicao(novoResultado()); setMensagemEdicao(null); }
              setEditando((v) => !v);
            }}>
              {editando ? "Cancelar" : "Editar cadastro"}
            </button>
          </div>

          {!editando ? (
            <p style={{ overflowWrap: "anywhere" }}>
              <strong>Razão social:</strong> {orgao.razao_social}
              <br />
              <strong>CNPJ:</strong> {orgao.cnpj ? mascaraCnpj(orgao.cnpj) : "— não informado"}
              <br />
              <strong>Cidade/UF:</strong> {cidadeUf(orgao)}
              <br />
              <strong>Endereço:</strong> {(orgao as any).endereco || "— não informado"}
              <br />
              <strong>Cadastrado em:</strong> {new Date(orgao.created_at).toLocaleString("pt-BR")}
              <br />
              <strong>Serviço recorrente:</strong>{" "}
              {(orgao as any).recorrente
                ? `Sim — a cada ${(orgao as any).periodicidade_meses} meses (aviso ${(orgao as any).aviso_antecedencia_dias ?? 30} dias antes)`
                : "Não"}
            </p>
          ) : (
            <div style={{ borderTop: "1px solid var(--borda)", marginTop: 12, paddingTop: 12 }}>
              <div className="grid">
                <div className="field">
                  <label>Razão social / Nome *</label>
                  <input value={razaoSocial} onChange={(e) => { setRazaoSocial(e.target.value); setServidorEdicao(novoResultado()); }}
                    onBlur={() => setRazaoSocial((v) => normalizarEspacos(v))} />
                  <MensagensCampo r={resultadoEdicao} campo="razaoSocial" mostrarErros={tentouEdicao || !!razaoSocial.trim()} />
                </div>
                <div className="field">
                  <label>CNPJ *</label>
                  <input
                    value={cnpj}
                    onChange={(e) => { setCnpj(mascaraCnpj(e.target.value)); setServidorEdicao(novoResultado()); }}
                    placeholder="00.000.000/0000-00"
                    inputMode="numeric"
                    maxLength={18}
                  />
                  <MensagensCampo r={resultadoEdicao} campo="cnpj" mostrarErros={tentouEdicao || normalizarCnpj(cnpj).length === 14} />
                </div>
                <div className="field">
                  <label>Cidade *</label>
                  <input value={cidade} onChange={(e) => { setCidade(e.target.value); setServidorEdicao(novoResultado()); }}
                    onBlur={() => setCidade((v) => normalizarCidade(v))} />
                  <MensagensCampo r={resultadoEdicao} campo="cidade" mostrarErros={tentouEdicao}>
                    <SugestoesCidade cidade={cidade} cidades={cidadesUf} onUsar={setCidade} />
                  </MensagensCampo>
                </div>
                <div className="field">
                  <label>Endereço</label>
                  <input value={endereco} onChange={(e) => setEndereco(e.target.value)}
                    onBlur={() => setEndereco((v) => normalizarEspacos(v))}
                    placeholder="Rua, número, bairro — sugerido nos projetos deste cliente" />
                  <MensagensCampo r={resultadoEdicao} campo="endereco" />
                </div>
                <div className="field">
                  <label>UF *</label>
                  <select value={uf} onChange={(e) => setUf(e.target.value)}>
                    <option value="">Selecione...</option>
                    {UFS_BRASIL.map((u) => (
                      <option key={u.sigla} value={u.sigla}>
                        {u.sigla} — {u.nome}
                      </option>
                    ))}
                  </select>
                  <MensagensCampo r={resultadoEdicao} campo="uf" mostrarErros={tentouEdicao} />
                </div>
                <CamposRecorrencia valor={recorrencia} onChange={(v) => { setRecorrencia(v); setServidorEdicao(novoResultado()); }}
                  r={resultadoEdicao} mostrarErros={tentouEdicao} />
              </div>
              <ResumoValidacao r={resultadoEdicao} rotulos={{ ...ROTULOS_CLIENTE, ...ROTULOS_RECORRENCIA }} mostrarErros={tentouEdicao} />
              <div className="actions">
                <button className="btn" onClick={salvarEdicao} disabled={salvandoEdicao}>
                  {salvandoEdicao ? "Salvando..." : "Salvar alterações"}
                </button>
                {mensagemEdicao && (
                  <span className={`msg ${mensagemEdicao.tipo}`}>
                    {mensagemEdicao.texto}
                    {mensagemEdicao.recarregar && botaoRecarregar}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Cliente recorrente: próximo serviço (vencimento e status). */}
          {(orgao as any).recorrente && !editando && (
            <div className="val-campo" style={{ marginTop: 8 }} aria-live="polite">
              <p style={{ margin: 0, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <strong>Próximo serviço:</strong>
                {proximo?.vencimento ? <span>{dataBr(proximo.vencimento)}</span> : <span className="detalhe" style={{ margin: 0 }}>sem data</span>}
                {proximo && <span className={`chip ${CHIP_RECORRENCIA[proximo.status] || "chip-neutro"}`}>{ROTULO_STATUS_RECORRENCIA[proximo.status]}</span>}
              </p>
              <p className="detalhe" style={{ margin: "2px 0 0" }}>
                {proximo?.ultimaExecucao
                  ? `Última execução em ${dataBr(proximo.ultimaExecucao)}; lembrete ao Comercial a partir de ${dataBr(proximo.abreEm)}.`
                  : "Nenhuma execução registrada ainda — o vencimento conta a partir da primeira execução."}
              </p>
            </div>
          )}

          <AvisoCliente clienteId={orgao.id} compacto />
        </section>

        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2>Contatos ({ativos}{desativados ? ` + ${desativados} desativado${desativados === 1 ? "" : "s"}` : ""})</h2>
            {!contatoForm && (
              <button className="btn secondary" onClick={() => { setContatoForm(novoContatoVazio()); setTentouContato(false); setServidorContato(novoResultado()); setMensagemContato(null); }}>
                + Adicionar contato
              </button>
            )}
          </div>

          {orgao.contatos.length === 0 && !contatoForm && (
            <p style={{ color: "var(--cinza)", fontSize: 13 }}>Nenhum contato cadastrado ainda.</p>
          )}

          {orgao.contatos.map((c) => {
            const inativo = c.ativo === false;
            return (
              <div key={c.id} className="item-analise item-ok" style={inativo ? { opacity: 0.75 } : undefined}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
                  <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    <strong>{c.nome_completo}</strong> — {c.cargo}
                    {inativo && <span className="etapa-badge" style={{ marginLeft: 8, fontSize: 11 }}>desativado</span>}
                    <br />
                    <span style={{ fontSize: 13 }}>
                      {c.email}
                      {c.telefone ? ` · ${c.telefone}` : ""}
                    </span>
                  </div>
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {!inativo && (
                      <button type="button" className="btn-dl btn-sec" onClick={() => abrirEdicaoContato(c)} disabled={!!contatoForm}>Editar</button>
                    )}
                    <button type="button" className="btn-dl btn-sec" onClick={() => alternarAtivo(c)}>
                      {inativo ? "Reativar" : "Desativar"}
                    </button>
                    {podeExcluirContato && (
                      <button type="button" className="btn-dl btn-sec btn-perigo" onClick={() => excluirContato(c)}>Excluir</button>
                    )}
                  </span>
                </div>
                {mensagemLinha?.id === c.id && (
                  <div className="val-campo" style={{ marginTop: 6 }}>
                    <p className={`val-msg ${mensagemLinha.texto.startsWith("✓") ? "" : "val-erro"}`}>{mensagemLinha.texto}</p>
                    {mensagemLinha.emUso && !inativo && (
                      <button type="button" className="val-acao" onClick={() => alternarAtivo(c)}>Desativar “{c.nome_completo}”</button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {contatoForm && (
            <div className="etapa-card">
              <strong style={{ fontSize: 14 }}>{contatoForm.id ? "Editar contato" : "Novo contato"}</strong>
              <div className="grid">
                <div className="field">
                  <label>Nome completo do responsável *</label>
                  <input
                    value={contatoForm.nomeCompleto}
                    onChange={(e) => { setContatoForm((f) => (f ? { ...f, nomeCompleto: e.target.value } : f)); setServidorContato(novoResultado()); }}
                  />
                  <MensagensCampo r={resultadoContato} campo="nomeCompleto" mostrarErros={tentouContato || !!contatoForm.nomeCompleto.trim()} />
                </div>
                <div className="field">
                  <label>Cargo *</label>
                  <input
                    value={contatoForm.cargo}
                    onChange={(e) => setContatoForm((f) => (f ? { ...f, cargo: e.target.value } : f))}
                  />
                  <MensagensCampo r={resultadoContato} campo="cargo" mostrarErros={tentouContato} />
                </div>
                <div className="field">
                  <label>Telefone (com DDD)</label>
                  <input
                    value={contatoForm.telefone || ""}
                    onChange={(e) =>
                      setContatoForm((f) => (f ? { ...f, telefone: mascaraTelefone(e.target.value) } : f))
                    }
                    placeholder="(11) 91234-5678"
                    inputMode="numeric"
                    maxLength={15}
                  />
                  <MensagensCampo r={resultadoContato} campo="telefone" />
                </div>
                <div className="field">
                  <label>E-mail *</label>
                  <input
                    type="email"
                    value={contatoForm.email}
                    onChange={(e) => { setContatoForm((f) => (f ? { ...f, email: e.target.value } : f)); setServidorContato(novoResultado()); }}
                  />
                  <MensagensCampo r={resultadoContato} campo="email" mostrarErros={tentouContato || !!contatoForm.email.trim()} />
                </div>
              </div>
              {contatoForm.id && (
                <p className="detalhe" style={{ margin: "0 0 8px" }}>
                  Mudar o nome atualiza o responsável dos projetos deste cliente (você confirma antes). RDOs, relatórios e entregas já registrados mantêm o nome antigo.
                </p>
              )}
              <div className="actions">
                <button className="btn" onClick={() => salvarContato()} disabled={salvandoContato}>
                  {salvandoContato ? "Salvando..." : "Salvar contato"}
                </button>
                <button className="btn secondary" onClick={() => { setContatoForm(null); setTentouContato(false); setMensagemContato(null); }}>
                  Cancelar
                </button>
                {mensagemContato && (
                  <span className={`msg ${mensagemContato.tipo}`}>
                    {mensagemContato.texto}
                    {mensagemContato.recarregar && botaoRecarregar}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>

        {crm && (
          <Comercial orgaoId={orgao.id} oportunidades={oportunidades} atividades={atividades}
            contato={{ cadaDias: (orgao as any).contato_a_cada_dias ?? null, ultimo: (orgao as any).ultimo_contato_em ?? null }}
            aoMudarContato={(c) => setOrgao((o) => (o ? ({ ...o, ...c } as OrgaoComContatos) : o))} />
        )}

        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2>Projetos deste cliente ({projetos.length})</h2>
            <Link href={`/projetos?novo=1&cliente=${orgao.id}`} className="btn secondary" style={{ display: "inline-block", textDecoration: "none" }}>
              + Novo projeto
            </Link>
          </div>

          {projetos.length === 0 ? (
            <p style={{ color: "var(--cinza)", fontSize: 13 }}>Nenhum projeto aberto para este cliente ainda.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
              {projetos.map((p) => {
                // Progresso de cada OS sobre as fases que valem para ela.
                const pct = p.inspecoes.length
                  ? Math.round(p.inspecoes.reduce((a, i) => a + progressoFase(i.fase, i.com_inspecao).pct, 0) / p.inspecoes.length) : 0;
                return (
                  <Link key={p.id} href={`/projetos/${p.id}`} className="item item-col" style={{ textDecoration: "none", color: "inherit" }}>
                    <div style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <strong style={{ fontSize: 13 }}>{p.codigo_projeto || p.pedido_compra || "Projeto"}</strong>
                      <span className="detalhe" style={{ margin: 0 }}>{p.inspecoes.length} OS{p.inspecoes.length === 1 ? "" : "s"} · {pct}%</span>
                    </div>
                    <div className="fu-progresso" style={{ marginTop: 8 }}>
                      <div className="fu-barra" style={{ width: `${pct}%` }} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

/** Ficha 360° — o lado comercial do cliente: resumo do Follow-up, as
 *  oportunidades (abrem a ficha no Follow-up) e as últimas atividades. */
function Comercial({ orgaoId, oportunidades, atividades, contato, aoMudarContato }: {
  orgaoId: string; oportunidades: OportunidadeCliente[]; atividades: AtividadeCliente[];
  contato: { cadaDias: number | null; ultimo: string | null };
  aoMudarContato: (c: { contato_a_cada_dias: number | null; ultimo_contato_em: string | null }) => void;
}) {
  const r = resumoComercialCliente(oportunidades);
  const hoje = hojeSP();
  const ordenadas = [...oportunidades].sort((a, b) =>
    Number(a.resultado !== "aberta") - Number(b.resultado !== "aberta")
    || (b.resultado_em || b.data).localeCompare(a.resultado_em || a.data));
  const chip = (o: OportunidadeCliente) => (o.resultado === "ganha" ? "chip-sucesso" : o.resultado === "perdida" ? "chip-perigo" : "chip-info");
  const rotulo = (o: OportunidadeCliente) => (o.resultado === "ganha" ? `Ganha em ${dataBr(o.resultado_em)}`
    : o.resultado === "perdida" ? `Perdida em ${dataBr(o.resultado_em)}` : (ETAPAS_FLUXO[o.etapa]?.nome || `Etapa ${o.etapa + 1}`));
  const cartoes = [
    { rot: "Em aberto", val: `${r.abertas}`, sub: r.valorAberto ? moedaBr(r.valorAberto) : "sem valor" },
    { rot: "Ganhas", val: `${r.ganhas}`, sub: r.valorGanho ? moedaBr(r.valorGanho) : "—" },
    { rot: "Perdidas", val: `${r.perdidas}`, sub: "" },
    { rot: "Taxa de ganho", val: r.taxaGanho == null ? "—" : `${Math.round(r.taxaGanho * 100)}%`, sub: "das fechadas" },
  ];

  return (
    <section className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h2>Comercial (Follow-up)</h2>
        <Link href={`/followup?nova=1&cliente=${orgaoId}`} className="btn secondary" style={{ display: "inline-block", textDecoration: "none" }}>
          + Nova oportunidade
        </Link>
      </div>

      <ContatoRelacionamento orgaoId={orgaoId} contato={contato} ultimaAtividade={atividades[0]?.data || null} aoMudar={aoMudarContato} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, margin: "8px 0 12px" }}>
        {cartoes.map((k) => (
          <div key={k.rot} className="item item-col" style={{ alignItems: "flex-start" }}>
            <span className="detalhe" style={{ margin: 0 }}>{k.rot}</span>
            <strong style={{ fontSize: 20 }}>{k.val}</strong>
            {k.sub && <span className="detalhe" style={{ margin: 0 }}>{k.sub}</span>}
          </div>
        ))}
      </div>

      {ordenadas.length === 0 ? (
        <p style={{ color: "var(--cinza)", fontSize: 13 }}>Nenhuma oportunidade no Follow-up para este cliente.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {ordenadas.slice(0, 15).map((o) => {
            const sit = situacaoProximaAcao(o, hoje);
            return (
              <Link key={o.id} href={`/followup?processo=${o.id}`} className="item item-col" style={{ textDecoration: "none", color: "inherit" }}>
                <div style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13 }}>{o.titulo}</strong>
                  <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    {o.valor != null && <strong style={{ fontSize: 13 }}>{moedaBr(o.valor)}</strong>}
                    <span className={`chip ${chip(o)}`}>{rotulo(o)}</span>
                  </span>
                </div>
                {o.resultado === "aberta" && (
                  <span className="detalhe" style={{ margin: 0, color: sit === "atrasada" ? "var(--perigo)" : undefined }}>
                    {o.proxima_acao
                      ? `Próxima ação: ${o.proxima_acao} — ${dataBr(o.proxima_acao_em)}${sit === "atrasada" ? " (atrasada)" : ""}`
                      : "Sem próxima ação"}
                  </span>
                )}
              </Link>
            );
          })}
          {ordenadas.length > 15 && <p className="detalhe">E mais {ordenadas.length - 15} no Follow-up.</p>}
        </div>
      )}

      {atividades.length > 0 && (
        <>
          <h3 style={{ fontSize: 14, margin: "14px 0 6px" }}>Últimas atividades</h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            {atividades.map((a) => {
              const t = TIPOS_ATIVIDADE.find((x) => x.valor === a.tipo);
              return (
                <li key={a.id} style={{ fontSize: 13 }}>
                  <span aria-hidden="true">{t?.icone || "•"}</span>{" "}
                  <strong>{dataBr(a.data)}</strong> · {t?.rotulo || a.tipo}{a.autor ? ` · ${a.autor}` : ""} ·{" "}
                  <Link href={`/followup?processo=${a.processo_id}`}>{a.processo}</Link>
                  <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: "var(--texto-suave)" }}>{a.descricao}</div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** Contato de relacionamento (relatório diário do Comercial): a cada N dias,
 *  mesmo sem oportunidade aberta. Conta do último contato registrado aqui ou
 *  da última atividade no Follow-up deste cliente, o que for mais recente. */
function ContatoRelacionamento({ orgaoId, contato, ultimaAtividade, aoMudar }: {
  orgaoId: string; contato: { cadaDias: number | null; ultimo: string | null }; ultimaAtividade: string | null;
  aoMudar: (c: { contato_a_cada_dias: number | null; ultimo_contato_em: string | null }) => void;
}) {
  const atual = contato.cadaDias == null ? "" : String(contato.cadaDias);
  const [dias, setDias] = useState(atual);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  useEffect(() => { setDias(atual); }, [atual]);
  const base = [contato.ultimo, ultimaAtividade?.slice(0, 10) || null].filter(Boolean).sort().pop() || null;
  const proximo = contato.cadaDias ? (base ? somarDiasCliente(base, contato.cadaDias) : hojeSP()) : null;
  const atrasado = !!proximo && proximo <= hojeSP();

  async function salvar(corpo: Record<string, unknown>, ok: string) {
    setOcupado(true); setMsg(null);
    try {
      const r = await fetch(`/api/orgaos/${orgaoId}/contato`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg({ tipo: "erro", texto: j.erro || "Não foi possível salvar." }); return; }
      aoMudar({ contato_a_cada_dias: j.orgao?.contato_a_cada_dias ?? null, ultimo_contato_em: j.orgao?.ultimo_contato_em ?? null });
      setMsg({ tipo: "ok", texto: ok });
    } finally { setOcupado(false); }
  }

  return (
    <div className="item item-col" style={{ alignItems: "stretch", gap: 6, margin: "8px 0" }}>
      <strong style={{ fontSize: 13 }}>Contato de relacionamento</strong>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 12 }}>
          Entrar em contato a cada (dias)
          <input type="number" min={1} max={365} step={1} inputMode="numeric" value={dias} placeholder="Ex.: 30"
            onChange={(e) => setDias(e.target.value)} style={{ width: 120 }} />
        </label>
        <button type="button" className="btn-azul" disabled={ocupado || dias.trim() === atual}
          onClick={() => salvar({ contatoACadaDias: dias.trim() }, dias.trim() ? "Frequência salva." : "Frequência retirada.")}>
          Salvar frequência
        </button>
        <button type="button" className="btn-doc" disabled={ocupado} onClick={() => salvar({ registrar: true }, "Contato de hoje registrado.")}>
          Registrar contato hoje
        </button>
      </div>
      <span className="detalhe" style={{ margin: 0, color: atrasado ? "var(--perigo)" : undefined }}>
        Último contato: {dataBr(base)}
        {proximo ? ` · próximo: ${dataBr(proximo)}${atrasado ? " (entra nas Tarefas do dia)" : ""}` : " · sem frequência definida"}
      </span>
      {msg && <span className="detalhe" style={{ margin: 0, color: msg.tipo === "erro" ? "var(--perigo)" : "var(--sucesso)" }}>{msg.texto}</span>}
    </div>
  );
}

function somarDiasCliente(iso: string, dias: number): string {
  const d = new Date(iso.slice(0, 10) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
