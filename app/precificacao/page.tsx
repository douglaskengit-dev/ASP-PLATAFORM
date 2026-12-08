"use client";

/** ASP — Parâmetros de precificação da proposta (docs/ESPEC-CALCULO-PROPOSTA.md).
 * Admin e Gerência editam; Comercial consulta. Os pontos em aberto da
 * especificação aparecem como "a confirmar" até alguém salvar ou confirmar. */
import { useCallback, useEffect, useMemo, useState } from "react";
import TituloPagina from "@/app/components/TituloPagina";
import { GRUPOS_PRECIFICACAO, lerNumeroDecimal, numeroParaCampo, type ParametroPrecificacao } from "@/lib/validacao/precificacao";

interface Mudanca { id: number; chave: string; anterior: number | null; novo: number; em: string; por: string | null }

const fmt = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: 4 }));

export default function PrecificacaoPage() {
  const [params, setParams] = useState<ParametroPrecificacao[]>([]);
  const [hist, setHist] = useState<Mudanca[]>([]);
  const [podeEditar, setPodeEditar] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  /** Texto digitado por chave (só o que mudou). */
  const [edicao, setEdicao] = useState<Record<string, string>>({});

  const carregar = useCallback(async () => {
    const r = await fetch("/api/precificacao", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(d.erro || "Falha ao carregar."); setCarregando(false); return; }
    setParams(d.parametros || []); setHist(d.historico || []); setPodeEditar(!!d.podeEditar); setAviso(d.aviso || "");
    setEdicao({}); setCarregando(false);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const porChave = useMemo(() => new Map(params.map((p) => [p.chave, p])), [params]);
  const alteradas = Object.entries(edicao).filter(([k, t]) => {
    const n = lerNumeroDecimal(t);
    return n === null || Number.isNaN(n) || n !== porChave.get(k)?.valor;
  });
  const invalidas = alteradas.filter(([, t]) => { const n = lerNumeroDecimal(t); return n === null || Number.isNaN(n) || n < 0; });
  const pendentes = params.filter((p) => !p.confirmado).length;

  async function enviar(corpo: { alteracoes?: { chave: string; valor: string }[]; confirmar?: string[] }, msg: string) {
    setSalvando(true); setErro(null); setOk(null);
    try {
      const r = await fetch("/api/precificacao", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(d.erro || "Falha ao salvar."); return; }
      setOk(msg);
      await carregar();
    } finally { setSalvando(false); }
  }

  if (carregando) return <div className="page-larga"><p className="vazio">Carregando…</p></div>;

  return (
    <div className="page-larga" style={{ paddingBottom: alteradas.length ? 90 : undefined }}>
      <TituloPagina titulo="Precificação" subtitulo="Valores padrão usados no cálculo da proposta. Cada proposta guarda os valores do momento em que foi calculada." />
      {aviso && <p className="erro-texto">{aviso}</p>}
      {erro && <p className="erro-texto" role="alert">{erro}</p>}
      {ok && <p className="detalhe" role="status" style={{ color: "var(--sucesso)", fontWeight: 600 }}>{ok}</p>}
      {!podeEditar && <p className="detalhe">Somente consulta: os valores são alterados pela Administração, pela Gerência e pelo Comercial.</p>}
      {pendentes > 0 && (
        <div className="card" style={{ borderLeft: "4px solid var(--pendente)", padding: "14px 18px" }}>
          <strong>{pendentes} {pendentes === 1 ? "valor a confirmar" : "valores a confirmar"}.</strong>{" "}
          <span className="detalhe">Vieram das planilhas ou são sugestões. Ajuste o que for preciso e salve, ou use “Confirmar valores” em cada grupo.</span>
        </div>
      )}

      {GRUPOS_PRECIFICACAO.map((g) => {
        const itens = params.filter((p) => p.grupo === g.grupo).sort((a, b) => a.ordem - b.ordem);
        if (!itens.length) return null;
        const aConfirmar = itens.filter((p) => !p.confirmado);
        return (
          <section className="card" key={g.grupo} aria-labelledby={`g-${g.grupo}`}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
              <div style={{ minWidth: 0 }}>
                <h2 id={`g-${g.grupo}`} style={{ margin: 0 }}>{g.titulo}</h2>
                <p className="detalhe" style={{ margin: "4px 0 0" }}>{g.descricao}</p>
              </div>
              {podeEditar && aConfirmar.length > 0 && (
                <button type="button" className="btn-doc" disabled={salvando}
                  onClick={() => enviar({ confirmar: aConfirmar.map((p) => p.chave) }, `${g.titulo}: valores confirmados.`)}>
                  ✓ Confirmar valores ({aConfirmar.length})
                </button>
              )}
            </div>
            <div style={{ marginTop: 12 }}>
              {itens.map((p) => {
                const texto = edicao[p.chave] ?? numeroParaCampo(p.valor);
                const n = lerNumeroDecimal(texto);
                const ruim = n === null || Number.isNaN(n) || n < 0;
                const mudou = p.chave in edicao && !ruim && n !== p.valor;
                return (
                  <div key={p.chave} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 0", borderTop: "1px solid var(--borda)", flexWrap: "wrap" }}>
                    <label htmlFor={`p-${p.chave}`} style={{ flex: "1 1 260px", minWidth: 0 }}>
                      <span style={{ fontWeight: 600, color: "var(--texto)" }}>{p.rotulo}</span>
                      {!p.confirmado && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, padding: "1px 7px", borderRadius: 999, background: "var(--pendente-bg)", color: "var(--pendente)" }}>a confirmar</span>}
                      <span className="detalhe" style={{ display: "block" }}>
                        {p.referencia}
                        {p.atualizado_por_nome ? ` · alterado por ${p.atualizado_por_nome} em ${new Date(p.atualizado_em).toLocaleDateString("pt-BR")}` : ""}
                      </span>
                    </label>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <input id={`p-${p.chave}`} inputMode="decimal" value={texto} disabled={!podeEditar}
                        aria-invalid={ruim}
                        onChange={(e) => { const v = e.target.value; setEdicao((ed) => ({ ...ed, [p.chave]: v })); setOk(null); }}
                        style={{ width: 120, textAlign: "right", fontVariantNumeric: "tabular-nums",
                          borderColor: ruim ? "var(--perigo)" : mudou ? "var(--primaria)" : undefined, fontWeight: mudou ? 700 : undefined }} />
                      <span className="detalhe" style={{ minWidth: 90 }}>{p.unidade}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {hist.length > 0 && (
        <details className="card">
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Histórico de alterações ({hist.length})</summary>
          <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0 }}>
            {hist.map((h) => (
              <li key={h.id} style={{ padding: "6px 0", borderTop: "1px solid var(--borda)" }}>
                <strong>{porChave.get(h.chave)?.rotulo || h.chave}</strong>: {fmt(h.anterior)} → <strong>{fmt(h.novo)}</strong> {porChave.get(h.chave)?.unidade}
                <span className="detalhe"> · {new Date(h.em).toLocaleString("pt-BR")}{h.por ? ` · ${h.por}` : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {podeEditar && alteradas.length > 0 && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 20, background: "var(--bg-card)", borderTop: "1px solid var(--borda)", boxShadow: "0 -4px 16px rgba(0,0,0,.12)" }}>
          <div className="page-larga" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "flex-end", padding: "12px 16px", flexWrap: "wrap" }}>
            <span className="detalhe" style={{ marginRight: "auto" }}>
              {invalidas.length ? `${invalidas.length} valor(es) inválido(s): corrija antes de salvar.` : `${alteradas.length} ${alteradas.length === 1 ? "valor alterado" : "valores alterados"}`}
            </span>
            <button type="button" className="btn-doc" disabled={salvando} onClick={() => { setEdicao({}); setErro(null); }}>Desfazer</button>
            <button type="button" className="btn-azul" disabled={salvando || invalidas.length > 0}
              onClick={() => enviar({ alteracoes: alteradas.map(([chave, valor]) => ({ chave, valor })) }, "Valores salvos.")}>
              {salvando ? "Salvando…" : "Salvar alterações"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
