"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getAnalytics, getSubscriptions } from "@/lib/api";
import type { SubscriptionResponse } from "@/lib/types";
import { useClient } from "@/lib/ClientContext";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { formatRub, daysUntil, formatDateRu, daysLabel, isCurrentTrial } from "@/lib/utils";
import { Icon } from "@/components/ui/Icon";
import { syncThemeColor } from "@/lib/theme";
import { Skeleton, SkeletonHero, SkeletonList } from "@/components/ui/Skeleton";

export default function SubscriptionsPage() {
  const router = useRouter();
  const { clientId, simulationToday } = useClient();
  const [subscriptions, setSubscriptions] = useState<SubscriptionResponse[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [totalMonthly, setTotalMonthly] = useState<number | null>(null);
  const [potentialSavings, setPotentialSavings] = useState<number | null>(null);
  const [totalError, setTotalError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSubscriptions(null);
    setListError(null);
    setTotalMonthly(null);
    setPotentialSavings(null);
    setTotalError(null);
    getSubscriptions(clientId)
      .then((res) => {
        if (active) setSubscriptions(res.subscriptions);
      })
      .catch(() => { if (active) setListError("Не удалось загрузить подписки."); })
      .finally(() => { if (active) setLoading(false); });
    getAnalytics(clientId)
      .then((res) => { if (active) { setTotalMonthly(res.monthly_total); setPotentialSavings(res.potential_savings); } })
      .catch(() => { if (active) setTotalError("Не удалось загрузить сумму за месяц."); });
    return () => { active = false; };
  }, [clientId, retry]);

  function handleThemeToggle() {
    const html = document.documentElement;
    const current = html.getAttribute("data-theme");
    const next = current === "light" ? "dark" : "light";
    html.setAttribute("data-theme", next);
    syncThemeColor(next);
    // Picking the device theme again drops the override, so the app follows the device.
    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    try {
      if (next === systemTheme) localStorage.removeItem("tb-theme");
      else localStorage.setItem("tb-theme", next);
    } catch {}
  }

  const visibleSubs = subscriptions
    ? subscriptions
        .filter((s) => !s.is_hidden && !s.is_false_positive)
        .sort((a, b) => a.next_payment_date.localeCompare(b.next_payment_date))
    : [];

  const activeCount = visibleSubs.length;
  const unusedSubs = visibleSubs.filter(
    (s) => s.status === "possibly_unused" && s.confidence === "high" && s.category === "gaming"
  );
  const showInsight = unusedSubs.length > 0;

  const topBar = (
    <header className="top-bar">
      <button
        className="icon-button theme-toggle"
        onClick={handleThemeToggle}
        aria-label="Сменить тему"
      >
        <Icon name="moon" className="moon" />
        <Icon name="sun" className="sun" />
      </button>
      <div className="top-bar__center">Подписки</div>
      <Link href="/add" className="icon-button" aria-label="Добавить подписку">
        <Icon name="plus" />
      </Link>
    </header>
  );

  if (loading && !subscriptions) {
    return (
      <div className="screen">
        <main className="app">
          {topBar}
          <SkeletonHero />
          <h2 className="section-title">Ближайшие списания</h2>
          <SkeletonList rows={6} label="Загружаем подписки" />
        </main>
      </div>
    );
  }

  if (listError && !subscriptions) {
    return (
      <div className="screen"><main className="app">{topBar}
        <div className="card" role="alert">{listError} <button className="btn btn--ghost" onClick={() => setRetry((n) => n + 1)}>Повторить</button></div>
      </main></div>
    );
  }

  return (
    <div className="screen">
      <main className="app">
        {topBar}

        {/* Hero */}
        <section className="hero">
          <div className="hero__label">Подписки и сервисы</div>
          <div className="hero__sum">
            {totalMonthly === null && !totalError
              ? <Skeleton width={220} height={44} radius={10} style={{ alignSelf: "center" }} />
              : <span className="hero__sum-amount">{totalMonthly === null ? "—" : formatRub(totalMonthly)}</span>}
            <span className="hero__sum-suffix">в месяц</span>
          </div>
          <div className="hero__meta">
            <span>{activeCount} активных</span>
          </div>
          {totalError && <div role="alert">{totalError} <button className="btn btn--ghost" onClick={() => setRetry((n) => n + 1)}>Повторить</button></div>}
        </section>

        {/* Insight card */}
        {showInsight && (
          <aside className="insight">
            <div className="insight__row">
              <div className="cat-icon cat-icon--sm cat-icon--summary">
                <Icon name="star" size={18} />
              </div>
              <div className="insight__text">
                Можно экономить <b>{potentialSavings === null ? "—" : formatRub(potentialSavings)}</b>.{" "}
                {unusedSubs.length > 0 && (
                  <span className="muted">
                    {unusedSubs.length === 1
                      ? "1 подписка, возможно, не используется"
                      : `${unusedSubs.length} подписки, возможно, не используются`}
                  </span>
                )}
              </div>
            </div>
            <button
              className="insight__cta"
              onClick={() => router.push("/analytics")}
            >
              Показать в аналитике
              <Icon name="chevron-right" size={14} />
            </button>
          </aside>
        )}

        <h2 className="section-title">Ближайшие списания</h2>

        {/* Subscriptions list */}
        {visibleSubs.length === 0 ? (
          <div style={{ padding: "32px 16px", textAlign: "center", color: "var(--text-2)", fontSize: "var(--tb-fs-body)" }}>
            Подписок не найдено
          </div>
        ) : (
          <ul className="subs">
            {visibleSubs.map((sub) => (
              <li key={sub.merchant_name}>
                <button
                  className="sub"
                  style={{ width: "100%", background: "none", border: "none", textAlign: "left" }}
                  onClick={() => router.push(`/subscription/${encodeURIComponent(sub.merchant_name)}`)}
                >
                  <CategoryIcon category={sub.category} size="md" />
                  <div className="sub__body">
                    <div className="sub__name">{sub.merchant_name}</div>
                    <div className="sub__meta">
                      {sub.status === "active" && <span className="sub__active-dot" />}
                      <span>{formatDateRu(sub.next_payment_date)}</span>
                      <span className="sub__meta-sep" />
                      <span>{daysLabel(daysUntil(sub.next_payment_date, simulationToday))}</span>
                    </div>
                    {sub.status === "possibly_unused" && sub.category === "gaming" && (
                      <span className="badge badge--unused sub__badge">Возможно, не используется</span>
                    )}
                    {sub.status === "price_increased" && (
                      <span className="badge badge--price sub__badge">
                        <Icon name="arrow-up" size={10} strokeWidth={2.5} />
                        Ранее цена выросла
                      </span>
                    )}
                    {isCurrentTrial(sub.status, sub.next_payment_date, simulationToday) && (
                      <span className="badge badge--trial sub__badge">
                        <Icon name="clock" size={10} strokeWidth={2.5} />
                        Пробный
                      </span>
                    )}
                  </div>
                  <div className="sub__right">
                    <span className="sub__price">{formatRub(sub.amount)}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
