/**
 * Icônes au trait, 1.75px, dans l'esprit Lucide.
 * Aucune icône pleine, aucun emoji : voir ARCHITECTURE.md §10.
 */
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const IconHome = (p: P) => (
  <svg {...base} {...p}>
    <path d="M3 10.4 12 3.2l9 7.2V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
    <path d="M9.4 21v-6.2h5.2V21" />
  </svg>
);

export const IconCalendar = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.2" y="5" width="17.6" height="16" rx="3" />
    <path d="M8 3v4M16 3v4M3.2 10.5h17.6" />
  </svg>
);

export const IconShop = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5.6 8h12.8l-.9 11.2a2 2 0 0 1-2 1.8H8.5a2 2 0 0 1-2-1.8z" />
    <path d="M9 8V6.4a3 3 0 0 1 6 0V8" />
  </svg>
);

export const IconMe = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="8.2" r="3.6" />
    <path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0" />
  </svg>
);

export const IconShield = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3.2 19 6v6.1c0 4.4-3 7.5-7 8.7-4-1.2-7-4.3-7-8.7V6z" />
  </svg>
);

export const IconCheck = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}>
    <path d="M5 12.6 9.6 17 19 7.4" />
  </svg>
);

export const IconClock = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M12 6.8v5.6l3.4 2" />
  </svg>
);

export const IconLock = (p: P) => (
  <svg {...base} {...p}>
    <rect x="4.6" y="10.4" width="14.8" height="10.2" rx="2.6" />
    <path d="M8.2 10.4V7.2a3.8 3.8 0 0 1 7.6 0v3.2" />
  </svg>
);

export const IconRotate = (p: P) => (
  <svg {...base} {...p}>
    <path d="M20.2 11.4a8.2 8.2 0 0 0-14-4.6L3.8 9.2" />
    <path d="M3.8 4.6v4.6h4.6" />
    <path d="M3.8 12.6a8.2 8.2 0 0 0 14 4.6l2.4-2.4" />
    <path d="M20.2 19.4v-4.6h-4.6" />
  </svg>
);

export const IconFlame = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 21c3.6 0 6-2.4 6-5.6 0-4-4.2-5.2-3.4-10.4-2.6 1-4 3.4-4 5.6 0 1.2-.7 1.8-1.4 1.8-.9 0-1.4-.8-1.4-2C6.6 12 6 13.4 6 15.4 6 18.6 8.4 21 12 21z" />
  </svg>
);

export const IconMail = (p: P) => (
  <svg {...base} {...p}>
    <rect x="2.6" y="5" width="18.8" height="14" rx="2.6" />
    <path d="m3.4 7 8.6 6 8.6-6" />
  </svg>
);

export const IconUser = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="8.2" r="3.6" />
    <path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0" />
  </svg>
);

export const IconArrow = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4.5 12h15M13.5 6l6 6-6 6" />
  </svg>
);

export const IconPlus = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
