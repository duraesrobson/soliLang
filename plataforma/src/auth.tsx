import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase, configurado } from "./supabase";
import type { Perfil } from "./types";

interface ValorAuth {
  sessao: Session | null;
  perfil: Perfil | null;
  carregando: boolean;
  entrar: (email: string, senha: string) => Promise<void>;
  cadastrar: (nome: string, email: string, senha: string) => Promise<void>;
  sair: () => Promise<void>;
  recarregarPerfil: () => Promise<void>;
}

const Contexto = createContext<ValorAuth | null>(null);

async function buscarPerfil(usuario: User): Promise<Perfil | null> {
  for (let tentativa = 0; tentativa < 3; tentativa += 1) {
    const { data } = await supabase
      .from("perfis")
      .select("*")
      .eq("id", usuario.id)
      .maybeSingle();

    if (data) return data as Perfil;
    await new Promise((resolver) => setTimeout(resolver, 400));
  }

  // contas criadas antes da trigger (ou após uma migração) se recuperam sozinhas
  const nomeMeta = usuario.user_metadata?.nome;
  const nome =
    typeof nomeMeta === "string" && nomeMeta.trim()
      ? nomeMeta.trim()
      : (usuario.email?.split("@")[0] ?? "Operador");

  const { data: criado } = await supabase
    .from("perfis")
    .insert({ id: usuario.id, nome, email: usuario.email ?? "" })
    .select()
    .single();

  if (criado) return criado as Perfil;

  const { data: existente } = await supabase
    .from("perfis")
    .select("*")
    .eq("id", usuario.id)
    .maybeSingle();

  return (existente as Perfil | null) ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (!configurado) {
      setCarregando(false);
      return;
    }

    let ativo = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!ativo) return;
      setSessao(data.session);
      setPerfil(data.session ? await buscarPerfil(data.session.user) : null);
      setCarregando(false);
    });

    const { data } = supabase.auth.onAuthStateChange(async (_evento, atual) => {
      if (!ativo) return;
      setSessao(atual);
      setPerfil(atual ? await buscarPerfil(atual.user) : null);
      setCarregando(false);
    });

    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const entrar = useCallback(async (email: string, senha: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: senha,
    });
    if (error) throw new Error(traduzirErro(error.message));
  }, []);

  const cadastrar = useCallback(
    async (nome: string, email: string, senha: string) => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password: senha,
        options: { data: { nome: nome.trim() } },
      });
      if (error) throw new Error(traduzirErro(error.message));
      if (!data.session) {
        throw new Error(
          "Conta criada, mas a confirmação de e-mail está ativa. Confirme pelo e-mail para entrar."
        );
      }
    },
    []
  );

  const sair = useCallback(async () => {
    await supabase.auth.signOut();
    setSessao(null);
    setPerfil(null);
  }, []);

  const recarregarPerfil = useCallback(async () => {
    if (!sessao) return;
    setPerfil(await buscarPerfil(sessao.user));
  }, [sessao]);

  const valor = useMemo(
    () => ({ sessao, perfil, carregando, entrar, cadastrar, sair, recarregarPerfil }),
    [sessao, perfil, carregando, entrar, cadastrar, sair, recarregarPerfil]
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAuth() {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useAuth precisa estar dentro de AuthProvider");
  return valor;
}

function traduzirErro(mensagem: string) {
  const mapa: Record<string, string> = {
    "Invalid login credentials": "E-mail ou senha inválidos.",
    "Email not confirmed": "Confirme o e-mail antes de entrar.",
    "User already registered": "Este e-mail já tem uma conta. Entre com ela.",
    "Password should be at least 6 characters":
      "A senha precisa ter pelo menos 6 caracteres.",
    "Signups not allowed for this instance":
      "O cadastro está desativado no projeto. Fale com o administrador.",
  };
  return mapa[mensagem] ?? mensagem;
}
