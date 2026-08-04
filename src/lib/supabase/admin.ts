import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";

/**
 * Client à privilèges élevés. Il contourne TOUTES les policies RLS.
 *
 * Usage strictement limité à la création des comptes enfants : eux seuls
 * exigent de créer un utilisateur auth sans e-mail réel, ce qu'aucun client
 * authentifié ne peut faire. Toute autre écriture doit passer par une RPC.
 *
 * L'import de "server-only" garantit qu'un import accidentel depuis un
 * composant client fait échouer la compilation plutôt que fuiter la clé.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY manquante");

  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
