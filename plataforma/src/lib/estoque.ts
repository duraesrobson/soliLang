import type { Item, Movimento } from "../types";
import { isoLocal } from "./format";

export function valorEmEstoque(itens: Item[]) {
  return itens.reduce(
    (total, item) => total + item.saldo * Number(item.valor_unitario || 0),
    0
  );
}

export function itensAbaixoDoMinimo(itens: Item[]) {
  return itens.filter((item) => item.saldo <= item.minimo);
}

export function sugestaoReposicao(item: Item) {
  return Math.max(item.minimo - item.saldo, 0);
}

export function mediaSaidaDiaria(
  movimentos: Movimento[],
  itemNome: string,
  dias = 30
) {
  const limite = new Date();
  limite.setDate(limite.getDate() - dias);
  limite.setHours(0, 0, 0, 0);

  const total = movimentos
    .filter(
      (movimento) =>
        movimento.item_nome === itemNome &&
        movimento.tipo === "distribuicao" &&
        new Date(movimento.criado_em) >= limite
    )
    .reduce((soma, movimento) => soma + movimento.quantidade, 0);

  return total / dias;
}

export interface DiaMovimento {
  data: string;
  entradas: number;
  saidas: number;
}

export function agregarPorDia(
  movimentos: Movimento[],
  dias = 30,
  hoje = new Date()
): DiaMovimento[] {
  const mapa = new Map<string, DiaMovimento>();
  const base = new Date(hoje);
  base.setHours(0, 0, 0, 0);

  for (let indice = dias - 1; indice >= 0; indice -= 1) {
    const dia = new Date(base);
    dia.setDate(dia.getDate() - indice);
    const chave = isoLocal(dia);
    mapa.set(chave, { data: chave, entradas: 0, saidas: 0 });
  }

  for (const movimento of movimentos) {
    const chave = isoLocal(new Date(movimento.criado_em));
    const dia = mapa.get(chave);
    if (!dia) continue;

    if (
      movimento.tipo === "doacao" ||
      movimento.tipo === "ajuste_entrada"
    ) {
      dia.entradas += movimento.quantidade;
    } else {
      dia.saidas += movimento.quantidade;
    }
  }

  return [...mapa.values()];
}

export function coberturaEmDias(saldo: number, mediaDiaria: number): number | null {
  if (!Number.isFinite(mediaDiaria) || mediaDiaria <= 0) return null;
  return Math.floor(Math.max(saldo, 0) / mediaDiaria);
}

export function ultimaSaida(movimentos: Movimento[], itemNome: string) {
  const datas = movimentos
    .filter(
      (movimento) =>
        movimento.item_nome === itemNome &&
        (movimento.tipo === "distribuicao" || movimento.tipo === "ajuste_saida")
    )
    .map((movimento) => movimento.criado_em);

  if (datas.length === 0) return null;
  return datas.reduce((maior, atual) => (atual > maior ? atual : maior));
}

export function itensSemSaida(itens: Item[], movimentos: Movimento[]) {
  const comSaida = new Set(
    movimentos
      .filter(
        (movimento) =>
          movimento.tipo === "distribuicao" || movimento.tipo === "ajuste_saida"
      )
      .map((movimento) => movimento.item_nome)
  );

  return itens.filter((item) => !comSaida.has(item.nome));
}

export function diferencaInventario(saldo: number, contado: number) {
  return contado - saldo;
}

export function resumoInventario(
  itens: Item[],
  contagens: Record<number, string>
) {
  let contados = 0;
  let ajustes = 0;
  let valorDiferenca = 0;

  for (const item of itens) {
    const bruto = contagens[item.id];
    if (bruto === undefined || bruto.trim() === "") continue;

    const contado = Number(bruto);
    if (!Number.isInteger(contado) || contado < 0) continue;

    contados += 1;
    const diferenca = diferencaInventario(item.saldo, contado);
    if (diferenca !== 0) {
      ajustes += 1;
      valorDiferenca += diferenca * Number(item.valor_unitario || 0);
    }
  }

  return { contados, ajustes, valorDiferenca };
}
