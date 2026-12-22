import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

/** Client Supabase du navigateur (sert uniquement à l'envoi d'images). */
export const createClient = () => createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
