// Mirrors the CHECK on public.places.maps_url in supabase/migrations/0001_init.sql.
const HOST = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.[a-z]{2,3}(\.[a-z]{2})?)$/;

export function isMapsUrl(raw: string): boolean {
  if (raw.length > 500) return false;
  try {
    const u = new URL(raw);
    // the raw-prefix check keeps us at least as strict as the DB regex (host must be followed by "/")
    return u.protocol === "https:" && HOST.test(u.hostname) && raw.startsWith(`https://${u.hostname}/`);
  } catch {
    return false;
  }
}
