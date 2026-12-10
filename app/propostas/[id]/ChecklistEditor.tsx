"use client";
/** Check list das atividades desta proposta: o Comercial marca quem é o
 *  responsável (ASP / Cliente) por cada tarefa, edita o texto, inclui e tira
 *  tarefas e grupos. Sem ajuste, vale o check list padrão da biblioteca. */

export interface LinhaCheck { texto: string; asp: boolean; cliente: boolean }
export interface GrupoCheck { titulo: string; linhas: LinhaCheck[] }

export default function ChecklistEditor({ valor, padrao, podeEditar, onMudar }: {
  /** Check list ajustado (null = usa o padrão). */
  valor: GrupoCheck[] | null;
  padrao: GrupoCheck[];
  podeEditar: boolean;
  onMudar: (v: GrupoCheck[] | null) => void;
}) {
  const ajustado = !!valor?.length;
  const grupos = ajustado ? valor! : padrao;
  const copia = () => grupos.map((g) => ({ titulo: g.titulo, linhas: g.linhas.map((l) => ({ ...l })) }));
  const mudar = (f: (g: GrupoCheck[]) => void) => { const n = copia(); f(n); onMudar(n); };
  const cel: React.CSSProperties = { padding: "3px 6px", borderBottom: "1px solid var(--borda, #e5e7eb)", verticalAlign: "middle" };

  if (!grupos.length) return <p className="detalhe" style={{ margin: 0 }}>Esta proposta não tem check list (nenhum texto da biblioteca na seção “Check list das atividades”).</p>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span className="detalhe">
        {ajustado ? "Check list ajustado para esta proposta." : "Check list padrão, pelos serviços da proposta."} Marque o responsável por cada tarefa; uma tarefa pode ser dos dois.
        {ajustado && podeEditar ? <> <button type="button" className="btn-sec btn-sm" onClick={() => onMudar(null)}>Voltar ao padrão</button></> : null}
      </span>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={{ ...cel, textAlign: "left" }}>Tarefa</th>
              <th style={{ ...cel, width: 56 }}>ASP</th>
              <th style={{ ...cel, width: 64 }}>Cliente</th>
              <th style={{ ...cel, width: 40 }} aria-label="Tirar" />
            </tr>
          </thead>
          <tbody>
            {grupos.map((g, gi) => (
              <Grupo key={gi} g={g} podeEditar={podeEditar} cel={cel}
                onTitulo={(t) => mudar((n) => { n[gi].titulo = t; })}
                onLinha={(li, campo, v) => mudar((n) => { (n[gi].linhas[li] as any)[campo] = v; })}
                onTirarLinha={(li) => mudar((n) => { n[gi].linhas.splice(li, 1); if (!n[gi].linhas.length) n.splice(gi, 1); })}
                onNovaLinha={() => mudar((n) => { n[gi].linhas.push({ texto: "", asp: false, cliente: false }); })} />
            ))}
          </tbody>
        </table>
      </div>
      {podeEditar ? <div><button type="button" className="btn-sec btn-sm" disabled={grupos.length >= 15}
        onClick={() => mudar((n) => { n.push({ titulo: "Novo grupo", linhas: [{ texto: "", asp: false, cliente: false }] }); })}>+ Grupo de tarefas</button></div> : null}
    </div>
  );
}

function Grupo({ g, podeEditar, cel, onTitulo, onLinha, onTirarLinha, onNovaLinha }: {
  g: GrupoCheck; podeEditar: boolean; cel: React.CSSProperties;
  onTitulo: (t: string) => void;
  onLinha: (li: number, campo: "texto" | "asp" | "cliente", v: string | boolean) => void;
  onTirarLinha: (li: number) => void;
  onNovaLinha: () => void;
}) {
  return (
    <>
      <tr style={{ background: "var(--fundo-suave, #f3f4f6)" }}>
        <td style={cel} colSpan={4}>
          <input value={g.titulo} disabled={!podeEditar} maxLength={120} aria-label="Grupo de tarefas" style={{ width: "100%", fontWeight: 600 }} onChange={(e) => onTitulo(e.target.value)} />
        </td>
      </tr>
      {g.linhas.map((l, li) => (
        <tr key={li}>
          <td style={cel}><input value={l.texto} disabled={!podeEditar} maxLength={400} placeholder="Descreva a tarefa" aria-label="Tarefa" style={{ width: "100%" }} onChange={(e) => onLinha(li, "texto", e.target.value)} /></td>
          <td style={{ ...cel, textAlign: "center" }}><input type="checkbox" checked={l.asp} disabled={!podeEditar} aria-label={`ASP: ${l.texto}`} onChange={(e) => onLinha(li, "asp", e.target.checked)} /></td>
          <td style={{ ...cel, textAlign: "center" }}><input type="checkbox" checked={l.cliente} disabled={!podeEditar} aria-label={`Cliente: ${l.texto}`} onChange={(e) => onLinha(li, "cliente", e.target.checked)} /></td>
          <td style={{ ...cel, textAlign: "center" }}>{podeEditar ? <button type="button" className="btn-sec btn-sm" title="Tirar a tarefa" aria-label={`Tirar a tarefa: ${l.texto}`} onClick={() => onTirarLinha(li)}>×</button> : null}</td>
        </tr>
      ))}
      {podeEditar ? <tr><td style={cel} colSpan={4}><button type="button" className="btn-sec btn-sm" disabled={g.linhas.length >= 40} onClick={onNovaLinha}>+ Tarefa</button></td></tr> : null}
    </>
  );
}
