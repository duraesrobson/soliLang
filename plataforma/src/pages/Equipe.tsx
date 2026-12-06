import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { useOrg } from "../org";
import { supabase } from "../supabase";
import type { Membro, Papel } from "../types";
import { Cabecalho } from "../components/Cabecalho";
import { Icone } from "../components/Icone";
import { Aviso, Carregando, Vazio } from "../components/Ui";
import { formatarData } from "../lib/format";

const PAPEIS: Papel[] = ["admin", "operador", "leitor"];

export function Equipe() {
  const { sessao } = useAuth();
  const { organizacao } = useOrg();
  const orgId = organizacao?.id;

  const [membros, setMembros] = useState<Membro[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<Papel>("operador");
  const [adicionando, setAdicionando] = useState(false);
  const [salvandoId, setSalvandoId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!orgId) {
      setCarregando(false);
      return;
    }

    const { data, error } = await supabase.rpc("listar_membros", {
      p_organizacao: orgId,
    });

    if (error) setErro(error.message);
    else setMembros((data ?? []) as Membro[]);
    setCarregando(false);
  }, [orgId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    setEmail("");
    setPapel("operador");
    setErro(null);
    setAviso(null);
  }, [orgId]);

  async function adicionar(evento: FormEvent) {
    evento.preventDefault();
    if (!orgId) return;
    setErro(null);
    setAviso(null);

    if (!email.trim()) {
      setErro("Informe o e-mail da pessoa.");
      return;
    }

    setAdicionando(true);
    const { error } = await supabase.rpc("adicionar_membro", {
      p_organizacao: orgId,
      p_email: email.trim().toLowerCase(),
      p_papel: papel,
    });
    setAdicionando(false);

    if (error) {
      setErro(
        error.message.includes("Nenhuma conta")
          ? "Não existe conta com esse e-mail. Peça para a pessoa criar a conta primeiro."
          : error.message
      );
      return;
    }

    setAviso(`${email.trim().toLowerCase()} entrou na equipe.`);
    setEmail("");
    setPapel("operador");
    await carregar();
  }

  async function alterarPapel(membro: Membro, novo: Papel) {
    if (!orgId) return;
    setErro(null);
    setSalvandoId(membro.usuario_id);

    const { error } = await supabase.rpc("atualizar_papel", {
      p_organizacao: orgId,
      p_usuario: membro.usuario_id,
      p_papel: novo,
    });

    setSalvandoId(null);
    if (error) {
      setErro(error.message);
      return;
    }
    setAviso(`Papel de ${membro.nome} atualizado.`);
    await carregar();
  }

  async function remover(membro: Membro) {
    if (!orgId) return;
    if (
      !window.confirm(
        `Remover ${membro.nome} da organização? O histórico continua registrado.`
      )
    ) {
      return;
    }

    setErro(null);
    setSalvandoId(membro.usuario_id);
    const { error } = await supabase.rpc("remover_membro", {
      p_organizacao: orgId,
      p_usuario: membro.usuario_id,
    });
    setSalvandoId(null);

    if (error) {
      setErro(error.message);
      return;
    }
    setAviso(`${membro.nome} foi removido da equipe.`);
    await carregar();
  }

  if (!organizacao) return null;

  if (organizacao.papel !== "admin") {
    return (
      <>
        <Cabecalho titulo="Equipe" />
        <Vazio
          titulo="Acesso restrito"
          texto="Somente administradores da organização podem gerenciar a equipe."
         
        />
      </>
    );
  }

  if (carregando) return <Carregando texto="Carregando equipe…" />;

  return (
    <>
      <Cabecalho titulo="Equipe">
        <Link className="botao botao-fantasma" to="/organizacao">
          Dados da organização
        </Link>
      </Cabecalho>

      {aviso && <Aviso texto={aviso} aoFechar={() => setAviso(null)} />}

      {erro && (
        <div className="alerta erro" role="alert">
          <Icone nome="alerta" tamanho={17} />
          <p>{erro}</p>
        </div>
      )}

      <form className="cartao filtros equipe-form" onSubmit={adicionar}>
        <label className="campo campo-busca">
          <span>Adicionar por e-mail</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="pessoa@exemplo.com"
            required
          />
        </label>

        <label className="campo">
          <span>Papel</span>
          <select value={papel} onChange={(e) => setPapel(e.target.value as Papel)}>
            <option value="operador">Operador</option>
            <option value="leitor">Leitor</option>
            <option value="admin">Administrador</option>
          </select>
        </label>

        <div className="filtros-acoes">
          <button className="botao botao-principal" type="submit" disabled={adicionando}>
            <Icone nome="mais" tamanho={15} />
            {adicionando ? "Adicionando…" : "Adicionar à equipe"}
          </button>
        </div>
      </form>

      <div className="alerta informacao">
        <Icone nome="usuarios" tamanho={18} />
        <p>
          A pessoa precisa ter uma conta criada em <code>/login</code>. Depois
          de adicionada, ela vê esta organização no seletor e precisa recarregar
          a página para atualizar o acesso.
        </p>
      </div>

      <section className="cartao">
        <div className="cartao-topo">
          <h2>{membros.length} membro(s)</h2>
          <span className="texto-fraco pequeno">papéis e permissões</span>
        </div>

        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Pessoa</th>
                <th>E-mail</th>
                <th>Desde</th>
                <th>Papel</th>
                <th className="acoes-coluna">Ações</th>
              </tr>
            </thead>
            <tbody>
              {membros.map((membro) => {
                const eu = membro.usuario_id === sessao?.user.id;
                const salvando = salvandoId === membro.usuario_id;

                return (
                  <tr key={membro.usuario_id}>
                    <td className="item-nome">
                      {membro.nome}
                      {eu && <span className="voce">você</span>}
                    </td>
                    <td>{membro.email}</td>
                    <td>{formatarData(membro.criado_em)}</td>
                    <td>
                      <select
                        className="select-papel"
                        value={membro.papel}
                        disabled={eu || salvando}
                        onChange={(e) =>
                          void alterarPapel(membro, e.target.value as Papel)
                        }
                        aria-label={`Papel de ${membro.nome}`}
                      >
                        {PAPEIS.map((valor) => (
                          <option key={valor} value={valor}>
                            {rotuloPapel(valor)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button
                        className="botao botao-mini perigo"
                        type="button"
                        onClick={() => void remover(membro)}
                        disabled={eu || salvando}
                      >
                        {salvando ? "…" : "Remover"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="nota-relatorio">
          Você não pode alterar o próprio papel nem se remover. A organização
          sempre mantém pelo menos um administrador.
        </p>
      </section>
    </>
  );
}

function rotuloPapel(papel: Papel) {
  const rotulos: Record<Papel, string> = {
    admin: "Administrador",
    operador: "Operador",
    leitor: "Leitor",
  };
  return rotulos[papel];
}
