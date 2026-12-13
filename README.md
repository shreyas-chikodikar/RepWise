# RepWise

RepWise is a local-first workout tracker. Step 7 adds Train, editable templates
and one persistent workout draft to the React, Tailwind and Dexie app.
History and Insights remain placeholders. Use test values until backup and
recovery have been verified.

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
  programme movements and shows the prescription that will be added.
  The first baseline occurrence supplies the default for repeated movements.
- **Edit templates** changes future workouts. Use the arrow buttons to
  reorder, or the pencil to change the default movement, sets, targets and
  RIR. **Review changes** shows the full next revision. **Save template**
  publishes it. Reset to baseline also requires review and save. An existing
  draft keeps its snapshot.
- Drafts can be reopened offline. Check-in, set logging, final workout
  saving and automatic rotation advancement are still pending.

## Local data

- `src/domain/programme.ts` defines 30 ordered exercise slots, alternatives,
  rep and hold targets, per-side units and RIR ranges. Upper A, Lower A,
  Upper B and Lower B total 18 + 15 + 20 + 18 = 71 working sets. The
  optional glute movement accounts for two of those sets.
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
| `/train/preview/:id` | Today’s plan, for example `/train/preview/upper-b` |
| `/train/templates` | Template selection for future edits |
| `/train/edit/:id` | Edit and review a template revision |
| `/workout/:id` | Saved workout draft |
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
| `npm test` | Check the theme, routes, Home, programme, transactions and migrations. |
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
