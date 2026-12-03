"use client";

import { useEffect, useState } from "react";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
interface Projeto { id: string; codigo: string; cliente: string | null; propostas: number }

/** Exportação do cálculo de várias propostas (Gerência e Administração):
 *  por projeto (as propostas da oportunidade, com as revisões), por ano ou
 *  por mês do envio. Some para quem não tem acesso (a API responde 403). */
export default function ExportarCalculo() {
  const hoje = new Date();
  const [acesso, setAcesso] = useState(false);
  const [projetos, setProjetos] = useState<Projeto[]>([]);
  const [modo, setModo] = useState<"projeto" | "ano" | "mes">("mes");
  const [projeto, setProjeto] = useState("");
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [baixando, setBaixando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/propostas/exportar?listar=projetos", { cache: "no-store" }).then(async (r) => {
      if (!r.ok) return;
      const d = await r.json().catch(() => ({}));
      setAcesso(true); setProjetos(d.projetos || []);
    }).catch(() => {});
  }, []);
  if (!acesso) return null;

  const filtro = modo === "projeto" ? (projeto ? `projeto=${encodeURIComponent(projeto)}` : "") : modo === "ano" ? `ano=${ano}` : `ano=${ano}&mes=${mes}`;
  async function baixar(formato: "planilha" | "relatorio") {
    if (!filtro) { setErro("Escolha o projeto."); return; }
    setBaixando(formato); setErro(null);
    try {
      const r = await fetch(`/api/propostas/exportar?formato=${formato}&${filtro}`, { cache: "no-store" });
      if (!r.ok) { const d = await r.json().catch(() => ({})); setErro(d.erro || "Falha ao exportar."); return; }
      const cd = r.headers.get("Content-Disposition") || "";
      const m = /filename\*=UTF-8''([^;]+)/.exec(cd);
      const nome = m ? decodeURIComponent(m[1]) : formato === "planilha" ? "Calculo ASP.xlsx" : "Calculo ASP.pdf";
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch { setErro("Falha ao exportar."); } finally { setBaixando(null); }
  }

  const anos = Array.from({ length: 6 }, (_, k) => hoje.getFullYear() - k);
  return (
    <div className="card" style={{ padding: "12px 18px" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <strong>Exportar cálculo</strong>
        <span className="detalhe" style={{ flex: "1 1 260px" }}>Várias propostas num arquivo: o resumo de todas (custo, impostos, comissão, negociação, margem, preço e valor aceito) e o cálculo de cada uma. Uso interno: não enviar ao cliente.</span>
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", marginTop: 10 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="detalhe">Exportar por</span>
          <select value={modo} onChange={(e) => { setModo(e.target.value as typeof modo); setErro(null); }}>
            <option value="projeto">Projeto</option>
            <option value="ano">Ano</option>
            <option value="mes">Mês</option>
          </select>
        </label>
        {modo === "projeto" ? (
          <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 260 }}>
            <span className="detalhe">Projeto</span>
            <select value={projeto} onChange={(e) => setProjeto(e.target.value)}>
              <option value="">{projetos.length ? "Escolha o projeto…" : "Nenhum projeto com proposta"}</option>
              {projetos.map((p) => <option key={p.id} value={p.id}>{p.codigo}{p.cliente ? ` — ${p.cliente}` : ""} ({p.propostas})</option>)}
            </select>
          </label>
        ) : (
          <>
            {modo === "mes" && (
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="detalhe">Mês do envio</span>
                <select value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                  {MESES.map((m, k) => <option key={m} value={k + 1}>{m}</option>)}
                </select>
              </label>
            )}
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="detalhe">{modo === "ano" ? "Ano do envio" : "Ano"}</span>
              <select value={ano} onChange={(e) => setAno(Number(e.target.value))}>
                {anos.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
          </>
        )}
        <button type="button" className="btn-doc" disabled={!!baixando} onClick={() => baixar("planilha")}>{baixando === "planilha" ? "Gerando…" : "Planilha (Excel, com fórmulas)"}</button>
        <button type="button" className="btn-doc" disabled={!!baixando} onClick={() => baixar("relatorio")}>{baixando === "relatorio" ? "Gerando…" : "Relatório (PDF)"}</button>
      </div>
      <p className="detalhe" style={{ margin: "8px 0 0" }}>
        {modo === "projeto" ? "Projeto: as propostas da oportunidade ligada ao projeto (Fechar ganho), com as revisões." : "Ano e mês contam pela data do envio; propostas não enviadas ficam de fora."}
      </p>
      {erro && <p className="erro-texto" role="alert" style={{ margin: "8px 0 0" }}>{erro}</p>}
    </div>
  );
}
