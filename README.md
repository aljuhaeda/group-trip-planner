# cileupTrip

A small web app for planning trips with a closed group of friends. Everyone suggests places, votes and comments, and
marks the days they are free. The app ranks the places and shows the dates that work for the most people. The interface
is in Indonesian, with a switch to English.

It was built for one friend group. This repository is a cleaned copy: the usernames, trips, comments and dates here are
made up. The places are real public ones.

Next.js 16, React 19, Supabase (Auth, Postgres, row level security), Tailwind CSS.

![Places ranked by votes, sample data](docs/screenshots/places.png)

| Dates | Admin | Phone |
|---|---|---|
| ![Calendar and best dates](docs/screenshots/dates.png) | ![Account list](docs/screenshots/admin.png) | ![Places on a phone](docs/screenshots/phone.png) |

The [login page](docs/screenshots/login.png) is the only page that opens without an account.

## The problem

- Suggestions and map links get buried in a group chat, and nobody knows which ones people liked.
- "When are you free?" needs an answer from everyone, for the same days, in one place.
- The group is private, so strangers should not be able to sign up or read anything.

## How it works

- **Closed sign-up.** Public sign-up is off in Supabase. The admin creates accounts with a username and a first
  password, and people change the password themselves. Supabase Auth needs an email, so a username becomes
  `name@cileuptrip.invalid` ([`src/lib/account.ts`](src/lib/account.ts)). A database trigger refuses any other kind of
  address. See `handle_new_user` in [`0001_init.sql`](supabase/migrations/0001_init.sql).
- **The database decides who may do what.** Pages and actions use the logged-in user's own token, so Postgres row level
  security applies to every query. Everyone in the group can read everything. You can only add, vote and mark dates as
  yourself, and only delete what is yours. The trip's creator can delete the trip. The admin can delete any trip, place
  or comment. The policies are in [`0001_init.sql`](supabase/migrations/0001_init.sql).
- **Narrow grants under the policies.** [`0002_tighten_grants.sql`](supabase/migrations/0002_tighten_grants.sql) removes
  the wide rights Supabase gives by default. Visitors without an account have no table rights at all, and members
  cannot write to `profiles`, so they cannot make themselves admin.
- **Admin actions.** Adding, resetting and deleting accounts needs Supabase's service key, which stays on the server
  ([`src/lib/supabase/admin.ts`](src/lib/supabase/admin.ts)). Each action first asks the database if the caller is an
  admin, and refuses to reset or delete an admin account ([`src/app/admin/actions.ts`](src/app/admin/actions.ts)).
- **Votes that survive a double click.** The browser sends the vote it wants (up, down or none), not "switch". The list
  reorders at once and goes back if the save fails ([`Places.tsx`](src/app/t/%5Bid%5D/Places.tsx)).
- **Best dates.** `bestDates` in [`src/lib/dates.ts`](src/lib/dates.ts) counts the free people per day, drops days before
  today (Jakarta time), sorts by the count with the earlier day first on a tie, and keeps five.
- **Map links.** Only Google Maps addresses are accepted, checked in the app ([`src/lib/maps.ts`](src/lib/maps.ts)) and
  again by a constraint in the database.

## Try it without an account

```
npm install
npm run demo
```

This builds the app and starts it at http://127.0.0.1:3000 with two sample trips. The terminal prints six accounts, the
first one an admin, with new passwords on every start. The database is an in-memory Postgres
([PGlite](https://pglite.dev)) that loads the same migrations; it goes back to the sample data on the next start. Set
`PORT` to use another port.

- [`scripts/demo.mjs`](scripts/demo.mjs) answers only the few Supabase requests this app makes. Each data request runs as
  the caller's database role with the claims of their token, so the policies above are really applied. It is for local
  use, not for a real group.
- The address of the demo database replaces the one in `.env.local`, so a real project set there is not contacted.
- The build downloads three Google fonts, so it needs internet access. "Show map" loads a page from Google.
- A demo login lasts 12 hours and is not renewed.

Checked with Node 26.13 and Chrome on Windows.

## Deploy with Supabase

1. Create a Supabase project. In the Auth settings, turn off public sign-up and email confirmation, and set the minimum
   password length to 8.
2. Run the two files in [`supabase/migrations`](supabase/migrations) in the SQL editor, in order.
3. Copy `.env.example` to `.env.local` and fill in the three Supabase values.
4. Put your usernames in [`scripts/users.mjs`](scripts/users.mjs), the admin first. Set `SMOKE_USER` to the same admin.
5. Run `node --env-file=.env.local scripts/create-users.mjs`. It writes the first passwords to `accounts.local.md`, which
   git ignores. Send each person only their own, then delete the file.
6. Run `node --env-file=.env.local scripts/smoke.mjs`. It checks the login, that sign-up is closed and that visitors
   cannot read trips.
7. Deploy to a Next.js host such as Vercel with the three Supabase variables. Choose a function region close to the
   database.

If your usernames should stay private, do not commit your `scripts/users.mjs` to a public repository.

## Tests

```
npm test
```

| Suite | Command | Checks |
|---|---|---|
| Dates, including time zones and ranking | `npm run test:dates` | 19 assertions |
| Row level security, as member, creator, admin and visitor | `npm run test:rls` | 13 cases |
| The demo server keeps callers apart | `npm run test:demo` | 10 checks |
| Login, closed sign-up, no visitor access | `npm run test:smoke` | 4 checks |

The last three use the demo database. [`supabase/tests/rls.sql`](supabase/tests/rls.sql) also runs in the Supabase SQL
editor. It needs the usernames in it to exist, and ends with a rollback, so it leaves nothing behind.

There are no automated browser tests.

## Limits

- **One group per installation.** Everyone with an account sees every trip, and can see who voted for what.
- **No password reset by email.** The addresses are not real, so the admin sets a new password by hand.
- **People can lock themselves out.** Supabase lets a logged-in user change their own email through its API. The app has
  no button for it, but doing so breaks the username login until the admin repairs it in Supabase.
- **Deleting an account deletes its posts.** Places, votes, comments and dates go with it, including other people's votes
  and comments on those places. Trips stay.
- **Nothing can be edited.** To change a trip, place or comment, delete it and add it again.
- **No live updates.** Other people's changes appear when the page loads again or when you save something.
- **Best dates are single days.** The app does not look for the best stretch of several days.
- **The session cookie can be read by page scripts.** This is how Supabase's browser library works. There is no content
  security policy.
- **The embedded map uses an unofficial Google address** and can stop working. The link to Google Maps does not depend on
  it.

Made by [aljuhaeda](https://github.com/aljuhaeda). [MIT licence](LICENSE).
