import Link from "next/link";
import { getDict } from "@/lib/i18n-server";

// Without this, Next's built-in 404 page follows the OS theme (black on a dark OS).
export default async function NotFound() {
  const { t } = await getDict();
  return (
    <div className="pagehead enter-self">
      <div>
        <h1>404</h1>
        <p className="by" style={{ marginTop: 8 }}>
          {t.notFound} <Link href="/" style={{ color: "var(--accent)", fontWeight: 700 }}>{t.back}</Link>
        </p>
      </div>
    </div>
  );
}
