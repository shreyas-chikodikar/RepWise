# RepWise · 13 December 2026

**Step 17 local release review. Final sign-off pending.** Base is `master`
at `dba5c6fc` (Steps 8–11). This revision covers Steps 12–17. Use only
`E:\Workout Tracker`. Leave the OneDrive copy untouched.

- **Process** — Read README.md and
  `Downloads\RepWise_Development_Handover.md` before editing.
  Consult the local project PDF for the relevant product guidance. Advance
  one approved step at a time. React, strict TypeScript, Tailwind CSS,
  Dexie and the existing design system. No Material UI. Obtain separate
  permission to commit, push or deploy.
- **Review** — See [RELEASE_REVIEW.md](RELEASE_REVIEW.md) for the exact
  commands, evidence and manual checks. Use a disposable browser profile
  and synthetic data. Wait for **Offline ready** before disconnecting.
- **Step 12** — Preserve History, set and note corrections, comparable
  working sets, transactional repeats, one open draft and the original
  local date, finish time, attendance and rotation semantics.
- **Step 13** — Calendar covers Monday-based weeks through today. Rotation
  groups four completed template slots in order from the first performed
  slot. Partial, custom and out-of-sequence sessions count on Calendar.
  Show actual direct and indirect muscle counts, optional weekly breakdown,
  effort coverage, matched progress, dated personal records, explanations,
  possible plateaus and recovery check-ins. Exact RIR 0–4 contributes to the
  mean. 5+, Unsure and missing are separate. Trend checks require complete
  exercise rows, matched load and exact RIR by set. Three equal totals
  across at least four weeks can flag a possible plateau.
- **Training storage** — Read-only analysis over schema 3 via `readHistory`.
  `src/domain/training.ts` and `progression.ts` use the shared ordering,
  comparison and record rules. No new tables or persisted reports.
  Guidance never changes a plan, applies an increase or starts a deload.
- **Step 14** — Home and Insights → Body share the weigh-in editor.
  A duplicate local date opens the saved weight and optional note for
  correction. Use the history pencil to move a reading. Date changes
  and control revision commit atomically. Keep schema 3, one reading
  per local date, no seeded readings, no changes to workout ownership
  or attendance. The existing JSON export includes the readings.
- **Body summaries** — Charts cover 7/30/90 days ending today, with
  blanks for missing days. Show the difference and actual dates for
  the two latest readings. Compare consecutive seven-day averages only
  with at least three mornings each. Monthly change uses the earliest
  and latest observations in the last 30 days. See `src/domain/body.ts`.
- **Step 15** — Settings controls the weekly goal, check-in, focus mode,
  equipment links, and in-app reminders every 7 days (default), 30 days or
  Off. The backup date is explicitly confirmed after download. New workout
  defaults never rewrite active logs. Units remain kg. Home links to backup
  when due. CSV downloads cover saved sets and weigh-ins separately.
- **Restore and reset** — Format 1 JSON, schema 3. SHA-256 detects accidental
  changes. Older unsigned files and schema 2 template drafts are validated.
  The preview shows local and file counts. Typed confirmation replaces all
  four tables in one transaction with a fresh generation. Reject a stale
  preview or an existing open workout. An imported draft can be resumed.
  Reset reinstates the original four templates. Downloads are unencrypted.
  Use `src/data/backupShape.ts`, `backup.ts` and `repository.ts` for the rules.
- **Step 16** — Insights → AI review prepares a manual weekly, lean-bulk,
  plateau or full programme review. Use the exact version 1 reply example
  in the prompt. Exports carry unique IDs and inclusive local start/end dates.
  Drafts and record notes are excluded. The separate ChatGPT exchange is
  manual. No server integration or automatic programme editing.
- **Decisions** — Schema 3 `control.coaching` holds the open request, saved
  advice and individual confirmations. A changed local revision or generation
  invalidates a pending export. Save advice separately from accepting changes.
  Body and AI review derive current ranges from decisions. Restore validates
  the target chain. See `src/domain/coaching.ts`, `src/domain/reviewExport.ts`
  and `src/features/coaching`.
- **Step 17** — A missing cached module could leave the workout review
  unusable offline. `src/app/lazyScreen.tsx` keeps navigation available,
  checks for repair on retry and reloads after successful verification.
  Covers all production lazy screens. No schema or dependency changes.
- **Evidence** — `tests/release.spec.ts` exercises schema 2 → 3, closing
  and restarting the browser offline, an unfinished entry, a partial
  workout, a repeat, cross-profile restore and recovery after removing
  the cached review file. `src/data/finish.test.ts` verifies a full
  four-day, 71-set rotation through backup and restore.
- **PRD** — The user supplied `Downloads\RepWise_PRD.pdf`.
  Use page 10 and the T01–T09 matrix in RELEASE_REVIEW.md. An explicit
  suggestion tap copies matching set values, never RIR. Partial review
  names the successor and keeps the planned slot by default. Matching
  includes prescribed RIR. Summary, Insights and export share progression.
  Restore compares records even when counts match and shows target ranges.
- **Verified** — `npm.cmd run check` passed Biome, TypeScript, 125 tests
  and the production build with 29 precached entries. All 66 Playwright tests
  passed on each of local Chrome and Edge. See the report for details.
- **Next** — Review the outstanding device checks in RELEASE_REVIEW.md.
  Confirm the primary phone, browser and intended origin before a pilot.
  Physical device, native Back, manual screen reader, two-tap usability
  and live ChatGPT checks remain open. Step 17 is the final numbered step.
  No real records migrated or deployment made.
