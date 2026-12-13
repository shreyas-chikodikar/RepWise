# RepWise

RepWise is a local-first workout tracker built with React, Tailwind and Dexie.
Step 11 adds a searchable exercise library, custom exercises, equipment
setups and per-exercise performance history. Open **Train → Exercise library**.
The full History and Insights tabs remain placeholders. Use test values until
backup restore has been verified.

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
   Downloads are unencrypted. This step has no import or restore operation.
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
   attendance and the rotation alone. Weight entries are still previews.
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
   or Unsure.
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
exercise, equipment ID, load convention, target range, unit and set number in a complete
or partial session. New installations have no history.
**Suggested** displays the preceding set on this exercise, the prior workout
match or the plan minimum, in that order. Suggestions never fill actual inputs.
No automatic progression runs.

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
in the same slot, exercise variant, unit, load convention and target range.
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
| `/history` | History |
| `/insights` | Insights |
| `/settings` | Offline readiness, pending updates and JSON export |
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
