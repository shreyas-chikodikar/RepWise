# RepWise · Step 17 release review

13 December 2026 · Local working tree on master, based on dba5c6fc with Steps 12–17.

**Local review complete. Device sign-off remains open.** The test cases below follow RepWise_PRD.pdf, page 10, read from Downloads alongside the development and project handovers. These are workflow checks. They do not establish compliance with every R01–R37 feature or visual reference.

## Test environment and results

| Check | Result |
| --- | --- |
| Windows, Node 26.13.1 and npm 11.20.0 | Existing lockfile and dependencies |
| Biome lint and format, strict TypeScript, Vitest and Vite production build | Passed, 125 tests, 29 precache entries (925.63 KiB) |
| Chrome 159.0.8154.58 | 66 passed in 1.8 minutes |
| Edge 159.0.4402.55 | 66 passed in 1.8 minutes |
| Physical phone, installed app lifecycle and manual screen reader | Unverified |

Playwright uses isolated profiles on 127.0.0.1. Port 5174 serves development checks and 4174 serves the built PWA. Chrome and Edge share the Chromium engine. Emulated touch, viewport changes and 200% root text size cover layout and interactions. These runs cannot establish device or assistive technology support. No personal backup, production data or deployed service was used.

## PRD release checks

| Case | Local result | Reproduction and evidence |
| --- | --- | --- |
| T01 · Start | Pass with approved scheduling rule | [Workout](tests/workout.spec.ts) advances the clock from Friday to Monday offline. Upper B remains due. Review names Lower B and accepts the override. First choice and concurrent starts are covered by Home and Train. The approved partial-save default keeps the planned slot, superseding proposal P2. |
| T02 · Baseline | Pass for available equipment | [Programme tests](src/data/repository.test.ts) verify every option’s unit, target, sets and RIR against pages 3–4. [Library](src/data/library.test.ts) checks cable absence and dedicated pulldown availability. [History](src/data/history.test.ts) splits one row into dumbbell and two machine identities. Adjustable cables are excluded from the catalogue, so there is no separate station toggle to exercise. |
| T03 · Log | Functional pass, tap target open | [Workout](tests/workout.spec.ts) covers offline logging, asymmetric inputs, failed storage and Undo after moving to another exercise. Using the suggested load and reps takes an explicit tap, then actual RIR and one confirmation. The two-tap usability goal on page 5 remains open. |
| T04 · History | Pass for the listed fixture | [Library](src/data/library.test.ts) checks DB and dumbbell search plus custom creation. [History](src/data/history.test.ts) saves 11/10/9 and 12/11/10 at the same load and RIR. Correcting the latter to 11/11/10 changes the comparison from +3 to +2 with a tied best set. Re-entering 12 restores +3. Reordering a later template preserves both snapshots. Browser tests repeat a partial with zero completed sets. |
| T05 · Coaching | Pass for matched evidence | [Progression tests](src/domain/training.test.ts) cover 8/7/6, 8/8/8, 2/1/0 and 0/0/0 effort, missing or split work, the 14.3% jump, unknown increments, assistance, holds and separate missing effort counts. [History](src/data/history.test.ts) compares the same evidence across Insights, summary and export. Insights can look further back than a date-limited export. |
| T06 · Review | Pass with simulated replies | [Body](src/domain/body.test.ts) checks +0.7 kg over 37 days with no weekly inference. The local review used the two PRD readings. The committed fixture uses synthetic readings with the same interval and change. Separate weeks with three observations each yield a comparison. [Coaching](src/data/coaching.test.ts) rejects omitted fat, reversed limits and stale replies. The browser flow approves just one range. |
| T07 · Storage | Pass | [Settings](tests/settings.spec.ts) checks a changed weigh-in despite equal counts, a corrupt file, interrupted replacement and stale preview. Cancelling restore and acknowledged reset preserves every table. [Release](tests/release.spec.ts) compares re-exported records in a second profile. |
| T08 · Access | Partial | Browser checks cover the requested widths, text scaling, both orientations, automated contrast, keyboard focus, browser history and button alternatives to drag. Manual screen reader, native platform Back, physical touch ergonomics and a full control-size audit are outstanding. |
| T09 · Resilience | Pass in desktop browsers | [Release](tests/release.spec.ts) restarts a browser offline with an active draft and completes a set. [Workout](tests/workout.spec.ts) and [Update](tests/update.spec.ts) cover interrupted writes, stale tabs and update deferral. |

## Supporting regression coverage

| Workflow | Evidence and expected result |
| --- | --- |
| First use and training | [Home](tests/home.spec.ts) and [Train](tests/train.spec.ts) cover initial choice without attendance, all four previews, template isolation, optional omission, custom workouts, failed starts and concurrent claims on a single draft. |
| Logging through review | [Workout](tests/workout.spec.ts) covers check-in, swaps, skips, extra sets, warm-ups, per-side values, timed holds, Undo and interrupted saves. Completing all 20 Upper B sets offline advances once to Lower B. Partial saves preserve the selection unless overridden. |
| Corrections and comparisons | [Workout](tests/workout.spec.ts) and [Library](tests/library.spec.ts) check History filters, corrected performance, previous sets, equipment separation, records, Insights and repeat isolation. |
| Rotation and restore | [Finish](src/data/finish.test.ts) writes a complete rotation through the repository, starting at Upper B. Restoring into a separate database preserves the sessions, four attendance dates, 71 working sets, 71 direct muscle credits, mean RIR 2 and Upper B as the next slot. This integration test uses fake IndexedDB. |
| Body and manual review | [Body](tests/body.spec.ts) and [Coaching](tests/coaching.spec.ts) cover dated readings, weekly comparisons, correction conflicts, export, invalid or stale replies and individual target decisions. The reply and clipboard are simulated. No data was sent to ChatGPT. |
| Migration and recovery | [Repository](src/data/repository.test.ts) checks upgrades and rollback of invalid v1 data. [Release](tests/release.spec.ts) creates a real schema 2 browser database with a synthetic draft and weigh-in. Opening schema 3 preserves the snapshot, rotation and legacy count. An unfinished decimal survives closing the browser process and restarting offline. Only the new set gets actual recorded values. |
| Backup integrity | [Release](tests/release.spec.ts) saves that partial workout, starts a zero-set repeat and exports JSON offline. A clean profile restores it offline, reloads and exports again. The records match except for the renewed dataset generation. [Settings](tests/settings.spec.ts) and [Backup](src/data/backup.test.ts) check corruption, stale previews, interrupted replacement, explicit reset and separate CSV exports. |
| Offline shell and updates | [Offline](tests/offline.spec.ts) and [Update](tests/update.spec.ts) check manifest installability, cached assets, storage failures, cache repair and update deferral for open drafts or other tabs. |
| Accessibility | [Shell](tests/shell.spec.ts), [Components](tests/components.spec.ts) and feature tests include keyboard and touch interaction, focus return, dialogs, reduced motion, 320–430 px widths, landscape, desktop, enlarged text and axe scans with WCAG A/AA tags through 2.2. Automated scans do not certify conformance. |

## Defects and changes

- The restore preview could hide modifications when record counts matched. It now compares keys and values from a consistent snapshot and shows added, changed and removed counts plus target ranges. Equipment changes are counted per exercise. The transaction still verifies the generation and revision at confirmation.
- Comparisons could mix different prescribed effort ranges. Matching now includes target RIR. Workout review, History, Insights and the manual export share progression rules. In-progress work appears only in its own review preview. No recommendations change the plan automatically.
- A matching suggestion can now be copied deliberately into blank inputs. Effort stays independent. Partial review also identifies the successor that can be selected manually.
- Recovery for missing screen files was added and tested as described below.

### Missing screen file

Removing the cached workout review module and going offline left the user without a usable review screen. The new regression failed before the fix. [lazyScreen](src/app/lazyScreen.tsx) now handles failed imports for review, library, History, Insights and Settings data controls. The recovery screen offers Home and a manual retry. Retry checks the offline files and reloads after repair because the browser retains failed imports for the current document.

The [release regression](tests/release.spec.ts) removes only the review module in an isolated cache. It checks the recovery message, keyboard retry, narrow layout, axe, a retry while offline, repair after reconnecting and another offline reload with the saved set intact. This requires the main shell to load. If the browser clears the entire site, local records can be lost. Keep a private JSON backup outside browser storage.

## Step 17 files

- Shell and loading recovery live in `src/app/App.tsx`, `Shell.tsx` and `lazyScreen.tsx`. The History, Insights and Settings entry components use the same loader.
- Domain changes cover `review.ts`, `progression.ts`, `reviewExport.ts` and `library.ts`. Feature changes cover `SetEntry.tsx`, `Review.tsx`, `WorkoutSummary.tsx`, `ExerciseProgress.tsx` and History `Detail.tsx`. Restore comparison lives in `src/data/backup.ts` and Settings `DataControls.tsx`.
- Regression changes cover `src/data/{coaching,finish,history,library,log,repository}.test.ts`, `src/domain/{body,training}.test.ts` and `tests/{release,settings,workout}.spec.ts`. README.md and CHECKPOINT.md link to this report. No database schema change or dependency installation was required.

## Reproduce from PowerShell

```powershell
Set-Location -LiteralPath 'E:\Workout Tracker'
npm.cmd run check
$env:REPWISE_SCREENSHOTS = 'E:\Workout Tracker\test-results\review'
$env:REPWISE_BROWSER = 'msedge'
.\node_modules\.bin\playwright.cmd test --workers=3 --reporter=list --timeout=90000
$env:REPWISE_BROWSER = 'chrome'
.\node_modules\.bin\playwright.cmd test --workers=3 --reporter=list --timeout=90000
npm.cmd run preview -- --port 4173 --strictPort
```

Run the browser commands sequentially because they share ports and the output directory. The last run supplies the screenshots in test-results/review. Use a disposable profile at http://localhost:4173/ for manual checks.

## Outstanding before a personal pilot

- Review the open T03 and T08 items above. Compare the installed experience to the approved visual reference. The private audit boards were unavailable.
- Reconcile wider PRD differences before claiming full V1 coverage. Examples include arbitrary ordered equipment loads, a two-tap prefill preference, date and exercise identity corrections, editable repeat preview, calendar-month mean comparisons, and the full profile and schedule controls. Current corrections cover values and notes, repeat creates a fresh draft, and the monthly metric uses observed endpoints.
- Confirm the primary phone, OS, browser and intended HTTPS origin. Record versions. Use synthetic data in a separate profile. Verify installation, standalone launch, safe areas, keyboard visibility and screen rotation.
- Wait for **Offline ready**. Start Upper B, save a set, enter a partial value and wait for the saved indicator. In airplane mode close and relaunch the installed app. Verify the draft, finish once and check Home, History and Insights after reopening. Repeat with background suspension.
- Use the device screen reader to check navigation order, field names and units, errors, save announcements, dialog focus and recovery. Verify system text scaling and reduced motion.
- Download a test JSON file on the device, restore into a separate empty profile and compare records and draft progress. Confirm the file is accessible outside the browser. Never reset personal storage as a test.
- A live manual ChatGPT exchange, other browser engines, OS storage eviction and power loss during a write remain untested. Hosting, deployment and migration of personal records require separate decisions.
