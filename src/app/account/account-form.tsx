"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Dict } from "@/lib/i18n";

export default function AccountForm({ t }: { t: Dict }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const pw = String(data.get("password"));
    if (pw.length < 8) return setMsg({ ok: false, text: t.pwShort });
    if (pw !== data.get("repeat")) return setMsg({ ok: false, text: t.pwMismatch });

    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: t.errGeneric });
    form.reset();
    setMsg({ ok: true, text: t.pwChanged });
  }

  return (
    <form className="login enter-self" onSubmit={submit}>
      <h1 style={{ fontSize: 26 }}>{t.accountTitle}</h1>
      <p className="by" style={{ marginBottom: 18 }}>{t.changePassword}</p>
      <label className="field">
        <span>{t.newPassword}</span>
        <input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      <label className="field">
        <span>{t.repeatPassword}</span>
        <input className="input" name="repeat" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "ok" : "err"}>
          {msg.text}
        </p>
      )}
      <button className="btn full" disabled={busy} aria-busy={busy}>
        {busy ? t.working : t.changePassword}
      </button>
    </form>
  );
}
