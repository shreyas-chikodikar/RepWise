import { choices } from "./plan";
import type { Choice, Prescription } from "./programme";

export const muscles = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Core",
  "Glutes",
  "Quads",
  "Hamstrings",
  "Calves",
] as const;
export const equipment = ["Machine", "Dumbbells", "Bodyweight", "Barbell", "Other"] as const;
export type Muscle = (typeof muscles)[number];
export type Equipment = (typeof equipment)[number];
export type Unit = Choice["unit"];
export const methods = [
  "Reps then load",
  "Time then difficulty",
  "Reps then less assistance",
  "Manual",
] as const;
export interface Exercise {
  id: string;
  name: string;
  primary: Muscle;
  secondary: readonly Muscle[];
  equipment: Equipment;
  unit: Unit;
  method: (typeof methods)[number];
  setup: string;
  family?: string;
}

const catalogue: Exercise[] = [];
type Variant = readonly [string, Equipment, string?, Unit?];
// Reuse programme labels, units and identifiers, including the prescribed alternatives.
function family(
  name: string,
  primary: Muscle,
  secondary: Muscle[],
  setup: string,
  variants: Variant[],
) {
  for (const [id, equipment, label, measure] of variants) {
    const option = choices.get(id)?.choices[0];
    const title = option?.name ?? label;
    if (!title) throw new Error(`Missing programme exercise ${id}`);
    const unit = option?.unit ?? measure ?? "reps";
    catalogue.push({
      id,
      name: title,
      primary,
      secondary,
      setup,
      equipment,
      unit,
      family: name,
      method: unit.startsWith("seconds")
        ? "Time then difficulty"
        : id.startsWith("assisted-")
          ? "Reps then less assistance"
          : "Reps then load",
    });
  }
}

family(
  "Chest press",
  "Chest",
  ["Triceps", "Shoulders"],
  "Match the bench or seat angle to the press. Line up the grips with your chest and plant both feet.",
  [
    ["machine-chest-press", "Machine"],
    ["flat-db-press", "Dumbbells"],
    ["incline-db-press", "Dumbbells"],
    ["incline-machine", "Machine", "Incline chest press machine"],
    ["floor-db", "Dumbbells", "DB floor press"],
    ["bench-press", "Barbell", "Barbell bench press"],
    ["incline-bar", "Barbell", "Incline barbell press"],
  ],
);
family(
  "Push-up",
  "Chest",
  ["Triceps", "Shoulders", "Core"],
  "Choose a stable hand support and set your hands just outside shoulder width.",
  [
    ["push-up", "Bodyweight", "Push-up"],
    ["incline-push", "Bodyweight", "Incline push-up"],
    ["decline-push", "Bodyweight", "Decline push-up"],
    ["kneeling-push", "Bodyweight", "Kneeling push-up"],
  ],
);
family(
  "Chest fly",
  "Chest",
  ["Shoulders"],
  "Set the seat or bench so the arc of the movement meets at mid-chest.",
  [
    ["pec-deck", "Machine"],
    ["db-fly", "Dumbbells"],
    ["incline-fly", "Dumbbells", "Incline DB fly"],
  ],
);
family(
  "Row",
  "Back",
  ["Biceps", "Shoulders"],
  "Set the chest pad or brace your torso. Choose a grip and keep the same starting reach each session.",
  [
    ["db-row", "Dumbbells"],
    ["row-machine", "Machine"],
    ["high-row", "Machine", "High row machine"],
    ["low-row", "Machine", "Low row machine"],
    ["bent-row", "Barbell", "Bent-over barbell row"],
    ["inverted-row", "Bodyweight", "Inverted row"],
    ["db-bent-row", "Dumbbells", "Bent-over DB row"],
  ],
);
family(
  "Vertical pull",
  "Back",
  ["Biceps"],
  "Choose your grip on the fixed handles or bar. Adjust any thigh or knee support before starting.",
  [
    ["lat-pulldown", "Machine"],
    ["pull-up", "Bodyweight", "Pull-up"],
    ["chin-up", "Bodyweight", "Chin-up"],
    ["assisted-pull", "Machine", "Assisted pull-up"],
    ["assisted-chin", "Machine", "Assisted chin-up"],
    ["neutral-pull", "Bodyweight", "Neutral-grip pull-up"],
  ],
);
family(
  "Pullover",
  "Back",
  ["Chest"],
  "Support your upper back and check the starting position above your head.",
  [
    ["pullover-machine", "Machine", "Pullover machine"],
    ["db-pullover", "Dumbbells", "DB pullover"],
  ],
);
family(
  "Overhead press",
  "Shoulders",
  ["Triceps"],
  "Set the handles or weights near shoulder height with room overhead.",
  [
    ["shoulder-press", "Machine"],
    ["seated-db-press", "Dumbbells"],
    ["standing-db-press", "Dumbbells", "Standing DB shoulder press"],
    ["arnold", "Dumbbells", "Arnold press"],
    ["bar-ohp", "Barbell", "Barbell overhead press"],
    ["neutral-db", "Dumbbells", "Neutral-grip DB shoulder press"],
  ],
);
family(
  "Shoulder raise",
  "Shoulders",
  [],
  "Start with the weights by your sides or the machine pads against your upper arms.",
  [
    ["db-lateral", "Dumbbells"],
    ["machine-lateral", "Machine"],
    ["seated-lateral", "Dumbbells", "Seated DB lateral raise"],
    ["front-raise", "Dumbbells", "DB front raise"],
  ],
);
family(
  "Rear delts",
  "Shoulders",
  ["Back"],
  "Face the chest pad or incline bench. Leave space for both arms to open out.",
  [
    ["reverse-fly", "Machine"],
    ["incline-rear", "Dumbbells"],
    ["bent-fly", "Dumbbells", "Bent-over DB reverse fly"],
  ],
);
family(
  "Triceps extension",
  "Triceps",
  [],
  "Choose a stable position with clearance for the weights or machine lever and support for your torso.",
  [
    ["lying-db-extension", "Dumbbells"],
    ["overhead-db-extension", "Dumbbells"],
    ["triceps-machine", "Machine", "Triceps extension machine"],
    ["db-kickback", "Dumbbells", "DB kickback"],
  ],
);
family(
  "Triceps press",
  "Triceps",
  ["Chest", "Shoulders"],
  "Set a close grip on a stable support. Check the starting height of any assistance pad.",
  [
    ["close-push-up", "Bodyweight"],
    ["dip", "Bodyweight", "Parallel-bar dip"],
    ["assisted-dip", "Machine", "Assisted dip"],
    ["dip-machine", "Machine", "Seated dip machine"],
    ["close-bench", "Barbell", "Close-grip bench press"],
  ],
);
family(
  "Curl",
  "Biceps",
  [],
  "Set the bench or arm support if used. Choose a grip and start with both upper arms still.",
  [
    ["incline-db-curl", "Dumbbells"],
    ["db-preacher", "Dumbbells"],
    ["machine-preacher", "Machine"],
    ["hammer", "Dumbbells"],
    ["db-curl", "Dumbbells", "Standing DB curl"],
    ["spider", "Dumbbells", "DB spider curl"],
    ["seated-curl", "Dumbbells", "Seated DB curl"],
    ["bar-curl", "Barbell", "Barbell curl"],
    ["reverse-curl", "Dumbbells", "DB reverse curl"],
  ],
);
family(
  "Squat and press",
  "Quads",
  ["Glutes"],
  "Choose a consistent foot position. Check the start height and range stops on a machine.",
  [
    ["leg-press", "Machine"],
    ["hack-squat", "Machine"],
    ["pendulum", "Machine"],
    ["goblet", "Dumbbells", "Goblet squat"],
    ["squat", "Bodyweight", "Bodyweight squat"],
    ["back-squat", "Barbell", "Barbell back squat"],
    ["horizontal-press", "Machine", "Horizontal leg press"],
  ],
);
family(
  "Single leg",
  "Quads",
  ["Glutes", "Core"],
  "Set up a stable support and match the stance or platform position on both sides.",
  [
    ["supported-split", "Bodyweight"],
    ["walking-lunge", "Bodyweight"],
    ["bulgarian", "Bodyweight"],
    ["single-leg-press", "Machine"],
    ["reverse-lunge", "Bodyweight", "Reverse lunge", "reps-per-leg"],
    ["step-up", "Bodyweight", "Step-up", "reps-per-leg"],
    ["db-split", "Dumbbells", "DB split squat", "reps-per-leg"],
    ["db-lunge", "Dumbbells", "DB reverse lunge", "reps-per-leg"],
  ],
);
family(
  "Knee extension",
  "Quads",
  [],
  "Align your knee with the machine pivot and adjust the shin pad above the ankle.",
  [
    ["leg-extension", "Machine"],
    ["single-extension", "Machine", "Single-leg extension", "reps-per-leg"],
  ],
);
family(
  "Hip hinge",
  "Hamstrings",
  ["Glutes", "Back"],
  "Set the weights close to your legs or adjust the support just below your hip crease.",
  [
    ["db-rdl", "Dumbbells"],
    ["bar-rdl", "Barbell", "Barbell Romanian deadlift"],
    ["single-rdl", "Dumbbells", "Single-leg DB Romanian deadlift", "reps-per-leg"],
    ["back-extension", "Bodyweight", "Back extension"],
    ["deadlift", "Barbell", "Conventional deadlift"],
  ],
);
family(
  "Knee curl",
  "Hamstrings",
  [],
  "Match the knee to the pivot and set the roller just above the heel.",
  [
    ["lying-leg-curl", "Machine"],
    ["seated-leg-curl", "Machine", "Seated leg curl"],
    ["standing-curl", "Machine", "Standing leg curl", "reps-per-leg"],
    ["single-curl", "Machine", "Single-leg seated curl", "reps-per-leg"],
  ],
);
family(
  "Hip extension",
  "Glutes",
  ["Hamstrings"],
  "Set both feet on a firm surface. Centre the pad or load across the hips if used.",
  [
    ["hip-thrust", "Machine"],
    ["bridge", "Bodyweight", "Glute bridge"],
    ["db-thrust", "Dumbbells", "DB hip thrust"],
    ["bar-thrust", "Barbell", "Barbell hip thrust"],
    ["single-bridge", "Bodyweight", "Single-leg glute bridge", "reps-per-leg"],
  ],
);
family(
  "Glute isolation",
  "Glutes",
  [],
  "Set the support height and starting leg position. Match the range on each side.",
  [
    ["glute-machine", "Machine"],
    ["abduction", "Machine", "Hip abduction machine"],
    ["side-leg", "Bodyweight", "Side-lying leg raise", "reps-per-leg"],
  ],
);
family(
  "Calf raise",
  "Calves",
  [],
  "Position the balls of your feet on the platform and adjust any pads to fit.",
  [
    ["standing-calf", "Machine"],
    ["seated-calf", "Machine"],
    ["db-calf", "Dumbbells", "Standing DB calf raise"],
    ["body-calf", "Bodyweight", "Bodyweight calf raise"],
    ["single-calf", "Bodyweight", "Single-leg calf raise", "reps-per-leg"],
    ["press-calf", "Machine", "Leg press calf raise"],
  ],
);
family(
  "Crunch",
  "Core",
  [],
  "Set the torso support or mat and keep the starting angle consistent.",
  [
    ["ab-machine", "Machine"],
    ["decline-crunch", "Other"],
    ["floor-crunch", "Bodyweight"],
    ["reverse-crunch", "Bodyweight"],
    ["db-crunch", "Dumbbells", "Weighted DB crunch"],
  ],
);
family("Leg raise", "Core", [], "Choose a stable grip or back support with space for your legs.", [
  ["knee-raise", "Bodyweight"],
  ["captain-raise", "Bodyweight", "Captain’s chair knee raise"],
  ["leg-raise", "Bodyweight", "Lying leg raise"],
  ["hanging-leg", "Bodyweight", "Hanging leg raise"],
]);
family(
  "Front support",
  "Core",
  ["Shoulders"],
  "Set your hands, forearms or wheel on a level surface and mark your starting reach.",
  [
    ["ab-wheel", "Other"],
    ["long-plank", "Bodyweight"],
    ["plank", "Bodyweight", "Forearm plank", "seconds"],
    ["high-plank", "Bodyweight", "High plank", "seconds"],
  ],
);
family(
  "Side hold",
  "Core",
  [],
  "Choose a consistent elbow position or grip. Record both sides separately.",
  [
    ["side-plank", "Bodyweight"],
    ["suitcase", "Dumbbells"],
    ["short-side", "Bodyweight", "Bent-knee side plank", "seconds-per-side"],
  ],
);

export const exercises: readonly Exercise[] = catalogue;
export const dumbbells = new Set(
  exercises.filter((e) => e.equipment === "Dumbbells").map((e) => e.id),
);
export function prescriptionFor(exercise: Exercise): Prescription {
  const { id, name, unit } = exercise;
  return (
    choices.get(id) ?? {
      id,
      sets: 1,
      rir: [1, 2],
      optional: false,
      choices: [
        { exerciseId: id, name, unit, target: unit.startsWith("seconds") ? [20, 40] : [8, 12] },
      ],
    }
  );
}
