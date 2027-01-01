import { redirect } from "next/navigation";
import { getDict } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import LoginForm from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "/" } = await searchParams;
  const user = (await (await createClient()).auth.getUser()).data.user;
  if (user) redirect("/");
  const { t } = await getDict();
  return <LoginForm t={t} next={next} />;
}
