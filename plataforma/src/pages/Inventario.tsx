import { useCallback, useEffect, useMemo, useState } from "react";
import { useOrg } from "../org";
import { supabase } from "../supabase";
import type { Item } from "../types";
import { Cabecalho } from "../components/Cabecalho";
import { Icone } from "../components/Icone";
import { Aviso, Carregando, EstadoItem, Vazio } from "../components/Ui";
import { baixarCsv } from "../lib/csv";
import {
  diferencaInventario,
  resumoInventario,
} from "../lib/estoque";
import { formatarMoeda, formatarNumero, plural } from "../lib/format";

export function Inventario() {
  const { organizacao } = useOrg();
  const orgId = organizacao?.id;

  const [itens, setItens] = useState<Item[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [contagens, setContagens] = useState<Record<number, string>>({});
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    if (!orgId) {
      setCarregando(false);
      return;
    }

    const { data, error } = await supabase
      .from("itens")
      .select("*")
      .eq("organizacao_id", orgId)
      .order("nome");

    if (error) setErro(error.message);
    else setItens((data ?? []) as Item[]);
    setCarregando(false);
  }, [orgId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    setContagens({});
    setBusca("");
    setErro(null);
    setAviso(null);
  }, [orgId]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return itens;

    return itens.filter((item) =>
      [item.nome, item.codigo, item.categoria, item.localizacao]
        .filter(Boolean)
        .some((valor) => String(valor).toLowerCase().includes(termo))
    );
  }, [busca, itens]);

  const resumo = resumoInventario(itens, contagens);

  function alterar(id: number, valor: string) {
    setContagens((atual) => ({ ...atual, [id]: valor }));
  }

  async function salvar() {
    if (!orgId) return;
    setErro(null);
    setAviso(null);

    const lista = Object.entries(contagens)
      .filter(([, valor]) => valor.trim() !== "")
      .map(([id, valor]) => ({ item_id: Number(id), contado: Number(valor) }));

    if (lista.length === 0) {
      setErro("Informe a contagem de pelo menos um item.");
      return;
    }

    if (lista.some((registro) => !Number.isInteger(registro.contado) || registro.contado < 0)) {
      setErro("As contagens precisam ser números inteiros maiores ou iguais a zero.");
      return;
    }

    setEnviando(true);
    const { data, error } = await supabase.rpc("registrar_inventario", {
      p_organizacao_id: orgId,
      p_contagens: lista,
    });
    setEnviando(false);

    if (error) {
      setErro(error.message);
      return;
    }

    const resultado = data as { itens: number; ajustes: number };
    setAviso(
      `Inventário salvo: ${plural(resultado.itens, "item contado", "itens contados")}, ${plural(resultado.ajustes, "ajuste", "ajustes")}.`
    );
    setContagens({});
    await carregar();
  }

  function exportar() {
    const nomeOrg = organizacao?.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    baixarCsv(
      `inventario-${nomeOrg}.csv`,
      ["Item", "Unidade", "Saldo do sistema", "Contado", "Diferença", "Valor da diferença"],
      itens.map((item) => {
        const bruto = contagens[item.id];
        const contado = bruto?.trim() ? Number(bruto) : null;
        const diferenca = contado === null ? null : diferencaInventario(item.saldo, contado);
        return [
          item.nome,
          item.unidade,
          item.saldo,
          contado ?? "",
          diferenca ?? "",
          diferenca === null ? "" : diferenca * Number(item.valor_unitario || 0),
        ];
      })
    );
  }

  if (!organizacao) return null;

  if (organizacao.papel !== "admin" && organizacao.papel !== "operador") {
    return (
      <>
        <Cabecalho titulo="Inventário" />
        <Vazio
          titulo="Acesso restrito"
          texto="Seu papel é de leitura. Peça a um administrador para permitir o inventário."
         
        />
      </>
    );
  }

  if (carregando) return <Carregando texto="Carregando itens…" />;

  return (
    <>
      <Cabecalho titulo="Inventário">
        <button className="botao botao-fantasma" type="button" onClick={exportar} disabled={!itens.length}>
          Exportar contagem
        </button>
        <button
          className="botao botao-principal"
          type="button"
          onClick={() => void salvar()}
          disabled={enviando || resumo.contados === 0}
        >
          {enviando ? "Salvando…" : "Salvar contagem"}
        </button>
      </Cabecalho>

      {aviso && <Aviso texto={aviso} aoFechar={() => setAviso(null)} />}

      {erro && (
        <div className="alerta erro" role="alert">
          <Icone nome="alerta" tamanho={17} />
          <p>{erro}</p>
        </div>
      )}

      <div className="alerta informacao">
        <Icone nome="historico" tamanho={18} />
        <p>
          Informe a quantidade contada. Itens em branco não são alterados. Ao
          salvar, o sistema gera ajustes de entrada ou saída e registra tudo no
          histórico.
        </p>
      </div>

      <div className="barra-ferramentas">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome, código, categoria ou local"
          aria-label="Buscar itens para contar"
        />
        <span className="texto-fraco pequeno">
          {resumo.contados} de {plural(itens.length, "item", "itens")} na contagem
        </span>
      </div>

      <section className="cartao">
        <div className="cartao-topo">
          <h2>Contagem</h2>
          <span className="texto-fraco pequeno">
            {plural(resumo.ajustes, "ajuste", "ajustes")} ·{" "}
            {formatarMoeda(resumo.valorDiferenca)}
          </span>
        </div>

        {itens.length === 0 ? (
          <Vazio
            titulo="Nenhum item para contar"
            texto="Cadastre itens ou registre uma doação antes de fazer o inventário."
          />
        ) : filtrados.length === 0 ? (
          <Vazio titulo="Nenhum item encontrado" texto="Tente outro termo de busca.">
            <button className="botao botao-fantasma" type="button" onClick={() => setBusca("")}>
              Limpar busca
            </button>
          </Vazio>
        ) : (
          <div className="tabela-rolagem">
            <table className="tabela-inventario">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="coluna-unidade">Un.</th>
                  <th className="numero coluna-saldo-sistema">Saldo do sistema</th>
                  <th className="numero">Contado</th>
                  <th className="numero">Diferença</th>
                  <th className="numero coluna-valor-diferenca">Valor da diferença</th>
                  <th className="coluna-situacao">Situação atual</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((item) => {
                  const bruto = contagens[item.id];
                  const contado = bruto?.trim() ? Number(bruto) : null;
                  const diferenca =
                    contado === null || !Number.isFinite(contado)
                      ? null
                      : diferencaInventario(item.saldo, contado);

                  return (
                    <tr key={item.id}>
                      <td>
                        <span className="item-nome">{item.nome}</span>
                        <span className="item-meta">
                          {[item.codigo, item.categoria].filter(Boolean).join(" · ") || "—"}
                        </span>
                        <span className="item-meta meta-mobile">
                          Sistema: {formatarNumero(item.saldo)} {item.unidade}
                        </span>
                      </td>
                      <td className="unidade coluna-unidade">{item.unidade}</td>
                      <td className="numero coluna-saldo-sistema">{formatarNumero(item.saldo)}</td>
                      <td className="numero">
                        <input
                          className="input-contagem"
                          type="number"
                          min={0}
                          step={1}
                          value={bruto ?? ""}
                          onChange={(e) => alterar(item.id, e.target.value)}
                          aria-label={`Contagem de ${item.nome}`}
                        />
                      </td>
                      <td
                        className={`numero ${
                          diferenca === null
                            ? ""
                            : diferenca > 0
                              ? "diferenca-positiva"
                              : diferenca < 0
                                ? "diferenca-negativa"
                                : "texto-fraco"
                        }`}
                      >
                        {diferenca === null
                          ? "—"
                          : diferenca > 0
                            ? `+${formatarNumero(diferenca)}`
                            : formatarNumero(diferenca)}
                      </td>
                      <td className="numero coluna-valor-diferenca">
                        {diferenca === null
                          ? "—"
                          : formatarMoeda(diferenca * Number(item.valor_unitario || 0))}
                      </td>
                      <td className="coluna-situacao">
                        <EstadoItem saldo={item.saldo} minimo={item.minimo} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
