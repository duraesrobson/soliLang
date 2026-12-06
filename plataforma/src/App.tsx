import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import { OrgProvider, useOrg } from "./org";
import { Layout } from "./components/Layout";
import { Carregando } from "./components/Ui";
import { Login } from "./pages/Login";
import { RedefinirSenha } from "./pages/RedefinirSenha";
import { NovaOrganizacao } from "./pages/NovaOrganizacao";
import { Painel } from "./pages/Painel";
import { Movimentar } from "./pages/Movimentar";
import { Historico } from "./pages/Historico";
import { Inventario } from "./pages/Inventario";
import { Relatorios } from "./pages/Relatorios";
import { Itens } from "./pages/Itens";
import { Equipe } from "./pages/Equipe";
import { Organizacao } from "./pages/Organizacao";

function Protegida() {
  const { sessao, perfil, carregando, sair } = useAuth();

  if (carregando) {
    return (
      <TelaCheia>
        <Carregando texto="Abrindo a plataforma…" />
      </TelaCheia>
    );
  }

  if (!sessao) return <Navigate to="/login" replace />;

  if (!perfil) {
    return (
      <TelaCheia>
        <div className="cartao aviso-perfil">
          <h2>Perfil não encontrado</h2>
          <p>
            Sua conta existe, mas o perfil ainda não foi criado. Saia e entre
            novamente; se continuar, tente mais tarde.
          </p>
          <button className="botao botao-principal" type="button" onClick={() => void sair()}>
            Sair
          </button>
        </div>
      </TelaCheia>
    );
  }

  return <Outlet />;
}

function ComOrganizacao() {
  const { organizacao, carregando } = useOrg();

  if (carregando) {
    return (
      <TelaCheia>
        <Carregando texto="Carregando organizações…" />
      </TelaCheia>
    );
  }

  if (!organizacao) return <Navigate to="/organizacoes/nova" replace />;

  return <Outlet />;
}

function TelaCheia({ children }: { children: ReactNode }) {
  return <div className="tela-cheia">{children}</div>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <OrgProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/redefinir" element={<RedefinirSenha />} />
            <Route element={<Protegida />}>
              <Route path="/organizacoes/nova" element={<NovaOrganizacao />} />
              <Route element={<ComOrganizacao />}>
                <Route element={<Layout />}>
                  <Route index element={<Navigate to="/painel" replace />} />
                  <Route path="/painel" element={<Painel />} />
                  <Route path="/movimentar" element={<Movimentar />} />
              <Route path="/inventario" element={<Inventario />} />
                  <Route path="/historico" element={<Historico />} />
                  <Route path="/relatorios" element={<Relatorios />} />
                  <Route path="/itens" element={<Itens />} />
              <Route path="/equipe" element={<Equipe />} />
                  <Route path="/organizacao" element={<Organizacao />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </OrgProvider>
      </BrowserRouter>
    </AuthProvider>
  );
}

