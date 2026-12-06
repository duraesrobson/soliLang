export interface Perfil {
  id: string;
  nome: string;
  email: string;
  criado_em: string;
}

export type Papel = "admin" | "operador" | "leitor";

export interface Organizacao {
  id: string;
  nome: string;
  dono_id: string | null;
  criado_em: string;
  papel: Papel;
}

export interface Membro {
  usuario_id: string;
  nome: string;
  email: string;
  papel: Papel;
  criado_em: string;
}

export interface Item {
  id: number;
  organizacao_id: string;
  nome: string;
  codigo: string | null;
  categoria: string | null;
  unidade: string;
  localizacao: string | null;
  descricao: string | null;
  minimo: number;
  saldo: number;
  valor_unitario: number;
  criado_em: string;
  atualizado_em: string;
}

export type TipoMovimento =
  | "doacao"
  | "distribuicao"
  | "ajuste_entrada"
  | "ajuste_saida";

export interface Movimento {
  id: number;
  organizacao_id: string;
  item_id: number;
  item_nome: string;
  tipo: TipoMovimento;
  quantidade: number;
  saldo_apos: number;
  observacao: string | null;
  origem: string | null;
  destino: string | null;
  documento: string | null;
  valor_unitario: number;
  valor_total: number;
  usuario_id: string | null;
  usuario_nome: string;
  criado_em: string;
}
