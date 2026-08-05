import { requireSession } from "@/lib/session";
import { accentCssVars } from "@/lib/domain/accent";
import { TabBar } from "@/components/tab-bar";
import { ServiceWorkerRegistration } from "@/components/service-worker";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile, family, settings, isParent } = await requireSession();

  return (
    <>
      {/*
        La couleur du foyer est injectée en variables CSS, pour les deux thèmes
        simultanément. globals.css choisit ensuite selon la préférence de
        l'appareil : aucun clignotement au chargement, et rien à recalculer
        côté client.
      */}
      <style dangerouslySetInnerHTML={{ __html: `:root{${accentCssVars(settings.accent_hex)}}` }} />

      <ServiceWorkerRegistration />

      <div className="app-shell">
        <header className="app-head">
          <div>
            <div className="title">{family.name}</div>
            <div className="sub">{isParent ? "Espace parent" : "Mon espace"}</div>
          </div>
          <div className="who">
            <span className="avatar">{profile.first_name.slice(0, 1).toUpperCase()}</span>
            <span>{profile.first_name}</span>
          </div>
        </header>

        <main className="app-main">{children}</main>

        <TabBar isParent={isParent} />
      </div>
    </>
  );
}
