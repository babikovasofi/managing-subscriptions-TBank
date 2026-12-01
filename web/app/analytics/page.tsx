"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getAnalytics, getSubscriptions } from "@/lib/api";
import type {
  AnalyticsResponse,
  SubscriptionResponse,
  SubscriptionCategory,
} from "@/lib/types";
import { useClient } from "@/lib/ClientContext";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { formatRub, isCurrentTrial, unroundedMonthlyAmount } from "@/lib/utils";
import { Icon } from "@/components/ui/Icon";
import { SkeletonHero, SkeletonList } from "@/components/ui/Skeleton";

const CAT_COLORS: Record<SubscriptionCategory, string> = {
  streaming_video: "#FFDD2D",
  streaming_music: "#A855F7",
  cloud_storage:   "#3B82F6",
  education:       "#10B981",
  gaming:          "#F59E0B",
  food_delivery:   "#EF4444",
  productivity:    "#6366F1",
  reading:         "#14B8A6",
  other:           "#9CA3AF",
};

const CAT_LABELS: Record<SubscriptionCategory, string> = {
  streaming_video: "Видео",
  streaming_music: "Музыка",
  cloud_storage:   "Хранилище",
  education:       "Обучение",
  gaming:          "Игры",
  food_delivery:   "Доставка",
  productivity:    "Продуктивность",
  reading:         "Чтение",
  other:           "Другое",
};

export default function AnalyticsPage() {
  const router = useRouter();
  const { clientId, simulationToday } = useClient();
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [subscriptions, setSubscriptions] = useState<SubscriptionResponse[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clientId) return;
    setLoading(true);
    Promise.all([getAnalytics(clientId), getSubscriptions(clientId)])
      .then(([an, subs]) => {
        setAnalytics(an);
        setSubscriptions(subs.subscriptions.filter((s) => !s.is_hidden && !s.is_false_positive));
      })
      .finally(() => setLoading(false));
  }, [clientId]);

  if (loading || !analytics) {
    return (
      <div className="screen">
        <header className="top-bar">
          <div className="top-bar__spacer" />
          <div className="top-bar__center">Аналитика</div>
          <div className="top-bar__spacer" />
        </header>
        <SkeletonHero />
        <SkeletonList rows={4} label="Загружаем аналитику" />
      </div>
    );
  }

  // Donut computation
  const catTotals = new Map<SubscriptionCategory, number>();
  for (const s of subscriptions) {
    const prev = catTotals.get(s.category) ?? 0;
    catTotals.set(s.category, prev + unroundedMonthlyAmount(s.amount, s.period_days));
  }
  const catEntries = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1]);
  const total = analytics.monthly_total || 1;

  // Build conic-gradient
  let accumulated = 0;
  const gradientParts: string[] = [];
  for (const [cat, amt] of catEntries) {
    const pct = (amt / total) * 100;
    gradientParts.push(
      `${CAT_COLORS[cat]} ${accumulated.toFixed(1)}% ${(accumulated + pct).toFixed(1)}%`
    );
    accumulated += pct;
  }
  const conicGradient = `conic-gradient(${gradientParts.join(", ")})`;

  const trialSubs = subscriptions.filter((s) => isCurrentTrial(s.status, s.next_payment_date, simulationToday));

  return (
    <div className="screen">
      <header className="top-bar">
        <div className="top-bar__spacer" />
        <div className="top-bar__center">Аналитика</div>
        <div className="top-bar__spacer" />
      </header>

      {/* Hero */}
      <section className="an-hero">
        <div className="an-hero__label">Подписки в месяц</div>
        <div className="an-hero__sum">
          {formatRub(analytics.monthly_total)}
          <span className="an-hero__sum-suffix">/ мес</span>
        </div>
        <div className="an-hero__meta">
          {subscriptions.length} активных подписок
        </div>
      </section>

      {/* Donut chart */}
      {catEntries.length > 0 && (
        <div className="donut-card">
          <div className="donut" style={{ background: conicGradient }}>
            <div className="donut__center">
              <div
                className="donut__center-value"
                style={{ fontSize: "48px", fontWeight: "800", lineHeight: 1 }}
              >
                {subscriptions.length}
              </div>
              <div className="donut__center-label">подписок</div>
            </div>
          </div>
          <div className="legend">
            {catEntries.slice(0, 5).map(([cat, amt]) => (
              <div key={cat} className="legend__item">
                <span
                  className="legend__swatch"
                  style={{
                    background: CAT_COLORS[cat],
                    display: "inline-block",
                    width: "10px",
                    height: "10px",
                    borderRadius: "3px",
                    flexShrink: 0,
                  }}
                />
                <span className="legend__label">{CAT_LABELS[cat]}</span>
                <span className="legend__value">{formatRub(amt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top-3 */}
      {analytics.top_3.length > 0 && (
        <>
          <h2 className="section-title">Топ расходов</h2>
          <ul className="rank-list">
            {analytics.top_3.map((item, i) => (
              <li key={item.merchant_name}>
                <button
                  className="rank"
                  style={{ width: "100%", background: "none", border: "none", textAlign: "left" }}
                  onClick={() => router.push(`/subscription/${encodeURIComponent(item.merchant_name)}`)}
                >
                  <span className="rank__no">{i + 1}</span>
                  <CategoryIcon category={item.category} size="md" />
                  <div className="rank__body">
                    <div className="rank__name">{item.merchant_name}</div>
                    <div className="rank__pct">
                      {Math.round((item.monthly_amount / total) * 100)}% от бюджета
                    </div>
                  </div>
                  <span className="rank__price">{formatRub(item.monthly_amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Savings insight */}
      {analytics.recommendations.length > 0 && (
        <>
          <h2 className="section-title">Можно сэкономить</h2>
          <div className="save-insight">
            <div className="save-insight__head">
              <div className="cat-icon cat-icon--sm cat-icon--summary">
                <Icon name="star" size={18} />
              </div>
              <div>
                <div className="save-insight__amount">{formatRub(analytics.potential_savings)}</div>
                <div className="save-insight__caption">потенциальная экономия в месяц</div>
              </div>
            </div>
            <ul className="save-insight__list">
              {analytics.recommendations.map((rec) => (
                <li key={rec.merchant_name} className="save-insight__item">
                  <span className="save-insight__dot" />
                  <span>
                    <b>{rec.merchant_name}</b> — {rec.text}{" "}
                    <span style={{ color: "var(--text-3)" }}>({formatRub(rec.monthly_amount)}/мес)</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {trialSubs.length > 0 && (
        <>
          <h2 className="section-title">Пробный период</h2>
          <div className="save-insight">
            <ul className="save-insight__list">
              {trialSubs.map((s) => (
                <li key={s.merchant_name} className="save-insight__item">
                  <span className="save-insight__dot" />
                  <span>
                    <b>{s.merchant_name}</b> — пробный период заканчивается, ожидается списание{" "}
                    <span style={{ color: "var(--text-3)" }}>({formatRub(s.amount)})</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
