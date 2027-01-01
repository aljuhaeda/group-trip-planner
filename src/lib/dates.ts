// No imports on purpose: dates.check.ts runs this standalone under plain node.
// Day keys are built from integers. NEVER use toISOString() for a local day:
// WIB midnight is the previous day in UTC.

export const dayKey = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Today in Jakarta as YYYY-MM-DD, regardless of the machine's timezone. */
export const todayWIB = (now: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);

/** Days in month `m` (0-based) of year `y`. UTC math so the host timezone can't shift it. */
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Weeks of a month grid, Monday first; null pads the edges. */
export function monthGrid(y: number, m: number): (number | null)[][] {
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn(y, m) }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export function shiftMonth(y: number, m: number, delta: number) {
  const idx = y * 12 + m + delta;
  return { y: Math.floor(idx / 12), m: ((idx % 12) + 12) % 12 };
}

/** [from, to) day keys covering month `m`, for range deletes. */
export function monthRange(y: number, m: number) {
  const next = shiftMonth(y, m, 1);
  return { from: dayKey(y, m, 1), to: dayKey(next.y, next.m, 1) };
}

/** Top `n` days by head-count, skipping days before `today`; ties go to the earlier day. */
export function bestDates(avail: Map<string, string[]>, today: string, n = 5) {
  return [...avail.entries()]
    .filter(([day, users]) => users.length > 0 && day >= today)
    .map(([day, users]) => ({ day, users }))
    .sort((a, b) => b.users.length - a.users.length || a.day.localeCompare(b.day))
    .slice(0, n);
}

/** True for a real calendar day in YYYY-MM-DD form (rejects 2026-02-30 etc.). */
export function isDayKey(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  return d >= 1 && d <= daysIn(y, mo) && mo >= 0 && mo <= 11;
}
