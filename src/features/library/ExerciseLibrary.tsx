import arrow from "@material-symbols/svg-400/rounded/arrow_back.svg";
import add from "@material-symbols/svg-400/rounded/add.svg";
import chevron from "@material-symbols/svg-400/rounded/chevron_right.svg";
import star from "@material-symbols/svg-400/rounded/star-fill.svg";
import { useLiveQuery } from "dexie-react-hooks";
import { useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import type { Session, Version } from "../../data/database";
import { repository, StaleData } from "../../data/repository";
import { equipment, type Exercise, muscles } from "../../domain/catalogue";
import {
  available,
  catalogue,
  emptyLibrary,
  type Library,
  type LibraryEdit,
  matches,
  related,
  type Setup,
  updateLibrary,
} from "../../domain/library";
import { unitNames } from "../../domain/log";
import { Button, Icon, iconAction } from "../../shared/Actions";
import { Choice, Chip, Field } from "../../shared/Fields";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { Overlay } from "../../shared/Overlay";
import { CreateExercise, EquipmentForm, Select } from "./Forms";
import { MuscleMap } from "./MuscleMap";
import { Performance } from "./Performance";

interface ProfileProps {
  exercise: Exercise;
  library: Library;
  history: Session[];
  open: (id: string) => void;
  close: () => void;
  configure: (setup?: Setup) => void;
  change: (edit: LibraryEdit) => void;
  busy: boolean;
  error: string;
}
function Profile({
  exercise,
  library,
  history,
  open,
  close,
  configure,
  change,
  busy,
  error,
}: ProfileProps) {
  const { id, primary, secondary } = exercise;
  const prefs = library.preferences[id];
  const { variants, alternatives } = related(exercise, library);
  const links = (items: Exercise[]) =>
    items
      .slice()
      .sort((a, b) => Number(available(b, library)) - Number(available(a, library)))
      .map((item) => (
        <button
          type="button"
          key={item.id}
          className="flex min-h-touch items-center justify-between gap-2 rounded-control bg-canvas px-3 py-2 text-left hover:bg-selected"
          onClick={() => open(item.id)}
        >
          <span>
            {item.name}
            <span className="block text-label text-muted">
              {item.equipment} · {unitNames[item.unit]}
              {!available(item, library) && " · Unavailable"}
            </span>
          </span>
          <Icon src={chevron} />
        </button>
      ));
  return (
    <Overlay title={exercise.name} onDismiss={close} sheet>
      <div className="grid grid-cols-1 gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-canvas p-3">
          <div className="min-w-0 flex-1 basis-32">
            <p className="font-semibold text-aqua">{primary}</p>
            <p className="text-label text-muted">
              Secondary · {secondary.join(", ") || "None listed"}
            </p>
            <p className="mt-2">
              {exercise.equipment} · {unitNames[exercise.unit]}
            </p>
            <p className="text-label text-muted">
              {exercise.equipment === "Dumbbells" ? "kg per hand" : "kg total or assistance"} ·{" "}
              {exercise.method}
            </p>
          </div>
          <MuscleMap muscle={primary} />
        </div>
        <div className="flex flex-wrap justify-between gap-x-4">
          <Choice
            label="Favourite"
            checked={!!prefs?.favourite}
            disabled={busy}
            onChange={(e) =>
              change({ type: "preference", id, field: "favourite", value: e.target.checked })
            }
          />
          <Choice
            label="Available"
            checked={available(exercise, library)}
            disabled={busy}
            onChange={(e) =>
              change({ type: "preference", id, field: "available", value: e.target.checked })
            }
          />
        </div>
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        <section className="grid gap-2">
          <h3 className="text-title">Equipment & setup</h3>
          {exercise.setup && <p>{exercise.setup}</p>}
          {!prefs?.setups?.length && (
            <p className="text-label text-muted">Increment unknown · Enter loads manually.</p>
          )}
          {prefs?.setups?.map((s) => (
            <div className="rounded-control bg-canvas p-3" key={s.id}>
              <p className="font-bold">
                {s.name}
                {prefs.preferred === s.id && <span className="text-aqua"> · Default</span>}
              </p>
              <p className="text-label text-muted">
                {s.increment ? `${s.increment} kg increments` : "Increment unknown"}
              </p>
              {s.notes && <p className="whitespace-pre-line">{s.notes}</p>}
              <button
                type="button"
                className="min-h-touch font-semibold text-aqua"
                aria-label={`Edit setup for ${s.name}`}
                disabled={busy}
                onClick={() => configure(s)}
              >
                Edit setup
              </button>
            </div>
          ))}
          <Button variant="secondary" disabled={busy} onClick={() => configure()}>
            <Icon src={add} />
            Add equipment
          </Button>
        </section>
        <Performance id={id} history={history} />
        <section className="grid gap-2">
          <h3 className="text-title">Alternatives</h3>
          {alternatives.length ? (
            links(alternatives)
          ) : (
            <p className="text-muted">No other matching alternatives.</p>
          )}
        </section>
        {!!variants.length && (
          <section className="grid gap-2">
            <h3 className="text-title">Other variants</h3>
            {links(variants)}
          </section>
        )}
      </div>
    </Overlay>
  );
}

const initial = {
  query: "",
  muscle: "All muscles",
  equipment: "All equipment",
  available: true,
  favourite: false,
  used: false,
  custom: false,
};
type Data = Awaited<ReturnType<typeof repository.readHistory>>;
function Browse({ state: observed, history }: Data) {
  // Keep the just-committed revision visible until the live query catches up.
  const [latest, commit] = useState<Data["state"]>();
  const state =
    latest && latest.generation === observed.generation && latest.revision > observed.revision
      ? latest
      : observed;
  const [pending, show] = useState<Extract<LibraryEdit, { type: "preference" }>>();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [filter, set] = useState(initial);
  const [id, select] = useState(params.get("exercise"));
  const [form, edit] = useState<{
    version: Version;
    equipment?: { id: string; initial?: Setup };
  }>();
  const [error, fail] = useState("");
  const [busy, submitting] = useState(false);
  const writing = useRef(false);
  const library = pending ? updateLibrary(state.library, pending) : (state.library ?? emptyLibrary);
  const all = catalogue(library);
  const exercise = all.find((e) => e.id === id);
  const used = new Set(
    history.flatMap((s) => s.log?.sets.filter((r) => !r.warmup).map((r) => r.exerciseId) ?? []),
  );
  const list = all.filter(
    (e) =>
      matches(e, filter.query) &&
      (filter.muscle === "All muscles" ||
        e.primary === filter.muscle ||
        e.secondary.some((m) => m === filter.muscle)) &&
      (filter.equipment === "All equipment" || filter.equipment === e.equipment) &&
      (!filter.available || available(e, library)) &&
      (!filter.favourite || library.preferences[e.id]?.favourite) &&
      (!filter.used || used.has(e.id)) &&
      (!filter.custom || e.id.startsWith("custom-")),
  );
  function open(id: string | null) {
    if (writing.current) return;
    fail("");
    if (!id && location.state?.workout) {
      navigate(-1);
      return;
    }
    select(id);
  }
  async function save(change: LibraryEdit) {
    if (writing.current) return;
    writing.current = true;
    submitting(true);
    fail("");
    try {
      if (change.type === "preference") show(change);
      commit(await repository.saveLibrary(form?.version ?? state, change));
      if (change.type === "create") {
        set({ ...initial, available: false, custom: true });
        select(change.exercise.id);
      }
      edit(undefined);
    } catch (reason) {
      fail(
        reason instanceof StaleData
          ? "Library changed. Close and reopen this form."
          : "Couldn’t save locally. Check device storage and try again.",
      );
    } finally {
      show(undefined);
      writing.current = false;
      submitting(false);
    }
  }
  const props = {
    library,
    busy,
    error,
    save,
    close: () => {
      if (!writing.current) {
        edit(undefined);
        fail("");
      }
    },
  };
  return (
    <div className="grid grid-cols-1 gap-4">
      <Field
        label="Search exercises"
        placeholder="Name, muscle or equipment"
        value={filter.query}
        onChange={(e) => set({ ...filter, query: e.target.value })}
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
        <Select
          label="Muscle"
          options={["All muscles", ...muscles]}
          value={filter.muscle}
          change={(muscle) => set({ ...filter, muscle })}
        />
        <Select
          label="Equipment"
          options={["All equipment", ...equipment]}
          value={filter.equipment}
          change={(equipment) => set({ ...filter, equipment })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Chip
          label="Available only"
          selected={filter.available}
          onChange={(available) => set({ ...filter, available })}
        />
        <Chip
          label="Favourites"
          selected={filter.favourite}
          onChange={(favourite) => set({ ...filter, favourite })}
        />
        <Chip
          label="Previously used"
          selected={filter.used}
          onChange={(used) => set({ ...filter, used })}
        />
        <Chip
          label="Custom"
          selected={filter.custom}
          onChange={(custom) => set({ ...filter, custom })}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="font-semibold text-muted">
          {list.length} of {all.length} exercises
        </p>
        <Button variant="secondary" onClick={() => edit({ version: state })}>
          <Icon src={add} />
          Custom exercise
        </Button>
      </div>
      {!list.length && (
        <div className="grid justify-items-start gap-3">
          <p>No matches. Try including unavailable equipment or clearing your filters.</p>
          <Button variant="outline" onClick={() => set({ ...initial, available: false })}>
            Show all exercises
          </Button>
        </div>
      )}
      <ul className="grid grid-cols-1 gap-2">
        {list.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className="flex w-full min-w-0 items-center gap-3 rounded-control bg-surface px-4 py-3 text-left hover:bg-raised"
              onClick={() => open(e.id)}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{e.name}</span>
                <span className="text-label text-muted">
                  {e.primary} · {e.equipment}
                  {e.secondary.some((m) => m === filter.muscle) && ` · ${filter.muscle} secondary`}
                  {!available(e, library) && " · Unavailable"}
                  {e.id.startsWith("custom-") && " · Custom"}
                </span>
              </span>
              {library.preferences[e.id]?.favourite && (
                <span className="text-aqua">
                  <Icon src={star} />
                  <span className="sr-only">Favourite</span>
                </span>
              )}
              <Icon src={chevron} />
            </button>
          </li>
        ))}
      </ul>
      {exercise && (
        <Profile
          key={exercise.id}
          exercise={exercise}
          library={library}
          history={history}
          busy={busy}
          error={form ? "" : error}
          open={open}
          close={() => open(null)}
          change={save}
          configure={(initial) => edit({ version: state, equipment: { id: exercise.id, initial } })}
        />
      )}
      {form &&
        (form.equipment ? (
          <EquipmentForm {...props} {...form.equipment} />
        ) : (
          <CreateExercise {...props} />
        ))}
    </div>
  );
}

export function ExerciseLibrary() {
  const { state } = useLocation();
  const history = state?.from === "/history";
  const settings = state?.from === "/settings";
  const [refresh, retry] = useState(0);
  const data = useLiveQuery(() => repository.readHistory().catch(() => null), [refresh]);
  return (
    <div className="train-page mx-auto w-full max-w-2xl">
      <div className="mb-4 flex items-center gap-2">
        <Link
          className={iconAction}
          aria-label={settings ? "Back to Settings" : history ? "Back to History" : "Back to Train"}
          to={settings ? "/settings" : history ? `/history${state.search ?? ""}` : "/train"}
          replace
        >
          <Icon src={arrow} />
        </Link>
        <h1 tabIndex={-1} className="text-screen">
          Exercise library
        </h1>
      </div>
      {data === undefined ? (
        <LoadingState label="Opening library…" />
      ) : data === null ? (
        <ErrorState
          title="Can’t open exercise library"
          action={<Button onClick={() => retry(refresh + 1)}>Try again</Button>}
        />
      ) : (
        <Browse {...data} />
      )}
    </div>
  );
}
