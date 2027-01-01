"use client";

import { startTransition, useOptimistic, useState } from "react";
import { clearMonth, fillMonth, setDay } from "./actions";
import { bestDates, dayKey, daysIn, monthGrid, shiftMonth } from "@/lib/dates";
import { fmt, type Dict } from "@/lib/i18n";

type Avail = { user_id: string; day: string };
type Op =
  | { type: "toggle"; day: string; on: boolean }
  | { type: "fill"; days: string[] }
  | { type: "clear"; days: string[] };

export default function Dates({
  t,
  tripId,
  meId,
  names,
  memberCount,
  avail,
  today,
}: {
  t: Dict;
  tripId: string;
  meId: string;
  names: Record<string, string>;
  memberCount: number;
  avail: Avail[];
  today: string; // computed on the server (WIB) so server and client agree
}) {
  const [view, setView] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [rows, apply] = useOptimistic(avail, (state: Avail[], op: Op) => {
    const mine = (r: Avail) => r.user_id === meId;
    if (op.type === "toggle") {
      const rest = state.filter((r) => !(mine(r) && r.day === op.day));
      return op.on ? [...rest, { user_id: meId, day: op.day }] : rest;
    }
    const days = new Set(op.days);
    const rest = state.filter((r) => !(mine(r) && days.has(r.day)));
    return op.type === "fill" ? [...rest, ...op.days.map((day) => ({ user_id: meId, day }))] : rest;
  });

  const byDay = new Map<string, string[]>();
  for (const r of rows) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r.user_id]);

  const { y, m } = view;
  const months = t.months.split(",");
  const monthDays = Array.from({ length: daysIn(y, m) }, (_, i) => dayKey(y, m, i + 1));
  const run = (op: Op, action: () => Promise<void>) =>
    startTransition(async () => {
      apply(op);
      try {
        await action();
      } catch {
        // optimistic state rolls back when the transition settles
      }
    });

  function toggleDay(e: React.MouseEvent<HTMLButtonElement>, day: string) {
    const on = !byDay.get(day)?.includes(meId);
    const el = e.currentTarget;
    el.classList.remove("popped");
    void el.offsetWidth;
    el.classList.add("popped");
    run({ type: "toggle", day, on }, () => setDay(tripId, day, on));
  }

  const best = bestDates(byDay, today, 5);

  return (
    <div className="dates">
      <div className="panel">
        <div className="calhead">
          <button type="button" className="ctrl" aria-label={t.prevMonth} onClick={() => setView(shiftMonth(y, m, -1))}>
            ‹
          </button>
          <h2>
            {months[m]} {y}
          </h2>
          <button type="button" className="ctrl" aria-label={t.nextMonth} onClick={() => setView(shiftMonth(y, m, 1))}>
            ›
          </button>
        </div>
        <div className="row" style={{ marginBottom: 10 }}>
          <button type="button" className="btn" onClick={() => run({ type: "fill", days: monthDays }, () => fillMonth(tripId, y, m))}>
            {fmt(t.fillMonth, { m: months[m] })}
          </button>
          <button type="button" className="btn ghost" onClick={() => run({ type: "clear", days: monthDays }, () => clearMonth(tripId, y, m))}>
            {t.clearMonth}
          </button>
        </div>
        <div className="calwrap">
          <table className="cal">
            <thead>
              <tr>
                {t.dow.split(",").map((d) => (
                  <th key={d} scope="col">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(y, m).map((week, w) => (
                <tr key={w}>
                  {week.map((d, i) => {
                    if (d === null) return <td key={i} />;
                    const key = dayKey(y, m, d);
                    const users = byDay.get(key) ?? [];
                    const c = users.length;
                    const h = memberCount ? c / memberCount : 0;
                    const isMine = users.includes(meId);
                    const cls = ["day", isMine ? "me" : "", c === memberCount && c > 0 ? "all" : "", h >= 0.6 ? "hot" : ""].join(" ");
                    return (
                      <td key={i}>
                        <button
                          type="button"
                          className={cls}
                          style={{ ["--h" as string]: h }}
                          title={c ? users.map((u) => names[u] ?? "?").join(", ") : "—"}
                          aria-pressed={isMine}
                          onClick={(e) => toggleDay(e, key)}
                        >
                          <span className="d">{d}</span>
                          <span className="c">
                            {c}/{memberCount}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="legend">
          <span>
            <span className="sw" style={{ background: "var(--sun)", borderRadius: "50%" }} />
            {t.lgMe}
          </span>
          <span>
            <span className="sw" style={{ background: "color-mix(in srgb,var(--accent) 70%,var(--surface))" }} />
            {t.lgMore}
          </span>
          <span>
            <span className="sw" style={{ outline: "2px solid var(--sun)", outlineOffset: -2, background: "var(--surface)" }} />
            {t.lgAll}
          </span>
        </div>
        <p className="hint">{t.calHint}</p>
      </div>
      <aside>
        <div className="panel">
          <h2>{t.bestDates}</h2>
          <ol className="best">
            {best.length === 0 && <li className="by">{t.noOne}</li>}
            {best.map(({ day, users }, i) => {
              const [yy, mm, dd] = day.split("-").map(Number);
              return (
                <li key={day} style={{ ["--i" as string]: i }}>
                  <span className="pos">{i + 1}</span>
                  <span>
                    {dd} {months[mm - 1].slice(0, 3)} {yy}
                  </span>
                  <b className="mono">{users.length === memberCount ? t.everyone : `${users.length}/${memberCount}`}</b>
                  <span className="bar2">
                    <i style={{ width: `${(users.length / memberCount) * 100}%` }} />
                  </span>
                  <span className="names">{users.map((u) => names[u] ?? "?").join(", ")}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </aside>
    </div>
  );
}
