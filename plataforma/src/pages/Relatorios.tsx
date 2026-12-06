import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../supabase";
import { useOrg } from "../org";
import type { Item, Movimento } from "../types";
import { Cabecalho } from "../components/Cabecalho";
import { Icone } from "../components/Icone";
import { Carregando, EstadoItem, Vazio } from "../components/Ui";
import { baixarCsv } from "../lib/csv";
import {
  fimDoDia,
  formatarDataHora,
  formatarMoeda,
  formatarNumero,
  hojeIso,
  inicioDoDia,
  inicioDoMesIso,
} from "../lib/format";

interface Resumo {
  item: Item;
  doacoes: number;
  distribuicoes: number;
  ajustes: number;
  movimentos: number;
  valorEstoque: number;
  valorDoacoes: number;
  valorDistribuicoes: number;
}

export function Relatorios() {
  const { organizacao } = useOrg();
  const orgId = organizacao?.id;
  const [itens, setItens] = useState<Item[]>([]);
  const [movimentos, setMovimentos] = useState<Movimento[]>([]);
  const [de, setDe] = useState(inicioDoMesIso());
  const [ate, setAte] = useState(hojeIso());
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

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
    let ativo = true;
    setCarregando(true);
    setErro(null);

    supabase
      .from("movimentos")
      .select("*")
      .eq("organizacao_id", orgId)
      .gte("criado_em", inicioDoDia(de))
      .lte("criado_em", fimDoDia(ate))
      .order("criado_em", { ascending: false })
      .limit(5000)
      .then(({ data, error }) => {
        if (!ativo) return;
        if (error) setErro(error.message);
        else setMovimentos((data ?? []) as Movimento[]);
        setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, [de, ate, orgId]);

  const resumos: Resumo[] = itens.map((item) => {
    const doItem = movimentos.filter((movimento) => movimento.item_nome === item.nome);
    const doacoes = doItem.filter((movimento) => movimento.tipo === "doacao");
    const distribuicoes = doItem.filter(
      (movimento) => movimento.tipo === "distribuicao"
    );
    const ajustes = doItem.filter((movimento) => movimento.tipo.startsWith("ajuste"));

    return {
      item,
      doacoes: doacoes.reduce((total, movimento) => total + movimento.quantidade, 0),
      distribuicoes: distribuicoes.reduce(
        (total, movimento) => total + movimento.quantidade,
        0
      ),
      ajustes: ajustes.reduce((total, movimento) => total + movimento.quantidade, 0),
      movimentos: doItem.length,
      valorEstoque: item.saldo * Number(item.valor_unitario || 0),
      valorDoacoes: doacoes.reduce(
        (total, movimento) => total + Number(movimento.valor_total || 0),
        0
      ),
      valorDistribuicoes: distribuicoes.reduce(
        (total, movimento) => total + Number(movimento.valor_total || 0),
        0
      ),
    };
  });

  const totalDoado = resumos.reduce((total, resumo) => total + resumo.doacoes, 0);
  const totalDistribuido = resumos.reduce(
    (total, resumo) => total + resumo.distribuicoes,
    0
  );
  const totalAjustes = resumos.reduce((total, resumo) => total + resumo.ajustes, 0);
  const valorDoado = resumos.reduce((total, resumo) => total + resumo.valorDoacoes, 0);
  const valorDistribuido = resumos.reduce(
    (total, resumo) => total + resumo.valorDistribuicoes,
    0
  );
  const valorEstoque = resumos.reduce((total, resumo) => total + resumo.valorEstoque, 0);
  const totalUnidades = itens.reduce((total, item) => total + item.saldo, 0);
  const abaixoDoMinimo = itens.filter((item) => item.saldo <= item.minimo).length;

  const mapaCategorias = new Map<
    string,
    { itens: number; saldo: number; valor: number; doacoes: number; distribuicoes: number }
  >();
  for (const resumo of resumos) {
    const chave = resumo.item.categoria?.trim() || "Sem categoria";
    const atual = mapaCategorias.get(chave) ?? {
      itens: 0,
      saldo: 0,
      valor: 0,
      doacoes: 0,
      distribuicoes: 0,
    };
    mapaCategorias.set(chave, {
      itens: atual.itens + 1,
      saldo: atual.saldo + resumo.item.saldo,
      valor: atual.valor + resumo.valorEstoque,
      doacoes: atual.doacoes + resumo.doacoes,
      distribuicoes: atual.distribuicoes + resumo.distribuicoes,
    });
  }
  const categorias = [...mapaCategorias.entries()].sort(([a], [b]) =>
    a.localeCompare(b, "pt-BR")
  );

  const maiores = [...resumos]
    .filter((resumo) => resumo.doacoes + resumo.distribuicoes > 0)
    .sort(
      (a, b) =>
        b.doacoes + b.distribuicoes - (a.doacoes + a.distribuicoes)
    )
    .slice(0, 6);
  const maiorVolume = Math.max(
    ...maiores.map((resumo) => resumo.doacoes + resumo.distribuicoes),
    1
  );

  function exportarResumo() {
    const nomeOrg = organizacao?.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    baixarCsv(
      `resumo-${nomeOrg}-${de}-a-${ate}.csv`,
      [
        "Item",
        "Categoria",
        "Unidade",
        "Saldo atual",
        "Mínimo",
        "Valor unitário",
        "Valor em estoque",
        "Doações no período",
        "Valor doado",
        "Distribuições no período",
        "Valor distribuído",
        "Ajustes",
        "Movimentações",
      ],
      resumos.map((resumo) => [
        resumo.item.nome,
        resumo.item.categoria ?? "",
        resumo.item.unidade,
        resumo.item.saldo,
        resumo.item.minimo,
        resumo.item.valor_unitario,
        resumo.valorEstoque,
        resumo.doacoes,
        resumo.valorDoacoes,
        resumo.distribuicoes,
        resumo.valorDistribuicoes,
        resumo.ajustes,
        resumo.movimentos,
      ])
    );
  }

  function exportarDetalhado() {
    const nomeOrg = organizacao?.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    baixarCsv(
      `movimentacoes-${nomeOrg}-${de}-a-${ate}.csv`,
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
      movimentos.map((movimento) => [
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
      <Cabecalho titulo="Relatórios">
        <button className="botao botao-fantasma" type="button" onClick={() => window.print()}>
          Imprimir
        </button>
        <button
          className="botao botao-principal"
          type="button"
          onClick={exportarResumo}
          disabled={resumos.length === 0}
        >
          Exportar resumo
        </button>
      </Cabecalho>

      <section className="cartao filtros periodo">
        <label className="campo">
          <span>De</span>
          <input type="date" value={de} max={ate} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label className="campo">
          <span>Até</span>
          <input
            type="date"
            value={ate}
            min={de}
            max={hojeIso()}
            onChange={(e) => setAte(e.target.value)}
          />
        </label>
        <div className="filtros-acoes">
          <button
            className="botao botao-fantasma"
            type="button"
            onClick={() => {
              setDe(inicioDoMesIso());
              setAte(hojeIso());
            }}
          >
            Mês atual
          </button>
          <button
            className="botao botao-fantasma"
            type="button"
            onClick={exportarDetalhado}
            disabled={movimentos.length === 0}
          >
            Exportar movimentações
          </button>
        </div>
      </section>

      {erro && (
        <div className="alerta erro" role="alert">
          <Icone nome="alerta" tamanho={17} />
          <p>{erro}</p>
        </div>
      )}

      <section className="estatisticas" aria-label="Resumo do período">
        <article className="estatistica">
          <div>
            <span>Doações no período</span>
            <strong>{formatarNumero(totalDoado)}</strong>
            <small className="estatistica-extra">{formatarMoeda(valorDoado)}</small>
          </div>
        </article>
        <article className="estatistica">
          <div>
            <span>Distribuições no período</span>
            <strong>{formatarNumero(totalDistribuido)}</strong>
            <small className="estatistica-extra">{formatarMoeda(valorDistribuido)}</small>
          </div>
        </article>
        <article className="estatistica">
          <div>
            <span>Valor em estoque</span>
            <strong>{formatarMoeda(valorEstoque)}</strong>
            <small className="estatistica-extra">
              {formatarNumero(totalUnidades)} unidades
            </small>
          </div>
        </article>
        <article className={`estatistica ${abaixoDoMinimo ? "destacada" : ""}`}>
          <div>
            <span>Abaixo do mínimo</span>
            <strong>{formatarNumero(abaixoDoMinimo)}</strong>
          </div>
        </article>
      </section>

      {itens.length === 0 ? (
        <Vazio
          titulo="Nada para relatar ainda"
          texto="Registre uma doação para começar o histórico do estoque."
        >
          {podeMovimentar && (
            <Link className="botao botao-principal" to="/movimentar?tipo=doacao">
              Registrar doação
            </Link>
          )}
        </Vazio>
      ) : carregando ? (
        <Carregando texto="Calculando o período…" />
      ) : (
        <>
          {maiores.length > 0 && (
            <section className="cartao">
              <div className="cartao-topo">
                <h2>Movimentação por item no período</h2>
              </div>
              <div className="grafico-barras">
                {maiores.map((resumo) => (
                  <div className="grafico-linha" key={resumo.item.id}>
                    <span className="grafico-rotulo">{resumo.item.nome}</span>
                    <div className="grafico-trilha">
                      <span
                        className="grafico-doacao"
                        style={{ width: `${(resumo.doacoes / maiorVolume) * 100}%` }}
                        title={`${resumo.doacoes} doadas`}
                      />
                      <span
                        className="grafico-distribuicao"
                        style={{
                          width: `${(resumo.distribuicoes / maiorVolume) * 100}%`,
                        }}
                        title={`${resumo.distribuicoes} distribuídas`}
                      />
                    </div>
                    <span className="grafico-valor">
                      <span className="doacao">+{formatarNumero(resumo.doacoes)}</span>
                      <span className="distribuicao">−{formatarNumero(resumo.distribuicoes)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="cartao">
            <div className="cartao-topo">
              <h2>Resumo por item</h2>
              <span className="texto-fraco pequeno">
                Período: {de.split("-").reverse().join("/")} a{" "}
                {ate.split("-").reverse().join("/")}
              </span>
            </div>
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="numero">Saldo atual</th>
                    <th className="numero">Mínimo</th>
                    <th className="numero doacao">Doações</th>
                    <th className="numero distribuicao">Distribuições</th>
                    <th className="numero">Ajustes</th>
                    <th className="numero">Valor em estoque</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {resumos.map((resumo) => (
                    <tr key={resumo.item.id}>
                      <td className="item-nome">{resumo.item.nome}</td>
                      <td className="numero forte">{formatarNumero(resumo.item.saldo)}</td>
                      <td className="numero">{formatarNumero(resumo.item.minimo)}</td>
                      <td className="numero doacao">
                        {resumo.doacoes ? `+${formatarNumero(resumo.doacoes)}` : "—"}
                      </td>
                      <td className="numero distribuicao">
                        {resumo.distribuicoes
                          ? `−${formatarNumero(resumo.distribuicoes)}`
                          : "—"}
                      </td>
                      <td className="numero">{formatarNumero(resumo.ajustes)}</td>
                      <td className="numero">{formatarMoeda(resumo.valorEstoque)}</td>
                      <td>
                        <EstadoItem saldo={resumo.item.saldo} minimo={resumo.item.minimo} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th>Total</th>
                    <th className="numero">{formatarNumero(totalUnidades)}</th>
                    <th />
                    <th className="numero doacao">+{formatarNumero(totalDoado)}</th>
                    <th className="numero distribuicao">−{formatarNumero(totalDistribuido)}</th>
                    <th className="numero">{formatarNumero(totalAjustes)}</th>
                    <th className="numero">{formatarMoeda(valorEstoque)}</th>
                    <th />
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="nota-relatorio">
              Documento gerado em {formatarDataHora(new Date().toISOString())} ·
              soliLang Plataforma · {organizacao.nome}.
            </p>
          </section>

          <section className="cartao">
            <div className="cartao-topo">
              <h2>Resumo por categoria</h2>
              <span className="texto-fraco pequeno">
                {categorias.length} {categorias.length === 1 ? "categoria" : "categorias"}
              </span>
            </div>
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th>Categoria</th>
                    <th className="numero">Itens</th>
                    <th className="numero">Saldo</th>
                    <th className="numero">Valor</th>
                    <th className="numero doacao">Doações</th>
                    <th className="numero distribuicao">Distribuições</th>
                  </tr>
                </thead>
                <tbody>
                  {categorias.map(([categoria, dados]) => (
                    <tr key={categoria}>
                      <td className="item-nome">{categoria}</td>
                      <td className="numero">{formatarNumero(dados.itens)}</td>
                      <td className="numero">{formatarNumero(dados.saldo)}</td>
                      <td className="numero">{formatarMoeda(dados.valor)}</td>
                      <td className="numero doacao">+{formatarNumero(dados.doacoes)}</td>
                      <td className="numero distribuicao">
                        −{formatarNumero(dados.distribuicoes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}


function rotuloTipo(tipo: Movimento["tipo"]) {
  const rotulos: Record<Movimento["tipo"], string> = {
    doacao: "Doação",
    distribuicao: "Distribuição",
    ajuste_entrada: "Ajuste de entrada",
    ajuste_saida: "Ajuste de saída",
  };
  return rotulos[tipo];
}
