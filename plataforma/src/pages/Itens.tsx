import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import Papa from "papaparse";
import { useOrg } from "../org";
import { supabase } from "../supabase";
import type { Item, Movimento } from "../types";
import { Cabecalho } from "../components/Cabecalho";
import { Icone } from "../components/Icone";
import { Modal } from "../components/Modal";
import {
  Aviso,
  Carregando,
  EstadoItem,
  MarcadorMovimento,
  Vazio,
} from "../components/Ui";
import { baixarCsv } from "../lib/csv";
import {
  formatarData,
  formatarDataHora,
  formatarMoeda,
  formatarNumero,
  plural,
} from "../lib/format";

const UNIDADES = ["UN", "KG", "L", "CX", "PCT", "FD", "PAR", "DZ"];
const PADRAO_ITEM = /^[A-Z][A-Z0-9_]{1,40}$/;

interface FormItem {
  nome: string;
  codigo: string;
  categoria: string;
  unidade: string;
  minimo: string;
  valor_unitario: string;
  localizacao: string;
  descricao: string;
}

interface LinhaImport {
  nome: string;
  codigo: string | null;
  categoria: string | null;
  unidade: string;
  minimo: number;
  valor_unitario: number;
  localizacao: string | null;
  descricao: string | null;
}

const FORM_VAZIO: FormItem = {
  nome: "",
  codigo: "",
  categoria: "",
  unidade: "UN",
  minimo: "0",
  valor_unitario: "0",
  localizacao: "",
  descricao: "",
};

export function Itens() {
  const { organizacao } = useOrg();
  const orgId = organizacao?.id;

  const [itens, setItens] = useState<Item[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [modal, setModal] = useState<"novo" | "editar" | null>(null);
  const [editando, setEditando] = useState<Item | null>(null);
  const [form, setForm] = useState<FormItem>(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [detalhe, setDetalhe] = useState<Item | null>(null);
  const [movimentosDetalhe, setMovimentosDetalhe] = useState<Movimento[]>([]);
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);
  const [importarAberto, setImportarAberto] = useState(false);
  const [importando, setImportando] = useState(false);
  const [linhasImport, setLinhasImport] = useState<LinhaImport[]>([]);
  const [errosImport, setErrosImport] = useState<string[]>([]);
  const [ignoradosImport, setIgnoradosImport] = useState<string[]>([]);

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
    setModal(null);
    setDetalhe(null);
    setBusca("");
  }, [orgId]);

  useEffect(() => {
    if (!detalhe) {
      setMovimentosDetalhe([]);
      setCarregandoDetalhe(false);
      return;
    }

    let ativo = true;
    setCarregandoDetalhe(true);
    supabase
      .from("movimentos")
      .select("*")
      .eq("item_id", detalhe.id)
      .eq("organizacao_id", detalhe.organizacao_id)
      .order("criado_em", { ascending: false })
      .limit(25)
      .then(({ data }) => {
        if (!ativo) return;
        setMovimentosDetalhe((data ?? []) as Movimento[]);
        setCarregandoDetalhe(false);
      });

    return () => {
      ativo = false;
    };
  }, [detalhe]);

  const categorias = useMemo(
    () =>
      [...new Set(itens.map((item) => item.categoria).filter(Boolean))].sort() as string[],
    [itens]
  );

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return itens;

    return itens.filter((item) =>
      [item.nome, item.codigo, item.categoria, item.localizacao]
        .filter(Boolean)
        .some((valor) => String(valor).toLowerCase().includes(termo))
    );
  }, [busca, itens]);

  function abrirImportacao() {
    setLinhasImport([]);
    setErrosImport([]);
    setIgnoradosImport([]);
    setImportarAberto(true);
  }

  function fecharImportacao() {
    if (importando) return;
    setImportarAberto(false);
    setLinhasImport([]);
    setErrosImport([]);
    setIgnoradosImport([]);
  }

  async function lerCsv(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;

    const texto = await arquivo.text();
    const resultado = Papa.parse<Record<string, string>>(texto, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (cabecalho) =>
        cabecalho
          .replace(/^\ufeff/, "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, "_"),
    });

    const erros: string[] = [];
    const ignorados: string[] = [];
    const linhas: LinhaImport[] = [];
    const nomesArquivo = new Set<string>();
    const codigosArquivo = new Set<string>();
    const nomesExistentes = new Set(itens.map((item) => item.nome));
    const codigosExistentes = new Set(
      itens.map((item) => item.codigo?.toUpperCase()).filter(Boolean)
    );

    for (const [indice, bruto] of resultado.data.entries()) {
      const numero = indice + 2;
      const valor = (...chaves: string[]) =>
        chaves.map((chave) => bruto[chave]).find((item) => item !== undefined && item !== "") ?? "";

      const nome = valor("nome", "item").trim().toUpperCase();
      if (!nome) {
        erros.push(`Linha ${numero}: nome vazio.`);
        continue;
      }
      if (!PADRAO_ITEM.test(nome)) {
        erros.push(`Linha ${numero}: nome "${nome}" inválido.`);
        continue;
      }
      if (nomesExistentes.has(nome)) {
        ignorados.push(`${nome} (já cadastrado)`);
        continue;
      }
      if (nomesArquivo.has(nome)) {
        erros.push(`Linha ${numero}: "${nome}" repetido no arquivo.`);
        continue;
      }

      const codigo = valor("codigo", "sku").trim().toUpperCase() || null;
      if (codigo && codigosExistentes.has(codigo)) {
        erros.push(`Linha ${numero}: código "${codigo}" já existe.`);
        continue;
      }
      if (codigo && codigosArquivo.has(codigo)) {
        erros.push(`Linha ${numero}: código "${codigo}" repetido no arquivo.`);
        continue;
      }

      const minimo = Number(valor("minimo", "min").replace(",", "."));
      if (!Number.isInteger(minimo) || minimo < 0) {
        erros.push(`Linha ${numero}: mínimo inválido.`);
        continue;
      }

      const valorUnitario = Number(
        valor("valor_unitario", "valor").replace(",", ".")
      );
      if (!Number.isFinite(valorUnitario) || valorUnitario < 0) {
        erros.push(`Linha ${numero}: valor unitário inválido.`);
        continue;
      }

      const unidade = valor("unidade").trim().toUpperCase().slice(0, 6) || "UN";
      linhas.push({
        nome,
        codigo,
        categoria: valor("categoria").trim() || null,
        unidade,
        minimo,
        valor_unitario: valorUnitario,
        localizacao: valor("localizacao", "local").trim() || null,
        descricao: valor("descricao").trim() || null,
      });
      nomesArquivo.add(nome);
      if (codigo) codigosArquivo.add(codigo);
    }

    setLinhasImport(linhas);
    setErrosImport(erros);
    setIgnoradosImport(ignorados);
  }

  async function importarCsv() {
    if (!orgId || linhasImport.length === 0) return;
    setImportando(true);

    const { error } = await supabase.from("itens").insert(
      linhasImport.map((linha) => ({
        organizacao_id: orgId,
        ...linha,
      }))
    );

    setImportando(false);
    if (error) {
      setErrosImport([error.message]);
      return;
    }

    setAviso(
      `${plural(linhasImport.length, "item importado", "itens importados")}${
        ignoradosImport.length
          ? `; ${plural(ignoradosImport.length, "ignorado", "ignorados")}`
          : ""
      }.`
    );
    fecharImportacao();
    await carregar();
  }

  function baixarModelo() {
    baixarCsv(
      "modelo-itens-solilang.csv",
      ["nome", "codigo", "categoria", "unidade", "minimo", "valor_unitario", "localizacao", "descricao"],
      [["ARROZ", "ARR-001", "Alimentos", "KG", "10", "4.50", "A1", "Arroz tipo 1"]]
    );
  }

  function abrirNovo() {
    setEditando(null);
    setForm(FORM_VAZIO);
    setErro(null);
    setModal("novo");
  }

  function abrirEditar(item: Item) {
    setEditando(item);
    setForm({
      nome: item.nome,
      codigo: item.codigo ?? "",
      categoria: item.categoria ?? "",
      unidade: item.unidade || "UN",
      minimo: String(item.minimo),
      valor_unitario: String(item.valor_unitario ?? 0),
      localizacao: item.localizacao ?? "",
      descricao: item.descricao ?? "",
    });
    setErro(null);
    setModal("editar");
  }

  function fecharModal() {
    if (salvando) return;
    setModal(null);
    setEditando(null);
    setErro(null);
  }

  function alterar(campo: keyof FormItem, valor: string) {
    setForm((atual) => ({ ...atual, [campo]: valor }));
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);

    if (!orgId) {
      setErro("Selecione uma organização.");
      return;
    }

    const nome = editando ? editando.nome : form.nome.trim().toUpperCase();
    if (!PADRAO_ITEM.test(nome)) {
      setErro("Item inválido. Use maiúsculas, números e _ (ex.: ARROZ).");
      return;
    }

    const minimo = Number(form.minimo);
    if (!Number.isInteger(minimo) || minimo < 0) {
      setErro("O estoque mínimo precisa ser um inteiro maior ou igual a zero.");
      return;
    }

    const valor = Number(form.valor_unitario);
    if (!Number.isFinite(valor) || valor < 0) {
      setErro("O valor unitário não pode ser negativo.");
      return;
    }

    const dados = {
      codigo: form.codigo.trim().toUpperCase() || null,
      categoria: form.categoria.trim() || null,
      unidade: form.unidade,
      minimo,
      valor_unitario: valor,
      localizacao: form.localizacao.trim() || null,
      descricao: form.descricao.trim() || null,
    };

    setSalvando(true);

    const resposta = editando
      ? await supabase
          .from("itens")
          .update(dados)
          .eq("id", editando.id)
          .eq("organizacao_id", editando.organizacao_id)
      : await supabase
          .from("itens")
          .insert({ organizacao_id: orgId, nome, ...dados });

    setSalvando(false);

    if (resposta.error) {
      setErro(
        resposta.error.message.includes("duplicate")
          ? "Já existe um item com esse código nesta organização."
          : resposta.error.message
      );
      return;
    }

    setAviso(editando ? `${nome} atualizado.` : `${nome} cadastrado.`);
    setModal(null);
    setEditando(null);
    await carregar();
  }

  async function excluir(item: Item) {
    if (
      !window.confirm(
        `Excluir ${item.nome}? Só é possível se não houver movimentações.`
      )
    ) {
      return;
    }

    const { error } = await supabase
      .from("itens")
      .delete()
      .eq("id", item.id)
      .eq("organizacao_id", item.organizacao_id);

    if (error) {
      setErro(
        error.message.includes("foreign key")
          ? "Este item tem movimentações e não pode ser excluído."
          : error.message
      );
      return;
    }

    setAviso(`${item.nome} excluído.`);
    await carregar();
  }

  function exportar() {
    const nomeOrg = organizacao?.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    baixarCsv(
      `itens-${nomeOrg}.csv`,
      [
        "Item",
        "Código",
        "Categoria",
        "Unidade",
        "Saldo",
        "Mínimo",
        "Valor unitário",
        "Valor total",
        "Localização",
        "Descrição",
      ],
      itens.map((item) => [
        item.nome,
        item.codigo ?? "",
        item.categoria ?? "",
        item.unidade,
        item.saldo,
        item.minimo,
        item.valor_unitario,
        Number(item.saldo) * Number(item.valor_unitario || 0),
        item.localizacao ?? "",
        item.descricao ?? "",
      ])
    );
  }

  if (!organizacao) return null;

  if (organizacao.papel !== "admin") {
    return (
      <>
        <Cabecalho titulo="Itens" />
        <Vazio
          titulo="Acesso restrito"
          texto="Somente administradores podem cadastrar e editar itens."
         
        />
      </>
    );
  }

  if (carregando) return <Carregando texto="Carregando itens…" />;

  return (
    <>
      <Cabecalho titulo="Itens">
        <button className="botao botao-fantasma" type="button" onClick={exportar} disabled={!itens.length}>
          Exportar CSV
        </button>
        <button className="botao botao-fantasma" type="button" onClick={abrirImportacao}>
          Importar CSV
        </button>
        <button className="botao botao-principal" type="button" onClick={abrirNovo}>
          Novo item
        </button>
      </Cabecalho>

      {aviso && <Aviso texto={aviso} aoFechar={() => setAviso(null)} />}

      {erro && !modal && (
        <div className="alerta erro" role="alert">
          <Icone nome="alerta" tamanho={17} />
          <p>{erro}</p>
        </div>
      )}

      <div className="barra-ferramentas">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome, código, categoria ou local"
          aria-label="Buscar itens"
        />
        <span className="texto-fraco pequeno">
          {filtrados.length} de {plural(itens.length, "item", "itens")}
        </span>
      </div>

      <section className="cartao">
        <div className="cartao-topo">
          <h2>Catálogo</h2>
          <span className="texto-fraco pequeno">Saldo e valor por item</span>
        </div>

        {itens.length === 0 ? (
          <Vazio
            titulo="Nenhum item cadastrado"
            texto="Cadastre o primeiro item ou registre uma doação para começar."
          >
            <button className="botao botao-principal" type="button" onClick={abrirNovo}>
              Cadastrar item
            </button>
          </Vazio>
        ) : filtrados.length === 0 ? (
          <Vazio
            titulo="Nenhum item encontrado"
            texto="Tente outro termo de busca."
          >
            <button className="botao botao-fantasma" type="button" onClick={() => setBusca("")}>
              Limpar busca
            </button>
          </Vazio>
        ) : (
          <div className="tabela-rolagem">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="coluna-unidade">Un.</th>
                  <th className="numero">Saldo</th>
                  <th className="numero coluna-minimo">Mínimo</th>
                  <th className="numero coluna-valor-unit">Valor unit.</th>
                  <th className="numero coluna-total">Total</th>
                  <th>Situação</th>
                  <th className="acoes-coluna coluna-acoes">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <button className="link-item" type="button" onClick={() => setDetalhe(item)}>
                        {item.nome}
                      </button>
                      <span className="item-meta">
                        {[item.codigo, item.categoria, item.localizacao]
                          .filter(Boolean)
                          .join(" · ") || "sem código ou categoria"}
                      </span>
                    </td>
                    <td className="unidade coluna-unidade">{item.unidade}</td>
                    <td className="numero forte">{formatarNumero(item.saldo)}</td>
                    <td className="numero coluna-minimo">{formatarNumero(item.minimo)}</td>
                    <td className="numero coluna-valor-unit">{formatarMoeda(item.valor_unitario)}</td>
                    <td className="numero forte coluna-total">
                      {formatarMoeda(Number(item.saldo) * Number(item.valor_unitario || 0))}
                    </td>
                    <td>
                      <EstadoItem saldo={item.saldo} minimo={item.minimo} />
                    </td>
                    <td className="coluna-acoes">
                      <div className="linha-acoes">
                        <button
                          className="botao botao-mini"
                          type="button"
                          onClick={() => abrirEditar(item)}
                        >
                          Editar
                        </button>
                        <button
                          className="botao botao-mini perigo"
                          type="button"
                          onClick={() => void excluir(item)}
                          aria-label={`Excluir ${item.nome}`}
                        >
                          Excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        titulo={editando ? `Editar ${editando.nome}` : "Novo item"}
        aberto={modal !== null}
        aoFechar={fecharModal}
        largura="640px"
      >
        <form className="formulario" onSubmit={salvar}>
          <div className="form-grade">
            <label className="campo">
              <span>Nome</span>
              <input
                value={form.nome}
                onChange={(e) => alterar("nome", e.target.value.toUpperCase())}
                placeholder="ARROZ"
                disabled={Boolean(editando)}
                required
                autoFocus={!editando}
              />
              {editando && <small>O nome não muda depois do cadastro.</small>}
            </label>

            <label className="campo">
              <span>Código / SKU</span>
              <input
                value={form.codigo}
                onChange={(e) => alterar("codigo", e.target.value.toUpperCase())}
                placeholder="ARR-001"
                autoFocus={Boolean(editando)}
              />
            </label>

            <label className="campo">
              <span>Categoria</span>
              <input
                value={form.categoria}
                onChange={(e) => alterar("categoria", e.target.value)}
                placeholder="Alimentos"
                list="lista-categorias"
              />
              <datalist id="lista-categorias">
                {categorias.map((categoria) => (
                  <option key={categoria} value={categoria} />
                ))}
              </datalist>
            </label>

            <label className="campo">
              <span>Unidade</span>
              <select
                value={form.unidade}
                onChange={(e) => alterar("unidade", e.target.value)}
              >
                {UNIDADES.map((unidade) => (
                  <option key={unidade} value={unidade}>
                    {unidade}
                  </option>
                ))}
              </select>
            </label>

            <label className="campo">
              <span>Estoque mínimo</span>
              <input
                type="number"
                min={0}
                step={1}
                value={form.minimo}
                onChange={(e) => alterar("minimo", e.target.value)}
                required
              />
            </label>

            <label className="campo">
              <span>Valor unitário (R$)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.valor_unitario}
                onChange={(e) => alterar("valor_unitario", e.target.value)}
              />
            </label>

            <label className="campo">
              <span>Localização</span>
              <input
                value={form.localizacao}
                onChange={(e) => alterar("localizacao", e.target.value)}
                placeholder="Prateleira A2"
              />
            </label>

            <label className="campo">
              <span>Descrição</span>
              <input
                value={form.descricao}
                onChange={(e) => alterar("descricao", e.target.value)}
                placeholder="Detalhes do item"
                maxLength={160}
              />
            </label>
          </div>

          {erro && (
            <div className="alerta erro" role="alert">
              <Icone nome="alerta" tamanho={17} />
              <p>{erro}</p>
            </div>
          )}

          <div className="modal-acoes">
            <button className="botao botao-fantasma" type="button" onClick={fecharModal}>
              Cancelar
            </button>
            <button className="botao botao-principal" type="submit" disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar item"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        titulo="Importar itens por CSV"
        aberto={importarAberto}
        aoFechar={fecharImportacao}
        largura="760px"
      >
        <div className="importacao">
          <p className="importacao-ajuda">
            Colunas aceitas: <code>nome</code>, <code>codigo</code>,{" "}
            <code>categoria</code>, <code>unidade</code>, <code>minimo</code>,{" "}
            <code>valor_unitario</code>, <code>localizacao</code>,{" "}
            <code>descricao</code>. O saldo começa em zero.
          </p>

          <div className="importacao-acoes">
            <label className="botao botao-fantasma botao-arquivo">
              Escolher CSV
              <input type="file" accept=".csv,text/csv" onChange={(e) => void lerCsv(e)} />
            </label>
            <button className="botao botao-fantasma" type="button" onClick={baixarModelo}>
              Baixar modelo
            </button>
          </div>

          {errosImport.length > 0 && (
            <div className="alerta erro" role="alert">
              <Icone nome="alerta" tamanho={17} />
              <div>
                <strong>
                  {plural(errosImport.length, "linha com problema", "linhas com problema")}
                </strong>
                <ul className="importacao-erros">
                  {errosImport.slice(0, 8).map((erro) => (
                    <li key={erro}>{erro}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {ignoradosImport.length > 0 && (
            <p className="importacao-ignorados">
              Ignorados por já existirem: {ignoradosImport.join(", ")}.
            </p>
          )}

          {linhasImport.length > 0 && (
            <>
              <p className="importacao-contagem">
                {plural(linhasImport.length, "item pronto", "itens prontos")} para importar
              </p>
              <div className="tabela-rolagem">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Código</th>
                      <th>Categoria</th>
                      <th>Un.</th>
                      <th className="numero">Mínimo</th>
                      <th className="numero">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhasImport.slice(0, 20).map((linha) => (
                      <tr key={linha.nome}>
                        <td className="item-nome">{linha.nome}</td>
                        <td>{linha.codigo || "—"}</td>
                        <td>{linha.categoria || "—"}</td>
                        <td>{linha.unidade}</td>
                        <td className="numero">{linha.minimo}</td>
                        <td className="numero">{formatarMoeda(linha.valor_unitario)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {linhasImport.length > 20 && (
                <p className="texto-fraco pequeno">
                  Exibindo os primeiros 20 de {linhasImport.length} itens.
                </p>
              )}
            </>
          )}

          <div className="modal-acoes">
            <button className="botao botao-fantasma" type="button" onClick={fecharImportacao}>
              Cancelar
            </button>
            <button
              className="botao botao-principal"
              type="button"
              onClick={() => void importarCsv()}
              disabled={importando || linhasImport.length === 0}
            >
              {importando
                ? "Importando…"
                : `Importar ${linhasImport.length || ""} ${
                    linhasImport.length === 1 ? "item" : "itens"
                  }`}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        titulo={detalhe ? `Ficha de ${detalhe.nome}` : "Item"}
        aberto={detalhe !== null}
        aoFechar={() => setDetalhe(null)}
        largura="680px"
      >
        {detalhe && (
          <>
            <div className="ficha-grid">
              <div><span>Código</span><strong>{detalhe.codigo || "—"}</strong></div>
              <div><span>Categoria</span><strong>{detalhe.categoria || "—"}</strong></div>
              <div><span>Unidade</span><strong>{detalhe.unidade}</strong></div>
              <div><span>Localização</span><strong>{detalhe.localizacao || "—"}</strong></div>
              <div><span>Saldo</span><strong>{formatarNumero(detalhe.saldo)} {detalhe.unidade}</strong></div>
              <div><span>Mínimo</span><strong>{formatarNumero(detalhe.minimo)} {detalhe.unidade}</strong></div>
              <div><span>Valor unitário</span><strong>{formatarMoeda(detalhe.valor_unitario)}</strong></div>
              <div><span>Valor em estoque</span><strong>{formatarMoeda(detalhe.saldo * Number(detalhe.valor_unitario || 0))}</strong></div>
            </div>

            {detalhe.descricao && <p className="ficha-descricao">{detalhe.descricao}</p>}

            <h3 className="ficha-subtitulo">Últimas movimentações</h3>
            {carregandoDetalhe ? (
              <p className="texto-cartao">Carregando movimentações…</p>
            ) : movimentosDetalhe.length === 0 ? (
              <p className="texto-cartao">Nenhuma movimentação para este item.</p>
            ) : (
              <ul className="lista-movimentos compacta">
                {movimentosDetalhe.map((movimento) => (
                  <li key={movimento.id}>
                    <MarcadorMovimento tipo={movimento.tipo} />
                    <div className="movimento-texto">
                      <strong>
                        {movimento.tipo === "doacao" || movimento.tipo === "ajuste_entrada" ? "+" : "−"}
                        {formatarNumero(movimento.quantidade)} {movimento.item_nome}
                      </strong>
                      <span title={formatarDataHora(movimento.criado_em)}>
                        {movimento.usuario_nome} · {formatarData(movimento.criado_em)}
                      </span>
                    </div>
                    <span className="movimento-saldo">{formatarNumero(movimento.saldo_apos)}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="modal-acoes">
              <button
                className="botao botao-perigo"
                type="button"
                onClick={() => {
                  const item = detalhe;
                  setDetalhe(null);
                  void excluir(item);
                }}
              >
                Excluir item
              </button>
              <button
                className="botao botao-fantasma"
                type="button"
                onClick={() => {
                  setDetalhe(null);
                  abrirEditar(detalhe);
                }}
              >
                Editar item
              </button>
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
