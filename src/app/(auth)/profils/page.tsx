import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getPairedFamilyCode } from "../actions";
import { ProfilePicker } from "./picker";

export const dynamic = "force-dynamic";

export default async function ProfilsPage() {
  const code = await getPairedFamilyCode();
  if (!code) redirect("/rejoindre");

  const supabase = await createClient();
  const { data: members } = await supabase.rpc("family_members_for_code", { p_code: code });

  if (!members || members.length === 0) redirect("/rejoindre");

  return <ProfilePicker familyName={members[0].family_name} members={members} />;
}
