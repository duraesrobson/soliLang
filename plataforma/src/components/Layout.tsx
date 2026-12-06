import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import type { Papel } from "../types";
import { useAuth } from "../auth";
import { useOrg } from "../org";
import { Icone } from "./Icone";

interface ItemNav {
  para: string;
  rotulo: string;
  papeis: Papel[];
}

const TODOS: Papel[] = ["admin", "operador", "leitor"];
const OPERACAO: Papel[] = ["admin", "operador"];

const NAVEGACAO: ItemNav[] = [
  { para: "/painel", rotulo: "Painel", papeis: TODOS },
  { para: "/movimentar", rotulo: "Movimentar", papeis: OPERACAO },
  { para: "/inventario", rotulo: "Inventário", papeis: OPERACAO },
  { para: "/historico", rotulo: "Histórico", papeis: TODOS },
  { para: "/relatorios", rotulo: "Relatórios", papeis: TODOS },
  { para: "/itens", rotulo: "Itens", papeis: ["admin"] },
  { para: "/equipe", rotulo: "Equipe", papeis: ["admin"] },
  { para: "/organizacao", rotulo: "Organização", papeis: ["admin"] },
];

const TITULOS: Record<string, string> = {
  "/painel": "Painel",
  "/movimentar": "Movimentar",
  "/inventario": "Inventário",
  "/historico": "Histórico",
  "/relatorios": "Relatórios",
  "/itens": "Itens",
  "/equipe": "Equipe",
  "/organizacao": "Organização",
};

export function Layout() {
  const { perfil, sair } = useAuth();
  const { organizacoes, organizacao, selecionar } = useOrg();
  const [menuAberto, setMenuAberto] = useState(false);
  const local = useLocation();
  const navegar = useNavigate();

  useEffect(() => {
    setMenuAberto(false);
    document.title = `${TITULOS[local.pathname] ?? "Painel"} · soliLang`;
  }, [local.pathname]);

  useEffect(() => {
    if (!menuAberto) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, [menuAberto]);

  const itensMenu = NAVEGACAO.filter(
    (item) => !organizacao || item.papeis.includes(organizacao.papel)
  );

  async function aoSair() {
    await sair();
    navegar("/login", { replace: true });
  }

  return (
    <div className="app">
      <header className="topo-mobile">
        <button
          className="botao-icone"
          type="button"
          onClick={() => setMenuAberto((aberto) => !aberto)}
          aria-label={menuAberto ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuAberto}
        >
          <Icone nome={menuAberto ? "fechar" : "menu"} tamanho={20} />
        </button>
        <a
          className="marca"
          href="/painel"
          onClick={(e) => {
            e.preventDefault();
            navegar("/painel");
          }}
        >
          <img src="/logo-solilang.png" alt="soliLang" className="logo-topo" />
          <span className="marca-versao">painel</span>
        </a>
      </header>

      <aside className={`lateral ${menuAberto ? "aberta" : ""}`}>
        <a
          className="marca marca-lateral"
          href="/painel"
          onClick={(e) => {
            e.preventDefault();
            navegar("/painel");
          }}
        >
          <img src="/logo-solilang.png" alt="soliLang" className="logo-lateral" />
          <span className="marca-versao">painel</span>
        </a>

        <div className="org-troca">
          <label htmlFor="org-select">Organização</label>
          <select
            id="org-select"
            value={organizacao?.id ?? ""}
            onChange={(e) => selecionar(e.target.value)}
          >
            {organizacoes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </select>
          {organizacao && (
            <span className={`org-papel ${organizacao.papel}`}>
              {rotuloPapel(organizacao.papel)}
            </span>
          )}
          <button
            className="org-nova"
            type="button"
            onClick={() => navegar("/organizacoes/nova")}
          >
            Nova organização
          </button>
        </div>

        <nav className="navegacao" aria-label="Principal">
          {itensMenu.map((item) => (
            <NavLink
              key={item.para}
              to={item.para}
              className={({ isActive }) => `nav-link ${isActive ? "ativo" : ""}`}
            >
              <span>{item.rotulo}</span>
            </NavLink>
          ))}
          <a
            className="nav-link externo"
            href="https://solilang-studio.vercel.app/"
            target="_blank"
            rel="noopener"
          >
            <span>Studio soliLang</span>
            <span className="nav-seta" aria-hidden="true">
              ↗
            </span>
          </a>
        </nav>

        <div className="lateral-rodape">
          <div className="usuario">
            <span className="usuario-avatar" aria-hidden="true">
              {(perfil?.nome || "?").slice(0, 1).toUpperCase()}
            </span>
            <div className="usuario-dados">
              <strong>{perfil?.nome || "Carregando"}</strong>
              <span>{perfil?.email}</span>
            </div>
          </div>
          <button className="sair" type="button" onClick={aoSair}>
            Sair
          </button>
        </div>
      </aside>

      {menuAberto && (
        <button
          className="sobreposicao"
          type="button"
          aria-label="Fechar menu"
          onClick={() => setMenuAberto(false)}
        />
      )}

      <main className="principal">
        <Outlet />
      </main>
    </div>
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
