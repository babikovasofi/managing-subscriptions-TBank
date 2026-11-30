# Build: stage-21-confidence
Status: complete (react-ts)

## Changed files
- `web/lib/utils.ts`: constants `ISO_DATE_LENGTH`, `PROBABILITY_MIN/MAX`, `PERCENT_SCALE`; `formatConfidencePct`; `PaymentPoint`; `paymentIntervals`. Intervals are computed with `daysUntil`, the first point gets `null`.
- `web/app/subscription/[id]/page.tsx`: the «Почему это подписка» card sits between «Что происходит» and «История списаний». It holds the confidence %, the caption «добавлено вами» for `is_manual`, every reason, and the «Платежи» timeline with «N дн.».
- `web/app/globals.css`: `.why__*` and `.timeline__*` added after `.explain__text`, using existing variables only.
- Not part of the stage: `README.md`. The demo links were moved to Yandex Cloud `https://89.169.136.199.sslip.io` as a separate user request.

## Checks (real results)
- `npm ci`: exit 0.
- `npm run lint`: `✔ No ESLint warnings or errors`.
- `npm run build`: passed, `ƒ /subscription/[id] 5.4 kB 92.7 kB`, 8 static pages.
- Browser (dev server, deployed API, temporary `CLIENT_ID=scripted_01`):
  - Кинопоиск HD: «Уверенность 100%», 2 reasons, 11 points, intervals 31/26/34/29/30/27/32/30/31/29 дн.
  - Яндекс.Музыка: 100%, 3 reasons, 9 points, 8 intervals.
  - Light and dark themes look fine. No errors in the console.
- Node check of the helpers:
  - one point → `daysSincePrev: null`;
  - `[]` → `[]`;
  - pct: NaN→0%, 1.2→100%, 0.994→99%, -1→0%.
- Not checked in the browser: a manual subscription and a trial with n<3. Creating them would change the shared demo DB. They are covered only by the node check and by reading the code.

## Cleanup
- The temporary `CLIENT_ID` was reverted (`scripted_04`).
- `web/.env.local` was deleted.
- The dev server was stopped.
- No API or contract changes.
