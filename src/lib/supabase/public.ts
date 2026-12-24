import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/env";

/**
 * Always anonymous, even when a staff member is signed in, so the public site
 * can never show drafts or private data.
 */
export function createPublicClient() {
  const config = supabaseConfig();
  return config
    ? createClient(config.url, config.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;
}
