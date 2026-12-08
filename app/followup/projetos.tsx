"use client";

/**
 * Follow-up — aba Projetos: projetos ganhos até antes da execução. Um card
 * por projeto, na coluna da OS mais atrasada (lib/asp/followup-projetos.ts).
 * As fases mudam na própria OS (com as regras de cada fase); o card leva ao
 * projeto e cada OS listada leva à OS.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { dataCurta } from "@/app/components/crm/tipos";
import { COLUNAS_PROJETO, faltaAgendarExecucao, LIMITE_PARADO_DIAS, resumoQuadroProjetos, type CardProjeto } from "@/lib/asp/followup-projetos";
import { tituloFase } from "@/lib/asp/fases";
import s from "@/app/components/crm/crm.module.css";

type Filtro = "" | "parados" | "semOs" | "agendarVisita" | "agendarExecucao";

export default function QuadroProjetos() {
  const [cards, setCards] = useState<CardProjeto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [fCliente, setFCliente] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("");

  const carregar = useCallback(async () => {
    setErro("");
    try {
      const r = await fetch("/api/followup/projetos", { cache: "no-store" });
      if (r.status === 401) { window.location.href = "/login"; return; }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.erro || "Falha ao carregar os projetos.");
      setCards(d.cards || []);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao carregar os projetos.");
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const clientes = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of cards) if (c.cliente) m.set(c.cliente.id, c.cliente.razao_social);
    return [...m].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [cards]);

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return cards.filter((c) => {
      if (t && !`${c.codigo || ""} ${c.pedido || ""} ${c.cliente?.razao_social || ""} ${c.responsavel || ""}`.toLowerCase().includes(t)) return false;
      if (fCliente && c.cliente?.id !== fCliente) return false;
      if (filtro === "parados" && !c.parado) return false;
      if (filtro === "semOs" && c.fase !== 1) return false;
      if (filtro === "agendarVisita" && c.fase !== 2) return false;
      if (filtro === "agendarExecucao" && !faltaAgendarExecucao(c)) return false;
      return true;
    });
  }, [cards, busca, fCliente, filtro]);
  const resumo = resumoQuadroProjetos(cards);
  const alterna = (f: Filtro) => setFiltro((v) => (v === f ? "" : f));
  const temFiltro = !!(busca || fCliente || filtro);

  return (
    <>
      <div className={s.resumo}>
        <div className={s.resumoCard}><span className={s.resumoNum}>{resumo.total}</span><span className="detalhe">Projetos antes da execução</span></div>
        <button type="button" className={`${s.resumoCard} ${resumo.parados ? s.resumoAlerta : ""}`} onClick={() => alterna("parados")} aria-pressed={filtro === "parados"}
          title={`Na mesma fase há mais de ${LIMITE_PARADO_DIAS} dias`}>
          <span className={s.resumoNum}>{resumo.parados}</span><span className="detalhe">Parados há mais de {LIMITE_PARADO_DIAS} dias</span>
        </button>
        <button type="button" className={s.resumoCard} onClick={() => alterna("semOs")} aria-pressed={filtro === "semOs"}>
          <span className={s.resumoNum}>{resumo.semOs}</span><span className="detalhe">Sem OS cadastrada</span>
        </button>
        <button type="button" className={s.resumoCard} onClick={() => alterna("agendarVisita")} aria-pressed={filtro === "agendarVisita"}>
          <span className={s.resumoNum}>{resumo.paraAgendarVisita}</span><span className="detalhe">Agendar visita / inspeção</span>
        </button>
        <button type="button" className={s.resumoCard} onClick={() => alterna("agendarExecucao")} aria-pressed={filtro === "agendarExecucao"}>
          <span className={s.resumoNum}>{resumo.paraAgendarExecucao}</span><span className="detalhe">Agendar execução (OS sem data)</span>
        </button>
      </div>

      <div className={s.filtros}>
        <label className={s.campo} style={{ flex: 2 }}>
          <span>Buscar</span>
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Código, pedido, cliente ou responsável" />
        </label>
        <label className={s.campo}>
          <span>Cliente</span>
          <select value={fCliente} onChange={(e) => setFCliente(e.target.value)}>
            <option value="">Todos</option>
            {clientes.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select>
        </label>
        {temFiltro && (
          <button type="button" className="btn-doc" style={{ alignSelf: "flex-end" }}
            onClick={() => { setBusca(""); setFCliente(""); setFiltro(""); }}>Limpar</button>
        )}
      </div>

      {carregando && <p className="vazio">Carregando...</p>}
      {erro && <p className="vazio">❌ {erro}</p>}
      {!carregando && !erro && cards.length === 0 && <p className="vazio">Nenhum projeto antes da execução. Os projetos aparecem aqui ao serem abertos em Projetos e saem quando todas as OSs chegam à Execução.</p>}

      {!carregando && cards.length > 0 && (
        <div className={s.quadro} role="list" aria-label="Projetos por fase">
          {COLUNAS_PROJETO.map((c) => {
            const lista = filtrados.filter((p) => p.fase === c.fase);
            return (
              <section key={c.fase} role="listitem" aria-label={c.titulo} className={s.coluna}>
                <header className={s.colunaTopo}>
                  <strong>{c.fase === 1 ? "1. " : `${c.fase}. `}{c.titulo}</strong>
                  <span className="detalhe">{lista.length}</span>
                </header>
                <div className={s.cards}>
                  {lista.length === 0 && <p className={s.colunaVazia}>—</p>}
                  {lista.map((p) => <Card key={p.id} p={p} />)}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

function Card({ p }: { p: CardProjeto }) {
  const fases = Object.entries(p.porFase).map(([f, n]) => ({ f: Number(f), n })).sort((a, b) => a.f - b.f);
  const total = fases.reduce((a, x) => a + x.n, 0);
  return (
    <div className={s.card} style={{ cursor: "default" }}>
      <Link href={`/projetos/${p.id}`} className={s.cardTitulo} style={{ color: "var(--texto)" }}>
        {p.codigo || "Projeto sem código"}{p.pedido ? ` · PC ${p.pedido}` : ""}
      </Link>
      <span className={s.cardCliente}>{p.cliente?.razao_social || "Sem cliente"}</span>
      {total > 0 && (
        <span className="detalhe" style={{ fontSize: 11 }} title={fases.map((x) => `${x.n} em ${tituloFase(x.f)}`).join("\n")}>
          {fases.length === 1 ? `${total} OS${total > 1 ? "s" : ""} na fase ${fases[0].f}` : `${total} OSs: ${fases.map((x) => `${x.n} na fase ${x.f}`).join(" · ")}`}
        </span>
      )}
      {p.pendentes.length > 1 && (
        <details style={{ fontSize: 12 }}>
          <summary style={{ cursor: "pointer" }}>Ver OSs</summary>
          <ul style={{ margin: "4px 0 0", paddingLeft: 16 }}>
            {p.pendentes.map((o) => (
              <li key={o.id}><Link href={`/inspecoes/${o.id}`}>{o.identificacao}</Link> — fase {o.fase}, há {o.dias} d</li>
            ))}
          </ul>
        </details>
      )}
      {p.pendentes.length === 1 && (
        <Link href={`/inspecoes/${p.pendentes[0].id}`} style={{ fontSize: 12 }}>Abrir OS {p.pendentes[0].identificacao}</Link>
      )}
      {p.fase === 6 && (
        <span className="detalhe" style={{ fontSize: 11 }}>
          {p.execucaoAgendada === 0 ? "Execução ainda sem data"
            : p.execucaoAgendada < p.osNaColuna ? `${p.execucaoAgendada} de ${p.osNaColuna} OSs com execução agendada · próxima ${dataCurta(p.proximaExecucao)}`
            : `Execução agendada: ${dataCurta(p.proximaExecucao)}`}
        </span>
      )}
      <span className={`${s.acao} ${p.parado ? s.acaoAtrasada : ""}`}
        title={`Nesta fase desde ${dataCurta(p.desde)}${p.responsavel ? ` · Responsável: ${p.responsavel}` : ""}`}>
        {p.parado ? "⚠ parado · " : ""}{p.dias === 0 ? "entrou hoje" : `há ${p.dias} dia${p.dias > 1 ? "s" : ""} nesta fase`}{p.responsavel ? ` · ${p.responsavel}` : ""}
      </span>
    </div>
  );
}
