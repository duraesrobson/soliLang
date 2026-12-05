import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { supabase } from "../supabase";
import { Icone } from "../components/Icone";
import { Carregando } from "../components/Ui";

export function RedefinirSenha() {
  const { sessao, carregando } = useAuth();
  const navegar = useNavigate();

  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);

  if (carregando) {
    return (
      <div className="tela-cheia">
        <Carregando texto="Verificando o link…" />
      </div>
    );
  }

  if (!sessao) {
    return (
      <div className="tela-organizacao">
        <header className="tela-organizacao-topo">
          <span className="marca">
            <img src="/logo-solilang.png" alt="soliLang" className="logo-marca" />
            <span className="marca-versao">painel</span>
          </span>
          <Link className="link" to="/login">
            Entrar
          </Link>
        </header>

        <main className="cartao cartao-organizacao">
          <h1>Link inválido ou expirado</h1>
          <p className="texto-organizacao">
            Peça um novo link na tela de entrada. O link de recuperação vale por
            tempo limitado e só pode ser usado uma vez.
          </p>
          <Link className="botao botao-principal" to="/login">
            Voltar ao login
          </Link>
        </main>
      </div>
    );
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);

    if (senha.length < 6) {
      setErro("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (senha !== confirma) {
      setErro("As duas senhas não conferem.");
      return;
    }

    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);

    if (error) {
      setErro(error.message);
      return;
    }

    setOk(true);
  }

  return (
    <div className="tela-organizacao">
      <header className="tela-organizacao-topo">
        <span className="marca">
          <img src="/logo-solilang.png" alt="soliLang" className="logo-marca" />
          <span className="marca-versao">painel</span>
        </span>
        <Link className="link" to="/login">
          Voltar ao login
        </Link>
      </header>

      <main className="cartao cartao-organizacao">
        <h1>Definir nova senha</h1>
        <p className="texto-organizacao">
          Escolha uma senha nova para a conta {sessao.user.email ?? ""}.
        </p>

        {ok ? (
          <div className="formulario">
            <div className="alerta informacao" role="status">
              <Icone nome="check" tamanho={18} />
              <p>Senha atualizada. Você já pode entrar com a nova senha.</p>
            </div>
            <button
              className="botao botao-principal botao-largo"
              type="button"
              onClick={() => navegar("/painel", { replace: true })}
            >
              Ir para o painel
            </button>
          </div>
        ) : (
          <form className="formulario" onSubmit={salvar}>
            <label className="campo">
              <span>Nova senha</span>
              <input
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Mínimo de 6 caracteres"
                autoComplete="new-password"
                minLength={6}
                required
                autoFocus
              />
            </label>

            <label className="campo">
              <span>Confirmar senha</span>
              <input
                type="password"
                value={confirma}
                onChange={(e) => setConfirma(e.target.value)}
                placeholder="Repita a nova senha"
                autoComplete="new-password"
                minLength={6}
                required
              />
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
              disabled={enviando}
            >
              {enviando ? "Salvando…" : "Salvar nova senha"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
