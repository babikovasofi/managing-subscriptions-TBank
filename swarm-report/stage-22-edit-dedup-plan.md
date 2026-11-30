# Plan: Stage 22 — edit subscriptions and prevent duplicates
Status: approved 2026-11-30 — execute in a separate fresh session

## TL;DR
Implement stage 22 in a new branch, with separate persistent overrides, pencil/edit form and reset. Prevent duplicate manual additions by client + service name and return one effective subscription consistently across list, analytics and notifications. Write isolated tests and run independent review. This file is a self-contained handoff to another session; this session does not implement application changes.

## Starting state and sources
- Repository: https://github.com/babikovasofi/managing-subscriptions-TBank
- Planning baseline: main e8d5b6c (stage 21 merged through c434d9d / PR #3). Re-fetch before execution; do not assume this SHA stays current.
- Read AGENTS.md fully, docs/TZ.md, docs/api_contract.md, .memory-bank/index.md, then this plan. Old reports may describe pre-stage-21 behavior; code of the current branch is implementation evidence.
- Stage 21 is complete in main: confidence percentage, all reasons and individual payment timeline. Preserve it.
- Stage 22 currently absent. Cache, user actions and manual subscriptions use separate SQLite tables. Manual creation currently upserts an existing manual row and does not reject a matching cache row. Change that contract explicitly.
- List and analytics/notifications currently assemble sources in separate paths. Updating just the list is insufficient.
- init_db.main() may skip recalculation based on file timestamps. A second command invocation does not prove recalculation happened.
- Application: https://89.169.136.199.sslip.io/; deployed SHA unknown. Do not write to shared live for tests.
- On 30 November, read-only inspection found manual service «П» for scripted_04, amount 5555554444. This is a cleanup lead, not permission for blind deletion based on stale values.
- Existing untracked .archify/ is unrelated prior documentation work. Leave it untouched and do not stage it.

## User request and already settled decisions
1. Discuss/approve plan here; execute in another fresh session with no dependence on this conversation.
2. Separate implementation branch, implementation, automated tests, independent review, push and merge after appropriate approval. Suggested branch: feat/stage-22-edit-dedup.
3. Pencil action in subscription details opens an attractive, consistent edit form. Editable fields: amount, period_days, next_payment_date, category. No renaming or arbitrary new fields.
4. Store corrections separately from ML cache. Recalculation must not erase them. Reset must remove the correction. Manual subscriptions must also be editable.
5. Duplicate identity is client_id + service name, not equality of every field. Reject repeated manual creation with a clear already-exists message; do not silently update the existing record.
6. No model retraining needed for this change. No real bank integration, new transaction-upload API or external subscription cancellation.
7. Do not add, modify, regenerate or push HTML guides in this task. The user subsequently said HTML should not be pushed. Removal of an already committed guide is a separate unresolved request, not part of stage 22.

## Approved decisions
User approved the plan and summarized rules on 30 November, including committing/pushing this handoff and permission for the executor to update stage-22 progress in AGENTS.md. Implementation starts in another fresh session, not here. D1–D4 use the recommendations below. D5 uses historical-evidence policy A, made explicit below. No additional decision is delegated silently.

### D1 — same service name
Approved: compare a key made by stripping leading/trailing whitespace and Unicode casefold. Preserve original display spelling and internal whitespace. Thus « Skillbox » and «skillbox» conflict for the same client. No transliteration, fuzzy matching, punctuation removal or semantic aliases. Another client may add the same service. Hidden/rejected records still reserve identity; duplicate response explains that it exists, without silently restoring it.

### D2 — already stored manual + automatic collision
Approved: manual record wins when two sources have the same normalized client/service identity, because it contains deliberate user-entered values. Preserve both physical rows; return one effective subscription. If manual disappears, cached record may reappear. Apply the same identity and visibility semantics to list, details lookup, totals and notifications; no double recommendation or payment alert. Preserve canonical display name and handle legacy flags under both raw names without inconsistent visibility.
Automatic-source precedence is not selected. Do not delete duplicates as an implicit migration.

### D3 — meaning of edited values and reset
Approved: user corrections replace the four current/future fields everywhere; actual price_history, first/last payment dates, n_payments and ml_probability remain unchanged. Edits do not invent a payment, change historical prices or retrain the model. Historical price-rise text continues to describe the observed old/new historical amounts, not the edited upcoming amount. Upcoming payment/trial text uses corrected amount/date; summaries use corrected monthly amount. Historical and future values must be labelled so detail UI does not falsely claim the corrected future amount was the latest observed price. Preserve detected status/reasons as historical evidence under D5; do not rerun classification. Suppress current unused recommendation and potential savings if effective category is no longer gaming. Details must label a retained historical classification rather than claim current usage is known.
Reset removes overlay and shows latest source base (current ML cache or original manual record), not a snapshot of an old cache. For manual source reset means its stored original manual values, not fictitious ML values.
If cache record disappears after a genuine recalculation: retain override, do not resurrect a ghost subscription; reapply if the same identity returns.

### D4 — stable manual base dates
Manual next-payment dates currently derive from simulation_today at every read. Approved: persist the simulation base date when a manual subscription is created; idempotently backfill existing rows using the current simulation date, not wall-clock created_at. Reset restores original manual values and that stable base schedule. This requires a minimal additive SQLite migration because create_all does not add columns to existing tables. Test migration twice with existing rows intact. A generic migration framework is out of scope.

### D5 — historical classification after a correction
Selected A: retain detected status/reasons as explicitly labelled historical evidence. Do not reclassify or fabricate payments. Current future-payment messages use corrected amount/date and must not blindly promise an imminent trial charge when the corrected date lies outside the existing 0–7-day trial window. Historical price-rise messages remain history-based. For an effective non-gaming category, omit the unused recommendation/potential savings even if stored historical status was possibly_unused. Reset restores base behavior. This is presentation/projection logic, not model retraining.

## Approved API contract — document before coding
Use explicit override resource to avoid ambiguity with manual creation and service names containing slashes.
- PUT /api/v1/clients/{client_id}/subscriptions/override
  Body: merchant_name plus all four editable fields (full replacement, not partial patch).
  Return 200: effective SubscriptionResponse with is_edited=true. Repeated identical request does not create a second override.
- DELETE /api/v1/clients/{client_id}/subscriptions/override?merchant_name=...
  Return 200: effective base response with is_edited=false. Repeated reset is harmless while base subscription exists.
- Add is_edited boolean to SubscriptionResponse; reflect in TypeScript and samples. Do not overwrite historical fields to simulate edits. If UI needs original observed amount for historical price alerts, choose the smallest explicit contract field and document it first.
- POST manual remains 201 for a genuinely new service; duplicate returns 409 with body {"detail":"Подписка с таким названием уже существует. Измените существующую подписку.","code":"subscription_exists"}. No existing row is modified on conflict.
- Existing unknown client/service on edit: 404. Existing hidden/rejected sources may be edited/reset when addressed directly, but never unhide/unreject as a side effect. Missing base still returns 404.
- Error envelope: adopt existing FastAPI detail behavior for affected routes and teach fetchJson to read it (with current error fallback); do not globally rewrite unrelated routes. Contract must match actual response.
- Invalid amount (non-finite or <=0), period (not integer 1–366), invalid ISO calendar date YYYY-MM-DD or category outside current fixed enum: HTTP 400 for affected edit/create payload validation. Do not let Pydantic silently coerce bool/fractional period. Missing/wrong-type fields and malformed JSON on edit/manual routes also return 400; unrelated routes retain their existing behavior.
- Date rule: valid calendar date, no additional future-only restriction.

## Observable acceptance criteria
1. On scripted_01, pencil opens form prefilled from effective values; successful save changes amount/date/category/period, updates details and list, monthly totals and relevant notifications.
2. Amount <=0 and period outside 1–366 return 400; malformed/non-finite amounts, boolean/fractional period, invalid date/category cannot corrupt storage. Failed save preserves prior state.
3. One override row per canonical client/service; repeated saves replace correction, not append copies. Manual and automatic subscriptions are both editable.
4. A real cache replacement leaves manual rows, actions and overrides intact; changed effective values persist and exactly one subscription is returned. Check both unchanged and changed newly calculated base values.
5. Reset shows latest base values and clears is_edited; repeated reset safe. Original history remains unchanged after edit/reset.
6. Adding same service as cache/manual, including agreed whitespace/case variants, gives 409 and readable message. No upsert or extra row. Another client can add same name. Hidden/rejected duplication follows D1.
7. Legacy source collision gives one list entry, one monthly contribution, consistent top-3/count/recommendations and no duplicated notification; records are not deleted.
8. Existing important/mute/hide/reject flags continue working; editing/reset does not reset flags. Muted subscription alerts stay muted.
9. UI save blocks double submission, shows backend message, keeps entered values on error, closes on success; cancel does not save; reset available only when edited. Pencil has accessible name and remains usable on narrow screens and both themes. Stage 21 preserved.
10. Backend tests pass on isolated SQLite; frontend lint and production build pass. No tests mutate shared live or the developer real data/output/subscriptions.db.
11. Build/review reports list real results and gaps. Feature is not called production-ready or fully independently ML-validated merely because stage 22 passes.

## Implementation sequence and file scope
1. Preparation: after user approves final decisions, fetch, inspect status, pull --ff-only on main, create new branch. Never reset/revert unrelated work. If files already changed or teammate touched the same scope, stop and coordinate.
2. Progress: user granted permission to update existing AGENTS.md stage-22 statuses. On the implementation branch set them to [~] and create the required chore: start stage 22 edit and dedup commit; planning session leaves them pending because implementation has not started. Do not add unrelated AGENTS changes. Mark [x] only after completed checks/review.
3. Contract first: docs/api_contract.md, relevant docs/api_samples if changed; exact endpoint shapes, is_edited, error codes and duplicate behavior.
4. Backend: api/db/models.py add separate override table with identity uniqueness and stable manual base date under D4; use established SQLAlchemy style. Add small api/app subscription-resolution module and identity helper if needed, rather than copying overlay logic per endpoint. api/app/schemas.py validation and new fields; api/app/main.py edit/reset/conflict routes and consistent effective collection. SQLite changes additive (a small idempotent api/db/migrations.py if needed); do not replace existing DB. Decide normalized uniqueness implementation without silently rewriting existing primary keys.
5. Concurrency: validate duplicate existence inside a serialized SQLite write transaction for manual creation (or equivalent safe uniqueness strategy) so two simultaneous creates cannot both succeed. Preserve normal existing database transaction behavior. Do not claim distributed production concurrency guarantees. Tests must prove repeat create safe; add same-service simultaneous test if transaction implementation supports it reliably.
6. Cache lifecycle: api/init_db.py may be minimally refactored to expose rebuilding with injected engine/path for tests; do not add production CLI switches unless approved. Real rebuild test can control input timestamps and stub pipeline output, explicitly assert stub was called and cache rows replaced.
7. Notifications/analytics: existing computations in ml/pipeline/analytics.py should consume effective values consistently; only narrow corrections needed by D3, no classifier changes. Allowed narrow path: ml/pipeline/analytics.py for D3/D5 historical-price and current-recommendation projection only; classifier/training/status-detection changes remain out of scope.
8. Frontend: web/lib/types.ts and api.ts; pencil/form in web/app/subscription/[id]/page.tsx or one scoped component; web/app/globals.css for matching styles; web/app/add/page.tsx uses duplicate message. Reuse current category vocabulary, date helpers and theme tokens. No large redesign or new UI dependencies.
9. Tests: add scoped backend tests under api/tests; declare minimal test-only dependencies in dedicated api/requirements-dev.txt (pytest, httpx if needed by TestClient). Do not add test tooling to production requirements unless justified. New app modules/testing split goes to appropriate repository owner, not unassigned ad hoc edits.
10. Documentation: update README status and stage-specific reports only after results. No HTML publication work.
11. Independent fresh-context reviewer checks diff against plan/TZ, tests and explicit scope. Rework requires diagnosis and approval under harness. After ship, obtain/confirm user permission for commit, push feature branch and merge via PR; do not push application feature straight to main.

## Automated test matrix
- API save/read/reset and repeated save/reset, automatic and manual base.
- Validation: <=0, NaN/infinity, wrong scalar types, period 0/367/fraction/bool, invalid/missing date/category, unknown client/service; assert state unchanged on failure.
- Effective fields reflected across list, analytics total, top-3, recommendation, upcoming/trial/summary text; historical price event/history do not become fabricated edited payments.
- Hide/reject/mute/important before and after edits; conflicts with hidden sources.
- Same-name and agreed normalized duplicates in cache/manual and legacy cross-source collisions; existing counts/rows/actions preserved.
- Real rebuild storage path: temporary DB and transactions file; replace cached base with different values; assert pipeline invocation, cache change, corrections/actions/manual retained and one effective identity. Also test skip path separately, do not confuse with rebuild.
- Reset after a changed base reflects new ML values; disappearance/reappearance does not create ghost records.
- Manual base-date migration is idempotent, preserves existing values/actions, and reset does not drift if simulation date advances.
- API tests patch get_db/engine and simulation date; no load of real classifier needed for contract/storage tests. Optional full pipeline sanity is separate and may be blocked by local libomp. A stubbed pipeline does not count as a fresh ML quality evaluation.
- Browser against local isolated fixtures: open/edit/cancel/save/reset, manual subscription, duplicate creation, narrow viewport, both themes, keyboard/accessibility labels, visible failure. No POST to shared demo.
- Commands (after executor selects fixtures/import wiring): python -m pytest api/tests; cd web && npm run lint; NEXT_PUBLIC_API_URL=http://localhost:8000 npm run build; git diff --check. Record versions/output and any skipped check.

## Live cleanup — separate guarded operation
Do not mix test cleanup with implementation/migration or unit tests. After approval and confirmed VM access: read current exact manual row(s) for client scripted_04 and merchant «П», check amount and references, back up DB safely, propose exact transaction, obtain approval if current target differs. Remove only confirmed test artifact and explicitly associated test-only records when approved. Preserve unrelated actions/overrides/manual services. Re-read count and analytics after. Never execute DELETE FROM manual_subscriptions without WHERE, delete every manual record, regenerate live dataset or reset database. If no VM access, hand team a reviewed exact-target procedure; do not add a public delete endpoint.

## Bank integration boundary (for handoff context)
Current input: internal CSV columns transaction_id,client_id,date,amount,merchant_name,mcc_code,category,description; dates YYYY-MM-DD HH:MM:SS; signed RUB amount (negative outflow). meta.json provides simulation_today. labels.csv is training/evaluation truth, not required as an inference label input. Public API currently returns subscription JSON; it does not accept raw bank transactions. A real integration would require an agreed bank adapter, identity/merchant normalization, currency/time/data validation and security. None is part of this change.

## Out of scope
Bank integration/import endpoint, model retraining, new ML quality promises, real push/authentication, provider cancellation, annual-subscription detection, arbitrary service rename, global refactor, HTML edits/publication/removal, Vercel/VM deployment changes, broad data deletion. Stage22 completion means approved demo requirements are implemented and checked, not production banking readiness.

## Review of planning risks
Two consultation agents were requested. Planner returned a source-backed proposal; recommendations on strict validation, manual base dates, legacy flags and historical-price UI were incorporated. Planner additionally suggested an init_db --force switch; it is NOT approved by this plan, since injected inputs/timestamps can test genuine rebuild without expanding the production CLI. The skeptic returned no text twice; no clean independent skeptic verdict is claimed. Explicit risks are retained above: legacy collisions, normalization/action keys, reset semantics, price/history truth, affected-route validation, true rebuild testing and guarded cleanup. D1–D5 and contract choices are now recorded above; a fresh reviewer must still examine the completed implementation.

## Copy-paste prompt for the fresh executor session
Read AGENTS.md fully, .memory-bank/index.md, docs/TZ.md and swarm-report/stage-22-edit-dedup-plan.md. Work only after this plan says approved and contains final D1–D5 answers; draft means stop and ask. Fetch current main, inspect unrelated work, and create feat/stage-22-edit-dedup. This is stage22 editing plus explicitly approved duplicate rejection, not HTML work or ML retraining. Start with API contract, then separate persistent corrections and one shared effective-subscription resolver, then pencil/form/reset, then isolated tests. Never touch shared demo data for tests. Never broadly delete manual services. Follow plan acceptance criteria and harness build/review cycle. Report real checks and unresolved questions; no unapproved architecture choices. AGENTS.md stage-22 progress changes and required start commit are authorized above. Push/PR/merge of the implementation still requires ship and user consent; do not treat authorization to publish this plan as blanket permission to merge unreviewed code.
