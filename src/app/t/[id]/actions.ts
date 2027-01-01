"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isMapsUrl } from "@/lib/maps";
import { isUuid } from "@/lib/uuid";
import { dayKey, daysIn, isDayKey, monthRange } from "@/lib/dates";

// Every export is a public endpoint: authenticate, validate every argument,
// and use the cookie client only (RLS is the real boundary; never the service key here).

export type FormResult = { error?: string; done?: boolean; n?: number; values?: Record<string, string> };


async function authed() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthorized");
  return { supabase, user };
}

function bad(): never {
  throw new Error("invalid input");
}

const refresh = (tripId: string) => revalidatePath(`/t/${tripId}`);

export async function vote(tripId: string, placeId: string, value: number) {
  const { supabase, user } = await authed();
  if (!isUuid(tripId) || !isUuid(placeId) || ![-1, 0, 1].includes(value)) bad();
  // Target value, never a server-side toggle: a double-click can't flip it twice.
  const { error } =
    value === 0
      ? await supabase.from("place_votes").delete().eq("place_id", placeId).eq("user_id", user.id)
      : await supabase.from("place_votes").upsert({ place_id: placeId, user_id: user.id, value }, { onConflict: "place_id,user_id" });
  if (error) throw new Error(error.message);
  refresh(tripId);
}

export async function addPlace(tripId: string, _prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const { supabase, user } = await authed();
  if (!isUuid(tripId)) bad();
  const name = String(formData.get("name") ?? "").trim();
  const mapsUrl = String(formData.get("maps_url") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  // React 19 clears the form after an action, so failures hand the typed values back.
  const values = { name, maps_url: mapsUrl, note };
  if (name.length < 1 || name.length > 80 || note.length > 500) return { error: "errGeneric", values };
  if (!isMapsUrl(mapsUrl)) return { error: "badMapsUrl", values };

  const { error } = await supabase
    .from("places")
    .insert({ trip_id: tripId, name, maps_url: mapsUrl, note: note || null, created_by: user.id });
  if (error) return { error: "errGeneric", values };
  refresh(tripId);
  return { done: true, n: Date.now() };
}

export async function deletePlace(tripId: string, placeId: string) {
  const { supabase } = await authed();
  if (!isUuid(tripId) || !isUuid(placeId)) bad();
  const { error } = await supabase.from("places").delete().eq("id", placeId); // RLS: own or admin
  if (error) throw new Error(error.message);
  refresh(tripId);
}

export async function addComment(tripId: string, placeId: string, body: string, rating: number | null) {
  const { supabase, user } = await authed();
  body = String(body).trim();
  if (!isUuid(tripId) || !isUuid(placeId) || body.length < 1 || body.length > 500) bad();
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) bad();
  const { error } = await supabase.from("place_comments").insert({ place_id: placeId, user_id: user.id, body, rating });
  if (error) throw new Error(error.message);
  refresh(tripId);
}

export async function deleteComment(tripId: string, commentId: string) {
  const { supabase } = await authed();
  if (!isUuid(tripId) || !isUuid(commentId)) bad();
  const { error } = await supabase.from("place_comments").delete().eq("id", commentId); // RLS: own or admin
  if (error) throw new Error(error.message);
  refresh(tripId);
}

export async function setDay(tripId: string, day: string, on: boolean) {
  const { supabase, user } = await authed();
  if (!isUuid(tripId) || !isDayKey(day) || typeof on !== "boolean") bad();
  const { error } = on
    ? await supabase
        .from("availability")
        .upsert({ trip_id: tripId, user_id: user.id, day }, { onConflict: "trip_id,user_id,day", ignoreDuplicates: true })
    : await supabase.from("availability").delete().eq("trip_id", tripId).eq("user_id", user.id).eq("day", day);
  if (error) throw new Error(error.message);
  refresh(tripId);
}

function checkMonth(y: number, m: number) {
  if (!Number.isInteger(y) || !Number.isInteger(m) || y < 2000 || y > 2100 || m < 0 || m > 11) bad();
}

export async function fillMonth(tripId: string, y: number, m: number) {
  const { supabase, user } = await authed();
  if (!isUuid(tripId)) bad();
  checkMonth(y, m);
  const rows = Array.from({ length: daysIn(y, m) }, (_, i) => ({ trip_id: tripId, user_id: user.id, day: dayKey(y, m, i + 1) }));
  const { error } = await supabase
    .from("availability")
    .upsert(rows, { onConflict: "trip_id,user_id,day", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  refresh(tripId);
}

export async function clearMonth(tripId: string, y: number, m: number) {
  const { supabase, user } = await authed();
  if (!isUuid(tripId)) bad();
  checkMonth(y, m);
  const { from, to } = monthRange(y, m);
  const { error } = await supabase
    .from("availability")
    .delete()
    .eq("trip_id", tripId)
    .eq("user_id", user.id)
    .gte("day", from)
    .lt("day", to);
  if (error) throw new Error(error.message);
  refresh(tripId);
}

export async function deleteTrip(tripId: string) {
  const { supabase } = await authed();
  if (!isUuid(tripId)) bad();
  const { error } = await supabase.from("trips").delete().eq("id", tripId); // RLS: creator or admin
  if (error) throw new Error(error.message);
  revalidatePath("/");
  redirect("/");
}
