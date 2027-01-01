import { getDict } from "@/lib/i18n-server";
import AccountForm from "./account-form";

export default async function AccountPage() {
  const { t } = await getDict();
  return <AccountForm t={t} />;
}
