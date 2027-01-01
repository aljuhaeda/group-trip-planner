import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { fmt } from "@/lib/i18n";
import { getDict } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import LangToggle from "@/components/lang-toggle";
import ThemeToggle from "@/components/theme-toggle";
import SignOutButton from "@/components/sign-out-button";
import { SmoothScroll } from "@/components/SmoothScroll";

const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "cileupTrip",
  description: "Plan a trip together: pick places, match dates.",
};

// Runs before first paint. Light is the default: data-theme="dark" is set only when
// "dark" was explicitly stored (never from the OS setting). An attribute React does not
// manage, unlike className, which React resets when it re-renders <html> (e.g. on a 404).
const THEME_SCRIPT = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { lang, t } = await getDict();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const me = user
    ? (await supabase.from("profiles").select("username,is_admin").eq("id", user.id).single()).data
    : null;

  return (
    <html
      lang={lang}
      suppressHydrationWarning
      className={`${bricolage.variable} ${manrope.variable} ${jetbrains.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <SmoothScroll />
        <div className="wrap">
          <header className="bar">
            <Link href="/" className="logo">
              <i aria-hidden="true" />
              {t.brand}
            </Link>
            {me && (
              <details className="menu">
                <summary className="ctrl who" style={{ display: "inline-flex", alignItems: "center" }}>
                  {fmt(t.hi, { u: me.username })}
                </summary>
                <nav>
                  <Link href="/account">{t.menuAccount}</Link>
                  {me.is_admin && <Link href="/admin">{t.menuAdmin}</Link>}
                  <SignOutButton label={t.menuSignOut} />
                </nav>
              </details>
            )}
            <LangToggle lang={lang} label={t.toggleLang} />
            <ThemeToggle label={t.toggleTheme} />
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
