import tune from "@material-symbols/svg-400/rounded/tune.svg";
import { useState } from "react";
import { Link } from "react-router";
import { storageHelp } from "../../application/storage";
import type { Control } from "../../data/database";
import { repository, StaleData } from "../../data/repository";
import { catalogue } from "../../domain/library";
import { Button, Card, Icon } from "../../shared/Actions";
import { Choice } from "../../shared/Fields";
import { Overlay } from "../../shared/Overlay";

const selectClass = "w-full min-w-0 rounded-control border border-outline bg-canvas p-2";
function Edit({ state, close }: { state: Control; close: (saved?: boolean) => void }) {
  const [goal, setGoal] = useState(state.weeklyGoal);
  const [focus, setFocus] = useState(!!state.focusByDefault);
  const [skip, setSkip] = useState(!!state.skipCheckIn);
  const [days, setDays] = useState(state.reminderDays ?? 7);
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      await repository.savePreferences(state, {
        weeklyGoal: goal,
        focusByDefault: focus,
        skipCheckIn: skip,
        reminderDays: days,
      });
      close(true);
    } catch (e) {
      fail(
        e instanceof StaleData
          ? "Data changed. Reopen preferences to see the latest values."
          : storageHelp(e),
      );
      setBusy(false);
    }
  }
  return (
    <Overlay
      sheet
      title="Edit preferences"
      onDismiss={() => {
        if (!busy) close();
      }}
    >
      <fieldset className="grid min-w-0 grid-cols-1 gap-3" disabled={busy}>
        <label className="grid min-w-0 gap-2">
          Weekly workout goal
          <select
            className={selectClass}
            value={goal}
            onChange={(e) => setGoal(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "workout" : "workouts"}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-2">
          Backup reminder
          <select
            className={selectClass}
            value={days}
            onChange={(e) => setDays(e.target.value === "7" ? 7 : e.target.value === "30" ? 30 : 0)}
          >
            <option value={7}>Every 7 days</option>
            <option value={30}>Every 30 days</option>
            <option value={0}>Off</option>
          </select>
        </label>
        <p className="text-label text-muted">
          Reminders appear in RepWise when you have saved records.
        </p>
        <Choice
          kind="switch"
          label="Start in focus mode"
          checked={focus}
          onChange={(e) => setFocus(e.target.checked)}
        />
        <Choice
          kind="switch"
          label="Ask for a check-in"
          checked={!skip}
          onChange={(e) => setSkip(!e.target.checked)}
        />
        <p className="text-label text-muted">
          These switches apply to new workouts and repeats. Your current workout stays as it is.
        </p>
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        <Button disabled={busy} onClick={save}>
          Save preferences
        </Button>
      </fieldset>
    </Overlay>
  );
}

export function Preferences({ state }: { state: Control }) {
  const [editing, edit] = useState<Control>();
  const [saved, notice] = useState(false);
  const days = state.reminderDays ?? 7;
  const equipment = catalogue(state.library).filter(
    (e) => state.library?.preferences[e.id]?.setups?.length,
  );
  return (
    <>
      <Card className="grid grid-cols-1 gap-3">
        <h2 className="flex items-center gap-2 text-title">
          <Icon src={tune} />
          Preferences
        </h2>
        <dl className="grid gap-2">
          {[
            [
              "Weekly goal",
              `${state.weeklyGoal} ${state.weeklyGoal === 1 ? "workout" : "workouts"}`,
            ],
            ["Next workout", state.next ?? "Unselected"],
            ["Starting view", state.focusByDefault ? "Focus" : "List"],
            ["Check-in", state.skipCheckIn ? "Skip" : "Ask"],
            ["Load and weight", "Kilograms (kg)"],
            ["Backup reminder", days ? `Every ${days} days` : "Off"],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-3">
              <dt className="text-muted">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <Button
          variant="secondary"
          onClick={() => {
            notice(false);
            edit(state);
          }}
        >
          Edit preferences
        </Button>
        <p role="status" className="text-success empty:hidden">
          {saved && "Preferences saved on this device."}
        </p>
      </Card>
      <Card className="grid grid-cols-1 gap-2">
        <h2 className="text-title">Equipment</h2>
        <p className="text-muted">
          Choose an exercise to set availability, name machines and edit kg increments.
        </p>
        <Link
          to="/train/library"
          state={{ from: "/settings" }}
          className="flex min-h-touch items-center justify-center rounded-full bg-selected px-3 text-center font-semibold text-aqua"
        >
          Manage equipment
        </Link>
        {equipment.map((e) => (
          <Link
            key={e.id}
            to={`/train/library?exercise=${encodeURIComponent(e.id)}`}
            state={{ from: "/settings" }}
            className="grid min-h-touch items-center border-t border-divider py-2"
          >
            <span className="font-semibold text-aqua">{e.name}</span>
            {state.library?.preferences[e.id]?.setups?.map((m) => (
              <span key={m.id} className="text-label text-muted">
                {m.name} · {m.increment ? `${m.increment} kg` : "Increment unknown"}
              </span>
            ))}
          </Link>
        ))}
      </Card>
      {editing && (
        <Edit
          state={editing}
          close={(success) => {
            notice(!!success);
            edit(undefined);
          }}
        />
      )}
    </>
  );
}
