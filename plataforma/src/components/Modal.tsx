import { useEffect, type ReactNode } from "react";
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
  useEffect(() => {
    if (!aberto) return;

    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") aoFechar();
    }

    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", aoTeclar);

    return () => {
      document.body.style.overflow = anterior;
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto, aoFechar]);

  if (!aberto) return null;

  return createPortal(
    <div
      className="modal-fundo"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) aoFechar();
      }}
    >
      <div
        className="modal"
        style={{ maxWidth: largura }}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
      >
        <header className="modal-topo">
          <h2>{titulo}</h2>
          <button type="button" onClick={aoFechar} aria-label="Fechar">
            <Icone nome="fechar" tamanho={16} />
          </button>
        </header>
        <div className="modal-corpo">{children}</div>
      </div>
    </div>,
    document.body
  );
}
