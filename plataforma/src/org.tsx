import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./auth";
import { supabase } from "./supabase";
import type { Organizacao } from "./types";

const CHAVE = "solilang:organizacao";

interface ValorOrg {
  organizacoes: Organizacao[];
  organizacao: Organizacao | null;
  carregando: boolean;
  erro: string | null;
  selecionar: (id: string) => void;
  recarregar: () => Promise<Organizacao[]>;
  criar: (nome: string) => Promise<Organizacao>;
  renomear: (nome: string) => Promise<void>;
  excluir: () => Promise<void>;
}

const Contexto = createContext<ValorOrg | null>(null);

export function OrgProvider({ children }: { children: ReactNode }) {
  const { sessao, carregando: authCarregando } = useAuth();
  const [organizacoes, setOrganizacoes] = useState<Organizacao[]>([]);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(() =>
    localStorage.getItem(CHAVE)
  );
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const organizacao =
    organizacoes.find((item) => item.id === selecionadaId) ??
    organizacoes[0] ??
    null;

  const carregar = useCallback(async () => {
    if (authCarregando) return [];

    if (!sessao) {
      setOrganizacoes([]);
      setCarregando(false);
      return [];
    }

    setCarregando(true);
    const { data, error } = await supabase
      .from("organizacoes")
      .select("*")
      .order("criado_em");

    if (error) {
      setErro(error.message);
      setCarregando(false);
      return [];
    }

    const lista = (data ?? []) as Organizacao[];
    setOrganizacoes(lista);
    setErro(null);
    setCarregando(false);
    return lista;
  }, [authCarregando, sessao]);

  useEffect(() => {
    if (authCarregando) return;
    void carregar();
  }, [authCarregando, carregar]);

  useEffect(() => {
    if (authCarregando || carregando) return;

    if (organizacao && organizacao.id !== selecionadaId) {
      setSelecionadaId(organizacao.id);
      localStorage.setItem(CHAVE, organizacao.id);
    }
    if (!organizacao && selecionadaId) {
      setSelecionadaId(null);
      localStorage.removeItem(CHAVE);
    }
  }, [authCarregando, carregando, organizacao, selecionadaId]);

  const selecionar = useCallback(
    (id: string) => {
      if (!organizacoes.some((item) => item.id === id)) return;
      setSelecionadaId(id);
      localStorage.setItem(CHAVE, id);
    },
    [organizacoes]
  );

  const criar = useCallback(
    async (nome: string) => {
      if (!sessao) throw new Error("Sessão expirada. Entre novamente.");

      const limpo = nome.trim();
      if (limpo.length < 2) throw new Error("Informe o nome da organização.");

      const { data, error } = await supabase
        .from("organizacoes")
        .insert({ nome: limpo, dono_id: sessao.user.id })
        .select()
        .single();

      if (error) {
        throw new Error(
          error.message.includes("duplicate")
            ? "Você já tem uma organização com esse nome."
            : error.message
        );
      }

      const nova = data as Organizacao;
      await carregar();
      setSelecionadaId(nova.id);
      localStorage.setItem(CHAVE, nova.id);
      return nova;
    },
    [carregar, sessao]
  );

  const renomear = useCallback(
    async (nome: string) => {
      if (!organizacao) throw new Error("Nenhuma organização selecionada.");
      const limpo = nome.trim();
      if (limpo.length < 2) throw new Error("Informe o nome da organização.");

      const { error } = await supabase
        .from("organizacoes")
        .update({ nome: limpo })
        .eq("id", organizacao.id);

      if (error) {
        throw new Error(
          error.message.includes("duplicate")
            ? "Você já tem uma organização com esse nome."
            : error.message
        );
      }
      await carregar();
    },
    [carregar, organizacao]
  );

  const excluir = useCallback(async () => {
    if (!organizacao) throw new Error("Nenhuma organização selecionada.");

    const { error } = await supabase
      .from("organizacoes")
      .delete()
      .eq("id", organizacao.id);

    if (error) throw new Error(error.message);

    localStorage.removeItem(CHAVE);
    setSelecionadaId(null);
    await carregar();
  }, [carregar, organizacao]);

  const valor = useMemo(
    () => ({
      organizacoes,
      organizacao,
      carregando,
      erro,
      selecionar,
      recarregar: carregar,
      criar,
      renomear,
      excluir,
    }),
    [organizacoes, organizacao, carregando, erro, selecionar, carregar, criar, renomear, excluir]
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useOrg() {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useOrg precisa estar dentro de OrgProvider");
  return valor;
}
