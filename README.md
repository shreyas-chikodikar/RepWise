# RepWise

RepWise is a local-first workout tracker built with React, Tailwind and Dexie.
Open **History** to browse, correct or repeat saved workouts. **History → Exercises**
and **Train → Exercise library** open the exercise catalogue, equipment and personal
records. Open **Insights** for calendar and rotation summaries, training effort,
exercise progress and recovery. Log a morning weigh-in on Home or in
**Insights → Body**. **Insights → AI review** prepares a manual ChatGPT exchange
and shows the history of daily target decisions. Use a separate test profile for
restore and reset drills. Keep a private JSON backup outside this browser.

## Run locally

Use Node.js 22.12+ on the 22.x line or Node.js 24+, with npm 10+.
From the directory containing `package.json`, use the included lockfile for a
clean install. Run the checks before starting the development server.

```sh
npm ci
npm run check
npm run dev
```

Open the local URL printed by Vite, normally http://localhost:5173/.
Home opens by default. Use the main navigation to switch screens and the gear
to open Settings. On wide screens navigation moves from the bottom to the header.
The back button in Settings returns to the originating route, or Home for a direct visit.
Stop the server with Ctrl+C. Use `npm.cmd` in Windows PowerShell if script execution is disabled.

To verify the production build after `npm run check`, run `npm run preview`
and open the URL printed by Vite, normally http://localhost:4173/. Production
excludes the sample data and development galleries. Use the same browser
profile, scheme, host and port to see a saved selection. Development and
production preview ports each have their own storage.

## Offline review

1. Run `npm.cmd run build` and `npm.cmd run preview -- --port 4173 --strictPort`
   in PowerShell. Visit http://localhost:4173/ while online. Service workers
   are enabled in production on localhost or HTTPS. Development stays uncached.
2. Save a test selection and open **Settings**. Wait for **Offline ready**.
   This checks the active app bundle, every cached file and a database write
   that preserves the saved control record. Use the browser's install option
   where available. Keep the same browser profile, address and port.
3. Disconnect, close the tab and reopen the same address. Verify Home and
   the chosen slot. **Check again** rechecks local storage and attempts
   to recover missing files when connected. Allow site storage or free
   space outside RepWise if a write fails. Avoid clearing site data.
4. In **Settings**, choose **Export JSON** and verify the downloaded file.
   Keep it private. Backup format 1 contains an export ID, UTC timestamp,
   database schema version, counts and a consistent snapshot of all four
   tables. Check `records.control[0].next` for the saved selection. No
   previews, cached app files or development examples are included.
   Downloads are unencrypted. See Step 15 below to verify a restore.
5. When a release is available, review it in Settings. Close other RepWise
   tabs before using **Update and reload**. An open draft defers updates.
   Finish any temporary previews before reloading.

The Vite PWA plugin injects the manifest into the Workbox worker at
`src/offline/sw.ts`. Each build has a separate static cache. Stored file
integrity hashes guard against mixed builds. A cache pointer keeps the
previous shell available if a waiting worker activates after all tabs close.
The update command rechecks draft ownership in IndexedDB before switching.
The production client in `src/offline/client.ts` registers the worker and
reports status. The build uses a scoped override for Workbox's glob dependency
to resolve npm advisories. Recheck it when upgrading the build tools.

## Review Home

1. Open Home in a fresh browser profile. It shows four choices, no selected
   option, zero attendance and no measurements.
2. Select a workout and press **Save next workout**. Reload to verify the
   choice. Select the workout name to change it. Cancelling keeps the saved
   choice. A second tab on the same origin will reflect committed changes.
3. **Start workout** creates a saved draft of the selected plan. Return to
   Home or Train to resume it. Discard requires confirmation and leaves
   attendance and the rotation alone. **Log** under **Body weight** saves
   a dated reading on this device. **View body insights** opens its history.
4. In development, select **Preview** beside the date to try **First use**,
   **Ready** or **In progress**. Sample choices and values stay in memory.
   Select **Preview** → **Back to local data** or reload to leave the example.

## Review Train

- Open **Train** to preview any of the four templates. Home starts the next
  session directly. Use **Preview workout** on Train to make temporary
  changes. A swap icon appears where the programme offers an alternative
  or an optional omission. Each changed row retains its own Undo. Leaving
  the preview before Start cancels the changes.
- Try Lower B. Omit the optional glute machine for 16 sets, then start.
  Reload the draft, leave and resume it. The session keeps the edited plan.
  The next preview of the original template still includes all 18 sets.
- **Start empty workout** creates a custom draft. **Add exercise** searches
  available library movements and shows the prescription that will be added.
  The first baseline occurrence supplies the default for repeated movements.
- **Edit templates** changes future workouts. Use the arrow buttons to
  reorder, or the pencil to change the default movement, sets, targets and
  RIR. **Review changes** shows the full next revision. **Save template**
  publishes it. Reset to baseline also requires review and save. An existing
  draft keeps its snapshot.
- Resume the same open workout from Home or Train, including offline.
  Completing individual sets never finishes a workout or advances the rotation.

## Review active workout offline

1. Use a fresh browser profile and the production preview from **Offline review**.
   Choose **Upper B** on Home and save it. Wait for **Offline ready** in
   Settings, disconnect and return to Home. Select **Start workout**.
2. Answer any of Sleep, Energy and Soreness. Mild or High soreness reveals
   optional muscle selection. **Continue** keeps your answers. **Skip check-in**
   clears them and opens the first exercise. Partial check-in selections save
   as you go. They do not change the prescription.
3. Check the baseline Incline DB press prescription of 3 × 8–12 reps at
   2 RIR. Enter 20 kg per dumbbell, 10 reps and 2 RIR. Use **Complete set**.
   Confirm **Set 1 saved**, 1 of 20 completed and Set 2 ready. A value of
   0 kg represents no added load. Decimal commas and points are supported.
   Reps must be positive whole numbers. Actual RIR can be 0, 1, 2, 3, 4, 5+
   or Unsure. For timed holds, enter seconds instead of reps. Enter both
   sides when prompted. Weight and RIR are optional for holds. Blank weight
   means no added load. If you select assistance, enter the assistance in kg.
4. Enter part of the next weight, such as `17,`. Wait for **Saved on this
   device**, close the tab and reopen the same address offline. Resume from
   Home. Verify the same workout URL, saved set, check-in, progress and
   unfinished weight. **Undo** returns to the saved set for correction.
   Complete it again and verify the count stays at one and Set 2 retains its
   unfinished input.
5. If storage fails, keep the page open, resolve the storage problem and
   press **Retry**. Failed writes cannot survive closing the page until they
   commit. The browser tests simulate a failed commit and rapid double taps
   on Complete set and Retry, then inspect the stored session for duplicates.

**Previous workout** uses the latest working set matching workout slot,
exercise, equipment ID, load convention, target range, prescribed RIR, unit
and set number in a complete or partial session. New installations have no history.
**Suggested** displays the preceding set on this exercise, the prior workout
match or the plan minimum, in that order. When a set matches and the inputs
are empty, **Use suggested values** copies the load and result into the draft.
Choose actual RIR separately and confirm with **Complete set**. No automatic
progression runs.

## Review Step 9 logging

Use the offline setup above and a test draft. Wait for **Saved on this device**
before closing or reloading.

- **Focus mode** enlarges the inputs and hides the plan. Enter a partial
  weight and reps, switch views and reload. The same values and view return.
  **Exit focus** brings back the exercise list and its controls.
- **Exercise options** opens a sheet for the current exercise. The three dots
  beside a plan row open the same controls for that exercise. **Add warm-up**
  parks the working entry. Save with optional RIR or return to the working
  set. Warm-ups are shown separately and excluded from progress, previous
  working sets and suggestions. **Add extra set** adds a working set to the
  end of the exercise and increases today's total by one.
- **Partial swap** — On Upper B, complete two incline presses. Enter part of
  Set 3 and swap to Machine chest press. The first two sets retain the
  incline press and per-hand load. The machine has its own blank entry.
  Switch back to recover the unfinished incline entry, or log the machine
  set. Verify all three records under today's plan. Future Upper B workouts
  still use the template.
- **Go to** jumps without losing edits. **Reorder** uses up and down arrows
  and leaves the active exercise selected. **Skip remaining work** leaves
  saved sets in place. Skipped sets stay in the planned total and are
  reported separately. Use **Restore** to resume them.
- **Load type** distinguishes total or added weight, per-hand load and
  assistance. Enter positive kg for assistance. It is stored separately
  from lifted weight. Lower A's supported split squat accepts independent
  left and right reps. Upper B's side plank accepts manual seconds per side.
  Both sides count as one working set. There are no timers.
- **Edit** reopens an individual saved set. **Undo** reopens the latest one.
  The count excludes that set until you confirm it again. Complete the correction
  before reopening another set on that row. To remove the entry, choose
  **Exercise options** → **Remove reopened entry** and confirm. Planned
  working sets remain available for logging.

## Review and save a workout

1. For the full offline test, start Upper B as described above. Log all
   20 working sets, including both sides of each hold. **Review workout**
   becomes available after one confirmed working set. Warm-ups alone
   cannot be saved as a workout.
2. Review shows the workout date, status, working sets, warm-ups, skipped
   and unlogged counts. Expand **Exercises and skipped work** for the
   movements actually performed and comparable previous values. Enter
   an optional note and check **Next workout**. These edits save to the
   draft. **Back to workout** returns to logging without changing attendance
   or advancing the rotation. Reload or resume to verify the note and choice.
3. All planned working sets including extras must be logged for **Complete**.
   Otherwise the review offers **Save partial workout**. Final save keeps
   the check-in, logged sets, exercise changes and note. It removes
   unfinished inputs. Go back first if there is more to log.
4. For a complete Upper B, leave the default **Lower B** selected. Press
   **Save workout** once. On Home verify **Last workout**, the attendance
   count and the next slot. Close and reopen offline at the same origin.
   There should be one saved session and no Resume action for it.
5. An interrupted transaction leaves the original draft available. Use
   **Retry save** after resolving the storage problem. If another tab edits
   the draft, reopen it and check the latest version before saving.

The rotation is Upper A → Lower A → Upper B → Lower B → Upper A.
Complete template sessions advance from the slot performed. A repeat of the
last saved slot when a different slot is next, a custom session or a partial
session keeps the current selection by default. Any explicit next slot takes
precedence. Both complete and partial workouts count once toward attendance,
on the draft's original local day. The weekly count measures workouts, while
the strip marks days.

Record changes compare working sets with previous complete or partial sessions
in the same slot, exercise variant, unit, load convention, target range and prescribed RIR.
First observations establish a baseline. Review shows improvements in heaviest
load, reps or hold seconds at the same load, and load for the same result.
Assisted work compares lower assistance at the same result. For two sides,
records use the lower value and the detail shows both sides. Each named
setup has a separate comparison history. Older sets without a setup match
only other unspecified sets.

## Review the Step 11 exercise library

1. Open **Train → Exercise library**. Switch off **Available only** to see all
   116 built-in exercises. Filter by primary or secondary muscle, equipment,
   favourite, prior use or custom status. The dedicated lat pulldown is
   available. Adjustable cable stations are omitted. Barbell variants start
   hidden and have alternatives in the same movement family.
2. Open **Machine chest press**. Check the muscle diagram, units, setup,
   progression method and both programme alternatives. Select **Favourite**.
   Availability and favourites persist locally. Changing availability filters
   the library and empty workout picker. It never rewrites a template or draft.
3. In **Dedicated row machine**, use **Add equipment** twice. Try North with
   a 2.5 kg increment and seat 4, then South with an unknown increment.
   The most recently saved setup is the default for new workouts. Add a new
   setup for a different machine. Editing a name keeps its ID and history.
4. From **Start empty workout**, add Dedicated row machine. Skip check-in.
   Switch to North, enter 35 kg and press **+2.5 kg**. Reopen offline after
   the draft saves. Confirm 37.5 kg, North and seat 4. Log eight reps and
   use Undo to check the original setup. Complete the set again. Switch to
   South for set two. Switching clears the load. With no known increment,
   only manual entry is available. A matching actual load may be shown as
   a reference. RepWise never calculates a jump from an unknown increment.
5. Log South, review and save. **Previously used** includes exercises with
   saved working sets. Open the exercise to check both histories and personal
   records, separated by equipment, slot, unit, target and load convention.
   Warm-ups and open drafts are excluded. During logging, **Exercise details
   & equipment** opens the current profile. Close it to return to the draft.
6. Try **Custom exercise** with a unique name, muscle groups, equipment,
   units, progression method and optional instructions. Find it in an empty
   workout. Movements outside the programme start with one set, 8–12 reps
   or 20–40 seconds, and 1–2 RIR. These are starting values for the session.
   The method is descriptive. Automated progression is a later step.

## Review Step 12 Workout History

1. Use a fresh profile and the production preview. Save a complete or partial
   workout with the steps above. Wait for **Offline ready** in Settings, then
   disconnect. Open **History**. The calendar marks days with saved workouts.
   Select a marked date to narrow the list. On compact screens the date buttons
   appear below the calendar. **Filters** combines inclusive dates, workout
   and exercise. Exercise choices come from actual logged sets, including
   warm-ups and swaps. **Clear filters** restores the full list, newest first.
2. Open a workout from the list or **View workout** on Home. Check the note,
   check-in, working sets, warm-ups, extras, skipped and unlogged work.
   For comparable working sets, check the previous date, result and difference.
   The first observation is a baseline. Later workouts cannot affect earlier
   comparisons.
3. Use the pencil beside a saved set to correct kg, load type, equipment,
   reps or hold seconds, sides and RIR. Confirm with **Save correction**.
   **Edit note** saves separately. Cancelling leaves the original intact.
   A failed save keeps the form available for retry. A conflicting edit in
   another tab requires reopening the latest version. The workout date,
   original set times, completion status, attendance and rotation stay fixed.
4. Check **History → Exercises** for the revised entry and personal records.
   Start **Repeat workout**. Confirm zero completed sets and a fresh check-in,
   then reload offline. The draft keeps the saved snapshot, exercise order,
   extras and working-set variations, including named machines. Skipped work
   is available again. Results, warm-ups and notes stay with the original.
   An existing open workout offers Resume and prevents a second draft.
5. During logging, check **Previous workout** against the corrected values.
   Compare again in review. Finishing a repeat counts once. An unscheduled
   repeat keeps the selected slot by default. A completed repeat of the
   scheduled slot advances normally. Partial and custom workouts keep the
   selection unless overridden. Home shows the latest note and, where
   available, the first matched rep comparison at unchanged load or assistance.

## Review Step 13 Training Insights

1. Open **Insights** in a fresh test profile. A new store has no sample
   sessions. Save a test workout, wait for **Offline ready** in Settings,
   disconnect and reopen `/insights`. The page only reads local history.
2. In **Calendar**, choose this week or the last 4, 8 or 12 calendar weeks.
   Weeks start on Monday and include the current week through today. Open
   **Weekly attendance** for totals and links to the saved workouts.
   Complete, partial, custom and repeated workouts count once on the original
   local day. Two workouts on one day count as two sessions and one training day.
3. Switch to **Rotation**. The first completed template starts the first
   rotation at the performed slot. Each next matching completed slot follows
   the rolling programme order. Four slots make a full rotation. A partial,
   custom or out-of-sequence workout contributes to Calendar only. Rotation
   totals show just the completed slots, including for a rotation in progress.
   This reconstruction never changes the next-workout selection.
4. Under **Sets by muscle**, switch between **Direct** and **Indirect**.
   Bars show actual totals in the selected period, scaled to the largest count.
   Each logged working set adds one to the primary muscle and one to each
   secondary muscle. Keep these counts separate. Extras count, both sides
   count once, and warm-ups, unfinished work and skipped sets add nothing.
   For multiple weeks, open **Weekly sets** and choose a muscle to see each
   week's counts. A full unchanged baseline rotation has 71 working sets,
   including eight direct chest and eight direct core sets.
5. **Effort** averages exact reported RIR (0–4) and displays the sample
   count. The lower bound 5+, Unsure and missing answers are listed separately.
   **Recovery** shows the saved answers for sleep, energy and soreness.
   Across multiple workouts it shows the count for each response and how
   many workouts included an answer. Skipped questions stay unknown.
6. Open a movement under **Exercise progress** to see its latest results,
   previous matching set, progression explanation, personal records and dated
   evidence. Comparisons use the same keys as History. Earlier workouts
   can supply context outside the period. Records stop at the selected
   result. Lines show up to eight matching observations of the same set
   at unchanged load. For two sides the lower result is used.
7. For an Upper A machine chest press at 2 RIR, compare 8/7/6 with 8/8/8.
   Only a full exercise row at the top of the range with enough reported
   RIR can suggest an increase. A known machine increment enables a specific
   next setting. Changes above 5% are flagged for review. Assistance decreases,
   holds prioritise seconds and control, and manual methods stay manual.
   Unknown effort, mixed setups or incomplete planned sets prevent an
   increase. Editing a saved set in History refreshes the analysis.
8. Recovery checks use consecutive complete exercise rows on distinct days
   with the same prescription, load and exact RIR for each planned set.
   A single drop is inconclusive. Two consecutive decreases in total reps
   or seconds prompt review. Repeated misses of the minimum on the same
   set are flagged. At least three equal totals spanning four weeks can
   flag a possible plateau. These are review prompts. No automatic deload,
   progression, volume cap or programme edit occurs.

## Review Step 14 Body tracking

1. In a fresh test profile, open **Insights → Body**. The chart and history
   start empty. Wait for **Offline ready** in Settings on the production
   build, go offline and log a morning weight from Home. Enter a local date,
   a positive weight in kg and an optional note. A decimal point or comma
   works with up to three decimal places. Future dates are blocked.
2. Save a second reading 37 days apart from the first. For example, in an
   isolated profile use 71.1 kg 37 days ago and 71.8 kg today. Reload and
   verify **+0.7 kg over 37 days**, both dates and **Insufficient weekly
   coverage**. The difference always uses the two most recent readings.
3. Switch between **7 days**, **30 days** and **90 days**. Each chart ends
   today and includes its first day. Each dot represents a measurement.
   Unlogged dates stay empty. Chart range controls only the plot. History
   shows all dates, newest first.
4. **Weekly averages** compares the last seven local days with the seven
   before them. Each average requires three distinct dates in its own
   window. The change requires both averages. **Monthly change** uses the
   first and last observations in the last 30 days and shows their actual
   dates and elapsed days. No rate is extrapolated.
5. Choose a recorded day in **Log weight**. The form opens the existing
   weight and note for correction. Use the pencil in **Weigh-in history**
   to move a reading to an unused date. Check that occupied dates are
   protected, Home and Insights refresh, and the reading survives reload.
   A stale editor must be closed and reopened. A failed storage write
   leaves the form available for retry.

## Review Step 15 Settings and data protection

Use a disposable browser profile for these checks. Work offline once
**Offline ready** appears. Never practise a reset against personal records.

1. Open **Settings → Edit preferences**. Set the weekly goal (1–7), starting
   view, optional check-in and in-app backup reminder. The goal feeds Home
   and Training Insights. New workouts and repeats use the chosen defaults.
   Existing drafts keep their own view and answers. Weights remain in kg.
   Change the next workout on Home.
2. **Manage equipment** opens the exercise library. Choose an exercise to
   change availability, create a named setup or adjust its known increment.
   Saved setups link directly to their exercise from Settings.
3. **Export JSON** downloads every table in one snapshot, including drafts,
   template revisions, equipment IDs, historical names, preferences, workout
   logs, notes, weigh-ins, review requests, advice and target decisions. Verify that the file is saved, then use
   **Confirm I saved the file** to record the date. The default reminder
   interval is seven local calendar days. Choose 30 days or Off in preferences.
   Reminders appear inside the app. No notification permission is needed.
4. In a separate profile choose **Restore JSON**. Compare the file and local
   counts, next workout, goal and nutrient ranges. Check **Changes after
   restore** for additions, changes and removals even when totals match.
   Equipment changes are grouped by exercise. Cancel keeps every local record.
   Type `RESTORE`
   and select **Replace local data** to replace the complete dataset. There
   is no merge. An incoming open workout can be resumed after reload. Finish
   or discard an existing local workout before replacing or resetting.
5. Check that a damaged file fails validation. After opening a valid preview,
   change local records in a second tab. Confirming the old preview must
   leave those records untouched. Reopen the file to see current counts.
6. **Export sets CSV** includes saved complete and partial sessions, set order,
   warm-ups, extras, exercise and machine identities, load conventions,
   assistance, per-side amounts, units and RIR. **Export weight CSV** includes
   dated kg and notes. These unencrypted files are for analysis only and
   exclude drafts. Keep them private. Spreadsheet formula prefixes in text
   are escaped. CSV cannot be restored.
7. **Reset local data** lists the affected records. Type `RESET` and choose
   **Erase local data** to return to a clean programme. This removes personal
   records and preferences, preserves the offline app and leaves downloaded
   files alone. Only a separate backup can recover cleared data.

### Backup compatibility and failure handling

- Format 1 JSON uses schema 3. New downloads carry a SHA-256 checksum of
  the JSON payload before the checksum field is added. It detects accidental
  edits and cannot authenticate the source. Only restore trusted files.
  Older files without a checksum are labelled in preview. Schema 2 template
  drafts use the same conversion as the database upgrade. Unsupported
  versions and unrecognised fields are rejected.
- `src/data/backupShape.ts` checks the JSON structure. `src/data/backup.ts`
  verifies counts, identities, template references, exercise choices, units,
  machine links, measurements and draft ownership. The file is checked again
  on confirmation. No imported code runs.
- `src/data/repository.ts` verifies the preview's generation and revision
  inside one IndexedDB transaction covering all four tables. Validation
  failure, conflicting edits, quota errors and interrupted transactions
  leave existing records intact. Restore and reset issue a new generation
  so earlier tabs cannot apply stale writes.

## Review Step 16 Manual ChatGPT review and target history

1. Open **Insights → AI review**. The daily ranges start at the programme
   handover values (2,350–2,450 kcal, 110–120 g protein, 55–70 g fat).
   They describe goals. No food intake or example weigh-ins are generated.
   **Insights → Body** shows the same current targets.
2. Choose weekly training, two-week lean bulk, exercise plateau or full
   programme. These default to 7, 14, 28 or 42 days respectively. The
   inclusive local dates are editable. Pick an exercise for a plateau check.
   The export keeps other movements in the period for training context.
   Report adherence and optionally enter personal context. This text is
   saved locally with the review and included in the export.
3. **Preview export** creates one local export ID. Expand **Prompt and
   reply format** and **Full review data** to inspect the exact contents.
   Check exercise and machine names, health information and previous
   recommendations before sharing. The export includes current templates,
   original session prescriptions, substitutions, skips, warm-ups, extras,
   assistance, units, sides, RIR, recovery, weekly weight counts and averages,
   current goals and earlier target decisions. It excludes draft sessions and
   workout, equipment and weigh-in notes. Unknown quantities remain unknown.
4. **Copy prompt and data** prepares a single paste. For a longer history,
   **Copy prompt** and **Download review JSON** work separately. A selectable
   text fallback appears if clipboard access fails. The app makes no AI
   request. Manually paste into ChatGPT only if you wish to share the data.
   Generating and reviewing files works offline. The separate ChatGPT
   exchange requires access to ChatGPT. The review file cannot restore data.
5. Return to the same browser profile and origin. Reloading preserves the
   current export. Paste only the reply JSON and choose **Validate reply**.
   A new preview, a committed local edit or a restored dataset invalidates
   the old export. After a change, prepare a new export and request a fresh
   reply. Validation also runs in the save transaction.
6. Check the cited snapshots and the original vs suggested ranges.
   Validation verifies references and structure, not the truth of claims.
   The prompt asks to retain targets if adherence is uncertain or the
   most recent two weekly windows lack three weigh-ins each. A conflicting
   change is flagged. The user decides whether to accept it.
7. **Save advice only** records the response, cited evidence and suggested
   follow-up without changing daily targets. Under **Review and target
   history**, check any changes to accept. **Review selected changes** opens
   the final ranges. **Keep current targets** declines all proposed changes.
   Confirm to save the decision with today's local date. Cancellation and
   failed writes leave current ranges intact. Starting a new export closes
   the preceding decision. Earlier advice and decisions remain readable.
   Any workout programme change requires a separate edit under Train.

### Reply contract and persistence

- The generated prompt ends with a JSON example for the open preview.
  Echo `formatVersion` (1), `exportId`, `startDate` and `endDate` exactly.
  Provide `calories`, `protein` and `fat` as positive whole-number `min` and
  `max` pairs. Use `maintain` or `change` for `recommendation` according to
  whether any pair differs. Include `reason`, `trainingAdvice`, a nonempty
  `evidence` array of unique exported IDs, and `nextReviewDays` (1–365).
  Extra fields and missing fields are rejected. The suggested review date
  is counted from the local day the advice was saved.
- Evidence IDs include `coverage`, `M1` for the most recent weight window,
  `W1` for the first saved workout in the period and `W1-S1` for its first
  logged set. Only IDs present in the preview are valid.
- `src/domain/reviewExport.ts` builds the manual payload and handles review
  actions. `src/domain/coaching.ts` checks replies and derives current
  targets from decisions. The optional `control.coaching` field in schema 3
  stores the open request, saved advice and dated decisions. Full JSON
  backups retain them. Restore verifies the chain of previous targets and
  issues a fresh generation, expiring any outstanding preview.

## Step 17 release review

See the [release review](RELEASE_REVIEW.md) for the browser matrix, exact
commands, PRD T01–T09 evidence and physical phone checklist.
Test in disposable profiles with synthetic data. Keep the same origin and
profile for each offline restart. Use a separate empty profile for restore.

Open **Progress by exercise** in workout review or saved detail to see the
same guidance as Insights. Complete, comparable rep prescriptions on separate
dates show totals and tied best sets. Manual review exports use the same
rules over the selected dates. A workout outside that range can inform
Insights but its data stays outside the export.

If a screen cannot load after a cached file goes missing, return Home to
resume a saved draft or reconnect and choose **Retry loading**. RepWise
checks the offline files before reloading the screen. If the entire app
cannot open, reconnect and reopen the same URL. Avoid clearing site data.
Offline files and IndexedDB records share the browser's storage for this
origin. Only a separate JSON backup can recover records after site data loss.

## Local data

- `src/domain/programme.ts` defines 30 ordered exercise slots, alternatives,
  rep and hold targets, per-side units and RIR ranges. Upper A, Lower A,
  Upper B and Lower B total 18 + 15 + 20 + 18 = 71 working sets. The
  optional glute movement accounts for two of those sets.
- `src/domain/catalogue.ts` and `src/domain/library.ts` define exercise
  metadata, alternatives and user preferences. Custom exercises and setups
  are optional data in the schema 3 control row. Saved and unfinished sets
  keep the setup ID and label. The existing JSON snapshot includes both.
  See `src/assets/ARTWORK.md` for illustration and icon provenance.
- `src/data/database.ts` defines the RepWise database. Fresh databases start
  at version 3 with four baseline revisions, a single control record and empty
  sessions and measurements. The version 2 upgrade adds a generation ID,
  an open-session pointer and the new tables. Version 3 distinguishes template
  and custom sessions and records per-row changes. Existing version 2 drafts
  retain their IDs and snapshot.
- `src/data/repository.ts` checks the dataset generation and revision inside
  each write transaction. The control row owns at most one open session.
  Concurrent claims reuse its ID. Template revisions are appended and an
  open draft keeps its snapshot. Adding an exercise or discarding a draft
  requires the same draft ID and revision seen by the caller.
- Step 8 adds an optional `log` inside the session, with no new indexes or
  migration. Step 7 drafts start with an empty log on first edit. The existing
  JSON export includes the log and unfinished entries, including check-in
  answers. Keep exported files private.
- Step 9 adds optional session layout and set details inside that log.
  `src/domain/workout.ts` derives the active row and progress from the original
  snapshot, session changes and logged work. Reordering never changes the
  identity of an input. Step 8 draft keys remain readable. Alternate movements,
  warm-ups and extras use separate keys. No database upgrade is needed.
- `src/domain/log.ts` validates and records each entry.
  `src/features/train/useWorkout.ts` queues input writes
  before Complete set or Undo. The repository checks ownership and both
  revisions in one transaction. Saved sets use the session, row, warm-up flag
  and set number for identity. Duplicate or stale submissions cannot advance twice.
- `src/domain/review.ts` determines status, suggested next slot and comparable
  records. The final transaction updates the existing session and control row
  together. Repeating the same save returns that result without changing
  anything again. Draft and final review fields are optional in schema 3.
  The existing JSON export includes saved workout notes. Keep it private.
- History corrections update a saved session and the control revision in
  one transaction. Repeats create a separate draft with optional
  `repeatedFrom` and per-set equipment, exercise and load defaults.
  Schema 3 and JSON export cover these fields without migration.
  `src/domain/review.ts` shares matching and ordering across History,
  review, logging, exercise profiles and Home. Chronology uses the original
  local day and finish timestamp. Correction time never promotes a workout.
- `src/domain/training.ts` calculates periods, volume, effort and check-ins.
  `src/domain/progression.ts` groups matching exposures using the shared review
  logic. Training Insights observes the existing history query. It needs no
  new tables, persisted analytics or external services.
- `src/domain/body.ts` handles local calendar ranges, kg validation and
  observed changes. The shared `src/features/body/WeighIn.tsx` editor pins
  the opened revision. A correction, including a date move, updates the
  measurement and control revision atomically. The existing schema 3
  measurements table uses the local date as its primary key. Optional
  notes are included in JSON export. No example readings are installed.
- `src/application/home.ts` projects a consistent snapshot for Home.
  `src/features/home/HomeRoute.tsx` observes changes, rechecks on window
  focus and offers a retry if storage is unavailable. Failed saves retain
  the choice. No automatic reset runs on open or migration errors.
- The browser stores data locally. Clearing site data can remove it. There is
  no sync. Tests use separate browser contexts and disposable databases.

See [artwork notes](src/assets/ARTWORK.md) for the workout illustrations.

## Routes

| URL | Screen |
| --- | --- |
| `/` | Home |
| `/train` | Train, workout choices and resume |
| `/train/library` | Exercise profiles, equipment and working-set history |
| `/train/preview/:id` | Today’s plan, for example `/train/preview/upper-b` |
| `/train/templates` | Template selection for future edits |
| `/train/edit/:id` | Edit and review a template revision |
| `/workout/:id` | Active workout and saved draft |
| `/workout/:id/review` | Reversible review and final save |
| `/history` | Calendar, filters, workout list and exercise library link |
| `/history/:id` | Saved sets, changes, corrections and Repeat workout |
| `/insights` | Training calendar, rotations, muscle sets, effort, progress and recovery |
| `/insights/body` | Weigh-ins, date corrections, ranges, weekly averages and monthly change |
| `/insights/review` | Manual ChatGPT export, reply validation, advice and target decisions |
| `/settings` | Preferences, equipment, offline status, updates, JSON backup and restore, CSV and reset |
| `/dev/components` | Development gallery with inputs, selection, sheets, dialogs and feedback |
| `/dev/styles` | Development gallery with theme tokens, typography and sizing |

From Home in development, choose **Preview** → **Component preview** → **Style preview** to see
the design tokens. Gallery state resets when leaving the page. Any future
static host must serve `index.html` on direct visits to application routes.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local Vite server with React Fast Refresh. |
| `npm run lint` | Lint with Biome and fail on warnings. |
| `npm run format` | Apply Biome formatting. |
| `npm run format:check` | Check formatting without changing files. |
| `npm run typecheck` | Run strict TypeScript checks without emitting files. |
| `npm test` | Check the theme, routes, Home, programme, set logging, transactions and migrations. |
| `npm run test:browser` | Build and run Playwright with axe against development and production. |
| `npm run build` | Type-check and build the static client into `dist/`. |
| `npm run preview` | Serve the last production build locally. |
| `npm run check` | Run lint, formatting checks, tests and the build, including type checking. |

Browser tests use installed Chrome and start their own loopback servers on
ports 5174 and 4174 with a separate Vite cache. For Edge, set `$env:REPWISE_BROWSER = "msedge"` in
PowerShell. Set `REPWISE_SCREENSHOTS` to a local directory to save review images.
The clipboard test uses a stub to preserve the system clipboard. The update
tests use an additional temporary loopback port to stage a second release.

## Theme and accessibility

- Edit `src/theme/palette.css` for colour roles and `src/theme/global.css` for
  typography, spacing, interaction states, motion and safe areas. Use complete
  Tailwind class names so the compiler can find them. Add production source
  directories to `@source` as they are introduced. The preview has its own
  utility scan in `src/dev/preview.css`. The shell uses a scrollable main
  region so the header and navigation each have dedicated space.
- Start with a single column. Add responsive variants where there is room.
  Use relative units, wrapping layouts, the 4 px spacing scale and `safe-frame`
  for device insets. Avoid fixed text heights and never restrict browser zoom.
- Use semantic controls with visible labels, 48 CSS px targets and keyboard
  focus. Communicate state through text or symbols as well as colour. Respect
  reduced motion. Check narrow screens, enlarged text and landscape layouts.
- Target WCAG 2.2 AA. Automated checks complement manual keyboard, screen reader
  and device testing. They cannot certify conformance.
- Manrope and Roboto use local Latin variable font files. Import individual
  Material Symbols Rounded SVGs as needed. Licences are in `public/licenses/`.

## Code boundaries

`index.html` loads `src/main.tsx`, the only browser entry point. It mounts
the router under React Strict Mode. Keep app-wide composition in
`src/app/` and development samples in `src/dev/`. Vite's `import.meta.env.DEV`
branch gates both galleries and Home examples. Give every route one focusable
`h1` inside `main` for document titles and focus on navigation.

Use `src/shared/Actions.tsx` for buttons, icons and cards, `Fields.tsx` for
labelled inputs and choices, and `Feedback.tsx` for notifications, progress
and loading, empty and error states. Mount overlays from `Overlay.tsx` only
while open. The native dialog handles modal focus and Escape. Keep submission,
validation rules and the decision to close in the caller.

Keep render functions pure and props typed. Prefer composition and local state.
Derive values during render and use effects for synchronisation with external
systems. Measure before introducing memoisation. Colocate unit tests with
source files and place cross-screen browser checks in `tests/`.

Add directories only when a step needs its first file.

| Path | Responsibility |
| --- | --- |
| `src/shared/` | Reusable UI and interaction helpers independent of individual features. |
| `src/features/<feature>/` | Screens, feature-specific components and view models. |
| `src/application/` | Typed actions coordinating validation and repository operations. |
| `src/domain/` | Pure training rules and calculations without React or storage imports. |
| `src/data/` | Local repositories, schema versions, migrations and transactions. |
| `src/assets/` | Static files imported by the client and bundled by Vite. |
| `public/` | Files that must keep a fixed URL. |

Views display results and dispatch actions. Keep training decisions in the domain
and database access in the data layer. Keep personal records out of source and fixtures.
Use npm for dependency changes and keep `package-lock.json` in sync with `package.json`.
