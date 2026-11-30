# Independent review: stage 22

verdict: rework
findings:
  - "api/app/schemas.py:125 — HIGH: A finite amount of 1e308 with period_days=1 passes validation but overflows the monthly calculation; api/app/main.py:489 commits it before response serialization fails, leaving subsequent reads broken. Reject values whose derived totals are non-finite before committing; test create and edit without changing stored state."
  - "web/app/page.tsx:42 — MED: The savings card includes trial subscriptions and gaming subscriptions regardless of confidence. Reproduce with a trial or low-confidence unused subscription: the displayed savings exceeds the approved high-confidence unused total. Use the same eligibility as analytics."
  - "api/tests/test_stage22.py:86 — MED: Validation tests omit finite amounts that overflow derived values, so they miss persistent read failures. Add boundary and post-failure state tests."
  - "web/app/subscription/[id]/EditSubscription.tsx:1 — MED: Required browser interactions, narrow viewport, both themes and keyboard accessibility were not verified. Run them against isolated local fixtures or record an explicit acceptance exception."
acceptance_unmet: [2, 9, 10]
tests_verified: "No independent execution; build report records isolated backend, lint and build checks, but browser checks were blocked."

## Independent re-review after rework

verdict: rework

findings:
  - "web/app/subscription/[id]/page.tsx:193 — MED: A trial edited to a date outside the 0–7-day window still displays the prominent «Пробный период» badge, without a historical label. Apply the date-window rule or explicitly label it as historical."
  - "web/app/subscription/[id]/page.tsx:198 — MED: After changing a possibly-unused subscription to a non-gaming category, the hero still displays an unqualified unused badge. Label it as historical, or suppress it for non-gaming categories."
  - "web/lib/utils.ts:27 — MED: Valid past dates are displayed as «сегодня». Edit the next-payment date to yesterday: details and list incorrectly claim payment is today. Distinguish overdue dates; add a UI regression test."
  - "api/init_db.py:55 — MED: Projected-total validation reserves the current cache base, but a later rebuild can replace it with a larger base that makes aggregate totals overflow. Reproduce by saving large valid overrides/manual values, then rebuilding with a larger cached base; reset or analytics can fail after the cache is committed. Validate the rebuilt effective and reset projections before committing, with an isolated rebuild regression test."

acceptance_unmet: [1, 2, 4, 5, 9]
tests_verified: "26 isolated backend tests passed independently. Browser, lint and build results were not independently rerun; build report records them."

## Final independent review

**Verdict: rework**

- MED `web/lib/utils.ts:5`: decimal values are rounded in cards/details (10.50 displayed as 11 ₽).
- MED `web/lib/utils.ts:25`: past date displayed as today.
- MED `web/app/subscription/[id]/page.tsx:200`: trial badge remains current-sounding outside the 0–7-day window.
- LOW `api/init_db.py:55–85`: cache rebuild may cause non-finite aggregate after extreme user amounts; theoretical, not independently reproduced.

Independent reviewer ran backend tests: 26 passed, and diff check passed; browser/lint/build not independently run by reviewer. Non-gaming unused label now historical; decimal comma conversion present. Full ML pipeline not run.

## Publication review

**Verdict: ship.** No blocking findings. User explicitly waived the requirement to expose scripted_01 through the UI; the fixed demo client is retained. Reviewer independently ran `git diff --check`. Build evidence: 44 isolated backend tests, frontend lint and production build passed; full ML pipeline was not run.
