import Link from "next/link";
import { fmt } from "@/lib/i18n";
import { getDict } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import SubmitButton from "@/components/submit-button";
import { createTrip } from "./actions";

export default async function Home() {
  const { t } = await getDict();
  const supabase = await createClient();
  const [{ data: trips }, { data: profiles }] = await Promise.all([
    supabase.from("trips").select("id,name,destination,created_by,places(count)").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id,username"),
  ]);
  const names = new Map((profiles ?? []).map((p) => [p.id, p.username]));

  return (
    <>
      <div className="pagehead enter-self">
        <h1>{t.allTrips}</h1>
      </div>
      {trips && trips.length > 0 ? (
        <div className="trips enter">
          {trips.map((trip, i) => (
            <Link key={trip.id} href={`/t/${trip.id}`} className="trip" style={{ ["--i" as string]: Math.min(i, 5) }}>
              <span className="label">{t.planning}</span>
              <h3>{trip.name}</h3>
              <span className="meta">
                <span>📍 {trip.destination}</span>
                <span>{fmt(t.placesCount, { n: trip.places[0]?.count ?? 0 })}</span>
                {trip.created_by && <span>{fmt(t.createdBy, { u: names.get(trip.created_by) ?? "?" })}</span>}
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="by">{t.noTrips}</p>
      )}
      <div className="twocol">
        <form className="panel" action={createTrip}>
          <h2 style={{ fontSize: 18, marginBottom: 12 }}>{t.newTrip}</h2>
          <label className="field">
            <span>{t.tripName}</span>
            <input className="input" name="name" maxLength={60} required />
          </label>
          <label className="field">
            <span>{t.destination}</span>
            <input className="input" name="destination" maxLength={60} required />
          </label>
          <SubmitButton pendingLabel={t.working}>{t.create}</SubmitButton>
        </form>
      </div>
    </>
  );
}
