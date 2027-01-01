import "server-only";
import { createClient } from "@supabase/supabase-js";

// Plain supabase-js, not the @supabase/ssr cookie client: that would put the
// user's session in the auth header instead of the service key. Call this
// inside each action body -- never keep the client in module scope or props.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
