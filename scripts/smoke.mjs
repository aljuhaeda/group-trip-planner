// node --env-file=.env.local scripts/smoke.mjs   (anon key only; prints PASS/FAIL, never secrets)
import { createClient } from "@supabase/supabase-js";
import { USERS } from "./users.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
let failed = false;
const report = (ok, msg) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed = true;
};

const sb = createClient(url, key, opts);
const { error: signInErr } = await sb.auth.signInWithPassword({
  email: `${process.env.SMOKE_USER}@cileuptrip.invalid`,
  password: process.env.SMOKE_PASSWORD,
});
report(!signInErr, "sign-in as SMOKE_USER");

const { data: profiles, error: profErr } = await sb.from("profiles").select("id");
report(!profErr && profiles.length >= USERS.length, `profiles >= ${USERS.length}`);

const { error: signUpErr } = await createClient(url, key, opts).auth.signUp({
  email: "smoke_probe@cileuptrip.invalid",
  password: "smoke-probe-pass-123",
});
report(signUpErr?.code === "signup_disabled" || signUpErr?.status === 422, "public sign-up closed");

const { data: anonTrips, error: anonErr } = await createClient(url, key, opts).from("trips").select("id");
report(!!anonErr || anonTrips.length === 0, "anon cannot read trips");

process.exit(failed ? 1 : 0);
