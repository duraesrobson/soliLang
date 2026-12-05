import type { ReactNode } from "react";

export function Cabecalho({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  children?: ReactNode;
}) {
  return (
    <header className="pagina-topo">
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <p>{subtitulo}</p>}
      </div>
      {children && <div className="pagina-acoes">{children}</div>}
    </header>
  );
}
