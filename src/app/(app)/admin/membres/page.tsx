import Link from "next/link";
import { requireParent } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { MemberForms } from "./forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Membres" };

export default async function MembresPage() {
  const { family } = await requireParent();
  const supabase = await createClient();

  const { data: members } = await supabase
    .from("profiles")
    .select("id, first_name, role, is_active, sort_order")
    .order("role", { ascending: false })
    .order("sort_order", { ascending: true });

  return (
    <>
      <Link href="/admin" style={{ fontSize: 13, color: "var(--ink-3)" }}>
        ← Espace parent
      </Link>

      <h1 className="serif" style={{ fontSize: 30, margin: "14px 0 4px" }}>
        Membres
      </h1>
      <p style={{ fontSize: 14, color: "var(--ink-2)", margin: "0 0 6px" }}>
        Les enfants n&apos;ont ni adresse e-mail ni mot de passe : ils se connectent avec leur
        prénom et un code à six chiffres, sur un appareil appairé une fois pour toutes.
      </p>

      <div className="group-label">Code d&apos;appairage du foyer</div>
      <div className="card">
        <div
          className="tnum"
          style={{ fontSize: 30, fontWeight: 300, letterSpacing: ".22em", textAlign: "center" }}
        >
          {family.join_code}
        </div>
        <p style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 10, lineHeight: 1.5 }}>
          À saisir une seule fois par appareil, sur l&apos;écran « Connexion d&apos;un enfant ».
          Ce code donne accès à la liste des prénoms du foyer : traitez-le comme un secret de
          famille, pas comme une information publique.
        </p>
      </div>

      <div className="group-label">Foyer</div>
      <div className="card" style={{ padding: "2px 15px" }}>
        {(members ?? []).map((m) => (
          <div key={m.id} className="led">
            <div>
              <div>{m.first_name}</div>
              <div className="s">{m.role === "parent" ? "Parent" : "Enfant"}</div>
            </div>
            <div className="v">{m.is_active ? "" : "inactif"}</div>
          </div>
        ))}
      </div>

      <MemberForms
        childMembers={(members ?? []).filter((m) => m.role === "child" && m.is_active)}
      />
    </>
  );
}
