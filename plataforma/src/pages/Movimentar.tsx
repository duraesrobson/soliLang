import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../supabase";
import { useOrg } from "../org";
import type { Item, Movimento, TipoMovimento } from "../types";
import { Cabecalho } from "../components/Cabecalho";
import { Icone } from "../components/Icone";
import { Aviso, Carregando, MarcadorMovimento, Vazio } from "../components/Ui";
import {
  formatarDataHora,
  formatarMoeda,
  formatarNumero,
  tempoRelativo,
} from "../lib/format";

const PADRAO_ITEM = /^[A-Z][A-Z0-9_]{1,40}$/;

type TipoUI = "doacao" | "distribuicao" | "ajuste";
type Direcao = "entrada" | "saida";

export function Movimentar() {
  const { organizacao } = useOrg();
  const orgId = organizacao?.id;
  const [parametros] = useSearchParams();

  const tipoParam = parametros.get("tipo");
  const tipoInicial: TipoUI =
    tipoParam === "distribuicao" || tipoParam === "ajuste" ? tipoParam : "doacao";

  const [tipo, setTipo] = useState<TipoUI>(tipoInicial);
  const [direcao, setDirecao] = useState<Direcao>("entrada");
  const [item, setItem] = useState((parametros.get("item") ?? "").toUpperCase());
  const [quantidade, setQuantidade] = useState("");
  const [observacao, setObservacao] = useState("");
  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [documento, setDocumento] = useState("");
  const [valorUnitario, setValorUnitario] = useState("");
  const [itens, setItens] = useState<Item[]>([]);
  const [recentes, setRecentes] = useState<Movimento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!orgId) {
      setCarregando(false);
      return;
    }

    const [itensRes, recentesRes] = await Promise.all([
      supabase.from("itens").select("*").eq("organizacao_id", orgId).order("nome"),
      supabase
        .from("movimentos")
        .select("*")
        .eq("organizacao_id", orgId)
        .order("criado_em", { ascending: false })
        .limit(5),
    ]);

    if (itensRes.error) setErro(itensRes.error.message);
    else setItens((itensRes.data ?? []) as Item[]);
    setRecentes((recentesRes.data ?? []) as Movimento[]);
    setCarregando(false);
  }, [orgId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    setItem("");
    setQuantidade("");
    setObservacao("");
    setOrigem("");
    setDestino("");
    setDocumento("");
    setValorUnitario("");
    setErro(null);
    setAviso(null);
  }, [orgId]);

  useEffect(() => {
    const paramItem = parametros.get("item");
    if (paramItem) setItem(paramItem.toUpperCase());
    const paramTipo = parametros.get("tipo");
    if (paramTipo === "doacao" || paramTipo === "distribuicao" || paramTipo === "ajuste") {
      setTipo(paramTipo);
    }
  }, [parametros]);

  if (!organizacao) return null;

  if (organizacao.papel !== "admin" && organizacao.papel !== "operador") {
    return (
      <>
        <Cabecalho titulo="Movimentar estoque" />
        <Vazio
          titulo="Acesso restrito"
          texto="Seu papel é de leitura. Peça a um administrador para permitir movimentações."
         
        />
      </>
    );
  }

  const nomeNormalizado = item.trim().toUpperCase();
  const selecionado = itens.find((registro) => registro.nome === nomeNormalizado);
  const quantidadeNumero = Number(quantidade);
  const quantidadeValida = Number.isInteger(quantidadeNumero) && quantidadeNumero > 0;

  const tipoRpc: TipoMovimento =
    tipo === "ajuste"
      ? direcao === "entrada"
        ? "ajuste_entrada"
        : "ajuste_saida"
      : tipo;

  const entrada = tipoRpc === "doacao" || tipoRpc === "ajuste_entrada";

  const saldoDepois =
    selecionado && quantidadeValida
      ? entrada
        ? selecionado.saldo + quantidadeNumero
        : selecionado.saldo - quantidadeNumero
      : null;

  const valorMovimento =
    selecionado && quantidadeValida
      ? quantidadeNumero *
        (valorUnitario.trim() ? Number(valorUnitario) : Number(selecionado.valor_unitario || 0))
      : null;

  function trocarTipo(novo: TipoUI) {
    setTipo(novo);
    setErro(null);
    setAviso(null);
  }

  async function registrar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setAviso(null);

    if (!orgId) {
      setErro("Selecione uma organização.");
      return;
    }

    if (!PADRAO_ITEM.test(nomeNormalizado)) {
      setErro("Item inválido. Use maiúsculas, números e _ (ex.: ARROZ).");
      return;
    }

    if (!quantidadeValida) {
      setErro("A quantidade precisa ser um número inteiro maior que zero.");
      return;
    }

    if (!entrada && !selecionado) {
      setErro("Escolha um item que já existe no estoque.");
      return;
    }

    if (!entrada && selecionado && quantidadeNumero > selecionado.saldo) {
      setErro(
        `Estoque insuficiente: ${selecionado.nome} tem ${selecionado.saldo} ${selecionado.unidade}.`
      );
      return;
    }

    if (tipo === "ajuste" && !observacao.trim()) {
      setErro("Informe o motivo do ajuste.");
      return;
    }

    const valorNumero = valorUnitario.trim() ? Number(valorUnitario) : null;
    if (valorNumero !== null && (!Number.isFinite(valorNumero) || valorNumero < 0)) {
      setErro("O valor unitário não pode ser negativo.");
      return;
    }

    setEnviando(true);

    const { data, error } = await supabase.rpc("registrar_movimento", {
      p_organizacao_id: orgId,
      p_item: nomeNormalizado,
      p_tipo: tipoRpc,
      p_quantidade: quantidadeNumero,
      p_observacao: observacao.trim() || null,
      p_origem: tipo === "doacao" ? origem.trim() || null : null,
      p_destino: tipo === "distribuicao" ? destino.trim() || null : null,
      p_documento: documento.trim() || null,
      p_valor_unitario: valorNumero,
    });

    setEnviando(false);

    if (error) {
      setErro(traduzirErro(error.message));
      return;
    }

    const resultado = data as { saldo: number; quantidade: number; item: string };
    setAviso(
      `${rotuloMovimento(tipoRpc)} registrada: ${
        entrada ? "+" : "−"
      }${formatarNumero(resultado.quantidade)} ${resultado.item} · saldo ${
        resultado.saldo
      }.`
    );
    setQuantidade("");
    setObservacao("");
    setOrigem("");
    setDestino("");
    setDocumento("");
    setValorUnitario("");
    await carregar();
  }

  if (carregando) return <Carregando texto="Carregando itens…" />;

  return (
    <>
      <Cabecalho titulo="Movimentar estoque">
        <Link className="botao botao-fantasma" to="/historico">
          Ver histórico
        </Link>
        <Link className="botao botao-fantasma" to="/inventario">
          Fazer inventário
        </Link>
      </Cabecalho>

      {aviso && <Aviso texto={aviso} aoFechar={() => setAviso(null)} />}

      <div className="grade-movimentar">
        <section className="cartao">
          <div className="abas aba-tipo" role="tablist" aria-label="Tipo de movimentação">
            <button
              type="button"
              role="tab"
              aria-selected={tipo === "doacao"}
              className={tipo === "doacao" ? "ativa" : ""}
              onClick={() => trocarTipo("doacao")}
            >
              <Icone nome="entrada" tamanho={16} /> Doação
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tipo === "distribuicao"}
              className={tipo === "distribuicao" ? "ativa" : ""}
              onClick={() => trocarTipo("distribuicao")}
            >
              <Icone nome="saida" tamanho={16} /> Distribuição
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tipo === "ajuste"}
              className={tipo === "ajuste" ? "ativa" : ""}
              onClick={() => trocarTipo("ajuste")}
            >
              <Icone nome="atualizar" tamanho={16} /> Ajuste
            </button>
          </div>

          <form className="formulario formulario-movimentar" onSubmit={registrar}>
            {tipo === "ajuste" && (
              <div className="campo">
                <span>Direção do ajuste</span>
                <div className="direcao-ajuste" role="group" aria-label="Direção do ajuste">
                  <button
                    type="button"
                    className={direcao === "entrada" ? "ativa" : ""}
                    onClick={() => setDirecao("entrada")}
                  >
                    Entrada
                  </button>
                  <button
                    type="button"
                    className={direcao === "saida" ? "ativa" : ""}
                    onClick={() => setDirecao("saida")}
                  >
                    Saída
                  </button>
                </div>
              </div>
            )}

            <p className="formula-ajuda">
              {tipo === "doacao" && "A doação cria o item se ele ainda não existir."}
              {tipo === "distribuicao" && "A distribuição só é aceita se houver saldo."}
              {tipo === "ajuste" &&
                "Use o ajuste para corrigir perdas, avarias ou diferenças de contagem."}
            </p>

            <label className="campo">
              <span>Item</span>
              {tipo === "doacao" ? (
                <>
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => setItem(e.target.value.toUpperCase())}
                    placeholder="ARROZ"
                    list="itens-existentes"
                    autoComplete="off"
                    required
                  />
                  <datalist id="itens-existentes">
                    {itens.map((registro) => (
                      <option key={registro.id} value={registro.nome}>
                        {registro.saldo} {registro.unidade} em estoque
                      </option>
                    ))}
                  </datalist>
                  <small>Use maiúsculas, números e _ · ex.: CAMISA_MASCULINA</small>
                </>
              ) : (
                <>
                  <select
                    value={selecionado ? selecionado.nome : ""}
                    onChange={(e) => setItem(e.target.value)}
                    required
                  >
                    <option value="">Selecione um item…</option>
                    {itens.map((registro) => (
                      <option
                        key={registro.id}
                        value={registro.nome}
                        disabled={!entrada && registro.saldo === 0}
                      >
                        {registro.nome} — {registro.saldo} {registro.unidade}
                      </option>
                    ))}
                  </select>
                  {!entrada && (
                    <small>Itens zerados ficam indisponíveis para saída.</small>
                  )}
                </>
              )}
            </label>

            <div className="linha-campos">
              <label className="campo">
                <span>Quantidade</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  placeholder="10"
                  required
                />
              </label>

              <div className="campo saldo-preview" aria-live="polite">
                <span>Saldo depois</span>
                <strong className={saldoDepois !== null && saldoDepois < 0 ? "negativo" : ""}>
                  {saldoDepois === null ? "—" : `${saldoDepois} un.`}
                </strong>
                <small>
                  {selecionado
                    ? `Saldo atual: ${selecionado.saldo} ${selecionado.unidade}`
                    : "Selecione o item"}
                </small>
              </div>
            </div>

            {tipo === "doacao" && (
              <div className="form-grade">
                <label className="campo">
                  <span>Doador / origem</span>
                  <input
                    value={origem}
                    onChange={(e) => setOrigem(e.target.value)}
                    placeholder="Campanha da comunidade"
                    maxLength={120}
                  />
                </label>
                <label className="campo">
                  <span>Valor unitário (R$)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={valorUnitario}
                    onChange={(e) => setValorUnitario(e.target.value)}
                    placeholder={
                      selecionado ? String(selecionado.valor_unitario) : "0,00"
                    }
                  />
                  <small>Opcional; usa o valor do cadastro se ficar vazio.</small>
                </label>
              </div>
            )}

            {tipo === "distribuicao" && (
              <label className="campo">
                <span>Beneficiário / destino</span>
                <input
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  placeholder="Família atendida, instituição parceira"
                  maxLength={120}
                />
              </label>
            )}

            <div className={tipo === "ajuste" ? "" : "form-grade"}>
              <label className="campo">
                <span>Documento / referência</span>
                <input
                  value={documento}
                  onChange={(e) => setDocumento(e.target.value)}
                  placeholder="Nota, recibo ou protocolo"
                  maxLength={80}
                />
              </label>

              <label className="campo">
                <span>
                  {tipo === "ajuste" ? "Motivo do ajuste" : "Observação (opcional)"}
                </span>
                <input
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder={
                    tipo === "ajuste" ? "Avaria, perda ou acerto de contagem" : "Detalhe da operação"
                  }
                  maxLength={160}
                  required={tipo === "ajuste"}
                />
              </label>
            </div>

            {valorMovimento !== null && (
              <p className="valor-movimento">
                Valor do movimento: <strong>{formatarMoeda(valorMovimento)}</strong>
              </p>
            )}

            {erro && (
              <div className="alerta erro" role="alert">
                <Icone nome="alerta" tamanho={17} />
                <p>{erro}</p>
              </div>
            )}

            <button
              className={`botao botao-largo ${
                entrada ? "botao-principal" : "botao-perigo"
              }`}
              type="submit"
              disabled={enviando}
            >
              {enviando ? "Registrando…" : `Registrar ${rotuloMovimento(tipoRpc).toLowerCase()}`}
            </button>
          </form>
        </section>

        <aside className="coluna-lateral">
          <section className="cartao destaque-item">
            <div className="cartao-topo">
              <h2>Item selecionado</h2>
            </div>
            {selecionado ? (
              <div className="item-destaque">
                <span className="item-destaque-nome">{selecionado.nome}</span>
                <strong>{formatarNumero(selecionado.saldo)}</strong>
                <span>{selecionado.unidade} em estoque</span>
                <p>
                  Mínimo: {selecionado.minimo} {selecionado.unidade} · Valor:{" "}
                  {formatarMoeda(selecionado.valor_unitario)}
                  {selecionado.saldo <= selecionado.minimo && <em> Abaixo do mínimo.</em>}
                </p>
              </div>
            ) : (
              <p className="texto-cartao">
                Digite ou escolha um item para ver o saldo e o resultado da operação.
              </p>
            )}
          </section>

          <section className="cartao">
            <div className="cartao-topo">
              <h2>Últimas movimentações</h2>
            </div>
            {recentes.length === 0 ? (
              <p className="texto-cartao">Nenhuma movimentação registrada ainda.</p>
            ) : (
              <ul className="lista-movimentos compacta">
                {recentes.map((movimento) => {
                  const positiva =
                    movimento.tipo === "doacao" || movimento.tipo === "ajuste_entrada";
                  return (
                    <li key={movimento.id}>
                      <MarcadorMovimento tipo={movimento.tipo} />
                      <div className="movimento-texto">
                        <strong>
                          {positiva ? "+" : "−"}
                          {movimento.quantidade} {movimento.item_nome}
                        </strong>
                        <span title={formatarDataHora(movimento.criado_em)}>
                          {movimento.usuario_nome} · {tempoRelativo(movimento.criado_em)}
                        </span>
                      </div>
                      <span className="movimento-saldo">{movimento.saldo_apos}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

function rotuloMovimento(tipo: TipoMovimento) {
  const rotulos: Record<TipoMovimento, string> = {
    doacao: "Doação",
    distribuicao: "Distribuição",
    ajuste_entrada: "Ajuste de entrada",
    ajuste_saida: "Ajuste de saída",
  };
  return rotulos[tipo];
}

function traduzirErro(mensagem: string) {
  if (mensagem.includes("permission denied")) {
    return "Sua conta não tem permissão para esta operação.";
  }
  if (mensagem.includes("JWT")) {
    return "Sessão expirada. Saia e entre novamente.";
  }
  return mensagem;
}
