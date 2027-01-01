"use client";

import { useActionState, useState } from "react";
import { addUser, resetPassword, deleteUser, type AdminResult } from "./actions";
import SubmitButton from "@/components/submit-button";
import { fmt, type Dict } from "@/lib/i18n";

type UserRow = { id: string; username: string; is_admin: boolean; created_at: string };

const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generatePassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

function CopyButton({ text, t }: { text: string; t: Dict }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked: the text is on screen, user can select it
    }
  }
  return (
    <button type="button" className="btn ghost sm" onClick={copy}>
      {copied ? t.copied : t.copy}
    </button>
  );
}

function PasswordField({ t, name = "password" }: { t: Dict; name?: string }) {
  const [value, setValue] = useState("");
  return (
    <div className="row">
      <input
        className="input"
        style={{ flex: "1 1 160px" }}
        name={name}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        minLength={8}
        maxLength={72}
        autoComplete="off"
        required
        aria-label={t.password}
        placeholder={t.password}
      />
      <button type="button" className="btn ghost sm" onClick={() => setValue(generatePassword())}>
        {t.generate}
      </button>
    </div>
  );
}

function Shown({ username, password, t }: { username?: string; password: string; t: Dict }) {
  return (
    <div className="stack" style={{ gap: 8, marginTop: 10 }}>
      <div className="pwshow">
        {username && <>{username} · </>}
        {password}
      </div>
      <div className="row" style={{ alignItems: "center" }}>
        <CopyButton text={username ? `${username} ${password}` : password} t={t} />
        <span className="hint" style={{ margin: 0 }}>
          {t.shownOnce}
        </span>
      </div>
    </div>
  );
}

function AddUser({ t }: { t: Dict }) {
  const [state, action] = useActionState(addUser, null as AdminResult | null);
  return (
    <form className="panel" action={action} key={state?.done ? state.username : "add"}>
      <h2 style={{ fontSize: 18, marginBottom: 12 }}>{t.addUser}</h2>
      <label className="field">
        <span>{t.username}</span>
        <input className="input" name="username" autoCapitalize="none" autoComplete="off" defaultValue={state?.done ? "" : state?.username} required />
      </label>
      <label className="field">
        <span>{t.password}</span>
        <PasswordField t={t} />
      </label>
      {state?.error && (
        <p role="alert" className="err">
          {t[state.error as keyof Dict]}
        </p>
      )}
      <SubmitButton pendingLabel={t.working}>{t.addUser}</SubmitButton>
      {state?.done && state.password && <Shown username={state.username} password={state.password} t={t} />}
    </form>
  );
}

function RowActions({ u, t }: { u: UserRow; t: Dict }) {
  const [mode, setMode] = useState<"reset" | "delete" | null>(null);
  const [reset, resetAction] = useActionState(resetPassword, null as AdminResult | null);
  const [del, delAction] = useActionState(deleteUser, null as AdminResult | null);
  const [confirm, setConfirm] = useState("");

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row">
        <button type="button" className="btn ghost sm" onClick={() => setMode(mode === "reset" ? null : "reset")}>
          {t.resetPw}
        </button>
        <button type="button" className="btn ghost sm" onClick={() => setMode(mode === "delete" ? null : "delete")}>
          {t.deleteUser}
        </button>
      </div>
      {mode === "reset" && (
        <form action={resetAction} className="stack" style={{ gap: 8 }}>
          <input type="hidden" name="userId" value={u.id} />
          <PasswordField t={t} />
          {reset?.error && <p role="alert" className="err">{t[reset.error as keyof Dict]}</p>}
          <SubmitButton className="sm" pendingLabel={t.working}>
            {t.resetPw}
          </SubmitButton>
          {reset?.done && reset.password && <Shown password={reset.password} t={t} />}
        </form>
      )}
      {mode === "delete" && (
        <form action={delAction} className="stack" style={{ gap: 8 }}>
          <input type="hidden" name="userId" value={u.id} />
          <p className="hint" style={{ margin: 0 }}>{t.deleteUserWarn}</p>
          <input
            className="input"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder={fmt(t.typeToConfirm, { u: u.username })}
            aria-label={fmt(t.typeToConfirm, { u: u.username })}
            autoComplete="off"
          />
          {del?.error && <p role="alert" className="err">{t[del.error as keyof Dict]}</p>}
          <SubmitButton className="danger sm" disabled={confirm !== u.username} pendingLabel={t.working}>
            {t.deleteUser}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}

export default function AdminPanel({ t, users }: { t: Dict; users: UserRow[] }) {
  return (
    <>
      <div className="pagehead">
        <h1>{t.adminTitle}</h1>
      </div>
      <div className="twocol admin-grid enter" style={{ marginTop: 0, alignItems: "start" }}>
        <div className="panel">
          <h2 style={{ fontSize: 18, marginBottom: 12 }}>{t.users}</h2>
          <table className="tbl">
            <thead>
              <tr>
                <th>{t.username}</th>
                <th>{t.createdAt}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <b>{u.username}</b> {u.is_admin && <span className="badge">{t.adminBadge}</span>}
                  </td>
                  <td className="mono">{u.created_at.slice(0, 10)}</td>
                  <td>{!u.is_admin && <RowActions u={u} t={t} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <AddUser t={t} />
      </div>
    </>
  );
}
