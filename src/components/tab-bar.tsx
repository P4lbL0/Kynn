"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconCalendar,
  IconHome,
  IconMe,
  IconShield,
  IconShop,
} from "@/components/icons";

/**
 * Barre d'onglets en verre. Icône seule au repos, libellé qui se déploie et se
 * souligne sur l'onglet actif. L'onglet Admin n'existe que pour les parents :
 * quatre onglets chez l'enfant, jamais cinq.
 */
export function TabBar({ isParent }: { isParent: boolean }) {
  const pathname = usePathname();

  const tabs = [
    { href: "/aujourdhui", label: "Aujourd'hui", Icon: IconHome },
    { href: "/calendrier", label: "Calendrier", Icon: IconCalendar },
    { href: "/boutique", label: "Boutique", Icon: IconShop },
    { href: "/moi", label: "Moi", Icon: IconMe },
    ...(isParent ? [{ href: "/admin", label: "Admin", Icon: IconShield }] : []),
  ];

  return (
    <nav className="tabbar" aria-label="Navigation principale">
      {tabs.map(({ href, label, Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            className="tab"
            aria-current={active ? "page" : undefined}
          >
            <Icon />
            <span className="lab">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
