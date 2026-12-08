"use client";

/** Sair, na página inicial (que não tem a barra do topo). */
import { useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function BotaoSairInicio() {
  const [saindo, setSaindo] = useState(false);
  return (
    <button type="button" className="landing-sair" disabled={saindo}
      onClick={async () => {
        setSaindo(true);
        await getSupabaseBrowserClient().auth.signOut().catch(() => undefined);
        window.location.href = "/";
      }}>
      {saindo ? "Saindo…" : "Sair"}
    </button>
  );
}
