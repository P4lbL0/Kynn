import Link from "next/link";
import { requireParent } from "@/lib/session";
import { SettingsForm } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Réglages du foyer" };

export default async function ReglagesPage() {
  const { family, settings } = await requireParent();

  return (
    <>
      <Link href="/admin" style={{ fontSize: 13, color: "var(--ink-3)" }}>
        ← Espace parent
      </Link>
      <h1 className="serif" style={{ fontSize: 30, margin: "14px 0 18px" }}>
        Réglages du foyer
      </h1>

      <SettingsForm
        familyName={family.name}
        accentHex={settings.accent_hex}
        monthlyBudget={settings.monthly_point_budget}
        substitutionPct={settings.substitution_bonus_pct}
        photoRetentionDays={settings.photo_retention_days}
      />

      <p style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 16, lineHeight: 1.55 }}>
        Ces réglages valent pour tout le foyer. La couleur s&apos;applique aux six membres,
        sur leurs appareils comme sur le vôtre.
      </p>
    </>
  );
}
