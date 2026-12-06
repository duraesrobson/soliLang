import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useOrg } from "../org";
import { supabase } from "../supabase";
import { Cabecalho } from "../components/Cabecalho";
import { Icone } from "../components/Icone";
import { Aviso, Vazio } from "../components/Ui";
import { formatarData, formatarMoeda } from "../lib/format";

export function Organizacao() {
  const { organizacao, organizacoes, renomear, excluir, selecionar } = useOrg();
  const navegar = useNavigate();
  const orgId = organizacao?.id;

  const [nome, setNome] = useState(organizacao?.nome ?? "");
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [resumo, setResumo] = useState({ itens: 0, movimentos: 0, valor: 0 });
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    setNome(organizacao?.nome ?? "");
  }, [organizacao?.id, organizacao?.nome]);

  useEffect(() => {
    if (!orgId) return;
    let ativo = true;

    Promise.all([
      supabase
        .from("itens")
        .select("saldo,valor_unitario")
        .eq("organizacao_id", orgId),
      supabase
        .from("movimentos")
        .select("id", { count: "exact", head: true })
        .eq("organizacao_id", orgId),
    ]).then(([itens, movimentos]) => {
      if (!ativo) return;
      const lista = (itens.data ?? []) as { saldo: number; valor_unitario: number }[];
      setResumo({
        itens: lista.length,
        movimentos: movimentos.count ?? 0,
        valor: lista.reduce(
          (total, item) => total + item.saldo * Number(item.valor_unitario || 0),
          0
        ),
      });
    });

    return () => {
      ativo = false;
    };
  }, [orgId]);

  if (!organizacao) return null;

  if (organizacao.papel !== "admin") {
    return (
      <>
        <Cabecalho titulo="Organização" />
        <Vazio
          titulo="Acesso restrito"
          texto="Somente administradores podem alterar os dados da organização."
         
        />
      </>
    );
  }

  const alterado = nome.trim() !== organizacao.nome;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setAviso(null);
    setSalvando(true);

    try {
      await renomear(nome);
      setAviso("Nome da organização atualizado.");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function exportarDados() {
    if (!organizacao) return;
    setExportando(true);

    const [itens, movimentos] = await Promise.all([
      supabase.from("itens").select("*").eq("organizacao_id", organizacao.id).order("nome"),
      supabase
        .from("movimentos")
        .select("*")
        .eq("organizacao_id", organizacao.id)
        .order("criado_em"),
    ]);

    const conteudo = {
      exportado_em: new Date().toISOString(),
      organizacao,
      itens: itens.data ?? [],
      movimentos: movimentos.data ?? [],
    };

    const blob = new Blob([JSON.stringify(conteudo, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `solilang-${organizacao.nome
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExportando(false);
  }

  async function excluirOrganizacao() {
    if (!organizacao) return;

    const confirmacao = window.confirm(
      `Excluir "${organizacao.nome}"? Todos os itens, movimentos e relatórios desta organização serão apagados. Esta ação não pode ser desfeita.`
    );
    if (!confirmacao) return;

    setErro(null);
    setExcluindo(true);

    try {
      await excluir();
      navegar("/painel", { replace: true });
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível excluir.");
      setExcluindo(false);
    }
  }

  return (
    <>
      <Cabecalho titulo="Organização">
        <Link className="botao botao-fantasma" to="/organizacoes/nova">
          Nova organização
        </Link>
      </Cabecalho>

      {aviso && <Aviso texto={aviso} aoFechar={() => setAviso(null)} />}

      {erro && (
        <div className="alerta erro" role="alert">
          <Icone nome="alerta" tamanho={17} />
          <p>{erro}</p>
        </div>
      )}

      <div className="grade-organizacao">
        <section className="cartao">
          <div className="cartao-topo">
            <h2>Identificação</h2>
          </div>
          <form className="formulario formulario-organizacao" onSubmit={salvar}>
            <label className="campo">
              <span>Nome da organização</span>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                maxLength={80}
                minLength={2}
                required
              />
            </label>
            <div className="org-resumo">
              <span>Criada em {formatarData(organizacao.criado_em)}</span>
            </div>
            <button
              className="botao botao-principal"
              type="submit"
              disabled={!alterado || salvando}
            >
              {salvando ? "Salvando…" : "Salvar nome"}
            </button>
          </form>
        </section>

        <section className="cartao">
          <div className="cartao-topo">
            <h2>Suas organizações</h2>
            <span className="texto-fraco pequeno">{organizacoes.length}</span>
          </div>
          <ul className="org-lista">
            {organizacoes.map((item) => (
              <li key={item.id} className={item.id === organizacao.id ? "atual" : ""}>
                <div>
                  <strong>{item.nome}</strong>
                  <span>Desde {formatarData(item.criado_em)}</span>
                </div>
                {item.id === organizacao.id ? (
                  <span className="org-atual">em uso</span>
                ) : (
                  <button
                    className="botao botao-mini"
                    type="button"
                    onClick={() => selecionar(item.id)}
                  >
                    Trocar
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="cartao">
        <div className="cartao-topo">
          <h2>Dados da organização</h2>
        </div>
        <div className="org-dados">
          <div>
            <span>Itens</span>
            <strong>{resumo.itens}</strong>
          </div>
          <div>
            <span>Movimentações</span>
            <strong>{resumo.movimentos}</strong>
          </div>
          <div>
            <span>Valor em estoque</span>
            <strong>{formatarMoeda(resumo.valor)}</strong>
          </div>
          <button
            className="botao botao-fantasma"
            type="button"
            onClick={() => void exportarDados()}
            disabled={exportando}
          >
            {exportando ? "Exportando…" : "Exportar dados (JSON)"}
          </button>
        </div>
      </section>

      <section className="cartao zona-perigo">
        <div className="cartao-topo">
          <h2>Zona de risco</h2>
        </div>
        <div className="zona-perigo-corpo">
          <div>
            <strong>Excluir esta organização</strong>
            <p>
              Apaga permanentemente os itens, os movimentos e os relatórios de{" "}
              {organizacao.nome}. As outras organizações continuam intactas.
            </p>
          </div>
          <button
            className="botao botao-perigo"
            type="button"
            onClick={() => void excluirOrganizacao()}
            disabled={excluindo}
          >
            {excluindo ? "Excluindo…" : "Excluir organização"}
          </button>
        </div>
      </section>
    </>
  );
}
