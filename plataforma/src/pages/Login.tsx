import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { supabase } from "../supabase";
import { Icone } from "../components/Icone";
import { Carregando } from "../components/Ui";

type Modo = "entrar" | "criar";

export function Login() {
  const { sessao, carregando, entrar, cadastrar } = useAuth();
  const navegar = useNavigate();

  const [modo, setModo] = useState<Modo>("entrar");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recuperando, setRecuperando] = useState(false);

  if (carregando) {
    return (
      <div className="tela-cheia">
        <Carregando texto="Verificando sessão…" />
      </div>
    );
  }

  if (sessao) return <Navigate to="/painel" replace />;

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);

    try {
      if (modo === "entrar") {
        await entrar(email, senha);
      } else {
        if (nome.trim().length < 2) {
          throw new Error("Informe seu nome.");
        }
        await cadastrar(nome, email, senha);
      }
      navegar("/painel", { replace: true });
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível entrar.");
    } finally {
      setEnviando(false);
    }
  }

  function trocarModo(novo: Modo) {
    setModo(novo);
    setErro(null);
    setAviso(null);
  }

  async function recuperarSenha() {
    setErro(null);
    setAviso(null);

    if (!email.trim()) {
      setErro("Informe o e-mail da conta para receber o link.");
      return;
    }

    setRecuperando(true);
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo: `${window.location.origin}/redefinir` }
    );
    setRecuperando(false);

    if (error) {
      setErro(error.message);
      return;
    }

    setAviso(
      "Se este e-mail tiver uma conta, enviamos um link para redefinir a senha. Confira também a caixa de spam."
    );
  }

  return (
    <div className="login">
      <aside className="login-marca">
        <a className="marca marca-login" href="/login">
          <img src="/logo-solilang.png" alt="soliLang" className="logo-login" />
          <span className="marca-versao">painel</span>
        </a>

        <div className="login-discurso">
          <p className="olho">Estoque de doações</p>
          <h1>
            O estoque das doações,
            <br />
            <em>fora do caderno.</em>
          </h1>
          <p>
            Registre entradas e distribuições, acompanhe o saldo em tempo real e
            gere relatórios com histórico de quem movimentou cada item.
          </p>
          <ul className="login-lista">
            <li>
              <Icone nome="check" tamanho={17} /> Uma conta, várias organizações
              isoladas
            </li>
            <li>
              <Icone nome="check" tamanho={17} /> Validação atômica: o saldo nunca
              fica negativo
            </li>
            <li>
              <Icone nome="check" tamanho={17} /> Histórico e relatórios para a
              prestação de contas
            </li>
          </ul>
        </div>

        <p className="login-rodape">
          Tema Integrador VIII · Projeto de Linguagens · UNIG
        </p>
      </aside>

      <main className="login-painel">
        <div className="login-caixa">
          <a className="marca login-mobile-marca" href="/login">
            <img src="/logo-solilang.png" alt="soliLang" className="logo-marca" />
            <span className="marca-versao">painel</span>
          </a>

          <div className="login-abas" role="tablist" aria-label="Acesso">
            <button
              type="button"
              role="tab"
              aria-selected={modo === "entrar"}
              className={modo === "entrar" ? "ativa" : ""}
              onClick={() => trocarModo("entrar")}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modo === "criar"}
              className={modo === "criar" ? "ativa" : ""}
              onClick={() => trocarModo("criar")}
            >
              Criar conta
            </button>
          </div>

          <h2>{modo === "entrar" ? "Bem-vindo de volta" : "Criar sua conta"}</h2>
          <p className="login-sub">
            {modo === "entrar"
              ? "Use o e-mail e a senha cadastrados."
              : "Depois de criar a conta, você cria a sua organização."}
          </p>

          <form onSubmit={aoEnviar} className="formulario">
            {modo === "criar" && (
              <label className="campo">
                <span>Nome</span>
                <input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Como você quer ser chamado"
                  autoComplete="name"
                  required
                  minLength={2}
                />
              </label>
            )}

            <label className="campo">
              <span>E-mail</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                autoComplete="email"
                required
              />
            </label>

            <label className="campo">
              <span>Senha</span>
              <input
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Mínimo de 6 caracteres"
                autoComplete={modo === "entrar" ? "current-password" : "new-password"}
                required
                minLength={6}
              />
            </label>

            {modo === "entrar" && (
              <button
                className="login-recuperar"
                type="button"
                onClick={() => void recuperarSenha()}
                disabled={recuperando}
              >
                {recuperando ? "Enviando link…" : "Esqueci minha senha"}
              </button>
            )}

            {aviso && (
              <div className="alerta informacao" role="status">
                <Icone nome="check" tamanho={17} />
                <p>{aviso}</p>
              </div>
            )}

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
              {enviando
                ? "Aguarde…"
                : modo === "entrar"
                  ? "Entrar na plataforma"
                  : "Criar conta e entrar"}
            </button>
          </form>

          <p className="login-nota">
            Ao usar a plataforma, os registros ficam vinculados à sua conta para
            auditoria do estoque.
          </p>
        </div>
      </main>
    </div>
  );
}
