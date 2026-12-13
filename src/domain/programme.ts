// Programme keys are stable identifiers. Display labels can be localised separately.
export const slots = ["Upper A", "Lower A", "Upper B", "Lower B"] as const;
export type Slot = (typeof slots)[number];
type Range = readonly [number, number];
type Unit = "reps" | "reps-per-leg" | "seconds" | "seconds-per-side";

export interface Choice {
  readonly exerciseId: string;
  readonly name: string;
  readonly unit: Unit;
  readonly target: Range;
}
export interface Prescription {
  readonly id: string;
  readonly sets: number;
  readonly rir: Range;
  readonly optional: boolean;
  readonly choices: readonly Choice[];
}
export interface Template {
  readonly slot: Slot;
  readonly revision: number;
  readonly effectiveDay: string;
  readonly rows: readonly Prescription[];
}

function row(
  id: string,
  sets: number,
  rir: 1 | 2,
  target: Range,
  choices: readonly (readonly [string, string])[],
  unit: Unit = "reps",
  optional = false,
): Prescription {
  return {
    id,
    sets,
    rir: [rir, 2],
    optional,
    choices: choices.map(([exerciseId, name]) => ({ exerciseId, name, unit, target })),
  };
}

const chest = ["machine-chest-press", "Machine chest press"] as const;
const rows = [
  ["db-row", "Chest-supported DB row"],
  ["row-machine", "Dedicated row machine"],
] as const;
const pulldown = [["lat-pulldown", "Dedicated lat pulldown"]] as const;
const raises = [
  ["db-lateral", "DB lateral raise"],
  ["machine-lateral", "Machine lateral raise"],
] as const;
const curls = [["lying-leg-curl", "Lying leg curl"]] as const;
const split = ["supported-split", "Supported split squat"] as const;

// The order is part of the prescription. An alternative never adds working sets.
const prescriptions: Record<Slot, readonly Prescription[]> = {
  "Upper A": [
    row("ua-chest", 3, 2, [5, 8], [chest, ["flat-db-press", "Flat DB press"]]),
    row("ua-row", 3, 2, [6, 8], rows),
    row("ua-pull", 2, 2, [8, 12], pulldown),
    row(
      "ua-shoulder",
      2,
      2,
      [6, 10],
      [
        ["shoulder-press", "Machine shoulder press"],
        ["seated-db-press", "Seated DB press"],
      ],
    ),
    row("ua-lateral", 2, 1, [12, 20], raises),
    row(
      "ua-triceps",
      2,
      1,
      [10, 15],
      [
        ["lying-db-extension", "Lying DB triceps extension"],
        ["close-push-up", "Close-grip push-up"],
      ],
    ),
    row("ua-biceps", 2, 1, [10, 15], [["incline-db-curl", "Incline DB curl"]]),
    {
      id: "ua-core",
      sets: 2,
      rir: [1, 2],
      optional: false,
      choices: [
        { exerciseId: "ab-wheel", name: "Ab-wheel rollout", unit: "reps", target: [6, 12] },
        { exerciseId: "long-plank", name: "Long-lever plank", unit: "seconds", target: [20, 40] },
      ],
    },
  ],
  "Lower A": [
    row(
      "la-squat",
      3,
      2,
      [6, 10],
      [
        ["leg-press", "Leg press"],
        ["hack-squat", "Hack squat"],
        ["pendulum", "Pendulum squat"],
      ],
    ),
    row("la-hinge", 3, 2, [6, 10], [["db-rdl", "DB Romanian deadlift"]]),
    row("la-split", 2, 1, [8, 12], [split, ["walking-lunge", "Walking lunge"]], "reps-per-leg"),
    row("la-curl", 2, 1, [10, 15], curls),
    row("la-calf", 3, 1, [8, 12], [["standing-calf", "Standing calf raise"]]),
    row(
      "la-core",
      2,
      1,
      [10, 15],
      [
        ["ab-machine", "Ab machine"],
        ["decline-crunch", "Weighted decline crunch"],
        ["floor-crunch", "Floor crunch"],
      ],
    ),
  ],
  "Upper B": [
    row("ub-chest", 3, 2, [8, 12], [["incline-db-press", "Incline DB press"], chest]),
    row("ub-pull", 3, 2, [8, 12], pulldown),
    row("ub-row", 2, 1, [8, 12], rows),
    row(
      "ub-fly",
      2,
      1,
      [10, 15],
      [
        ["pec-deck", "Pec deck"],
        ["db-fly", "DB fly"],
      ],
    ),
    row(
      "ub-rear",
      2,
      1,
      [12, 20],
      [
        ["reverse-fly", "Reverse-fly machine"],
        ["incline-rear", "Incline rear-delt raise"],
      ],
    ),
    row("ub-lateral", 2, 1, [12, 20], raises),
    row(
      "ub-triceps",
      2,
      1,
      [10, 15],
      [["overhead-db-extension", "One-DB overhead triceps extension"]],
    ),
    row(
      "ub-biceps",
      2,
      1,
      [10, 15],
      [
        ["db-preacher", "DB preacher curl"],
        ["machine-preacher", "Machine preacher curl"],
        ["hammer", "Hammer curl"],
      ],
    ),
    row(
      "ub-core",
      2,
      1,
      [20, 45],
      [
        ["side-plank", "Side plank"],
        ["suitcase", "DB suitcase hold"],
      ],
      "seconds-per-side",
    ),
  ],
  "Lower B": [
    row("lb-thrust", 3, 2, [6, 10], [["hip-thrust", "Hip-thrust machine"]]),
    row(
      "lb-split",
      3,
      2,
      [8, 12],
      [["bulgarian", "Bulgarian split squat"], split, ["single-leg-press", "Single-leg press"]],
      "reps-per-leg",
    ),
    row("lb-extension", 2, 1, [12, 15], [["leg-extension", "Leg extension"]]),
    row("lb-curl", 3, 1, [8, 12], curls),
    row("lb-glute", 2, 1, [12, 20], [["glute-machine", "Glute machine"]], "reps", true),
    row("lb-calf", 3, 1, [10, 15], [["seated-calf", "Seated calf raise"]]),
    row(
      "lb-core",
      2,
      1,
      [8, 15],
      [
        ["knee-raise", "Hanging knee raise"],
        ["reverse-crunch", "Reverse crunch"],
      ],
    ),
  ],
};

export const baseline: readonly Template[] = slots.map((slot) => ({
  slot,
  revision: 1,
  effectiveDay: "2026-12-12",
  rows: prescriptions[slot],
}));

function validRange([low, high]: Range, min: number) {
  return Number.isSafeInteger(low) && Number.isSafeInteger(high) && low >= min && high >= low;
}

export function summarise(template: Template) {
  const { rows, slot } = template;
  const first = rows[0]?.choices[0]?.name;
  if (
    !first ||
    !Number.isSafeInteger(template.revision) ||
    template.revision < 1 ||
    !slots.includes(slot) ||
    new Set(rows.map((r) => r.id)).size !== rows.length ||
    rows.some(
      (r) =>
        !r.id ||
        !Number.isSafeInteger(r.sets) ||
        r.sets < 1 ||
        !validRange(r.rir, 0) ||
        r.rir[1] > 5 ||
        !r.choices.length ||
        r.choices.some((c) => !c.exerciseId || !c.name || !validRange(c.target, 1)),
    )
  ) {
    throw new Error("Invalid workout prescription");
  }
  return {
    exercises: rows.length,
    sets: rows.reduce((n, r) => n + r.sets, 0),
    first,
    region: slot === "Upper A" || slot === "Upper B" ? "upper" : "lower",
  };
}

export type Workouts = Record<Slot, ReturnType<typeof summarise>>;

export function summaries(templates: readonly Template[]): Workouts {
  const result = {} as Workouts;
  for (const slot of slots) {
    const template = templates.find((t) => t.slot === slot);
    if (!template) throw new Error("Missing workout template");
    result[slot] = summarise(template);
  }
  return result;
}
