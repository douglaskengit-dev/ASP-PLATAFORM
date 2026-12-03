"use client";

/** Formulário de um questionário de serviço, montado pela definição
 * (lib/questionarios/definicoes.ts). Usado pelo cliente (/q/[token]) e na
 * revisão do Comercial (/questionarios/[id]): na revisão, `original` são as
 * respostas do cliente e cada campo alterado mostra "Cliente respondeu: …". */
import { useId } from "react";
import type { Campo, DefinicaoQuestionario, Respostas, Valor } from "@/lib/questionarios/definicoes";
import { textoDoValor } from "@/lib/questionarios/definicoes";
import s from "./questionario.module.css";

type Linha = Record<string, string>;

export default function Formulario({ def, valores, onChange, somenteLeitura, original, marcados }: {
  def: DefinicaoQuestionario;
  valores: Respostas;
  onChange?: (v: Respostas) => void;
  somenteLeitura?: boolean;
  /** Respostas do cliente (revisão): mostra o valor original quando diferente. */
  original?: Respostas | null;
  /** Caminhos com pendência na revisão (destacados). */
  marcados?: Set<string>;
}) {
  const mudar = (id: string, v: Valor) => onChange?.({ ...valores, [id]: v });
  const str = (id: string) => (typeof valores[id] === "string" ? (valores[id] as string) : "");
  const difere = (id: string) => !!original && JSON.stringify(original[id] ?? "") !== JSON.stringify(valores[id] ?? "");
  const doCliente = (id: string) => difere(id) && (
    <span className={s.doCliente}>Cliente respondeu: {textoDoValor(def, id.replace(/__(outro|detalhe)$/, ""), original![id])}</span>
  );

  return (
    <>
      {def.nota && <p className={s.nota}>{def.nota}</p>}
      {def.secoes.map((sec) => (
        <section key={sec.titulo} className={s.secao}>
          <h2>{sec.titulo}</h2>
          {sec.descricao && <p className={s.secaoDesc}>{sec.descricao}</p>}
          {sec.campos.map((c) => (
            <CampoUi key={c.id} c={c} valores={valores} mudar={mudar} str={str} ro={!!somenteLeitura}
              marcado={!!marcados && Array.from(marcados).some((m) => m === c.id || m.startsWith(c.id + "."))}
              difere={difere} doCliente={doCliente} original={original} />
          ))}
        </section>
      ))}
    </>
  );
}

function CampoUi({ c, valores, mudar, str, ro, marcado, difere, doCliente, original }: {
  c: Campo; valores: Respostas; mudar: (id: string, v: Valor) => void; str: (id: string) => string; ro: boolean; marcado: boolean;
  difere: (id: string) => boolean; doCliente: (id: string) => React.ReactNode; original?: Respostas | null;
}) {
  const uid = useId();
  const cls = `${s.entrada} ${difere(c.id) ? s.corrigido : ""}`;
  const cab = (
    <span className={s.rotulo} id={`${uid}-r`}>
      {c.rotulo}{c.calculo && <span className={s.obrigatorio} title="Usado no cálculo da proposta">importante</span>}
    </span>
  );
  const ajuda = c.ajuda && <span className={s.ajuda}>{c.ajuda}</span>;

  if (c.tipo === "tabela") {
    const linhas = (Array.isArray(valores[c.id]) ? valores[c.id] : []) as Linha[];
    const orig = (original && Array.isArray(original[c.id]) ? original[c.id] : null) as Linha[] | null;
    const setLinha = (i: number, col: string, v: string) => mudar(c.id, linhas.map((l, k) => (k === i ? { ...l, [col]: v } : l)));
    const lista = linhas.length ? linhas : [];
    return (
      <div className={`${s.campo} ${marcado ? s.marcado : ""}`} role="group" aria-labelledby={`${uid}-r`}>
        {cab}{ajuda}
        {orig && orig.length !== linhas.length && <span className={s.doCliente}>Cliente informou {orig.length} {c.item}(s).</span>}
        <div className={s.linhas}>
          {lista.map((l, i) => (
            <div key={i} className={s.linha}>
              <div className={s.linhaTopo}>
                <strong>{l.tag?.trim() || `${c.item[0].toUpperCase()}${c.item.slice(1)} ${i + 1}`}</strong>
                {!ro && <button type="button" className={`${s.botaoTexto} ${s.remover}`} onClick={() => mudar(c.id, linhas.filter((_, k) => k !== i))}>remover</button>}
              </div>
              <div className={s.gradeColunas}>
                {c.colunas.map((col) => {
                  const v = l[col.id] || "";
                  const o = orig && orig.length === linhas.length ? orig[i]?.[col.id] || "" : null;
                  const mudou = o !== null && o !== v;
                  const ccls = `${s.entrada} ${mudou ? s.corrigido : ""}`;
                  return (
                    <label key={col.id}>
                      <span>{col.rotulo}{col.tipo === "numero" ? ` (${col.unidade})` : ""}{col.calculo ? " *" : ""}</span>
                      {col.tipo === "escolha" ? (
                        <select className={ccls} value={v} disabled={ro} onChange={(e) => setLinha(i, col.id, e.target.value)}>
                          <option value="">—</option>
                          {col.opcoes.map((op) => <option key={op.valor} value={op.valor}>{op.rotulo}</option>)}
                        </select>
                      ) : (
                        <input className={ccls} value={v} readOnly={ro} inputMode={col.tipo === "numero" ? "decimal" : undefined}
                          onChange={(e) => setLinha(i, col.id, e.target.value)} />
                      )}
                      {mudou && <span className={s.doCliente}>Cliente: {o || "—"}</span>}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {!ro && (
          <button type="button" className={s.botaoTexto} style={{ alignSelf: "flex-start" }}
            onClick={() => mudar(c.id, [...linhas, Object.fromEntries(c.colunas.map((col) => [col.id, ""]))])}>
            ＋ Adicionar {c.item}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`${s.campo} ${marcado ? s.marcado : ""}`}>
      {c.tipo === "escolha" || c.tipo === "simnao" ? cab : <label htmlFor={uid} className={s.rotulo}>{c.rotulo}{c.calculo && <span className={s.obrigatorio} title="Usado no cálculo da proposta">importante</span>}</label>}
      {ajuda}
      {(c.tipo === "texto" || c.tipo === "data") && (
        <input id={uid} className={cls} value={str(c.id)} readOnly={ro} onChange={(e) => mudar(c.id, e.target.value)} />
      )}
      {c.tipo === "textoLongo" && (
        <textarea id={uid} className={cls} rows={3} value={str(c.id)} readOnly={ro} onChange={(e) => mudar(c.id, e.target.value)} />
      )}
      {c.tipo === "numero" && (
        <span className={s.comUnidade}>
          <input id={uid} className={cls} inputMode="decimal" value={str(c.id)} readOnly={ro} onChange={(e) => mudar(c.id, e.target.value)} />
          <span className={s.unidade}>{c.unidade}</span>
        </span>
      )}
      {c.tipo === "simnao" && (
        <>
          <span className={s.opcoes} role="radiogroup" aria-labelledby={`${uid}-r`}>
            {(["sim", "nao"] as const).map((v) => (
              <label key={v} className={s.opcao}>
                <input type="radio" name={uid} checked={str(c.id) === v} disabled={ro} onChange={() => mudar(c.id, v)} />
                {v === "sim" ? "Sim" : "Não"}
              </label>
            ))}
          </span>
          {c.detalhe && str(c.id) === "sim" && (
            <span className={s.comUnidade} style={{ maxWidth: 420 }}>
              <span className={s.unidade}>{c.detalhe.rotulo}:</span>
              <input className={`${s.entrada} ${difere(`${c.id}__detalhe`) ? s.corrigido : ""}`} value={str(`${c.id}__detalhe`)} readOnly={ro}
                inputMode={c.detalhe.numero ? "decimal" : undefined} aria-label={`${c.rotulo}: ${c.detalhe.rotulo}`}
                onChange={(e) => mudar(`${c.id}__detalhe`, e.target.value)} />
              {c.detalhe.unidade && <span className={s.unidade}>{c.detalhe.unidade}</span>}
            </span>
          )}
          {doCliente(`${c.id}__detalhe`)}
        </>
      )}
      {c.tipo === "escolha" && (
        <>
          <span className={s.opcoes} role={c.multipla ? "group" : "radiogroup"} aria-labelledby={`${uid}-r`}>
            {[...c.opcoes, ...(c.outro ? [{ valor: "outro", rotulo: "Outro" }] : [])].map((op) => {
              const lista = Array.isArray(valores[c.id]) ? (valores[c.id] as string[]) : [];
              const marcadoOp = c.multipla ? lista.includes(op.valor) : str(c.id) === op.valor;
              return (
                <label key={op.valor} className={s.opcao}>
                  <input type={c.multipla ? "checkbox" : "radio"} name={uid} checked={marcadoOp} disabled={ro}
                    onChange={() => {
                      if (!c.multipla) return mudar(c.id, op.valor);
                      mudar(c.id, marcadoOp ? lista.filter((x) => x !== op.valor) : [...lista, op.valor]);
                    }} />
                  {op.rotulo}
                </label>
              );
            })}
          </span>
          {c.outro && (c.multipla ? ((valores[c.id] as string[]) || []).includes("outro") : str(c.id) === "outro") && (
            <input className={`${s.entrada} ${difere(`${c.id}__outro`) ? s.corrigido : ""}`} placeholder="Especifique" value={str(`${c.id}__outro`)} readOnly={ro}
              aria-label={`${c.rotulo}: outro`} onChange={(e) => mudar(`${c.id}__outro`, e.target.value)} style={{ maxWidth: 420 }} />
          )}
        </>
      )}
      {doCliente(c.id)}
    </div>
  );
}
