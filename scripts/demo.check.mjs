// node scripts/demo.mjs scripts/demo.check.mjs
// The policies themselves are tested in supabase/tests/rls.sql. This checks that the demo server applies them per caller.
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key } = process.env;
const client = (token) =>
  createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(token && { global: { headers: { Authorization: `Bearer ${token}` } } }),
  });
async function login(username, password) {
  const supabase = client();
  const { data, error } = await supabase.auth.signInWithPassword({ email: `${username}@cileuptrip.invalid`, password });
  assert.ifError(error);
  return { supabase, me: data.user.id, token: data.session.access_token };
}
const member = await login(process.env.DEMO_USER, process.env.DEMO_PASSWORD);
const admin = await login(process.env.SMOKE_USER, process.env.SMOKE_PASSWORD);
const ok = ({ data, error }) => (assert.ifError(error), data);

// tokens: a changed payload, no token, and the public key on an admin route
const [head, , sign] = member.token.split(".");
const forged = Buffer.from(JSON.stringify({ sub: admin.me, role: "service_role", exp: 9e9 })).toString("base64url");
assert.equal((await client(`${head}.${forged}.${sign}`).from("trips").select("id")).status, 401);
assert.equal((await client().from("trips").select("id")).error.code, "42501");
assert.ok((await client(member.token).auth.admin.createUser({ email: "extra@cileuptrip.invalid", password: "long-enough" })).error);

// names outside the fixed list never reach the database
assert.ok((await member.supabase.from("trips").select("id,pg_sleep(1)")).error);
assert.ok((await member.supabase.from("trips").select("id").eq("id) or (true", "x")).error);

// a member acts only as themselves
const trips = ok(await member.supabase.from("trips").select("id,created_by,places(count)"));
const notMine = trips.find((trip) => trip.created_by !== member.me);
ok(await member.supabase.from("trips").delete().eq("id", notMine.id));
assert.equal(ok(await member.supabase.from("trips").select("id")).length, trips.length);
const places = ok(await member.supabase.from("places").select("id,place_votes(user_id,value)").eq("trip_id", notMine.id));
assert.equal(places.length, notMine.places[0].count);
const vote = (user_id, value) =>
  member.supabase.from("place_votes").upsert({ place_id: places[0].id, user_id, value }, { onConflict: "place_id,user_id" });
assert.equal((await vote(admin.me, 1)).error.code, "42501");
for (const value of [1, -1]) ok(await vote(member.me, value));
const votes = ok(await member.supabase.from("place_votes").select("value").eq("place_id", places[0].id).eq("user_id", member.me));
assert.deepEqual(votes, [{ value: -1 }]);

// the admin may delete someone else's trip
ok(await admin.supabase.from("trips").delete().eq("id", notMine.id));
assert.equal(ok(await admin.supabase.from("trips").select("id")).length, trips.length - 1);

console.log("demo.check: all assertions passed");
