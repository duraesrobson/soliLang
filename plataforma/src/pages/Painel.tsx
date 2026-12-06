import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { useOrg } from "../org";
import { supabase } from "../supabase";
import type { Item, Movimento } from "../types";
import { Cabecalho } from "../components/Cabecalho";
import { Icone } from "../components/Icone";
import { Carregando, EstadoItem, MarcadorMovimento, Vazio } from "../components/Ui";
import {
  formatarData,
  formatarDataHora,
  formatarMoeda,
  formatarNumero,
  inicioDoDiaIso,
  plural,
  tempoRelativo,
} from "../lib/format";
import {
  agregarPorDia,
  coberturaEmDias,
  itensAbaixoDoMinimo,
  itensSemSaida,
  mediaSaidaDiaria,
  sugestaoReposicao,
  ultimaSaida,
  valorEmEstoque,
} from "../lib/estoque";

export function Painel() {
  const { perfil } = useAuth();
  const { organizacao } = useOrg();
  const orgId = organizacao?.id;

  const [itens, setItens] = useState<Item[]>([]);
  const [movimentos, setMovimentos] = useState<Movimento[]>([]);
  const [movimentos30, setMovimentos30] = useState<Movimento[]>([]);
  const [movimentosHoje, setMovimentosHoje] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!orgId) {
      setCarregando(false);
      return;
    }

    setErro(null);
    const limite = new Date();
    limite.setDate(limite.getDate() - 30);
    limite.setHours(0, 0, 0, 0);

    const [itensRes, movimentosRes, analiticoRes, hojeRes] = await Promise.all([
      supabase.from("itens").select("*").eq("organizacao_id", orgId).order("nome"),
      supabase
        .from("movimentos")
        .select("*")
        .eq("organizacao_id", orgId)
        .order("criado_em", { ascending: false })
        .limit(6),
      supabase
        .from("movimentos")
        .select("*")
        .eq("organizacao_id", orgId)
        .gte("criado_em", limite.toISOString())
        .order("criado_em", { ascending: false })
        .limit(5000),
      supabase
        .from("movimentos")
        .select("id", { count: "exact", head: true })
        .eq("organizacao_id", orgId)
        .gte("criado_em", inicioDoDiaIso()),
    ]);

    if (itensRes.error) setErro(itensRes.error.message);
    else setItens((itensRes.data ?? []) as Item[]);

    if (movimentosRes.error) setErro(movimentosRes.error.message);
    else setMovimentos((movimentosRes.data ?? []) as Movimento[]);

    setMovimentos30((analiticoRes.data ?? []) as Movimento[]);
    setMovimentosHoje(hojeRes.count ?? 0);
    setCarregando(false);
  }, [orgId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!organizacao) return null;

  const podeMovimentar =
    organizacao.papel === "admin" || organizacao.papel === "operador";

  if (carregando) return <Carregando texto="Carregando o estoque…" />;

  const totalUnidades = itens.reduce((total, item) => total + item.saldo, 0);
  const abaixoDoMinimo = itensAbaixoDoMinimo(itens);
  const maiorSaldo = Math.max(...itens.map((item) => item.saldo), 1);
  const valorEstoque = valorEmEstoque(itens);

  const dias = agregarPorDia(movimentos30, 30);
  const maiorDia = Math.max(
    ...dias.map((dia) => Math.max(dia.entradas, dia.saidas)),
    1
  );
  const totalEntradas = dias.reduce((total, dia) => total + dia.entradas, 0);
  const totalSaidas = dias.reduce((total, dia) => total + dia.saidas, 0);

  const cobertura = [...itens]
    .map((item) => {
      const media = mediaSaidaDiaria(movimentos30, item.nome);
      return {
        item,
        media,
        dias: coberturaEmDias(item.saldo, media),
        ultima: ultimaSaida(movimentos30, item.nome),
      };
    })
    .sort((a, b) => {
      if (a.dias === null && b.dias === null) return a.item.nome.localeCompare(b.item.nome);
      if (a.dias === null) return 1;
      if (b.dias === null) return -1;
      return a.dias - b.dias;
    });

  const semSaida = itensSemSaida(itens, movimentos30);

  const reposicoes = abaixoDoMinimo
    .map((item) => {
      const media = mediaSaidaDiaria(movimentos30, item.nome);
      const sugestao = Math.max(
        sugestaoReposicao(item),
        Math.ceil(media * 7)
      );
      return { item, media, sugestao };
    })
    .filter((registro) => registro.sugestao > 0)
    .sort((a, b) => b.sugestao - a.sugestao)
    .slice(0, 5);

  const dataLonga = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  const rotuloDia = (data: string) =>
    new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(
      new Date(`${data}T12:00:00`)
    );

  return (
    <>
      <Cabecalho
        titulo={`Olá, ${perfil?.nome?.split(" ")[0] ?? "equipe"}`}
        subtitulo={dataLonga.charAt(0).toUpperCase() + dataLonga.slice(1)}
      >
        <button className="botao botao-fantasma" type="button" onClick={() => void carregar()}>
          Atualizar
        </button>
        {podeMovimentar && (
          <Link className="botao botao-principal" to="/movimentar">
            Nova movimentação
          </Link>
        )}
      </Cabecalho>

      {erro && (
        <div className="alerta erro" role="alert">
          <Icone nome="alerta" tamanho={17} />
          <p>{erro}</p>
          <button type="button" onClick={() => void carregar()}>
            Tentar de novo
          </button>
        </div>
      )}

      {abaixoDoMinimo.length > 0 && (
        <div className="alerta atencao">
          <Icone nome="alerta" tamanho={18} />
          <p>
            <strong>{plural(abaixoDoMinimo.length, "item", "itens")}</strong> no
            limite ou abaixo do mínimo: {abaixoDoMinimo.map((item) => item.nome).join(", ")}.
          </p>
          <Link to="/relatorios">Ver relatório</Link>
        </div>
      )}

      <section className="estatisticas" aria-label="Resumo do estoque">
        <article className="estatistica">
          <div>
            <span>Itens cadastrados</span>
            <strong>{formatarNumero(itens.length)}</strong>
          </div>
        </article>
        <article className="estatistica">
          <div>
            <span>Unidades em estoque</span>
            <strong>{formatarNumero(totalUnidades)}</strong>
          </div>
        </article>
        <article className="estatistica">
          <div>
            <span>Valor em estoque</span>
            <strong>{formatarMoeda(valorEstoque)}</strong>
          </div>
        </article>
        <article className={`estatistica ${abaixoDoMinimo.length ? "destacada" : ""}`}>
          <div>
            <span>Abaixo do mínimo</span>
            <strong>{formatarNumero(abaixoDoMinimo.length)}</strong>
          </div>
        </article>
      </section>

      <div className="grade-painel painel-analitico">
        <section className="cartao">
          <div className="cartao-topo">
            <h2>Entradas e saídas · últimos 30 dias</h2>
            <span className="grafico-totais">
              <span className="doacao">+{formatarNumero(totalEntradas)}</span>
              <span className="distribuicao">−{formatarNumero(totalSaidas)}</span>
            </span>
          </div>

          {totalEntradas + totalSaidas === 0 ? (
            <p className="texto-cartao">Sem movimentações nos últimos 30 dias.</p>
          ) : (
            <div className="grafico-periodo">
              <div className="grafico-dias" role="img" aria-label="Entradas e saídas por dia">
                {dias.map((dia) => (
                  <div
                    className="grafico-dia"
                    key={dia.data}
                    title={`${rotuloDia(dia.data)}: +${dia.entradas} entrada(s), −${dia.saidas} saída(s)`}
                  >
                    <span
                      className="barra-entrada"
                      style={{ height: `${(dia.entradas / maiorDia) * 100}%` }}
                    />
                    <span
                      className="barra-saida"
                      style={{ height: `${(dia.saidas / maiorDia) * 100}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="grafico-eixo">
                <span>{rotuloDia(dias[0].data)}</span>
                <span>hoje</span>
              </div>
            </div>
          )}
        </section>

        <section className="cartao">
          <div className="cartao-topo">
            <h2>Reposição sugerida</h2>
            <span className="texto-fraco pequeno">próximos 7 dias</span>
          </div>

          {reposicoes.length === 0 ? (
            <p className="texto-cartao">Nenhum item precisa de reposição agora.</p>
          ) : (
            <ul className="lista-reposicao">
              {reposicoes.map(({ item, media, sugestao }) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.nome}</strong>
                    <span>
                      {item.saldo} {item.unidade} em estoque · mínimo {item.minimo}
                      {media > 0 && ` · saída média ${media.toFixed(1)}/dia`}
                    </span>
                  </div>
                  <span className="repor">
                    +{formatarNumero(sugestao)} {item.unidade}
                  </span>
                  {podeMovimentar && (
                    <Link
                      className="link"
                      to={`/movimentar?tipo=doacao&item=${encodeURIComponent(item.nome)}`}
                    >
                      Registrar entrada
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="cartao cobertura-card">
        <div className="cartao-topo">
          <h2>Cobertura do estoque</h2>
          <span className="texto-fraco pequeno">
            {semSaida.length > 0
              ? `${plural(semSaida.length, "item", "itens")} sem saída em 30 dias`
              : "média dos últimos 30 dias"}
          </span>
        </div>

        {itens.length === 0 ? (
          <p className="texto-cartao">Cadastre itens para calcular a cobertura.</p>
        ) : (
          <div className="tabela-rolagem">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="numero">Saldo</th>
                  <th className="numero coluna-saida-media">Saída média</th>
                  <th className="numero">Cobertura</th>
                  <th className="coluna-ultima-saida">Última saída</th>
                </tr>
              </thead>
              <tbody>
                {cobertura.map(({ item, media, dias, ultima }) => (
                  <tr key={item.id}>
                    <td className="item-nome">{item.nome}</td>
                    <td className="numero">
                      {formatarNumero(item.saldo)} {item.unidade}
                    </td>
                    <td className="numero coluna-saida-media">
                      {media > 0 ? `${media.toFixed(1)}/dia` : "—"}
                    </td>
                    <td className="numero">
                      {dias === null ? (
                        item.saldo === 0 ? (
                          <span className="texto-fraco">—</span>
                        ) : (
                          <span className="estado baixo">Sem saída</span>
                        )
                      ) : (
                        <span className={dias <= 7 ? "cobertura-curta" : ""}>
                          {dias} dia{dias === 1 ? "" : "s"}
                        </span>
                      )}
                    </td>
                    <td className="coluna-ultima-saida">
                      {ultima ? formatarData(ultima) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grade-painel">
        <section className="cartao">
          <div className="cartao-topo">
            <h2>Estoque atual</h2>
            <Link className="link" to="/relatorios">
              Ver relatório
            </Link>
          </div>

          {itens.length === 0 ? (
            <Vazio
              titulo="Nenhum item ainda"
              texto="Registre a primeira doação para começar o controle do estoque."
            >
              {podeMovimentar && (
                <Link className="botao botao-principal" to="/movimentar?tipo=doacao">
                  Registrar doação
                </Link>
              )}
            </Vazio>
          ) : (
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="numero">Saldo</th>
                    <th className="numero coluna-minimo">Mínimo</th>
                    <th className="numero coluna-valor">Valor</th>
                    <th>Situação</th>
                    <th className="barra-coluna">Nível</th>
                  </tr>
                </thead>
                <tbody>
                  {itens.map((item) => (
                    <tr key={item.id}>
                      <td className="item-nome">{item.nome}</td>
                      <td className="numero forte">{formatarNumero(item.saldo)}</td>
                      <td className="numero coluna-minimo">{formatarNumero(item.minimo)}</td>
                      <td className="numero coluna-valor">
                        {formatarMoeda(item.saldo * Number(item.valor_unitario || 0))}
                      </td>
                      <td>
                        <EstadoItem saldo={item.saldo} minimo={item.minimo} />
                      </td>
                      <td className="coluna-barra">
                        <div className="barra" aria-hidden="true">
                          <span
                            className={
                              item.saldo <= item.minimo ? "barra-baixa" : undefined
                            }
                            style={{
                              width: `${Math.max(3, (item.saldo / maiorSaldo) * 100)}%`,
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="cartao">
          <div className="cartao-topo">
            <h2>Últimas movimentações</h2>
            <span className="texto-fraco pequeno">
              {movimentosHoje} hoje
            </span>
          </div>

          {movimentos.length === 0 ? (
            <Vazio
              titulo="Sem movimentações"
              texto="As entradas e saídas registradas aparecem aqui."
            />
          ) : (
            <ul className="lista-movimentos">
              {movimentos.map((movimento) => {
                const positiva =
                  movimento.tipo === "doacao" || movimento.tipo === "ajuste_entrada";
                return (
                  <li key={movimento.id}>
                    <MarcadorMovimento tipo={movimento.tipo} />
                    <div className="movimento-texto">
                      <strong>
                        {positiva ? "+" : "−"}
                        {formatarNumero(movimento.quantidade)} {movimento.item_nome}
                      </strong>
                      <span title={formatarDataHora(movimento.criado_em)}>
                        {movimento.usuario_nome} · {tempoRelativo(movimento.criado_em)}
                      </span>
                    </div>
                    <span className="movimento-saldo">{formatarNumero(movimento.saldo_apos)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
