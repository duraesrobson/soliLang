import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icone } from "./Icone";

export function Modal({
  titulo,
  aberto,
  aoFechar,
  children,
  largura = "560px",
}: {
  titulo: string;
  aberto: boolean;
  aoFechar: () => void;
  children: ReactNode;
  largura?: string;
}) {
  const caixaRef = useRef<HTMLDivElement>(null);
  const anteriorRef = useRef<HTMLElement | null>(null);
  const fecharRef = useRef(aoFechar);
  fecharRef.current = aoFechar;

  useEffect(() => {
    if (!aberto) return;

    anteriorRef.current = document.activeElement as HTMLElement | null;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focaveis = () =>
      Array.from(
        caixaRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      );

    const entrada = caixaRef.current?.querySelector<HTMLElement>(
      'input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
    );
    (entrada ?? focaveis()[0] ?? caixaRef.current)?.focus();

    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        fecharRef.current();
        return;
      }

      if (evento.key !== "Tab") return;

      const lista = focaveis();
      if (lista.length === 0) {
        evento.preventDefault();
        caixaRef.current?.focus();
        return;
      }

      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      const ativo = document.activeElement;
      const dentro = caixaRef.current?.contains(ativo);

      if (evento.shiftKey && (ativo === primeiro || !dentro)) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && (ativo === ultimo || !dentro)) {
        evento.preventDefault();
        primeiro.focus();
      }
    }

    document.addEventListener("keydown", aoTeclar);

    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener("keydown", aoTeclar);
      anteriorRef.current?.focus?.();
    };
  }, [aberto]);

  if (!aberto) return null;

  return createPortal(
    <div
      className="modal-fundo"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) fecharRef.current();
      }}
    >
      <div
        ref={caixaRef}
        className="modal"
        style={{ maxWidth: largura }}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
      >
        <header className="modal-topo">
          <h2>{titulo}</h2>
          <button
            type="button"
            onClick={() => fecharRef.current()}
            aria-label="Fechar"
          >
            <Icone nome="fechar" tamanho={16} />
          </button>
        </header>
        <div className="modal-corpo">{children}</div>
      </div>
    </div>,
    document.body
  );
}
