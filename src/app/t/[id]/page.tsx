import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { fmt } from "@/lib/i18n";
import { getDict } from "@/lib/i18n-server";
import { todayWIB } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";
import Places, { type PlaceData } from "./Places";
import Dates from "./Dates";
import TripTabs from "./TripTabs";
import DeleteTrip from "./DeleteTrip";

const AVATAR = ["#0F766E", "#7C3AED", "#DB2777", "#2563EB", "#C2410C", "#4D7C0F", "#B45309", "#0E7490"];
const colorFor = (name: string) => AVATAR[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR.length];

type Supa = Awaited<ReturnType<typeof createClient>>;

// PostgREST caps a response at 1000 rows; 8 people x a few months of days can pass that.
async function allAvailability(supabase: Supa, tripId: string) {
  const rows: { user_id: string; day: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase
      .from("availability")
      .select("user_id,day")
      .eq("trip_id", tripId)
      .order("day")
      .order("user_id")
      .range(from, from + 999);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: trip }, { data: profiles }, { data: places }, avail, { t }] = await Promise.all([
    supabase.from("trips").select("id,name,destination,created_by").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("id,username,is_admin"),
    supabase
      .from("places")
      .select("id,name,maps_url,note,created_by,created_at,place_votes(user_id,value),place_comments(id,user_id,body,rating,created_at)")
      .eq("trip_id", id),
    allAvailability(supabase, id),
    getDict(),
  ]);
  if (!trip) notFound();

  const members = profiles ?? [];
  const names = Object.fromEntries(members.map((p) => [p.id, p.username]));
  const isAdmin = members.find((p) => p.id === user.id)?.is_admin === true;
  const canDelete = trip.created_by === user.id || isAdmin;

  return (
    <>
      <div className="triphead enter-self">
        <div>
          <span className="label">
            <Link href="/" style={{ color: "inherit" }}>
              {t.back}
            </Link>
          </span>
          <h1>{trip.name}</h1>
          <div className="meta" style={{ marginTop: 6 }}>
            <span className="dest">📍 {trip.destination}</span>
            {trip.created_by && <span>{fmt(t.createdBy, { u: names[trip.created_by] ?? "?" })}</span>}
          </div>
          <div className="members">
            {members.map((p) => (
              <span key={p.id} className="av" style={{ background: colorFor(p.username) }} title={p.username}>
                {p.username[0].toUpperCase()}
              </span>
            ))}
            <span className="by" style={{ alignSelf: "center", marginLeft: 6 }}>
              {fmt(t.peopleCount, { n: members.length })}
            </span>
          </div>
        </div>
        {canDelete && <DeleteTrip tripId={trip.id} t={t} />}
      </div>
      <TripTabs
        labels={{ places: t.tabPlaces, dates: t.tabDates }}
        places={
          <Places
            t={t}
            tripId={trip.id}
            destination={trip.destination}
            meId={user.id}
            isAdmin={isAdmin}
            names={names}
            places={(places ?? []) as PlaceData[]}
          />
        }
        dates={
          <Dates t={t} tripId={trip.id} meId={user.id} names={names} memberCount={members.length} avail={avail} today={todayWIB()} />
        }
      />
    </>
  );
}
