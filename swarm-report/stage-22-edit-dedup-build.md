# Build: stage 22 edit and dedup

Status: implemented, independent review pending; not approved for merge.

## Scope and execution
- Contract: `docs/api_contract.md`, `docs/api_samples/*_subscriptions.json` document override/reset, validation, deduplication and `is_edited`.
- Backend executor: `api/app/main.py`, `api/app/schemas.py`, `api/db/models.py`, `api/db/migrations.py`, `api/init_db.py`, `ml/pipeline/analytics.py`; tests `api/tests/test_stage22.py`, `api/requirements-dev.txt`.
- Frontend executor: `web/lib/api.ts`, `web/lib/types.ts`, `web/app/add/page.tsx`, `web/app/page.tsx`, `web/app/globals.css`, `web/app/subscription/[id]/page.tsx`, `web/app/subscription/[id]/EditSubscription.tsx`.

## Checks actually run by orchestrator
- `.venv/bin/python -m pytest -q api/tests`: **22 passed**, 13 deprecation warnings (Python 3.13.15), isolated SQLite. Rebuild test uses a stub pipeline; it checks replacement and invocation, not ML quality.
- `cd web && npm run lint`: passed, no ESLint warnings or errors (Node v26.0.0, npm 11.12.1).
- `cd web && NEXT_PUBLIC_API_URL=http://localhost:8000 npm run build`: passed, Next.js 14.2.35.
- `git diff --check`: passed.
- Full ML pipeline not run: local libomp unavailable per backend executor; no retraining or independent ML quality evaluation.
- Browser scenarios **not run**: in-app browser attempt returned `browser.unsupported: Browser engine unavailable: no compatible browser engine is published (expected revision 31, manifest served 156.0.26.32)`. Therefore narrow viewport, themes, keyboard and UI interactions are not confirmed.
- Shared demo was not used for tests. The separate guarded cleanup of «П» was not performed: current exact row, references, safe backup and confirmed VM access remain prerequisites.

The build and results do not establish production banking readiness. No feature commit, push or merge was performed.

## Rework after independent review
- First review verdict: `rework`, see `stage-22-edit-dedup-review.md`. The user authorized fixing overflow and interface findings.
- Backend regression verification by orchestrator: `.venv/bin/python -m pytest -q api/tests` — **26 passed**, 17 deprecation warnings; `git diff --check` passed.
- Frontend executor reports lint/build passed; browser with local Chromium/Playwright and mocked API exercised savings eligibility, edit/cancel/error/save/reset, duplicate 409, theme switching, keyboard and 375 px. This did not use the real API or shared database.
- A 29 px overflow on the 375 px details badge was found and sent back for repair. Follow-up pending.

## Rework follow-up
- Details price/badge now wraps at narrow widths. Executor reports headless Chromium/Playwright at 375 px in both themes: document width 375 px and badge within viewport.
- Executor also reports a real local FastAPI with a separate temporary SQLite fixture: automatic/manual edit and reset, retained historical reason, no non-gaming savings, duplicate 409. Temporary services stopped. No shared database/demo writes. Earlier mocked-browser tests covered cancel, error retaining input, keyboard and theme switch.
- Orchestrator reran backend: **26 passed** (17 deprecation warnings); frontend lint and production build passed; `git diff --check` passed. Node v26.0.0, npm 11.12.1, Python 3.13.15.
- Independent re-review pending. No ML retraining or full-pipeline quality evaluation. Guarded live cleanup of «П» remains unperformed: VM access not established.

## Final rework
- Decimal comma normalised to dot; UI retains fractional kopecks, past dates do not say today, and trial badge is limited to 0–7 days. Executor reports isolated browser checks on list/details/history/analytics, date and trial boundaries (0, 7, 8); initial ambiguous test selector fixed before successful run.
- Rebuild overflow confirmed and addressed by validating effective and reset projections in the cache replacement transaction. Regression coverage includes history, hidden records and reappearing overrides.
- Orchestrator reran `.venv/bin/python -m pytest -q api/tests`: **30 passed**, 25 deprecation warnings; frontend lint and production build passed; `git diff --check` passed.
- Local manual testing uses a separate fixture database, not the shared demo. Actual live cleanup «П» still not done; VM access not confirmed. Full ML pipeline/training not run.

## Comprehensive monetary rework
- API executor audited notification, summary, historical price reasons and monthly-delta text formatting for kopecks. Known historical templates are projected from actual historical evidence; unknown stored templates remain unchanged, as their precise inputs cannot be inferred reliably.
- Frontend executor audited numeric displays and manual creation, adding comma normalisation. Browser checks against mocks covered list, details, history, chart, analytics, manual input and incoming notification text.
- Orchestrator ran `.venv/bin/python -m pytest -q api/tests`: **42 passed** (25 deprecation warnings); frontend lint and production build passed; `git diff --check` passed. No fresh model training or shared demo writes.

## Consistency rework
- Trial evidence is presented as a historical forecast with its original date, tested through edit/reset; historical cache and classification remain unchanged.
- Home now takes monthly total from analytics API instead of summing individually rounded amounts. Executor verified 304.40 versus the formerly displayed 304.41 with isolated browser mocks, including loading failures and retry.
- Orchestrator: **43 backend tests passed** (25 deprecation warnings); frontend lint/build and `git diff --check` passed.

## Follow-up consistency checks
- Trial historical amount for n<3 now uses cached base amount; test covers historical 100→1 and expected 299 before/after edit/reset.
- Home savings and add-page total use analytics API aggregates; frontend category/trial sums use unrounded amounts. Executor verified two 100/30 gaming services consistently show 202.93 across screens with mocks, plus errors/retry.
- Orchestrator: **44 backend tests passed** (25 warnings); frontend lint/build and `git diff --check` passed.

## Trial window consistency
- Executor checked trial presentation across web, limiting active trial status and current trial savings to days 0–7. Isolated mocked Chrome checked -1, 0, 7 and 8 days across list, details and analytics; browser scripts were temporary and are not committed.
- Orchestrator reran backend tests: **44 passed**, 25 warnings; frontend lint and build and `git diff --check` passed.

## Simulation date and savings consistency
- Web consumes API `simulation_today` with loading/error/retry; potential savings follows analytics API (trial shown separately). Isolated mocked browser checks 2027-02-10 and trial offsets -1,0,7,8, error and retry.
- Orchestrator reran backend tests: **44 passed**, 25 warnings; frontend lint/build and `git diff --check` passed.

## Publication decision
- User explicitly waived the requirement to expose scripted_01 in the UI and requested publication without further features. Independent review returned **ship**.
- Last recorded verification: 44 isolated backend tests passed, 25 warnings; frontend lint, build and diff check passed. Full ML pipeline not run.
- Live cleanup of «П» not performed: VM database access not established. This remains separate from local test fixtures.
