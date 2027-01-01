"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { usernameToEmail } from "@/lib/account";
import { isUuid } from "@/lib/uuid";

// Every export here is a public endpoint. The first line of each is
// requireAdmin(); inputs are validated after it, before touching the service key.

export type AdminResult = { error?: string; username?: string; password?: string; done?: boolean };

const validPassword = (p: string) => p.length >= 8 && p.length <= 72; // 72 = bcrypt limit

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthorized");
  const { data, error } = await supabase.rpc("is_admin");
  if (error || data !== true) throw new Error("forbidden");
}

/** Target must be a real, non-admin account. Refusing admins covers deleting yourself and the last admin. */
async function targetIsPlainUser(userId: string): Promise<boolean> {
  if (!isUuid(userId)) return false;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("is_admin").eq("id", userId).single();
  return data?.is_admin === false;
}

export async function addUser(_prev: AdminResult | null, formData: FormData): Promise<AdminResult> {
  await requireAdmin();
  const raw = String(formData.get("username") ?? "");
  const email = usernameToEmail(raw);
  const password = String(formData.get("password") ?? "");
  if (!email) return { error: "badUsername", username: raw };
  if (!validPassword(password)) return { error: "pwShort", username: raw };

  const { error } = await createAdminClient().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) return { error: error.code === "email_exists" ? "userExists" : "errGeneric", username: raw };
  revalidatePath("/admin");
  return { done: true, username: raw.trim().toLowerCase(), password };
}

export async function resetPassword(_prev: AdminResult | null, formData: FormData): Promise<AdminResult> {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!validPassword(password)) return { error: "pwShort" };
  if (!(await targetIsPlainUser(userId))) return { error: "errGeneric" };

  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password });
  if (error) return { error: "errGeneric" };
  return { done: true, password };
}

export async function deleteUser(_prev: AdminResult | null, formData: FormData): Promise<AdminResult> {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  if (!(await targetIsPlainUser(userId))) return { error: "errGeneric" };

  // Hard delete (no shouldSoftDelete): a soft delete would not cascade to their posts.
  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  if (error) return { error: "errGeneric" };
  revalidatePath("/admin");
  return { done: true };
}
