import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { useOrg } from "../org";
import { Icone } from "../components/Icone";
import { plural } from "../lib/format";

export function NovaOrganizacao() {
  const { sair } = useAuth();
  const { organizacoes, criar } = useOrg();
  const navegar = useNavigate();

  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  async function criarOrganizacao(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setCriando(true);

    try {
      await criar(nome);
      navegar("/painel", { replace: true });
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível criar.");
    } finally {
      setCriando(false);
    }
  }

  return (
    <div className="tela-organizacao">
      <header className="tela-organizacao-topo">
        <span className="marca">
          <img src="/logo-solilang.png" alt="soliLang" className="logo-marca" />
          <span className="marca-versao">painel</span>
        </span>
        <button className="link" type="button" onClick={() => void sair()}>
          Sair
        </button>
      </header>

      <main className="cartao cartao-organizacao">
        <h1>Crie sua organização</h1>
        <p className="texto-organizacao">
          O estoque e o histórico ficam separados por organização. Você pode
          criar quantas quiser e trocar pelo menu lateral.
        </p>

        <form className="formulario" onSubmit={criarOrganizacao}>
          <label className="campo">
            <span>Nome da organização</span>
            <input
              id="nome-organizacao"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={80}
              minLength={2}
              required
              autoFocus
              aria-describedby="nome-organizacao-ajuda"
            />
            <small id="nome-organizacao-ajuda">
              Ex.: Organização Exemplo, Instituto Modelo, Grupo Demonstração.
            </small>
          </label>

          {erro && (
            <div className="alerta erro" role="alert">
              <Icone nome="alerta" tamanho={17} />
              <p>{erro}</p>
            </div>
          )}

          <button
            className="botao botao-principal botao-largo"
            type="submit"
            disabled={criando}
          >
            {criando ? "Criando…" : "Criar organização"}
          </button>
        </form>

        {organizacoes.length > 0 && (
          <p className="org-voltar">
            Você já tem {plural(organizacoes.length, "organização", "organizações")}.{" "}
            <Link to="/painel">Voltar ao painel</Link>
          </p>
        )}
      </main>

    </div>
  );
}
