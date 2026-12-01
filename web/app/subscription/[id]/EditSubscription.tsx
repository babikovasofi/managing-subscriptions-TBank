"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type FormEvent } from "react";
import { resetSubscriptionOverride, saveSubscriptionOverride } from "@/lib/api";
import type { SubscriptionCategory, SubscriptionResponse } from "@/lib/types";
import { amountError } from "@/lib/validation";
import { useConfirm } from "@/components/ui/ConfirmSheet";
import { CategorySheet, categoryLabel } from "@/components/ui/CategorySheet";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Icon } from "@/components/ui/Icon";

// Match complete HTML number input values, but keep incomplete text intact.
const NUMBER_PATTERN = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;

export interface EditSubscriptionHandle {
  requestClose: () => void;
}

export const EditSubscription = forwardRef<EditSubscriptionHandle, {
  sub: SubscriptionResponse;
  onClose: () => void;
  onSaved: (sub: SubscriptionResponse) => void;
}>(function EditSubscription({ sub, onClose, onSaved }, ref) {
  const [amount, setAmount] = useState(String(sub.amount));
  const [period, setPeriod] = useState(String(sub.period_days));
  const [date, setDate] = useState(sub.next_payment_date);
  const [category, setCategory] = useState(sub.category);
  const [pickingCategory, setPickingCategory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const historyGuard = useRef(false);
  const afterHistoryBack = useRef<(() => void) | null>(null);
  const leaving = useRef(false);

  const amountNumber = Number(amount);
  const periodNumber = Number(period);
  const validAmount = NUMBER_PATTERN.test(amount) && Number.isFinite(amountNumber) && amountNumber > 0;
  const validPeriod = NUMBER_PATTERN.test(period) && Number.isInteger(periodNumber) && periodNumber >= 1 && periodNumber <= 366;
  const changed = [
    (!validAmount || amountNumber !== sub.amount) && "Сумма",
    (!validPeriod || periodNumber !== sub.period_days) && "Период",
    date !== sub.next_payment_date && "Дата",
    category !== sub.category && "Категория",
  ].filter((field): field is string => Boolean(field));
  const changedRef = useRef(changed);
  changedRef.current = changed;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const { confirm, sheet: confirmSheet } = useConfirm();
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;

  function confirmDiscard(title = "Выйти без сохранения?", confirmLabel = "Не сохранять"): Promise<boolean> {
    if (changedRef.current.length === 0) return Promise.resolve(true);
    return confirmRef.current({
      title,
      text: `Изменены: ${changedRef.current.join(", ").toLowerCase()}.`,
      confirmLabel,
      cancelLabel: "Продолжить правку",
      destructive: true,
    });
  }

  function finish(callback: () => void) {
    leaving.current = true;
    if (historyGuard.current) {
      historyGuard.current = false;
      afterHistoryBack.current = callback;
      window.history.back();
    } else {
      callback();
    }
  }

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (changed.length && !historyGuard.current && !leaving.current) {
      window.history.pushState(null, "", window.location.href);
      historyGuard.current = true;
    }
  }, [changed.length]);

  useEffect(() => {
    const onPopState = () => {
      if (afterHistoryBack.current) {
        const callback = afterHistoryBack.current;
        afterHistoryBack.current = null;
        callback();
        return;
      }
      if (!historyGuard.current) return;
      historyGuard.current = false;
      const restoreGuard = () => {
        window.history.pushState(null, "", window.location.href);
        historyGuard.current = true;
      };
      if (pending.current) {
        restoreGuard();
        return;
      }
      void confirmDiscard().then((ok) => {
        if (!ok) {
          restoreGuard();
          return;
        }
        leaving.current = true;
        onCloseRef.current();
        window.history.back();
      });
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!leaving.current && (changedRef.current.length > 0 || pending.current)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const onLinkClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      const link = target instanceof Element ? target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target && link.target !== "_self" || link.hasAttribute("download") || link.href === window.location.href) return;
      if (!pending.current && changedRef.current.length === 0 && !historyGuard.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (pending.current) return;
      const href = link.href;
      void confirmDiscard().then((ok) => {
        if (ok) finish(() => window.location.assign(href));
      });
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onLinkClick, true);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onLinkClick, true);
    };
  }, []);

  function requestClose() {
    if (pending.current) return;
    void confirmDiscard().then((ok) => {
      if (ok) finish(onClose);
    });
  }

  const closeCategoryPicker = useCallback(() => setPickingCategory(false), []);

  useImperativeHandle(ref, () => ({ requestClose }));

  async function run(operation: () => Promise<SubscriptionResponse>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await operation();
      finish(() => onSaved(result));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить изменения");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const amountProblem = amountError(amount);
    if (amountProblem) {
      setError(amountProblem);
      return;
    }
    if (!validPeriod) {
      setError("Период должен быть целым числом от 1 до 366 дней");
      return;
    }
    if (!date) {
      setError("Укажите дату следующего списания");
      return;
    }
    void run(() => saveSubscriptionOverride(sub.client_id, {
      merchant_name: sub.merchant_name, amount: amountNumber, period_days: periodNumber,
      next_payment_date: date, category,
    }));
  }

  return (
    <section className="card edit-sub" aria-labelledby="edit-title">
      <h2 ref={headingRef} className="card__title" id="edit-title" tabIndex={-1}>Исправить подписку</h2>
      <p className="edit-sub__note">Изменения относятся к будущим списаниям и не меняют историю платежей.</p>
      <form onSubmit={submit} noValidate>
        <label htmlFor="edit-amount">Сумма, ₽</label>
        <input id="edit-amount" type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/,/g, "."))} disabled={busy} />
        <label htmlFor="edit-period">Период, дней</label>
        <input id="edit-period" type="text" inputMode="numeric" value={period} onChange={(e) => setPeriod(e.target.value)} disabled={busy} />
        <label htmlFor="edit-date">Дата следующего списания</label>
        <input id="edit-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={busy} />
        <span className="edit-sub__label" id="edit-category-label">Категория</span>
        <button type="button" className="field--picker" aria-labelledby="edit-category-label" aria-haspopup="dialog" onClick={() => setPickingCategory(true)} disabled={busy}>
          <CategoryIcon category={category} size="sm" />
          <span className="field__col field__value">{categoryLabel(category)}</span>
          <Icon name="chevron-right" size={16} className="field__chev" />
        </button>
        {pickingCategory && (
          <CategorySheet
            value={category}
            onSelect={(value: SubscriptionCategory) => { setCategory(value); setPickingCategory(false); }}
            onClose={closeCategoryPicker}
          />
        )}
        {error && <p className="edit-sub__error" role="alert">{error}</p>}
        <div className="edit-sub__buttons">
          <button type="submit" className="btn btn--md btn--primary" disabled={busy}>{busy ? "Сохранение..." : "Сохранить"}</button>
          <button type="button" className="btn btn--md btn--secondary" disabled={busy} onClick={requestClose}>Отмена</button>
          {sub.is_edited && <button type="button" className="btn btn--md btn--ghost" disabled={busy} onClick={() => { void confirmDiscard("Сбросить исправления?", "Сбросить").then((ok) => { if (ok) void run(() => resetSubscriptionOverride(sub.client_id, sub.merchant_name)); }); }}>Сбросить исправления</button>}
        </div>
      </form>
      {confirmSheet}
    </section>
  );
});
