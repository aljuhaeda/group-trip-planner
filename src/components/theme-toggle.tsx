"use client";

import { useEffect } from "react";

// Light is the default; only data-theme="dark" is ever set (no OS-theme follow). The
// pre-paint script in layout.tsx applies the stored choice before first paint.
export default function ThemeToggle({ label }: { label: string }) {
  // Fallback for pages React renders client-side (e.g. a 404): there the pre-paint
  // <script> is created but never executed, so re-apply the stored theme here.
  useEffect(() => {
    try {
      if (localStorage.getItem("theme") === "dark") document.documentElement.dataset.theme = "dark";
    } catch {}
  }, []);

  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Private mode / storage disabled: works for this page view, just not remembered.
    }
  }

  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} className="ctrl">
      ◐
    </button>
  );
}
