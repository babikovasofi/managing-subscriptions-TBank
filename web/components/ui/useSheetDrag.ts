"use client";

import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from "react";

const CLOSE_DISTANCE_PX = 80;
const CLOSE_VELOCITY_PX_PER_MS = 0.5;
const INTERACTIVE = "button, a, input, select, textarea, label, [role=option]";

/**
 * Swipe-down-to-dismiss for `.sheet`. The backdrop (previous sibling) fades in
 * proportion to the drag. Drags that start on controls or inside a scrolled list are ignored.
 */
export function useSheetDrag(onClose: () => void) {
  const drag = useRef<{ id: number; startY: number; startT: number; dy: number; el: HTMLElement } | null>(null);

  const apply = (el: HTMLElement, dy: number, animate: boolean) => {
    el.style.transition = animate ? "transform .2s ease" : "none";
    el.style.transform = dy ? `translate(-50%, ${dy}px)` : "";
    const backdrop = el.previousElementSibling;
    if (backdrop instanceof HTMLElement && backdrop.classList.contains("sheet-backdrop")) {
      backdrop.style.transition = animate ? "opacity .2s ease" : "none";
      backdrop.style.opacity = dy ? String(Math.max(0, 1 - dy / el.offsetHeight)) : "";
    }
  };

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as Element;
    if (target.closest(INTERACTIVE)) return;
    const scroller = target.closest(".sheet__body, .category-sheet__list");
    if (scroller && scroller.scrollTop > 0) return;
    drag.current = { id: event.pointerId, startY: event.clientY, startT: event.timeStamp, dy: 0, el: event.currentTarget };
  }, []);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    state.dy = Math.max(0, event.clientY - state.startY);
    if (state.dy > 4 && !state.el.hasPointerCapture(event.pointerId)) state.el.setPointerCapture(event.pointerId);
    apply(state.el, state.dy, false);
  }, []);

  const onPointerEnd = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    const velocity = state.dy / Math.max(1, event.timeStamp - state.startT);
    if (event.type === "pointerup" && (state.dy > CLOSE_DISTANCE_PX || (state.dy > 20 && velocity > CLOSE_VELOCITY_PX_PER_MS))) {
      apply(state.el, state.el.offsetHeight, true);
      window.setTimeout(onClose, 180);
    } else {
      apply(state.el, 0, true);
    }
  }, [onClose]);

  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd };
}
