import { notFound } from "next/navigation";
import { getDict } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import AdminPanel from "./admin-panel";

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: isAdmin } = user ? await supabase.rpc("is_admin") : { data: false };
  if (isAdmin !== true) notFound();

  const { data: users } = await supabase
    .from("profiles")
    .select("id,username,is_admin,created_at")
    .order("created_at");
  const { t } = await getDict();

  return <AdminPanel t={t} users={users ?? []} />;
}
