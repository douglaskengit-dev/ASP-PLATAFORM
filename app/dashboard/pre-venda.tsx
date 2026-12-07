"use client";

/** Pré-venda (questionários, propostas calculadas e pré-cadastro) nos
 * Dashboards Comercial e de Gerência. Dados de lib/asp/dashboard-pre-venda.ts,
 * que as rotas devolvem em painel.preVenda (null = indisponível). */
import Link from "next/link";
import type { PainelPreVenda } from "@/lib/asp/dashboard-pre-venda";
import { ROTULO_SITUACAO_PROPOSTA, type SituacaoProposta } from "@/lib/propostas/situacao";
import { ddmmaa, dec, dias, Kpi, ListaCurta, moeda, num, pct, plural, Secao, Vazio } from "./componentes";
import s from "./dashboard.module.css";

type P = { v: PainelPreVenda };
const fmtMargem = (m: number | null) => (m == null ? "—" : `${dec(m)}%`);

// ── Comercial ────────────────────────────────────────────────────────────────

export function KpisPreVendaComercial({ v }: P) {
  const q = v.questionarios, p = v.propostas;
  return (
    <>
      <Kpi def="cQuestionarios" valor={num(q.paraRevisar + q.aguardandoCliente)} alerta={q.atrasados > 0}
        sub={<>{num(q.paraRevisar)} para revisar · {num(q.aguardandoCliente)} com o cliente{q.atrasados ? ` (${num(q.atrasados)} para cobrar)` : ""} · no período {num(q.criados)} {q.criados === 1 ? "criado" : "criados"}, {num(q.respondidos)} {q.respondidos === 1 ? "respondido" : "respondidos"}{q.taxaResposta != null ? ` (${pct(q.taxaResposta)})` : ""}</>} />
      <Kpi def="cPropostasCalc" valor={moeda(p.valorAguardando)} alerta={p.respostaAtrasada > 0 || p.aprovadasSemEnvio > 0}
        sub={<>{plural(p.aguardandoResposta, "enviada aguardando resposta", "enviadas aguardando resposta")}{p.respostaAtrasada ? ` (${num(p.respostaAtrasada)} sem resposta)` : ""} · {num(p.aprovadasSemEnvio)} aprovada{p.aprovadasSemEnvio === 1 ? "" : "s"} para enviar · {num(p.emAprovacao)} em aprovação · {plural(p.rascunhos, "rascunho", "rascunhos")}</>} />
      <Kpi def="cPreCadastro" valor={num(v.preCadastro.clientes)} alerta={v.preCadastro.travados > 0}
        sub={v.preCadastro.travados ? <>{plural(v.preCadastro.travados, "com proposta aceita (Fechar ganho travado)", "com proposta aceita (Fechar ganho travado)")}</> : "nenhum com proposta aceita"} />
    </>
  );
}

export function SecoesPreVendaComercial({ v }: P) {
  return (
    <>
      <div className={s.grade2}>
        <QuestionariosAcao v={v} />
        <PreCadastro v={v} />
      </div>
      <div className={s.cheio}><PropostasCalcAcao v={v} /></div>
    </>
  );
}

function QuestionariosAcao({ v }: P) {
  const q = v.questionarios;
  const l = v.questionariosAcao;
  return (
    <Secao def="cQuestionarios" titulo="Questionários para agir" contador={l.length}>
      <p className={s.sub} style={{ margin: "0 0 8px", display: "flex", flexWrap: "wrap", gap: 6 }}>
        <span className={s.chip}>{num(q.paraRevisar)} para revisar</span>
        <span className={s.chip}>{num(q.aguardandoCliente)} com o cliente</span>
        {q.atrasados > 0 && <span className={`${s.chip} ${s.chipAlerta}`}>{num(q.atrasados)} para cobrar</span>}
        {q.tempoResposta && <span className={s.chip}>resposta em {dec(q.tempoResposta.mediana)} d (mediana)</span>}
      </p>
      {l.length === 0 ? <Vazio>Nenhum questionário com o cliente ou para revisar.</Vazio> : (
        <ListaCurta itens={l} inicial={8} total={l.length} chave={(x) => x.id} render={(x) => (
          <div className={s.linha}>
            <span>
              <Link className={s.link} href={`/questionarios/${x.id}`}>{x.cliente}</Link>
              <span className={s.sub}>{x.tipo} · {x.situacao === "revisar" ? "respondido" : "enviado"} em {ddmmaa(x.desde)}</span>
            </span>
            {x.situacao === "revisar"
              ? <span className={s.chip}>revisar · {dias(x.dias)}</span>
              : <span className={`${s.chip}${x.atrasado ? ` ${s.chipAlerta}` : ""}`}>{x.atrasado ? "cobrar · " : "com o cliente · "}{dias(x.dias)}</span>}
          </div>
        )} />
      )}
    </Secao>
  );
}

function PropostasCalcAcao({ v }: P) {
  const p = v.propostas;
  const l = v.propostasAcao;
  return (
    <Secao def="cPropostasCalc" titulo="Propostas calculadas para agir" contador={l.length}>
      <p className={s.sub} style={{ margin: "0 0 8px", display: "flex", flexWrap: "wrap", gap: 6 }}>
        <span className={s.chip}>no período: {plural(p.enviadas, "enviada", "enviadas")} ({moeda(p.valorEnviado)})</span>
        <span className={s.chip}>{plural(p.aceitas, "aceita", "aceitas")} ({moeda(p.valorAceito)})</span>
        {p.taxaAceite != null && <span className={s.chip}>aceite {pct(p.taxaAceite)}</span>}
        {p.emAprovacao > 0 && <span className={s.chip}>{num(p.emAprovacao)} esperando a Gerência</span>}
      </p>
      {l.length === 0 ? <Vazio>Nenhuma proposta aprovada para enviar ou aguardando resposta.</Vazio> : (
        <ListaCurta itens={l} inicial={8} total={l.length} chave={(x) => x.id} render={(x) => (
          <div className={s.linha}>
            <span>
              <Link className={s.link} href={`/propostas/${x.id}`}>{x.titulo}</Link>
              <span className={s.sub}>{[x.cliente, x.revisao > 1 ? `revisão ${x.revisao}` : null, moeda(x.preco)].filter(Boolean).join(" · ")}</span>
            </span>
            {x.situacao === "aprovada"
              ? <span className={`${s.chip}${x.atrasada ? ` ${s.chipAlerta}` : ""}`}>aprovada · enviar{x.dias != null ? ` · ${dias(x.dias)}` : ""}</span>
              : <span className={`${s.chip}${x.atrasada ? ` ${s.chipAlerta}` : ""}`}>{x.atrasada ? "sem resposta" : "aguardando"}{x.dias != null ? ` · ${dias(x.dias)}` : ""}</span>}
          </div>
        )} />
      )}
    </Secao>
  );
}

function PreCadastro({ v }: P) {
  const l = v.preCadastro.lista;
  return (
    <Secao def="cPreCadastro" contador={l.length}>
      {l.length === 0 ? <Vazio>Nenhum cliente em pré-cadastro.</Vazio> : (
        <ListaCurta itens={l} inicial={8} total={l.length} chave={(x) => x.clienteId} render={(x) => (
          <div className={s.linha}>
            <span>
              <Link className={s.link} href={`/orgaos/${x.clienteId}`}>{x.cliente}</Link>
              <span className={s.sub}>{plural(x.questionarios, "questionário", "questionários")} · {plural(x.propostas, "proposta", "propostas")}</span>
            </span>
            {x.aceitas > 0
              ? <span className={`${s.chip} ${s.chipAlerta}`}>proposta aceita · completar cadastro</span>
              : <span className={s.chip}>pré-cadastro</span>}
          </div>
        )} />
      )}
    </Secao>
  );
}

// ── Gerência ─────────────────────────────────────────────────────────────────

export function KpisPreVendaGerencia({ v }: P) {
  const p = v.propostas;
  return (
    <>
      <Kpi def="gAprovacao" valor={num(p.emAprovacao)} alerta={p.aprovacaoAtrasada > 0}
        sub={p.emAprovacao ? <>{p.aprovacaoAtrasada ? `${num(p.aprovacaoAtrasada)} atrasada${p.aprovacaoAtrasada === 1 ? "" : "s"} · ` : ""}{v.filaAprovacao[0]?.dias != null ? <>mais antiga há {dias(v.filaAprovacao[0].dias)}</> : "esperando a Gerência"}</> : "nenhuma esperando a Gerência"} />
      <Kpi def="gMargens" periodo valor={p.margemMedia == null ? "—" : dec(p.margemMedia)} unidade={p.margemMedia == null ? undefined : "%"} alerta={p.abaixoMinimo > 0}
        sub={p.enviadas ? <>média de {plural(p.enviadas, "enviada", "enviadas")} · {num(p.abaixoMinimo)} abaixo do mínimo</> : "nenhuma proposta enviada no período"} />
      <Kpi def="gAceite" periodo valor={pct(p.taxaAceite)}
        sub={p.aceitas + p.recusadas ? <>{num(p.aceitas)} de {plural(p.aceitas + p.recusadas, "resposta", "respostas")} · {moeda(p.valorAceito)} aceitos · {moeda(p.valorEnviado)} enviados</> : <>nenhuma resposta no período · {moeda(p.valorEnviado)} enviados</>} />
    </>
  );
}

export function SecoesPreVendaGerencia({ v }: P) {
  return (
    <div className={s.grade2}>
      <FilaAprovacao v={v} />
      <EnviadasPeriodo v={v} />
    </div>
  );
}

function FilaAprovacao({ v }: P) {
  const l = v.filaAprovacao;
  return (
    <Secao def="gAprovacao" contador={l.length}>
      {l.length === 0 ? <Vazio>Nenhuma proposta esperando a aprovação da Gerência.</Vazio> : (
        <ListaCurta itens={l} inicial={8} total={l.length} chave={(x) => x.id} render={(x) => (
          <div className={s.linha}>
            <span>
              <Link className={s.link} href={`/propostas/${x.id}`}>{x.titulo}</Link>
              <span className={s.sub}>{[x.cliente, x.revisao > 1 ? `revisão ${x.revisao}` : null, moeda(x.preco), `margem ${fmtMargem(x.margem)}`].filter(Boolean).join(" · ")}</span>
            </span>
            <span className={`${s.chip}${x.abaixoMinimo ? ` ${s.chipAlerta}` : ""}`}>{x.abaixoMinimo ? "abaixo do mínimo · " : ""}{x.dias != null ? dias(x.dias) : "—"}</span>
          </div>
        )} />
      )}
    </Secao>
  );
}

function EnviadasPeriodo({ v }: P) {
  const l = v.enviadasPeriodo;
  return (
    <Secao def="gMargens" titulo="Propostas enviadas no período" periodo contador={l.length}>
      {l.length === 0 ? <Vazio>Nenhuma proposta enviada no período.</Vazio> : (
        <ListaCurta itens={l} inicial={8} total={l.length} chave={(x) => x.id} render={(x) => (
          <div className={s.linha}>
            <span>
              <Link className={s.link} href={`/propostas/${x.id}`}>{x.titulo}</Link>
              <span className={s.sub}>{[x.cliente, `enviada em ${ddmmaa(x.enviadaEm)}`, moeda(x.preco), ROTULO_SITUACAO_PROPOSTA[x.situacao as SituacaoProposta] || x.situacao].join(" · ")}</span>
            </span>
            <span className={`${s.chip}${x.abaixoMinimo ? ` ${s.chipAlerta}` : ""}`}>margem {fmtMargem(x.margem)}</span>
          </div>
        )} />
      )}
    </Secao>
  );
}
