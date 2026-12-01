"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getNotifications } from "@/lib/api";
import type { Notification, NotificationType } from "@/lib/types";
import { useClient } from "@/lib/ClientContext";
import { notifGroupLabel } from "@/lib/utils";
import { Icon } from "@/components/ui/Icon";
import { SkeletonList } from "@/components/ui/Skeleton";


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


  // Group by day, newest first: «Сегодня», «Вчера», then calendar dates.
  const days = Array.from(new Set(notifications.map((n) => n.date))).sort((a, b) => b.localeCompare(a));
  const groups = days.map((day) => ({
    label: simulationToday ? notifGroupLabel(day, simulationToday) : day,
    items: notifications.filter((n) => n.date === day),
  }));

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
        <SkeletonList rows={6} label="Загружаем уведомления" />
      ) : notifications.length === 0 ? (
        <div style={{ padding: "32px 16px", textAlign: "center", color: "var(--text-2)", fontSize: "var(--tb-fs-body)" }}>
          Уведомлений нет
        </div>
      ) : (
        <>
          {groups.map(({ label, items }) => {
            return (
              <div key={label}>
                <div className="day-label">{label}</div>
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
