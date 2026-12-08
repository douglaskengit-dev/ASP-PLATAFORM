"use client";

/** Modal genérico (D18) — usado por Órgãos, Histórico, Perfil e Administração
 * a partir do header, sem sair da tela atual. Fecha com Esc, clique fora ou
 * o botão de fechar. */
import { useEffect, useRef } from "react";

// D38: contador global de modais abertos — com dois modais empilhados
// (ex.: "Cadastrar órgão" por cima de "Abrir novo processo"), o scroll do
// body só pode voltar quando o ÚLTIMO deles fechar, senão fechar o de cima
// destrava o scroll com o de baixo ainda aberto.
let modaisAbertos = 0;

// Pilha dos modais abertos: o Esc fecha só o do topo (antes, com dois
// empilhados, um Esc fechava os dois e o que estava por baixo perdia o
// que estava sendo digitado).
const pilha: symbol[] = [];

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({
  titulo,
  onFechar,
  children,
  zIndex = 100,
  largo = false,
  semPadding = false,
  bloqueado = false,
  alterado = false,
}: {
  titulo: string;
  onFechar: () => void;
  children: React.ReactNode;
  /** D38: permite abrir um modal por cima de outro (ex.: cadastro de órgão
   * disparado de dentro do modal "Abrir novo processo") sem que os dois
   * fundos escurecidos se somem de forma confusa. */
  zIndex?: number;
  /** Modal mais largo — usado para conteúdo que precisa de mais espaço
   * (ex.: ferramentas embutidas por iframe). */
  largo?: boolean;
  /** Remove o padding interno — usado quando o filho (ex.: iframe) já
   * preenche a área sozinho, sem margem em volta. */
  semPadding?: boolean;
  /** Enquanto true, Esc e clique fora não fecham (ex.: operação em andamento). */
  bloqueado?: boolean;
  /** Há edição não salva: fechar (Esc, clique fora, ✕) pede confirmação. */
  alterado?: boolean;
}) {
  const id = useRef<symbol>(Symbol("modal"));
  const fechar = useRef(onFechar);
  const travado = useRef(bloqueado);
  const caixa = useRef<HTMLDivElement>(null);
  const pedirFechar = () => {
    if (alterado && !window.confirm("Fechar sem salvar? As alterações feitas aqui serão perdidas.")) return;
    onFechar();
  };
  fechar.current = pedirFechar;
  travado.current = bloqueado;

  useEffect(() => {
    const meu = id.current;
    pilha.push(meu);
    // Foco: entra no diálogo, fica preso nele (Tab) e volta para quem o abriu.
    const antes = document.activeElement as HTMLElement | null;
    const el = caixa.current;
    if (el && !el.contains(document.activeElement)) {
      const corpo = el.querySelector<HTMLElement>(".modal-corpo");
      const primeiro = corpo?.querySelector<HTMLElement>(FOCAVEIS);
      const toque = window.matchMedia?.("(pointer: coarse)").matches;
      (primeiro && !toque && !primeiro.matches("a[href]") ? primeiro : el).focus({ preventScroll: true });
    }
    function onKey(e: KeyboardEvent) {
      if (pilha[pilha.length - 1] !== meu) return;
      if (e.key === "Tab" && caixa.current) {
        const lista = Array.from(caixa.current.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((x) => x.offsetParent !== null);
        if (!lista.length) { e.preventDefault(); return; }
        const ini = lista[0], fim = lista[lista.length - 1], ativo = document.activeElement;
        if (e.shiftKey && (ativo === ini || !caixa.current.contains(ativo))) { e.preventDefault(); fim.focus(); }
        else if (!e.shiftKey && (ativo === fim || !caixa.current.contains(ativo))) { e.preventDefault(); ini.focus(); }
        return;
      }
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (!travado.current) fechar.current();
    }
    document.addEventListener("keydown", onKey);
    modaisAbertos += 1;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      const i = pilha.lastIndexOf(meu);
      if (i >= 0) pilha.splice(i, 1);
      modaisAbertos = Math.max(0, modaisAbertos - 1);
      if (modaisAbertos === 0) document.body.style.overflow = "";
      if (antes && antes.isConnected && typeof antes.focus === "function") antes.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div onClick={() => { if (!bloqueado) pedirFechar(); }} style={{ zIndex }} className="modal-overlay">
      <div
        ref={caixa}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`modal-caixa${largo ? " largo" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
      >
        <div className="modal-cabeca">
          <strong className="modal-titulo">{titulo}</strong>
          <button type="button" onClick={pedirFechar} disabled={bloqueado} title="Fechar" aria-label="Fechar" className="modal-fechar">
            <span aria-hidden="true">✕</span>
          </button>
        </div>
        <div className={`modal-corpo${semPadding ? " sem-padding" : ""}`}>{children}</div>
      </div>
    </div>
  );
}
