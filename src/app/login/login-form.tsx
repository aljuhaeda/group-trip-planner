"use client";

import { useActionState } from "react";
import { login } from "./actions";
import SubmitButton from "@/components/submit-button";
import type { Dict } from "@/lib/i18n";

export default function LoginForm({ t, next }: { t: Dict; next: string }) {
  const [state, action] = useActionState(login, null);
  return (
    <form className="login enter-self" action={action}>
      <h1>{t.welcome}</h1>
      <p className="by">{t.welcomeSub}</p>
      <input type="hidden" name="next" value={next} />
      <label className="field" style={{ marginTop: 18 }}>
        <span>{t.username}</span>
        <input className="input" name="username" autoComplete="username" autoCapitalize="none" defaultValue={state?.username} required />
      </label>
      <label className="field">
        <span>{t.password}</span>
        <input className="input" name="password" type="password" autoComplete="current-password" required />
      </label>
      {state && (
        <p role="alert" className="err">
          {t[state.error as keyof Dict]}
        </p>
      )}
      <SubmitButton className="full" pendingLabel={t.signingIn}>
        {t.signin}
      </SubmitButton>
      <p className="hint">{t.askAccount}</p>
    </form>
  );
}
