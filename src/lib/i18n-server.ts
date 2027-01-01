import { cookies } from "next/headers";
import { LANGS, LANG_COOKIE, DEFAULT_LANG, dict, type Lang, type Dict } from "./i18n";

// Split from i18n.ts on purpose: `next/headers` may only be imported from
// Server Components, and lang-toggle.tsx (a Client Component) needs
// LANG_COOKIE from the shared half. Keeping them in one file fails the
// build -- and importing this file from a Client Component fails the build
// the same way, which is the guard (no `server-only` dep needed).

/** Read the persisted language in a Server Component / Server Action. */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return LANGS.includes(value as Lang) ? (value as Lang) : DEFAULT_LANG;
}

/** Language + its dictionary in one call, for layouts that need both. */
export async function getDict(): Promise<{ lang: Lang; t: Dict }> {
  const lang = await getLang();
  return { lang, t: dict(lang) };
}
