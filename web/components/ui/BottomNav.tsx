"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import type { IconName } from "./icons.generated";

interface TabDef {
  href: string;
  label: string;
  icon: IconName;
  isAdd?: boolean;
}

const TABS: TabDef[] = [
  { href: "/",              label: "Подписки",    icon: "credit-card" },
  { href: "/analytics",     label: "Аналитика",   icon: "chart-column" },
  { href: "/notifications", label: "Уведомления", icon: "bell" },
  { href: "/add",           label: "Добавить",    icon: "plus", isAdd: true },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="tabbar">
      {TABS.map(({ href, label, icon, isAdd }) => {
        const active = pathname === href;
        const tabClass = `tab${active ? " tab--active" : ""}${isAdd ? " tab--add" : ""}`;
        return (
          <Link key={href} href={href} className={tabClass}>
            <Icon name={icon} size={26} strokeWidth={isAdd ? 2.5 : active ? 2.25 : 1.75} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
