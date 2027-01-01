// node --env-file=.env.local scripts/create-users.mjs
// Passwords never print: new ones go to accounts.local.md (gitignored) and the admin's to SMOKE_PASSWORD.
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { USERS } from "./users.mjs";

// Same rule as the signup trigger. Supabase lowercases emails, so a capital would leave the admin unset.
const bad = USERS.filter((u) => !/^[a-z0-9_]{3,20}$/.test(u));
if (bad.length || !USERS.length) {
  console.error(`FAIL usernames need 3-20 characters from a-z, 0-9 and _: ${bad.join(", ") || "the list is empty"}`);
  process.exit(1);
}
const [ADMIN] = USERS;
const FILE = "accounts.local.md";

const DOMAIN = "cileuptrip.invalid"; // keep in sync with src/lib/account.ts
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const genPassword = () => Array.from(randomBytes(12), (b) => ALPHABET[b % ALPHABET.length]).join("");

// Saved one by one, so an error halfway loses no password and a second run keeps the earlier ones.
function save({ username, password }) {
  if (!existsSync(FILE)) writeFileSync(FILE, "# Akun cileupTrip\n\nLogin pakai username + password di bawah, lalu ganti password di menu Akun.\n\n");
  appendFileSync(FILE, `**${username}** — username: \`${username}\` · password: \`${password}\`\n\n`);
  if (username === ADMIN) {
    const env = readFileSync(".env.local", "utf8").replace(/^SMOKE_PASSWORD=.*$/m, `SMOKE_PASSWORD=${password}`);
    writeFileSync(".env.local", env);
  }
}

const created = [];
for (const username of USERS) {
  const password = genPassword();
  const { error } = await admin.auth.admin.createUser({
    email: `${username}@${DOMAIN}`,
    password,
    email_confirm: true,
  });
  if (!error) {
    save({ username, password });
    created.push(username);
  } else if (error.code === "email_exists") console.log(`skip ${username} (exists)`);
  else {
    console.error(`FAIL ${username}: ${error.message}`);
    process.exit(1);
  }
}

const { data, error } = await admin.from("profiles").update({ is_admin: true }).eq("username", ADMIN).select("id");
if (error || data.length !== 1) {
  console.error(`FAIL set admin: ${error?.message ?? `no profile named ${ADMIN}`}`);
  process.exit(1);
}

console.log(`created ${created.length}: ${created.join(", ") || "-"}`);
