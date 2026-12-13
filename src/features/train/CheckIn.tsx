import { type CheckIn as Answers, muscles } from "../../domain/log";
import { Button, Card } from "../../shared/Actions";
import { Chip, Segments } from "../../shared/Fields";

interface Props {
  answers: Answers;
  change: (value: Answers) => void;
  proceed: (action: "skip" | "continue") => void;
  disabled?: boolean;
}

export function CheckIn({ answers, change, proceed, disabled }: Props) {
  const affected = answers.muscles;
  return (
    <Card>
      <h2 className="text-screen">Workout check-in</h2>
      <p className="mt-1 mb-4 text-muted">
        Optional · Answer what you like or skip to your first set.
      </p>
      <fieldset disabled={disabled} className="grid min-w-0 gap-4">
        <legend className="sr-only">How do you feel today?</legend>
        <Segments
          label="Sleep"
          options={["Poor", "Okay", "Good"] as const}
          value={answers.sleep}
          onChange={(sleep) => change({ ...answers, sleep })}
        />
        <Segments
          label="Energy"
          options={["Low", "Okay", "High"] as const}
          value={answers.energy}
          onChange={(energy) => change({ ...answers, energy })}
        />
        <Segments
          label="Soreness"
          options={["None", "Mild", "High"] as const}
          value={answers.soreness}
          onChange={(soreness) =>
            change({ ...answers, soreness, muscles: soreness === "None" ? [] : affected })
          }
        />
        {answers.soreness && answers.soreness !== "None" && (
          <fieldset className="min-w-0">
            <legend className="mb-2 font-medium">Affected muscles (optional)</legend>
            <div className="flex flex-wrap gap-2">
              {muscles.map((muscle) => (
                <Chip
                  key={muscle}
                  label={muscle}
                  selected={affected.includes(muscle)}
                  onChange={(selected) =>
                    change({
                      ...answers,
                      muscles: selected
                        ? [...affected, muscle]
                        : affected.filter((name) => name !== muscle),
                    })
                  }
                />
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex flex-wrap-reverse gap-2">
          <Button className="grow" variant="outline" onClick={() => proceed("skip")}>
            Skip check-in
          </Button>
          <Button className="grow" onClick={() => proceed("continue")}>
            Continue
          </Button>
        </div>
      </fieldset>
    </Card>
  );
}
