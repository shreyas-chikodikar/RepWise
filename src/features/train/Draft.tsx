import add from "@material-symbols/svg-400/rounded/add.svg";
import { useState } from "react";
import type { Session, Version } from "../../data/database";
import { repository } from "../../data/repository";
import { choices, emptyName, prescription, setCount } from "../../domain/plan";
import { Button, Card, Icon } from "../../shared/Actions";
import { Field } from "../../shared/Fields";
import { Overlay } from "../../shared/Overlay";
import { Counts, PlanRow, Rows } from "./Rows";
import { Discard, writeError } from "./session";

const available = Array.from(choices).sort((a, b) =>
  (a[1].choices[0]?.name ?? "").localeCompare(b[1].choices[0]?.name ?? ""),
);
function AddExercise({
  session,
  version,
  close,
}: {
  session: Session;
  version: Version;
  close: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const matches = available.filter(([, row]) =>
    row.choices[0]?.name.toLowerCase().includes(text.trim().toLowerCase()),
  );
  async function choose(id: string) {
    setBusy(true);
    try {
      await repository.addExercise(version, session, id);
      close();
    } catch (reason) {
      setError(writeError(reason));
      setBusy(false);
    }
  }
  return (
    <Overlay
      title="Add exercise"
      sheet
      onDismiss={() => {
        if (!busy) close();
      }}
    >
      <Field
        label="Search programme exercises"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <p className="mt-3 text-muted">Select an exercise to add the displayed sets to this draft.</p>
      {error && (
        <p className="mt-2 text-error" role="alert">
          {error}
        </p>
      )}
      <div className="mt-3 grid max-h-[45dvh] gap-2 overflow-y-auto p-2">
        {matches.length === 0 && <p role="status">No matches. Try a shorter name.</p>}
        {matches.map(([id, row]) => (
          <button
            key={id}
            type="button"
            className="rounded-control bg-surface p-3 text-left hover:bg-selected"
            disabled={busy}
            onClick={() => choose(id)}
          >
            <span className="block font-semibold">{row.choices[0]?.name}</span>
            <span className="text-label text-muted">{prescription(row)}</span>
          </button>
        ))}
      </div>
    </Overlay>
  );
}

export function Draft({
  session,
  version,
  exit,
}: {
  session: Session;
  version: Version;
  exit: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const { slot, rows } = session.snapshot;
  const custom = slot === emptyName;
  const skipped = Object.values(session.changes ?? {}).includes(null);
  return (
    <div className="grid gap-4">
      <Card elevated className="grid gap-2">
        <p className="font-semibold text-aqua">Saved on this device</p>
        <h2 className="text-value">{custom ? "Custom workout" : slot}</h2>
        <Counts rows={rows} />
        {rows.length > 0 && (
          <p>
            {session.completedWorkingSets} of {setCount(rows)} sets completed
          </p>
        )}
        <p className="text-muted">
          You can leave and resume this draft. Set logging isn’t available yet.
        </p>
        {skipped && <p className="text-label">Optional glute machine omitted today.</p>}
      </Card>
      {rows.length > 0 && (
        <Rows>
          {rows.map((row) => (
            <PlanRow
              key={row.id}
              row={row}
              changed={!!session.changes?.[row.id]}
              details={
                session.changes?.[row.id] && (
                  <p className="mt-1 text-label text-aqua">Swapped for today</p>
                )
              }
            />
          ))}
        </Rows>
      )}
      {custom && (
        <Button onClick={() => setAdding(true)}>
          <Icon src={add} />
          Add exercise
        </Button>
      )}
      <Button variant="outline" onClick={exit}>
        Leave and resume later
      </Button>
      <Discard session={session} version={version} after={exit} />
      {adding && <AddExercise session={session} version={version} close={() => setAdding(false)} />}
    </div>
  );
}
