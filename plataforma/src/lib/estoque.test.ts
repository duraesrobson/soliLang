import { describe, expect, it } from "vitest";
import {
  agregarPorDia,
  coberturaEmDias,
  diferencaInventario,
  itensSemSaida,
  ultimaSaida,
  mediaSaidaDiaria,
  resumoInventario,
  sugestaoReposicao,
  valorEmEstoque,
} from "./estoque";
import type { Item, Movimento } from "../types";

function item(parcial: Partial<Item>): Item {
  return {
    id: 1,
    organizacao_id: "org",
    nome: "ARROZ",
    codigo: null,
    categoria: null,
    unidade: "UN",
    localizacao: null,
    descricao: null,
    minimo: 0,
    saldo: 0,
    valor_unitario: 0,
    criado_em: new Date().toISOString(),
    atualizado_em: new Date().toISOString(),
    ...parcial,
  };
}

function movimento(parcial: Partial<Movimento>): Movimento {
  return {
    id: 1,
    organizacao_id: "org",
    item_id: 1,
    item_nome: "ARROZ",
    tipo: "doacao",
    quantidade: 1,
    saldo_apos: 1,
    observacao: null,
    origem: null,
    destino: null,
    documento: null,
    valor_unitario: 0,
    valor_total: 0,
    usuario_id: null,
    usuario_nome: "Teste",
    criado_em: new Date().toISOString(),
    ...parcial,
  };
}

describe("estoque", () => {
  it("calcula o valor em estoque", () => {
    const itens = [
      item({ saldo: 10, valor_unitario: 2.5 }),
      item({ id: 2, saldo: 3, valor_unitario: 10 }),
    ];

    expect(valorEmEstoque(itens)).toBe(55);
  });

  it("sugere repor a diferença até o mínimo", () => {
    expect(sugestaoReposicao(item({ saldo: 2, minimo: 8 }))).toBe(6);
    expect(sugestaoReposicao(item({ saldo: 9, minimo: 8 }))).toBe(0);
  });

  it("calcula a média de saída dos últimos dias", () => {
    const agora = Date.now();
    const movimentos = [
      movimento({ tipo: "distribuicao", quantidade: 30, criado_em: new Date(agora - 86400000).toISOString() }),
      movimento({ id: 2, tipo: "distribuicao", quantidade: 30, criado_em: new Date(agora - 172800000).toISOString() }),
      movimento({ id: 3, tipo: "doacao", quantidade: 100, criado_em: new Date(agora - 86400000).toISOString() }),
    ];

    expect(mediaSaidaDiaria(movimentos, "ARROZ", 30)).toBeCloseTo(2);
  });

  it("agrega entradas e saídas por dia", () => {
    const hoje = new Date(2026, 11, 5, 12);
    const movimentos = [
      movimento({ quantidade: 10, criado_em: new Date(2026, 11, 5, 9).toISOString() }),
      movimento({ id: 2, tipo: "distribuicao", quantidade: 4, criado_em: new Date(2026, 11, 5, 10).toISOString() }),
      movimento({ id: 3, tipo: "ajuste_entrada", quantidade: 2, criado_em: new Date(2026, 11, 4, 10).toISOString() }),
      movimento({ id: 4, tipo: "ajuste_saida", quantidade: 1, criado_em: new Date(2026, 11, 4, 11).toISOString() }),
    ];

    const dias = agregarPorDia(movimentos, 30, hoje);
    expect(dias).toHaveLength(30);
    expect(dias.at(-1)).toMatchObject({ entradas: 10, saidas: 4 });
    expect(dias.at(-2)).toMatchObject({ entradas: 2, saidas: 1 });
  });

  it("calcula a cobertura em dias", () => {
    expect(coberturaEmDias(10, 2)).toBe(5);
    expect(coberturaEmDias(10, 0)).toBeNull();
    expect(coberturaEmDias(0, 2)).toBe(0);
  });

  it("encontra a última saída e os itens sem saída", () => {
    const itens = [item({ id: 1, nome: "ARROZ" }), item({ id: 2, nome: "FEIJAO" })];
    const movimentos = [
      movimento({ item_nome: "ARROZ", tipo: "distribuicao", criado_em: "2026-12-01T10:00:00.000Z" }),
      movimento({ id: 2, item_nome: "ARROZ", tipo: "ajuste_saida", criado_em: "2026-12-03T10:00:00.000Z" }),
    ];

    expect(ultimaSaida(movimentos, "ARROZ")).toBe("2026-12-03T10:00:00.000Z");
    expect(ultimaSaida(movimentos, "FEIJAO")).toBeNull();
    expect(itensSemSaida(itens, movimentos).map((registro) => registro.nome)).toEqual([
      "FEIJAO",
    ]);
  });

  it("resume a contagem do inventário", () => {
    const itens = [
      item({ id: 1, saldo: 10, valor_unitario: 2 }),
      item({ id: 2, saldo: 5, valor_unitario: 3 }),
      item({ id: 3, saldo: 2, valor_unitario: 1 }),
    ];

    const resumo = resumoInventario(itens, { 1: "7", 2: "8" });
    expect(resumo).toEqual({ contados: 2, ajustes: 2, valorDiferenca: 3 });
    expect(diferencaInventario(10, 7)).toBe(-3);
  });
});
