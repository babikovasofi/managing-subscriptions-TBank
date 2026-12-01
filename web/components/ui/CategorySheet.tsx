"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { SubscriptionCategory } from "@/lib/types";
import { CategoryIcon } from "./CategoryIcon";
import { Icon } from "./Icon";
import { useSheetDrag } from "./useSheetDrag";

export const CATEGORY_OPTIONS: { value: SubscriptionCategory; label: string }[] = [
  { value: "streaming_video", label: "Видеостриминг" },
  { value: "streaming_music", label: "Музыкальный стриминг" },
  { value: "cloud_storage", label: "Облачное хранилище" },
  { value: "education", label: "Образование" },
  { value: "gaming", label: "Игры" },
  { value: "food_delivery", label: "Доставка еды" },
  { value: "productivity", label: "Продуктивность" },
  { value: "reading", label: "Чтение" },
  { value: "other", label: "Другое" },
];

export function categoryLabel(value: SubscriptionCategory): string {
  return CATEGORY_OPTIONS.find((c) => c.value === value)?.label ?? "Другое";
}

/** Bottom sheet with the category list; replaces the system select. */
export function CategorySheet({ value, onSelect, onClose }: {
  value: SubscriptionCategory;
  onSelect: (value: SubscriptionCategory) => void;
  onClose: () => void;
}) {
  const selectedRef = useRef<HTMLButtonElement>(null);
  const dragHandlers = useSheetDrag(onClose);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    selectedRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus({ preventScroll: true });
    };
  }, [onClose]);

  return createPortal(
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div {...dragHandlers} className="sheet category-sheet" role="dialog" aria-modal="true" aria-labelledby="category-sheet-title">
        <div className="sheet__grabber" />
        <div className="sheet__header">
          <div className="sheet__title" id="category-sheet-title">Категория</div>
          <button type="button" className="sheet__close" onClick={onClose} aria-label="Закрыть">
            <Icon name="x" size={16} />
          </button>
        </div>
        <ul className="category-sheet__list" role="listbox" aria-labelledby="category-sheet-title">
          {CATEGORY_OPTIONS.map((option) => {
            const selected = option.value === value;
            return (
              <li key={option.value}>
                <button
                  ref={selected ? selectedRef : undefined}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className="row category-sheet__row"
                  onClick={() => onSelect(option.value)}
                >
                  <CategoryIcon category={option.value} size="sm" />
                  <span className="row__body row__title">{option.label}</span>
                  {selected && <Icon name="check" size={20} className="category-sheet__check" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>,
    document.body,
  );
}
