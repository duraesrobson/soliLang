import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { configurado } from "./supabase";
import "./styles.css";

const raiz = document.getElementById("root")!;

if (!configurado) {
  raiz.innerHTML = `
    <div class="tela-cheia">
      <div class="cartao config-faltando">
        <h1>Configuração pendente</h1>
        <p>Defina <code>VITE_SUPABASE_URL</code> e
        <code>VITE_SUPABASE_ANON_KEY</code> no ambiente de build.</p>
        <p>Localmente, crie <code>plataforma/.env.local</code>. Na Vercel,
        configure as variáveis em Project Settings → Environment Variables.</p>
      </div>
    </div>
  `;
} else {
  createRoot(raiz).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
