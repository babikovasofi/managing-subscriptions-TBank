"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import type { IconName } from "./icons.generated";

interface TabDef {
  href: string;
  label: string;
  icon: IconName;
}

const TABS: TabDef[] = [
  { href: "/",              label: "Подписки",    icon: "credit-card" },
  { href: "/analytics",     label: "Аналитика",   icon: "chart-column" },
  { href: "/notifications", label: "Уведомления", icon: "bell" },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="tabbar">
      {TABS.map(({ href, label, icon }) => {
        // Detail screens belong to the subscriptions section, as in native tab apps.
        const active = pathname === href || (href === "/" && pathname.startsWith("/subscription/"));
        const tabClass = `tab${active ? " tab--active" : ""}`;
        return (
          <Link key={href} href={href} className={tabClass}>
            <Icon name={icon} size={26} strokeWidth={active ? 2.25 : 1.75} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
