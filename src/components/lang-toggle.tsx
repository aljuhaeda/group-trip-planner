"use client";

import { useRouter } from "next/navigation";
import { LANG_COOKIE, type Lang } from "@/lib/i18n";

const ONE_YEAR = 60 * 60 * 24 * 365;

// A cookie, not localStorage: every page is a Server Component, so the
// language has to be readable during the server render. `router.refresh()`
// re-renders them with the new cookie. Explicit max-age -- a session cookie
// would silently forget the choice on browser restart.
export default function LangToggle({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter();
  const next: Lang = lang === "id" ? "en" : "id";

  function switchLang() {
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=${ONE_YEAR}; SameSite=Lax`;
    router.refresh();
  }

  return (
    <button type="button" onClick={switchLang} aria-label={`${label}: ${next.toUpperCase()}`} title={label} className="ctrl">
      {next.toUpperCase()}
    </button>
  );
}
