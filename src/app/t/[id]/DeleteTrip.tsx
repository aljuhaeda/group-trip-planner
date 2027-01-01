"use client";

import { useState, useTransition } from "react";
import { deleteTrip } from "./actions";
import type { Dict } from "@/lib/i18n";

export default function DeleteTrip({ tripId, t }: { tripId: string; t: Dict }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();

  if (!asking)
    return (
      <button type="button" className="btn ghost sm" onClick={() => setAsking(true)}>
        {t.deleteTrip}
      </button>
    );

  return (
    <div className="panel stack" style={{ padding: 14, gap: 10 }} role="alertdialog" aria-label={t.deleteTrip}>
      <span style={{ fontSize: 13 }}>{t.deleteTripAsk}</span>
      <div className="row">
        <button type="button" className="btn danger sm" disabled={pending} onClick={() => start(() => deleteTrip(tripId))}>
          {pending ? t.working : t.confirmDelete}
        </button>
        <button type="button" className="btn ghost sm" disabled={pending} onClick={() => setAsking(false)}>
          {t.cancel}
        </button>
      </div>
    </div>
  );
}
