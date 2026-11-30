# Plan: Этап 21 — уверенность в % и блок «Почему это подписка»   (slug: stage-21-confidence)
Status: approved 2026-11-30 (B1=a, B2=a, B3=a)

## TL;DR
Change is frontend-only (`web/`). API, contract and ML stay as they are: `reasons`, `ml_probability`, `price_history` and `is_manual` are already in the response. The details screen gets a new card «Почему это подписка» between «Что происходит» and «История списаний». The card shows the confidence line, every item of `reasons`, and a vertical timeline of payments from `price_history` with «N дн.» written between neighbouring payments. The existing chart is not touched.

## Acceptance criteria
1. For `scripted_01`, the details screen of «Кинопоиск HD» shows the line «Уверенность NN%». The rounding rule is blocker B2.
2. The card lists **all** `reasons[]`, not only `reasons[0]`. Кинопоиск has 2 reasons and Яндекс.Музыка has 3.
3. The timeline shows each `price_history` entry, sorted by date, as `formatDateRu` + `formatRub`. Between neighbours it shows «N дн.» (for Кинопоиск that is 26–34 дн.; e.g. 2025-07-27→2025-08-27 = 31, 2025-08-27→2025-09-22 = 26).
4. A manual subscription (`is_manual`) shows 100%, the reason «Добавлено вручную», one point and no interval. No errors in the console.
5. With 1–2 points (trial, n<3) there is no NaN and no crash. An empty `reasons` or `price_history` hides its part of the card.
6. «Что происходит», the history chart and the actions work as before.
7. `cd web && npm run build` passes; `npm run lint` has no new warnings.

## Plan
1. Orchestrator: set the 3 items of stage 21 to `[~]` in AGENTS.md §18, plan → `approved`, commit `chore: start stage 21 confidence`.
2. `web/lib/utils.ts` (react-ts):
   - Constants with no magic numbers.
   - `formatConfidencePct(p: number): string`: clamp to 0..1, round according to B2.
   - `paymentIntervals(history: PriceHistoryEntry[]): { date; amount; daysSincePrev: number | null }[]`: sort by date, compute intervals **only** through the existing `daysUntil` on `date.slice(0,10)` (local T00:00:00, no mixing with UTC). An interval of 0 is allowed. The first point gets `null`.
3. `web/app/subscription/[id]/page.tsx` (react-ts): the card «Почему это подписка»:
   - Line «Уверенность NN%». For `is_manual`, add the caption «добавлено вами» (see B2 for a trial without ML).
   - `<ul>` of all `sub.reasons` (key = index), hidden when empty.
   - Subheading «Платежи» and the vertical timeline: date, amount, then «N дн.» between rows. Every point is shown, with no collapse.
   - Do not touch the chart or its month grouping.
4. `web/app/globals.css` (react-ts): BEM classes `.why__*`, `.timeline__*` next to the `.explain__*` block. Existing CSS variables only. Light and dark themes.
5. Checks:
   - `npm run build` and `npm run lint`.
   - Visual check: `npm run dev` with `NEXT_PUBLIC_API_URL=https://89.169.136.199.sslip.io` in `web/.env.local` (gitignored, CORS `*`). Client per B1. Python is not on PATH, so there is no local API.
   - Cases: Кинопоиск and Яндекс.Музыка at `scripted_01`, a manual subscription via /add, a trial with n<3.
6. Review, then `[x]` in AGENTS.md §18, then commit `feat: show confidence and why-subscription block on details`.

Affected files: `web/lib/utils.ts`, `web/app/subscription/[id]/page.tsx`, `web/app/globals.css`, `AGENTS.md` (Progress only).
No tests: `web/` has no test framework, and adding one is out of scope. The helpers are pure functions.

## Blockers
- **B1. `scripted_01` cannot be opened from the UI.** `web/lib/ClientContext.tsx:6` is hardcoded to `CLIENT_ID="scripted_04"` and there is no switcher (removed in f4a7db2; AGENTS.md §16 is out of date). Options:
  (a) temporarily swap the constant for the check and do not commit it (default);
  (b) add a `?client=` override (a new feature);
  (c) restate the criterion for `scripted_04`.
- **B2. The percentage is always 100%.** ML gives ≈0.9999. Manual subscriptions and trials from `detect_pending_trials` get a hardcoded 1.0 without a classifier. Options:
  (a) `Math.round`, so 100% everywhere (default, honest but flat);
  (b) floor with a 99% cap for ML values below 1.0;
  (c) for sources without ML, show the source instead of a %: «Добавлено вручную» or «Правило: пробный период». A trial can be told apart on the frontend only by a heuristic (`trial_ending && price_history.length < 3 && ml_probability === 1`). A clean solution needs a `detection_source` field in the API, which means changing the contract, the cache, init_db and a redeploy.
- **B3. Non-active statuses have no reason about regularity.** For `price_increased`, `reasons` holds only the price increase and «подписочный сервис» (`ml/pipeline/status.py:199-212`), and «Что происходит» already shows `reasons[0]`, so it is duplicated. Options:
  (a) as is: the timeline explains the regularity, and the duplication is accepted (default);
  (b) a frontend summary line «N платежей, медианный интервал X дн.» computed from `price_history` (not a new reason);
  (c) change the pipeline so the regularity reason is always included (ML change, needs init_db and a redeploy).

## Out of scope
- Changes to the API, contract or ML, unless B2(c) or B3(c) is chosen.
- A client switcher, unless B1(b) is chosen.
- % on the list card, analytics or notifications.
- Fixing the month grouping of the chart.
- Stage 22.
- Deploy and leftovers from Railway.
- Redeploying the VM is a separate step for the user after merge.

## Assumptions
- «в карточке/деталях» means the details screen. The acceptance criteria check only that screen.
- Only the % from `ml_probability` is shown. The `confidence` high/low enum is not shown.
- The timeline uses the raw `price_history` entries, not grouped by month.
- The temporary `CLIENT_ID` swap and `web/.env.local` are not committed.
