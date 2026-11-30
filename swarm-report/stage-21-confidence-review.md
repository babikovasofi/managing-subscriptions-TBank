# Review: stage-21-confidence
Verdict: ship

## Findings
- `README.md:51`, LOW: the Deploy row names Docker Compose and Caddy, but the repo has no `docker-compose*.yml` or `Caddyfile`, so the deploy cannot be reproduced from the repo. Commit the deploy files from the VM in the deploy stage, or soften the wording.
- `web/app/subscription/[id]/page.tsx:245`, LOW: for a manual subscription the caption «добавлено вами» repeats the reason «Добавлено вручную». This is harmless and accepted under B2=a.

## Acceptance unmet
None.

## Tests verified
Verified by reading the code:
- `daysUntil(target, from)` returns target−from, so the gaps come out positive.
- Every CSS variable used exists in both themes.
- A manual subscription gives 100%, 1 reason, 1 point and no gap.
- Empty arrays are guarded.
- The chart and «Что происходит» are unchanged.
- README has no Railway links left.

Not checked by the reviewer: `npm run build`/`lint` and the browser check were not rerun; that evidence comes from the build report. The manual subscription and the trial with n<3 were not checked in the browser.
