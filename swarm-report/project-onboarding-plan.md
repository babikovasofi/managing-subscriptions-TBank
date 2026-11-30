# Plan: Project onboarding and current README
Status: approved 2026-11-30 — user approved README and HTML; requested Vercel publication

## TL;DR
Refresh README.md on main and create a comprehensive Russian HTML guide for a newcomer: product purpose, real screen tour, synthetic data, architecture, algorithms, User Story Map, requirement gaps, tasks and defense Q&A. Documentation only; no feature-branch merge or product changes.

## Acceptance criteria
- README links to the working demo and guide, explains local setup, current capabilities and limitations. Railway is not presented as the current deployment.
- Evidence distinguishes main@4fc152138e3e2066e4363dd6cc487c3e0dd0f1e6, feature@96a9d0b8a167a01b87884dd329ea2c5264136b8f and live with unknown SHA. Recheck refs before authoring and date observations.
- Stage 21 is implemented in the separate feature branch, not main; stage 22 is planned. Feature review ship is not claimed as an independent rerun of checks.
- Guide explains purpose, audience, user journey, data, algorithms, terminology, architecture, USM, screens, task origins, target result and defense questions in plain Russian.
- USM explicitly means User Story Map (working interpretation); user activities/stories are separate from engineering tasks. Current and desired capabilities have distinct labels.
- Architecture separates offline training, pipeline/cache calculation, SQLite, API requests and user-action overlays. API requests do not trigger model training.
- Data facts are checked against code: fixed seed, simulation date, 12 months, 140 random plus 19 scripted clients. Historic row counts are attributed to a dated run.
- Classifier metrics on filtered synthetic candidates are not presented as end-to-end or real-world quality. Explain test-set threshold tuning and label historical 604/693 as diagnostic, not independent evaluation.
- Explain reasons as rule/template explanations, confidence versus ml_probability, and non-model 1.0 values for manual and separate trial detections. Do not promise calibrated probabilities.
- Explain cache idempotence separately from known manual-plus-ML duplication risk. Do not claim complete deduplication.
- Real screenshots cover list, details, analytics, notifications and add form. Captions record URL/source, capture date, profile, viewport and known/unknown revision. No submissions or shared-demo mutations.
- Guide loads without mandatory CDN resources or live API access. Graphs, navigation, images and text remain readable on mobile and desktop.
- Deployment facts distinguish observed live hosting from proposed configuration: main lacks Compose, Caddyfile and frontend Dockerfile.
- Only allowlisted documentation, assets and reports change; application, AGENTS.md and prior .archify output stay untouched.

## Plan
1. Obtain user approval of scope and screenshot method. No implementation before approval.
2. Confirm clean tracked source and fast-forward synchronization; recheck main and feature identities without merging.
3. Build a source-evidence matrix from generator/config, feature extraction, rules, classifier/training, pipeline, SQLite, API, frontend and requirement/history files. Attribute every state claim to main, feature, live, historic evidence or proposal.
4. Draft the guide: overview; screen tour; data; architecture; algorithms; terminology; USM; requirement matrix; tasks with why/files/done criteria; target demonstration; defense Q&A; sources.
5. Author native Archify JSON/Markdown diagram sources and validate their source-backed relationships. No Mermaid .mmd architecture substitute.
6. Use installed Google Chrome with an isolated temporary profile for actual captures. No personal browser profile, security bypass, installation change or remote writes. Wait for real application content; never substitute mockups.
7. Update README as a concise entry point. Document explicit local NEXT_PUBLIC_API_URL override; do not edit environment configuration. Link the guide.
8. Render and validate HTML and diagrams; check references, local assets, responsive layout and screenshot provenance.
9. Run independent review against this plan and evidence; present diff and outputs. Commit/push only after ship and explicit user consent.

### File allowlist
- README.md
- docs/project-guide.html
- docs/project-guide.archify.md — editable source adjacent to HTML so screenshots resolve under docs/assets; native graph specifications embedded in this source
- docs/project-guide-architecture.json — explicit two-row layout for readable preparation graph, embedded by the guide source
- docs/assets/project-guide/* — screenshots, validated diagram exports and provenance manifest only
- swarm-report/project-onboarding-plan.md
- swarm-report/project-onboarding-build.md
- swarm-report/project-onboarding-review.md

Generator-required companion files must be listed and justified before adding them. Do not stage the existing .archify directory wholesale.

## Checks
- Validate generated HTML/diagrams with Archify; inspect source relationships against pinned revisions.
- Check all relative links, anchors, image paths, offline assets and absence of mandatory remote resources.
- Inspect desktop and 375–430px mobile rendering, overflow and keyboard navigation using the permitted browser.
- Verify numeric claims against config/metrics and dated reports; no training required for documentation.
- Verify read-only live observations without inferring deployed SHA.
- Inspect screenshots for actual loaded content, synthetic data only and no secrets or unrelated desktop content.
- git diff --check; exact changed-file allowlist. Prior frontend lint/build are dated audit evidence, not newly rerun guide checks.

## Blockers and decisions
- User approval pending.
- USM is interpreted as User Story Map; label this interpretation unless corrected.
- OpenCode Browser Engine fails codesign/spctl integrity checks (sealed resource missing or invalid); cause unknown. Do not repair or bypass it in this task.
- Installed Chrome is a proposed safe capture fallback. If captures fail, ask for user-provided screenshots or a revised acceptance criterion; do not fabricate images.
- Live SHA unknown. Label captures as live observations, not proof of main or feature deployment.
- AGENTS.md requires progress tracking/start commits but has no approved documentation task. Request separate permission before changing AGENTS or creating a start commit; absent permission, leave both untouched.

## Out of scope
Product changes; stages 21/22 implementation; branch merge/cherry-pick; deployment changes; data cleanup; model retraining; installing libomp; browser repair; security bypass; shared-demo POST/actions; presentation/video creation; unsupported quality claims; real banking integration; external subscription cancellation.

## Assumptions
User explicitly requested this documentation scope beyond stages 21–22. Main remains the documentation target. Team membership and defense details are not inferred from git authors or outdated notes. Local ML cannot currently import LightGBM because libomp is missing; a fresh full pipeline run is not claimed.

## Approved extension: public Vercel guide
User requested publication of the HTML guide on Vercel for sharing with teammates. Publish only a staging directory containing the rendered guide and its public assets, never the repository, database, credentials or internal tool outputs. Use existing authenticated tooling if available; report an authentication or access blocker instead of inventing a URL. No application deployment change. Generated Vercel metadata remains in the temporary staging directory. AGENTS.md/start commit remain untouched pending separate permission; approval to edit documentation is not treated as approval to commit/push.

## User steering during build
User confirmed colleague merged stage 21 and explicitly requested updated README push. Fresh git pull fast-forwarded main to c434d9d (PR #3, contains 96a9d0b). All final implementation status and source pins must use the new main. Capture provenance still reflects live before redeployment; never rewrite screenshots to imply it is updated. Commit/push of reviewed documentation is now authorized. Original main/feature acceptance snapshots above are historical planning evidence, superseded by this section. AGENTS.md remains untouched without separate permission.

User additionally required a short, beginner-friendly guide with new terms explained briefly in parentheses, not a long manual. Final scope is ten compact topics plus checklist, three explorable diagrams, and one contact sheet of five actual screenshots with links to originals. The source retains evidence and separates required tasks from proposals. A two-row architecture JSON fixes the too-wide initial compact diagram. No new product behavior is introduced.
