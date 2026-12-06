import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useOrg } from "../org";
import { supabase } from "../supabase";
import type { Item, Movimento, TipoMovimento } from "../types";
import { Cabecalho } from "../components/Cabecalho";
import { Icone } from "../components/Icone";
import { Modal } from "../components/Modal";
import { Carregando, Selo, Vazio } from "../components/Ui";
import { baixarCsv } from "../lib/csv";
import {
  fimDoDia,
  formatarDataHora,
  formatarMoeda,
  formatarNumero,
  hojeIso,
  inicioDoDia,
  plural,
} from "../lib/format";

interface Filtros {
  item: string;
  tipo: "" | TipoMovimento;
  de: string;
  ate: string;
  busca: string;
}

const FILTROS_VAZIOS: Filtros = {
  item: "",
  tipo: "",
  de: "",
  ate: "",
  busca: "",
};

const POR_PAGINA = 25;

export function Historico() {
  const { organizacao } = useOrg();
  const orgId = organizacao?.id;

  const [itens, setItens] = useState<Item[]>([]);
  const [movimentos, setMovimentos] = useState<Movimento[]>([]);
  const [total, setTotal] = useState(0);
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [aplicados, setAplicados] = useState<Filtros>(FILTROS_VAZIOS);
  const [pagina, setPagina] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<Movimento | null>(null);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    supabase
      .from("itens")
      .select("*")
      .eq("organizacao_id", orgId)
      .order("nome")
      .then(({ data }) => setItens((data ?? []) as Item[]));
  }, [orgId]);

  useEffect(() => {
    setFiltros(FILTROS_VAZIOS);
    setAplicados(FILTROS_VAZIOS);
    setPagina(0);
  }, [orgId]);

  useEffect(() => {
    if (!orgId) return;
    let ativo = true;
    setCarregando(true);
    setErro(null);

    let consulta = supabase
      .from("movimentos")
      .select("*", { count: "exact" })
      .eq("organizacao_id", orgId)
      .order("criado_em", { ascending: false })
      .range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);

    const termo = aplicados.busca.replace(/[%_,()]/g, " ").trim();
    if (termo) {
      consulta = consulta.or(
        `item_nome.ilike.%${termo}%,origem.ilike.%${termo}%,destino.ilike.%${termo}%,documento.ilike.%${termo}%`
      );
    }
    if (aplicados.item) consulta = consulta.eq("item_nome", aplicados.item);
    if (aplicados.tipo) consulta = consulta.eq("tipo", aplicados.tipo);
    if (aplicados.de) consulta = consulta.gte("criado_em", inicioDoDia(aplicados.de));
    if (aplicados.ate) consulta = consulta.lte("criado_em", fimDoDia(aplicados.ate));

    consulta.then(({ data, count, error }) => {
      if (!ativo) return;
      if (error) setErro(error.message);
      else {
        setMovimentos((data ?? []) as Movimento[]);
        setTotal(count ?? 0);
      }
      setCarregando(false);
    });

    return () => {
      ativo = false;
    };
  }, [aplicados, orgId, pagina]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  const resumoValor = useMemo(
    () => movimentos.reduce((soma, movimento) => soma + Number(movimento.valor_total || 0), 0),
    [movimentos]
  );

  function filtrar(evento: FormEvent) {
    evento.preventDefault();
    setPagina(0);
    setAplicados({ ...filtros });
  }

  function limpar() {
    setFiltros(FILTROS_VAZIOS);
    setAplicados(FILTROS_VAZIOS);
    setPagina(0);
  }

  async function exportar() {
    if (!orgId) return;
    setExportando(true);

    let consulta = supabase
      .from("movimentos")
      .select("*")
      .eq("organizacao_id", orgId)
      .order("criado_em", { ascending: false })
      .limit(5000);

    const termo = aplicados.busca.replace(/[%_,()]/g, " ").trim();
    if (termo) {
      consulta = consulta.or(
        `item_nome.ilike.%${termo}%,origem.ilike.%${termo}%,destino.ilike.%${termo}%,documento.ilike.%${termo}%`
      );
    }
    if (aplicados.item) consulta = consulta.eq("item_nome", aplicados.item);
    if (aplicados.tipo) consulta = consulta.eq("tipo", aplicados.tipo);
    if (aplicados.de) consulta = consulta.gte("criado_em", inicioDoDia(aplicados.de));
    if (aplicados.ate) consulta = consulta.lte("criado_em", fimDoDia(aplicados.ate));

    const { data, error } = await consulta;
    setExportando(false);

    if (error) {
      setErro(error.message);
      return;
    }

    const linhas = (data ?? []) as Movimento[];
    const nomeOrg = organizacao?.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    baixarCsv(
      `historico-${nomeOrg}-${hojeIso()}.csv`,
      [
        "Data",
        "Item",
        "Tipo",
        "Quantidade",
        "Saldo após",
        "Valor unitário",
        "Valor total",
        "Doador/origem",
        "Beneficiário/destino",
        "Documento",
        "Usuário",
        "Observação",
      ],
      linhas.map((movimento) => [
        formatarDataHora(movimento.criado_em),
        movimento.item_nome,
        rotuloTipo(movimento.tipo),
        movimento.quantidade,
        movimento.saldo_apos,
        movimento.valor_unitario,
        movimento.valor_total,
        movimento.origem ?? "",
        movimento.destino ?? "",
        movimento.documento ?? "",
        movimento.usuario_nome,
        movimento.observacao ?? "",
      ])
    );
  }

  if (!organizacao) return null;

  const podeMovimentar =
    organizacao.papel === "admin" || organizacao.papel === "operador";

  return (
    <>
      <Cabecalho titulo="Histórico">
        <button
          className="botao botao-fantasma"
          type="button"
          onClick={() => void exportar()}
          disabled={exportando}
        >
          {exportando ? "Exportando…" : "Exportar CSV"}
        </button>
        {podeMovimentar && (
          <Link className="botao botao-principal" to="/movimentar">
            Nova movimentação
          </Link>
        )}
      </Cabecalho>

      <form className="cartao filtros filtros-historico" onSubmit={filtrar}>
        <label className="campo campo-busca">
          <span>Buscar</span>
          <input
            type="search"
            value={filtros.busca}
            onChange={(e) => setFiltros({ ...filtros, busca: e.target.value })}
            placeholder="Item, doador ou documento"
          />
        </label>

        <label className="campo">
          <span>Item</span>
          <select
            value={filtros.item}
            onChange={(e) => setFiltros({ ...filtros, item: e.target.value })}
          >
            <option value="">Todos</option>
            {itens.map((item) => (
              <option key={item.id} value={item.nome}>
                {item.nome}
              </option>
            ))}
          </select>
        </label>

        <label className="campo">
          <span>Tipo</span>
          <select
            value={filtros.tipo}
            onChange={(e) =>
              setFiltros({ ...filtros, tipo: e.target.value as Filtros["tipo"] })
            }
          >
            <option value="">Todos</option>
            <option value="doacao">Doações</option>
            <option value="distribuicao">Distribuições</option>
            <option value="ajuste_entrada">Ajustes de entrada</option>
            <option value="ajuste_saida">Ajustes de saída</option>
          </select>
        </label>

        <label className="campo">
          <span>De</span>
          <input
            type="date"
            value={filtros.de}
            onChange={(e) => setFiltros({ ...filtros, de: e.target.value })}
          />
        </label>

        <label className="campo">
          <span>Até</span>
          <input
            type="date"
            value={filtros.ate}
            onChange={(e) => setFiltros({ ...filtros, ate: e.target.value })}
          />
        </label>

        <div className="filtros-acoes">
          <button className="botao botao-principal" type="submit">
            Filtrar
          </button>
          <button className="botao botao-fantasma" type="button" onClick={limpar}>
            Limpar
          </button>
        </div>
      </form>

      {erro && (
        <div className="alerta erro" role="alert">
          <Icone nome="alerta" tamanho={17} />
          <p>{erro}</p>
        </div>
      )}

      <section className="cartao">
        <div className="cartao-topo">
          <h2>
            {carregando
              ? "Consultando…"
              : plural(total, "movimentação", "movimentações")}
          </h2>
          <span className="texto-fraco pequeno">
            Página {pagina + 1} de {totalPaginas} · {formatarMoeda(resumoValor)} nesta página
          </span>
        </div>

        {carregando ? (
          <Carregando texto="Buscando movimentações…" />
        ) : movimentos.length === 0 ? (
          <Vazio
            titulo="Nenhuma movimentação encontrada"
            texto="Ajuste os filtros ou registre uma nova movimentação."
          >
            {podeMovimentar && (
              <Link className="botao botao-principal" to="/movimentar">
                Registrar movimentação
              </Link>
            )}
          </Vazio>
        ) : (
          <>
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th className="coluna-data">Data</th>
                    <th>Item</th>
                    <th>Tipo</th>
                    <th className="numero">Qtd.</th>
                    <th className="numero coluna-saldo">Saldo após</th>
                    <th className="numero coluna-valor">Valor</th>
                    <th className="coluna-usuario">Usuário</th>
                    <th className="acoes-coluna" />
                  </tr>
                </thead>
                <tbody>
                  {movimentos.map((movimento) => (
                    <tr key={movimento.id}>
                      <td className="agora coluna-data">{formatarDataHora(movimento.criado_em)}</td>
                      <td>
                        <span className="item-nome">{movimento.item_nome}</span>
                        <span className="item-meta meta-mobile">
                          {formatarDataHora(movimento.criado_em)}
                        </span>
                      </td>
                      <td>
                        <Selo tipo={movimento.tipo} />
                      </td>
                      <td className="numero forte">
                        {movimento.tipo === "doacao" || movimento.tipo === "ajuste_entrada"
                          ? "+"
                          : "−"}
                        {formatarNumero(movimento.quantidade)}
                      </td>
                      <td className="numero coluna-saldo">{formatarNumero(movimento.saldo_apos)}</td>
                      <td className="numero coluna-valor">{formatarMoeda(movimento.valor_total)}</td>
                      <td className="coluna-usuario">{movimento.usuario_nome}</td>
                      <td>
                        <button
                          className="botao botao-mini"
                          type="button"
                          onClick={() => setDetalhe(movimento)}
                        >
                          Detalhes
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="paginacao">
              <button
                className="botao botao-fantasma"
                type="button"
                onClick={() => setPagina((atual) => Math.max(0, atual - 1))}
                disabled={pagina === 0}
              >
                Anterior
              </button>
              <span className="texto-fraco pequeno">
                {total === 0
                  ? "0 registros"
                  : `${pagina * POR_PAGINA + 1}–${Math.min(
                      (pagina + 1) * POR_PAGINA,
                      total
                    )} de ${formatarNumero(total)}`}
              </span>
              <button
                className="botao botao-fantasma"
                type="button"
                onClick={() => setPagina((atual) => atual + 1)}
                disabled={pagina + 1 >= totalPaginas}
              >
                Próxima
              </button>
            </div>
          </>
        )}
      </section>

      <Modal
        titulo="Detalhes da movimentação"
        aberto={detalhe !== null}
        aoFechar={() => setDetalhe(null)}
        largura="600px"
      >
        {detalhe && (
          <>
            <div className="ficha-grid">
              <div><span>Data</span><strong>{formatarDataHora(detalhe.criado_em)}</strong></div>
              <div><span>Tipo</span><strong>{rotuloTipo(detalhe.tipo)}</strong></div>
              <div><span>Item</span><strong>{detalhe.item_nome}</strong></div>
              <div><span>Quantidade</span><strong>{formatarNumero(detalhe.quantidade)}</strong></div>
              <div><span>Saldo após</span><strong>{formatarNumero(detalhe.saldo_apos)}</strong></div>
              <div><span>Valor unitário</span><strong>{formatarMoeda(detalhe.valor_unitario)}</strong></div>
              <div><span>Valor total</span><strong>{formatarMoeda(detalhe.valor_total)}</strong></div>
              <div><span>Usuário</span><strong>{detalhe.usuario_nome}</strong></div>
              <div><span>Doador / origem</span><strong>{detalhe.origem || "—"}</strong></div>
              <div><span>Beneficiário / destino</span><strong>{detalhe.destino || "—"}</strong></div>
              <div><span>Documento</span><strong>{detalhe.documento || "—"}</strong></div>
              <div><span>Observação</span><strong>{detalhe.observacao || "—"}</strong></div>
            </div>
            <div className="modal-acoes">
              <button className="botao botao-principal" type="button" onClick={() => setDetalhe(null)}>
                Fechar
              </button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}

function rotuloTipo(tipo: TipoMovimento) {
  const rotulos: Record<TipoMovimento, string> = {
    doacao: "Doação",
    distribuicao: "Distribuição",
    ajuste_entrada: "Ajuste de entrada",
    ajuste_saida: "Ajuste de saída",
  };
  return rotulos[tipo];
}
