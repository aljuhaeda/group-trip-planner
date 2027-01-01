// The one place the login-email domain lives (plus the trigger regex in
// supabase/migrations/0001_init.sql). Swap both if Supabase rejects `.invalid`.
export const ACCOUNT_DOMAIN = "cileuptrip.invalid";
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

/** Returns the login email, or null if the username is invalid. */
export function usernameToEmail(input: string): string | null {
  const u = input.trim().toLowerCase();
  return USERNAME_RE.test(u) ? `${u}@${ACCOUNT_DOMAIN}` : null;
}
