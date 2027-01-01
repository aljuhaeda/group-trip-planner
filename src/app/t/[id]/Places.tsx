"use client";

import { startTransition, useActionState, useEffect, useLayoutEffect, useOptimistic, useRef, useState } from "react";
import { addComment, addPlace, deleteComment, deletePlace, vote, type FormResult } from "./actions";
import SubmitButton from "@/components/submit-button";
import type { Dict } from "@/lib/i18n";

export type PlaceData = {
  id: string;
  name: string;
  maps_url: string;
  note: string | null;
  created_by: string;
  created_at: string;
  place_votes: { user_id: string; value: number }[];
  place_comments: { id: string; user_id: string; body: string; rating: number | null; created_at: string }[];
};

type Names = Record<string, string>;
type VoteAction = { placeId: string; userId: string; value: number };

const score = (p: PlaceData) => p.place_votes.reduce((a, v) => a + v.value, 0);

/** Average of each user's LATEST rating only, so re-rating doesn't stack. */
function avgRating(p: PlaceData) {
  const latest = new Map<string, { rating: number; at: string }>();
  for (const c of p.place_comments) {
    if (!c.rating) continue;
    const prev = latest.get(c.user_id);
    if (!prev || c.created_at > prev.at) latest.set(c.user_id, { rating: c.rating, at: c.created_at });
  }
  const r = [...latest.values()];
  return r.length ? r.reduce((a, x) => a + x.rating, 0) / r.length : 0;
}

function applyVote(state: PlaceData[], a: VoteAction): PlaceData[] {
  return state.map((p) =>
    p.id !== a.placeId
      ? p
      : {
          ...p,
          place_votes: [
            ...p.place_votes.filter((v) => v.user_id !== a.userId),
            ...(a.value ? [{ user_id: a.userId, value: a.value }] : []),
          ],
        },
  );
}

function PlaceCard({
  p,
  rank,
  t,
  tripId,
  destination,
  meId,
  isAdmin,
  names,
  onVote,
  remeasure,
}: {
  p: PlaceData;
  rank: number;
  t: Dict;
  tripId: string;
  destination: string;
  meId: string;
  isAdmin: boolean;
  names: Names;
  onVote: (e: React.MouseEvent<HTMLButtonElement>, p: PlaceData, v: 1 | -1) => void;
  remeasure: () => void;
}) {
  const [showMap, setShowMap] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const mine = p.place_votes.find((v) => v.user_id === meId)?.value ?? 0;
  const up = p.place_votes.filter((v) => v.value === 1).map((v) => names[v.user_id] ?? "?");
  const down = p.place_votes.filter((v) => v.value === -1).map((v) => names[v.user_id] ?? "?");
  const avg = avgRating(p);
  const stars = Math.round(avg);
  const comments = [...p.place_comments].sort((a, b) => a.created_at.localeCompare(b.created_at));

  function submitComment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const rating = Number(data.get("rating")) || null;
    startTransition(async () => {
      try {
        await addComment(tripId, p.id, String(data.get("body") ?? ""), rating);
        form.reset();
      } catch {
        // stays in the box so nothing typed is lost
      }
    });
  }

  return (
    <article className="place" data-id={p.id}>
      <div className={`vote ${mine > 0 ? "is-up" : mine < 0 ? "is-down" : ""}`}>
        <button
          type="button"
          className="up"
          aria-pressed={mine > 0}
          aria-label={t.upvote}
          title={up.join(", ") || "—"}
          onClick={(e) => onVote(e, p, 1)}
        >
          ▲
        </button>
        <span className="n" aria-label={t.score}>
          {score(p)}
        </span>
        <button
          type="button"
          className="down"
          aria-pressed={mine < 0}
          aria-label={t.downvote}
          title={down.join(", ") || "—"}
          onClick={(e) => onVote(e, p, -1)}
        >
          ▼
        </button>
      </div>
      <div className="pbody">
        <div className="ptop">
          <span className="rank">#{rank}</span>
          <h3>{p.name}</h3>
          {avg > 0 && (
            <>
              <span className="stars" title={avg.toFixed(1)}>
                {"★".repeat(stars)}
                {"☆".repeat(5 - stars)}
              </span>
              <span className="by mono">{avg.toFixed(1)}</span>
            </>
          )}
        </div>
        {p.note && <p className="note">{p.note}</p>}
        <div className="by">
          {t.recommendedBy} <b>{names[p.created_by] ?? "?"}</b> ·{" "}
          <span style={{ color: "var(--accent)" }}>▲ {up.join(", ") || "—"}</span>
          {down.length > 0 && <span style={{ color: "var(--danger)" }}> · ▼ {down.join(", ")}</span>}
        </div>
        {showMap && (
          <div className="mapbox" data-lenis-prevent>
            {/* shortcut: unofficial embed endpoint; upgrade to Maps Embed API (key) if it breaks */}
            <iframe
              className="mapframe"
              title={p.name}
              loading="lazy"
              src={`https://maps.google.com/maps?q=${encodeURIComponent(`${p.name}, ${destination}`)}&output=embed`}
            />
          </div>
        )}
        <div className="plinks">
          <button type="button" className="linkbtn" style={{ color: "var(--accent)", fontWeight: 700, textDecoration: "none" }} onClick={() => setShowMap((s) => !s)}>
            {showMap ? t.hideMap : t.showMap}
          </button>
          <a href={p.maps_url} target="_blank" rel="noopener noreferrer">
            {t.openMaps}
          </a>
          <span className="by">· {t.reviews}</span>
        </div>
        <details onToggle={remeasure}>
          <summary>
            {comments.length} {t.comments}
          </summary>
          <div className="comments">
            {comments.map((c) => (
              <div className="cmt" key={c.id}>
                <b>{names[c.user_id] ?? "?"}</b>{" "}
                {c.rating && <span className="stars">{"★".repeat(c.rating)}</span>}
                {(c.user_id === meId || isAdmin) && (
                  <>
                    {" "}
                    <button type="button" className="linkbtn" onClick={() => startTransition(() => deleteComment(tripId, c.id))}>
                      {t.remove}
                    </button>
                  </>
                )}
                <br />
                {c.body}
              </div>
            ))}
          </div>
          <form className="addc" onSubmit={submitComment}>
            <input className="input" name="body" placeholder={t.writeCmt} maxLength={500} required />
            <select name="rating" aria-label="rating" defaultValue="">
              <option value="">★ –</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {"★".repeat(n)}
                </option>
              ))}
            </select>
            <button className="btn">{t.send}</button>
          </form>
        </details>
        {(p.created_by === meId || isAdmin) && (
          <button
            type="button"
            className="linkbtn del"
            onClick={() => (confirmDel ? startTransition(() => deletePlace(tripId, p.id)) : setConfirmDel(true))}
            onBlur={() => setConfirmDel(false)}
          >
            {confirmDel ? t.confirmDelete : t.remove}
          </button>
        )}
      </div>
    </article>
  );
}

export default function Places({
  t,
  tripId,
  destination,
  meId,
  isAdmin,
  names,
  places,
}: {
  t: Dict;
  tripId: string;
  destination: string;
  meId: string;
  isAdmin: boolean;
  names: Names;
  places: PlaceData[];
}) {
  const [optimistic, addOptimistic] = useOptimistic(places, applyVote);
  const [addState, addAction] = useActionState(addPlace.bind(null, tripId), null as FormResult | null);
  const listRef = useRef<HTMLDivElement>(null);
  const prev = useRef(new Map<string, number>()); // place id -> document-space top

  const sorted = [...optimistic].sort((a, b) => score(b) - score(a) || b.created_at.localeCompare(a.created_at));

  function measure() {
    const m = new Map<string, number>();
    listRef.current?.querySelectorAll<HTMLElement>("[data-id]").forEach((el) => {
      m.set(el.dataset.id!, el.getBoundingClientRect().top + window.scrollY);
    });
    return m;
  }

  // FLIP: on every render, compare each card's position to the last saved one and
  // glide it from there. Covers both the optimistic re-rank and the server re-render.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || list.offsetParent === null) {
      prev.current = new Map(); // tab hidden: rects are meaningless
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const easing = getComputedStyle(document.documentElement).getPropertyValue("--spring-smooth").trim() || "ease-out";
    const had = prev.current.size > 0;
    const next = measure();
    list.querySelectorAll<HTMLElement>("[data-id]").forEach((el) => {
      const before = prev.current.get(el.dataset.id!);
      if (before == null) {
        if (had) el.classList.add("enter-self"); // a newly added card
        return;
      }
      const dy = before - next.get(el.dataset.id!)!;
      if (dy && !reduce) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 700, easing });
    });
    prev.current = next;
  });

  // Anything that moves cards without a React render (resize) re-baselines instead of animating later.
  useEffect(() => {
    const onResize = () => (prev.current = measure());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function onVote(e: React.MouseEvent<HTMLButtonElement>, p: PlaceData, v: 1 | -1) {
    const mine = p.place_votes.find((x) => x.user_id === meId)?.value ?? 0;
    const target = mine === v ? 0 : v; // same arrow again clears the vote
    const box = e.currentTarget.closest(".vote");
    box?.classList.remove("popped");
    void (box as HTMLElement | null)?.offsetWidth;
    box?.classList.add("popped");
    startTransition(async () => {
      addOptimistic({ placeId: p.id, userId: meId, value: target });
      try {
        await vote(tripId, p.id, target);
      } catch {
        // optimistic state rolls back when the transition settles
      }
    });
  }

  return (
    <div className="places">
      <div className="plist" ref={listRef}>
        {sorted.length === 0 && <p className="by">{t.noPlaces}</p>}
        {sorted.map((p, i) => (
          <PlaceCard
            key={p.id}
            p={p}
            rank={i + 1}
            t={t}
            tripId={tripId}
            destination={destination}
            meId={meId}
            isAdmin={isAdmin}
            names={names}
            onVote={onVote}
            remeasure={() => (prev.current = measure())}
          />
        ))}
      </div>
      <aside>
        <form className="panel" action={addAction} key={addState?.n ?? 0}>
          <h2>{t.recommend}</h2>
          <label className="field">
            <span>{t.placeName}</span>
            <input className="input" name="name" maxLength={80} defaultValue={addState?.values?.name} required />
          </label>
          <label className="field">
            <span>{t.mapsLink}</span>
            <input className="input" name="maps_url" type="url" placeholder="https://maps.app.goo.gl/…" maxLength={500} defaultValue={addState?.values?.maps_url} required />
          </label>
          <label className="field">
            <span>{t.why}</span>
            <textarea className="input" name="note" rows={2} maxLength={500} defaultValue={addState?.values?.note} />
          </label>
          {addState?.error && (
            <p role="alert" className="err">
              {t[addState.error as keyof Dict]}
            </p>
          )}
          <SubmitButton className="full" pendingLabel={t.working}>
            {t.add}
          </SubmitButton>
          <p className="hint">{t.mapsHint}</p>
        </form>
      </aside>
      {addState?.done && (
        <div key={addState.n} className="toast auto" role="status">
          {t.placeAdded}
        </div>
      )}
    </div>
  );
}
