// Runs the app, a node script or a .sql file against a throwaway in-memory Postgres instead of Supabase:
//   npm run demo                          builds the app and starts it with sample trips
//   node scripts/demo.mjs <file> [args]   runs that .mjs or .sql file against the same sample database
//
// PGlite loads the real migrations. The small HTTP server below speaks only the part of Supabase's auth
// and REST protocols that this app uses. Every REST request runs as `anon` or `authenticated` with the
// claims of the caller's token, so the row level security policies decide, as they do on Supabase.
// shortcut: no token refresh or server-side logout; a session lasts 12 hours. Everything is lost on exit.
import { spawn } from "node:child_process";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { USERS } from "./users.mjs";

const HOST = "127.0.0.1";
const PORT = process.env.PORT ?? "3000";
const APP = `http://${HOST}:${PORT}`;
const DOMAIN = "cileuptrip.invalid"; // keep in sync with src/lib/account.ts
const HOURS = 12;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Identifiers cannot be SQL parameters, so only these names ever reach a query.
const TABLES = {
  profiles: ["id", "username", "is_admin", "created_at"],
  trips: ["id", "name", "destination", "created_by", "created_at"],
  places: ["id", "trip_id", "name", "maps_url", "note", "created_by", "created_at"],
  place_votes: ["place_id", "user_id", "value"],
  place_comments: ["id", "place_id", "user_id", "body", "rating", "created_at"],
  availability: ["trip_id", "user_id", "day"],
};
// parent table -> child table -> the child's foreign key
const EMBEDS = { trips: { places: "trip_id" }, places: { place_votes: "place_id", place_comments: "place_id" } };
const OPERATORS = { eq: "=", gte: ">=", lt: "<" };

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    Object.assign(this, { status, code });
  }
}
const unsupported = (what) => new HttpError(400, "demo_unsupported", `not supported by the demo: ${what}`);
const own = (object, key) => (Object.hasOwn(object, key) ? object[key] : undefined);
function oneOf(name, allowed) {
  if (!allowed.includes(name)) throw unsupported(name);
  return name;
}

// "id,name,places(count)" -> SQL select list, with embedded rows as JSON arrays.
function selectList(table, select) {
  return select.match(/[^,()]+(\([^()]*\))?/g).map((item) => {
    const [, name, inner] = /^([^(]+)(?:\((.*)\))?$/.exec(item);
    if (inner === undefined) return `t.${oneOf(name, TABLES[table])}`;
    const key = own(EMBEDS[table] ?? {}, name);
    if (!key) throw unsupported(item);
    const rows =
      inner === "count"
        ? "json_build_array(json_build_object('count', count(*)))"
        : `coalesce(json_agg(json_build_object(${inner.split(",").map((c) => `'${oneOf(c, TABLES[name])}', e.${c}`)})), '[]')`;
    return `(select ${rows} from public.${name} e where e.${key} = t.id) as ${name}`;
  });
}

function where(table, query, params) {
  const parts = [];
  for (const [column, filter] of query) {
    if (["select", "order", "offset", "limit", "on_conflict", "columns"].includes(column)) continue;
    const [, op, value] = /^(\w+)\.(.*)$/s.exec(filter) ?? [];
    if (!own(OPERATORS, op ?? "")) throw unsupported(filter);
    parts.push(`t.${oneOf(column, TABLES[table])} ${OPERATORS[op]} $${params.push(value)}`);
  }
  return parts.length ? `where ${parts.join(" and ")}` : "";
}

function tableSql(method, table, query, prefer, body, params) {
  const columns = TABLES[table];
  const picked = query.has("select") ? selectList(table, query.get("select")) : ["t.*"];
  const filter = where(table, query, params);

  if (method === "GET") {
    const order = (query.get("order") ?? "").split(",").filter(Boolean).map((term) => {
      const [column, direction] = term.split(".");
      return `t.${oneOf(column, columns)} ${oneOf(direction, ["asc", "desc"])}`;
    });
    const number = (name) => (query.has(name) ? `${name} $${params.push(Number(query.get(name)))}::int` : "");
    return `select ${picked} from public.${table} t ${filter} ${order.length ? `order by ${order}` : ""} ${number("limit")} ${number("offset")}`;
  }
  if (method === "DELETE") {
    if (!filter) throw unsupported("delete without a filter");
    return `delete from public.${table} t ${filter} returning ${picked}`;
  }
  if (method !== "POST") throw unsupported(method);

  const rows = [body].flat();
  const names = Object.keys(rows[0]).map((c) => oneOf(c, columns));
  const source = `select ${names} from json_populate_recordset(null::public.${table}, $${params.push(JSON.stringify(rows))}::json)`;
  let conflict = "";
  if (query.has("on_conflict")) {
    const target = query.get("on_conflict").split(",").map((c) => oneOf(c, columns));
    const update = prefer.includes("resolution=merge-duplicates");
    conflict = `on conflict (${target}) do ${update ? `update set ${names.map((c) => `${c} = excluded.${c}`)}` : "nothing"}`;
  }
  return `insert into public.${table} as t (${names}) ${source} ${conflict} returning ${picked}`;
}

// HS256 JSON Web Tokens, signed with a secret that lives as long as this process.
const secret = randomBytes(32);
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const signature = (data) => createHmac("sha256", secret).update(data).digest();
const now = () => Math.floor(Date.now() / 1000);
function issueToken(user) {
  const claims = { sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", exp: now() + HOURS * 3600 };
  const data = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
  return `${data}.${signature(data).toString("base64url")}`;
}
function verifyToken(token) {
  const [head, payload, sent = ""] = token.split(".");
  const given = Buffer.from(sent, "base64url");
  const expected = signature(`${head}.${payload}`);
  const valid = given.length === expected.length && timingSafeEqual(given, expected);
  const claims = valid ? JSON.parse(Buffer.from(payload, "base64url")) : null;
  if (!claims || claims.exp < now()) throw new HttpError(401, "bad_jwt", "invalid or expired token");
  return claims;
}

const db = new PGlite({ extensions: { pgcrypto } });
// What Supabase provides before the first migration runs, including its wide default grants.
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(), email text unique,
    encrypted_password text, created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;`);
const migrations = join(root, "supabase", "migrations");
for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(join(migrations, file), "utf8"));

const keys = { anon: randomBytes(24).toString("hex"), service: randomBytes(24).toString("hex") };
const USER = "id, email, created_at, 'authenticated' as aud, 'authenticated' as role, '{}'::json as app_metadata, '{}'::json as user_metadata";

// As the database owner, like Supabase's own auth service.
async function findUser(condition, params) {
  return (await db.query(`select ${USER} from auth.users where ${condition}`, params)).rows[0];
}
async function createUser(email, password) {
  const sql = `insert into auth.users (email, encrypted_password) values ($1, crypt($2, gen_salt('bf'))) returning ${USER}`;
  return (await db.query(sql, [email, password])).rows[0];
}
async function setPassword(id, password) {
  if (String(password ?? "").length < 8) throw new HttpError(422, "weak_password", "password too short");
  await db.query("update auth.users set encrypted_password = crypt($2, gen_salt('bf')) where id = $1", [id, password]);
  return findUser("id = $1", [id]);
}

async function auth(request, url, token, body) {
  const route = `${request.method} ${url.pathname.slice("/auth/v1".length)}`;
  if (route === "POST /signup") throw new HttpError(422, "signup_disabled", "Signups not allowed for this instance");
  if (route === "POST /logout") return [204];
  if (route === "POST /token" && url.searchParams.get("grant_type") === "password") {
    const user = await findUser("email = $1 and encrypted_password = crypt($2, encrypted_password)", [body.email, body.password]);
    if (!user) throw new HttpError(400, "invalid_credentials", "Invalid login credentials");
    const lifetime = { expires_in: HOURS * 3600, expires_at: now() + HOURS * 3600 };
    return [200, { access_token: issueToken(user), refresh_token: "none", token_type: "bearer", ...lifetime, user }];
  }
  if (url.pathname.startsWith("/auth/v1/admin/")) {
    if (token !== keys.service) throw new HttpError(403, "not_admin", "the service key is required");
    if (route === "POST /admin/users") return [200, await createUser(body.email, body.password)];
    const id = url.pathname.split("/")[5];
    if (route === `PUT /admin/users/${id}`) return [200, await setPassword(id, body.password)];
    if (route === `DELETE /admin/users/${id}`) return [200, (await db.query("delete from auth.users where id = $1", [id])) && {}];
  }
  if (route.endsWith(" /user")) {
    const user = await findUser("id = $1", [verifyToken(token).sub]);
    if (!user) throw new HttpError(403, "user_not_found", "the user of this token no longer exists");
    if (request.method === "GET") return [200, user];
    if (request.method === "PUT") return [200, await setPassword(user.id, body.password)];
  }
  throw unsupported(route);
}

async function rest(request, url, token, body) {
  const claims = token === keys.anon ? { role: "anon" } : token === keys.service ? { role: "service_role" } : verifyToken(token);
  const role = oneOf(claims.role, ["anon", "authenticated", "service_role"]);
  const path = url.pathname.slice("/rest/v1/".length);
  const isRpc = path === "rpc/is_admin" && request.method === "POST";
  if (!isRpc && !own(TABLES, path)) throw unsupported(path);

  const prefer = request.headers.prefer ?? "";
  const params = [];
  const sql = isRpc ? "select public.is_admin() as id" : tableSql(request.method, path, url.searchParams, prefer, body, params);
  const found = await db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    return (await tx.query(`with q as (${sql}) select coalesce(json_agg(q), '[]') as body from q`, params)).rows[0].body;
  });

  if (isRpc) return [200, found[0].id];
  if (request.method !== "GET" && !prefer.includes("return=representation")) return [request.method === "POST" ? 201 : 204];
  if (!request.headers.accept?.includes("vnd.pgrst.object")) return [200, found];
  if (found.length !== 1) throw new HttpError(406, "PGRST116", `expected 1 row, got ${found.length}`);
  return [200, found[0]];
}

const server = createServer(async (request, response) => {
  // The browser calls this server directly to change a password and to log out.
  const cors = {
    "access-control-allow-origin": APP,
    "access-control-allow-methods": "GET, POST, PUT, DELETE",
    "access-control-allow-headers": request.headers["access-control-request-headers"] ?? "",
  };
  const send = (status, body) =>
    response.writeHead(status, { "content-type": "application/json", ...cors }).end(body === undefined ? "" : JSON.stringify(body));
  if (request.method === "OPTIONS") return send(204);
  try {
    if (!Object.values(keys).includes(request.headers.apikey)) throw new HttpError(401, "no_api_key", "wrong demo key");
    let text = "";
    for await (const chunk of request.setEncoding("utf8")) text += chunk;
    const url = new URL(request.url, `http://${HOST}`);
    const token = (request.headers.authorization ?? `Bearer ${request.headers.apikey}`).replace(/^Bearer /, "");
    const handler = url.pathname.startsWith("/auth/v1/") ? auth : rest;
    send(...(await handler(request, url, token, text ? JSON.parse(text) : {})));
  } catch (error) {
    const taken = error.code === "23505" && request.url.startsWith("/auth/");
    const status = error.status ?? { 23505: taken ? 422 : 409, 23503: 409, 42501: 403 }[error.code] ?? 400;
    const code = taken ? "email_exists" : (error.code ?? "");
    send(status, { code, error_code: code, message: error.message, details: null, hint: null });
  }
});
server.listen(0, HOST);
await once(server, "listening");
const url = `http://${HOST}:${server.address().port}`;

const passwords = Object.fromEntries(USERS.map((name) => [name, randomBytes(9).toString("base64url")]));
for (const name of USERS) await createUser(`${name}@${DOMAIN}`, passwords[name]);
await db.query("update public.profiles set is_admin = true where username = $1", [USERS[0]]);
await db.exec(readFileSync(join(root, "scripts", "demo-seed.sql"), "utf8"));

// These win over anything in .env.local, so a real project configured there is never contacted.
const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: keys.anon, SUPABASE_SERVICE_ROLE_KEY: keys.service };
async function run(args, extra = {}) {
  const [code] = await once(spawn(process.execPath, args, { cwd: root, env: { ...env, ...extra }, stdio: "inherit" }), "exit");
  return code ?? 1;
}

const [file, ...args] = process.argv.slice(2);
if (file?.endsWith(".sql")) {
  const results = await db.exec(readFileSync(file, "utf8"));
  console.log(results.at(-1).rows);
  process.exit(0);
}
if (file) {
  const [admin, member] = USERS;
  const logins = { SMOKE_USER: admin, SMOKE_PASSWORD: passwords[admin], DEMO_USER: member, DEMO_PASSWORD: passwords[member] };
  process.exit(await run([file, ...args], logins));
}

const next = join("node_modules", "next", "dist", "bin", "next");
if ((await run([next, "build"])) !== 0) process.exit(1);
// The build copies the address into the browser code. Check that it is the local one before serving it.
const built = join(root, ".next", "static");
const scripts = readdirSync(built, { recursive: true }).filter((name) => name.endsWith(".js"));
if (!scripts.some((name) => readFileSync(join(built, name), "utf8").includes(url))) {
  console.error("The build does not point at the demo database. Not starting.");
  process.exit(1);
}
console.log(`
Demo with an in-memory database that is lost when you stop it (Ctrl+C).
Open ${APP} and log in with one of these accounts (passwords are new on every start):
${USERS.map((name, i) => `  ${name.padEnd(8)} ${passwords[name]}${i === 0 ? "   admin" : ""}`).join("\n")}
`);
process.exit(await run([next, "start", "-H", HOST, "-p", PORT]));
