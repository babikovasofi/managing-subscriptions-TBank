"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addManualSubscription, getAnalytics, getSubscriptions } from "@/lib/api";
import type { SubscriptionCategory, ManualSubscriptionRequest } from "@/lib/types";
import { useClient } from "@/lib/ClientContext";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { formatRub } from "@/lib/utils";
import { Icon } from "@/components/ui/Icon";
import { amountError, nameError } from "@/lib/validation";

const ALL_CATEGORIES: { value: SubscriptionCategory; label: string }[] = [
  { value: "streaming_video", label: "Видеостриминг" },
  { value: "streaming_music", label: "Музыка" },
  { value: "cloud_storage",   label: "Облако" },
  { value: "education",       label: "Образование" },
  { value: "gaming",          label: "Игры" },
  { value: "food_delivery",   label: "Доставка" },
  { value: "productivity",    label: "Продуктивность" },
  { value: "reading",         label: "Чтение" },
  { value: "other",           label: "Другое" },
];

export default function AddPage() {
  const router = useRouter();
  const { clientId } = useClient();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState<7 | 30>(30);
  const [category, setCategory] = useState<SubscriptionCategory>("streaming_video");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name: string | null; amount: string | null }>({ name: null, amount: null });
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [bgTotal, setBgTotal] = useState<number | null>(null);
  const [bgCount, setBgCount] = useState<number | null>(null);
  const [bgTotalError, setBgTotalError] = useState(false);

  // Remove body padding for this screen
  useEffect(() => {
    document.body.classList.add("is-sheet-screen");
    return () => document.body.classList.remove("is-sheet-screen");
  }, []);

  // Load background data for the teaser
  useEffect(() => {
    if (!clientId) return;
    let active = true;
    setBgTotal(null);
    setBgTotalError(false);
    getAnalytics(clientId).then((res) => {
      if (active) setBgTotal(res.monthly_total);
    }).catch(() => {
      if (active) setBgTotalError(true);
    });
    getSubscriptions(clientId).then((res) => {
      const visible = res.subscriptions.filter((s) => !s.is_hidden && !s.is_false_positive);
      if (active) setBgCount(visible.length);
    }).catch(() => {
      if (active) setBgCount(null);
    });
    return () => { active = false; };
  }, [clientId]);

  const categoryLabel = ALL_CATEGORIES.find((c) => c.value === category)?.label ?? "Другое";

  const handleSubmit = async () => {
    if (submitting) return;
    const errors = { name: nameError(name), amount: amountError(amount) };
    setFieldErrors(errors);
    if (errors.name || errors.amount) return;
    const amountNum = Number(amount);
    setError(null);
    setSubmitting(true);
    try {
      const data: ManualSubscriptionRequest = {
        merchant_name: name.trim(),
        amount: amountNum,
        period_days: period,
        category,
      };
      await addManualSubscription(clientId, data);
      router.push("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка при добавлении");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Background teaser */}
      <div className="screen" style={{ position: "relative", minHeight: "100dvh" }}>
        <div className="add-bg-hero">
          <div className="add-bg-hero__label">Подписки и сервисы</div>
          <div className="add-bg-hero__sum">
            {bgTotal !== null ? formatRub(bgTotal) : "—"}
          </div>
          <div className="add-bg-hero__meta">
            {bgCount !== null ? `${bgCount} активных` : ""}
          </div>
          {bgTotalError && <div role="status">Не удалось загрузить сумму за месяц.</div>}
        </div>
      </div>

      {/* Backdrop */}
      <div className="sheet-backdrop" onClick={() => router.push("/")} />

      {/* Sheet */}
      <div className="sheet">
        <div className="sheet__grabber" />
        <div className="sheet__header">
          <div className="sheet__title">Добавить подписку</div>
          <button className="sheet__close" onClick={() => router.push("/")} aria-label="Закрыть">
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="sheet__body">
          {/* Name field */}
          <div className={`field${name ? " field--filled" : ""}${fieldErrors.name ? " field--invalid" : ""}`}>
            <input
              className="field__input"
              type="text"
              placeholder=" "
              value={name}
              onChange={(e) => { setName(e.target.value); setFieldErrors((f) => ({ ...f, name: null })); }}
              id="add-name"
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "add-name-error" : undefined}
            />
            <label className="field__label" htmlFor="add-name">Название сервиса</label>
            {fieldErrors.name && <div className="field__error" id="add-name-error" role="alert">{fieldErrors.name}</div>}
          </div>

          {/* Amount field */}
          <div className={`field${amount ? " field--filled" : ""}${fieldErrors.amount ? " field--invalid" : ""}`}>
            <input
              className="field__input"
              type="text"
              inputMode="decimal"
              placeholder=" "
              value={amount}
              onChange={(e) => { setAmount(e.target.value.replace(/,/g, ".")); setFieldErrors((f) => ({ ...f, amount: null })); }}
              id="add-amount"
              style={{ paddingRight: "24px" }}
              aria-invalid={Boolean(fieldErrors.amount)}
              aria-describedby={fieldErrors.amount ? "add-amount-error" : undefined}
            />
            <label className="field__label" htmlFor="add-amount">Сумма</label>
            <span className="field__suffix">₽</span>
            {fieldErrors.amount && <div className="field__error" id="add-amount-error" role="alert">{fieldErrors.amount}</div>}
          </div>

          {/* Period segmented control */}
          <div className="field--period">
            <span className="field__label-static">Период списания</span>
            <div className="segmented">
              <button
                className={`segmented__item${period === 7 ? " segmented__item--active" : ""}`}
                onClick={() => setPeriod(7)}
                type="button"
              >
                Неделя
              </button>
              <button
                className={`segmented__item${period === 30 ? " segmented__item--active" : ""}`}
                onClick={() => setPeriod(30)}
                type="button"
              >
                Месяц
              </button>
            </div>
          </div>

          {/* Category picker */}
          <button
            className="field--picker"
            style={{ width: "100%", border: "none", background: "none", textAlign: "left" }}
            onClick={() => setShowCategoryPicker((v) => !v)}
            type="button"
          >
            <CategoryIcon category={category} size="sm" />
            <div className="field__col">
              <div className="field__hint">Категория</div>
              <div className="field__value">{categoryLabel}</div>
            </div>
            <span className="field__chev">
              <Icon name="chevron-right" size={16} strokeWidth={1.75} />
            </span>
          </button>

          {/* Category picker expanded */}
          {showCategoryPicker && (
            <div style={{
              background: "var(--surface-2)",
              borderRadius: "var(--tb-radius-lg)",
              overflow: "hidden",
              marginTop: "4px",
            }}>
              {ALL_CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    width: "100%",
                    padding: "12px 16px",
                    background: cat.value === category ? "var(--surface-3)" : "transparent",
                    border: "none",
                    textAlign: "left",
                    cursor: "pointer",
                    fontSize: "var(--tb-fs-bodyL)",
                    color: "var(--text-1)",
                    fontWeight: cat.value === category ? "700" : "500",
                    fontFamily: "inherit",
                  }}
                  onClick={() => {
                    setCategory(cat.value);
                    setShowCategoryPicker(false);
                  }}
                  type="button"
                >
                  <CategoryIcon category={cat.value} size="sm" />
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Error message */}
          {error && (
            <div role="alert" style={{
              padding: "12px 16px",
              background: "var(--tb-negative-bg)",
              borderRadius: "var(--tb-radius-md)",
              color: "var(--tb-negative)",
              fontSize: "var(--tb-fs-sm)",
              marginTop: "8px",
            }}>
              {error}
            </div>
          )}
        </div>

        <div className="sheet__footer">
          <button
            className="btn btn--lg btn--primary btn--block"
            onClick={handleSubmit}
            disabled={submitting}
            type="button"
          >
            {submitting ? "Добавление..." : "Добавить подписку"}
          </button>
        </div>
      </div>
    </>
  );
}
