# Build: project-onboarding
Status: complete; independent review ship

## Approved scope and steering
Documentation-only task approved by user. User requested Vercel sharing and explicitly authorized README/documentation commit and push. During build colleague merged PR #3; git pull --ff-only advanced main from 4fc1521 to c434d9d2faad87b7634c8d1a25ad33677848a8f7. Final guide describes stage 21 as merged, not merely planned. Later user requested brevity, plain language and inline term explanations; final source has ten short topics, checklist and three diagrams.

## Files
- README.md: working demo and public guide links; current implementation, honest quality scope, explicit local API URL, commands, known gaps and deployment limits.
- docs/project-guide.archify.md: editable concise Russian guide, citations pinned to current main, USM, tasks and defense answers.
- docs/project-guide-architecture.json: readable two-row native preparation graph with source evidence.
- docs/project-guide.html: standalone generated page with embedded screenshots, diagrams, themes, message playback and checklist controls.
- docs/assets/project-guide/: five genuine live full-page PNG captures, a contact sheet and capture provenance manifest. Captures used isolated installed Chrome, GET-only request allowlist, no personal profile or live writes.
- swarm-report/project-onboarding-plan.md: plan and approved steering.
- swarm-report/project-onboarding-review.md: to be written from independent review.

## Actual checks
- git pull --ff-only succeeded; stage 21 now in main.
- Archify finalize explainer: validate/deliver/check pass, zero diagnostics; built-in browser-check not requested. Native architecture source compiled as part of explainer.
- Separate real Google Chrome/Playwright checks: offline load at 1440x1000 and 390x844, no page exceptions; document widths equal viewport widths (no horizontal page overflow); embedded image loaded. Diagrams inspected visually; initial too-wide diagram replaced with two-row layout.
- Real live screenshot captures: five screens loaded, no captured page exceptions or failed requests. Synthetic demo profile scripted_04 had a manual test artifact «П», explicitly warned about, never removed. The live details capture predates any confirmed stage-21 deployment.
- Public Vercel guide: anonymous GET returns HTTP 200 without login redirect; bytes equal local docs/project-guide.html. Only index.html and six PNG files uploaded to dedicated static project. No repository checkout, database, token or internal logs uploaded. HTML includes only intentionally embedded public source citations and excerpts.
- Public HTML scan: no /Users/, /private/, file:// or VERCEL_TOKEN. Source references are public repository-relative paths pinned to main.
- Frontend lint/build passed in the earlier audit before merge, not presented as fresh checks of documentation. ML was not retrained; local LightGBM import is blocked by missing libomp.

## Publication
- Public stable URL: https://tbank-project-guide-eva-abd0.vercel.app/
- Dedicated deployment: https://tbank-project-guide-nuysgcch5-eva-abd0.vercel.app/
- Dedicated guide project authentication was initially enabled by Vercel defaults; changed to public only for this newly created static guide as required for sharing. Application and other projects untouched.
- Credentials came from existing environment; never printed, stored in repo or embedded in outputs.

## Scope and limitations
Application code, AGENTS.md, model/data, remote application deployment and database unchanged. User did not separately authorize AGENTS/start-progress edits, so no status was fabricated there. Prior .archify/ audit artifacts excluded from commit. Documentation generated companion receipt kept outside tracked delivery; receipts and browser evidence remain in session temp directory. Original screenshot links resolve after approved git push. Current guide is a dated snapshot, not an automatic status monitor.

## Final checks
- Public Chrome interaction test: HTTP 200, no login redirect, checkbox state changes, dark theme applies, interactive diagram opens in one dialog, no page exceptions.
- Ten README local links resolve. Capture manifest parses as JSON and records SHA-256 for all five originals.
- Independent review verdict: ship; findings and unmet acceptance criteria empty. Reviewer verified source/privacy/scope independently; did not rerun browser or Vercel checks.
- User explicitly authorized documentation push; final commit excludes prior .archify outputs and temporary generated receipts.
