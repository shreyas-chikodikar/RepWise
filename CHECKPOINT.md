# RepWise · 13 December 2026

**Step 7 implemented and verified. User review pending.** The working
directory is `E:\Workout Tracker`. The original OneDrive copy is unchanged.

- **Review** — Use `npm.cmd run dev` or `npm.cmd run build` followed by
  `npm.cmd run preview -- --port 4173 --strictPort`. Open /train. On an
  existing install, check Settings for the update prompt. The production
  preview and development ports use separate IndexedDB databases.
- **Train** — Preview all four templates. Swap alternatives or omit the
  optional glute machine for today. Undo each change independently. Back
  cancels a preview. Edit templates separately to reorder exercises, select
  defaults, adjust sets, rep or hold ranges and RIR, or reset to baseline.
  Review and save to create a new revision for future workouts.
- **Drafts** — Home starts the saved choice directly. Train starts the
  previewed plan or an empty workout with a searchable programme picker.
  One transaction creates a snapshot and the open-session pointer. Duplicate
  starts resolve to that same ID. Resume from Home or Train, even offline.
  Discard needs confirmation and leaves rotation and attendance unchanged.
  Schema 3 migrates version 2 snapshots and adds source and change metadata.
- **Limits** — No set logging, completed workouts or rotation advancement
  yet. Weight entries are previews. Custom workouts use the baseline movements
  and their first available prescriptions until the full library arrives.
  Use test values until backup restore is verified. No physical phone or
  manual screen reader test has been performed.
- **Verification** — Biome lint and formatting, strict TypeScript, 66 unit
  tests, Vite production build and 34 Chrome tests passed. Checked responsive
  layouts, keyboard operation, touch, 200% text, axe, migration, transaction
  rollback, two-tab starts, save retry, offline reload, real draft protection
  during updates and template revision isolation. See README.md for review.
- **Next** — Step 8 awaits explicit approval. Proposed scope is the first
  active workout path starting with Upper B. Offer optional check-in, compact
  set entry, previous values, RIR or Unsure, confirmation, Undo, retry and
  draft recovery. Verify one set offline without duplication. Present the
  scope before each further step.
