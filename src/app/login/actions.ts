"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { usernameToEmail } from "@/lib/account";

// Only same-origin absolute paths: "/x" ok; "//evil.com", "/\evil.com" and anything with
// control characters not (browsers drop tabs/newlines when parsing, so "/\t/evil.com" would become "//evil.com").
const SAFE_NEXT = /^\/(?![/\\])[^\x00-\x1f\x7f]*$/;
function safeNext(next: string): string {
  return SAFE_NEXT.test(next) ? next : "/";
}

export type LoginResult = { error: string; username: string } | null;

/** Returns an error key (plus the typed username, since React 19 clears the form) or redirects on success. */
export async function login(_prev: LoginResult, formData: FormData): Promise<LoginResult> {
  const username = String(formData.get("username") ?? "");
  const email = usernameToEmail(username);
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "badLogin", username };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "badLogin", username };

  revalidatePath("/", "layout"); // header shows the username
  redirect(safeNext(String(formData.get("next") ?? "/")));
}
