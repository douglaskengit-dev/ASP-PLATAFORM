"use client";

/** Formulário de um questionário de serviço, montado pela definição
 * (lib/questionarios/definicoes.ts). Usado pelo cliente (/q/[token]) e na
 * revisão do Comercial (/questionarios/[id]): na revisão, `original` são as
 * respostas do cliente e cada campo alterado mostra "Cliente respondeu: …".
 *
 * Campos condicionais (mostrarSe) só aparecem quando se aplicam; na leitura e
 * na revisão, um campo escondido que já tem valor continua visível, com aviso.
 * Cada campo tem id="campo-<caminho>" para a página rolar até a pendência. */
import { Fragment, useId, type ReactNode } from "react";
import type { Campo, Coluna, DefinicaoQuestionario, Respostas, Valor } from "@/lib/questionarios/definicoes";
import { campoVisivel, colunaVisivel, horaDe, textoDoValor, textoHora } from "@/lib/questionarios/definicoes";
import s from "./questionario.module.css";

type Linha = Record<string, string>;

/** id do elemento do campo (para rolar até ele). */
export const idDoCampo = (caminho: string) => `campo-${caminho}`;

const temValor = (v: Valor | undefined) => v != null && (typeof v === "string" ? !!v.trim() : v.length > 0);

/** Horas de 00:00 a 24:00, de meia em meia. Grava "7" ou "7,5". */
const HORAS = Array.from({ length: 49 }, (_, i) => i / 2);
const gravarHora = (h: number) => String(h).replace(".", ",");

const ENTRADA: Record<string, { type?: string; autoComplete: string; inputMode?: "email" | "tel" }> = {
  email: { type: "email", autoComplete: "email", inputMode: "email" },
  tel: { type: "tel", autoComplete: "tel", inputMode: "tel" },
  nome: { autoComplete: "name" },
  empresa: { autoComplete: "organization" },
};

function Selo({ curto }: { curto?: boolean }) {
  return <span className={s.selo} title="Usado no cálculo do preço da proposta">{curto ? "preço" : "usado no preço"}</span>;
}

export default function Formulario({ def, valores, onChange, somenteLeitura, original, marcados, avisos, depoisDosEquipamentos }: {
  def: DefinicaoQuestionario;
  valores: Respostas;
  onChange?: (v: Respostas) => void;
  somenteLeitura?: boolean;
  /** Respostas do cliente (revisão): mostra o valor original quando diferente. */
  original?: Respostas | null;
  /** Caminhos com pendência na revisão (destacados). */
  marcados?: Set<string>;
  /** Aviso curto por caminho ("campo" ou "tabela.linha.coluna"), mostrado embaixo do campo. */
  avisos?: Record<string, string>;
  /** Conteúdo logo depois da primeira seção com tabela de equipamentos (ex.: anexos). */
  depoisDosEquipamentos?: ReactNode;
}) {
  const ro = !!somenteLeitura;
  const mudar = (id: string, v: Valor) => onChange?.({ ...valores, [id]: v });
  const str = (id: string) => (typeof valores[id] === "string" ? (valores[id] as string) : "");
  const difere = (id: string) => !!original && JSON.stringify(original[id] ?? "") !== JSON.stringify(valores[id] ?? "");
  const doCliente = (id: string) => difere(id) && (
    <span className={s.doCliente}>Cliente respondeu: {textoDoValor(def, id, original![id])}</span>
  );
  // Escondido pela condição: some no preenchimento; na leitura/revisão fica se já tiver valor.
  const exibir = (c: Campo) => campoVisivel(c, valores) || ((ro || !!original) && (temValor(valores[c.id]) || temValor(original?.[c.id])));
  const marcado = (id: string) => !!marcados && Array.from(marcados).some((m) => m === id || m.startsWith(id + ".") || m.startsWith(id + "__"));
  const iSlot = depoisDosEquipamentos ? def.secoes.findIndex((sec) => sec.campos.some((c) => c.tipo === "tabela")) : -1;

  return (
    <>
      {def.nota && <p className={s.nota}>{def.nota}</p>}
      {def.secoes.map((sec, iSec) => {
        const campos = sec.campos.filter(exibir);
        // Campos de hora lado a lado ("A partir de … Até …").
        const grupos: Campo[][] = [];
        for (const c of campos) {
          const ult = grupos[grupos.length - 1];
          if (c.tipo === "numero" && c.hora && ult && ult.length === 1 && ult[0].tipo === "numero" && ult[0].hora) ult.push(c);
          else grupos.push([c]);
        }
        return (
          <Fragment key={sec.titulo}>
            {campos.length > 0 && (
              <section className={s.secao}>
                <h2>{sec.titulo}</h2>
                {sec.descricao && <p className={s.secaoDesc}>{sec.descricao}</p>}
                {grupos.map((g) => {
                  const ui = g.map((c) => (
                    <CampoUi key={c.id} c={c} valores={valores} mudar={mudar} str={str} ro={ro} marcado={marcado(c.id)}
                      difere={difere} doCliente={doCliente} original={original} avisos={avisos}
                      foraDeContexto={!campoVisivel(c, valores)} />
                  ));
                  return g.length > 1 ? <div key={g[0].id} className={s.lado}>{ui}</div> : ui[0];
                })}
              </section>
            )}
            {iSec === iSlot && depoisDosEquipamentos}
          </Fragment>
        );
      })}
    </>
  );
}

function Aviso({ id, texto }: { id: string; texto?: string }) {
  return texto ? <span id={id} className={s.aviso} role="note">⚠ {texto}</span> : null;
}

function CampoUi({ c, valores, mudar, str, ro, marcado, difere, doCliente, original, avisos, foraDeContexto }: {
  c: Campo; valores: Respostas; mudar: (id: string, v: Valor) => void; str: (id: string) => string; ro: boolean; marcado: boolean;
  difere: (id: string) => boolean; doCliente: (id: string) => ReactNode; original?: Respostas | null;
  avisos?: Record<string, string>; foraDeContexto: boolean;
}) {
  const uid = useId();
  const aviso = avisos?.[c.id];
  const cls = `${s.entrada} ${difere(c.id) ? s.corrigido : ""} ${aviso ? s.comAviso : ""}`;
  const selo = <>{c.calculo && <Selo />}{c.interno && <span className={s.selo} title="Pergunta interna: não aparece no link do cliente">Comercial responde</span>}</>;
  const ajuda = c.ajuda && <span className={s.ajuda} id={`${uid}-a`}>{c.ajuda}</span>;
  const descr = [c.ajuda ? `${uid}-a` : "", aviso ? `${uid}-v` : ""].filter(Boolean).join(" ") || undefined;
  const fora = foraDeContexto && <span className={s.ajuda}>(não se aplica com as respostas atuais)</span>;
  const wrap = `${s.campo} ${marcado ? s.marcado : ""}`;

  if (c.tipo === "tabela") {
    const linhas = (Array.isArray(valores[c.id]) ? valores[c.id] : []) as Linha[];
    const orig = (original && Array.isArray(original[c.id]) ? original[c.id] : null) as Linha[] | null;
    const vazia = (): Linha => Object.fromEntries(c.colunas.map((col) => [col.id, ""]));
    // Com mínimo, o primeiro item já aparece aberto (só é gravado quando o cliente digita).
    const virtual = !ro && !linhas.length && !!c.minimo;
    const lista = virtual ? [vazia()] : linhas;
    const setLinha = (i: number, col: string, v: string) => mudar(c.id, lista.map((l, k) => (k === i ? { ...l, [col]: v } : l)));
    const nomeDe = (l: Linha, i: number) => l.tag?.trim() || `${c.item[0].toUpperCase()}${c.item.slice(1)} ${i + 1}`;
    return (
      <div id={idDoCampo(c.id)} className={wrap} role="group" aria-labelledby={`${uid}-r`}>
        <span className={s.rotulo} id={`${uid}-r`}>{c.rotulo}{selo}</span>
        {ajuda}{fora}
        <Aviso id={`${uid}-v`} texto={aviso} />
        {orig && orig.length !== linhas.length && <span className={s.doCliente}>Cliente informou {orig.length} {c.item}(s).</span>}
        <div className={s.linhas}>
          {lista.map((l, i) => (
            <div key={i} className={s.linha}>
              <div className={s.linhaTopo}>
                <strong>{nomeDe(l, i)}</strong>
                {!ro && !virtual && (
                  <span className={s.acoesLinha}>
                    <button type="button" className={s.botaoTexto} aria-label={`Duplicar ${nomeDe(l, i)}`}
                      onClick={() => mudar(c.id, [...linhas.slice(0, i + 1), { ...l, tag: "" }, ...linhas.slice(i + 1)])}>Duplicar</button>
                    <button type="button" className={`${s.botaoTexto} ${s.remover}`} aria-label={`Remover ${nomeDe(l, i)}`}
                      onClick={() => {
                        const preenchida = Object.values(l).some((x) => x?.trim());
                        if (preenchida && !confirm(`Remover ${nomeDe(l, i)} e o que foi preenchido nele?`)) return;
                        mudar(c.id, linhas.filter((_, k) => k !== i));
                      }}>Remover</button>
                  </span>
                )}
              </div>
              <div className={s.gradeColunas}>
                {c.colunas.map((col) => {
                  const v = l[col.id] || "";
                  if (!colunaVisivel(col, l) && !((ro || !!original) && v.trim())) return null;
                  const o = orig && orig.length === linhas.length ? orig[i]?.[col.id] || "" : null;
                  return (
                    <ColunaUi key={col.id} col={col} v={v} o={o} ro={ro} caminho={`${c.id}.${i}.${col.id}`}
                      aviso={avisos?.[`${c.id}.${i}.${col.id}`]} onChange={(x) => setLinha(i, col.id, x)} />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {!ro && (
          <button type="button" className={`btn-doc ${s.adicionar}`}
            onClick={() => mudar(c.id, [...lista, vazia()])}>
            ＋ Adicionar {lista.length ? "outro " : ""}{c.item}
          </button>
        )}
        {ro && !linhas.length && <span className={s.ajuda}>Nenhum {c.item} informado.</span>}
      </div>
    );
  }

  const rotulo = c.tipo === "escolha" || c.tipo === "simnao"
    ? <span className={s.rotulo} id={`${uid}-r`}>{c.rotulo}{selo}</span>
    : <label htmlFor={uid} className={s.rotulo} id={`${uid}-r`}>{c.rotulo}{selo}</label>;
  const ent = c.entrada ? ENTRADA[c.entrada] : undefined;

  return (
    <div id={idDoCampo(c.id)} className={wrap}>
      {rotulo}
      {ajuda}{fora}
      {(c.tipo === "texto" || c.tipo === "data") && (
        <input id={uid} className={cls} value={str(c.id)} readOnly={ro} placeholder={ro ? undefined : c.exemplo}
          type={ent?.type || "text"} autoComplete={ent?.autoComplete} inputMode={ent?.inputMode}
          aria-describedby={descr} aria-invalid={!!aviso || undefined} onChange={(e) => mudar(c.id, e.target.value)} />
      )}
      {c.tipo === "textoLongo" && (
        <textarea id={uid} className={cls} rows={3} value={str(c.id)} readOnly={ro} placeholder={ro ? undefined : c.exemplo}
          aria-describedby={descr} onChange={(e) => mudar(c.id, e.target.value)} />
      )}
      {c.tipo === "numero" && c.hora && (() => {
        const atual = str(c.id);
        const h = horaDe(atual);
        const valor = h != null && HORAS.includes(h) ? gravarHora(h) : atual;
        return (
          <select id={uid} className={`${cls} ${s.hora}`} value={valor} disabled={ro} aria-describedby={descr}
            aria-invalid={!!aviso || undefined} onChange={(e) => mudar(c.id, e.target.value)}>
            <option value="">Escolha…</option>
            {atual && h == null && <option value={atual}>{atual} (como digitado)</option>}
            {atual && h != null && !HORAS.includes(h) && <option value={atual}>{textoHora(h)}</option>}
            {HORAS.map((x) => <option key={x} value={gravarHora(x)}>{textoHora(x)}</option>)}
          </select>
        );
      })()}
      {c.tipo === "numero" && !c.hora && (
        <span className={s.comUnidade}>
          <input id={uid} className={cls} inputMode="decimal" value={str(c.id)} readOnly={ro} placeholder={ro ? undefined : c.exemplo}
            aria-describedby={descr} aria-invalid={!!aviso || undefined} onChange={(e) => mudar(c.id, e.target.value)} />
          <span className={s.unidade}>{c.unidade}</span>
        </span>
      )}
      {c.tipo === "simnao" && (
        <>
          <span className={s.opcoes} role="radiogroup" aria-labelledby={`${uid}-r`} aria-describedby={descr}>
            {(["sim", "nao"] as const).map((v) => (
              <label key={v} className={`${s.opcao} ${s.opcaoCaixa}`}>
                <input type="radio" name={uid} checked={str(c.id) === v} disabled={ro} onChange={() => mudar(c.id, v)} />
                {v === "sim" ? "Sim" : "Não"}
              </label>
            ))}
          </span>
          {c.detalhe && (str(c.id) === (c.detalhe.quando || "sim") || ((ro || !!original) && str(`${c.id}__detalhe`).trim())) && (() => {
            const av = avisos?.[`${c.id}__detalhe`];
            return (
              <span id={idDoCampo(`${c.id}__detalhe`)} className={s.detalhe}>
                <label htmlFor={`${uid}-d`} className={s.detalheRotulo}>{c.detalhe.rotulo}</label>
                <span className={s.comUnidade}>
                  <input id={`${uid}-d`} className={`${s.entrada} ${difere(`${c.id}__detalhe`) ? s.corrigido : ""} ${av ? s.comAviso : ""}`}
                    value={str(`${c.id}__detalhe`)} readOnly={ro} inputMode={c.detalhe.numero ? "decimal" : undefined}
                    aria-invalid={!!av || undefined} onChange={(e) => mudar(`${c.id}__detalhe`, e.target.value)} />
                  {c.detalhe.unidade && <span className={s.unidade}>{c.detalhe.unidade}</span>}
                </span>
                {av && <span className={s.aviso} role="note">⚠ {av}</span>}
              </span>
            );
          })()}
          {doCliente(`${c.id}__detalhe`)}
        </>
      )}
      {c.tipo === "escolha" && (
        <>
          <span className={s.opcoes} role={c.multipla ? "group" : "radiogroup"} aria-labelledby={`${uid}-r`} aria-describedby={descr}>
            {[...c.opcoes, ...(c.outro ? [{ valor: "outro", rotulo: "Outro" }] : [])].map((op) => {
              const lista = Array.isArray(valores[c.id]) ? (valores[c.id] as string[]) : [];
              const marcadoOp = c.multipla ? lista.includes(op.valor) : str(c.id) === op.valor;
              return (
                <label key={op.valor} className={`${s.opcao} ${s.opcaoCaixa}`}>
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
          {c.outro && doCliente(`${c.id}__outro`)}
        </>
      )}
      <Aviso id={`${uid}-v`} texto={aviso} />
      {doCliente(c.id)}
    </div>
  );
}

function ColunaUi({ col, v, o, ro, caminho, aviso, onChange }: {
  col: Coluna; v: string; o: string | null; ro: boolean; caminho: string; aviso?: string; onChange: (v: string) => void;
}) {
  const uid = useId();
  const mudou = o !== null && o !== v;
  const ccls = `${s.entrada} ${mudou ? s.corrigido : ""} ${aviso ? s.comAviso : ""}`;
  return (
    <div id={idDoCampo(caminho)} className={s.coluna}>
      <label htmlFor={uid}>{col.rotulo}{col.calculo && <Selo curto />}</label>
      {col.tipo === "escolha" ? (
        <select id={uid} className={ccls} value={v} disabled={ro} aria-invalid={!!aviso || undefined} onChange={(e) => onChange(e.target.value)}>
          <option value="">Escolha…</option>
          {col.opcoes.map((op) => <option key={op.valor} value={op.valor}>{op.rotulo}</option>)}
        </select>
      ) : col.tipo === "numero" ? (
        <span className={s.comUnidade}>
          <input id={uid} className={ccls} value={v} readOnly={ro} inputMode="decimal" placeholder={ro ? undefined : col.exemplo}
            aria-invalid={!!aviso || undefined} onChange={(e) => onChange(e.target.value)} />
          <span className={s.unidade}>{col.unidade}</span>
        </span>
      ) : (
        <input id={uid} className={ccls} value={v} readOnly={ro} placeholder={ro ? undefined : col.exemplo}
          onChange={(e) => onChange(e.target.value)} />
      )}
      {aviso && <span className={s.aviso} role="note">⚠ {aviso}</span>}
      {mudou && <span className={s.doCliente}>Cliente: {o || "—"}</span>}
    </div>
  );
}
