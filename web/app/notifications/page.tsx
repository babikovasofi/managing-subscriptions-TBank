"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getNotifications } from "@/lib/api";
import type { Notification, NotificationType } from "@/lib/types";
import { useClient } from "@/lib/ClientContext";
import { daysUntil, notifGroupLabel } from "@/lib/utils";
import { Icon } from "@/components/ui/Icon";

const GROUP_ORDER = ["Сегодня", "Вчера", "Ранее"] as const;

const NOTIF_COLORS: Record<NotificationType, { bg: string; color: string }> = {
  upcoming_payment: { bg: "#FFDD2D", color: "#333333" },
  price_increased:  { bg: "#EF8007", color: "#ffffff" },
  trial_ending:     { bg: "#F59E0B", color: "#ffffff" },
  summary:          { bg: "#3B82F6", color: "#ffffff" },
};

function NotifIcon({ type }: { type: NotificationType }) {
  const { bg, color } = NOTIF_COLORS[type] ?? { bg: "#9CA3AF", color: "#ffffff" };
  return (
    <div
      className="cat-icon cat-icon--sm"
      style={{ background: bg, color }}
    >
      {type === "price_increased" && (
        <Icon name="arrow-up" size={18} />
      )}
      {type === "trial_ending" && (
        <Icon name="clock" size={18} />
      )}
      {type === "upcoming_payment" && (
        <Icon name="calendar" size={18} />
      )}
      {type === "summary" && (
        <Icon name="chart-column" size={18} />
      )}
    </div>
  );
}

const NOTIF_TITLE: Record<NotificationType, string> = {
  price_increased:  "Цена выросла",
  trial_ending:     "Пробный заканчивается",
  upcoming_payment: "Скоро списание",
  summary:          "Сводка",
};

export default function NotificationsPage() {
  const router = useRouter();
  const { clientId, simulationToday } = useClient();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clientId) return;
    setLoading(true);
    getNotifications(clientId)
      .then((res) => setNotifications(res.notifications))
      .finally(() => setLoading(false));
  }, [clientId]);

  function getTimeDisplay(notifDate: string): string {
    if (!simulationToday) return "";
    const diff = daysUntil(notifDate, simulationToday);
    if (diff === 0) return "Сегодня";
    if (diff === 1) return "Завтра";
    if (diff > 1) return `Через ${diff}д`;
    if (diff === -1) return "Вчера";
    if (diff < -7) return "Ранее";
    return `${Math.abs(diff)}д назад`;
  }

  // Group notifications
  const groups = new Map<string, Notification[]>();
  for (const label of GROUP_ORDER) {
    groups.set(label, []);
  }
  for (const notif of notifications) {
    const label = simulationToday ? notifGroupLabel(notif.date, simulationToday) : "Ранее";
    const key = GROUP_ORDER.includes(label as typeof GROUP_ORDER[number]) ? label : "Ранее";
    groups.get(key)!.push(notif);
  }

  function handleNotifClick(notif: Notification) {
    if (notif.type === "summary" || !notif.merchant_name) {
      router.push("/analytics");
    } else {
      router.push(`/subscription/${encodeURIComponent(notif.merchant_name)}`);
    }
  }

  return (
    <div className="screen">
      <header className="top-bar">
        <div className="top-bar__spacer" />
        <div className="top-bar__center">Уведомления</div>
        <div className="top-bar__spacer" />
      </header>

      {loading ? (
        <div style={{ padding: "32px 16px", textAlign: "center", color: "var(--text-2)" }}>
          Загрузка...
        </div>
      ) : notifications.length === 0 ? (
        <div style={{ padding: "32px 16px", textAlign: "center", color: "var(--text-2)", fontSize: "var(--tb-fs-body)" }}>
          Уведомлений нет
        </div>
      ) : (
        <>
          {GROUP_ORDER.map((groupLabel) => {
            const items = groups.get(groupLabel) ?? [];
            if (items.length === 0) return null;
            return (
              <div key={groupLabel}>
                <div className="day-label">{groupLabel}</div>
                <ul className="notif-list">
                  {items.map((notif, idx) => (
                    <li key={`${notif.date}-${idx}`}>
                      <button
                        className="notif"
                        style={{ width: "100%", background: "none", border: "none", textAlign: "left" }}
                        onClick={() => handleNotifClick(notif)}
                      >
                        <NotifIcon type={notif.type} />
                        <div className="notif__body">
                          <div className="notif__title">{NOTIF_TITLE[notif.type]}</div>
                          <div className="notif__text">{notif.text}</div>
                        </div>
                        <div className="notif__right">
                          <span className="notif__time">{getTimeDisplay(notif.date)}</span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
