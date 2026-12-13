import { equipment, type Exercise, exercises, methods, muscles } from "./catalogue";
import { baseline } from "./programme";

export interface Machine {
  id: string;
  name: string;
}
export interface Setup extends Machine {
  increment?: number;
  notes: string;
}
export interface Preference {
  favourite?: boolean;
  available?: boolean;
  setups?: readonly Setup[];
  preferred?: string;
}
export interface Library {
  custom: readonly Exercise[];
  preferences: Readonly<Record<string, Preference>>;
}
export const emptyLibrary: Library = { custom: [], preferences: {} };
export function catalogue(library = emptyLibrary) {
  return [...exercises, ...library.custom].sort((a, b) => a.name.localeCompare(b.name));
}
export function available(e: Exercise, library = emptyLibrary) {
  return library.preferences[e.id]?.available ?? e.equipment !== "Barbell";
}
export function matches(e: Exercise, query: string) {
  const aliases = e.equipment === "Dumbbells" ? "DB dumbbell" : "";
  const text = [e.name, aliases, e.equipment, e.primary, ...e.secondary]
    .join(" ")
    .toLowerCase()
    .replaceAll("-", " ");
  return query
    .trim()
    .toLowerCase()
    .replaceAll("-", " ")
    .split(/\s+/)
    .every((word) => text.includes(word));
}
export function related(e: Exercise, library: Library) {
  const required = new Set(
    baseline
      .flatMap((t) => t.rows)
      .filter((r) => r.choices.some((c) => c.exerciseId === e.id))
      .flatMap((r) => r.choices.map((c) => c.exerciseId)),
  );
  const others = catalogue(library).filter((other) => other.id !== e.id);
  const alternatives = others.filter((o) => required.has(o.id));
  const variants = others.filter((o) => e.family && o.family === e.family && !required.has(o.id));
  if (alternatives.length) return { alternatives, variants };
  // For unprescribed choices, prefer the same movement on available equipment.
  const substitutes = variants.filter((o) => o.unit === e.unit && available(o, library));
  if (substitutes.length) {
    const suggestions = substitutes.slice(0, 3);
    return {
      alternatives: suggestions,
      variants: variants.filter((o) => !suggestions.includes(o)),
    };
  }
  const similar = others.filter(
    (o) => o.primary === e.primary && o.unit === e.unit && available(o, library),
  );
  return { alternatives: similar.slice(0, 3), variants };
}

export type LibraryEdit =
  | { type: "create"; exercise: Exercise }
  | { type: "preference"; id: string; field: "available" | "favourite"; value: boolean }
  | { type: "setup"; id: string; setup: Setup };
const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
export function parseIncrement(text: string) {
  if (!text.trim()) return undefined;
  const value = text.trim().replace(",", ".");
  return /^(?:\d+|\d*\.\d{1,3})$/.test(value) &&
    Number(value) > 0 &&
    Number(value) <= Number.MAX_SAFE_INTEGER
    ? Number(value)
    : null;
}
export function updateLibrary(library: Library = emptyLibrary, edit: LibraryEdit): Library {
  const all = catalogue(library);
  if (edit.type === "create") {
    const e = edit.exercise;
    if (
      !e.name.trim() ||
      e.name.length > 80 ||
      !e.id.startsWith("custom-") ||
      all.some((other) => other.id === e.id || normalize(other.name) === normalize(e.name)) ||
      !equipment.includes(e.equipment) ||
      !muscles.includes(e.primary) ||
      !methods.includes(e.method) ||
      !["reps", "seconds", "seconds-per-side", "reps-per-leg"].includes(e.unit) ||
      e.secondary.some((m) => m === e.primary || !muscles.includes(m)) ||
      e.setup.length > 500
    )
      throw new Error("Invalid or duplicate exercise");
    return { ...library, custom: [...library.custom, e] };
  }
  if (!all.some((e) => e.id === edit.id)) throw new Error("Unknown exercise");
  const prefs = { ...library.preferences[edit.id] };
  if (edit.type === "preference") prefs[edit.field] = edit.value;
  else {
    const { setup } = edit;
    const setups = prefs.setups ?? [];
    if (
      !setup.id ||
      !setup.name.trim() ||
      setup.name.length > 60 ||
      setup.notes.length > 500 ||
      (setup.increment !== undefined &&
        parseIncrement(String(setup.increment)) !== setup.increment) ||
      setups.some((s) => s.id !== setup.id && normalize(s.name) === normalize(setup.name))
    )
      throw new Error("Invalid or duplicate equipment");
    prefs.setups = [...setups.filter((s) => s.id !== setup.id), setup];
    prefs.preferred = setup.id;
  }
  return { ...library, preferences: { ...library.preferences, [edit.id]: prefs } };
}
