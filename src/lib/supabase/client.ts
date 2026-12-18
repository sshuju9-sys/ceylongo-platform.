import { createBrowserClient } from "@supabase/ssr";

// Browser client (anon key only). Not used for sensitive writes in Phase 2: all
// mutations go through server actions.
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
