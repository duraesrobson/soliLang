import { useEffect, type ReactNode } from "react";
import { Icone, type NomeIcone } from "./Icone";
import type { TipoMovimento } from "../types";

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="carregando" role="status">
      <span className="girador" aria-hidden="true" />
      <p>{texto}</p>
    </div>
  );
}

export function Vazio({
  titulo,
  texto,
  children,
}: {
  titulo: string;
  texto: string;
  children?: ReactNode;
}) {
  return (
    <div className="vazio">
      <h3>{titulo}</h3>
      <p>{texto}</p>
      {children}
    </div>
  );
}

export function Aviso({
  texto,
  tipo = "ok",
  aoFechar,
}: {
  texto: string;
  tipo?: "ok" | "erro";
  aoFechar: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(aoFechar, 5500);
    return () => clearTimeout(timer);
  }, [aoFechar, texto]);

  return (
    <div className={`aviso ${tipo}`} role={tipo === "erro" ? "alert" : "status"}>
      <span className="aviso-icone">
        <Icone nome={tipo === "erro" ? "alerta" : "check"} tamanho={17} />
      </span>
      <p>{texto}</p>
      <button type="button" onClick={aoFechar} aria-label="Fechar aviso">
        <Icone nome="fechar" tamanho={14} />
      </button>
    </div>
  );
}

const ROTULOS: Record<TipoMovimento, string> = {
  doacao: "Doação",
  distribuicao: "Distribuição",
  ajuste_entrada: "Ajuste +",
  ajuste_saida: "Ajuste −",
};

const ICONES: Record<TipoMovimento, NomeIcone> = {
  doacao: "entrada",
  distribuicao: "saida",
  ajuste_entrada: "atualizar",
  ajuste_saida: "atualizar",
};

export function Selo({ tipo }: { tipo: TipoMovimento }) {
  return (
    <span className={`selo ${tipo}`}>
      <Icone nome={ICONES[tipo]} tamanho={13} />
      {ROTULOS[tipo]}
    </span>
  );
}

export function MarcadorMovimento({ tipo }: { tipo: TipoMovimento }) {
  return (
    <span className={`movimento-marca ${tipo}`} aria-hidden="true">
      <Icone nome={ICONES[tipo]} tamanho={15} />
    </span>
  );
}

export function EstadoItem({ saldo, minimo }: { saldo: number; minimo: number }) {
  if (saldo === 0) return <span className="estado zerado">Zerado</span>;
  if (saldo <= minimo) return <span className="estado baixo">Abaixo do mínimo</span>;
  return <span className="estado ok">Em dia</span>;
}
